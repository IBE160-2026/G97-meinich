// `pnpm seed:export`: write the step-1 tables to the committed demo seed
// (Story 1.3b; technical note AD-16, AD-18).
//
// - Connects as `reader` (READER_DATABASE_URL, from the environment, then
//   .env) and runs no DDL. One read-only, repeatable-read transaction, so
//   every file comes from the same snapshot.
// - Each table in SEED_TABLES is copied by COPY … TO STDOUT (FORMAT csv,
//   HEADER) with its catalog column list (by attnum), ordered by its
//   primary key with COLLATE "C" on text columns. TimeZone UTC and DateStyle
//   ISO, YMD make read_at and the dates round-trip byte for byte. No value
//   is parsed in JS.
// - Writes seed/demo/{company,filing,key_figures,document,document_column,fingerprint}.csv,
//   seed/demo/manifest.json and seed/allow-list.json, LF and UTF-8. Never
//   seed/coverage.json.
// - Refuses, before writing any file, a document figure (a row of
//   register.document_column) for an orgnr not on seed/allow-list.json, and
//   writes the allow-list back with the entries it read plus every orgnr of
//   the committed OCR reference draw (analysis/ocr-reference/drawn.json,
//   Story 2.3), each added once with the reason "OCR-referansesett". The
//   refusal checks that merged list.
// - Story 2.4: drops each allow-list entry whose orgnr is not in
//   register.company (a company deleted after 410 Gone), naming it on
//   stderr, and refuses, naming it, a drawn reference orgnr that is not a
//   stored company (D6), before writing any file.
// - Story 2.5: writes register.fingerprint filtered by the licence gate
//   (docs/licence-gate.json): only the allow-listed companies' rows unless
//   the file records the gate as open. Absent or unreadable is closed, and
//   stderr says so.
// - Story 5.4, decision 2: never writes a fingerprint row of a company in
//   the labelled set (analysis/labelled-set/document-run.json), whatever the
//   gate and the allow-list, and refuses, naming a count only, document rows
//   of a labelled-set company outside the OCR reference draw. The labelled
//   set's file is required, so a missing file refuses rather than letting
//   its fingerprints through.
// - Running it twice on the same database gives byte-identical files.
// - Story 5.7: `pnpm seed:full` (scripts/seed-full.ts) calls exportSeed with
//   the `full` target: the manifest's dataset is `full`, the files go to a
//   directory under the gitignored /.local/ (refused anywhere else), and
//   explanation.csv is not written (decision 3). The allow-list, the
//   reference draw's and the labelled set's document refusals guard what is
//   published, so they are skipped for `full`, which is never committed;
//   fingerprints are written for every company but the labelled set's.
//
// A later migration invalidates the seed: the PR that adds a migration runs
// `pnpm exec supabase migration up` on a loaded database and then this
// script, in the same PR (README, "Seed").
//
// Run: node scripts/seed-export.ts   (from the repository root)
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import postgres from 'postgres';
import { setting } from './run-ingest.ts';
import {
  ALLOW_LIST_FILE,
  COVERAGE_FILE,
  DATASET,
  type Dataset,
  type Manifest,
  MANIFEST_FILE,
  SEED_DIR,
  SEED_TABLES,
  SEED_VERSION,
  type SeedTable,
  SeedRefusal,
  checkDeclaredFetched,
  compareBytes,
  exportPaths,
  latestMigrationId,
  orderByClause,
  LABELLED_SET_FILE,
  LICENCE_GATE_FILE,
  REFERENCE_DRAW_FILE,
  fingerprintWhere,
  parseAllowListEntries,
  parseDrawn,
  parseLabelledSet,
  readCoverage,
  readLicenceGate,
  refuseLabelledDocuments,
  refuseUnlistedDocumentFigures,
  refuseUnstoredDrawn,
  seedFileName,
  seedTablesFor,
  sha256,
  splitStoredAllowList,
  stableJson,
  withReferenceOrgnrs,
} from './seed-format.ts';

type Sql = postgres.Sql | postgres.TransactionSql;

