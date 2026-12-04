// The phrase test (Story 4.3a; FR-54, AD-7, AD-16): a template the figure
// test passed may still advise, name the wrong key figure before a slot,
// contradict its direction slot, claim what the payload does not say or
// comment on itself. `phraseTest` takes a stored row and the company's
// current `ExplanationAnalysis` and returns pass or exactly one reason: the
// first check that fails, in the fixed order of `PHRASE_TEST_REASONS`.
//
// - Only the model's words are read, never a slot's text: each slot
//   reference stands as a mark no phrase can match or cross.
// - Matching is without case, in NFC, on word boundaries; a space in a
//   phrase matches any whitespace (src/explanation/phrases.ts says how an
//   entry reads).
// - It holds no phrase: every phrase is in phrases.ts, and every string
//   literal here is an import path or holds no letter
//   (test/explanation/phrase-file.test.ts).
// - It takes no argument that changes which checks run, and never throws: a
//   template it cannot read gives a reason.
//
// Pure: no model, no database. pnpm explain runs it after figureTest, and
// the seed loader runs it against the loaded dataset.
import { COUNT_SLOT, type ExplanationAnalysis, type PayloadItem } from '../analysis/explanation-payload.ts';
import type { StoredTemplate } from './figure-test.ts';
import {
  ABSENCE_OBJECTS,
  ABSENCE_WINDOW,
  ABSENCE_WORDS,
  AVERAGE_ALONE,
  AVERAGE_WORDS,
  BEST_FIELD,
  BOUNDARY_COMPARISONS,
  BOUNDARY_WORDS,
  CAUSAL_PHRASES,
  IMMEDIATE_WORDS,
  RANK_COMPANY_WORDS,
  RANK_FIELD,
  WORKING_CAPITAL,
  WORKING_CAPITAL_PARTS,
  CLAUSE_WORDS,
  COMMA_VALUE_FIELDS,
  DIRECTION_BEFORE_AVERAGE,
  DIRECTION_FIELD,
  DIRECTION_WORDS_BEFORE_SLOT,
  ENGLISH_WORDS,
  FIGURE_NAMES,
  GAP_FIELD,
  IMPERATIVES,
  KIND,
  LATER_PLACEMENT_COUNT,
  LITERAL_BETTER,
  META_TEXT,
  NOTE_PARAPHRASES,
  ON_THE_BOUNDARY,
  OTHER_YEARS,
  PHRASE_PASS,
  PLACEMENT_COUNT_WORD,
  PLACEMENT_FIELD,
  PLACEMENT_VERBS,
  RANK_WORDS,
  REASON,
  RECOMMENDING,
  SENTENCE_START_IMPERATIVES,
  SUM_PHRASES,
  VALUE_AFTER_DIRECTION,
  VALUE_FIELDS,
  type NamedFigure,
  type PhraseTestReason,
  type PhraseTestResult,
} from './phrases.ts';
import { templateParts, type TemplatePart } from './template.ts';

export { PHRASE_TEST_REASONS, type PhraseTestReason, type PhraseTestResult } from './phrases.ts';

