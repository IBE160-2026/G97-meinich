// The seed format and the loader's checks before it connects (Story 1.3b;
// technical note AD-16). No database: test/db/seed.test.ts covers the load.
// The coverage.json fixtures live in test/fixtures/seed/declarations/,
// because coverage/ is gitignored repository-wide.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  COVERAGE_FILE,
  LOADER_TABLES,
  MANIFEST_FILE,
  SEED_TABLES,
  SEED_VERSION,
  type SeedPaths,
  SeedRefusal,
  checkMeasured,
  defaultSeedPaths,
  exportPaths,
  fingerprintWhere,
  LABELLED_SET_FILE,
  labelledDocumentOrgnrCount,
  parseLabelledSet,
  refuseLabelledDocuments,
  LICENCE_GATE_FILE,
  readLicenceGate,
  latestMigrationId,
  orderByClause,
  REFERENCE_REASON,
  parseAllowList,
  parseAllowListEntries,
  parseCsv,
  parseCsvCells,
  parseDrawn,
  prepareSeed,
  readCoverage,
  refuseUnlistedDocumentFigures,
  refuseUnstoredDrawn,
  sha256,
  splitStoredAllowList,
  stableJson,
  unlistedDocumentFigures,
  unlistedDocuments,
  validateCoverage,
  withReferenceOrgnrs,
} from '../scripts/seed-format.ts';

const root = path.resolve(import.meta.dirname, '..');
const fixtures = path.join(root, 'test/fixtures/seed');

// A small, valid seed in a scratch directory: three tiny CSV files, a
// manifest naming the repository's latest migration, and a coverage file.
let scratch: string;
let paths: SeedPaths;

function writeManifest(change: (manifest: Record<string, unknown>) => void = () => {}): void {
  const files: Record<string, string> = {};
  for (const table of SEED_TABLES) {
    files[`${table.name}.csv`] = sha256(readFileSync(path.join(paths.seedDir, `${table.name}.csv`)));
  }
  const manifest: Record<string, unknown> = {
    dataset: 'demo',
    document_figure_orgnrs: [],
    fetched_codes: ['62.100'],
    files,
    format_version: SEED_VERSION,
    migration_id: latestMigrationId(root),
    read_at: { max: '2026-10-11 13:36:34.74071+00', min: '2026-10-11 10:09:07.22884+00' },
  };
  change(manifest);
  writeFileSync(path.join(paths.seedDir, MANIFEST_FILE), stableJson(manifest));
}

function writeCoverage(json: unknown): void {
  writeFileSync(paths.coverageFile, JSON.stringify(json));
}

beforeEach(() => {
  scratch = mkdtempSync(path.join(tmpdir(), 'peerless-seed-'));
  paths = { root, seedDir: path.join(scratch, 'demo'), coverageFile: path.join(scratch, 'coverage.json') };
  for (const table of SEED_TABLES) {
    mkdirSync(paths.seedDir, { recursive: true });
    writeFileSync(path.join(paths.seedDir, `${table.name}.csv`), `${table.name}\nrow\n`);
  }
  writeManifest();
  writeCoverage([{ code: '62.100', measured: false }]);
});

afterEach(() => {
  rmSync(scratch, { recursive: true, force: true });
});

