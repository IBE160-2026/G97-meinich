---
title: 'Issue #100: Restore the explanation rows after pnpm seed'
type: 'chore'
created: '2026-12-01'
status: 'done'
baseline_commit: '0a713d694e164da213eda14223f6e338482a0331'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-4-retro-2026-12-01.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** `pnpm seed` truncates `register.explanation` (`scripts/seed-load.ts:244`), and the committed seed holds no explanation until Story 5.5b (`scripts/seed-export.ts:151`, `WHERE false`). Run 464's 4 573 full-run rows and 39 sample rows cost a model run to make. Putting them back after full verification has relied on uncommitted scratch scripts (Epic 4 retro X2, action 4), and 4.1 lost its 20 sample rows this way.

**Approach:** Add two committed commands in the shape of `pnpm restore:documents`:
- `pnpm dump:explanations` writes the table to a new local dump, with counts and checksums. It refuses a dump that could take the place of a better one.
- `pnpm restore:explanations [dir]` inserts a dump back as `loader` in one transaction, and checks the result against the dump.

AGENTS.md "Full verification" and the README name both.

## Decisions (Meinich, checkpoint 1, 2026-12-01)

1. **Format.**
   - CSV with a header. The dump writes it with `COPY (select … order by orgnr, sample) TO STDOUT (FORMAT csv, HEADER)`.
   - The restore reads it with `copyIn` (`scripts/seed-load.ts:110`), taking the column list from the file's own header.
   - The four JSON dumps under `.local/` stay untouched as reserves. The restore reads only the new format.
2. **Directories.**
   - Each dump is written to `.local/explanation-dumps/<UTC yyyymmddThhmmssZ>/`, holding `explanation.csv` and `manifest.json`.
   - The root is created recursively, but the dump's own directory is created non-recursively, so a directory that already exists is refused. Files are opened with `wx`.
   - The manifest holds:
     - `at`;
     - the CSV's sha256;
     - `count` and `md5` for the total and for each (sample, status) group.
   - The md5 is the old scratch script's expression, run in UTC: `md5(coalesce(string_agg(row_to_json(x)::text, E'\n' order by orgnr, sample), ''))`. This keeps the total comparable with the 4.3b and 4.4 manifests.
   - Restore without a named directory uses the dump whose manifest has the latest `at`.
   - Before connecting, restore always prints the directory it uses and the manifest's count.
3. **The dump's guards.**
   - An empty table is always refused; no flag overrides it.
   - Fewer rows than the newest dump are refused unless `--allow-fewer` is given.
   - A table whose total md5 equals the newest dump's writes nothing, names that dump, and exits 0.
   - A manifest under the root that cannot be read or parsed makes the dump refuse.
4. **The restore.**
   - It writes as `loader`, with no new grant.
   - Before connecting, it checks the CSV's sha256 against the manifest.
   - In one transaction, in this order:
     1. It counts the dump's orgnrs that are missing from `register.company`. If any are missing, it rolls back and says "N orgnr in the dump are not in register.company; run `pnpm seed` (and the step that loaded them) first". The message gives the count only, never an orgnr. A 23503 from the copy itself gets the same message, without a count.
     2. It runs the COPY. A 23505 rolls everything back and says to run `pnpm seed` first.
     3. It recomputes count and md5 per (sample, status) over the restored keys and rolls back on any difference from the manifest.
   - It then prints each group's count and md5, and the total.
5. **Scope of the dump.**
   - Only `register.explanation`, read as `reader` (`READER_DATABASE_URL`) in a read-only transaction.
   - `pnpm seed` truncates only `register` (`registerTables`, `seed-load.ts:62`) and never touches `run.explain_batch`.
6. **`pnpm explain --plan --all`** is its own line in AGENTS.md step 7, after both restores. The restore does not run it.
7. **Docs.**
   - AGENTS.md:
     - "Full verification": step 3 starts with `pnpm dump:explanations`.
     - Step 7 runs `pnpm restore:explanations` after `restore:documents`, then `pnpm explain --plan --all`.
     - "Things not to do" names both commands.
     - The stack paragraph gets one sentence.
   - README: a short paragraph under "Explanations". The rows stay local until 5.5b. A fresh clone has none and needs none, and restore without a dump says so and exits 0. "until Story 5.5" (`README.md:213`) becomes "5.5b".
