// `pnpm seed:full [--documents <file>] [--out <dir>]`: build the full seed
// locally and load it (Story 5.7; FR-73; technical note AD-9, AD-16).
//
// A wrapper over the existing batch steps and loader; it adds no step of its
// own. With `--documents <file>` it first checks the list's form with
// `pnpm ingest --check-list <file>` (step 1's own list rules, no database,
// no derive; Story 5.9, L599): a malformed list stops it before step 1
// below, with nothing changed. Whether each orgnr is a stored company with a
// covered primary code can be checked only after steps 2 and 3, so step 4
// still refuses such an orgnr there. Then, in this order (spec decision 7b):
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
//    One failure of it is tolerated, and only that one (Meinich, 2026-12-10):
//    the withdrawal check's `bulk_absent_share_exceeded`. The seed's
//    companies were read weeks earlier, and about 1 % of them leave the
//    register's bulk file in six weeks, so the check (max_absent_share 0.01
//    in ingest/config.toml, unchanged) stops every seed:full a grader runs.
//    When the plain run exits non-zero, seed:full reads run.step1 as
//    `ingest`, read-only (`reader` has no access to schema `run`), and goes
//    on only when derive exited 0, step 1 exited 1, exactly one record was
//    started since seed:full began, a plain run, ended without an
//    exception, and its failures are exactly that one withdrawal failure
//    (`toleratedWithdrawal`). It then says so on stderr and in its last
//    line: the check was skipped, no company was deleted, and the absent
//    companies stay in the full dataset. Anything else stops it as before.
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
import { type IngestOutcome, runIngest, setting } from './run-ingest.ts';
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

/** One run.step1 row as seed:full reads it after a failed plain ingest; `failures` is the jsonb as read. */
export type Step1Record = {
  readonly id: string;
  readonly mode: string;
  readonly ended: boolean;
  readonly error: string | null;
  readonly failures: unknown;
};

/** The one step-1 failure seed:full goes on after (Meinich, 2026-12-10), as run.py writes its reason. */
export const TOLERATED_REASON = 'bulk_absent_share_exceeded: ';

/**
 * Whether a failed plain ingest is the one tolerated case: derive ran and exited 0, step 1 exited 1, exactly one
 * run.step1 record was started since seed:full began, a plain run that ended without an exception, whose failures
 * are exactly one, the withdrawal check's `bulk_absent_share_exceeded` with no orgnr. Then `tolerated` is the
 * reason's text after its code (the counts and the share); otherwise `stop` says which condition failed. A failure's
 * reason is never printed whole, only its stage and code, since another reason can name an orgnr.
 */
export function toleratedWithdrawal(
  outcome: IngestOutcome,
  records: readonly Step1Record[],
): { readonly tolerated: string; readonly id: string } | { readonly stop: string } {
  if (outcome.step1 === null) return { stop: 'step 1 did not run' };
  if (outcome.derived !== 0) return { stop: `pnpm derive ${outcome.derived === null ? 'did not run' : `failed (exit ${outcome.derived})`}` };
  if (outcome.step1 !== 1) return { stop: `step 1 exited ${outcome.step1}` };
  if (records.length !== 1) return { stop: `${records.length} run.step1 records were started by this run, not one` };
  const [record] = records as readonly [Step1Record];
  if (record.mode !== 'plain') return { stop: `run.step1 id ${record.id} is a ${record.mode} run, not plain` };
  if (!record.ended) return { stop: `run.step1 id ${record.id} has not ended` };
  if (record.error !== null) return { stop: `run.step1 id ${record.id} ended in an exception` };
  const failures = record.failures;
  if (!Array.isArray(failures)) return { stop: `run.step1 id ${record.id}: its failures are unreadable` };
  if (failures.length !== 1) return { stop: `run.step1 id ${record.id} holds ${failures.length} failures, not one` };
  const failure: unknown = failures[0];
  if (typeof failure !== 'object' || failure === null) return { stop: `run.step1 id ${record.id}: its failure is unreadable` };
  const { orgnr, stage, reason } = failure as { orgnr?: unknown; stage?: unknown; reason?: unknown };
  const code = typeof reason === 'string' ? reason.split(':')[0] : 'unreadable';
  if (stage !== 'withdrawal' || orgnr !== null || typeof reason !== 'string' || !reason.startsWith(TOLERATED_REASON)) {
    return { stop: `run.step1 id ${record.id}: its one failure is stage ${String(stage)}, ${code}, not the withdrawal check's bulk_absent_share_exceeded` };
  }
  return { tolerated: reason.slice(TOLERATED_REASON.length), id: record.id };
}