// Regex pieces, taken from regex literals so this file holds no letter in a string.
const FLAGS = /(?:)/giu.flags;
// For a pattern that is tested, not searched: no global flag, so no lastIndex.
const TEST_FLAGS = /(?:)/iu.flags;
const NOT_WORD_BEFORE = /(?<![\p{L}\p{N}])/u.source;
const NOT_WORD_AFTER = /(?![\p{L}\p{N}])/u.source;
const WHITESPACE = /\s+/u.source;
const LETTERS = /\p{L}*/u.source;
const ELLIPSIS = /…$/u;
const SPACES = / +/gu;
const SPECIAL = /[.*+?^${}()|[\]\\]/gu;
// A sentence starts at the text's start or after «.», «!», «?», or (decision 3) «:», with any opening marks.
const SENTENCE_START = /(?:^|[.!?:])[\s«"“(]*/u.source;
// A clause ends at these marks (decision 5).
const CLAUSE_MARK = /[.!?,;:()]/u;
// A sentence ends at these.
const SENTENCE_END = /[.!?]/u;
// What a slot reference stands as in the model's words: no letter and no sentence end, a mark no phrase matches or crosses.
const SLOT_MARK = ' # ';
// A word, for the misspelling check: letters and inner hyphens («ebitda-marginen»).
const NOT_WORD_LETTERS = /[^\p{L}-]+/u;
const EDGE_HYPHENS = /^-+|-+$/gu;
const ANY_WHITESPACE = /\s+/gu;
const EMPTY = '';
const SPACE = ' ';
const TILDE = '~';
const DOT = '.';

const WORD_CHARACTER = /[\p{L}\p{N}]/u;

/**
 * A phrase as a regex source: specials escaped, a space as any whitespace,
 * a final «…» as any letters, and no letter or digit right before or after
 * it where it begins or ends with one («, så» begins with a comma, so «år,
 * så» matches).
 */
function phraseSource(phrase: string): string {
  const prefix = ELLIPSIS.test(phrase);
  const body = (prefix ? phrase.replace(ELLIPSIS, EMPTY) : phrase).normalize().toLowerCase();
  const escaped = body.replace(SPECIAL, '\\$&').replace(SPACES, WHITESPACE);
  const start = WORD_CHARACTER.test(body.at(0) ?? EMPTY) ? NOT_WORD_BEFORE : EMPTY;
  const end = prefix || WORD_CHARACTER.test(body.at(-1) ?? EMPTY) ? NOT_WORD_AFTER : EMPTY;
  return start + escaped + (prefix ? LETTERS : EMPTY) + end;
}

const alternatives = (phrases: readonly string[]) =>
  [...phrases]
    .sort((a, b) => b.length - a.length)
    .map(phraseSource)
    .join('|');

/** A whole-word matcher for any of `phrases`, longest first. */
function wholeWords(phrases: readonly string[]): RegExp {
  return new RegExp('(?:' + alternatives(phrases) + ')', FLAGS);
}

const matchesOf = (pattern: RegExp, text: string): string[] => [...text.matchAll(pattern)].map((match) => match[0]);

const RECOMMENDING_PATTERN = wholeWords([...RECOMMENDING, ...IMPERATIVES]);
const SENTENCE_START_PATTERN = new RegExp(SENTENCE_START + '(?:' + alternatives(SENTENCE_START_IMPERATIVES) + ')', FLAGS);
const DIRECTION_PHRASE_PATTERN = wholeWords(
  DIRECTION_BEFORE_AVERAGE.flatMap((direction) => AVERAGE_WORDS.map((average) => direction + ' ' + average)),
);
const AVERAGE_ALONE_PATTERN = wholeWords(AVERAGE_ALONE);
const BOUNDARY_COMPARISON_PATTERN = wholeWords(BOUNDARY_COMPARISONS);
const RANK_COMPANY_PATTERN = wholeWords(RANK_COMPANY_WORDS);
const IMMEDIATE_PATTERN = wholeWords(IMMEDIATE_WORDS);
const BOUNDARY_WORD_PATTERN = wholeWords(BOUNDARY_WORDS);

/** The comparison words of every sentence of `text` that names the boundary (compares_with_boundary). */
function boundaryComparisons(text: string): string[] {
  return text
    .split(SENTENCE_END)
    .filter((sentence) => matchesOf(BOUNDARY_WORD_PATTERN, sentence).length > 0)
    .flatMap((sentence) => matchesOf(BOUNDARY_COMPARISON_PATTERN, sentence));
}
const RANK_PATTERN = wholeWords(RANK_WORDS);
const ON_THE_BOUNDARY_PATTERN = wholeWords(ON_THE_BOUNDARY);
// The whole text between a direction slot and the next slot: «med», with or without a comma before it (value_after_direction).
const VALUE_AFTER_DIRECTION_PATTERN = new RegExp(
  '^' + /\s*,?\s*/u.source + '(?:' + alternatives(VALUE_AFTER_DIRECTION) + ')' + /\s*$/u.source,
  TEST_FLAGS,
);

/**
 * Whether a direction slot is followed by «med» and directly a value slot
 * (Story 5.5b, decision 1): «ligger {{x.retning}} med {{x.egen}}» reads as
 * the distance from the median, not as the own value.
 */
function valueAfterDirection(parts: readonly TemplatePart[]): boolean {
  return parts.some((part, at) => {
    if (part.kind !== KIND.slot || fieldOfSlot(part.id) !== DIRECTION_FIELD) return false;
    const between = parts[at + 1];
    const next = parts[at + 2];
    return (
      between !== undefined &&
      between.kind === KIND.text &&
      next !== undefined &&
      next.kind === KIND.slot &&
      (VALUE_FIELDS as readonly string[]).includes(fieldOfSlot(next.id)) &&
      VALUE_AFTER_DIRECTION_PATTERN.test(between.text.normalize())
    );
  });
}
// The model's words around a value slot between two commas: a letter and a comma before it, a comma after it.
const COMMA_AFTER_WORDS = /\p{L}\s*,\s*$/u;
const COMMA_FIRST = /^\s*,/u;

/**
 * Whether an `egen` or `beste` slot stands between two commas right after a name or a phrase (Story 5.5b, Meinich's
 * reading of 2026-12-04): «Totalkapitalrentabiliteten, {{x.egen}}, er …» and «… fjerdedel, {{x.beste}}, ville …».
 */
function valueBetweenCommas(parts: readonly TemplatePart[]): boolean {
  return parts.some((part, at) => {
    if (part.kind !== KIND.slot || !(COMMA_VALUE_FIELDS as readonly string[]).includes(fieldOfSlot(part.id))) return false;
    const before = parts[at - 1];
    const after = parts[at + 1];
    return (
      before !== undefined &&
      before.kind === KIND.text &&
      COMMA_AFTER_WORDS.test(before.text.normalize()) &&
      after !== undefined &&
      after.kind === KIND.text &&
      COMMA_FIRST.test(after.text)
    );
  });
}

// The whole text between the first placement slot and the {{antall}} slot; the start of the text after a later one.
const FIRST_PLACEMENT_COUNT = new RegExp('^' + WHITESPACE + phraseSource(PLACEMENT_COUNT_WORD) + WHITESPACE + '$', TEST_FLAGS);
const LATER_PLACEMENT_COUNT_PATTERN = new RegExp('^' + WHITESPACE + phraseSource(LATER_PLACEMENT_COUNT), TEST_FLAGS);

/**
 * Whether a placement slot does not say what it is among (Story 5.5b, Meinich's reading of 2026-12-04): the text's
 * first placement slot is followed by «av» and the {{antall}} slot, every later one by «av de sammenlignbare
 * selskapene» (`{{antall}}` is written once; slot_used_twice).
 */
function placementWithoutCount(parts: readonly TemplatePart[]): boolean {
  const placements = parts.flatMap((part, at) => (part.kind === KIND.slot && fieldOfSlot(part.id) === PLACEMENT_FIELD ? [at] : []));
  return placements.some((at, nth) => {
    const between = parts[at + 1];
    if (between === undefined || between.kind !== KIND.text) return true;
    const text = between.text.normalize();
    if (nth > 0) return !LATER_PLACEMENT_COUNT_PATTERN.test(text);
    const next = parts[at + 2];
    return !(FIRST_PLACEMENT_COUNT.test(text) && next !== undefined && next.kind === KIND.slot && next.id === COUNT_SLOT);
  });
}

// An absence word, then within the window and the same clause a word an absence object begins.
const ABSENCE_PATTERN = new RegExp(
  '(?:' + alternatives(ABSENCE_WORDS) + ')' + /[^.,;:!?]/u.source + '{0,' + String(ABSENCE_WINDOW) + '}?' + '(?:' + alternatives(ABSENCE_OBJECTS) + ')',
  FLAGS,
);
const CAUSAL_PATTERN = wholeWords(CAUSAL_PHRASES);
const SUM_PATTERN = wholeWords(SUM_PHRASES);
const OTHER_YEARS_PATTERN = wholeWords(OTHER_YEARS);
const NOTE_PATTERN = wholeWords(NOTE_PARAPHRASES);
const META_PATTERN = wholeWords(META_TEXT);
const ENGLISH_PATTERN = wholeWords(ENGLISH_WORDS);
const LITERAL_BETTER_PATTERN = wholeWords(LITERAL_BETTER);
const DIRECTION_WORD_PATTERN = wholeWords(DIRECTION_WORDS_BEFORE_SLOT);
const PLACEMENT_VERB_PATTERN = wholeWords(PLACEMENT_VERBS);
const CLAUSE_WORD_PATTERN = wholeWords(CLAUSE_WORDS);

// Names: every form of every figure, longest first, so «totalkapitalens omløpshastighet» is tkOml's, never oml's.
const FORMS: readonly (readonly [NamedFigure, string])[] = (Object.keys(FIGURE_NAMES) as NamedFigure[]).flatMap((figure) =>
  FIGURE_NAMES[figure].map((form) => [figure, form.normalize().toLowerCase()] as const),
);
const FIGURE_OF_FORM: ReadonlyMap<string, NamedFigure> = new Map(FORMS.map(([figure, form]) => [form, figure]));
const NAME_PATTERN = wholeWords(FORMS.map(([, form]) => form));
const ONE_WORD_FORMS: readonly string[] = [...new Set(FORMS.map(([, form]) => form).filter((form) => !form.includes(SPACE)))];

// An aside right after a name: no letter or digit, then a comma, no clause mark and a closing comma, or a
// parenthesis (Meinich, 2026-11-29, after sample run 252: «Arbeidskapitalen (kundefordringsdager og …)»).
const ASIDE = /^[^\p{L}\p{N},(]*(?:,[^,.;:!?()]*,|\([^()]*\))/u;

/**
 * The governing name of a slot of `figure` from the model's words before it:
 * the last name, except that a working-capital part's name inside an aside
 * right after the total's name, before an `arbeidskapital` slot, is the
 * total's («Arbeidskapitalen, målt i kundefordrings- og
 * leverandørgjeldsdager, gir {{arbeidskapital.gap}}»). Null when no name
 * stands before it.
 */
function lastName(before: string, figure: NamedFigure): NamedFigure | undefined | null {
  const text = before.normalize();
  const names = [...text.matchAll(NAME_PATTERN)];
  const last = names.at(-1);
  if (last === undefined) return null;
  const named = figureOfName(last[0]);
  if (figure !== WORKING_CAPITAL || named === undefined || !WORKING_CAPITAL_PARTS.includes(named)) return named;
  const total = names.filter((match) => figureOfName(match[0]) === WORKING_CAPITAL).at(-1);
  if (total === undefined) return named;
  const end = total.index + total[0].length;
  const aside = ASIDE.exec(text.slice(end));
  return aside !== null && last.index >= end && last.index + last[0].length <= end + aside[0].length ? WORKING_CAPITAL : named;
}

/** The figure a matched name belongs to (whitespace read as one space). */
function figureOfName(name: string): NamedFigure | undefined {
  return FIGURE_OF_FORM.get(name.toLowerCase().replace(ANY_WHITESPACE, SPACE));
}

/** Levenshtein distance. */
function editDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, at) => at);
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const substitution = (previous[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1);
      current.push(Math.min((previous[j] ?? 0) + 1, (current[j - 1] ?? 0) + 1, substitution));
    }
    previous = current;
  }
  return previous[b.length] ?? 0;
}

