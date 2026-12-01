---
title: 'Issue #100: Restore the explanation rows after pnpm seed'
type: 'chore'
created: '2026-12-01'
status: 'ready-for-dev'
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
- [ ] `scripts/explanation-dump-format.ts` -- the manifest type, the reader and parser of `manifest.json`, `groupDigests(tx, keys?)` (the md5 SQL), and `newestDump(root)` -- shared by both commands.
- [ ] `scripts/dump-explanations.ts` + `test/dump-explanations.test.ts` -- the dump with injected deps; its guards D1–D6.
- [ ] `scripts/restore-explanations.ts` + `test/restore-explanations.test.ts` -- the restore with injected deps; `restoreExplanationsInto(tx, dump)`, which counts missing companies, copies and checks the digests.
- [ ] `test/db/restore-explanations.test.ts` -- the DB rows of the matrix.
- [ ] `package.json` -- `dump:explanations`, `restore:explanations`.
- [ ] `AGENTS.md`, `README.md` -- decision 7.
- [ ] Verification and the guard-removal report in Implementation Notes.

**Acceptance Criteria:**
- Given the live table, when `pnpm dump:explanations` runs, then a new directory holds 4 612 rows with total md5 `6e19c00fffebe8ec33351cfef22e34ae`.
- Given full verification in AGENTS.md order (`pnpm seed` twice, `restore:documents`, `restore:explanations`), then count and md5 per (sample, status) equal the dump's. `pnpm explain --plan --all` then reports `unchanged` 4 257 and `failed_unchanged` 316.
- Given each guard of the matrix removed in turn, then its named test fails. The report shows the output.

## Implementation Notes

- Reserve copy before any change, taken 2026-12-01 with `.local/scratch-4.4/explanation-run-dump.mts` into `.local/explanation-reserve-100/`. It holds explanation 4 612 rows, md5 `6e19c00fffebe8ec33351cfef22e34ae`, and explain_batch 8 rows, md5 `e90a423e8147f47cc92817ac44b2aa0c`. Both are identical to `.local/explanation-run-4.4/manifest.json`.
- Live split, read as owner: not sample, 4 257 explained and 316 failed; sample, 38 explained and 1 failed.

## Spec Change Log

## Review Triage Log

## Verification

**Commands:**
- AGENTS.md "Full verification" steps 1–7 -- all pass, with `git status seed/` clean.
- `pnpm dump:explanations` before step 3; `pnpm restore:documents`, `pnpm restore:explanations`, `pnpm explain --plan --all` in step 7 -- counts and md5 match before and after; plan `unchanged` 4 257, `failed_unchanged` 316.