8. **5.5b.** Once the seed holds explanations, restore rolls back on 23505 for keys already seeded. This is recorded in `deferred-work.md` with 5.5b as owner.
9. **Time zone (approval, 2026-12-01).** The md5 reads `row_to_json` over `timestamptz`, which depends on the session's TimeZone. Both the dump's and the restore's transactions `SET LOCAL TimeZone = 'UTC'` before any digest or COPY. A matrix row checks it.
10. **READER_DATABASE_URL list (approval, 2026-12-01).** AGENTS.md lists the scripts that read it. `test/reader-url.test.ts` checks only `src/` and Next.js config files and holds no script list. `scripts/dump-explanations.ts` is therefore added to AGENTS.md's list only, and no test can fail on it.

## Boundaries & Constraints

**Always:**
- The dump only reads. The restore only inserts. Neither deletes, updates or truncates a row, and neither deletes or overwrites a file.
- Output is totals only. No orgnr, text or classification is printed, in particular none from the 845 labelled-set companies.
- A host other than `localhost` or `127.0.0.1` is refused before any file is read or written.
- Database tests write only inside transactions they roll back.
- Every subagent prompt carries the row rule: rows change only through `pnpm seed`, `pnpm restore:documents` and `pnpm restore:explanations`, and anything else is asked of Meinich first.

**Never:**
- No model call, and no use of `ANTHROPIC_API_KEY`.
- No migration and no grant change.
- No change to `pnpm seed`, `seed:export` or `explain`.
- No existing dump under `.local/` is touched.
- No push.

## I/O & Edge-Case Matrix

D = `test/dump-explanations.test.ts`, R = `test/restore-explanations.test.ts`, DB = `test/db/restore-explanations.test.ts`. The DB tests run as `loader` or `reader` in rolled-back transactions.

| Guard | Input / State | Expected | Test that fails without the guard |
|---|---|---|---|
| empty table | 0 rows | exit 1; no directory | D "refuses an empty table, even with --allow-fewer" |
| fewer rows | fewer than the newest manifest | exit 1 without the flag; written with `--allow-fewer` | D "refuses fewer rows than the newest dump" / "--allow-fewer writes the smaller dump" |
| identical | total md5 = the newest dump's | exit 0, names it; no directory | D "an identical table writes no new dump" |
| bad manifest | unparseable manifest under root | exit 1; nothing written | D "refuses when a manifest under the root cannot be read" |
| no overwrite | target directory exists | exit 1; existing files byte-identical | D "never writes into an existing directory" |
| local host (dump) | `READER_DATABASE_URL` host elsewhere | exit 1; no connection | D "refuses a host other than localhost and 127.0.0.1" |
| happy dump | 3 rows, 2 groups | csv + manifest (sha256, total, groups); stdout totals only, no orgnr | D "writes explanation.csv and manifest.json and prints totals only" |
| read-only | dump transaction | `transaction_read_only` on, as reader | DB "the dump reads as reader in a read-only transaction" |
| md5 continuity | rows in a transaction | `groupDigests` total = old expression | DB "the total md5 is the old dump script's expression" |
| fresh clone | no root, no dir named | exit 0, says so; no connection | R "a fresh clone has no dump: exit 0, nothing opened" |
| named missing | named dir absent | exit 1 | R "a named directory that is missing exits 1" |
| default choice | two dumps | latest `at` used; dir and count printed before `openDb` | R "uses the newest dump and names it before connecting" |
| sha256 | CSV altered | exit 1; no connection | R "refuses a csv whose sha256 differs from the manifest" |
| local host (restore) | `LOADER_DATABASE_URL` elsewhere | exit 1; no connection | R "refuses a host other than localhost and 127.0.0.1" |
| missing company | orgnr not in `register.company` | rollback; count only, no orgnr | R "a missing company rolls back with its count, never an orgnr"; DB "counts the dump's orgnrs missing from register.company" |
| key already stored | restore twice | 23505 → rollback, "run pnpm seed first" | R "a stored key rolls back and says to run pnpm seed first"; DB "a second restore of the same rows fails with 23505" |
| digest mismatch | manifest md5 ≠ restored rows | rollback, exit 1 | DB "rows that differ from the manifest roll back"; R "a digest mismatch exits 1" |
| happy restore | valid dump | rows in; count + md5 per (sample, status) printed | DB "restores the rows and their group digests match the manifest"; R "prints count and md5 per group and the total" |
| UTC | session TimeZone `Europe/Oslo` before the call | group digests equal those computed in UTC | DB "the digests do not depend on the session's TimeZone" |

</frozen-after-approval>

## Code Map

