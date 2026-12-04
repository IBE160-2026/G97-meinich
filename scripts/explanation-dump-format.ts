// The local dump of register.explanation (issue #100): its directory layout,
// its manifest, and the digest both `pnpm dump:explanations` and
// `pnpm restore:explanations` compute over the rows.
//
// `pnpm seed` truncates register.explanation and loads the committed
// full-run rows (since Story 5.5b), so a sample run's rows, and full-run
// rows newer than the seed, live only in the local database. A dump is one directory under
// `.local/explanation-dumps/<UTC yyyymmddThhmmssZ>/` holding:
//
//   - explanation.csv: `COPY (SELECT * … ORDER BY orgnr, sample) TO STDOUT
//     (FORMAT csv, HEADER)`;
//   - manifest.json: `at` (ISO 8601, UTC), the CSV's sha256, and `count` and
//     `md5` for the whole table (`total`) and per (sample, status) (`groups`).
//
// The md5 is the expression of the scratch dumps of Stories 4.3b and 4.4
// (`md5(coalesce(string_agg(row_to_json(x)::text, E'\n' ORDER BY orgnr,
// sample), ''))`), so a total stays comparable with their manifests. It reads
// timestamptz through row_to_json, which depends on the session's TimeZone,
// so every digest is taken with TimeZone set to UTC in its transaction.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import type postgres from 'postgres';

/** Where dumps are written, relative to the repository root. */
export const DUMP_ROOT = '.local/explanation-dumps';
export const CSV_FILE = 'explanation.csv';
export const MANIFEST_FILE = 'manifest.json';

export type Digest = { readonly count: number; readonly md5: string };
export type GroupDigest = Digest & { readonly sample: boolean; readonly status: string };
export type Digests = { readonly total: Digest; readonly groups: readonly GroupDigest[] };
export type ExplanationManifest = Digests & { readonly at: string; readonly sha256: string };

/** A dump found on disk: its directory (absolute) and its manifest. */
export type FoundDump = { readonly dir: string; readonly manifest: ExplanationManifest };

/** A key of register.explanation. */
export type ExplanationKey = { readonly orgnr: string; readonly sample: boolean };

/** A refusal: said on stderr, nothing written. */
export class DumpRefusal extends Error {}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const MD5 = /^[0-9a-f]{32}$/;
const SHA256 = /^[0-9a-f]{64}$/;

function parseDigest(where: string, raw: unknown): Digest {
  if (!isRecord(raw)) throw new DumpRefusal(`${where}: not an object`);
  const { count, md5 } = raw;
  if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0) {
    throw new DumpRefusal(`${where}: count is not a non-negative integer`);
  }
  if (typeof md5 !== 'string' || !MD5.test(md5)) throw new DumpRefusal(`${where}: md5 is not 32 hex digits`);
  return { count, md5 };
}

/** manifest.json's content, checked field by field; `file` names it in a refusal. */
export function parseManifest(file: string, text: string): ExplanationManifest {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (error) {
    throw new DumpRefusal(`${file}: cannot be read as JSON (${(error as Error).message})`);
  }
  if (!isRecord(json)) throw new DumpRefusal(`${file}: not an object`);
  const { at, sha256, total, groups } = json;
  if (typeof at !== 'string' || Number.isNaN(Date.parse(at)) || !at.endsWith('Z')) {
    throw new DumpRefusal(`${file}: at is not an ISO 8601 UTC time`);
  }
  if (typeof sha256 !== 'string' || !SHA256.test(sha256)) throw new DumpRefusal(`${file}: sha256 is not 64 hex digits`);
  if (!Array.isArray(groups)) throw new DumpRefusal(`${file}: groups is not an array`);
  const parsedGroups = groups.map((raw: unknown, index): GroupDigest => {
    const where = `${file}: groups[${index}]`;
    const digest = parseDigest(where, raw);
    const { sample, status } = raw as Record<string, unknown>;
    if (typeof sample !== 'boolean') throw new DumpRefusal(`${where}: sample is not a boolean`);
    if (typeof status !== 'string' || status === '') throw new DumpRefusal(`${where}: status is not a string`);
    return { sample, status, ...digest };
  });
  const parsedTotal = parseDigest(`${file}: total`, total);
  const sum = parsedGroups.reduce((n, g) => n + g.count, 0);
  if (sum !== parsedTotal.count) throw new DumpRefusal(`${file}: the groups hold ${sum} rows, the total ${parsedTotal.count}`);
  return { at, sha256, total: parsedTotal, groups: parsedGroups };
}

/** The file system as newestDump reads it. */
export type DumpFs = {
  readonly exists: (file: string) => boolean;
  readonly isDirectory: (file: string) => boolean;
  readonly list: (dir: string) => readonly string[];
  readonly readFile: (file: string) => Buffer;
};

export const nodeFs: DumpFs = {
  exists: existsSync,
  isDirectory: (file) => statSync(file).isDirectory(),
  list: (dir) => readdirSync(dir),
  readFile: (file) => readFileSync(file),
};

/** The dump in `dir`; refuses one without a readable manifest. */
export function readDump(fs: DumpFs, dir: string): FoundDump {
  const file = path.join(dir, MANIFEST_FILE);
  if (!fs.exists(file)) throw new DumpRefusal(`${file} is missing: an incomplete dump? Inspect it; nothing is deleted.`);
  let text: string;
  try {
    text = fs.readFile(file).toString('utf8');
  } catch (error) {
    throw new DumpRefusal(`${file}: cannot be read (${(error as Error).message})`);
  }
  return { dir, manifest: parseManifest(file, text) };
}