/**
 * A misspelled name (decision 4): a word of eight letters or more, no
 * listed form, within edit distance 1 of a one-word form, or 2 from twelve
 * letters. Each hit is the word and the form it is near.
 */
function misspelledNames(text: string): string[] {
  const hits: string[] = [];
  for (const raw of text.toLowerCase().split(NOT_WORD_LETTERS)) {
    const word = raw.replace(EDGE_HYPHENS, EMPTY);
    if (word.length < 8 || ONE_WORD_FORMS.includes(word)) continue;
    const most = word.length >= 12 ? 2 : 1;
    const near = ONE_WORD_FORMS.find((form) => Math.abs(form.length - word.length) <= most && editDistance(word, form) <= most);
    if (near !== undefined) hits.push(word + TILDE + near);
  }
  return hits;
}

/**
 * The matchers that read plain text, by reason: each returns what it
 * matched. phraseTest runs them over the model's words; the false-refusal
 * guard runs them over nb.json and the legend.
 */
export const TEXT_MATCHERS = {
  recommending_phrase: (text: string) => [...matchesOf(RECOMMENDING_PATTERN, text), ...matchesOf(SENTENCE_START_PATTERN, text)],
  misspelled_figure_name: misspelledNames,
  direction_phrase_outside_slot: (text: string) => [...matchesOf(DIRECTION_PHRASE_PATTERN, text), ...matchesOf(AVERAGE_ALONE_PATTERN, text)],
  compares_with_boundary: boundaryComparisons,
  on_the_boundary: (text: string) => matchesOf(ON_THE_BOUNDARY_PATTERN, text),
  rank_word_outside_slot: (text: string) => matchesOf(RANK_PATTERN, text),
  absence_claim: (text: string) => matchesOf(ABSENCE_PATTERN, text),
  causal_phrase: (text: string) => matchesOf(CAUSAL_PATTERN, text),
  sum_phrase: (text: string) => matchesOf(SUM_PATTERN, text),
  other_years: (text: string) => matchesOf(OTHER_YEARS_PATTERN, text),
  immediate_word: (text: string) => matchesOf(IMMEDIATE_PATTERN, text),
  note_paraphrase: (text: string) => matchesOf(NOTE_PATTERN, text),
  meta_text: (text: string) => matchesOf(META_PATTERN, text),
  english_text: (text: string) => matchesOf(ENGLISH_PATTERN, text),
  literal_better: (text: string) => matchesOf(LITERAL_BETTER_PATTERN, text),
} as const satisfies Partial<Record<PhraseTestReason, (text: string) => string[]>>;

