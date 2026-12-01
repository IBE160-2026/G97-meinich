// `pnpm dump:explanations` (issue #100): the dump's rows of the spec's
// matrix, on the real file system under a temporary root and against a fake
// database, so nothing here connects to a database. The read itself, as
// reader in a read-only transaction, is test/db/restore-explanations.test.ts.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type DumpDeps, type DumpRead, dumpExplanations } from '../scripts/dump-explanations.ts';
import { DUMP_ROOT, type ExplanationManifest, nodeFs } from '../scripts/explanation-dump-format.ts';

const LOCAL_URL = 'postgresql://reader:secret@127.0.0.1:54322/postgres';
const NOW = new Date('2026-12-01T12:34:56.789Z');
const DIR_NAME = '20261201T123456Z';

// Synthetic orgnrs only (999999999 and 999999987 pass modulus 11).
const CSV = [
  'orgnr,status,template,sample',
  '999999987,explained,"Tekst {{a.b}}",f',
  '999999999,failed,,f',
  '999999999,explained,"Prøve {{a.b}}",t',
  '',
].join('\n');

const READ: DumpRead = {
  csv: Buffer.from(CSV),
  digests: {
    total: { count: 3, md5: 'a'.repeat(32) },
    groups: [
      { sample: false, status: 'explained', count: 1, md5: 'b'.repeat(32) },
      { sample: false, status: 'failed', count: 1, md5: 'c'.repeat(32) },
      { sample: true, status: 'explained', count: 1, md5: 'd'.repeat(32) },
    ],
  },
};

const EMPTY: DumpRead = { csv: Buffer.from('orgnr,status,template,sample\n'), digests: { total: { count: 0, md5: 'e'.repeat(32) }, groups: [] } };

let repo: string;
let root: string;

beforeEach(() => {
  repo = mkdtempSync(path.join(tmpdir(), 'dump-explanations-'));
  root = path.join(repo, DUMP_ROOT);
});

afterEach(() => {
  rmSync(repo, { recursive: true, force: true });
});

/** A dump directory written by hand: manifest with the given total and `at`. */
function existingDump(name: string, total: { count: number; md5: string }, at: string, extra: Record<string, string> = {}): string {
  const dir = path.join(root, name);
  mkdirSync(dir, { recursive: true });
  const manifest: ExplanationManifest = {
    at,
    sha256: 'f'.repeat(64),
    total,
    groups: [{ sample: false, status: 'explained', ...total }],
  };
  writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest));
  for (const [file, text] of Object.entries(extra)) writeFileSync(path.join(dir, file), text);
  return dir;
}

type Fake = { readonly deps: DumpDeps; readonly calls: string[]; readonly out: string[]; readonly err: string[] };

function fake(options: { readonly url?: string | undefined; readonly read?: DumpRead } = {}): Fake {
  const calls: string[] = [];
  const out: string[] = [];
  const err: string[] = [];
  const deps: DumpDeps = {
    root: repo,
    setting: (name) => (name === 'READER_DATABASE_URL' ? ('url' in options ? options.url : LOCAL_URL) : undefined),
    fs: nodeFs,
    mkdir: (dir, recursive) => {
      mkdirSync(dir, { recursive });
    },
    writeNew: (file, bytes) => writeFileSync(file, bytes, { flag: 'wx' }),
    openDb: (url) => {
      calls.push(`open ${url}`);
      return {
        read: async () => {
          calls.push('read');
          return options.read ?? READ;
        },
        end: async () => {
          calls.push('end');
        },
      };
    },
    now: () => NOW,
    out: (line) => out.push(line),
    err: (line) => err.push(line),
  };
  return { deps, calls, out, err };
}

const dirsUnderRoot = (): string[] => (existsSync(root) ? readdirSync(root).sort() : []);

describe('dump, happy path', () => {
  it('writes explanation.csv and manifest.json and prints totals only', async () => {
    const f = fake();
    expect(await dumpExplanations([], f.deps)).toBe(0);
    expect(f.calls).toEqual([`open ${LOCAL_URL}`, 'read', 'end']);
    expect(dirsUnderRoot()).toEqual([DIR_NAME]);
    const dir = path.join(root, DIR_NAME);
    expect(readFileSync(path.join(dir, 'explanation.csv'), 'utf8')).toBe(CSV);
    const manifest = JSON.parse(readFileSync(path.join(dir, 'manifest.json'), 'utf8')) as unknown;
    expect(manifest).toEqual({
      at: NOW.toISOString(),
      sha256: createHash('sha256').update(CSV).digest('hex'),
      total: READ.digests.total,
      groups: READ.digests.groups,
    });
    expect(f.out).toEqual([
      `dump: wrote ${path.join(DUMP_ROOT, DIR_NAME)} (explanation.csv, manifest.json), sha256 ${createHash('sha256').update(CSV).digest('hex')}`,
      `dump: full run explained: 1 rows, md5 ${'b'.repeat(32)}`,
      `dump: full run failed: 1 rows, md5 ${'c'.repeat(32)}`,
      `dump: sample explained: 1 rows, md5 ${'d'.repeat(32)}`,
      `dump: total 3 rows, md5 ${'a'.repeat(32)}`,
    ]);
    const printed = [...f.out, ...f.err].join('\n');
    expect(printed).not.toContain('999999987');
    expect(printed).not.toContain('999999999');
    expect(printed).not.toContain('Tekst');
    expect(f.err).toEqual([]);
  });
});

