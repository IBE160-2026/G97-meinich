// The figure test (Story 4.2; FR-53): one test per matrix row and per
// reason, against the hand-made analysis of test/fixtures/figure-test/.
// known-bad.test.ts runs the committed sets.
import { describe, expect, it } from 'vitest';
import { figureTest, type FigureTestOptions, type StoredTemplate } from '../../src/explanation/figure-test.ts';
import type { ExplanationAnalysis } from '../../src/analysis/explanation-payload.ts';
import { WITHOUT_DIGIT_CHECK, buildAnalysis, storedRow, type SlotPatch } from './figure-fixture.ts';

const NBSP = '\u00a0';
const NNBSP = '\u202f';
const MINUS = '\u2212';

const ANALYSIS = buildAnalysis();

/** The figure test of `template` as an explained row of the fixture analysis (patched), with `row` overrides. */
function check(
  template: string | null,
  options: { readonly row?: Partial<StoredTemplate>; readonly slots?: SlotPatch; readonly analysis?: ExplanationAnalysis | null; readonly test?: FigureTestOptions } = {},
) {
  const analysis = buildAnalysis(options.slots);
  const row = storedRow(template, analysis, options.row);
  return figureTest(row, options.analysis === undefined ? analysis : options.analysis, 'demo', options.test);
}
const fails = (reason: string) => ({ kind: 'fail', reason });
const PASS = { kind: 'pass' };

describe('a passing text', () => {
  it('a template whose every number is its slot passes', () => {
    expect(check('Driftsmarginen i {{aar}} er {{driftsmargin.egen}}, og gapet er {{driftsmargin.gap}} per år.')).toEqual(PASS);
  });
});

describe('the order of checks is fixed: the first failure is the reason', () => {
  it('a row failing several checks gets the first', () => {
    const template = 'Tre av {{ebitda.egen}} er 5 under medianen.';
    expect(check(template, { row: { status: 'failed' } })).toEqual(fails('not_explained'));
    expect(check(template, { analysis: null })).toEqual(fails('no_analysis'));
    expect(check(template, { row: { dataset: 'full', filing_year: 2024 } })).toEqual(fails('dataset_mismatch'));
    expect(check(template, { row: { filing_year: 2024 } })).toEqual(fails('filing_year_mismatch'));
    expect(check(template)).toEqual(fails('slot_not_in_analysis'));
  });
});

describe('a row without an analysis (decision 11)', () => {
  it.each(['not in the dataset', 'no filing', 'an empty group'])('a row without an analysis: %s', () => {
    // Each of the three leaves the company with no ExplanationAnalysis; the loader and pnpm explain pass null.
    expect(check('Driftsmarginen er {{driftsmargin.egen}}.', { analysis: null })).toEqual(fails('no_analysis'));
  });
});

describe('company, year and dataset', () => {
  it('another company’s analysis', () => {
    const other = buildAnalysis({}, 'another-fixture-subject');
    expect(other.digest).not.toBe(ANALYSIS.digest);
    const row = storedRow('Driftsmarginen er {{driftsmargin.egen}}.', other);
    expect(figureTest(row, ANALYSIS, 'demo')).toEqual(fails('digest_mismatch'));
  });

  it('another year: the row’s filing_year is not the analysis’s', () => {
    expect(check('I {{aar}}.', { row: { filing_year: 2024 } })).toEqual(fails('filing_year_mismatch'));
  });

  it('another year: the aar slot’s value is not the row’s filing_year', () => {
    expect(check('I {{aar}}.', { slots: { aar: { text: '2024', value: '2024' } } })).toEqual(fails('filing_year_mismatch'));
  });

  it('another year: the analysis’s own year is not the row’s, though the aar slot agrees with the row', () => {
    expect(check('I {{aar}}.', { slots: { aar: { text: '2024', value: '2024' } }, row: { filing_year: 2024 } })).toEqual(
      fails('filing_year_mismatch'),
    );
  });

  it('another dataset', () => {
    expect(check('I {{aar}}.', { row: { dataset: 'full' } })).toEqual(fails('dataset_mismatch'));
  });
});

