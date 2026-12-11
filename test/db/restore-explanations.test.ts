// `pnpm dump:explanations` and `pnpm restore:explanations` against the
// database (issue #100). The restore runs as `loader` through
// LOADER_DATABASE_URL, as the CLI connects, in transactions that are always
// rolled back; the dump's read runs as `reader` through READER_DATABASE_URL
// in its own read-only transaction, which writes nothing. Synthetic orgnrs
// only: the companies are inserted inside the rolled-back transactions.
import { createHash } from 'node:crypto';
import path from 'node:path';
import postgres from 'postgres';
import { afterAll, describe, expect, it } from 'vitest';
import { copyExplanationsOut, dumpTransaction, readExplanations } from '../../scripts/dump-explanations.ts';
import {
  type Digests,
  type DumpFs,
  type ExplanationKey,
  type ExplanationManifest,
  csvKeys,
  groupDigests,
  sameDigests,
} from '../../scripts/explanation-dump-format.ts';
import { headerColumns } from '../../scripts/restore-documents.ts';
import {
  DigestMismatch,
  type ExplanationDump,
  MissingCompanies,
  missingCompanies,
  type Restored,
  restoreExplanations,
  restoreExplanationsInto,
} from '../../scripts/restore-explanations.ts';
import { parseCsv } from '../../scripts/seed-format.ts';
import { copyIn } from '../../scripts/seed-load.ts';
import { setting, supabaseDbUrl } from './db-env.ts';

const A = '999999999';
const B = '999999980';
// Not a company, here or in any seed: the missing-company case.
const ABSENT = '999999972';

const HEX = (c: string): string => c.repeat(64);
const HEADER =
  'orgnr,status,template,slot_ids,filing_year,analysis_digest,prompt_hash,model_id,dataset,sample,batch_id,generated_at';
const CSV = [
  HEADER,
  `${A},explained,"Driftsmarginen er {{driftsmargin.egen}}.",{driftsmargin.egen},2025,${HEX('a')},${HEX('b')},claude-haiku-5-5,full,f,msgbatch_test_1,2026-11-30 12:00:00.123456+00`,
  `${A},explained,"Prøve, med ""sitat"" og
linjeskift {{driftsmargin.egen}}",{driftsmargin.egen},2025,${HEX('a')},${HEX('b')},claude-haiku-5-5,full,t,msgbatch_test_2,2026-11-29 23:30:00+00`,
  `${B},failed,,,2025,${HEX('c')},${HEX('b')},claude-haiku-5-5,full,f,,2026-11-30 13:00:00+00`,
  '',
].join('\n');
const KEYS: ExplanationKey[] = [
  { orgnr: A, sample: false },
  { orgnr: A, sample: true },
  { orgnr: B, sample: false },
];

const loaderUrl = setting('LOADER_DATABASE_URL');
if (loaderUrl === undefined) throw new Error('LOADER_DATABASE_URL is not set; run `pnpm db:roles`');
const readerUrl = setting('READER_DATABASE_URL');
if (readerUrl === undefined) throw new Error('READER_DATABASE_URL is not set; run `pnpm db:roles`');
const sql = postgres(loaderUrl, { max: 1, onnotice: () => {} });
const reader = postgres(readerUrl, { max: 1, onnotice: () => {} });

// The owner, for the one test that alters the table (rolled back): local only.
const ownerUrl = supabaseDbUrl();
if (!['localhost', '127.0.0.1'].includes(new URL(ownerUrl).hostname)) throw new Error('SUPABASE_DB_URL is not a local database');
const owner = postgres(ownerUrl, { max: 1, onnotice: () => {} });

afterAll(async () => {
  await sql.end();
  await reader.end();
  await owner.end();
});

/**
 * The header and the records of `csv` whose orgnr is one of `orgnrs`, as the
 * bytes COPY wrote them: records are split at line ends outside quotes.
 */
