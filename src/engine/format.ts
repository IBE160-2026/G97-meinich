// The only display formatter in Peerless (EXPERIENCE.md "Number formatting",
// AD-6). Every function takes a plain decimal string, rounds once through
// roundHalfAwayFromZero, and writes fixed characters: U+00A0 as thousands
// separator and before the unit, a decimal comma, and U+2212 as minus. A
// value that rounds to zero carries no sign. No Intl.NumberFormat: its output
// differs between Node and browsers.
import { Decimal, roundHalfAwayFromZero } from './decimal.ts';
import { parseDecimal, parseOre } from './inputs.ts';

const NBSP = ' ';
const MINUS = '−';
const ORE_PER_KRONE = 100;
const ORE_PER_MILLION_KRONER = 100_000_000;

function ore(value: string): Decimal {
  const parsed = parseOre(value);
  if (parsed === null) throw new TypeError('an amount to format cannot be null');
  return new Decimal(parsed);
}

function decimal(value: string): Decimal {
  const parsed = parseDecimal(value);
  if (parsed === null) throw new TypeError('a value to format cannot be null');
  return parsed;
}

function groupThousands(digits: string): string {
  let out = '';
  for (let i = 0; i < digits.length; i += 1) {
    if (i > 0 && (digits.length - i) % 3 === 0) out += NBSP;
    out += digits[i];
  }
  return out;
}

type RenderOptions = {
  /** Write "+" before a positive value (signed kroner). */
  readonly plus?: boolean;
  /** Drop a fractional part that is all zeros ("6" rather than "6,0"). */
  readonly trimZeroFraction?: boolean;
  /** Drop trailing zeros of the fraction ("0,5" rather than "0,50"); implies trimZeroFraction. */
  readonly trimTrailingZeros?: boolean;
};

/** Rounds `value` to `places` and writes it with grouped digits, decimal comma and true minus. */
function render(value: Decimal, places: number, options: RenderOptions = {}): string {
  const rounded = roundHalfAwayFromZero(value, places);
  const sign = rounded.isZero() ? '' : rounded.isNegative() ? MINUS : options.plus === true ? '+' : '';
  // toString never uses exponent notation (decimal.ts) and has at most
  // `places` fraction digits after rounding.
  const [whole = '0', fraction = ''] = rounded.abs().toString().split('.');
  const padded = options.trimTrailingZeros === true ? fraction.replace(/0+$/, '') : fraction.padEnd(places, '0');
  const trimZero = options.trimZeroFraction === true || options.trimTrailingZeros === true;
  const showFraction = places > 0 && !(trimZero && /^0*$/.test(padded));
  return sign + groupThousands(whole) + (showFraction ? `,${padded}` : '');
}

/** Øre (whole-number string) → whole kroner: "1 170 000 kr", "−501 428 kr". */
export function formatKroner(oreAmount: string): string {
  return `${render(ore(oreAmount).div(ORE_PER_KRONE), 0)}${NBSP}kr`;
}

/**
 * Exact øre (a plain decimal string, may have a fraction: a computed amount
 * such as a kroner gap) → whole kroner, rounded once here: "1 170 000 kr".
 */
export function formatKronerExact(oreAmount: string): string {
  return `${render(decimal(oreAmount).div(ORE_PER_KRONE), 0)}${NBSP}kr`;
}

/** Øre (whole-number string) → signed whole kroner: "+1 019 571 kr", "−501 428 kr", "0 kr". */
export function formatSignedKroner(oreAmount: string): string {
  return `${render(ore(oreAmount).div(ORE_PER_KRONE), 0, { plus: true })}${NBSP}kr`;
}

/** Øre (whole-number string) → millions of kroner, one decimal: "16,7 mill. kr". */
export function formatMillions(oreAmount: string): string {
  return `${render(ore(oreAmount).div(ORE_PER_MILLION_KRONER), 1)}${NBSP}mill.${NBSP}kr`;
}

/**
 * Exact øre (a plain decimal string, may have a fraction: a band bound such
 * as 0.33 × revenue) → millions of kroner, one decimal, no unit: "3,1", for
 * a range whose unit is written once ("3,1–12,4 mill. kr").
 */
export function formatMillionsNumber(oreAmount: string): string {
  return render(decimal(oreAmount).div(ORE_PER_MILLION_KRONER), 1);
}

/** A fraction (0.021) → percent, one decimal: "2,1 %". */
export function formatPercent(fraction: string): string {
  return `${render(decimal(fraction).mul(100), 1)}${NBSP}%`;
}