- `scripts/restore-documents.ts` -- the model. Import `assertLocal` and `headerColumns`; do not change them. Copy the `Refusal`, injected-deps and 23505 patterns.
- `scripts/seed-load.ts:110` `copyIn` -- COPY FROM. Takes `register.<table>`.
- `scripts/seed-export.ts:121` -- `sql.unsafe(query).readable()` for COPY TO STDOUT.
- `scripts/seed-format.ts:414` `parseCsv` -- reads the keys (orgnr, sample) from the CSV for the missing-company count and the digest check.
- `scripts/run-ingest.ts` `setting` -- `.env` values.
- `test/restore-documents.test.ts`, `test/db/restore-documents.test.ts` -- test shape. Rolled-back `loader` transaction; company `999999999` inserted in it.
- `.local/scratch-4.4/explanation-run-dump.mts` -- the md5 expression to keep.
- Live constraints: PK (orgnr, sample); FK orgnr → `register.company`; `explanation_batch_check`. No trigger, and no FK to `run`.

## Tasks & Acceptance

**Execution:**
- [x] `scripts/explanation-dump-format.ts` -- the manifest type, the reader and parser of `manifest.json`, `groupDigests(tx, keys?)` (the md5 SQL), and `newestDump(root)` -- shared by both commands.
- [x] `scripts/dump-explanations.ts` + `test/dump-explanations.test.ts` -- the dump with injected deps; its guards D1–D6.
- [x] `scripts/restore-explanations.ts` + `test/restore-explanations.test.ts` -- the restore with injected deps; `restoreExplanationsInto(tx, dump)`, which counts missing companies, copies and checks the digests.
- [x] `test/db/restore-explanations.test.ts` -- the DB rows of the matrix.
- [x] `package.json` -- `dump:explanations`, `restore:explanations`.
- [x] `AGENTS.md`, `README.md` -- decision 7.
- [ ] Verification and the guard-removal report in Implementation Notes.

**Acceptance Criteria:**
- Given the live table, when `pnpm dump:explanations` runs, then a new directory holds 4 612 rows with total md5 `6e19c00fffebe8ec33351cfef22e34ae`.
- Given full verification in AGENTS.md order (`pnpm seed` twice, `restore:documents`, `restore:explanations`), then count and md5 per (sample, status) equal the dump's. `pnpm explain --plan --all` then reports `unchanged` 4 257 and `failed_unchanged` 316.
- Given each guard of the matrix removed in turn, then its named test fails. The report shows the output.

## Implementation Notes

- Reserve copy before any change, taken 2026-12-01 with `.local/scratch-4.4/explanation-run-dump.mts` into `.local/explanation-reserve-100/`. It holds explanation 4 612 rows, md5 `6e19c00fffebe8ec33351cfef22e34ae`, and explain_batch 8 rows, md5 `e90a423e8147f47cc92817ac44b2aa0c`. Both are identical to `.local/explanation-run-4.4/manifest.json`.
- Live split, read as owner: not sample, 4 257 explained and 316 failed; sample, 38 explained and 1 failed.

### Implementation report (implementation subagent, 2026-12-01)

Commits on `story/100-restore-explanations`, not pushed: `be1a70d` (format module), `e040bc9` (dump and its tests), `2c58a95` (restore and its tests), `f936f6d` (database tests; `groupDigests` fix), `d6369be` (package.json), `ef2a35f` (AGENTS.md, README), `804d3fd` (review fix to the newest-dump test), then this report.

**Not run, by Meinich's rules for this task:** `pnpm seed`, `seed:export`, `restore:documents`, `db:reset`, `pnpm dump:explanations` and `pnpm restore:explanations` against the live database, e2e, and `pnpm explain --plan --all`. The first two acceptance criteria (the live dump's 4 612 rows and md5, full verification with the plan counts) are the main session's.

**What was run:**
- `pnpm check:pins`, `check:env`, `lint`, `typecheck`: clean.
- `pnpm test --maxWorkers=2`: 122 files, 2 776 tests passed.
- `pnpm test:db`: 260 passed, 1 failed: `test/db/derive.test.ts` "rebuilds exactly the rows the table held" (`{ rows: 1419, differing: 2537 }` against `{ rows: 2537, differing: 0 }`). Nothing on this branch touches `scripts/derive.ts`, `src/` or that test (`git diff 0a713d6 --stat -- src scripts/derive.ts test/db/derive.test.ts` is empty); the local database holds the step-7 state (documents restored), not the state after step 3's `pnpm seed` that step 4 runs against. Left for the main session's full verification.
- Read only, as `reader` in `dumpTransaction` (`.local/scratch-100/live-digests.mts`, `live-keys.mts`; no file or row written): `groupDigests` over the live table, with the session's TimeZone set to `Europe/Oslo` first, gives 4 612 rows and total md5 `6e19c00fffebe8ec33351cfef22e34ae`, the reserve's; groups not sample explained 4 257 `f5c0f4d4a131bab661efb3a9c68b06b8`, failed 316 `69e74d3ce6879057e8fe1cb24730f0c4`, sample explained 38 `69ee7fcad947e81d691cb80f7ed482ad`, failed 1 `c527048cb72624a2d2e88353b184d573`. `copyExplanationsOut` gives 3 462 483 bytes with 12 header columns; `csvKeys` reads 4 612 keys from it, and `groupDigests` over those keys gives the same total md5. The live table was read as owner after `pnpm test:db`: still 4 612 rows, md5 `6e19c00f…`.

