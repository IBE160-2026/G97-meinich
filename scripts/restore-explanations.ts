// `pnpm restore:explanations [dir]` (issue #100): put a dump of
// register.explanation back after `pnpm seed`, which truncates the table.
//
// A dump is what `pnpm dump:explanations` writes (format in
// scripts/explanation-dump-format.ts). Without a directory, the dump under
// `.local/explanation-dumps/` whose manifest has the latest `at` is used.
//
//   1. No dump root and no directory named (a fresh clone has none): said,
//      nothing restored, exit 0, whatever the environment.
//   2. LOADER_DATABASE_URL must point at localhost or 127.0.0.1; any other
//      host is refused before a file is read. A named directory that is
//      missing, or a manifest that cannot be read, exits 1.
//   3. The directory used and the manifest's count are printed before any
//      connection, and the CSV's sha256 is checked against the manifest.
//   4. As `loader`, in one transaction with TimeZone UTC, in this order:
//      the dump's orgnrs missing from register.company are counted, and any
//      rolls back ("run `pnpm seed` … first", the count only, never an
//      orgnr); the CSV's rows are inserted with its own header as the column
//      list, except a row identical, in every column of that header, to the
//      stored row of its key, which is skipped (Story 5.5b, decision 6: the
//      seed holds the full run's rows, so a dump taken after it holds them
//      too); a stored key whose row differs (23505) rolls back and says to
//      run `pnpm seed` first; the count and md5 per (sample, status) of the
//      restored keys are recomputed, and any difference from the manifest
//      rolls back.
//   5. Then how many rows were inserted and skipped, each group's count and
//      md5, and the total, are printed.
//
// It only inserts: it deletes, updates and truncates nothing, and never
// deletes or writes a file.
//
// Run: node scripts/restore-explanations.ts [dir]   (from the repository root)
import { createHash } from 'node:crypto';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import postgres from 'postgres';
import {
  CSV_FILE,
  DUMP_ROOT,
  type Digests,
  DumpRefusal,
  type ExplanationKey,
  type ExplanationManifest,
  type FoundDump,
  csvKeys,
  digestLines,
  groupDigests,
  newestDump,
  nodeFs,
  readDump,
  sameDigests,
  type DumpFs,
} from './explanation-dump-format.ts';
import { assertLocal, headerColumns } from './restore-documents.ts';
import { setting } from './run-ingest.ts';
import { parseCsv, parseCsvCells } from './seed-format.ts';

/** A dump as the transaction restores it. */
export type ExplanationDump = {
  readonly columns: readonly string[];
  readonly bytes: Buffer;
  readonly keys: readonly ExplanationKey[];
  readonly manifest: ExplanationManifest;
};

/** Thrown, the transaction rolled back, when orgnrs of the dump are not companies; `count` absent for a 23503 from the copy. */
export class MissingCompanies extends Error {
  readonly count: number | undefined;
  constructor(count: number | undefined) {
    super(count === undefined ? 'orgnrs of the dump are not in register.company' : `${count} orgnr of the dump are not in register.company`);
    this.count = count;
  }
}

/** Thrown, the transaction rolled back, when the restored rows' digests differ from the manifest's. */
export class DigestMismatch extends Error {}

/** The restored rows' digests, and how many of the dump's rows were inserted and how many skipped as identical. */
export type Restored = Digests & { readonly inserted: number; readonly skipped: number };

export type RestoreExplanationsDb = {
  /** Restores in one transaction and returns the restored rows' digests; throws, having rolled back, on any failure. */
  readonly restore: (dump: ExplanationDump) => Promise<Restored>;
  readonly end: () => Promise<void>;
};

export type RestoreExplanationsDeps = {
  readonly root: string;
  readonly setting: (name: string) => string | undefined;
  readonly fs: DumpFs;
  readonly openDb: (url: string) => RestoreExplanationsDb;
  readonly out: (line: string) => void;
  readonly err: (line: string) => void;
};

/** A refusal from another module, as this command's. */
function refusing<T>(body: () => T): T {
  try {
    return body();
  } catch (error) {
    if (error instanceof DumpRefusal) throw error;
    throw new DumpRefusal((error as Error).message);
  }
}

