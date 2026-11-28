// "Hvordan er dette regnet?" as a view (Story 3.7; FR-57, FR-60, FR-64;
// EXPERIENCE.md "Provenance drill-down"): for each displayed kroner amount,
// its four steps — the formula, the key figure and how beste fjerdedel was
// found, the filed values with their names, filing year and read date, and
// the source with the data-quality line — as lines of text and field names.
//
// Pure, on the server: the engine's benchmarks and the subject's own filing
// in, strings out (AD-4). Every number goes through format.ts once; every
// word through t(). A field name is a `field` token, never text, so the page
// marks every one up (`<code data-provenance-field>`), and the payload scan
// can tell a drill-down's names from a leak (e2e/payload.ts). The values are
// the engine's: an amount is the same `ore` the table, the hero and the
// cards round, and every input is the value the engine computed it from
// (src/engine/provenance.ts). Only the subject's own filed values appear; a
// peer appears only as a value in "Vis fordelingen", sorted, with no name.
//
// Formula lines hold only numbers, field names and symbols, plus "per år"
// and "engangsbeløp". A line of displayed numbers reads "≈" in place of "="
// exactly where its expression, from the displayed operands, is not the
// displayed result (`lineIsApproximate`).
import {
  type ApiBenchmark,
  type CapitalChoice,
  type CapitalFigure,
  type DocumentBenchmark,
  type DocumentFigureBenchmark,
  type FigureBenchmark,
  largestCapitalGap,
  workingCapitalReleased,
} from '../engine/benchmark.ts';
import { Decimal } from '../engine/decimal.ts';
import type { DocumentBasis, DocumentField } from '../engine/document-inputs.ts';
import { DAYS_PER_YEAR, documentKeyFigureFractions } from '../engine/document-key-figures.ts';
import {
  formatCount,
  formatDays,
  formatFactor,
  formatKroner,
  formatKronerExact,
  formatPercent,
  formatPercentFine,
  formatReadDate,
  formatSignedKroner,
  formatTurnover,
  shownDays,
  shownPercent,
  shownPercentFine,
  shownTurnover,
  wholeKroner,
} from '../engine/format.ts';
import { type Fraction, toDecimal } from '../engine/fraction.ts';
import { apiKeyFigureFractions } from '../engine/key-figures.ts';
import {
  CHECK_EQUATIONS,
  type DataQuality,
  type ProvenanceInput,
  type StoredDocumentFacts,
  bestQuartile,
  dataQuality,
  documentInput,
  figureInputs,
  lineIsApproximate,
  quartileLine,
} from '../engine/provenance.ts';
import type { ApiInputs, Comparison, Direction } from '../engine/types.ts';
import {
  type MarginWaterfall,
  OUTSIDE_REASONS,
  type OutsideReason,
  pooledOnRevenue,
  type WaterfallBar,
  type WaterfallDisplay,
} from '../engine/waterfall.ts';
import { joinList } from '../messages/industry.ts';
import { type MessageId, t, tSegments } from '../messages/index.ts';
import type { ComparedPeerDates, ReadDates, WaterfallFacts } from './shown-group.ts';

/** A piece of a line: text (numbers, symbols, copy) or a register field name, which the page marks up. */
export type Token = { readonly kind: 'text'; readonly text: string } | { readonly kind: 'field'; readonly name: string };
export type Line = readonly Token[];

/** A group of formula lines, under the name of the figure it computes (null: the amount's own). */
export type FormulaGroup = { readonly label: string | null; readonly lines: readonly Line[] };

/** "Vis fordelingen": the n values, sorted, the one or two beste fjerdedel is read from marked, and the line. */
export type DistributionView = {
  readonly caption: string;
  readonly values: readonly { readonly text: string; readonly marked: boolean }[];
  readonly line: string;
};

/** Step 2 for one figure: its own value r, (for driftsmargin) its median M, beste fjerdedel T and how T was found. */
export type FigureStepView = {
  readonly label: string;
  readonly lines: readonly Line[];
  readonly best: string;
  /**
   * For a document figure, the compared peers' filing year and read-date
   * range: "Peer-gruppen: Regnskapsår {aar} · årsregnskapene hentet
   * {fra}–{til}" (Story 5.4, FR-64); null for an API figure.
   */
  readonly peerDates: string | null;
  readonly distribution: DistributionView;
};

/** One filed value: its name, its value and, for a derived one, the rule it was derived by. */
export type FiledValue = { readonly name: string; readonly value: string; readonly rule: Line | null };

/**
 * Step 2 of a margin waterfall column (Story 3.8): its symbols bound to
 * numbers (R, c, A, M, m), and the sentences about P (how samlet is pooled,
 * who is outside P, samlet's read date). No beste fjerdedel and no
 * distribution: the waterfall's reference is samlet.
 */
export type PooledStepView = { readonly label: string; readonly lines: readonly Line[]; readonly notes: readonly string[] };

export type ProvenanceView = {
  /** Step 1. */
  readonly formula: readonly FormulaGroup[];
  /** Step 2: one per figure the amount reads. */
  readonly figures: readonly FigureStepView[];
  /** Step 2 of a waterfall column (Story 3.8); empty for every other amount. */
  readonly pooled: readonly PooledStepView[];
  /** Step 3: the API values, then the document's lines ("Fra årsregnskapet"), each source with its data date. */
  readonly filed: {
    readonly api: readonly FiledValue[];
    readonly apiDate: string | null;
    readonly document: readonly FiledValue[];
    readonly documentDate: string | null;
  };
  /** Step 4: the source of each kind of value shown, and the data-quality line. */
  readonly sources: readonly string[];
  readonly quality: Line;
};

