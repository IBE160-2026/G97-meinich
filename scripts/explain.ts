// `pnpm explain`: batch step 2's explanation of each covered AS's default
// analysis (Story 4.1; FR-52; AD-7, AD-13). Reads the analysis as `reader`
// through the request path's own functions (scripts/explain-compute.ts,
// through Vite's module runner) and writes register.explanation and its
// run.step2 record as `derive`. Never runs in a request, and is never run by
// `pnpm derive` or `pnpm ingest`.
//
//   pnpm explain --plan --sample 20               what it would send and cost; no key, writes only its run record
//   pnpm explain --plan --all
//   pnpm explain --plan --sample-capital 20       the first 20 of the sample order with a capital gap (Story 4.3a)
//   pnpm explain --sample 20 --max-usd 0.05       a real run; needs the key and Meinich's yes to the ceiling
//   pnpm explain --all --retry-failed --max-usd 20 also sends the rows that failed under the same digest, model and prompt
//
// A real run refuses when its ceiling over all MAX_ATTEMPTS attempts
// (scripts/explain/request.ts) is above --max-usd; --plan prints that
// ceiling and one send's. Prints totals only, never a company; a sample run
// also prints three of its texts with the slots filled in, and each text
// refused at its last attempt with its reason, for its report (a refused
// text is never stored). Every run writes the texts refused at their last
// attempt to `.local/explain-refused/run-<id>.jsonl` (gitignored), without
// orgnr and never a labelled-set company's (Story 4.3b, P3); --all prints
// no text.
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import postgres from 'postgres';
import { Decimal } from '../src/engine/decimal.ts';
import { readLabelled } from './classify.ts';
import { createModelClient, NoModelKey } from './classify/model-client.ts';
import { Refusal as ClassifyRefusal } from './classify/run.ts';
import {
  type BatchRequestRecord,
  type Computed,
  type ExplanationRow,
  type Failure,
  type Options,
  Refusal,
  type Selection,
  type Store,
  planLines,
  runExplain,
} from './explain/run.ts';
import { requestParams } from './explain/request.ts';
import { setting } from './run-ingest.ts';

const WRITE_CHUNK = 1000;

/** A row as its columns are inserted: `slot_ids` as a plain array. */
const columns = (row: ExplanationRow) => ({ ...row, slot_ids: row.slot_ids === null ? null : [...row.slot_ids] });

export type Args = { readonly plan: boolean; readonly selection: Selection; readonly maxUsd: Decimal | null; readonly retryFailed: boolean };

/** The arguments, or a Refusal naming what is wrong. */
export function parseArgs(argv: readonly string[]): Args {
  let plan = false;
  let retryFailed = false;
  let sample: Selection | null = null;
  let given = 0;
  let maxUsd: Decimal | null = null;
  for (let at = 0; at < argv.length; at += 1) {
    const arg = argv[at];
    if (arg === '--plan') plan = true;
    else if (arg === '--retry-failed') {
      if (retryFailed) throw new Refusal('--retry-failed is given twice');
      retryFailed = true;
    } else if (arg === '--all') {
      given += 1;
    } else if (arg === '--sample' || arg === '--sample-capital') {
      at += 1;
      if (!/^[1-9]\d*$/.test(argv[at] ?? '')) throw new Refusal(`${arg} needs a positive whole number`);
      sample = { kind: arg === '--sample' ? 'sample' : 'sample_capital', size: Number(argv[at]) };
      given += 1;
    } else if (arg === '--max-usd') {
      at += 1;
      if (!/^\d+(\.\d+)?$/.test(argv[at] ?? '')) throw new Refusal('--max-usd needs an amount in dollars');
      maxUsd = new Decimal(argv[at] ?? '0');
    } else throw new Refusal(`unknown argument: ${String(arg)}`);
  }
  if (given !== 1) throw new Refusal('give exactly one of --sample <n>, --sample-capital <n> and --all');
  if (!plan && maxUsd === null) throw new Refusal('a real run needs --max-usd; see the cost with --plan');
  // Exactly one was given: a sample's or capital sample's selection, or else --all.
  return { plan, selection: sample ?? { kind: 'all' }, maxUsd, retryFailed };
}

type Compute = typeof import('./explain-compute.ts');

