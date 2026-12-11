// `pnpm analysis:spread`'s query against the database (Story 5.9, L163).
// SPREAD_SQL (scripts/fingerprint-spread.ts) reads, for each company of one
// industry with a stored fingerprint, its newest fingerprinted year's current
// document column. Here it runs on synthetic rows inserted as the migration
// role in a transaction that is always rolled back: synthetic orgnrs and
// synthetic industry codes only, so no stored company is read.
import postgres from 'postgres';
import { afterAll, describe, expect, it } from 'vitest';
import { SPREAD_SQL } from '../../scripts/fingerprint-spread.ts';
import { supabaseDbUrl } from './db-env.ts';

const ownerUrl = supabaseDbUrl();
if (!['localhost', '127.0.0.1'].includes(new URL(ownerUrl).hostname)) throw new Error('SUPABASE_DB_URL is not a local database');
const admin = postgres(ownerUrl, { max: 1, onnotice: () => {} });

afterAll(async () => {
  await admin.end();
});

class Rollback extends Error {}

// Synthetic industries: no stored company has either code.
const INDUSTRY = '99.997';
const OTHER_INDUSTRY = '99.998';
// Two fingerprinted years, a column for each and a prior column.
const NEWEST = '999999964';
// A current column but no fingerprint.
const UNFINGERPRINTED = '999999956';
// Fingerprinted, in another industry.
const ELSEWHERE = '999999948';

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

async function company(tx: Tx, orgnr: string, naeringskode1: string): Promise<void> {
  await tx`insert into register.company (orgnr, navn, naeringskode1, read_at) values (${orgnr}, 'SYNTETISK AS', ${naeringskode1}, now())`;
}

async function document(tx: Tx, orgnr: string, year: number): Promise<void> {
  await tx`
    insert into register.document (orgnr, filing_year, layout, status, valuta, unit_text, read_at, dataset, reader_commit)
    values (${orgnr}, ${year}, 'generated', 'reconciled', 'NOK', 'NOK', now(), 'full', ${'a'.repeat(40)})`;
}

/** A reconciled column whose sum_driftsinntekter (øre) tells it apart from the others. */
async function column(tx: Tx, orgnr: string, year: number, role: 'current' | 'prior', revenueOre: string): Promise<void> {
  await tx`
    insert into register.document_column
      (orgnr, filing_year, role, stated_year, c1, c2, c3, c4, c5, status, api_check, api_fail_fields, digits_pass_fields,
       sum_driftsinntekter_ore, dataset)
    values (${orgnr}, ${year}, ${role}, ${role === 'current' ? year : year - 1}, 'pass', 'pass', 'pass', 'pass', 'pass',
            'reconciled', 'pass', '{}', '{}', ${revenueOre}, 'full')`;
}

async function fingerprint(tx: Tx, orgnr: string, year: number): Promise<void> {
  await tx`insert into register.fingerprint ${tx({ orgnr, filing_year: year, ...FINGERPRINT, input_digest: '0'.repeat(64), dataset: 'full' })}`;
}

describe('SPREAD_SQL', () => {
  it('reads the newest fingerprinted year’s current column of each fingerprinted company of the industry only', async () => {
    let rows: { status: string | null; sum_driftsinntekter_ore: string | null }[] = [];
    let elsewhere: { sum_driftsinntekter_ore: string | null }[] = [];
    await expect(
      admin.begin(async (tx) => {
        await company(tx, NEWEST, INDUSTRY);
        await company(tx, UNFINGERPRINTED, INDUSTRY);
        await company(tx, ELSEWHERE, OTHER_INDUSTRY);
        // NEWEST: fingerprints for 2024 and 2025, and a 2026 document with no fingerprint.
        for (const year of [2024, 2025, 2026]) await document(tx, NEWEST, year);
        await column(tx, NEWEST, 2024, 'current', '2024000');
        await column(tx, NEWEST, 2025, 'current', '2025000');
        await column(tx, NEWEST, 2025, 'prior', '2024999');
        await column(tx, NEWEST, 2026, 'current', '2026000');
        await fingerprint(tx, NEWEST, 2024);
        await fingerprint(tx, NEWEST, 2025);
        await document(tx, UNFINGERPRINTED, 2025);
        await column(tx, UNFINGERPRINTED, 2025, 'current', '1111000');
        await document(tx, ELSEWHERE, 2025);
        await column(tx, ELSEWHERE, 2025, 'current', '3333000');
        await fingerprint(tx, ELSEWHERE, 2025);
        // pnpm analysis:spread reads as reader.
        await tx`set local role reader`;
        rows = await tx.unsafe(SPREAD_SQL, [INDUSTRY]);
        elsewhere = await tx.unsafe(SPREAD_SQL, [OTHER_INDUSTRY]);
        throw new Rollback();
      }),
    ).rejects.toBeInstanceOf(Rollback);
    expect(rows).toHaveLength(1);
    expect(rows.map((row) => [row.status, row.sum_driftsinntekter_ore])).toEqual([['reconciled', '2025000']]);
    expect(elsewhere.map((row) => row.sum_driftsinntekter_ore)).toEqual(['3333000']);
  });
});
