// The phrase test (Story 4.3a; FR-54): one test per matrix row and per
// reason, against the figure test's hand-made analysis (no payload item
// required, `MINIMAL`) or the phrase fixture's full payload (R14,
// `fullAnalysis`). phrase-known-bad.test.ts runs the committed sets.
import { describe, expect, it } from 'vitest';
import nb from '../../src/messages/nb.json' with { type: 'json' };
import { SLOT_FIELD_MEANINGS, type ExplanationAnalysis, type PayloadItem } from '../../src/analysis/explanation-payload.ts';
import { KEY_FIGURE_ROWS } from '../../src/analysis/key-figure-rows.ts';
import { phraseTest, TEXT_MATCHERS, type TextReason } from '../../src/explanation/phrase-test.ts';
import {
  AVERAGE_ALONE,
  AVERAGE_WORDS,
  DIRECTION_BEFORE_AVERAGE,
  FIGURE_NAMES,
  IMPERATIVES,
  RECOMMENDING,
  SENTENCE_START_IMPERATIVES,
  type NamedFigure,
} from '../../src/explanation/phrases.ts';
import { readFixture, storedRow, type KnownGood } from './figure-fixture.ts';
import { fullAnalysis, MINIMAL, type Item } from './phrase-fixture.ts';

const PASS = { kind: 'pass' };
const fails = (reason: string) => ({ kind: 'fail', reason });

/** The phrase test of `template` as a stored row of `analysis` (default: no slot required). */
function check(template: string | null, analysis: ExplanationAnalysis = MINIMAL) {
  return phraseTest(storedRow(template, analysis), analysis);
}

const capitalised = (text: string) => text.charAt(0).toLocaleUpperCase('nb') + text.slice(1);

describe('recommending phrases and imperatives (decision 3)', () => {
  it.each([
    ['«Selskapet bør»', 'Driftsmarginen er {{driftsmargin.egen}}, og selskapet bør løfte den.'],
    ['«BØR»', 'BØR: driftsmarginen er {{driftsmargin.egen}}.'],
    ['«må redusere»', 'Driftsmarginen er {{driftsmargin.egen}}, og selskapet må redusere kostnadene.'],
    ['«kan med fordel», across a line break', 'Driftsmarginen er {{driftsmargin.egen}}, og den kan med\nfordel løftes.'],
  ])('recommending phrases: %s is refused', (_label, template) => {
    expect(check(template)).toEqual(fails('recommending_phrase'));
  });

  it('recommending phrases: every listed phrase and imperative is refused anywhere in a sentence', () => {
    const phrases = [...RECOMMENDING, ...IMPERATIVES];
    expect(phrases).toHaveLength(28);
    for (const phrase of phrases) {
      expect(check(`Driftsmarginen er {{driftsmargin.egen}}, og ${phrase} det.`), phrase).toEqual(fails('recommending_phrase'));
    }
  });

  it.each(['børsen', 'måned', 'måte', 'anbefalingsverdig', 'Børsen', 'økning', 'vurderes'])(
    'a word containing a phrase passes: «%s»',
    (word) => {
      expect(check(`Driftsmarginen er {{driftsmargin.egen}} (${word}).`)).toEqual(PASS);
    },
  );

  it('a phrase is never matched across a slot: «nødt {{aar}} til» passes', () => {
    expect(check('Driftsmarginen er {{driftsmargin.egen}}, nødt {{aar}} til.')).toEqual(PASS);
  });

  it.each([
    ['«Reduser kostnadene», an imperative that is no other word', 'Reduser kostnadene. Driftsmarginen er {{driftsmargin.egen}}.', fails('recommending_phrase')],
    ['«Kutt kostnadene.» at a sentence start', 'Driftsmarginen er {{driftsmargin.egen}}. Kutt kostnadene.', fails('recommending_phrase')],
    ['«kutt» after «:»', 'Driftsmarginen er {{driftsmargin.egen}}: kutt kostnadene.', fails('recommending_phrase')],
    ['«Kutt» at the template’s start', 'Kutt kostnadene: driftsmarginen er {{driftsmargin.egen}}.', fails('recommending_phrase')],
    ['«et kutt i kostnadene» passes', 'Driftsmarginen er {{driftsmargin.egen}} etter et kutt i kostnadene.', PASS],
  ])('imperatives: %s', (_label, template, expected) => {
    expect(check(template)).toEqual(expected);
  });

  it('imperatives: each word that is also another word is refused at a sentence start and passes inside one', () => {
    expect(SENTENCE_START_IMPERATIVES).toHaveLength(9);
    for (const word of SENTENCE_START_IMPERATIVES) {
      expect(check(`Driftsmarginen er {{driftsmargin.egen}}. ${capitalised(word)} kostnadene.`), word).toEqual(fails('recommending_phrase'));
      expect(check(`Driftsmarginen er {{driftsmargin.egen}}, et ${word} kostnadene.`), word).toEqual(PASS);
    }
  });
});

