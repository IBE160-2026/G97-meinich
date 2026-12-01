# Issue #100: dump and restore of the explanation rows

**Date:** 2026-12-01
**Tool:** Claude Code (Opus 5.5): the BMAD session with `bmad-build`, one implementation subagent, three review subagents (Blind Hunter, Edge Case Hunter, Verification Gap)
**Story / issue:** #100, Epic 4 retrospective X2, action 4
**Result:** branch `story/100-restore-explanations`, commits `f1e92a0` to the session-file commit, PR to come (not pushed at the time of writing)

## Goal

`pnpm seed` truncates `register.explanation`, and the committed seed holds no explanation until Story 5.5b. The 4 612 rows of run 464 cost a model run to make. In 4.3b and 4.4 they were kept across full verification with scratch scripts, and in 4.1 twenty sample rows were lost this way. The session's job was to build a committed dump and restore in the shape of `pnpm restore:documents`, and to prove it with the real rows.

## Prompts that mattered

The human's prompts are in `docs/ai-prompts.md`, added by the review session. In short:

- **The start prompt.** It asked for the branch from `origin/main` (`0a713d6`) and a stop at the checkpoint before any code change. It set the questions (a)–(f): format, guards against loss, role and transaction, `run.explain_batch`, after restore, and docs. It gave the rules: no model call, no row deleted, totals only, one test per guard, and a reserve copy taken with the old script before starting.
- **Checkpoint 1 answers.**
  - Meinich accepted the recommendations on CSV, directories, guards, `loader`, `reader` and the separate plan step.
  - He added one item: an orgnr missing from `register.company` (23503) rolls back with a count only, and gets its own test.
  - He approved the deferred-work entry for 5.5b.
- **Approval.** Meinich added two items:
  - The md5 is time-zone dependent, so both commands set UTC, and a database test sets `Europe/Oslo` to prove it.
  - Check whether `test/reader-url.test.ts` lists the scripts that read `READER_DATABASE_URL`.
- **After the e2e run was stopped for low memory.** Meinich freed memory and asked for e2e to be re-run whole. He then asked for step 7, with the restore run without a directory so the default choice is tested too.

## What came back, and what was done with it

**Accepted:**
- The review session's statements about constraints, dumps and scripts. The BMAD session checked each against `pg_constraint`, `.local/` and `package.json`, and all held.
- The implementation as specified. Each of 23 guards was removed in turn and its named test failed (spec Implementation Notes).

**Corrected, and how it was caught:**
- **The newest-dump test passed with its guard removed.** The implementation subagent found this in its own guard-removal run. The newest manifest sorted first, so "pick the first directory" also passed. It was fixed by putting the newest dump in the middle of three (`804d3fd`).
- **Eight review findings were patched (spec Review Triage Log, P1–P8, `9c5c3e9`, `ef5a84a`):**
  - a failed write left a directory without a manifest that blocked every later command (Edge Case Hunter E1, Blind Hunter B4);
  - "identical, nothing written" trusted a manifest whose CSV might be gone (E2, B5);
  - a column added by a later migration would make every older dump roll back on the digest (B2);
  - AGENTS.md step 3 stopped verification on an empty table (B1);
  - the dump's host refusal used the restore's wording (B10);
  - the dump's real read path was never run by a test (Verification Gap V1);
  - no test sent the dump's own CSV through the restore (V2, B6);
  - several refusals had no test (V4, V5).
- **`test/reader-url.test.ts` holds no script list, unlike what the approval prompt (drafted by the review session) assumed.** The BMAD session read it: it checks `src/` and the Next.js config only. `scripts/dump-explanations.ts` was therefore added to AGENTS.md's list only (decision 10).

**Rejected, and why:** the reasons are in the spec's Review Triage Log. Examples:
- The restore "bypassing the seed's checks" (B3) is false: the card runs both tests on every read.
- Duplicate keys in a dump (E4) are false: the CSV comes from a primary-keyed table, and its sha256 is checked.
- A same-sized but worse dump becoming the newest (E7) stands as decided: Meinich's decision 3 compares counts only.

**Deferred:**
- Once the seed holds explanations, the restore rolls back on 23505 for seeded keys. Story 5.5b decides what to do about it.
- The copy-time 23503 mapping is tested only through a fake (V3).

**Process notes:**
- The first e2e run was stopped by Claude Code for low memory. It was not restarted until Meinich said so.
- The implementation subagent's `test:db` failure in `derive.test.ts` came from the database's after-restore state. It passed after `pnpm seed`.

## Merge

- **CI:** green on `f82570c` (run 46742438131). The run on `4ad5357` was cancelled when the session log's push started a new one.
- **Review:** the review session posted it on `f82570c`, with five line comments and no change asked for: https://github.com/IBE160-2026/G97-meinich/pull/101#pullrequestreview-6140170998. Its triage (P1–P5) was added to the spec's Review Triage Log by the review session after the merge.
- **Checked by the review session before merge:**
  - the branch held none of the local `main` log commits;
  - the restored table, per (sample, status), against the dump `.local/explanation-dumps/20261201T202112Z/`, and run.step2 id 570;
  - the partial-directory write, the digest's columns and TimeZone, and the restore's order and messages;
  - that `.local/` is gitignored and both commands print totals only.
- **Merged:** PR #101 by Meinich, 2026-12-01 21:07 UTC, as `f12a0e5`. Issue #100 is closed, and with it Epic 4 retro action 4. Story 5.5a is next.

## Links

- Spec: `_bmad-output/implementation-artifacts/spec-gh-100-restore-explanations.md` (decisions 1–10, I/O matrix, Implementation Notes with guard removals and full verification, Review Triage Log)
- `docs/ai-log.md`: "2026-12-01 — Issue #100: dump and restore of the paid explanation rows"
- `deferred-work.md`: two new entries (5.5b's 23505; V3)
- Reserve copy taken with the old script before any change: `.local/explanation-reserve-100/` (4 612 rows, md5 `6e19c00f…`)
