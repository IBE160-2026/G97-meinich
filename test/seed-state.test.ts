// scripts/seed-state.ts's comparison (Story 5.7): two loads that leave another
// state are told apart, table by table.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { differences, main } from '../scripts/seed-state.ts';

const scratch = mkdtempSync(path.join(tmpdir(), 'peerless-seed-state-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

const A = { company: { rows: 2, md5: 'a' }, dataset: { rows: 1, md5: 'b' } };

describe('differences', () => {
  it('finds none between equal states', () => {
    expect(differences(A, { ...A })).toEqual([]);
  });

  it('names a table whose digest, count or presence differs', () => {
    expect(differences(A, { ...A, company: { rows: 2, md5: 'c' } })).toEqual(['company']);
    expect(differences(A, { ...A, dataset: { rows: 2, md5: 'b' } })).toEqual(['dataset']);
    expect(differences(A, { company: A.company })).toEqual(['dataset']);
    expect(differences({ company: A.company }, A)).toEqual(['dataset']);
  });
});

describe('--compare', () => {
  const write = (name: string, value: unknown): string => {
    const file = path.join(scratch, name);
    writeFileSync(file, JSON.stringify(value));
    return file;
  };

  it('exits 0 on equal files and 1, naming the table, on different ones', async () => {
    const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    const stdout = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    try {
      expect(await main(scratch, ['--compare', write('a.json', A), write('b.json', A)])).toBe(0);
      expect(await main(scratch, ['--compare', write('c.json', A), write('d.json', { ...A, company: { rows: 3, md5: 'a' } })])).toBe(1);
      expect(stderr.mock.calls.map((c) => String(c[0])).join('')).toContain('differ in 1 table(s): company');
    } finally {
      stderr.mockRestore();
      stdout.mockRestore();
    }
  });
});
