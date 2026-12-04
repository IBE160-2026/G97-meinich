// One pnpm explain run (Story 4.1; FR-52; AD-7, AD-13), against an
// injected store and model, so the tests run without a key. Totals only:
// nothing it prints names a company. Every run, --plan included, writes one
// run.step2 record with mode `explain`, also when it ends in an error.
//
// - The subjects are the AS companies in a covered industry. Each one's
//   default analysis is computed in memory by the store (the request path's
//   own reads and `defaultAnalysis`); a subject with no filing has no peer
//   group, and an empty group makes no call and is counted under its
//   EmptyReason (decision "Empty peer group").
// - A subject whose payload names no gap and no strength makes no call and
//   gets no row either: it is counted as `nothing_to_explain` (Meinich,
//   2026-11-28, rules before model). A sample still draws it, so the same
//   draw stays the same companies.
// - Rows are keyed (orgnr, sample), and a run reads, fails and counts only
//   rows of its own `sample` value (Story 4.3b, R12): a sample run never
//   touches a full run's row. A failed row never replaces an explained one
//   (the store's write rule, R13), with one exception since Story 5.5a
//   (decision 6): a refusal at the last attempt (parseTemplate, the figure
//   test, the phrase test, or a text cut at max_tokens) writes its failed row
//   over an older explained row of the same (orgnr, sample), so the stored
//   texts are this run's result, not an older prompt's. Every other failure (no result in the batch,
//   a changed analysis, another failed response, an expired request or a
//   lost batch at the last attempt) leaves an explained row standing, and is
//   counted by reason in `stale_kept`.
// - A stored explained row of a company that now gets no text (nothing to
//   explain, an empty group, no peer group; in an --all run, a company no
//   longer a covered AS, `not_covered`) is set to failed with that reason,
//   before anything is sent and with no model call, and counted
//   (`stale_failed`); --plan counts it and writes nothing (Meinich,
//   2026-11-28, after sample run 237). It is the one exception to the write
//   rule.
// - A sample is drawn outside the labelled set, by a digest, until it holds
//   `size` subjects with a peer group; its rows are marked `sample`. A
//   capital sample (`--sample-capital`, Story 4.3a decision 9) is drawn the
//   same way, in the same order, but takes only a subject whose payload has
//   at least one capital gap; a subject with a peer group and none is
//   passed over and counted (`without_capital_gap`). Its rows are `sample`
//   rows too.
// - The ceiling over all attempts (MAX_ATTEMPTS times one send's: high
//   input, MAX_TOKENS of output on every request) above --max-usd refuses
//   with nothing sent, checked once before the first request (Story 4.2,
//   decision 7). One send covers every company the run may send: the new
//   work and the companies of a batch an interrupted run left uncollected,
//   each once (decision 5). The model is reached only after that check,
//   through the injected factory, which throws without a key.
// - Each batch is recorded in run.explain_batch right after its submit,
//   before the wait (R17); no row is written while it runs. Its rows keep its
//   id and are written in one transaction with its `collected_at` (P4). A
//   batch left uncollected by an interrupted run, of this run's own `sample`
//   value, is collected first, as attempt 1; its companies are never also
//   sent new (decision 5). A batch the API no longer knows or holds the
//   results of is recorded lost with its reason and its companies are sent
//   again in this run (R16).
// - A failed row under the same digest, model and prompt is not sent again,
//   only counted (`failed_unchanged`), unless `--retry-failed` (P3).
// - An explained row under the same digest, model and prompt is `unchanged`
//   only when the figure test and the phrase test still pass it; one they
//   refuse is counted in `withheld_by_checks` by reason and sent (Story 5.5a,
//   decision 8, X1), in --plan as in a real run.
// - A response is stored only as a template that `parseTemplate` accepts
//   and the figure test (src/explanation/figure-test.ts) and then the phrase
//   test (src/explanation/phrase-test.ts, Story 4.3a) pass. A refused
//   template (any of the three) or a text cut at max_tokens is sent again, in a new batch of
//   only those companies, up to MAX_ATTEMPTS sends in all; only after its
//   last attempt is it a failed row, with its reason in the run record. An
//   expired request, which was not billed, is sent again the same way and
//   never makes a failed row; at its last attempt it is only recorded
//   (decision 5). A missing result, a changed analysis or another failed
//   response is failed at once. A billed response's tokens are counted
//   either way.
// - Every text refused at its last attempt is written, without orgnr, to the
//   run's refused file, `.local/explain-refused/run-<id>.jsonl`, also when the
//   run ends in an error; a labelled-set company's is counted only (P3). Only
//   a sample run prints texts.
import { namesSomething, type ExplanationAnalysis, type ExplanationPayload } from '../../src/analysis/explanation-payload.ts';
import { Decimal } from '../../src/engine/decimal.ts';
import type { EmptyReason } from '../../src/engine/peers.ts';
import { type BatchRequest, type BatchResult, BatchUnavailable, type BatchUnavailableReason, type ModelClient, toBatchResult } from '../classify/model-client.ts';
import {
  type CostPlan,
  PRICE_DATE,
  PRICE_PER_MTOK,
  type StoredRow,
  type WordingCounts,
  type WorkItem,
  WORDINGS,
  costPlan,
  decideWork,
  emptyKey,
  sampleOrder,
  wordingCounts,
} from './plan.ts';
import { figureTest, type FigureTestReason } from '../../src/explanation/figure-test.ts';
import { phraseTest, type PhraseTestReason } from '../../src/explanation/phrase-test.ts';
import { MAX_ATTEMPTS, MODEL_ID, fillTemplate, parseTemplate, promptHash } from './request.ts';
import { t } from '../../src/messages/index.ts';

/** A subject's default analysis, as the store computes it. */
export type Computed =
  | { readonly kind: 'no_peer_group' }
  | { readonly kind: 'empty'; readonly reason: EmptyReason }
  | { readonly kind: 'analysis'; readonly analysis: ExplanationAnalysis };

