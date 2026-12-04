// register.explanation, run.step2's `explain` mode and pnpm explain's
// reads against the local Postgres (Story 4.1). Every write rolls back,
// with invented companies; the reads are the loaded demo seed's, as
// `reader`, through the request path's own functions.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import postgres from 'postgres';
import { afterAll, describe, expect, it } from 'vitest';
import { postgresStore } from '../../scripts/explain.ts';
import type { ExplanationRow, Store } from '../../scripts/explain/run.ts';
import { keyFigureRows } from '../../src/analysis/key-figure-rows.ts';
import { strengthCard } from '../../src/analysis/oversikt-cards.ts';
import { DEMO_COMPANIES } from '../../src/demo-companies.ts';
import { largestCapitalGap, type CapitalChoice } from '../../src/engine/benchmark.ts';
import { t } from '../../src/messages/index.ts';
import { apiOnlySubject, seedInput } from '../explain/seed-analysis.ts';
import { defaultAnalysis } from '../../src/analysis/explanation-payload.ts';
import { checksRefusal } from '../../scripts/explain/plan.ts';
import { MINIMAL } from '../explanation/phrase-fixture.ts';
import { CANDIDATES_SQL } from '../../src/server/analysis.ts';
import { narrow } from '../narrow.ts';
import { root, setting, supabaseDbUrl } from './db-env.ts';

const readerUrl = setting('READER_DATABASE_URL');
if (readerUrl === undefined) throw new Error('READER_DATABASE_URL is not set; run `pnpm db:roles`');
process.env.READER_DATABASE_URL = readerUrl;
const compute = await import('../../scripts/explain-compute.ts');

const sql = postgres(supabaseDbUrl(), { max: 1, onnotice: () => {} });
type Tx = postgres.TransactionSql;
class Rollback extends Error {}

afterAll(async () => {
  await sql.end();
  await compute.closeReader();
  delete (globalThis as { peerlessReaderSql?: unknown }).peerlessReaderSql;
});

async function rolledBack(fn: (tx: Tx) => Promise<void>): Promise<void> {
  try {
    await sql.begin(async (tx) => {
      await fn(tx);
      throw new Rollback();
    });
  } catch (error) {
    if (!(error instanceof Rollback)) throw error;
  }
}

const AS = '000000108';
const DIGEST = '0'.repeat(64);

async function company(tx: Tx, orgnr: string) {
  await tx`insert into register.company (orgnr, organisasjonsform, naeringskode1, read_at) values (${orgnr}, 'AS', '62.100', now())`;
}

function row(status: 'explained' | 'failed' | 'pending', overrides: Record<string, unknown> = {}) {
  return {
    orgnr: AS,
    status,
    template: status === 'explained' ? 'Driftsmarginen er {{driftsmargin.egen}}.' : null,
    slot_ids: status === 'explained' ? ['driftsmargin.egen'] : null,
    filing_year: 2025,
    analysis_digest: DIGEST,
    prompt_hash: DIGEST,
    model_id: 'claude-haiku-5-5',
    dataset: 'demo',
    sample: false,
    batch_id: status === 'failed' ? null : 'b',
    generated_at: new Date('2026-11-29T12:00:00Z'),
    ...overrides,
  };
}

// Story 4.3b: the migration's guard, read from the file between its fixed markers.
const WRITE_RULE_MIGRATION = path.join(root, 'supabase', 'migrations', '20261129120000_explanation_write_rule.sql');
const GUARD_START = '-- guard: no pending row';
const GUARD_END = '-- end guard';

function migrationGuard(): string {
  const text = readFileSync(WRITE_RULE_MIGRATION, 'utf8');
  const start = text.indexOf(GUARD_START);
  const end = text.indexOf(GUARD_END);
  if (start < 0 || end < start) throw new Error(`${WRITE_RULE_MIGRATION}: the markers «${GUARD_START}» … «${GUARD_END}» are missing`);
  return text.slice(start + GUARD_START.length, end);
}

