// One way to the default analysis (Story 5.5a, decision 7): the analysis
// page's card and `pnpm explain` compute the same digest for demo A and B
// against the loaded database. The page reads the candidates with the
// subject's own orgnr (`lookupCandidates` in analysis-page.tsx) and assembles
// the standard group through `peerGroupsAt` (src/analysis/peer-groups.ts),
// which this test calls too (Story 5.9, L558); pnpm explain reads every company's filings once
// per industry and year (`subjectAnalysis` in scripts/explain-compute.ts).
// Both reads run as `reader`, in a transaction that is rolled back; nothing is
// written.
import postgres from 'postgres';
import { afterAll, describe, expect, it } from 'vitest';
import { subjectAnalysis } from '../../scripts/explain-compute.ts';
import { standardAnalysis } from '../../src/analysis/explanation-payload.ts';
import { peerGroupsAt } from '../../src/analysis/peer-groups.ts';
import { funnelSubject, hasPeerGroup } from '../../src/analysis/view.ts';
import { DEMO_COMPANIES } from '../../src/demo-companies.ts';
import { loadCandidates, loadSubject } from '../../src/server/analysis.ts';
import { narrow } from '../narrow.ts';
import { supabaseDbUrl } from './db-env.ts';

const sql = postgres(supabaseDbUrl(), { max: 1, onnotice: () => {} });
type Tx = postgres.TransactionSql;
class Rollback extends Error {}

afterAll(async () => {
  await sql.end();
});

async function asReader(fn: (tx: Tx) => Promise<void>): Promise<void> {
  try {
    await sql.begin(async (tx) => {
      await tx`set local role reader`;
      await fn(tx);
      throw new Rollback();
    });
  } catch (error) {
    if (!(error instanceof Rollback)) throw error;
  }
}

/** The page's way: the subject, its candidates read with its own orgnr, the standard group from `peerGroupsAt`, `standardAnalysis`. */
async function pageAnalysis(orgnr: string, tx: Tx) {
  const subject = await loadSubject(orgnr, tx);
  if (subject === null || !hasPeerGroup(subject)) throw new Error(`${orgnr} has no peer group`);
  const funnel = funnelSubject(subject);
  const filing = subject.filing;
  if (funnel === null || filing === null || funnel.naeringskode1 === null) throw new Error(`${orgnr} has no filing`);
  const candidates = await loadCandidates(funnel.orgnr, funnel.naeringskode1, funnel.filingYear, tx);
  return standardAnalysis(orgnr, peerGroupsAt(funnel, candidates).standard(), filing);
}

describe('the default analysis goes one way', () => {
  it("demo A's and B's digests are the same on the page and in pnpm explain", async () => {
    expect(DEMO_COMPANIES.slice(0, 2)).toHaveLength(2);
    await asReader(async (tx) => {
      for (const { orgnr } of DEMO_COMPANIES.slice(0, 2)) {
        const page = narrow(await pageAnalysis(orgnr, tx), 'analysis', orgnr).analysis;
        const explain = narrow(await subjectAnalysis(orgnr, tx), 'analysis', orgnr).analysis;
        expect(page.digest, orgnr).toMatch(/^[0-9a-f]{64}$/);
        expect(explain.digest, orgnr).toBe(page.digest);
        expect(explain).toEqual(page);
      }
    });
  });
});