export type ExplanationRow = {
  readonly orgnr: string;
  readonly status: 'explained' | 'failed';
  readonly template: string | null;
  readonly slot_ids: readonly string[] | null;
  readonly filing_year: number;
  readonly analysis_digest: string;
  readonly prompt_hash: string;
  readonly model_id: string;
  readonly dataset: 'demo' | 'full';
  readonly sample: boolean;
  readonly batch_id: string | null;
  readonly generated_at: Date;
};

export type StoredExplanation = StoredRow;
export type Failure = { readonly orgnr: string | null; readonly reason: string };

/** One request of a batch, as run.explain_batch keeps it: what its result is checked and stored against. */
export type BatchRequestRecord = {
  readonly orgnr: string;
  readonly analysis_digest: string;
  readonly filing_year: number;
  readonly prompt_hash: string;
  readonly model_id: string;
  readonly sample: boolean;
};

/** A submitted batch, recorded right after the submit and before the wait (R17). */
export type BatchRecord = {
  readonly batchId: string;
  readonly runId: string;
  readonly attempt: number;
  readonly submittedAt: Date;
  readonly requests: readonly BatchRequestRecord[];
};

/** A batch neither collected nor lost: an interrupted run's. */
export type UncollectedBatch = { readonly batchId: string; readonly requests: readonly BatchRequestRecord[] };

export interface Store {
  /** The AS companies in a covered industry, in byte order of orgnr. */
  subjects(): Promise<string[]>;
  analysis(orgnr: string): Promise<Computed>;
  /** `register.dataset`'s tag, or null when no seed is loaded. */
  dataset(): Promise<'demo' | 'full' | null>;
  /**
   * How many companies `register.document` holds that the loaded seed's manifest does not list
   * (`document_figure_orgnrs`): above 0, a real run refuses (Story 5.5b, decision 3). A count, never an orgnr. It
   * counts `register.document` companies only, no other table. The Postgres store reads it as `reader` on the
   * reader's own connection, in its own snapshot.
   */
  documentCompaniesOutsideManifest(): Promise<number>;
  /** Every stored row, of both `sample` values. */
  stored(): Promise<StoredExplanation[]>;
  /**
   * One batch's rows, and the batch marked collected, in one transaction (P4, R17). A failed row never replaces
   * an explained row of the same (orgnr, sample) (R13), except the failed row of a company in `finalRefusals`, refused
   * at its last attempt, which does (Story 5.5a, decision 6). Every orgnr in it names a failed row of `rows`.
   */
  write(
    rows: readonly ExplanationRow[],
    batch: { readonly batchId: string; readonly collectedAt: Date },
    finalRefusals?: ReadonlySet<string>,
  ): Promise<void>;
  /**
   * Sets these companies' explained rows of this `sample` value to failed, with no text and no batch (a stale row;
   * see `NoText`): the one exception to the write rule, and never a row of the other `sample` value (R12).
   */
  markFailed(orgnrs: readonly string[], sample: boolean, at: Date): Promise<void>;
  /** Records a submitted batch, in one statement (R17). */
  recordBatch(record: BatchRecord): Promise<void>;
  /** The batches neither collected nor lost, oldest first. */
  uncollectedBatches(): Promise<UncollectedBatch[]>;
  /** Records a batch the API no longer knows or holds the results of (R16). */
  markLost(batchId: string, reason: string): Promise<void>;
  startRun(modelId: string, promptHash: string, startedAt: Date): Promise<string>;
  endRun(
    id: string,
    endedAt: Date,
    result: { readonly counts: Counts; readonly failures: readonly Failure[]; readonly error: string | null },
  ): Promise<void>;
}

export type Selection =
  | { readonly kind: 'sample'; readonly size: number }
  /** The first `size` of the sample order whose payload has at least one capital gap (decision 9). */
  | { readonly kind: 'sample_capital'; readonly size: number }
  | { readonly kind: 'all' };

/** Whether a selection is a sample: drawn outside the labelled set, its rows marked `sample`. */
const isSample = (selection: Selection): selection is Exclude<Selection, { readonly kind: 'all' }> => selection.kind !== 'all';

export type Options = {
  readonly selection: Selection;
  /** Send again the companies whose row failed under the same digest, model and prompt (Story 4.3b, `--retry-failed`). */
  readonly retryFailed?: boolean;
  /** The labelled set's orgnrs: a sample is drawn outside it, and no text of a company in it is written to the refused file (P3). */
  readonly labelled: () => ReadonlySet<string>;
};

export type Counts = {
  /** A --plan run: nothing sent, no explanation written. */
  plan: boolean;
  /**
   * Companies in register.document that the loaded seed's manifest does not list (Story 5.5b, decision 3): a real run
   * refuses above 0, before any write and before the model; --plan prints the count and runs.
   */
  document_companies_outside_manifest: number;
  /** Subjects whose analysis was computed. */
  subjects: number;
  with_peer_group: number;
  /** A capital sample's subjects with a peer group passed over for having no capital gap; 0 in any other run. */
  without_capital_gap: number;
  /** Subjects with a peer group whose payload names no gap and no strength: no call, no row (rules before model). */
  nothing_to_explain: number;
  /** Stored explained rows, of the run's own `sample` value, of companies that now get no text, set to failed, by reason (`NoText`); --plan counts what it would set. */
  stale_failed: Record<string, number>;
  /** Empty groups by EmptyReason (`no_reason` when no stage gave one): no call. */
  empty: Record<string, number>;
  /** Subjects with no SELSKAP filing: no peer group, no call. */
  no_peer_group: number;
  /** Requests sent, over every attempt. */
  sent: number;
  /** Companies per attempt, attempt 1 first: [n, …] (decision 7). Attempt 1 includes the companies of a resumed batch. */
  attempts: number[];
  explained: number;
  failed: number;
  /** Failed rows by reason: a refused template's or the response's. */
  failure_reasons: Record<string, number>;
  unchanged: number;
  /** Failed under the same digest, model and prompt, not sent again (`--retry-failed` sends them). */
  failed_unchanged: number;
  /**
   * Explained under the same digest, model and prompt, but refused by the figure or phrase test now, by reason:
   * sent again, in the ceiling (Story 5.5a, decision 8, X1).
   */
  withheld_by_checks: Partial<Record<FigureTestReason | PhraseTestReason, number>>;
  /**
   * Failures that left an older explained row of the same (orgnr, sample) standing, by reason (Story 5.5a, decision
   * 6): no result in the batch, a changed analysis, another failed response, an expired request or a lost batch.
   */
  stale_kept: Record<string, number>;
  /** Companies in an uncollected batch of this run's own `sample` value: resumed, never also sent new (decision 5). */
  pending: number;
  /** Texts refused at their last attempt written to the refused file, without orgnr (P3). */
  refused_written: number;
  /** Texts refused at their last attempt of labelled-set companies: counted only, never written or printed (P3). */
  refused_labelled: number;
  /** Batches the API no longer knows or holds the results of, recorded lost in run.explain_batch (R16); their companies are sent again. */
  lost_batches: number;
  input_tokens: number;
  output_tokens: number;
  /** The direction and rank words of the analyses that would be or were sent. */
  wording: WordingCounts;
};