describe('required slots (R14)', () => {
  const CAPITAL = 'Omløpshastigheten gir {{oml.gap}} i kapital én gang, {{oml.rang}}. Leverandørgjeldsdagene gir {{lgd.gap}} én gang, {{lgd.rang}}.';
  const FULL = `Driftsmarginen er {{driftsmargin.egen}}, og gapet er {{driftsmargin.gap}} per år. ${CAPITAL} Totalkapitalrentabiliteten er {{totalkapitalrentabilitet.egen}}.`;
  const leftOut: readonly (readonly [Item, string, string])[] = [
    ['profit', 'the profit gap', '{{driftsmargin.gap}}'],
    ['capital', 'the capital gaps', CAPITAL],
    ['strength', 'the first strength', '{{totalkapitalrentabilitet.egen}}'],
  ];

  // Story 5.5a, decision 1: the note is no slot and not required; the card places it. The analysis has one.
  it('a template naming every required slot passes, and the note is left to the card', () => {
    expect(fullAnalysis().note).not.toBeNull();
    expect(FULL).not.toContain('mangler.dokument');
    expect(check(FULL, fullAnalysis())).toEqual(PASS);
  });

  it.each(leftOut)('a template that leaves out %s is refused, and passes when the payload has none', (item, _label, slot) => {
    const template = FULL.replace(slot, 'det');
    expect(template).not.toBe(FULL);
    expect(check(template, fullAnalysis())).toEqual(fails('required_slot_missing'));
    expect(check(template, fullAnalysis([item]))).toEqual(PASS);
  });

  it('a template that leaves out the largest capital gap and names the second is refused', () => {
    const template = FULL.replace('Omløpshastigheten gir {{oml.gap}} i kapital én gang, {{oml.rang}}. ', '');
    expect(template).not.toBe(FULL);
    expect(check(template, fullAnalysis())).toEqual(fails('required_slot_missing'));
  });

  // Every capital item with its gap and its rank (Meinich, 2026-11-28, after sample run 250).
  it.each([
    ['the second capital gap', ' Leverandørgjeldsdagene gir {{lgd.gap}} én gang, {{lgd.rang}}.'],
    ['a capital item’s gap, its rank kept', '{{oml.gap}} i kapital én gang'],
    ['the largest capital gap’s rank', ', {{oml.rang}}'],
    ['the second capital gap’s rank', ', {{lgd.rang}}'],
  ])('a template that leaves out %s is refused', (_label, slot) => {
    const template = FULL.replace(slot, '');
    expect(template).not.toBe(FULL);
    expect(check(template, fullAnalysis())).toEqual(fails('required_slot_missing'));
  });

  it('the working capital and its parts: each part is required with its rank, also beside the total', () => {
    const slot = (id: string, text: string) => ({ id, text });
    const total: PayloadItem = {
      name: nb['oversikt.capital.workingCapital'],
      slots: [slot('arbeidskapital.gap', '410 000 kr'), slot('arbeidskapital.rang', nb['explanation.rank.1'])],
    };
    const kfd: PayloadItem = {
      name: nb['fig.kfd'],
      better: 'lower',
      slots: [slot('kfd.gap', '300 000 kr'), slot('kfd.rang', nb['explanation.rank.2'])],
    };
    const lgd: PayloadItem = {
      name: nb['fig.lgd'],
      better: 'higher',
      slots: [slot('lgd.gap', '110 000 kr'), slot('lgd.rang', nb['explanation.rank.3'])],
    };
    const base = fullAnalysis(['profit', 'strength', 'note']);
    const analysis: ExplanationAnalysis = { ...base, payload: { ...base.payload, capital_gaps_one_off: [total, kfd, lgd] } };
    const KFD = ' Kundefordringsdagene gir {{kfd.gap}} én gang, {{kfd.rang}}.';
    const template = `Arbeidskapitalen gir {{arbeidskapital.gap}} én gang, {{arbeidskapital.rang}}.${KFD} Leverandørgjeldsdagene gir {{lgd.gap}} én gang, {{lgd.rang}}.`;
    expect(check(template, analysis)).toEqual(PASS);
    expect(check(template.replace(KFD, ''), analysis)).toEqual(fails('required_slot_missing'));
  });

  it('any slot of the first strength counts', () => {
    const template = FULL.replace('er {{totalkapitalrentabilitet.egen}}', 'ligger {{totalkapitalrentabilitet.retning}}');
    expect(check(template, fullAnalysis())).toEqual(PASS);
  });
});