/** What the drill-down reads of the subject: its filing's API inputs and date, and its document. */
export type ProvenanceSubject = {
  readonly api: ApiInputs;
  readonly basis: DocumentBasis;
  readonly facts: StoredDocumentFacts;
  readonly filingYear: number;
  /** When step 1 read the filing (`register.filing.read_at`). */
  readonly readAt: Date;
  /** The filing's register id: the document's comparison counts only against this filing (review B1). */
  readonly filingBrregId: bigint;
  /** Per capital figure, the peers its comparison counts and their read dates (Story 5.4, FR-64). */
  readonly capitalPeerDates: Readonly<Record<CapitalFigure, ComparedPeerDates>>;
};

// ---- Lines ------------------------------------------------------------------

const text = (value: string): Token => ({ kind: 'text', text: value });
const field = (name: string): Token => ({ kind: 'field', name });

/** Adjacent text tokens joined, so a line is as short as it can be. */
function line(...tokens: readonly (Token | string)[]): Line {
  const out: Token[] = [];
  for (const token of tokens) {
    const next = typeof token === 'string' ? text(token) : token;
    const last = out[out.length - 1];
    if (next.kind === 'text' && last?.kind === 'text') out[out.length - 1] = text(last.text + next.text);
    else if (next.kind !== 'text' || next.text !== '') out.push(next);
  }
  return out;
}

/** A copy line whose placeholders are text or lines (field names stay marked). */
function copyLine(id: MessageId, vars: Readonly<Record<string, string | Line>>): Line {
  const pieces: (Token | string)[] = [];
  for (const segment of tSegments<string | Line>(id, vars)) {
    if (typeof segment === 'string') pieces.push(segment);
    else pieces.push(...segment);
  }
  return line(...pieces);
}

/** A line's text, for tests and for the page's plain reading. */
export function lineText(value: Line): string {
  return value.map((token) => (token.kind === 'text' ? token.text : token.name)).join('');
}

/** Lines joined by `separator`. */
function joinLines(lines: readonly Line[], separator: string): Line {
  const pieces: (Token | string)[] = [];
  lines.forEach((item, i) => {
    if (i > 0) pieces.push(separator);
    pieces.push(...item);
  });
  return line(...pieces);
}

/** A displayed number after an operator: a negative one in parentheses, "(−4,9 %)". */
function operand(value: string): string {
  return value.startsWith('−') ? `(${value})` : value;
}

/** "=" or "≈". */
const equals = (approximate: boolean): string => (approximate ? ' ≈ ' : ' = ');

/** A filed amount in øre (a whole number) as kroner, and as the whole kroner it shows. */
const kr = (ore: bigint): string => formatKroner(ore.toString());
const krShown = (ore: bigint): Decimal => wholeKroner(ore.toString());

/** The figure's value as its row writes it, and as a value. */
type Unit = 'percent' | 'days' | 'turnover';
function shown(unit: Unit, value: Decimal): { readonly text: string; readonly value: Decimal } {
  switch (unit) {
    case 'percent':
      return { text: formatPercent(value.toString()), value: shownPercent(value.toString()) };
    case 'days':
      return { text: formatDays(value.toString()), value: shownDays(value.toString()) };
    case 'turnover':
      return { text: formatTurnover(value.toString()), value: shownTurnover(value.toString()) };
  }
}

// ---- Step 2: the key figure and beste fjerdedel ------------------------------

type Compared = Extract<Comparison, { readonly kind: 'compared' }>;

function compared(comparison: Comparison): Compared & { readonly best: NonNullable<Compared['best']> } {
  if (comparison.kind !== 'compared' || comparison.best === null) throw new Error('an amount needs a compared figure with beste fjerdedel');
  if (comparison.sorted.length !== comparison.count) throw new Error('the distribution is not the compared values');
  return { ...comparison, best: comparison.best };
}

type WithBest = Compared & { readonly best: NonNullable<Compared['best']> };

function distribution(c: WithBest, direction: Exclude<Direction, 'none'>, unit: Unit): { best: string; view: DistributionView } {
  const quartile = bestQuartile(direction);
  const quartileLineView = quartileLine(c.sorted, quartile.p, (value) => shown(unit, value).value);
  // The engine's beste fjerdedel is the quartile this line computes.
  if (!quartileLineView.quartile.eq(c.best.quartile)) throw new Error('the quartile line is not beste fjerdedel');
  const T = shown(unit, quartileLineView.quartile).text;
  const marked = new Set<number>([quartileLineView.k - 1]);
  if (quartileLineView.kind === 'between') marked.add(quartileLineView.k);
  const lineText =
    quartileLineView.kind === 'at'
      ? t('provenance.distribution.at', { k: formatCount(quartileLineView.k), T })
      : t(quartileLineView.approximate ? 'provenance.distribution.betweenApprox' : 'provenance.distribution.between', {
          k: formatCount(quartileLineView.k),
          k1: formatCount(quartileLineView.k + 1),
          a: operand(shown(unit, quartileLineView.a).text),
          b: shown(unit, quartileLineView.b).text,
          f: formatFactor(quartileLineView.f.toString()),
          T,
        });
  return {
    best: t('provenance.best', {
      T,
      kvartil: t(quartile.which === 'upper' ? 'provenance.quartile.upper' : 'provenance.quartile.lower'),
      n: formatCount(c.count),
    }),
    view: {
      caption: t('provenance.distribution.caption', { n: formatCount(c.count) }),
      values: c.sorted.map((value, i) => ({ text: shown(unit, value).text, marked: marked.has(i) })),
      line: lineText,
    },
  };
}

function figureStep(
  label: MessageId,
  c: WithBest,
  direction: Exclude<Direction, 'none'>,
  unit: Unit,
  own: Line,
  withMedian: boolean,
  peerDates: string | null,
): FigureStepView {
  const { best, view } = distribution(c, direction, unit);
  const T = shown(unit, c.best.quartile).text;
  return {
    label: t(label),
    lines: [own, ...(withMedian ? [line(`M = ${shown(unit, c.median).text}`)] : []), line(`T = ${T}`)],
    best,
    peerDates,
    distribution: view,
  };
}

