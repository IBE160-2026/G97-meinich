// `pnpm seed:full` (Story 5.7; FR-73, decisions 5 and 7b) with fake steps:
// the order it runs the batch steps and the loader in, and what it refuses.
// No step here touches Docker, the register or a database.
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { type SeedFullSteps, seedFull, seedFullArgs } from '../scripts/seed-full.ts';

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

/**
 * Fake steps that record what ran, in order; each may be given its exit code, ingest's per call by its first
 * argument ('' for the plain run, '--documents' for the documents pass), and the export and load may reject.
 */
function fakes(
  options: {
    rows?: number;
    dump?: number;
    seed?: number;
    ingest?: Readonly<Record<string, number>>;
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
      return options.ingest?.[argv[0] ?? ''] ?? 0;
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
    expect(calls).toEqual(['count explanations', 'seed', 'ingest', 'ingest --documents <list>', 'export .local/seed-full', 'load .local/seed-full']);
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
    expect(calls).toEqual(['count explanations', 'seed', 'ingest']);
    expect(said.join('\n')).toContain(DEMO_LEFT);
  });

  it('stops before ingest when pnpm seed fails, and returns its exit code', async () => {
    const { steps, calls, said } = fakes({ seed: 3 });
    expect(await seedFull(root, ['--documents', LIST], steps)).toBe(3);
    expect(calls).toEqual(['count explanations', 'seed']);
    expect(said.join('\n')).toContain('pnpm seed failed (exit 3)');
  });

  it('stops before the export when the documents pass fails after a good plain run', async () => {
    const { steps, calls, said } = fakes({ ingest: { '--documents': 4 } });
    expect(await seedFull(root, ['--documents', LIST], steps)).toBe(4);
    expect(calls).toEqual(['count explanations', 'seed', 'ingest', 'ingest --documents <list>']);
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
