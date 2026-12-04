// A pnpm explain run against stored model responses and an in-memory store
// (Story 4.1), so no test needs a key and none reaches the network. The
// analyses are demo A's default analysis from the committed seed, stored
// under invented orgnrs; no labelled-set orgnr appears.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseArgs, refusedFile, writeRefusedFile } from '../../scripts/explain.ts';
import Anthropic from '@anthropic-ai/sdk';
import {
  BatchUnavailable,
  type BatchesApi,
  type ModelClient,
  NoModelKey,
  batchClient,
  createModelClient,
  toBatchResult,
  toBatchUnavailable,
} from '../../scripts/classify/model-client.ts';
import {
  MAX_ATTEMPTS,
  MODEL_ID,
  MAX_TOKENS,
  PROMPT_FRAGMENTS,
  REQUEST_SETTINGS,
  SYSTEM_PROMPT,
  openingOf,
  parseTemplate,
  promptHash,
  requestParams,
} from '../../scripts/explain/request.ts';
import {
  type BatchRecord,
  type BatchRequestRecord,
  type Computed,
  type Counts,
  type ExplanationRow,
  type Failure,
  type Options,
  Refusal,
  type Store,
  type StoredExplanation,
  ceilingDollars,
  planLines,
  runExplain,
  storedResponses,
} from '../../scripts/explain/run.ts';
import { SLOT_FIELD_MEANINGS, defaultAnalysis, type ExplanationAnalysis, type ExplanationPayload } from '../../src/analysis/explanation-payload.ts';
import { DEMO_COMPANIES } from '../../src/demo-companies.ts';
import { Decimal } from '../../src/engine/decimal.ts';
import { digest } from '../../src/engine/digest.ts';
import { figureTest } from '../../src/explanation/figure-test.ts';
import { phraseTest } from '../../src/explanation/phrase-test.ts';
import { narrow } from '../narrow.ts';
import { CENTRAL, READING_SEED, costPlan, payloadKind, readingDraw, readingOrder, sampleOrder } from '../../scripts/explain/plan.ts';
import { seedInput } from './seed-analysis.ts';
import { storedRow as fixtureRow } from '../explanation/figure-fixture.ts';
import { MINIMAL } from '../explanation/phrase-fixture.ts';

const AT = new Date('2026-11-27T12:00:00Z');
const [GOOD, DIGIT, UNKNOWN, TRUNCATED] = ['100000001', '100000002', '100000003', '100000004'] as const;
// Story 4.2: RETRIED's stored responses are refused, refused, good; WORD's is a number word on every send.
const [RETRIED, WORD] = ['100000009', '100000010'] as const;
// Story 4.3a: PHRASED's stored responses are a «bør» the figure test passes, then good; ALWAYS_PHRASED's is that «bør» on every send.
const [PHRASED, ALWAYS_PHRASED] = ['100000012', '100000013'] as const;
const RESPONSES: unknown[] = JSON.parse(readFileSync(path.join(import.meta.dirname, '../fixtures/explain/responses.json'), 'utf8'));
const CAP = new Decimal(10);
const MARKER = 'sk-ant-test-marker-never-printed';

const demoA = (() => {
  const input = seedInput(DEMO_COMPANIES[0].orgnr);
  return narrow(defaultAnalysis(input.funnel, input.filing, input.candidates), 'analysis').analysis;
})();

type Run = { counts?: Counts; failures?: readonly Failure[]; error?: string | null };

/** A batch as run.explain_batch holds it. */
type BatchRow = { record: BatchRecord | { readonly batchId: string; readonly requests: readonly BatchRequestRecord[] }; collectedAt: Date | null; lostReason: string | null };

/**
 * The store in memory, with the database's write rule: rows keyed (orgnr,
 * sample), `rows` the full run's and `sampleRows` the samples'; a failed row
 * never replaces an explained one of the same key (the upsert's WHERE in
 * scripts/explain.ts, tested against Postgres in test/db/explanation.test.ts),
 * except a final refusal's (Story 5.5a, decision 6).
 */
function fakeStore(computed: Readonly<Record<string, Computed>>, dataset: 'demo' | 'full' | null = 'demo', outsideSeed = 0) {
  const rows = new Map<string, ExplanationRow>();
  const sampleRows = new Map<string, ExplanationRow>();
  const batches = new Map<string, BatchRow>();
  const runs: Run[] = [];
  const of = (sample: boolean) => (sample ? sampleRows : rows);
  let started = 0;
  const store: Store = {
    subjects: () => Promise.resolve(Object.keys(computed).sort()),
    analysis: (orgnr) => {
      const found = computed[orgnr];
      if (found === undefined) throw new Error('no such subject');
      return Promise.resolve(found);
    },
    dataset: () => Promise.resolve(dataset),
    documentCompaniesOutsideManifest: () => Promise.resolve(outsideSeed),
    stored: () => Promise.resolve([...rows.values(), ...sampleRows.values()] as StoredExplanation[]),
    write: (written, batch, finalRefusals = new Set()) => {
      const entry = batches.get(batch.batchId);
      if (entry === undefined || entry.collectedAt !== null || entry.lostReason !== null) throw new Error(`batch ${batch.batchId} is not uncollected`);
      for (const orgnr of finalRefusals) {
        if (!written.some((row) => row.orgnr === orgnr && row.status === 'failed')) throw new Error('a final refusal names no failed row');
      }
      for (const row of written) {
        if (row.batch_id !== batch.batchId) throw new Error('a row names another batch');
        const map = of(row.sample);
        if (row.status === 'failed' && map.get(row.orgnr)?.status === 'explained' && !finalRefusals.has(row.orgnr)) continue;
        map.set(row.orgnr, row);
      }
      entry.collectedAt = batch.collectedAt;
      return Promise.resolve();
    },
    markFailed: (orgnrs, sample, at) => {
      const map = of(sample);
      for (const orgnr of orgnrs) {
        const row = map.get(orgnr);
        if (row === undefined || row.status !== 'explained') continue;
        map.set(orgnr, { ...row, status: 'failed', template: null, slot_ids: null, batch_id: null, generated_at: at });
      }
      return Promise.resolve();
    },
    recordBatch: (record) => {
      if (batches.has(record.batchId)) throw new Error(`batch ${record.batchId} is recorded already`);
      batches.set(record.batchId, { record, collectedAt: null, lostReason: null });
      return Promise.resolve();
    },
    uncollectedBatches: () =>
      Promise.resolve(
        [...batches.values()]
          .filter((entry) => entry.collectedAt === null && entry.lostReason === null)
          .map((entry) => ({ batchId: entry.record.batchId, requests: entry.record.requests })),
      ),
    markLost: (batchId, reason) => {
      const entry = batches.get(batchId);
      if (entry === undefined || entry.collectedAt !== null || entry.lostReason !== null) throw new Error(`batch ${batchId} is not uncollected`);
      entry.lostReason = reason;
      return Promise.resolve();
    },
    startRun: () => {
      started += 1;
      runs.push({});
      return Promise.resolve(String(started));
    },
    endRun: (id, _at, result) => {
      Object.assign(runs[Number(id) - 1] ?? {}, result);
      return Promise.resolve();
    },
  };
  return { store, rows, sampleRows, batches, runs };
}

/** A request of demo A's analysis, as a run would have recorded it. */
function request(orgnr: string, overrides: Partial<BatchRequestRecord> = {}): BatchRequestRecord {
  return {
    orgnr,
    analysis_digest: demoA.digest,
    filing_year: 2025,
    prompt_hash: promptHash(),
    model_id: MODEL_ID,
    sample: false,
    ...overrides,
  };
}

/** The batch an interrupted run left uncollected, `left-batch`, of these requests. */
function leftBatch(batches: Map<string, BatchRow>, requests: readonly BatchRequestRecord[], batchId = 'left-batch') {
  batches.set(batchId, { record: { batchId, requests }, collectedAt: null, lostReason: null });
}

const explaining = (analysis: ExplanationAnalysis = demoA): Computed => ({ kind: 'analysis', analysis });
const ALL: Options = { selection: { kind: 'all' }, labelled: () => new Set() };

/** The refused files a run wrote, by run id, in memory (scripts/explain.ts writes them under .local/explain-refused/). */
type RefusedFiles = Map<string, readonly string[]>;

function deps(store: Store, model: () => ModelClient<ExplanationPayload>, log: (line: string) => void = () => {}, refusedFiles: RefusedFiles = new Map()) {
  const writeRefused = (runId: string, lines: readonly string[]) => {
    if (refusedFiles.has(runId)) throw new Error(`the refused file of run ${runId} is written twice`);
    refusedFiles.set(runId, lines);
    return Promise.resolve();
  };
  return { store, model, now: () => AT, sleep: () => Promise.resolve(), log, writeRefused };
}

/**
 * GOOD's stored response, which passes parseTemplate, the figure test and the phrase test on demo A's analysis: a
 * stored explained row holds it, so the current checks pass it (X1, Story 5.5a decision 8).
 */
const GOOD_TEMPLATE = narrow(parseTemplate(storedText(GOOD), demoA.slots), 'template');

function storedText(orgnr: string): string {
  const entry = RESPONSES.find((candidate) => (candidate as { custom_id: string }).custom_id === orgnr);
  const result = toBatchResult(entry as Parameters<typeof toBatchResult>[0]);
  if (result.outcome.kind !== 'text') throw new Error(`${orgnr} has no stored text`);
  return result.outcome.text;
}

/** A stored row as a run would have written it for demo A's analysis. */
function storedRow(orgnr: string, status: ExplanationRow['status'], overrides: Partial<ExplanationRow> = {}): ExplanationRow {
  return {
    orgnr,
    status,
    template: status === 'explained' ? GOOD_TEMPLATE.template : null,
    slot_ids: status === 'explained' ? GOOD_TEMPLATE.slotIds : null,
    filing_year: 2025,
    analysis_digest: demoA.digest,
    prompt_hash: promptHash(),
    model_id: MODEL_ID,
    dataset: 'demo',
    sample: false,
    batch_id: status === 'explained' ? 'earlier-batch' : null,
    generated_at: AT,
    ...overrides,
  };
}

/**
 * The stored-responses client, also answering a batch an earlier run left
 * pending (`left-batch`) from the stored responses of `orgnrs`.
 */
function resuming(orgnrs: readonly string[]) {
  const model = storedResponses(RESPONSES);
  const left = RESPONSES.filter((entry) => orgnrs.includes((entry as { custom_id: string }).custom_id));
  return {
    ...model,
    async *results(batchId: string) {
      if (batchId !== 'left-batch') {
        yield* model.results(batchId);
        return;
      }
      await Promise.resolve();
      for (const entry of left) yield toBatchResult(entry as Parameters<typeof toBatchResult>[0]);
    },
  };
}

