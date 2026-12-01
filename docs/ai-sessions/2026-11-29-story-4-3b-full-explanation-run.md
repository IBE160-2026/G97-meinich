# Story 4.3b: the full explanation run

**Date:** 2026-11-29
**Tool:** Claude Code (Opus 5.5), the BMAD session with `bmad-build`, an implementation subagent, and three review subagents (Blind Hunter, Edge Case Hunter, Verification Gap)
**Story / issue:** #95, Story 4.3b (FR-52, FR-54)
**Result:** commits from `22c6b66` on `story/4.3b-full-explanation-run`, PR #97 (https://github.com/IBE160-2026/G97-meinich/pull/97), merged as `962d043`; spec `_bmad-output/implementation-artifacts/spec-4-3b-the-full-explanation-run.md`

## Goal

Give `register.explanation` a write rule it cannot break, recover lost or expired batches, stop sending failed rows again, and make a full run's refused texts readable without an orgnr. Settle 4.3a's three open points (length, `{{antall}}`/`{{aar}}`, thresholds). Run both samples as a confirmation, then the full run over every 62.100 AS, each after Meinich's yes to its ceiling.

## Prompts that mattered

Meinich's prompts are kept verbatim in `docs/ai-prompts.md` by the review session. The ones that shaped the result:

1. **The start.** Stop at the checkpoint before changing code or data, and check every number in the prompt against its source. The ten deferred entries, the three points from 4.3a, the write rule, robustness, cost, the run order, blinding, coverage and the risks.
2. **Checkpoint 1 answers.**
   - Length A: two strengths, and the length set per item.
   - `{{antall}}`/`{{aar}}` A: the rule stays and the pattern is corrected.
   - The thresholds as numbers.
   - The table A, with the migration guard and `markFailed` by sample.
   - `--retry-failed` A, and lost batches resent and not paid twice.
   - R5/R6 to 5.5, and the inflections now.
   - One PR in a fixed order.
3. **Approval of the spec.** R16's criterion stated honestly in the spec and `epics.md`. The migration test takes the guard out of the migration file. Two more matrix rows: the stale exception and coverage.
4. **Yes to the same 20's ceiling** ($0.0714, run.step2 id 459):
   - R13 option A;
   - the thresholds counted from the run's own record;
   - rows are deleted only through `pnpm seed` and `pnpm restore:documents`, and Meinich is asked before anything else deletes.
5. **Yes to the capital sample's ceiling** ($0.0724, run.step2 id 461): count explained + unchanged against 20; the high output never below the central; «bedre enn 100 %» to 5.5.
6. **«1 dager» fixed now,** counted first with a read-only plan, before `--plan --all`.
7. **Yes to the full run's ceiling** ($17.2029, run.step2 id 463).
8. **After the full run** (the review session had checked run records 463 and 464): the rows dumped to `.local/explanation-run-4.3b/` with a count and md5 before verification step 3, put back after step 7 and compared, then `--plan --all` expected to send nothing; the 316 failed rows stay failed, 93 % is the measured result; the note to Story 4.4.

## What came back, and what was done with it

