// What a pnpm explain run would do and cost (Story 4.1). Pure and without
// a key: `--plan` prints this, and a real run refuses when the ceiling is
// above its --max-usd. No token is counted by the API before a run: the
// high estimate and the ceiling rest on the characters of the real
// requests, as classify's do; the central estimate, since Story 4.3b, on
// the tokens sample runs were billed per answer, by payload kind.
import type { ExplanationAnalysis } from '../../src/analysis/explanation-payload.ts';
import { Decimal } from '../../src/engine/decimal.ts';
import { digest } from '../../src/engine/digest.ts';
import type { EmptyReason } from '../../src/engine/peers.ts';
import { t } from '../../src/messages/index.ts';
import { PRICE_PER_MTOK } from '../classify/plan.ts';
import { MAX_TOKENS, SYSTEM_PROMPT } from './request.ts';

export { PRICE_DATE, PRICE_PER_MTOK } from '../classify/plan.ts';

/**
 * The central estimate per answer, measured (Story 4.3b, checkpoint 1,
 * 2026-11-29; run.step2's token counts over the answers of each run): the
 * same 20, runs 234 and 237, 2 930 in and 582 out; the capital sample,
 * runs 247 to 252, 3 634 in and 1 244 out. Thinking is in the output.
 */
export const CENTRAL = {
  plain: { input: 2930, output: 582 },
  capital: { input: 3634, output: 1244 },
} as const;
// Norwegian text and JSON keys run fewer characters per token than
// classify's register text.
const HIGH = { charsPerToken: '2.0', overhead: 500, output: 600 };

/** The payload kind the central estimate is measured by: whether the payload names a capital gap. */
export const payloadKind = (analysis: ExplanationAnalysis): keyof typeof CENTRAL =>
  analysis.payload.capital_gaps_one_off.length > 0 ? 'capital' : 'plain';

export type Estimate = { readonly inputTokens: number; readonly outputTokens: number; readonly usd: Decimal };
export type CostPlan = {
  /** Measured per answer, by payload kind; `capital` is how many of the analyses have a capital gap. */
  readonly central: Estimate & { readonly capital: number };
  readonly high: Estimate;
  readonly ceiling: Estimate;
};

function usd(inputTokens: number, outputTokens: number): Decimal {
  return new Decimal(inputTokens)
    .mul(PRICE_PER_MTOK.input)
    .add(new Decimal(outputTokens).mul(PRICE_PER_MTOK.output))
    .div(1_000_000);
}

function inputTokens(analyses: readonly ExplanationAnalysis[], assumption: typeof HIGH): number {
  const chars = analyses.reduce((sum, analysis) => sum + SYSTEM_PROMPT.length + JSON.stringify(analysis.payload).length, 0);
  return new Decimal(chars).div(assumption.charsPerToken).add(assumption.overhead * analyses.length).ceil().toNumber();
}

/** The central estimate (measured, by payload kind) and the high one, and the ceiling: high input plus MAX_TOKENS of output on every request. */
export function costPlan(analyses: readonly ExplanationAnalysis[]): CostPlan {
  const capital = analyses.filter((analysis) => payloadKind(analysis) === 'capital').length;
  const plain = analyses.length - capital;
  const central = {
    input: CENTRAL.plain.input * plain + CENTRAL.capital.input * capital,
    output: CENTRAL.plain.output * plain + CENTRAL.capital.output * capital,
  };
  const high = inputTokens(analyses, HIGH);
  // The high output is never below the measured central of an answer's payload kind (Meinich, 2026-11-29, after
  // capital sample run 462: 600 high against 1 244 measured with a capital gap).
  const highOutput = analyses.reduce((sum, analysis) => sum + Math.max(HIGH.output, CENTRAL[payloadKind(analysis)].output), 0);
  const outputs = { high: highOutput, ceiling: MAX_TOKENS * analyses.length };
  return {
    central: { inputTokens: central.input, outputTokens: central.output, usd: usd(central.input, central.output), capital },
    high: { inputTokens: high, outputTokens: outputs.high, usd: usd(high, outputs.high) },
    ceiling: { inputTokens: high, outputTokens: outputs.ceiling, usd: usd(high, outputs.ceiling) },
  };
}