const noModel = () => {
  throw new Error('the model was reached');
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('a run', () => {
  it('runs from stored responses without a key', async () => {
    vi.stubEnv('ANTHROPIC_API_KEY', '');
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const { store, rows } = fakeStore({ [GOOD]: explaining() });
    const model = storedResponses(RESPONSES);
    expect(await runExplain(deps(store, () => model), ALL, CAP)).toBe(0);
    expect(rows.get(GOOD)).toMatchObject({ status: 'explained', batch_id: 'stored-batch-1', sample: false });
    expect(rows.get(GOOD)?.slot_ids).toEqual([
      'aar',
      'driftsmargin.egen',
      'driftsmargin.retning',
      'driftsmargin.median',
      'driftsmargin.gap',
      'arbeidskapital.gap',
      'arbeidskapital.rang',
      'kfd.gap',
      'kfd.rang',
      'lgd.gap',
      'lgd.rang',
      'oml.egen',
      'oml.plassering',
      // Story 5.5b, 2026-12-04: the stored response's placement is followed by «av {{antall}}» (placement_without_count).
      'antall',
    ]);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('stores the model, the hash of the prompt sent and the dataset', async () => {
    const { store, rows } = fakeStore({ [GOOD]: explaining() }, 'full');
    const model = storedResponses(RESPONSES);
    await runExplain(deps(store, () => model), ALL, CAP);
    const sent = model.submitted.flat();
    expect(sent).toHaveLength(1);
    const request = sent[0];
    if (request === undefined) throw new Error('nothing was sent');
    const params = requestParams(request.input);
    const { model: modelId, system, messages, ...settings } = params;
    expect(messages).toEqual([{ role: 'user', content: JSON.stringify(demoA.payload) }]);
    expect(modelId).toBe('claude-haiku-5-5');
    const row = rows.get(GOOD);
    expect(row?.model_id).toBe('claude-haiku-5-5');
    const { slot_fields } = JSON.parse(String(messages[0]?.content)) as { slot_fields: unknown };
    expect(row?.prompt_hash).toBe(digest({ system, settings, slot_fields } as never));
    expect(row?.dataset).toBe('full');
    expect(row?.analysis_digest).toBe(demoA.digest);
    expect(row?.filing_year).toBe(2025);
  });

  it('a digit outside a slot is not stored', async () => {
    const { store, rows, runs } = fakeStore({ [DIGIT]: explaining() });
    expect(await runExplain(deps(store, () => storedResponses(RESPONSES)), ALL, CAP)).toBe(1);
    expect(rows.get(DIGIT)).toMatchObject({ status: 'failed', template: null, slot_ids: null });
    expect(runs[0]?.failures).toEqual([{ orgnr: DIGIT, reason: 'digit_outside_slot' }]);
    expect(runs[0]?.counts?.failure_reasons).toEqual({ digit_outside_slot: 1 });
  });

  it('a sample run prints each refused text with its reason, stores no text and shows no orgnr', async () => {
    const stored = RESPONSES.find((entry) => (entry as { custom_id?: unknown }).custom_id === DIGIT) as
      | { result: { message: { content: { type: string; text: string }[] } } }
      | undefined;
    const text = stored?.result.message.content.find((part) => part.type === 'text')?.text;
    expect(text).toMatch(/\d/);
    const sample: Options = { selection: { kind: 'sample', size: 1 }, labelled: () => new Set() };
    const run = async (options: Options) => {
      const { store, rows, sampleRows, runs } = fakeStore({ [DIGIT]: explaining() });
      const lines: string[] = [];
      expect(await runExplain(deps(store, () => storedResponses(RESPONSES), (line) => lines.push(line)), options, CAP)).toBe(1);
      return { lines, row: (options.selection.kind === 'all' ? rows : sampleRows).get(DIGIT), run: runs[0] };
    };

    const drawn = await run(sample);
    expect(drawn.lines.filter((line) => line.startsWith('explain: refused'))).toEqual([
      `explain: refused (digit_outside_slot): ${JSON.stringify(text)}`,
    ]);
    expect(drawn.lines.filter((line) => line.includes(DIGIT))).toEqual([]);
    expect(drawn.row).toMatchObject({ status: 'failed', template: null, slot_ids: null });
    expect(JSON.stringify(drawn.run)).not.toContain(JSON.stringify(text).slice(1, -1));

    // A full run prints no refused text: only a sample explains itself.
    const full = await run(ALL);
    expect(full.lines.filter((line) => line.startsWith('explain: refused'))).toEqual([]);
  });

  it('a full run prints no text and writes refused templates without orgnr, never a labelled one', async () => {
    const textOf = (orgnr: string) =>
      (RESPONSES as { custom_id: string; result: { message?: { content: { type: string; text: string }[] } } }[])
        .filter((entry) => entry.custom_id === orgnr)
        .map((entry) => entry.result.message?.content.find((part) => part.type === 'text')?.text ?? '');
    // DIGIT and UNKNOWN are refused at every attempt; UNKNOWN is in the labelled set; GOOD is explained.
    const [digitText = ''] = textOf(DIGIT);
    const [unknownText = ''] = textOf(UNKNOWN);
    const [goodText = ''] = textOf(GOOD);
    expect([digitText, unknownText, goodText].filter((text) => text.length > 0)).toHaveLength(3);
    const { store, runs } = fakeStore({ [GOOD]: explaining(), [DIGIT]: explaining(), [UNKNOWN]: explaining() });
    const lines: string[] = [];
    const files: RefusedFiles = new Map();
    const options: Options = { selection: { kind: 'all' }, labelled: () => new Set([UNKNOWN]) };
    expect(await runExplain(deps(store, () => storedResponses(RESPONSES), (line) => lines.push(line), files), options, CAP)).toBe(1);
    // The file holds DIGIT's refused text, with its reason and attempt and no orgnr; UNKNOWN's is counted only.
    expect([...files.keys()]).toEqual(['1']);
    expect(files.get('1')).toEqual([JSON.stringify({ reason: 'digit_outside_slot', attempt: MAX_ATTEMPTS, template: digitText })]);
    expect(JSON.stringify([...files.values()])).not.toContain(DIGIT);
    expect(JSON.stringify([...files.values()])).not.toContain(JSON.stringify(unknownText).slice(1, -1));
    expect(runs[0]?.counts).toMatchObject({ refused_written: 1, refused_labelled: 1, failed: 2, explained: 1 });
    // The terminal shows no text, no example and no orgnr: the refused file only by its run id and counts.
    const printed = lines.join('\n');
    for (const text of [digitText, unknownText, goodText]) expect(printed).not.toContain(text.slice(0, 40));
    expect(lines.filter((line) => line.startsWith('explain: example') || line.startsWith('explain: refused ('))).toEqual([]);
    for (const orgnr of [GOOD, DIGIT, UNKNOWN]) expect(printed).not.toContain(orgnr);
    expect(lines).toContain('explain: texts refused at the last attempt: 1 written to .local/explain-refused/run-1.jsonl; 1 of the labelled set counted only');
  });

  it('the writer creates .local/explain-refused/run-<id>.jsonl with the lines and a final newline, and refuses an existing file (review fix R4)', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'explain-refused-'));
    try {
      const lines = [JSON.stringify({ reason: 'digit_outside_slot', attempt: 3, template: 'a' }), JSON.stringify({ reason: 'unknown_slot', attempt: 3, template: 'b' })];
      await writeRefusedFile(root, '17', lines);
      const file = path.join(root, '.local', 'explain-refused', 'run-17.jsonl');
      expect(readFileSync(file, 'utf8')).toBe(`${lines[0]}\n${lines[1]}\n`);
      await expect(writeRefusedFile(root, '17', ['{}'])).rejects.toMatchObject({ code: 'EEXIST' });
      expect(readFileSync(file, 'utf8')).toBe(`${lines[0]}\n${lines[1]}\n`);
    } finally {
      rmSync(root, { recursive: true });
    }
  });

  it('the refused file lies under .local/explain-refused/, which git ignores', () => {
    const root = path.resolve(import.meta.dirname, '../..');
    const file = path.relative(root, refusedFile(root, '17'));
    expect(file.split(path.sep)).toEqual(['.local', 'explain-refused', 'run-17.jsonl']);
    // --no-index: whether a file at this path would be ignored, whether or not it exists.
    expect(spawnSync('git', ['check-ignore', '-q', '--no-index', file.split(path.sep).join('/')], { cwd: root }).status).toBe(0);
  });

  it("a run whose only refused text is a labelled company's writes no file and says so (review fix R9)", async () => {
    const { store } = fakeStore({ [DIGIT]: explaining() });
    const files: RefusedFiles = new Map();
    const lines: string[] = [];
    const options: Options = { selection: { kind: 'all' }, labelled: () => new Set([DIGIT]) };
    expect(await runExplain(deps(store, () => storedResponses(RESPONSES), (line) => lines.push(line), files), options, CAP)).toBe(1);
    expect(files.size).toBe(0);
    expect(lines).toContain('explain: texts refused at the last attempt: none written, no file; 1 of the labelled set counted only');
  });

  it('a run that ends in an error still writes the texts refused before it (review fix R8)', async () => {
    const { store, runs } = fakeStore({ [DIGIT]: explaining() });
    // DIGIT is refused at its last attempt; the write of that batch's rows then fails.
    const failing: Store = {
      ...store,
      write: (rows, batch) => (batch.batchId === 'stored-batch-3' ? Promise.reject(new Error('disk full')) : store.write(rows, batch)),
    };
    const files: RefusedFiles = new Map();
    await expect(runExplain(deps(failing, () => storedResponses(RESPONSES), () => {}, files), ALL, CAP)).rejects.toThrow(/disk full/);
    expect(runs[0]?.error).toBe('Error: disk full');
    expect([...files.keys()]).toEqual(['1']);
    expect(files.get('1')?.map((line) => (JSON.parse(line) as { reason: string }).reason)).toEqual(['digit_outside_slot']);
  });

  it('a run with no refused text writes no refused file', async () => {
    const { store } = fakeStore({ [GOOD]: explaining() });
    const files: RefusedFiles = new Map();
    expect(await runExplain(deps(store, () => storedResponses(RESPONSES), () => {}, files), ALL, CAP)).toBe(0);
    expect(files.size).toBe(0);
  });

  it('an unknown slot is not stored', async () => {
    const { store, rows, runs } = fakeStore({ [UNKNOWN]: explaining() });
    expect(await runExplain(deps(store, () => storedResponses(RESPONSES)), ALL, CAP)).toBe(1);
    expect(rows.get(UNKNOWN)).toMatchObject({ status: 'failed', template: null });
    expect(runs[0]?.failures).toEqual([{ orgnr: UNKNOWN, reason: 'unknown_slot' }]);
  });

  it("counts a failed response's tokens", async () => {
    const { store, rows, runs } = fakeStore({ [TRUNCATED]: explaining() });
    expect(await runExplain(deps(store, () => storedResponses(RESPONSES)), ALL, CAP)).toBe(1);
    expect(rows.get(TRUNCATED)?.status).toBe('failed');
    expect(runs[0]?.failures).toEqual([{ orgnr: TRUNCATED, reason: 'stop_max_tokens' }]);
    // Story 4.2: a text cut at max_tokens is sent again; each of the MAX_ATTEMPTS billed responses counts.
    expect(runs[0]?.counts?.attempts).toEqual([1, 1, 1]);
    expect(runs[0]?.counts?.input_tokens).toBe(1800 * MAX_ATTEMPTS);
    expect(runs[0]?.counts?.output_tokens).toBe(1000 * MAX_ATTEMPTS);
  });

  it('an empty group makes no call and is counted by reason', async () => {
    const { store, rows, runs } = fakeStore({
      '100000005': { kind: 'empty', reason: 'subject_no_revenue' },
      '100000006': { kind: 'empty', reason: 'subject_no_revenue' },
      '100000007': { kind: 'empty', reason: null },
      '100000008': { kind: 'no_peer_group' },
    });
    expect(await runExplain(deps(store, noModel), ALL, CAP)).toBe(0);
    expect(rows.size).toBe(0);
    expect(runs[0]?.counts).toMatchObject({
      subjects: 4,
      with_peer_group: 0,
      empty: { subject_no_revenue: 2, no_reason: 1 },
      no_peer_group: 1,
      sent: 0,
    });
    expect(runs[0]?.error).toBeNull();
  });

  it('refuses above --max-usd', async () => {
    const { store, rows, runs } = fakeStore({ [GOOD]: explaining() });
    const model = storedResponses(RESPONSES);
    await expect(runExplain(deps(store, () => model), ALL, new Decimal('0.000001'))).rejects.toBeInstanceOf(Refusal);
    expect(model.submitted).toEqual([]);
    expect(rows.size).toBe(0);
    expect(runs[0]?.error).toMatch(/above --max-usd/);
  });

  it('a sample is drawn outside the labelled set', async () => {
    const subjects = Object.fromEntries(['100000001', '100000002', '100000003', '100000004', '100000005', '100000006'].map((o) => [o, explaining()]));
    const labelled = new Set(['100000001', '100000003', '100000005']);
    const { store, rows, sampleRows } = fakeStore(subjects);
    const model = storedResponses([]);
    await runExplain(deps(store, () => model), { selection: { kind: 'sample', size: 2 }, labelled: () => labelled }, CAP);
    const sent = model.submitted.flat().map((request) => request.orgnr);
    expect(sent).toHaveLength(2);
    expect(sent.filter((orgnr) => labelled.has(orgnr))).toEqual([]);
    expect([...sampleRows.values()].map((row) => row.sample)).toEqual([true, true]);
    expect(rows.size).toBe(0);
  });

  it('the sample keeps drawing until it holds size subjects with a peer group', async () => {
    const subjects: Record<string, Computed> = {};
    for (let i = 10; i < 20; i += 1) subjects[`1000000${i}`] = i < 16 ? { kind: 'empty', reason: 'subject_no_revenue' } : { kind: 'no_peer_group' };
    subjects['100000030'] = explaining();
    subjects['100000031'] = explaining();
    const { store, runs } = fakeStore(subjects);
    const model = storedResponses([]);
    await runExplain(deps(store, () => model), { selection: { kind: 'sample', size: 2 }, labelled: () => new Set() }, CAP);
    expect(model.submitted.flat().map((request) => request.orgnr).sort()).toEqual(['100000030', '100000031']);
    const counts = runs[0]?.counts;
    expect(counts?.with_peer_group).toBe(2);
    // Every subject drawn is counted, and the draw met empty groups or companies without a filing before it had two.
    expect(counts?.subjects).toBe(2 + (counts?.empty.subject_no_revenue ?? 0) + (counts?.no_peer_group ?? 0));
    expect(counts?.subjects).toBeGreaterThan(2);
  });

  it('an explained row under the same digest, model and prompt is not sent again', async () => {
    const { store, rows, runs } = fakeStore({ [GOOD]: explaining() });
    rows.set(GOOD, storedRow(GOOD, 'explained'));
    expect(await runExplain(deps(store, noModel), ALL, CAP)).toBe(0);
    expect(runs[0]?.counts).toMatchObject({ sent: 0, unchanged: 1 });
    expect(rows.get(GOOD)?.template).toBe(GOOD_TEMPLATE.template);
  });

  it.each([
    ['not sent, counted and printed by --plan', false],
    ['sent with --retry-failed', true],
  ] as const)('a failed row is not sent again unless asked: %s', async (_label, retryFailed) => {
    const { store, rows, runs } = fakeStore({ [GOOD]: explaining() });
    rows.set(GOOD, storedRow(GOOD, 'failed'));
    const options: Options = { ...ALL, retryFailed };
    const lines = await planLines(store, options, () => AT);
    expect(lines).toContain(`  would send ${retryFailed ? 1 : 0}; unchanged 0; pending 0`);
    expect(lines).toContain(
      `  failed under the same digest, model and prompt, not sent again${retryFailed ? '' : ' (--retry-failed sends them)'}: ${retryFailed ? 0 : 1}`,
    );
    const model = storedResponses(RESPONSES);
    await runExplain(deps(store, () => model), options, CAP);
    expect(model.submitted.flat().map((request) => request.orgnr)).toEqual(retryFailed ? [GOOD] : []);
    expect(runs[1]?.counts).toMatchObject({ failed_unchanged: retryFailed ? 0 : 1, sent: retryFailed ? 1 : 0 });
    expect(rows.get(GOOD)?.status).toBe(retryFailed ? 'explained' : 'failed');
  });

  it('a failed row under another digest, model or prompt is sent again without being asked', async () => {
    const { store, rows } = fakeStore({ [GOOD]: explaining(), [DIGIT]: explaining(), [UNKNOWN]: explaining() });
    rows.set(GOOD, storedRow(GOOD, 'failed', { analysis_digest: '0'.repeat(64) }));
    rows.set(DIGIT, storedRow(DIGIT, 'failed', { model_id: 'claude-other' }));
    rows.set(UNKNOWN, storedRow(UNKNOWN, 'failed', { prompt_hash: '0'.repeat(64) }));
    const model = storedResponses(RESPONSES);
    await runExplain(deps(store, () => model), ALL, CAP);
    expect(model.submitted[0]?.map((request) => request.orgnr)).toEqual([GOOD, DIGIT, UNKNOWN]);
  });

  it('every subject is in exactly one count, and the counts sum to subjects', async () => {
    const nothing: ExplanationAnalysis = { ...demoA, payload: { ...demoA.payload, profit_gaps_per_year: [], capital_gaps_one_off: [], strengths: [] } };
    const [UNCHANGED, FAILED_UNCHANGED, NOTHING, EMPTY, NONE] = ['100000030', '100000031', '100000032', '100000033', '100000034'];
    // LOST is in a batch the API has lost: it is sent again and explained (review fix R12).
    const LOST = '100000014';
    const { store, rows, batches, runs } = fakeStore({
      [GOOD]: explaining(),
      [DIGIT]: explaining(),
      [UNCHANGED]: explaining(),
      [FAILED_UNCHANGED]: explaining(),
      [NOTHING]: explaining(nothing),
      [EMPTY]: { kind: 'empty', reason: 'subject_no_revenue' },
      [NONE]: { kind: 'no_peer_group' },
      [LOST]: explaining(),
    });
    rows.set(UNCHANGED, storedRow(UNCHANGED, 'explained'));
    rows.set(FAILED_UNCHANGED, storedRow(FAILED_UNCHANGED, 'failed'));
    // A stale row: NOTHING's explained row is failed, and it is counted under nothing_to_explain only.
    rows.set(NOTHING, storedRow(NOTHING, 'explained'));
    leftBatch(batches, [request(LOST)]);
    await runExplain(deps(store, () => storedResponses(RESPONSES, { 'left-batch': { reason: 'not_found', at: 'ended' } })), ALL, CAP);
    const counts = runs[0]?.counts;
    if (counts === undefined) throw new Error('the run wrote no counts');
    expect(counts).toMatchObject({
      subjects: 8,
      explained: 2,
      failed: 1,
      unchanged: 1,
      failed_unchanged: 1,
      nothing_to_explain: 1,
      no_peer_group: 1,
      stale_failed: { nothing_to_explain: 1 },
      lost_batches: 1,
    });
    expect(counts.empty).toEqual({ subject_no_revenue: 1 });
    // The failures hold the stale row and the lost batch too; the sum counts a failure once, by counts.failed.
    expect(runs[0]?.failures).toEqual([
      { orgnr: NOTHING, reason: 'nothing_to_explain' },
      { orgnr: null, reason: 'batch_lost_not_found' },
      { orgnr: DIGIT, reason: 'digit_outside_slot' },
    ]);
    const empty = Object.values(counts.empty).reduce((sum, n) => sum + n, 0);
    expect(
      counts.explained + counts.failed + counts.unchanged + counts.failed_unchanged + empty + counts.nothing_to_explain + counts.no_peer_group + counts.without_capital_gap,
    ).toBe(counts.subjects);
  });

  it("a sample's explained row is sent again by a full run, and stays beside the full run's", async () => {
    const { store, rows, sampleRows, runs } = fakeStore({ [GOOD]: explaining() });
    const sampled = storedRow(GOOD, 'explained', { sample: true });
    sampleRows.set(GOOD, sampled);
    const model = storedResponses(RESPONSES);
    await runExplain(deps(store, () => model), ALL, CAP);
    expect(model.submitted.flat().map((request) => request.orgnr)).toEqual([GOOD]);
    expect(runs[0]?.counts).toMatchObject({ sent: 1, unchanged: 0 });
    expect(rows.get(GOOD)).toMatchObject({ status: 'explained', sample: false });
    expect(sampleRows.get(GOOD)).toEqual(sampled);
  });

  it('a company in an uncollected batch is not sent new (decision 5)', async () => {
    const { store, batches, runs } = fakeStore({ [GOOD]: explaining() });
    leftBatch(batches, [request(GOOD)]);
    const model = resuming([]);
    await runExplain(deps(store, () => model), ALL, CAP);
    expect(model.submitted).toEqual([]);
    expect(runs[0]?.counts).toMatchObject({ sent: 0, pending: 1 });
  });

  it('resumes an uncollected batch', async () => {
    const { store, rows, batches, runs } = fakeStore({ [GOOD]: explaining() });
    leftBatch(batches, [request(GOOD)]);
    const model = resuming([GOOD]);
    expect(await runExplain(deps(store, () => model), ALL, CAP)).toBe(0);
    expect(model.submitted).toEqual([]);
    expect(rows.get(GOOD)).toMatchObject({ status: 'explained', batch_id: 'left-batch', analysis_digest: demoA.digest });
    expect(batches.get('left-batch')?.collectedAt).toEqual(AT);
    expect(runs[0]?.counts).toMatchObject({ explained: 1, failed: 0, attempts: [1] });
  });

  it.each([
    ["a sample run leaves a full run's uncollected batch", false, { kind: 'sample', size: 1 }],
    ["a full run leaves a sample's uncollected batch", true, { kind: 'all' }],
  ] as const)('%s: uncollected, outside its ceiling, its company sent new (R12)', async (_label, batchSample, selection) => {
    const { store, rows, sampleRows, batches, runs } = fakeStore({ [GOOD]: explaining() });
    leftBatch(batches, [request(GOOD, { sample: batchSample })]);
    const options: Options = { selection, labelled: () => new Set() };
    const plan = await planLines(store, options, () => AT);
    expect(plan).toContain('  would send 1; unchanged 0; pending 0');
    expect(plan.filter((line) => line.startsWith(`  ceiling over all 3 attempts, checked against --max-usd: $${costPlan([demoA]).ceiling.usd.mul(MAX_ATTEMPTS).toFixed(4, Decimal.ROUND_UP)};`))).toHaveLength(1);
    const model = resuming([GOOD]);
    expect(await runExplain(deps(store, () => model), options, CAP)).toBe(0);
    expect(batches.get('left-batch')).toMatchObject({ collectedAt: null, lostReason: null });
    expect(model.submitted.flat().map((item) => [item.orgnr])).toEqual([[GOOD]]);
    // Its row is the run's own kind; the other kind has none.
    expect((batchSample ? rows : sampleRows).get(GOOD)).toMatchObject({ status: 'explained', batch_id: 'stored-batch-1' });
    expect((batchSample ? sampleRows : rows).has(GOOD)).toBe(false);
    expect(runs[1]?.counts).toMatchObject({ pending: 0, attempts: [1] });
  });

  it('an uncollected request whose analysis changed is failed as analysis_changed', async () => {
    const { store, rows, batches, runs } = fakeStore({ [GOOD]: explaining() });
    leftBatch(batches, [request(GOOD, { analysis_digest: '0'.repeat(64) })]);
    const model = resuming([GOOD]);
    expect(await runExplain(deps(store, () => model), ALL, CAP)).toBe(1);
    expect(rows.get(GOOD)).toMatchObject({ status: 'failed', template: null, batch_id: 'left-batch' });
    expect(runs[0]?.failures).toEqual([{ orgnr: GOOD, reason: 'analysis_changed' }]);
  });

  it('an uncollected request with no result in its batch is failed as no_result_in_batch', async () => {
    const { store, rows, batches, runs } = fakeStore({ [GOOD]: explaining() });
    leftBatch(batches, [request(GOOD)]);
    const model = resuming([]);
    expect(await runExplain(deps(store, () => model), ALL, CAP)).toBe(1);
    expect(rows.get(GOOD)).toMatchObject({ status: 'failed', batch_id: 'left-batch' });
    expect(runs[0]?.failures).toEqual([{ orgnr: GOOD, reason: 'no_result_in_batch' }]);
  });

  it('records a sent batch before it waits for it, and writes no row until it is read (R17)', async () => {
    const { store, rows, batches } = fakeStore({ [GOOD]: explaining() });
    const model = storedResponses(RESPONSES);
    const seen: { recorded: boolean; row: boolean }[] = [];
    const watched = { ...model, ended: (id: string) => (seen.push({ recorded: batches.has(id), row: rows.has(GOOD) }), Promise.resolve(true)) };
    await runExplain(deps(store, () => watched), ALL, CAP);
    expect(seen).toEqual([{ recorded: true, row: false }]);
    expect(batches.get('stored-batch-1')?.record).toEqual({
      batchId: 'stored-batch-1',
      runId: '1',
      attempt: 1,
      submittedAt: AT,
      requests: [request(GOOD)],
    });
  });

  it('each stored row names its batch and its batch is collected (P4)', async () => {
    const { store, rows, batches } = fakeStore({ [GOOD]: explaining(), [RETRIED]: explaining() });
    const model = storedResponses(RESPONSES);
    expect(await runExplain(deps(store, () => model), ALL, CAP)).toBe(0);
    // GOOD is stored from attempt 1's batch, RETRIED from attempt 3's.
    expect([rows.get(GOOD)?.batch_id, rows.get(RETRIED)?.batch_id]).toEqual(['stored-batch-1', 'stored-batch-3']);
    expect([...batches.values()].map((entry) => [entry.record.batchId, entry.collectedAt, entry.lostReason])).toEqual([
      ['stored-batch-1', AT, null],
      ['stored-batch-2', AT, null],
      ['stored-batch-3', AT, null],
    ]);
  });
});

