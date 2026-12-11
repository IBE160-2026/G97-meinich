// The explanation card's view (Story 4.4; FR-52; AD-7, AD-13): what a stored
// row and the default analysis now give, on the figure test's and the phrase
// test's hand-made analysis (test/fixtures/figure-test/analysis.json with
// test/explanation/phrase-fixture.ts's payload; invented values, no orgnr).
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import {
  cardSentence,
  explanationCardView,
  slotLink,
  type ExplanationCardView,
  type FigureLink,
  type StoredExplanation,
} from '../../src/analysis/explanation-card.ts';
import type { ExplanationAnalysis, PayloadItem } from '../../src/analysis/explanation-payload.ts';
import { fillTemplate } from '../../src/explanation/template.ts';
import nb from '../../src/messages/nb.json' with { type: 'json' };
import { storedRow } from '../explanation/figure-fixture.ts';
import { fullAnalysis, MINIMAL, readPhraseFixture, type PhraseKnownGood } from '../explanation/phrase-fixture.ts';
import { narrow } from '../narrow.ts';

const ANALYSIS = fullAnalysis();
// The fixture analysis's note (its document is outside the demo data), which the card places itself (Story 5.5a).
const NOTE = nb['keyFigures.notInDataset.state'];
const [GOOD] = readPhraseFixture<{ cases: PhraseKnownGood[] }>('known-good.json').cases;
if (GOOD === undefined) throw new Error('the phrase test has no known-good case');

function stored(template: string | null, overrides: Parameters<typeof storedRow>[2] = {}, loadedDataset: 'demo' | 'full' | null = 'demo'): StoredExplanation {
  return { row: storedRow(template, ANALYSIS, overrides), loadedDataset };
}

/** The card as the page builds it (`explanationCardView`: the view, and a log line for a withheld row). */
// The loaded tag is the stored row's own unless a test names one; `demo` without a row, as the committed seed loads.
const card = (input: {
  stored: StoredExplanation | null;
  loadedDataset?: 'demo' | 'full' | null;
  analysis?: ExplanationAnalysis | null;
  adjusted?: boolean;
}): ExplanationCardView =>
  explanationCardView({
    stored: input.stored,
    loadedDataset: input.loadedDataset === undefined ? (input.stored?.loadedDataset ?? 'demo') : input.loadedDataset,
    analysis: input.analysis === undefined ? ANALYSIS : input.analysis,
    adjusted: input.adjusted ?? false,
  });

