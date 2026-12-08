// `pnpm seed`: load the committed demo seed (Story 1.3b; technical note
// AD-2, AD-16, AD-18).
//
// 1. Before any connection, every check in prepareSeed (seed-format.ts):
//    manifest version, migration id, file list and checksums, the shape of
//    seed/coverage.json, declared codes against fetched codes, and measured
//    reports. Any failure exits non-zero with a message naming the entry and
//    the check, and the database is not touched.
// 2. Then, as `loader` (LOADER_DATABASE_URL) in one transaction:
//    - the register tables in the catalog must be exactly SEED_TABLES and
//      LOADER_TABLES, so a table added later without a seed decision fails
//      here instead of keeping stale rows;
//    - one TRUNCATE over all of them;
//    - COPY … FROM STDIN of the checked bytes, with each file's header as the
//      column list, in foreign-key order. No amount is parsed in JS;
//    - the covered_industry rows from seed/coverage.json and the one dataset
//      row holding the manifest;
//    - last, register.explanation (Story 4.2, decision 8; AD-16): its file is
//      not copied. Each row of explanation.csv is checked, in the same
//      transaction, against the company's default analysis computed from
//      the rows just loaded (scripts/explain-compute.ts, on the
//      transaction), with the figure test (src/explanation/figure-test.ts),
//      which covers the dataset, the digest and the year, and then, on the
//      same row and analysis, the phrase test (src/explanation/phrase-test.ts,
//      Story 4.3a). Only the rows that pass both are inserted; the loader holds no DELETE on the table, and
//      deletes nothing. An explained row whose analysis names no gap and no
//      strength is withheld as `nothing_to_explain`. Each withheld row is
//      reported on stderr with its orgnr and reason, never its text. A
//      failed row with no template and no slot ids is inserted unchecked;
//      a failed row holding either, a `sample` row, an unknown status and a
//      quoted empty field ("") refuse the load (Story 5.5b, decision 5).
//    Any failure rolls the whole transaction back.
//
// Story 5.7: `pnpm seed:full` (scripts/seed-full.ts) loads its `full` seed
// through loadSeed too. A `full` plan holds no explanation.csv, so after the
// TRUNCATE register.explanation stays empty (decision 3).
//
// Running it twice leaves the same state. It runs no DDL.
//
// Run: node scripts/seed-load.ts   (from the repository root)
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { pathToFileURL } from 'node:url';
import postgres from 'postgres';
import { type RunRecord, latestRunRecord, runRecordLine } from './step2-record.ts';
import { setting } from './run-ingest.ts';
import {
  COVERAGE_FILE as COVERAGE_LABEL,
  LOADER_TABLES,
  MANIFEST_FILE,
  SEED_TABLES,
  type SeedPlan,
  SeedRefusal,
  compareBytes,
  defaultSeedPaths,
  prepareSeed,
  seedFileName,
  seedTablesFor,
  parseCsvCells,
} from './seed-format.ts';
import type { ExplanationAnalysis, ExplanationPayload } from '../src/analysis/explanation-payload.ts';
import type { FigureTestReason, FigureTestResult, StoredTemplate } from '../src/explanation/figure-test.ts';
import type { PhraseTestReason, PhraseTestResult } from '../src/explanation/phrase-test.ts';
import type { AnalysisSql } from '../src/server/analysis.ts';

const quoteIdent = (name: string): string => `"${name.replaceAll('"', '""')}"`;

// The tables (plain and partitioned) in schema register, in byte order:
// the relations TRUNCATE applies to.
export async function registerTables(sql: postgres.Sql | postgres.TransactionSql): Promise<string[]> {
  const rows = await sql<{ name: string }[]>`
    select c.relname as name
    from pg_catalog.pg_class c
    where c.relnamespace = 'register'::regnamespace and c.relkind in ('r', 'p')
  `;
  return rows.map((r) => r.name).sort(compareBytes);
}