export class Refusal extends Error {}

const emptyCounts = (plan: boolean): Counts => ({
  plan,
  document_companies_outside_manifest: 0,
  subjects: 0,
  with_peer_group: 0,
  without_capital_gap: 0,
  nothing_to_explain: 0,
  stale_failed: {},
  empty: {},
  no_peer_group: 0,
  sent: 0,
  attempts: [],
  explained: 0,
  failed: 0,
  failure_reasons: {},
  unchanged: 0,
  failed_unchanged: 0,
  withheld_by_checks: {},
  stale_kept: {},
  pending: 0,
  refused_written: 0,
  refused_labelled: 0,
  lost_batches: 0,
  input_tokens: 0,
  output_tokens: 0,
  wording: wordingCounts([]),
});

const PROMPT = { modelId: MODEL_ID, promptHash: promptHash() };

/**
 * Why a drawn company gets no text, and so no row: its stored explained
 * row of the run's `sample` value, if any, is stale and is set to failed with this reason
 * (Meinich, 2026-11-28, after sample run 237: run 234's row for a company
 * with nothing to explain stood, «{{mangler.dokument}}» alone). In an
 * `--all` run, a stored row of a company that is no longer a covered AS (not
 * among `subjects()`) is stale too, as `not_covered` (review R7); a sample
 * run, which draws only some subjects, leaves it.
 */
export type NoText = { readonly orgnr: string; readonly reason: 'nothing_to_explain' | 'empty_group' | 'no_peer_group' | 'not_covered' };

/** Computes the selected subjects' analyses and counts them; returns those to explain (with a peer group, something to explain and, in a capital sample, a capital gap), and those that get no text. */
async function select(store: Store, options: Options, counts: Counts): Promise<{ items: WorkItem[]; noText: NoText[]; subjects: readonly string[] }> {
  const subjects = await store.subjects();
  const { selection } = options;
  const sample = isSample(selection) ? selection.size : null;
  const capitalOnly = selection.kind === 'sample_capital';
  const order = sample === null ? subjects : sampleOrder(subjects, options.labelled());
  const items: WorkItem[] = [];
  const noText: NoText[] = [];
  // A sample draws `size` subjects with a peer group (a capital sample, with a capital gap); one with nothing to
  // explain is drawn and counted, never sent, so the same draw stays the same companies.
  let drawn = 0;
  for (const orgnr of order) {
    if (sample !== null && drawn === sample) break;
    const computed = await store.analysis(orgnr);
    counts.subjects += 1;
    switch (computed.kind) {
      case 'no_peer_group':
        counts.no_peer_group += 1;
        noText.push({ orgnr, reason: 'no_peer_group' });
        break;
      case 'empty': {
        const key = emptyKey(computed.reason);
        counts.empty[key] = (counts.empty[key] ?? 0) + 1;
        noText.push({ orgnr, reason: 'empty_group' });
        break;
      }
      case 'analysis':
        counts.with_peer_group += 1;
        if (capitalOnly && computed.analysis.payload.capital_gaps_one_off.length === 0) {
          counts.without_capital_gap += 1;
          break;
        }
        drawn += 1;
        if (!namesSomething(computed.analysis.payload)) {
          counts.nothing_to_explain += 1;
          noText.push({ orgnr, reason: 'nothing_to_explain' });
          break;
        }
        items.push({ orgnr, analysis: computed.analysis });
        break;
    }
  }
  return { items, noText, subjects };
}

async function workOf(store: Store, options: Options, counts: Counts, dataset: 'demo' | 'full' | null) {
  const { items, noText, subjects } = await select(store, options, counts);
  const sample = isSample(options.selection);
  // A run reads, fails and counts only rows of its own `sample` value (R12): a sample run never a full run's.
  const own = (await store.stored()).filter((row) => row.sample === sample);
  const explainedRows = own.filter((row) => row.status === 'explained');
  const explained = new Set(explainedRows.map((row) => row.orgnr));
  const covered = new Set(subjects);
  // Only a full run reads every subject, so only it may call a company outside them stale (review R7).
  const uncovered: NoText[] = sample
    ? []
    : explainedRows.filter((row) => !covered.has(row.orgnr)).map((row) => ({ orgnr: row.orgnr, reason: 'not_covered' }));
  const stale = [...noText.filter((entry) => explained.has(entry.orgnr)), ...uncovered];
  for (const entry of stale) counts.stale_failed[entry.reason] = (counts.stale_failed[entry.reason] ?? 0) + 1;
  // A stale company's request in an uncollected batch is skipped, not resumed: its company gets no text. So is, in
  // every run, a request of a company no longer a subject: its row would reference a company that may be gone.
  const noTextOrgnrs = new Set(noText.map((entry) => entry.orgnr));
  // Only uncollected batches of this run's own `sample` value: a sample run never collects a full run's, nor a full run a sample's (R12).
  const pending = await pendingBatches(store, sample, (request) => noTextOrgnrs.has(request.orgnr) || !covered.has(request.orgnr));
  // A company in one of them is resumed, never also sent new (decision 5).
  const resumedOrgnrs = new Set([...pending.values()].flatMap((batch) => [...batch.items.keys()]));
  const work = decideWork(items, own, resumedOrgnrs, { ...PROMPT, retryFailed: options.retryFailed === true, dataset });
  counts.unchanged = work.unchanged;
  counts.withheld_by_checks = work.withheldByChecks;
  counts.failed_unchanged = work.failedUnchanged;
  counts.pending = work.pending;
  counts.wording = wordingCounts(work.send.map((item) => item.analysis));
  // A resumed company may be sent again in this run: after a refusal, an expired request or a lost batch.
  // It counts once, by the analysis it would be sent with (decision 5).
  const resumable = [...pending.values()].flatMap((batch) => [...batch.items.values()]).flatMap((item) => (item.current === null ? [] : [item.current]));
  const oneSend = costPlan([...work.send.map((item) => item.analysis), ...resumable]).ceiling;
  return {
    work,
    stale,
    pending,
    /** The run's own explained rows at its start: a failure that leaves one standing is counted in `stale_kept`. */
    explained,
    plan: costPlan(work.send.map((item) => item.analysis)),
    /** One send's ceiling: every company the run may send, at max_tokens. */
    oneSend,
    /** The most a run can spend: MAX_ATTEMPTS sends of every one (decision 7). */
    allAttempts: oneSend.usd.mul(MAX_ATTEMPTS),
  };
}

