// Peer-group assembly time (Story 2.8; NFR1, epics.md "Given the seeded
// 62.100 dataset"): what the server does for a peer-group change's URL,
// against the loaded demo seed through the app's own reader client — the
// subject read, the one candidate read, funnel stages 1–5 at the URL's band
// and the shown group with `ekskl` — under 1 s for demo A and B at each
// band, with exclusions. The reads are the uncached ones (loadSubject,
// loadCandidates), so each run reads the database. Read-only.
//
// Story 5.7 (deferred-work.md, the peer-assembly entry): one run held the 1 s
// with little margin on a slow CI machine, and failed once at 1 084 ms when
// the next attempt passed. Each case now makes one warm-up run (not timed),
// then five timed runs, and holds their median to 1 s: one slow run on a busy
// machine no longer fails it, while assembly that is genuinely slow makes at
// least three of five slow and still does. The limit stays NFR1's 1 s.
import { afterAll, describe, expect, it } from 'vitest';
import { funnelSubject } from '../../src/analysis/view.ts';
import { shownGroup } from '../../src/analysis/shown-group.ts';
import { DEMO_COMPANIES } from '../../src/demo-companies.ts';
import { assemblePeerGroup, type SizeBand } from '../../src/engine/peers.ts';
import { setting } from './db-env.ts';

const url = setting('READER_DATABASE_URL');
if (url === undefined) throw new Error('READER_DATABASE_URL is not set; run `pnpm db:roles`');
process.env.READER_DATABASE_URL = url;

const { readerSql } = await import('../../src/server/db.ts');
const { loadCandidates, loadSubject } = await import('../../src/server/analysis.ts');

afterAll(async () => {
  await readerSql().end();
  delete (globalThis as { peerlessReaderSql?: unknown }).peerlessReaderSql;
});

const LIMIT_MS = 1000;
const TIMED_RUNS = 5;

/** The median of an odd number of times. */
function median(times: readonly number[]): number {
  if (times.length % 2 === 0) throw new RangeError('median of an even count');
  const sorted = [...times].sort((a, b) => a - b);
  return sorted[(sorted.length - 1) / 2] ?? Number.NaN;
}

/** One request's work for `orgnr` at `band`, excluding the first `exclude` peers of the group. Returns the time and the sizes. */
async function assemble(orgnr: string, band: SizeBand, exclude: number) {
  const started = performance.now();
  const subject = await loadSubject(orgnr);
  const funnel = subject === null ? null : funnelSubject(subject);
  if (subject?.filing == null || funnel === null || funnel.naeringskode1 === null) {
    throw new Error(`${orgnr} has no peer group in the seed`);
  }
  const candidates = await loadCandidates(funnel.orgnr, funnel.naeringskode1, funnel.filingYear);
  const group = assemblePeerGroup(funnel, candidates, band);
  const ekskl = group.group.slice(0, exclude).map((peer) => peer.orgnr);
  const shown = shownGroup(group, ekskl, subject.filing);
  const ms = performance.now() - started;
  return { ms, members: shown.members.length, analysis: shown.analysisCount, excluded: shown.excludedInGroup.length };
}

describe('peer-group assembly for a change URL', () => {
  // A first read warms the connection, as a running server's would be.
  it('warms the reader connection', async () => {
    await loadSubject(DEMO_COMPANIES[0].orgnr);
  });

  for (const demo of DEMO_COMPANIES) {
    for (const band of [0, 1, 2] as const) {
      it(`demo ${demo.navn}, band ${band}, with exclusions: median of ${TIMED_RUNS} runs after a warm-up under ${LIMIT_MS} ms`, async () => {
        await assemble(demo.orgnr, band, 3);
        const runs = [];
        for (let i = 0; i < TIMED_RUNS; i += 1) runs.push(await assemble(demo.orgnr, band, 3));
        expect(runs).toHaveLength(TIMED_RUNS);
        for (const result of runs) {
          expect(result.members).toBeGreaterThan(3);
          expect(result.excluded).toBe(3);
          expect(result.analysis).toBe(result.members - 3);
        }
        const ms = median(runs.map((result) => result.ms));
        // Recorded for the PR (NFR1).
        console.log(`assembly ${demo.navn} band ${band}: median ${ms.toFixed(0)} ms of ${runs.map((r) => r.ms.toFixed(0)).join(', ')}, ${runs[0]?.members} in the group`);
        expect(ms).toBeLessThan(LIMIT_MS);
      });
    }
  }
});

describe('the median', () => {
  it('is the middle of the sorted times, so one slow run does not decide it and three do', () => {
    expect(median([300, 2000, 310, 320, 305])).toBe(310);
    expect(median([1200, 1100, 300, 1300, 310])).toBe(1100);
    expect(() => median([1, 2])).toThrow(RangeError);
  });
});