/**
 * A document aggregate's date line (Story 5.4, FR-64), the shape of
 * `samletDateLine`: "Peer-gruppen: Regnskapsår {aar} · årsregnskapene
 * hentet {fra}–{til}", or one date when the range is one calendar date.
 * Never one peer's date unless every compared peer was read that day.
 */
export function peersDateLine(filingYear: number, readDates: ReadDates): string {
  const fra = formatReadDate(readDates.from);
  const til = formatReadDate(readDates.to);
  const aar = String(filingYear);
  return fra === til ? t('provenance.date.peersOne', { aar, dato: fra }) : t('provenance.date.peers', { aar, fra, til });
}

/** The compared peers' date line of capital figure `key`; their count must be the comparison's. */
function capitalPeersDateLine(subject: ProvenanceSubject, key: CapitalFigure, c: WithBest): string {
  const { count, readDates } = subject.capitalPeerDates[key];
  if (count !== c.count || readDates === null) throw new Error(`the read dates of ${key} are not the compared peers'`);
  return peersDateLine(subject.filingYear, readDates);
}

// ---- Step 3: the filed values -----------------------------------------------

/** "avledet: {regel}", or "avledet: {regel} = {rest}, innenfor ±5 kr, satt til 0". */
function ruleLine(input: ProvenanceInput): Line | null {
  const derivation = input.derivation;
  if (derivation === null) return null;
  const names = derivation.operands.flatMap((op, i): (Token | string)[] => [
    i === 0 ? (op.sign === -1 ? '−' : '') : op.sign === 1 ? ' + ' : ' − ',
    field(op.field),
  ]);
  const values = derivation.operands.map((op, i) => {
    const value = i === 0 ? kr(op.ore) : operand(kr(op.ore));
    return i === 0 ? (op.sign === -1 ? `−${operand(value)}` : value) : `${op.sign === 1 ? ' + ' : ' − '}${value}`;
  });
  const regel = line(...names, ' = ', values.join(''));
  return derivation.kind === 'sum'
    ? copyLine('provenance.derived', { regel })
    : copyLine('provenance.derivedZero', { regel, rest: kr(derivation.rest) });
}

function filedValues(inputs: readonly ProvenanceInput[]): FiledValue[] {
  const seen = new Set<string>();
  const out: FiledValue[] = [];
  for (const input of inputs) {
    if (seen.has(input.field)) continue;
    seen.add(input.field);
    out.push({ name: input.field, value: kr(input.ore), rule: ruleLine(input) });
  }
  return out;
}

// ---- Step 4: the data-quality line ------------------------------------------

/** A within-document check as its equation in register names, "sumEiendeler ≠ sumEgenkapitalGjeld". */
function equation(check: keyof typeof CHECK_EQUATIONS): Line {
  const { left, leftSigns, right } = CHECK_EQUATIONS[check];
  const side = (names: readonly string[], signs: readonly (1 | -1)[]) =>
    names.flatMap((name, i): (Token | string)[] => [i === 0 ? '' : signs[i] === -1 ? ' − ' : ' + ', field(name)]);
  return line(...side(left, leftSigns), ' ≠ ', ...side(right, right.map(() => 1 as const)));
}

const names = (fields: readonly string[]): Line => joinLines(fields.map((name) => line(field(name))), ', ');

export function qualityLine(quality: DataQuality): Line {
  switch (quality.kind) {
    case 'absent':
      throw new Error('an amount that does not exist has no data-quality line');
    case 'not_in_dataset':
      return line(t('provenance.quality.notInDataset'));
    case 'not_read_in_v1':
      return line(t('provenance.quality.notReadInV1', { aar: String(quality.filingYear) }));
    case 'document_missing':
      return line(t('provenance.quality.documentMissing', { aar: String(quality.filingYear) }));
    case 'not_read_safely':
      return line(t('provenance.quality.notReadSafely', { aar: String(quality.filingYear) }));
    case 'failed': {
      const parts: Line[] = [];
      if (quality.apiFields.length > 0) parts.push(names(quality.apiFields));
      for (const check of quality.checks) parts.push(equation(check));
      return copyLine('provenance.quality.failed', { felt: joinLines(parts, '; ') });
    }
    case 'lines_not_read':
      return copyLine('provenance.quality.linesNotRead', { felt: names(quality.fields), aar: String(quality.filingYear) });
    case 'reconciled':
      return line(t('provenance.quality.reconciled'));
    case 'not_compared':
      return copyLine('provenance.quality.notCompared', { felt: names(quality.fields) });
    case 'checked':
      return copyLine('provenance.quality.checked', { felt: names(quality.fields) });
  }
}

// ---- The amounts -------------------------------------------------------------

/** What one figure contributes: its formula lines, its step 2 and its inputs. */
type FigurePart = { readonly formula: readonly Line[]; readonly step: FigureStepView; readonly inputs: readonly ProvenanceInput[] };

function byField(inputs: readonly ProvenanceInput[], name: string): ProvenanceInput {
  const found = inputs.find((input) => input.field === name);
  if (found === undefined) throw new Error(`the figure has no input ${name}`);
  return found;
}

/** What a waterfall column adds to `view` (Story 3.8): its step 2, its inputs, and whether it may read `checked`. */
type ColumnOptions = {
  readonly pooled: readonly PooledStepView[];
  readonly inputs: readonly ProvenanceInput[];
  readonly checkable: boolean;
};

