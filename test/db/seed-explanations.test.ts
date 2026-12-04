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
import { copyTable } from '../../scripts/seed-export.ts';
import { SEED_TABLES, type SeedPlan, defaultSeedPaths, parseCsv, prepareSeed } from '../../scripts/seed-format.ts';
import { type ExplanationCheck, explanationsLine, loadSeed, withheldLine } from '../../scripts/seed-load.ts';
import { namesSomething, type ExplanationAnalysis } from '../../src/analysis/explanation-payload.ts';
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

const CHECK: ExplanationCheck = () => Promise.resolve({ subjectAnalysis, figureTest, phraseTest, namesSomething });

// The committed seed with its explanation.csv cut to the header: since Story 5.5b's seed commit the file holds the full
// run's rows, which each test here replaces with its own (`withRows`), or loads none.
let committed: SeedPlan;
beforeAll(() => {
  const plan = prepareSeed(defaultSeedPaths(root));
  const [header = ''] = (plan.files.get('explanation.csv') ?? Buffer.alloc(0)).toString('utf8').split('\n');
  committed = { ...plan, files: new Map([...plan.files, ['explanation.csv', Buffer.from(`${header}\n`)]]) };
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

type Row = {
  orgnr: string;
  /** Null for a failed row's: an empty, unquoted field, as COPY writes NULL. */
  template: string | null;
  digest: string;
  filingYear: number;
  dataset?: string;
  /** Any text: the loader refuses a status other than explained or failed. */
  status?: string;
  sample?: boolean;
  /** The slot ids as written; by default the template's distinct slots, or NULL with no template. */
  slotIds?: string | null;
  /** The batch_id field as written; by default a quoted batch id. */
  batchField?: string;
};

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
  const lines = rows.map((row) => {
    // slot_ids as pnpm explain writes them: the template's distinct slots in order.
    const slotIds = row.slotIds !== undefined ? row.slotIds : row.template === null ? null : `{${referencesOf(row.template).join(',')}}`;
    return [
      quote(row.orgnr),
      quote(row.status ?? 'explained'),
      row.template === null ? '' : quote(row.template),
      slotIds === null ? '' : quote(slotIds),
      String(row.filingYear),
      quote(row.digest),
      quote('a'.repeat(64)),
      quote('claude-haiku-5-5'),
      quote(row.dataset ?? 'demo'),
      row.sample === true ? 't' : 'f',
      // A full-run row keeps its batch (Story 4.3b, the batch check).
      row.batchField ?? quote('msgbatch_seed'),
      quote('2026-11-27 12:00:00+00'),
    ].join(',');
  });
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

const EXPLANATION_TABLE = SEED_TABLES.find((table) => table.name === 'explanation');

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
      expect([result.explainedLoaded, result.failedLoaded]).toEqual([1, 0]);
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
      expect(result).toEqual({ explainedLoaded: 0, failedLoaded: 0, withheld: [{ orgnr: A.orgnr, reason: 'recommending_phrase' }] });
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
      expect(result).toEqual({ explainedLoaded: 0, failedLoaded: 0, withheld: [{ orgnr: A.orgnr, reason: 'number_word' }] });
      expect(await stored(tx)).toEqual([]);
    });
  });

  it('a stale digest is withheld', async () => {
    await rolledBack(async (tx) => {
      const a = await analysisOf(tx, A.orgnr);
      const result = await loadSeed(tx, withRows([{ orgnr: A.orgnr, template: GOOD, digest: 'f'.repeat(64), filingYear: a.filingYear }]), CHECK);
      expect(result).toEqual({ explainedLoaded: 0, failedLoaded: 0, withheld: [{ orgnr: A.orgnr, reason: 'digest_mismatch' }] });
      expect(await stored(tx)).toEqual([]);
    });
  });

  it('a row without an analysis is withheld', async () => {
    await rolledBack(async (tx) => {
      const a = await analysisOf(tx, A.orgnr);
      // NO_SUBJECT is no company: not in the dataset, so it has no analysis.
      const result = await loadSeed(tx, withRows([{ orgnr: NO_SUBJECT, template: GOOD, digest: a.digest, filingYear: a.filingYear }]), CHECK);
      expect(result).toEqual({ explainedLoaded: 0, failedLoaded: 0, withheld: [{ orgnr: NO_SUBJECT, reason: 'no_analysis' }] });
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
      expect(result).toEqual({ explainedLoaded: 0, failedLoaded: 0, withheld: [{ orgnr: A.orgnr, reason: 'dataset_mismatch' }] });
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

  // Since Story 5.5b's seed commit the committed seed holds the full run's rows; that they load with none withheld is
  // test/db/seed.test.ts "every committed explanation loads with no row withheld", on the database `pnpm seed` loaded.
  it('the loader holds no DELETE on register.explanation', async () => {
    await rolledBack(async (tx) => {
      const [grant] = await tx<{ ok: boolean }[]>`select has_table_privilege(current_user, 'register.explanation', 'DELETE') as ok`;
      expect(grant?.ok).toBe(false);
    });
  });
});

// Story 5.5b, decision 5: the loader's guards for the rows the export writes once the seed holds explanations.
describe('the loader’s guards for the seeded explanations (Story 5.5b, decision 5)', () => {
  it('a sample row refuses the load', async () => {
    await rolledBack(async (tx) => {
      const a = await analysisOf(tx, A.orgnr);
      // GOOD loads as a full-run row (the first test of this file); only its sample flag refuses it here.
      const plan = withRows([{ orgnr: A.orgnr, template: GOOD, digest: a.digest, filingYear: a.filingYear, sample: true }]);
      await expect(tx.savepoint((sp) => loadSeed(sp, plan, CHECK))).rejects.toThrow('explanation.csv row 1: sample is "t", not f; the seed holds no sample row');
    });
  });

  it('a failed row without text is inserted unchecked', async () => {
    await rolledBack(async (tx) => {
      await analysisOf(tx, A.orgnr);
      // Its digest matches no analysis and its year is not B's: a failed row holds nothing to check.
      const plan = withRows([{ orgnr: B.orgnr, status: 'failed', template: null, digest: '0'.repeat(64), filingYear: 2020 }]);
      expect(await loadSeed(tx, plan, CHECK)).toEqual({ explainedLoaded: 0, failedLoaded: 1, withheld: [] });
      expect(await tx`select orgnr, status, template, slot_ids, batch_id from register.explanation`).toEqual([
        { orgnr: B.orgnr, status: 'failed', template: null, slot_ids: null, batch_id: 'msgbatch_seed' },
      ]);
    });
  });

  it('a failed row with a text refuses the load', async () => {
    await rolledBack(async (tx) => {
      const a = await analysisOf(tx, A.orgnr);
      const withText = withRows([{ orgnr: A.orgnr, status: 'failed', template: GOOD, digest: a.digest, filingYear: a.filingYear }]);
      await expect(tx.savepoint((sp) => loadSeed(sp, withText, CHECK))).rejects.toThrow('explanation.csv row 1: a failed row holds a template or slot ids');
      // Slot ids alone refuse it too.
      const withSlots = withRows([
        { orgnr: A.orgnr, status: 'failed', template: null, slotIds: '{driftsmargin.gap}', digest: a.digest, filingYear: a.filingYear },
      ]);
      await expect(tx.savepoint((sp) => loadSeed(sp, withSlots, CHECK))).rejects.toThrow('explanation.csv row 1: a failed row holds a template or slot ids');
    });
  });

  // Review fix: a failed row is inserted unchecked, so a status that is neither must refuse, never pass as one.
  it.each([
    ['pending', 'pending'],
    ['an arbitrary status', 'skrevet'],
  ])('%s refuses the load with the loader’s own message', async (_label, status) => {
    await rolledBack(async (tx) => {
      const a = await analysisOf(tx, A.orgnr);
      const plan = withRows([{ orgnr: B.orgnr, status, template: null, digest: a.digest, filingYear: a.filingYear }]);
      await expect(tx.savepoint((sp) => loadSeed(sp, plan, CHECK))).rejects.toThrow(
        `explanation.csv row 1: status ${JSON.stringify(status)} is not explained or failed`,
      );
    });
  });

  // Review fix: a failed row is checked against nothing else, so its dataset must be the manifest's.
  it('a failed row of another dataset refuses the load', async () => {
    await rolledBack(async (tx) => {
      const a = await analysisOf(tx, A.orgnr);
      expect(committed.manifest.dataset).toBe('demo');
      const plan = withRows([{ orgnr: B.orgnr, status: 'failed', template: null, digest: a.digest, filingYear: a.filingYear, dataset: 'full' }]);
      const refusal = tx.savepoint((sp) => loadSeed(sp, plan, CHECK));
      await expect(refusal).rejects.toThrow('explanation.csv row 1: a failed row of dataset "full"; the manifest\'s is demo');
      await expect(refusal).rejects.not.toThrow(B.orgnr);
    });
  });

  it('reports explained and failed rows loaded and the withheld apart', () => {
    expect(explanationsLine({ explainedLoaded: 3, failedLoaded: 2, withheld: [{ orgnr: A.orgnr, reason: 'digest_mismatch' }] })).toBe(
      'seed: explanations: 3 explained loaded, 2 failed loaded, 1 withheld',
    );
  });

  it('a row whose analysis names nothing is withheld', async () => {
    await rolledBack(async (tx) => {
      const a = await analysisOf(tx, A.orgnr);
      const plan = withRows([{ orgnr: A.orgnr, template: GOOD, digest: a.digest, filingYear: a.filingYear }]);
      // The control: with the real namesSomething, demo A's analysis names its gaps, and GOOD loads.
      expect(namesSomething(a.payload)).toBe(true);
      expect(await tx.savepoint((sp) => loadSeed(sp, plan, CHECK))).toEqual({ explainedLoaded: 1, failedLoaded: 0, withheld: [] });
      // An analysis that names no gap and no strength: the same row, which passes both tests, is withheld.
      const nothing: ExplanationCheck = () => Promise.resolve({ subjectAnalysis, figureTest, phraseTest, namesSomething: () => false });
      const result = await loadSeed(tx, plan, nothing);
      expect(result).toEqual({ explainedLoaded: 0, failedLoaded: 0, withheld: [{ orgnr: A.orgnr, reason: 'nothing_to_explain' }] });
      expect(await stored(tx)).toEqual([]);
      expect(result.withheld.map(withheldLine)).toEqual([`seed: explanation withheld, not loaded: ${A.orgnr} (nothing_to_explain)`]);
    });
  });

  it('a quoted empty text refuses the load', async () => {
    await rolledBack(async (tx) => {
      const a = await analysisOf(tx, A.orgnr);
      // A batch id written as "" is an empty text, not NULL: refused, never loaded as NULL.
      const quoted = withRows([{ orgnr: B.orgnr, status: 'failed', template: null, digest: a.digest, filingYear: a.filingYear, batchField: '""' }]);
      await expect(tx.savepoint((sp) => loadSeed(sp, quoted, CHECK))).rejects.toThrow('explanation.csv row 1: batch_id is a quoted empty text ("")');
      // The same row with the field unquoted is NULL, and loads.
      const unquoted = withRows([{ orgnr: B.orgnr, status: 'failed', template: null, digest: a.digest, filingYear: a.filingYear, batchField: '' }]);
      expect(await loadSeed(tx, unquoted, CHECK)).toEqual({ explainedLoaded: 0, failedLoaded: 1, withheld: [] });
    });
  });

  it('an export and a load give the same rows back, a withheld row aside', async () => {
    if (EXPLANATION_TABLE === undefined) throw new Error('explanation is not a seed table');
    await rolledBack(async (tx) => {
      const a = await analysisOf(tx, A.orgnr);
      // In the export's order, by orgnr (B's sorts before A's).
      expect([B.orgnr, A.orgnr]).toEqual([B.orgnr, A.orgnr].sort());
      const rows: Row[] = [
        { orgnr: B.orgnr, status: 'failed', template: null, digest: '1'.repeat(64), filingYear: a.filingYear },
        { orgnr: A.orgnr, template: GOOD, digest: a.digest, filingYear: a.filingYear },
        // Withheld: no company, so no analysis.
        { orgnr: NO_SUBJECT, template: GOOD, digest: a.digest, filingYear: a.filingYear },
      ];
      const first = await loadSeed(tx, withRows(rows), CHECK);
      expect(first).toEqual({ explainedLoaded: 1, failedLoaded: 1, withheld: [{ orgnr: NO_SUBJECT, reason: 'no_analysis' }] });
      // The export, as it runs once EXPLANATIONS_IN_SEED is true.
      const exported = await copyTable(tx, EXPLANATION_TABLE, { open: false }, [], [], true);
      const [header, ...exportedRows] = parseCsv(exported.toString('utf8'));
      expect(exportedRows).toHaveLength(2);
      // The rows that loaded come back as they went in; the withheld one is missing.
      const sent = parseCsv(explanationCsv(rows).toString('utf8')).slice(1);
      expect(exportedRows).toEqual(sent.filter((fields) => fields[0] !== NO_SUBJECT));
      expect(header).toEqual(parseCsv(explanationCsv([]).toString('utf8'))[0]);
      // And the exported file loads again with nothing withheld, and exports byte for byte the same.
      const files = new Map(committed.files);
      files.set('explanation.csv', exported);
      expect(await loadSeed(tx, { ...committed, files }, CHECK)).toEqual({ explainedLoaded: 1, failedLoaded: 1, withheld: [] });
      expect((await copyTable(tx, EXPLANATION_TABLE, { open: false }, [], [], true)).equals(exported)).toBe(true);
    });
  });
});