describe('the table', () => {
  it('a deleted company takes its explanation with it', async () => {
    await rolledBack(async (tx) => {
      await company(tx, AS);
      await tx`insert into register.explanation ${tx(row('explained'))}`;
      expect(await tx`select 1 from register.explanation where orgnr = ${AS}`).toHaveLength(1);
      await tx`delete from register.company where orgnr = ${AS}`;
      expect(await tx`select 1 from register.explanation where orgnr = ${AS}`).toHaveLength(0);
    });
  });

  it.each([
    ['an explained row without a text', row('explained', { template: null, slot_ids: null })],
    ['a failed row with a text', row('failed', { template: 'Tekst.', slot_ids: [] })],
    // Story 4.3b: no pending status, and an explained row keeps its batch.
    ['a pending row', row('pending')],
    ['an explained row without its batch', row('explained', { batch_id: null })],
    ['a dataset that is not one', row('failed', { dataset: 'test' })],
    ['a digest that is not one', row('failed', { analysis_digest: 'x' })],
  ])('refuses %s', async (_label, values) => {
    await rolledBack(async (tx) => {
      await company(tx, AS);
      await expect(tx.savepoint((sp) => sp`insert into register.explanation ${sp(values)}`)).rejects.toThrow(/check/);
    });
  });
});

describe('the key and the migration (Story 4.3b)', () => {
  it('a sample row and a full-run row of the same company stand side by side; a second of either is refused', async () => {
    await rolledBack(async (tx) => {
      await company(tx, AS);
      await tx`insert into register.explanation ${tx(row('explained'))}`;
      await tx`insert into register.explanation ${tx(row('failed', { sample: true }))}`;
      expect(await tx`select sample from register.explanation where orgnr = ${AS} order by sample`).toEqual([{ sample: false }, { sample: true }]);
      await expect(tx.savepoint((sp) => sp`insert into register.explanation ${sp(row('failed'))}`)).rejects.toThrow(/explanation_pkey/);
    });
  });

  it('an explained row written before 2026-11-29 may lack its batch (the 39 sample rows of runs 234-252)', async () => {
    await rolledBack(async (tx) => {
      await company(tx, AS);
      await tx`insert into register.explanation ${tx(row('explained', { sample: true, batch_id: null, generated_at: new Date('2026-11-28T21:01:53Z') }))}`;
      expect(await tx`select 1 from register.explanation where orgnr = ${AS}`).toHaveLength(1);
    });
  });

  it('the migration refuses while a pending row exists', async () => {
    const guard = migrationGuard();
    await rolledBack(async (tx) => {
      await company(tx, AS);
      // With no pending row the guard passes: it refuses only the state it names.
      await tx.savepoint((sp) => sp.unsafe(guard));
      // The table as it was before the migration allowed it: a pending row, with its batch.
      await tx`alter table register.explanation drop constraint explanation_status_check`;
      await tx`insert into register.explanation ${tx(row('pending'))}`;
      await expect(tx.savepoint((sp) => sp.unsafe(guard))).rejects.toThrow(/holds a pending row/);
    });
  });

  it.each(['2026-11-28T21:01:53Z', '2026-11-29T12:00:00Z', '2020-01-01T00:00:00Z'])(
    'a full-run explained row without a batch is refused whatever its generated_at: %s (review fix R10)',
    async (at) => {
      const generatedAt = new Date(at);
      await rolledBack(async (tx) => {
        await company(tx, AS);
        const values = row('explained', { batch_id: null, generated_at: generatedAt });
        await expect(tx.savepoint((sp) => sp`insert into register.explanation ${sp(values)}`)).rejects.toThrow(/explanation_batch_check/);
        // So is a sample row written since 2026-11-29.
        await expect(
          tx.savepoint((sp) => sp`insert into register.explanation ${sp(row('explained', { sample: true, batch_id: null }))}`),
        ).rejects.toThrow(/explanation_batch_check/);
      });
    },
  );

  it('the migration refuses, with its message, an explained row without a batch that is not an exempt sample row (review fix R10)', async () => {
    const guard = migrationGuard();
    await rolledBack(async (tx) => {
      await company(tx, AS);
      // An exempt sample row passes the guard.
      await tx`insert into register.explanation ${tx(row('explained', { sample: true, batch_id: null, generated_at: new Date('2026-11-28T21:01:53Z') }))}`;
      await tx.savepoint((sp) => sp.unsafe(guard));
      // A full-run row without a batch, written before the check existed, is named.
      await tx`alter table register.explanation drop constraint explanation_batch_check`;
      await tx`insert into register.explanation ${tx(row('explained', { batch_id: null, generated_at: new Date('2026-11-28T21:01:53Z') }))}`;
      await expect(tx.savepoint((sp) => sp.unsafe(guard))).rejects.toThrow(/an explained row without a batch that is not a sample row written before 2026-11-29/);
    });
  });
});