describe('unreadable means fail (decision 5): one test per reason', () => {
  it('not_explained: a failed or pending row, or an empty template', () => {
    expect(check(null, { row: { status: 'failed' } })).toEqual(fails('not_explained'));
    expect(check(null, { row: { status: 'pending' } })).toEqual(fails('not_explained'));
    expect(check('  ', { row: { slot_ids: [] } })).toEqual(fails('not_explained'));
  });

  it('slot_not_in_analysis: a slot id not in today’s table', () => {
    expect(check('{{vekst.egen}}')).toEqual(fails('slot_not_in_analysis'));
    expect(check('{{aar}}', { row: { slot_ids: ['aar', 'vekst.egen'] } })).toEqual(fails('slot_not_in_analysis'));
  });

  it('slot_ids_mismatch: slot_ids differs from the template’s references', () => {
    expect(check('{{aar}} og {{antall}}', { row: { slot_ids: ['aar'] } })).toEqual(fails('slot_ids_mismatch'));
    expect(check('{{aar}} og {{antall}}', { row: { slot_ids: ['antall', 'aar'] } })).toEqual(fails('slot_ids_mismatch'));
    expect(check('{{aar}}', { row: { slot_ids: null } })).toEqual(fails('slot_ids_mismatch'));
  });

  it('template_refused: parseTemplate refuses the template', () => {
    expect(check('Driftsmarginen er {{driftsmargin.egen} i {{aar}}.')).toEqual(fails('template_refused'));
    expect(check('Gapet er 5 kr og {{driftsmargin.gap}}.')).toEqual(fails('template_refused'));
  });

  it('number_across_slot: a number crosses a slot’s edge', () => {
    expect(check('{{aar}}{{antall}}')).toEqual(fails('number_across_slot'));
  });

  it('slot_value_mismatch: a slot’s text does not read as its value', () => {
    expect(check('{{driftsmargin.median}}', { slots: { 'driftsmargin.median': { text: `4,3${NBSP}%` } } })).toEqual(
      fails('slot_value_mismatch'),
    );
  });
});

describe('slot text and value (decision 12)', () => {
  it.each([
    ['a percent rounded the wrong way', 'driftsmargin.median', `4,1${NBSP}%`],
    ['a gap one krone off', 'driftsmargin.gap', `1${NBSP}234${NBSP}568${NBSP}kr`],
    ['days written as percent', 'lgd.egen', `18${NBSP}%`],
    ['a turnover at one decimal', 'oml.egen', '0,7'],
    ['a placement at one decimal', 'driftsmargin.plassering', `16,7${NBSP}%`],
    ['a count that is not the value', 'antall', '13 sammenlignbare'],
    ['a direction word holding a number', 'driftsmargin.retning', `under medianen med 9${NBSP}%`],
    ['a figure slot with no number', 'driftsmargin.egen', 'under medianen'],
  ])('a slot whose text is not its value: %s', (_label, id, text) => {
    // «bedre enn» before every slot, so parseTemplate's placement rule passes the placement case.
    expect(check(`Selskapet gjør det bedre enn {{${id}}}.`, { slots: { [id]: { text } } })).toEqual(fails('slot_value_mismatch'));
  });

  it('0,134 written as «13 %» is refused', () => {
    const slots = { 'driftsmargin.beste': { text: `13${NBSP}%`, value: '0.134' } };
    expect(check('Grensen for beste fjerdedel er {{driftsmargin.beste}}.', { slots })).toEqual(fails('slot_value_mismatch'));
    // At its precision, one decimal of percent, the same value passes.
    expect(check('Grensen for beste fjerdedel er {{driftsmargin.beste}}.', { slots: { 'driftsmargin.beste': { text: `13,4${NBSP}%`, value: '0.134' } } })).toEqual(PASS);
  });
});

