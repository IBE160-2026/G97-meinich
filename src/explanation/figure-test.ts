// The figure test (Story 4.2; FR-53, AD-7, AD-8, AD-13): a stored
// explanation, filled with its slots, may show only numbers the engine
// computed, each exactly at its slot's place, for its company, year and
// dataset. It takes a stored row and the current `ExplanationAnalysis` (or
// null when the company has none) and returns pass or exactly one reason:
// the first check that fails, in the fixed order of `FIGURE_TEST_REASONS`.
// Nothing is skipped: a row it cannot read fails (decision 5), and a
// malformed template gives a reason, never an exception. It takes no
// argument that changes which checks run: parseTemplate's checks come last
// (template_refused), after the figure test's own reading of every number,
// so the number checks never rest on parseTemplate's digit check (Spec
// Change Log, 2026-11-27).
//
// Decision 12 (Meinich, 2026-11-27): a slot's text is compared with its
// value at a precision written here by hand, per field and unit, rounded
// half away from zero. The precision is never read from the text and never
// computed with src/engine/format.ts; test/explanation/format-coverage
// .test.ts "the precision table matches format.ts" holds the two together.
//
// Pure: no model, no database. pnpm explain runs it after parseTemplate, and
// the seed loader runs it against the loaded dataset.
import {
  COUNT_SLOT,
  MISSING_DOCUMENT_SLOT,
  YEAR_SLOT,
  type ExplanationAnalysis,
  type Slot,
} from '../analysis/explanation-payload.ts';
import { KEY_FIGURE_ROWS } from '../analysis/key-figure-rows.ts';
import { Decimal, roundHalfAwayFromZero } from '../engine/decimal.ts';
import { fromWire } from '../engine/wire.ts';
import { readNumbers, type NumberUnit } from './number-parser.ts';
import { numberWordsIn } from './number-words.ts';
import { parseTemplate, templateParts } from './template.ts';

/**
 * What a slot's number is, for its precision:
 * - `percent`, `days`, `turnover`, `kroner`: a figure's own value, median
 *   and beste fjerdedel in its unit (`KEY_FIGURE_ROWS[key].unit`); `kroner`
 *   is also every `gap`;
 * - `placement`: `plassering`;
 * - `integer`: `aar` and `antall`.
 */
export type SlotNumberKind = 'percent' | 'days' | 'turnover' | 'kroner' | 'placement' | 'integer';

export type SlotPrecision = {
  /** The stored value times `scale` is the number as written. */
  readonly scale: string;
  /** Decimal places of the written number. */
  readonly places: number;
  /** The unit written after the number; null for none. */
  readonly unit: NumberUnit | null;
};

/** Decision 12's table. */
export const SLOT_PRECISION: Readonly<Record<SlotNumberKind, SlotPrecision>> = {
  // A fraction (0.134), written as percent to one decimal: «13,4 %».
  percent: { scale: '100', places: 1, unit: '%' },
  // Days, whole: «48 dager».
  days: { scale: '1', places: 0, unit: 'dager' },
  // A turnover ratio, two decimals, no unit: «2,85».
  turnover: { scale: '1', places: 2, unit: null },
  // Øre, written as whole kroner: «1 170 000 kr».
  kroner: { scale: '0.01', places: 0, unit: 'kr' },
  // Plassering, percent 0–100, whole: «61 %».
  placement: { scale: '1', places: 0, unit: '%' },
  // A year or a count, an integer: «2025», «23 sammenlignbare».
  integer: { scale: '1', places: 0, unit: null },
};

/** The number a slot of `kind` with exact `value` shows: scaled, then rounded once, half away from zero. */
export function shownSlotNumber(kind: SlotNumberKind, value: Decimal): Decimal {
  const precision = SLOT_PRECISION[kind];
  return roundHalfAwayFromZero(value.mul(new Decimal(precision.scale)), precision.places);
}

/** Every reason a row fails, in the order the checks run: the first that fails is the reason (Boundaries). */
export const FIGURE_TEST_REASONS = [
  'not_explained',
  'no_analysis',
  'dataset_mismatch',
  'digest_mismatch',
  'filing_year_mismatch',
  'slot_not_in_analysis',
  'slot_ids_mismatch',
  'slot_value_mismatch',
  'unreadable_number',
  'number_outside_slot',
  'number_across_slot',
  'number_word',
  'direction_outside_slot',
  'template_refused',
] as const;
export type FigureTestReason = (typeof FIGURE_TEST_REASONS)[number];

export type FigureTestResult = { readonly kind: 'pass' } | { readonly kind: 'fail'; readonly reason: FigureTestReason };

/** The columns of a stored `register.explanation` row the figure test reads. */
export type StoredTemplate = {
  readonly status: 'explained' | 'failed';
  readonly template: string | null;
  readonly slot_ids: readonly string[] | null;
  readonly filing_year: number;
  readonly analysis_digest: string;
  readonly dataset: 'demo' | 'full';
};