function refusal(fn: () => unknown): string {
  let caught: unknown = null;
  try {
    fn();
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(SeedRefusal);
  return (caught as Error).message;
}

describe('the seed tables', () => {
  it('lists the step-1 tables in foreign-key order and the loader tables apart', () => {
    expect(SEED_TABLES.map((t) => t.name)).toEqual([
      'company',
      'filing',
      'key_figures',
      'document',
      'document_column',
      'fingerprint',
      'classification',
      'explanation',
    ]);
    expect(LOADER_TABLES).toEqual(['dataset', 'covered_industry']);
  });

  it('orders every text/char sort column with COLLATE "C" and no other column', () => {
    for (const table of SEED_TABLES) {
      const clause = orderByClause(table);
      for (const column of table.primaryKey) {
        const collated = clause.includes(`"${column.name}" COLLATE "C"`);
        expect(collated, `${table.name}.${column.name}`).toBe(column.text);
      }
    }
    expect(orderByClause(SEED_TABLES[1]!)).toBe(
      'ORDER BY "orgnr" COLLATE "C", "regnskapstype" COLLATE "C", "periode_fra", "periode_til"',
    );
  });

  it('marks orgnr (char) and regnskapstype (text) as text columns', () => {
    const filing = SEED_TABLES.find((t) => t.name === 'filing');
    expect(filing?.primaryKey.filter((c) => c.text).map((c) => c.name)).toEqual(['orgnr', 'regnskapstype']);
  });

  it('keys the document tables on orgnr and filing year, and the columns also on role', () => {
    const key = (name: string) => SEED_TABLES.find((t) => t.name === name)?.primaryKey;
    expect(key('document')).toEqual([
      { name: 'orgnr', text: true },
      { name: 'filing_year', text: false },
    ]);
    expect(key('document_column')).toEqual([
      { name: 'orgnr', text: true },
      { name: 'filing_year', text: false },
      { name: 'role', text: true },
    ]);
    expect(key('fingerprint')).toEqual([
      { name: 'orgnr', text: true },
      { name: 'filing_year', text: false },
    ]);
  });
});

describe('the export', () => {
  it('never writes seed/coverage.json', () => {
    expect(exportPaths()).not.toContain(COVERAGE_FILE);
    expect(exportPaths().some((p) => p.endsWith('coverage.json'))).toBe(false);
    expect(exportPaths()).toEqual([
      'seed/demo/company.csv',
      'seed/demo/filing.csv',
      'seed/demo/key_figures.csv',
      'seed/demo/document.csv',
      'seed/demo/document_column.csv',
      'seed/demo/fingerprint.csv',
      'seed/demo/classification.csv',
      'seed/demo/explanation.csv',
      'seed/demo/manifest.json',
      'seed/allow-list.json',
    ]);
  });

  it('writes JSON with sorted keys, 2-space indent and a final LF', () => {
    expect(stableJson({ b: 1, a: { d: [2], c: 'x' } })).toBe('{\n  "a": {\n    "c": "x",\n    "d": [\n      2\n    ]\n  },\n  "b": 1\n}\n');
  });

  it('takes the migration id from the latest file in supabase/migrations', () => {
    expect(latestMigrationId(root)).toMatch(/^\d{14}_[a-z0-9_]+$/);
  });
});

describe('the manifest and files', () => {
  it('accepts the valid seed', () => {
    const plan = prepareSeed(paths);
    expect(plan.coverage).toEqual([{ code: '62.100', measured: false }]);
    expect([...plan.files.keys()]).toEqual([
      'company.csv',
      'filing.csv',
      'key_figures.csv',
      'document.csv',
      'document_column.csv',
      'fingerprint.csv',
      'classification.csv',
      'explanation.csv',
    ]);
  });

  it('refuses a format_version other than 1, naming the field', () => {
    writeManifest((m) => {
      m.format_version = 2;
    });
    expect(refusal(() => prepareSeed(paths))).toMatch(/manifest\.json: field format_version is 2/);
  });

  it('refuses a migration_id other than the latest migration, naming the field', () => {
    writeManifest((m) => {
      m.migration_id = '20261011120000_register_step1_tables';
    });
    expect(refusal(() => prepareSeed(paths))).toMatch(/manifest\.json: field migration_id/);
  });

  it('refuses an unknown or missing manifest field', () => {
    writeManifest((m) => {
      m.extra = true;
    });
    expect(refusal(() => prepareSeed(paths))).toMatch(/unknown field "extra"/);
    writeManifest((m) => {
      delete m.read_at;
    });
    expect(refusal(() => prepareSeed(paths))).toMatch(/field read_at is missing/);
  });

  it('refuses an extra file in the seed directory, naming the file', () => {
    writeFileSync(path.join(paths.seedDir, 'extra.csv'), 'x\n');
    expect(refusal(() => prepareSeed(paths))).toBe('extra.csv: not listed in manifest.json');
  });

  it('refuses a file with one byte changed, naming the file', () => {
    const file = path.join(paths.seedDir, 'filing.csv');
    const bytes = readFileSync(file);
    bytes[0] = bytes[0]! ^ 1;
    writeFileSync(file, bytes);
    expect(refusal(() => prepareSeed(paths))).toBe('filing.csv: checksum does not match manifest.json');
  });

  it('refuses a missing listed file', () => {
    rmSync(path.join(paths.seedDir, 'key_figures.csv'));
    expect(refusal(() => prepareSeed(paths))).toBe('key_figures.csv: listed in manifest.json but missing');
  });
});

describe('seed/coverage.json shape', () => {
  const cases: [string, unknown, RegExp][] = [
    ['not an array', { code: '62.100', measured: false }, /must be an array/],
    ['an unknown key', [{ code: '62.100', measured: false, note: 'x' }], /entry 0: unknown key "note"/],
    ['a non-boolean measured', [{ code: '62.100', measured: 'false' }], /entry 62\.100: measured must be true or false/],
    [
      'report present while measured is false',
      [{ code: '62.100', measured: false, report: 'analysis/output/x.md' }],
      /entry 62\.100: report and sha256 are allowed only when measured is true/,
    ],
    ['a code not NN.NNN', [{ code: '62100', measured: false }], /entry 0: code must be a string NN\.NNN/],
    ['an SN2007-style short code', [{ code: '62.01', measured: false }], /entry 0: code must be/],
    [
      'a duplicate code',
      [
        { code: '62.100', measured: false },
        { code: '62.100', measured: false },
      ],
      /entry 62\.100: code is declared twice/,
    ],
  ];

  for (const [name, json, message] of cases) {
    it(`refuses ${name}, naming the entry`, () => {
      expect(refusal(() => validateCoverage(json))).toMatch(message);
      writeCoverage(json);
      expect(refusal(() => prepareSeed(paths))).toMatch(message);
    });
  }

  it('accepts the committed seed/coverage.json', () => {
    const entries = readCoverage(path.join(root, COVERAGE_FILE));
    expect(entries.length).toBeGreaterThan(0);
    expect(() => checkMeasured(root, entries)).not.toThrow();
  });
});

describe('declared against fetched codes', () => {
  it('refuses a declared code that is not among the fetched codes, naming the code', () => {
    cpSync(path.join(fixtures, 'declarations/declared-not-fetched.json'), paths.coverageFile);
    expect(refusal(() => prepareSeed(paths))).toBe(
      "seed/coverage.json entry 62.010: declared but not among the manifest's fetched_codes",
    );
  });
});

describe('measured: true', () => {
  const withFixtureReports = (fixture: string): SeedPaths => ({
    ...paths,
    coverageFile: path.join(fixtures, 'declarations', fixture),
    reportRoot: fixtures,
  });

  const check = (fixture: string) => () =>
    checkMeasured(fixtures, readCoverage(path.join(fixtures, 'declarations', fixture)));

  it('refuses an entry with no report or sha256', () => {
    expect(refusal(check('measured-no-report.json'))).toBe(
      'seed/coverage.json entry 62.100: measured is true but report or sha256 is missing',
    );
  });

  it('refuses a report that does not exist', () => {
    expect(refusal(check('measured-missing-file.json'))).toBe(
      'seed/coverage.json entry 62.100: report analysis/output/missing.md does not exist',
    );
  });

  it('refuses a checksum mismatch', () => {
    expect(refusal(check('measured-bad-checksum.json'))).toBe(
      'seed/coverage.json entry 62.100: report analysis/output/x.md does not match its sha256',
    );
  });

  it('accepts a report that exists with a matching sha256', () => {
    expect(check('measured-ok.json')).not.toThrow();
  });

  it('refuses a report path outside analysis/output', () => {
    const entry = { code: '62.100', measured: true, report: 'analysis/output/../x.md', sha256: '0'.repeat(64) };
    expect(refusal(() => checkMeasured(fixtures, [entry]))).toMatch(/report must be a plain path under analysis\/output/);
    const backslash = { ...entry, report: 'analysis/output/..\\..\\x.md' };
    expect(refusal(() => checkMeasured(fixtures, [backslash]))).toMatch(/report must be a plain path under analysis\/output/);
    const outside = { ...entry, report: 'seed/coverage.json' };
    expect(refusal(() => checkMeasured(fixtures, [outside]))).toMatch(/report must be a plain path/);
  });

  it('runs inside prepareSeed, after the manifest checks', () => {
    for (const fixture of ['measured-no-report.json', 'measured-missing-file.json', 'measured-bad-checksum.json']) {
      expect(refusal(() => prepareSeed(withFixtureReports(fixture))), fixture).toMatch(/^seed\/coverage\.json entry 62\.100: /);
    }
    expect(prepareSeed(withFixtureReports('measured-ok.json')).coverage[0]?.report).toBe('analysis/output/x.md');
  });
});

describe('the allow-list check', () => {
  it('parses CSV the way COPY writes it, quotes and all', () => {
    expect(parseCsv('a,b\n1,"x,""y"""\n,\n')).toEqual([['a', 'b'], ['1', 'x,"y"'], ['', '']]);
  });

  // Story 5.5b, decision 5: COPY writes NULL as an empty field and an empty text as "", and only the quotes tell them apart.
  it('keeps whether each field was quoted: "" is an empty text, an empty field NULL', () => {
    expect(parseCsvCells('a,"",b\n,"x",""')).toEqual([
      [
        { value: 'a', quoted: false },
        { value: '', quoted: true },
        { value: 'b', quoted: false },
      ],
      [
        { value: '', quoted: false },
        { value: 'x', quoted: true },
        { value: '', quoted: true },
      ],
    ]);
    expect(parseCsv('a,"",b\n,"x",""')).toEqual([
      ['a', '', 'b'],
      ['', 'x', ''],
    ]);
  });

  // A document figure is a row of register.document_column (Story 2.1b).
  const withFigure = (): Map<string, string> =>
    new Map([['document_column.csv', readFileSync(path.join(fixtures, 'document-column-with-figure.csv'), 'utf8')]]);

  it('fails a document column for an orgnr not on the list', () => {
    expect(unlistedDocumentFigures(withFigure(), [])).toEqual(['979607008']);
    expect(unlistedDocumentFigures(withFigure(), ['979607008'])).toEqual([]);
    expect(unlistedDocumentFigures(new Map([['document_column.csv', 'orgnr,role\n']]), [])).toEqual([]);
  });

  // Story 5.4 review: document.csv too, so a document stored without columns cannot slip through.
  const withDocument = (orgnr: string): Map<string, string> =>
    new Map([...withFigure(), ['document.csv', `orgnr,filing_year
${orgnr},2025
`]]);

  it('refuses document figures not on the allow-list', () => {
    expect(refusal(() => refuseUnlistedDocumentFigures(withDocument('979607008'), ['919951834']))).toBe(
      'document_column.csv: document figures for orgnrs not on seed/allow-list.json: 979607008',
    );
    expect(() => refuseUnlistedDocumentFigures(withDocument('979607008'), ['979607008'])).not.toThrow();
    expect(refusal(() => refuseUnlistedDocumentFigures(new Map(), []))).toBe('document_column.csv: missing');
  });

  it('refuses a document row without columns for an orgnr not on the allow-list', () => {
    expect(unlistedDocuments(withDocument('919951834'), ['979607008'])).toEqual(['919951834']);
    expect(refusal(() => refuseUnlistedDocumentFigures(withDocument('919951834'), ['979607008']))).toBe(
      'document.csv: documents for orgnrs not on seed/allow-list.json: 919951834',
    );
    expect(refusal(() => refuseUnlistedDocumentFigures(withFigure(), ['979607008']))).toBe('document.csv: missing');
  });

  it('reads the allow-list as {orgnr, reason} entries', () => {
    expect(parseAllowList([{ orgnr: '919951834', reason: 'OCR-referansesett' }])).toEqual(['919951834']);
    expect(refusal(() => parseAllowList([{ orgnr: '919951834' }]))).toMatch(/must be \{orgnr, reason\}/);
    expect(refusal(() => parseAllowList({}))).toMatch(/must be an array/);
    expect(parseAllowListEntries([{ orgnr: '919951834', reason: 'x' }])).toEqual([{ orgnr: '919951834', reason: 'x' }]);
  });
});

describe('the OCR reference orgnrs on the allow-list (Story 2.3)', () => {
  // 20 distinct orgnrs, one filing each, as the committed draw holds.
  const drawn = Array.from({ length: 20 }, (_, i) => ({ orgnr: String(900000000 + (19 - i) * 1001), year: 2021 + (i % 5) }));

  it('adds the reference orgnrs', () => {
    const existing = [
      { orgnr: '979607008', reason: 'Demoselskap A' },
      { orgnr: String(900000000 + 3 * 1001), reason: REFERENCE_REASON },
    ];
    const merged = withReferenceOrgnrs(existing, drawn);
    // Existing entries kept first, unchanged, even one that is also drawn.
    expect(merged.slice(0, 2)).toEqual(existing);
    const added = merged.slice(2);
    expect(added).toHaveLength(19);
    expect(added.every((entry) => entry.reason === REFERENCE_REASON)).toBe(true);
    expect(added.map((entry) => entry.orgnr)).toEqual(
      drawn.map((d) => d.orgnr).filter((orgnr) => orgnr !== existing[1]?.orgnr).sort(),
    );
    // Each drawn orgnr once, however often it is drawn, and a second merge
    // adds nothing: the export is stable.
    expect(new Set(merged.map((entry) => entry.orgnr)).size).toBe(merged.length);
    expect(withReferenceOrgnrs(merged, [...drawn, { orgnr: drawn[0]?.orgnr ?? '', year: 2020 }])).toEqual(merged);
    expect(REFERENCE_REASON).toBe('OCR-referansesett');
    expect(withReferenceOrgnrs([], [])).toEqual([]);
  });

  it('refuses a drawn orgnr listed with another reason', () => {
    const orgnr = String(900000000 + 3 * 1001);
    expect(refusal(() => withReferenceOrgnrs([{ orgnr, reason: 'Demoselskap B' }], drawn))).toBe(
      `seed/allow-list.json: ${orgnr} is in analysis/ocr-reference/drawn.json but listed with reason "Demoselskap B", not "OCR-referansesett"`,
    );
  });

  // Story 2.4: a company deleted after 410 Gone leaves the allow-list; a
  // drawn one stops the export (D6).
  it('drops allow-list entries that are not stored companies, keeping the order of the rest', () => {
    const entries = [
      { orgnr: '979607008', reason: 'Demoselskap A' },
      { orgnr: '919951834', reason: 'Testoppføring' },
      { orgnr: '923609016', reason: 'Demoselskap B' },
    ];
    expect(splitStoredAllowList(entries, new Set(['923609016', '979607008']))).toEqual({
      kept: [entries[0], entries[2]],
      dropped: [entries[1]],
    });
    expect(splitStoredAllowList(entries, new Set())).toEqual({ kept: [], dropped: entries });
  });

  it('refuses a drawn orgnr that is not a stored company, naming each once', () => {
    const stored = new Set(drawn.map((d) => d.orgnr));
    expect(() => refuseUnstoredDrawn(drawn, stored)).not.toThrow();
    const [first, second] = drawn;
    stored.delete(first?.orgnr ?? '');
    stored.delete(second?.orgnr ?? '');
    const missing = [first?.orgnr ?? '', second?.orgnr ?? ''].sort();
    expect(refusal(() => refuseUnstoredDrawn([...drawn, { orgnr: first?.orgnr ?? '', year: 2020 }], stored))).toBe(
      `analysis/ocr-reference/drawn.json: drawn orgnrs that are not stored companies (withdrawn?): ${missing.join(', ')}; stop and decide how the OCR reference set changes (Story 2.4, D6)`,
    );
  });

  it('reads the draw and refuses a malformed cell', () => {
    expect(parseDrawn({ seed: 1, cells: [{ year: 2021, band: 'A', orgnr: '921716257', skipped_no_document: [] }] })).toEqual([
      { orgnr: '921716257', year: 2021 },
    ]);
    expect(refusal(() => parseDrawn({ cells: [{ year: 2021, orgnr: '92171625' }] }))).toMatch(/cell 0: must have/);
    expect(refusal(() => parseDrawn({ cells: [{ year: '2021', orgnr: '921716257' }] }))).toMatch(/cell 0: must have/);
    expect(refusal(() => parseDrawn([]))).toMatch(/must be an object with a cells array/);
    expect(
      refusal(() =>
        parseDrawn({
          cells: [
            { year: 2021, orgnr: '921716257' },
            { year: 2021, orgnr: '921716257' },
          ],
        }),
      ),
    ).toMatch(/921716257\/2021 is drawn twice/);
  });
});

describe('the committed seed', () => {
  it('is byte-exact in git: seed, reports and fixtures have the text attribute unset', () => {
    const files = [
      'seed/demo/company.csv',
      'seed/demo/manifest.json',
      'analysis/output/industry-screening.md',
      'test/fixtures/seed/analysis/output/x.md',
    ];
    const out = execFileSync('git', ['check-attr', 'text', '--', ...files], { cwd: root, encoding: 'utf8' });
    const lines = out.trim().split(/\r?\n/);
    expect(lines).toEqual(files.map((file) => `${file}: text: unset`));
  });

  it('holds demo company C with its 3 filings, and otherwise only companies in declared industries', () => {
    const config = readFileSync(path.join(root, 'ingest/config.toml'), 'utf8');
    const demo = /\[demo_company_c\][^[]*?orgnr\s*=\s*"(\d{9})"/.exec(config)?.[1];
    expect(demo).toBe('967534579');
    const declared = readCoverage(path.join(root, COVERAGE_FILE)).map((e) => e.code);

    const [companyHeader, ...companies] = parseCsv(readFileSync(path.join(root, 'seed/demo/company.csv'), 'utf8'));
    const orgnrAt = companyHeader?.indexOf('orgnr') ?? -1;
    const codeAt = companyHeader?.indexOf('naeringskode1') ?? -1;
    expect(companies.filter((row) => row[orgnrAt] === demo)).toHaveLength(1);
    const outside = companies.filter((row) => row[orgnrAt] !== demo && !declared.includes(row[codeAt] ?? ''));
    expect(outside).toEqual([]);

    const [filingHeader, ...filings] = parseCsv(readFileSync(path.join(root, 'seed/demo/filing.csv'), 'utf8'));
    const filingOrgnrAt = filingHeader?.indexOf('orgnr') ?? -1;
    expect(filings.filter((row) => row[filingOrgnrAt] === demo)).toHaveLength(3);
  });

  it('passes every check against the repository', () => {
    const plan = prepareSeed(defaultSeedPaths(root));
    expect(plan.manifest.dataset).toBe('demo');
    expect(plan.manifest.migration_id).toBe(latestMigrationId(root));
  });
});

// Story 2.5: the licence gate. Absent, unreadable or misshapen is closed and
// says so; only a well-formed file with open: true opens it.
describe('the licence gate', () => {
  function gateWith(content: string | null): { open: boolean; notices: string[] } {
    const file = path.join(scratch, 'licence-gate.json');
    if (content === null) rmSync(file, { force: true });
    else writeFileSync(file, content);
    const notices: string[] = [];
    const gate = readLicenceGate(file, (line) => notices.push(line));
    return { open: gate.open, notices };
  }

  it('is closed when the file is absent, and says so', () => {
    const { open, notices } = gateWith(null);
    expect(open).toBe(false);
    expect(notices).toEqual([
      `seed:export: ${LICENCE_GATE_FILE} is absent; the licence gate is closed: fingerprints of allow-listed companies only`,
    ]);
  });

  it.each([
    ['not JSON', '{open: true'],
    ['an array', '[]'],
    ['open as a string', JSON.stringify({ open: 'true', assessment: 'x', date: '2026-11-01' })],
    ['a missing date', JSON.stringify({ open: true, assessment: 'x' })],
    ['an extra key', JSON.stringify({ open: true, assessment: 'x', date: '2026-11-01', by: 'x' })],
    ['a date that is not a date', JSON.stringify({ open: true, assessment: 'x', date: 'soon' })],
  ])('is closed when the file is unreadable (%s), and says so', (_label, content) => {
    const { open, notices } = gateWith(content);
    expect(open).toBe(false);
    expect(notices).toHaveLength(1);
    expect(notices[0]).toMatch(/the licence gate is closed$/);
  });

  it('is closed when the file records it closed, and open only when it records it open', () => {
    expect(gateWith(JSON.stringify({ open: false, assessment: 'pending', date: '2026-11-01' }))).toEqual({
      open: false,
      notices: [],
    });
    expect(gateWith(JSON.stringify({ open: true, assessment: 'NLOD 2.0 permits it', date: '2026-11-01' }))).toEqual({
      open: true,
      notices: [],
    });
  });

  it('filters fingerprints to the allow-list unless open', () => {
    expect(fingerprintWhere({ open: true }, ['912197905'], [])).toBe('');
    expect(fingerprintWhere({ open: false }, ['912197905', '885583822'], [])).toBe(
      `WHERE "orgnr" IN ('885583822', '912197905')`,
    );
    expect(fingerprintWhere({ open: false }, [], [])).toBe('WHERE false');
  });

  // Story 5.4, decision 2: a labelled-set company's fingerprint is never
  // exported, listed or not, gate open or closed.
  it('leaves out every labelled-set company, gate open or closed', () => {
    expect(fingerprintWhere({ open: true }, ['912197905'], ['912197905', '100000001'])).toBe(
      `WHERE "orgnr" NOT IN ('100000001', '912197905')`,
    );
    expect(fingerprintWhere({ open: false }, ['912197905', '885583822'], ['912197905'])).toBe(
      `WHERE "orgnr" IN ('885583822', '912197905') AND "orgnr" NOT IN ('912197905')`,
    );
    expect(fingerprintWhere({ open: false }, [], ['912197905'])).toBe('WHERE false');
  });

  // Story 5.4, decision 4: the committed gate is closed, exactly {open, assessment, date}, and its
  // assessment is committed.
  it('the committed docs/licence-gate.json is closed, well-formed and names a committed assessment', () => {
    const notices: string[] = [];
    expect(readLicenceGate(path.join(root, LICENCE_GATE_FILE), (line) => notices.push(line))).toEqual({ open: false });
    expect(notices).toEqual([]);
    const gate = JSON.parse(readFileSync(path.join(root, LICENCE_GATE_FILE), 'utf8')) as { assessment: string };
    expect(gate).toEqual({ open: false, assessment: 'docs/licence-gate.md', date: '2026-11-25' });
    expect(readFileSync(path.join(root, gate.assessment), 'utf8')).toMatch(/the gate is closed/);
  });

  it('refuses an allow-list or labelled-set entry that is not an orgnr rather than inlining it', () => {
    expect(refusal(() => fingerprintWhere({ open: false }, ["1'); drop table x; --"], []))).toMatch(/is not an orgnr/);
    expect(refusal(() => fingerprintWhere({ open: true }, [], ["1'); drop table x; --"]))).toMatch(
      /labelled-set\/document-run\.json: .* is not an orgnr/,
    );
  });
});

// Story 5.4, decision 2: the labelled set's file, and the refusal of its
// document rows outside the OCR reference draw. Synthetic orgnrs.
describe('the labelled set in the export', () => {
  it('reads the orgnrs of [{orgnr, years}] and refuses another shape', () => {
    expect(parseLabelledSet([{ orgnr: '100000001', years: [2025] }, { orgnr: '100000002', years: [2025] }])).toEqual([
      '100000001',
      '100000002',
    ]);
    expect(refusal(() => parseLabelledSet({}))).toMatch(/must be an array/);
    expect(refusal(() => parseLabelledSet([]))).toBe('analysis/labelled-set/document-run.json: is empty');
    expect(refusal(() => parseLabelledSet(['100000001']))).toMatch(/entry 0: must be \{orgnr, years\}/);
    expect(refusal(() => parseLabelledSet([{ orgnr: '1', years: [] }]))).toMatch(/entry 0/);
  });

  it('reads the committed labelled set: 845 orgnrs', () => {
    const labelled = parseLabelledSet(JSON.parse(readFileSync(path.join(root, LABELLED_SET_FILE), 'utf8')));
    expect(new Set(labelled).size).toBe(845);
  });

  const docs = (document: string[], column: string[]): Map<string, string> =>
    new Map([
      ['document.csv', `orgnr,filing_year
${document.map((orgnr) => `${orgnr},2025
`).join('')}`],
      ['document_column.csv', `orgnr,filing_year,role
${column.map((orgnr) => `${orgnr},2025,current
`).join('')}`],
    ]);
  const drawn = [{ orgnr: '300000001', year: 2022 }];

  it('counts labelled-set orgnrs outside the draw with a document or a column row, each once', () => {
    const labelled = ['100000001', '100000002', '100000003', '300000001'];
    // 100000001 in both files, 100000002 only as a document, the reference
    // orgnr not counted, 100000009 not labelled.
    const files = docs(['100000001', '100000002', '300000001', '100000009'], ['100000001', '300000001']);
    expect(labelledDocumentOrgnrCount(files, labelled, drawn)).toBe(2);
    expect(labelledDocumentOrgnrCount(docs(['300000001'], ['300000001']), labelled, drawn)).toBe(0);
  });

  it('refuses with a count and no orgnr', () => {
    const message = refusal(() => refuseLabelledDocuments(docs([], ['100000001']), ['100000001'], drawn));
    expect(message).toMatch(/document rows of 1 labelled-set company outside/);
    expect(message).not.toContain('100000001');
    expect(() => refuseLabelledDocuments(docs(['300000001'], []), ['300000001'], drawn)).not.toThrow();
  });
});