describe('the run record', () => {
  it('--plan writes one run record', async () => {
    const { store, rows, runs } = fakeStore({ [GOOD]: explaining(), '100000005': { kind: 'empty', reason: 'subject_currency' } });
    const lines = await planLines(store, ALL, () => AT);
    expect(lines.join('\n')).toMatch(/would send 1;/);
    expect(runs).toHaveLength(1);
    expect(runs[0]?.counts).toMatchObject({ plan: true, subjects: 2, with_peer_group: 1, empty: { subject_currency: 1 }, sent: 0 });
    expect(runs[0]?.error).toBeNull();
    expect(rows.size).toBe(0);
  });

  it('a run writes one run record', async () => {
    const { store, runs } = fakeStore({ [GOOD]: explaining() });
    await runExplain(deps(store, () => storedResponses(RESPONSES)), ALL, CAP);
    expect(runs).toHaveLength(1);
    expect(runs[0]?.counts).toMatchObject({ plan: false, sent: 1, explained: 1, failed: 0 });
    expect(runs[0]?.error).toBeNull();
  });

  it('a refused run still writes its run record', async () => {
    const { store, runs } = fakeStore({ [GOOD]: explaining() }, null);
    await expect(runExplain(deps(store, noModel), ALL, CAP)).rejects.toBeInstanceOf(Refusal);
    expect(runs).toHaveLength(1);
    expect(runs[0]?.error).toBe('Error: no dataset is loaded; run `pnpm seed` first');
  });
});

// Story 5.5b, decision 3: the runs are made on the database as `pnpm seed` leaves it, so their digests are the seed's.
describe('the local-documents guard (Story 5.5b, decision 3)', () => {
  const STALE = '100000030';
  const nothing: ExplanationAnalysis = {
    ...demoA,
    payload: { ...demoA.payload, profit_gaps_per_year: [], capital_gaps_one_off: [], strengths: [] },
  };

  it('a real run refuses when register.document holds companies the seed does not', async () => {
    // A company to send and a stale explained row a run would set to failed: neither is touched.
    const { store, rows, batches, runs } = fakeStore({ [GOOD]: explaining(), [STALE]: explaining(nothing) }, 'demo', 837);
    const stale = storedRow(STALE, 'explained');
    rows.set(STALE, stale);
    leftBatch(batches, [request(GOOD)]);
    const refusal = runExplain(deps(store, noModel), ALL, CAP);
    await expect(refusal).rejects.toBeInstanceOf(Refusal);
    await expect(refusal).rejects.toThrow(
      "register.document holds 837 companies the seed's manifest does not list (document_figure_orgnrs), so the analyses are not the seed's; run `pnpm seed` first. Nothing sent, nothing written",
    );
    expect(rows.get(STALE)).toEqual(stale);
    expect(rows.size).toBe(1);
    expect([...batches.values()].map((entry) => [entry.collectedAt, entry.lostReason])).toEqual([[null, null]]);
    expect(runs).toHaveLength(1);
    expect(runs[0]?.counts).toMatchObject({ document_companies_outside_manifest: 837, subjects: 0, sent: 0, stale_failed: {} });
    expect(runs[0]?.failures).toEqual([]);
    expect(runs[0]?.error).toContain('837 companies');
    expect(runs[0]?.error).not.toContain(GOOD);
  });

  it('a sample run refuses the same way', async () => {
    const { store, sampleRows, runs } = fakeStore({ [GOOD]: explaining() }, 'demo', 1);
    const sample: Options = { selection: { kind: 'sample', size: 1 }, labelled: () => new Set() };
    await expect(runExplain(deps(store, noModel), sample, CAP)).rejects.toBeInstanceOf(Refusal);
    expect(sampleRows.size).toBe(0);
    expect(runs[0]?.counts?.document_companies_outside_manifest).toBe(1);
  });

  it('--plan prints the local document companies and runs', async () => {
    const { store, rows, runs } = fakeStore({ [GOOD]: explaining() }, 'demo', 837);
    const lines = await planLines(store, ALL, () => AT);
    expect(lines).toContain("  companies in register.document outside the seed's manifest (a real run refuses above 0; run `pnpm seed` first): 837");
    expect(lines).toContain('  would send 1; unchanged 0; pending 0');
    expect(runs[0]?.counts).toMatchObject({ plan: true, document_companies_outside_manifest: 837, with_peer_group: 1 });
    expect(runs[0]?.error).toBeNull();
    expect(rows.size).toBe(0);
  });

  it('a seeded database (no company outside the manifest) runs', async () => {
    const { store, runs } = fakeStore({ [GOOD]: explaining() });
    expect(await runExplain(deps(store, () => storedResponses(RESPONSES)), ALL, CAP)).toBe(0);
    expect(runs[0]?.counts).toMatchObject({ document_companies_outside_manifest: 0, explained: 1 });
  });
});

// Story 5.5b, decision 9: the 30 texts a person reads.
describe('the reading draw (Story 5.5b, decision 9)', () => {
  it('the reading draw follows readingOrder outside the labelled set', () => {
    const orgnrs = Array.from({ length: 50 }, (_, at) => String(200000000 + at));
    const labelled = new Set(orgnrs.slice(0, 10));
    const rows = [
      ...orgnrs.map((orgnr, at) => ({ orgnr, status: at % 7 === 3 ? ('failed' as const) : ('explained' as const), sample: false })),
      // A sample row of a company is never drawn, nor a company with only a sample row.
      { orgnr: orgnrs[20] ?? '', status: 'explained' as const, sample: true },
      { orgnr: '299999999', status: 'explained' as const, sample: true },
    ];
    const eligible = rows.filter((row) => !row.sample && row.status === 'explained' && !labelled.has(row.orgnr)).map((row) => row.orgnr);
    expect(eligible.length).toBeGreaterThan(30);
    const expected = eligible
      .map((orgnr) => ({ orgnr, key: digest([READING_SEED, orgnr]) }))
      .sort((a, b) => (a.key < b.key ? -1 : 1))
      .map(({ orgnr }) => orgnr)
      .slice(0, 30);
    const drawn = readingDraw(rows, labelled);
    expect(READING_SEED).toBe('peerless-5.5b-reading');
    expect(drawn).toEqual(expected);
    expect(drawn).toHaveLength(30);
    expect(drawn.filter((orgnr) => labelled.has(orgnr))).toEqual([]);
    expect(new Set(drawn).size).toBe(30);
    // Its own order, not the sample order.
    expect(readingOrder(eligible, labelled)).not.toEqual(sampleOrder(eligible, labelled));
  });

  it('the reading draw refuses when fewer rows than asked are eligible', () => {
    const rows = Array.from({ length: 5 }, (_, at) => ({ orgnr: String(200000000 + at), status: 'explained' as const, sample: false }));
    expect(readingDraw(rows, new Set(), 5)).toHaveLength(5);
    expect(() => readingDraw(rows, new Set(), 6)).toThrow('the reading draw needs 6 explained full-run rows outside the labelled set; there are 5');
    expect(() => readingDraw(rows, new Set(['200000000']), 5)).toThrow('there are 4');
  });
});