describe('numbers outside a slot', () => {
  // A digit outside a slot is first refused by parseTemplate (step 8). With that check switched off, the figure
  // test's own reading still refuses it: what a weakened template check would let through (Boundaries).
  it.each([
    ['hyphen-minus', `-501${NBSP}428${NBSP}kr`],
    ['U+2212 minus', `${MINUS}501${NBSP}428${NBSP}kr`],
    ['regular spaces', '1 170 000 kr'],
    ['U+202F', `1${NNBSP}170${NNBSP}000${NNBSP}kr`],
    ['kr before', 'kr 1 170 000'],
    ['percent, two decimals', `8,02${NBSP}%`],
    ['turnover', '2,85'],
  ])('a variant outside a slot is refused: %s «%s»', (_label, variant) => {
    const template = `Gapet er ${variant}, og driftsmarginen er {{driftsmargin.egen}}.`;
    expect(check(template)).toEqual(fails('template_refused'));
    expect(check(template, { test: WITHOUT_DIGIT_CHECK })).toEqual(fails('number_outside_slot'));
  });

  it('a numeric character that is no readable number', () => {
    expect(check('Driftsmarginen er {{driftsmargin.egen}}, per m².')).toEqual(fails('unreadable_number'));
    // «٣» is a decimal digit (Nd), refused by parseTemplate first; without that check it is unreadable.
    expect(check('Driftsmarginen er {{driftsmargin.egen}} og ٣.')).toEqual(fails('template_refused'));
    expect(check('Driftsmarginen er {{driftsmargin.egen}} og ٣.', { test: WITHOUT_DIGIT_CHECK })).toEqual(fails('unreadable_number'));
  });

  it.each([
    ['a minus before the slot', `Gapet er ${MINUS}{{driftsmargin.gap}} per år.`],
    ['«kr» before the slot', 'Gapet er kr {{driftsmargin.gap}} per år.'],
    ['two slots touching', 'Tallene er {{aar}}{{antall}}.'],
  ])('a sign or unit beside a slot crosses its edge: %s', (_label, template) => {
    expect(check(template)).toEqual(fails('number_across_slot'));
  });

  it('a slot followed by a hyphenated word keeps its number on its span', () => {
    expect(check('{{aar}}-tallene viser driftsmargin på {{driftsmargin.egen}}.')).toEqual(PASS);
  });
});

describe('number words (decision 4)', () => {
  it.each([
    ['«tre»', 'Selskapet er blant de tre beste, med {{driftsmargin.egen}}.'],
    ['«to»', 'Det er to kapitalgap, og {{oml.gap}} er {{oml.rang}}.'],
    ['«fire»', 'I fire av nøkkeltallene er selskapet svakere; driftsmarginen er {{driftsmargin.egen}}.'],
    ['«To» at a sentence start', 'To nøkkeltall er svake. Driftsmarginen er {{driftsmargin.egen}}.'],
  ])('number words: %s as a word of its own is refused', (_label, template) => {
    expect(check(template)).toEqual(fails('number_word'));
  });

  it.each([
    ['«beste fjerdedel»', 'Grensen for beste fjerdedel er {{driftsmargin.beste}}.'],
    ['«totalkapitalrentabilitet»', 'Totalkapitalrentabilitet er {{totalkapitalrentabilitet.egen}}.'],
    ['«tredje største kapitalgapet»', 'Det tredje største kapitalgapet er ikke med.'],
    ['«i prosent»', 'Driftsmarginen i prosent er {{driftsmargin.egen}}.'],
  ])('number words: %s passes', (_label, template) => {
    expect(check(template)).toEqual(PASS);
  });
});

describe('direction (decision 3)', () => {
  it.each([
    ['«under medianen»', 'Driftsmarginen ligger under medianen, med {{driftsmargin.egen}}.'],
    ['«over medianen»', 'Totalkapitalrentabiliteten ligger over medianen.'],
    ['«lik medianen», in capitals', 'Oml er LIK MEDIANEN.'],
  ])('a direction phrase outside its slot: %s', (_label, template) => {
    expect(check(template)).toEqual(fails('direction_outside_slot'));
  });

  it('the direction slot itself passes, and «høyere» before it is left to Story 4.3', () => {
    expect(check('Driftsmarginen ligger {{driftsmargin.retning}}.')).toEqual(PASS);
    expect(check('Driftsmarginen er høyere og ligger {{driftsmargin.retning}}.')).toEqual(PASS);
  });
});