const quoteIdent = (name: string): string => `"${name.replaceAll('"', '""')}"`;

async function columnsOf(sql: Sql, table: string): Promise<string[]> {
  const rows = await sql<{ name: string }[]>`
    select a.attname as name
    from pg_catalog.pg_attribute a
    where a.attrelid = ${`register.${table}`}::regclass and a.attnum > 0 and not a.attisdropped
    order by a.attnum
  `;
  return rows.map((r) => r.name);
}

// The declared sort columns must be the table's primary key, and a column
// sorts with COLLATE "C" exactly when it is a string type.
async function checkPrimaryKey(sql: Sql, table: SeedTable): Promise<void> {
  const rows = await sql<{ name: string; is_string: boolean }[]>`
    select a.attname as name, t.typcategory = 'S' as is_string
    from pg_catalog.pg_index i
    cross join lateral unnest(i.indkey) with ordinality as k(attnum, ord)
    join pg_catalog.pg_attribute a on a.attrelid = i.indrelid and a.attnum = k.attnum
    join pg_catalog.pg_type t on t.oid = a.atttypid
    where i.indrelid = ${`register.${table.name}`}::regclass and i.indisprimary
    order by k.ord
  `;
  const actual = rows.map((r) => `${r.name}:${r.is_string}`).join(',');
  const declared = table.primaryKey.map((c) => `${c.name}:${c.text}`).join(',');
  if (actual !== declared) {
    throw new SeedRefusal(`register.${table.name}: primary key is (${actual}), SEED_TABLES declares (${declared})`);
  }
}

// `where` is a WHERE clause the caller built from checked values
// (fingerprintWhere's or the sample filter), or empty for every row.
async function copyOut(sql: Sql, table: SeedTable, where = ''): Promise<Buffer> {
  await checkPrimaryKey(sql, table);
  const columns = (await columnsOf(sql, table.name)).map(quoteIdent).join(', ');
  const query = `COPY (SELECT ${columns} FROM register.${quoteIdent(table.name)} ${where} ${orderByClause(table)}) TO STDOUT (FORMAT csv, HEADER)`;
  const stream = await sql.unsafe(query).readable();
  // Flowing mode ('data' events), not for-await. postgres.js 3.4.9 pauses
  // the socket when a push into the readable reports backpressure and
  // resumes it only from read(); if that happens on the last chunk, the
  // stream ends with the socket still paused and the next query on the
  // connection never completes. In flowing mode with nothing buffered every
  // push is delivered at once and never reports backpressure.
  const chunks: Buffer[] = [];
  await new Promise<void>((resolve, reject) => {
    stream.on('data', (chunk: Uint8Array) => chunks.push(Buffer.from(chunk)));
    stream.on('end', resolve);
    stream.on('error', reject);
  });
  return Buffer.concat(chunks);
}

/**
 * Whether the export writes register.explanation's rows (Story 5.5b,
 * decision 5). True since Story 5.5b's seed commit, after its full run
 * (run.step2 id 901) and Meinich's reading of 30 of its texts: the export
 * writes `EXPLANATION_EXPORT_WHERE`. Before it, the export wrote
 * `WHERE false` and the committed file was its header alone.
 */
export const EXPLANATIONS_IN_SEED: boolean = true;

/** Every full-run row, explained and failed; never a `sample` row (Story 5.5b, decision 5). */
export const EXPLANATION_EXPORT_WHERE = 'WHERE NOT sample';

// One seed table's file: register.fingerprint only the rows the licence gate
// lets through (Story 2.5) and never a labelled-set company's (Story 5.4),
// register.classification never a sample run's (Story 2.6),
// register.explanation every full-run row, never a sample run's, once
// `explanations` is true (Story 5.5b; `EXPLANATIONS_IN_SEED`, no row before),
// every other table whole. `explanations` is a parameter so a test can run
// the export either way.
export async function copyTable(
  sql: Sql,
  table: SeedTable,
  gate: { open: boolean },
  allowList: readonly string[],
  labelled: readonly string[],
  explanations: boolean = EXPLANATIONS_IN_SEED,
): Promise<Buffer> {
  if (table.name === 'classification') return copyOut(sql, table, 'WHERE NOT sample');
  if (table.name === 'explanation') return copyOut(sql, table, explanations ? EXPLANATION_EXPORT_WHERE : 'WHERE false');
  return copyOut(sql, table, table.name === 'fingerprint' ? fingerprintWhere(gate, allowList, labelled) : '');
}