/**
 * The dump under `root` whose manifest has the latest `at`, or undefined when
 * the root is missing or holds no directory. Every directory's manifest is
 * read, but a hidden directory's (a partial write), and one that is missing
 * or cannot be read or parsed refuses: a damaged dump must not make an
 * older one look newest.
 */
export function newestDump(fs: DumpFs, root: string): FoundDump | undefined {
  if (!fs.exists(root)) return undefined;
  let newest: FoundDump | undefined;
  for (const name of [...fs.list(root)].sort()) {
    const dir = path.join(root, name);
    // A hidden directory is a dump's partial write (scripts/dump-explanations.ts), never a dump.
    if (name.startsWith('.') || !fs.isDirectory(dir)) continue;
    const dump = readDump(fs, dir);
    if (newest === undefined || Date.parse(dump.manifest.at) > Date.parse(newest.manifest.at)) newest = dump;
  }
  return newest;
}

/** The directory name of a dump taken at `at`: UTC yyyymmddThhmmssZ. */
export function dumpDirName(at: Date): string {
  return at.toISOString().replace(/\.\d{3}Z$/, 'Z').replaceAll('-', '').replaceAll(':', '');
}

/** True when two digests agree on the total and on every group, in order. */
export function sameDigests(a: Digests, b: Digests): boolean {
  const key = (d: Digests): string =>
    JSON.stringify([d.total.count, d.total.md5, d.groups.map((g) => [g.sample, g.status, g.count, g.md5])]);
  return key(a) === key(b);
}

/** The keys (orgnr, sample) of a dump's CSV, from its own header's columns. */
export function csvKeys(rows: readonly (readonly string[])[]): ExplanationKey[] {
  const [header, ...body] = rows;
  if (header === undefined) throw new DumpRefusal(`${CSV_FILE} is empty: it has no header`);
  const orgnrAt = header.indexOf('orgnr');
  const sampleAt = header.indexOf('sample');
  if (orgnrAt === -1 || sampleAt === -1) throw new DumpRefusal(`${CSV_FILE}: the header has no orgnr or no sample column`);
  return body.map((row, index) => {
    const orgnr = row[orgnrAt];
    const sample = row[sampleAt];
    if (orgnr === undefined || orgnr === '' || (sample !== 't' && sample !== 'f')) {
      throw new DumpRefusal(`${CSV_FILE}: row ${index + 2} has no orgnr or no sample of t or f`);
    }
    return { orgnr, sample: sample === 't' };
  });
}

const DIGEST = `count(*)::int as count, md5(coalesce(string_agg(row_to_json(x)::text, E'\\n' order by x.orgnr, x.sample), '')) as md5`;

/**
 * Count and md5 of register.explanation, total and per (sample, status), in
 * the caller's transaction, with TimeZone set to UTC for the rest of it.
 *
 * row_to_json reads only `columns`, in their order: the dump passes its
 * CSV's header (every column, in table order, so the total equals the
 * 4.3b/4.4 expression), and the restore the dump's header, so a column a
 * later migration added does not change the digest of an older dump's rows.
 * With `keys`, only those rows (the restore's check of what it copied).
 */
export async function groupDigests(
  tx: postgres.TransactionSql,
  columns: readonly string[],
  keys?: readonly ExplanationKey[],
): Promise<Digests> {
  for (const column of columns) {
    if (!/^[a-z_][a-z0-9_]*$/.test(column)) throw new DumpRefusal(`column "${column}" is not a plain name`);
  }
  for (const needed of ['orgnr', 'sample', 'status']) {
    if (!columns.includes(needed)) throw new DumpRefusal(`the columns hold no ${needed}`);
  }
  await tx.unsafe(`SET LOCAL TimeZone = 'UTC'`);
  const rows = `(select ${columns.map((c) => `"${c}"`).join(', ')} from register.explanation) x`;
  const from =
    keys === undefined
      ? rows
      : `${rows} join unnest($1::text[], $2::text[]) as k(orgnr, sample) on x.orgnr = k.orgnr and x.sample = k.sample::boolean`;
  // The samples go as text: postgres.js 3.4.9 sends a boolean array the
  // server cannot cast to boolean[].
  const params = keys === undefined ? [] : [keys.map((k) => k.orgnr), keys.map((k) => (k.sample ? 'true' : 'false'))];
  const [total] = await tx.unsafe<Digest[]>(`select ${DIGEST} from ${from}`, params);
  if (total === undefined) throw new Error('groupDigests: the total query returned no row');
  const groups = await tx.unsafe<GroupDigest[]>(
    `select x.sample, x.status, ${DIGEST} from ${from} group by x.sample, x.status order by x.sample, x.status`,
    params,
  );
  return {
    total: { count: total.count, md5: total.md5 },
    groups: groups.map((g) => ({ sample: g.sample, status: g.status, count: g.count, md5: g.md5 })),
  };
}

/** The lines both commands print: one per group and the total, counts and digests only. */
export function digestLines(prefix: string, digests: Digests): string[] {
  return [
    ...digests.groups.map((g) => `${prefix}: ${g.sample ? 'sample' : 'full run'} ${g.status}: ${g.count} rows, md5 ${g.md5}`),
    `${prefix}: total ${digests.total.count} rows, md5 ${digests.total.md5}`,
  ];
}