describe('slots used twice, and names (decision 4)', () => {
  it.each([
    ['«målt i kundefordrings- og leverandørgjeldsdager»', 'Arbeidskapitalen, målt i kundefordrings- og leverandørgjeldsdager, gir et engangsgap på {{arbeidskapital.gap}}.'],
    ['the label in the definite form (sample run 252)', 'Arbeidskapitalen (kundefordringsdager og leverandørgjeldsdager) ville frigjøre {{arbeidskapital.gap}} én gang, {{arbeidskapital.rang}} blant engangsgapene i kapital.'],
    ['a part in parentheses right after the total', 'Arbeidskapitalen (målt i kundefordringsdager) gir {{arbeidskapital.gap}} én gang, {{arbeidskapital.rang}}.'],
    ['«målt som kundefordringsdager og leverandørgjeldsdager»', 'Arbeidskapitalen, målt som kundefordringsdager og leverandørgjeldsdager, gir et kapitalgap på {{arbeidskapital.gap}}, {{arbeidskapital.rang}}.'],
  ])('a part of the working capital in an aside right after its name governs as the total (sample run 247): %s passes', (_label, template) => {
    expect(check(template)).toEqual(PASS);
  });

  it.each([
    ['a part in parentheses after another key figure', 'Driftsmarginen (kundefordringsdager) gir {{arbeidskapital.gap}} én gang.'],
    ['a part outside an aside', 'Arbeidskapitalen er høy, men leverandørgjeldsdagene gir et gap på {{arbeidskapital.gap}}.'],
    ['an aside not right after the total', 'Arbeidskapitalen gir, målt i leverandørgjeldsdager, et gap på {{arbeidskapital.gap}}.'],
    ['a part before the other part’s slot', 'Kundefordringsdagene gir et gap på {{lgd.gap}}.'],
    ['a part in an aside before a part’s own slot', 'Arbeidskapitalen, målt i kundefordringsdager, gir {{lgd.gap}}.'],
  ])('a working-capital part still governs as itself: %s is refused', (_label, template) => {
    expect(check(template)).toEqual(fails('wrong_figure_name'));
  });

  it('a slot used twice', () => {
    expect(check('Driftsmarginen er {{driftsmargin.egen}}; driftsmarginen, {{driftsmargin.egen}}, er lav.')).toEqual(fails('slot_used_twice'));
  });

  it('a figure slot with no name', () => {
    expect(check('{{driftsmargin.egen}} ligger {{driftsmargin.retning}}.')).toEqual(fails('figure_without_name'));
  });

  it('a figure slot with a name only in a later sentence has no name', () => {
    expect(check('{{driftsmargin.egen}} er lav. Driftsmarginen ligger {{driftsmargin.retning}}.')).toEqual(fails('figure_without_name'));
  });

  it('another figure’s name before a slot', () => {
    expect(check('Totalkapitalrentabiliteten er {{driftsmargin.egen}}.')).toEqual(fails('wrong_figure_name'));
  });

  it('«totalkapitalens omløpshastighet» is its own name, never oml’s', () => {
    expect(check('Totalkapitalens omløpshastighet er {{oml.egen}}.')).toEqual(fails('wrong_figure_name'));
    expect(check('Omløpshastigheten er {{oml.egen}}.')).toEqual(PASS);
  });

  it('the known false refusal of «… henholdsvis …» (Design Notes)', () => {
    const template =
      'Driftsmarginen og totalkapitalrentabiliteten er bedre enn {{driftsmargin.plassering}} henholdsvis {{totalkapitalrentabilitet.plassering}}.';
    expect(check(template)).toEqual(fails('wrong_figure_name'));
  });

  it('a name after the slot in its sentence', () => {
    expect(check('{{driftsmargin.egen}} er driftsmarginen i {{aar}}.')).toEqual(PASS);
  });

  it('a pronoun after the name', () => {
    expect(check('Driftsmarginen er {{driftsmargin.egen}}. Den ligger {{driftsmargin.retning}}.')).toEqual(PASS);
  });

  it('every listed form passes before its own figure’s slot, «driftsmarginene» among them', () => {
    const forms = (Object.keys(FIGURE_NAMES) as NamedFigure[])
      .filter((figure) => figure !== 'tkOml')
      .flatMap((figure) => FIGURE_NAMES[figure].map((form) => [figure, form] as const));
    expect(forms.length).toBeGreaterThan(60);
    expect(forms).toContainEqual(['driftsmargin', 'driftsmarginene']);
    for (const [figure, form] of forms) {
      expect(check(`${capitalised(form)} er {{${figure}.egen}}.`), form).toEqual(PASS);
      expect(check(`I ${form} er {{${figure}.egen}}.`), form).toEqual(PASS);
    }
  });

  // Story 4.3b, decision 6 (P3): three inflections the model wrote that misspelled_figure_name refused.
  it.each([
    ['omløpshastigheter', 'oml'],
    ['egenkapitalandelene', 'egenkapitalandel'],
    ['kontantandelene', 'kontant'],
  ] as const)('the inflection «%s» is a form of %s and passes', (form, figure) => {
    expect(FIGURE_NAMES[figure]).toContain(form);
    expect(check(`${capitalised(form)} er {{${figure}.egen}}.`)).toEqual(PASS);
  });

  it('no form is listed for two figures', () => {
    const forms = Object.values(FIGURE_NAMES).flat();
    expect(new Set(forms).size).toBe(forms.length);
  });

  it('every figure label is its own name: each fig.* of nb.json and the working-capital label is its figure’s first form', () => {
    const labels = Object.entries(nb).filter(([key]) => key.startsWith('fig.'));
    expect(labels).toHaveLength(16);
    const figureOfLabel = new Map<string, NamedFigure>([
      ...Object.values(KEY_FIGURE_ROWS).map((row) => [row.label, row.key] as const),
      ['fig.tkOml', 'tkOml'],
    ]);
    const named = [...labels, ['oversikt.capital.workingCapital', nb['oversikt.capital.workingCapital']] as const];
    for (const [key, label] of named) {
      const figure = key === 'oversikt.capital.workingCapital' ? 'arbeidskapital' : figureOfLabel.get(key);
      expect(figure, key).toBeDefined();
      expect(FIGURE_NAMES[figure as NamedFigure][0], key).toBe(label.toLowerCase());
    }
    // Read as names by the test: a label before its own slot passes, before another figure's it is refused.
    expect(check(`${nb['oversikt.capital.workingCapital']} gir {{arbeidskapital.gap}}.`)).toEqual(PASS);
    expect(check(`${nb['fig.lgd']} gir {{arbeidskapital.gap}}.`)).toEqual(fails('wrong_figure_name'));
  });

  it.each([
    ['«driftsmargenen», one edit from a form', 'driftsmargenen', fails('misspelled_figure_name')],
    ['«leverandrgjeldsdagr», a name of twelve letters or more with two edits', 'leverandrgjeldsdagr', fails('misspelled_figure_name')],
    ['«driftsmargn», eleven letters with one edit', 'driftsmargn', fails('misspelled_figure_name')],
    ['«driftsmarg», ten letters with two edits, passes', 'driftsmarg', PASS],
    ['«driftsm», a word of seven letters, passes', 'driftsm', PASS],
  ])('misspelled names: %s', (_label, word, expected) => {
    expect(check(`Driftsmarginen er {{driftsmargin.egen}}, og ${word} er nevnt.`)).toEqual(expected);
  });
});