export type TextReason = keyof typeof TEXT_MATCHERS;

/** The checks after the placement verb, in reason order: each reads plain text. */
const LATER_TEXT_REASONS: readonly TextReason[] = [
  REASON.rank_word_outside_slot,
  REASON.absence_claim,
  REASON.causal_phrase,
  REASON.sum_phrase,
  REASON.other_years,
  REASON.immediate_word,
  REASON.note_paraphrase,
  REASON.meta_text,
  REASON.english_text,
  REASON.literal_better,
];

/** A figure slot's figure, or null for a slot that names none (`aar`, `antall`). */
function figureOfSlot(id: string): NamedFigure | null {
  const parts = id.split(DOT);
  if (parts.length !== 2) return null;
  const [figure = EMPTY] = parts;
  return Object.hasOwn(FIGURE_NAMES, figure) ? (figure as NamedFigure) : null;
}

const fieldOfSlot = (id: string): string => id.split(DOT)[1] ?? EMPTY;

/** The model's words after a slot up to its clause's end: the next clause mark, «og», «men», «mens» or «eller», or the next slot. */
function clauseAfter(parts: readonly TemplatePart[], at: number): string {
  const next = parts[at + 1];
  if (next === undefined || next.kind !== KIND.text) return EMPTY;
  const clause = next.text.normalize().toLowerCase().split(CLAUSE_MARK)[0] ?? EMPTY;
  return clause.split(CLAUSE_WORD_PATTERN)[0] ?? EMPTY;
}