**Guard removal** (`.local/scratch-100/guards.py`: each guard replaced in turn, its named test run, the file restored). Every row failed its named test, after one fix:

| Guard removed | Failing test |
|---|---|
| empty table (`if (false) throw`) | D "refuses an empty table, even with --allow-fewer" |
| fewer rows | D "refuses fewer rows than the newest dump" |
| `&& !allowFewer` | D "--allow-fewer writes the smaller dump" |
| identical md5 | D "an identical table writes no new dump" |
| an unreadable manifest skipped instead of refused | D "refuses when a manifest under the root cannot be read" |
| `mkdir(dir, true)` | D "never writes into an existing directory" |
| `local()` on READER_DATABASE_URL | D "refuses a host other than localhost and 127.0.0.1" (3 cases) |
| manifest written with `groups: []` | D "writes explanation.csv and manifest.json and prints totals only" |
| `read only` dropped from the dump's `begin` | DB "the dump reads as reader in a read-only transaction" (`ro: 'off'`) |
| separator `E','` in the digest | DB "the total md5 is the old dump script's expression" (md5 `cc06136f…` against `8d25e73d…`) |
| `SET LOCAL TimeZone = 'UTC'` in `groupDigests` | DB "the digests do not depend on the session's TimeZone" |
| fresh-clone early exit | R "a fresh clone has no dump: exit 0, nothing opened" |
| named-directory check | R "a named directory that is missing exits 1" |
| newest by `at` → the first directory | R "uses the newest dump and names it before connecting" (**passed at first**, see below) |
| the "using" line before connecting | R "uses the newest dump…", R "prints count and md5 per group and the total" |
| sha256 check | R "refuses a csv whose sha256 differs from the manifest" |
| `assertLocal` on LOADER_DATABASE_URL | R "refuses a host other than localhost and 127.0.0.1" (3 cases), R "the CLI refuses a remote host and exits 1" |
| the MissingCompanies message | R "a missing company rolls back with its count, never an orgnr", R "a foreign-key failure from the copy…" |
| the missing-company count before the copy | DB "counts the dump's orgnrs missing from register.company" |
| the 23505 message | R "a stored key rolls back and says to run pnpm seed first" |
| the DigestMismatch message | R "a digest mismatch exits 1" |
| the digest comparison in `restoreExplanationsInto` | DB "rows that differ from the manifest roll back" |
| the printed group lines | R "prints count and md5 per group and the total" |

- **A guard that first passed with it removed:** "uses the newest dump" passed with `newestDump` reduced to the first directory, because the test's newest manifest sat in the directory that sorts first. Fixed in `804d3fd`: three dumps, the newest in the middle; the first-name and the last-name variants now both fail.
- DB "a second restore of the same rows fails with 23505" has no code guard to remove: the 23505 is the primary key's. The code that acts on it is the R row above.

**Changes the spec did not ask for, each with why:**
- The dump's transaction is `isolation level repeatable read read only`, not only read only: the digests and the COPY are two statements, and under read committed a write between them would give a manifest that does not describe its CSV (the restore would then roll back on the digest). `scripts/seed-export.ts` uses the same mode.
- A directory under the root without `manifest.json` refuses both commands, as an unreadable manifest does: it is an incomplete dump (the CSV is written before the manifest), and skipping it could let an older dump look newest. Nothing is deleted; the message says to inspect it.
- `groupDigests` sends the keys' `sample` values as text and casts them in SQL: with a boolean array, postgres.js 3.4.9 failed with "cannot cast type boolean to boolean[]" (first run of the DB tests).
- A 23503 from the copy prints "Some orgnr in the dump are not in register.company; …", the same message with "Some" in place of the count.
- `parseManifest` also refuses a manifest whose groups do not sum to its total, an `at` that is not UTC, and a malformed md5 or sha256.
- AGENTS.md step 7 is written as three sub-bullets (restore:documents, restore:explanations, explain --plan --all) so the plan is its own line inside step 7 (decision 6); the "Things not to do" rule now names `pnpm dump:explanations` for the dump.
- The `assertLocal` message reads "restores only into a local database" for the dump too, since `assertLocal` is imported unchanged. (Changed by review P5, below.)