export async function assertTableSet(sql: postgres.Sql | postgres.TransactionSql): Promise<void> {
  const actual = await registerTables(sql);
  const expected = [...SEED_TABLES.map((t) => t.name), ...LOADER_TABLES].sort(compareBytes);
  if (actual.join(',') !== expected.join(',')) {
    throw new SeedRefusal(
      `register holds (${actual.join(', ')}); the loader knows (${expected.join(', ')}). Add the new table to SEED_TABLES or LOADER_TABLES and grant it to loader.`,
    );
  }
}

// The header line of a COPY csv file: plain column names only.
function headerColumns(file: string, bytes: Buffer): string[] {
  const end = bytes.indexOf(0x0a);
  const header = bytes.subarray(0, end === -1 ? bytes.length : end).toString('utf8');
  const columns = header.split(',');
  for (const column of columns) {
    if (!/^[a-z_][a-z0-9_]*$/.test(column)) throw new SeedRefusal(`${file}: header column "${column}" is not a plain name`);
  }
  return columns;
}

// The header must name exactly the table's columns in catalog order, so a
// seed exported under another schema is refused rather than loaded with
// NULLs in columns it lacks.
async function checkHeader(tx: postgres.TransactionSql, file: string, table: string, header: string[]): Promise<void> {
  const rows = await tx<{ name: string }[]>`
    select a.attname as name
    from pg_catalog.pg_attribute a
    where a.attrelid = ${`register.${table}`}::regclass and a.attnum > 0 and not a.attisdropped
    order by a.attnum
  `;
  const catalog = rows.map((r) => r.name);
  if (header.join(',') !== catalog.join(',')) {
    throw new SeedRefusal(
      `${file}: header (${header.join(', ')}) does not match register.${table} columns (${catalog.join(', ')})`,
    );
  }
}

export async function copyIn(tx: postgres.TransactionSql, table: string, columns: string[], bytes: Buffer): Promise<void> {
  const text = `COPY register.${quoteIdent(table)} (${columns.map(quoteIdent).join(', ')}) FROM STDIN (FORMAT csv, HEADER MATCH)`;
  const query = tx.unsafe(text);
  // postgres.js 3.4.9 resolves the COPY query with the writable and, when
  // the server rejects the rows after the last byte (a foreign-key check
  // runs at the end of the statement), passes the error only to the
  // already-resolved query: the writable never finishes and the load would
  // hang. The query's own reject is wrapped so that error fails the load.
  const internals = query as unknown as { reject?: unknown };
  const reject = internals.reject;
  if (typeof reject !== 'function') {
    throw new Error('postgres.js COPY internals changed (query.reject missing); the loader is written against postgres 3.4.9');
  }
  let fail: (error: unknown) => void = () => {};
  const failed = new Promise<never>((_, r) => {
    fail = r;
  });
  failed.catch(() => {}); // handled by the race below, or by the await on writable()
  internals.reject = (error: unknown) => {
    fail(error);
    (reject as (error: unknown) => void)(error);
  };
  const writable = await query.writable();
  const piped = pipeline(Readable.from([bytes]), writable);
  try {
    await Promise.race([piped, failed]);
  } catch (error) {
    // The reject path (Story 5.7; deferred-work.md, the copyIn entry): the
    // pipeline is still waiting for a CommandComplete that will not come, and
    // the writable stays live on the connection. Destroy it so the pipeline
    // settles here, before the caller's ROLLBACK runs, and no COPY state is
    // left behind on the connection. postgres.js's destroy sends CopyFail,
    // which the server ignores outside copy mode. No query.cancel(): a cancel
    // request would hit whatever the backend runs next, the ROLLBACK included.
    writable.destroy();
    await piped.catch(() => {});
    throw error;
  }
}

/**
 * What the explanation check needs, loaded only when explanation.csv holds
 * a row: the default analysis on a given client (scripts/explain-compute.ts),
 * the figure test and the phrase test. The CLI reaches all three through Vite's module runner,
 * because src/ imports JSON without an import attribute; the tests import
 * them directly.
 */