/**
 * A fraction (0.0801613) → percent, two decimals: "8,02 %". For the margin
 * waterfall's drill-down (Story 3.8, decision 2), where Aₓ, cₓ and M are
 * shown finer than the table's one decimal so a bar can be recomputed.
 */
export function formatPercentFine(fraction: string): string {
  return `${render(decimal(fraction).mul(100), 2)}${NBSP}%`;
}

/** A fraction (0.184) → percent, one decimal, no unit: "18,4", "−6,3" (a range's bounds). */
export function formatPercentNumber(fraction: string): string {
  return render(decimal(fraction).mul(100), 1);
}

/**
 * Percent (0–100, e.g. Plassering 61.36…) → the whole percent the page
 * shows, as a value: 61. Rounded here, ties away from zero, so a choice
 * made on the shown Plassering (Story 3.4: "Største styrke" ranks on it)
 * and the text the page writes are one rounding, never two.
 */
export function wholePercent(percent: string): Decimal {
  return roundHalfAwayFromZero(decimal(percent), 0);
}

/**
 * Exact øre (a plain decimal string, may have a fraction) → whole kroner, as
 * a value: 99950.5 øre → 1000. Rounded here, ties away from zero, the
 * rounding `formatKronerExact` writes (test/engine/format.test.ts), so a
 * rule decided on a displayed amount (Story 3.6: whether the EV product line
 * is approximate) reads the kroner the page shows.
 */
export function wholeKroner(oreAmount: string): Decimal {
  return roundHalfAwayFromZero(decimal(oreAmount).div(ORE_PER_KRONE), 0);
}

/**
 * The value a displayed figure shows, as a value (Story 3.7): what
 * `formatPercent`, `formatDays` and `formatTurnover` write, rounded here by
 * the same rounding, so a rule decided on displayed numbers (whether a
 * drill-down's line is approximate) reads what the page shows.
 * A fraction (0.02149) → 0.021, one decimal of percent.
 */
export function shownPercent(fraction: string): Decimal {
  return roundHalfAwayFromZero(decimal(fraction).mul(100), 1).div(100);
}

/** A fraction → the two decimals of percent `formatPercentFine` shows, as a value: 0.0801613 → 0.0802. */
export function shownPercentFine(fraction: string): Decimal {
  return roundHalfAwayFromZero(decimal(fraction).mul(100), 2).div(100);
}

/** Days → the whole days `formatDays` shows, as a value. */
export function shownDays(days: string): Decimal {
  return roundHalfAwayFromZero(decimal(days), 0);
}

/** A turnover ratio → the two decimals `formatTurnover` shows, as a value. */
export function shownTurnover(value: string): Decimal {
  return roundHalfAwayFromZero(decimal(value), 2);
}

/**
 * The interpolation factor of a quartile (Story 3.7, "Vis fordelingen"): a
 * fraction with at most two decimals (0.25, 0.5, 0.75 for a quartile),
 * written exactly: "0,25", "0,5". Anything it would have to round throws,
 * so the line a reader recomputes by hand is never rounded silently.
 */
export function formatFactor(value: string): string {
  const exact = decimal(value);
  if (!roundHalfAwayFromZero(exact, 2).eq(exact)) throw new RangeError(`not a factor with at most two decimals: ${value}`);
  return render(exact, 2, { trimTrailingZeros: true });
}

/**
 * Percent (0–100) → the whole percent, no unit: "12", for a template that
 * writes the unit itself ("Til medianen for driftsmargin ({n} %)", Story 3.5).
 */
export function formatWholePercentNumber(percent: string): string {
  return render(wholePercent(percent), 0);
}

/** Percent (0–100, e.g. Plassering 61.36…) → whole percent: "61 %". */
export function formatWholePercent(percent: string): string {
  return `${render(wholePercent(percent), 0)}${NBSP}%`;
}

/** A fraction difference (0.07) → percentage points, one decimal: "7,0 pp". */
export function formatPercentagePoints(fraction: string): string {
  return `${render(decimal(fraction).mul(100), 1)}${NBSP}pp`;
}

/**
 * A fraction difference → percentage points, three decimals, a "+" on a
 * positive value: "+2,967 pp", "−0,061 pp". For a difference compared
 * against a bound (Story 5.2's 3 pp rule), where one decimal would show
 * 2,967 as 3,0.
 */
export function formatPercentagePointsFine(fraction: string): string {
  return `${render(decimal(fraction).mul(100), 3, { plus: true })}${NBSP}pp`;
}

/**
 * Days → whole days: "48 dager", and the singular for one: "1 dag", "−1 dag"
 * (Meinich, 2026-11-29, Story 4.3b: «1 dager» stood in three default
 * analyses' slots and on the page).
 */
