// Every phrase the phrase test reads (Story 4.3a; FR-54, AD-7): the one
// reviewable file. src/explanation/phrase-test.ts holds no phrase of its own
// (test/explanation/phrase-file.test.ts); it compiles these lists and runs
// them over the words the model wrote, never over a slot's text.
//
// How an entry reads (compiled by phrase-test.ts):
// - matched without case, in NFC, as whole words: no letter or digit may
//   stand right before or right after it, so «bør» never matches «børsen»;
// - a space matches any run of whitespace, so «nødt til» matches «nødt\ntil»;
// - a final «…» matches any letters after it («vedvar…»: «vedvarende»,
//   «vedvarer»).
//
// The lists are the decisions of Meinich, checkpoint 1, 2026-11-28 (spec
// 4.3a, decisions 3–6 and Boundaries). Story 5.5b's review of stored texts is
// where a missed phrase is added; a list is never made looser to let a text
// through (the false-refusal guard in test/explanation/phrase-test.test.ts
// holds every hit over nb.json, the legend and the figure test's good texts).
import type { FigureKey } from '../analysis/key-figure-rows.ts';
import type { SlotField } from '../analysis/explanation-payload.ts';

// ---------------------------------------------------------------------------
// The test's own names. Not phrases: kept here so phrase-test.ts holds no
// letter in a string literal.

/** Every reason a template fails, in the order the checks run: the first that fails is the reason (Boundaries). */
export const PHRASE_TEST_REASONS = [
  'recommending_phrase',
  'required_slot_missing',
  'slot_used_twice',
  'figure_without_name',
  'wrong_figure_name',
  'misspelled_figure_name',
  'direction_word_before_slot',
  'direction_phrase_outside_slot',
  'value_after_direction',
  'value_between_commas',
  'compares_with_boundary',
  'on_the_boundary',
  'placement_without_verb',
  'placement_without_count',
  'rank_not_after_its_gap',
  'rank_among_companies',
  'rank_word_outside_slot',
  'absence_claim',
  'causal_phrase',
  'sum_phrase',
  'other_years',
  'immediate_word',
  'note_paraphrase',
  'meta_text',
  'english_text',
  'literal_better',
] as const;
export type PhraseTestReason = (typeof PHRASE_TEST_REASONS)[number];

/** Each reason by its own name, so phrase-test.ts names a reason without a string. */
export const REASON = Object.fromEntries(PHRASE_TEST_REASONS.map((reason) => [reason, reason])) as {
  readonly [R in PhraseTestReason]: R;
};

export type PhraseTestResult = { readonly kind: 'pass' } | { readonly kind: 'fail'; readonly reason: PhraseTestReason };

/** The kinds phrase-test.ts compares: its result's and a template part's (`TemplatePart` in template.ts). */
export const KIND = { pass: 'pass', fail: 'fail', text: 'text', slot: 'slot' } as const;

export const PHRASE_PASS: PhraseTestResult = { kind: KIND.pass };

/** The slot fields the slot-relative checks read. */
export const DIRECTION_FIELD: SlotField = 'retning';
export const PLACEMENT_FIELD: SlotField = 'plassering';
export const GAP_FIELD: SlotField = 'gap';
export const RANK_FIELD: SlotField = 'rang';
export const BEST_FIELD: SlotField = 'beste';
/** The value slots that may not follow a direction slot and «med» (value_after_direction). */
export const VALUE_FIELDS: readonly SlotField[] = ['egen', 'median', 'beste'];
/**
 * The value slots that may not stand between two commas right after a name or a phrase (value_between_commas; Story
 * 5.5b, Meinich's reading of 2026-12-04: «Totalkapitalrentabiliteten, {{x.egen}}, er …», «… fjerdedel,
 * {{x.beste}}, ville …» make heavy sentences; 4 085 of run 892's 4 518 stored templates).
 */
export const COMMA_VALUE_FIELDS: readonly SlotField[] = ['egen', 'beste'];

// ---------------------------------------------------------------------------
// recommending_phrase (decision 3): the text explains, it never advises.

/** Recommending words and phrases, refused anywhere. */
export const RECOMMENDING: readonly string[] = [
  'bør',
  'burde',
  'anbefaler',
  'anbefales',
  'anbefalt',
  'anbefaling',
  'anbefalingen',
  'anbefalinger',
  'anbefalingene',
  'må',
  'måtte',
  'tilrår',
  'tilrådes',
  'oppfordres',
  'nødt til',
  'trenger å',
  // «(det) er lurt»: «er lurt» also matches «det er lurt».
  'er lurt',
  'kan med fordel',
  'lønner seg',
];

/** Imperatives that are no other word: refused anywhere. */
export const IMPERATIVES: readonly string[] = [
  'reduser',
  'øk',
  'vurder',
  'senk',
  'prioriter',
  'fokuser',
  'effektiviser',
  'optimaliser',
  'sørg',
];

