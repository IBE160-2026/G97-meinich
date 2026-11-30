// The card's read of a stored explanation (Story 4.4; FR-52, AD-13), against
// the local database. Every write rolls back, on an invented company; the
// read runs as `reader`, the request path's role, through the request path's
// own loadExplanation.
import postgres from 'postgres';
import { afterAll, describe, expect, it } from 'vitest';
import { loadExplanation } from '../../src/server/analysis.ts';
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
      expect(await readAsReader(tx)).toBeNull();
    });
  });

  it('a sample row never replaces the full-run row', async () => {
    await rolledBack(async (tx) => {
      await company(tx);
      await tx`insert into register.explanation ${tx([row(true, SAMPLE_DIGEST), row(false, FULL_DIGEST)])}`;
      const [loaded] = await tx<{ dataset: string }[]>`select dataset from register.dataset`;
      const stored = await readAsReader(tx);
      expect(stored).toEqual({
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
      expect(await readAsReader(tx)).toBeNull();
    });
  });
});