/**
 * The order a sample is drawn in: every subject outside the labelled set,
 * by a digest, so the plan and the run draw the same ones. The caller takes
 * from it until it has `size` subjects with a peer group.
 */
export function sampleOrder(subjects: readonly string[], labelled: ReadonlySet<string>): string[] {
  return subjects
    .filter((orgnr) => !labelled.has(orgnr))
    .map((orgnr) => ({ orgnr, key: digest(['peerless-4.1-sample', orgnr]) }))
    .sort((a, b) => (a.key < b.key ? -1 : 1))
    .map(({ orgnr }) => orgnr);
}

/** The key under which an empty group is counted: its EmptyReason, or `no_reason` when no stage gave one. */
export const emptyKey = (reason: EmptyReason): string => reason ?? 'no_reason';

/** The slot words whose counts --plan prints (decision on slot words). */
export const WORDINGS = {
  direction: ['explanation.direction.above', 'explanation.direction.below', 'explanation.direction.equal'],
  rank: ['explanation.rank.1', 'explanation.rank.2', 'explanation.rank.3'],
} as const;

export type WordingCounts = { readonly direction: Record<string, number>; readonly rank: Record<string, number> };

/** How often each direction and rank word is a slot's text over `analyses`, every word listed, zero included. */
export function wordingCounts(analyses: readonly ExplanationAnalysis[]): WordingCounts {
  const direction = Object.fromEntries(WORDINGS.direction.map((id) => [t(id), 0]));
  const rank = Object.fromEntries(WORDINGS.rank.map((id) => [t(id), 0]));
  for (const analysis of analyses) {
    for (const slot of analysis.slots) {
      const counts = slot.id.endsWith('.retning') ? direction : slot.id.endsWith('.rang') ? rank : null;
      if (counts === null) continue;
      if (!(slot.text in counts)) throw new Error(`a slot word outside the wordings: ${slot.text}`);
      counts[slot.text] = (counts[slot.text] ?? 0) + 1;
    }
  }
  return { direction, rank };
}

export type StoredRow = {
  readonly orgnr: string;
  readonly status: 'explained' | 'failed';
  readonly analysis_digest: string;
  readonly model_id: string;
  readonly prompt_hash: string;
  readonly sample: boolean;
  readonly batch_id: string | null;
};

export type WorkItem = { readonly orgnr: string; readonly analysis: ExplanationAnalysis };

export type Work = {
  readonly send: readonly WorkItem[];
  readonly unchanged: number;
  /** Failed under the same digest, model and prompt: not sent again unless asked (`--retry-failed`). */
  readonly failedUnchanged: number;
  readonly pending: number;
};

/**
 * Which analyses need the model: every one without an explained row under
 * the same digest, model and prompt. `stored` is the run's own rows, of its
 * own `sample` value (R12): a sample's row never stands in a full run, nor a
 * full run's in a sample. A failed row under the same digest, model and
 * prompt is not sent again either, unless `retryFailed` (Story 4.3b,
 * decision 5: P3). A company in an uncollected batch (`resumed`) is left to
 * its batch and never also sent new (decision 5).
 */
export function decideWork(
  items: readonly WorkItem[],
  stored: readonly StoredRow[],
  resumed: ReadonlySet<string>,
  options: { readonly modelId: string; readonly promptHash: string; readonly retryFailed: boolean },
): Work {
  const byOrgnr = new Map(stored.map((row) => [row.orgnr, row]));
  const send: WorkItem[] = [];
  let unchanged = 0;
  let failedUnchanged = 0;
  let pending = 0;
  for (const item of items) {
    const row = byOrgnr.get(item.orgnr);
    const same =
      row !== undefined &&
      row.analysis_digest === item.analysis.digest &&
      row.model_id === options.modelId &&
      row.prompt_hash === options.promptHash;
    if (resumed.has(item.orgnr)) pending += 1;
    else if (same && row.status === 'explained') unchanged += 1;
    else if (same && row.status === 'failed' && !options.retryFailed) failedUnchanged += 1;
    else send.push(item);
  }
  return { send, unchanged, failedUnchanged, pending };
}