describe('the plan', () => {
  it('--plan prints the count per wording', async () => {
    // Demo A: driftsmargin and lgd over the median, kfd under it; its strengths oml over it and andre under it
    // (vare is never a strength since Story 5.5a); three ranked capital gaps.
    const { store } = fakeStore({ [GOOD]: explaining(), [DIGIT]: explaining() });
    const lines = await planLines(store, ALL, () => AT);
    expect(lines).toContain('  direction words: «over medianen» 6, «under medianen» 4, «lik medianen» 0');
    expect(lines).toContain('  rank words: «det største kapitalgapet» 2, «det nest største kapitalgapet» 2, «det tredje største kapitalgapet» 2');
  });

  it('names no company', async () => {
    const { store } = fakeStore({ [GOOD]: explaining() });
    expect((await planLines(store, ALL, () => AT)).join('\n')).not.toContain(GOOD);
  });
});

describe('the key', () => {
  it('a real run without a key is refused and sends nothing', async () => {
    vi.stubEnv('ANTHROPIC_API_KEY', '');
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const empty = mkdtempSync(path.join(tmpdir(), 'explain-'));
    try {
      const { store, rows, runs } = fakeStore({ [GOOD]: explaining() });
      await expect(runExplain(deps(store, () => createModelClient(empty, requestParams)), ALL, CAP)).rejects.toBeInstanceOf(NoModelKey);
      expect(fetchSpy).not.toHaveBeenCalled();
      expect(rows.size).toBe(0);
      expect(runs[0]?.error).toMatch(/^Error: ANTHROPIC_API_KEY is not set/);
    } finally {
      rmSync(empty, { recursive: true });
    }
  });

  it('the key is never printed or recorded', async () => {
    vi.stubEnv('ANTHROPIC_API_KEY', MARKER);
    const lines: string[] = [];
    const { store, rows, runs } = fakeStore({ [GOOD]: explaining(), [DIGIT]: explaining() });
    lines.push(...(await planLines(store, ALL, () => AT)));
    await runExplain(deps(store, () => storedResponses(RESPONSES), (line) => lines.push(line)), ALL, CAP);
    expect(lines).not.toHaveLength(0);
    expect(runs).toHaveLength(2);
    const written = JSON.stringify({ lines, runs, rows: [...rows.values()] });
    expect(written).not.toContain(MARKER);
    expect(written).not.toContain('sk-ant');
  });

  it('--retry-failed is a flag beside the selection, given at most once', () => {
    expect(parseArgs(['--plan', '--all'])).toMatchObject({ retryFailed: false });
    expect(parseArgs(['--plan', '--all', '--retry-failed'])).toMatchObject({ plan: true, selection: { kind: 'all' }, retryFailed: true });
    expect(parseArgs(['--retry-failed', '--sample', '20', '--max-usd', '0.05'])).toMatchObject({ selection: { kind: 'sample', size: 20 }, retryFailed: true });
    expect(() => parseArgs(['--plan', '--all', '--retry-failed', '--retry-failed'])).toThrow(/--retry-failed is given twice/);
    expect(() => parseArgs(['--plan', '--retry-failed'])).toThrow(/exactly one/);
  });

  it('a real run needs --max-usd; --plan does not', () => {
    expect(() => parseArgs(['--sample', '20'])).toThrow(/--max-usd/);
    expect(parseArgs(['--plan', '--sample', '20'])).toMatchObject({ plan: true, selection: { kind: 'sample', size: 20 } });
    expect(() => parseArgs(['--plan'])).toThrow(/exactly one/);
  });

  // Story 4.3a, decision 9: a third selection.
  it('takes exactly one of --sample, --sample-capital and --all', () => {
    expect(parseArgs(['--plan', '--sample-capital', '20'])).toEqual({ plan: true, selection: { kind: 'sample_capital', size: 20 }, maxUsd: null, retryFailed: false });
    expect(parseArgs(['--sample-capital', '20', '--max-usd', '0.05'])).toMatchObject({ plan: false, selection: { kind: 'sample_capital', size: 20 } });
    expect(parseArgs(['--plan', '--all'])).toMatchObject({ selection: { kind: 'all' } });
    expect(() => parseArgs(['--sample-capital', '20'])).toThrow(/--max-usd/);
    expect(() => parseArgs(['--plan', '--sample-capital', '0'])).toThrow(/--sample-capital needs a positive whole number/);
    expect(() => parseArgs(['--plan', '--sample-capital'])).toThrow(/--sample-capital needs a positive whole number/);
    for (const both of [
      ['--sample', '20', '--sample-capital', '20'],
      ['--sample-capital', '20', '--all'],
      ['--sample', '20', '--all'],
      ['--sample-capital', '20', '--sample-capital', '5'],
      ['--all', '--all'],
    ]) {
      expect(() => parseArgs(['--plan', ...both])).toThrow(/exactly one of --sample <n>, --sample-capital <n> and --all/);
    }
  });
});

describe('the request and the template', () => {
  it('sends the payload as JSON and nothing else about the company', () => {
    const params = requestParams(demoA.payload);
    expect(params.model).toBe(MODEL_ID);
    expect(params.max_tokens).toBe(MAX_TOKENS);
    expect(params.system).toBe(SYSTEM_PROMPT);
    expect(params.messages).toEqual([{ role: 'user', content: JSON.stringify(demoA.payload) }]);
    expect(promptHash()).toBe(digest({ system: SYSTEM_PROMPT, settings: REQUEST_SETTINGS, slot_fields: SLOT_FIELD_MEANINGS } as never));
  });

  // Story 5.5a, decision 5 (replaces Story 4.3b's "the prompt's worked pattern passes both tests"): one fragment per
  // kind of item, each taken out of SYSTEM_PROMPT as the model reads it, parses on the fixture analysis. Since Story
  // 5.5b (Spec Change Log 2026-12-04) the three, read one after the other as one text, pass the figure test and the
  // phrase test: the strength's placement is a later one, followed by «av de sammenlignbare selskapene».
  it('each fragment of the prompt passes both tests', () => {
    const fragments = [...SYSTEM_PROMPT.matchAll(/^ {2}- a (profit gap|capital gap|strength): «(.+)»$/gmu)].map((match) => [match[1], match[2] ?? ''] as const);
    expect(fragments.map(([kind]) => kind)).toEqual(['profit gap', 'capital gap', 'strength']);
    expect(fragments.map(([, text]) => text)).toEqual([PROMPT_FRAGMENTS.profit, PROMPT_FRAGMENTS.capital, PROMPT_FRAGMENTS.strength]);
    // The fragments show the rules; the prompt says they are not sentences to copy.
    expect(SYSTEM_PROMPT).toContain('They are examples of the rules, not sentences to copy');
    for (const [kind, fragment] of fragments) expect(narrow(parseTemplate(fragment, MINIMAL.slots), 'template', kind).template, kind).toBe(fragment);
    const text = fragments.map(([, fragment]) => fragment).join(' ');
    const parsed = narrow(parseTemplate(text, MINIMAL.slots), 'template');
    const row = fixtureRow(parsed.template, MINIMAL);
    expect(figureTest(row, MINIMAL, 'demo')).toEqual({ kind: 'pass' });
    expect(phraseTest(row, MINIMAL)).toEqual({ kind: 'pass' });
    // {{antall}} and {{aar}} once each, in the first fragment only, as at a text's first key figure.
    const all = fragments.map(([, text]) => text).join(' ');
    expect(all.match(/\{\{antall\}\}/gu)).toHaveLength(1);
    expect(all.match(/\{\{aar\}\}/gu)).toHaveLength(1);
    expect(PROMPT_FRAGMENTS.profit).toContain('{{antall}}');
  });

  // Story 5.5a, decision 5: the fragments replace the pattern 4 227 of run 464's 4 257 templates followed, so none holds it.
  it('no fragment holds the run-237 skeleton', () => {
    const SKELETON = /er \{\{([a-z]+)\.egen\}\}( i \{\{aar\}\})? og ligger \{\{\1\.retning\}\}, og den er bedre enn \{\{\1\.plassering\}\}/u;
    // The skeleton as Story 4.3b's pattern wrote it matches, so the check is not empty.
    expect(SKELETON.test('Driftsmarginen er {{driftsmargin.egen}} og ligger {{driftsmargin.retning}}, og den er bedre enn {{driftsmargin.plassering}} av {{antall}}.')).toBe(true);
    const fragments = Object.values(PROMPT_FRAGMENTS);
    expect(fragments).toHaveLength(3);
    expect(fragments.filter((fragment) => SKELETON.test(fragment))).toEqual([]);
  });

  // Story 5.5b, Spec Change Log 2026-12-03: a text with no profit gap opens with its first item's name, quoted from the
  // fragments themselves, and the clause that named the missing profit gap is gone.
  it("a text with no profit gap opens with the first item's name, as the fragments do", () => {
    // Story 5.5b, Spec Change Log 2026-12-04: the strength fragment now opens «Totalkapitalrentabiliteten er».
    expect([openingOf(PROMPT_FRAGMENTS.capital), openingOf(PROMPT_FRAGMENTS.strength)]).toEqual(['Omløpshastigheten er', 'Totalkapitalrentabiliteten er']);
    expect(SYSTEM_PROMPT).toContain(
      `- If "profit_gaps_per_year" is empty, the text's first sentence is about the item you begin with and opens with that key figure's own name, as the capital-gap fragment below opens with «Omløpshastigheten er» and the strength fragment with «Totalkapitalrentabiliteten er». Write nothing before it: no sentence or clause about what the JSON holds or lacks, or about which item you begin with and why.`,
    );
    expect(SYSTEM_PROMPT).not.toMatch(/no profit gap/u);
  });

  // Story 5.5b, Spec Change Log 2026-12-04: the prompt says what follows each placement, as the phrase test reads it.
  it('the prompt says what follows the first placement and every later one', () => {
    expect(SYSTEM_PROMPT).toContain(
      `Right after the text's first "plassering" slot, write «av {{antall}}»; right after every later one, write «av de sammenlignbare selskapene», and nothing else in its place.`,
    );
  });

  // Story 5.5a, decision 3: the rank slot's text is the whole rank («det nest største kapitalgapet»), so nothing after it
  // says what it ranks among; the legend's meaning of `rang` and the slot texts stay.
  it('the prompt writes nothing after a rank slot', () => {
    // Every rank slot the prompt writes out, with its figure's id (not the rule's «{{…rang}}»).
    const ranks = [...SYSTEM_PROMPT.matchAll(/\{\{[a-z]+\.rang\}\}(.?)/gu)];
    expect(ranks).not.toHaveLength(0);
    // Each rank slot ends its clause: a full stop follows it.
    for (const match of ranks) expect([match[0], match[1]]).toEqual([match[0], '.']);
    expect(SYSTEM_PROMPT).not.toMatch(/blant engangsgapene/u);
  });

  it('the prompt sets the length per item, not for the whole text (decision 1)', () => {
    expect(SYSTEM_PROMPT).not.toMatch(/Two to four sentences/u);
    expect(SYSTEM_PROMPT).toContain('Write one or two sentences for each item in "profit_gaps_per_year", "capital_gaps_one_off" and "strengths"; write nothing else.');
  });

  // Story 5.5a, decision 1: the note is the card's own, so the prompt neither names its slot nor asks for it.
  it('the prompt asks for no note', () => {
    expect(SYSTEM_PROMPT).not.toMatch(/notes|mangler\.dokument/u);
  });

  it('a changed slot-field meaning changes the prompt hash', () => {
    expect(SLOT_FIELD_MEANINGS).not.toHaveLength(0);
    const changed = SLOT_FIELD_MEANINGS.map((entry, i) => (i === 0 ? { ...entry, meaning: `${entry.meaning} Endret.` } : entry));
    expect(promptHash(changed)).not.toBe(promptHash());
  });

  it.each([
    ['Marginen er 3,4 %.', 'digit_outside_slot'],
    ['Marginen er ٣ %.', 'digit_outside_slot'],
    ['Marginen er {{driftsmargin.foo}}.', 'unknown_slot'],
    ['Marginen er {{driftsmargin.egen}.', 'malformed_slot'],
    ['   ', 'empty_template'],
  ])('refuses %j as %s', (text, reason) => {
    expect(parseTemplate(text, demoA.slots)).toEqual({ kind: 'refused', reason });
  });

  // Sample run 185: «bedre enn bedre enn» in 12 of 20 templates (Meinich, 2026-11-27).
  it.each([
    ['Marginen er {{driftsmargin.egen}} % i år.', "the end of egen's text, «%», after it"],
    ['Marginen ligger {{driftsmargin.retning}} MEDIANEN.', 'the end of retning after it, in another case'],
    ['Marginen ligger {{driftsmargin.retning}} medianen.', 'the end of retning after it'],
    ['Marginen ligger {{driftsmargin.retning}} Medianen, og mer.', 'the same in another case, before a comma'],
    ['Det er {{antall}} sammenlignbare selskaper.', "the end of antall's page phrase after it"],
    ['Gapet er {{driftsmargin.gap}} kr per år.', 'kr after an amount'],
  ])('refuses %j as repeated_slot_words: %s', (text) => {
    expect(parseTemplate(text, demoA.slots)).toEqual({ kind: 'refused', reason: 'repeated_slot_words' });
  });

  // Sample run 193: a refusal across a full stop. The rule stays within the slot's sentence, both ways.
  it.each([
    ['Marginen ligger {{driftsmargin.retning}}. Medianen er {{driftsmargin.median}}.', 'a word after the full stop'],
    ['Det er målt mot medianen. {{driftsmargin.retning}} ligger marginen.', 'medianen before the full stop'],
    // Would repeat the rank's start «det» if the rule read across the full stop (the BMAD session's case).
    ['Slik er det. {{arbeidskapital.rang}} er arbeidskapitalen.', 'the start of rang before the full stop'],
    ['Er den {{driftsmargin.retning}}? Medianen er {{driftsmargin.median}}!', 'after a question mark'],
  ])('keeps %j: %s', (text) => {
    expect(parseTemplate(text, demoA.slots)).toMatchObject({ kind: 'template', template: text });
  });

  // Run 195: «bedre enn» before the placement in 10 of 20 although forbidden; the slot is now
  // only the percent, and the template must write «bedre enn» right before it (Meinich, 2026-11-27).
  it.each([
    ['Selskapet er bedre enn {{driftsmargin.plassering}} av gruppen.', 'template'],
    ['Selskapet er BEDRE Enn {{driftsmargin.plassering}}.', 'template'],
    ['Selskapet er blant de {{driftsmargin.plassering}} beste.', 'placement_without_bedre_enn'],
    ['Selskapet gjør det bedre enn. {{driftsmargin.plassering}} er plasseringen.', 'placement_without_bedre_enn'],
    ['{{driftsmargin.plassering}} er plasseringen.', 'placement_without_bedre_enn'],
    ['Bedre enn {{driftsmargin.plassering}}, men ikke {{oml.plassering}}.', 'placement_without_bedre_enn'],
  ])('a placement slot right after «bedre enn» in its sentence: %j gives %s', (text, kind) => {
    const parsed = parseTemplate(text, demoA.slots);
    expect(parsed.kind === 'template' ? 'template' : parsed.reason).toBe(kind);
  });

  it('keeps words beside a slot that do not repeat its own', () => {
    const text = 'Marginen ligger {{driftsmargin.retning}}, og selskapet er bedre enn {{driftsmargin.plassering}} av {{antall}}.';
    expect(parseTemplate(text, demoA.slots)).toEqual({
      kind: 'template',
      template: text,
      slotIds: ['driftsmargin.retning', 'driftsmargin.plassering', 'antall'],
    });
  });

  it('keeps a template that uses only slots, each id once in order of first use', () => {
    expect(parseTemplate(' {{aar}}: {{driftsmargin.egen}} og {{aar}}. ', demoA.slots)).toEqual({
      kind: 'template',
      template: '{{aar}}: {{driftsmargin.egen}} og {{aar}}.',
      slotIds: ['aar', 'driftsmargin.egen'],
    });
  });
});

