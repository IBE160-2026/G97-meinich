// `pnpm dump:explanations` (issue #100): the dump's rows of the spec's
// matrix, on the real file system under a temporary root and against a fake
// database, so nothing here connects to a database. The read itself, as
// reader in a read-only transaction, is test/db/restore-explanations.test.ts.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type DumpDeps, type DumpRead, dumpExplanations } from '../scripts/dump-explanations.ts';
import { DUMP_ROOT, type ExplanationManifest, newestDump, nodeFs, parseManifest } from '../scripts/explanation-dump-format.ts';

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

const OLD_CSV = 'orgnr,status,template,sample\n999999999,failed,,f\n';

/** A dump directory written by hand: its CSV and a manifest with the given total and `at`, the CSV's sha256. */
function existingDump(name: string, total: { count: number; md5: string }, at: string): string {
  const dir = path.join(root, name);
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, 'explanation.csv'), OLD_CSV);
  const manifest: ExplanationManifest = {
    at,
    sha256: createHash('sha256').update(OLD_CSV).digest('hex'),
    total,
    groups: [{ sample: false, status: 'explained', ...total }],
  };
  writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest));
  return dir;
}

type Fake = { readonly deps: DumpDeps; readonly calls: string[]; readonly out: string[]; readonly err: string[] };

function fake(
  options: {
    readonly url?: string | undefined;
    readonly read?: DumpRead;
    readonly now?: Date;
    readonly writeNew?: DumpDeps['writeNew'];
  } = {},
): Fake {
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
    writeNew: options.writeNew ?? ((file, bytes) => writeFileSync(file, bytes, { flag: 'wx' })),
    rename: renameSync,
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
    now: () => options.now ?? NOW,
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
    expect(readdirSync(dir).sort()).toEqual(['explanation.csv', 'manifest.json']);
    expect(readFileSync(path.join(dir, 'manifest.json')).equals(before)).toBe(true);
  });

  it.each([
    'postgresql://reader:secret@db.example.com:5432/postgres',
    'postgresql://reader:secret@localhost:5432/postgres?host=db.example.com',
  ])('refuses a host other than localhost and 127.0.0.1 (%s)', async (url) => {
    const f = fake({ url });
    expect(await dumpExplanations([], f.deps)).toBe(1);
    expect(f.err.join('\n')).toContain('READER_DATABASE_URL');
    expect(f.err.join('\n')).toContain('dumps only from a local database (localhost or 127.0.0.1)');
    expect(f.calls).toEqual([]);
    expect(existsSync(root)).toBe(false);
  });

  it('refuses when READER_DATABASE_URL is not set, connecting to nothing', async () => {
    const f = fake({ url: undefined });
    expect(await dumpExplanations([], f.deps)).toBe(1);
    expect(f.err.join(' ')).toContain('READER_DATABASE_URL is not set');
    expect(f.calls).toEqual([]);
    expect(existsSync(root)).toBe(false);
  });

  it('refuses an unknown argument', async () => {
    const f = fake();
    expect(await dumpExplanations(['--force'], f.deps)).toBe(1);
    expect(f.calls).toEqual([]);
  });
});

describe('dump, review fixes', () => {
  // P1: a failed write leaves only a hidden partial directory.
  it('a failed manifest write leaves no dump directory and blocks no later dump or restore', async () => {
    const failing = fake({
      writeNew: (file, bytes) => {
        if (path.basename(file) === 'manifest.json') throw new Error('disk full');
        writeFileSync(file, bytes, { flag: 'wx' });
      },
    });
    expect(await dumpExplanations([], failing.deps)).toBe(1);
    const partial = path.join(DUMP_ROOT, `.${DIR_NAME}.partial`);
    expect(failing.err).toEqual([
      `dump: refused, no dump written: cannot write ${path.join(DUMP_ROOT, DIR_NAME)}: disk full; the partial directory ${partial} is left behind, nothing deleted`,
    ]);
    expect(dirsUnderRoot()).toEqual([`.${DIR_NAME}.partial`]);
    expect(newestDump(nodeFs, root)).toBeUndefined();

    const later = fake({ now: new Date('2026-12-01T12:35:10.000Z') });
    expect(await dumpExplanations([], later.deps)).toBe(0);
    expect(dirsUnderRoot()).toEqual([`.${DIR_NAME}.partial`, '20261201T123510Z']);
    expect(newestDump(nodeFs, root)?.dir).toBe(path.join(root, '20261201T123510Z'));
  });

  // P2: an identical digest is no reason to trust a damaged dump.
  it('an identical table whose newest dump lost its csv writes a new dump and says why', async () => {
    const dir = existingDump('20261130T100000Z', { count: 3, md5: 'a'.repeat(32) }, '2026-11-30T10:00:00.000Z');
    rmSync(path.join(dir, 'explanation.csv'));
    const f = fake();
    expect(await dumpExplanations([], f.deps)).toBe(0);
    expect(f.out[0]).toBe(
      `dump: the table is identical to ${path.join(DUMP_ROOT, '20261130T100000Z')}, but its explanation.csv is missing; writing a new dump.`,
    );
    expect(dirsUnderRoot()).toEqual(['20261130T100000Z', DIR_NAME]);
  });

  it('an identical table whose newest dump has a changed csv writes a new dump and says why', async () => {
    const dir = existingDump('20261130T100000Z', { count: 3, md5: 'a'.repeat(32) }, '2026-11-30T10:00:00.000Z');
    writeFileSync(path.join(dir, 'explanation.csv'), `${OLD_CSV}999999987,failed,,f\n`);
    const f = fake();
    expect(await dumpExplanations([], f.deps)).toBe(0);
    expect(f.out[0]).toMatch(/but its explanation\.csv has sha256 [0-9a-f]{64}, not its manifest's; writing a new dump\.$/);
    expect(dirsUnderRoot()).toEqual(['20261130T100000Z', DIR_NAME]);
  });

  // P8.
  it('refuses a dump directory without manifest.json, opening nothing', async () => {
    mkdirSync(path.join(root, '20261130T100000Z'), { recursive: true });
    const f = fake();
    expect(await dumpExplanations([], f.deps)).toBe(1);
    expect(f.err.join('\n')).toContain('manifest.json is missing');
    expect(f.calls).toEqual([]);
  });

  it('parseManifest refuses groups that do not sum to the total', () => {
    const manifest = {
      at: '2026-12-01T12:00:00.000Z',
      sha256: 'f'.repeat(64),
      total: { count: 3, md5: 'a'.repeat(32) },
      groups: [{ sample: false, status: 'explained', count: 2, md5: 'b'.repeat(32) }],
    };
    expect(() => parseManifest('manifest.json', JSON.stringify(manifest))).toThrow('manifest.json: the groups hold 2 rows, the total 3');
  });
});