export function formatDays(days: string): string {
  const shown = render(decimal(days), 0);
  return `${shown}${NBSP}${shown === '1' || shown === `${MINUS}1` ? 'dag' : 'dager'}`;
}

/** Days → whole days, no unit: "48", "−3" (a range's bounds, whose unit is written once: "18–49 dager"). */
export function formatDaysNumber(days: string): string {
  return render(decimal(days), 0);
}

/** A turnover ratio → two decimals: "2,85". */
export function formatTurnover(value: string): string {
  return render(decimal(value), 2);
}

/** A multiple → up to one decimal: "6,5", "6". */
export function formatMultiple(value: string): string {
  return render(decimal(value), 1, { trimZeroFraction: true });
}

/**
 * A size-band factor (src/engine/peers.ts SIZE_BANDS) → up to two decimals,
 * no trailing zero: "0,33", "0,5", "2". formatMultiple keeps one decimal
 * and would write 0.33 as "0,3".
 */
export function formatBandFactor(value: string): string {
  return render(decimal(value), 2, { trimTrailingZeros: true });
}

/**
 * A count (peers, values, companies) → grouped thousands: "1 036", "23", "0"
 * (Story 4.2, decision 1). A count is a whole number of things, never
 * negative; anything else throws. A year is not a count and takes no
 * separator: write it with String(...).
 */
export function formatCount(count: number): string {
  if (!Number.isSafeInteger(count) || count < 0) throw new RangeError(`not a count: ${String(count)}`);
  return groupThousands(String(count));
}

/** A nine-digit organisation number → grouped 3-3-3: "912 345 678". */
export function formatOrgnr(orgnr: string): string {
  if (!/^\d{9}$/.test(orgnr)) throw new TypeError(`not a nine-digit orgnr: ${JSON.stringify(orgnr)}`);
  return groupThousands(orgnr);
}

/**
 * A municipality name as the register stores it (upper case) → title case for
 * display: "AURSKOG-HØLAND" → "Aurskog-Høland",
 * "PORSANGER - PORSÁŊGU - PORSANKI" → "Porsanger - Porsáŋgu - Porsanki".
 * A letter is capitalised at the start and after a space or a hyphen; every
 * other letter is lower-cased. The database keeps the register's value.
 */
export function formatKommune(kommune: string): string {
  let out = '';
  let startOfWord = true;
  for (const char of kommune.toLocaleLowerCase('nb')) {
    out += startOfWord ? char.toLocaleUpperCase('nb') : char;
    startOfWord = char === ' ' || char === '-';
  }
  return out;
}

/** The first letter lower-cased, for a register name used mid-sentence: "Bransje" → "bransje". */
export function lowerFirst(text: string): string {
  const [first = '', ...rest] = Array.from(text);
  return first.toLocaleLowerCase('nb') + rest.join('');
}

/**
 * The first letter upper-cased, for a text that opens a sentence: "under
 * medianen" → "Under medianen" (Story 4.4, an explanation slot at a sentence
 * start). Every other character is kept as it is.
 */
export function upperFirst(text: string): string {
  const [first = '', ...rest] = Array.from(text);
  return first.toLocaleUpperCase('nb') + rest.join('');
}

/**
 * Month abbreviations as Peerless writes them (EXPERIENCE.md, "Data date":
 * "hentet 3. okt. 2026"). Fixed here rather than taken from Intl, whose nb
 * month names differ between ICU versions.
 */
const MONTHS_NB = ['jan.', 'feb.', 'mar.', 'apr.', 'mai', 'jun.', 'jul.', 'aug.', 'sep.', 'okt.', 'nov.', 'des.'] as const;

const OSLO_DATE = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Europe/Oslo',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
});

/**
 * A point in time → its calendar date in Europe/Oslo: "3. okt. 2026". Only
 * the numeric day, month and year are taken from Intl (with the time zone);
 * the words are fixed above, so the server writes the same date whatever
 * its own zone or locale data.
 */
export function formatReadDate(date: Date): string {
  if (Number.isNaN(date.getTime())) throw new TypeError('a date to format must be valid');
  const parts = OSLO_DATE.formatToParts(date);
  const part = (type: 'day' | 'month' | 'year'): number => {
    const found = parts.find((p) => p.type === type);
    if (found === undefined) throw new TypeError(`no ${type} in the formatted date`);
    return Number(found.value);
  };
  const month = MONTHS_NB[part('month') - 1];
  if (month === undefined) throw new TypeError('month out of range');
  return `${part('day')}. ${month} ${part('year')}`;
}
