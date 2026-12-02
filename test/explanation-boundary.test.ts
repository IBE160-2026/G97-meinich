// One way to the default analysis (Story 5.5a, decision 7; review of PR #99,
// P1): the analysis page's explanation card and `pnpm explain` both reach
// `explanationAnalysis` through `standardAnalysis` in
// src/analysis/explanation-payload.ts, so a change to one cannot leave the
// other computing another digest, which would withhold every stored text as
// `digest_mismatch`. Only that module and the tests call it.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { listRepositoryFiles } from '../scripts/check-no-public-env.ts';

const MODULE = 'src/analysis/explanation-payload.ts';
const CALL = /\bexplanationAnalysis\s*[(<]/;
const SOURCE = /\.(?:ts|tsx|mts|cts|js|mjs|cjs)$/;

describe('the default analysis goes one way', () => {
  const sources = listRepositoryFiles()
    .filter((file) => SOURCE.test(file))
    .map((file) => file.replaceAll('\\', '/'));

  it('explanationAnalysis is called only by explanation-payload.ts', () => {
    const callers = sources.filter((file) => CALL.test(readFileSync(file, 'utf8')));
    // The module itself calls it (in standardAnalysis), so the search finds something.
    expect(callers).toContain(MODULE);
    expect(callers.filter((file) => file !== MODULE && !file.startsWith('test/'))).toEqual([]);
  });

  it('the page and pnpm explain both call standardAnalysis', () => {
    const calls = (file: string) => /\bstandardAnalysis\s*\(/.test(readFileSync(file, 'utf8'));
    expect(calls('src/components/analysis/analysis-page.tsx')).toBe(true);
    // pnpm explain and the seed loader reach it through defaultAnalysis (scripts/explain-compute.ts).
    expect(/\bdefaultAnalysis\s*\(/.test(readFileSync('scripts/explain-compute.ts', 'utf8'))).toBe(true);
    expect(/return standardAnalysis\(/.test(readFileSync(MODULE, 'utf8'))).toBe(true);
  });
});
