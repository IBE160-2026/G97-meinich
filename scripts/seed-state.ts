// `node scripts/seed-state.ts <out.json>` and
// `node scripts/seed-state.ts --compare <a.json> <b.json>` (Story 5.7; FR-73,
// "seed load twice = same state").
//
// The first form writes, for every table in schema register (plain and
// partitioned, as the loader truncates them), its row count and the md5 of
// its rows as text in byte order, read as `loader` in one read-only
// transaction. The second compares two such files and exits 1, naming each
// table that differs, when they are not equal. CI writes one after each
// `pnpm seed` and compares them, so a second load that leaves another state
// fails the run.
//
// Every column takes part. The spec names `register.dataset.loaded_at` as the
// one column to leave out; the table has no such column (its columns are id,
// dataset, format_version, migration_id and manifest, all from the manifest),
// and no register column has a default the load fills in, so nothing is
// left out. A column added later that a load fills with the time would make
// the two digests differ, and this check would say so.
//
// Totals only: a count and a digest per table, no row.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import postgres from 'postgres';
import { setting } from './run-ingest.ts';
import { compareBytes } from './seed-format.ts';

export type TableState = { readonly rows: number; readonly md5: string };
export type SeedState = Readonly<Record<string, TableState>>;

/** The state of every register table, read in the caller's transaction. */
export async function readSeedState(tx: postgres.TransactionSql): Promise<SeedState> {
  const tables = await tx<{ name: string }[]>`
    select c.relname as name
    from pg_catalog.pg_class c
    where c.relnamespace = 'register'::regnamespace and c.relkind in ('r', 'p')
  `;
  const names = tables.map((t) => t.name).sort(compareBytes);
  const state: Record<string, TableState> = {};
  for (const name of names) {
    const quoted = `"${name.replaceAll('"', '""')}"`;
    const [row] = await tx.unsafe<{ n: string; md5: string }[]>(
      `select count(*)::text as n, md5(coalesce(string_agg(t::text, E'\\n' order by t::text collate "C"), '')) as md5 from register.${quoted} t`,
    );
    if (row === undefined) throw new Error(`register.${name}: no digest row`);
    state[name] = { rows: Number.parseInt(row.n, 10), md5: row.md5 };
  }
  return state;
}

/** The tables whose state differs between two reads, or that only one holds, in byte order. */
export function differences(a: SeedState, b: SeedState): string[] {
  const names = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort(compareBytes);
  return names.filter((name) => {
    const x = a[name];
    const y = b[name];
    return x === undefined || y === undefined || x.rows !== y.rows || x.md5 !== y.md5;
  });
}

function parseState(file: string): SeedState {
  const value: unknown = JSON.parse(readFileSync(file, 'utf8'));
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error(`${file}: not an object`);
  const state: Record<string, TableState> = {};
  for (const [name, entry] of Object.entries(value)) {
    const e = entry as { rows?: unknown; md5?: unknown };
    if (typeof e.rows !== 'number' || typeof e.md5 !== 'string') throw new Error(`${file}: ${name} is not {rows, md5}`);
    state[name] = { rows: e.rows, md5: e.md5 };
  }
  if (Object.keys(state).length === 0) throw new Error(`${file}: no table`);
  return state;
}

export async function main(root: string, args: readonly string[]): Promise<number> {
  if (args[0] === '--compare') {
    const [, a, b] = args;
    if (a === undefined || b === undefined || args.length !== 3) {
      process.stderr.write('seed-state: usage: --compare <a.json> <b.json>\n');
      return 1;
    }
    const diff = differences(parseState(a), parseState(b));
    if (diff.length > 0) {
      process.stderr.write(`seed-state: the two loads differ in ${diff.length} table(s): ${diff.join(', ')}\n`);
      return 1;
    }
    process.stdout.write(`seed-state: the two loads hold the same state (${Object.keys(parseState(a)).length} tables)\n`);
    return 0;
  }
  const [out] = args;
  if (out === undefined || args.length !== 1) {
    process.stderr.write('seed-state: usage: <out.json> | --compare <a.json> <b.json>\n');
    return 1;
  }
  const url = setting(root, 'LOADER_DATABASE_URL');
  if (url === undefined) {
    process.stderr.write('seed-state: LOADER_DATABASE_URL is not set; run `pnpm db:start` and `pnpm db:roles`.\n');
    return 1;
  }
  const sql = postgres(url, { max: 1, onnotice: () => {}, connection: { default_transaction_read_only: true } });
  try {
    const state = await sql.begin((tx) => readSeedState(tx));
    writeFileSync(out, `${JSON.stringify(state, null, 2)}\n`);
    const total = Object.values(state).reduce((n, t) => n + t.rows, 0);
    process.stdout.write(`seed-state: ${Object.keys(state).length} tables, ${total} rows, written to ${out}\n`);
    return 0;
  } finally {
    await sql.end();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = await main(process.cwd(), process.argv.slice(2));
}