describe('the run record', () => {
  it('run.step2 accepts mode explain', async () => {
    await rolledBack(async (tx) => {
      const [record] = await tx<{ mode: string }[]>`
        insert into run.step2 (mode, started_at, model_id, prompt_hash) values ('explain', now(), 'claude-haiku-5-5', ${DIGEST})
        returning mode`;
      expect(record?.mode).toBe('explain');
      await expect(tx.savepoint((sp) => sp`insert into run.step2 (mode, started_at) values ('explanation', now())`)).rejects.toThrow(/check/);
    });
  });
});

// Story 5.5b, decision 3: a real pnpm explain run refuses while register.document holds a company the loaded
// seed's manifest does not list. The count is read as `reader` through the compute module, here on the test's
// transaction, so the rows it inserts are seen and rolled back.
describe('the local-documents guard (Story 5.5b, decision 3)', () => {
  it('the store counts document companies outside the manifest', async () => {
    await rolledBack(async (tx) => {
      const store = postgresStore(tx, { ...compute, documentCompaniesOutsideManifest: () => compute.documentCompaniesOutsideManifest(tx) });
      const [dataset] = await tx<{ listed: number }[]>`select jsonb_array_length(manifest -> 'document_figure_orgnrs')::int as listed from register.dataset`;
      expect(dataset?.listed).toBeGreaterThan(0);
      // Every listed company with a document is not counted: the count is of document companies the list leaves out.
      const [truth] = await tx<{ n: number }[]>`
        select count(distinct orgnr)::int as n from register.document
         where orgnr::text not in (select jsonb_array_elements_text(manifest -> 'document_figure_orgnrs') from register.dataset)`;
      const before = await store.documentCompaniesOutsideManifest();
      expect(before).toBe(truth?.n);
      await company(tx, AS);
      for (const year of [2024, 2025]) {
        await tx`
          insert into register.document (orgnr, filing_year, layout, status, read_at, reader_commit, dataset)
          values (${AS}, ${year}, 'paper', 'paper', now(), ${'a'.repeat(40)}, 'full')`;
      }
      // One company, two documents: counted once.
      expect(await store.documentCompaniesOutsideManifest()).toBe(before + 1);
      await tx`update register.dataset set manifest = jsonb_set(manifest, '{document_figure_orgnrs}', (manifest -> 'document_figure_orgnrs') || to_jsonb(${AS}::text))`;
      expect(await store.documentCompaniesOutsideManifest()).toBe(before);
    });
  });
});

