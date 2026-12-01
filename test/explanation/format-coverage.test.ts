// format.ts's outputs are the number reader's test oracle (Story 4.2,
// action 11 of the Epic 3 retro; Boundaries "The parser"): every export of
// src/engine/format.ts is classified, every number string it writes reads
// back to the value it rounded to, and decision 12's precision table agrees
// with what format.ts writes for each unit. The parser is not written from
// format.ts's code, so this is where the two are held together.
import { describe, expect, it } from 'vitest';
import { Decimal } from '../../src/engine/decimal.ts';
import * as format from '../../src/engine/format.ts';
import { SLOT_PRECISION, shownSlotNumber, type SlotNumberKind } from '../../src/explanation/figure-test.ts';
import { readNumbers, type NumberUnit } from '../../src/explanation/number-parser.ts';
import { narrow } from '../narrow.ts';

type Export = keyof typeof format;

/** Exports that write a number as text: the parser must read each. */
const NUMBER_TEXT = [
  'formatKroner',
  'formatKronerExact',
  'formatSignedKroner',
  'formatMillions',
  'formatMillionsNumber',
  'formatPercent',
  'formatPercentFine',
  'formatPercentNumber',
  'formatFactor',
  'formatWholePercentNumber',
  'formatWholePercent',
  'formatPercentagePoints',
  'formatPercentagePointsFine',
  'formatDays',
  'formatDaysNumber',
  'formatTurnover',
  'formatMultiple',
  'formatBandFactor',
  'formatCount',
  'formatOrgnr',
  'formatReadDate',
] as const satisfies readonly Export[];

/** Exports that return a value, not text. */
const VALUES = ['wholePercent', 'wholeKroner', 'shownPercent', 'shownPercentFine', 'shownDays', 'shownTurnover'] as const satisfies readonly Export[];

/** Exports that write text with no number. */
const NO_NUMBER = ['formatKommune', 'lowerFirst', 'upperFirst'] as const satisfies readonly Export[];

type NumberText = (typeof NUMBER_TEXT)[number];

/** One expected number: its value as written, and its unit. */
type Expected = readonly [value: string, unit: NumberUnit | null];

/**
 * For each number-text export, outputs with the numbers they must read as,
 * hand-calculated from the input (rounded half away from zero): negative,
 * zero and at least 1 000 wherever the export takes them.
 */