function view(
  subject: ProvenanceSubject,
  formula: readonly FormulaGroup[],
  parts: readonly FigurePart[],
  amount: 'api' | 'document',
  column: ColumnOptions = { pooled: [], inputs: [], checkable: false },
): ProvenanceView {
  const inputs = [...parts.flatMap((part) => part.inputs), ...column.inputs];
  const api = inputs.filter((input) => input.source === 'api');
  const document = inputs.filter((input) => input.source === 'document');
  const quality = dataQuality({
    basis: subject.basis,
    facts: subject.facts,
    api: subject.api,
    inputs,
    amount,
    filingBrregId: subject.filingBrregId,
    checkable: column.checkable,
  });
  if (document.length > 0 && subject.facts.readAt === null) throw new Error('a document line without the document');
  const date = (id: MessageId, readAt: Date) => t(id, { aar: String(subject.filingYear), dato: formatReadDate(readAt) });
  return {
    formula,
    figures: parts.map((part) => part.step),
    pooled: column.pooled,
    filed: {
      api: filedValues(api),
      apiDate: api.length > 0 ? date('provenance.date.api', subject.readAt) : null,
      document: filedValues(document),
      documentDate: document.length > 0 && subject.facts.readAt !== null ? date('provenance.date.document', subject.facts.readAt) : null,
    },
    sources: [
      ...(api.length > 0 ? [t('provenance.source.api')] : []),
      ...(document.length > 0 ? [t('provenance.source.document')] : []),
    ],
    quality: qualityLine(quality),
  };
}

/** The driftsmargin figure and its profit formula lines, at full convergence. */
function profitPart(subject: ProvenanceSubject, figure: FigureBenchmark): { readonly part: FigurePart; readonly amount: Decimal } | null {
  if (figure.gap.kind !== 'amount') return null;
  const c = compared(figure.comparison);
  const exact = apiKeyFigureFractions(subject.api).driftsmargin;
  if (exact.kind !== 'value') throw new Error('a compared driftsmargin has its inputs');
  const inputs = figureInputs(exact.inputs, subject.api, null);
  const result = byField(inputs, 'driftsresultat');
  const revenue = byField(inputs, 'sumDriftsinntekter');
  const T = shown('percent', c.best.quartile);
  const r = shown('percent', c.subject);
  const amount = figure.gap.ore;
  const approximate = lineIsApproximate(T.value.minus(r.value).mul(krShown(revenue.ore)), wholeKroner(amount.toString()));
  const ownApproximate = lineIsApproximate(krShown(result.ore).div(krShown(revenue.ore)), r.value);
  const own = line(
    'r = ',
    field('driftsresultat'),
    ' / ',
    field('sumDriftsinntekter'),
    ` = ${kr(result.ore)} / ${operand(kr(revenue.ore))}${equals(ownApproximate)}${r.text}`,
  );
  return {
    amount,
    part: {
      formula: [
        line('(T − r) × ', field('sumDriftsinntekter')),
        line(
          `(${T.text} − ${operand(r.text)}) × ${kr(revenue.ore)}${equals(approximate)}${formatKronerExact(amount.toString())} ${t('keyFigures.perYear')}`,
        ),
      ],
      step: figureStep('fig.driftsmargin', c, 'higher_is_better', 'percent', own, true, null),
      inputs,
    },
  };
}

/** The profit uplift's drill-down at full convergence (Nøkkeltall, the hero, and Verdi's fixed part); null without an amount. */
export function profitProvenance(subject: ProvenanceSubject, figure: FigureBenchmark): ProvenanceView | null {
  const profit = profitPart(subject, figure);
  if (profit === null) return null;
  return view(subject, [{ label: null, lines: profit.part.formula }], [profit.part], 'api');
}

/**
 * Verdi at the median step (decision 1's table): (M − r) × sumDriftsinntekter
 * and its value, the profit `profitAtMedian` gives, never full × s_med.
 * `atMedianOre` is that profit, exact.
 */
export function profitAtMedianLines(subject: ProvenanceSubject, figure: FigureBenchmark, atMedianOre: Decimal): readonly Line[] {
  const c = compared(figure.comparison);
  const revenue = byField(figureInputs(apiDriftsmarginInputs(subject), subject.api, null), 'sumDriftsinntekter');
  const M = shown('percent', c.median);
  const r = shown('percent', c.subject);
  const approximate = lineIsApproximate(M.value.minus(r.value).mul(krShown(revenue.ore)), wholeKroner(atMedianOre.toString()));
  return [
    line('(M − r) × ', field('sumDriftsinntekter')),
    line(
      `(${M.text} − ${operand(r.text)}) × ${kr(revenue.ore)}${equals(approximate)}${formatKronerExact(atMedianOre.toString())} ${t('keyFigures.perYear')}`,
    ),
  ];
}

function apiDriftsmarginInputs(subject: ProvenanceSubject) {
  const exact = apiKeyFigureFractions(subject.api).driftsmargin;
  if (exact.kind !== 'value') throw new Error('a compared driftsmargin has its inputs');
  return exact.inputs;
}

const CAPITAL_LABELS: Readonly<Record<CapitalFigure, MessageId>> = { kfd: 'fig.kfd', lgd: 'fig.lgd', oml: 'fig.oml' };
const CAPITAL_UNITS: Readonly<Record<CapitalFigure, Unit>> = { kfd: 'days', lgd: 'days', oml: 'turnover' };