describe('the store', () => {
  it('the store starts and ends a run record', async () => {
    await rolledBack(async (tx) => {
      // As derive would: the grant is rolled back with the transaction (test/db/grants.test.ts does the same).
      await tx`grant derive to current_user with inherit false, set true`;
      await tx`set local role derive`;
      const store = postgresStore(tx, compute);
      const id = await store.startRun('claude-haiku-5-5', DIGEST, new Date('2026-11-27T12:00:00Z'));
      const counts = { plan: true, empty: { subject_no_revenue: 2 }, wording: { direction: { 'over medianen': 1 } } };
      const failures = [{ orgnr: AS, reason: 'digit_outside_slot' }];
      await store.endRun(id, new Date('2026-11-27T12:01:00Z'), { counts: counts as never, failures, error: null });
      const [record] = await tx<{ mode: string; model_id: string; ended_at: Date | null; counts: unknown; failures: unknown; error: string | null }[]>`
        select mode, model_id, ended_at, counts, failures, error from run.step2 where id = ${id}`;
      expect(record?.mode).toBe('explain');
      expect(record?.model_id).toBe('claude-haiku-5-5');
      expect(record?.ended_at).toEqual(new Date('2026-11-27T12:01:00Z'));
      expect(record?.counts).toEqual(counts);
      expect(record?.failures).toEqual(failures);
      expect(record?.error).toBeNull();
    });
  });

  /** A run record and an uncollected batch of it, as `pnpm explain` writes them right after a submit. */
  async function submitted(store: Store, batchId: string, sample = false) {
    const runId = await store.startRun('claude-haiku-5-5', DIGEST, new Date('2026-11-29T11:00:00Z'));
    const requests = [{ orgnr: AS, analysis_digest: DIGEST, filing_year: 2025, prompt_hash: DIGEST, model_id: 'claude-haiku-5-5', sample }];
    await store.recordBatch({ batchId, runId, attempt: 1, submittedAt: new Date('2026-11-29T11:00:00Z'), requests });
    return runId;
  }
  const COLLECTED = new Date('2026-11-29T12:30:00Z');
  const written = (tx: Tx) => tx`select status, sample, batch_id, template from register.explanation where orgnr = ${AS} order by sample`;

  it('an explained row keeps its batch, and its batch is collected in the same write (P4)', async () => {
    await rolledBack(async (tx) => {
      await company(tx, AS);
      const store = postgresStore(tx, compute);
      const runId = await submitted(store, 'msgbatch_1');
      expect(await store.uncollectedBatches()).toEqual([{ batchId: 'msgbatch_1', requests: [expect.objectContaining({ orgnr: AS, sample: false })] }]);
      await store.write([row('explained', { batch_id: 'msgbatch_1' }) as ExplanationRow], { batchId: 'msgbatch_1', collectedAt: COLLECTED });
      expect(await written(tx)).toEqual([{ status: 'explained', sample: false, batch_id: 'msgbatch_1', template: 'Driftsmarginen er {{driftsmargin.egen}}.' }]);
      const [batch] = await tx`select run_id::text, attempt, collected_at, lost_reason from run.explain_batch where batch_id = 'msgbatch_1'`;
      expect(batch).toEqual({ run_id: runId, attempt: 1, collected_at: COLLECTED, lost_reason: null });
      expect(await store.uncollectedBatches()).toEqual([]);
      // A collected batch is never written again.
      await expect(tx.savepoint((sp) => postgresStore(sp, compute).write([], { batchId: 'msgbatch_1', collectedAt: COLLECTED }))).rejects.toThrow(
        /not an uncollected batch/,
      );
    });
  });

  it('rows written to a batch already collected are refused, and the table is unchanged (review fix R2)', async () => {
    await rolledBack(async (tx) => {
      await company(tx, AS);
      const store = postgresStore(tx, compute);
      await submitted(store, 'msgbatch_1');
      await store.write([row('failed', { batch_id: 'msgbatch_1' }) as ExplanationRow], { batchId: 'msgbatch_1', collectedAt: COLLECTED });
      const before = await written(tx);
      const again = row('explained', { batch_id: 'msgbatch_1' }) as ExplanationRow;
      await expect(tx.savepoint((sp) => postgresStore(sp, compute).write([again], { batchId: 'msgbatch_1', collectedAt: COLLECTED }))).rejects.toThrow(
        /not an uncollected batch/,
      );
      expect(await written(tx)).toEqual(before);
    });
  });

  it('a row naming another batch than the one written is refused, and the table is unchanged (review fix R2)', async () => {
    await rolledBack(async (tx) => {
      await company(tx, AS);
      const store = postgresStore(tx, compute);
      await submitted(store, 'msgbatch_1');
      const other = row('explained', { batch_id: 'msgbatch_2' }) as ExplanationRow;
      await expect(tx.savepoint((sp) => postgresStore(sp, compute).write([other], { batchId: 'msgbatch_1', collectedAt: COLLECTED }))).rejects.toThrow(
        /names another batch/,
      );
      expect(await written(tx)).toEqual([]);
      expect(await store.uncollectedBatches()).toEqual([{ batchId: 'msgbatch_1', requests: [expect.objectContaining({ orgnr: AS })] }]);
    });
  });

  it('a failed write never replaces an explained row', async () => {
    await rolledBack(async (tx) => {
      await company(tx, AS);
      const store = postgresStore(tx, compute);
      await submitted(store, 'msgbatch_1');
      await submitted(store, 'msgbatch_2');
      await store.write([row('explained', { batch_id: 'msgbatch_1' }) as ExplanationRow], { batchId: 'msgbatch_1', collectedAt: COLLECTED });
      await store.write([row('failed', { batch_id: 'msgbatch_2' }) as ExplanationRow], { batchId: 'msgbatch_2', collectedAt: COLLECTED });
      expect(await written(tx)).toEqual([{ status: 'explained', sample: false, batch_id: 'msgbatch_1', template: 'Driftsmarginen er {{driftsmargin.egen}}.' }]);
    });
  });

  // Story 5.5a, decision 6 (R13): a refusal at the last attempt writes its failed row over an older explained row.
  it('a final refusal replaces an explained row', async () => {
    await rolledBack(async (tx) => {
      await company(tx, AS);
      const store = postgresStore(tx, compute);
      await submitted(store, 'msgbatch_1');
      await submitted(store, 'msgbatch_2');
      await store.write([row('explained', { batch_id: 'msgbatch_1' }) as ExplanationRow], { batchId: 'msgbatch_1', collectedAt: COLLECTED });
      await store.write([row('failed', { batch_id: 'msgbatch_2' }) as ExplanationRow], { batchId: 'msgbatch_2', collectedAt: COLLECTED }, new Set([AS]));
      expect(await written(tx)).toEqual([{ status: 'failed', sample: false, batch_id: 'msgbatch_2', template: null }]);
    });
  });

  it('a kept row is not replaced', async () => {
    await rolledBack(async (tx) => {
      await company(tx, AS);
      const store = postgresStore(tx, compute);
      await submitted(store, 'msgbatch_1');
      await submitted(store, 'msgbatch_2');
      await submitted(store, 'msgbatch_3');
      await store.write([row('explained', { batch_id: 'msgbatch_1' }) as ExplanationRow], { batchId: 'msgbatch_1', collectedAt: COLLECTED });
      const explained = await written(tx);
      // A failure that is not a final refusal (no result, a changed analysis, another failed response): the row stands.
      await store.write([row('failed', { batch_id: 'msgbatch_2' }) as ExplanationRow], { batchId: 'msgbatch_2', collectedAt: COLLECTED }, new Set());
      expect(await written(tx)).toEqual(explained);
      // A final refusal must name a failed row of its batch: anything else is refused, and the table is unchanged.
      const again = row('explained', { batch_id: 'msgbatch_3' }) as ExplanationRow;
      await expect(
        tx.savepoint((sp) => postgresStore(sp, compute).write([again], { batchId: 'msgbatch_3', collectedAt: COLLECTED }, new Set([AS]))),
      ).rejects.toThrow(/names no failed row/);
      expect(await written(tx)).toEqual(explained);
    });
  });

  // Story 5.5a, decision 8 (X1): stored() reads what the checks need, so a stored row is judged as it was written.
  it('stored() reads back the columns the checks read, and a written row passes them against its analysis', async () => {
    await rolledBack(async (tx) => {
      await company(tx, AS);
      const store = postgresStore(tx, compute);
      await submitted(store, 'msgbatch_1');
      // The figure test's hand-made analysis, which the fixture's one-slot template passes (no slot is required in it).
      const template = 'Driftsmarginen er {{driftsmargin.egen}}.';
      const written = row('explained', {
        batch_id: 'msgbatch_1',
        template,
        slot_ids: ['driftsmargin.egen'],
        filing_year: MINIMAL.filingYear,
        analysis_digest: MINIMAL.digest,
        dataset: 'demo',
      }) as ExplanationRow;
      await store.write([written], { batchId: 'msgbatch_1', collectedAt: COLLECTED });
      const read = (await store.stored()).filter((entry) => entry.orgnr === AS);
      expect(read).toHaveLength(1);
      const [stored] = read;
      if (stored === undefined) throw new Error('stored() returned no row');
      expect({ template: stored.template, slot_ids: stored.slot_ids, filing_year: stored.filing_year, dataset: stored.dataset }).toEqual({
        template,
        slot_ids: ['driftsmargin.egen'],
        filing_year: MINIMAL.filingYear,
        dataset: 'demo',
      });
      expect(checksRefusal(stored, MINIMAL, 'demo')).toBeNull();
    });
  });

  it('an explained write replaces a failed row', async () => {
    await rolledBack(async (tx) => {
      await company(tx, AS);
      const store = postgresStore(tx, compute);
      await submitted(store, 'msgbatch_1');
      await submitted(store, 'msgbatch_2');
      await store.write([row('failed', { batch_id: 'msgbatch_1' }) as ExplanationRow], { batchId: 'msgbatch_1', collectedAt: COLLECTED });
      expect(await written(tx)).toEqual([{ status: 'failed', sample: false, batch_id: 'msgbatch_1', template: null }]);
      await store.write([row('explained', { batch_id: 'msgbatch_2' }) as ExplanationRow], { batchId: 'msgbatch_2', collectedAt: COLLECTED });
      expect(await written(tx)).toEqual([{ status: 'explained', sample: false, batch_id: 'msgbatch_2', template: 'Driftsmarginen er {{driftsmargin.egen}}.' }]);
    });
  });

  it('a sample row never touches a full-run row', async () => {
    await rolledBack(async (tx) => {
      await company(tx, AS);
      const store = postgresStore(tx, compute);
      await submitted(store, 'msgbatch_1');
      await submitted(store, 'msgbatch_2', true);
      await submitted(store, 'msgbatch_3', true);
      await store.write([row('explained', { batch_id: 'msgbatch_1' }) as ExplanationRow], { batchId: 'msgbatch_1', collectedAt: COLLECTED });
      const full = await written(tx);
      // A sample run explains the same company, then fails it: the sample row changes, the full-run row never.
      await store.write([row('explained', { batch_id: 'msgbatch_2', sample: true, template: 'Marginen er {{driftsmargin.egen}}.' }) as ExplanationRow], {
        batchId: 'msgbatch_2',
        collectedAt: COLLECTED,
      });
      await store.write([row('failed', { batch_id: 'msgbatch_3', sample: true }) as ExplanationRow], { batchId: 'msgbatch_3', collectedAt: COLLECTED });
      await store.markFailed([AS], true, COLLECTED);
      expect(await written(tx)).toEqual([
        full[0],
        { status: 'failed', sample: true, batch_id: null, template: null },
      ]);
    });
  });

  it('a lost batch is recorded with its reason and is no longer uncollected (R16)', async () => {
    await rolledBack(async (tx) => {
      await company(tx, AS);
      const store = postgresStore(tx, compute);
      await submitted(store, 'msgbatch_1');
      await store.markLost('msgbatch_1', 'not_found');
      const [batch] = await tx`select collected_at, lost_reason from run.explain_batch where batch_id = 'msgbatch_1'`;
      expect(batch).toEqual({ collected_at: null, lost_reason: 'not_found' });
      expect(await store.uncollectedBatches()).toEqual([]);
      await expect(tx.savepoint((sp) => postgresStore(sp, compute).markLost('msgbatch_1', 'not_found'))).rejects.toThrow(/not an uncollected batch/);
    });
  });

  it('derive writes the batch record and the rows: the store as derive', async () => {
    await rolledBack(async (tx) => {
      await company(tx, AS);
      await tx`grant derive to current_user with inherit false, set true`;
      await tx`set local role derive`;
      const store = postgresStore(tx, compute);
      await submitted(store, 'msgbatch_1');
      await store.write([row('explained', { batch_id: 'msgbatch_1' }) as ExplanationRow], { batchId: 'msgbatch_1', collectedAt: COLLECTED });
      expect(await store.stored()).toEqual(expect.arrayContaining([expect.objectContaining({ orgnr: AS, status: 'explained', batch_id: 'msgbatch_1' })]));
      expect(await store.uncollectedBatches()).toEqual([]);
    });
  });

  it('markFailed sets an explained row of its own sample value to failed, with no text and no batch, and leaves a failed row as it is', async () => {
    await rolledBack(async (tx) => {
      await company(tx, AS);
      const store = postgresStore(tx, compute);
      const first = new Date('2026-11-29T13:00:00Z');
      const later = new Date('2026-11-29T14:00:00Z');
      await submitted(store, 'msgbatch_1', true);
      await store.write([row('explained', { batch_id: 'msgbatch_1', sample: true }) as ExplanationRow], { batchId: 'msgbatch_1', collectedAt: COLLECTED });
      await store.markFailed([AS], true, first);
      const [stored] = await tx`select status, template, slot_ids, batch_id, sample, generated_at from register.explanation where orgnr = ${AS}`;
      expect(stored).toEqual({ status: 'failed', template: null, slot_ids: null, batch_id: null, sample: true, generated_at: first });
      await store.markFailed([AS], true, later);
      const [kept] = await tx`select generated_at from register.explanation where orgnr = ${AS}`;
      expect(kept).toEqual({ generated_at: first });
    });
  });

  it('markFailed touches only rows of its own sample value', async () => {
    await rolledBack(async (tx) => {
      await company(tx, AS);
      const store = postgresStore(tx, compute);
      await submitted(store, 'msgbatch_1');
      await submitted(store, 'msgbatch_2', true);
      await store.write([row('explained', { batch_id: 'msgbatch_1' }) as ExplanationRow], { batchId: 'msgbatch_1', collectedAt: COLLECTED });
      await store.write([row('explained', { batch_id: 'msgbatch_2', sample: true }) as ExplanationRow], { batchId: 'msgbatch_2', collectedAt: COLLECTED });
      await store.markFailed([AS], true, COLLECTED);
      expect((await written(tx)).map((entry) => [entry.sample, entry.status])).toEqual([
        [false, 'explained'],
        [true, 'failed'],
      ]);
      await store.markFailed([AS], false, COLLECTED);
      expect((await written(tx)).map((entry) => [entry.sample, entry.status])).toEqual([
        [false, 'failed'],
        [true, 'failed'],
      ]);
    });
  });

  it('reads the covered AS companies and the dataset tag', async () => {
    const subjects = await compute.coveredAsOrgnrs();
    expect(subjects).toContain(DEMO_COMPANIES[0].orgnr);
    expect(subjects).toEqual([...subjects].sort());
    expect(await compute.datasetTag()).toBe('demo');
  });
});

