// The seed path against the local database (Story 1.3b; technical note
// AD-16, AD-18). Loads run as `loader` through LOADER_DATABASE_URL, always
// inside a transaction that is rolled back, so the database is left as it
// was whatever it held.
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { EXPLANATIONS_IN_SEED, copyTable, exportSeed } from '../../scripts/seed-export.ts';
import {
  ALLOW_LIST_FILE,
  COVERAGE_FILE,
  LICENCE_GATE_FILE,
  LOADER_TABLES,
  MANIFEST_FILE,
  LABELLED_SET_FILE,
  REFERENCE_DRAW_FILE,
  SEED_DIR,
  SEED_TABLES,
  type SeedPaths,
  type SeedPlan,
  SeedRefusal,
  compareBytes,
  defaultSeedPaths,
  parseCsv,
  parseDrawn,
  parseLabelledSet,
  prepareSeed,
  readCoverage,
  readLicenceGate,
  stableJson,
  withReferenceOrgnrs,
} from '../../scripts/seed-format.ts';
import { type ExplanationCheck, assertTableSet, loadSeed, main as seedMain, registerTables } from '../../scripts/seed-load.ts';
import { fullAnalysis } from '../explanation/phrase-fixture.ts';
import { root, setting, supabaseDbUrl } from './db-env.ts';

type Tx = postgres.TransactionSql;
const fixtures = path.join(root, 'test/fixtures/seed');
const drawn = parseDrawn(JSON.parse(readFileSync(path.join(root, REFERENCE_DRAW_FILE), 'utf8')));
// The committed allow-list. Since Story 5.4 the seed holds the documents of
// every listed company, so a scratch export lists them too and adds its own
// entry, an orgnr the committed list does not hold.
const committedList = JSON.parse(readFileSync(path.join(root, ALLOW_LIST_FILE), 'utf8')) as { orgnr: string; reason: string }[];
const committedOrgnrs = committedList.map((entry) => entry.orgnr);
const committedManifest = JSON.parse(readFileSync(path.join(root, SEED_DIR, MANIFEST_FILE), 'utf8')) as { document_figure_orgnrs: string[] };
const ALL_TABLES = [...SEED_TABLES.map((t) => t.name), ...LOADER_TABLES];

const loaderUrl = setting('LOADER_DATABASE_URL');
if (loaderUrl === undefined) throw new Error('LOADER_DATABASE_URL is not set; run `pnpm db:roles`');
const loader = postgres(loaderUrl, { max: 1, onnotice: () => {} });
const admin = postgres(supabaseDbUrl(), { max: 1, onnotice: () => {} });

// The explanation rows' checks (the figure test, the phrase test, `namesSomething`) are test/db/seed-explanations.test.ts's
// and "every committed explanation loads with no row withheld" below. These tests load the committed seed for its other
// tables, so the explanation rows load here with every check passing: computing 4 573 analyses takes minutes a load.
const FIXTURE_ANALYSIS = fullAnalysis();
const UNCHECKED: ExplanationCheck = () =>
  Promise.resolve({
    subjectAnalysis: () => Promise.resolve({ kind: 'analysis' as const, analysis: FIXTURE_ANALYSIS }),
    figureTest: () => ({ kind: 'pass' as const }),
    phraseTest: () => ({ kind: 'pass' as const }),
    namesSomething: () => true,
  });

let scratch: string;
let committed: SeedPlan;

beforeAll(() => {
  scratch = mkdtempSync(path.join(tmpdir(), 'peerless-seed-db-'));
  committed = prepareSeed(defaultSeedPaths(root));
});

afterAll(async () => {
  rmSync(scratch, { recursive: true, force: true });
  await loader.end();
  await admin.end();
});

class Rollback extends Error {}

// The committed plan with bytes changed after the checks: key_figures references a filing that does not exist, so its
// COPY fails (23503) at the end of the statement, after company and filing are replaced.
function foreignKeyFailure(): SeedPlan {
  const files = new Map(committed.files);
  const header = (committed.files.get('key_figures.csv') ?? Buffer.alloc(0)).toString('utf8').split('\n')[0];
  files.set('key_figures.csv', Buffer.from(`${header}\n-1${','.repeat((header ?? '').split(',').length - 1)}\n`));
  return { ...committed, files };
}