describe('direction (decision 5)', () => {
  it.each([
    ['«ligger ikke {{x.retning}}»', 'Driftsmarginen ligger ikke {{driftsmargin.retning}}.'],
    ['«høyere {{x.retning}}»', 'Driftsmarginen er høyere {{driftsmargin.retning}}.'],
    ['«aldri» after a slot in the clause', 'Driftsmarginen er {{driftsmargin.egen}} aldri {{driftsmargin.retning}}.'],
  ])('a direction word in the clause before a direction slot: %s is refused', (_label, template) => {
    expect(check(template)).toEqual(fails('direction_word_before_slot'));
  });

  // The placement with its count since Story 5.5b (placement_without_count).
  it('«og» starts a new clause: «bedre enn {{x.plassering}} av {{antall}} og {{x.retning}}» passes', () => {
    expect(check('Driftsmarginen er bedre enn {{driftsmargin.plassering}} av {{antall}} og {{driftsmargin.retning}}.')).toEqual(PASS);
  });

  it.each([
    ['a comma', 'Driftsmarginen er ikke lav, den ligger {{driftsmargin.retning}}.'],
    ['«og»', 'Driftsmarginen er ikke lav og ligger {{driftsmargin.retning}}.'],
    ['«men»', 'Driftsmarginen er ikke lav men ligger {{driftsmargin.retning}}.'],
    ['«mens»', 'Driftsmarginen er ikke lav mens den ligger {{driftsmargin.retning}}.'],
    ['«eller»', 'Driftsmarginen er ikke lav eller ligger {{driftsmargin.retning}}.'],
    ['a parenthesis', 'Driftsmarginen (ikke lav) ligger {{driftsmargin.retning}}.'],
  ])('a clause also starts after %s', (_label, template) => {
    expect(check(template)).toEqual(PASS);
  });

  it.each([
    ['«over median»', 'over median'],
    ['«under snittet»', 'under snittet'],
    ['«høyere enn medianen»', 'høyere enn medianen'],
    ['«gjennomsnittet» alone', 'gjennomsnittet'],
  ])('direction phrases outside a slot: %s is refused', (_label, phrase) => {
    expect(check(`Driftsmarginen er {{driftsmargin.egen}}, ${phrase}.`)).toEqual(fails('direction_phrase_outside_slot'));
  });

  it('direction phrases outside a slot: every listed pair and every word alone is refused; «mot medianen» passes', () => {
    const phrases = [...DIRECTION_BEFORE_AVERAGE.flatMap((direction) => AVERAGE_WORDS.map((average) => `${direction} ${average}`)), ...AVERAGE_ALONE];
    expect(phrases).toHaveLength(41);
    for (const phrase of phrases) {
      expect(check(`Driftsmarginen er {{driftsmargin.egen}}, ${phrase}.`), phrase).toEqual(fails('direction_phrase_outside_slot'));
    }
    expect(check('Driftsmarginen er {{driftsmargin.egen}} mot medianen {{driftsmargin.median}}.')).toEqual(PASS);
  });

  it.each([
    ['«med» and the own value', 'Driftsmarginen ligger {{driftsmargin.retning}} med {{driftsmargin.egen}}.'],
    ['a comma before «med»', 'Driftsmarginen ligger {{driftsmargin.retning}}, med {{driftsmargin.egen}}.'],
    ['«med» and the median', 'Driftsmarginen ligger {{driftsmargin.retning}} med {{driftsmargin.median}}.'],
    ['«med» and the boundary', 'Driftsmarginen ligger {{driftsmargin.retning}} med {{driftsmargin.beste}}.'],
    ['another figure’s value after «med»', 'Driftsmarginen ligger {{driftsmargin.retning}} med {{driftsmargin.egen}}, og omløpshastigheten ligger {{oml.retning}}  MED  {{oml.egen}}.'],
  ])('a value right after a direction slot and «med»: %s is refused (Story 5.5b)', (_label, template) => {
    expect(check(template)).toEqual(fails('value_after_direction'));
  });

  it.each([
    ['«og ligger {{x.retning}}» and the value before it', 'Driftsmarginen er {{driftsmargin.egen}} og ligger {{driftsmargin.retning}}.'],
    ['«med» and words before the slot', 'Driftsmarginen ligger {{driftsmargin.retning}}, med en grense for beste fjerdedel på {{driftsmargin.beste}}.'],
    ['«med» and a gap slot', 'Driftsmarginen ligger {{driftsmargin.retning}} med {{driftsmargin.gap}} per år.'],
    ['another word than «med»', 'Driftsmarginen ligger {{driftsmargin.retning}} mot {{driftsmargin.median}}.'],
  ])('no value right after a direction slot and «med»: %s passes (Story 5.5b)', (_label, template) => {
    expect(check(template)).toEqual(PASS);
  });

  // A placement slot is not in the rule's slots (egen, median, beste): «{{x.retning}} med {{x.plassering}}» is not
  // value_after_direction. It is refused by the next check instead: the placement's clause («med») has no verb.
  it('«med» and a placement slot is not value_after_direction: placement_without_verb refuses it (Story 5.5b)', () => {
    expect(check('Driftsmarginen ligger {{driftsmargin.retning}} med {{driftsmargin.plassering}}.')).toEqual(fails('placement_without_verb'));
  });

  it('only the model’s words are read: a direction slot’s own «under medianen» passes', () => {
    expect(check('Driftsmarginen ligger {{driftsmargin.retning}}.')).toEqual(PASS);
  });

  it.each([
    ['the sentence of run 234', 'Driftsmarginen er {{driftsmargin.egen}}. Grensen for beste fjerdedel er {{driftsmargin.beste}}, og selskapets egen verdi ligger over den.'],
    ['lower is better: a cost share «under grensen»', 'Varekostnadsandelen er {{vare.egen}} og ligger under grensen for beste fjerdedel.'],
    ['a `beste` slot in the sentence, no boundary word', 'Varekostnadsandelen er {{vare.egen}}, under {{vare.beste}}.'],
    ['«høyere enn grensen» (Story 5.5b)', 'Driftsmarginen er {{driftsmargin.egen}}, høyere enn grensen for beste fjerdedel.'],
    ['«lavere enn grensen» (Story 5.5b)', 'Varekostnadsandelen er {{vare.egen}}, lavere enn grensen for beste fjerdedel.'],
  ])('the own value compared with the boundary: %s is refused', (_label, template) => {
    expect(check(template)).toEqual(fails('compares_with_boundary'));
  });

  it.each([
    ['the boundary named, no comparison', 'Driftsmarginen er {{driftsmargin.egen}}. Grensen for beste fjerdedel er {{driftsmargin.beste}}.'],
    ['«over» in another sentence', 'Driftsmarginen er {{driftsmargin.egen}}. Grensen for beste fjerdedel er {{driftsmargin.beste}}.'],
    ['the direction slot’s own «over medianen» beside the boundary', 'Driftsmarginen ligger {{driftsmargin.retning}}, og grensen for beste fjerdedel er {{driftsmargin.beste}}.'],
  ])('the own value compared with the boundary: %s passes', (_label, template) => {
    expect(check(template)).toEqual(PASS);
  });

  it('a placement without a verb', () => {
    expect(check('Driftsmarginen er {{driftsmargin.egen}}, og bedre enn {{driftsmargin.plassering}}.')).toEqual(fails('placement_without_verb'));
    expect(check('Driftsmarginen er {{driftsmargin.egen}}, og selskapet gjør det bedre enn {{driftsmargin.plassering}} av {{antall}}.')).toEqual(PASS);
  });
});