/** The store: analyses through the compute module as `reader`, rows, batches and the run record as `derive`. */
export function postgresStore(sql: postgres.Sql | postgres.TransactionSql, compute: Pick<Compute, 'coveredAsOrgnrs' | 'datasetTag' | 'subjectAnalysis'>): Store {
  // One transaction: a savepoint inside the caller's (the tests'), or a transaction of its own.
  const atomically = (work: (tx: postgres.TransactionSql) => Promise<void>): Promise<unknown> =>
    'savepoint' in sql ? sql.savepoint(work) : sql.begin(work);
  return {
    subjects: () => compute.coveredAsOrgnrs(),
    async analysis(orgnr): Promise<Computed> {
      const computed = await compute.subjectAnalysis(orgnr);
      switch (computed.kind) {
        case 'no_peer_group':
          return computed;
        case 'empty':
          return { kind: 'empty', reason: computed.reason };
        case 'analysis':
          return { kind: 'analysis', analysis: computed.analysis };
      }
    },
    dataset: () => compute.datasetTag(),
    stored: () =>
      sql<Awaited<ReturnType<Store['stored']>>>`
        select orgnr, status, template, slot_ids, filing_year, analysis_digest, model_id, prompt_hash, dataset, sample, batch_id
          from register.explanation`.then((rows) => [...rows]),
    // One batch's rows and its collected_at, in one transaction (R17). The write rule (R13): a failed row never
    // replaces an explained row of the same (orgnr, sample); every other write replaces the row. The one exception
    // (Story 5.5a, decision 6): the failed row of a company refused at its last attempt (`finalRefusals`) replaces it.
    async write(rows: readonly ExplanationRow[], batch, finalRefusals = new Set<string>()) {
      await atomically(async (tx) => {
        for (const row of rows) {
          if (row.batch_id !== batch.batchId) throw new Error(`a row of batch ${batch.batchId} names another batch`);
        }
        for (const orgnr of finalRefusals) {
          if (!rows.some((row) => row.orgnr === orgnr && row.status === 'failed')) {
            throw new Error(`a final refusal of batch ${batch.batchId} names no failed row of it`);
          }
        }
        const kept = rows.filter((row) => !finalRefusals.has(row.orgnr)).map(columns);
        const replacing = rows.filter((row) => finalRefusals.has(row.orgnr)).map(columns);
        for (let start = 0; start < kept.length; start += WRITE_CHUNK) {
          await tx`
            insert into register.explanation ${tx(kept.slice(start, start + WRITE_CHUNK) as never)}
            on conflict (orgnr, sample) do update set
              status = excluded.status, template = excluded.template, slot_ids = excluded.slot_ids,
              filing_year = excluded.filing_year, analysis_digest = excluded.analysis_digest,
              prompt_hash = excluded.prompt_hash, model_id = excluded.model_id, dataset = excluded.dataset,
              batch_id = excluded.batch_id, generated_at = excluded.generated_at
            where register.explanation.status = 'failed' or excluded.status = 'explained'`;
        }
        // A refusal at the last attempt: its failed row replaces an explained one, with no WHERE (decision 6).
        for (let start = 0; start < replacing.length; start += WRITE_CHUNK) {
          await tx`
            insert into register.explanation ${tx(replacing.slice(start, start + WRITE_CHUNK) as never)}
            on conflict (orgnr, sample) do update set
              status = excluded.status, template = excluded.template, slot_ids = excluded.slot_ids,
              filing_year = excluded.filing_year, analysis_digest = excluded.analysis_digest,
              prompt_hash = excluded.prompt_hash, model_id = excluded.model_id, dataset = excluded.dataset,
              batch_id = excluded.batch_id, generated_at = excluded.generated_at`;
        }
        const collected = await tx`
          update run.explain_batch set collected_at = ${batch.collectedAt}
           where batch_id = ${batch.batchId} and collected_at is null and lost_reason is null`;
        if (collected.count !== 1) throw new Error(`batch ${batch.batchId} is not an uncollected batch in run.explain_batch`);
      });
    },
    // The one exception to the write rule, and only within its run's own `sample` value (R12).
    async markFailed(orgnrs, sample, at) {
      if (orgnrs.length === 0) return;
      await sql`
        update register.explanation
           set status = 'failed', template = null, slot_ids = null, batch_id = null, generated_at = ${at}
         where orgnr = any(${sql.array([...orgnrs])}) and sample = ${sample} and status = 'explained'`;
    },
    // One statement right after the submit: the record is written whole or not at all (R17).
    async recordBatch(record) {
      await sql`
        insert into run.explain_batch (batch_id, run_id, attempt, submitted_at, requests)
        values (${record.batchId}, ${record.runId}, ${record.attempt}, ${record.submittedAt}, ${sql.json(record.requests as never)})`;
    },
    uncollectedBatches: () =>
      sql<{ batch_id: string; requests: BatchRequestRecord[] }[]>`
        select batch_id, requests from run.explain_batch
         where collected_at is null and lost_reason is null
         order by submitted_at, batch_id`.then((rows) => rows.map((row) => ({ batchId: row.batch_id, requests: row.requests }))),
    async markLost(batchId, reason) {
      const lost = await sql`
        update run.explain_batch set lost_reason = ${reason}
         where batch_id = ${batchId} and collected_at is null and lost_reason is null`;
      if (lost.count !== 1) throw new Error(`batch ${batchId} is not an uncollected batch in run.explain_batch`);
    },
    async startRun(modelId, promptHash, startedAt) {
      const [row] = await sql<{ id: string }[]>`
        insert into run.step2 (mode, started_at, model_id, prompt_hash)
        values ('explain', ${startedAt}, ${modelId}, ${promptHash}) returning id::text as id`;
      if (row === undefined) throw new Error('run.step2 returned no id');
      return row.id;
    },
    async endRun(id, endedAt, result: { counts: object; failures: readonly Failure[]; error: string | null }) {
      await sql`
        update run.step2 set ended_at = ${endedAt}, counts = ${sql.json(result.counts as never)},
               failures = ${sql.json(result.failures as never)}, error = ${result.error}
         where id = ${id}`;
    },
  };
}