### Review fixes (implementation subagent, 2026-12-01)

These are commits `9c5c3e9` (code and tests) and `ef5a84a` (AGENTS.md step 3). Only the tests covering the edited files were run:
- `test/dump-explanations.test.ts` and `test/restore-explanations.test.ts`: 35 passed.
- `test/db/restore-explanations.test.ts`: 11 passed.
- `typecheck` and `eslint` on the edited files: clean.

After the DB tests, the live table (read as owner) still held 4 612 rows with md5 `6e19c00f…`, and no `review_100%` column existed.

- **P1:** the dump writes into `.<name>.partial`, created without recursive and filled with `wx`, then renames it to `<name>`. It refuses if `<name>` exists, both before and after the write. `newestDump` skips names that start with ".". A failed write says "the partial directory … is left behind, nothing deleted", and the refusal prefix is now "no dump written".
- **P2:** an identical md5 exits 0 only when the newest dump's CSV exists and has its manifest's sha256. Otherwise the dump writes a new dump and says "but its explanation.csv is missing" or "has sha256 …, not its manifest's".
- **P3:** `groupDigests(tx, columns, keys?)` reads `row_to_json` over `(select <columns> from register.explanation) x`.
  - The dump passes its CSV's header, and the restore passes the dump's header.
  - The OLD_EXPRESSION test still passes with the full header in table order.
- **P5:** `local()` turns the message into "dumps only from a local database (localhost or 127.0.0.1) …". The unset-URL case got its own test, since its message has no host wording.
- **P6:** `readExplanations(sql, probe?)` is exported and used by `readerDb`. `probe` runs inside the transaction. The digests are taken after the COPY, over its header.
- **P7:** a DB round trip covers the dump's own `copyExplanationsOut` CSV and its digests. The CSV is restricted to the synthetic orgnrs' records, split at line ends outside quotes, with the header kept.
- **P8:** new tests cover:
  - a dump directory without `manifest.json`: the dump refuses, and the restore refuses for both the newest and a named directory, with no `openDb`;
  - a dump without `explanation.csv`: the restore refuses;
  - a hidden partial directory: the restore skips it;
  - `parseManifest` refusing groups that do not sum to the total.
- **P4:** AGENTS.md step 3 runs `pnpm dump:explanations` when `register.explanation` holds rows. The step says it refuses an empty table, and that there is then nothing to keep.

**Guard removal for the new guards** (`.local/scratch-100/guards2.py`; each file was restored after its run):

| Guard removed | Failing test and output |
|---|---|
| P1: `const partial = dir;` | "a failed manifest write leaves no dump directory and blocks no later dump or restore". It expected the partial directory `.20261201T123456Z.partial` in the message and received `…\20261201T123456Z is left behind`. Four other dump tests also fail, because the pre-rename existence check then trips on every write. |
| P2: `if (intact === true \|\| intact !== true)` | Both "an identical table whose newest dump lost its csv / has a changed csv writes a new dump and says why". Received "…(3 rows, md5 aaaa…); nothing written." |
| P3: `rows = register.explanation x` | "a dump taken before a column was added restores with the manifest's digests (owner, rolled back)". `Error: the restored rows differ from the manifest: 3 rows, md5 5682d477…; the manifest 3 rows, md5 a61580d7…` |
| P5: `.message` without the replace | "refuses a host other than localhost and 127.0.0.1" (2 cases). Received "restores only into a local database (localhost or 127.0.0.1), not db.example.com (READER_DATABASE_URL)" |
| P6: `sql.begin('read only', …)` | "readExplanations reads as reader in one read-only repeatable-read snapshot, its count the csv's rows". Expected `iso: "repeatable read"`, received `iso: "read committed"` |

### Full verification (BMAD session, 2026-12-01)

Run in AGENTS.md order with the new commands. Logs are in `.local/scratch-100/verify/`. Counts and md5 were read as owner in UTC with `.local/scratch-100/groups.mts`, read only. Totals only.