**Checkpoint 1, corrections:** found by the BMAD session, confirmed by the review session. Only the capital gaps were in the review session's starting prompt (corrected by the Epic 4 retrospective, 2026-12-01):
- **Run 252** had 17 refusals, not 18 (run.step2 id 252: 34 sent, 17 stored). Written in #95. The 18 was not in the starting prompt, which only pointed to #95's comment of 2026-11-28T23:23; that comment and spec-4-3a:263 (`d819bca`) were written by the 4.3a BMAD session.
- **Capital gaps:** there are never four, because `capitalGapOrder` slices at three.
- **`deferred-work.md:284`** still named Story 4.3 for the full run.
- **The central estimate in the code** (`CENTRAL`, not the prompt's measured figures, which were right) was off in both directions: input 17.36 M estimated against 15.5 M measured, output 1.14 M against 4.66 M.

**Measured without a model call:**
- `{{antall}}`/`{{aar}}` over 131 templates of runs 234–252 (#95 comment 7257328072);
- the payload shapes over the 4 632 default groups;
- `--plan --all` (run.step2 id 268);
- the price, re-read on 2026-11-29.

**Deleted rows (as it happened).** To re-export the seed on the new schema, the implementation subagent deleted the document dump's rows from the local database by key. It had checked them against `.local/document-run-5.4/`. It then ran `pnpm derive`, `pnpm seed:export` and `pnpm restore:documents`.
- The BMAD session found this in the subagent's report and checked the counts afterwards: 2 785 documents (1 595 seed + 1 190 dump) and 5 556 columns (3 188 + 2 368). The 39 sample rows were untouched, and no dump was deleted.
- It was not asked first. Meinich's rule since: document rows leave and come back only through `pnpm seed` and `pnpm restore:documents` (verification steps 3 and 7), and anything else that deletes rows is asked first.

**Review (three layers, triage in the spec):** 12 fixes, each its own commit (`0664271` … `da8c01c`); 8 rejected with reasons; R13 deferred to 5.5 by Meinich. Found by the guard removals: the R12 run test passed with its guard removed (`toMatchObject({ stale_failed: {} })` matches any object), fixed in `312e78b`.

**Confirmation runs.** Run 460 (the same 20): 19 explained, 0 failed, $0.0054. Run 462 (capital sample): 19 explained + 1 unchanged, 0 failed, $0.0094. Both thresholds met. Reading the 39 texts, the BMAD session found «1 dager» (the engine's `formatDays`, fixed in `209a497`) and «bedre enn 100 %» (to 5.5).

**The full run** (run.step2 id 464, after Meinich's yes to $17.2029): attempts [4 573, 685, 420]; 4 257 explained and 316 failed; $1.6383. All 239 `required_slot_missing` lack the fixed note; Meinich sent that to Story 4.4 and kept the 316 failed. Coverage sums to the 10 371 subjects. No text was printed; 252 refused templates went to `.local/explain-refused/run-464.jsonl` without orgnr, 64 of the labelled set counted only.

**The rows around full verification.** Before the run, a read-only copy of the 39 sample rows and 5 batches went to `.local/explanation-backup-4.3b-before-full/`. Before verification step 3, both tables were dumped to `.local/explanation-run-4.3b/` (4 612 rows, 8 batches, with count and md5), a folder that is never deleted. `pnpm seed` emptied `register.explanation`; `run.explain_batch` was untouched. After step 7 the rows went back as `derive` with INSERT. The first attempt failed inside its transaction and inserted nothing (postgres.js sent the JSON as a JSON string); the second inserted all 4 612, and count and md5 matched. No row was deleted outside `pnpm seed` and `pnpm restore:documents`. `--plan --all` then sent nothing (unchanged 4 257, `failed_unchanged` 316).

**Full verification** passed every step (spec, Verification).

**Findings of the review session:**
- «1 dag» fixed before the full run, because `analysisDigest` takes each slot's text: a later fix would have made the stored texts of the companies it touches stale.
- The thresholds counted from the run's record in `run.step2`: a row that failed in a confirmation run would otherwise have left the 4.3a row standing as explained. The BMAD session had said R13 hit no run in 4.3b.
- At the spec's approval: the matrix rows for the stale-row exception and for coverage, and the migration test taking the guard out of the migration file by a marker.
- After the full run: the note placed by the card by "rules before model" (Story 4.4), and the proof with `--plan --all` after the rows were put back (run.step2 id 486).

## Merge

- **CI:** green on `d2bca63` (run 46471742482). The run on `402b5c1` was cancelled when the next push started a new one.
- **Review:** the review session posted it on `d2bca63`, with five line comments: https://github.com/IBE160-2026/G97-meinich/pull/97#pullrequestreview-6117213923.
  - P1: the window between submit and `recordBatch`;
  - P2: the write rule and R13;
  - P3: `CENTRAL` against the full run;
  - P4: the note in R14 and on the card;
  - P5: the migration's date exemption.

  Meinich merged with no change. P3 goes to Story 5.5 and P4 to Story 4.4, in the spec's Review Triage Log and in `deferred-work.md`, added by the review session after the merge. P1, P2 and P5 were acknowledged.
- **Checked by the review session before merge:**
  - the upsert's `WHERE`, `markFailed`'s `sample` filter and the one-transaction write;
  - the migration's guard markers and their test;
  - the batch recovery and `batchClient`'s stub test;
  - the worked pattern's test and «1 dag»;
  - runs 460, 462, 464 and 486 against `run.step2`, the cost and the coverage;
  - the copy's manifest in `.local/explanation-run-4.3b/`;
  - the refused file, the blinding and the credits.
- **Merged:** PR #97 by Meinich, 2026-11-30 17:35 UTC, as `962d043`. Issue #95 is closed. The spec is `done`, and Story 4.3b is `done` in `sprint-status.yaml`. Story 4.4 is next.

## Links

- Spec: `_bmad-output/implementation-artifacts/spec-4-3b-the-full-explanation-run.md` (Decisions, Spec Change Log, Review Triage Log, Implementation Notes)
- Issue #95; `deferred-work.md` (R13 to 5.5)