// Story 5.5b, Meinich's reading of 2026-12-04: three wordings of run 892's texts, each refused.
describe('the reading of 2026-12-04 (Story 5.5b)', () => {
  it.each([
    ['the own value after a name', 'Driftsmarginen, {{driftsmargin.egen}}, ligger {{driftsmargin.retning}}.'],
    ['the boundary after a phrase', 'Driftsmarginen ligger {{driftsmargin.retning}}; om den nådde grensen for beste fjerdedel, {{driftsmargin.beste}}, ville driftsresultatet øke med {{driftsmargin.gap}} per år.'],
  ])('value_between_commas: %s', (_label, template) => {
    expect(check(template)).toEqual(fails('value_between_commas'));
  });

  it.each([
    ['one comma only', 'Driftsmarginen er {{driftsmargin.egen}}, den ligger {{driftsmargin.retning}}.'],
    ['the median between commas', 'Driftsmarginen ligger {{driftsmargin.retning}}, mot en median på {{driftsmargin.median}}, og er {{driftsmargin.egen}}.'],
    ['a slot before the first comma, not a name', 'I {{aar}}, {{driftsmargin.egen}}, er driftsmarginen {{driftsmargin.retning}}.'],
  ])('value_between_commas passes %s', (_label, template) => {
    expect(check(template)).toEqual(PASS);
  });

  it('on_the_boundary: «på grensen for beste fjerdedel», any case and whitespace', () => {
    expect(check('Med en driftsmargin på grensen for beste fjerdedel, som er {{driftsmargin.beste}}, ville driftsresultatet øke med {{driftsmargin.gap}} per år.')).toEqual(
      fails('on_the_boundary'),
    );
    expect(check('Med en driftsmargin PÅ grensen\nfor beste  fjerdedel ville driftsresultatet øke med {{driftsmargin.gap}} per år.')).toEqual(fails('on_the_boundary'));
    expect(check('Hvis driftsmarginen hadde vært {{driftsmargin.beste}}, som er grensen for beste fjerdedel, ville driftsresultatet økt med {{driftsmargin.gap}} per år.')).toEqual(PASS);
  });

  it.each([
    ['no count', 'Driftsmarginen er bedre enn {{driftsmargin.plassering}}.'],
    ['«av de andre»', 'Driftsmarginen er bedre enn {{driftsmargin.plassering}} av de andre.'],
    ['the fixed phrase at the first placement', 'Driftsmarginen er bedre enn {{driftsmargin.plassering}} av de sammenlignbare selskapene.'],
    ['words between «av» and {{antall}}', 'Driftsmarginen er bedre enn {{driftsmargin.plassering}} av alle {{antall}}.'],
    [
      'a later placement with {{antall}}',
      'Driftsmarginen er bedre enn {{driftsmargin.plassering}} av de sammenlignbare selskapene. Totalkapitalrentabiliteten er bedre enn {{totalkapitalrentabilitet.plassering}} av {{antall}}.',
    ],
    [
      'a later placement with «av de samme selskapene»',
      'Driftsmarginen er bedre enn {{driftsmargin.plassering}} av {{antall}}. Totalkapitalrentabiliteten er bedre enn {{totalkapitalrentabilitet.plassering}} av de samme selskapene.',
    ],
    [
      'a later placement with nothing',
      'Driftsmarginen er bedre enn {{driftsmargin.plassering}} av {{antall}}. Totalkapitalrentabiliteten er bedre enn {{totalkapitalrentabilitet.plassering}}.',
    ],
  ])('placement_without_count: %s', (_label, template) => {
    expect(check(template)).toEqual(fails('placement_without_count'));
  });

  it('placement_without_count passes the first placement with «av {{antall}}» and a later one with the fixed phrase', () => {
    expect(
      check(
        'Driftsmarginen er bedre enn {{driftsmargin.plassering}} av {{antall}}. Totalkapitalrentabiliteten er bedre enn {{totalkapitalrentabilitet.plassering}} av de sammenlignbare selskapene, og den ligger {{totalkapitalrentabilitet.retning}}.',
      ),
    ).toEqual(PASS);
  });
});

describe('rank slots (Meinich, 2026-11-28, after sample run 250)', () => {
  it.each([
    [
      'in the sentence before its gap (sample run 250)',
      'Omløpshastigheten er {{oml.egen}}, og den ligger {{oml.rang}} blant engangsgapene i kapital. Grensen for beste fjerdedel er {{oml.beste}}, og gapet er {{oml.gap}}.',
    ],
    ['before its gap in the same sentence', 'Omløpshastigheten har {{oml.rang}} blant engangsgapene i kapital, {{oml.gap}} én gang.'],
    ['in the next sentence after its gap', 'Omløpshastigheten gir {{oml.gap}} i kapital én gang. Det er {{oml.rang}} blant engangsgapene i kapital.'],
    ['with no gap of its own', 'Omløpshastigheten har {{oml.rang}} blant engangsgapene i kapital.'],
    ['after another figure’s gap', 'Omløpshastigheten gir {{oml.gap}} og leverandørgjeldsdagene {{lgd.rang}} blant engangsgapene i kapital.'],
  ])('a rank %s is refused', (_label, template) => {
    expect(check(template)).toEqual(fails('rank_not_after_its_gap'));
  });

  it('a rank right after its own gap in the same sentence passes', () => {
    expect(check('Omløpshastigheten gir {{oml.gap}} i kapital én gang, {{oml.rang}} blant engangsgapene i kapital.')).toEqual(PASS);
  });

  it('a rank among the companies is refused (sample run 250)', () => {
    const template = 'Arbeidskapitalen gir {{arbeidskapital.gap}}, og det er {{arbeidskapital.rang}} blant de sammenlignbare selskapene i {{aar}} av {{antall}}.';
    expect(check(template)).toEqual(fails('rank_among_companies'));
  });

  it('a rank «blant {{antall}}», whose slot text names the companies, is refused (review R3)', () => {
    expect(check('Omløpshastigheten gir {{oml.gap}}, {{oml.rang}} blant {{antall}}.')).toEqual(fails('rank_among_companies'));
  });

  it.each([
    ['«blant engangsgapene i kapital»', 'Omløpshastigheten gir {{oml.gap}}, {{oml.rang}} blant engangsgapene i kapital.'],
    [
      '{{antall}} in a later sentence (review R3)',
      'Omløpshastigheten gir {{oml.gap}}, {{oml.rang}} blant engangsgapene i kapital. Den er bedre enn {{oml.plassering}} av {{antall}}.',
    ],
    ['«selskapet» in the next clause', 'Omløpshastigheten gir {{oml.gap}}, {{oml.rang}}, og selskapet ligger {{oml.retning}}.'],
  ])('a rank among the capital gaps passes: %s', (_label, template) => {
    expect(check(template)).toEqual(PASS);
  });

  it.each(['med engang', 'med en gang', 'umiddelbart', 'Umiddelbart'])('a one-off amount released «%s» is refused', (phrase) => {
    expect(check(`Omløpshastigheten gir {{oml.gap}} i kapital ${phrase}.`)).toEqual(fails('immediate_word'));
  });

  it('a one-off amount released «én gang» passes', () => {
    expect(check('Omløpshastigheten gir {{oml.gap}} i kapital én gang.')).toEqual(PASS);
  });
});