/**
 * Imperatives that are also another word («et kutt», «en flytt»): refused
 * only as the first word of a sentence or right after «:». «gjør» and
 * «forbedre» are not listed: their present tense or infinitive is the same
 * word (decision 3).
 */
export const SENTENCE_START_IMPERATIVES: readonly string[] = [
  'kutt',
  'hev',
  'flytt',
  'juster',
  'selg',
  'kjøp',
  'behold',
  'tenk',
  'se på',
];

// ---------------------------------------------------------------------------
// Names (decision 4): each figure's forms. A figure slot's governing name is
// the last name before it in the template, or, with none, the first name
// after it in its own sentence; none refuses (figure_without_name), another
// figure's refuses (wrong_figure_name). A word of eight letters or more that
// is no listed form, within edit distance 1 of a one-word form (2 from
// twelve letters), is a misspelled name (misspelled_figure_name).

/** A figure a template may name: a key figure, the working-capital total, or the decomposition's total-asset turnover. */
export type NamedFigure = FigureKey | 'arbeidskapital' | 'tkOml';

/**
 * The working-capital total and its two parts (Meinich, 2026-11-28, after
 * sample run 247: «Arbeidskapitalen, målt i kundefordrings- og
 * leverandørgjeldsdager, gir … {{arbeidskapital.gap}}» was refused as
 * `wrong_figure_name`). A part's name before an `arbeidskapital` slot is
 * read as the total's only inside an aside set off by commas right after the
 * total's name; anywhere else it governs as itself.
 */
export const WORKING_CAPITAL: NamedFigure = 'arbeidskapital';
export const WORKING_CAPITAL_PARTS: readonly NamedFigure[] = ['kfd', 'lgd'];

/**
 * Every figure's forms: the nb.json label first, then definite, genitive
 * and plural forms, then paraphrases. `tkOml` («Totalkapitalens
 * omløpshastighet», `fig.tkOml`) is never a slot; it is listed so its name
 * is read as its own and never as `oml`'s.
 */
export const FIGURE_NAMES: Readonly<Record<NamedFigure, readonly string[]>> = {
  driftsmargin: ['driftsmargin', 'driftsmarginen', 'driftsmarginens', 'driftsmarginer', 'driftsmarginene'],
  ebitda: [
    'ebitda-margin',
    'ebitda-marginen',
    'ebitda-marginens',
    'ebitda-marginer',
    'ebitda-marginene',
    'ebitdamargin',
    'ebitdamarginen',
    'ebitdamarginens',
  ],
  vare: ['varekostnadsandel', 'varekostnadsandelen', 'varekostnadsandelens', 'varekostnadsandeler', 'varekostnadsandelene'],
  lonn: ['lønnskostnadsandel', 'lønnskostnadsandelen', 'lønnskostnadsandelens', 'lønnskostnadsandeler', 'lønnskostnadsandelene'],
  andre: ['andel andre driftskostnader', 'andelen andre driftskostnader', 'andelen av andre driftskostnader'],
  total: ['total kostnadsandel', 'den totale kostnadsandelen', 'den totale kostnadsandelens'],
  omsArsverk: ['omsetning per årsverk', 'omsetningen per årsverk'],
  lonnArsverk: ['lønnskostnad per årsverk', 'lønnskostnaden per årsverk', 'lønnskostnader per årsverk', 'lønnskostnadene per årsverk'],
  kfd: ['kundefordringsdager', 'kundefordringsdagene', 'kundefordringsdagenes'],
  lgd: ['leverandørgjeldsdager', 'leverandørgjeldsdagene', 'leverandørgjeldsdagenes'],
  oml: [
    'omløpshastighet driftseiendeler',
    'omløpshastigheten',
    'omløpshastighetens',
    'omløpshastighet',
    // Story 4.3b, P3 of PR #96: a correct form that misspelled_figure_name refused as a misspelling.
    'omløpshastigheter',
    'omløpshastigheten på driftseiendelene',
    'omløpshastigheten på driftseiendeler',
    'omløpshastigheten for driftseiendelene',
    'omløpshastigheten for driftseiendeler',
    'omløpshastighet for driftseiendeler',
    'omløpshastighet på driftseiendeler',
    'omløpshastigheten til driftseiendelene',
  ],
  totalkapitalrentabilitet: [
    'totalkapitalrentabilitet',
    'totalkapitalrentabiliteten',
    'totalkapitalrentabilitetens',
    'rentabiliteten på totalkapitalen',
  ],
  // Story 4.3b, P3 of PR #96: «egenkapitalandelene» and «kontantandelene», correct forms refused as misspellings.
  egenkapitalandel: ['egenkapitalandel', 'egenkapitalandelen', 'egenkapitalandelens', 'egenkapitalandeler', 'egenkapitalandelene'],
  kontant: ['kontantandel', 'kontantandelen', 'kontantandelens', 'kontantandeler', 'kontantandelene'],
  vekst: ['omsetningsvekst', 'omsetningsveksten', 'omsetningsvekstens', 'veksten i omsetningen'],
  arbeidskapital: [
    'arbeidskapital (kundefordringsdager og leverandørgjeldsdager)',
    // The label in the definite form, as sample run 252 wrote it (Meinich, 2026-11-29).
    'arbeidskapitalen (kundefordringsdager og leverandørgjeldsdager)',
    'arbeidskapital',
    'arbeidskapitalen',
    'arbeidskapitalens',
  ],
  tkOml: ['totalkapitalens omløpshastighet', 'omløpshastigheten på totalkapitalen', 'omløpshastigheten for totalkapitalen'],
};