const millions = (n: number) => new Decimal(n).div(1_000_000).toFixed(4);
const dollars = (amount: Decimal) => `$${amount.toFixed(4)}`;
/**
 * A ceiling as --plan and the refusal print it: rounded up to four decimals, so the figure shown, given as --max-usd,
 * always passes the check against the exact ceiling (Story 5.5b, deferred-work; run.step2 id 891 printed $17.3080 for
 * an exact ceiling just above it and refused that figure).
 */
export const ceilingDollars = (amount: Decimal) => `$${amount.toFixed(4, Decimal.ROUND_UP)}`;
const planLine = (name: string, estimate: CostPlan['high'], shown: (amount: Decimal) => string = dollars) =>
  `  ${name}: ${millions(estimate.inputTokens)} M in, ${millions(estimate.outputTokens)} M out, ${shown(estimate.usd)}`;
const tally = (counts: Partial<Record<string, number>>) =>
  Object.keys(counts).length === 0 ? 'none' : Object.entries(counts).map(([key, n]) => `${key} ${n ?? 0}`).join(', ');
const words = (counts: Record<string, number>) => Object.entries(counts).map(([word, n]) => `«${word}» ${n}`).join(', ');

/** Runs `work` under one run record, ended with the counts, also on an error, which is rethrown. */
async function recorded<T>(store: Store, now: () => Date, counts: Counts, failures: Failure[], work: (runId: string) => Promise<T>): Promise<T> {
  const id = await store.startRun(PROMPT.modelId, PROMPT.promptHash, now());
  try {
    const result = await work(id);
    await store.endRun(id, now(), { counts, failures, error: null });
    return result;
  } catch (error) {
    await store.endRun(id, now(), { counts, failures, error: `${(error as Error).name}: ${(error as Error).message}` });
    throw error;
  }
}

/** `--plan`: what the run would send and cost. Needs no key; writes its run record and nothing else. */
export async function planLines(store: Store, options: Options, now: () => Date = () => new Date()): Promise<string[]> {
  const counts = emptyCounts(true);
  return recorded(store, now, counts, [], async () => {
    counts.document_companies_outside_manifest = await store.documentCompaniesOutsideManifest();
    const { work, plan, oneSend, allAttempts } = await workOf(store, options, counts, await store.dataset());
    const { selection } = options;
    const name =
      selection.kind === 'sample'
        ? `sample of ${selection.size}, drawn outside the labelled set`
        : selection.kind === 'sample_capital'
          ? `capital sample of ${selection.size}, drawn outside the labelled set, each with a capital gap`
          : 'every AS in a covered industry';
    return [
      `explain plan (${name}), nothing sent, no explanation written. Model ${MODEL_ID}, Batch API, $${PRICE_PER_MTOK.input.toString()} in / $${PRICE_PER_MTOK.output.toString()} out per MTok (read ${PRICE_DATE}).`,
      `  companies in register.document outside the seed's manifest (a real run refuses above 0; run \`pnpm seed\` first): ${counts.document_companies_outside_manifest}`,
      `  subjects ${counts.subjects}: with a peer group ${counts.with_peer_group}; empty group, no call: ${tally(counts.empty)}; no filing, no peer group ${counts.no_peer_group}`,
      ...(selection.kind === 'sample_capital' ? [`  passed over, a peer group but no capital gap: ${counts.without_capital_gap}`] : []),
      `  nothing to explain (no gap and no strength), no call: ${counts.nothing_to_explain}`,
      `  stale rows a run would set to failed: ${tally(counts.stale_failed)}`,
      `  would send ${work.send.length}; unchanged ${work.unchanged}; pending ${work.pending}`,
      `  explained under the same digest, model and prompt, refused by the checks now, sent again: ${tally(work.withheldByChecks)}`,
      `  failed under the same digest, model and prompt, not sent again${options.retryFailed === true ? '' : ' (--retry-failed sends them)'}: ${work.failedUnchanged}`,
      planLine(
        `central, measured per answer by payload kind (${plan.central.capital} with a capital gap, ${work.send.length - plan.central.capital} without)`,
        plan.central,
      ),
      planLine('high', plan.high),
      planLine('ceiling of one send (max_tokens on every request)', oneSend, ceilingDollars),
      `  ceiling over all ${MAX_ATTEMPTS} attempts, checked against --max-usd: ${ceilingDollars(allAttempts)}; measured central of one send beside it: ${dollars(plan.central.usd)}`,
      `  direction words: ${words(counts.wording.direction)}`,
      `  rank words: ${words(counts.wording.rank)}`,
    ];
  });
}