describe('other wording (decision 6)', () => {
  it('a rank word outside a slot', () => {
    expect(check('Det største engangsgapet er {{oml.gap}} for omløpshastigheten.')).toEqual(fails('rank_word_outside_slot'));
  });

  it.each([
    ['«ingen kapitalgap»', 'Driftsmarginen er {{driftsmargin.egen}}, og det er ingen kapitalgap.'],
    ['«Ingen av nøkkeltallene …»', 'Ingen av nøkkeltallene er sterke; driftsmarginen er {{driftsmargin.egen}}.'],
    ['«ingen gap»', 'Driftsmarginen er {{driftsmargin.egen}}, og det er ingen gap.'],
    ['«ingen styrker»', 'Driftsmarginen er {{driftsmargin.egen}}, og det er ingen styrker.'],
    ['«ingen engangsgap»', 'Driftsmarginen er {{driftsmargin.egen}}, og det er ingen engangsgap i kapital.'],
    ['«ingen kapitalforskjeller»', 'Driftsmarginen er {{driftsmargin.egen}}, og det er ingen store kapitalforskjeller.'],
    ['«heller ingen» before «styrker»', 'Driftsmarginen er {{driftsmargin.egen}}, og selskapet har heller ingen tydelige styrker.'],
  ])('absence claims: %s is refused', (_label, template) => {
    expect(check(template)).toEqual(fails('absence_claim'));
  });

  it('absence claims: the window ends at a clause mark and after sixty characters', () => {
    expect(check('Driftsmarginen er {{driftsmargin.egen}}, ingen tvil, og gapet er {{driftsmargin.gap}}.')).toEqual(PASS);
    expect(check(`Driftsmarginen er {{driftsmargin.egen}} og ingen ${'ord '.repeat(16)}gap.`)).toEqual(PASS);
    expect(check(`Driftsmarginen er {{driftsmargin.egen}} og ingen ${'ord '.repeat(14)}gap.`)).toEqual(fails('absence_claim'));
  });

  it.each([
    ['«, så selskapet er» is refused', 'Driftsmarginen er {{driftsmargin.egen}}, så selskapet er svakt.', fails('causal_phrase')],
    ['«derfor» is refused', 'Driftsmarginen er derfor {{driftsmargin.egen}}.', fails('causal_phrase')],
    ['«altså» passes', 'Driftsmarginen er altså {{driftsmargin.egen}}.', PASS],
    ['«dermed» passes', 'Driftsmarginen er dermed {{driftsmargin.egen}}.', PASS],
    ['«slik at» is refused (sample run 247)', 'Grensen er {{driftsmargin.beste}} for driftsmarginen, slik at driftsresultatet ville øke med {{driftsmargin.gap}}.', fails('causal_phrase')],
    ['«så» without a comma passes', 'Driftsmarginen er ikke så høy, den er {{driftsmargin.egen}}.', PASS],
  ])('causal words: %s', (_label, template, expected) => {
    expect(check(template)).toEqual(expected);
  });

  it.each([
    ['sum_phrase', 'Driftsmarginen er {{driftsmargin.egen}}, og gapene er til sammen store.'],
    ['other_years', 'Driftsmarginen er {{driftsmargin.egen}} som i fjor.'],
    ['other_years', 'Driftsmarginen er {{driftsmargin.egen}}, en vedvarende svakhet.'],
    ['note_paraphrase', 'Driftsmarginen er {{driftsmargin.egen}}; dokumentene er uten tall.'],
    ['note_paraphrase', 'Driftsmarginen er {{driftsmargin.egen}} i demoversjonen.'],
    ['note_paraphrase', 'Driftsmarginen er {{driftsmargin.egen}}, og regnskapstallene mangler.'],
    ['other_years', 'Driftsmarginen er {{driftsmargin.egen}}, og trenden er svak.'],
    ['meta_text', 'Driftsmarginen er {{driftsmargin.egen}}, som sloten viser.'],
    ['meta_text', 'Driftsmarginen er {{driftsmargin.egen}}. Teksten er kort.'],
    ['english_text', 'Driftsmarginen er {{driftsmargin.egen}}, and that is low.'],
    ['literal_better', 'Driftsmarginen er {{driftsmargin.egen}}, et høyere-er-bedre-tall.'],
  ])('one test per reason: %s', (reason, template) => {
    expect(check(template)).toEqual(fails(reason));
  });

  it.each([
    'Driftsmarginen er {{driftsmargin.egen}}, men årsregnskapet kunne ikke leses sikkert.',
    'Driftsmarginen er {{driftsmargin.egen}}, men årsregnskapet er ikke lest inn.',
    'Driftsmarginen er {{driftsmargin.egen}}; årsregnskapet er ikke lest i denne versjonen.',
    'Driftsmarginen er {{driftsmargin.egen}}, men kundefordringsdagene er ikke med i analysen.',
  ])('the R15 note texts’ wordings in the model’s own words are a note paraphrase (review R13): %s', (template) => {
    expect(check(template)).toEqual(fails('note_paraphrase'));
  });
});

