// The figure test's number reader (Story 4.2, Boundaries "The parser"): the
// formats it reads, the model variants, ranges, and what it must refuse to
// read. format-coverage.test.ts reads every string format.ts writes.
import { describe, expect, it } from 'vitest';
import { readNumbers, type NumberToken } from '../../src/explanation/number-parser.ts';

const NBSP = '\u00a0';
const NNBSP = '\u202f';
const MINUS = '\u2212';

type Read = { readonly kind: NumberToken['kind']; readonly text: string; readonly value?: string; readonly unit?: string | null };

function read(text: string): Read[] {
  return readNumbers(text).map((token) =>
    token.kind === 'number'
      ? { kind: token.kind, text: token.text, value: token.value.toString(), unit: token.unit }
      : { kind: token.kind, text: token.text },
  );
}

const number = (text: string, value: string, unit: string | null): Read => ({ kind: 'number', text, value, unit });
const unreadable = (text: string): Read => ({ kind: 'unreadable', text });

describe('the variants (matrix "Variants")', () => {
  it.each([
    ['hyphen-minus', `-501${NBSP}428${NBSP}kr`, '-501428', 'kr'],
    ['U+2212 minus', `${MINUS}501${NBSP}428${NBSP}kr`, '-501428', 'kr'],
    ['regular spaces', '1 170 000 kr', '1170000', 'kr'],
    ['U+202F', `1${NNBSP}170${NNBSP}000${NNBSP}kr`, '1170000', 'kr'],
    ['U+00A0', `1${NBSP}170${NBSP}000${NBSP}kr`, '1170000', 'kr'],
    ['kr before', 'kr 1 170 000', '1170000', 'kr'],
    ['percent, two decimals', `8,02${NBSP}%`, '8.02', '%'],
    ['percent, no space', '8,02%', '8.02', '%'],
    ['turnover', '2,85', '2.85', null],
    ['plus', `+1${NBSP}019${NBSP}571${NBSP}kr`, '1019571', 'kr'],
    ['millions', `16,7${NBSP}mill.${NBSP}kr`, '16.7', 'mill. kr'],
    ['percentage points', `${MINUS}0,060${NBSP}pp`, '-0.06', 'pp'],
    ['days', `48${NBSP}dager`, '48', 'dager'],
    ['a unit in capitals', 'Kr 5', '5', 'kr'],
  ])('%s: «%s»', (_label, written, value, unit) => {
    expect(read(written)).toEqual([number(written, value, unit)]);
  });

  it('a token spans its sign and its unit, inside a sentence', () => {
    const written = `${MINUS}2${NBSP}125${NBSP}096${NBSP}kr`;
    const sentence = `Gapet er ${written} per år.`;
    const tokens = readNumbers(sentence);
    expect(tokens).toHaveLength(1);
    expect(tokens[0]).toMatchObject({ kind: 'number', start: 'Gapet er '.length, end: 'Gapet er '.length + written.length });
  });
});

describe('ranges, groups and words', () => {
  it('a hyphen between digits is a range', () => {
    expect(read(`18-49${NBSP}dager`)).toEqual([number('18', '18', null), number(`49${NBSP}dager`, '49', 'dager')]);
    expect(read(`18–49${NBSP}dager`)).toEqual([number('18', '18', null), number(`49${NBSP}dager`, '49', 'dager')]);
    expect(read(`18${MINUS}49`)).toEqual([number('18', '18', null), number('49', '49', null)]);
  });

  it('a sign not right after a digit is a sign', () => {
    expect(read('fra -5 til 3')).toEqual([number('-5', '-5', null), number('3', '3', null)]);
    expect(read(`18 ${MINUS}49`)).toEqual([number('18', '18', null), number(`${MINUS}49`, '-49', null)]);
  });

  it('groups are three digits after a leading group of one to three', () => {
    expect(read('13 545')).toEqual([number('13 545', '13545', null)]);
    expect(read('2025 123')).toEqual([number('2025', '2025', null), number('123', '123', null)]);
    expect(read('18 49')).toEqual([number('18', '18', null), number('49', '49', null)]);
    expect(read('1 2345')).toEqual([number('1', '1', null), number('2345', '2345', null)]);
    expect(read(`1${NBSP}234,6`)).toEqual([number(`1${NBSP}234,6`, '1234.6', null)]);
  });

  it('a date reads as its day and its year', () => {
    expect(read('3. okt. 2026')).toEqual([number('3', '3', null), number('2026', '2026', null)]);
  });

  it('a word unit is a unit only as a whole word', () => {
    expect(read('5 kronerne')).toEqual([number('5', '5', null)]);
    expect(read('5 dagers frist')).toEqual([number('5', '5', null)]);
    expect(read('i 5 ppm')).toEqual([number('5', '5', null)]);
  });

  it('a comma or full stop not between digits ends the number', () => {
    expect(read('1, 2 og 3.')).toEqual([number('1', '1', null), number('2', '2', null), number('3', '3', null)]);
  });

  it('text with no number reads as nothing', () => {
    expect(read('Driftsmarginen ligger under medianen, i prosent.')).toEqual([]);
    expect(read('kr og \u2212 og %')).toEqual([]);
  });
});