async function rolledBack(sql: postgres.Sql, fn: (tx: Tx) => Promise<void>): Promise<void> {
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

// One md5 per table over every row's text form in byte order.
async function digests(tx: Tx): Promise<Record<string, string>> {
  const result: Record<string, string> = {};
  for (const table of ALL_TABLES) {
    const [row] = await tx.unsafe<{ digest: string }[]>(
      `select md5(coalesce(string_agg(t::text, E'\\n' order by t::text collate "C"), '')) as digest from register."${table}" t`,
    );
    result[table] = row?.digest ?? '';
  }
  return result;
}

// A scratch copy of the committed seed directory.
function seedCopy(name: string): SeedPaths {
  const dir = path.join(scratch, name);
  cpSync(path.join(root, SEED_DIR), dir, { recursive: true });
  return { ...defaultSeedPaths(root), seedDir: dir };
}

function rewriteManifest(paths: SeedPaths, change: (m: Record<string, unknown>) => void): void {
  const file = path.join(paths.seedDir, MANIFEST_FILE);
  const manifest = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;
  change(manifest);
  writeFileSync(file, stableJson(manifest));
}

describe('loader login', () => {
  it('connects through LOADER_DATABASE_URL as loader', async () => {
    const [row] = await loader<{ current_user: string }[]>`select current_user`;
    expect(row?.current_user).toBe('loader');
  });
});

describe('the committed seed', () => {
  it('loads 17 883 companies, 22 522 filings, the allow-listed documents and their fingerprints, the coverage rows and one dataset row', async () => {
    await rolledBack(loader, async (tx) => {
      await loadSeed(tx, committed, UNCHECKED);
      const [counts] = await tx<
        {
          company: number;
          filing: number;
          key_figures: number;
          document: number;
          document_column: number;
          fingerprint: number;
        }[]
      >`
        select (select count(*)::int from register.company) as company,
               (select count(*)::int from register.filing) as filing,
               (select count(*)::int from register.key_figures) as key_figures,
               (select count(*)::int from register.document) as document,
               (select count(*)::int from register.document_column) as document_column,
               (select count(*)::int from register.fingerprint) as fingerprint
      `;
      // Story 5.4: the read documents of the allow-listed companies (demo A
      // and B, their peers at bands 0-2, the 20 OCR reference companies),
      // less the labelled set's (decision 2) except the reference ones: 1 595
      // documents of 331 orgnrs, two columns each. Step 2 fingerprints their
      // current columns; the export leaves out every labelled-set company's
      // fingerprint, so 1 419 of 1 454.
      expect(counts).toEqual({
        company: 17883,
        filing: 22522,
        key_figures: 22522,
        document: 1595,
        document_column: 3188,
        fingerprint: 1419,
      });

      const coverage = await tx`select code, measured, report, sha256 from register.covered_industry order by code collate "C"`;
      const declared = readCoverage(path.join(root, COVERAGE_FILE));
      expect([...coverage]).toEqual(
        declared.map((e) => ({ code: e.code, measured: e.measured, report: e.report ?? null, sha256: e.sha256 ?? null })),
      );
      // Story 5.2: 62.100 is measured, its report referenced by path and checksum (AD-16).
      expect([...coverage]).toEqual([
        { code: '62.100', measured: true, report: 'analysis/output/layer-measurement-62100.md', sha256: expect.stringMatching(/^[0-9a-f]{64}$/) },
      ]);

      const dataset = await tx<{ id: number; dataset: string; format_version: number; migration_id: string; manifest: unknown }[]>`
        select id, dataset, format_version, migration_id, manifest from register.dataset
      `;
      expect(dataset).toHaveLength(1);
      expect(dataset[0]).toMatchObject({
        id: 1,
        dataset: 'demo',
        format_version: committed.manifest.format_version,
        migration_id: committed.manifest.migration_id,
      });
      expect(dataset[0]?.manifest).toEqual(committed.manifest);
    });
  });

  it('round-trips: an export inside the same transaction is byte-identical, read_at included', async () => {
    const out = path.join(scratch, 'roundtrip');
    await rolledBack(loader, async (tx) => {
      await loadSeed(tx, committed, UNCHECKED);
      await exportSeed(tx, root, out);
    });
    const exported = readdirSync(path.join(out, SEED_DIR)).sort();
    expect(exported).toEqual(readdirSync(path.join(root, SEED_DIR)).sort());
    for (const file of exported) {
      const a = readFileSync(path.join(out, SEED_DIR, file));
      const b = readFileSync(path.join(root, SEED_DIR, file));
      expect(a.equals(b), file).toBe(true);
    }
    expect(readFileSync(path.join(out, ALLOW_LIST_FILE)).equals(readFileSync(path.join(root, ALLOW_LIST_FILE)))).toBe(true);
    expect(readdirSync(path.join(out, 'seed')).sort()).toEqual(['allow-list.json', 'demo']);

    // Collation-free order: the exported primary keys are in byte order.
    for (const table of SEED_TABLES) {
      const [header, ...rows] = parseCsv(readFileSync(path.join(out, SEED_DIR, `${table.name}.csv`), 'utf8'));
      const at = table.primaryKey.map((c) => header?.indexOf(c.name) ?? -1);
      expect(at.every((i) => i >= 0), table.name).toBe(true);
      const keys = rows.map((row) => at.map((i) => row[i] ?? ''));
      const compareKeys = (x: string[], y: string[]): number => {
        for (let i = 0; i < x.length; i += 1) {
          const c = table.primaryKey[i]?.name === 'brreg_id'
            ? Number(x[i]) - Number(y[i])
            : compareBytes(x[i] ?? '', y[i] ?? '');
          if (c !== 0) return c;
        }
        return 0;
      };
      const sorted = [...keys].sort(compareKeys);
      expect(keys, table.name).toEqual(sorted);
    }
  });

  it('is idempotent: two loads give the same table digests and dataset row', async () => {
    await rolledBack(loader, async (tx) => {
      await loadSeed(tx, committed, UNCHECKED);
      const first = await digests(tx);
      const [firstDataset] = await tx`select * from register.dataset`;
      await loadSeed(tx, committed, UNCHECKED);
      expect(await digests(tx)).toEqual(first);
      const [secondDataset] = await tx`select * from register.dataset`;
      expect(secondDataset).toEqual(firstDataset);
    });
  });

  it('loads a measured: true entry whose report exists with a matching sha256', async () => {
    const plan = prepareSeed({
      ...defaultSeedPaths(root),
      coverageFile: path.join(fixtures, 'declarations/measured-ok.json'),
      reportRoot: fixtures,
    });
    await rolledBack(loader, async (tx) => {
      await loadSeed(tx, plan, UNCHECKED);
      const rows = await tx`select code, measured, report, sha256 from register.covered_industry`;
      expect([...rows]).toEqual([
        {
          code: '62.100',
          measured: true,
          report: 'analysis/output/x.md',
          sha256: plan.coverage[0]?.sha256,
        },
      ]);
    });
  });
});

describe('refusals', () => {
  const coverageFixture = (file: string): SeedPaths => ({
    ...defaultSeedPaths(root),
    coverageFile: path.join(fixtures, 'declarations', file),
    reportRoot: fixtures,
  });

  const cases: [string, () => SeedPaths, RegExp][] = [
    [
      'a manifest format_version other than 1',
      () => {
        const p = seedCopy('version');
        rewriteManifest(p, (m) => {
          m.format_version = 2;
        });
        return p;
      },
      /field format_version/,
    ],
    [
      'a migration id that is not the latest',
      () => {
        const p = seedCopy('migration');
        rewriteManifest(p, (m) => {
          m.migration_id = '20261011120000_register_step1_tables';
        });
        return p;
      },
      /field migration_id/,
    ],
    [
      'an unlisted file',
      () => {
        const p = seedCopy('unlisted');
        writeFileSync(path.join(p.seedDir, 'extra.csv'), 'x\n');
        return p;
      },
      /^extra\.csv: not listed/,
    ],
    [
      'a file with one byte changed',
      () => {
        const p = seedCopy('checksum');
        const file = path.join(p.seedDir, 'company.csv');
        const bytes = readFileSync(file);
        bytes[bytes.length - 2] = bytes[bytes.length - 2]! ^ 1;
        writeFileSync(file, bytes);
        return p;
      },
      /^company\.csv: checksum/,
    ],
    ['a declared code that was not fetched', () => coverageFixture('declared-not-fetched.json'), /entry 62\.010: declared but not/],
    ['measured: true with no report', () => coverageFixture('measured-no-report.json'), /entry 62\.100: .*missing/],
    ['measured: true with a missing report file', () => coverageFixture('measured-missing-file.json'), /does not exist/],
    ['measured: true with a checksum mismatch', () => coverageFixture('measured-bad-checksum.json'), /does not match its sha256/],
  ];

  for (const [name, make, message] of cases) {
    it(`refuses ${name} and leaves the table digests unchanged`, async () => {
      const paths = make();
      await rolledBack(loader, async (tx) => {
        await loadSeed(tx, committed, UNCHECKED);
        const before = await digests(tx);
        await expect(async () => loadSeed(tx, prepareSeed(paths), UNCHECKED)).rejects.toThrow(SeedRefusal);
        await expect(async () => loadSeed(tx, prepareSeed(paths), UNCHECKED)).rejects.toThrow(message);
        expect(await digests(tx)).toEqual(before);
      });
    });
  }

  it('rolls back a load that fails after TRUNCATE, leaving the digests unchanged', async () => {
    await rolledBack(loader, async (tx) => {
      await loadSeed(tx, committed, UNCHECKED);
      const before = await digests(tx);
      await expect(tx.savepoint((sp) => loadSeed(sp, foreignKeyFailure(), UNCHECKED))).rejects.toMatchObject({ code: '23503' });
      expect(await digests(tx)).toEqual(before);
    });
  });

  // deferred-work.md, the copyIn entry (Story 5.7): a failed COPY once left the loader's transaction open until vitest
  // exited, so every later seed test timed out. The failing load runs at top level here, as `pnpm seed` runs it: the
  // transaction is rolled back when the load rejects (nothing is committed either way), and the connection must then be
  // idle, never `idle in transaction`, and answer the next query.
  it('leaves no open transaction after a failed COPY', async () => {
    // The load runs at top level, as `pnpm seed` runs it, but can never commit: were the plan ever to stop
    // failing, the Rollback below would reject instead, and that is not the 23503 the test requires.
    const failed = loader.begin(async (tx) => {
      await loadSeed(tx, foreignKeyFailure(), UNCHECKED);
      throw new Rollback();
    });
    await expect(failed).rejects.toBeInstanceOf(postgres.PostgresError);
    await expect(failed).rejects.toMatchObject({ code: '23503' });
    const [own] = await loader<{ pid: number }[]>`select pg_backend_pid() as pid`;
    expect(own?.pid).toEqual(expect.any(Number));
    const open = await admin<{ pid: number }[]>`
      select pid from pg_stat_activity
      where usename = 'loader' and state like 'idle in transaction%'
    `;
    expect(open).toEqual([]);
  });
});

describe('checks inside the load', () => {
  it('refuses a declared code that no loaded company has, even when the manifest lists it as fetched', async () => {
    const paths = seedCopy('fetched-lie');
    rewriteManifest(paths, (m) => {
      m.fetched_codes = ['62.010', ...(m.fetched_codes as string[])];
    });
    const coverageFile = path.join(scratch, 'fetched-lie-coverage.json');
    const declared = readCoverage(path.join(root, COVERAGE_FILE));
    writeFileSync(coverageFile, JSON.stringify([...declared, { code: '62.010', measured: false }]));
    const plan = prepareSeed({ ...paths, coverageFile });
    await rolledBack(loader, async (tx) => {
      await loadSeed(tx, committed, UNCHECKED);
      const before = await digests(tx);
      await expect(tx.savepoint((sp) => loadSeed(sp, plan, UNCHECKED))).rejects.toThrow(
        /entry 62\.010: declared but no loaded company has it as naeringskode1/,
      );
      expect(await digests(tx)).toEqual(before);
    });
  });

  it('refuses a file whose header does not match the table columns, naming file, table and both lists', async () => {
    const files = new Map(committed.files);
    const company = (committed.files.get('company.csv') ?? Buffer.alloc(0)).toString('utf8');
    const [header = '', ...rest] = company.split('\n');
    files.set('company.csv', Buffer.from([header.replace(',read_at', ''), ...rest].join('\n')));
    await rolledBack(loader, async (tx) => {
      await expect(tx.savepoint((sp) => loadSeed(sp, { ...committed, files }, UNCHECKED))).rejects.toThrow(
        /^company\.csv: header \(.*\) does not match register\.company columns \(.*read_at, .*slettedato, aktivitet, vedtektsfestet_formaal\)$/,
      );
    });
  });
});

describe('pnpm seed (main) refusing', () => {
  it('exits 1, names the broken file on stderr, and leaves the database unchanged', async () => {
    const scratchRoot = path.join(scratch, 'main-root');
    cpSync(path.join(root, 'supabase/migrations'), path.join(scratchRoot, 'supabase/migrations'), { recursive: true });
    cpSync(path.join(root, 'seed'), path.join(scratchRoot, 'seed'), { recursive: true });
    const file = path.join(scratchRoot, SEED_DIR, 'filing.csv');
    const bytes = readFileSync(file);
    bytes[bytes.length - 2] = bytes[bytes.length - 2]! ^ 1;
    writeFileSync(file, bytes);

    const observer = postgres(supabaseDbUrl(), { max: 1, onnotice: () => {} });
    const snapshot = () => observer.begin((tx) => digests(tx));
    try {
      const before = await snapshot();
      const written: string[] = [];
      const original = process.stderr.write.bind(process.stderr);
      process.stderr.write = ((chunk: string | Uint8Array) => {
        written.push(String(chunk));
        return true;
      }) as typeof process.stderr.write;
      let code: number;
      try {
        code = await seedMain(scratchRoot);
      } finally {
        process.stderr.write = original;
      }
      expect(code).toBe(1);
      expect(written.join('')).toMatch(/filing\.csv: checksum does not match manifest\.json/);
      expect(await snapshot()).toEqual(before);
    } finally {
      await observer.end();
    }
  });
});

describe('the export and document figures', () => {
  it('refuses to export a document column for an orgnr not on the allow-list, writing nothing', async () => {
    const out = path.join(scratch, 'unlisted-document');
    await rolledBack(loader, async (tx) => {
      await loadSeed(tx, committed, UNCHECKED);
      const [company] = await tx<{ orgnr: string }[]>`select orgnr from register.company order by orgnr limit 1`;
      const orgnr = company?.orgnr ?? '';
      await tx`
        insert into register.document (orgnr, filing_year, layout, status, valuta, unit_text, read_at, dataset, reader_commit)
        values (${orgnr}, 2025, 'generated', 'extracted', 'NOK', 'NOK', now(), 'full', ${'a'.repeat(40)})`;
      await tx`
        insert into register.document_column (orgnr, filing_year, role, stated_year, c1, c2, c3, c4, digits_pass_fields, dataset)
        values (${orgnr}, 2025, 'current', 2025, 'pass', 'pass', 'pass', 'pass', '{}', 'full')`;
      await expect(exportSeed(tx, root, out)).rejects.toThrow(
        `document_column.csv: document figures for orgnrs not on seed/allow-list.json: ${orgnr}`,
      );
    });
    expect(existsSync(out)).toBe(false);
  });

  it('exports a listed orgnr, keeps its entry, adds the reference draw, and names it in the manifest', async () => {
    // A scratch root holding the migrations, coverage.json, the committed
    // OCR reference draw and the committed allow-list with one more orgnr
    // and its reason.
    const scratchRoot = path.join(scratch, 'listed-root');
    cpSync(path.join(root, 'supabase/migrations'), path.join(scratchRoot, 'supabase/migrations'), { recursive: true });
    cpSync(path.join(root, COVERAGE_FILE), path.join(scratchRoot, COVERAGE_FILE));
    cpSync(path.join(root, REFERENCE_DRAW_FILE), path.join(scratchRoot, REFERENCE_DRAW_FILE));
    cpSync(path.join(root, LABELLED_SET_FILE), path.join(scratchRoot, LABELLED_SET_FILE));
    const out = path.join(scratch, 'listed-out');
    let manifest: { document_figure_orgnrs: string[] } | undefined;
    let allowList = '';
    await rolledBack(loader, async (tx) => {
      await loadSeed(tx, committed, UNCHECKED);
      const [company] = await tx<{ orgnr: string }[]>`
        select orgnr from register.company where orgnr <> all(${committedOrgnrs}::text[]) order by orgnr limit 1`;
      const orgnr = company?.orgnr ?? '';
      const entries = [...committedList, { orgnr, reason: 'Testoppføring' }];
      writeFileSync(path.join(scratchRoot, ALLOW_LIST_FILE), stableJson(entries));
      allowList = stableJson(withReferenceOrgnrs(entries, drawn));
      await tx`
        insert into register.document (orgnr, filing_year, layout, status, valuta, unit_text, read_at, dataset, reader_commit)
        values (${orgnr}, 2025, 'generated', 'extracted', 'NOK', 'NOK', now(), 'full', ${'a'.repeat(40)})`;
      await tx`
        insert into register.document_column (orgnr, filing_year, role, stated_year, c1, c2, c3, c4, digits_pass_fields, dataset)
        values (${orgnr}, 2025, 'current', 2025, 'pass', 'pass', 'pass', 'pass', '{}', 'full')`;
      manifest = await exportSeed(tx, scratchRoot, out);
      // The committed seed already holds the listed companies' documents.
      expect(manifest.document_figure_orgnrs).toContain(orgnr);
    });
    expect(manifest?.document_figure_orgnrs).toHaveLength(committedManifest.document_figure_orgnrs.length + 1);
    expect(readFileSync(path.join(out, ALLOW_LIST_FILE), 'utf8')).toBe(allowList);
    expect(JSON.parse(allowList)).toHaveLength(committedList.length + 1);
  });

  // Story 2.4. These run as the migration role (admin), which may delete,
  // standing in for step 1's delete after 410 Gone; the cascade is the
  // database's, whichever role deletes.
  function scratchExportRoot(name: string): string {
    const scratchRoot = path.join(scratch, name);
    cpSync(path.join(root, 'supabase/migrations'), path.join(scratchRoot, 'supabase/migrations'), { recursive: true });
    cpSync(path.join(root, COVERAGE_FILE), path.join(scratchRoot, COVERAGE_FILE));
    cpSync(path.join(root, REFERENCE_DRAW_FILE), path.join(scratchRoot, REFERENCE_DRAW_FILE));
    cpSync(path.join(root, LABELLED_SET_FILE), path.join(scratchRoot, LABELLED_SET_FILE));
    return scratchRoot;
  }

  it('refuses a drawn orgnr that is not a stored company, naming it, and writes nothing', async () => {
    const scratchRoot = scratchExportRoot('withdrawn-drawn-root');
    const out = path.join(scratch, 'withdrawn-drawn-out');
    const withdrawn = drawn[0]?.orgnr ?? '';
    await rolledBack(admin, async (tx) => {
      await loadSeed(tx, committed, UNCHECKED);
      await tx`delete from register.company where orgnr = ${withdrawn}`;
      await expect(exportSeed(tx, scratchRoot, out, () => {})).rejects.toThrow(
        `${REFERENCE_DRAW_FILE}: drawn orgnrs that are not stored companies (withdrawn?): ${withdrawn}`,
      );
    });
    expect(existsSync(out)).toBe(false);
  });

  it('leaves a company deleted after 410 out of every seed file, the manifest and the allow-list', async () => {
    const scratchRoot = scratchExportRoot('withdrawn-listed-root');
    const out = path.join(scratch, 'withdrawn-listed-out');
    const notices: string[] = [];
    let manifest: { document_figure_orgnrs: string[] } | undefined;
    let withdrawn = '';
    await rolledBack(admin, async (tx) => {
      await loadSeed(tx, committed, UNCHECKED);
      // A company with filings and key figures, outside the reference draw,
      // given a document and an allow-list entry, then deleted.
      const [company] = await tx<{ orgnr: string }[]>`
        select c.orgnr from register.company c
         where exists (select 1 from register.filing f join register.key_figures k using (brreg_id) where f.orgnr = c.orgnr)
           and c.orgnr <> all(${committedOrgnrs}::text[])
         order by c.orgnr limit 1`;
      withdrawn = company?.orgnr ?? '';
      writeFileSync(path.join(scratchRoot, ALLOW_LIST_FILE), stableJson([...committedList, { orgnr: withdrawn, reason: 'Testoppføring' }]));
      await tx`
        insert into register.document (orgnr, filing_year, layout, status, valuta, unit_text, read_at, dataset, reader_commit)
        values (${withdrawn}, 2025, 'generated', 'extracted', 'NOK', 'NOK', now(), 'full', ${'a'.repeat(40)})`;
      await tx`
        insert into register.document_column (orgnr, filing_year, role, stated_year, c1, c2, c3, c4, digits_pass_fields, dataset)
        values (${withdrawn}, 2025, 'current', 2025, 'pass', 'pass', 'pass', 'pass', '{}', 'full')`;
      await tx`delete from register.company where orgnr = ${withdrawn}`;
      manifest = await exportSeed(tx, scratchRoot, out, (line) => notices.push(line));
    });
    expect(withdrawn).toMatch(/^\d{9}$/);
    expect(notices).toEqual([
      `seed:export: dropped from ${ALLOW_LIST_FILE}, not a stored company (withdrawn?): ${withdrawn} (Testoppføring)`,
      `seed:export: ${LICENCE_GATE_FILE} is absent; the licence gate is closed: fingerprints of allow-listed companies only`,
    ]);
    expect(manifest?.document_figure_orgnrs).not.toContain(withdrawn);
    expect(readFileSync(path.join(out, ALLOW_LIST_FILE), 'utf8')).toBe(stableJson(withReferenceOrgnrs(committedList, drawn)));
    const withOrgnr = readdirSync(path.join(out, SEED_DIR))
      .filter((name) => name.endsWith('.csv'))
      .map((file) => ({ file, csv: parseCsv(readFileSync(path.join(out, SEED_DIR, file), 'utf8')) }))
      .filter(({ csv: [header = []] }) => header.includes('orgnr'));
    // Every seed file with an orgnr column; key_figures is keyed by its filing.
    expect(withOrgnr.map(({ file }) => file).sort()).toEqual([
      'classification.csv',
      'company.csv',
      'document.csv',
      'document_column.csv',
      'explanation.csv',
      'filing.csv',
      'fingerprint.csv',
    ]);
    for (const { file, csv: [header = [], ...rows] } of withOrgnr) {
      const at = header.indexOf('orgnr');
      expect(
        rows.filter((row) => row[at] === withdrawn),
        file,
      ).toEqual([]);
    }
  });

  // Story 5.4, decision 2. The scratch root's labelled set names one stored
  // company outside the reference draw, which the allow-list lists and
  // which gets a document column: the export refuses with a count, not the
  // orgnr, and writes nothing.
  it('refuses document rows of a labelled-set company outside the reference draw', async () => {
    const scratchRoot = scratchExportRoot('labelled-document-root');
    const out = path.join(scratch, 'labelled-document-out');
    let orgnr = '';
    await rolledBack(loader, async (tx) => {
      await loadSeed(tx, committed, UNCHECKED);
      const [company] = await tx<{ orgnr: string }[]>`
        select orgnr from register.company
         where orgnr <> all(${committedOrgnrs}::text[])
         order by orgnr limit 1`;
      orgnr = company?.orgnr ?? '';
      writeFileSync(path.join(scratchRoot, ALLOW_LIST_FILE), stableJson([...committedList, { orgnr, reason: 'Testoppføring' }]));
      writeFileSync(path.join(scratchRoot, LABELLED_SET_FILE), JSON.stringify([{ orgnr, years: [2025] }]));
      await tx`
        insert into register.document (orgnr, filing_year, layout, status, valuta, unit_text, read_at, dataset, reader_commit)
        values (${orgnr}, 2025, 'generated', 'extracted', 'NOK', 'NOK', now(), 'full', ${'a'.repeat(40)})`;
      await tx`
        insert into register.document_column (orgnr, filing_year, role, stated_year, c1, c2, c3, c4, digits_pass_fields, dataset)
        values (${orgnr}, 2025, 'current', 2025, 'pass', 'pass', 'pass', 'pass', '{}', 'full')`;
      const error = await exportSeed(tx, scratchRoot, out, () => {}).then(
        () => null,
        (reason: unknown) => reason as Error,
      );
      expect(error).toBeInstanceOf(SeedRefusal);
      expect(error?.message).toMatch(/document rows of 1 labelled-set company outside analysis\/ocr-reference\/drawn\.json/);
      expect(error?.message).not.toContain(orgnr);
    });
    expect(orgnr).toMatch(/^\d{9}$/);
    expect(existsSync(out)).toBe(false);
  });

  // Story 5.9 (L15): a migration that changes a seed table's key without
  // SEED_TABLES following it. The export sorts by the declared key, so a
  // disagreement would change the row order silently; checkPrimaryKey, called
  // by copyOut for every table, refuses before any file is written. The key
  // is swapped as the migration role, in the rolled-back transaction.
  it('the export refuses a seed table whose primary key disagrees with SEED_TABLES', async () => {
    const scratchRoot = scratchExportRoot('changed-key-root');
    // The committed allow-list, so without the key check the export goes through.
    cpSync(path.join(root, ALLOW_LIST_FILE), path.join(scratchRoot, ALLOW_LIST_FILE));
    const out = path.join(scratch, 'changed-key-out');
    let error: unknown;
    await rolledBack(admin, async (tx) => {
      await loadSeed(tx, committed, UNCHECKED);
      await tx.unsafe(
        'ALTER TABLE register.fingerprint DROP CONSTRAINT fingerprint_pkey, ADD PRIMARY KEY (filing_year, orgnr)',
      );
      error = await exportSeed(tx, scratchRoot, out, () => {}).then(
        () => undefined,
        (caught: unknown) => caught,
      );
    });
    expect(error).toBeInstanceOf(SeedRefusal);
    expect((error as Error).message).toBe(
      'register.fingerprint: primary key is (filing_year:false,orgnr:true), SEED_TABLES declares (orgnr:true,filing_year:false)',
    );
    expect(existsSync(out)).toBe(false);
  });

  it('refuses to export without the labelled set, writing nothing', async () => {
    const scratchRoot = scratchExportRoot('no-labelled-root');
    rmSync(path.join(scratchRoot, LABELLED_SET_FILE));
    const out = path.join(scratch, 'no-labelled-out');
    await rolledBack(loader, async (tx) => {
      await loadSeed(tx, committed, UNCHECKED);
      await expect(exportSeed(tx, scratchRoot, out, () => {})).rejects.toThrow(`${LABELLED_SET_FILE}: missing`);
    });
    expect(existsSync(out)).toBe(false);
  });

  it('refuses to export without the committed reference draw, writing nothing', async () => {
    const scratchRoot = path.join(scratch, 'no-draw-root');
    cpSync(path.join(root, 'supabase/migrations'), path.join(scratchRoot, 'supabase/migrations'), { recursive: true });
    cpSync(path.join(root, COVERAGE_FILE), path.join(scratchRoot, COVERAGE_FILE));
    const out = path.join(scratch, 'no-draw-out');
    await rolledBack(loader, async (tx) => {
      await loadSeed(tx, committed, UNCHECKED);
      await expect(exportSeed(tx, scratchRoot, out)).rejects.toThrow(`${REFERENCE_DRAW_FILE}: missing`);
    });
    expect(existsSync(out)).toBe(false);
  });
});

describe('the export order', () => {
  it('writes rows in byte order of the key even when the table was filled in another order', async () => {
    const company = (committed.files.get('company.csv') ?? Buffer.alloc(0)).toString('utf8');
    const [header = '', ...rows] = company.split('\n').filter((line) => line !== '');
    const reversed = Buffer.from(`${[header, ...rows.reverse()].join('\n')}\n`);
    const headerOnly = (file: string): Buffer =>
      Buffer.from(`${(committed.files.get(file) ?? Buffer.alloc(0)).toString('utf8').split('\n')[0]}\n`);
    const files = new Map([
      ['company.csv', reversed],
      ['filing.csv', headerOnly('filing.csv')],
      ['key_figures.csv', headerOnly('key_figures.csv')],
      ['document.csv', headerOnly('document.csv')],
      ['document_column.csv', headerOnly('document_column.csv')],
      ['fingerprint.csv', headerOnly('fingerprint.csv')],
      ['classification.csv', headerOnly('classification.csv')],
      ['explanation.csv', headerOnly('explanation.csv')],
    ]);
    const out = path.join(scratch, 'order');
    await rolledBack(loader, async (tx) => {
      await loadSeed(tx, { ...committed, files }, UNCHECKED);
      await exportSeed(tx, root, out);
    });
    const [exportedHeader, ...exported] = parseCsv(readFileSync(path.join(out, SEED_DIR, 'company.csv'), 'utf8'));
    const at = exportedHeader?.indexOf('orgnr') ?? -1;
    const orgnrs = exported.map((row) => row[at] ?? '');
    expect(orgnrs.length).toBe(rows.length);
    expect(orgnrs).toEqual([...orgnrs].sort(compareBytes));
  });
});

// Story 2.5: the licence gate in seed:export. Two synthetic companies with a
// fingerprint each, written as the migration role in a transaction that is
// rolled back: one on the allow-list the export uses, one not. Absent and
// closed export the allow-listed one only; open exports both. The
// allow-listed one is always kept. No stored company's fingerprint is read.
describe('the licence gate', () => {
  const LISTED = '000000017';
  const UNLISTED = '000000025';
  const fingerprintTable = SEED_TABLES.find((table) => table.name === 'fingerprint');

  async function withTwoFingerprints(tx: Tx): Promise<void> {
    for (const orgnr of [LISTED, UNLISTED]) {
      await tx`insert into register.company (orgnr, read_at) values (${orgnr}, now())`;
      // A fingerprint references its company, not its document column
      // (spec change log, review pass 1): none is stored here.
      await tx`
        insert into register.fingerprint (orgnr, filing_year, cost_of_goods_lo, cost_of_goods_hi, personnel_cost_lo,
               personnel_cost_hi, asset_intensity_lo, asset_intensity_hi, inventory, capitalised_intangibles, input_digest, dataset)
        values (${orgnr}, 2025, 'low', 'low', 'high', 'high', 'low', 'low', false, false, ${'0'.repeat(64)}, 'full')`;
    }
  }

  async function exportedOrgnrs(gateContent: string | null): Promise<{ orgnrs: string[]; notices: string[] }> {
    if (fingerprintTable === undefined) throw new Error('fingerprint is not a seed table');
    const file = path.join(scratch, `licence-gate-${String(gateContent?.length ?? 'absent')}.json`);
    rmSync(file, { force: true });
    if (gateContent !== null) writeFileSync(file, gateContent);
    const notices: string[] = [];
    const gate = readLicenceGate(file, (line) => notices.push(line));
    let orgnrs: string[] = [];
    await rolledBack(admin, async (tx) => {
      await withTwoFingerprints(tx);
      const [header, ...rows] = parseCsv((await copyTable(tx, fingerprintTable, gate, [LISTED], [])).toString('utf8'));
      const at = header?.indexOf('orgnr') ?? -1;
      orgnrs = rows.map((row) => row[at] ?? '').filter((orgnr) => orgnr === LISTED || orgnr === UNLISTED);
    });
    return { orgnrs, notices };
  }

  it('absent: exports the allow-listed fingerprints only, and says the gate is closed', async () => {
    const { orgnrs, notices } = await exportedOrgnrs(null);
    expect(orgnrs).toEqual([LISTED]);
    expect(notices.join('\n')).toMatch(/is absent; the licence gate is closed/);
  });

  it('closed: exports the allow-listed fingerprints only', async () => {
    const { orgnrs } = await exportedOrgnrs(JSON.stringify({ open: false, assessment: 'pending', date: '2026-11-01' }));
    expect(orgnrs).toEqual([LISTED]);
  });

  it('open: exports every fingerprint, the allow-listed one included', async () => {
    const { orgnrs } = await exportedOrgnrs(JSON.stringify({ open: true, assessment: 'assessed', date: '2026-11-01' }));
    expect(orgnrs).toEqual([LISTED, UNLISTED]);
  });

  // Review pass 1 (triage 2): an open gate exports what it opens for. A
  // whole export, with a fingerprint of a company outside the allow-list
  // and no document column behind it, writes the fingerprint and no
  // document figure. Document rows outside the allow-list (a local
  // acceptance run's) are removed inside the rolled-back transaction, as
  // the export would refuse them anyway.
  it('open: a whole export writes an unlisted fingerprint without its document column', async () => {
    const gateFile = path.join(scratch, 'licence-gate-open-export.json');
    writeFileSync(gateFile, JSON.stringify({ open: true, assessment: 'assessed', date: '2026-11-01' }));
    const out = path.join(scratch, 'open-gate-export');
    const listed = JSON.parse(readFileSync(path.join(root, ALLOW_LIST_FILE), 'utf8')) as { orgnr: string }[];
    const allowListed = [...listed.map((e) => e.orgnr), ...drawn.map((d) => d.orgnr)];
    // Story 5.4: a labelled-set company's documents outside the reference
    // draw are refused too, so a local restore's are removed the same way.
    const reference = new Set(drawn.map((d) => d.orgnr));
    const labelled = parseLabelledSet(JSON.parse(readFileSync(path.join(root, LABELLED_SET_FILE), 'utf8'))).filter(
      (orgnr) => !reference.has(orgnr),
    );
    await rolledBack(admin, async (tx) => {
      await tx`delete from register.document where not (orgnr = any(${allowListed}::text[])) or orgnr = any(${labelled}::text[])`;
      await tx`insert into register.company (orgnr, read_at) values (${UNLISTED}, now())`;
      await tx`
        insert into register.fingerprint (orgnr, filing_year, cost_of_goods_lo, cost_of_goods_hi, personnel_cost_lo,
               personnel_cost_hi, asset_intensity_lo, asset_intensity_hi, inventory, capitalised_intangibles, input_digest, dataset)
        values (${UNLISTED}, 2025, 'low', 'low', 'high', 'high', 'low', 'low', false, false, ${'0'.repeat(64)}, 'full')`;
      await exportSeed(tx, root, out, () => {}, gateFile);
    });
    const orgnrsIn = (file: string): string[] => {
      const [header, ...rows] = parseCsv(readFileSync(path.join(out, SEED_DIR, file), 'utf8'));
      const at = header?.indexOf('orgnr') ?? -1;
      return rows.map((row) => row[at] ?? '');
    };
    expect(orgnrsIn('fingerprint.csv')).toContain(UNLISTED);
    expect(orgnrsIn('document_column.csv')).not.toContain(UNLISTED);
    expect(orgnrsIn('document.csv')).not.toContain(UNLISTED);
  });

  // Story 5.4, decision 2: a labelled-set company's fingerprint is never
  // exported, though it is listed, with the gate closed or open.
  it('never exports a fingerprint of a labelled-set company', async () => {
    if (fingerprintTable === undefined) throw new Error('fingerprint is not a seed table');
    for (const gate of [{ open: false }, { open: true }]) {
      await rolledBack(admin, async (tx) => {
        await withTwoFingerprints(tx);
        const [header, ...rows] = parseCsv(
          (await copyTable(tx, fingerprintTable, gate, [LISTED, UNLISTED], [LISTED])).toString('utf8'),
        );
        const at = header?.indexOf('orgnr') ?? -1;
        const orgnrs = rows.map((row) => row[at] ?? '').filter((orgnr) => orgnr === LISTED || orgnr === UNLISTED);
        expect(orgnrs, JSON.stringify(gate)).toEqual([UNLISTED]);
      });
    }
  });

  it('filters no other table', async () => {
    const company = SEED_TABLES.find((table) => table.name === 'company');
    if (company === undefined) throw new Error('company is not a seed table');
    await rolledBack(admin, async (tx) => {
      await withTwoFingerprints(tx);
      const text = (await copyTable(tx, company, { open: false }, [LISTED], [])).toString('utf8');
      expect(text).toContain(`\n${UNLISTED},`);
    });
  });
});

// Story 5.5b, decision 5: since its seed commit the committed seed holds the
// full run's rows (run.step2 id 901), explained and failed, and no sample
// row; `pnpm seed` checks each explained row with the figure test and the
// phrase test and withholds none of them.
describe('the explanation export', () => {
  const explanationTable = SEED_TABLES.find((table) => table.name === 'explanation');
  const committed = () => {
    const [header = [], ...rows] = parseCsv(readFileSync(path.join(root, SEED_DIR, 'explanation.csv'), 'utf8'));
    return { header, rows };
  };

  // Run 901's full run (run.step2 id 901): 4 541 explained and 32 failed, one row per company sent, the labelled set's
  // 845 among them (decision 4). Counts only: the test names no orgnr.
  it('the committed seed holds every full-run row and no sample row', () => {
    const { header, rows } = committed();
    const sampleAt = header.indexOf('sample');
    const statusAt = header.indexOf('status');
    const orgnrAt = header.indexOf('orgnr');
    expect([sampleAt, statusAt, orgnrAt].every((at) => at >= 0)).toBe(true);
    expect(rows.filter((row) => row[sampleAt] !== 'f')).toEqual([]);
    expect(rows.filter((row) => row[statusAt] === 'explained')).toHaveLength(4541);
    expect(rows.filter((row) => row[statusAt] === 'failed')).toHaveLength(32);
    expect(rows).toHaveLength(4573);
    expect(new Set(rows.map((row) => row[orgnrAt])).size).toBe(4573);
    const labelled = (JSON.parse(readFileSync(path.join(root, 'analysis/labelled-set/document-run.json'), 'utf8')) as { orgnr: string }[]).map(
      (entry) => entry.orgnr,
    );
    expect(labelled).toHaveLength(845);
    const seeded = new Set(rows.map((row) => row[orgnrAt]));
    expect(labelled.filter((orgnr) => !seeded.has(orgnr))).toHaveLength(0);
  });

  // The database as `pnpm seed` left it: every committed row is stored, so none was withheld (a withheld row is
  // missing here, and the export would then write one row fewer).
  it('every committed explanation loads with no row withheld', async () => {
    const { header, rows } = committed();
    const at = (name: string) => header.indexOf(name);
    expect(['orgnr', 'status', 'analysis_digest'].every((name) => at(name) >= 0)).toBe(true);
    expect(rows).not.toHaveLength(0);
    const key = (orgnr: string, status: string, digest: string) => `${orgnr}|${status}|${digest}`;
    const committedKeys = rows.map((row) => key(row[at('orgnr')] ?? '', row[at('status')] ?? '', row[at('analysis_digest')] ?? '')).sort();
    const stored = await admin<{ orgnr: string; status: string; analysis_digest: string }[]>`
      select orgnr, status, analysis_digest from register.explanation where not sample`;
    expect(stored.map((row) => key(row.orgnr, row.status, row.analysis_digest)).sort()).toEqual(committedKeys);
  });

  // Story 5.5b, decision 5: the export writes every full-run row, explained and failed, and never a sample row.
  it('the export writes every full-run row and no sample row', async () => {
    if (explanationTable === undefined) throw new Error('explanation is not a seed table');
    expect(EXPLANATIONS_IN_SEED).toBe(true);
    let exported: string[][] = [];
    await rolledBack(admin, async (tx) => {
      const rows = [
        { orgnr: '000000033', status: 'explained', sample: false },
        { orgnr: '000000041', status: 'failed', sample: false },
        { orgnr: '000000025', status: 'explained', sample: true },
        { orgnr: '000000041', status: 'failed', sample: true },
      ] as const;
      for (const orgnr of new Set(rows.map((row) => row.orgnr))) {
        await tx`insert into register.company (orgnr, read_at) values (${orgnr}, now())`;
      }
      for (const row of rows) {
        const explained = row.status === 'explained';
        await tx`
          insert into register.explanation (orgnr, status, template, slot_ids, filing_year, analysis_digest, prompt_hash,
                 model_id, dataset, sample, batch_id, generated_at)
          values (${row.orgnr}, ${row.status}, ${explained ? 'Marginen er {{driftsmargin.egen}}.' : null},
                  ${explained ? ['driftsmargin.egen'] : null}, 2025, ${'0'.repeat(64)}, ${'0'.repeat(64)}, 'claude-haiku-5-5', 'demo',
                  ${row.sample}, 'msgbatch_test', now())`;
      }
      const ours = new Set<string>(rows.map((row) => row.orgnr));
      const [, ...all] = parseCsv((await copyTable(tx, explanationTable, { open: true }, [], [])).toString('utf8'));
      // A local database may hold other rows; only these four are this test's.
      exported = all.filter((fields) => ours.has(fields[0] ?? ''));
      // With `explanations` false the export writes `WHERE false`, the committed file's form before Story 5.5b.
      const [, ...none] = parseCsv((await copyTable(tx, explanationTable, { open: true }, [], [], false)).toString('utf8'));
      expect(none).toEqual([]);
    });
    expect(exported.map((fields) => [fields[0], fields[1], fields[9]])).toEqual([
      ['000000033', 'explained', 'f'],
      ['000000041', 'failed', 'f'],
    ]);
  });
});

describe('the register table set', () => {
  it('is exactly the seed tables and the loader tables', async () => {
    expect(await registerTables(admin)).toEqual([...ALL_TABLES].sort(compareBytes));
    await expect(assertTableSet(admin)).resolves.toBeUndefined();
  });

  it('refuses to load when a table is added to register without a seed decision', async () => {
    await rolledBack(admin, async (tx) => {
      await tx.unsafe('create table register.seed_test_unknown_table (id int primary key)');
      await expect(assertTableSet(tx)).rejects.toThrow(/seed_test_unknown_table/);
    });
  });
});
