// The CLI's explanation check (Story 4.2, decision 8): `pnpm seed` runs as
// plain node, so it reaches scripts/explain-compute.ts, the figure test and
// the phrase test (Story 4.3a) through Vite's module runner (`moduleRunnerCheck` in scripts/seed-load.ts).
// test/db/seed-explanations.test.ts imports them directly, so this is the
// test that runs the CLI's own path.
import { describe, expect, it } from 'vitest';
import { moduleRunnerCheck } from '../scripts/seed-load.ts';
import { storedRow } from './explanation/figure-fixture.ts';
import { fullAnalysis, MINIMAL } from './explanation/phrase-fixture.ts';

describe('moduleRunnerCheck', () => {
  it('resolves subjectAnalysis, figureTest, phraseTest and namesSomething through the module runner', async () => {
    const loaded = await moduleRunnerCheck(process.cwd())();
    expect(typeof loaded.subjectAnalysis).toBe('function');
    expect(typeof loaded.figureTest).toBe('function');
    // The figure test it returns is the real one: a failed row is not explained.
    const row = { status: 'failed', template: null, slot_ids: null, filing_year: 2025, analysis_digest: '', dataset: 'demo' } as const;
    expect(loaded.figureTest(row, null, 'demo')).toEqual({ kind: 'fail', reason: 'not_explained' });
    // The phrase test it returns is the real one: a «bør» is refused.
    expect(typeof loaded.phraseTest).toBe('function');
    const advising = 'Selskapet bør se på {{aar}}.';
    expect(loaded.phraseTest(storedRow(advising, MINIMAL), MINIMAL)).toEqual({ kind: 'fail', reason: 'recommending_phrase' });
    // Story 5.5b: namesSomething is the real one: a payload with no gap and no strength names nothing.
    expect(loaded.namesSomething({ ...MINIMAL.payload, profit_gaps_per_year: [], capital_gaps_one_off: [], strengths: [] })).toBe(false);
    expect(loaded.namesSomething(fullAnalysis().payload)).toBe(true);
  }, 60_000);
});
