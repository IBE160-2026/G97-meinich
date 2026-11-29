# Story 4.3a: the phrase test

**Date:** 2026-11-28 to 2026-11-29
**Tool:** Claude Code (Opus 5.5), the BMAD session with `bmad-build`, and implementation subagents dispatched one task at a time
**Story / issue:** #94, Story 4.3a (FR-54); Story 4.3b is #95
**Result:** PR #96 (https://github.com/IBE160-2026/G97-meinich/pull/96), commits from `7ba1485` on `story/4.3a-phrase-test`; spec `_bmad-output/implementation-artifacts/spec-4-3a-the-phrase-test.md`

## Goal

Build FR-54's phrase test: one reviewable file of phrases, a pure check run after the figure test at generation and at seed load, and the name and direction checks Story 4.2 moved here. Settle the nine `deferred-work.md` entries owned by 4.3. Try the rules and the prompt on approved sample runs before the full run.

## Prompts that mattered

Meinich's prompts are kept verbatim in `docs/ai-prompts.md` by the review session. The ones that shaped the result:

1. **The start (2026-11-28).** Stop at the checkpoint before any change to code or data. For each of the nine deferred entries: taken in, or moved to a named story. The size: one story, or 4.3a and 4.3b as 3.1a and 3.1b were. The phrase lists, the false-refusal guard as in 4.2, the name before a slot, the direction words. Measure every rule on 4.1's sample texts before freezing it. R13, decideWork, R16, R17 and P3. New text counted over the 4 632 groups. The cost read again from the pricing page. No model call before a yes to each ceiling.
2. **Checkpoint 1 answers.** (ii), with both sample runs in 4.3a; a separate `phraseTest`; the `beste` legend without «må»; absence claims always refused; «altså» and «dermed» are not causal; number words in the figure test's list; R15's note without a number; R13 and P4 with `run.explain_batch` in 4.3b; read the batch results of runs 181–199 again before the rules freeze.
3. **Approval of the spec.** Drop the line-break rule. Keep the false refusal of «… henholdsvis …» as known. At most two rounds of prompt changes per sample.
4. **After each sample run**, Meinich's answer set the next step, recorded in the spec's Spec Change Log:
   - after 234: no call without anything to explain; the boundary comparison;
   - after 237: the threshold not met but the trial goes on; a stale row failed; uniform text as a finding;
   - after 247: the working-capital aside; «slik at»; `MAX_TOKENS` 4 000;
   - after 250: every capital gap with its rank; the rank right after its gap and never among the companies; «med engang»;
   - after 252: the trial ends; the label fault is corrected; length, `{{antall}}`/`{{aar}}` and the thresholds move to 4.3b.

## What came back, and what was done with it

**Checkpoint 1 (BMAD session).**
- **Corrected:** the starting prompt, written by the review session, said every 4.1 sample text was verbatim in the 4.1 session file. Only 28 were, and `register.explanation` held no rows. The BMAD session found it; Meinich confirmed the correction. The batch results were read again through the results endpoint, which is no model call: 100 results, 94 texts. Every rule was measured on them against today's payloads, totals only.
- The measurement showed 5 of 12 stored 4.1 texts would be refused, mostly for absence claims. The prompt had to state the rules.
- **Plan:** `--plan --all` (run.step2 id 231) gave one send's ceiling $3.02, $9.07 over three attempts, and a central estimate of $0.83.

**Implementation, one subagent per task, each diff read by the BMAD session.**
- **Task 2: corrected by the BMAD session.** The subagent first implemented the phrase lists literally, without inflections and with four fixed absence phrases. That was looser than the rules the measurement used: «ingen engangsgap» and «demoversjonen» would have passed. It was sent back; the lists now match the measured rules (`aab10f4`), with a test for each form.
- **Task 2: found by the subagent.** A phrase beginning with punctuation («, så») got no boundary and never matched after a word (`ba94490`). The «og» clause split failed no test, because the matrix's own example was cut by the previous slot. A case was added (`b2f8283`). The 8-letter cutoff of the misspelling rule cannot be shown by a test: every one-word name form has at least 12 letters.
- **Task 4: found by the subagent.** A stored good response failed the new placement rule, so the fixture was reworded.
- **Measurement before use.** After every rule change, the real `phraseTest` was run per text over every template of 4.1 and the sample runs. The report listed which results changed.

