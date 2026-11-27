// The CLI's explanation check (Story 4.2, decision 8): `pnpm seed` runs as
// plain node, so it reaches scripts/explain-compute.ts and the figure test
// through Vite's module runner (`moduleRunnerCheck` in scripts/seed-load.ts).
// test/db/seed-explanations.test.ts imports both directly, so this is the
// test that runs the CLI's own path.
import { describe, expect, it } from 'vitest';
import { moduleRunnerCheck } from '../scripts/seed-load.ts';

describe('moduleRunnerCheck', () => {
  it('resolves subjectAnalysis and figureTest through the module runner', async () => {
    const loaded = await moduleRunnerCheck(process.cwd())();
    expect(typeof loaded.subjectAnalysis).toBe('function');
    expect(typeof loaded.figureTest).toBe('function');
    // The figure test it returns is the real one: a failed row is not explained.
    const row = { status: 'failed', template: null, slot_ids: null, filing_year: 2025, analysis_digest: '', dataset: 'demo' } as const;
    expect(loaded.figureTest(row, null, 'demo')).toEqual({ kind: 'fail', reason: 'not_explained' });
  }, 60_000);
});
