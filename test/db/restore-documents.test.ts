// `pnpm restore:documents` against the database (Story 2.10): restoreInto,
// the copy the CLI runs in one transaction as loader, here in a transaction
// that is always rolled back, as `loader` through LOADER_DATABASE_URL, as
// the CLI connects, so loader's grants, not the owner's, are what the copy
// exercises (the owner may not `set role loader` on local Supabase). A dump
// restores with each file's own header as the column list, and a second
// restore of the same rows fails on their keys with 23505, which the CLI
// turns into "run pnpm seed first" (test/restore-documents.test.ts).
import postgres from 'postgres';
import { afterAll, describe, expect, it } from 'vitest';
import { type DumpTable, headerColumns, restoreCounts, restoreInto } from '../../scripts/restore-documents.ts';
import { setting } from './db-env.ts';

// Valid modulus 11, and not a seeded company.
const ORGNR = '999999999';

const DOCUMENT_CSV = [
  'orgnr,filing_year,brreg_id,layout,status,refusal,valuta,unit_text,read_at,dataset,reader_commit',
  `${ORGNR},2019,,generated,reconciled,,NOK,NOK,2026-11-07 21:54:41.505832+00,full,${'a'.repeat(40)}`,
].join('\r\n');
const COLUMN_CSV = [
  'orgnr,filing_year,role,stated_year,c1,c2,c3,c4,c5,digits_pass_fields,status,api_check,api_fail_fields,dataset',
  `${ORGNR},2019,current,2019,pass,pass,pass,pass,pass,{},reconciled,not_evaluable,{},full`,
].join('\n');

const tables = (): DumpTable[] => [
  { table: 'document', columns: headerColumns('document.csv', Buffer.from(DOCUMENT_CSV)), bytes: Buffer.from(DOCUMENT_CSV) },
  { table: 'document_column', columns: headerColumns('document_column.csv', Buffer.from(COLUMN_CSV)), bytes: Buffer.from(COLUMN_CSV) },
];

const loaderUrl = setting('LOADER_DATABASE_URL');
if (loaderUrl === undefined) throw new Error('LOADER_DATABASE_URL is not set; run `pnpm db:roles`');
const sql = postgres(loaderUrl, { max: 1, onnotice: () => {} });

afterAll(async () => {
  await sql.end();
});

class Rollback extends Error {}

/** Runs `body` in a transaction that is always rolled back; what it returns. */
async function rolledBack<T>(body: (tx: postgres.TransactionSql) => Promise<T>): Promise<T> {
  let result: T | undefined;
  try {
    await sql.begin(async (tx) => {
      result = await body(tx);
      throw new Rollback();
    });
  } catch (error) {
    if (!(error instanceof Rollback)) throw error;
  }
  if (result === undefined) throw new Error('rolledBack: the body returned nothing');
  return result;
}

const prepare = (tx: postgres.TransactionSql) =>
  tx`insert into register.company (orgnr, navn, read_at) values (${ORGNR}, 'TEST AS', now()) on conflict (orgnr) do nothing`;

describe('restoreInto', () => {
  it('restores both files with their own headers as the column lists, a CRLF dump included', async () => {
    const rows = await rolledBack(async (tx) => {
      await prepare(tx);
      await restoreInto(tx, tables());
      return tx<{ role: string; status: string; reader_commit: string; who: string }[]>`
        select c.role, c.status, d.reader_commit, current_user::text as who
          from register.document_column c join register.document d using (orgnr, filing_year)
         where c.orgnr = ${ORGNR}`;
    });
    expect(rows).toEqual([{ role: 'current', status: 'reconciled', reader_commit: 'a'.repeat(40), who: 'loader' }]);
  });

  it('a second restore of the same rows fails on their keys with 23505', async () => {
    const code = await rolledBack(async (tx) => {
      await prepare(tx);
      await restoreInto(tx, tables());
      await tx.unsafe('SAVEPOINT again');
      try {
        await restoreInto(tx, tables());
        return 'restored twice';
      } catch (error) {
        await tx.unsafe('ROLLBACK TO SAVEPOINT again');
        return String((error as { code?: unknown }).code);
      }
    });
    expect(code).toBe('23505');
  });
});

// Story 5.9 (L229, decision 5): the four counts the CLI prints after a
// restore, read by its own query in the rolled-back transaction. Each count
// moves by exactly the rows inserted into its own table, and no two by the
// same number: three documents, four columns, one fingerprint, two
// classification rows.
describe('restoreCounts', () => {
  const SECOND = '999999980';

  it('the count query reads the four tables', async () => {
    const [before, after, who] = await rolledBack(async (tx) => {
      const counted = await restoreCounts(tx);
      await prepare(tx);
      await tx`insert into register.company (orgnr, navn, read_at) values (${SECOND}, 'TEST AS', now())`;
      // One document and its current column, as the CLI restores them.
      await restoreInto(tx, tables());
      for (const year of [2018, 2019]) {
        await tx`
          insert into register.document (orgnr, filing_year, layout, status, valuta, unit_text, read_at, dataset, reader_commit)
          values (${SECOND}, ${year}, 'generated', 'reconciled', 'NOK', 'NOK', now(), 'full', ${'a'.repeat(40)})`;
      }
      for (const [year, role] of [[2018, 'current'], [2019, 'current'], [2019, 'prior']] as const) {
        await tx`
          insert into register.document_column (orgnr, filing_year, role, stated_year, c1, c2, c3, c4, digits_pass_fields, dataset)
          values (${SECOND}, ${year}, ${role}, ${role === 'current' ? year : year - 1}, 'pass', 'pass', 'pass', 'pass', '{}', 'full')`;
      }
      await tx`
        insert into register.fingerprint (orgnr, filing_year, cost_of_goods_lo, cost_of_goods_hi, personnel_cost_lo, personnel_cost_hi,
                                          asset_intensity_lo, asset_intensity_hi, inventory, capitalised_intangibles, input_digest, dataset)
        values (${SECOND}, 2019, 'low', 'low', 'high', 'high', 'low', 'low', false, false, ${'0'.repeat(64)}, 'full')`;
      for (const orgnr of [ORGNR, SECOND]) {
        await tx`
          insert into register.classification (orgnr, status, business_type, text_digest, model_id, prompt_hash, classified_at)
          values (${orgnr}, 'classified', 'konsulent', ${'0'.repeat(64)}, 'm', ${'0'.repeat(64)}, now())`;
      }
      // The CLI counts on its loader connection, as this file connects; the role is set explicitly all the same.
      await tx`set local role loader`;
      const [user] = await tx<{ who: string }[]>`select current_user::text as who`;
      return [counted, await restoreCounts(tx), user?.who] as const;
    });
    expect(who).toBe('loader');
    expect({
      documents: after.documents - before.documents,
      columns: after.columns - before.columns,
      fingerprints: after.fingerprints - before.fingerprints,
      classifications: after.classifications - before.classifications,
    }).toEqual({ documents: 3, columns: 4, fingerprints: 1, classifications: 2 });
  });
});