const codeOf = (error: unknown): unknown => (error as { code?: unknown }).code;

export async function restoreExplanations(args: readonly string[], deps: RestoreExplanationsDeps): Promise<number> {
  const { out, err, fs } = deps;
  if (args.length > 1) {
    err('restore: give at most one dump directory');
    return 1;
  }
  const named = args[0];
  const root = path.resolve(deps.root, DUMP_ROOT);
  const noDump = `restore: no dump under ${DUMP_ROOT} (a fresh clone has none, and needs none); nothing restored.`;

  try {
    if (named === undefined && !fs.exists(root)) {
      out(noDump);
      return 0;
    }
    const url = refusing(() => {
      const value = deps.setting('LOADER_DATABASE_URL');
      assertLocal('LOADER_DATABASE_URL', value);
      return value;
    });

    let found: FoundDump | undefined;
    if (named === undefined) {
      found = newestDump(fs, root);
      if (found === undefined) {
        out(noDump);
        return 0;
      }
    } else {
      const dir = path.resolve(deps.root, named);
      if (!fs.exists(dir)) throw new DumpRefusal(`no dump directory at ${named}`);
      found = readDump(fs, dir);
    }
    const { dir, manifest } = found;
    const relative = path.relative(deps.root, dir);
    out(`restore: using ${relative} (${manifest.total.count} rows, dumped at ${manifest.at})`);

    const file = path.join(dir, CSV_FILE);
    if (!fs.exists(file)) throw new DumpRefusal(`${relative} has no ${CSV_FILE}`);
    const bytes = fs.readFile(file);
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    if (sha256 !== manifest.sha256) {
      throw new DumpRefusal(`${relative}/${CSV_FILE} has sha256 ${sha256}, its manifest ${manifest.sha256}: the file changed`);
    }
    const columns = refusing(() => headerColumns(CSV_FILE, bytes));
    const keys = refusing(() => csvKeys(parseCsv(bytes.toString('utf8'))));

    const db = deps.openDb(url);
    let digests: Restored;
    try {
      digests = await db.restore({ columns, bytes, keys, manifest });
    } catch (error) {
      if (error instanceof MissingCompanies) {
        const n = error.count === undefined ? 'Some' : String(error.count);
        err(`restore: rolled back, nothing restored: ${n} orgnr in the dump are not in register.company; run \`pnpm seed\` (and the step that loaded them) first.`);
        return 1;
      }
      if (codeOf(error) === '23505') {
        err(`restore: rolled back, nothing restored: a row of ${relative} is already stored with other values. Run \`pnpm seed\` first, then restore; a full-run row newer than the seed cannot be restored over it (export it with \`pnpm seed:export\` instead).`);
        return 1;
      }
      if (error instanceof DigestMismatch) {
        err(`restore: rolled back, nothing restored: ${error.message}`);
        return 1;
      }
      const code = codeOf(error);
      err(`restore: failed, rolled back, nothing restored: ${(error as Error).message}${typeof code === 'string' ? ` (${code})` : ''}`);
      return 1;
    } finally {
      await db.end();
    }
    out(`restore: restored ${relative} as loader: ${digests.inserted} rows inserted, ${digests.skipped} identical to the stored row, skipped.`);
    for (const line of digestLines('restore', digests)) out(line);
    return 0;
  } catch (error) {
    if (error instanceof DumpRefusal) {
      err(`restore: refused, nothing restored: ${error.message}`);
      return 1;
    }
    throw error;
  }
}

/** The count of the distinct orgnrs among `keys` that register.company does not hold. */
export async function missingCompanies(tx: postgres.TransactionSql, keys: readonly ExplanationKey[]): Promise<number> {
  const orgnrs = [...new Set(keys.map((k) => k.orgnr))];
  const [row] = await tx.unsafe<{ n: number }[]>(
    `select count(*)::int as n from unnest($1::text[]) as k(orgnr)
      where not exists (select 1 from register.company c where c.orgnr = k.orgnr)`,
    [orgnrs],
  );
  if (row === undefined) throw new Error('restore: the missing-company count returned no row');
  return row.n;
}

