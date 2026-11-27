// The figure test's number reader (Story 4.2; FR-53, AD-8). It reads the
// numbers a filled explanation shows, each with its span in the text, so the
// figure test can ask whether every number lies exactly on one slot.
//
// Written from the formats, not from src/engine/format.ts's code: the
// formatter's outputs are its test oracle (test/explanation/format-coverage
// .test.ts), so a change to either shows up as a failing test, not as two
// modules that agree by construction. It reads:
//   - digits 0–9, grouped in threes by U+00A0, U+202F or a regular space
//     after a leading group of one to three digits ("1 170 000");
//   - a decimal comma ("8,02"); a decimal point between digits is not ours
//     and is unreadable ("8.02");
//   - U+2212 or hyphen-minus as minus, and "+", right before the digits; a
//     sign right after a digit is a range, never a minus ("18-49" is 18 and
//     49); an en dash is never a sign;
//   - "kr" before or after, and the units "%", "pp", "dager" and
//     "mill. kr" after, each optionally after one space; units are matched
//     without case, and a word unit only as a whole word.
// Fail closed: anything number-like it cannot read is an unreadable token,
// never skipped. Every \p{N} character of the text lies inside a token: a
// digit of another script ("٣"), a superscript ("²"), a digit glued to a
// letter ("Q4", "3a"), a leading zero ("007"), a foreign separator ("1.000",
// "1,2,3"), or "kr" before a number with another unit after it.
//
// Pure: no model, no database, no formatter. The value is exact, a Decimal
// from the engine's one constructor; the unit says what it counts.
import { Decimal } from '../engine/decimal.ts';

/** A unit written beside a number. "kr" covers "kr" before or after. */
export type NumberUnit = 'kr' | '%' | 'pp' | 'dager' | 'mill. kr';

export type NumberToken =
  | {
      readonly kind: 'number';
      /** UTF-16 offsets into the text: [start, end). The span holds the sign and any unit. */
      readonly start: number;
      readonly end: number;
      readonly text: string;
      /** The number as written, signed, in its unit ("16,7 mill. kr" is 16.7). */
      readonly value: Decimal;
      readonly unit: NumberUnit | null;
    }
  | { readonly kind: 'unreadable'; readonly start: number; readonly end: number; readonly text: string };

const GROUP_SEPARATORS: ReadonlySet<string> = new Set([' ', '\u00a0', '\u202f']);
const MINUS_SIGNS: ReadonlySet<string> = new Set(['-', '\u2212']);
const PLUS = '+';
const NUMERIC = /^\p{N}$/u;
const LETTER = /^\p{L}$/u;
const LETTER_OR_NUMERIC_AT_END = /[\p{L}\p{N}]$/u;
const LETTER_AT_END = /\p{L}$/u;

const isDigit = (char: string | undefined): boolean => char !== undefined && char >= '0' && char <= '9';
const isSign = (char: string | undefined): boolean => char !== undefined && (char === PLUS || MINUS_SIGNS.has(char));

/** The code point at `at` as a string ("" past the end). */
function codePointAt(text: string, at: number): string {
  const point = text.codePointAt(at);
  return point === undefined ? '' : String.fromCodePoint(point);
}

/** Whether `word` stands at `at` (any case) and no letter or digit follows it. */
function wordEndsAt(text: string, at: number, word: string): boolean {
  if (text.slice(at, at + word.length).toLocaleLowerCase('nb') !== word) return false;
  const next = codePointAt(text, at + word.length);
  return !LETTER.test(next) && !NUMERIC.test(next);
}

/** "kr" before a number: a whole word, with no letter or digit right before it. */
function krStartsAt(text: string, at: number): boolean {
  return !LETTER_OR_NUMERIC_AT_END.test(text.slice(0, at)) && wordEndsAt(text, at, 'kr');
}

/** The unit at `at`, and how many characters it takes; null when none stands there. */
function unitAt(text: string, at: number): { readonly unit: NumberUnit; readonly length: number } | null {
  if (text.slice(at, at + 5).toLocaleLowerCase('nb') === 'mill.' && GROUP_SEPARATORS.has(text[at + 5] ?? '') && wordEndsAt(text, at + 6, 'kr')) {
    return { unit: 'mill. kr', length: 8 };
  }
  if (text[at] === '%') return { unit: '%', length: 1 };
  for (const unit of ['pp', 'dager', 'kr'] as const) {
    if (wordEndsAt(text, at, unit)) return { unit, length: unit.length };
  }
  return null;
}