// ---------------------------------------------------------------------------
// Direction (decision 5). The clause before a slot is the model's words since
// the latest of the sentence start, «.», «!», «?», «,», «;», «:», «(», «)»,
// the previous slot, or one of these words.

/** Words that begin a new clause. */
export const CLAUSE_WORDS: readonly string[] = ['og', 'men', 'mens', 'eller'];

/** A direction word in the clause before a direction slot refuses (direction_word_before_slot). */
export const DIRECTION_WORDS_BEFORE_SLOT: readonly string[] = [
  'ikke',
  'aldri',
  'høyere',
  'lavere',
  'bedre',
  'dårligere',
  'mer',
  'mindre',
  'over',
  'under',
];

/** R16: one of these right before one of `AVERAGE_WORDS`, outside a slot, refuses (direction_phrase_outside_slot). */
export const DIRECTION_BEFORE_AVERAGE: readonly string[] = [
  'over',
  'under',
  'lik',
  'høyere enn',
  'lavere enn',
  'bedre enn',
  'dårligere enn',
  'rundt',
  'nær',
];

export const AVERAGE_WORDS: readonly string[] = ['median', 'medianen', 'snittet', 'gjennomsnittet'];

/** R16: these refuse alone, anywhere outside a slot. */
export const AVERAGE_ALONE: readonly string[] = ['snitt', 'snittet', 'gjennomsnitt', 'gjennomsnittet', 'gjennomsnittlig'];

/**
 * value_after_direction (Story 5.5b, decision 1): a direction slot, then only
 * one of these words, with or without a comma before it, then directly an
 * `egen`, `median` or `beste` slot. «ligger {{x.retning}} med {{x.egen}}»
 * reads as the distance from the median («ligger under medianen med 4,1 %»),
 * not as the company's own value. Of run 770's 4 367 stored templates, 3 056
 * write «{{x.retning}} med {{x.egen|median|beste}}», and 3 112 with the comma
 * form «{{x.retning}}, med …» added.
 * «{{x.retning}}, med en grense … {{x.beste}}», where words stand between
 * «med» and the slot, passes.
 */
export const VALUE_AFTER_DIRECTION: readonly string[] = ['med'];

/**
 * The own value compared with the boundary in the model's words (Meinich, 2026-11-28, after sample run
 * 234: «grensen for beste fjerdedel er {{x.beste}}, og selskapets egen verdi ligger over den»): one of
 * these, outside a slot, in a sentence that holds a `beste` slot or one of `BOUNDARY_WORDS`, refuses
 * (compares_with_boundary). Where lower is better the boundary can lie below the own value, so the model
 * never states the side; the engine's slots do.
 */
export const BOUNDARY_COMPARISONS: readonly string[] = [
  'over',
  'under',
  // Story 5.5b, decision 2: the comparison written out (5 stored templates of run 770).
  'høyere enn grensen',
  'lavere enn grensen',
];

/** Words that name the boundary of beste fjerdedel (compares_with_boundary). */
export const BOUNDARY_WORDS: readonly string[] = ['grensen', 'beste fjerdedel'];

/**
 * on_the_boundary (Story 5.5b, Meinich's reading of 2026-12-04): «på grensen for beste fjerdedel» reads oddly; the
 * fragments write «som er grensen for beste fjerdedel». 3 113 of run 892's 4 518 stored templates, from the profit
 * fragment of decision 1.
 */
export const ON_THE_BOUNDARY: readonly string[] = ['på grensen for beste fjerdedel'];

/** A placement slot's clause must hold one of these verbs (placement_without_verb). */
export const PLACEMENT_VERBS: readonly string[] = [
  'er',
  'gjør',
  'ligger',
  'var',
  'står',
  'presterer',
  'plasserer',
  'kommer',
  'befinner',
];

