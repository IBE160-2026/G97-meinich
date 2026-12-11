// The `full` dataset through the real loader and exporter (Story 5.7; FR-73,
// decision 3, decision 5): a small `full` fixture, built from the committed
// seed's files with explanation.csv left out and the manifest's dataset set
// to `full`, is loaded as the database owner and read as `reader` in a transaction that is rolled back, so
// the database is left as it was. `pnpm seed:full` itself, with its real
// ingest, is never run here (test/seed-full.test.ts runs it with fakes).
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { exportSeed } from '../../scripts/seed-export.ts';
import { MANIFEST_FILE, SEED_DIR, SeedRefusal, defaultSeedPaths, prepareSeed, stableJson } from '../../scripts/seed-format.ts';
import { readStep1Baseline, readStep1RunsSince, realSteps, withStep1Reader } from '../../scripts/seed-full.ts';
import { loadSeed } from '../../scripts/seed-load.ts';
import { loadExplanation } from '../../src/server/analysis.ts';
import { root, setting, supabaseDbUrl } from './db-env.ts';

const readerUrl = setting('READER_DATABASE_URL');
if (readerUrl === undefined) throw new Error('READER_DATABASE_URL must be set; run `pnpm db:roles`');
const reader = postgres(readerUrl, { max: 1, onnotice: () => {} });
// The database owner, which may switch to reader (loader may not): the load runs as the owner, the card's read as
// reader, in one rolled-back transaction, because reader cannot see rows another transaction has not committed.
const owner = postgres(supabaseDbUrl(), { max: 1, onnotice: () => {} });

class Rollback extends Error {}

async function rolledBack(sql: postgres.Sql, fn: (tx: postgres.TransactionSql) => Promise<void>): Promise<void> {
  try {
    await sql.begin(async (tx) => {
      await fn(tx);
      throw new Rollback();
    });
  } catch (error) {
    if (error instanceof Rollback) return;
    throw error;
  }
  throw new Error('transaction was not rolled back');
}

let scratch: string;
let fixture: string;
// Under the gitignored .local/, where a `full` export must go; removed after.
let localOut: string;

beforeAll(() => {
  scratch = mkdtempSync(path.join(tmpdir(), 'peerless-seed-full-'));
  fixture = path.join(scratch, 'full');
  cpSync(path.join(root, SEED_DIR), fixture, { recursive: true });
  rmSync(path.join(fixture, 'explanation.csv'));
  const file = path.join(fixture, MANIFEST_FILE);
  const manifest = JSON.parse(readFileSync(file, 'utf8')) as { dataset: string; files: Record<string, string> };
  manifest.dataset = 'full';
  delete manifest.files['explanation.csv'];
  writeFileSync(file, stableJson(manifest));
  // .local/ is gitignored and absent on a fresh clone.
  mkdirSync(path.join(root, '.local'), { recursive: true });
  localOut = mkdtempSync(path.join(root, '.local', 'test-seed-full-'));
});

afterAll(async () => {
  rmSync(scratch, { recursive: true, force: true });
  rmSync(localOut, { recursive: true, force: true });
  await reader.end();
  await owner.end();
});

// The committed seed's companies, counted from its own file (one per line after the header; no field holds a
// line break), so the expectation follows a re-exported seed.
function committedCompanies(): number {
  const lines = readFileSync(path.join(root, SEED_DIR, 'company.csv'), 'utf8').split('\n').filter((line) => line !== '');
  return lines.length - 1;
}

// Demo company A, a covered AS in every seed.
const COVERED = '922425620';

describe('a full load', () => {
  it('a full load inserts no explanation', async () => {
    const plan = prepareSeed({ ...defaultSeedPaths(root), seedDir: fixture, dataset: 'full' });
    expect(plan.files.has('explanation.csv')).toBe(false);
    await rolledBack(owner, async (tx) => {
      const result = await loadSeed(tx, plan);
      expect(result).toEqual({ explainedLoaded: 0, failedLoaded: 0, withheld: [] });
      const [state] = await tx<{ dataset: string; explanation: number; company: number }[]>`
        select (select dataset from register.dataset) as dataset,
               (select count(*)::int from register.explanation) as explanation,
               (select count(*)::int from register.company) as company
      `;
      expect(state).toEqual({ dataset: 'full', explanation: 0, company: committedCompanies() });
      // The card's read, as the request path makes it: no row, and the loaded tag `full`.
      await tx`set local role reader`;
      expect(await loadExplanation(COVERED, tx)).toEqual({ stored: null, loadedDataset: 'full' });
    });
  });

  it('refuses an explanation.csv in a full seed directory, as a file the manifest does not list', () => {
    const dir = path.join(scratch, 'full-with-explanation');
    cpSync(fixture, dir, { recursive: true });
    cpSync(path.join(root, SEED_DIR, 'explanation.csv'), path.join(dir, 'explanation.csv'));
    expect(() => prepareSeed({ ...defaultSeedPaths(root), seedDir: dir, dataset: 'full' })).toThrow(
      new SeedRefusal('explanation.csv: not listed in manifest.json'),
    );
  });

  it('refuses a full manifest where demo is expected, and a demo manifest where full is', () => {
    expect(() => prepareSeed({ ...defaultSeedPaths(root), seedDir: fixture })).toThrow(/field dataset is full, expected demo/);
    expect(() => prepareSeed({ ...defaultSeedPaths(root), dataset: 'full' })).toThrow(/field dataset is demo, expected full/);
  });
});

