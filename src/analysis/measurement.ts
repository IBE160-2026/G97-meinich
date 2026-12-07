// The measurement figures "Slik fungerer Peerless" shows (Story 5.6; FR-72,
// SM-1, SM-2). Each figure is an exact count or fraction, taken from one
// whole line of a committed report, and written through src/engine/format.ts.
// test/analysis/measurement-report.test.ts holds every figure to its line:
// the line occurs exactly once in the report, and the formatted value stands
// in it as a number of its own. No figure is typed into nb.json, and the
// page's measurement copy holds no digit of its own, so a figure on the page
// with no report line behind it fails that test.
//
// The reports give totals only: nothing here names a company, a label or a
// fingerprint of the labelled set.
import { formatCount, formatPercent, formatPercentagePoints, formatPercentagePointsFine } from '../engine/format.ts';
import { fraction, toDecimal, type Fraction } from '../engine/fraction.ts';
import type { FunnelOptions } from '../engine/peers.ts';

/** The committed reports, relative to the repository root. */
export const LAYER_REPORT = 'analysis/output/layer-measurement-62100.md';
export const OCR_REPORT = 'analysis/output/ocr-sm2.md';

export type MeasurementReport = typeof LAYER_REPORT | typeof OCR_REPORT;

type Value =
  | { readonly kind: 'count'; readonly count: number }
  | { readonly kind: 'fraction'; readonly value: Fraction };

type Formatter = 'count' | 'percent' | 'percentagePoints' | 'percentagePointsFine';

export interface MeasurementFigure {
  readonly value: Value;
  readonly format: Formatter;
  readonly report: MeasurementReport;
  /** The whole line of the report the figure is read from, as committed (U+00A0 before "%" and "pp"). */
  readonly line: string;
  /** For a table row: the header of the column the figure stands in. A prose line has none. */
  readonly column?: string;
}

const count = (n: number): Value => ({ kind: 'count', count: n });
const ratio = (numerator: bigint, denominator: bigint): Value => ({ kind: 'fraction', value: fraction(numerator, denominator) });

/** a − b, exact. */
function difference(a: Fraction, b: Fraction): Value {
  return {
    kind: 'fraction',
    value: fraction(a.numerator * b.denominator - b.numerator * a.denominator, a.denominator * b.denominator),
  };
}

const NBSP = ' ';

// The report lines, copied whole from the committed reports. The tables
// write U+00A0 before "%" and "pp"; the rule's sentence writes a plain space.
const LAYER_PAIRS_LINE =
  '900 pairs of 30 subjects: 211 ja, 365 nei, 324 usikker (left out of precision and recall, and counted).';
const LAYER_L1_LINE = `| L1 industry code and size (the stage 1–3 pool) | 900 | 211 | 365 | 324 | 36,6${NBSP}% | 100,0${NBSP}% |`;
const LAYER_L2_LINE = `| L2 fingerprint alone | 669 | 154 | 267 | 248 | 36,6${NBSP}% | 73,0${NBSP}% |`;
const LAYER_RULE_LINE = `Fixed in the PRD (§9) before any result: on all measure pairs, \`usikker\` left out, *fingerprint alone* (L2) against *fingerprint and text* (\`group\`). Stage 5 is kept if and only if precision rises by at least 3,0 pp and recall falls by at most 3,0 pp, both bounds inclusive, compared exactly. The rule is never re-tuned.`;
const LAYER_DIFFERENCE_LINE = `| Difference | +2,967${NBSP}pp (157/397 − 154/421) | +1,422${NBSP}pp (157/211 − 154/211) |`;
const OCR_SAMPLE_LINE =
  '- 20 filings, one per cell of a seeded draw stratified by filing year (2021–2025) and by 2023 revenue band, from every company in the covered industry with positive 2023 revenue (`analysis/ocr-reference/README.md`). The sample is the whole industry, not the demo companies and their peers: those 407 companies were excluded before the draw.';
const OCR_FIGURES_LINE = `| All | 723 | 44 | 35 | 2 | 0 | 804 | 89,9${NBSP}% |`;
const OCR_RECONCILED_LINE = `| All | 20 | 40 | 33 | 32 | 80,0${NBSP}% | 97,0${NBSP}% | 32 of 40 | 17 of 20 |`;