describe('attempts and the ceiling (Story 4.2, decision 7)', () => {
  it('MAX_ATTEMPTS is 3, in total', () => {
    expect(MAX_ATTEMPTS).toBe(3);
  });

  it('a refused company is sent again, up to MAX_ATTEMPTS', async () => {
    const { store, rows, runs } = fakeStore({ [GOOD]: explaining(), [RETRIED]: explaining() });
    const model = storedResponses(RESPONSES);
    expect(await runExplain(deps(store, () => model), ALL, CAP)).toBe(0);
    // Attempt 1 sends both; attempts 2 and 3 only the refused company, each in a new batch.
    expect(model.submitted.map((batch) => batch.map((request) => request.orgnr))).toEqual([[GOOD, RETRIED], [RETRIED], [RETRIED]]);
    expect(rows.get(RETRIED)).toMatchObject({ status: 'explained', batch_id: 'stored-batch-3' });
    expect(rows.get(GOOD)).toMatchObject({ status: 'explained' });
    expect(runs[0]?.counts).toMatchObject({ attempts: [2, 1, 1], sent: 4, explained: 2, failed: 0 });
    // Refused before its last attempt, it is no failure.
    expect(runs[0]?.failures).toEqual([]);
  });

  it('failed after the last attempt, with its reason', async () => {
    const { store, rows, runs } = fakeStore({ [DIGIT]: explaining() });
    const model = storedResponses(RESPONSES);
    const statuses: (string | undefined)[] = [];
    const watched = { ...model, ended: () => (statuses.push(rows.get(DIGIT)?.status), Promise.resolve(true)) };
    expect(await runExplain(deps(store, () => watched), ALL, CAP)).toBe(1);
    expect(model.submitted).toHaveLength(MAX_ATTEMPTS);
    // No row while each attempt's batch runs; written failed only after the last, with that batch.
    expect(statuses).toEqual([undefined, undefined, undefined]);
    expect(rows.get(DIGIT)).toMatchObject({ status: 'failed', template: null, batch_id: 'stored-batch-3' });
    expect(runs[0]?.failures).toEqual([{ orgnr: DIGIT, reason: 'digit_outside_slot' }]);
    expect(runs[0]?.counts).toMatchObject({ attempts: [1, 1, 1], sent: 3, failed: 1, failure_reasons: { digit_outside_slot: 1 } });
  });

  it('the figure test refuses what parseTemplate accepts', async () => {
    const stored = RESPONSES.filter((entry) => (entry as { custom_id?: unknown }).custom_id === WORD) as {
      result: { message: { content: { type: string; text: string }[] } };
    }[];
    expect(stored).toHaveLength(1);
    const text = stored[0]?.result.message.content.find((part) => part.type === 'text')?.text ?? '';
    expect(parseTemplate(text, demoA.slots)).toMatchObject({ kind: 'template' });
    const { store, rows, runs } = fakeStore({ [WORD]: explaining() });
    expect(await runExplain(deps(store, () => storedResponses(RESPONSES)), ALL, CAP)).toBe(1);
    expect(rows.get(WORD)).toMatchObject({ status: 'failed', template: null });
    expect(runs[0]?.failures).toEqual([{ orgnr: WORD, reason: 'number_word' }]);
    expect(runs[0]?.counts?.attempts).toEqual([1, 1, 1]);
  });

  it('a phrase refusal is sent again, stored at attempt 2; refused at every attempt, failed with its phrase reason', async () => {
    const texts = (orgnr: string) =>
      (RESPONSES as { custom_id: string; result: { message: { content: { type: string; text: string }[] } } }[])
        .filter((entry) => entry.custom_id === orgnr)
        .map((entry) => entry.result.message.content.find((part) => part.type === 'text')?.text ?? '');
    const [refusedText = ''] = texts(ALWAYS_PHRASED);
    expect(texts(PHRASED)).toEqual([refusedText, expect.any(String)]);
    // The refused text passes parseTemplate and the figure test: only the phrase test refuses it.
    const parsed = narrow(parseTemplate(refusedText, demoA.slots), 'template');
    const row = { ...storedRow(ALWAYS_PHRASED, 'explained'), template: parsed.template, slot_ids: parsed.slotIds };
    expect(figureTest(row, demoA, 'demo')).toEqual({ kind: 'pass' });
    expect(phraseTest(row, demoA)).toEqual({ kind: 'fail', reason: 'recommending_phrase' });

    const { store, sampleRows, runs } = fakeStore({ [PHRASED]: explaining(), [ALWAYS_PHRASED]: explaining() });
    const model = storedResponses(RESPONSES);
    const lines: string[] = [];
    const sample: Options = { selection: { kind: 'sample', size: 2 }, labelled: () => new Set() };
    expect(await runExplain(deps(store, () => model, (line) => lines.push(line)), sample, CAP)).toBe(1);
    const batches = model.submitted.map((batch) => batch.map((request) => request.orgnr).sort());
    expect(batches).toEqual([[PHRASED, ALWAYS_PHRASED], [PHRASED, ALWAYS_PHRASED], [ALWAYS_PHRASED]]);
    expect(sampleRows.get(PHRASED)).toMatchObject({ status: 'explained', template: texts(PHRASED)[1] });
    expect(sampleRows.get(ALWAYS_PHRASED)).toMatchObject({ status: 'failed', template: null, slot_ids: null });
    expect(runs[0]?.failures).toEqual([{ orgnr: ALWAYS_PHRASED, reason: 'recommending_phrase' }]);
    expect(runs[0]?.counts).toMatchObject({ attempts: [2, 2, 1], explained: 1, failed: 1, failure_reasons: { recommending_phrase: 1 } });
    // The sample prints the finally refused text with its reason, and no orgnr.
    expect(lines.filter((line) => line.startsWith('explain: refused'))).toEqual([`explain: refused (recommending_phrase): ${JSON.stringify(refusedText)}`]);
    expect(lines.filter((line) => line.includes(PHRASED) || line.includes(ALWAYS_PHRASED))).toEqual([]);
  });

  it('a missing result is not sent again', async () => {
    const MISSING = '100000011';
    const { store, rows, runs } = fakeStore({ [MISSING]: explaining() });
    const model = storedResponses(RESPONSES);
    expect(await runExplain(deps(store, () => model), ALL, CAP)).toBe(1);
    expect(model.submitted).toHaveLength(1);
    expect(rows.get(MISSING)).toMatchObject({ status: 'failed' });
    expect(runs[0]?.failures).toEqual([{ orgnr: MISSING, reason: 'no_result_in_batch' }]);
    expect(runs[0]?.counts?.attempts).toEqual([1]);
  });

  it('a changed analysis is not sent again', async () => {
    const { store, batches, runs } = fakeStore({ [GOOD]: explaining() });
    leftBatch(batches, [request(GOOD, { analysis_digest: '0'.repeat(64) })]);
    const model = resuming([GOOD]);
    expect(await runExplain(deps(store, () => model), ALL, CAP)).toBe(1);
    expect(model.submitted).toEqual([]);
    expect(runs[0]?.failures).toEqual([{ orgnr: GOOD, reason: 'analysis_changed' }]);
  });

  it('a resumed batch is attempt 1: its refused company is sent again in this run', async () => {
    const { store, batches, runs } = fakeStore({ [DIGIT]: explaining() });
    leftBatch(batches, [request(DIGIT)]);
    const model = resuming([DIGIT]);
    expect(await runExplain(deps(store, () => model), ALL, CAP)).toBe(1);
    // The left batch was attempt 1; attempts 2 and 3 are new batches of this run.
    expect(model.submitted).toHaveLength(MAX_ATTEMPTS - 1);
    // Attempt 1 counts the resumed company, whose left batch was its first send.
    expect(runs[0]?.counts?.attempts).toEqual([1, 1, 1]);
    expect(runs[0]?.failures).toEqual([{ orgnr: DIGIT, reason: 'digit_outside_slot' }]);
  });

  const oneSend = costPlan([demoA]).ceiling.usd;
  const dollars = (amount: Decimal) => `$${amount.toFixed(4)}`;
  // A ceiling is printed rounded up (Story 5.5b, run.step2 id 891); an estimate to the nearest.
  const up = (amount: Decimal) => `$${amount.toFixed(4, Decimal.ROUND_UP)}`;

  // Story 5.5b (deferred-work, run.step2 id 891): an exact ceiling between two four-decimal figures prints as the upper,
  // so the printed figure, given as --max-usd, passes the check. Rounded to the nearest it printed $17.3080 and refused.
  it('a ceiling between two four-decimal figures prints as the upper, and the printed figure passes the check', () => {
    const exact = new Decimal('17.30801');
    expect(exact.decimalPlaces()).toBeGreaterThan(4);
    const shown = ceilingDollars(exact);
    expect(shown).toBe('$17.3081');
    expect(exact.gt(new Decimal(shown.slice(1)))).toBe(false);
    // A ceiling already on four decimals prints as itself.
    expect(ceilingDollars(new Decimal('17.4065'))).toBe('$17.4065');
  });

  it('refuses when the ceiling over all attempts is above --max-usd', async () => {
    expect(oneSend.gt(0)).toBe(true);
    // Above one send's ceiling, below MAX_ATTEMPTS times it: refused, nothing sent.
    const { store, rows, runs } = fakeStore({ [GOOD]: explaining() });
    const model = storedResponses(RESPONSES);
    await expect(runExplain(deps(store, () => model), ALL, oneSend.mul(MAX_ATTEMPTS - 1))).rejects.toBeInstanceOf(Refusal);
    expect(model.submitted).toEqual([]);
    expect(rows.size).toBe(0);
    // The figures rounded up (Story 5.5b, run.step2 id 891), so the one printed, given back as --max-usd, passes.
    expect(runs[0]?.error).toContain(`the ceiling over all 3 attempts ${up(oneSend.mul(MAX_ATTEMPTS))} (one send ${up(oneSend)}) is above --max-usd`);
    // At MAX_ATTEMPTS times it, the run goes ahead.
    const ok = fakeStore({ [GOOD]: explaining() });
    expect(await runExplain(deps(ok.store, () => storedResponses(RESPONSES)), ALL, oneSend.mul(MAX_ATTEMPTS))).toBe(0);
  });

  it('the ceiling counts the companies of a batch left uncollected', async () => {
    const { store, batches } = fakeStore({ [GOOD]: explaining(), [DIGIT]: explaining() });
    leftBatch(batches, [request(DIGIT)]);
    const model = resuming([DIGIT]);
    // One company to send and one resumable: one send covers both, so three sends of one company is not enough.
    expect(costPlan([demoA, demoA]).ceiling.usd.gt(oneSend)).toBe(true);
    await expect(runExplain(deps(store, () => model), ALL, oneSend.mul(MAX_ATTEMPTS))).rejects.toBeInstanceOf(Refusal);
    expect(model.submitted).toEqual([]);
  });

  it('--plan prints the ceiling over all attempts', async () => {
    const { store, runs } = fakeStore({ [GOOD]: explaining() });
    const lines = await planLines(store, ALL, () => AT);
    const oneSendLines = lines.filter((line) => line.startsWith('  ceiling of one send (max_tokens on every request):'));
    expect(oneSendLines).toHaveLength(1);
    expect(oneSendLines[0]?.endsWith(up(oneSend))).toBe(true);
    expect(lines).toContain(
      `  ceiling over all 3 attempts, checked against --max-usd: ${up(oneSend.mul(MAX_ATTEMPTS))}; measured central of one send beside it: ${dollars(costPlan([demoA]).central.usd)}`,
    );
    expect(runs[0]?.counts).toMatchObject({ plan: true, sent: 0, attempts: [] });
  });

  it('--plan prints the measured central estimate beside the ceiling', async () => {
    // Demo A names capital gaps; the payload without them is the other kind.
    const plain: ExplanationAnalysis = { ...demoA, payload: { ...demoA.payload, capital_gaps_one_off: [] } };
    expect(demoA.payload.capital_gaps_one_off).not.toHaveLength(0);
    const { store } = fakeStore({ [GOOD]: explaining(), [DIGIT]: explaining(plain), [UNKNOWN]: explaining(plain) });
    const lines = await planLines(store, ALL, () => AT);
    // Measured per answer over run 464 (Story 5.5a): 3 875 in and 868 out with a capital gap, 3 547 and 414 without.
    const inTokens = 3875 + 2 * 3547;
    const outTokens = 868 + 2 * 414;
    const usd = new Decimal(inTokens).mul('0.05').add(new Decimal(outTokens).mul('0.25')).div(1_000_000);
    expect(lines).toContain(
      `  central, measured per answer by payload kind (1 with a capital gap, 2 without): ${new Decimal(inTokens).div(1_000_000).toFixed(4)} M in, ${new Decimal(outTokens).div(1_000_000).toFixed(4)} M out, ${dollars(usd)}`,
    );
    const ceiling = costPlan([demoA, plain, plain]).ceiling.usd.mul(MAX_ATTEMPTS);
    expect(lines).toContain(`  ceiling over all 3 attempts, checked against --max-usd: ${up(ceiling)}; measured central of one send beside it: ${dollars(usd)}`);
  });
});