const CASES: Readonly<Record<NumberText, readonly (readonly [output: string, expected: readonly Expected[]])[]>> = {
  formatKroner: [
    [format.formatKroner('117000000'), [['1170000', 'kr']]],
    [format.formatKroner('-50142800'), [['-501428', 'kr']]],
    [format.formatKroner('0'), [['0', 'kr']]],
    [format.formatKroner('-49'), [['0', 'kr']]],
    [format.formatKroner('150'), [['2', 'kr']]],
    [format.formatKroner('-150'), [['-2', 'kr']]],
  ],
  formatKronerExact: [
    [format.formatKronerExact('99950.5'), [['1000', 'kr']]],
    [format.formatKronerExact('-212509612.3'), [['-2125096', 'kr']]],
    [format.formatKronerExact('0'), [['0', 'kr']]],
  ],
  formatSignedKroner: [
    [format.formatSignedKroner('101957100'), [['1019571', 'kr']]],
    [format.formatSignedKroner('-50142800'), [['-501428', 'kr']]],
    [format.formatSignedKroner('0'), [['0', 'kr']]],
  ],
  formatMillions: [
    [format.formatMillions('1670000000'), [['16.7', 'mill. kr']]],
    [format.formatMillions('-123456789000'), [['-1234.6', 'mill. kr']]],
    [format.formatMillions('0'), [['0', 'mill. kr']]],
  ],
  formatMillionsNumber: [
    [format.formatMillionsNumber('123456789000'), [['1234.6', null]]],
    [format.formatMillionsNumber('-310000000'), [['-3.1', null]]],
    [format.formatMillionsNumber('0'), [['0', null]]],
  ],
  formatPercent: [
    [format.formatPercent('0.021'), [['2.1', '%']]],
    [format.formatPercent('-0.0634'), [['-6.3', '%']]],
    [format.formatPercent('0'), [['0', '%']]],
    [format.formatPercent('12.345'), [['1234.5', '%']]],
  ],
  formatPercentFine: [
    [format.formatPercentFine('0.0801612903'), [['8.02', '%']]],
    [format.formatPercentFine('-0.0095'), [['-0.95', '%']]],
    [format.formatPercentFine('0'), [['0', '%']]],
    [format.formatPercentFine('15'), [['1500', '%']]],
  ],
  formatPercentNumber: [
    [format.formatPercentNumber('0.184'), [['18.4', null]]],
    [format.formatPercentNumber('-0.063'), [['-6.3', null]]],
    [format.formatPercentNumber('0'), [['0', null]]],
    [format.formatPercentNumber('25.5'), [['2550', null]]],
  ],
  formatFactor: [
    [format.formatFactor('0.25'), [['0.25', null]]],
    [format.formatFactor('-0.75'), [['-0.75', null]]],
    [format.formatFactor('0'), [['0', null]]],
    [format.formatFactor('1234.5'), [['1234.5', null]]],
  ],
  formatWholePercentNumber: [
    [format.formatWholePercentNumber('12.4'), [['12', null]]],
    [format.formatWholePercentNumber('-3.5'), [['-4', null]]],
    [format.formatWholePercentNumber('0'), [['0', null]]],
    [format.formatWholePercentNumber('1234.5'), [['1235', null]]],
  ],
  formatWholePercent: [
    [format.formatWholePercent('61.36'), [['61', '%']]],
    [format.formatWholePercent('-0.5'), [['-1', '%']]],
    [format.formatWholePercent('0'), [['0', '%']]],
    [format.formatWholePercent('1500'), [['1500', '%']]],
  ],
  formatPercentagePoints: [
    [format.formatPercentagePoints('0.07'), [['7', 'pp']]],
    [format.formatPercentagePoints('-0.0123'), [['-1.2', 'pp']]],
    [format.formatPercentagePoints('0'), [['0', 'pp']]],
    [format.formatPercentagePoints('12.3456'), [['1234.6', 'pp']]],
  ],
  formatPercentagePointsFine: [
    [format.formatPercentagePointsFine('0.029669'), [['2.967', 'pp']]],
    [format.formatPercentagePointsFine('-0.0006'), [['-0.06', 'pp']]],
    [format.formatPercentagePointsFine('0'), [['0', 'pp']]],
    [format.formatPercentagePointsFine('10'), [['1000', 'pp']]],
  ],
  formatDays: [
    [format.formatDays('48'), [['48', 'dager']]],
    [format.formatDays('-3.5'), [['-4', 'dager']]],
    [format.formatDays('0'), [['0', 'dager']]],
    [format.formatDays('1234.4'), [['1234', 'dager']]],
    [format.formatDays('1'), [['1', 'dager']]],
    [format.formatDays('-0.6'), [['-1', 'dager']]],
  ],
  formatDaysNumber: [
    [format.formatDaysNumber('48'), [['48', null]]],
    [format.formatDaysNumber('-3'), [['-3', null]]],
    [format.formatDaysNumber('0'), [['0', null]]],
    [format.formatDaysNumber('1500'), [['1500', null]]],
  ],
  formatTurnover: [
    [format.formatTurnover('2.85'), [['2.85', null]]],
    [format.formatTurnover('-0.125'), [['-0.13', null]]],
    [format.formatTurnover('0'), [['0', null]]],
    [format.formatTurnover('1234.567'), [['1234.57', null]]],
  ],
  formatMultiple: [
    [format.formatMultiple('6.5'), [['6.5', null]]],
    [format.formatMultiple('-2.25'), [['-2.3', null]]],
    [format.formatMultiple('0'), [['0', null]]],
    [format.formatMultiple('1234.56'), [['1234.6', null]]],
  ],
  formatBandFactor: [
    [format.formatBandFactor('0.33'), [['0.33', null]]],
    [format.formatBandFactor('-0.5'), [['-0.5', null]]],
    [format.formatBandFactor('0'), [['0', null]]],
    [format.formatBandFactor('1000'), [['1000', null]]],
  ],
  // A count is never negative (formatCount throws).
  formatCount: [
    [format.formatCount(1036), [['1036', null]]],
    [format.formatCount(0), [['0', null]]],
    [format.formatCount(1234567), [['1234567', null]]],
  ],
  // An orgnr is nine digits and never negative or zero; it reads as one grouped number.
  formatOrgnr: [[format.formatOrgnr('912345678'), [['912345678', null]]]],
  // A date reads as its day and its year (Design Notes).
  formatReadDate: [
    [format.formatReadDate(new Date('2026-10-02T23:30:00Z')), [['3', null], ['2026', null]]],
    [format.formatReadDate(new Date('2026-12-31T12:00:00Z')), [['31', null], ['2026', null]]],
  ],
};

/** The exports whose cases need not hold a negative, zero and ≥ 1 000 value, and why (in CASES). */
const NOT_SIGNED = new Set<NumberText>(['formatCount', 'formatOrgnr', 'formatReadDate']);

