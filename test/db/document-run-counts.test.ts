// `pnpm analysis:document-run`'s reads against the database (Story 5.9,
// L171). `readDocumentRun` (scripts/document-run-counts.ts), which `main`
// calls, runs here on two synthetic companies inserted as the migration role
// in a transaction that is always rolled back: only the listed one is read,
// and `digits_pass_fields` arrives as an array, as `gateCounts` needs it.
import postgres from 'postgres';
import { afterAll, describe, expect, it } from 'vitest';
import { type DocumentRunRows, readDocumentRun } from '../../scripts/document-run-counts.ts';
import { supabaseDbUrl } from './db-env.ts';

const ownerUrl = supabaseDbUrl();
if (!['localhost', '127.0.0.1'].includes(new URL(ownerUrl).hostname)) throw new Error('SUPABASE_DB_URL is not a local database');
const admin = postgres(ownerUrl, { max: 1, onnotice: () => {} });

afterAll(async () => {
  await admin.end();
});

class Rollback extends Error {}

const LISTED = '999999964';
const UNLISTED = '999999956';
const COMMIT = 'b'.repeat(40);

const FINGERPRINT = {
  cost_of_goods_lo: 'low',
  cost_of_goods_hi: 'low',
  personnel_cost_lo: 'high',
  personnel_cost_hi: 'high',
  asset_intensity_lo: 'low',
  asset_intensity_hi: 'low',
  inventory: false,
  capitalised_intangibles: false,
} as const;

type Tx = postgres.TransactionSql;

/** A company with a reconciled 2025 document, its current and prior columns and a fingerprint. */
async function store(tx: Tx, orgnr: string): Promise<void> {
  await tx`insert into register.company (orgnr, navn, naeringskode1, read_at) values (${orgnr}, 'SYNTETISK AS', '99.997', now())`;
  await tx`
    insert into register.document (orgnr, filing_year, layout, status, valuta, unit_text, read_at, dataset, reader_commit)
    values (${orgnr}, 2025, 'generated', 'reconciled', 'NOK', 'NOK', now(), 'full', ${COMMIT})`;
  for (const role of ['current', 'prior'] as const) {
    await tx`
      insert into register.document_column
        (orgnr, filing_year, role, stated_year, c1, c2, c3, c4, c5, status, api_check, api_fail_fields, digits_pass_fields,
         sum_driftsinntekter_ore, varekostnad_ore, lonnskostnad_ore, dataset)
      values (${orgnr}, 2025, ${role}, ${role === 'current' ? 2025 : 2024}, 'pass', 'pass', 'pass', 'pass', 'pass',
              'reconciled', 'pass', '{}', ${role === 'current' ? '{varekostnad,lonnskostnad}' : '{}'},
              100000000, 40000000, 30000000, 'full')`;
  }
  await tx`insert into register.fingerprint ${tx({ orgnr, filing_year: 2025, ...FINGERPRINT, input_digest: '0'.repeat(64), dataset: 'full' })}`;
}

describe('readDocumentRun', () => {
  it('reads only the listed orgnrs, with digits_pass_fields as an array', async () => {
    let read: DocumentRunRows | undefined;
    await expect(
      admin.begin(async (tx) => {
        await store(tx, LISTED);
        await store(tx, UNLISTED);
        // pnpm analysis:document-run reads as reader.
        await tx`set local role reader`;
        read = await readDocumentRun(tx, [LISTED]);
        throw new Rollback();
      }),
    ).rejects.toBeInstanceOf(Rollback);
    if (read === undefined) throw new Error('nothing read');

    expect(read.documents).toEqual([{ status: 'reconciled', reader_commit: COMMIT }]);
    expect(read.columns).toHaveLength(2);
    const current = read.columns.filter((column) => column.role === 'current');
    expect(current).toHaveLength(1);
    expect(Array.isArray(current[0]?.digits_pass_fields)).toBe(true);
    expect(current[0]?.digits_pass_fields).toEqual(['varekostnad', 'lonnskostnad']);
    expect([...(current[0]?.present ?? [])].sort()).toEqual(['lonnskostnad', 'sum_driftsinntekter', 'varekostnad']);
    expect(read.columns.filter((column) => column.role === 'prior').map((column) => column.digits_pass_fields)).toEqual([[]]);
    expect(read.fingerprints.map((row) => [row.orgnr, row.filing_year])).toEqual([[LISTED, 2025]]);
    // The engine reads every current column and counts the listed one only.
    expect(read.engine.columns).toBe(1);
  });
});
