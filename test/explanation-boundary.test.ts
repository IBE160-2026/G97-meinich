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

  // Story 5.9 (L558): the group the page checks the explanation against is
  // assembled by peerGroupsAt, which test/db/explanation-default.test.ts
  // calls too, so a change to the page's band, funnel or assembly reaches the
  // test that holds the page's digest equal to pnpm explain's.
  it('the page assembles its group through peerGroupsAt', () => {
    const page = readFileSync('src/components/analysis/analysis-page.tsx', 'utf8');
    expect(page).toMatch(/\bpeerGroupsAt\s*\(/);
    expect(page).not.toMatch(/\bassemblePeerGroup\s*\(/);
    expect(page).toMatch(/\.standard\(\)/);
    const dbTest = readFileSync('test/db/explanation-default.test.ts', 'utf8');
    expect(dbTest).toMatch(/\bpeerGroupsAt\s*\(/);
    expect(dbTest).not.toMatch(/\bassemblePeerGroup\s*\(/);
  });
});