/** One capital figure's part: its formula lines at full convergence (when it is an amount), its step 2 and its inputs. */
function capitalPart(subject: ProvenanceSubject, key: CapitalFigure, figure: DocumentFigureBenchmark): FigurePart | null {
  if (subject.basis.kind !== 'read' || figure.direction === 'none') return null;
  if (figure.gap.kind !== 'amount' && figure.gap.kind !== 'strength') return null;
  const c = compared(figure.comparison);
  const exact = documentKeyFigureFractions(subject.basis)[key];
  if (exact.kind !== 'value') throw new Error('a compared capital figure has its inputs');
  const inputs = figureInputs(exact.inputs, subject.api, subject.basis.current);
  const unit = CAPITAL_UNITS[key];
  const T = shown(unit, c.best.quartile);
  const r = shown(unit, c.subject);
  const days = String(DAYS_PER_YEAR);
  const daysValue = new Decimal(DAYS_PER_YEAR.toString());
  const v = (name: string) => byField(inputs, name);
  const k = (name: string) => krShown(v(name).ore);
  let symbolic: Line;
  let numbers: string;
  let expression: Decimal;
  let own: Line;
  switch (key) {
    case 'kfd': {
      symbolic = line(field('kundefordringer'), ' − T × ', field('salgsinntekt'), ` / ${days}`);
      numbers = `${kr(v('kundefordringer').ore)} − ${operand(T.text)} × ${operand(kr(v('salgsinntekt').ore))} / ${days}`;
      expression = k('kundefordringer').minus(T.value.mul(k('salgsinntekt')).div(daysValue));
      const ownApproximate = lineIsApproximate(k('kundefordringer').div(k('salgsinntekt')).mul(daysValue), r.value);
      own = line(
        'r = ',
        field('kundefordringer'),
        ' / ',
        field('salgsinntekt'),
        ` × ${days} = ${kr(v('kundefordringer').ore)} / ${operand(kr(v('salgsinntekt').ore))} × ${days}${equals(ownApproximate)}${r.text}`,
      );
      break;
    }
    case 'lgd': {
      symbolic = line('T × (', field('varekostnad'), ' + ', field('annenDriftskostnad'), `) / ${days} − `, field('leverandorgjeld'));
      const costs = `(${kr(v('varekostnad').ore)} + ${operand(kr(v('annenDriftskostnad').ore))})`;
      numbers = `${T.text} × ${costs} / ${days} − ${operand(kr(v('leverandorgjeld').ore))}`;
      const costsValue = k('varekostnad').plus(k('annenDriftskostnad'));
      expression = T.value.mul(costsValue).div(daysValue).minus(k('leverandorgjeld'));
      const ownApproximate = lineIsApproximate(k('leverandorgjeld').div(costsValue).mul(daysValue), r.value);
      own = line(
        'r = ',
        field('leverandorgjeld'),
        ' / (',
        field('varekostnad'),
        ' + ',
        field('annenDriftskostnad'),
        `) × ${days} = ${kr(v('leverandorgjeld').ore)} / ${costs} × ${days}${equals(ownApproximate)}${r.text}`,
      );
      break;
    }
    case 'oml': {
      symbolic = line('(', field('sumEiendeler'), ' − ', field('bankinnskudd'), ') − ', field('sumDriftsinntekter'), ' / T');
      const base = `(${kr(v('sumEiendeler').ore)} − ${operand(kr(v('bankinnskudd').ore))})`;
      numbers = `${base} − ${operand(kr(v('sumDriftsinntekter').ore))} / ${operand(T.text)}`;
      const baseValue = k('sumEiendeler').minus(k('bankinnskudd'));
      expression = baseValue.minus(k('sumDriftsinntekter').div(T.value));
      const ownApproximate = lineIsApproximate(k('sumDriftsinntekter').div(baseValue), r.value);
      own = line(
        'r = ',
        field('sumDriftsinntekter'),
        ' / (',
        field('sumEiendeler'),
        ' − ',
        field('bankinnskudd'),
        `) = ${kr(v('sumDriftsinntekter').ore)} / ${base}${equals(ownApproximate)}${r.text}`,
      );
      break;
    }
  }
  const formula =
    figure.gap.kind === 'amount'
      ? [
          symbolic,
          line(
            `${numbers}${equals(lineIsApproximate(expression, wholeKroner(figure.gap.ore.toString())))}${formatKronerExact(figure.gap.ore.toString())} ${t('keyFigures.oneOff')}`,
          ),
        ]
      : [line(t('provenance.strengthPart', { del: t(CAPITAL_LABELS[key]) }))];
  return {
    formula,
    step: figureStep(CAPITAL_LABELS[key], c, figure.direction, unit, own, false, capitalPeersDateLine(subject, key, c)),
    inputs,
  };
}

/** One capital figure's drill-down, (9), (10) or (11) at full convergence; null without an amount. */
export function capitalProvenance(subject: ProvenanceSubject, key: CapitalFigure, figure: DocumentFigureBenchmark): ProvenanceView | null {
  if (figure.gap.kind !== 'amount') return null;
  const part = capitalPart(subject, key, figure);
  if (part === null) return null;
  return view(subject, [{ label: null, lines: part.formula }], [part], 'document');
}

/**
 * Working capital released (decision 1): (9) + (10), a strength counted as
 * 0, with both parts' drill-downs; when there is no total, each part that
 * is an amount. Null when no part is an amount.
 */
export function workingCapitalProvenance(subject: ProvenanceSubject, document: DocumentBenchmark): ProvenanceView | null {
  const { kfd, lgd } = document;
  if (kfd.gap.kind !== 'amount' && lgd.gap.kind !== 'amount') return null;
  const kfdPart = capitalPart(subject, 'kfd', kfd);
  const lgdPart = capitalPart(subject, 'lgd', lgd);
  const parts = [
    { key: 'kfd' as const, part: kfdPart },
    { key: 'lgd' as const, part: lgdPart },
  ].filter((entry): entry is { key: 'kfd' | 'lgd'; part: FigurePart } => entry.part !== null);
  const total = workingCapitalReleased(kfd.gap, lgd.gap);
  const groups: FormulaGroup[] = [];
  if (total.kind === 'amount') {
    const amountOf = (gap: typeof kfd.gap) => (gap.kind === 'amount' ? gap.ore : null);
    const terms = [amountOf(kfd.gap), amountOf(lgd.gap)];
    // A strength counts as 0.
    const shownTerms = terms.map((term) => (term === null ? kr(0n) : formatKronerExact(term.toString())));
    const sum = terms.reduce<Decimal>((acc, term) => (term === null ? acc : acc.plus(wholeKroner(term.toString()))), wholeKroner('0'));
    const approximate = lineIsApproximate(sum, wholeKroner(total.ore.toString()));
    groups.push({
      label: null,
      lines: [
        line(
          `${shownTerms[0]} + ${operand(shownTerms[1] ?? '')}${equals(approximate)}${formatKronerExact(total.ore.toString())} ${t('keyFigures.oneOff')}`,
        ),
      ],
    });
  }
  for (const { key, part } of parts) groups.push({ label: t(CAPITAL_LABELS[key]), lines: part.formula });
  return view(
    subject,
    groups,
    parts.map((entry) => entry.part),
    'document',
  );
}