export type Deps = {
  readonly store: Store;
  /** The model, reached only after the ceiling check. Throws NoModelKey without a key. */
  readonly model: () => ModelClient<ExplanationPayload>;
  readonly now: () => Date;
  readonly sleep: (ms: number) => Promise<void>;
  readonly log: (line: string) => void;
  /**
   * Writes the run's refused file, `.local/explain-refused/run-<id>.jsonl` (gitignored), one JSON line per text
   * refused at its last attempt: `{reason, attempt, template}`, never an orgnr (P3). Called only with lines.
   */
  readonly writeRefused: (runId: string, lines: readonly string[]) => Promise<void>;
};

const POLL_MS = 60_000;

/**
 * What a batch's result is checked and stored against. `analysis` is null
 * when it changed since the request was sent; `current` is the company's
 * analysis now, if it has something to explain, which a lost batch's or an
 * expired request's company is sent again with.
 */
type Pending = {
  readonly analysis: ExplanationAnalysis | null;
  readonly current: ExplanationAnalysis | null;
  readonly digest: string;
  readonly filingYear: number;
  readonly modelId: string;
  readonly promptHash: string;
  readonly sample: boolean;
};

/** An uncollected batch's requests: those to collect, and those whose company now gets no text, whose result is skipped. */
type PendingBatch = { readonly items: ReadonlyMap<string, Pending>; readonly stale: ReadonlySet<string> };

type Collected = { readonly orgnr: string; readonly filled: string };
/**
 * A text refused at its last attempt: printed by a sample run, written to the refused file by every run, never
 * stored, and never printed or written with its orgnr, which is kept only to leave out a labelled-set company (P3).
 */
type Refused = { readonly orgnr: string; readonly reason: string; readonly attempt: number; readonly text: string };

/** A company to send again: its current analysis and whether its row is a sample's. */
type Resend = { readonly orgnr: string; readonly analysis: ExplanationAnalysis; readonly sample: boolean };

/**
 * Whether a failed response is sent again before its last attempt: a text cut at max_tokens (decision 7), or a
 * request the batch let expire (Story 4.3b, decision 5), which was not billed.
 */
const RESENT_RESPONSE_FAILURES: ReadonlySet<string> = new Set(['stop_max_tokens', 'batch_expired']);
/** A failure that never makes a failed row, also at the last attempt: it is only recorded (decision 5). */
const UNBILLED_FAILURES: ReadonlySet<string> = new Set(['batch_expired']);

type RunState = {
  readonly counts: Counts;
  readonly failures: Failure[];
  readonly examples: Collected[];
  readonly refused: Refused[];
  /** The run's own explained rows at its start (`stale_kept`). */
  readonly explained: ReadonlySet<string>;
};

/**
 * Reads one batch's results and stores what is final, with the batch's id,
 * in one transaction that also marks the batch collected (P4): an explained
 * row, or a failed one. A company refused before its last attempt
 * (`attempt` < MAX_ATTEMPTS) for a reason that is sent again is not
 * stored; it is returned, to go in the next attempt's batch.
 */
async function collect(
  deps: Deps,
  model: ModelClient<ExplanationPayload>,
  batchId: string,
  batch: PendingBatch,
  dataset: 'demo' | 'full',
  attempt: number,
  run: RunState,
): Promise<Resend[]> {
  const { counts, failures } = run;
  const { items, stale } = batch;
  // Every result is read before any is applied: a batch the API no longer holds is lost whole (R16).
  let results: BatchResult[];
  try {
    while (!(await model.ended(batchId))) await deps.sleep(POLL_MS);
    results = [];
    for await (const result of model.results(batchId)) results.push(result);
  } catch (error) {
    if (!(error instanceof BatchUnavailable)) throw error;
    return lost(deps, batchId, error.reason, batch, attempt, run);
  }
  const rows: ExplanationRow[] = [];
  const finalRefusals = new Set<string>();
  const resend: Resend[] = [];
  const seen = new Set<string>();
  const last = attempt >= MAX_ATTEMPTS;
  const row = (orgnr: string, item: Pending, template: { readonly text: string; readonly slotIds: readonly string[] } | null): ExplanationRow => ({
    orgnr,
    status: template === null ? 'failed' : 'explained',
    template: template?.text ?? null,
    slot_ids: template?.slotIds ?? null,
    filing_year: item.filingYear,
    analysis_digest: item.digest,
    prompt_hash: item.promptHash,
    model_id: item.modelId,
    dataset,
    sample: item.sample,
    batch_id: batchId,
    generated_at: deps.now(),
  });
  /**
   * A failed row. A refusal at the last attempt replaces an older explained row (`final`, Story 5.5a, decision 6);
   * any other failure leaves one standing, counted in `stale_kept`.
   */
  const fail = (orgnr: string, item: Pending, reason: string, final = false) => {
    counts.failed += 1;
    counts.failure_reasons[reason] = (counts.failure_reasons[reason] ?? 0) + 1;
    failures.push({ orgnr, reason });
    rows.push(row(orgnr, item, null));
    if (final) finalRefusals.add(orgnr);
    else countKept(run, orgnr, reason);
  };
  /**
   * A refusal that is sent again: before the last attempt it goes in the next batch; at the last it is failed,
   * with a failed row unless it was never billed (an expired request, decision 5).
   */
  const refuse = (orgnr: string, item: Pending, analysis: ExplanationAnalysis, reason: string, text: string | null) => {
    if (!last) {
      resend.push({ orgnr, analysis, sample: item.sample });
      return;
    }
    if (UNBILLED_FAILURES.has(reason)) {
      recordFailure(run, orgnr, reason);
      return;
    }
    fail(orgnr, item, reason, true);
    if (text !== null) run.refused.push({ orgnr, reason, attempt, text });
  };
  const apply = (result: BatchResult) => {
    const item = items.get(result.orgnr);
    if (item === undefined && stale.has(result.orgnr)) {
      // A stale company shares its resumed batch with live ones: it gets no text; its tokens were billed.
      const usage = result.outcome.kind === 'failed' ? result.outcome.usage : result.outcome;
      counts.input_tokens += usage?.inputTokens ?? 0;
      counts.output_tokens += usage?.outputTokens ?? 0;
      return;
    }
    if (item === undefined) throw new Error(`batch ${batchId} returned a company it was not asked about`);
    seen.add(result.orgnr);
    if (result.outcome.kind === 'failed') {
      // A response that stopped early was billed: its tokens count (deferred entry of PR #54).
      counts.input_tokens += result.outcome.usage?.inputTokens ?? 0;
      counts.output_tokens += result.outcome.usage?.outputTokens ?? 0;
      // An expired request is sent with the analysis as it is now, also when it changed (it was never read).
      const again = UNBILLED_FAILURES.has(result.outcome.reason) ? (item.analysis ?? item.current) : item.analysis;
      if (again !== null && RESENT_RESPONSE_FAILURES.has(result.outcome.reason)) {
        refuse(result.orgnr, item, again, result.outcome.reason, null);
      } else if (UNBILLED_FAILURES.has(result.outcome.reason)) {
        // An expired request of a company with nothing to send it with: recorded, never a failed row (decision 5).
        recordFailure(run, result.orgnr, result.outcome.reason);
      } else {
        fail(result.orgnr, item, result.outcome.reason);
      }
      return;
    }
    counts.input_tokens += result.outcome.inputTokens;
    counts.output_tokens += result.outcome.outputTokens;
    if (item.analysis === null) {
      fail(result.orgnr, item, 'analysis_changed');
      return;
    }
    const text = result.outcome.text;
    const template = parseTemplate(text, item.analysis.slots);
    if (template.kind === 'refused') {
      refuse(result.orgnr, item, item.analysis, template.reason, text);
      return;
    }
    // The figure test on the row as it would be stored: every number the engine's, at its slot's place.
    const stored = row(result.orgnr, item, { text: template.template, slotIds: template.slotIds });
    const figures = figureTest(stored, item.analysis, dataset);
    if (figures.kind === 'fail') {
      refuse(result.orgnr, item, item.analysis, figures.reason, text);
      return;
    }
    // Then the phrase test (Story 4.3a): a refusal is sent again exactly as a figure refusal.
    const phrases = phraseTest(stored, item.analysis);
    if (phrases.kind === 'fail') {
      refuse(result.orgnr, item, item.analysis, phrases.reason, text);
      return;
    }
    counts.explained += 1;
    rows.push(stored);
    run.examples.push({ orgnr: result.orgnr, filled: fillTemplate(template.template, item.analysis.slots) });
  };
  for (const result of results) apply(result);
  // A missing result is failed at once, at any attempt.
  for (const [orgnr, item] of items) if (!seen.has(orgnr)) fail(orgnr, item, 'no_result_in_batch');
  await deps.store.write(rows, { batchId, collectedAt: deps.now() }, finalRefusals);
  return resend;
}