/** What a slot holds: a number of one kind, a word (no number), or unknown (an id the test cannot place). */
function slotKind(id: string): SlotNumberKind | 'word' | null {
  if (id === YEAR_SLOT || id === COUNT_SLOT) return 'integer';
  const parts = id.split('.');
  if (parts.length !== 2) return null;
  const [figure = '', field = ''] = parts;
  switch (field) {
    case 'retning':
    case 'rang':
      return 'word';
    case 'plassering':
      return 'placement';
    case 'gap':
      return 'kroner';
    case 'egen':
    case 'median':
    case 'beste':
      return Object.hasOwn(KEY_FIGURE_ROWS, figure) ? KEY_FIGURE_ROWS[figure as keyof typeof KEY_FIGURE_ROWS].unit : null;
    default:
      return null;
  }
}

/** Whether a slot's text reads as its value: one number, in its unit, equal to the value at decision 12's precision; a word slot holds none. */
function slotReadsAsValue(slot: Slot): boolean {
  const kind = slotKind(slot.id);
  if (kind === null) return false;
  const tokens = readNumbers(slot.text);
  if (kind === 'word') return slot.value === null && tokens.length === 0;
  const [token] = tokens;
  if (slot.value === null || tokens.length !== 1 || token === undefined || token.kind !== 'number') return false;
  if (token.unit !== SLOT_PRECISION[kind].unit) return false;
  return token.value.eq(shownSlotNumber(kind, fromWire(slot.value)));
}

const sameList = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((item, at) => item === b[at]);

type Span = { readonly start: number; readonly end: number };

// «over medianen», «under medianen», «lik medianen»: the direction slot's own phrases (decision 3).
const DIRECTION_PHRASE = /(?<![\p{L}\p{N}])(?:over|under|lik)\s+medianen(?![\p{L}\p{N}])/iu;

/**
 * The figure test: pass, or the first reason in `FIGURE_TEST_REASONS` order.
 * `analysis` is the company's current default analysis, or null when it has
 * none (not in the dataset, no filing, an empty group); `dataset` is the
 * loaded dataset's tag.
 */
export function figureTest(
  row: StoredTemplate,
  analysis: ExplanationAnalysis | null,
  dataset: 'demo' | 'full',
): FigureTestResult {
  const fail = (reason: FigureTestReason): FigureTestResult => ({ kind: 'fail', reason });
  const template = row.template;
  if (row.status !== 'explained' || template === null || template.trim() === '') return fail('not_explained');
  if (analysis === null) return fail('no_analysis');
  if (row.dataset !== dataset) return fail('dataset_mismatch');
  if (row.analysis_digest !== analysis.digest) return fail('digest_mismatch');
  const year = analysis.slots.find((slot) => slot.id === YEAR_SLOT);
  if (row.filing_year !== analysis.filingYear || year?.value == null || !fromWire(year.value).eq(row.filing_year)) {
    return fail('filing_year_mismatch');
  }

  const byId = new Map(analysis.slots.map((slot) => [slot.id, slot]));
  const parts = templateParts(template);
  const references: string[] = [];
  for (const part of parts) if (part.kind === 'slot' && !references.includes(part.id)) references.push(part.id);
  // The note's former slot is never in the analysis (Story 5.5a, decision 1): the card places the note, so a text
  // that writes it would show it twice. Refused whatever the analysis holds.
  const ids = [...references, ...(row.slot_ids ?? [])];
  if (ids.some((id) => id === MISSING_DOCUMENT_SLOT || !byId.has(id))) return fail('slot_not_in_analysis');
  if (row.slot_ids === null || !sameList(row.slot_ids, references)) return fail('slot_ids_mismatch');

  const used = references.map((id) => byId.get(id)).filter((slot): slot is Slot => slot !== undefined);
  if (used.length !== references.length || !used.every(slotReadsAsValue)) return fail('slot_value_mismatch');

  // The filled text, each slot's span in it, and the spans its own numbers take there.
  let filled = '';
  const slotSpans: Span[] = [];
  const numberSpans: Span[] = [];
  const outside: string[] = [];
  for (const part of parts) {
    if (part.kind === 'text') {
      outside.push(part.text);
      filled += part.text;
      continue;
    }
    const text = byId.get(part.id)?.text ?? '';
    const start = filled.length;
    for (const token of readNumbers(text)) numberSpans.push({ start: start + token.start, end: start + token.end });
    slotSpans.push({ start, end: start + text.length });
    filled += text;
  }
  const tokens = readNumbers(filled);
  if (tokens.some((token) => token.kind === 'unreadable')) return fail('unreadable_number');
  const overlaps = (token: Span, span: Span) => token.start < span.end && span.start < token.end;
  if (tokens.some((token) => !slotSpans.some((span) => overlaps(token, span)))) return fail('number_outside_slot');
  if (tokens.some((token) => !numberSpans.some((span) => span.start === token.start && span.end === token.end))) {
    return fail('number_across_slot');
  }

  // Words and phrases the model wrote, read outside every slot, in NFC, so «åtte» written with a
  // combining ring is «åtte» (review R10).
  const written = outside.map((text) => text.normalize('NFC'));
  if (written.some((text) => numberWordsIn(text).length > 0)) return fail('number_word');
  if (written.some((text) => DIRECTION_PHRASE.test(text))) return fail('direction_outside_slot');
  // Last: parseTemplate's own checks (a brace left over, the placement rule, repeated slot words, a digit outside a slot).
  if (parseTemplate(template, analysis.slots).kind === 'refused') return fail('template_refused');
  return { kind: 'pass' };
}