describe('the high estimate (Meinich, 2026-11-29, after run 462)', () => {
  const plain: ExplanationAnalysis = { ...demoA, payload: { ...demoA.payload, capital_gaps_one_off: [] } };
  it.each([
    ['with a capital gap', demoA],
    ['without a capital gap', plain],
  ] as const)('its output is never below the measured central for a payload %s', (_, analysis) => {
    const plan = costPlan([analysis]);
    expect(plan.high.outputTokens).toBeGreaterThanOrEqual(plan.central.outputTokens);
    expect(plan.high.outputTokens).toBeGreaterThanOrEqual(CENTRAL[payloadKind(analysis)].output);
  });
  it('the two payload kinds are both covered', () => {
    expect(payloadKind(demoA)).toBe('capital');
    expect(payloadKind(plain)).toBe('plain');
  });
});

describe('the capital sample (Story 4.3a, decision 9)', () => {
  const withoutCapital: ExplanationAnalysis = { ...demoA, payload: { ...demoA.payload, capital_gaps_one_off: [] } };
  // Twenty invented subjects: every third has no capital gap, two with one are labelled, one is an empty group.
  const orgnrs = Array.from({ length: 20 }, (_, i) => `1000000${40 + i}`);
  const capital = new Set(orgnrs.filter((_, i) => i % 3 !== 0 && i !== 19));
  const labelled = new Set([...capital].slice(0, 2));
  const computed: Record<string, Computed> = Object.fromEntries(
    orgnrs.map((orgnr, i): [string, Computed] => [
      orgnr,
      i === 19 ? { kind: 'empty', reason: 'subject_no_revenue' } : explaining(capital.has(orgnr) ? demoA : withoutCapital),
    ]),
  );
  const SIZE = 4;
  const order = sampleOrder(orgnrs, labelled);
  const expected = order.filter((orgnr) => capital.has(orgnr)).slice(0, SIZE);
  const capitalSample: Options = { selection: { kind: 'sample_capital', size: SIZE }, labelled: () => labelled };

  it('a capital sample draws only subjects with a capital gap, in sampleOrder', async () => {
    expect(withoutCapital.payload.capital_gaps_one_off).toHaveLength(0);
    expect(demoA.payload.capital_gaps_one_off).not.toHaveLength(0);
    expect(expected).toHaveLength(SIZE);
    // The rule matters here: a plain sample's first SIZE of the order would hold a subject with no capital gap.
    const plainPrefix = order.filter((orgnr) => computed[orgnr]?.kind === 'analysis').slice(0, SIZE);
    expect(plainPrefix.filter((orgnr) => !capital.has(orgnr))).not.toHaveLength(0);
    // Up to the last one drawn, every subject of the order is computed; the passed-over ones are counted.
    const drawnUpTo = order.slice(0, order.indexOf(expected[SIZE - 1] ?? '') + 1);
    const passedOver = drawnUpTo.filter((orgnr) => computed[orgnr]?.kind === 'analysis' && !capital.has(orgnr));
    expect(passedOver).not.toHaveLength(0);

    const { store, sampleRows, runs } = fakeStore(computed);
    const model = storedResponses([]);
    await runExplain(deps(store, () => model), capitalSample, CAP);
    expect(model.submitted.flat().map((request) => request.orgnr)).toEqual(expected);
    expect(expected.filter((orgnr) => labelled.has(orgnr))).toEqual([]);
    expect([...sampleRows.values()].map((row) => [row.orgnr, row.sample])).toEqual(expected.map((orgnr) => [orgnr, true]));
    expect(runs[0]?.counts).toMatchObject({ subjects: drawnUpTo.length, without_capital_gap: passedOver.length });
  });

  it('--plan works with a capital sample and says how many it passed over', async () => {
    const { store, rows, sampleRows, runs } = fakeStore(computed);
    const lines = await planLines(store, capitalSample, () => AT);
    expect(lines[0]).toMatch(/^explain plan \(capital sample of 4, drawn outside the labelled set, each with a capital gap\), nothing sent/);
    expect(lines).toContain(`  would send ${SIZE}; unchanged 0; pending 0`);
    const passed = runs[0]?.counts?.without_capital_gap ?? 0;
    expect(passed).toBeGreaterThan(0);
    expect(lines).toContain(`  passed over, a peer group but no capital gap: ${passed}`);
    expect(rows.size + sampleRows.size).toBe(0);
  });

  it("a capital sample leaves a sample's explained row under the same digest, model and prompt unchanged", async () => {
    const { store, sampleRows, runs } = fakeStore({ [GOOD]: explaining() });
    sampleRows.set(GOOD, storedRow(GOOD, 'explained', { sample: true }));
    const options: Options = { selection: { kind: 'sample_capital', size: 1 }, labelled: () => new Set() };
    expect(await runExplain(deps(store, noModel), options, CAP)).toBe(0);
    expect(runs[0]?.counts).toMatchObject({ sent: 0, unchanged: 1 });
  });

  it('a capital sample prints its finally refused texts, as a sample does', async () => {
    const { store } = fakeStore({ [DIGIT]: explaining() });
    const lines: string[] = [];
    const options: Options = { selection: { kind: 'sample_capital', size: 1 }, labelled: () => new Set() };
    expect(await runExplain(deps(store, () => storedResponses(RESPONSES), (line) => lines.push(line)), options, CAP)).toBe(1);
    expect(lines.filter((line) => line.startsWith('explain: refused (digit_outside_slot): '))).toHaveLength(1);
    expect(lines.filter((line) => line.includes(DIGIT))).toEqual([]);
  });
});

describe('a retried sample company keeps its sample flag (review R3)', () => {
  it('the batch records of attempts 1, 2 and 3 and the final row are sample rows', async () => {
    const { store, rows, sampleRows, batches } = fakeStore({ [RETRIED]: explaining() });
    const model = storedResponses(RESPONSES);
    const sample: Options = { selection: { kind: 'sample', size: 1 }, labelled: () => new Set() };
    expect(await runExplain(deps(store, () => model), sample, CAP)).toBe(0);
    expect(model.submitted).toHaveLength(MAX_ATTEMPTS);
    // One batch record per attempt, each request a sample's.
    const flags = [...batches.values()].map((entry) => entry.record.requests.map((item) => item.sample));
    expect(flags).toEqual([[true], [true], [true]]);
    expect(sampleRows.get(RETRIED)).toMatchObject({ status: 'explained', sample: true });
    expect(rows.size).toBe(0);
  });
});

describe('nothing to explain (Meinich, 2026-11-28, rules before model)', () => {
  // A payload with no profit gap, no capital gap and no strength: demo A's analysis with its items taken out.
  const nothing: ExplanationAnalysis = {
    ...demoA,
    payload: { ...demoA.payload, profit_gaps_per_year: [], capital_gaps_one_off: [], strengths: [] },
  };
  const NOTHING = '100000020';

  it('sends nothing for a payload with no gap and no strength, writes no row, and counts it', async () => {
    expect(demoA.payload.profit_gaps_per_year).not.toHaveLength(0);
    const { store, rows, runs } = fakeStore({ [GOOD]: explaining(), [NOTHING]: explaining(nothing) });
    const model = storedResponses(RESPONSES);
    await runExplain(deps(store, () => model), ALL, CAP);
    expect(model.submitted.flat().map((request) => request.orgnr)).toEqual([GOOD]);
    expect(rows.has(NOTHING)).toBe(false);
    expect(runs[0]?.counts).toMatchObject({ with_peer_group: 2, nothing_to_explain: 1 });
  });

  it('a sample draws a company with nothing to explain and counts it, so the same draw stays the same companies', async () => {
    const order = sampleOrder([GOOD, NOTHING, '100000021'], new Set());
    expect(order).toHaveLength(3);
    // The first of the order has nothing to explain: a draw of two takes it and the second, never the third.
    const [empty = '', second = '', third = ''] = order;
    const computed: Record<string, Computed> = { [empty]: explaining(nothing), [second]: explaining(), [third]: explaining() };
    const { store, runs } = fakeStore(computed);
    const model = storedResponses([]);
    const sample: Options = { selection: { kind: 'sample', size: 2 }, labelled: () => new Set() };
    await runExplain(deps(store, () => model), sample, CAP);
    expect(model.submitted.flat().map((request) => request.orgnr)).toEqual([second]);
    expect(runs[0]?.counts).toMatchObject({ with_peer_group: 2, nothing_to_explain: 1 });
  });

  it('--plan says how many have nothing to explain', async () => {
    const { store } = fakeStore({ [GOOD]: explaining(), [NOTHING]: explaining(nothing) });
    const lines = await planLines(store, ALL, () => AT);
    expect(lines).toContain('  nothing to explain (no gap and no strength), no call: 1');
    expect(lines).toContain('  would send 1; unchanged 0; pending 0');
  });
});

