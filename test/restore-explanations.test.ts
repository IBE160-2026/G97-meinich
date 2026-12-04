// `pnpm restore:explanations [dir]` (issue #100): the restore's rows of the
// spec's matrix, on the real file system under a temporary root and against
// a fake database, so nothing here connects to a database or restores a
// dump. The transaction itself, rolled back, is
// test/db/restore-explanations.test.ts.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DUMP_ROOT, type Digests, type ExplanationManifest, nodeFs } from '../scripts/explanation-dump-format.ts';
import {
  DigestMismatch,
  type ExplanationDump,
  MissingCompanies,
  type RestoreExplanationsDeps,
  restoreExplanations,
} from '../scripts/restore-explanations.ts';

const LOCAL_URL = 'postgresql://loader:secret@127.0.0.1:54322/postgres';

// Synthetic orgnrs only.
const CSV = ['orgnr,status,sample', '999999987,explained,f', '999999999,failed,f', '999999999,explained,t', ''].join('\n');

const DIGESTS: Digests = {
  total: { count: 3, md5: 'a'.repeat(32) },
  groups: [
    { sample: false, status: 'explained', count: 1, md5: 'b'.repeat(32) },
    { sample: false, status: 'failed', count: 1, md5: 'c'.repeat(32) },
    { sample: true, status: 'explained', count: 1, md5: 'd'.repeat(32) },
  ],
};

let repo: string;
let root: string;

beforeEach(() => {
  repo = mkdtempSync(path.join(tmpdir(), 'restore-explanations-'));
  root = path.join(repo, DUMP_ROOT);
});

afterEach(() => {
  rmSync(repo, { recursive: true, force: true });
});

/** A dump written by hand; `csv` defaults to CSV, `sha256` to its hash. */
function dump(name: string, at: string, options: { readonly csv?: string; readonly sha256?: string; readonly count?: number } = {}): string {
  const dir = path.join(root, name);
  mkdirSync(dir, { recursive: true });
  const csv = options.csv ?? CSV;
  writeFileSync(path.join(dir, 'explanation.csv'), csv);
  const count = options.count ?? DIGESTS.total.count;
  const manifest: ExplanationManifest = {
    at,
    sha256: options.sha256 ?? createHash('sha256').update(csv).digest('hex'),
    total: { count, md5: DIGESTS.total.md5 },
    groups: count === DIGESTS.total.count ? DIGESTS.groups : [{ sample: false, status: 'explained', count, md5: 'b'.repeat(32) }],
  };
  writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest));
  return dir;
}

type Fake = {
  readonly deps: RestoreExplanationsDeps;
  /** Everything in order: printed lines and database calls. */
  readonly events: string[];
  readonly restored: ExplanationDump[];
  readonly out: string[];
  readonly err: string[];
};

function fake(options: { readonly url?: string | undefined; readonly restoreError?: unknown } = {}): Fake {
  const events: string[] = [];
  const restored: ExplanationDump[] = [];
  const out: string[] = [];
  const err: string[] = [];
  const deps: RestoreExplanationsDeps = {
    root: repo,
    setting: (name) => (name === 'LOADER_DATABASE_URL' ? ('url' in options ? options.url : LOCAL_URL) : undefined),
    fs: nodeFs,
    openDb: (url) => {
      events.push(`open ${url}`);
      return {
        restore: async (d) => {
          events.push('restore');
          restored.push(d);
          if (options.restoreError !== undefined) throw options.restoreError;
          return { ...DIGESTS, inserted: 2, skipped: 1 };
        },
        end: async () => {
          events.push('end');
        },
      };
    },
    out: (line) => {
      out.push(line);
      events.push(`out ${line}`);
    },
    err: (line) => {
      err.push(line);
      events.push(`err ${line}`);
    },
  };
  return { deps, events, restored, out, err };
}

const opened = (f: Fake): string[] => f.events.filter((e) => e.startsWith('open ') || e === 'restore');

describe('restore, no dump', () => {
  it('a fresh clone has no dump: exit 0, nothing opened', async () => {
    const f = fake({ url: undefined });
    expect(await restoreExplanations([], f.deps)).toBe(0);
    expect(f.out).toEqual([
      `restore: no dump under ${DUMP_ROOT} (a fresh clone has none, and needs none); nothing restored.`,
    ]);
    expect(f.err).toEqual([]);
    expect(opened(f)).toEqual([]);
  });

  it('a named directory that is missing exits 1', async () => {
    const f = fake();
    expect(await restoreExplanations(['.local/no-such-dump'], f.deps)).toBe(1);
    expect(f.err).toEqual(['restore: refused, nothing restored: no dump directory at .local/no-such-dump']);
    expect(opened(f)).toEqual([]);
  });

  it('more than one directory is refused', async () => {
    const f = fake();
    expect(await restoreExplanations(['a', 'b'], f.deps)).toBe(1);
    expect(opened(f)).toEqual([]);
  });
});