export const MEASUREMENT = {
  // SM-1: the peer funnel against the labelled set.
  pairs: { value: count(900), format: 'count', report: LAYER_REPORT, line: LAYER_PAIRS_LINE },
  subjects: { value: count(30), format: 'count', report: LAYER_REPORT, line: LAYER_PAIRS_LINE },
  industryPrecision: { value: ratio(211n, 576n), format: 'percent', report: LAYER_REPORT, line: LAYER_L1_LINE, column: 'Precision' },
  fingerprintPrecision: { value: ratio(154n, 421n), format: 'percent', report: LAYER_REPORT, line: LAYER_L2_LINE, column: 'Precision' },
  fingerprintRecall: { value: ratio(154n, 211n), format: 'percent', report: LAYER_REPORT, line: LAYER_L2_LINE, column: 'Recall' },
  ruleBound: { value: ratio(3n, 100n), format: 'percentagePoints', report: LAYER_REPORT, line: LAYER_RULE_LINE },
  precisionDifference: {
    value: difference(fraction(157n, 397n), fraction(154n, 421n)),
    format: 'percentagePointsFine',
    report: LAYER_REPORT,
    line: LAYER_DIFFERENCE_LINE,
    column: 'Precision',
  },
  recallDifference: {
    value: difference(fraction(157n, 211n), fraction(154n, 211n)),
    format: 'percentagePointsFine',
    report: LAYER_REPORT,
    line: LAYER_DIFFERENCE_LINE,
    column: 'Recall',
  },
  // SM-2: the OCR reading against the hand-transcribed reference set.
  ocrFilings: { value: count(20), format: 'count', report: OCR_REPORT, line: OCR_SAMPLE_LINE },
  ocrFigures: { value: count(804), format: 'count', report: OCR_REPORT, line: OCR_FIGURES_LINE, column: 'Counted' },
  ocrExact: { value: ratio(723n, 804n), format: 'percent', report: OCR_REPORT, line: OCR_FIGURES_LINE, column: 'Recovered exactly' },
  ocrMisread: { value: count(2), format: 'count', report: OCR_REPORT, line: OCR_FIGURES_LINE, column: 'misread' },
  // "17 of 20": the reconciled filings, then all filings, in one cell.
  ocrReconciled: { value: count(17), format: 'count', report: OCR_REPORT, line: OCR_RECONCILED_LINE, column: 'Filings reconciled' },
  ocrReconciledOf: { value: count(20), format: 'count', report: OCR_REPORT, line: OCR_RECONCILED_LINE, column: 'Filings reconciled' },
} as const satisfies Readonly<Record<string, MeasurementFigure>>;

export type MeasurementId = keyof typeof MEASUREMENT;

export const MEASUREMENT_IDS = Object.keys(MEASUREMENT) as readonly MeasurementId[];

function decimalString(value: Fraction): string {
  return toDecimal(value).toString();
}

/** The figure as the page writes it. */
export function formatMeasurement(id: MeasurementId): string {
  const figure: MeasurementFigure = MEASUREMENT[id];
  const { value } = figure;
  switch (figure.format) {
    case 'count':
      if (value.kind !== 'count') throw new TypeError(`${id}: a count needs a count`);
      return formatCount(value.count);
    case 'percent':
      if (value.kind !== 'fraction') throw new TypeError(`${id}: a percent needs a fraction`);
      return formatPercent(decimalString(value.value));
    case 'percentagePoints':
      if (value.kind !== 'fraction') throw new TypeError(`${id}: percentage points need a fraction`);
      return formatPercentagePoints(decimalString(value.value));
    case 'percentagePointsFine':
      if (value.kind !== 'fraction') throw new TypeError(`${id}: percentage points need a fraction`);
      return formatPercentagePointsFine(decimalString(value.value));
  }
}

/** The OCR report's headline section and its table's header (SM-2). */
export const OCR_HEADLINE = '## Headline: misread figures that reach the engine';
export const OCR_HEADLINE_HEADER = '| Group | Filings | Before corrections | After corrections |';

/**
 * Whether the page may say that no misread figure reached the calculations
 * (about.measure.ocr.engine, which holds no number; Meinich 2026-12-07): in
 * the committed OCR report, the headline section's table has the header
 * above, and its `All` row's last cell, misreads in reconciled columns
 * after the transcription corrections, is exactly 0. The first table row
 * starting `| All |` after the heading is the one read.
 */
export function reportSaysNoMisreadReachedEngine(report: string): boolean {
  const lines = report.split(/\r?\n/);
  const heading = lines.indexOf(OCR_HEADLINE);
  if (heading === -1) return false;
  const rest = lines.slice(heading + 1);
  const header = rest.findIndex((line) => line.startsWith('|'));
  if (header === -1 || rest[header] !== OCR_HEADLINE_HEADER) return false;
  const all = rest.slice(header).find((line) => line.startsWith('| All |'));
  if (all === undefined) return false;
  const cells = all.split('|').slice(1, -1).map((cell) => cell.trim());
  return cells.length === 4 && cells[3] === '0';
}

/** The report's verdict on stage 5 and the decision on stage 4, each a whole line of the committed layer report (Story 5.8). */
export const STAGE_5_NOT_KEPT = '**Verdict: stage 5 is not kept.**';
export const STAGE_4_OFF = "2. **Stage 4 off, by Meinich's decision.**";

/**
 * Whether the whole-band sentence may be shown (Story 5.8, moved here by
 * Story 5.6): the report says, each as the start of one of its lines, that
 * stage 5 is not kept and that stage 4 is off, and the funnel reads neither
 * signal.
 */
export function reportSaysBothOff(report: string, funnel: FunnelOptions): boolean {
  const lines = report.split(/\r?\n/);
  const stage5 = lines.some((line) => line === STAGE_5_NOT_KEPT);
  const stage4 = lines.some((line) => line.startsWith(STAGE_4_OFF));
  return stage5 && stage4 && !funnel.textSignal && !funnel.fingerprintSignal;
}
