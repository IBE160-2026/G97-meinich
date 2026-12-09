// `pnpm seed:full [--documents <file>] [--out <dir>]`: build the full seed
// locally and load it (Story 5.7; FR-73; technical note AD-9, AD-16).
//
// A wrapper over the existing batch steps and loader; it adds no step of its
// own. In this order (spec decision 7b):
// 1. When register.explanation holds rows, `pnpm dump:explanations`, because
//    the next step empties the table. If the dump refuses (fewer rows than
//    the newest dump, an unreadable manifest, …), seed:full stops here with
//    the dump's message, before anything is loaded.
// 2. `pnpm seed`: the committed demo seed, so register.classification holds
//    the committed seed's rows whatever the database held before (`demo`,
//    `full` or nothing). New classifications need `pnpm classify`, run
//    separately with a key; seed:full never calls a model.
// 3. `pnpm ingest` (scripts/run-ingest.ts): batch step 1 in Docker, register
//    data and API key figures for every company in seed/coverage.json's
//    industries, then `pnpm derive`, which run-ingest runs itself.
// 4. Only with `--documents <file>`: `pnpm ingest --documents <file>`, the
//    document pass for that list (about 21 s per document), and derive again,
//    by run-ingest. Without a list no document is fetched or read.
// 5. `pnpm seed:export`'s exportSeed with the `full` target: the manifest's
//    dataset is `full`, the files go to `--out` (default .local/seed-full),
//    and explanation.csv is not written (decision 3).
// 6. The same loader as `pnpm seed` (scripts/seed-load.ts), as `loader` in
//    one transaction, truncating and replacing: the database then holds the
//    `full` dataset, with no explanation, and the card says so.
//
// The output directory must lie under /.local/ and be ignored by git
// (`git check-ignore`), so the full seed is never committed while the
// licence gate is closed. Both are checked before step 1, and so is that the
// directory is empty, absent or an earlier full seed (a manifest.json with
// dataset `full`), so `--out` never writes over a dump under .local/.
//
// Once step 2 has run, the database holds the demo seed: a stop after it
// says so, with whatever step 1 wrote, and that `pnpm seed` restores the demo.
//
// It is a manual batch run, never in a user's request path, and it names no
// model client, scripts/classify or scripts/explain
// (test/classify/key-boundary.test.ts). Its steps are passed in, so
// test/seed-full.test.ts runs it with fakes; the real ingest is run only by
// hand, on a machine whose database may be replaced.
//
// Run: node scripts/seed-full.ts [--documents <file>] [--out <dir>]   (from the repository root)
import { spawnSync } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import postgres from 'postgres';
import { main as ingestMain, setting } from './run-ingest.ts';
import { exportSeed, foreignFullDirRefusal } from './seed-export.ts';
import { FULL_SEED_DIR, defaultSeedPaths, prepareSeed } from './seed-format.ts';
import { loadSeed } from './seed-load.ts';

export type SeedFullArgs = { readonly documents?: string; readonly out: string };

const USAGE = 'usage: pnpm seed:full [--documents <file>] [--out <dir>]';

/** The arguments, or an error naming what is not allowed. */
export function seedFullArgs(argv: readonly string[]): SeedFullArgs | { readonly error: string } {
  let documents: string | undefined;
  let out: string | undefined;
  for (let i = 0; i < argv.length; i += 2) {
    const flag = argv[i];
    const value = argv[i + 1];
    if (value === undefined || value === '' || value.startsWith('-')) return { error: `${flag ?? ''} takes one value; ${USAGE}` };
    if (flag === '--documents' && documents === undefined) documents = value;
    else if (flag === '--out' && out === undefined) out = value;
    else return { error: `unknown or repeated argument ${flag ?? ''}; ${USAGE}` };
  }
  return { ...(documents === undefined ? {} : { documents }), out: out ?? FULL_SEED_DIR };
}