async function loadCompute(root: string): Promise<Compute> {
  const url = setting(root, 'READER_DATABASE_URL');
  if (url === undefined) throw new Refusal('READER_DATABASE_URL is not set; run `pnpm db:start` and `pnpm db:roles`.');
  process.env.READER_DATABASE_URL = url;
  const { runnerImport } = await import('vite');
  const { module } = await runnerImport<Compute>(path.join(root, 'scripts', 'explain-compute.ts'), {
    root,
    configFile: false,
    logLevel: 'error',
    resolve: { alias: { 'server-only': path.join(root, 'node_modules', 'server-only', 'empty.js') } },
  });
  return module;
}

/** The run's refused file under `.local/explain-refused/` (P3). */
export const refusedFile = (root: string, runId: string): string => path.join(root, '.local', 'explain-refused', `run-${runId}.jsonl`);

/** Writes the run's refused file, its directory made first; refuses (EEXIST) a file already there, which is never overwritten. */
export async function writeRefusedFile(root: string, runId: string, lines: readonly string[]): Promise<void> {
  const file = refusedFile(root, runId);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, `${lines.join('\n')}\n`, { flag: 'wx' });
}

export async function main(root: string, argv: readonly string[]): Promise<number> {
  const url = setting(root, 'DERIVE_DATABASE_URL');
  if (url === undefined) {
    process.stderr.write('explain: DERIVE_DATABASE_URL is not set; run `pnpm db:start` and `pnpm db:roles`.\n');
    return 1;
  }
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  let compute: Compute | null = null;
  try {
    const args = parseArgs(argv);
    compute = await loadCompute(root);
    const store = postgresStore(sql, compute);
    const options: Options = { selection: args.selection, retryFailed: args.retryFailed, labelled: () => readLabelled(root) };
    if (args.plan) {
      process.stdout.write(`${(await planLines(store, options)).join('\n')}\n`);
      return 0;
    }
    return await runExplain(
      {
        store,
        model: () => createModelClient(root, requestParams),
        now: () => new Date(),
        sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
        log: (line) => process.stdout.write(`${line}\n`),
        writeRefused: (runId, lines) => writeRefusedFile(root, runId, lines),
      },
      options,
      args.maxUsd ?? new Decimal(0),
    );
  } catch (error) {
    // readLabelled (shared with classify) refuses with classify's Refusal.
    const known = error instanceof Refusal || error instanceof ClassifyRefusal || error instanceof NoModelKey;
    process.stderr.write(`explain: ${known ? '' : `${(error as Error).name}: `}${(error as Error).message}\n`);
    return 1;
  } finally {
    await sql.end();
    await compute?.closeReader();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = await main(process.cwd(), process.argv.slice(2));
}