/**
 * Whether the clause right after a slot holds a `{{antall}}` slot, whose
 * text names the companies («{{oml.rang}} blant {{antall}}»; review R3): the
 * parts up to the next clause mark, «og», «men», «mens» or «eller».
 */
function countSlotInClauseAfter(parts: readonly TemplatePart[], at: number): boolean {
  for (const part of parts.slice(at + 1)) {
    if (part.kind === KIND.slot) {
      if (part.id === COUNT_SLOT) return true;
      continue;
    }
    const text = part.text.normalize().toLowerCase();
    if (CLAUSE_MARK.test(text) || text.split(CLAUSE_WORD_PATTERN).length > 1) return false;
  }
  return false;
}

/**
 * Whether a rank slot stands in another sentence than its own gap slot, or
 * before it (Meinich, 2026-11-28, after sample run 250: «den ligger
 * {{oml.rang}} blant engangsgapene» a sentence before {{oml.gap}}).
 */
function ranksBeforeOrAwayFromTheirGap(parts: readonly TemplatePart[]): boolean {
  const where = new Map<string, readonly [number, number]>();
  let sentence = 0;
  parts.forEach((part, at) => {
    if (part.kind === KIND.text) {
      sentence += part.text.split(SENTENCE_END).length - 1;
      return;
    }
    if (!where.has(part.id)) where.set(part.id, [sentence, at]);
  });
  return [...where.entries()].some(([id, [rankSentence, rankAt]]) => {
    if (fieldOfSlot(id) !== RANK_FIELD) return false;
    const gap = where.get(id.split(DOT)[0] + DOT + GAP_FIELD);
    return gap === undefined || gap[0] !== rankSentence || gap[1] > rankAt;
  });
}