/** A failure that leaves the run's own explained row of `orgnr`, if any, standing: counted by reason (decision 6). */
function countKept(run: RunState, orgnr: string, reason: string) {
  if (run.explained.has(orgnr)) run.counts.stale_kept[reason] = (run.counts.stale_kept[reason] ?? 0) + 1;
}

/** A failure that writes no row: counted and recorded in run.step2, as a failed row's is; an explained row stands. */
function recordFailure(run: RunState, orgnr: string, reason: string) {
  run.counts.failed += 1;
  run.counts.failure_reasons[reason] = (run.counts.failure_reasons[reason] ?? 0) + 1;
  run.failures.push({ orgnr, reason });
  countKept(run, orgnr, reason);
}

/**
 * A batch the API does not know, or no longer holds the results of (R16):
 * recorded lost with its reason, in run.explain_batch and in run.step2's
 * failures (no orgnr), and the run goes on. No failed row is written: each
 * company is sent again in this run with its analysis as it is now, unless
 * this was its last attempt, when its failure is only recorded. A stale
 * company's request is dropped, as it would have been skipped. Nothing of a
 * lost batch can be read again; its billed requests are its own run's.
 */
async function lost(
  deps: Deps,
  batchId: string,
  reason: BatchUnavailableReason,
  batch: PendingBatch,
  attempt: number,
  run: RunState,
): Promise<Resend[]> {
  await deps.store.markLost(batchId, reason);
  run.counts.lost_batches += 1;
  run.failures.push({ orgnr: null, reason: `batch_lost_${reason}` });
  const resend: Resend[] = [];
  for (const [orgnr, item] of batch.items) {
    if (item.current === null) recordFailure(run, orgnr, 'batch_lost_no_analysis');
    else if (attempt >= MAX_ATTEMPTS) recordFailure(run, orgnr, `batch_lost_${reason}`);
    else resend.push({ orgnr, analysis: item.current, sample: item.sample });
  }
  deps.log(
    `explain: batch ${batchId} lost (${reason}): ${resend.length} of its ${batch.items.size} companies sent again, ${batch.items.size - resend.length} failed (their last attempt, or no analysis to send)`,
  );
  return resend;
}

/**
 * The batches an interrupted run left uncollected (run.explain_batch) whose
 * requests are of this run's `sample` value, each request checked against
 * the analysis as it is now. A request `skip` names (its company now gets no
 * text, or is no longer a subject) is kept apart: its result is skipped.
 */
async function pendingBatches(
  store: Store,
  sample: boolean,
  skip: (request: BatchRequestRecord) => boolean,
): Promise<Map<string, PendingBatch>> {
  const byBatch = new Map<string, PendingBatch>();
  for (const batch of await store.uncollectedBatches()) {
    // A batch of the other `sample` value is left untouched, uncollected, for a run of its own kind (R12).
    if (!batch.requests.every((request) => request.sample === sample)) continue;
    const items = new Map<string, Pending>();
    const stale = new Set<string>();
    for (const request of batch.requests) {
      if (skip(request)) {
        stale.add(request.orgnr);
        continue;
      }
      const computed = await store.analysis(request.orgnr);
      const current = computed.kind === 'analysis' && namesSomething(computed.analysis.payload) ? computed.analysis : null;
      const analysis = current !== null && current.digest === request.analysis_digest ? current : null;
      items.set(request.orgnr, {
        analysis,
        current,
        digest: request.analysis_digest,
        filingYear: request.filing_year,
        modelId: request.model_id,
        promptHash: request.prompt_hash,
        sample: request.sample,
      });
    }
    byBatch.set(batch.batchId, { items, stale });
  }
  return byBatch;
}