const CHOICE_LABELS: Readonly<Record<CapitalChoice, MessageId>> = {
  working_capital: 'oversikt.capital.workingCapital',
  kfd: 'fig.kfd',
  lgd: 'fig.lgd',
  oml: 'fig.oml',
};

/** "Største kapitalgap" (decision 1): the candidates compared, then the chosen amount's drill-down. Null without an amount. */
export function largestCapitalProvenance(subject: ProvenanceSubject, document: DocumentBenchmark): ProvenanceView | null {
  if (subject.basis.kind !== 'read') return null;
  const choice = largestCapitalGap(document.kfd.gap, document.lgd.gap, document.oml.gap);
  if (choice.kind !== 'amount') return null;
  const chosen =
    choice.figure === 'working_capital'
      ? workingCapitalProvenance(subject, document)
      : capitalProvenance(subject, choice.figure, document[choice.figure]);
  if (chosen === null) throw new Error('the chosen capital amount has a drill-down');
  if (choice.candidates.length < 2) return chosen;
  const items = choice.candidates.map((candidate) =>
    t('verdi.part', { figur: t(CHOICE_LABELS[candidate.figure]), verdi: formatKronerExact(candidate.ore.toString()) }),
  );
  const liste = items.length === 2 ? t('list.and', { first: items[0] ?? '', last: items[1] ?? '' }) : items.join(', ');
  return { ...chosen, formula: [{ label: null, lines: [line(t('provenance.largestOf', { liste }))] }, ...chosen.formula] };
}

/** The subject's own benchmark-year facts, as the drill-down reads them. */
export function provenanceSubject(
  api: ApiInputs,
  filing: {
    readonly filingYear: number;
    readonly readAt: Date;
    readonly brregId: bigint;
    readonly documentBasis: DocumentBasis;
    readonly documentFacts: StoredDocumentFacts;
  },
  capitalPeerDates: Readonly<Record<CapitalFigure, ComparedPeerDates>>,
): ProvenanceSubject {
  return {
    api,
    basis: filing.documentBasis,
    facts: filing.documentFacts,
    filingYear: filing.filingYear,
    readAt: filing.readAt,
    filingBrregId: filing.brregId,
    capitalPeerDates,
  };
}

/** Every field name a view shows, in order, each once: what the page marks up. */
export function viewFields(provenance: ProvenanceView): string[] {
  const lines: Line[] = [
    ...provenance.formula.flatMap((group) => group.lines),
    ...provenance.figures.flatMap((figure) => figure.lines),
    ...provenance.pooled.flatMap((step) => step.lines),
    ...[...provenance.filed.api, ...provenance.filed.document].flatMap((value) => [
      line(field(value.name)),
      ...(value.rule === null ? [] : [value.rule]),
    ]),
    provenance.quality,
  ];
  return [...new Set(lines.flatMap((item) => item.flatMap((token) => (token.kind === 'field' ? [token.name] : []))))];
}

/** The table's drill-downs, by the row whose gap cell shows the amount. */
export type TableProvenance = Readonly<Partial<Record<'driftsmargin' | CapitalFigure, ProvenanceView>>>;

/** Nøkkeltall's four gap cells (decision 1): a view where the cell shows an amount. */
export function tableProvenance(subject: ProvenanceSubject, api: ApiBenchmark, document: DocumentBenchmark): TableProvenance {
  const out: Partial<Record<'driftsmargin' | CapitalFigure, ProvenanceView>> = {};
  const profit = profitProvenance(subject, api.driftsmargin);
  if (profit !== null) out.driftsmargin = profit;
  for (const key of ['kfd', 'lgd', 'oml'] as const) {
    const capital = capitalProvenance(subject, key, document[key]);
    if (capital !== null) out[key] = capital;
  }
  return out;
}

// ---- The margin waterfall (Story 3.8) ----------------------------------------
//
// One drill-down per column of "Vis tallene": the start, the four bars, the
// sum and the end (decisions 1–5). Each shows the subject's own lines in
// kroner with their names, R as `documentRevenue` reads it, Aₓ, cₓ, M and m
// with two decimals, and the column's lines of displayed numbers with "=" or
// "≈" by `lineIsApproximate`; a bar also the exact kroner line Aₓ × R − its
// own line = the bar. About P only counts, words and a date range: never a
// Σ over P, an exact Aₓ or M, or any peer's line.

/** The columns of "Vis tallene", by the id the page gives each row. */
export const WATERFALL_COLUMNS = ['start', 'vare', 'lonn', 'andre', 'residual', 'sum', 'end'] as const;
export type WaterfallColumnKey = (typeof WATERFALL_COLUMNS)[number];

/** One drill-down per column. */
export type WaterfallProvenance = Readonly<Record<WaterfallColumnKey, ProvenanceView>>;

const BAR_KEY: Readonly<Record<WaterfallBar, 'vare' | 'lonn' | 'andre' | 'residual'>> = {
  varekostnad: 'vare',
  lonnskostnad: 'lonn',
  annenDriftskostnad: 'andre',
  residual: 'residual',
};

const BAR_LABEL: Readonly<Record<WaterfallBar, MessageId>> = {
  varekostnad: 'waterfall.bar.varekostnad',
  lonnskostnad: 'waterfall.bar.lonnskostnad',
  annenDriftskostnad: 'waterfall.bar.annenDriftskostnad',
  residual: 'waterfall.bar.residual',
};

