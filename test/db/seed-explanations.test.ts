// The loader's explanation check (Story 4.2, decision 8; AD-16), against the
// local database as `loader`, inside a transaction that is rolled back. The
// committed seed is loaded with an explanation.csv built here, from demo A
// and B's orgnrs (src/demo-companies.ts) and their analyses as the loaded
// rows give them: never a fixture. Only a row the figure test and then the
// phrase test (Story 4.3a) pass is inserted; the rest are withheld and
// reported by orgnr and reason.
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { NO_SUBJECT, subjectAnalysis } from '../../scripts/explain-compute.ts';
import { type SeedPlan, defaultSeedPaths, parseCsv, prepareSeed } from '../../scripts/seed-format.ts';
import { type ExplanationCheck, loadSeed, withheldLine } from '../../scripts/seed-load.ts';
import type { ExplanationAnalysis } from '../../src/analysis/explanation-payload.ts';
import { DEMO_COMPANIES } from '../../src/demo-companies.ts';
import { figureTest } from '../../src/explanation/figure-test.ts';
import { phraseTest } from '../../src/explanation/phrase-test.ts';
import { referencesOf, storedRow } from '../explanation/figure-fixture.ts';
import { narrow } from '../narrow.ts';
import { root, setting } from './db-env.ts';

type Tx = postgres.TransactionSql;
const [A, B] = DEMO_COMPANIES;

const loaderUrl = setting('LOADER_DATABASE_URL');
if (loaderUrl === undefined) throw new Error('LOADER_DATABASE_URL is not set; run `pnpm db:roles`');
const loader = postgres(loaderUrl, { max: 1, onnotice: () => {} });

const CHECK: ExplanationCheck = () => Promise.resolve({ subjectAnalysis, figureTest, phraseTest });

let committed: SeedPlan;
beforeAll(() => {
  committed = prepareSeed(defaultSeedPaths(root));
});
afterAll(async () => {
  await loader.end();
});

class Rollback extends Error {}
async function rolledBack(fn: (tx: Tx) => Promise<void>): Promise<void> {
  try {
    await loader.begin(async (tx) => {
      await fn(tx);
      throw new Rollback();
    });
  } catch (error) {
    if (!(error instanceof Rollback)) throw error;
  }
}

// A template demo A's default analysis passes, through the figure test and the
// phrase test: the profit gap, every capital gap (arbeidskapital, kfd, lgd) with
// its rank right after it, and a slot of the first strength (oml, since Story
// 5.5a took vare out of the strengths), each named before its slots (R14).
const GOOD =
  'Analysen gjelder {{aar}}. Driftsmarginen ligger {{driftsmargin.retning}} blant {{antall}}, ' +
  'og gapet til beste fjerdedel er {{driftsmargin.gap}} per år. ' +
  'Arbeidskapitalen gir et kapitalgap på {{arbeidskapital.gap}} én gang, {{arbeidskapital.rang}}. ' +
  'Kundefordringsdagene gir {{kfd.gap}} én gang, {{kfd.rang}}, og leverandørgjeldsdagene gir {{lgd.gap}} én gang, {{lgd.rang}}. ' +
  'Omløpshastigheten ligger {{oml.retning}}.';
// parseTemplate accepts it; the figure test refuses its number word.
const BAD = 'Analysen gjelder {{aar}}, med {{antall}} og tre gap.';
// The figure test passes it (no number); the phrase test refuses its «bør».
const ADVISING = `${GOOD} Selskapet bør se på kostnadene.`;
// Fails both: the figure test refuses its number word «tre», the phrase test its «bør» (review R21).
const BOTH = `${GOOD} Selskapet bør se på tre kostnader.`;

type Row = { orgnr: string; template: string; digest: string; filingYear: number; dataset?: string };

const quote = (text: string) => `"${text.replaceAll('"', '""')}"`;

