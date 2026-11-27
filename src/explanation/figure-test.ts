// The figure test (Story 4.2; FR-53, AD-8): a stored explanation, filled
// with its slots, may show only numbers the engine computed, each exactly at
// its slot's place.
//
// Decision 12 (Meinich, 2026-11-27): a slot's text is compared with its
// value at a precision written here by hand, per field and unit, rounded
// half away from zero. The precision is never read from the text and never
// computed with src/engine/format.ts; test/explanation/format-coverage
// .test.ts "the precision table matches format.ts" holds the two together.
import { Decimal, roundHalfAwayFromZero } from '../engine/decimal.ts';
import type { NumberUnit } from './number-parser.ts';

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