// Story 2.6: a covered-industry AS must be settled before a seed holds it.
// Names a count, never a company. A sample's rows are not exported, so they
// do not count.
export async function refuseUnfinishedClassifications(sql: Sql): Promise<void> {
  const [row] = await sql<{ failed: number; pending: number }[]>`
    select count(*) filter (where cl.status = 'failed')::int as failed,
           count(*) filter (where cl.status = 'pending')::int as pending
      from register.classification cl
      join register.company c on c.orgnr = cl.orgnr
      join register.covered_industry ci on ci.code = c.naeringskode1
     where c.organisasjonsform = 'AS' and not cl.sample`;
  if (row !== undefined && (row.failed > 0 || row.pending > 0)) {
    throw new SeedRefusal(`register.classification: ${row.failed} failed and ${row.pending} pending rows for covered AS companies; settle them with pnpm classify first`);
  }
}

/** Where `pnpm seed:full` exports: the `full` dataset into `dir`, which must lie under <root>/.local/ (Story 5.7). */
export type FullTarget = { readonly dataset: 'full'; readonly dir: string };

/** Refuses a `full` export directory outside <root>/.local/, the gitignored directory the full seed is kept in. */
export function refuseFullDirOutsideLocal(root: string, dir: string): void {
  const local = path.resolve(root, '.local');
  const relative = path.relative(local, path.resolve(dir));
  if (relative === '' || relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new SeedRefusal(`${dir}: the full seed is written only under ${local}, which git ignores; it is never committed`);
  }
}

/**
 * Why a `full` export may not write into `dir`, or null: a directory that exists, is not empty and holds no
 * manifest.json with dataset `full` is someone else's (a dump under .local/, for example), so it is refused and
 * left as it is (Story 5.7 review).
 */
export function foreignFullDirRefusal(dir: string): string | null {
  if (!existsSync(dir)) return null;
  const entries = readdirSync(dir);
  if (entries.length === 0) return null;
  const manifestFile = path.join(dir, MANIFEST_FILE);
  if (entries.includes(MANIFEST_FILE)) {
    try {
      const manifest: unknown = JSON.parse(readFileSync(manifestFile, 'utf8'));
      if (typeof manifest === 'object' && manifest !== null && (manifest as { dataset?: unknown }).dataset === 'full') return null;
    } catch {
      // unreadable: refused below
    }
  }
  return `${dir}: not empty and holds no ${MANIFEST_FILE} with dataset full; the full seed is not written over another directory`;
}

/** The only names a `full` export removes from its directory: the seed tables' CSV files and the manifest. */
const FULL_SEED_FILE_NAMES: ReadonlySet<string> = new Set([...SEED_TABLES.map(seedFileName), MANIFEST_FILE]);

