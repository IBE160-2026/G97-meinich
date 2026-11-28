# Story 4.2: the figure test

**Date:** 2026-11-27
**Tool:** Claude Code (Opus 5.5): the BMAD session (`bmad-build`), with one implementation subagent driven one task at a time, and three review subagents (Blind Hunter, Edge Case Hunter, Verification Gap)
**Story / issue:** Story 4.2, issue #92
**Result:** PR #93, https://github.com/IBE160-2026/G97-meinich/pull/93 (commits on `story/4.2-figure-test` from `5341057`)

## Goal

Story 4.2 makes "the model never calculates" a test rather than a hope (FR-53, NFR26/SM-4). A stored explanation, filled with its slots, may show only the engine's numbers, each at its slot's place, for its company, year and dataset. The check runs in step 2 (with attempts), in `pnpm seed`, and in CI on stored fixtures.

## Prompts that mattered

Meinich's prompts are in `docs/ai-prompts.md` once the review session extracts them. In short:

1. **The start:**
   - `/bmad-build` Story 4.2, from `origin/main`, with the issue, and a stop at the checkpoint before any code or data changed;
   - questions (a)–(g) on the deferred work, what the test checks for each part of the AC, the parser, attempts, the loader, "never weakened" and what could go wrong.
2. **The checkpoint answers 1–10** (review session's checks: the branch at `8b58a64` without upstream, issue #92, run.step2 id 213, `e2e/failed-subject.spec.ts:60`, `e2e/peers.spec.ts:48`):
   - every count gets a separator;
   - number-level binding in 4.2, the name before a slot moves to FR-54/4.3;
   - only the slot's three direction phrases;
   - a whole-word number list without «prosent»;
   - six reasons for "cannot read";
   - `src/explanation/`;
   - `MAX_ATTEMPTS = 3`, with the ceiling over all attempts;
   - an optional client on the analysis reads, with a guard;
   - the seed-time entry for 5.5;
   - hand-made values only.
3. **Approval after three corrections**, from the review session's reading of the spec and the migration:
   - the loader never deletes (`loader` has no DELETE on `register.explanation`): it inserts only passing rows;
   - a `no_analysis` reason;
   - the slot precision from a hand-written table, tested against `format.ts`.
4. **The hook:** A, `template_refused` last, the hook `options.parseTemplate` removed in its own commit, a malformed-template table, and a Spec Change Log entry.

## What came back, and what was done with it

- **The checkpoint (BMAD session):**
  - It measured `pnpm explain --plan --all`: 209 s in the terminal, 205 s in run.step2 id 213. No key was used.
  - It counted the default groups with at least 1 000 peers (action 10): 956 of 4 632, the largest 1 122. The count came from a read-only scratch script as `reader`, totals only.
  - It found every claim in the prompt correct. It added the 5.5 entry at `deferred-work.md:285`, which also names the figure test.
- **Accepted from the subagent, one task at a time:**
  - `formatCount` and the 25 count sites (`1eb2f15`);
  - the move of `parseTemplate` and `fillTemplate`, byte-identical (`24deedc`);
  - the parser, the number words and the precision table (`592c5e8`, `06940b5`, `7a2f124`);
  - the figure test and its sets (`f4f3906`, `e7b581e`, `19ea29b`);
  - the attempts and the ceiling (`76a8723`, `7d15c2e`);
  - the loader check, the client parameter and its guard (`bf998f8`, `b4f06a2`, `5e4bee9`, `76dde96`);
  - the docs (`b2b5567`, `3eebae0`).
- **Rejected, and why:**
  - The subagent's `options.parseTemplate` hook. It found that the frozen order made `number_outside_slot` and `unreadable_number` unreachable for `\p{Nd}`, and added a switch that turned off the digit check in tests. The BMAD session recommended against it: any caller could weaken the test. Meinich chose to move `template_refused` last and remove the hook (`ecca3d5` spec, `cba69f9` code, `f21ebb8` the malformed-template test).
- **Corrected, and how it was caught:**
  - One guard survived its removal: `row.filing_year !== analysis.filingYear` was covered by the `aar` check. The subagent found it during the guard removals and added a test that separates the two.
  - Its task-3 report said `src/engine/waterfall.ts` calls `roundHalfAwayFromZero`. It only names it in a comment; corrected in its docs report, and the `decimal.ts` comment says who calls it.
  - The review's verification gaps, below.
- **Changes the spec did not ask for, each with the output that showed the need (Epic 3 retro action 6):**
  - **Resumable pending companies inside the ceiling.** Without them a run that only resumes has a ceiling of 0 and still sends. "the ceiling counts the companies of a batch left pending" fails without it.
  - **A refused load when rows exist and no check is given.** It fails closed instead of loading unchecked. "a row is refused without a figure test to check it, never loaded unchecked" fails without it.
  - **`templateParts` in `template.ts`.** The order checks slot ids before `parseTemplate`, so the references are read without it.
  - **`shownSlotNumber`.** It applies the precision table, so the table can be tested.
  - **Every computed count in the e2e oracles uses `formatCount`, not only the lines the Code Map named.** No output forced this, since the demo counts are under 1 000.
  - **«kr1 170 000» refused as unreadable.** The glued-letter rule refuses it, and that is stricter.

## Review (pass 1)

The spec's Review Triage Log holds every finding with its verdict.
- **Patched** in `c57f28a`, `3771faf`, `394d666` and `e99780c`:
  - R1, R2: the `antall` slot and a view count of 1 036 were pinned by no test.
  - R3: `sample` on a retry.
  - R4: the dataset check through the loader.
  - R5: every real slot of demo A and B through `figureTest`.
  - R7: `moduleRunnerCheck`.
  - R8: magnitude words after a number.
  - R9: an en dash or «±» as a sign.
  - R10: NFC.
  - R11: attempts on resume.
  - R12: spacing.
  - R13: the known-good set grew from 6 to 10.
- **Deferred:**
  - R15 to Story 5.5: the round trip after a withheld row, and `""` against NULL.
  - R16 to Story 4.3: direction words beyond the three phrases.
- **Rejected on their evidence:** R6, R17–R25.
- **To Meinich:** R14, compound and inflected number words. Taken into 4.2 as decision 13 (Meinich, 2026-11-28), see below.

## R14: compound and inflected number words (2026-11-28)

- **Meinich's answer:** refuse a word made wholly of listed words, the inflections «doblet», «dobbelte», «halvert», and the fractions «tredjedel», «fjerdedel». «beste fjerdedel» passes only as the exact phrase. A guard runs every word of `nb.json` and of the known-good texts through the rule.
- **The guard as first worded stopped the work.** The subagent stopped before committing, as told. The only hits were from decision 4's list, not the new rule: «tre» (`analysis.figures.title`, `keyFigures.checkRow`) and «fire» (`waterfall.summary`), the page's own fixed numbers in words.
  - The BMAD session put three options to Meinich and recommended an exact list of expected hits.
  - Meinich chose it. He noted that the first wording, «every word of nb.json must pass», was the review session's and too broad (spec Change Log, 2026-11-28).
- **The commit, `f5865b0`:**
  - `isNumberWord` and `numberWordsIn` in `src/explanation/number-words.ts`;
  - the guard test, whose hits must equal the hand-written list (key and word);
  - «tre nøkkeltall» in a model text still refused;
  - AGENTS.md's `number_word` line updated by the subagent, so it matches the code.
- **Guards removed** (each failing its test, then restored):
  - the compound split;
  - the five new words;
  - the exact-phrase allowance;
  - a word added to the expected list, and one removed from it.
- **Correction:** the BMAD session's report counted 26 commits over `origin/main`. The review session counted 28, which `git rev-list --count origin/main..HEAD` confirmed.

## Full verification (2026-11-28, after R14)

In the order of AGENTS.md "Testing", from step 1, e2e in the foreground. The first attempt's chromium run (2026-11-27) was stopped by Claude Code for low memory after 55 passing tests and was not counted.

Before each e2e run, ports 3100 and 3101 were free and no Node or Playwright Chromium process was left. Free memory was 2.4–3.5 GB of 15.7 GB.

| Step | Result |
|---|---|
| pins, env, lint, typecheck | pass |
| `pnpm test --maxWorkers=2` | 114 files, 2 492 tests |
| `pnpm seed` ×2, `pnpm seed:export` | 0 explanations; `git status seed/` empty |
| `pnpm test:db` | 24 files, 230 tests |
| `pnpm test:ingest` | 392 tests |
| `pnpm build`, `pnpm check:routes` | pass; 7 app entries |
| chromium 1 (analysis-states, demo-payload, demo-waterfall, key-figures, no-ip-stored) | 66 passed (2.9 min), 2.4 GB free before |
| chromium 2 (oversikt, peer-adjust, peer-change-timing, peers, provenance) | 77 passed (3.1 min), 3.1 GB free before |
| chromium 3 (rate-limit, search, shell, verdi, wire-identity) | 66 passed (1.5 min), 3.5 GB free before |
| db-down | 7 passed (1.0 min), 3.5 GB free before |
| synthetic `--no-deps` | 31 passed (1.0 min), 3.2 GB free before |
| `pnpm restore:documents` | documents 2 785, columns 5 556, fingerprints 2 537, classification rows 10 371 |

## Guards removed

The subagent removed each guard, ran the named test, saw it fail, and restored the file (confirmed identical). Its reports per task list each removal and the failing test; the main ones:

| Guard | Failing test |
|---|---|
| `formatCount` → `String` | `test/engine/format.test.ts` "formatCount groups thousands"; header, payload and key-figure-rows count tests |
| U+2212 / U+202F out of the parser | `format-coverage.test.ts` (29 cases); `number-parser.test.ts` "U+202F …" |
| range read as minus | `number-parser.test.ts` "a hyphen between digits is a range" |
| precision of percent to 2 places | `format-coverage.test.ts` "the precision table matches format.ts" |
| each of the 14 checks of `figureTest` | its own test in `figure-test.test.ts`, and "rejects all 38 known-bad texts" |
| the figure test's own number checks (after the reorder) | the 7 variant tests and "rejects all 38" |
| no resend / failure before the last attempt / ceiling × 1 / no figure test in `collect` | `test/explain/run.test.ts`, the attempt and ceiling tests |
| failing rows inserted / dataset from the row / no check needed | `test/db/seed-explanations.test.ts` |
| a client passed from `company-header.tsx` | `test/request-path-client.test.ts` |
| `value('days')` → `formatDaysNumber` | `test/explanation/real-slots.test.ts` |
| broken alias in `moduleRunnerCheck` | `test/seed-runner-check.test.ts` |

## Credit

- **Meinich:**
  - every decision in the spec's Decisions;
  - the three corrections before approval (from the review session's reading of the migration and the spec);
  - option A on the hook.
- **The review session:**
  - checked the branch, issue #92, run.step2 id 213 and the two e2e lines before the checkpoint answers;
  - found that `loader` has no DELETE, which led to decision 8's correction.
- **The implementation subagent:**
  - found that the frozen order made two reasons unreachable;
  - found the surviving `filing_year` guard.
- **The BMAD session:**
  - recommended rejecting the hook;
  - triaged the review.
- **The review layers:** R1–R25, each credited by layer in the Triage Log.

## Merge

- **CI:** green on `860d36f`. The run on `d1788ed` was cancelled when the next push started a new one.
- **Review:** the review session posted it on `860d36f`, with five line comments: https://github.com/IBE160-2026/G97-meinich/pull/93#pullrequestreview-6099566316. Two are findings (P1: number words that pass, such as «toårig» and «dobbel»; P2: the loader does not read `sample`), probed on the branch, and three acknowledge `figureTest`'s fixed signature, `SLOT_PRECISION` and the ceiling's safe overcount. Meinich merged with no change; P1 goes to Story 4.3 and P2 to Story 5.5, in the spec's Review Triage Log and `deferred-work.md`, added by the review session after the merge.
- **Checked by the review session before merge:** the order of `FIGURE_TEST_REASONS`, that `figureTest` takes no switch, the parser's fail-closed reading («18 -49 dager», «1/4», «12:30», «1e3», «−0,0 %»), the attempts and the ceiling in `scripts/explain/run.ts`, that the loader checks before it inserts and deletes nothing, that the fixtures hold no orgnr, and the "Planning documents:" line.
- **Merged:** PR #93 by Meinich, 2026-11-28 18:32 UTC, as `c3aaf56`. Issue #92 is closed. The spec is `done`, and Story 4.2 is `done` in `sprint-status.yaml`.

## Links

- Spec: `_bmad-output/implementation-artifacts/spec-4-2-the-figure-test.md`
- AI log: `docs/ai-log.md`, "2026-11-27 — Story 4.2: the figure test, a number the parser misses, and a check that could be weakened later"
- Planning documents updated:
  - the PRD (FR-53, FR-54) and its memlog;
  - `epics.md` Story 4.2 and 4.3;
  - `deferred-work.md`: the count entry resolved, the 4.3 entries, the 5.5 seed-time entry, R15 and R16;
  - the Epic 3 retro, action 11 done.
- Issue #92
- PR #93: https://github.com/IBE160-2026/G97-meinich/pull/93
