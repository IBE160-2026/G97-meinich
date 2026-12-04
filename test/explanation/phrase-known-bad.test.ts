// The committed known-bad and known-good texts of the phrase test (Story
// 4.3a; FR-54): every known-bad text passes the figure test and fails the
// phrase test with its own stated reason, every reason has one, and every
// known-good text passes both. The counts are in the titles, so a case
// removed from a file shows in the test's name and fails it.
import { describe, expect, it } from 'vitest';
import { figureTest } from '../../src/explanation/figure-test.ts';
import { PHRASE_TEST_REASONS, phraseTest } from '../../src/explanation/phrase-test.ts';
import { storedRow } from './figure-fixture.ts';
import { fullAnalysis, readPhraseFixture, type PhraseKnownBad, type PhraseKnownGood } from './phrase-fixture.ts';

const KNOWN_BAD = readPhraseFixture<{ readonly cases: readonly PhraseKnownBad[] }>('known-bad.json').cases;
const KNOWN_GOOD = readPhraseFixture<{ readonly cases: readonly PhraseKnownGood[] }>('known-good.json').cases;

describe('the phrase test’s known-bad texts (FR-54)', () => {
  it('rejects all 48 known-bad texts, each for its own reason, and each passes the figure test', () => {
    expect(KNOWN_BAD).toHaveLength(48);
    for (const known of KNOWN_BAD) {
      const analysis = fullAnalysis(known.without);
      const row = storedRow(known.template, analysis);
      expect(figureTest(row, analysis, 'demo'), known.name).toEqual({ kind: 'pass' });
      expect(phraseTest(row, analysis), known.name).toEqual({ kind: 'fail', reason: known.reason });
    }
  });

  it('every reason has a known-bad case', () => {
    expect(PHRASE_TEST_REASONS).toHaveLength(26);
    const stated = new Set(KNOWN_BAD.map((known) => known.reason));
    for (const reason of PHRASE_TEST_REASONS) expect(stated.has(reason), reason).toBe(true);
  });

  it('passes all 10 known-good texts, through the figure test and the phrase test', () => {
    expect(KNOWN_GOOD).toHaveLength(10);
    const analysis = fullAnalysis();
    for (const known of KNOWN_GOOD) {
      const row = storedRow(known.template, analysis);
      expect([figureTest(row, analysis, 'demo'), phraseTest(row, analysis)], known.name).toEqual([{ kind: 'pass' }, { kind: 'pass' }]);
    }
  });

  it('holds no orgnr: no nine-digit run in any name or template', () => {
    const strings = [...KNOWN_BAD, ...KNOWN_GOOD].flatMap((known) => [known.name, known.template]);
    expect(strings).toHaveLength(116);
    expect(strings.filter((text) => /\d{9}/.test(text))).toEqual([]);
  });
});