/** What seed:full runs, passed in so a test can replace each step. Each exit code is 0 on success. */
export type SeedFullSteps = {
  /** Whether git ignores `dir` (git check-ignore). */
  readonly isIgnored: (dir: string) => boolean;
  /** How many rows register.explanation holds. */
  readonly explanationRows: () => Promise<number>;
  readonly dumpExplanations: () => number;
  readonly seed: () => number;
  /** scripts/run-ingest.ts's main: step 1 in Docker, then derive. */
  readonly ingest: (argv: readonly string[]) => number;
  readonly exportFull: (dir: string) => Promise<void>;
  readonly loadFull: (dir: string) => Promise<void>;
  readonly say: (line: string) => void;
};

/** Refuses an output directory outside <root>/.local/ or one git does not ignore. */
export function outputRefusal(root: string, out: string, isIgnored: (dir: string) => boolean): string | null {
  const dir = path.resolve(root, out);
  const relative = path.relative(path.resolve(root, '.local'), dir);
  if (relative === '' || relative.startsWith('..') || path.isAbsolute(relative)) {
    return `${out}: the full seed is written only under .local/, which git ignores`;
  }
  if (!isIgnored(dir)) return `${out}: git does not ignore this path; the full seed is never committed`;
  return null;
}

/** What a stop after step 2 leaves: the demo seed, and whatever step 1 wrote under the `demo` tag. */
const AFTER_SEED =
  'stopped. The database holds the demo seed plus whatever step 1 wrote before it stopped, not the full dataset; `pnpm seed` restores the demo seed';

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

export async function seedFull(root: string, argv: readonly string[], steps: SeedFullSteps): Promise<number> {
  const args = seedFullArgs(argv);
  if ('error' in args) {
    steps.say(`seed:full: ${args.error}`);
    return 2;
  }
  const refusal = outputRefusal(root, args.out, steps.isIgnored);
  if (refusal !== null) {
    steps.say(`seed:full: refused, nothing run: ${refusal}`);
    return 2;
  }
  const foreign = foreignFullDirRefusal(path.resolve(root, args.out));
  if (foreign !== null) {
    steps.say(`seed:full: refused, nothing run: ${foreign}`);
    return 2;
  }
  if (args.documents !== undefined) {
    const file = path.resolve(root, args.documents);
    if (!existsSync(file) || !statSync(file).isFile()) {
      steps.say(`seed:full: refused, nothing run: --documents ${args.documents} is not a file`);
      return 2;
    }
  }
  const out = path.resolve(root, args.out);

  // 1. pnpm seed empties register.explanation: dump it first, and stop if the dump refuses.
  const rows = await steps.explanationRows();
  if (rows > 0) {
    steps.say(`seed:full: register.explanation holds ${rows} rows; running pnpm dump:explanations before pnpm seed`);
    const dumped = steps.dumpExplanations();
    if (dumped !== 0) {
      steps.say(`seed:full: pnpm dump:explanations refused (exit ${dumped}); stopped before pnpm seed, nothing changed`);
      return dumped;
    }
  }
  // 2. The committed seed, for its classifications.
  const seeded = steps.seed();
  if (seeded !== 0) {
    steps.say(`seed:full: pnpm seed failed (exit ${seeded}); stopped, so the full seed was not loaded`);
    return seeded;
  }
  // 3. Step 1 for the covered industries, then derive (run-ingest runs it).
  const ingested = steps.ingest([]);
  if (ingested !== 0) {
    steps.say(`seed:full: pnpm ingest failed (exit ${ingested}); ${AFTER_SEED}`);
    return ingested;
  }
  // 4. Documents only for a list the user gives.
  if (args.documents !== undefined) {
    const read = steps.ingest(['--documents', args.documents]);
    if (read !== 0) {
      steps.say(`seed:full: pnpm ingest --documents failed (exit ${read}); ${AFTER_SEED}`);
      return read;
    }
  }
  // 5. and 6. Export as `full`, and load it through the same loader.
  try {
    await steps.exportFull(out);
  } catch (error) {
    steps.say(`seed:full: the export failed (${messageOf(error)}); ${AFTER_SEED}`);
    return 1;
  }
  try {
    await steps.loadFull(out);
  } catch (error) {
    steps.say(`seed:full: the load failed (${messageOf(error)}); ${AFTER_SEED}`);
    return 1;
  }
  steps.say(
    `seed:full: loaded the full dataset from ${args.out}; no explanation is loaded, and new classifications need pnpm classify, run separately with a key`,
  );
  return 0;
}