describe('magnitudes and currency words beside a number are its unit (review R8)', () => {
  it.each([
    ['mrd.', '5 mrd.', 'mrd'],
    ['mrd', '5 mrd', 'mrd'],
    ['mill', '5 mill', 'mill'],
    ['mill.', '5 mill.', 'mill'],
    ['mrd. kr', `5 mrd.${NBSP}kr`, 'mrd. kr'],
    ['MNOK', '5 MNOK', 'MNOK'],
    ['NOK', '5 NOK', 'NOK'],
    ['nok, in lower case', '5 nok', 'NOK'],
    ['kroner', '5 kroner', 'kroner'],
    ['‰', '5 ‰', '‰'],
    ['promille', '5 promille', '‰'],
    ['Promille, capitalised', '5 Promille', '‰'],
  ])('%s: «%s» is one token with its unit', (_label, written, unit) => {
    expect(read(written)).toEqual([number(written, '5', unit)]);
  });

  it('only as a whole word: «millioner» and «nokså» are no unit', () => {
    expect(read('5 millioner')).toEqual([number('5', '5', null)]);
    expect(read('5 nokså')).toEqual([number('5', '5', null)]);
  });
});

describe('an en dash or «±» before a digit is a sign (review R9)', () => {
  it('right before a digit, with no digit before it', () => {
    expect(read('fra –5 til 3')).toEqual([number('–5', '-5', null), number('3', '3', null)]);
    expect(read('±5 kr')).toEqual([number('±5 kr', '5', 'kr')]);
  });

  it('between two digits an en dash is still a range', () => {
    expect(read('18–49')).toEqual([number('18', '18', null), number('49', '49', null)]);
  });
});

describe('fail closed: what is not a number we write is unreadable', () => {
  it.each([
    ['a digit of another script', '٣', '٣'],
    ['a superscript', '²', '²'],
    ['a superscript after digits', '10²', '10²'],
    ['a full-width digit', '３', '３'],
    ['a digit glued to a letter before it', 'Q4', '4'],
    ['kr glued to the digits', 'kr1 170 000', '1 170 000'],
    ['a letter glued to the digits', '3a', '3a'],
    ['a leading zero', '007', '007'],
    ['a decimal point', `8.02${NBSP}%`, '8.02'],
    ['a dot as thousands separator', '1.000', '1.000'],
    ['two decimal commas', '1,2,3', '1,2,3'],
    ['kr before, another unit after', 'kr 5 %', 'kr 5'],
  ])('%s: «%s»', (_label, written, token) => {
    expect(read(written)).toEqual([unreadable(token)]);
  });

  it('every \\p{N} character lies inside a token', () => {
    const texts = [
      `Gapet er ${MINUS}2${NBSP}125${NBSP}096${NBSP}kr per år, ٣ ganger ² og ½ av 10²`,
      'Q4 3a 007 1.000 1,2,3 kr 5 % 18-49 dager',
      '3. okt. 2026 ⅓ 𝟑 Ⅻ',
    ];
    expect(texts).toHaveLength(3);
    for (const text of texts) {
      const tokens = readNumbers(text);
      const covered = (at: number) => tokens.some((token) => token.start <= at && at < token.end);
      const numeric = [...text.matchAll(/\p{N}/gu)];
      expect(numeric.length, text).toBeGreaterThan(0);
      for (const match of numeric) expect(covered(match.index), `${match[0]} in ${text}`).toBe(true);
    }
  });
});