let out: MockInstance<typeof console.log>;
let err: MockInstance<typeof console.error>;
beforeEach(() => {
  out = vi.spyOn(console, 'log').mockImplementation(() => {});
  err = vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

/** The withheld lines logged so far: one JSON line per withheld row, the reason and nothing naming the company. */
const withheldLines = (...reasons: string[]) =>
  reasons.map((reason) => [JSON.stringify({ level: 'warn', event: 'analysis.explanationWithheld', reason })]);

const NO_TEXT = 'Det finnes ingen lagret forklaring for dette selskapet.';
const ADJUSTED = 'Forklaringen gjelder standard peer-gruppe. Tilbakestill for å se den.';
const NOTHING = 'Analysen mot standard peer-gruppe har ingen gap og ingen styrke å forklare.';

describe('explanationCard', () => {
  it('a passing row is shown', () => {
    const view = narrow(card({ stored: stored(GOOD.template) }), 'shown');
    expect(out.mock.calls).toEqual([]);
    expect(view.parts.map((part) => part.text).join('')).toBe(fillTemplate(GOOD.template, ANALYSIS.slots));
    // Every slot text is its own part; the model's words carry no link.
    const gap = '1 234 567 kr';
    expect(view.parts.find((part) => part.text === gap)).toEqual({ text: gap, link: { kind: 'hero' } });
    expect(view.parts.filter((part) => part.link === null && part.text.includes('Driftsmarginen'))).not.toHaveLength(0);
    expect(cardSentence(view)).toBeNull();
    // Only text and links leave the module: no slot id, template or digest.
    const sent = JSON.stringify(view);
    expect(sent).not.toMatch(/\{\{|driftsmargin\.|mangler\.dokument/);
    expect(sent).not.toContain(ANALYSIS.digest);
  });

  it('a digest mismatch is withheld and logged', () => {
    const view = card({ stored: stored(GOOD.template, { analysis_digest: 'f'.repeat(64) }) });
    expect(view).toEqual({ kind: 'withheld', reason: 'digest_mismatch', note: NOTE });
    expect(cardSentence(view)).toBe(NO_TEXT);
    expect(out.mock.calls).toEqual(withheldLines('digest_mismatch'));
    expect(err.mock.calls).toEqual([]);
  });

  it.each([
    // parseTemplate accepts it; the figure test refuses its number word.
    ['the figure test', `${GOOD.template} Det er tre gap.`, 'number_word'],
    // The figure test passes it (no number); the phrase test refuses its «bør».
    ['the phrase test', `${GOOD.template} Selskapet bør se på kostnadene.`, 'recommending_phrase'],
  ] as const)('a refused row is withheld with its reason: %s', (_label, template, reason) => {
    const view = card({ stored: stored(template) });
    expect(view).toEqual({ kind: 'withheld', reason, note: NOTE });
    expect(cardSentence(view)).toBe(NO_TEXT);
    expect(out.mock.calls).toEqual(withheldLines(reason));
  });

  it('no row', () => {
    const view = card({ stored: null });
    expect(view).toEqual({ kind: 'none', note: NOTE });
    expect(cardSentence(view)).toBe(NO_TEXT);
    expect(out.mock.calls).toEqual([]);
  });

  it('a failed row', () => {
    const view = card({ stored: stored(null, { status: 'failed', slot_ids: null }) });
    expect(view).toEqual({ kind: 'withheld', reason: 'not_explained', note: NOTE });
    expect(cardSentence(view)).toBe(NO_TEXT);
    expect(out.mock.calls).toEqual(withheldLines('not_explained'));
  });

  it('a row of another dataset, or with no dataset loaded, is withheld as dataset_mismatch', () => {
    const withheld = { kind: 'withheld', reason: 'dataset_mismatch', note: NOTE };
    // A row of `full` under `demo` (a loaded `full` has its own notice, below).
    expect(card({ stored: stored(GOOD.template, { dataset: 'full' }, 'demo') })).toEqual(withheld);
    expect(card({ stored: stored(GOOD.template, {}, null) })).toEqual(withheld);
    expect(card({ stored: stored(GOOD.template, { dataset: 'full' }, null) })).toEqual(withheld);
  });

  it('a row beside an empty standard group is withheld as no_analysis', () => {
    // With no default analysis there is no note either.
    expect(card({ stored: stored(GOOD.template), analysis: null })).toEqual({ kind: 'withheld', reason: 'no_analysis', note: null });
    expect(card({ stored: null, analysis: null })).toEqual({ kind: 'none', note: null });
  });

  it('nothing to explain has its own sentence', () => {
    // MINIMAL's payload names no gap and no strength, and it has no note.
    for (const adjusted of [false, true]) {
      const view = card({ stored: null, analysis: MINIMAL, adjusted });
      expect(view).toEqual({ kind: 'nothing', note: null });
      expect(cardSentence(view)).toBe(NOTHING);
    }
    expect(nb['explanation.card.nothing']).toBe(NOTHING);
  });

  // Story 5.7, decision 2: `pnpm seed:full` loads no explanation, and the card says why instead of «ingen lagret».
  it('on full data the card shows the full notice', () => {
    const FULL = 'Forklaringstekstene er bare skrevet for demodataene. Med det fulle datasettet vises ingen forklaring.';
    expect(nb['explanation.card.fullDataset']).toBe(FULL);
    for (const adjusted of [false, true]) {
      const view = card({ stored: null, loadedDataset: 'full', adjusted });
      expect(view).toEqual({ kind: 'fullDataset', note: NOTE });
      expect(cardSentence(view)).toBe(FULL);
    }
    // No stored row is shown on `full`, even one that would pass.
    expect(card({ stored: stored(GOOD.template, { dataset: 'full' }, 'full') })).toEqual({ kind: 'fullDataset', note: NOTE });
    // `nothing` needs no stored text and comes first.
    expect(card({ stored: null, loadedDataset: 'full', analysis: MINIMAL })).toEqual({ kind: 'nothing', note: null });
    // On `demo` a company without a row keeps the no-text sentence.
    expect(cardSentence(card({ stored: null, loadedDataset: 'demo' }))).toBe(NO_TEXT);
    expect(out.mock.calls).toEqual([]);
  });

  it('an adjusted group with a valid default text', () => {
    const view = card({ stored: stored(GOOD.template), adjusted: true });
    expect(view).toEqual({ kind: 'adjusted', note: NOTE });
    expect(cardSentence(view)).toBe(ADJUSTED);
    expect(out.mock.calls).toEqual([]);
  });

  it('an adjusted group without a default text', () => {
    const view = card({ stored: null, adjusted: true });
    expect(view).toEqual({ kind: 'none', note: NOTE });
    expect(cardSentence(view)).toBe(NO_TEXT);
  });

  it('an adjusted group whose default text fails a check', () => {
    const digest = card({ stored: stored(GOOD.template, { analysis_digest: 'f'.repeat(64) }), adjusted: true });
    expect(digest).toEqual({ kind: 'withheld', reason: 'digest_mismatch', note: NOTE });
    expect(cardSentence(digest)).toBe(NO_TEXT);
    const phrase = card({ stored: stored(`${GOOD.template} Selskapet bør se på kostnadene.`), adjusted: true });
    expect(phrase).toEqual({ kind: 'withheld', reason: 'recommending_phrase', note: NOTE });
    expect(cardSentence(phrase)).toBe(NO_TEXT);
    expect(out.mock.calls).toEqual(withheldLines('digest_mismatch', 'recommending_phrase'));
  });
});

// Story 5.5a, decision 1: the card places the note itself, in every state, once; the model never writes it.
describe('the note', () => {
  const STATES: readonly (readonly [ExplanationCardView['kind'], () => ExplanationCardView])[] = [
    ['shown', () => card({ stored: stored(GOOD.template) })],
    ['adjusted', () => card({ stored: stored(GOOD.template), adjusted: true })],
    ['none', () => card({ stored: null })],
    ['withheld', () => card({ stored: stored(GOOD.template, { analysis_digest: 'f'.repeat(64) }) })],
    // An analysis that names nothing, with the fixture's note.
    ['nothing', () => card({ stored: null, analysis: { ...MINIMAL, note: NOTE } })],
  ];

  it.each(STATES)('the card shows the note once when %s', (kind, view) => {
    const shown = view();
    expect(shown.kind).toBe(kind);
    expect(shown.note).toBe(NOTE);
    // Never inside the model's text or the card's sentence: the one copy is the note's own.
    const parts = shown.kind === 'shown' ? shown.parts.map((part) => part.text).join('') : '';
    expect(`${parts} ${cardSentence(shown) ?? ''}`).not.toContain(NOTE);
  });

  it('no note without one in the default analysis', () => {
    const without = fullAnalysis(['note']);
    expect(without.note).toBeNull();
    const views = [
      card({ stored: null, analysis: without }),
      card({ stored: stored(GOOD.template), analysis: without }),
      card({ stored: null, analysis: MINIMAL }),
      card({ stored: null, analysis: null }),
      card({ stored: stored(GOOD.template), analysis: null }),
    ];
    // The note is outside the digest: the stored text still matches the analysis without one, and is shown.
    expect(views.map((view) => view.kind)).toEqual(['none', 'shown', 'nothing', 'none', 'withheld']);
    for (const view of views) expect(view.note, view.kind).toBeNull();
  });
});

/** The fixture analysis with its capital gaps in `order` (rank 1 first). */
function withCapital(order: readonly string[]): ExplanationAnalysis {
  const items: PayloadItem[] = order.map((figure) => ({
    name: figure,
    slots: [`${figure}.gap`, `${figure}.rang`].map((id) => ({ id, text: '' })),
  }));
  return { ...ANALYSIS, payload: { ...ANALYSIS.payload, capital_gaps_one_off: items } };
}

const HERO: FigureLink = { kind: 'hero' };
const CAPITAL: FigureLink = { kind: 'capital' };
const PEERS: FigureLink = { kind: 'peers' };
const row = (figure: 'driftsmargin' | 'oml' | 'lgd' | 'kfd' | 'totalkapitalrentabilitet'): FigureLink => ({ kind: 'row', figure });

// Decision 5's table, one row per case; the capital order is rank 1 first.
const LINK_TABLE: readonly (readonly [string, readonly string[], FigureLink | null])[] = [
  ['driftsmargin.gap', ['oml', 'lgd'], HERO],
  ['oml.gap', ['oml', 'lgd', 'arbeidskapital'], CAPITAL],
  ['arbeidskapital.gap', ['arbeidskapital', 'kfd', 'lgd'], CAPITAL],
  ['kfd.gap', ['arbeidskapital', 'kfd', 'lgd'], row('kfd')],
  ['lgd.gap', ['oml', 'lgd'], row('lgd')],
  ['lgd.gap', ['arbeidskapital', 'kfd', 'lgd'], row('lgd')],
  ['oml.gap', ['lgd', 'oml'], row('oml')],
  ['arbeidskapital.gap', ['oml', 'arbeidskapital'], null],
  ['arbeidskapital.gap', ['lgd', 'oml', 'arbeidskapital'], null],
  ['driftsmargin.egen', [], row('driftsmargin')],
  ['driftsmargin.median', [], row('driftsmargin')],
  ['driftsmargin.beste', [], row('driftsmargin')],
  ['driftsmargin.plassering', [], row('driftsmargin')],
  ['totalkapitalrentabilitet.egen', [], row('totalkapitalrentabilitet')],
  ['lgd.beste', [], row('lgd')],
  ['antall', [], PEERS],
  ['aar', [], null],
  ['driftsmargin.retning', [], null],
  ['oml.rang', ['oml', 'lgd'], null],
];

describe('the figure links (decision 5)', () => {
  it('every slot field links as the table says', () => {
    expect(LINK_TABLE).toHaveLength(19);
    for (const [id, order, expected] of LINK_TABLE) {
      expect(slotLink(id, withCapital(order)), `${id} with ${order.join(', ')}`).toEqual(expected);
    }
  });

  it('throws on a gap the payload does not name', () => {
    expect(() => slotLink('kfd.gap', withCapital(['oml']))).toThrow('the payload names no gap kfd.gap');
  });

  it('a shown text links each number and no word', () => {
    const view = narrow(card({ stored: stored(GOOD.template) }), 'shown');
    const linked = view.parts.filter((part) => part.link !== null);
    expect(linked.map((part) => part.text)).toEqual([
      '−5,3 %',
      '4,2 %',
      '17 %',
      '12 sammenlignbare selskaper',
      '11,8 %',
      '1 234 567 kr',
      '0,65',
      '2 500 000 kr',
      '640 000 kr',
      '21,4 %',
    ]);
    // The year and the direction and rank words are text without a link (the note is no part: the card's own, Story 5.5a).
    for (const word of ['2025', 'under medianen', 'det største kapitalgapet', 'det nest største kapitalgapet', 'over medianen']) {
      expect(view.parts.filter((part) => part.text === word), word).toEqual([{ text: word, link: null }]);
    }
  });
});