// The payload's choice is the page's: its first strength is Største styrke
// (strengthCard), and its capital gaps keep largestCapitalGap's order. The
// expected values come from those two functions over the same shown group,
// never from the payload module. Each subject's card states are written by
// hand (the built app, 2026-11-27): demo B has no strength, the API-only
// subject no capital gap.
describe('the same choice as the page', () => {
  const CAPITAL_LABEL = (figure: CapitalChoice): string =>
    t(figure === 'working_capital' ? 'oversikt.capital.workingCapital' : `fig.${figure}`);
  const API_ONLY = apiOnlySubject((orgnr) => {
    const input = seedInput(orgnr);
    return defaultAnalysis(input.funnel, input.filing, input.candidates).kind === 'analysis';
  });

  it.each([
    { label: 'demo A', orgnr: DEMO_COMPANIES[0].orgnr, strength: 'shown', capital: 'amount' },
    { label: 'demo B', orgnr: DEMO_COMPANIES[1].orgnr, strength: 'empty', capital: 'amount' },
    { label: 'the API-only subject', orgnr: API_ONLY, strength: 'shown', capital: 'none' },
  ] as const)("the payload names the page's strength and capital-gap order: $label", async ({ orgnr, strength, capital }) => {
    const { analysis, shown } = narrow(await compute.subjectAnalysis(orgnr), 'analysis');
    const api = shown.benchmark;
    const document = shown.documentBenchmark;
    const card = strengthCard(api, document, keyFigureRows(api, document, shown.filingYear));
    expect(card.kind).toBe(strength);
    const strengthHead = strength === 'shown' ? [narrow(card, 'shown').name] : [];
    expect(analysis.payload.strengths.slice(0, 1).map((item) => item.name)).toEqual(strengthHead);

    const choice = largestCapitalGap(document.kfd.gap, document.lgd.gap, document.oml.gap);
    expect(choice.kind).toBe(capital);
    const order =
      capital === 'amount'
        ? [...narrow(choice, 'amount').candidates].sort((a, b) => b.ore.comparedTo(a.ore)).map((candidate) => CAPITAL_LABEL(candidate.figure))
        : [];
    const head = capital === 'amount' ? [CAPITAL_LABEL(narrow(choice, 'amount').figure)] : [];
    const named = analysis.payload.capital_gaps_one_off.map((item) => item.name);
    expect(named.slice(0, 1)).toEqual(head);
    expect(named.filter((name) => order.includes(name))).toEqual(order);
  });
});