describe('a full export', () => {
  it('writes the full dataset under .local/ with no explanation.csv', async () => {
    const out = path.join(localOut, 'seed');
    const manifest = await reader.begin('isolation level repeatable read read only', (tx) =>
      exportSeed(tx, root, root, () => {}, undefined, { dataset: 'full', dir: out }),
    );
    expect(manifest.dataset).toBe('full');
    expect(Object.keys(manifest.files)).not.toContain('explanation.csv');
    const written = readdirSync(out).sort();
    expect(written).toEqual([...Object.keys(manifest.files), MANIFEST_FILE].sort());
    expect(existsSync(path.join(out, 'explanation.csv'))).toBe(false);
    // What it wrote is a plan the loader accepts as `full`.
    expect(prepareSeed({ ...defaultSeedPaths(root), seedDir: out, dataset: 'full' }).manifest.dataset).toBe('full');
  });

  it('refuses a non-empty directory without a full manifest and leaves its files', async () => {
    const out = path.join(localOut, 'a-dump');
    mkdirSync(out);
    writeFileSync(path.join(out, 'explanation.csv'), 'kept');
    await expect(
      reader.begin('isolation level repeatable read read only', (tx) =>
        exportSeed(tx, root, root, () => {}, undefined, { dataset: 'full', dir: out }),
      ),
    ).rejects.toThrow(/holds no manifest\.json with dataset full/);
    expect(readdirSync(out)).toEqual(['explanation.csv']);
    expect(readFileSync(path.join(out, 'explanation.csv'), 'utf8')).toBe('kept');
  });

  it('over an earlier full seed, removes only seed-file names it does not write', async () => {
    const out = path.join(localOut, 'earlier');
    mkdirSync(out);
    writeFileSync(path.join(out, MANIFEST_FILE), JSON.stringify({ dataset: 'full' }));
    writeFileSync(path.join(out, 'explanation.csv'), 'stale');
    writeFileSync(path.join(out, 'notes.txt'), 'kept');
    await reader.begin('isolation level repeatable read read only', (tx) =>
      exportSeed(tx, root, root, () => {}, undefined, { dataset: 'full', dir: out }),
    );
    expect(existsSync(path.join(out, 'explanation.csv'))).toBe(false);
    expect(readFileSync(path.join(out, 'notes.txt'), 'utf8')).toBe('kept');
  });

  it('refuses a directory outside .local/', async () => {
    await expect(
      reader.begin('isolation level repeatable read read only', (tx) =>
        exportSeed(tx, root, root, () => {}, undefined, { dataset: 'full', dir: path.join(scratch, 'outside') }),
      ),
    ).rejects.toThrow(/written only under .*\.local/);
    expect(existsSync(path.join(scratch, 'outside'))).toBe(false);
  });
});

// Story 5.7, Meinich 2026-12-10: after a failed plain ingest seed:full reads the run.step1 records its run started,
// as ingest, read-only. Here a record like the Codespace's run 33 is inserted as ingest (its own connection; the owner may not switch to it) in a rolled-back transaction
// and read back through the same queries, so the types the guard relies on (id as text, ended as a boolean, the
// failures as parsed jsonb) are the database's, not a fake's.
describe("seed:full's read of run.step1", () => {
  it('reads the records above the baseline with the types toleratedWithdrawal reads', async () => {
    const ingestUrl = setting('INGEST_DATABASE_URL');
    if (ingestUrl === undefined) throw new Error('INGEST_DATABASE_URL must be set; run `pnpm db:roles`');
    const ingest = postgres(ingestUrl, { max: 1, onnotice: () => {} });
    try {
      await rolledBack(ingest, async (tx) => {
        const baseline = await readStep1Baseline(tx);
        const reason =
          'bulk_absent_share_exceeded: 185 of 17883 stored companies absent from the bulk file (1.03 %, limit 1.00 %); no unit asked about, nothing deleted';
        const failures = [{ orgnr: null, stage: 'withdrawal', reason }];
        const [inserted] = await tx<{ id: string }[]>`
          insert into run.step1 (mode, started_at, ended_at, failures)
          values ('plain', now(), now(), ${tx.json(failures)})
          returning id::text as id
        `;
        const records = await readStep1RunsSince(tx, baseline);
        expect(records).toEqual([{ id: inserted?.id, mode: 'plain', ended: true, error: null, failures }]);
        expect(await readStep1Baseline(tx)).toBe(inserted?.id);
        expect(await readStep1RunsSince(tx, inserted?.id ?? null)).toEqual([]);
      });
    } finally {
      await ingest.end();
    }
  });

  it('the real step reads run.step1 as ingest through INGEST_DATABASE_URL, read-only', async () => {
    const session = await withStep1Reader(root, async (sql) => {
      const [row] = await sql<{ user: string; readOnly: string }[]>`
        select current_user as user, current_setting('default_transaction_read_only') as "readOnly"
      `;
      return row;
    });
    expect(session).toEqual({ user: 'ingest', readOnly: 'on' });
    const steps = realSteps(root);
    const baseline = await steps.step1Baseline();
    expect(baseline === null || /^\d+$/.test(baseline)).toBe(true);
    expect(await steps.step1RunsSince(baseline)).toEqual([]);
  });
});