/** How many filled-in templates a sample run prints, for its report (decision on the run order). */
export const SAMPLE_EXAMPLES = 3;

/** A real run: refuses above `maxUsd` with nothing sent. Returns the exit code. */
export async function runExplain(deps: Deps, options: Options, maxUsd: Decimal): Promise<number> {
  const { store, log } = deps;
  const counts = emptyCounts(false);
  const failures: Failure[] = [];
  const examples: Collected[] = [];
  const refused: Refused[] = [];
  // The refused file is written also when the run ends in an error, so a refused text is never lost (review fix R8).
  return recorded(store, deps.now, counts, failures, (runId) =>
    withRefusedFile(deps, runId, refused, options.labelled, counts, async () => {
      const dataset = await store.dataset();
      if (dataset === null) throw new Refusal('no dataset is loaded; run `pnpm seed` first');
      // Story 5.5b, decision 3: the runs are made on the database as `pnpm seed` leaves it, so their digests are the
      // seed's. Checked before anything is computed or written (the stale rows' markFailed included) and before the
      // model is reached; the run record is the only write, and it holds the count and the refusal.
      counts.document_companies_outside_manifest = await store.documentCompaniesOutsideManifest();
      if (counts.document_companies_outside_manifest > 0) {
        throw new Refusal(
          `register.document holds ${counts.document_companies_outside_manifest} companies the seed's manifest does not list (document_figure_orgnrs), so the analyses are not the seed's; run \`pnpm seed\` first. Nothing sent, nothing written`,
        );
      }
      const sample = isSample(options.selection);
      const { work, stale, pending, oneSend, allAttempts, explained } = await workOf(store, options, counts, dataset);
      // A stale row is set to failed with its reason, before anything is sent and with no model call,
      // and before the ceiling check (review R1): failing it costs nothing, and a run refused for its ceiling
      // records as failed only rows it set to failed. Only rows of this run's own `sample` value (R12).
      if (stale.length > 0) {
        await store.markFailed(stale.map((entry) => entry.orgnr), sample, deps.now());
        for (const entry of stale) failures.push({ orgnr: entry.orgnr, reason: entry.reason });
        log(`explain: stale rows set to failed: ${tally(counts.stale_failed)}`);
      }
      // Once, before anything is sent: the most this run can spend, every company sent MAX_ATTEMPTS times (decision 7).
      if (allAttempts.gt(maxUsd)) {
        throw new Refusal(
          `the ceiling over all ${MAX_ATTEMPTS} attempts ${ceilingDollars(allAttempts)} (one send ${ceilingDollars(oneSend.usd)}) is above --max-usd ${maxUsd.toString()}; nothing sent`,
        );
      }
      // An uncollected batch whose every request is a stale company's holds nothing to store: it is marked
      // collected without being read, so no model is reached for it (its tokens were its own run's).
      for (const [batchId, batch] of [...pending]) {
        if (batch.items.size > 0) continue;
        await store.write([], { batchId, collectedAt: deps.now() });
        pending.delete(batchId);
      }
      if (work.send.length === 0 && pending.size === 0) {
        log(`explain: nothing to send; unchanged ${counts.unchanged}`);
        return 0;
      }
      const model = deps.model();
      const run: RunState = { counts, failures, examples, refused, explained };
      // A batch an interrupted run left uncollected is attempt 1 of its companies: no attempt is carried across runs.
      let next: Resend[] = [];
      // Attempt 1 counts the resumed companies too: their batch was their first send.
      const resumed = [...pending.values()].reduce((sum, batch) => sum + batch.items.size, 0);
      for (const [batchId, batch] of pending) next.push(...(await collect(deps, model, batchId, batch, dataset, 1, run)));
      let current: Resend[] = work.send.map(({ orgnr, analysis }) => ({ orgnr, analysis, sample }));
      for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
        counts.attempts.push(current.length + (attempt === 1 ? resumed : 0));
        if (current.length > 0) next.push(...(await send(deps, model, runId, current, dataset, attempt, run)));
        if (next.length === 0) break;
        current = next;
        next = [];
      }
      log(
        `explain: sent ${counts.sent} (per attempt ${counts.attempts.join(', ')}); explained ${counts.explained}; failed ${counts.failed} (${tally(counts.failure_reasons)}); unchanged ${counts.unchanged}; failed, not sent again ${counts.failed_unchanged}`,
      );
      log(`explain: ${counts.input_tokens} tokens in, ${counts.output_tokens} tokens out, thinking included`);
      // A sample's report shows a few texts as a reader would see them; never its orgnrs. A full run prints no text (P3).
      if (sample) for (const example of examples.slice(0, SAMPLE_EXAMPLES)) log(`explain: example: ${example.filled}`);
      // And every finally refused text with its reason, so a sample explains itself; on one line, as the model wrote it.
      if (sample) for (const entry of refused) log(`explain: refused (${entry.reason}): ${JSON.stringify(entry.text)}`);
      return counts.failed > 0 ? 1 : 0;
    }),
  );
}

/**
 * Runs `work`, then writes the refused file of what it collected; also when `work` throws, before its error is
 * rethrown. A refused file that cannot be written on that path is logged, so the run's own error stands.
 */
async function withRefusedFile<T>(
  deps: Deps,
  runId: string,
  refused: readonly Refused[],
  labelled: () => ReadonlySet<string>,
  counts: Counts,
  work: () => Promise<T>,
): Promise<T> {
  let result: T;
  try {
    result = await work();
  } catch (error) {
    try {
      await writeRefused(deps, runId, refused, labelled, counts);
    } catch (writeError) {
      deps.log(`explain: the refused file was not written: ${(writeError as Error).name}: ${(writeError as Error).message}`);
    }
    throw error;
  }
  await writeRefused(deps, runId, refused, labelled, counts);
  return result;
}