// Story 5.5b, the seed time: `pnpm seed` checks each of its rows through `subjectAnalysis` on one transaction, and
// `pnpm explain` each subject on the reader. Both read the candidates once per industry and year on that client
// (`candidatesOf`'s map in scripts/explain-compute.ts), not once per row: with the map removed, every subject reads
// them again. The subjects are the seed's first 40 full-run explained rows in byte order; only their industry and year
// are compared, never an orgnr.
describe('the candidate read', () => {
  it('reads the candidates once per industry and year when several subjects go through the same client', async () => {
    const reads: string[] = [];
    const counted = postgres(readerUrl, {
      max: 1,
      onnotice: () => {},
      debug: (_connection, query, parameters) => {
        if (query === CANDIDATES_SQL) reads.push(`${String(parameters[1])}/${String(parameters[2])}`);
      },
    });
    try {
      await counted.begin(async (tx) => {
        const rows = await tx<{ orgnr: string }[]>`
          select orgnr from register.explanation
           where not sample and status = 'explained'
           order by orgnr collate "C" limit 40`;
        expect(rows).toHaveLength(40);
        for (const { orgnr } of rows) narrow(await compute.subjectAnalysis(orgnr, tx), 'analysis', orgnr);
        expect(reads).not.toHaveLength(0);
        expect(reads.length).toBeLessThan(rows.length);
        expect(new Set(reads).size).toBe(reads.length);
        // The same subjects again on the same client read nothing more.
        const first = [...reads];
        for (const { orgnr } of rows) await compute.subjectAnalysis(orgnr, tx);
        expect(reads).toEqual(first);
      });
    } finally {
      await counted.end();
    }
  });
});