| Step | Result |
|---|---|
| 1. pins, env, lint, typecheck | pass |
| 2. `pnpm test --maxWorkers=2` | 122 files, 2 785 tests passed |
| 3. `pnpm dump:explanations` | wrote `.local/explanation-dumps/20261201T202112Z/`: 4 612 rows, total md5 `6e19c00fffebe8ec33351cfef22e34ae`, CSV sha256 `2a7d8e56…` |
| 3. dump again | "identical to …20261201T202112Z …; nothing written", exit 0 |
| 3. `pnpm seed` twice, `seed:export` | exit 0. `git status seed/` is empty. `register.explanation` 0 rows, `register.document` 1 595 |
| 3. dump on the empty table | "refused, no dump written: register.explanation is empty", exit 1, no new directory |
| 4. `pnpm test:db` | 26 files, 264 tests passed. `derive.test.ts`, which failed for the implementation subagent with the database in the after-restore state, passes after seed. |
| 4. `pnpm test:ingest` | 392 passed |
| 5. `pnpm build`, `check:routes` | pass |
| 6. e2e | `chromium` 211 passed; `db-down` 7 passed; `synthetic --no-deps` 44 passed. The first attempt was stopped by Claude Code for low memory and re-run whole after Meinich freed memory. |
| 7. `pnpm restore:documents` | documents 2 785, columns 5 556, fingerprints 2 537, classification rows 10 371 |
| 7. `pnpm restore:explanations` (no directory) | "using .local/explanation-dumps/20261201T202112Z (4612 rows, …)" printed before connecting; restored; exit 0 |
| 7. `pnpm explain --plan --all` | run.step2 id 570: `unchanged` 4 257, `failed_unchanged` 316, stale none, would send 0 (as plan run 528) |

Count and md5 per (sample, status), before `pnpm seed` and after the restore (identical):

| Group | Rows | md5 |
|---|---|---|
| full run, explained | 4 257 | `f5c0f4d4a131bab661efb3a9c68b06b8` |
| full run, failed | 316 | `69e74d3ce6879057e8fe1cb24730f0c4` |
| sample, explained | 38 | `69ee7fcad947e81d691cb80f7ed482ad` |
| sample, failed | 1 | `c527048cb72624a2d2e88353b184d573` |
| total | 4 612 | `6e19c00fffebe8ec33351cfef22e34ae` |

No model call was made, and no row was deleted or changed except by `pnpm seed`, `restore:documents`, `restore:explanations`, the derive that `restore:documents` runs, and the run records of `derive` and `--plan`.

## Spec Change Log

### 2026-12-01 — Meinich, before push, recommended by the review session

The frozen I/O matrix is not edited. The changes and guards below come in addition to its rows.

**Changes the spec did not ask for (implementation subagent), accepted:**
1. **Repeatable read.** The dump's transaction is `isolation level repeatable read read only`. The CSV and its digests are two statements, and under read committed a write between them would give a manifest that does not describe its CSV. `scripts/seed-export.ts` uses the same mode.
2. **No manifest refuses.** A directory under the root without `manifest.json` refuses both commands, as an unreadable manifest does. It is an incomplete dump, and skipping it could make an older dump look newest. (After P1 a failed write leaves only a hidden partial directory, which both commands skip.)
3. **Samples sent as text.** `groupDigests` sends the keys' `sample` values as text and casts them in SQL. With a boolean array, postgres.js 3.4.9 failed with "cannot cast type boolean to boolean[]".
4. **"Some" in place of a count.** A 23503 from the copy prints "Some orgnr in the dump are not in register.company; …". Decision 4 asks for the same message without a count, and a sentence needs a subject.
5. **Stricter manifest checks.** `parseManifest` also refuses groups that do not sum to the total, an `at` that is not UTC, and a malformed md5 or sha256. A manifest that contradicts itself cannot be trusted for the "fewer" or "identical" guards.
6. **AGENTS.md wording.** Step 7 is three sub-bullets, so the plan is its own line (decision 6). "Things not to do" names `pnpm dump:explanations` as the dump step.
7. **The host wording.** The dump's host refusal first reused `assertLocal`'s "restores only into a local database". Corrected by P5 below.

**Guards added by the review fixes P1–P8 (Review Triage Log), each with its test:**