describe('a stale row of a company that now gets no text (Meinich, 2026-11-28, after run 237)', () => {
  const nothing: ExplanationAnalysis = {
    ...demoA,
    payload: { ...demoA.payload, profit_gaps_per_year: [], capital_gaps_one_off: [], strengths: [] },
  };
  const NOTHING = '100000020';
  const EMPTY = '100000022';
  const NONE = '100000023';

  it('sets an explained row of a company with nothing to explain to failed, with its reason, and reaches no model', async () => {
    const { store, rows, runs } = fakeStore({ [NOTHING]: explaining(nothing) });
    rows.set(NOTHING, storedRow(NOTHING, 'explained', { template: '{{mangler.dokument}}', slot_ids: ['mangler.dokument'] }));
    expect(await runExplain(deps(store, noModel), ALL, CAP)).toBe(0);
    expect(rows.get(NOTHING)).toMatchObject({ status: 'failed', template: null, slot_ids: null, batch_id: null, sample: false });
    expect(runs[0]?.failures).toEqual([{ orgnr: NOTHING, reason: 'nothing_to_explain' }]);
    expect(runs[0]?.counts).toMatchObject({ nothing_to_explain: 1, stale_failed: { nothing_to_explain: 1 }, sent: 0 });
  });

  it('does the same for an empty group and for a company with no peer group', async () => {
    const { store, rows, runs } = fakeStore({
      [EMPTY]: { kind: 'empty', reason: 'subject_no_revenue' },
      [NONE]: { kind: 'no_peer_group' },
    });
    rows.set(EMPTY, storedRow(EMPTY, 'explained'));
    rows.set(NONE, storedRow(NONE, 'explained'));
    expect(await runExplain(deps(store, noModel), ALL, CAP)).toBe(0);
    expect([rows.get(EMPTY)?.status, rows.get(NONE)?.status]).toEqual(['failed', 'failed']);
    expect(runs[0]?.failures).toEqual([
      { orgnr: EMPTY, reason: 'empty_group' },
      { orgnr: NONE, reason: 'no_peer_group' },
    ]);
    expect(runs[0]?.counts?.stale_failed).toEqual({ empty_group: 1, no_peer_group: 1 });
  });

  it('leaves a failed row as it is, and counts nothing', async () => {
    const { store, rows, runs } = fakeStore({ [NOTHING]: explaining(nothing) });
    const failed = storedRow(NOTHING, 'failed');
    rows.set(NOTHING, failed);
    await runExplain(deps(store, noModel), ALL, CAP);
    expect(rows.get(NOTHING)).toEqual(failed);
    expect(runs[0]?.counts?.stale_failed).toEqual({});
  });

  it("an uncollected batch of only a stale company's request is marked collected, never read", async () => {
    const { store, rows, batches } = fakeStore({ [NOTHING]: explaining(nothing) });
    leftBatch(batches, [request(NOTHING)]);
    expect(await runExplain(deps(store, noModel), ALL, CAP)).toBe(0);
    expect(rows.has(NOTHING)).toBe(false);
    expect(batches.get('left-batch')?.collectedAt).toEqual(AT);
  });

  it('a resumed batch holding a stale and a live company: the live one is stored, the stale one gets no row, its tokens counted (review R2)', async () => {
    const { store, rows, batches, runs } = fakeStore({ [GOOD]: explaining(), [NOTHING]: explaining(nothing) });
    leftBatch(batches, [request(GOOD), request(NOTHING)]);
    const good = RESPONSES.filter((entry) => (entry as { custom_id: string }).custom_id === GOOD);
    expect(good).toHaveLength(1);
    const goodResult = toBatchResult(good[0] as Parameters<typeof toBatchResult>[0]);
    const goodTokens = narrow(goodResult.outcome, 'text');
    const model: ModelClient<ExplanationPayload> = {
      ...storedResponses(RESPONSES),
      async *results(batchId: string) {
        expect(batchId).toBe('left-batch');
        await Promise.resolve();
        yield goodResult;
        yield { orgnr: NOTHING, outcome: { kind: 'text', text: 'Driftsmarginen er {{driftsmargin.egen}}.', inputTokens: 7, outputTokens: 11 } };
      },
    };
    expect(await runExplain(deps(store, () => model), ALL, CAP)).toBe(0);
    expect(rows.get(GOOD)).toMatchObject({ status: 'explained', batch_id: 'left-batch' });
    expect(rows.has(NOTHING)).toBe(false);
    expect(runs[0]?.error).toBeNull();
    expect(runs[0]?.failures).toEqual([]);
    expect(runs[0]?.counts).toMatchObject({
      explained: 1,
      failed: 0,
      input_tokens: goodTokens.inputTokens + 7,
      output_tokens: goodTokens.outputTokens + 11,
    });
  });

  it("a sample run's stale rule leaves a full-run row (R12)", async () => {
    const { store, rows, sampleRows, runs } = fakeStore({ [NOTHING]: explaining(nothing) });
    const full = storedRow(NOTHING, 'explained');
    rows.set(NOTHING, full);
    const sample: Options = { selection: { kind: 'sample', size: 1 }, labelled: () => new Set() };
    expect(await runExplain(deps(store, noModel), sample, CAP)).toBe(0);
    // toEqual, not toMatchObject: an empty object matches any (the guard removal showed it).
    expect(runs[0]?.counts?.nothing_to_explain).toBe(1);
    expect(runs[0]?.counts?.stale_failed).toEqual({});
    expect(runs[0]?.failures).toEqual([]);
    expect(rows.get(NOTHING)).toEqual(full);
    expect(sampleRows.size).toBe(0);
    // Its own sample row is failed.
    sampleRows.set(NOTHING, storedRow(NOTHING, 'explained', { sample: true }));
    expect(await runExplain(deps(store, noModel), sample, CAP)).toBe(0);
    expect(sampleRows.get(NOTHING)).toMatchObject({ status: 'failed', sample: true });
    expect(rows.get(NOTHING)).toEqual(full);
  });

  it("a full run's stale rule fails a full-run explained row (the named exception)", async () => {
    const { store, rows, sampleRows, runs } = fakeStore({ [NOTHING]: explaining(nothing) });
    rows.set(NOTHING, storedRow(NOTHING, 'explained'));
    const sampled = storedRow(NOTHING, 'explained', { sample: true });
    sampleRows.set(NOTHING, sampled);
    expect(await runExplain(deps(store, noModel), ALL, CAP)).toBe(0);
    expect(rows.get(NOTHING)).toMatchObject({ status: 'failed', template: null, batch_id: null });
    expect(sampleRows.get(NOTHING)).toEqual(sampled);
    expect(runs[0]?.counts?.stale_failed).toEqual({ nothing_to_explain: 1 });
  });

  // A company with stored rows that is no longer a covered AS: not among the store's subjects (review R7).
  const GONE = '100000024';

  it('an --all run sets the explained row of a company no longer covered to failed, as not_covered (review R7)', async () => {
    const { store, rows, runs } = fakeStore({ [GOOD]: explaining() });
    rows.set(GOOD, storedRow(GOOD, 'explained'));
    rows.set(GONE, storedRow(GONE, 'explained'));
    expect(await runExplain(deps(store, noModel), ALL, CAP)).toBe(0);
    expect(rows.get(GONE)).toMatchObject({ status: 'failed', template: null, batch_id: null });
    expect(rows.get(GOOD)?.status).toBe('explained');
    expect(runs[0]?.failures).toEqual([{ orgnr: GONE, reason: 'not_covered' }]);
    expect(runs[0]?.counts?.stale_failed).toEqual({ not_covered: 1 });
  });

  it('a sample run skips the uncollected request of a company no longer a subject, and stores the others (review fix R7)', async () => {
    const { store, sampleRows, batches, runs } = fakeStore({ [GOOD]: explaining() });
    leftBatch(batches, [request(GOOD, { sample: true }), request(GONE, { sample: true })]);
    const model = resuming([GOOD, GONE]);
    const sample: Options = { selection: { kind: 'sample', size: 1 }, labelled: () => new Set() };
    expect(await runExplain(deps(store, () => model), sample, CAP)).toBe(0);
    expect(sampleRows.get(GOOD)).toMatchObject({ status: 'explained', batch_id: 'left-batch' });
    expect(sampleRows.has(GONE)).toBe(false);
    expect(batches.get('left-batch')?.collectedAt).toEqual(AT);
    expect(runs[0]?.failures).toEqual([]);
  });

  it('a sample run leaves the row of a company no longer covered (review R7)', async () => {
    const { store, sampleRows, runs } = fakeStore({ [GOOD]: explaining() });
    const row = storedRow(GONE, 'explained', { sample: true });
    sampleRows.set(GONE, row);
    const model = storedResponses(RESPONSES);
    await runExplain(deps(store, () => model), { selection: { kind: 'sample', size: 1 }, labelled: () => new Set() }, CAP);
    expect(sampleRows.get(GONE)).toEqual(row);
    expect(runs[0]?.counts?.stale_failed).toEqual({});
  });

  it('--plan counts the row of a company no longer covered and writes nothing (review R7)', async () => {
    const { store, rows } = fakeStore({ [GOOD]: explaining() });
    const row = storedRow(GONE, 'explained');
    rows.set(GONE, row);
    const lines = await planLines(store, ALL, () => AT);
    expect(lines).toContain('  stale rows a run would set to failed: not_covered 1');
    expect(rows.get(GONE)).toEqual(row);
  });

  it('a run refused for its ceiling still sets a stale row to failed and records it (review R1)', async () => {
    const { store, rows, runs } = fakeStore({ [GOOD]: explaining(), [NOTHING]: explaining(nothing) });
    rows.set(NOTHING, storedRow(NOTHING, 'explained'));
    const model = storedResponses(RESPONSES);
    await expect(runExplain(deps(store, () => model), ALL, new Decimal('0.000001'))).rejects.toBeInstanceOf(Refusal);
    expect(model.submitted).toEqual([]);
    expect(rows.get(NOTHING)).toMatchObject({ status: 'failed', template: null });
    expect(runs[0]?.error).toMatch(/above --max-usd/);
    expect(runs[0]?.failures).toEqual([{ orgnr: NOTHING, reason: 'nothing_to_explain' }]);
    expect(runs[0]?.counts?.stale_failed).toEqual({ nothing_to_explain: 1 });
  });

  it('--plan counts the stale rows and writes nothing', async () => {
    const { store, rows } = fakeStore({ [NOTHING]: explaining(nothing) });
    const row = storedRow(NOTHING, 'explained');
    rows.set(NOTHING, row);
    const lines = await planLines(store, ALL, () => AT);
    expect(lines).toContain('  stale rows a run would set to failed: nothing_to_explain 1');
    expect(rows.get(NOTHING)).toEqual(row);
  });
});

describe('batch recovery (Story 4.3b: R16, R17, decision 5)', () => {
  const EXPIRED = '100000014';
  const oneSend = costPlan([demoA]).ceiling.usd;
  /** The stored responses without EXPIRED's expired one: its first send this run is answered. */
  const answered = RESPONSES.filter((entry) => !((entry as { custom_id: string }).custom_id === EXPIRED && (entry as { result: { type: string } }).result.type === 'expired'));

  it('the fixture holds an expired response, then a good one, for EXPIRED', () => {
    const types = RESPONSES.filter((entry) => (entry as { custom_id: string }).custom_id === EXPIRED).map((entry) => toBatchResult(entry as Parameters<typeof toBatchResult>[0]).outcome);
    expect(types).toHaveLength(2);
    expect(types[0]).toEqual({ kind: 'failed', reason: 'batch_expired', usage: null });
    expect(types[1]?.kind).toBe('text');
  });

  it.each([
    ['the API does not know it', { reason: 'not_found', at: 'ended' }],
    ['its results are gone', { reason: 'results_gone', at: 'results' }],
  ] as const)('a lost batch is recorded and its companies sent again: %s', async (_label, unavailable) => {
    const { store, rows, batches, runs } = fakeStore({ [GOOD]: explaining() });
    leftBatch(batches, [request(GOOD)]);
    const model = storedResponses(RESPONSES, { 'left-batch': unavailable });
    const lines: string[] = [];
    expect(await runExplain(deps(store, () => model, (line) => lines.push(line)), ALL, CAP)).toBe(0);
    expect(batches.get('left-batch')).toMatchObject({ collectedAt: null, lostReason: unavailable.reason });
    // Sent again in this run, once, and stored from the new batch; no failed row on the way.
    expect(model.submitted.map((batch) => batch.map((item) => item.orgnr))).toEqual([[GOOD]]);
    expect(rows.get(GOOD)).toMatchObject({ status: 'explained', batch_id: 'stored-batch-1' });
    expect(runs[0]?.error).toBeNull();
    expect(runs[0]?.failures).toEqual([{ orgnr: null, reason: `batch_lost_${unavailable.reason}` }]);
    expect(runs[0]?.counts).toMatchObject({ lost_batches: 1, explained: 1, failed: 0, attempts: [1, 1] });
    expect(lines).toContain(`explain: batch left-batch lost (${unavailable.reason}): 1 of its 1 companies sent again, 0 failed (their last attempt, or no analysis to send)`);
    // A later run does not read it again.
    expect(await store.uncollectedBatches()).toEqual([]);
  });

  it('a lost or expired company counts once in the ceiling and is sent once', async () => {
    // Lost: one company to resume and nothing new; three sends of one company is the ceiling.
    const lost = fakeStore({ [GOOD]: explaining() });
    leftBatch(lost.batches, [request(GOOD)]);
    const plan = await planLines(lost.store, ALL, () => AT);
    expect(plan.filter((line) => line.startsWith(`  ceiling over all 3 attempts, checked against --max-usd: $${oneSend.mul(MAX_ATTEMPTS).toFixed(4, Decimal.ROUND_UP)};`))).toHaveLength(1);
    expect(plan).toContain('  would send 0; unchanged 0; pending 1');
    const lostModel = storedResponses(RESPONSES, { 'left-batch': { reason: 'not_found', at: 'ended' } });
    expect(await runExplain(deps(lost.store, () => lostModel), ALL, oneSend.mul(MAX_ATTEMPTS))).toBe(0);
    expect(lostModel.submitted.flat().map((item) => item.orgnr)).toEqual([GOOD]);

    // Expired: the resumed batch let the request expire; it is sent once in this run, and counted once.
    const expired = fakeStore({ [EXPIRED]: explaining() });
    leftBatch(expired.batches, [request(EXPIRED)]);
    const model = storedResponses(answered);
    const resumed: ModelClient<ExplanationPayload> = {
      ...model,
      async *results(batchId: string) {
        if (batchId !== 'left-batch') {
          yield* model.results(batchId);
          return;
        }
        await Promise.resolve();
        yield { orgnr: EXPIRED, outcome: { kind: 'failed', reason: 'batch_expired', usage: null } };
      },
    };
    expect(await runExplain(deps(expired.store, () => resumed), ALL, oneSend.mul(MAX_ATTEMPTS))).toBe(0);
    expect(model.submitted.flat().map((item) => item.orgnr)).toEqual([EXPIRED]);
    expect(expired.rows.get(EXPIRED)).toMatchObject({ status: 'explained', batch_id: 'stored-batch-1' });
    expect(expired.batches.get('left-batch')?.collectedAt).toEqual(AT);
    // Nothing billed for the expired request.
    expect(expired.runs[0]?.counts).toMatchObject({ attempts: [1, 1], failed: 0 });
  });

  it('an expired request is sent again', async () => {
    const { store, rows, runs } = fakeStore({ [EXPIRED]: explaining() });
    const model = storedResponses(RESPONSES);
    const statuses: (string | undefined)[] = [];
    const watched = { ...model, ended: (id: string) => (statuses.push(rows.get(EXPIRED)?.status), model.ended(id)) };
    expect(await runExplain(deps(store, () => watched), ALL, CAP)).toBe(0);
    expect(model.submitted.map((batch) => batch.map((item) => item.orgnr))).toEqual([[EXPIRED], [EXPIRED]]);
    // No failed row while it waits for its second send.
    expect(statuses).toEqual([undefined, undefined]);
    expect(rows.get(EXPIRED)).toMatchObject({ status: 'explained', batch_id: 'stored-batch-2' });
    expect(runs[0]?.failures).toEqual([]);

    // Expired at every attempt: recorded as a failure, and still no failed row (decision 5).
    const always = fakeStore({ [EXPIRED]: explaining() });
    const expiring = storedResponses(RESPONSES.filter((entry) => (entry as { custom_id: string }).custom_id === EXPIRED).slice(0, 1));
    expect(await runExplain(deps(always.store, () => expiring), ALL, CAP)).toBe(1);
    expect(expiring.submitted).toHaveLength(MAX_ATTEMPTS);
    expect(always.rows.has(EXPIRED)).toBe(false);
    expect(always.runs[0]?.failures).toEqual([{ orgnr: EXPIRED, reason: 'batch_expired' }]);
    expect(always.runs[0]?.counts).toMatchObject({ failed: 1, failure_reasons: { batch_expired: 1 }, input_tokens: 0 });
  });

  it('an expired request of a company with no analysis to send is recorded, with no row and no send (review fix R5)', async () => {
    // A sample of one draws GOOD; NONE, after it in the order, is not drawn, and has no peer group now.
    const [NONE = ''] = Array.from({ length: 50 }, (_, i) => `1000001${String(i).padStart(2, '0')}`).filter((orgnr) => {
      const order = sampleOrder([GOOD, orgnr], new Set());
      return order.indexOf(orgnr) > order.indexOf(GOOD);
    });
    expect(NONE).not.toBe('');
    const { store, sampleRows, batches, runs } = fakeStore({ [GOOD]: explaining(), [NONE]: { kind: 'no_peer_group' } });
    sampleRows.set(GOOD, storedRow(GOOD, 'explained', { sample: true }));
    leftBatch(batches, [request(NONE, { sample: true })]);
    const model = storedResponses(RESPONSES);
    const expiring: ModelClient<ExplanationPayload> = {
      ...model,
      async *results() {
        await Promise.resolve();
        yield { orgnr: NONE, outcome: { kind: 'failed', reason: 'batch_expired', usage: null } };
      },
    };
    const sample: Options = { selection: { kind: 'sample', size: 1 }, labelled: () => new Set() };
    expect(await runExplain(deps(store, () => expiring), sample, CAP)).toBe(1);
    expect(sampleRows.has(NONE)).toBe(false);
    expect(model.submitted).toEqual([]);
    expect(runs[0]?.failures).toEqual([{ orgnr: NONE, reason: 'batch_expired' }]);
    expect(runs[0]?.counts).toMatchObject({ failed: 1, failure_reasons: { batch_expired: 1 } });
    expect(batches.get('left-batch')?.collectedAt).toEqual(AT);
  });

  it("a batch lost at a company's last attempt records its failure, with no row and no further send (review fix R3)", async () => {
    const { store, rows, batches, runs } = fakeStore({ [DIGIT]: explaining() });
    // DIGIT is refused at attempts 1 and 2; attempt 3's batch is then lost.
    const model = storedResponses(RESPONSES, { 'stored-batch-3': { reason: 'not_found', at: 'ended' } });
    const lines: string[] = [];
    expect(await runExplain(deps(store, () => model, (line) => lines.push(line)), ALL, CAP)).toBe(1);
    expect(model.submitted).toHaveLength(MAX_ATTEMPTS);
    expect(rows.has(DIGIT)).toBe(false);
    expect(batches.get('stored-batch-3')?.lostReason).toBe('not_found');
    expect(lines).toContain('explain: batch stored-batch-3 lost (not_found): 0 of its 1 companies sent again, 1 failed (their last attempt, or no analysis to send)');
    expect(runs[0]?.failures).toEqual([
      { orgnr: null, reason: 'batch_lost_not_found' },
      { orgnr: DIGIT, reason: 'batch_lost_not_found' },
    ]);
    expect(runs[0]?.counts).toMatchObject({ failed: 1, lost_batches: 1, attempts: [1, 1, 1] });
  });

  it("a lost batch's company with no analysis to send is recorded as batch_lost_no_analysis, with no row and no send (review fix R3)", async () => {
    const [NONE = ''] = Array.from({ length: 50 }, (_, i) => `1000001${String(i).padStart(2, '0')}`).filter((orgnr) => {
      const order = sampleOrder([GOOD, orgnr], new Set());
      return order.indexOf(orgnr) > order.indexOf(GOOD);
    });
    expect(NONE).not.toBe('');
    const { store, sampleRows, batches, runs } = fakeStore({ [GOOD]: explaining(), [NONE]: { kind: 'no_peer_group' } });
    sampleRows.set(GOOD, storedRow(GOOD, 'explained', { sample: true }));
    leftBatch(batches, [request(NONE, { sample: true })]);
    const model = storedResponses(RESPONSES, { 'left-batch': { reason: 'results_gone', at: 'results' } });
    const sample: Options = { selection: { kind: 'sample', size: 1 }, labelled: () => new Set() };
    expect(await runExplain(deps(store, () => model), sample, CAP)).toBe(1);
    expect(model.submitted).toEqual([]);
    expect(sampleRows.has(NONE)).toBe(false);
    expect(runs[0]?.failures).toEqual([
      { orgnr: null, reason: 'batch_lost_results_gone' },
      { orgnr: NONE, reason: 'batch_lost_no_analysis' },
    ]);
    expect(runs[0]?.counts).toMatchObject({ failed: 1, lost_batches: 1 });
  });

  it('a failed batch record writes nothing and names the batch', async () => {
    const { store, rows, batches, runs } = fakeStore({ [GOOD]: explaining() });
    const failing: Store = { ...store, recordBatch: () => Promise.reject(new Error('connection lost')) };
    const lines: string[] = [];
    const model = storedResponses(RESPONSES);
    await expect(runExplain(deps(failing, () => model, (line) => lines.push(line)), ALL, CAP)).rejects.toThrow(
      /batch stored-batch-1 was submitted, but its record in run.explain_batch was not written: Error: connection lost/,
    );
    expect(rows.size).toBe(0);
    expect(batches.size).toBe(0);
    expect(runs[0]?.error).toMatch(/stored-batch-1/);
    expect(lines.filter((line) => line.includes('stored-batch-1'))).toEqual([
      'explain: batch submitted, id stored-batch-1, 1 requests, attempt 1 of 3',
      'explain: the record of batch stored-batch-1 was not written; nothing of it is stored',
    ]);
  });

  describe("the real client's batches, over a stub of the SDK's (review fix R1)", () => {
    type Entry = Parameters<typeof toBatchResult>[0];
    const entry = RESPONSES[0] as Entry;
    const error = (status: number) => Anthropic.APIError.generate(status, undefined, `status ${status}`, new Headers());
    const stub = (overrides: Partial<BatchesApi>): BatchesApi => ({
      create: () => Promise.resolve({ id: 'b' }),
      retrieve: () => Promise.resolve({ processing_status: 'ended', results_url: 'https://results' }),
      results: () => Promise.resolve((async function* () {})()),
      ...overrides,
    });
    const read = async (client: ModelClient<ExplanationPayload>) => {
      const seen: string[] = [];
      for await (const result of client.results('b')) seen.push(result.orgnr);
      return seen;
    };

    it('a batch the API does not know: not_found from retrieve', async () => {
      const client = batchClient(stub({ retrieve: () => Promise.reject(error(404)) }), requestParams);
      await expect(client.ended('b')).rejects.toEqual(new BatchUnavailable('b', 'not_found'));
      await expect(read(client)).rejects.toEqual(new BatchUnavailable('b', 'not_found'));
    });

    it('an ended batch with no results_url: results_gone', async () => {
      const client = batchClient(stub({ retrieve: () => Promise.resolve({ processing_status: 'ended', results_url: null }) }), requestParams);
      expect(await client.ended('b')).toBe(true);
      await expect(read(client)).rejects.toEqual(new BatchUnavailable('b', 'results_gone'));
    });

    it('a 410 mid-stream: gone, after the results read before it', async () => {
      const results = () =>
        Promise.resolve(
          (async function* () {
            await Promise.resolve();
            yield entry;
            throw error(410);
          })(),
        );
      const client = batchClient(stub({ results }), requestParams);
      const seen: string[] = [];
      const reading = (async () => {
        for await (const result of client.results('b')) seen.push(result.orgnr);
      })();
      await expect(reading).rejects.toEqual(new BatchUnavailable('b', 'gone'));
      expect(seen).toEqual([entry.custom_id]);
    });

    it('a 529 passes through unchanged', async () => {
      const overloaded = error(529);
      const client = batchClient(stub({ retrieve: () => Promise.reject(overloaded) }), requestParams);
      await expect(client.ended('b')).rejects.toBe(overloaded);
      await expect(read(client)).rejects.toBe(overloaded);
    });

    it('reads every result of an available batch', async () => {
      const client = batchClient(stub({ results: () => Promise.resolve((async function* () { await Promise.resolve(); yield entry; })()) }), requestParams);
      expect(await read(client)).toEqual([entry.custom_id]);
    });
  });

  it("the real client gives an unknown or deleted batch as BatchUnavailable, and any other error as it is", () => {
    const notFound = Anthropic.APIError.generate(404, undefined, 'not found', new Headers());
    const deleted = Anthropic.APIError.generate(410, undefined, 'gone', new Headers());
    const overloaded = Anthropic.APIError.generate(529, undefined, 'overloaded', new Headers());
    expect(toBatchUnavailable('b', notFound)).toEqual(new BatchUnavailable('b', 'not_found'));
    expect(toBatchUnavailable('b', notFound)?.reason).toBe('not_found');
    expect(toBatchUnavailable('b', deleted)?.reason).toBe('gone');
    expect(toBatchUnavailable('b', overloaded)).toBeNull();
    expect(toBatchUnavailable('b', new Error('x'))).toBeNull();
  });
});