function onlyRecordsOf(csv: Buffer, orgnrs: readonly string[]): Buffer {
  const text = csv.toString('utf8');
  const records: string[] = [];
  let start = 0;
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === '"') quoted = !quoted;
    else if (text[i] === '\n' && !quoted) {
      records.push(text.slice(start, i + 1));
      start = i + 1;
    }
  }
  const [header, ...body] = records;
  if (header === undefined) throw new Error('onlyRecordsOf: no header');
  return Buffer.from([header, ...body.filter((r) => orgnrs.some((o) => r.startsWith(`${o},`)))].join(''));
}

class Rollback extends Error {}

/** Runs `body` in a transaction on `client` (loader by default) that is always rolled back; what it returns. */
async function rolledBack<T>(body: (tx: postgres.TransactionSql) => Promise<T>, client: postgres.Sql = sql): Promise<T> {
  let result: T | undefined;
  try {
    await client.begin(async (tx) => {
      result = await body(tx);
      throw new Rollback();
    });
  } catch (error) {
    if (!(error instanceof Rollback)) throw error;
  }
  if (result === undefined) throw new Error('rolledBack: the body returned nothing');
  return result;
}

const companies = async (tx: postgres.TransactionSql): Promise<void> => {
  for (const orgnr of [A, B]) {
    await tx`insert into register.company (orgnr, navn, read_at) values (${orgnr}, 'TEST AS', now()) on conflict (orgnr) do nothing`;
  }
};

const bytes = Buffer.from(CSV);
const columns = headerColumns('explanation.csv', bytes);

/**
 * The manifest of CSV as this database digests it: the rows copied in under
 * a savepoint, digested, and the savepoint rolled back, so the table is as
 * before and the dump can be restored.
 */
async function manifestOf(tx: postgres.TransactionSql): Promise<ExplanationManifest> {
  await tx.unsafe('SAVEPOINT manifest');
  await copyIn(tx, 'explanation', columns, bytes);
  const digests = await groupDigests(tx, columns, KEYS);
  await tx.unsafe('ROLLBACK TO SAVEPOINT manifest');
  return { at: '2026-12-01T12:00:00.000Z', sha256: HEX('d'), ...digests };
}

const dumpOf = (manifest: ExplanationManifest, keys: readonly ExplanationKey[] = KEYS): ExplanationDump => ({
  columns,
  bytes,
  keys,
  manifest,
});

const OLD_EXPRESSION = `select count(*)::int as count, md5(coalesce(string_agg(row_to_json(x)::text, E'\\n' order by orgnr, sample), '')) as md5 from register.explanation x`;

describe('the dump', () => {
  it('the dump reads as reader in a read-only transaction', async () => {
    const [row] = await dumpTransaction(reader, (tx) =>
      tx<{ ro: string; who: string; tz: string }[]>`
        select current_setting('transaction_read_only') as ro, current_user::text as who,
               current_setting('TimeZone') as tz`,
    );
    expect(row).toEqual({ ro: 'on', who: 'reader', tz: 'UTC' });
  });

  it('copies the table with its header as reader', async () => {
    const csv = await dumpTransaction(reader, (tx) => copyExplanationsOut(tx));
    expect(csv.toString('utf8').split('\n')[0]).toBe(HEADER);
  });

  it('the total md5 is the old dump script\'s expression', async () => {
    const [ours, old] = await rolledBack(async (tx) => {
      await companies(tx);
      await copyIn(tx, 'explanation', columns, bytes);
      const digests = await groupDigests(tx, columns);
      await tx.unsafe(`SET LOCAL TimeZone = 'UTC'`);
      const [total] = await tx.unsafe<{ count: number; md5: string }[]>(OLD_EXPRESSION);
      return [digests, total] as const;
    });
    expect(ours.total).toEqual(old);
    expect(ours.groups.reduce((n, g) => n + g.count, 0)).toBe(ours.total.count);
  });

  it('the digests do not depend on the session\'s TimeZone', async () => {
    const [inUtc, inOslo] = await rolledBack(async (tx) => {
      await companies(tx);
      await copyIn(tx, 'explanation', columns, bytes);
      await tx.unsafe(`SET LOCAL TimeZone = 'UTC'`);
      const utc = await tx.unsafe<{ sample: boolean; status: string; count: number; md5: string }[]>(
        `select x.sample, x.status, count(*)::int as count,
                md5(coalesce(string_agg(row_to_json(x)::text, E'\\n' order by x.orgnr, x.sample), '')) as md5
           from register.explanation x where x.orgnr in ('${A}', '${B}')
          group by x.sample, x.status order by x.sample, x.status`,
      );
      await tx.unsafe(`SET LOCAL TimeZone = 'Europe/Oslo'`);
      const oslo = await groupDigests(tx, columns, KEYS);
      return [utc.map((g) => ({ ...g })), oslo] as const;
    });
    expect(inUtc).toHaveLength(3);
    expect(inOslo.groups).toEqual(inUtc);
  });
});