export type ExplanationCheck = () => Promise<{
  readonly subjectAnalysis: (
    orgnr: string,
    sql: AnalysisSql,
  ) => Promise<{ readonly kind: 'no_peer_group' } | { readonly kind: 'empty' } | { readonly kind: 'analysis'; readonly analysis: ExplanationAnalysis }>;
  readonly figureTest: (row: StoredTemplate, analysis: ExplanationAnalysis | null, dataset: 'demo' | 'full') => FigureTestResult;
  readonly phraseTest: (row: StoredTemplate, analysis: ExplanationAnalysis) => PhraseTestResult;
  /** Whether a payload names a gap or a strength (src/analysis/explanation-payload.ts; Story 5.5b, decision 5). */
  readonly namesSomething: (payload: ExplanationPayload) => boolean;
}>;

/** The reason a row whose analysis names no gap and no strength is withheld, as pnpm explain counts it (Story 5.5b). */
export const NOTHING_TO_EXPLAIN = 'nothing_to_explain';

/** An explanation row the loader did not insert, and why. Never its text. */
export type Withheld = { readonly orgnr: string; readonly reason: FigureTestReason | PhraseTestReason | typeof NOTHING_TO_EXPLAIN };

/** The stderr line for a withheld explanation: orgnr and reason only, never its text (decision 8). */
export const withheldLine = (entry: Withheld): string => `seed: explanation withheld, not loaded: ${entry.orgnr} (${entry.reason})`;

/** The explanation rows loaded, explained and failed apart, and those withheld (Story 5.5b). */
export type LoadResult = { readonly explainedLoaded: number; readonly failedLoaded: number; readonly withheld: readonly Withheld[] };

/** The stdout line for the explanation rows: explained and failed loaded, and withheld, apart. */
export const explanationsLine = (result: LoadResult): string =>
  `seed: explanations: ${result.explainedLoaded} explained loaded, ${result.failedLoaded} failed loaded, ${result.withheld.length} withheld`;

const EXPLANATION_TABLE = 'explanation';
const EXPLANATION_FILE = `${EXPLANATION_TABLE}.csv`;
const STATUSES: readonly string[] = ['explained', 'failed'];

/** Inserts one checked row of explanation.csv, its columns from the file's header. */
async function insertExplanation(tx: postgres.TransactionSql, record: Record<string, string | null>): Promise<void> {
  await tx`
    insert into register.explanation
    select * from json_populate_record(null::register.explanation, ${JSON.stringify(record)}::text::json)
  `;
}

/**
 * Checks each row of explanation.csv against the analysis computed on `tx`
 * and inserts only those the figure test and then the phrase test pass
 * (decision 8; Story 4.3a). A row's unquoted empty field is NULL, as COPY
 * csv writes it. Since Story 5.5b (decision 5), the load is refused, before
 * anything is checked, by a `sample` row (the seed holds full-run rows only),
 * by a quoted empty field (`""`, an empty text, which COPY would load as
 * such but this loader cannot tell from NULL without refusing), by an
 * unknown status, by a failed row that holds a text or slot ids, and by a
 * failed row of another dataset than the manifest's. A failed row with
 * neither text nor slot ids is inserted unchecked: it holds nothing to check.
 * An explained row whose analysis names no gap and no strength is withheld as
 * `nothing_to_explain`, as pnpm explain gives such a company no text.
 */
