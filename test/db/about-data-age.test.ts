// The about page's data age (Story 5.6; FR-72, AD-18), against the loaded
// seed: loadDataAge, read as `reader` through the request path's own client,
// returns the min and max of register.filing.read_at and
// register.document.read_at and the loaded dataset tag, each equal to an
// independent query as the database owner. Read-only.
import postgres from 'postgres';
import { afterAll, describe, expect, it } from 'vitest';
import { setting, supabaseDbUrl } from './db-env.ts';

const url = setting('READER_DATABASE_URL');
if (url === undefined) throw new Error('READER_DATABASE_URL is not set; run `pnpm db:roles`');
process.env.READER_DATABASE_URL = url;

const { readerSql } = await import('../../src/server/db.ts');
const { loadDataAge } = await import('../../src/server/about.ts');

const owner = postgres(supabaseDbUrl(), { max: 1, onnotice: () => {} });

afterAll(async () => {
  await owner.end();
  await readerSql().end();
  delete (globalThis as { peerlessReaderSql?: unknown }).peerlessReaderSql;
});

describe('the data age', () => {
  it('reads the loaded read dates and the dataset tag', async () => {
    const [who] = await readerSql()<{ who: string }[]>`select current_user as who`;
    expect(who?.who).toBe('reader');

    const [filings] = await owner<{ lo: Date; hi: Date; n: string }[]>`
      select min(read_at) as lo, max(read_at) as hi, count(*)::text as n from register.filing`;
    const [documents] = await owner<{ lo: Date; hi: Date; n: string }[]>`
      select min(read_at) as lo, max(read_at) as hi, count(*)::text as n from register.document`;
    const [dataset] = await owner<{ dataset: string }[]>`select dataset from register.dataset`;
    // The loaded seed holds filings, documents and its manifest, so every part is read.
    expect(Number(filings?.n)).toBeGreaterThan(0);
    expect(Number(documents?.n)).toBeGreaterThan(0);
    expect(dataset?.dataset).toBe('demo');

    const age = await loadDataAge();
    expect(age).toEqual({
      filings: { from: filings?.lo, to: filings?.hi },
      documents: { from: documents?.lo, to: documents?.hi },
      dataset: 'demo',
    });
    expect(age.filings?.from.getTime()).toBeLessThanOrEqual(age.filings?.to.getTime() ?? 0);
  });
});