const OUTSIDE_COPY: Readonly<Record<OutsideReason, MessageId>> = {
  not_in_dataset: 'waterfall.prov.reason.notInDataset',
  document_missing: 'waterfall.prov.reason.documentMissing',
  not_read_in_v1: 'waterfall.prov.reason.notReadInV1',
  not_read_safely: 'waterfall.prov.reason.notReadSafely',
  failed_reconciliation: 'waterfall.prov.reason.failed',
  cost_lines_short_of_total: 'waterfall.prov.reason.shortOfTotal',
  component_missing: 'waterfall.prov.reason.componentMissing',
  revenue_not_positive: 'waterfall.prov.reason.revenueNotPositive',
  other_year: 'waterfall.prov.reason.otherYear',
};

/** A share as the drill-down writes it, two decimals, and the value it shows. */
function fine(value: Decimal): { readonly text: string; readonly value: Decimal } {
  return { text: formatPercentFine(value.toString()), value: shownPercentFine(value.toString()) };
}

/** Whole kroner, signed ("+15 241 935 kr") or as they are ("−14 274 194 kr"). */
const signedKroner = (kroner: bigint): string => formatSignedKroner((kroner * 100n).toString());
const wholeKr = (kroner: bigint): string => formatKroner((kroner * 100n).toString());
const exactOre = (value: Fraction): string => toDecimal(value).toString();

/**
 * Samlet's read date (decision 5): "Regnskapsår {aar} · årsregnskapene
 * hentet {fra}–{til}", or one date when the range is one calendar date.
 * Null when P has no dates.
 */
export function samletDateLine(filingYear: number, readDates: WaterfallFacts['readDates']): string | null {
  if (readDates === null) return null;
  const fra = formatReadDate(readDates.from);
  const til = formatReadDate(readDates.to);
  const aar = String(filingYear);
  return fra === til ? t('waterfall.prov.dateOne', { aar, dato: fra }) : t('waterfall.prov.date', { aar, fra, til });
}

/** "{n} av {gruppe} sammenlignbare er med. Ikke med: …", one item per reason with a count; null when no one is outside P. */
export function outsideLine(n: number, facts: WaterfallFacts): string | null {
  const outside = OUTSIDE_REASONS.filter((reason) => facts.outside[reason] > 0);
  const total = OUTSIDE_REASONS.reduce((sum, reason) => sum + facts.outside[reason], 0);
  if (n + total !== facts.groupSize) throw new Error('P and the peers outside it are not the group');
  if (outside.length === 0) return null;
  const liste = joinList(outside.map((reason) => t(OUTSIDE_COPY[reason], { k: formatCount(facts.outside[reason]) })));
  return t('waterfall.prov.outside', { n: formatCount(n), gruppe: formatCount(facts.groupSize), liste });
}

/**
 * Where the largest remainder moved bar `index` off its own rounding: "Vist
 * som {vist}, ikke {egen}: …"; null where the bar is its own rounding.
 */
export function roundingNote(display: WaterfallDisplay, index: number): string | null {
  const shownBar = display.barKroner[index];
  const own = display.ownKroner[index];
  if (shownBar === undefined || own === undefined) throw new RangeError(`no bar ${index}`);
  if (shownBar === own) return null;
  return t('waterfall.prov.rounded', { vist: wholeKr(shownBar), egen: wholeKr(own), total: wholeKr(display.totalKroner) });
}

/**
 * The waterfall's drill-downs (Story 3.8), one per column; null when there
 * is no waterfall. `facts` are the group's size, the peers outside P by
 * reason and P's read dates (src/analysis/shown-group.ts).
 */