async function loadExplanations(
  tx: postgres.TransactionSql,
  plan: SeedPlan,
  header: readonly string[],
  bytes: Buffer,
  check: ExplanationCheck | undefined,
): Promise<LoadResult> {
  const file = EXPLANATION_FILE;
  const rows = parseCsvCells(bytes.toString('utf8')).slice(1);
  if (rows.length === 0) return { explainedLoaded: 0, failedLoaded: 0, withheld: [] };
  if (check === undefined) throw new SeedRefusal(`${file}: ${rows.length} rows and no figure test to check them; load through pnpm seed`);
  const { subjectAnalysis, figureTest, phraseTest, namesSomething } = await check();
  const dataset = plan.manifest.dataset;
  if (dataset !== 'demo' && dataset !== 'full') throw new SeedRefusal(`${MANIFEST_FILE}: dataset ${JSON.stringify(dataset)} is not demo or full`);
  const withheld: Withheld[] = [];
  let explainedLoaded = 0;
  let failedLoaded = 0;
  for (const [at, cells] of rows.entries()) {
    if (cells.length !== header.length) throw new SeedRefusal(`${file} row ${at + 1}: ${cells.length} fields, the header has ${header.length}`);
    const quotedEmpty = cells.findIndex((cell) => cell.quoted && cell.value === '');
    if (quotedEmpty !== -1) {
      throw new SeedRefusal(`${file} row ${at + 1}: ${header[quotedEmpty] ?? 'a field'} is a quoted empty text (""); NULL is an unquoted empty field`);
    }
    const record = Object.fromEntries(header.map((column, i) => [column, cells[i]?.value === '' ? null : (cells[i]?.value ?? null)])) as Record<
      string,
      string | null
    >;
    if (record.sample !== 'f') {
      throw new SeedRefusal(`${file} row ${at + 1}: sample is ${JSON.stringify(record.sample)}, not f; the seed holds no sample row`);
    }
    const orgnr = record.orgnr ?? '';
    const filingYear = record.filing_year ?? '';
    if (!/^\d{4}$/.test(filingYear)) throw new SeedRefusal(`${file} row ${at + 1}: filing_year is not a year`);
    const status = record.status ?? '';
    if (!STATUSES.includes(status)) throw new SeedRefusal(`${file} row ${at + 1}: status ${JSON.stringify(status)} is not explained or failed`);
    if (status === 'failed') {
      // A failed row holds no text and no slot ids: nothing to check, so it is inserted as it is. One that holds
      // either is not a row pnpm explain writes.
      if (record.template !== null || record.slot_ids !== null) {
        throw new SeedRefusal(`${file} row ${at + 1}: a failed row holds a template or slot ids`);
      }
      // Unchecked, but of the loaded dataset: an explained row of another is withheld as dataset_mismatch.
      if (record.dataset !== dataset) {
        throw new SeedRefusal(`${file} row ${at + 1}: a failed row of dataset ${JSON.stringify(record.dataset)}; the manifest's is ${dataset}`);
      }
      await insertExplanation(tx, record);
      failedLoaded += 1;
      continue;
    }
    // slot_ids as Postgres reads a text[] (`{a,b}`), so the loader parses no array syntax itself.
    const slotText = record.slot_ids ?? null;
    let slotIds: string[] | null = null;
    if (slotText !== null) {
      const [parsed] = await tx<{ ids: string[] }[]>`select ${slotText}::text[] as ids`;
      slotIds = parsed?.ids ?? null;
    }
    const row: StoredTemplate = {
      status: 'explained',
      template: record.template ?? null,
      slot_ids: slotIds,
      filing_year: Number(filingYear),
      analysis_digest: record.analysis_digest ?? '',
      // Compared with the loaded tag as written: a value that is neither tag fails as dataset_mismatch.
      dataset: (record.dataset ?? '') as StoredTemplate['dataset'],
    };
    const computed = await subjectAnalysis(orgnr, tx);
    const analysis = computed.kind === 'analysis' ? computed.analysis : null;
    const figures = figureTest(row, analysis, dataset);
    if (figures.kind === 'fail') {
      withheld.push({ orgnr, reason: figures.reason });
      continue;
    }
    // The figure test passes only a row with an analysis (no_analysis otherwise); a null here is a defect, never a pass.
    if (analysis === null) throw new SeedRefusal(`${file} row ${at + 1}: the figure test passed a row without an analysis`);
    // An analysis that names no gap and no strength gets no text from pnpm explain (Story 5.5b, decision 5).
    if (!namesSomething(analysis.payload)) {
      withheld.push({ orgnr, reason: NOTHING_TO_EXPLAIN });
      continue;
    }
    // Then the phrase test (Story 4.3a), on the same row and analysis.
    const phrases = phraseTest(row, analysis);
    if (phrases.kind === 'fail') {
      withheld.push({ orgnr, reason: phrases.reason });
      continue;
    }
    await insertExplanation(tx, record);
    explainedLoaded += 1;
  }
  return { explainedLoaded, failedLoaded, withheld };
}