| Guard | Test that fails without it |
|---|---|
| P1: both files go into a hidden `.<name>.partial` directory, renamed when both are written; `newestDump` skips hidden names; the refusal names the partial directory | `test/dump-explanations.test.ts` "a failed manifest write leaves no dump directory and blocks no later dump or restore"; `test/restore-explanations.test.ts` "skips a hidden partial directory a failed dump left behind" |
| P2: "identical, nothing written" only when the newest dump's CSV exists with its manifest's sha256; otherwise a new dump, saying why | `test/dump-explanations.test.ts` "an identical table whose newest dump lost its csv writes a new dump and says why", "an identical table whose newest dump has a changed csv writes a new dump and says why" |
| P3: the digest reads only the dump's header columns | `test/db/restore-explanations.test.ts` "a dump taken before a column was added restores with the manifest"; the total stays the old expression ("the total md5 is the old dump script's expression") |
| P4: AGENTS.md step 3 dumps only when the table holds rows | none (documentation) |
| P5: the dump's host refusal says "dumps only from a local database" | `test/dump-explanations.test.ts` "refuses a host other than localhost and 127.0.0.1 (%s)" |
| P6: `readExplanations` reads in one read-only, repeatable-read snapshot as reader, its count the CSV's rows | `test/db/restore-explanations.test.ts` "readExplanations reads as reader in one read-only repeatable-read snapshot, its count the csv's rows" |
| P7: the dump's own CSV and digests round-trip through the restore | `test/db/restore-explanations.test.ts` "the dump's own csv and digests of the synthetic rows restore with the same digests" |
| P8: a dump directory without `manifest.json`, a dump without `explanation.csv`, groups that do not sum to the total | `test/dump-explanations.test.ts` "refuses a dump directory without manifest.json, opening nothing", "parseManifest refuses groups that do not sum to the total"; `test/restore-explanations.test.ts` "refuses a dump directory without manifest.json, opening nothing", "refuses a named dump directory without manifest.json, opening nothing", "refuses a dump without explanation.csv, opening nothing" |

The guard removals for P1, P2, P3, P5 and P6 are in Implementation Notes. P7 and P8 are new tests of guards that already existed.

## Review Triage Log

### Review of the diff from `0a713d6` (BMAD session, 2026-12-01)

Three layers: Blind Hunter (B), Edge Case Hunter (E), Verification Gap (V). Each finding was verified by the BMAD session against the code.