/** explanation.csv as the export writes it: the committed header, every field quoted, NULL as an empty field. */
function explanationCsv(rows: readonly Row[]): Buffer {
  const header = parseCsv((committed.files.get('explanation.csv') ?? Buffer.alloc(0)).toString('utf8'))[0] ?? [];
  expect(header).toEqual([
    'orgnr',
    'status',
    'template',
    'slot_ids',
    'filing_year',
    'analysis_digest',
    'prompt_hash',
    'model_id',
    'dataset',
    'sample',
    'batch_id',
    'generated_at',
  ]);
  const lines = rows.map((row) =>
    [
      quote(row.orgnr),
      quote('explained'),
      quote(row.template),
      // slot_ids as pnpm explain writes them: the template's distinct slots in order.
      quote(`{${referencesOf(row.template).join(',')}}`),
      String(row.filingYear),
      quote(row.digest),
      quote('a'.repeat(64)),
      quote('claude-haiku-5-5'),
      quote(row.dataset ?? 'demo'),
      'f',
      // A full-run explained row keeps its batch (Story 4.3b, the batch check).
      quote('msgbatch_seed'),
      quote('2026-11-27 12:00:00+00'),
    ].join(','),
  );
  return Buffer.from(`${header.join(',')}\n${lines.map((line) => `${line}\n`).join('')}`);
}

const withRows = (rows: readonly Row[]): SeedPlan => {
  const files = new Map(committed.files);
  files.set('explanation.csv', explanationCsv(rows));
  return { ...committed, files };
};

/** Loads the committed seed, then returns the default analysis of `orgnr` as the loaded rows give it. */
async function analysisOf(tx: Tx, orgnr: string): Promise<ExplanationAnalysis> {
  await loadSeed(tx, committed);
  return narrow(await subjectAnalysis(orgnr, tx), 'analysis', orgnr).analysis;
}

const stored = (tx: Tx) => tx<{ orgnr: string; template: string }[]>`select orgnr, template from register.explanation order by orgnr`;