describe('dump, guards', () => {
  it('refuses an empty table, even with --allow-fewer', async () => {
    for (const args of [[], ['--allow-fewer']]) {
      const f = fake({ read: EMPTY });
      expect(await dumpExplanations(args, f.deps)).toBe(1);
      expect(f.err.join('\n')).toContain('register.explanation is empty');
    }
    expect(existsSync(root)).toBe(false);
  });

  it('refuses fewer rows than the newest dump', async () => {
    existingDump('20261130T000000Z', { count: 2, md5: '1'.repeat(32) }, '2026-11-30T00:00:00.000Z');
    existingDump('20261130T100000Z', { count: 4, md5: '2'.repeat(32) }, '2026-11-30T10:00:00.000Z');
    const f = fake();
    expect(await dumpExplanations([], f.deps)).toBe(1);
    expect(f.err.join('\n')).toContain('fewer than the 4 of');
    expect(f.err.join('\n')).toContain('--allow-fewer');
    expect(dirsUnderRoot()).toEqual(['20261130T000000Z', '20261130T100000Z']);
  });

  it('--allow-fewer writes the smaller dump', async () => {
    existingDump('20261130T100000Z', { count: 4, md5: '2'.repeat(32) }, '2026-11-30T10:00:00.000Z');
    const f = fake();
    expect(await dumpExplanations(['--allow-fewer'], f.deps)).toBe(0);
    expect(dirsUnderRoot()).toEqual(['20261130T100000Z', DIR_NAME]);
    expect(readFileSync(path.join(root, DIR_NAME, 'explanation.csv'), 'utf8')).toBe(CSV);
  });

  it('an identical table writes no new dump', async () => {
    existingDump('20261130T100000Z', { count: 3, md5: 'a'.repeat(32) }, '2026-11-30T10:00:00.000Z');
    const f = fake();
    expect(await dumpExplanations([], f.deps)).toBe(0);
    expect(f.out).toEqual([
      `dump: the table is identical to ${path.join(DUMP_ROOT, '20261130T100000Z')} (3 rows, md5 ${'a'.repeat(32)}); nothing written.`,
    ]);
    expect(dirsUnderRoot()).toEqual(['20261130T100000Z']);
  });

  it('refuses when a manifest under the root cannot be read', async () => {
    existingDump('20261130T100000Z', { count: 1, md5: '2'.repeat(32) }, '2026-11-30T10:00:00.000Z');
    const broken = path.join(root, '20261130T110000Z');
    mkdirSync(broken);
    writeFileSync(path.join(broken, 'manifest.json'), '{"at": ');
    const f = fake();
    expect(await dumpExplanations([], f.deps)).toBe(1);
    expect(f.err.join('\n')).toContain('cannot be read as JSON');
    expect(f.calls).toEqual([]);
    expect(dirsUnderRoot()).toEqual(['20261130T100000Z', '20261130T110000Z']);
  });

  it('never writes into an existing directory', async () => {
    // The target's own name already holds a valid, older dump with fewer
    // rows and another digest, so no other guard stops the write.
    const dir = existingDump(DIR_NAME, { count: 1, md5: '2'.repeat(32) }, '2026-11-30T10:00:00.000Z');
    const before = readFileSync(path.join(dir, 'manifest.json'));
    const f = fake();
    expect(await dumpExplanations([], f.deps)).toBe(1);
    expect(f.err.join('\n')).toContain(`cannot create ${path.join(DUMP_ROOT, DIR_NAME)}`);
    expect(readdirSync(dir)).toEqual(['manifest.json']);
    expect(readFileSync(path.join(dir, 'manifest.json')).equals(before)).toBe(true);
  });

  it.each([
    'postgresql://reader:secret@db.example.com:5432/postgres',
    'postgresql://reader:secret@localhost:5432/postgres?host=db.example.com',
    undefined,
  ])('refuses a host other than localhost and 127.0.0.1 (%s)', async (url) => {
    const f = fake({ url });
    expect(await dumpExplanations([], f.deps)).toBe(1);
    expect(f.err.join('\n')).toContain('READER_DATABASE_URL');
    expect(f.calls).toEqual([]);
    expect(existsSync(root)).toBe(false);
  });

  it('refuses an unknown argument', async () => {
    const f = fake();
    expect(await dumpExplanations(['--force'], f.deps)).toBe(1);
    expect(f.calls).toEqual([]);
  });
});