export function waterfallProvenance(subject: ProvenanceSubject, waterfall: MarginWaterfall, facts: WaterfallFacts): WaterfallProvenance | null {
  if (waterfall.kind !== 'decomposition') return null;
  if (subject.basis.kind !== 'read') throw new Error('a waterfall without the read document of its subject');
  const current = subject.basis.current;
  const own = waterfall.subject;
  const input = (name: DocumentField, ore: bigint): ProvenanceInput => {
    const found = documentInput(current, name);
    if (found === null) throw new Error(`the subject of the waterfall has no ${name}`);
    // The value shown is the one the waterfall was computed from.
    if (found.ore !== ore) throw new Error(`${name} is not the one the waterfall read`);
    return found;
  };
  const R = input('sumDriftsinntekter', own.revenue);
  const result = input('driftsresultat', own.driftsresultat);
  const lines = {
    varekostnad: input('varekostnad', own.varekostnad),
    lonnskostnad: input('lonnskostnad', own.lonnskostnad),
    annenDriftskostnad: input('annenDriftskostnad', own.annenDriftskostnad),
  };
  const { display } = waterfall;
  const Rtext = kr(R.ore);
  const Rk = krShown(R.ore);
  const M = fine(waterfall.aggregateMargin);
  const m = fine(waterfall.subjectMargin);
  const notes = [
    t('waterfall.prov.pooled', { n: formatCount(waterfall.n), aar: String(subject.filingYear) }),
    outsideLine(waterfall.n, facts),
    samletDateLine(subject.filingYear, facts.readDates),
  ].filter((note): note is string => note !== null);
  const rLine = line('R = ', field('sumDriftsinntekter'), ` = ${Rtext}`);
  const mLine = line(
    'm = ',
    field('driftsresultat'),
    ` / R = ${kr(result.ore)} / ${operand(Rtext)}${equals(lineIsApproximate(krShown(result.ore).div(Rk), m.value))}${m.text}`,
  );
  const MLine = line(`M = ${M.text}`);
  const column = (
    label: MessageId,
    formula: readonly Line[],
    stepLines: readonly Line[],
    stepNotes: readonly string[],
    inputs: readonly ProvenanceInput[],
    checkable: boolean,
  ): ProvenanceView =>
    view(subject, [{ label: null, lines: formula }], [], 'document', {
      pooled: [{ label: t(label), lines: stepLines, notes: stepNotes }],
      inputs,
      checkable,
    });

  const shares = waterfall.steps.map((step) => fine(step.all));
  const bars = waterfall.steps.map((step, i) => {
    const A = fine(step.all);
    const c = fine(step.own);
    const ownKroner = display.ownKroner[i];
    if (ownKroner === undefined) throw new RangeError(`no bar ${i}`);
    const ownShown = new Decimal(ownKroner.toString());
    const lineOre = own[step.bar];
    const pooled = pooledOnRevenue(step.pooledShare, R.ore).ore;
    const first = line(
      `(${A.text} − ${operand(c.text)}) × ${Rtext}${equals(lineIsApproximate(A.value.minus(c.value).mul(Rk), ownShown))}${signedKroner(ownKroner)}`,
    );
    const ownToken: Token | string = step.bar === 'residual' ? 'c × R' : field(step.bar);
    const exactLine = lineIsApproximate(wholeKroner(exactOre(pooled)).minus(krShown(lineOre)), ownShown);
    const second = line(
      'A × R − ',
      ownToken,
      ` = ${formatKronerExact(exactOre(pooled))} − ${operand(kr(lineOre))}${equals(exactLine)}${signedKroner(ownKroner)}`,
    );
    const note = roundingNote(display, i);
    const formula = [line('(A − c) × R'), first, second, ...(note === null ? [] : [line(note)])];
    let stepLines: Line[];
    let inputs: ProvenanceInput[];
    if (step.bar === 'residual') {
      const [Av, Al, Aa] = [shares[0], shares[1], shares[2]];
      if (Av === undefined || Al === undefined || Aa === undefined) throw new Error('the four bars');
      const one = fine(new Decimal(1));
      const residualShare = Rk.minus(krShown(result.ore))
        .minus(krShown(own.varekostnad))
        .minus(krShown(own.lonnskostnad))
        .minus(krShown(own.annenDriftskostnad))
        .div(Rk);
      const numbers = [result.ore, own.varekostnad, own.lonnskostnad, own.annenDriftskostnad].map((ore) => ` − ${operand(kr(ore))}`).join('');
      stepLines = [
        rLine,
        line(
          'c = (R − ',
          field('driftsresultat'),
          ' − ',
          field('varekostnad'),
          ' − ',
          field('lonnskostnad'),
          ' − ',
          field('annenDriftskostnad'),
          `) / R = (${Rtext}${numbers}) / ${operand(Rtext)}${equals(lineIsApproximate(residualShare, c.value))}${c.text}`,
        ),
        MLine,
        line(
          `A = 1 − M − ΣA = ${one.text} − ${operand(M.text)} − (${Av.text} + ${operand(Al.text)} + ${operand(Aa.text)})${equals(
            lineIsApproximate(one.value.minus(M.value).minus(Av.value.plus(Al.value).plus(Aa.value)), A.value),
          )}${A.text}`,
        ),
      ];
      inputs = [R, result, lines.varekostnad, lines.lonnskostnad, lines.annenDriftskostnad];
    } else {
      stepLines = [
        rLine,
        line(
          'c = ',
          field(step.bar),
          ` / R = ${kr(lineOre)} / ${operand(Rtext)}${equals(lineIsApproximate(krShown(lineOre).div(Rk), c.value))}${c.text}`,
        ),
        line(`A = ${A.text}`),
      ];
      inputs = [R, lines[step.bar]];
    }
    // A bar reads a cost line no check covers: never `checked` (decision 4).
    return { key: BAR_KEY[step.bar], view: column(BAR_LABEL[step.bar], formula, stepLines, notes, inputs, false) };
  });

  const pooledStart = pooledOnRevenue(waterfall.pooledMargin, R.ore).ore;
  const startApproximate = lineIsApproximate(M.value.mul(Rk), wholeKroner(exactOre(pooledStart)));
  const start = column(
    'waterfall.start',
    [
      line('M × R'),
      line(`${M.text} × ${Rtext}${equals(startApproximate)}${formatKronerExact(exactOre(pooledStart))}`),
      line(
        t('waterfall.prov.startShown', {
          slutt: wholeKr(display.endKroner),
          sum: signedKroner(display.totalKroner),
          start: wholeKr(display.startKroner),
        }),
      ),
    ],
    [rLine, MLine],
    notes,
    // The start is shown as end − sum, so it reads driftsresultat too.
    [R, result],
    true,
  );
  const totalShown = new Decimal(display.totalKroner.toString());
  const shownSum = display.barKroner.reduce((total, bar) => total + bar, 0n);
  const barTerms = display.barKroner.map((bar, i) => (i === 0 ? wholeKr(bar) : operand(wholeKr(bar)))).join(' + ');
  const sum = column(
    'waterfall.table.sum',
    [
      line('(m − M) × R'),
      line(
        `(${m.text} − ${operand(M.text)}) × ${Rtext}${equals(lineIsApproximate(m.value.minus(M.value).mul(Rk), totalShown))}${signedKroner(
          display.totalKroner,
        )}`,
      ),
      line(`${barTerms}${equals(lineIsApproximate(new Decimal(shownSum.toString()), totalShown))}${signedKroner(display.totalKroner)}`),
      line(t('waterfall.prov.sumNotGap')),
    ],
    [rLine, mLine, MLine],
    notes,
    [R, result],
    true,
  );
  const end = column('fig.driftsmargin', [line(field('driftsresultat'), ` = ${kr(result.ore)}`)], [rLine, mLine], [], [R, result], true);
  const byBar = Object.fromEntries(bars.map((bar) => [bar.key, bar.view])) as Record<'vare' | 'lonn' | 'andre' | 'residual', ProvenanceView>;
  return { start, ...byBar, sum, end };
}