| # | Finding | Verdict | Route | Evidence |
|---|---|---|---|---|
| E1, B4 | A failed write after `mkdir` leaves a directory without `manifest.json` that blocks every later dump and restore, while the message says "nothing written" | medium | patch P1 | `dump-explanations.ts:122-138`: the directory exists before the writes, and `readDump` refuses a directory without a manifest. Fix: write into a hidden partial directory and rename it in. |
| E2, B5 | "Identical" trusts the newest manifest without checking its CSV | medium | patch P2 | `dump-explanations.ts:107`: exits 0 even if that CSV is gone or altered, so the next `pnpm seed` would lose the only good copy. |
| B2 | A migration that adds a column to `register.explanation` changes `row_to_json`, so every restore of an older dump rolls back on the digest, with no hint | medium | patch P3 | `explanation-dump-format.ts:163`: the digest reads every live column. Fix: digest over the dump's own header columns. |
| B1 | AGENTS.md step 3 stops full verification on a database with no explanation rows | low | patch P4 | The dump always refuses an empty table (decision 3), and steps "stop the run if they fail". The fix edits this PR's own AGENTS.md line, so it is patched here, not deferred. |
| B10 | The dump's host refusal says "restores only into a local database" | low | patch P5 | `dump-explanations.ts:73-80` passes `assertLocal`'s message through. A direct correction. |
| V1 | `readerDb` (read-only, repeatable read, digests and COPY in one snapshot) is never run by a test | medium | patch P6 | Only the CLI uses it, and `test/dump-explanations.test.ts` fakes `openDb`. |
| V2, B6 | No test sends the dump's own CSV and unkeyed digest back through the restore | medium | patch P7 | The DB test checks only the header line, and every restore test uses a hand-written CSV. |
| V4, V5, B7 | A dump directory without `manifest.json`, a dump without `explanation.csv`, and `parseManifest`'s extra checks are untested | low | patch P8 | grep of `test/` for `incomplete dump`, `groups hold`, `has no explanation.csv`: no hits. |
| V3 | The 23503-from-copy mapping is tested only through a fake | low | defer | Reachable only when a company is deleted between the count and the COPY in one transaction. A test needs a stub `tx` around `copyIn`'s internals. Added to `deferred-work.md`. |
| E3 | The dump root being a file, or a broken symlink under it, gives a raw error, not a refusal | low | reject | Unlikely in everyday use, and the fix adds guards. The error still fails loudly with nothing written. |
| E4 | Duplicate keys in the CSV give a misleading 23505 message | false | reject | The CSV comes from a table with PK (orgnr, sample), and its sha256 is checked against the manifest, so a duplicate cannot reach the copy. |
| E5 | Restoring into a table that already holds other keys merges silently | low | reject | It only inserts, by design (decision 4). A row added after `pnpm seed`, such as `explain --sample`, is legitimate. The digest check covers what the restore wrote. |
| E6 | A root with no dump directory and an unset `LOADER_DATABASE_URL` exits 1, not 0 | low | reject | The root exists only after a dump, and an unset URL is a setup error. |
| E7 | Only the count is compared, so a same-sized but worse table (explained turned failed) becomes the newest dump | low | reject | Decision 3 fixed the guards (Meinich). The older dump is never touched and can be named. A legitimate rerun can also change statuses. |
| B3 | The restore bypasses the seed's figure and phrase tests | false | reject | AD-16's check is for committed seed rows. The card runs `figureTest` and `phraseTest` on every read (`explanation-card.ts:122`), and `explain --plan` counts stale rows. The restore puts back exactly what was stored. |
| B8 | The frozen matrix wording is out of date, and the unrequested changes are not in the Spec Change Log | low | resolved in the Spec Change Log | Meinich, before push (2026-12-01): the seven unrequested changes and the P1–P8 guards are logged there, in addition to the frozen matrix. |
| B9 | The Verification section states results that were never produced | false | reject | It lists the commands and their expected results. The results go into Implementation Notes after the run. |
| B11 | File-system and connection errors escape as stack traces, and an unhandled postgres error could print key values | low | reject | Every database error in the restore is caught and printed as message plus code. The dump only SELECTs, and a SELECT error carries no key detail. A stack trace for a missing file is loud, not silent. |
| B12 | The restore does not compare the CSV's key count with the manifest before connecting | low | reject | The sha256 check already ties the CSV to its manifest. The fix adds a guard against hand-edited files only. |
| B13 | Restored rows may name batches `run.explain_batch` no longer holds | low | reject | Decision 5 (Meinich): nothing truncates `run`. There is no FK. The reserves hold `explain_batch.json`. |
| B14 | No session file, ai-log entry, sesjonslogg or "Planning documents:" line | — | not a code finding | These are written before the PR (step 5), as AGENTS.md requires. |
| B15 | The README leaves out that the restore fails on companies only the document dump brought in | false | reject | The document dump holds no `register.company` rows (`restore-documents.ts` `DUMP_TABLES`). Every company comes from the seed. |
| B16 | The Code Map and the guard harness rest on gitignored scratch files | low | reject | The md5 expression is pinned by the DB test's `OLD_EXPRESSION`. The guard-removal table records each test's output in the spec. |

### Review of PR #101 (review session, 2026-12-01)

Posted on `f82570c` by Meinich, with CI green (run 46742438131): https://github.com/IBE160-2026/G97-meinich/pull/101#pullrequestreview-6140170998. Five line comments, each the review session's, none asking for a change; Meinich merged with no change. The triage is written here after the merge, not before it as Epic 4 retro action 10 asks; the review session offered the pre-merge commit and Meinich merged.

| # | Finding | Route |
|---|---|---|
| P1 | `dump-explanations.ts:121`: the fewer-rows guard compares with the newest dump, not the largest; a 5.5a rerun that turns explained rows into failed ones keeps the count, so only the group md5 and the "using … (N rows)" line show it | acknowledged; no change (E7, decision 3) |
| P2 | `dump-explanations.ts:154`: the non-recursive partial directory, `wx` and the second existence check before the rename | checked; no change |
| P3 | `explanation-dump-format.ts:189`: the digest over the dump's header columns, the column-name check before the SQL, and the `Europe/Oslo` test | checked; no change |
| P4 | `restore-explanations.ts:204`: the missing-company message gives a count only, which the blinding needs, since the dump holds rows of labelled-set companies | checked; no change |
| P5 | `restore-explanations.ts:136`: once the seed holds explanations, a restore rolls back on 23505 for seeded keys; the dump is then likely needed only for the sample and failed rows | already in `deferred-work.md` with owner Story 5.5b |

## Verification

**Commands:**
- AGENTS.md "Full verification" steps 1–7 -- all pass, with `git status seed/` clean.
- `pnpm dump:explanations` before step 3; `pnpm restore:documents`, `pnpm restore:explanations`, `pnpm explain --plan --all` in step 7 -- counts and md5 match before and after; plan `unchanged` 4 257, `failed_unchanged` 316.
