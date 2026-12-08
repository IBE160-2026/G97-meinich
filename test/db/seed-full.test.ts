// The `full` dataset through the real loader and exporter (Story 5.7; FR-73,
// decision 3, decision 5): a small `full` fixture, built from the committed
// seed's files with explanation.csv left out and the manifest's dataset set
// to `full`, is loaded as `loader` in a transaction that is rolled back, so
// the database is left as it was. `pnpm seed:full` itself, with its real
// ingest, is never run here (test/seed-full.test.ts runs it with fakes).
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { exportSeed } from '../../scripts/seed-export.ts';
import { MANIFEST_FILE, SEED_DIR, SeedRefusal, defaultSeedPaths, prepareSeed, stableJson } from '../../scripts/seed-format.ts';
import { loadSeed } from '../../scripts/seed-load.ts';
import { root, setting } from './db-env.ts';

const loaderUrl = setting('LOADER_DATABASE_URL');
const readerUrl = setting('READER_DATABASE_URL');
if (loaderUrl === undefined || readerUrl === undefined) throw new Error('LOADER_DATABASE_URL and READER_DATABASE_URL must be set; run `pnpm db:roles`');
const loader = postgres(loaderUrl, { max: 1, onnotice: () => {} });
const reader = postgres(readerUrl, { max: 1, onnotice: () => {} });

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
  localOut = mkdtempSync(path.join(root, '.local', 'test-seed-full-'));
});

afterAll(async () => {
  rmSync(scratch, { recursive: true, force: true });
  rmSync(localOut, { recursive: true, force: true });
  await loader.end();
  await reader.end();
});

describe('a full load', () => {
  it('a full load inserts no explanation', async () => {
    const plan = prepareSeed({ ...defaultSeedPaths(root), seedDir: fixture, dataset: 'full' });
    expect(plan.files.has('explanation.csv')).toBe(false);
    await rolledBack(loader, async (tx) => {
      const result = await loadSeed(tx, plan);
      expect(result).toEqual({ explainedLoaded: 0, failedLoaded: 0, withheld: [] });
      const [state] = await tx<{ dataset: string; explanation: number; company: number }[]>`
        select (select dataset from register.dataset) as dataset,
               (select count(*)::int from register.explanation) as explanation,
               (select count(*)::int from register.company) as company
      `;
      expect(state).toEqual({ dataset: 'full', explanation: 0, company: 17883 });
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

  it('refuses a directory outside .local/', async () => {
    await expect(
      reader.begin('isolation level repeatable read read only', (tx) =>
        exportSeed(tx, root, root, () => {}, undefined, { dataset: 'full', dir: path.join(scratch, 'outside') }),
      ),
    ).rejects.toThrow(/written only under .*\.local/);
    expect(existsSync(path.join(scratch, 'outside'))).toBe(false);
  });
});
