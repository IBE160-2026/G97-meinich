// The card's read of a stored explanation (Story 4.4; FR-52, AD-13), against
// the local database. Every write rolls back, on an invented company; the
// read runs as `reader`, the request path's role, through the request path's
// own loadExplanation.
import postgres from 'postgres';
import { afterAll, describe, expect, it } from 'vitest';
import { subjectAnalysis } from '../../scripts/explain-compute.ts';
import { explanationCard } from '../../src/analysis/explanation-card.ts';
import { defaultAnalysis, type ExplanationAnalysis } from '../../src/analysis/explanation-payload.ts';
import { upperFirst } from '../../src/engine/format.ts';
import { figureTest } from '../../src/explanation/figure-test.ts';
import { phraseTest } from '../../src/explanation/phrase-test.ts';
import { FIGURE_NAMES, type NamedFigure } from '../../src/explanation/phrases.ts';
import { fillTemplate } from '../../src/explanation/template.ts';
import { loadExplanation } from '../../src/server/analysis.ts';
import { apiOnlySubject, seedInput } from '../explain/seed-analysis.ts';
import { referencesOf } from '../explanation/figure-fixture.ts';
import { narrow } from '../narrow.ts';
import { supabaseDbUrl } from './db-env.ts';

const sql = postgres(supabaseDbUrl(), { max: 1, onnotice: () => {} });
type Tx = postgres.TransactionSql;
class Rollback extends Error {}

afterAll(async () => {
  await sql.end();
});

async function rolledBack(fn: (tx: Tx) => Promise<void>): Promise<void> {
  try {
    await sql.begin(async (tx) => {
      await fn(tx);
      throw new Rollback();
    });
  } catch (error) {
    if (!(error instanceof Rollback)) throw error;
  }
}

// An invented company: no committed or local row has this orgnr (the insert below would fail on one).
// (The read and the card's checks run in the same rolled-back transaction as the rows.)
const INVENTED = '000000116';
const FULL_DIGEST = 'a'.repeat(64);
const SAMPLE_DIGEST = 'b'.repeat(64);

async function company(tx: Tx) {
  await tx`insert into register.company (orgnr, organisasjonsform, naeringskode1, read_at) values (${INVENTED}, 'AS', '62.100', now())`;
}

function row(sample: boolean, digest: string) {
  return {
    orgnr: INVENTED,
    status: 'explained',
    template: sample ? 'Prøvekjøringen: {{aar}}.' : 'Hele kjøringen: {{aar}}.',
    slot_ids: ['aar'],
    filing_year: 2025,
    analysis_digest: digest,
    prompt_hash: '0'.repeat(64),
    model_id: 'claude-haiku-5-5',
    dataset: 'demo',
    sample,
    batch_id: 'b',
    generated_at: new Date('2026-11-30T12:00:00Z'),
  };
}

/** loadExplanation as the request path runs it: as `reader`, in the transaction that holds the rows. */
async function readAsReader(tx: Tx) {
  await tx`set local role reader`;
  return loadExplanation(INVENTED, tx);
}

describe('loadExplanation', () => {
  it('the card reads only not sample', async () => {
    await rolledBack(async (tx) => {
      await company(tx);
      await tx`insert into register.explanation ${tx(row(true, SAMPLE_DIGEST))}`;
      expect(await tx`select 1 from register.explanation where orgnr = ${INVENTED} and sample`).toHaveLength(1);
      expect((await readAsReader(tx)).stored).toBeNull();
    });
  });

  it('a sample row never replaces the full-run row', async () => {
    await rolledBack(async (tx) => {
      await company(tx);
      await tx`insert into register.explanation ${tx([row(true, SAMPLE_DIGEST), row(false, FULL_DIGEST)])}`;
      const [loaded] = await tx<{ dataset: string }[]>`select dataset from register.dataset`;
      const read = await readAsReader(tx);
      expect(read.loadedDataset).toBe(loaded?.dataset ?? null);
      expect(read.stored).toEqual({
        row: {
          status: 'explained',
          template: 'Hele kjøringen: {{aar}}.',
          slot_ids: ['aar'],
          filing_year: 2025,
          analysis_digest: FULL_DIGEST,
          dataset: 'demo',
        },
        // The tag of the dataset loaded now, read in the same statement.
        loadedDataset: loaded?.dataset ?? null,
      });
    });
  });

  it('a company with no row reads as none', async () => {
    await rolledBack(async (tx) => {
      await company(tx);
      const [loaded] = await tx<{ dataset: string }[]>`select dataset from register.dataset`;
      expect(loaded?.dataset).toBe('demo');
      const read = await readAsReader(tx);
      expect(read.stored).toBeNull();
      // The left join still reads the loaded tag when the company has no row.
      expect(read.loadedDataset).toBe('demo');
    });
  });
});