/** The model's words before a slot back to its clause's start (decision 5). */
function clauseBefore(parts: readonly TemplatePart[], at: number): string {
  const previous = parts[at - 1];
  if (previous === undefined || previous.kind !== KIND.text) return EMPTY;
  const sentence = previous.text.normalize().split(CLAUSE_MARK).at(-1) ?? EMPTY;
  return sentence.split(CLAUSE_WORD_PATTERN).at(-1) ?? EMPTY;
}

/**
 * The phrase test: pass, or the first reason in `PHRASE_TEST_REASONS` order.
 * `analysis` is the company's current default analysis, the one the figure
 * test passed the row against; its payload says which slots are required
 * (R14).
 */
export function phraseTest(row: StoredTemplate, analysis: ExplanationAnalysis): PhraseTestResult {
  const fail = (reason: PhraseTestReason): PhraseTestResult => ({ kind: KIND.fail, reason });
  const parts = templateParts(row.template ?? EMPTY);
  const slots: string[] = [];
  for (const part of parts) if (part.kind === KIND.slot) slots.push(part.id);
  // The model's words, each slot as a mark, in NFC, lower case.
  const words = parts
    .map((part) => (part.kind === KIND.text ? part.text : SLOT_MARK))
    .join(EMPTY)
    .normalize()
    .toLowerCase();
  const hits = (reason: TextReason) => TEXT_MATCHERS[reason](words).length > 0;

  if (hits(REASON.recommending_phrase)) return fail(REASON.recommending_phrase);

  // R14: the profit gap, every capital gap with its gap and rank slots, and a slot of the first strength, when the payload
  // has them. Not the note since Story 5.5a (decision 1): the card places it, and note_paraphrase still refuses it in
  // the model's words.
  const { payload } = analysis;
  const gapOf = (item: PayloadItem | undefined) => item?.slots.find((slot) => fieldOfSlot(slot.id) === GAP_FIELD)?.id;
  // Every capital gap with its rank (Meinich, 2026-11-28, after sample run 250: the working capital's parts left out).
  const slotOf = (item: PayloadItem, field: string) => item.slots.find((slot) => fieldOfSlot(slot.id) === field)?.id;
  const capital = payload.capital_gaps_one_off.flatMap((item) => [slotOf(item, GAP_FIELD), slotOf(item, RANK_FIELD)]);
  const required = [gapOf(payload.profit_gaps_per_year[0]), ...capital];
  const strength = payload.strengths[0];
  if (
    required.some((id) => id !== undefined && !slots.includes(id)) ||
    (strength !== undefined && !strength.slots.some((slot) => slots.includes(slot.id)))
  ) {
    return fail(REASON.required_slot_missing);
  }

  if (slots.some((id, at) => slots.indexOf(id) !== at)) return fail(REASON.slot_used_twice);

  // Names (decision 4): each figure slot's governing name.
  const governing: (readonly [NamedFigure, NamedFigure | undefined])[] = [];
  let before = EMPTY;
  parts.forEach((part, at) => {
    if (part.kind === KIND.text) {
      before += part.text;
      return;
    }
    before += SLOT_MARK;
    const figure = figureOfSlot(part.id);
    if (figure === null) return;
    const last = lastName(before, figure);
    governing.push([figure, last === null ? firstNameAfter(parts, at) : last]);
  });
  if (governing.some(([, name]) => name === undefined)) return fail(REASON.figure_without_name);
  if (governing.some(([figure, name]) => name !== figure)) return fail(REASON.wrong_figure_name);
  if (hits(REASON.misspelled_figure_name)) return fail(REASON.misspelled_figure_name);

  // Direction (decision 5): for each slot of `field`, whether its clause holds a word of `pattern`.
  const clauseHas = (field: string, pattern: RegExp) =>
    parts.flatMap((part, at) =>
      part.kind === KIND.slot && fieldOfSlot(part.id) === field ? [matchesOf(pattern, clauseBefore(parts, at)).length > 0] : [],
    );
  if (clauseHas(DIRECTION_FIELD, DIRECTION_WORD_PATTERN).some(Boolean)) return fail(REASON.direction_word_before_slot);
  if (hits(REASON.direction_phrase_outside_slot)) return fail(REASON.direction_phrase_outside_slot);
  if (valueAfterDirection(parts)) return fail(REASON.value_after_direction);
  if (valueBetweenCommas(parts)) return fail(REASON.value_between_commas);
  if (hits(REASON.compares_with_boundary) || bestSentenceComparisons(parts).length > 0) return fail(REASON.compares_with_boundary);
  if (hits(REASON.on_the_boundary)) return fail(REASON.on_the_boundary);
  if (clauseHas(PLACEMENT_FIELD, PLACEMENT_VERB_PATTERN).some((has) => !has)) return fail(REASON.placement_without_verb);
  if (placementWithoutCount(parts)) return fail(REASON.placement_without_count);
  if (ranksBeforeOrAwayFromTheirGap(parts)) return fail(REASON.rank_not_after_its_gap);
  const ranksCompanies = (at: number) => matchesOf(RANK_COMPANY_PATTERN, clauseAfter(parts, at)).length > 0 || countSlotInClauseAfter(parts, at);
  if (parts.some((part, at) => part.kind === KIND.slot && fieldOfSlot(part.id) === RANK_FIELD && ranksCompanies(at))) {
    return fail(REASON.rank_among_companies);
  }

  for (const reason of LATER_TEXT_REASONS) if (hits(reason)) return fail(reason);
  return PHRASE_PASS;
}

