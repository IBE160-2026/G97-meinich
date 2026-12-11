// `pnpm seed:full` (Story 5.7; FR-73, decisions 5 and 7b) with fake steps:
// the order it runs the batch steps and the loader in, and what it refuses.
// No step here touches Docker, the register or a database.
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import type { IngestOutcome } from '../scripts/run-ingest.ts';
import { type SeedFullSteps, type Step1Record, seedFull, seedFullArgs, toleratedWithdrawal } from '../scripts/seed-full.ts';

const root = path.resolve(import.meta.dirname, '..');
const scratch = mkdtempSync(path.join(tmpdir(), 'peerless-seed-full-unit-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));
const LIST = path.join(scratch, 'one.json');
writeFileSync(LIST, JSON.stringify(['123456785']));

// A directory under .local/ for the output-directory refusals; .local/ may not exist on a fresh clone.
mkdirSync(path.join(root, '.local'), { recursive: true });
const localScratch = mkdtempSync(path.join(root, '.local', 'test-seed-full-unit-'));
afterAll(() => rmSync(localScratch, { recursive: true, force: true }));
const outArg = (dir: string): string => path.relative(root, dir);

/** run.step1 id 33 of the Codespace run (2026-12-10): the plain run's one failure, the tolerated one. */
const ABSENT_REASON =
  'bulk_absent_share_exceeded: 185 of 17883 stored companies absent from the bulk file (1.03 %, limit 1.00 %); no unit asked about, nothing deleted';
const withdrawalFailure = (reason: string = ABSENT_REASON) => ({ orgnr: null, stage: 'withdrawal', reason });
const record = (fields: Partial<Step1Record> = {}): Step1Record => ({
  id: '33',
  mode: 'plain',
  ended: true,
  error: null,
  failures: [withdrawalFailure()],
  ...fields,
});
/** The plain run as the Codespace ended it: step 1 exited 1 on the withdrawal check, derive 0. */
const WITHDRAWAL_EXIT: IngestOutcome = { exit: 1, step1: 1, derived: 0 };

/**
 * Fake steps that record what ran, in order; each may be given its exit code, ingest's per call by its first
 * argument ('' for the plain run, '--check-list' for the list's form check, '--documents' for the documents pass)
 * as an exit code or a whole outcome, the
 * run.step1 records the run reads after a failed plain ingest (or a rejection), and the export and load may reject.
 */
function fakes(
  options: {
    rows?: number;
    dump?: number;
    seed?: number;
    ingest?: Readonly<Record<string, number | IngestOutcome>>;
    records?: readonly Step1Record[] | Error;
    baselineFails?: boolean;
    ignored?: boolean;
    exportFails?: boolean;
    loadFails?: boolean;
  } = {},
) {
  const calls: string[] = [];
  const said: string[] = [];
  const steps: SeedFullSteps = {
    isIgnored: () => options.ignored ?? true,
    explanationRows: () => {
      calls.push('count explanations');
      return Promise.resolve(options.rows ?? 0);
    },
    dumpExplanations: () => {
      calls.push('dump:explanations');
      return options.dump ?? 0;
    },
    seed: () => {
      calls.push('seed');
      return options.seed ?? 0;
    },
    ingest: (argv) => {
      calls.push(['ingest', ...argv.map((arg) => (arg === LIST ? '<list>' : arg))].join(' '));
      const given = options.ingest?.[argv[0] ?? ''] ?? 0;
      return typeof given === 'number' ? { exit: given, step1: given, derived: 0 } : given;
    },
    step1Baseline: () => (options.baselineFails === true ? Promise.reject(new Error('no ingest role')) : Promise.resolve('32')),
    step1RunsSince: (baseline) => {
      calls.push(`read run.step1 since ${baseline ?? 'none'}`);
      const records = options.records ?? [];
      return records instanceof Error ? Promise.reject(records) : Promise.resolve(records);
    },
    exportFull: (dir) => {
      calls.push(`export ${path.relative(root, dir).replaceAll('\\', '/')}`);
      return options.exportFails === true ? Promise.reject(new Error('export broke')) : Promise.resolve();
    },
    loadFull: (dir) => {
      calls.push(`load ${path.relative(root, dir).replaceAll('\\', '/')}`);
      return options.loadFails === true ? Promise.reject(new Error('load broke')) : Promise.resolve();
    },
    say: (line) => said.push(line),
  };
  return { steps, calls, said };
}

describe('pnpm seed:full', () => {
  it('runs pnpm seed before ingest', async () => {
    const { steps, calls } = fakes();
    expect(await seedFull(root, [], steps)).toBe(0);
    expect(calls.indexOf('seed')).toBeLessThan(calls.indexOf('ingest'));
    expect(calls.indexOf('seed')).toBeGreaterThan(-1);
  });

  it('without a list reads no document', async () => {
    const { steps, calls } = fakes();
    expect(await seedFull(root, [], steps)).toBe(0);
    expect(calls).toEqual(['count explanations', 'seed', 'ingest', 'export .local/seed-full', 'load .local/seed-full']);
  });

  it('with a list runs the documents pass after the plain run', async () => {
    const { steps, calls } = fakes();
    expect(await seedFull(root, ['--documents', LIST], steps)).toBe(0);
    expect(calls).toEqual([
      'ingest --check-list <list>',
      'count explanations',
      'seed',
      'ingest',
      'ingest --documents <list>',
      'export .local/seed-full',
      'load .local/seed-full',
    ]);
  });

  // Story 5.9, L599 (decision 8): only the list's form can be checked before pnpm seed.
  it('a malformed --documents list is refused before pnpm seed', async () => {
    const { steps, calls, said } = fakes({ rows: 4573, ingest: { '--check-list': 2 } });
    expect(await seedFull(root, ['--documents', LIST], steps)).toBe(2);
    expect(calls).toEqual(['ingest --check-list <list>']);
    expect(said.join('\n')).toContain('refused, nothing changed');
    expect(said.join('\n')).toContain('is not a well-formed document list');
  });

  it('says the list check did not run when step 1 never started, and changes nothing', async () => {
    const { steps, calls, said } = fakes({ rows: 4573, ingest: { '--check-list': { exit: 1, step1: null, derived: null } } });
    expect(await seedFull(root, ['--documents', LIST], steps)).toBe(1);
    expect(calls).toEqual(['ingest --check-list <list>']);
    expect(said).toEqual(['seed:full: refused, nothing changed: the list check did not run (exit 1); its reason is above']);
  });

  it('dumps explanations first when the table holds rows', async () => {
    const { steps, calls } = fakes({ rows: 4573 });
    expect(await seedFull(root, [], steps)).toBe(0);
    expect(calls).toEqual(['count explanations', 'dump:explanations', 'seed', 'ingest', 'export .local/seed-full', 'load .local/seed-full']);
  });

  it('stops before the seed when the dump refuses', async () => {
    const { steps, calls, said } = fakes({ rows: 10, dump: 1 });
    expect(await seedFull(root, [], steps)).toBe(1);
    expect(calls).toEqual(['count explanations', 'dump:explanations']);
    expect(said.join('\n')).toContain('stopped before pnpm seed');
  });

  const DEMO_LEFT =
    'The database holds the demo seed plus whatever step 1 wrote before it stopped, not the full dataset; `pnpm seed` restores the demo seed';

  it('stops before the export when ingest fails, and says the demo seed is what is loaded', async () => {
    const { steps, calls, said } = fakes({ ingest: { '': 1 } });
    expect(await seedFull(root, ['--documents', LIST], steps)).toBe(1);
    expect(calls).toEqual(['ingest --check-list <list>', 'count explanations', 'seed', 'ingest', 'read run.step1 since 32']);
    expect(said.join('\n')).toContain(DEMO_LEFT);
  });

  // Meinich, 2026-12-10: the withdrawal check's bulk_absent_share_exceeded, and nothing else, is tolerated.
  describe('the one tolerated step-1 failure', () => {
    it('goes on after only bulk_absent_share_exceeded, and says so on stderr and in its last line', async () => {
      const { steps, calls, said } = fakes({ ingest: { '': WITHDRAWAL_EXIT }, records: [record()] });
      expect(await seedFull(root, ['--documents', LIST], steps)).toBe(0);
      expect(calls).toEqual([
        'ingest --check-list <list>',
        'count explanations',
        'seed',
        'ingest',
        'read run.step1 since 32',
        'ingest --documents <list>',
        'export .local/seed-full',
        'load .local/seed-full',
      ]);
      const skipped =
        "the plain ingest's withdrawal check was skipped (run.step1 id 33: 185 of 17883 stored companies absent from the bulk file (1.03 %, limit 1.00 %); no unit asked about, nothing deleted); no company was deleted, so the companies absent from the bulk file stay in the full dataset";
      expect(said).toHaveLength(2);
      expect(said[0]).toBe(`seed:full: pnpm ingest exited 1 with one failure, tolerated: ${skipped}; continuing`);
      expect(said[1]).toContain('seed:full: loaded the full dataset');
      expect(said[1]).toContain(`; ${skipped}`);
    });

    const stops: readonly (readonly [string, IngestOutcome, readonly Step1Record[] | Error, string])[] = [
      [
        'another withdrawal failure',
        WITHDRAWAL_EXIT,
        [record({ failures: [withdrawalFailure('unit 410 lookup failed')] })],
        'its one failure is stage withdrawal, unit 410 lookup failed, not',
      ],
      [
        'a withdrawal failure naming an orgnr',
        WITHDRAWAL_EXIT,
        [record({ failures: [{ ...withdrawalFailure(), orgnr: '123456785' }] })],
        'its one failure is stage withdrawal, bulk_absent_share_exceeded, not',
      ],
      [
        'the tolerated reason under another stage',
        WITHDRAWAL_EXIT,
        [record({ failures: [{ ...withdrawalFailure(), stage: 'documents' }] })],
        'its one failure is stage documents, bulk_absent_share_exceeded, not',
      ],
      [
        'two failures',
        WITHDRAWAL_EXIT,
        [record({ failures: [withdrawalFailure(), { orgnr: '123456785', stage: 'filing', reason: 'http 500' }] })],
        'holds 2 failures, not one',
      ],
      ['an exception record', WITHDRAWAL_EXIT, [record({ error: 'RuntimeError: boom' })], 'ended in an exception'],
      ['a record not ended', WITHDRAWAL_EXIT, [record({ ended: false })], 'has not ended'],
      ['a record of another mode', WITHDRAWAL_EXIT, [record({ mode: 'documents' })], 'is a documents run, not plain'],
      ['no record of this run (only another run’s, at or below the baseline)', WITHDRAWAL_EXIT, [], '0 run.step1 records were started by this run'],
      ['a second record since this run began', WITHDRAWAL_EXIT, [record(), record({ id: '34' })], '2 run.step1 records were started by this run'],
      ['unreadable failures', WITHDRAWAL_EXIT, [record({ failures: 'not an array' })], 'its failures are unreadable'],
      ['an unreadable failure entry', WITHDRAWAL_EXIT, [record({ failures: [null] })], 'its failure is unreadable'],
      ['an unreadable run.step1', WITHDRAWAL_EXIT, new Error('permission denied for schema run'), 'run.step1 could not be read (permission denied for schema run)'],
      ['a derive failure behind step 1’s code', { exit: 1, step1: 1, derived: 1 }, [record()], 'pnpm derive failed (exit 1)'],
      ['step 1 not run (the image did not build)', { exit: 1, step1: null, derived: null }, [record()], 'step 1 did not run'],
      ['another step-1 exit code', { exit: 2, step1: 2, derived: 0 }, [record()], 'step 1 exited 2'],
    ];

    it.each(stops)('stops after %s, before the documents pass, and says why', async (_label, outcome, records, why) => {
      const { steps, calls, said } = fakes({ ingest: { '': outcome }, records });
      expect(await seedFull(root, ['--documents', LIST], steps)).toBe(outcome.exit);
      expect(calls).toEqual(['ingest --check-list <list>', 'count explanations', 'seed', 'ingest', 'read run.step1 since 32']);
      expect(said).toHaveLength(1);
      expect(said[0]).toContain(`pnpm ingest failed (exit ${outcome.exit}); not the one tolerated failure: `);
      expect(said[0]).toContain(why);
      expect(said[0]).toContain(DEMO_LEFT);
    });

    it('never prints a failure reason whole, only its stage and code', () => {
      const verdict = toleratedWithdrawal(WITHDRAWAL_EXIT, [record({ failures: [{ orgnr: '123456785', stage: 'filing', reason: 'x: 123456785 was gone' }] })]);
      expect(verdict).toEqual({ stop: 'run.step1 id 33: its one failure is stage filing, x, not the withdrawal check\'s bulk_absent_share_exceeded' });
    });

    it('refuses before anything runs when run.step1 cannot be read', async () => {
      const { steps, calls, said } = fakes({ baselineFails: true });
      expect(await seedFull(root, [], steps)).toBe(1);
      expect(calls).toEqual([]);
      expect(said.join('\n')).toContain('refused, nothing run: run.step1 could not be read as ingest (no ingest role)');
    });
  });

  it('stops before ingest when pnpm seed fails, and returns its exit code', async () => {
    const { steps, calls, said } = fakes({ seed: 3 });
    expect(await seedFull(root, ['--documents', LIST], steps)).toBe(3);
    expect(calls).toEqual(['ingest --check-list <list>', 'count explanations', 'seed']);
    expect(said.join('\n')).toContain('pnpm seed failed (exit 3)');
  });

  it('stops before the export when the documents pass fails after a good plain run', async () => {
    const { steps, calls, said } = fakes({ ingest: { '--documents': 4 } });
    expect(await seedFull(root, ['--documents', LIST], steps)).toBe(4);
    expect(calls).toEqual(['ingest --check-list <list>', 'count explanations', 'seed', 'ingest', 'ingest --documents <list>']);
    expect(said.join('\n')).toContain(DEMO_LEFT);
  });

  it('a failed export stops before the load, says the demo seed is what is loaded, and exits 1', async () => {
    const { steps, calls, said } = fakes({ exportFails: true });
    expect(await seedFull(root, [], steps)).toBe(1);
    expect(calls).toEqual(['count explanations', 'seed', 'ingest', 'export .local/seed-full']);
    expect(said.join('\n')).toContain('the export failed (export broke)');
    expect(said.join('\n')).toContain(DEMO_LEFT);
  });

  it('a failed load says the demo seed is what is loaded, and exits 1', async () => {
    const { steps, calls, said } = fakes({ loadFails: true });
    expect(await seedFull(root, [], steps)).toBe(1);
    expect(calls).toEqual(['count explanations', 'seed', 'ingest', 'export .local/seed-full', 'load .local/seed-full']);
    expect(said.join('\n')).toContain('the load failed (load broke)');
    expect(said.join('\n')).toContain(DEMO_LEFT);
  });

  it('refuses a non-empty output directory without a full manifest, before anything runs, and leaves its files', async () => {
    const dir = path.join(localScratch, 'a-dump');
    mkdirSync(dir);
    writeFileSync(path.join(dir, 'explanation.csv'), 'kept\n');
    writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify({ dataset: 'demo' }));
    const { steps, calls, said } = fakes();
    expect(await seedFull(root, ['--out', outArg(dir)], steps)).toBe(2);
    expect(calls).toEqual([]);
    expect(said.join('\n')).toContain('holds no manifest.json with dataset full');
    expect(readdirSync(dir).sort()).toEqual(['explanation.csv', 'manifest.json']);
    expect(readFileSync(path.join(dir, 'explanation.csv'), 'utf8')).toBe('kept\n');
  });

  it('accepts an empty output directory and an earlier full seed', async () => {
    const empty = path.join(localScratch, 'empty');
    mkdirSync(empty);
    const earlier = path.join(localScratch, 'earlier-full');
    mkdirSync(earlier);
    writeFileSync(path.join(earlier, 'manifest.json'), JSON.stringify({ dataset: 'full' }));
    const dirs = [empty, earlier];
    expect(dirs).toHaveLength(2);
    for (const dir of dirs) {
      const { steps } = fakes();
      expect(await seedFull(root, ['--out', outArg(dir)], steps)).toBe(0);
    }
  });

  it('refuses an output path git does not ignore', async () => {
    const { steps, calls, said } = fakes({ ignored: false });
    expect(await seedFull(root, ['--out', '.local/seed-full'], steps)).toBe(2);
    expect(calls).toEqual([]);
    expect(said.join('\n')).toContain('git does not ignore this path');
  });

  it('refuses an output path outside .local/, before anything runs', async () => {
    for (const out of ['seed/full', '.local', '../elsewhere']) {
      const { steps, calls } = fakes();
      expect(await seedFull(root, ['--out', out], steps)).toBe(2);
      expect(calls).toEqual([]);
    }
  });

  it('refuses a list that is not a file, and an unknown argument', async () => {
    const missing = fakes();
    expect(await seedFull(root, ['--documents', path.join(scratch, 'none.json')], missing.steps)).toBe(2);
    expect(missing.calls).toEqual([]);
    expect(seedFullArgs(['--all'])).toEqual({ error: expect.stringContaining('usage: pnpm seed:full') });
    expect(seedFullArgs(['--documents'])).toEqual({ error: expect.stringContaining('takes one value') });
    expect(seedFullArgs([])).toEqual({ out: '.local/seed-full' });
  });

  // The real check is git's own: .local/ is ignored, seed/ is not (.gitignore:67).
  it('reads the real ignore rules: .local/seed-full is ignored and seed/demo is not', async () => {
    const { realSteps } = await import('../scripts/seed-full.ts');
    const steps = realSteps(root);
    expect(steps.isIgnored(path.join(root, '.local', 'seed-full'))).toBe(true);
    expect(steps.isIgnored(path.join(root, 'seed', 'demo'))).toBe(false);
  });
});
