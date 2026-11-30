// A model's template and the slots it may name (Story 4.1, moved here in
// Story 4.2, decision 6): parseTemplate accepts a template only when it uses
// the payload's slots and writes no digit of its own, and fillTemplate puts
// each slot's text in place, which is what a reader would see. Pure: no
// model, no database. pnpm explain reaches these through its request
// module, which re-exports them; code in src/ imports them here, since
// nothing in src/ may import or name batch step 2
// (test/classify/key-boundary.test.ts).
import type { Slot } from '../analysis/explanation-payload.ts';
import { upperFirst } from '../engine/format.ts';

/** Why a template is not stored. */
export type TemplateRefusal =
  | 'empty_template'
  | 'unknown_slot'
  | 'malformed_slot'
  | 'digit_outside_slot'
  | 'placement_without_bedre_enn'
  | 'repeated_slot_words';

export type Template =
  | { readonly kind: 'template'; readonly template: string; readonly slotIds: readonly string[] }
  | { readonly kind: 'refused'; readonly reason: TemplateRefusal };

const SLOT_REFERENCE = /\{\{([^{}]*)\}\}/g;
// Any decimal digit in any script (Unicode Nd): "٣" is as much a figure as "3".
const DIGIT = /\p{Nd}/u;

// Punctuation a word is compared without: "medianen," repeats "medianen". "%" and "kr" are words.
const EDGE_PUNCTUATION = /^[.,;:!?()[\]«»"“”'’–—-]+|[.,;:!?()[\]«»"“”'’–—-]+$/g;

/** The words of a stretch of text, lower-cased and without edge punctuation, empties dropped. */
function wordsOf(text: string): string[] {
  return text
    .split(/\s+/u)
    .map((word) => word.replace(EDGE_PUNCTUATION, '').toLocaleLowerCase('nb'))
    .filter((word) => word !== '');
}

// A sentence ends at ".", "!" or "?"; no digit stands outside a slot, so no decimal point does either.
const SENTENCE_END = /[.!?]/u;

const sameWords = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((word, at) => word === b[at]);

/**
 * Whether the words right before a slot reference repeat the start of the
 * slot's text, or the words right after it repeat its end, compared without
 * case and never across ".", "!" or "?": "bedre enn {{x.plassering}}"
 * reads «bedre enn bedre enn 13 %», and "{{x.retning}} medianen" «under
 * medianen medianen» (sample runs 185 and 193, Meinich 2026-11-27).
 */
function repeatsSlotWords(before: string, slotText: string, after: string): boolean {
  const slot = wordsOf(slotText);
  // Within the slot's own sentence only: "{{x.retning}}. Medianen …" repeats nothing (sample run 193).
  const preceding = wordsOf(before.split(SENTENCE_END).at(-1) ?? '');
  const following = wordsOf(after.split(SENTENCE_END)[0] ?? '');
  for (let k = 1; k <= slot.length; k += 1) {
    if (preceding.length >= k && sameWords(preceding.slice(-k), slot.slice(0, k))) return true;
    if (following.length >= k && sameWords(following.slice(0, k), slot.slice(-k))) return true;
  }
  return false;
}

/** The field of a placement slot id: its text is only the percent. */
const PLACEMENT_FIELD = '.plassering';
const BEDRE_ENN = ['bedre', 'enn'];

/**
 * The model's text as a template, or the first reason it is refused:
 * empty, a `{{id}}` naming no slot of the table, a brace left over, a
 * digit outside every slot reference, a placement slot not right after
 * «bedre enn» in its own sentence, or words beside a slot that repeat the
 * slot's own. Never repaired.
 */
export function parseTemplate(text: string, slots: readonly Pick<Slot, 'id' | 'text'>[]): Template {
  const template = text.trim();
  if (template === '') return { kind: 'refused', reason: 'empty_template' };
  const known = new Set(slots.map((slot) => slot.id));
  const used: string[] = [];
  for (const match of template.matchAll(SLOT_REFERENCE)) {
    const id = match[1] ?? '';
    if (!known.has(id)) return { kind: 'refused', reason: 'unknown_slot' };
    if (!used.includes(id)) used.push(id);
  }
  const outside = template.replace(SLOT_REFERENCE, '');
  if (outside.includes('{') || outside.includes('}')) return { kind: 'refused', reason: 'malformed_slot' };
  if (DIGIT.test(outside)) return { kind: 'refused', reason: 'digit_outside_slot' };
  const textOf = new Map(slots.map((slot) => [slot.id, slot.text]));
  // The placement slot holds only the percent, so the reader sees keyFigures.placement's «bedre enn 66 %»
  // only where the template writes «bedre enn» right before it (Meinich, 2026-11-27, after run 195).
  for (const match of template.matchAll(SLOT_REFERENCE)) {
    if (!(match[1] ?? '').endsWith(PLACEMENT_FIELD)) continue;
    const sentence = template.slice(0, match.index).split(SENTENCE_END).at(-1) ?? '';
    if (!sameWords(wordsOf(sentence).slice(-BEDRE_ENN.length), BEDRE_ENN)) return { kind: 'refused', reason: 'placement_without_bedre_enn' };
  }
  for (const match of template.matchAll(SLOT_REFERENCE)) {
    const at = match.index;
    const before = template.slice(0, at);
    const after = template.slice(at + match[0].length);
    if (repeatsSlotWords(before, textOf.get(match[1] ?? '') ?? '', after)) return { kind: 'refused', reason: 'repeated_slot_words' };
  }
  return { kind: 'template', template, slotIds: used };
}

/** One piece of a template: text the model wrote, or a slot reference. */
export type TemplatePart = { readonly kind: 'text'; readonly text: string } | { readonly kind: 'slot'; readonly id: string };

/**
 * A template cut into the text the model wrote and its slot references, in
 * order, with the references read exactly as `parseTemplate` and
 * `fillTemplate` read them. Joining the parts back gives the template.
 */
export function templateParts(template: string): TemplatePart[] {
  const parts: TemplatePart[] = [];
  let at = 0;
  for (const match of template.matchAll(SLOT_REFERENCE)) {
    if (match.index > at) parts.push({ kind: 'text', text: template.slice(at, match.index) });
    parts.push({ kind: 'slot', id: match[1] ?? '' });
    at = match.index + match[0].length;
  }
  if (at < template.length) parts.push({ kind: 'text', text: template.slice(at) });
  return parts;
}

/** One piece of a filled template: text the model wrote, or a slot's text with the slot's id. */
export type FilledPart = { readonly kind: 'text'; readonly text: string } | { readonly kind: 'slot'; readonly id: string; readonly text: string };

// The text before a slot ends a sentence: nothing yet, or «.», «!» or «?», then only spaces and opening marks.
const OPENS_SENTENCE = /(?:^|[.!?])[\s«"“(]*$/u;

/**
 * A template cut into its parts, each slot reference replaced by its slot's
 * text (Story 4.4). A slot that opens a sentence, at the text's start or
 * after «.», «!» or «?», has its first letter upper-cased (`upperFirst`):
 * «under medianen» reads «Under medianen» there and is unchanged
 * mid-sentence. Only the filled text changes: the slot's own text, and so
 * the digest, never does. Throws on a reference to no slot: the caller has
 * run the figure test, which refuses one.
 */
export function fillParts(template: string, slots: readonly Pick<Slot, 'id' | 'text'>[]): FilledPart[] {
  const byId = new Map(slots.map((slot) => [slot.id, slot.text]));
  let before = '';
  return templateParts(template).map((part): FilledPart => {
    if (part.kind === 'text') {
      before += part.text;
      return part;
    }
    const text = byId.get(part.id);
    if (text === undefined) throw new Error(`no slot ${part.id}`);
    const shown = OPENS_SENTENCE.test(before) ? upperFirst(text) : text;
    before += shown;
    return { kind: 'slot', id: part.id, text: shown };
  });
}

/** A template with each slot reference replaced by its slot's text, as `fillParts` fills it: what a reader would see. */
export function fillTemplate(template: string, slots: readonly Pick<Slot, 'id' | 'text'>[]): string {
  return fillParts(template, slots)
    .map((part) => part.text)
    .join('');
}