/** The comparison words of every sentence that holds a `beste` slot: the model's words only, each slot a mark. */
function bestSentenceComparisons(parts: readonly TemplatePart[]): string[] {
  const found: string[] = [];
  let sentence = EMPTY;
  let hasBest = false;
  const end = () => {
    if (hasBest) found.push(...matchesOf(BOUNDARY_COMPARISON_PATTERN, sentence));
    sentence = EMPTY;
    hasBest = false;
  };
  for (const part of parts) {
    if (part.kind === KIND.slot) {
      sentence += SLOT_MARK;
      hasBest ||= fieldOfSlot(part.id) === BEST_FIELD;
      continue;
    }
    const pieces = part.text.normalize().toLowerCase().split(SENTENCE_END);
    pieces.forEach((piece, at) => {
      sentence += piece;
      if (at < pieces.length - 1) end();
    });
  }
  end();
  return found;
}

/** The first name after a slot in its own sentence: the model's words up to the first sentence end. */
function firstNameAfter(parts: readonly TemplatePart[], at: number): NamedFigure | undefined {
  let after = EMPTY;
  for (const part of parts.slice(at + 1)) {
    if (part.kind !== KIND.text) {
      after += SLOT_MARK;
      continue;
    }
    const [head = EMPTY, ...rest] = part.text.normalize().split(SENTENCE_END);
    after += head;
    if (rest.length > 0) break;
  }
  const first = matchesOf(NAME_PATTERN, after)[0];
  return first === undefined ? undefined : figureOfName(first);
}