/** Whether a number's digits, or its sign, start at `at`. A sign right after a digit is a range's dash. */
function numberStartsAt(text: string, at: number): boolean {
  if (isDigit(text[at])) return true;
  return isSign(text[at]) && isDigit(text[at + 1]) && !isDigit(text[at - 1]);
}

/** The end of an unreadable stretch from `at`: letters, numeric characters, and "." or "," between them. */
function unreadableEnd(text: string, at: number): number {
  let end = at;
  while (end < text.length) {
    const char = codePointAt(text, end);
    const joins = (char === '.' || char === ',') && NUMERIC.test(codePointAt(text, end + 1));
    if (!NUMERIC.test(char) && !LETTER.test(char) && !joins) break;
    end += char.length;
  }
  return end;
}

/** The token that starts at `at`, or null when no number starts there. */
function tokenAt(text: string, at: number): NumberToken | null {
  let next = at;
  let krBefore = false;
  if (krStartsAt(text, at)) {
    const after = GROUP_SEPARATORS.has(text[at + 2] ?? '') ? at + 3 : at + 2;
    if (numberStartsAt(text, after)) {
      krBefore = true;
      next = after;
    }
  }
  if (!numberStartsAt(text, next)) return null;

  // A digit glued to a letter before it ("Q4") is not a number we write.
  let unreadable = !krBefore && !isSign(text[next]) && LETTER_AT_END.test(text.slice(0, next));
  let negative = false;
  if (isSign(text[next])) {
    negative = MINUS_SIGNS.has(text[next] ?? '');
    next += 1;
  }

  const leadStart = next;
  while (isDigit(text[next])) next += 1;
  const lead = text.slice(leadStart, next);
  if (lead.length > 1 && lead.startsWith('0')) unreadable = true;
  let whole = lead;
  // Groups of exactly three digits, each after one separator, only after a leading group of one to three digits.
  if (lead.length <= 3 && lead !== '0') {
    while (
      GROUP_SEPARATORS.has(text[next] ?? '') &&
      isDigit(text[next + 1]) &&
      isDigit(text[next + 2]) &&
      isDigit(text[next + 3]) &&
      !isDigit(text[next + 4])
    ) {
      whole += text.slice(next + 1, next + 4);
      next += 4;
    }
  }
  let fraction = '';
  if (text[next] === ',' && isDigit(text[next + 1])) {
    const fractionStart = next + 1;
    next = fractionStart;
    while (isDigit(text[next])) next += 1;
    fraction = text.slice(fractionStart, next);
  }
  // Another "." or "," between digits, or another numeric character right after: not a format we write.
  if ((text[next] === '.' || text[next] === ',') && isDigit(text[next + 1])) unreadable = true;
  if (NUMERIC.test(codePointAt(text, next))) unreadable = true;

  let end = next;
  let unit: NumberUnit | null = null;
  if (!unreadable) {
    const unitStart = GROUP_SEPARATORS.has(text[next] ?? '') ? next + 1 : next;
    const found = unitAt(text, unitStart);
    if (found !== null) {
      unit = found.unit;
      end = unitStart + found.length;
    } else if (LETTER.test(codePointAt(text, next))) {
      // A letter glued to the digits ("3a") is not a unit we write.
      unreadable = true;
    }
  }
  if (krBefore) {
    if (unit === null) unit = 'kr';
    else if (unit !== 'kr') unreadable = true;
  }
  if (unreadable) {
    const stop = unreadableEnd(text, next);
    return { kind: 'unreadable', start: at, end: stop, text: text.slice(at, stop) };
  }
  const value = new Decimal(`${negative ? '-' : ''}${whole}${fraction === '' ? '' : `.${fraction}`}`);
  return { kind: 'number', start: at, end, text: text.slice(at, end), value, unit };
}

/**
 * Every number in `text`, left to right, each with its span; a stretch that
 * looks like a number but is not one we write is an unreadable token. Every
 * \p{N} character of the text lies inside a token.
 */
export function readNumbers(text: string): NumberToken[] {
  const tokens: NumberToken[] = [];
  let at = 0;
  while (at < text.length) {
    const token = tokenAt(text, at);
    if (token !== null) {
      tokens.push(token);
      at = token.end;
      continue;
    }
    const char = codePointAt(text, at);
    if (NUMERIC.test(char)) {
      const end = unreadableEnd(text, at);
      tokens.push({ kind: 'unreadable', start: at, end, text: text.slice(at, end) });
      at = end;
      continue;
    }
    at += char.length === 0 ? 1 : char.length;
  }
  return tokens;
}