describe('the loader checks every explanation against the loaded dataset (decision 8)', () => {
  it('inserts only explanations that pass, and names the rest', async () => {
    await rolledBack(async (tx) => {
      const a = await analysisOf(tx, A.orgnr);
      const b = narrow(await subjectAnalysis(B.orgnr, tx), 'analysis', B.orgnr).analysis;
      const rows: Row[] = [
        { orgnr: A.orgnr, template: GOOD, digest: a.digest, filingYear: a.filingYear },
        { orgnr: A.orgnr, template: BAD, digest: a.digest, filingYear: a.filingYear },
        { orgnr: B.orgnr, template: GOOD, digest: '0'.repeat(64), filingYear: b.filingYear },
        { orgnr: NO_SUBJECT, template: GOOD, digest: a.digest, filingYear: a.filingYear },
      ];
      const result = await loadSeed(tx, withRows(rows), CHECK);
      expect(result.explanationsLoaded).toBe(1);
      expect(result.withheld).toEqual([
        { orgnr: A.orgnr, reason: 'number_word' },
        { orgnr: B.orgnr, reason: 'digest_mismatch' },
        { orgnr: NO_SUBJECT, reason: 'no_analysis' },
      ]);
      // Only the row that passes is in the table, never one that fails.
      expect(await stored(tx)).toEqual([{ orgnr: A.orgnr, template: GOOD }]);
      // The report names orgnr and reason, never the text.
      const lines = result.withheld.map(withheldLine);
      expect(lines).toEqual([
        `seed: explanation withheld, not loaded: ${A.orgnr} (number_word)`,
        `seed: explanation withheld, not loaded: ${B.orgnr} (digest_mismatch)`,
        `seed: explanation withheld, not loaded: ${NO_SUBJECT} (no_analysis)`,
      ]);
      for (const line of lines) expect(line).not.toContain('Analysen');
    });
  });

  it('a row with a listed phrase is withheld', async () => {
    await rolledBack(async (tx) => {
      const a = await analysisOf(tx, A.orgnr);
      // GOOD, loaded in the first test, is the control: only the added «bør» withholds this row.
      const result = await loadSeed(tx, withRows([{ orgnr: A.orgnr, template: ADVISING, digest: a.digest, filingYear: a.filingYear }]), CHECK);
      expect(result).toEqual({ explanationsLoaded: 0, withheld: [{ orgnr: A.orgnr, reason: 'recommending_phrase' }] });
      expect(await stored(tx)).toEqual([]);
      // The report names orgnr and reason, never the text.
      const lines = result.withheld.map(withheldLine);
      expect(lines).toEqual([`seed: explanation withheld, not loaded: ${A.orgnr} (recommending_phrase)`]);
      expect(lines[0]).not.toContain('bør');
      expect(lines[0]).not.toContain('Analysen');
    });
  });

  it('runs the figure test before the phrase test: a row failing both is withheld with the figure test’s reason (review R21)', async () => {
    await rolledBack(async (tx) => {
      const a = await analysisOf(tx, A.orgnr);
      const row = storedRow(BOTH, a);
      // Each check alone refuses it, each for its own reason.
      expect(figureTest(row, a, 'demo')).toEqual({ kind: 'fail', reason: 'number_word' });
      expect(phraseTest(row, a)).toEqual({ kind: 'fail', reason: 'recommending_phrase' });
      const result = await loadSeed(tx, withRows([{ orgnr: A.orgnr, template: BOTH, digest: a.digest, filingYear: a.filingYear }]), CHECK);
      expect(result).toEqual({ explanationsLoaded: 0, withheld: [{ orgnr: A.orgnr, reason: 'number_word' }] });
      expect(await stored(tx)).toEqual([]);
    });
  });

  it('a stale digest is withheld', async () => {
    await rolledBack(async (tx) => {
      const a = await analysisOf(tx, A.orgnr);
      const result = await loadSeed(tx, withRows([{ orgnr: A.orgnr, template: GOOD, digest: 'f'.repeat(64), filingYear: a.filingYear }]), CHECK);
      expect(result).toEqual({ explanationsLoaded: 0, withheld: [{ orgnr: A.orgnr, reason: 'digest_mismatch' }] });
      expect(await stored(tx)).toEqual([]);
    });
  });

  it('a row without an analysis is withheld', async () => {
    await rolledBack(async (tx) => {
      const a = await analysisOf(tx, A.orgnr);
      // NO_SUBJECT is no company: not in the dataset, so it has no analysis.
      const result = await loadSeed(tx, withRows([{ orgnr: NO_SUBJECT, template: GOOD, digest: a.digest, filingYear: a.filingYear }]), CHECK);
      expect(result).toEqual({ explanationsLoaded: 0, withheld: [{ orgnr: NO_SUBJECT, reason: 'no_analysis' }] });
      expect(await stored(tx)).toEqual([]);
    });
  });

  it('a row from another dataset is withheld', async () => {
    await rolledBack(async (tx) => {
      const a = await analysisOf(tx, A.orgnr);
      // The committed manifest is the demo dataset; a row written against the full one is not loaded.
      expect(committed.manifest.dataset).toBe('demo');
      const plan = withRows([{ orgnr: A.orgnr, template: GOOD, digest: a.digest, filingYear: a.filingYear, dataset: 'full' }]);
      const result = await loadSeed(tx, plan, CHECK);
      expect(result).toEqual({ explanationsLoaded: 0, withheld: [{ orgnr: A.orgnr, reason: 'dataset_mismatch' }] });
      expect(await stored(tx)).toEqual([]);
    });
  });

  it('a row is refused without a figure test to check it, never loaded unchecked', async () => {
    await rolledBack(async (tx) => {
      const a = await analysisOf(tx, A.orgnr);
      const plan = withRows([{ orgnr: A.orgnr, template: GOOD, digest: a.digest, filingYear: a.filingYear }]);
      await expect(tx.savepoint((sp) => loadSeed(sp, plan))).rejects.toThrow(/no figure test to check them/);
    });
  });

  it('the loader holds no DELETE on register.explanation, and the committed seed loads no explanation', async () => {
    await rolledBack(async (tx) => {
      const [grant] = await tx<{ ok: boolean }[]>`select has_table_privilege(current_user, 'register.explanation', 'DELETE') as ok`;
      expect(grant?.ok).toBe(false);
      expect(await loadSeed(tx, committed)).toEqual({ explanationsLoaded: 0, withheld: [] });
      expect(await stored(tx)).toEqual([]);
    });
  });
});