// Writes the seed into outRoot (the repository root unless a test passes a
// scratch directory), or, with a `full` target, into the target's directory. Reads coverage.json and the migrations from root.
// sql must be a transaction: the settings are SET LOCAL. notice receives each
// line meant for stderr (an allow-list entry dropped, Story 2.4; the licence
// gate read as closed, Story 2.5). gateFile is docs/licence-gate.json under
// root unless a test passes another.
export async function exportSeed(
  sql: postgres.TransactionSql,
  root: string,
  outRoot: string = root,
  notice: (line: string) => void = (line) => process.stderr.write(`${line}\n`),
  gateFile: string = path.join(root, ...LICENCE_GATE_FILE.split('/')),
  full?: FullTarget,
): Promise<Manifest> {
  const dataset: Dataset = full === undefined ? DATASET : full.dataset;
  if (full !== undefined) {
    refuseFullDirOutsideLocal(root, full.dir);
    const foreign = foreignFullDirRefusal(full.dir);
    if (foreign !== null) throw new SeedRefusal(foreign);
  }
  await sql.unsafe(`SET LOCAL TimeZone = 'UTC'`);
  await sql.unsafe(`SET LOCAL DateStyle = 'ISO, YMD'`);
  await sql.unsafe(`SET LOCAL client_encoding = 'UTF8'`);

  const coverage = readCoverage(path.join(root, ...COVERAGE_FILE.split('/')));
  const migrationId = latestMigrationId(root);

  // The declared codes with at least one company whose primary industry is
  // that code. Demo company C's industry is not declared, so never included.
  const declared = coverage.map((entry) => entry.code);
  const fetched = await sql<{ code: string }[]>`
    select distinct naeringskode1 as code from register.company where naeringskode1 = any(${declared}::text[])
  `;
  // The loader refuses a declared code that was not fetched; refuse it here
  // too, before any file is written.
  checkDeclaredFetched(
    coverage,
    fetched.map((r) => r.code),
  );
  // A document figure is a row of register.document_column (Story 2.1b).
  // None may be exported for an orgnr the allow-list does not name. The
  // list is the one read plus the committed reference draw (Story 2.3); the
  // draw is required, so a missing file refuses rather than dropping the
  // reference orgnrs from the list.
  const allowListFile = path.join(root, ...ALLOW_LIST_FILE.split('/'));
  const allowListJson: unknown = existsSync(allowListFile) ? JSON.parse(readFileSync(allowListFile, 'utf8')) : [];
  const drawFile = path.join(root, ...REFERENCE_DRAW_FILE.split('/'));
  if (!existsSync(drawFile)) throw new SeedRefusal(`${REFERENCE_DRAW_FILE}: missing`);
  // Story 2.4: a company deleted after 410 Gone is in no seed file, since
  // the cascade removed its rows, and leaves the allow-list here, named on
  // stderr. A drawn reference orgnr that is not stored refuses (D6). The
  // allow-list is the demo seed's: a `full` export neither reads nor writes it.
  const stored = new Set(
    (await sql<{ orgnr: string }[]>`select orgnr from register.company`).map((row) => row.orgnr),
  );
  const drawn = parseDrawn(JSON.parse(readFileSync(drawFile, 'utf8')));
  let allowList: ReturnType<typeof withReferenceOrgnrs> = [];
  if (full === undefined) {
    refuseUnstoredDrawn(drawn, stored);
    const { kept, dropped } = splitStoredAllowList(parseAllowListEntries(allowListJson), stored);
    for (const entry of dropped) {
      notice(`seed:export: dropped from ${ALLOW_LIST_FILE}, not a stored company (withdrawn?): ${entry.orgnr} (${entry.reason})`);
    }
    allowList = withReferenceOrgnrs(kept, drawn);
  }
  // Story 5.4, decision 2: the labelled set, required.
  const labelledFile = path.join(root, ...LABELLED_SET_FILE.split('/'));
  if (!existsSync(labelledFile)) throw new SeedRefusal(`${LABELLED_SET_FILE}: missing`);
  const labelled = parseLabelledSet(JSON.parse(readFileSync(labelledFile, 'utf8')));

  // Story 2.5: fingerprints are filtered by the licence gate. A `full` export is never published: every
  // company's fingerprint but the labelled set's (the gate read as open, with no allow-list).
  const gate = full === undefined ? readLicenceGate(gateFile, notice) : { open: true };
  await refuseUnfinishedClassifications(sql);
  const outputs = new Map<string, Buffer>();
  for (const table of seedTablesFor(dataset)) {
    outputs.set(
      seedFileName(table),
      await copyTable(
        sql,
        table,
        gate,
        allowList.map((entry) => entry.orgnr),
        labelled,
      ),
    );
  }
  const texts = new Map([...outputs].map(([file, bytes]) => [file, bytes.toString('utf8')]));
  // The publication guards (Stories 2.3 and 5.4): the demo seed is committed, the full seed never is.
  if (full === undefined) {
    refuseUnlistedDocumentFigures(
      texts,
      allowList.map((entry) => entry.orgnr),
    );
    refuseLabelledDocuments(texts, labelled, drawn);
  }
  const documentFigures = await sql<{ orgnr: string }[]>`
    select distinct orgnr from register.document_column
  `;
  const [range] = await sql<{ min: string | null; max: string | null }[]>`
    select min(read_at)::text as min, max(read_at)::text as max from (
      select read_at from register.company union all select read_at from register.filing
      union all select read_at from register.document
    ) r
  `;
  if (range?.min === null || range?.min === undefined || range.max === null) {
    throw new SeedRefusal('register.company and register.filing are empty; nothing to export');
  }

  const manifest: Manifest = {
    dataset,
    document_figure_orgnrs: documentFigures.map((r) => r.orgnr).sort(compareBytes),
    fetched_codes: fetched.map((r) => r.code).sort(compareBytes),
    files: Object.fromEntries([...outputs].map(([file, bytes]) => [file, sha256(bytes)])),
    format_version: SEED_VERSION,
    migration_id: migrationId,
    read_at: { max: range.max, min: range.min },
  };

  if (full !== undefined) {
    // A stale seed file would be refused as unlisted, so one this export does not write goes; only seed-table CSV
    // names and the manifest are ever removed, never another entry.
    mkdirSync(full.dir, { recursive: true });
    const names = new Set([...outputs.keys(), MANIFEST_FILE]);
    for (const file of readdirSync(full.dir)) {
      if (FULL_SEED_FILE_NAMES.has(file) && !names.has(file)) rmSync(path.join(full.dir, file));
    }
    for (const [file, bytes] of outputs) writeFileSync(path.join(full.dir, file), bytes);
    writeFileSync(path.join(full.dir, MANIFEST_FILE), stableJson(manifest));
    return manifest;
  }

  const written = new Map<string, Buffer | string>();
  for (const [file, bytes] of outputs) written.set(`${SEED_DIR}/${file}`, bytes);
  written.set(`${SEED_DIR}/${MANIFEST_FILE}`, stableJson(manifest));
  written.set(ALLOW_LIST_FILE, stableJson(allowList));

  const allowed = exportPaths();
  for (const relative of written.keys()) {
    if (relative === COVERAGE_FILE || !allowed.includes(relative)) {
      throw new Error(`seed:export: refusing to write ${relative}`);
    }
  }

  // seed/demo belongs to the export: a stale file there would be refused by
  // the loader as unlisted.
  const seedDir = path.join(outRoot, ...SEED_DIR.split('/'));
  mkdirSync(seedDir, { recursive: true });
  for (const file of readdirSync(seedDir)) {
    if (!written.has(`${SEED_DIR}/${file}`)) rmSync(path.join(seedDir, file), { recursive: true });
  }
  for (const [relative, content] of written) {
    writeFileSync(path.join(outRoot, ...relative.split('/')), content);
  }
  return manifest;
}

export async function main(root: string): Promise<number> {
  const url = setting(root, 'READER_DATABASE_URL');
  if (url === undefined) {
    process.stderr.write('seed:export: READER_DATABASE_URL is not set; run `pnpm db:start` and `pnpm db:roles`.\n');
    return 1;
  }
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  try {
    const manifest = await sql.begin('isolation level repeatable read read only', (tx) => exportSeed(tx, root));
    process.stdout.write(
      `seed:export: wrote ${SEED_DIR} (migration ${manifest.migration_id}, fetched ${manifest.fetched_codes.length} code(s)) and ${ALLOW_LIST_FILE}\n`,
    );
    return 0;
  } catch (error) {
    const code = (error as { code?: unknown }).code;
    process.stderr.write(
      `seed:export: ${(error as Error).message}${typeof code === 'string' ? ` (${code})` : ''}\n`,
    );
    return 1;
  } finally {
    await sql.end();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = await main(process.cwd());
}
