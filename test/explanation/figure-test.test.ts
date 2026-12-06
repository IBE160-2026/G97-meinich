// The figure test (Story 4.2; FR-53): one test per matrix row and per
// reason, against the hand-made analysis of test/fixtures/figure-test/.
// known-bad.test.ts runs the committed sets.
import { describe, expect, it } from 'vitest';
import { figureTest, type StoredTemplate } from '../../src/explanation/figure-test.ts';
import type { ExplanationAnalysis } from '../../src/analysis/explanation-payload.ts';
import nb from '../../src/messages/nb.json' with { type: 'json' };
import { NUMBER_WORDS, numberWordsIn } from '../../src/explanation/number-words.ts';
import { buildAnalysis, readFixture, type KnownGood, storedRow, type SlotPatch } from './figure-fixture.ts';

const knownGood = readFixture<{ readonly cases: readonly KnownGood[] }>('known-good.json');

const NBSP = '\u00a0';
const NNBSP = '\u202f';
const MINUS = '\u2212';

const ANALYSIS = buildAnalysis();

/** The figure test of `template` as an explained row of the fixture analysis (patched), with `row` overrides. */
function check(
  template: string | null,
  options: { readonly row?: Partial<StoredTemplate>; readonly slots?: SlotPatch; readonly analysis?: ExplanationAnalysis | null } = {},
) {
  const analysis = buildAnalysis(options.slots);
  const row = storedRow(template, analysis, options.row);
  return figureTest(row, options.analysis === undefined ? analysis : options.analysis, 'demo');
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
  it('not_explained: a failed row, or an empty template', () => {
    expect(check(null, { row: { status: 'failed' } })).toEqual(fails('not_explained'));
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
    expect(check('Selskapet plasserer seg på {{driftsmargin.plassering}}.')).toEqual(fails('template_refused'));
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
  // The figure test's own reading refuses these before parseTemplate runs (template_refused is last).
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
    expect(check(template)).toEqual(fails('number_outside_slot'));
  });

  it('a numeric character that is no readable number', () => {
    expect(check('Driftsmarginen er {{driftsmargin.egen}}, per m².')).toEqual(fails('unreadable_number'));
    // «٣» is a decimal digit of another script: the reader reads only 0–9 as a number, so «٣» is an
    // unreadable token, and unreadable_number (9th) comes before number_outside_slot (10th).
    expect(check('Driftsmarginen er {{driftsmargin.egen}} og ٣.')).toEqual(fails('unreadable_number'));
    expect(check('Driftsmarginen er {{driftsmargin.egen}} og ３.')).toEqual(fails('unreadable_number'));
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

describe('a malformed template gives a reason and never throws (Spec Change Log, 2026-11-27)', () => {
  // Each expected reason read from the fixed order, by hand, for an explained row of the fixture analysis
  // with slot_ids [] (steps 1–5 pass: explained, an analysis, demo, its digest and its year):
  // - «»: blank, so step 1, not_explained.
  // - «{{», «}}», «{{a»: no `{{id}}` reference, so steps 6–7 pass (no id; slot_ids [] = []); the filled text is the
  //   template itself, with no number, number word or direction phrase (8–13); parseTemplate finds a brace left
  //   over: step 14, template_refused.
  // - «{{}}»: the reference `{{}}` names the id "", which no slot has: step 6, slot_not_in_analysis.
  // - «{{{a}}}»: `{{` at 0 cannot close (a `{` follows), so the reference is `{{a}}` at 1, id "a": step 6.
  // - «{{a.gap}}}»: the reference `{{a.gap}}`, id "a.gap", no such slot: step 6.
  const MALFORMED = [
    ['', 'not_explained'],
    ['{{', 'template_refused'],
    ['}}', 'template_refused'],
    ['{{a', 'template_refused'],
    ['{{}}', 'slot_not_in_analysis'],
    ['{{{a}}}', 'slot_not_in_analysis'],
    ['{{a.gap}}}', 'slot_not_in_analysis'],
  ] as const;

  it.each(MALFORMED)('«%s» → %s', (template, reason) => {
    const row = storedRow(template, ANALYSIS, { slot_ids: [] });
    expect(() => figureTest(row, ANALYSIS, 'demo')).not.toThrow();
    expect(figureTest(row, ANALYSIS, 'demo')).toEqual(fails(reason));
  });
});

describe('review R8–R10: what sits beside a slot, and text in another normal form', () => {
  it.each([
    ['«mrd.» after a unitless slot', 'Omløpshastigheten er {{oml.egen}} mrd.'],
    ['«mill» after a unitless slot', 'Omløpshastigheten er {{oml.egen}} mill i året.'],
    ['«MNOK» after a unitless slot', 'Omløpshastigheten er {{oml.egen}} MNOK.'],
    ['«promille» after a unitless slot', 'Omløpshastigheten er {{oml.egen}} promille.'],
    ['an en dash before a gap slot', 'Gapet er –{{driftsmargin.gap}} per år.'],
    ['«±» before a gap slot', 'Gapet er ±{{driftsmargin.gap}} per år.'],
  ])('a magnitude or sign beside a slot crosses its edge: %s', (_label, template) => {
    expect(check(template)).toEqual(fails('number_across_slot'));
  });

  it('a number word in NFD form is still refused', () => {
    const nfd = 'åtte'.normalize('NFD');
    expect(nfd).not.toBe('åtte');
    expect(check(`Det er ${nfd} gap, og driftsmarginen er {{driftsmargin.egen}}.`)).toEqual(fails('number_word'));
  });
});

describe('compound and inflected number words (decision 13)', () => {
  it.each([
    ['«tjuetre», a compound', 'Det er tjuetre gap, og driftsmarginen er {{driftsmargin.egen}}.'],
    ['«tohundre», a compound', 'Gapet gjelder tohundre selskaper; driftsmarginen er {{driftsmargin.egen}}.'],
    ['«trettifem», a compound', 'Trettifem selskaper har lavere margin enn {{driftsmargin.egen}}.'],
    ['«doblet», an inflection', 'Gapet er doblet, og driftsmarginen er {{driftsmargin.egen}}.'],
    ['«dobbelte», an inflection', 'Gapet er det dobbelte av {{lgd.gap}}.'],
    ['«halvert», an inflection', 'Kapitalgapet er halvert til {{lgd.gap}}.'],
    ['«tredjedel», a fraction', 'En tredjedel av gruppen ligger over {{driftsmargin.median}}.'],
    ['«fjerdedel», a fraction', 'Driftsmarginen er en fjerdedel av {{driftsmargin.beste}}.'],
  ])('compound and inflected number words: %s is refused', (_label, template) => {
    expect(check(template)).toEqual(fails('number_word'));
  });

  it('«beste fjerdedel» passes, «en fjerdedel av selskapene» is refused', () => {
    expect(check('Grensen for beste fjerdedel er {{driftsmargin.beste}}.')).toEqual(PASS);
    expect(check('Grensen for Beste  fjerdedel er {{driftsmargin.beste}}.')).toEqual(PASS);
    expect(check('En fjerdedel av selskapene har mer enn {{driftsmargin.beste}}.')).toEqual(fails('number_word'));
    expect(check('Den beste fjerdedel og en fjerdedel til ligger over {{driftsmargin.median}}.')).toEqual(fails('number_word'));
  });

  // Story 4.3a, decision 7 (Meinich, 2026-11-28; PR #93): the list gets stricter, never looser. «toårig» and
  // «fireårig» are refused by the closed suffix rule, «trefjerdedeler» by the compound rule over a new word.
  it.each([
    ['«toårig», a suffix', 'Selskapet har en toårig vekst, og driftsmarginen er {{driftsmargin.egen}}.'],
    ['«fireårig», a suffix', 'En fireårig periode ligger bak driftsmarginen på {{driftsmargin.egen}}.'],
    ['«tredobbelt», a suffix', 'Gapet er tredobbelt så stort som {{lgd.gap}}.'],
    ['«tidel», a suffix', 'Gapet er en tidel av {{driftsmargin.gap}}.'],
    ['«en tredel»', 'En tredel av gruppen ligger over {{driftsmargin.median}}.'],
    ['«tredeler»', 'Tredeler av gruppen ligger over {{driftsmargin.median}}.'],
    ['«tredjedeler»', 'Tredjedeler av gruppen ligger over {{driftsmargin.median}}.'],
    ['«fjerdedeler»', 'Fjerdedeler av gruppen ligger over {{driftsmargin.median}}.'],
    ['«dobbel»', 'Selskapet har en dobbel fordel; driftsmarginen er {{driftsmargin.egen}}.'],
    ['«trefjerdedeler», a compound', 'Trefjerdedeler av gruppen ligger over {{driftsmargin.median}}.'],
    ['«dusin»', 'Et dusin selskaper ligger over {{driftsmargin.median}}.'],
    ['«kvart»', 'Gapet er et kvart prosentpoeng under {{driftsmargin.median}}.'],
    ['«hundrevis»', 'Hundrevis av selskaper ligger over {{driftsmargin.median}}.'],
    ['«tusenvis»', 'Tusenvis av kroner skiller driftsmarginen på {{driftsmargin.egen}}.'],
  ])('number words of PR #93: %s is refused', (_label, template) => {
    expect(check(template)).toEqual(fails('number_word'));
  });

  // Review R18: inflections that passed before they were listed.
  it.each([
    ['«tredjedels»', 'En tredjedels andel av gruppen ligger over {{driftsmargin.median}}.'],
    ['«fjerdedels»', 'Selskapet har en fjerdedels margin av {{driftsmargin.beste}}.'],
    ['«halvdelen»', 'Halvdelen av gruppen ligger over {{driftsmargin.median}}.'],
    ['«trippel»', 'Gapet er en trippel av {{lgd.gap}}.'],
    ['«dusinet»', 'Dusinet av selskaper ligger over {{driftsmargin.median}}.'],
  ])('number words of review R18: %s is refused', (_label, template) => {
    expect(check(template)).toEqual(fails('number_word'));
  });

  // «tredel» and «tredeler» are also refused through the suffix rule (tre + del, tre + deler), so their cases above
  // pass without the entries; the decision lists them as words, and this holds them in the list.
  it('number words of PR #93: the nine new words are listed', () => {
    for (const word of ['dobbel', 'tredel', 'tredeler', 'fjerdedeler', 'tredjedeler', 'dusin', 'kvart', 'hundrevis', 'tusenvis']) {
      expect(NUMBER_WORDS).toContain(word);
    }
  });

  it('number words of PR #93: a suffix outside the closed list, or no number word before it, passes', () => {
    expect(numberWordsIn('todelt fordel andel avdeling kvartil årig del')).toEqual([]);
  });

  it('«totalkapitalrentabilitet», which begins with «to», passes', () => {
    expect(numberWordsIn('totalkapitalrentabilitet')).toEqual([]);
    expect(check('Totalkapitalrentabiliteten er {{totalkapitalrentabilitet.egen}}.')).toEqual(PASS);
  });

  it('decision 4 is unchanged: a model text with «tre nøkkeltall» is refused', () => {
    expect(check('Tre nøkkeltall er svake, blant dem driftsmarginen på {{driftsmargin.egen}}.')).toEqual(fails('number_word'));
  });

  // The page writes a few fixed numbers in words in its own copy; the model may not (decision 4). Those, and
  // only those, are the expected hits: one entry per text, its nb.json key and the word. A new hit (a false
  // refusal by the rule, or new copy) and a hit that disappears both fail. Only words themselves in
  // NUMBER_WORDS may stand here (Meinich, 2026-11-28).
  const EXPECTED_HITS = [
    // Story 5.8: the front page's example C, «tre nøkkeltall, uten sammenligning».
    ['front.examples.c', 'tre'],
    ['analysis.figures.title', 'tre'],
    ['keyFigures.checkRow', 'tre'],
    ['waterfall.summary', 'fire'],
    // Story 5.6: the about page's own copy («fem trinn», «fire virksomhetstyper», «to ting», «opptil en fjerdedel»).
    ['about.funnel.intro', 'fem'],
    ['about.funnel.stage5', 'fire'],
    ['about.ai.intro', 'to'],
    ['about.limits.vat', 'fjerdedel'],
  ] as const;

  it('no word of nb.json or the known-good texts is refused', () => {
    const texts: (readonly [string, string])[] = [
      ...Object.entries(nb as Record<string, string>),
      ...knownGood.cases.map((entry) => [`known-good: ${entry.name}`, entry.template] as const),
    ];
    const words = texts.flatMap(([, text]) => text.split(/[^\p{L}]+/u).filter((word) => word !== ''));
    expect(words.length).toBeGreaterThan(2500);
    for (const [, word] of EXPECTED_HITS) expect(NUMBER_WORDS).toContain(word);
    const hits = texts.flatMap(([key, text]) => numberWordsIn(text).map((word) => [key, word] as const));
    expect(hits).toEqual(EXPECTED_HITS);
  });
});
