// The phrase test's hand-made analysis (Story 4.3a): the figure test's
// fixture (test/fixtures/figure-test/analysis.json, invented values, no
// orgnr) with a payload that names a profit gap (driftsmargin), two capital
// gaps (oml first, then lgd), one strength (totalkapitalrentabilitet) and
// the missing-document note, so R14's required slots are the profit gap,
// each capital gap with its rank, a slot of the strength and the note.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import nb from '../../src/messages/nb.json' with { type: 'json' };
import type { ExplanationAnalysis, PayloadItem, PayloadSlot } from '../../src/analysis/explanation-payload.ts';
import type { PhraseTestReason } from '../../src/explanation/phrase-test.ts';
import { buildAnalysis } from './figure-fixture.ts';

const FIXTURES = path.join(import.meta.dirname, '../fixtures/phrase-test');

export function readPhraseFixture<T>(name: string): T {
  return JSON.parse(readFileSync(path.join(FIXTURES, name), 'utf8')) as T;
}

/** A payload item the fixture can leave out. */
export type Item = 'profit' | 'capital' | 'strength' | 'note';

/** The figure test's analysis with the payload's lists empty: no slot is required (R14). */
export const MINIMAL: ExplanationAnalysis = buildAnalysis();

function slotsOf(analysis: ExplanationAnalysis, figure: string, fields: readonly string[]): PayloadSlot[] {
  return fields.map((field) => {
    const slot = analysis.slots.find((candidate) => candidate.id === `${figure}.${field}`);
    if (slot === undefined) throw new Error(`the fixture has no ${figure}.${field}`);
    return { id: slot.id, text: slot.text };
  });
}

const COMPARED = ['egen', 'median', 'beste', 'plassering', 'retning'] as const;

/** The fixture analysis with the full payload, less the items in `without`. */
export function fullAnalysis(without: readonly Item[] = []): ExplanationAnalysis {
  const base = MINIMAL;
  const profit: PayloadItem = { name: nb['fig.driftsmargin'], better: 'higher', slots: slotsOf(base, 'driftsmargin', [...COMPARED, 'gap']) };
  const oml: PayloadItem = { name: nb['fig.oml'], better: 'higher', slots: slotsOf(base, 'oml', [...COMPARED, 'gap', 'rang']) };
  const lgd: PayloadItem = { name: nb['fig.lgd'], better: 'higher', slots: slotsOf(base, 'lgd', [...COMPARED, 'gap', 'rang']) };
  const strength: PayloadItem = { name: nb['fig.tkr'], better: 'higher', slots: slotsOf(base, 'totalkapitalrentabilitet', COMPARED) };
  const note = base.slots.find((slot) => slot.id === 'mangler.dokument');
  if (note === undefined) throw new Error('the fixture has no mangler.dokument');
  return {
    ...base,
    payload: {
      ...base.payload,
      profit_gaps_per_year: without.includes('profit') ? [] : [profit],
      capital_gaps_one_off: without.includes('capital') ? [] : [oml, lgd],
      strengths: without.includes('strength') ? [] : [strength],
      notes: without.includes('note') ? [] : [{ id: note.id, text: note.text }],
    },
  };
}

/** One case of known-bad.json. */
export type PhraseKnownBad = {
  readonly name: string;
  readonly reason: PhraseTestReason;
  readonly template: string;
  readonly without?: readonly Item[];
};

/** One case of known-good.json. */
export type PhraseKnownGood = { readonly name: string; readonly template: string };