describe('the dump, review fixes', () => {
  // P6: the read pnpm dump:explanations runs, as reader.
  it('readExplanations reads as reader in one read-only repeatable-read snapshot, its count the csv\'s rows', async () => {
    const settings: { ro: string; iso: string; who: string }[] = [];
    const read = await readExplanations(reader, async (tx) => {
      settings.push(
        ...(await tx<{ ro: string; iso: string; who: string }[]>`
          select current_setting('transaction_read_only') as ro, current_setting('transaction_isolation') as iso,
                 current_user::text as who`),
      );
    });
    expect(settings).toEqual([{ ro: 'on', iso: 'repeatable read', who: 'reader' }]);
    const rows = parseCsv(read.csv.toString('utf8'));
    expect(rows[0]?.join(',')).toBe(HEADER);
    expect(read.digests.total.count).toBe(rows.length - 1);
  });

  // P7: the dump's own CSV and digests, restored.
  it('the dump\'s own csv and digests of the synthetic rows restore with the same digests', async () => {
    const [manifest, restored] = await rolledBack(async (tx) => {
      await companies(tx);
      await tx.unsafe('SAVEPOINT dumped');
      await copyIn(tx, 'explanation', columns, bytes);
      const csv = onlyRecordsOf(await copyExplanationsOut(tx), [A, B]);
      const header = headerColumns('explanation.csv', csv);
      const keys = csvKeys(parseCsv(csv.toString('utf8')));
      const digests = await groupDigests(tx, header, keys);
      await tx.unsafe('ROLLBACK TO SAVEPOINT dumped');
      const m: ExplanationManifest = { at: '2026-12-01T12:00:00.000Z', sha256: HEX('d'), ...digests };
      const d = await restoreExplanationsInto(tx, { columns: header, bytes: csv, keys, manifest: m });
      return [m, d] as const;
    });
    expect(manifest.total.count).toBe(3);
    expect(sameDigests(restored, manifest)).toBe(true);
  });

  // P3: a column added after the dump does not change the restored rows' digests.
  it('a dump taken before a column was added restores with the manifest\'s digests (owner, rolled back)', async () => {
    const [manifest, restored] = await rolledBack(async (tx) => {
      await companies(tx);
      const m = await manifestOf(tx);
      await tx.unsafe('ALTER TABLE register.explanation ADD COLUMN review_100_added text');
      const d = await restoreExplanationsInto(tx, dumpOf(m));
      return [m, d] as const;
    }, owner);
    expect(manifest.total.count).toBe(3);
    expect(sameDigests(restored, manifest)).toBe(true);
  });
});