// Writes a checked plan in the caller's transaction. The CLI wraps it in
// sql.begin; the tests in a transaction they roll back. `check` is needed
// only when explanation.csv holds a row.
export async function loadSeed(tx: postgres.TransactionSql, plan: SeedPlan, check?: ExplanationCheck): Promise<LoadResult> {
  await tx.unsafe(`SET LOCAL TimeZone = 'UTC'`);
  await tx.unsafe(`SET LOCAL DateStyle = 'ISO, YMD'`);
  await tx.unsafe(`SET LOCAL client_encoding = 'UTF8'`);

  const dataset = plan.manifest.dataset;
  if (dataset !== 'demo' && dataset !== 'full') throw new SeedRefusal(`${MANIFEST_FILE}: dataset ${JSON.stringify(dataset)} is not demo or full`);

  await assertTableSet(tx);
  const all = await registerTables(tx);
  await tx.unsafe(`TRUNCATE ${all.map((t) => `register.${quoteIdent(t)}`).join(', ')}`);

  // A `full` seed holds no explanation.csv (Story 5.7, decision 3): the table stays empty after the TRUNCATE.
  for (const table of seedTablesFor(dataset)) {
    const file = seedFileName(table);
    const bytes = plan.files.get(file);
    if (bytes === undefined) throw new SeedRefusal(`${file}: not in the checked plan`);
    const header = headerColumns(file, bytes);
    await checkHeader(tx, file, table.name, header);
    // Explanations are checked against the loaded rows, after every other table (decision 8).
    if (table.name === EXPLANATION_TABLE) continue;
    await copyIn(tx, table.name, header, bytes);
  }

  // FR-59 against the loaded rows, not only the manifest (which no checksum
  // covers): every declared code must have a company with that primary code.
  for (const entry of plan.coverage) {
    const [row] = await tx<{ ok: boolean }[]>`
      select exists (select 1 from register.company where naeringskode1 = ${entry.code}) as ok
    `;
    if (row?.ok !== true) {
      throw new SeedRefusal(`${COVERAGE_LABEL} entry ${entry.code}: declared but no loaded company has it as naeringskode1`);
    }
  }

  for (const entry of plan.coverage) {
    await tx`
      insert into register.covered_industry (code, measured, report, sha256)
      values (${entry.code}, ${entry.measured}, ${entry.report ?? null}, ${entry.sha256 ?? null})
    `;
  }
  const { manifest } = plan;
  await tx`
    insert into register.dataset (id, dataset, format_version, migration_id, manifest)
    values (1, ${manifest.dataset}, ${manifest.format_version}, ${manifest.migration_id}, ${JSON.stringify(manifest)}::text::jsonb)
  `;

  // `pnpm seed:full` exports and loads no explanation: its texts are written against the demo dataset (decision 3).
  if (dataset === 'full') return { explainedLoaded: 0, failedLoaded: 0, withheld: [] };
  const explanationFile = EXPLANATION_FILE;
  const explanationBytes = plan.files.get(explanationFile);
  if (explanationBytes === undefined) throw new SeedRefusal(`${explanationFile}: not in the checked plan`);
  return loadExplanations(tx, plan, headerColumns(explanationFile, explanationBytes), explanationBytes, check);
}

/**
 * The explanation check for the CLI: explain-compute, the figure test and
 * the phrase test through Vite's module runner, as scripts/explain.ts loads explain-compute,
 * imported only when a row needs them.
 */
export function moduleRunnerCheck(root: string): ExplanationCheck {
  return async () => {
    const { runnerImport } = await import('vite');
    const config = {
      root,
      configFile: false as const,
      logLevel: 'error' as const,
      resolve: { alias: { 'server-only': path.join(root, 'node_modules', 'server-only', 'empty.js') } },
    };
    const compute = await runnerImport<{ subjectAnalysis: Awaited<ReturnType<ExplanationCheck>>['subjectAnalysis'] }>(
      path.join(root, 'scripts', 'explain-compute.ts'),
      config,
    );
    const figures = await runnerImport<{ figureTest: Awaited<ReturnType<ExplanationCheck>>['figureTest'] }>(
      path.join(root, 'src', 'explanation', 'figure-test.ts'),
      config,
    );
    const phrases = await runnerImport<{ phraseTest: Awaited<ReturnType<ExplanationCheck>>['phraseTest'] }>(
      path.join(root, 'src', 'explanation', 'phrase-test.ts'),
      config,
    );
    const payload = await runnerImport<{ namesSomething: Awaited<ReturnType<ExplanationCheck>>['namesSomething'] }>(
      path.join(root, 'src', 'analysis', 'explanation-payload.ts'),
      config,
    );
    return {
      subjectAnalysis: compute.module.subjectAnalysis,
      figureTest: figures.module.figureTest,
      phraseTest: phrases.module.phraseTest,
      namesSomething: payload.module.namesSomething,
    };
  };
}