describe('restore, choosing the dump', () => {
  it('uses the newest dump and names it before connecting', async () => {
    // The latest `at` sits in the directory that sorts neither first nor
    // last, so neither the first nor the last name is the newest.
    dump('20261129T000000Z', '2026-11-30T09:00:00.000Z', { count: 2 });
    dump('20261130T000000Z', '2026-12-01T09:00:00.000Z', { count: 3 });
    dump('20261201T000000Z', '2026-11-29T09:00:00.000Z', { count: 1 });
    const f = fake();
    expect(await restoreExplanations([], f.deps)).toBe(0);
    const using = `out restore: using ${path.join(DUMP_ROOT, '20261130T000000Z')} (3 rows, dumped at 2026-12-01T09:00:00.000Z)`;
    expect(f.events.slice(0, 2)).toEqual([using, `open ${LOCAL_URL}`]);
    expect(f.restored).toHaveLength(1);
    expect(f.restored[0]?.manifest.at).toBe('2026-12-01T09:00:00.000Z');
  });

  it('restores a named directory, passing its header, bytes and keys', async () => {
    dump('20261201T000000Z', '2026-12-01T09:00:00.000Z');
    const f = fake();
    expect(await restoreExplanations([path.join(DUMP_ROOT, '20261201T000000Z')], f.deps)).toBe(0);
    expect(f.restored).toHaveLength(1);
    expect(f.restored[0]?.columns).toEqual(['orgnr', 'status', 'sample']);
    expect(f.restored[0]?.bytes.toString()).toBe(CSV);
    expect(f.restored[0]?.keys).toEqual([
      { orgnr: '999999987', sample: false },
      { orgnr: '999999999', sample: false },
      { orgnr: '999999999', sample: true },
    ]);
  });

  it('refuses a csv whose sha256 differs from the manifest', async () => {
    const dir = dump('20261201T000000Z', '2026-12-01T09:00:00.000Z');
    writeFileSync(path.join(dir, 'explanation.csv'), CSV.replace('failed', 'explained'));
    const f = fake();
    expect(await restoreExplanations([], f.deps)).toBe(1);
    expect(f.err.join('\n')).toMatch(/has sha256 [0-9a-f]{64}, its manifest [0-9a-f]{64}: the file changed/);
    expect(opened(f)).toEqual([]);
  });

  it.each([
    'postgresql://loader:secret@db.example.com:5432/postgres',
    'postgresql://loader:secret@localhost:5432/postgres?host=db.example.com',
    undefined,
  ])('refuses a host other than localhost and 127.0.0.1 (%s)', async (url) => {
    dump('20261201T000000Z', '2026-12-01T09:00:00.000Z');
    const f = fake({ url });
    expect(await restoreExplanations([], f.deps)).toBe(1);
    expect(f.err.join('\n')).toContain('LOADER_DATABASE_URL');
    expect(f.out).toEqual([]);
    expect(opened(f)).toEqual([]);
  });

  // The CLI itself: a remote host is refused before any file is read.
  it('the CLI refuses a remote host and exits 1', () => {
    const result = spawnSync(process.execPath, [path.resolve('scripts/restore-explanations.ts'), '.local/no-such-dump-for-a-test'], {
      cwd: path.resolve('.'),
      encoding: 'utf8',
      env: { ...process.env, LOADER_DATABASE_URL: 'postgresql://loader:x@db.example.com:5432/postgres' },
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('restore: refused, nothing restored: restores only into a local database');
  });
});

describe('restore, damaged dumps (review P8)', () => {
  it('refuses a dump directory without manifest.json, opening nothing', async () => {
    dump('20261130T000000Z', '2026-11-30T09:00:00.000Z');
    mkdirSync(path.join(root, '20261201T000000Z'));
    const f = fake();
    expect(await restoreExplanations([], f.deps)).toBe(1);
    expect(f.err.join(' ')).toContain('manifest.json is missing');
    expect(opened(f)).toEqual([]);
  });

  it('refuses a named dump directory without manifest.json, opening nothing', async () => {
    mkdirSync(path.join(root, '20261201T000000Z'), { recursive: true });
    const f = fake();
    expect(await restoreExplanations([path.join(DUMP_ROOT, '20261201T000000Z')], f.deps)).toBe(1);
    expect(f.err.join(' ')).toContain('manifest.json is missing');
    expect(opened(f)).toEqual([]);
  });

  it('refuses a dump without explanation.csv, opening nothing', async () => {
    const dir = dump('20261201T000000Z', '2026-12-01T09:00:00.000Z');
    rmSync(path.join(dir, 'explanation.csv'));
    const f = fake();
    expect(await restoreExplanations([], f.deps)).toBe(1);
    expect(f.err).toEqual([
      `restore: refused, nothing restored: ${path.join(DUMP_ROOT, '20261201T000000Z')} has no explanation.csv`,
    ]);
    expect(opened(f)).toEqual([]);
  });

  it('skips a hidden partial directory a failed dump left behind', async () => {
    dump('20261201T000000Z', '2026-12-01T09:00:00.000Z');
    mkdirSync(path.join(root, '.20261201T120000Z.partial'));
    const f = fake();
    expect(await restoreExplanations([], f.deps)).toBe(0);
    expect(f.restored).toHaveLength(1);
  });
});

describe('restore, the transaction', () => {
  it('prints count and md5 per group and the total', async () => {
    dump('20261201T000000Z', '2026-12-01T09:00:00.000Z');
    const f = fake();
    expect(await restoreExplanations([], f.deps)).toBe(0);
    expect(f.out.slice(1)).toEqual([
      `restore: restored ${path.join(DUMP_ROOT, '20261201T000000Z')} as loader: 2 rows inserted, 1 identical to the stored row, skipped.`,
      `restore: full run explained: 1 rows, md5 ${'b'.repeat(32)}`,
      `restore: full run failed: 1 rows, md5 ${'c'.repeat(32)}`,
      `restore: sample explained: 1 rows, md5 ${'d'.repeat(32)}`,
      `restore: total 3 rows, md5 ${'a'.repeat(32)}`,
    ]);
    expect(f.events.at(-1)).toBe(`out restore: total 3 rows, md5 ${'a'.repeat(32)}`);
    expect(f.events).toContain('end');
    expect(f.err).toEqual([]);
  });

  it('a missing company rolls back with its count, never an orgnr', async () => {
    dump('20261201T000000Z', '2026-12-01T09:00:00.000Z');
    const f = fake({ restoreError: new MissingCompanies(2) });
    expect(await restoreExplanations([], f.deps)).toBe(1);
    expect(f.err).toEqual([
      'restore: rolled back, nothing restored: 2 orgnr in the dump are not in register.company; run `pnpm seed` (and the step that loaded them) first.',
    ]);
    const printed = [...f.out, ...f.err].join('\n');
    expect(printed).not.toContain('999999987');
    expect(printed).not.toContain('999999999');
  });

  it('a foreign-key failure from the copy gets the same message without a count', async () => {
    dump('20261201T000000Z', '2026-12-01T09:00:00.000Z');
    const f = fake({ restoreError: new MissingCompanies(undefined) });
    expect(await restoreExplanations([], f.deps)).toBe(1);
    expect(f.err).toEqual([
      'restore: rolled back, nothing restored: Some orgnr in the dump are not in register.company; run `pnpm seed` (and the step that loaded them) first.',
    ]);
  });

  it('a stored key rolls back and says to run pnpm seed first', async () => {
    dump('20261201T000000Z', '2026-12-01T09:00:00.000Z');
    const f = fake({ restoreError: Object.assign(new Error('duplicate key value violates unique constraint "explanation_pkey"'), { code: '23505' }) });
    expect(await restoreExplanations([], f.deps)).toBe(1);
    expect(f.err).toEqual([
      `restore: rolled back, nothing restored: a row of ${path.join(DUMP_ROOT, '20261201T000000Z')} is already stored with other values. Run \`pnpm seed\` first, then restore; a full-run row newer than the seed cannot be restored over it (export it with \`pnpm seed:export\` instead).`,
    ]);
    expect(f.events).toContain('end');
  });

  it('a digest mismatch exits 1', async () => {
    dump('20261201T000000Z', '2026-12-01T09:00:00.000Z');
    const f = fake({ restoreError: new DigestMismatch('the restored rows differ from the manifest') });
    expect(await restoreExplanations([], f.deps)).toBe(1);
    expect(f.err).toEqual(['restore: rolled back, nothing restored: the restored rows differ from the manifest']);
    expect(f.out.some((line) => line.startsWith('restore: total'))).toBe(false);
  });
});