describe('restoreExplanationsInto', () => {
  it('restores the rows and their group digests match the manifest', async () => {
    const [manifest, restored, who] = await rolledBack(async (tx) => {
      await companies(tx);
      const m = await manifestOf(tx);
      const d = await restoreExplanationsInto(tx, dumpOf(m));
      const [user] = await tx<{ who: string }[]>`select current_user::text as who`;
      return [m, d, user?.who] as const;
    });
    expect(who).toBe('loader');
    expect(manifest.total.count).toBe(3);
    expect(manifest.groups.map((g) => [g.sample, g.status, g.count])).toEqual([
      [false, 'explained', 1],
      [false, 'failed', 1],
      [true, 'explained', 1],
    ]);
    const digests: Digests = { total: restored.total, groups: restored.groups };
    expect(digests).toEqual({ total: manifest.total, groups: manifest.groups });
  });

  it('counts the dump\'s orgnrs missing from register.company', async () => {
    const [absentStored, counted, thrown] = await rolledBack(async (tx) => {
      await tx`insert into register.company (orgnr, navn, read_at) values (${A}, 'TEST AS', now()) on conflict (orgnr) do nothing`;
      const [absent] = await tx<{ n: number }[]>`select count(*)::int as n from register.company where orgnr in (${B}, ${ABSENT})`;
      const keys: ExplanationKey[] = [...KEYS, { orgnr: ABSENT, sample: false }];
      const n = await missingCompanies(tx, keys);
      let error: unknown;
      try {
        await restoreExplanationsInto(tx, dumpOf({ at: '2026-12-01T12:00:00.000Z', sha256: HEX('d'), total: { count: 0, md5: HEX('0').slice(0, 32) }, groups: [] }, keys));
      } catch (caught) {
        error = caught;
      }
      return [absent?.n, n, error] as const;
    });
    expect(absentStored).toBe(0);
    expect(counted).toBe(2);
    expect(thrown).toBeInstanceOf(MissingCompanies);
    expect((thrown as MissingCompanies).count).toBe(2);
  });

  // Story 5.9 (L553): the pre-insert count says no company is missing, but the
  // insert itself meets a missing one (in the CLI, a company deleted between
  // the count and the insert). Here the dump's keys leave out B, whose row the
  // bytes hold, and B is not stored: the insert raises 23503, read as
  // MissingCompanies with no count. No query runs after it, since the
  // transaction is then aborted; it is rolled back as a whole.
  it('a 23503 from the insert itself is MissingCompanies with no count', async () => {
    const thrown = await rolledBack(async (tx) => {
      await tx`insert into register.company (orgnr, navn, read_at) values (${A}, 'TEST AS', now()) on conflict (orgnr) do nothing`;
      const keys: ExplanationKey[] = KEYS.filter((key) => key.orgnr === A);
      expect(keys).toHaveLength(2);
      const manifest: ExplanationManifest = { at: '2026-12-01T12:00:00.000Z', sha256: HEX('d'), total: { count: 0, md5: HEX('0').slice(0, 32) }, groups: [] };
      return restoreExplanationsInto(tx, dumpOf(manifest, keys)).then(
        () => 'restored' as const,
        (error: unknown) => error,
      );
    });
    expect(thrown).toBeInstanceOf(MissingCompanies);
    expect((thrown as MissingCompanies).count).toBeUndefined();
  });

  // Story 5.5b, decision 6: the seed holds the full run's rows, so a dump taken after the run holds them too.
  it('a row identical to the stored one is skipped', async () => {
    const [manifest, first, second, partly, count] = await rolledBack(async (tx) => {
      await companies(tx);
      const m = await manifestOf(tx);
      await tx.unsafe('SAVEPOINT once');
      const once = await restoreExplanationsInto(tx, dumpOf(m));
      // The same dump again: every row is stored as it is, so every row is skipped.
      const twice = await restoreExplanationsInto(tx, dumpOf(m));
      await tx.unsafe('ROLLBACK TO SAVEPOINT once');
      // One row stored as the seed would hold it: that one is skipped, the other two inserted.
      const [header, first, ...rest] = CSV.split('\n');
      expect([header, first]).toEqual([HEADER, expect.stringMatching(new RegExp(`^${A},explained,`))]);
      expect(rest).toHaveLength(4);
      await copyIn(tx, 'explanation', columns, Buffer.from(`${HEADER}\n${first ?? ''}\n`));
      const some = await restoreExplanationsInto(tx, dumpOf(m));
      const [stored] = await tx<{ n: number }[]>`select count(*)::int as n from register.explanation where orgnr in (${A}, ${B})`;
      return [m, once, twice, some, stored?.n] as const;
    });
    expect([first.inserted, first.skipped]).toEqual([3, 0]);
    expect([second.inserted, second.skipped]).toEqual([0, 3]);
    expect(sameDigests(second, manifest)).toBe(true);
    expect([partly.inserted, partly.skipped]).toEqual([2, 1]);
    expect(sameDigests(partly, manifest)).toBe(true);
    expect(count).toBe(3);
  });

  // Review fix: step 7 after a seed that holds explanations: the seeded full-run explained and failed rows are in the
  // dump too and skipped as identical; the dump's sample row is inserted; the command prints those counts.
  it('after a seed with explanations, the seeded rows are skipped and the sample row inserted, with the counts printed', async () => {
    const [restored, code, out, err, stored] = await rolledBack(async (tx) => {
      await companies(tx);
      const m = await manifestOf(tx);
      // The seed's rows: A's full-run explained row and B's failed row, not A's sample row.
      const records = CSV.split('\n');
      expect(records).toHaveLength(6);
      expect(records[1]).toMatch(new RegExp(`^${A},explained,.*,f,`));
      expect(records[4]).toMatch(new RegExp(`^${B},failed,.*,f,`));
      await copyIn(tx, 'explanation', columns, Buffer.from(`${HEADER}\n${records[1] ?? ''}\n${records[4] ?? ''}\n`));
      // The CLI's own path, on this transaction: a dump directory held in memory.
      const dir = path.resolve('/repo', 'dump');
      const files = new Map<string, Buffer>([
        [path.join(dir, 'manifest.json'), Buffer.from(JSON.stringify({ ...m, sha256: createHash('sha256').update(bytes).digest('hex') }))],
        [path.join(dir, 'explanation.csv'), bytes],
      ]);
      const fs: DumpFs = {
        exists: (file) => file === dir || files.has(file),
        isDirectory: (file) => file === dir,
        list: () => [],
        readFile: (file) => files.get(file) ?? Buffer.alloc(0),
      };
      let result: Restored | undefined;
      const lines: string[] = [];
      const errors: string[] = [];
      const exit = await restoreExplanations(['dump'], {
        root: '/repo',
        setting: () => 'postgresql://loader:x@127.0.0.1:54322/postgres',
        fs,
        openDb: () => ({
          restore: async (dump) => {
            result = await restoreExplanationsInto(tx, dump);
            return result;
          },
          end: async () => {},
        }),
        out: (line) => lines.push(line),
        err: (line) => errors.push(line),
      });
      const [n] = await tx<{ n: number }[]>`select count(*)::int as n from register.explanation where orgnr in (${A}, ${B})`;
      return [result, exit, lines, errors, n?.n] as const;
    });
    expect(code).toBe(0);
    expect(err).toEqual([]);
    expect([restored?.inserted, restored?.skipped]).toEqual([1, 2]);
    expect(out).toContain('restore: restored dump as loader: 1 rows inserted, 2 identical to the stored row, skipped.');
    expect(stored).toBe(3);
  });

  it('a stored key with another row still fails with 23505', async () => {
    const code = await rolledBack(async (tx) => {
      await companies(tx);
      const m = await manifestOf(tx);
      // A's full-run row stored with another batch: the same key, another row.
      const [header, first] = CSV.split('\n');
      const other = (first ?? '').replace('msgbatch_test_1', 'msgbatch_test_9');
      expect(other).not.toBe(first);
      await copyIn(tx, 'explanation', columns, Buffer.from(`${header ?? ''}\n${other}\n`));
      await tx.unsafe('SAVEPOINT again');
      try {
        await restoreExplanationsInto(tx, dumpOf(m));
        return 'restored over another row';
      } catch (error) {
        await tx.unsafe('ROLLBACK TO SAVEPOINT again');
        return String((error as { code?: unknown }).code);
      }
    });
    expect(code).toBe('23505');
  });

  it('rows that differ from the manifest roll back', async () => {
    const thrown = await rolledBack(async (tx) => {
      await companies(tx);
      const m = await manifestOf(tx);
      const [first, ...rest] = m.groups;
      if (first === undefined) throw new Error('no group');
      const altered: ExplanationManifest = { ...m, groups: [{ ...first, md5: HEX('e').slice(0, 32) }, ...rest] };
      await tx.unsafe('SAVEPOINT mismatch');
      try {
        await restoreExplanationsInto(tx, dumpOf(altered));
        return 'restored';
      } catch (error) {
        await tx.unsafe('ROLLBACK TO SAVEPOINT mismatch');
        return error;
      }
    });
    expect(thrown).toBeInstanceOf(DigestMismatch);
  });
});