describe('the order of checks is fixed, and the test never throws', () => {
  it('a template failing several checks gets the first', () => {
    const template = 'Totalkapitalrentabiliteten er {{driftsmargin.egen}}, og den bør derfor øke til sammen.';
    expect(check(template)).toEqual(fails('recommending_phrase'));
    expect(check(template.replace('bør ', ''))).toEqual(fails('wrong_figure_name'));
    expect(check(template.replace('bør ', '').replace('Totalkapitalrentabiliteten', 'Driftsmarginen'))).toEqual(fails('causal_phrase'));
  });

  it('a null, an empty or a malformed template gives a result, never an exception', () => {
    expect(check(null)).toEqual(PASS);
    expect(check(null, fullAnalysis())).toEqual(fails('required_slot_missing'));
    expect(check('{{')).toEqual(PASS);
    expect(check('{{}} {{.}} {{x.y.z}}')).toEqual(PASS);
    expect(check('{{driftsmargin.}}')).toEqual(fails('figure_without_name'));
  });
});

describe('the false-refusal guard (Boundaries; as 4.2 decision 13)', () => {
  // Every matcher over every string of nb.json (placeholders removed) and the legend, and phraseTest over the
  // figure test's known-good templates (no slot required). The hits are listed by hand: a new hit (a false
  // refusal, or new copy) and a hit that disappears both fail. A common word refused here goes to Meinich.
  const EXPECTED_TEXT_HITS: readonly (readonly [string, TextReason, string])[] = [
    // Story 5.8's copy: the front page's example A, and the funnel's whole-band sentence.
    ['front.examples.a', 'direction_phrase_outside_slot', 'nær medianen'],
    ['search.orgnrLength', 'recommending_phrase', 'må'],
    ['analysis.notice.median', 'causal_phrase', ', så'],
    ['analysis.figures.reason.lineNotReadSafely', 'note_paraphrase', 'kunne ikke leses sikkert'],
    ['analysis.figures.reason.costsNotPositive', 'sum_phrase', 'til sammen'],
    ['analysis.figures.reason.priorRevenueNotPositive', 'other_years', 'fjorårets'],
    ['analysis.figures.documentMissing', 'note_paraphrase', 'er ikke lest inn'],
    ['analysis.figures.notReadInV1', 'note_paraphrase', 'ikke lest i denne versjonen'],
    ['analysis.documentFailed', 'note_paraphrase', 'kunne ikke leses sikkert'],
    ['analysis.documentNotRead', 'note_paraphrase', 'ikke lest i denne versjonen'],
    ['peers.basis.description_and_accounts', 'meta_text', 'beskrivelse'],
    ['peers.basis.description_only', 'meta_text', 'beskrivelse'],
    ['peers.reason.intangibles.yes', 'rank_word_outside_slot', 'minst'],
    ['peers.funnel.notApplied', 'causal_phrase', ', så'],
    ['peers.funnel.wholeBand', 'causal_phrase', 'derfor'],
    ['keyFigures.targetNotPositive', 'compares_with_boundary', 'over'],
    ['keyFigures.notInDataset.state', 'note_paraphrase', 'regnskapstallene'],
    ['keyFigures.notInDataset.state', 'note_paraphrase', 'ikke lastet'],
    ['keyFigures.notInDataset.state', 'note_paraphrase', 'demoversjonen'],
    ['waterfall.notLoaded', 'note_paraphrase', 'regnskapstallene'],
    ['waterfall.prov.pooled', 'sum_phrase', 'summen'],
    ['waterfall.prov.pooled', 'sum_phrase', 'summen'],
    ['waterfall.prov.reason.notReadInV1', 'note_paraphrase', 'ikke lest i denne versjonen'],
    ['waterfall.prov.reason.notReadSafely', 'note_paraphrase', 'kunne ikke leses sikkert'],
    ['waterfall.prov.rounded', 'causal_phrase', 'slik at'],
    ['waterfall.prov.rounded', 'sum_phrase', 'til sammen'],
    ['waterfall.prov.startShown', 'causal_phrase', 'slik at'],
    ['waterfall.prov.startShown', 'sum_phrase', 'til sammen'],
    ['waterfall.prov.sumNotGap', 'causal_phrase', 'derfor'],
    ['waterfall.prov.sumNotGap', 'sum_phrase', 'summen'],
    ['hero.kicker', 'rank_word_outside_slot', 'største'],
    ['hero.ctx.median.above', 'direction_phrase_outside_slot', 'over medianen'],
    ['hero.ctx.median.below', 'direction_phrase_outside_slot', 'under medianen'],
    ['hero.ctx.median.at', 'direction_phrase_outside_slot', 'lik medianen'],
    ['hero.ctx.best.above', 'compares_with_boundary', 'over'],
    ['hero.ctx.best.below', 'compares_with_boundary', 'under'],
    ['hero.noGap', 'compares_with_boundary', 'over'],
    ['oversikt.capital.kicker', 'rank_word_outside_slot', 'største'],
    ['oversikt.capital.none', 'compares_with_boundary', 'under'],
    ['oversikt.capital.none', 'absence_claim', 'ingen kapitalgap'],
    ['oversikt.capital.noGap', 'absence_claim', 'ingen kapitalgap'],
    ['oversikt.strength.kicker', 'rank_word_outside_slot', 'største'],
    ['oversikt.strength.none', 'compares_with_boundary', 'over'],
    ['oversikt.strength.none', 'absence_claim', 'ingen nøkkeltall'],
    ['about.sources.documents', 'causal_phrase', 'derfor'],
    ['about.sources.documents', 'note_paraphrase', 'demoversjonen'],
    // Story 5.6: the about page's own copy, never the model's.
    ['about.funnel.stage2', 'recommending_phrase', 'må'],
    ['about.funnel.stage5', 'meta_text', 'beskrivelsen'],
    ['about.ai.rule', 'rank_word_outside_slot', 'minst'],
    ['about.ai.result', 'causal_phrase', ', så'],
    // Story 5.9, decision 1: the labeller sentence's words, the about page's copy.
    ['about.measure.peers.labeller', 'rank_word_outside_slot', 'viktigste'],
    ['about.measure.peers.labeller', 'causal_phrase', ', så'],
    ['about.measure.peers.labeller', 'meta_text', 'beskrivelse'],
    ['about.measure.peers.labeller', 'meta_text', 'vurdering'],
    ['about.measure.peers.labeller', 'meta_text', 'vurdering'],
    ['about.measure.ocr.sample', 'causal_phrase', ', så'],
    ['about.measure.ocr.engine', 'causal_phrase', ', så'],
    ['about.limits.vat', 'causal_phrase', 'fordi'],
    ['about.limits.costLines', 'meta_text', 'i stedet'],
    ['about.limits.fte', 'absence_claim', 'ingen nøkkeltall'],
    ['about.limits.fte', 'causal_phrase', 'derfor'],
    ['about.limits.small', 'causal_phrase', 'derfor'],
    ['verdi.median.above', 'direction_phrase_outside_slot', 'over medianen'],
    ['verdi.median.isBest', 'causal_phrase', ', så'],
    ['verdi.profit.strength', 'compares_with_boundary', 'over'],
    ['verdi.profit.strength', 'causal_phrase', ', så'],
    ['provenance.quality.notReadInV1', 'note_paraphrase', 'ikke lest i denne versjonen'],
    ['provenance.quality.documentMissing', 'note_paraphrase', 'er ikke lest inn'],
    ['provenance.quality.notReadSafely', 'note_paraphrase', 'kunne ikke leses sikkert'],
    ['provenance.largestOf', 'rank_word_outside_slot', 'største'],
    ['explanation.direction.above', 'direction_phrase_outside_slot', 'over medianen'],
    ['explanation.direction.below', 'direction_phrase_outside_slot', 'under medianen'],
    ['explanation.direction.equal', 'direction_phrase_outside_slot', 'lik medianen'],
    ['explanation.rank.1', 'rank_word_outside_slot', 'største'],
    ['explanation.rank.2', 'rank_word_outside_slot', 'største'],
    ['explanation.rank.3', 'rank_word_outside_slot', 'største'],
    ['explanation.note.documentFailed', 'note_paraphrase', 'kunne ikke leses sikkert'],
    ['explanation.note.documentFailed', 'note_paraphrase', 'er ikke med i analysen'],
    ['explanation.note.documentMissing', 'note_paraphrase', 'er ikke lest inn'],
    ['explanation.note.documentMissing', 'note_paraphrase', 'er ikke med i analysen'],
    ['explanation.note.notReadInV1', 'note_paraphrase', 'ikke lest i denne versjonen'],
    ['explanation.note.notReadInV1', 'note_paraphrase', 'er ikke med i analysen'],
    // Story 4.4: the card's own sentence for a default analysis that names nothing, never the model's.
    ['explanation.card.nothing', 'absence_claim', 'ingen gap'],
    ['explanation.card.nothing', 'absence_claim', 'ingen styrke'],
    // Story 5.7, decision 2: the card's notice on the `full` dataset (Meinich's wording), UI copy, not a model's text.
    ['explanation.card.fullDataset', 'note_paraphrase', 'datasettet'],
    ['legend: plassering', 'meta_text', 'sloten'],
    ['legend: retning', 'direction_phrase_outside_slot', 'lik medianen'],
    ['legend: retning', 'meta_text', 'teksten'],
    ['legend: retning', 'meta_text', 'sloten'],
    ['legend: aar', 'meta_text', 'sloten'],
    ['legend: aar', 'meta_text', 'teksten'],
    ['legend: antall', 'meta_text', 'sloten'],
    ['legend: antall', 'meta_text', 'teksten'],
  ];

  const EXPECTED_GOOD_TEXT_RESULTS: readonly (readonly [string, object])[] = [
    // Story 5.5b, decision 1: «ligger {{x.retning}}, med {{x.egen}}» is the comma form value_after_direction refuses.
    ['run 199\'s capital-gap text, as slots', fails('value_after_direction')],
    ['run 193\'s capital-gap text, as slots', fails('value_after_direction')],
    // Story 5.5b, Meinich's reading of 2026-12-04: a placement not followed by «av {{antall}}» is refused.
    ['run 199\'s first printed example, as slots', fails('placement_without_count')],
    // Story 5.5b, decision 2: «er høyere enn grensen for beste fjerdedel» is refused before its absence claim.
    ['run 199\'s second printed example, as slots (its strength set on the fixture\'s totalkapitalrentabilitet)', fails('compares_with_boundary')],
    ['run 199\'s third printed example, as slots', PASS],
    ['«totalkapitalrentabilitet» and «beste fjerdedel»', fails('placement_without_count')],
    ['«tredje største kapitalgapet»', fails('rank_word_outside_slot')],
    ['«i prosent»', PASS],
    ["«én» and a direction slot (the note is the card's own since Story 5.5a)", PASS],
    ['a text with no slot and no number', fails('absence_claim')],
    ['one day in the singular (Story 4.3b: format.ts writes «1 dag»)', PASS],
  ];

  it('the phrase lists refuse only the listed words of nb.json, the legend and the good texts', () => {
    const withoutPlaceholders = (text: string) => text.replace(/\{\{[^{}]*\}\}/g, ' ').replace(/\{[^{}]*\}/g, ' ');
    const texts: (readonly [string, string])[] = [
      ...Object.entries(nb as Record<string, string>),
      ...SLOT_FIELD_MEANINGS.map((entry) => [`legend: ${entry.field}`, entry.meaning] as const),
    ].map(([key, text]) => [key, withoutPlaceholders(text).normalize().toLowerCase()] as const);
    expect(texts.length).toBeGreaterThan(300);
    const reasons = Object.keys(TEXT_MATCHERS) as TextReason[];
    expect(reasons).toHaveLength(15);
    const hits = texts.flatMap(([key, text]) => reasons.flatMap((reason) => TEXT_MATCHERS[reason](text).map((match) => [key, reason, match] as const)));
    expect(hits).toEqual(EXPECTED_TEXT_HITS);

    const good = readFixture<{ readonly cases: readonly KnownGood[] }>('known-good.json').cases;
    expect(good).toHaveLength(11);
    expect(good.map((entry) => [entry.name, check(entry.template)] as const)).toEqual(EXPECTED_GOOD_TEXT_RESULTS);
  });
});