// The first covered AS outside the manifest's document list with a peer group in the seed (a fixed rule;
// its orgnr is printed nowhere): its analysis holds API figures only.
const OUTSIDE = apiOnlySubject((orgnr) => {
  const input = seedInput(orgnr);
  return defaultAnalysis(input.funnel, input.filing, input.candidates).kind === 'analysis';
});

/** A figure's name in the definite form, as a sentence opens with it. */
function nameOf(slotId: string): string {
  const figure = slotId.split('.')[0] ?? '';
  if (figure === 'arbeidskapital') return 'Arbeidskapitalen';
  const forms = FIGURE_NAMES[figure as NamedFigure] as readonly string[] | undefined;
  if (forms === undefined) throw new Error(`no name for ${slotId}`);
  return upperFirst(forms[1] ?? forms[0] ?? '');
}

/**
 * A template written here from the analysis's own payload, as the model is asked to write one: the profit
 * gap, each capital gap with its rank and the first strength's direction (R14), each slot after its figure's
 * name. Not the note: the card places it (Story 5.5a). The test asserts that it passes both tests before it is stored.
 */
function templateFor(analysis: ExplanationAnalysis): string {
  const { payload } = analysis;
  const idOf = (slots: readonly { readonly id: string }[], field: string) => {
    const found = slots.find((slot) => slot.id.endsWith(`.${field}`));
    if (found === undefined) throw new Error(`no ${field} slot`);
    return found.id;
  };
  const sentences = ['Analysen gjelder {{aar}}.'];
  for (const item of payload.profit_gaps_per_year) {
    const gap = idOf(item.slots, 'gap');
    sentences.push(`${nameOf(gap)} ligger {{${idOf(item.slots, 'retning')}}} blant {{antall}}, og gapet til beste fjerdedel er {{${gap}}} per år.`);
  }
  for (const item of payload.capital_gaps_one_off) {
    const gap = idOf(item.slots, 'gap');
    sentences.push(`${nameOf(gap)} gir et kapitalgap på {{${gap}}} én gang, {{${idOf(item.slots, 'rang')}}}.`);
  }
  const strength = payload.strengths[0];
  if (strength !== undefined) {
    const direction = idOf(strength.slots, 'retning');
    sentences.push(`${nameOf(direction)} ligger {{${direction}}}.`);
  }
  return sentences.join(' ');
}

describe('the card outside the demo seed', () => {
  it('a company outside the demo seed shows its stored text', async () => {
    await rolledBack(async (tx) => {
      const [loaded] = await tx<{ dataset: 'demo' | 'full' }[]>`select dataset from register.dataset`;
      if (loaded === undefined) throw new Error('no dataset is loaded: run `pnpm seed`');
      await tx`set local role reader`;
      const { analysis } = narrow(await subjectAnalysis(OUTSIDE, tx), 'analysis');
      // API figures only: no document figure reaches its payload, and its note, the card's own, says so.
      expect(analysis.payload.capital_gaps_one_off).toHaveLength(0);
      expect(analysis.note).not.toBeNull();
      const template = templateFor(analysis);
      const ids = referencesOf(template);
      const stored = {
        orgnr: OUTSIDE,
        status: 'explained',
        template,
        slot_ids: ids,
        filing_year: analysis.filingYear,
        analysis_digest: analysis.digest,
        prompt_hash: '0'.repeat(64),
        model_id: 'claude-haiku-5-5',
        dataset: loaded.dataset,
        sample: false,
        batch_id: 'b',
        generated_at: new Date('2026-11-30T12:00:00Z'),
      };
      const row = { status: 'explained' as const, template, slot_ids: ids, filing_year: analysis.filingYear, analysis_digest: analysis.digest, dataset: loaded.dataset };
      expect(figureTest(row, analysis, loaded.dataset)).toEqual({ kind: 'pass' });
      expect(phraseTest(row, analysis)).toEqual({ kind: 'pass' });
      await tx`reset role`;
      // A local database may hold the full run's row for this company: it is replaced only inside this transaction.
      await tx`insert into register.explanation ${tx(stored)}
        on conflict (orgnr, sample) do update set template = excluded.template, slot_ids = excluded.slot_ids,
          status = excluded.status, filing_year = excluded.filing_year, analysis_digest = excluded.analysis_digest,
          dataset = excluded.dataset, batch_id = excluded.batch_id`;
      await tx`set local role reader`;
      const view = explanationCard({ ...(await loadExplanation(OUTSIDE, tx)), analysis, adjusted: false });
      expect(narrow(view, 'shown').parts.map((part) => part.text).join('')).toBe(fillTemplate(template, analysis.slots));
      expect(view.note).toBe(analysis.note);
    });
  });
});