export async function main(root: string): Promise<number> {
  let plan: SeedPlan;
  try {
    plan = prepareSeed(defaultSeedPaths(root));
  } catch (error) {
    process.stderr.write(`seed: refused, nothing loaded: ${(error as Error).message}\n`);
    return 1;
  }

  const url = setting(root, 'LOADER_DATABASE_URL');
  if (url === undefined) {
    process.stderr.write('seed: LOADER_DATABASE_URL is not set; run `pnpm db:start` and `pnpm db:roles`.\n');
    return 1;
  }
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  try {
    const result = await sql.begin((tx) => loadSeed(tx, plan, moduleRunnerCheck(root)));
    // Orgnr and reason only, never a template's text (decision 8).
    for (const entry of result.withheld) process.stderr.write(`${withheldLine(entry)}\n`);
    process.stdout.write(`${explanationsLine(result)}\n`);
    const counts = await sql<{ name: string; n: string }[]>`
      select 'company' as name, count(*)::text as n from register.company
      union all select 'filing', count(*)::text from register.filing
      union all select 'key_figures', count(*)::text from register.key_figures
      union all select 'document', count(*)::text from register.document
      union all select 'document_column', count(*)::text from register.document_column
      union all select 'fingerprint', count(*)::text from register.fingerprint
      union all select 'classification', count(*)::text from register.classification
      union all select 'explanation', count(*)::text from register.explanation
      union all select 'covered_industry', count(*)::text from register.covered_industry
      union all select 'dataset', count(*)::text from register.dataset
    `;
    process.stdout.write(
      `seed: loaded ${plan.manifest.dataset} (migration ${plan.manifest.migration_id}): ${counts.map((c) => `${c.name} ${c.n}`).join(', ')}\n`,
    );
    const lines = await printRunRecords({
      step1: () => recordAs(root, 'INGEST_DATABASE_URL', 'step1'),
      step2: () => recordAs(root, 'DERIVE_DATABASE_URL', 'step2'),
    });
    process.stdout.write(`${lines.join('\n')}\n`);
    return 0;
  } catch (error) {
    const code = (error as { code?: unknown }).code;
    process.stderr.write(
      `seed: failed, rolled back, nothing loaded: ${(error as Error).message}${typeof code === 'string' ? ` (${code})` : ''}\n`,
    );
    return 1;
  } finally {
    await sql.end();
  }
}

// The loader holds nothing in schema `run`: each step's record is read as
// that step's own role.
async function recordAs(root: string, variable: string, table: 'step1' | 'step2'): Promise<RunRecord | null> {
  const url = setting(root, variable);
  if (url === undefined) throw new Error(`${variable} is not set`);
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  try {
    return await latestRunRecord(sql, table);
  } finally {
    await sql.end();
  }
}

/** One line per step, labelled; a record that cannot be read is said to be so. */
export async function printRunRecords(read: {
  readonly step1: () => Promise<RunRecord | null>;
  readonly step2: () => Promise<RunRecord | null>;
}): Promise<string[]> {
  const line = async (step: 'step 1' | 'step 2', record: () => Promise<RunRecord | null>) => {
    try {
      return runRecordLine(step, await record());
    } catch (error) {
      return `seed: ${step}: run record could not be read (${(error as Error).name})`;
    }
  };
  return [await line('step 1', read.step1), await line('step 2', read.step2)];
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = await main(process.cwd());
}