describe('format.ts is the parser’s oracle (action 11)', () => {
  it('every export of format.ts is classified', () => {
    const classified: string[] = [...NUMBER_TEXT, ...VALUES, ...NO_NUMBER];
    expect(new Set(classified).size).toBe(classified.length);
    expect(Object.keys(format).sort()).toEqual([...classified].sort());
    expect(VALUES).toHaveLength(6);
    for (const name of VALUES) expect(format[name]('1.5'), name).toBeInstanceOf(Decimal);
    expect(format.formatKommune('PORSANGER - PORSÁŊGU - PORSANKI')).not.toMatch(/\p{N}/u);
    expect(format.lowerFirst('Bransje')).not.toMatch(/\p{N}/u);
  });

  it('every number-text export has cases, with a negative, a zero and a value of at least 1 000 where it takes them', () => {
    expect(Object.keys(CASES).sort()).toEqual([...NUMBER_TEXT].sort());
    const signed = NUMBER_TEXT.filter((name) => !NOT_SIGNED.has(name));
    expect(signed).toHaveLength(NUMBER_TEXT.length - NOT_SIGNED.size);
    for (const name of signed) {
      const values = CASES[name].flatMap(([, expected]) => expected.map(([value]) => new Decimal(value)));
      expect(values.some((value) => value.isNegative() && !value.isZero()), `${name}: a negative`).toBe(true);
      expect(values.some((value) => value.isZero()), `${name}: zero`).toBe(true);
      expect(values.some((value) => value.abs().gte(1000)), `${name}: at least 1 000`).toBe(true);
    }
  });

  const cases = NUMBER_TEXT.flatMap((name) => CASES[name].map(([output, expected]) => [name, output, expected] as const));
  it('the parser reads every number string format.ts writes: the cases are there', () => {
    expect(cases.length).toBeGreaterThanOrEqual(NUMBER_TEXT.length);
  });
  it.each(cases)('the parser reads every number string format.ts writes: %s «%s»', (_name, output, expected) => {
    const tokens = readNumbers(output);
    const read = tokens.map((token) => (token.kind === 'number' ? [token.value.toString(), token.unit] : ['unreadable', token.text]));
    expect(read).toEqual(expected.map(([value, unit]) => [new Decimal(value).toString(), unit]));
  });

  const single = cases.filter(([, , expected]) => expected.length === 1);
  it('a single number’s token is the whole string, its sign and its unit included', () => {
    expect(single.length).toBe(cases.length - CASES.formatReadDate.length);
    for (const [name, output] of single) expect(readNumbers(output).map((token) => token.text), name).toEqual([output]);
  });
});

/** What writes each kind of slot number on the page, and exact values to write: ties and negatives included. */
const WRITERS: Readonly<Record<SlotNumberKind, { readonly write: (value: string) => string; readonly values: readonly string[] }>> = {
  percent: { write: format.formatPercent, values: ['0.134', '0.0015', '-0.0015', '0.00049', '0', '12.3456'] },
  days: { write: format.formatDays, values: ['48.5', '-48.5', '0.4', '0', '1234.4', '1', '0.6', '-1.4'] },
  turnover: { write: format.formatTurnover, values: ['2.845', '-2.845', '2.8449', '0', '1234.005'] },
  kroner: { write: format.formatKronerExact, values: ['150', '-150', '149.9', '0', '212509612.3', '-99950.5'] },
  placement: { write: format.formatWholePercent, values: ['61.5', '0.5', '66.4', '0', '100'] },
  integer: { write: (value) => format.formatCount(Number(value)), values: ['0', '23', '1036', '2025'] },
};

describe('decision 12: the precision table', () => {
  it('has exactly the six kinds, each with a writer', () => {
    expect(Object.keys(SLOT_PRECISION).sort()).toEqual(['days', 'integer', 'kroner', 'percent', 'placement', 'turnover']);
    expect(Object.keys(WRITERS).sort()).toEqual(Object.keys(SLOT_PRECISION).sort());
  });

  const rows = (Object.keys(WRITERS) as SlotNumberKind[]).flatMap((kind) => WRITERS[kind].values.map((value) => [kind, value] as const));
  it('the precision table matches format.ts: the rows are there', () => {
    expect(rows).toHaveLength(34);
  });
  it.each(rows)('the precision table matches format.ts: %s %s', (kind, value) => {
    const written = WRITERS[kind].write(value);
    const tokens = readNumbers(written);
    expect(tokens).toHaveLength(1);
    const token = narrow(tokens[0] ?? { kind: 'none' }, 'number', written);
    expect(token).toMatchObject({ text: written, unit: SLOT_PRECISION[kind].unit });
    expect(token.value.toString()).toBe(shownSlotNumber(kind, new Decimal(value)).toString());
  });

  it('the year slot, written with String(...), reads at the integer precision', () => {
    const tokens = readNumbers(String(2025));
    expect(tokens).toHaveLength(1);
    expect(tokens[0]).toMatchObject({ kind: 'number', unit: SLOT_PRECISION.integer.unit });
  });
});