describe('R13 and X1 (Story 5.5a, decisions 6 and 8)', () => {
  /** An explained row written under an older prompt: a run sends its company again. */
  const older = (orgnr: string) => storedRow(orgnr, 'explained', { prompt_hash: '0'.repeat(64), batch_id: 'older-batch' });
  const LAST = `stored-batch-${MAX_ATTEMPTS}`;

  it.each([
    ['parseTemplate', DIGIT, 'digit_outside_slot'],
    ['the figure test', WORD, 'number_word'],
    ['the phrase test', ALWAYS_PHRASED, 'recommending_phrase'],
    ['a text cut at max_tokens', TRUNCATED, 'stop_max_tokens'],
  ] as const)('a refusal at the last attempt replaces an older explained row: %s', async (_label, orgnr, reason) => {
    const { store, rows, runs } = fakeStore({ [orgnr]: explaining() });
    rows.set(orgnr, older(orgnr));
    expect(await runExplain(deps(store, () => storedResponses(RESPONSES)), ALL, CAP)).toBe(1);
    expect(runs[0]?.counts?.attempts).toEqual([1, 1, 1]);
    // The failed row of the last attempt stands in its place: the older text is gone, not kept beside it.
    expect(rows.get(orgnr)).toMatchObject({ status: 'failed', template: null, slot_ids: null, batch_id: LAST, prompt_hash: promptHash() });
    expect(runs[0]?.failures).toEqual([{ orgnr, reason }]);
    expect(runs[0]?.counts).toMatchObject({ failed: 1, failure_reasons: { [reason]: 1 }, stale_kept: {} });
  });

  const ERRORED = '100000015';
  const EXPIRED = '100000016';
  const expired = { custom_id: EXPIRED, result: { type: 'expired' } };
  const errored = { custom_id: ERRORED, result: { type: 'errored', error: { type: 'error', error: { type: 'api_error', message: 'stored' } } } };
  const MISSING = '100000011';

  it.each([
    [
      'no_result_in_batch',
      () => {
        const fake = fakeStore({ [MISSING]: explaining() });
        fake.rows.set(MISSING, older(MISSING));
        return { fake, orgnr: MISSING, model: storedResponses(RESPONSES) };
      },
    ],
    [
      'analysis_changed',
      () => {
        const fake = fakeStore({ [GOOD]: explaining() });
        fake.rows.set(GOOD, older(GOOD));
        leftBatch(fake.batches, [request(GOOD, { analysis_digest: '0'.repeat(64) })]);
        return { fake, orgnr: GOOD, model: resuming([GOOD]) };
      },
    ],
    [
      'batch_errored',
      () => {
        const fake = fakeStore({ [ERRORED]: explaining() });
        fake.rows.set(ERRORED, older(ERRORED));
        return { fake, orgnr: ERRORED, model: storedResponses([...RESPONSES, errored]) };
      },
    ],
    // Through recordFailure, which writes no row: an expired request at its last attempt (never billed).
    [
      'batch_expired',
      () => {
        const fake = fakeStore({ [EXPIRED]: explaining() });
        fake.rows.set(EXPIRED, older(EXPIRED));
        return { fake, orgnr: EXPIRED, model: storedResponses([...RESPONSES, expired]) };
      },
    ],
    // And a batch lost at the company's last attempt: DIGIT is refused at attempts 1 and 2, and the third batch is gone.
    [
      'batch_lost_not_found',
      () => {
        const fake = fakeStore({ [DIGIT]: explaining() });
        fake.rows.set(DIGIT, older(DIGIT));
        return { fake, orgnr: DIGIT, model: storedResponses(RESPONSES, { [LAST]: { reason: 'not_found', at: 'ended' } }) };
      },
    ],
  ] as const)('%s keeps an older explained row and is counted', async (reason, setUp) => {
    const { fake, orgnr, model } = setUp();
    expect(await runExplain(deps(fake.store, () => model), ALL, CAP)).toBe(1);
    expect(fake.rows.get(orgnr)).toEqual(older(orgnr));
    // A lost batch is also recorded with no orgnr (R16).
    const lost = reason === 'batch_lost_not_found' ? [{ orgnr: null, reason }] : [];
    expect(fake.runs[0]?.failures).toEqual([...lost, { orgnr, reason }]);
    expect(fake.runs[0]?.counts).toMatchObject({ failed: 1, failure_reasons: { [reason]: 1 }, stale_kept: { [reason]: 1 } });
  });

  it('a failure with no explained row to keep counts nothing as kept', async () => {
    const { store, rows, runs } = fakeStore({ [MISSING]: explaining() });
    expect(await runExplain(deps(store, () => storedResponses(RESPONSES)), ALL, CAP)).toBe(1);
    expect(rows.get(MISSING)).toMatchObject({ status: 'failed' });
    expect(runs[0]?.counts).toMatchObject({ failure_reasons: { no_result_in_batch: 1 }, stale_kept: {} });
  });

  /** GOOD's stored row under the current digest, model and prompt, but with a «bør» the phrase test now refuses. */
  const withheld = () => storedRow(GOOD, 'explained', { template: `${GOOD_TEMPLATE.template} Selskapet bør se på kostnadene.` });

  it('a stored row the checks refuse is sent and counted by reason', async () => {
    const { store, rows, runs } = fakeStore({ [GOOD]: explaining() });
    rows.set(GOOD, withheld());
    const model = storedResponses(RESPONSES);
    expect(await runExplain(deps(store, () => model), ALL, CAP)).toBe(0);
    expect(model.submitted.flat().map((entry) => entry.orgnr)).toEqual([GOOD]);
    expect(runs[0]?.counts).toMatchObject({ unchanged: 0, sent: 1, explained: 1, withheld_by_checks: { recommending_phrase: 1 } });
    expect(rows.get(GOOD)).toMatchObject({ status: 'explained', template: GOOD_TEMPLATE.template, batch_id: 'stored-batch-1' });
  });

  it('--plan puts withheld rows in the ceiling', async () => {
    const passing = fakeStore({ [GOOD]: explaining() });
    passing.rows.set(GOOD, storedRow(GOOD, 'explained'));
    const before = await planLines(passing.store, ALL, () => AT);
    expect(before).toContain('  would send 0; unchanged 1; pending 0');
    expect(before).toContain('  explained under the same digest, model and prompt, refused by the checks now, sent again: none');

    const { store, rows, runs } = fakeStore({ [GOOD]: explaining() });
    rows.set(GOOD, withheld());
    const lines = await planLines(store, ALL, () => AT);
    expect(lines).toContain('  would send 1; unchanged 0; pending 0');
    expect(lines).toContain('  explained under the same digest, model and prompt, refused by the checks now, sent again: recommending_phrase 1');
    expect(lines).toContain(
      `  ceiling over all 3 attempts, checked against --max-usd: $${costPlan([demoA]).ceiling.usd.mul(MAX_ATTEMPTS).toFixed(4, Decimal.ROUND_UP)}; measured central of one send beside it: $${costPlan([demoA]).central.usd.toFixed(4)}`,
    );
    expect(runs[0]?.counts).toMatchObject({ plan: true, withheld_by_checks: { recommending_phrase: 1 } });
    // --plan writes nothing: the row stands.
    expect(rows.get(GOOD)).toEqual(withheld());
  });

  it('with no dataset loaded, --plan withholds a stored row as dataset_mismatch', async () => {
    const { store, rows } = fakeStore({ [GOOD]: explaining() }, null);
    rows.set(GOOD, storedRow(GOOD, 'explained'));
    expect(await planLines(store, ALL, () => AT)).toContain(
      '  explained under the same digest, model and prompt, refused by the checks now, sent again: dataset_mismatch 1',
    );
  });
});