const quoteIdent = (name: string): string => `"${name.replaceAll('"', '""')}"`;

/**
 * The dump's records as the table's columns read them, as COPY … (FORMAT csv)
 * would: an unquoted empty field is NULL, a quoted one (`""`) an empty text.
 */
function dumpRecords(dump: ExplanationDump): Record<string, string | null>[] {
  const [header, ...rows] = parseCsvCells(dump.bytes.toString('utf8'));
  if (header === undefined || header.map((cell) => cell.value).join(',') !== dump.columns.join(',')) {
    throw new Error('restore: the header of the dump is not its columns');
  }
  return rows.map((cells, at) => {
    if (cells.length !== dump.columns.length) throw new Error(`restore: row ${at + 1} has ${cells.length} fields, the header ${dump.columns.length}`);
    return Object.fromEntries(dump.columns.map((column, i) => [column, cells[i]?.value === '' && cells[i]?.quoted !== true ? null : (cells[i]?.value ?? null)]));
  });
}

/**
 * Inserts the dump's rows, each with only the dump's columns, except a row
 * identical in every one of them to the stored row of its key (Story 5.5b,
 * decision 6). A stored key whose row differs is inserted too, so the
 * primary key refuses it with 23505. Returns how many were inserted.
 */
async function insertNew(tx: postgres.TransactionSql, dump: ExplanationDump): Promise<number> {
  const columns = dump.columns.map(quoteIdent);
  const stored = columns.map((column) => `s.${column}`).join(', ');
  const dumped = columns.map((column) => `d.${column}`).join(', ');
  const inserted = await tx.unsafe(
    `with d as (select * from json_populate_recordset(null::register.explanation, $1::text::json))
     insert into register.explanation (${columns.join(', ')})
     select ${dumped} from d
      where not exists (
        select 1 from register.explanation s
         where s.orgnr = d.orgnr and s.sample = d.sample and (${stored}) is not distinct from (${dumped}))`,
    [JSON.stringify(dumpRecords(dump))],
  );
  return inserted.count;
}

/**
 * The restore in the caller's transaction: missing companies, the insert of
 * every row not already stored as it is, the digest check. The CLI wraps it
 * in one sql.begin; the database test in a transaction it rolls back
 * (test/db/restore-explanations.test.ts).
 */
export async function restoreExplanationsInto(tx: postgres.TransactionSql, dump: ExplanationDump): Promise<Restored> {
  await tx.unsafe(`SET LOCAL TimeZone = 'UTC'`);
  await tx.unsafe(`SET LOCAL client_encoding = 'UTF8'`);
  const missing = await missingCompanies(tx, dump.keys);
  if (missing > 0) throw new MissingCompanies(missing);
  let inserted: number;
  try {
    inserted = await insertNew(tx, dump);
  } catch (error) {
    if (codeOf(error) === '23503') throw new MissingCompanies(undefined);
    throw error;
  }
  const digests = await groupDigests(tx, dump.columns, dump.keys);
  if (!sameDigests(digests, dump.manifest)) {
    throw new DigestMismatch(
      `the restored rows differ from the manifest: ${digests.total.count} rows, md5 ${digests.total.md5}; the manifest ${dump.manifest.total.count} rows, md5 ${dump.manifest.total.md5}`,
    );
  }
  return { ...digests, inserted, skipped: dump.keys.length - inserted };
}

/** The local database as `loader`. */
function loaderDb(url: string): RestoreExplanationsDb {
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  return {
    restore: (dump) => sql.begin((tx) => restoreExplanationsInto(tx, dump)) as Promise<Restored>,
    end: () => sql.end(),
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const root = process.cwd();
  process.exitCode = await restoreExplanations(process.argv.slice(2), {
    root,
    setting: (name) => setting(root, name),
    fs: nodeFs,
    openDb: loaderDb,
    out: (line) => process.stdout.write(`${line}\n`),
    err: (line) => process.stderr.write(`${line}\n`),
  });
}
