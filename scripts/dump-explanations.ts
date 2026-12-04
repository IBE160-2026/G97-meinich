// `pnpm dump:explanations [--allow-fewer]` (issue #100): write
// register.explanation to a new local dump, before `pnpm seed` truncates it.
//
// The rows cost a model run to make. Since Story 5.5b the committed seed
// holds the full run's rows; a sample run's rows, and full-run rows newer
// than the seed, live only in the local database and a dump. The format is scripts/explanation-dump-format.ts's:
// `.local/explanation-dumps/<UTC yyyymmddThhmmssZ>/` with explanation.csv and
// manifest.json. `pnpm restore:explanations` puts a dump back.
//
//   1. READER_DATABASE_URL must point at localhost or 127.0.0.1; any other
//      host is refused before a file is read or written.
//   2. Every manifest under the root is read first; one that cannot be read
//      or parsed refuses the dump.
//   3. As `reader`, in one read-only repeatable-read transaction with
//      TimeZone UTC, the CSV and the digests are read from one snapshot,
//      the digests over the CSV's header columns.
//   4. Guards, against the dump whose manifest has the latest `at`:
//      - an empty table is refused, always;
//      - fewer rows than that dump are refused unless `--allow-fewer`;
//      - a total md5 equal to that dump's writes nothing, names the dump,
//        and exits 0, unless that dump's CSV is missing or no longer has its
//        manifest's sha256: then a new dump is written, and it says why.
//   5. A dump directory that exists is refused. Both files are written,
//      with `wx`, into a hidden `.<name>.partial` directory created without
//      `recursive`, which is renamed to `<name>` only after both are
//      written; a failed write leaves only the partial directory, which it
//      names and does not delete, and which no later dump or restore reads.
//
// It prints counts and digests only, never an orgnr or a text. It deletes and
// overwrites nothing, and writes nothing to the database.
//
// Run: node scripts/dump-explanations.ts [--allow-fewer]   (from the repository root)
import { createHash } from 'node:crypto';
import { mkdirSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import postgres from 'postgres';
import {
  CSV_FILE,
  DUMP_ROOT,
  type DumpFs,
  DumpRefusal,
  type Digests,
  type ExplanationManifest,
  MANIFEST_FILE,
  digestLines,
  dumpDirName,
  groupDigests,
  newestDump,
  nodeFs,
} from './explanation-dump-format.ts';
import { assertLocal, headerColumns } from './restore-documents.ts';
import { setting } from './run-ingest.ts';

/** What the dump reads from the database, from one snapshot. */
export type DumpRead = { readonly csv: Buffer; readonly digests: Digests };

export type DumpDb = {
  readonly read: () => Promise<DumpRead>;
  readonly end: () => Promise<void>;
};

export type DumpDeps = {
  readonly root: string;
  readonly setting: (name: string) => string | undefined;
  readonly fs: DumpFs;
  /** mkdir; `recursive` only for the root. */
  readonly mkdir: (dir: string, recursive: boolean) => void;
  /** Writes a new file; throws if it exists (`wx`). */
  readonly writeNew: (file: string, bytes: Buffer | string) => void;
  /** Renames a directory. */
  readonly rename: (from: string, to: string) => void;
  readonly openDb: (url: string) => DumpDb;
  readonly now: () => Date;
  readonly out: (line: string) => void;
  readonly err: (line: string) => void;
};

/** assertLocal's refusal, as this command's, worded for a dump. */
function local(name: string, url: string | undefined): string {
  try {
    assertLocal(name, url);
    return url;
  } catch (error) {
    throw new DumpRefusal((error as Error).message.replace('restores only into a local database', 'dumps only from a local database'));
  }
}

export async function dumpExplanations(args: readonly string[], deps: DumpDeps): Promise<number> {
  const { out, err } = deps;
  const allowFewer = args.includes('--allow-fewer');
  const unknown = args.filter((a) => a !== '--allow-fewer');
  if (unknown.length > 0) {
    err(`dump: unknown argument ${unknown.join(' ')}; the only one is --allow-fewer`);
    return 1;
  }
  try {
    const url = local('READER_DATABASE_URL', deps.setting('READER_DATABASE_URL'));
    const root = path.resolve(deps.root, DUMP_ROOT);
    const newest = newestDump(deps.fs, root);

    const db = deps.openDb(url);
    let read: DumpRead;
    try {
      read = await db.read();
    } finally {
      await db.end();
    }
    const { total } = read.digests;

    if (total.count === 0) throw new DumpRefusal('register.explanation is empty; nothing to dump (run `pnpm seed` lost it? restore a dump first)');
    if (newest !== undefined) {
      const relative = path.relative(deps.root, newest.dir);
      if (total.md5 === newest.manifest.total.md5) {
        const intact = csvIntact(deps.fs, newest.dir, newest.manifest.sha256);
        if (intact === true) {
          out(`dump: the table is identical to ${relative} (${total.count} rows, md5 ${total.md5}); nothing written.`);
          return 0;
        }
        out(`dump: the table is identical to ${relative}, but its ${CSV_FILE} ${intact}; writing a new dump.`);
      }
      if (total.count < newest.manifest.total.count && !allowFewer) {
        throw new DumpRefusal(
          `the table holds ${total.count} rows, fewer than the ${newest.manifest.total.count} of ${relative}; give --allow-fewer to dump it anyway`,
        );
      }
    }

    const at = deps.now();
    const name = dumpDirName(at);
    const dir = path.join(root, name);
    const relative = path.relative(deps.root, dir);
    // Both files go into a hidden partial directory, renamed to its name
    // only once both are written: a failed write leaves no directory that
    // looks like a dump (newestDump skips names starting with ".").
    const partial = path.join(root, `.${name}.partial`);
    const partialRelative = path.relative(deps.root, partial);
    if (deps.fs.exists(dir)) throw new DumpRefusal(`cannot create ${relative}: it exists`);
    deps.mkdir(root, true);
    try {
      deps.mkdir(partial, false);
    } catch (error) {
      throw new DumpRefusal(`cannot create ${partialRelative}: ${(error as Error).message}`);
    }
    const manifest: ExplanationManifest = {
      at: at.toISOString(),
      sha256: createHash('sha256').update(read.csv).digest('hex'),
      total: read.digests.total,
      groups: read.digests.groups,
    };
    try {
      deps.writeNew(path.join(partial, CSV_FILE), read.csv);
      deps.writeNew(path.join(partial, MANIFEST_FILE), `${JSON.stringify(manifest, null, 1)}\n`);
      if (deps.fs.exists(dir)) throw new Error(`${relative} exists`);
      deps.rename(partial, dir);
    } catch (error) {
      throw new DumpRefusal(
        `cannot write ${relative}: ${(error as Error).message}; the partial directory ${partialRelative} is left behind, nothing deleted`,
      );
    }
    out(`dump: wrote ${relative} (${CSV_FILE}, ${MANIFEST_FILE}), sha256 ${manifest.sha256}`);
    for (const line of digestLines('dump', read.digests)) out(line);
    return 0;
  } catch (error) {
    if (error instanceof DumpRefusal) {
      err(`dump: refused, no dump written: ${error.message}`);
      return 1;
    }
    throw error;
  }
}

/** One read-only repeatable-read transaction with TimeZone UTC: the dump's snapshot. */
export function dumpTransaction<T>(sql: postgres.Sql, body: (tx: postgres.TransactionSql) => Promise<T>): Promise<T> {
  return sql.begin('isolation level repeatable read read only', async (tx) => {
    await tx.unsafe(`SET LOCAL TimeZone = 'UTC'`);
    await tx.unsafe(`SET LOCAL client_encoding = 'UTF8'`);
    return body(tx);
  }) as Promise<T>;
}

/** register.explanation as CSV with a header, ordered by its key, in the caller's transaction. */
export async function copyExplanationsOut(tx: postgres.TransactionSql): Promise<Buffer> {
  const stream = await tx
    .unsafe(`COPY (SELECT * FROM register.explanation ORDER BY orgnr, sample) TO STDOUT (FORMAT csv, HEADER)`)
    .readable();
  // Flowing mode, as scripts/seed-export.ts's copyOut: postgres.js 3.4.9 can
  // leave the socket paused after a backpressured last chunk otherwise.
  const chunks: Buffer[] = [];
  await new Promise<void>((resolve, reject) => {
    stream.on('data', (chunk: Uint8Array) => chunks.push(Buffer.from(chunk)));
    stream.on('end', resolve);
    stream.on('error', reject);
  });
  return Buffer.concat(chunks);
}

/**
 * The dump's read: the CSV and its digests from one snapshot, the digests
 * over the CSV's own header columns. `probe` runs inside the transaction
 * (test/db/restore-explanations.test.ts checks its settings there).
 */
export function readExplanations(sql: postgres.Sql, probe?: (tx: postgres.TransactionSql) => Promise<void>): Promise<DumpRead> {
  return dumpTransaction(sql, async (tx) => {
    if (probe !== undefined) await probe(tx);
    const csv = await copyExplanationsOut(tx);
    const digests = await groupDigests(tx, headerColumns(CSV_FILE, csv));
    return { csv, digests };
  });
}

/** The local database as `reader`. */
function readerDb(url: string): DumpDb {
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  return {
    read: () => readExplanations(sql),
    end: () => sql.end(),
  };
}

/** True when `dir`'s CSV exists and has `sha256`; otherwise what is wrong with it. */
function csvIntact(fs: DumpFs, dir: string, sha256: string): true | string {
  const file = path.join(dir, CSV_FILE);
  if (!fs.exists(file)) return 'is missing';
  const actual = createHash('sha256').update(fs.readFile(file)).digest('hex');
  return actual === sha256 ? true : `has sha256 ${actual}, not its manifest's`;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const root = process.cwd();
  process.exitCode = await dumpExplanations(process.argv.slice(2), {
    root,
    setting: (name) => setting(root, name),
    fs: nodeFs,
    mkdir: (dir, recursive) => {
      mkdirSync(dir, { recursive });
    },
    writeNew: (file, bytes) => writeFileSync(file, bytes, { flag: 'wx' }),
    rename: renameSync,
    openDb: readerDb,
    now: () => new Date(),
    out: (line) => process.stdout.write(`${line}\n`),
    err: (line) => process.stderr.write(`${line}\n`),
  });
}
