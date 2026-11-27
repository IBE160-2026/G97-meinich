// The committed known-bad and known-good texts (Story 4.2; FR-53, SM-4):
// every known-bad text fails with its own stated reason, every reason has
// one, and every known-good text passes. The count is in the title, so a
// case removed from the file shows in the test's name and fails it.
import { describe, expect, it } from 'vitest';
import nb from '../../src/messages/nb.json' with { type: 'json' };
import { KEY_FIGURE_ROWS } from '../../src/analysis/key-figure-rows.ts';
import {
  formatCount,
  formatDays,
  formatKronerExact,
  formatPercent,
  formatTurnover,
  formatWholePercent,
} from '../../src/engine/format.ts';
import { FIGURE_TEST_REASONS, figureTest } from '../../src/explanation/figure-test.ts';
import {
  BASE,
  WITHOUT_DIGIT_CHECK,
  buildAnalysis,
  readFixture,
  storedRow,
  type KnownBad,
  type KnownGood,
} from './figure-fixture.ts';

const KNOWN_BAD = readFixture<{ readonly cases: readonly KnownBad[] }>('known-bad.json').cases;
const KNOWN_GOOD = readFixture<{ readonly cases: readonly KnownGood[] }>('known-good.json').cases;

function run(known: KnownBad) {
  const analysis = buildAnalysis(known.slots);
  const row = storedRow(known.template, analysis, known.row);
  const options = known.templateCheck === 'without_digit_check' ? WITHOUT_DIGIT_CHECK : {};
  return figureTest(row, known.analysis === null ? null : analysis, 'demo', options);
}

/** What format.ts or nb.json writes for a fixture slot, by its id. */
function written(id: string, value: string | null): string {
  if (id === 'aar') return String(value);
  if (id === 'antall') return nb['analysis.peerCount'].replace('{n}', formatCount(Number(value)));
  if (id === 'mangler.dokument') return nb['keyFigures.notInDataset.state'];
  const [figure = '', field = ''] = id.split('.');
  if (value === null) return 'a figure slot with no value';
  if (field === 'plassering') return formatWholePercent(value);
  if (field === 'gap') return formatKronerExact(value);
  const unit = KEY_FIGURE_ROWS[figure as keyof typeof KEY_FIGURE_ROWS].unit;
  if (unit === 'percent') return formatPercent(value);
  if (unit === 'days') return formatDays(value);
  if (unit === 'turnover') return formatTurnover(value);
  return formatKronerExact(value);
}

const WORDS = new Set([
  nb['explanation.direction.above'],
  nb['explanation.direction.below'],
  nb['explanation.direction.equal'],
  nb['explanation.rank.1'],
  nb['explanation.rank.2'],
  nb['explanation.rank.3'],
]);

describe('the hand-made analysis (decision 10)', () => {
  it('each slot text is what format.ts or nb.json writes for its value', () => {
    const isWord = (id: string) => /\.(retning|rang)$/.test(id);
    const words = BASE.slots.filter((slot) => isWord(slot.id));
    const others = BASE.slots.filter((slot) => !isWord(slot.id));
    expect(words).toHaveLength(6);
    expect(others).toHaveLength(22);
    for (const slot of words) expect([WORDS.has(slot.text), slot.value], slot.id).toEqual([true, null]);
    for (const slot of others) expect(slot.text, slot.id).toBe(written(slot.id, slot.value));
  });

  it('holds no orgnr: no nine-digit run in any id, name, text or template (a slot value in øre may have nine digits)', () => {
    const strings = [
      BASE.subject,
      ...BASE.peers,
      ...BASE.slots.flatMap((slot) => [slot.id, slot.text]),
      ...KNOWN_BAD.flatMap((known) => [known.name, known.template ?? '', JSON.stringify(known.row ?? {}), JSON.stringify(known.slots ?? {})]),
      ...KNOWN_GOOD.flatMap((known) => [known.name, known.template]),
    ];
    expect(strings.length).toBeGreaterThan(100);
    expect(strings.filter((text) => /\d{9}/.test(text.replace(/\u00a0/g, '')))).toEqual([]);
  });
});

describe('the known-bad texts (FR-53)', () => {
  it('rejects all 37 known-bad texts, each for its own reason', () => {
    expect(KNOWN_BAD).toHaveLength(37);
    for (const known of KNOWN_BAD) expect(run(known), known.name).toEqual({ kind: 'fail', reason: known.reason });
  });

  it('every reason has a known-bad case', () => {
    expect(FIGURE_TEST_REASONS).toHaveLength(14);
    const stated = new Set(KNOWN_BAD.map((known) => known.reason));
    for (const reason of FIGURE_TEST_REASONS) expect(stated.has(reason), reason).toBe(true);
  });

  it('passes all 6 known-good texts', () => {
    expect(KNOWN_GOOD).toHaveLength(6);
    const analysis = buildAnalysis();
    for (const known of KNOWN_GOOD) expect(figureTest(storedRow(known.template, analysis), analysis, 'demo'), known.name).toEqual({ kind: 'pass' });
  });
});