/**
 * The refused file (P3): every text refused at its last attempt, as
 * `{reason, attempt, template}` with no orgnr, of a company outside the
 * labelled set; a labelled-set company's is counted only. Written once, at
 * the end of a run that collected any; the counts and the path's run id are
 * all the terminal shows of it.
 */
async function writeRefused(deps: Deps, runId: string, refused: readonly Refused[], labelled: () => ReadonlySet<string>, counts: Counts) {
  if (refused.length === 0) return;
  const inSet = labelled();
  const lines = refused
    .filter((entry) => !inSet.has(entry.orgnr))
    .map((entry) => JSON.stringify({ reason: entry.reason, attempt: entry.attempt, template: entry.text }));
  counts.refused_labelled = refused.length - lines.length;
  counts.refused_written = lines.length;
  if (lines.length > 0) await deps.writeRefused(runId, lines);
  const written = lines.length > 0 ? `${lines.length} written to .local/explain-refused/run-${runId}.jsonl` : 'none written, no file';
  deps.log(`explain: texts refused at the last attempt: ${written}; ${counts.refused_labelled} of the labelled set counted only`);
}

/** One attempt: a batch of `companies`, recorded in run.explain_batch before the wait, then collected. Returns those to send again. */
async function send(
  deps: Deps,
  model: ModelClient<ExplanationPayload>,
  runId: string,
  companies: readonly Resend[],
  dataset: 'demo' | 'full',
  attempt: number,
  run: RunState,
): Promise<Resend[]> {
  const batchId = await model.submit(companies.map(({ orgnr, analysis }) => ({ orgnr, input: analysis.payload })));
  // Before the record is written: a stop here must not lose a paid batch without its id. The id names no company.
  deps.log(`explain: batch submitted, id ${batchId}, ${companies.length} requests, attempt ${attempt} of ${MAX_ATTEMPTS}`);
  run.counts.sent += companies.length;
  const items = new Map(
    companies.map(({ orgnr, analysis, sample }) => [
      orgnr,
      { analysis, current: analysis, digest: analysis.digest, filingYear: analysis.filingYear, ...PROMPT, sample } satisfies Pending,
    ]),
  );
  try {
    await deps.store.recordBatch({
      batchId,
      runId,
      attempt,
      submittedAt: deps.now(),
      requests: [...items].map(([orgnr, item]) => ({
        orgnr,
        analysis_digest: item.digest,
        filing_year: item.filingYear,
        prompt_hash: item.promptHash,
        model_id: item.modelId,
        sample: item.sample,
      })),
    });
  } catch (error) {
    // One statement: nothing of the record is written (R17). The run stops, naming the batch, so it can be read by its id.
    deps.log(`explain: the record of batch ${batchId} was not written; nothing of it is stored`);
    throw new Error(`batch ${batchId} was submitted, but its record in run.explain_batch was not written: ${(error as Error).name}: ${(error as Error).message}`);
  }
  return collect(deps, model, batchId, { items, stale: new Set() }, dataset, attempt, run);
}

/**
 * Test mode (AGENTS.md "Peerless runs without our keys"): a model client
 * that answers from stored batch responses, keyed by custom_id, through the
 * real client's reduction (`toBatchResult`). A company may have several
 * stored responses, one per send in order, the last repeated; a request
 * with no stored response gets no result. `unavailable` names batches the
 * API no longer knows (`ended` throws) or holds the results of (`results`
 * throws), as the real client's BatchUnavailable (Story 4.3b, R16).
 */
export function storedResponses(
  entries: readonly unknown[],
  unavailable: Readonly<Record<string, { readonly reason: BatchUnavailableReason; readonly at: 'ended' | 'results' }>> = {},
): ModelClient<ExplanationPayload> & { readonly submitted: readonly (readonly BatchRequest<ExplanationPayload>[])[] } {
  type Entry = Parameters<typeof toBatchResult>[0];
  const byOrgnr = new Map<string, Entry[]>();
  for (const entry of entries) {
    const id = (entry as { custom_id?: unknown }).custom_id;
    if (typeof id !== 'string') throw new TypeError('a stored response has no custom_id');
    byOrgnr.set(id, [...(byOrgnr.get(id) ?? []), entry as Entry]);
  }
  const submitted: BatchRequest<ExplanationPayload>[][] = [];
  // Per batch, which of its company's stored responses each request gets: the n-th send of a company
  // gets its n-th response, or its last when it has fewer (decision 7's attempts).
  const answers: (Entry | undefined)[][] = [];
  const sends = new Map<string, number>();
  return {
    submitted,
    submit(requests) {
      submitted.push([...requests]);
      answers.push(
        requests.map((request) => {
          const stored = byOrgnr.get(request.orgnr) ?? [];
          const n = sends.get(request.orgnr) ?? 0;
          sends.set(request.orgnr, n + 1);
          return stored[Math.min(n, stored.length - 1)];
        }),
      );
      return Promise.resolve(`stored-batch-${submitted.length}`);
    },
    ended: (batchId) => {
      const gone = unavailable[batchId];
      return gone?.at === 'ended' ? Promise.reject(new BatchUnavailable(batchId, gone.reason)) : Promise.resolve(true);
    },
    async *results(batchId) {
      await Promise.resolve();
      const gone = unavailable[batchId];
      if (gone?.at === 'results') throw new BatchUnavailable(batchId, gone.reason);
      for (const entry of answers[Number(batchId.replace('stored-batch-', '')) - 1] ?? []) {
        if (entry !== undefined) yield toBatchResult(entry);
      }
    },
  };
}

/** The wordings --plan names, for a test that reads them. */
export const WORDING_TEXTS = {
  direction: WORDINGS.direction.map((id) => t(id)),
  rank: WORDINGS.rank.map((id) => t(id)),
};