/** What seed:full runs, passed in so a test can replace each step. Each exit code is 0 on success. */
export type SeedFullSteps = {
  /** Whether git ignores `dir` (git check-ignore). */
  readonly isIgnored: (dir: string) => boolean;
  /** How many rows register.explanation holds. */
  readonly explanationRows: () => Promise<number>;
  readonly dumpExplanations: () => number;
  readonly seed: () => number;
  /** scripts/run-ingest.ts's runIngest: step 1 in Docker, then derive (none after `--check-list`), with both codes. */
  readonly ingest: (argv: readonly string[]) => IngestOutcome;
  /** The newest run.step1 id, or null for an empty table; read as `ingest`, read-only, before anything runs. */
  readonly step1Baseline: () => Promise<string | null>;
  /** Every run.step1 record with an id above `baseline`, oldest first; read as `ingest`, read-only. */
  readonly step1RunsSince: (baseline: string | null) => Promise<readonly Step1Record[]>;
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
    // The list's form, by step 1's own rules, before anything changes (decision 8).
    const listChecked = steps.ingest(['--check-list', args.documents]);
    if (listChecked.exit !== 0) {
      // step1 null: the runner stopped before step 1 ran (the image did not build, Docker is not running).
      steps.say(
        listChecked.step1 === null
          ? `seed:full: refused, nothing changed: the list check did not run (exit ${listChecked.exit}); its reason is above`
          : `seed:full: refused, nothing changed: --documents ${args.documents} is not a well-formed document list ` +
              `(pnpm ingest --check-list exited ${listChecked.exit}; step 1's reason is above)`,
      );
      return listChecked.exit;
    }
  }
  const out = path.resolve(root, args.out);

  // The run.step1 records this run will start lie above this id (step 3's tolerated failure).
  let baseline: string | null;
  try {
    baseline = await steps.step1Baseline();
  } catch (error) {
    steps.say(`seed:full: refused, nothing run: run.step1 could not be read as ingest (${messageOf(error)})`);
    return 1;
  }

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
  // One failure is tolerated, the withdrawal check's bulk_absent_share_exceeded, and said; anything else stops.
  const ingested = steps.ingest([]);
  let skipped: string | null = null;
  if (ingested.exit !== 0) {
    let verdict: ReturnType<typeof toleratedWithdrawal>;
    try {
      verdict = toleratedWithdrawal(ingested, await steps.step1RunsSince(baseline));
    } catch (error) {
      verdict = { stop: `run.step1 could not be read (${messageOf(error)})` };
    }
    if ('stop' in verdict) {
      steps.say(`seed:full: pnpm ingest failed (exit ${ingested.exit}); not the one tolerated failure: ${verdict.stop}; ${AFTER_SEED}`);
      return ingested.exit;
    }
    skipped =
      `the plain ingest's withdrawal check was skipped (run.step1 id ${verdict.id}: ${verdict.tolerated}); ` +
      'no company was deleted, so the companies absent from the bulk file stay in the full dataset';
    steps.say(`seed:full: pnpm ingest exited ${ingested.exit} with one failure, tolerated: ${skipped}; continuing`);
  }
  // 4. Documents only for a list the user gives.
  if (args.documents !== undefined) {
    const read = steps.ingest(['--documents', args.documents]).exit;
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
    `seed:full: loaded the full dataset from ${args.out}; no explanation is loaded, and new classifications need pnpm classify, run separately with a key` +
      (skipped === null ? '' : `; ${skipped}`),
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

/** The newest run.step1 id as text (bigint), or null for an empty table. */
export async function readStep1Baseline(sql: postgres.Sql | postgres.TransactionSql): Promise<string | null> {
  const [row] = await sql<{ id: string | null }[]>`select max(id)::text as id from run.step1`;
  return row?.id ?? null;
}

/** Every run.step1 record with an id above `baseline` (all of them for null), oldest first. */
export async function readStep1RunsSince(
  sql: postgres.Sql | postgres.TransactionSql,
  baseline: string | null,
): Promise<readonly Step1Record[]> {
  return sql<Step1Record[]>`
    select id::text as id, mode, ended_at is not null as ended, error, failures
    from run.step1
    where id > ${baseline ?? '0'}::bigint
    order by id
  `;
}

/**
 * run.step1 as `ingest`, read-only, as scripts/compare-seed-documents.ts reads it: `reader` has no access to schema
 * `run`, and seed:full only reads it.
 */
export async function withStep1Reader<T>(root: string, read: (sql: postgres.Sql) => Promise<T>): Promise<T> {
  const sql = postgres(databaseUrl(root, 'INGEST_DATABASE_URL'), {
    max: 1,
    onnotice: () => {},
    connection: { default_transaction_read_only: true },
  });
  try {
    return await read(sql);
  } finally {
    await sql.end();
  }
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
    ingest: (argv) => runIngest(root, argv),
    step1Baseline: () => withStep1Reader(root, readStep1Baseline),
    step1RunsSince: (baseline) => withStep1Reader(root, (sql) => readStep1RunsSince(sql, baseline)),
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