**Sample runs** (run.step2 ids; prices read again on 2026-11-28, Haiku 5.5 Batch at $0.05 in / $0.25 out per MTok):

| Run | Sample | First attempt | Stored | Cost |
|---|---|---|---|---|
| 234 | the same 20 | 15 of 20 | 19 of 20 | $0.0090 |
| 237 | the same 20, round 1 | 16 of 19 | 19 of 19 | $0.0053 |
| 247 | capital, before the fixes | 8 of 19 | 14 of 20 | $0.0180 |
| 250 | capital, round 1 | 16 of 20 | 19 of 20 | $0.0103 |
| 252 | capital, round 2 | 10 of 20 | 17 of 20 | $0.0190 |

Five runs, $0.0616 in all. Run 245 sent nothing (no model call) and set one stale row to failed. Decision 9's thresholds were not met. Meinich ended the trial on 2026-11-29.

**Found and corrected along the way:**
- **Run 234: a text of only `{{mangler.dokument}}`.** Corrected with the rule "no call without anything to explain" (`9b80865`). Found by the BMAD session.
- **Run 234: «… egen verdi ligger over den», a comparison with the boundary.** Corrected with `compares_with_boundary` (`286a3b2`). Found by the review session.
- **The stale row of run 234** still passed the figure test after run 237. It is now set to failed (`3b6422a`). Found by the review session.
- **Run 247: `stop_max_tokens` on 14 of 37 answers.** `MAX_TOKENS` is now 4 000 (`a7f7af0`). The BMAD session found the cause.
- **Run 247: four false `wrong_figure_name` refusals** («Arbeidskapitalen, målt i …»), from the BMAD session's own name rule. Corrected with the aside rule (`2582eb9`). The narrowing from "the last arbeidskapital… in the sentence" to an aside right after the name, and the known-bad example of a part after another key figure, came from the review session's prompt after run 247; Meinich decided it.
- **Run 247: the central estimate of `--plan` missed.** It assumed about 250 output tokens per answer, against about 1 230 measured. Found by the review session; recorded for 4.3b (#95).
- **Run 250: the rank among the companies** («… blant de sammenlignbare selskapene»). Found by the review session.
- **Run 250: «med engang» for a one-off amount.** Found by the review session.
- **Run 250: missing capital gaps, and a rank before its gap.** Found by the BMAD session. Corrected in `70f2a55` and `50703a0`.
- **Run 252: two false `wrong_figure_name` refusals** for the page's label in the definite form, «Arbeidskapitalen (kundefordringsdager og leverandørgjeldsdager)». Found by the BMAD session; corrected in `d14b835`.

**Rejected or not done:**
- **The line-break rule.** Proposed by the BMAD session at checkpoint 1. Its one sole hit in the 94 texts was a false refusal. Dropped on the review session's recommendation, decided by Meinich. The limit of two prompt rounds per sample was also the review session's proposal, decided by Meinich.
- **A last prompt round on the same 20, for more variety.** Proposed by the BMAD session after run 237. Meinich chose to leave uniform text to Story 5.5 and the Epic 4 retrospective.

**Data.**
- The sample rows stay as `sample`. Full verification's `pnpm seed` truncates `register.explanation`, so the BMAD session backed up its 39 rows to `.local/` before it and restored them as `derive` after step 7. Counts before and after: 35 explained, 4 failed.
- No dump was deleted.
- Every text the session read is from companies outside the labelled set, and none is in a committed file.

**Full verification** in the order of AGENTS.md "Testing" (2026-11-29), every step green:
- pins, env, lint and typecheck;
- 2 653 unit tests;
- seed twice and the export, with `git status seed/` clean;
- `test:db` 232 and `test:ingest` 392;
- build and `check:routes`;
- e2e in the foreground: chromium in three shards (82 + 59 + 68), db-down 7, then synthetic 31;
- `restore:documents`.

## Review (2026-11-29)

- **PRD first** (Meinich): FR-52 and FR-54 follow 4.3a, with a (change) line in `.memlog.md` (`ecb2b9d`). The BMAD session's first wording named Story 4.4 in the PRD, which keeps no story references, so it was replaced before the commit stood.
- **Three layers** (Blind Hunter, Edge Case Hunter, Verification Gap) on the diff from `ad804bd` gave 21 findings, R1–R21 in the spec's Review Triage Log, each checked against the code by the BMAD session:
  - **fixed in their own commits (9):** R1, R2, R3, R7, R13, R16, R17, R18 and R21. The fix subagent removed each guard once and showed its test failing. R13 and R18 were measured by the BMAD session over the 224 templates before commit, with no result change;
  - **deferred (4):** R5, R6, R11 and R12;
  - **rejected on their evidence (8).**
- **Credit:** Blind Hunter found the prompt's pattern that repeats `{{antall}}`/`{{aar}}` (R11) and the AI log's wrong run number (R16). Edge Case Hunter found the resumed batch that would throw (R2) and `{{antall}}` after a rank (R3). Verification Gap found the stale rows counted before the ceiling check (R1).
- **Spec and story:** the spec is `in-review` and the story `review` (`7c64914`). bmad-build's step 5 would set the spec `done`; in this project that waits for the merge.

## Merge

- **CI:** green on `f62ab4e` (run 46258814801). The run on `80c123e` was cancelled when the next push started a new one.
- **Review:** the review session posted it on `f62ab4e`, with seven line comments: https://github.com/IBE160-2026/G97-meinich/pull/96#pullrequestreview-6103220748. Five are findings:
  - P1: the prompt's «Two to four sentences» against R14;
  - P2: the worked pattern passes the phrase test, but no test keeps it so;
  - P3: three correct inflections refused as misspelled;
  - P4: a stale comment;
  - P6: the rank slot's wording.

  P5 («ettårig») and P7 (stale rows before the ceiling check) were acknowledged. P2, P3 and P5 were probed on the branch with a temporary Vitest file. Meinich merged with no change. P1 was already on #95; P2, P3 and P4 go to Story 4.3b and P6 to Story 5.5. They are in the spec's Review Triage Log and in `deferred-work.md`, added by the review session after the merge.
- **Checked by the review session before merge:**
  - the order of `PHRASE_TEST_REASONS`, and that `phraseTest` reads only the model's words and takes no switch;
  - the order of the three checks in `scripts/explain/run.ts` and `scripts/seed-load.ts`;
  - the stale-row handling (R1, R2, R7);
  - that the 39 sample rows are back in the database (35 explained, 4 failed);
  - that `git diff d819bca` touches neither `src/app`, `src/components` nor `e2e`;
  - every commit hash in the spec, the session file and the PR text;
  - the "Planning documents:" line.
- **Merged:** PR #96 by Meinich, 2026-11-29 14:08 UTC, as `196e92d`. Issue #94 is closed. The spec is `done`, and Story 4.3a is `done` in `sprint-status.yaml`. Story 4.3b is issue #95.

## Links

- PR: #96, https://github.com/IBE160-2026/G97-meinich/pull/96

- Spec: `_bmad-output/implementation-artifacts/spec-4-3a-the-phrase-test.md` (Decisions, Spec Change Log 2026-11-28 and 2026-11-29, Design Notes).
- AI log: `docs/ai-log.md`, 2026-11-29, «Story 4.3a: the phrase test, and what it could miss or refuse wrongly».
- Issues: #94 (4.3a), #95 (4.3b, with the three points moved there and the central estimate).
- Planning documents: `epics.md` (Story 4.3 split into 4.3a and 4.3b; 4.4's card for a company with nothing to explain; 4.3b's coverage criterion and its three points), `sprint-status.yaml`, epic 4 context, `deferred-work.md`, AGENTS.md.
