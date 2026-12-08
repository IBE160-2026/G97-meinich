// `pnpm seed:full` (Story 5.7; FR-73, decisions 5 and 7b) with fake steps:
// the order it runs the batch steps and the loader in, and what it refuses.
// No step here touches Docker, the register or a database.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { type SeedFullSteps, seedFull, seedFullArgs } from '../scripts/seed-full.ts';

const root = path.resolve(import.meta.dirname, '..');
const scratch = mkdtempSync(path.join(tmpdir(), 'peerless-seed-full-unit-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));
const LIST = path.join(scratch, 'one.json');
writeFileSync(LIST, JSON.stringify(['123456785']));

/** Fake steps that record what ran, in order; each may be given its exit code. */
function fakes(options: { rows?: number; dump?: number; seed?: number; ingest?: number; ignored?: boolean } = {}) {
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
      return options.ingest ?? 0;
    },
    exportFull: (dir) => {
      calls.push(`export ${path.relative(root, dir).replaceAll('\\', '/')}`);
      return Promise.resolve();
    },
    loadFull: (dir) => {
      calls.push(`load ${path.relative(root, dir).replaceAll('\\', '/')}`);
      return Promise.resolve();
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

  it('stops before the export when ingest fails, so nothing is loaded', async () => {
    const { steps, calls } = fakes({ ingest: 1 });
    expect(await seedFull(root, ['--documents', LIST], steps)).toBe(1);
    expect(calls).toEqual(['count explanations', 'seed', 'ingest']);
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
