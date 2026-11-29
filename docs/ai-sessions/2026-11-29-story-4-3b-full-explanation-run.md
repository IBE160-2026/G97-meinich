# Story 4.3b: the full explanation run

**Date:** 2026-11-29
**Tool:** Claude Code (Opus 5.5), the BMAD session with `bmad-build`, an implementation subagent, and three review subagents (Blind Hunter, Edge Case Hunter, Verification Gap)
**Story / issue:** #95, Story 4.3b (FR-52, FR-54)
**Result:** commits from `22c6b66` on `story/4.3b-full-explanation-run` (not pushed); spec `_bmad-output/implementation-artifacts/spec-4-3b-the-full-explanation-run.md`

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

## What came back, and what was done with it

**Checkpoint 1 (BMAD session), corrections to the starting prompt, confirmed by the review session:**
- **Run 252** had 17 refusals, not 18 (run.step2 id 252: 34 sent, 17 stored). Written in #95.
- **Capital gaps:** there are never four, because `capitalGapOrder` slices at three.
- **`deferred-work.md:284`** still named Story 4.3 for the full run.
- **The central estimate in the code** was off in both directions: input 17.36 M estimated against 15.5 M measured, output 1.14 M against 4.66 M.

**Measured without a model call:**
- `{{antall}}`/`{{aar}}` over 131 templates of runs 234–252 (#95 comment 7257328072);
- the payload shapes over the 4 632 default groups;
- `--plan --all` (run.step2 id 268);
- the price, re-read on 2026-11-29.

**Deleted rows (as it happened).** To re-export the seed on the new schema, the implementation subagent deleted the document dump's rows from the local database by key. It had checked them against `.local/document-run-5.4/`. It then ran `pnpm derive`, `pnpm seed:export` and `pnpm restore:documents`.
- The BMAD session found this in the subagent's report and checked the counts afterwards: 2 785 documents (1 595 seed + 1 190 dump) and 5 556 columns (3 188 + 2 368). The 39 sample rows were untouched, and no dump was deleted.
- It was not asked first. Meinich's rule since: document rows leave and come back only through `pnpm seed` and `pnpm restore:documents` (verification steps 3 and 7), and anything else that deletes rows is asked first.

**Review (three layers, triage in the spec):** 12 fixes, each its own commit (`0664271` … `da8c01c`); 8 rejected with reasons; R13 deferred to 5.5 by Meinich. Found by the guard removals: the R12 run test passed with its guard removed (`toMatchObject({ stale_failed: {} })` matches any object), fixed in `312e78b`.

## Links

- Spec: `_bmad-output/implementation-artifacts/spec-4-3b-the-full-explanation-run.md` (Decisions, Spec Change Log, Review Triage Log, Implementation Notes)
- Issue #95; `deferred-work.md` (R13 to 5.5)