/**
 * placement_without_count (Story 5.5b, Meinich's reading of 2026-12-04): a placement says what it is among. The
 * text's first placement slot is followed by `PLACEMENT_COUNT_WORD` and the {{antall}} slot; since {{antall}} is
 * written once (slot_used_twice), every later placement slot is followed by `LATER_PLACEMENT_COUNT`. Anything else
 * refuses: «av de andre», «av de samme selskapene», nothing. 1 287 of run 892's 4 518 stored templates, 40 of them
 * with «av de andre».
 */
export const PLACEMENT_COUNT_WORD = 'av';
export const LATER_PLACEMENT_COUNT = 'av de sammenlignbare selskapene';

// ---------------------------------------------------------------------------
// Other wording (decision 6, Boundaries).

/** rank_word_outside_slot: rank words are the engine's, in its `rang` slots. */
export const RANK_WORDS: readonly string[] = ['størst', 'største', 'minst', 'minste', 'viktigste'];

/**
 * absence_claim: the text never names what is missing. A word of
 * `ABSENCE_WORDS`, then, in the same clause (no «.», «,», «;», «:», «!» or
 * «?» between) and within `ABSENCE_WINDOW` characters, a word beginning with
 * one of `ABSENCE_OBJECTS`: «ingen gap», «ingen kapitalgap», «ingen
 * styrker», «ingen av nøkkeltallene …», «ingen engangsgap», «heller ingen
 * kapitalforskjeller» (the rule the measurement of Design Notes used,
 * .local/scratch-4.3/rules2.mjs).
 */
export const ABSENCE_WORDS: readonly string[] = ['ingen', 'ikke noen', 'heller ingen', 'ingenting'];
export const ABSENCE_OBJECTS: readonly string[] = ['gap…', 'kapitalgap…', 'engangs…', 'styrke…', 'nøkkeltall…', 'forskjell…', 'kapitalforskjell…'];
export const ABSENCE_WINDOW = 60;

/** causal_phrase. «altså» and «dermed» are not causal. */
export const CAUSAL_PHRASES: readonly string[] = ['derfor', 'fordi', 'hvilket betyr', 'som betyr', 'som følge', ', så', 'slik at'];

/**
 * rank_among_companies: a rank slot ranks the company's own one-off capital
 * gaps, never the company among the peers (Meinich, 2026-11-28, after sample
 * run 250: «{{arbeidskapital.rang}} blant de sammenlignbare selskapene»). Any
 * of these in the clause right after a rank slot refuses.
 */
export const RANK_COMPANY_WORDS: readonly string[] = ['selskap…'];

/**
 * immediate_word: a one-off amount is released «én gang», not at once («med
 * engang» means immediately; Meinich, 2026-11-28, after sample run 250).
 */
export const IMMEDIATE_WORDS: readonly string[] = ['med engang', 'med en gang', 'umiddelbart'];

/** sum_phrase: profit and capital gaps are never added. */
export const SUM_PHRASES: readonly string[] = ['til sammen', 'totalt', 'i alt', 'sammenlagt', 'summen'];

/** other_years: v1 makes no claim about other years or persistence. */
export const OTHER_YEARS: readonly string[] = [
  'i fjor',
  'fjorårets',
  'tidligere år',
  'neste år',
  'trend',
  'trenden',
  'utvikling',
  'utviklingen',
  'fremover',
  'framover',
  'varig',
  'vedvar…',
  'vil fortsette',
  'over tid',
];

/** note_paraphrase: the missing-document note is the card's own (Story 5.5a, decision 1), never the model's words. */
export const NOTE_PARAPHRASES: readonly string[] = [
  'demoversjon',
  'demoversjonen',
  'dokumenttall',
  'dokumenttallene',
  'regnskapstall',
  'regnskapstallene',
  'datasettet',
  'ikke lastet',
  'uten tall',
  // The R15 note texts' own wordings (explanation.note.* in nb.json), when the model writes them itself (review R13).
  'kunne ikke leses sikkert',
  'er ikke lest inn',
  'ikke lest i denne versjonen',
  'er ikke med i analysen',
];

/** meta_text: words about the text itself, a self-correction or the template. */
export const META_TEXT: readonly string[] = [
  'rettere',
  'riktig tekst',
  'teksten',
  'beskrivelse',
  'beskrivelsen',
  'vurdering',
  'vurderingen',
  'slot',
  'sloten',
  'slots',
  'slotene',
  'json',
  'malen',
  'i stedet',
  'skal skrive',
  'skal ikke gjentas',
];

/** english_text. */
export const ENGLISH_WORDS: readonly string[] = [
  'the',
  'is',
  'are',
  'let',
  'me',
  'of',
  'and',
  'this',
  'that',
  'with',
  'must',
  'should',
  'since',
  'writing',
  'properly',
];

/** literal_better: the payload's `better` key written out. */
export const LITERAL_BETTER: readonly string[] = ['høyere-er-bedre', 'lavere-er-bedre'];
