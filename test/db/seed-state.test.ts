// scripts/seed-state.ts's read against the seeded database (Story 5.7 review):
// what CI compares after each `pnpm seed`. Everything runs in one transaction
// that is rolled back, so the database is left as it was.
import postgres from 'postgres';
import { afterAll, describe, expect, it } from 'vitest';
import { differences, readSeedState } from '../../scripts/seed-state.ts';
import { supabaseDbUrl } from './db-env.ts';

const sql = postgres(supabaseDbUrl(), { max: 1, onnotice: () => {} });
class Rollback extends Error {}

afterAll(async () => {
  await sql.end();
});

async function rolledBack(fn: (tx: postgres.TransactionSql) => Promise<void>): Promise<void> {
  try {
    await sql.begin(async (tx) => {
      await fn(tx);
      throw new Rollback();
    });
  } catch (error) {
    if (!(error instanceof Rollback)) throw error;
    return;
  }
  throw new Error('transaction was not rolled back');
}

describe('readSeedState', () => {
  it('reads every register table, reads the same twice, and names exactly the table one changed row is in', async () => {
    await rolledBack(async (tx) => {
      const first = await readSeedState(tx);
      const [catalog] = await tx<{ n: number }[]>`
        select count(*)::int as n from information_schema.tables
        where table_schema = 'register' and table_type = 'BASE TABLE'
      `;
      expect(catalog?.n).toBeGreaterThan(0);
      expect(Object.keys(first)).toHaveLength(catalog?.n ?? -1);
      expect(first.company?.rows).toBeGreaterThan(0);

      expect(differences(first, await readSeedState(tx))).toEqual([]);

      const changed = await tx`
        update register.company set navn = coalesce(navn, '') || ' X'
        where orgnr = (select min(orgnr) from register.company)
      `;
      expect(changed.count).toBe(1);
      expect(differences(first, await readSeedState(tx))).toEqual(['company']);
    });
  });
});