// --- the real steps --------------------------------------------------------

/** A script of this repository, run with the same Node as this one, so no shell or package-manager lookup is involved. */
function runScript(root: string, script: string): number {
  const result = spawnSync(process.execPath, [path.join(root, script)], { cwd: root, stdio: 'inherit' });
  if (result.error !== undefined) {
    process.stderr.write(`seed:full: could not run ${script}: ${result.error.message}\n`);
    return 1;
  }
  return result.status ?? 1;
}

function databaseUrl(root: string, name: string): string {
  const url = setting(root, name);
  if (url === undefined) throw new Error(`${name} is not set; run \`pnpm db:start\` and \`pnpm db:roles\``);
  return url;
}

export function realSteps(root: string): SeedFullSteps {
  return {
    isIgnored: (dir) => spawnSync('git', ['check-ignore', '-q', dir], { cwd: root }).status === 0,
    explanationRows: async () => {
      const sql = postgres(databaseUrl(root, 'READER_DATABASE_URL'), { max: 1, onnotice: () => {} });
      try {
        const [row] = await sql<{ n: number }[]>`select count(*)::int as n from register.explanation`;
        return row?.n ?? 0;
      } finally {
        await sql.end();
      }
    },
    dumpExplanations: () => runScript(root, path.join('scripts', 'dump-explanations.ts')),
    seed: () => runScript(root, path.join('scripts', 'seed-load.ts')),
    ingest: (argv) => ingestMain(root, argv),
    exportFull: async (dir) => {
      const sql = postgres(databaseUrl(root, 'READER_DATABASE_URL'), { max: 1, onnotice: () => {} });
      try {
        const manifest = await sql.begin('isolation level repeatable read read only', (tx) =>
          exportSeed(tx, root, root, undefined, undefined, { dataset: 'full', dir }),
        );
        process.stdout.write(`seed:full: exported the full dataset to ${dir} (migration ${manifest.migration_id})\n`);
      } finally {
        await sql.end();
      }
    },
    loadFull: async (dir) => {
      const plan = prepareSeed({ ...defaultSeedPaths(root), seedDir: dir, dataset: 'full' });
      const sql = postgres(databaseUrl(root, 'LOADER_DATABASE_URL'), { max: 1, onnotice: () => {} });
      try {
        await sql.begin((tx) => loadSeed(tx, plan));
        const [counts] = await sql<{ company: number; document: number; explanation: number }[]>`
          select (select count(*)::int from register.company) as company,
                 (select count(*)::int from register.document) as document,
                 (select count(*)::int from register.explanation) as explanation
        `;
        process.stdout.write(
          `seed:full: loaded full: company ${counts?.company ?? 0}, document ${counts?.document ?? 0}, explanation ${counts?.explanation ?? 0}\n`,
        );
      } finally {
        await sql.end();
      }
    },
    say: (line) => process.stderr.write(`${line}\n`),
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  try {
    process.exitCode = await seedFull(process.cwd(), process.argv.slice(2), realSteps(process.cwd()));
  } catch (error) {
    const code = (error as { code?: unknown }).code;
    process.stderr.write(`seed:full: failed: ${(error as Error).message}${typeof code === 'string' ? ` (${code})` : ''}\n`);
    process.exitCode = 1;
  }
}
