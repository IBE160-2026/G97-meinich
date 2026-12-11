---
title: 'Story 5.5b: 30 explanations read by a person, and the seed'
type: 'feature'
created: '2026-12-02'
status: 'done'
baseline_commit: 'f4df58792a26e8f78287e91594b922eef2d59ec3'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-5-context.md'
  - '{project-root}/_bmad-output/implementation-artifacts/spec-5-5a-the-explanation-input-and-the-new-full-run.md'
  - '{project-root}/_bmad-output/implementation-artifacts/spec-gh-100-restore-explanations.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Run 770's texts cannot ship.
- 3 056 of its 4 367 stored templates write «{{x.retning}} med {{x.egen}}», which reads as the distance from the median (5.5a's profit fragment).
- Run 770 was written against 837 companies' local document rows the seed does not hold.
- No person has read a sample, and the seed holds no explanation.

**Approach:** Rewrite the fragment and tighten the phrase test. Run two confirmation samples and one full run on the database exactly as `pnpm seed` leaves it, each after its `--plan` and Meinich's yes. Draw and read 30 texts, then lift `WHERE false` with the loader's missing guards. Issue #104, branch `story/5.5b-explanation-review`, one PR; the spec is kept whole (Meinich, 2026-12-02).

## Decisions (checkpoint 1, Meinich 2026-12-02; counts from the local database, `.local/scratch-5.5b/`, totals only)

1. **The profit fragment and `value_after_direction`.**
   - The new `PROMPT_FRAGMENTS.profit`: «I {{aar}} er driftsmarginen {{driftsmargin.egen}}, den ligger {{driftsmargin.retning}} og er bedre enn {{driftsmargin.plassering}} av {{antall}}. Med en driftsmargin på grensen for beste fjerdedel, {{driftsmargin.beste}}, ville driftsresultatet øke med {{driftsmargin.gap}} per år.»
   - Its words may change only to pass `parseTemplate`, the figure test, the phrase test and «no fragment holds the run-237 skeleton».
   - The phrase-test reason `value_after_direction` comes right after `direction_outside_slot`. It fires on a `retning` slot followed by «med», with or without a comma before it, and then directly an `egen`, `median` or `beste` slot.
   - It hits 3 112 stored templates: 3 056 without the comma and 56 more with only the comma form («ligger under medianen, med 4,1 %»). The review session counted 58 for the comma; the total is the same. No template writes «på» or a placement after the direction.
   - The clause «{{x.retning}}, med en grense … {{x.beste}}», where «med» does not stand right before a value slot, still passes (Meinich, 2026-12-02, approval).
   - After each run, the skeleton share counts both forms, as totals:
     - run 237's «er {{x.egen}} og ligger {{x.retning}}, og den er bedre enn»;
     - this fragment's «er {{x.egen}}, den ligger {{x.retning}} og er bedre enn».
2. **Before the run.**
   - `compares_with_boundary` gains «høyere enn grensen» and «lavere enn grensen», with their own known-bad cases. They hit 5 stored templates.
   - Lines 415, 426 (the rest), 524 and 552 wait for the reading; each counted 0 stored, except the fragment copies, «samlet» (13) and the skeleton.
   - The prompt's `absence_claim` rule stands: 61 of its 65 written refusals claim no gap or no strength.
3. **Where the runs run.**
   - The confirmation and full runs run on the database as `pnpm seed` leaves it, with no `restore:documents` before them, so their digests are the seed's.
   - **The guard:** a real `pnpm explain` run (any selection, not `--plan`) refuses before it reaches the model, and before any write (the stale rows' `markFailed` included), when `register.document` holds an orgnr not in `seed/demo/manifest.json`'s `document_figure_orgnrs`. That list equals `document.csv`'s 331 companies, and the synthetic e2e already keeps it current. The message gives the count only and says to run `pnpm seed` first. `--plan` prints the count and runs.
   - **AGENTS.md step 7, new order:**
     - `pnpm restore:explanations`: the seeded rows are skipped as identical, and the `sample` rows are inserted;
     - then `pnpm explain --plan --all`, before any document restore. It must give `unchanged` = the seed's explained, `failed_unchanged` = its failed, `withheld_by_checks` {} and send 0;
     - `pnpm restore:documents` last.
   - **After `restore:documents`:** the local page withholds, as `digest_mismatch`, every text whose analysis moves with the local rows (at most 4 481; the card reads «Det finnes ingen lagret forklaring for dette selskapet.» and logs the reason). The guard refuses a real run until `pnpm seed`. `pnpm analysis:layers` still needs the restore and is unaffected.
4. **Blinding: A, publish** (Meinich).
   - The export writes the texts of the labelled set's 845 companies (816 explained, 29 failed) like any other.
   - Why:
     - AGENTS.md's rule covers fingerprint results only;
     - Story 5.4 published 352 of their classifications;
     - under decision 3 the texts are written from seed data only, and the payload holds no fingerprint or classification.
   - What stays:
     - the spec, the PR, the AI log and the terminal show only totals for the 845, never a text or an orgnr;
     - a refused text of the set is still never written to `run-<id>.jsonl` (P3);
     - the 30 are drawn outside the set.
   - AGENTS.md says nothing against it; its `WHERE false` sentence is replaced.
5. **The seed and the loader.**
   - `seed:export` writes every full-run row, explained and failed, never a `sample` row.
   - `pnpm seed`:
     - refuses the load on a `sample` row;
     - inserts a failed row unchecked only when its text and slot ids are null, and refuses one that holds either;
     - withholds an explained row whose analysis names nothing as `nothing_to_explain` (stderr, as other withheld rows);
     - refuses a quoted `""` in a text column.
   - A withheld row makes CI's `git diff seed/` fail.
   - **The acceptance criterion's «failure recorded in step 2's run record»:** the full run's `run.step2` record holds each failure with its reason. That record stays local; its id is named in this spec, the PR and the session file. The seed carries the outcome, the failed row, whose `batch_id` names the batch that failed it.
6. **`restore:explanations`.** It skips a row identical to the stored one, inserts the rest, and still refuses a stored key whose row differs with 23505.
7. **CI.**
   - `pnpm seed` is measured with the explanations, and the time is stated for Story 5.7.
   - PR #103's clean rerun took 13 min and already holds both of CI's `pnpm seed` runs. The estimate is therefore 13 min + 2 × what the explanations add to one `pnpm seed` (Meinich, 2026-12-02, approval).
   - `timeout-minutes` goes from 20 to 30 only if that estimate approaches 20. The 6 min Playwright install of PR #103's first run is noted beside it.
8. **E2e.** Demo A's card asserts its shown text with the numbers as links. The «outside the demo data» test asserts the note apart from the card's state. The third `none` assertion follows the company it reads.
9. **Thresholds and the draw.**
   - The same 20: at least 18 of 19; the capital sample: at least 19 of 20; both from `run.step2`.
   - The 30 are the first of the full run's explained, non-sample rows outside the labelled set, in the order of `digest(['peerless-5.5b-reading', orgnr])` (`readingOrder`, as `sampleOrder` with its own seed string, recorded).
   - They are filled by `fillParts` as the page shows them and written without orgnr to the gitignored `.local/reading-5.5b/`. Meinich reads them; the result goes in `docs/ai-sessions/`.
   - A finding becomes a phrase-test rule, measured over every stored template first. The texts it hits are regenerated under the same prompt or withheld, and the 30 pass afterwards.

## Boundaries & Constraints

**Always:**
- The model is called only after Meinich's yes to each ceiling `--plan` prints. The key is never printed, committed or logged.
- Rows change only through `pnpm seed`, `pnpm restore:documents`, `pnpm restore:explanations` and `pnpm explain`'s own writes; every subagent prompt carries this rule. `pnpm dump:explanations` runs before the first write to `register.explanation` and after the full run.
- Totals only for the 845 in every output.
- The figure and phrase tests are never weakened.
- If FR-52, FR-54, FR-73, AD-7, AD-13 or AD-16 change, the PRD, the technical note and `epics.md` change in the same PR, with a `(change)` line in `.memlog.md`.
- The PR reports each tab's payload growth after gzip against `main`.

**Never:** no change to the prompt, the slot texts or R14 after the full run. No push before Meinich says so.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Test that fails with the guard removed |
|---|---|---|---|
| Value after direction | «… {{driftsmargin.retning}} med {{driftsmargin.egen}}», «… {{x.retning}}, med {{x.egen}}», or `median`/`beste` (3 112 stored) | `value_after_direction` | `test/fixtures/phrase-test/known-bad.json` «a direction slot, then «med» and the own value», «… with a comma before «med»» and «… and the median» (`test/explanation/phrase-known-bad.test.ts`) |
| Not after direction | «… og ligger {{x.retning}}» or «{{x.retning}}, med en grense … {{x.beste}}» | pass | `test/fixtures/phrase-test/known-good.json` «the direction, then a clause with its own words» |
| Boundary in words | «høyere enn grensen», «lavere enn grensen» | `compares_with_boundary` | `test/fixtures/phrase-test/known-bad.json` «higher than the boundary», «lower than the boundary» |
| The fragment | `PROMPT_FRAGMENTS.profit` | passes every check, holds no run-237 skeleton | `test/explain/run.test.ts` "each fragment of the prompt passes both tests" (the old fragment fails it), "no fragment holds the run-237 skeleton" |
| Local documents | `register.document` holds an orgnr outside the manifest's list; a real run | refused before the model and before any write (stale rows included), count only, «run pnpm seed first» | `test/explain/run.test.ts` "a real run refuses when register.document holds companies the seed does not"; `test/db/explanation.test.ts` "the store counts document companies outside the manifest" |
| `--plan` there | the same state, `--plan` | runs and prints the count | `test/explain/run.test.ts` "--plan prints the local document companies and runs" |
| Export | explained, failed and sample rows | every full-run row, no `sample` row | `test/db/seed.test.ts` "the committed seed holds every full-run row and no sample row" |
| Round trip | load then export, one row withheld | the rest come back unchanged; the withheld row is missing | `test/db/seed-explanations.test.ts` "an export and a load give the same rows back, a withheld row aside" |
| Sample row | a `sample` row in `explanation.csv` | the load refuses | `test/db/seed-explanations.test.ts` "a sample row refuses the load" |
| Failed row | failed, text and slot ids null / failed with a text | inserted unchecked / the load refuses | `test/db/seed-explanations.test.ts` "a failed row without text is inserted unchecked", "a failed row with a text refuses the load" |
| Names nothing | explained row, analysis names no gap and no strength | withheld as `nothing_to_explain` | `test/db/seed-explanations.test.ts` "a row whose analysis names nothing is withheld" |
| Empty text | a quoted `""` in a text column | the load refuses | `test/db/seed-explanations.test.ts` "a quoted empty text refuses the load" |
| Committed seed | `seed/demo/explanation.csv` | every row loads; none withheld | `test/db/seed.test.ts` "every committed explanation loads with no row withheld" (replaces "the committed seed holds no explanation") |
| Restore | the dump holds seeded rows and `sample` rows | identical rows skipped, the rest inserted; a differing key 23505 | `test/db/restore-explanations.test.ts` "a row identical to the stored one is skipped", "a stored key with another row still fails with 23505" |
| The draw | the full run's rows and the labelled set | the first 30 in `readingOrder`, none in the set | `test/explain/run.test.ts` "the reading draw follows readingOrder outside the labelled set" |
| Demo A's card | the seeded demo | `shown`, each number a link | `e2e/oversikt.spec.ts` "demo A's card shows its stored text, each number a link" |
| The note | the company outside the demo data | the note once, whatever the state | `e2e/oversikt.spec.ts` "outside the demo data: the card places the note once" |

</frozen-after-approval>

## Code Map

- `scripts/explain/request.ts:51` -- `PROMPT_FRAGMENTS.profit`
- `src/explanation/phrase-test.ts`, `src/explanation/phrases.ts` -- `PHRASE_TEST_REASONS`, `BOUNDARY_COMPARISONS`; fixtures `test/fixtures/phrase-test/known-{bad,good}.json`; the guard list over `nb.json` in `test/explanation/phrase-test.test.ts`
- `scripts/explain/run.ts`, `scripts/explain.ts` (`postgresStore`) -- the local-documents guard; `scripts/explain/plan.ts` -- `sampleOrder` → `readingOrder`
- `scripts/seed-export.ts:151` -- `WHERE false`; `scripts/seed-load.ts:170-230` -- `loadExplanations`, `parseCsv`
- `scripts/restore-explanations.ts` -- the 23505 rule
- `test/db/seed.test.ts:752`; `e2e/oversikt.spec.ts:302, 546, 569`; `.github/workflows/ci.yml:18`
- AGENTS.md -- `WHERE false`, step 7's order, the guard; the PRD (FR-73) and `epics.md` if their wording of the seed changes

## Tasks & Acceptance

**Execution (one commit per group):**
- [x] `src/explanation/*`, fixtures, tests -- `value_after_direction`; `compares_with_boundary` widened
- [x] `scripts/explain/request.ts`, tests -- the profit fragment
- [x] `scripts/explain*`, tests -- the local-documents guard; `readingOrder`
- [x] `scripts/seed-load.ts`, `scripts/seed-export.ts`, tests -- the loader's guards and the export (still `WHERE false` until the run; lifted in the seed commit)
- [x] `scripts/restore-explanations.ts`, tests -- skip identical rows
- [x] AGENTS.md, planning documents, `deferred-work.md`
- [x] Full verification (AGENTS.md 1–6), payload growth per tab
- [x] Runs on the seeded database: `dump:explanations`; same-20 `--plan`, yes, run; capital `--plan`, yes, run; `--plan --all`, yes, `--all`; `dump:explanations`; the skeleton share
- [x] The draw and Meinich's reading; any phrase rule, its measurement and its regeneration
- [x] Lift `WHERE false`, export, e2e changes, measure `pnpm seed`, CI timeout decision; full verification again with the new step 7

**Acceptance Criteria:**
- Given the full run, when it ends, then every 62.100 AS with a default group has a text, a failure in its `run.step2` record, or a counted reason, and `--plan --all` gives `unchanged` = explained, `withheld_by_checks` {}, `failed_unchanged` = failed.
- Given the committed seed, when CI runs, then `pnpm seed` loads every explanation row, `pnpm seed:export` writes it back unchanged, and the job is green.

## Implementation Notes

**Dispatch of 2026-12-02: execution tasks 1–6 only** (Meinich's order: not full verification, the runs, the draw, the reading, lifting `WHERE false`, the e2e changes or the CI timeout). Commits on `story/5.5b-explanation-review`, not pushed: `2e577bd` the profit fragment; `fdaae4c` `value_after_direction` and the boundary wordings; `0960c49` the local-documents guard and `readingOrder`; `5dcf7a1` the loader's guards and the export; `33fdc61` the restore; `656001d` AGENTS.md, README, planning documents, `deferred-work.md`; and this one. No model call, no `pnpm explain` in any mode, no row written or deleted: the database work was read-only queries and `pnpm test:db` (rolled back).

**Counts over run 770's stored templates** (read only, as `reader`, totals only; `status = 'explained'`, `not sample`): 4 367 templates; 3 056 write the direction slot, «med» and a value slot, and 56 more only the comma form (3 112, decision 1); 5 hold «høyere enn grensen» or «lavere enn grensen» (decision 2).

**Guards removed** (each once, the file restored after and `git diff` checked; tests run through `node node_modules/vitest/vitest.mjs`):

| Row | Guard removed | Failing test (excerpt) |
|---|---|---|
| Value after direction | `if (valueAfterDirection(parts)) return fail(…)` in `phraseTest` | `phrase-known-bad.test.ts` "rejects all 42 known-bad texts…": «a direction slot, then «med» and the own value (Story 5.5b, run 770): expected { kind: 'pass' } to deeply equal { kind: 'fail', …(1) }»; run case by case, all three 5.5b cases fail (the own value, the comma, the median) |
| Not after direction | the pattern's end anchor (`\s*$`), so «med» followed by any words before a value slot refuses | `phrase-known-bad.test.ts` "passes all 9 known-good texts…": «the direction, then a clause with its own words (Story 5.5b): expected [ { kind: 'pass' }, …(1) ] to deeply equal [ { kind: 'pass' }, { kind: 'pass' } ]» |
| Boundary in words | «høyere enn grensen» and «lavere enn grensen» out of `BOUNDARY_COMPARISONS` | "rejects all 42 known-bad texts…": «higher than the boundary (Story 5.5b): expected { kind: 'pass' } …»; case by case, both fail |
| The fragment | the old profit fragment back (with the new phrase test) | `run.test.ts` "each fragment of the prompt passes both tests": `profit gap: expected { kind: 'fail', …(1) } to deeply equal { kind: 'pass' }` |
| The fragment (skeleton) | the new fragment rewritten into the run-237 skeleton | "no fragment holds the run-237 skeleton": `expected [ Array(1) ] to deeply equal []` |
| Local documents (run) | the refusal's condition made false | "a real run refuses when register.document holds companies the seed does not" and "a sample run refuses the same way": `expected Error: the model was reached to be an instance of Refusal` |
| Local documents (db) | the `where not coalesce(… document_figure_orgnrs …)` of `documentCompaniesOutsideManifest` | `test/db/explanation.test.ts` "the store counts document companies outside the manifest": `expected 1168 to be 837` |
| `--plan` there | the plan's count line | "--plan prints the local document companies and runs": `expected [ …(13) ] to include '  companies in register.document outs…'` |
| The draw | `readingOrder` with the sample order's seed string; then the `!row.sample` filter; then the labelled set | "the reading draw follows readingOrder outside the labelled set": each of the three fails (`expected [ '200000019', … ] to deeply equal [ '200000040', … ]`, and `expected [ '200000040', …(28) ] to deeply equal [ '200000040', …(28) ]` for the other two) |
| Export | `EXPLANATION_EXPORT_WHERE` made `''` | `test/db/seed.test.ts` "the export writes every full-run row and no sample row": `expected [ …(4) ] to deeply equal [ …(2) ]` |
| Round trip | the export always `WHERE false` | `test/db/seed-explanations.test.ts` "an export and a load give the same rows back, a withheld row aside": `expected [] to have a length of 2 but got +0` |
| Sample row | the `sample !== 'f'` refusal | "a sample row refuses the load": `promise resolved "{ explanationsLoaded: 1, withheld: [] }" instead of rejecting` |
| Failed row, unchecked | the failed branch (failed rows sent to the checks) | "a failed row without text is inserted unchecked": `expected { explanationsLoaded: +0, …(1) } to deeply equal { explanationsLoaded: 1, withheld: [] }` |
| Failed row with a text | the template/slot-ids refusal | "a failed row with a text refuses the load": the table's `explanation_check` refuses instead, «Expected: "explanation.csv row 1: a failed row holds a template or slot ids"», «Received: "new row for relation "explanation" violates check constraint "explanation_check""» |
| Names nothing | the `namesSomething` check | "a row whose analysis names nothing is withheld": `expected { explanationsLoaded: 1, withheld: [] } to deeply equal { explanationsLoaded: +0, …(1) }` |
| Empty text | the quoted-empty refusal | "a quoted empty text refuses the load": `promise resolved "{ explanationsLoaded: 1, withheld: [] }" instead of rejecting` (the `""` loaded as NULL) |
| Restore, identical | the insert's `not exists` | `test/db/restore-explanations.test.ts` "a row identical to the stored one is skipped": `PostgresError: duplicate key value violates unique constraint "explanation_pkey"` |
| Restore, differing | the row comparison (`is not distinct from`), so any stored key is skipped | "a stored key with another row still fails with 23505": «Expected: "23505"», «Received: "undefined"» (the digest check refuses instead) |

Not run: the "Committed seed", "Demo A's card" and "The note" rows, which belong to the seed commit and the e2e changes.

**Interpretations and changes the spec did not ask for:**
- `value_after_direction` comes right after `direction_phrase_outside_slot`, the phrase test's own direction check: `direction_outside_slot` (decision 1) is the figure test's reason, the last but one of `FIGURE_TEST_REASONS`, and the phrase test runs after the figure test. `WITHHELD_REASONS` (`src/logger.ts`) gains it in the same place.
- The fragment is committed before the phrase-test rule, so each commit passes its tests: with the rule first, "each fragment of the prompt passes both tests" fails on the old fragment.
- The false-refusal guard (`test/explanation/phrase-test.test.ts`) runs `phraseTest` over the figure test's known-good templates: run 193's and run 199's capital-gap texts now give `value_after_direction` («ligger {{x.retning}}, med {{x.egen}}», decision 1's comma form), and run 199's second example `compares_with_boundary` («er høyere enn grensen for beste fjerdedel»). Both are the forms decisions 1 and 2 refuse, not false refusals; the hand-written list is changed with a comment.
- The local-documents guard reads the loaded copy of the manifest, `register.dataset.manifest`'s `document_figure_orgnrs`, which equals `seed/demo/manifest.json`'s after `pnpm seed` and is the list the synthetic e2e keeps current (it edits the loaded copy, not the file). It is read as `reader` through `documentCompaniesOutsideManifest` in `scripts/explain-compute.ts`, because `derive` holds no SELECT on `register.dataset` and no grant was added.
- The guard refuses inside the run record, as the "no dataset" refusal does: the run's one write is its `run.step2` record, which holds the count (`document_companies_outside_manifest`) and the refusal. It comes before any analysis is computed, before the stale rows' `markFailed`, before an uncollected batch is touched and before the ceiling check and the model.
- On this machine's database (documents restored) the count is 837 (the guard-removal output above): a real run refuses until `pnpm seed`, as decision 3 intends.
- The loader also refuses an unknown status. Before, an unknown status was read as failed and withheld by the figure test; with failed rows inserted unchecked, it would have been inserted.
- `parseCsv` is now `parseCsvCells` with the quotes dropped; `parseCsvCells` keeps whether each field was quoted, so the loader tells `""` from NULL. A file ending in a quoted empty field with no line end now keeps that row.
- "a row whose analysis names nothing is withheld" passes a check whose `namesSomething` returns false, with demo A's analysis and a template both tests pass, and the real `namesSomething` as its control: finding a seeded company whose analysis names nothing means computing thousands of analyses in the test. `test/seed-runner-check.test.ts` holds the CLI's `namesSomething` to the real one.
- The export's test is named "the export writes every full-run row and no sample row" and passes the flag itself, since the committed seed holds no row yet; it asserts `EXPLANATIONS_IN_SEED` is false, so the seed commit that sets it true must also replace "the committed seed holds no explanation" with the matrix's "every committed explanation loads with no row withheld" and "the committed seed holds every full-run row and no sample row".
- `restore:explanations` inserts through `json_populate_recordset` with the dump's header as the column list, not COPY, which cannot skip a row; the CSV is read as COPY reads it (an unquoted empty field NULL, `""` an empty text), and "restores the rows and their group digests match the manifest" still compares with digests taken after a COPY. It prints how many rows it inserted and skipped. The former "a second restore of the same rows fails with 23505" became the two tests of the matrix.
- README's explanation section follows the same changes (step order, the restore, the guard), under AGENTS.md's rule that documentation matches the code.

**Verification run in this dispatch:** `pnpm check:pins`, `check:env`, `lint`, `typecheck`: pass. `pnpm test --maxWorkers=2`: 123 files, 2 827 tests, pass. `pnpm test:db`: 26 of 27 files, 276 of 277 tests; the one failure is the known `test/db/derive.test.ts` "rebuilds exactly the rows the table held" (`{ rows: 1419, differing: 2537 }`), which fails on a database with the document dump restored and passes on a seed-only one (Stories 4.3b, 4.4, 5.5a).

**Review fixes (coordinator's review, 2026-12-02)**, one commit:
- The loader refuses a failed row whose `dataset` is not the manifest's, naming the row number, never the orgnr (`test/db/seed-explanations.test.ts` "a failed row of another dataset refuses the load"; with the check removed: `promise resolved "{ explainedLoaded: +0, …(2) }" instead of rejecting`).
- The unknown-status refusal has its tests: `pending` and an arbitrary status each refuse with the loader's own message ("%s refuses the load with the loader's own message"; with the check removed both fail, `promise resolved … instead of rejecting`).
- `pnpm seed` reports explained and failed rows apart: `LoadResult` is `{ explainedLoaded, failedLoaded, withheld }`, and the CLI prints `explanationsLine` ("seed: explanations: N explained loaded, M failed loaded, K withheld"); the tests that read the result are changed.
- `readingDraw` throws when fewer rows than asked are eligible ("the reading draw refuses when fewer rows than asked are eligible"; with the throw removed: `expected [Function] to throw an error`).
- One name for the guard's count: `documentCompaniesOutsideManifest` (store and compute) and `document_companies_outside_manifest` (run record). The store's comment says it reads as `reader` on its own connection, in its own snapshot.
- AGENTS.md step 7 states the seeded result as holding once the seed holds explanations (`EXPLANATIONS_IN_SEED` true); the guard is described, there and in `scripts/explain-compute.ts`, as counting only `register.document` companies outside the loaded manifest's `document_figure_orgnrs`, no other table.
- The comments in `scripts/explain/request.ts` and `src/explanation/phrases.ts` both say 3 056 for «{{x.retning}} med {{x.egen|median|beste}}» and 3 112 with the comma form.
- `test/explanation/phrase-test.test.ts`: the passing case that used `{{driftsmargin.gap}}` is named a gap slot; a real placement case, «{{x.retning}} med {{x.plassering}}», is outside the rule's slots and is refused by `placement_without_verb`, as the test states.
- `test/db/restore-explanations.test.ts` "after a seed with explanations, the seeded rows are skipped and the sample row inserted, with the counts printed": the CLI's path on a rolled-back transaction, the seeded full-run explained and failed rows skipped, the sample row inserted, «1 rows inserted, 2 identical to the stored row, skipped» printed.

**Full verification, steps 1–6 (the orchestrating session, 2026-12-02, after the review fixes `5057f85`):**
- 1–2: `check:pins`, `check:env`, `lint`, `typecheck` pass; `pnpm test --maxWorkers=2`: 123 files, 2 829 tests.
- 3: `pnpm dump:explanations` found the table identical to `.local/explanation-dumps/20261202T200536Z`, so nothing was written. `pnpm seed` ×2 (`explanations: 0 explained loaded, 0 failed loaded, 0 withheld`) and `pnpm seed:export`: `git status seed/` shows nothing changed.
- 4: `pnpm test:db` 27 files, 282 tests; `pnpm test:ingest` 392.
- 5: `pnpm build`, `pnpm check:routes`.
- 6: e2e `chromium` 212, `db-down` 7, `synthetic --no-deps` 44.
- Payload: `src/components`, `src/app` and `src/messages` are unchanged, so the pages equal `main`'s. Payload growth per tab is measured at the seed commit, when the card shows the seeded texts.

**The guard (decision 3), shown on the real database.**
- After `pnpm restore:documents` (documents 2 785, columns 5 556), `pnpm explain --sample 20 --max-usd 0.0001` exited 1: «register.document holds 837 companies the seed's manifest does not list (document_figure_orgnrs), so the analyses are not the seed's; run `pnpm seed` first». Its run.step2 record (id 875) holds `document_companies_outside_manifest` 837, `sent` 0 and 0 tokens, and `register.explanation` still held 0 rows.
- The `--max-usd` of $0.0001 was a second stop: the ceiling check would have refused before the model if the guard had not.
- `pnpm seed` then put the database back as the seed leaves it.

**`pnpm explain --plan --sample 20` on the seeded database** (run.step2 id 876, nothing sent): 0 document companies outside the manifest, 41 subjects, 20 with a peer group, 1 nothing to explain, **19 to send**, `unchanged` 0, stale rows none. Central $0,0055, one send's ceiling $0,0238, **the ceiling over 3 attempts $0,0715**, as run 765 in 5.5a.

**The reading (decision 9).** Both draws by `readingDraw` with `READING_SEED` (`peerless-5.5b-reading`): the first 30 of the full run's explained rows, no `sample` row, outside the labelled set, in `readingOrder`, filled with `fillParts` as the card shows them, with the card's note, and written without orgnr to the gitignored `.local/` (scripts in `.local/scratch-5.5b/`). Each of the 30 gave `shown` through `explanationCard`, so each passed the figure test and then the phrase test against the default analysis.
- **First reading** (run 892, `.local/reading-5.5b/`; 21 begin with a profit gap, 0 with a capital gap, 9 have only strengths; 28 carry the note). Meinich's five comments (2026-12-04), counted over run 892's 4 518 explained full-run templates (labelled set in parentheses): «på grensen for beste fjerdedel» reads oddly, 3 113 (587); a value between two commas makes heavy sentences, 4 085 (759); a placement without «av {{antall}}» does not say how many, 1 287 (202), 40 with «av de andre»; «English» meant the reading files' frame, not the texts; «−106,9 %» is `format.ts`'s minus and stays. 4 395 (818) hit at least one of the first three. What they led to: three phrase-test reasons and the three fragments rewritten (Spec Change Log 2026-12-04), both samples again (ids 896, 897) and the full run again (id 901).
- **Second reading** (run 901, `.local/reading-5.5b-2/`, the frame in Norwegian): the same 30 companies as the first draw (`readingOrder` is a fixed order and all 30 stayed explained), 21 with a profit gap first and 9 with only strengths; 15 hold the whole profit fragment and 8 the whole strength fragment. No finding (Meinich, 2026-12-04).
- **Run 901** (after `--plan --all` id 900 and Meinich's yes to $17,4065): sent 4 573, 133 and 52; 4 541 explained, 32 failed (`absence_claim` 15, `causal_phrase` 7, `placement_without_count` 3, `wrong_figure_name` 2, `figure_without_name` 2, `sum_phrase`, `unknown_slot` and `rank_among_companies` 1 each), 17 772 242 tokens in and 907 149 out (about $1,1154), `lost_batches` 0, `stale_kept` {}; 29 refused texts written, 3 of the labelled set counted only. `--plan --all` (id 902): `unchanged` 4 541, `failed_unchanged` 32, `withheld_by_checks` {}, 0 to send. Dump `.local/explanation-dumps/20261204T081007Z`. Failure rate per group against runs 892 and 770 (groups from today's payloads): beginning with a profit gap (3 441) 1 against 11 and 35; with a capital gap (70) 17 against 25 and 55; only strengths (1 062) 14 against 19 and 116. Of the 4 541 stored templates, 0 hit `value_after_direction`, `value_between_commas`, `on_the_boundary` or `placement_without_count`; 2 876 hold the whole profit fragment, 3 the capital fragment, 610 the strength fragment, and 0 open with «Ingen …» or the like. The labelled set: 842 explained, 3 failed. The skeleton share (decision 1, review round 2): 1 703 of 4 541 (37,5 %), the run-237 form 201 and the fragment form «er {{x.egen}}, den ligger {{x.retning}} og er bedre enn» 1 610, which the rewritten strength fragment itself writes.

**The seed commit (decisions 5 and 7).** `EXPLANATIONS_IN_SEED` is true. `pnpm dump:explanations` found the table identical to `20261204T081007Z` and wrote nothing; `pnpm seed:export` on the database as it stood (seeded, with run 901, no `restore:documents`) wrote `seed/demo/explanation.csv` with 4 573 rows: 4 541 explained and 32 failed, no `sample` row, and all 845 companies of the labelled set (decision 4). `pnpm seed` loaded 4 541 explained and 32 failed with 0 withheld, each of four times; the export after two loads was byte-identical to the first, so `git status seed/` shows only the two files the commit changes (`explanation.csv`, its checksum in `manifest.json`).
- **Time:** `pnpm seed` took 2,5 s without the explanations (the committed header-only file) and 198,0 s and 204,5 s with them (`Measure-Command`, this machine): about 3,3 min more a load, the analyses the loader computes to check each row. Decision 7's estimate: 13 min + 2 × 3,3 min ≈ 19,7 min against the job's 20, so `timeout-minutes` goes from 20 to 30 (`.github/workflows/ci.yml`). The 6 min Playwright install of PR #103's first run comes on top when the cache is cold. Story 5.7 times the README with it.
- **Where the time goes** (2026-12-04, after the review session's premise that the loader reads the candidates once per row; it does not: `candidatesOf` in `scripts/explain-compute.ts` keeps one read per client and per industry and year, and the seed passes one transaction). Measured over the 4 541 explained full-run rows, read as `reader` and phase by phase with the page's own functions: the candidate reads 0,8 s (4 reads), `defaultAnalysis` 138,3 s (about 30 ms a row), `loadSubject` 32,4 s (about 7 ms a row), the figure test 1,6 s, the phrase test 1,9 s. Nearly all of it is the engine computing each analysis; reading less would not bring the estimate back to 20 min. So the timeout stays at 30 (Meinich, 2026-12-04): decision 7's estimate is 13 min + 2 × 3,3 min ≈ 19,7 min, which approaches the job's 20, and the README keeps «about 3–4 minutes». A test now pins the read (`test/db/explanation.test.ts` "reads the candidates once per industry and year when several subjects go through the same client"; with the map removed: `AssertionError: expected 40 to be less than 40`). Making `defaultAnalysis` faster is engine work that the digest rests on, deferred to Story 5.7 with its own decision (`deferred-work.md`).
- **Full verification with step 7** (2026-12-04, after `7b270eb`, AGENTS.md steps 1–7 in order): step 1 exit 0; `pnpm test --maxWorkers=2` 123 files, 2 846 tests; `pnpm dump:explanations` refused as expected (4 573 rows, fewer than the 4 611 of dump `20261204T081007Z`, which holds the 38 `sample` rows), `pnpm seed` twice (178,4 s and 187,9 s; 4 541 explained loaded, 32 failed loaded, 0 withheld), `pnpm seed:export` and `git status seed/` clean; `pnpm test:db` 27 files, 284 tests, `pnpm test:ingest` 392; `pnpm build`, `pnpm check:routes`; e2e with one worker: chromium 213 passed (14,7 min), db-down 7, synthetic 44. Step 7: `pnpm restore:explanations` from `20261204T081007Z`: 38 rows inserted, 4 573 identical skipped, count and md5 per (sample, status) equal to the dump's manifest; `pnpm explain --plan --all` (run.step2 id 956): `unchanged` 4 541, `failed_unchanged` 32, `withheld_by_checks` {}, would send 0, 0 document companies outside the manifest; `pnpm restore:documents` last: documents 2 785, columns 5 556, fingerprints 2 537, classification rows 10 371.
- **Tests:** "the committed seed holds no explanation" is replaced by "the committed seed holds every full-run row and no sample row" and "every committed explanation loads with no row withheld" (`test/db/seed.test.ts`; the latter compares the committed rows' (orgnr, status, digest) with the stored full-run rows after `pnpm seed`, so a withheld row fails it; its guard removal needs a database state `pnpm seed` does not make and was not run). The other tests of `test/db/seed.test.ts` load the committed seed for its other tables with an `ExplanationCheck` that passes every row (`UNCHECKED`), since a checked load takes minutes; the round trip still compares `explanation.csv` byte for byte. `test/db/seed-explanations.test.ts` loads the committed seed with its explanation file cut to the header, and its tests supply their own rows; "the committed seed loads no explanation" became "the loader holds no DELETE on register.explanation".

**Payload growth per tab** (2026-12-04; HTML bytes after gzip -9, `.local/scratch-5.5b/payload-{with,without}*.json`). `main` could not be built beside the branch without a `pnpm install` in a worktree (Turbopack refuses a `node_modules` junction outside its root, and an install in a worktree rewrote the repository's links in Story 5.5a), so the branch's build was measured against the database in both states: the explanation table empty, as `main`'s seed loads it (the committed file before the seed commit, `c3f5fd4`), and with the full run's rows, as this seed loads it; `pnpm seed` made each state and put this seed back. `src/` differs from `main` only in server code (the phrase test, the logger), which writes no HTML. Each state was measured twice; the run-to-run difference was at most 3 bytes gzipped. N is the seed company outside the demo data (e2e `OUTSIDE`, not in the labelled set).

| | Oversikt | Peers | Nøkkeltall | Verdi |
|---|---|---|---|---|
| A | +1 888 (65 678 → 67 566), `none` → `shown` | +1 | +1 | 0 |
| B | +1 303 (50 038 → 51 341), `none` → `shown` | +1 | −1 | −1 |
| N | +1 193 (114 851 → 116 044), `none` → `shown` | −3 | 0 | 0 |

Oversikt grows by the shown text and its links (9 579, 7 430 and 3 360 bytes raw); the other tabs move within the noise. Every growth is far below Story 4.4's 30 kB stop.

## Spec Change Log

- **2026-12-03, Meinich (the capital sample misses decision 9's threshold):** the same 20 met theirs: run.step2 id 877 explained 19 of 19 sent at the first attempt (one of the 20 has nothing to explain), with no failure, 66 784 tokens in and 3 092 out (about $0,0041 at `PRICE_PER_MTOK`); `--plan --sample 20` (id 878) then counted the 19 `unchanged` with `withheld_by_checks` {}. The capital sample did not: id 880 sent 19, 7 and 4 over three attempts and ended with 17 explained, 1 unchanged (a company of the same 20) and 2 failed `causal_phrase`, 18 of 20 against at least 19 (117 718 tokens in, 12 630 out, about $0,0090). The review session read both refused texts in `.local/explain-refused/run-880.jsonl` (none of the labelled set): each opens by saying the company has no profit gap and that the text therefore begins with the capital gaps («Ingen driftsgap er registrert, så vi begynner med kapitalgapene», «Det finnes ingen driftsresultatgap, så vi begynner …»). The refusals are right. The full run waits for the prompt change below and new samples under it.
- **2026-12-03, Meinich (an exception to «no other change to the prompt»):** decision 1 changes only the profit fragment. One more change is made, for payloads whose `profit_gaps_per_year` is empty, because the refusals above are a pattern of that payload, not of the two companies:
  - **The counts** (the orchestrating session, checking the review session's; totals only). Of run 770's 177 texts in `.local/explain-refused/run-770.jsonl`, 148 lack `{{driftsmargin.gap}}`, among them all 65 `absence_claim` and all 29 `causal_phrase`; the phrase test checks the required slots before either reason, so each of those 94 had no profit gap. Of the 65 `absence_claim`, counted by the template's first words: 46 open with «Ingen» (13) or «Det finnes ingen» (33), and 52 with «Det er ingen» (5) and «Selskapet har ingen» (1) added (the review session's first count, 52, named only the first two forms). Dump `20261202T200536Z` holds 961 explained full-run templates without `{{driftsmargin.gap}}`. Without a profit gap about 148 of 1 109 failed (13 %), with one 29 of 3 435 (0,8 %); the 29 failed rows the file does not hold (the labelled set's, and failures with no text) are left out of both.
  - **Split by what the text begins with** (written refusals and dump, run 770): with a capital gap first, 53 refused against 15 explained; with only strengths, 95 refused against 946 explained. In the seeded database's `--plan --all` (id 883), 1 132 of the 4 573 payloads it would send have no profit gap: 70 begin with a capital gap and 1 062 have only strengths (the labelled set: 1 and 203 of its 845). Of the capital sample's 20, 4 begin with a capital gap, the 2 failed among them; of the same 20, 4 have only strengths.
  - **The change** (`scripts/explain/request.ts`): the line «Begin with the first gap …» loses its clause «if "profit_gaps_per_year" is empty, begin with the first capital gap, and never write that there is no profit gap», which the refused texts restate; a new line says that when `profit_gaps_per_year` is empty, the first sentence is about the item the text begins with and opens with that key figure's own name, as the capital-gap fragment opens with «Omløpshastigheten er» and the strength fragment with «Totalkapitalrentabiliteten,» (`openingOf`, quoted from `PROMPT_FRAGMENTS`), with nothing before it about what the JSON holds or lacks or where the text begins and why. The `absence_claim` and causal rules stand unchanged.
  - **What does not change:** the fragments, the slot texts, R14, the figure test and the phrase test; «no fragment holds the run-237 skeleton» and «each fragment of the prompt passes both tests» still pass. The new line is held by `test/explain/run.test.ts` "a text with no profit gap opens with the first item's name, as the fragments do" (with the old line back: `expected 'You write a short explanation, in Nor…' to contain '- If "profit_gaps_per_year" is empty,…'`).
  - **Its cost:** the system prompt is part of `promptHash`, so every stored row, sample and full, is under another prompt and is sent again; both confirmation samples are run again under the new prompt, each after its `--plan` and Meinich's yes, against decision 9's thresholds, before the full run's `--plan`.
- **2026-12-03, Meinich (the capital sample misses its threshold again, accepted):** under the changed prompt (`c5cd8ff`) the same 20 met theirs: run.step2 id 886 explained 19 of 19 (19 sent, then 1 again), no failure, 72 344 tokens in and 3 245 out (about $0,0044). The capital sample did not: id 887 sent 19, 5 and 2 and ended with 17 explained, 1 unchanged (the company of the same 20, written in id 886) and 2 failed, `causal_phrase` 1 and `wrong_figure_name` 1, 18 of 20 (104 327 tokens in, 10 471 out, about $0,0078). `--plan --sample 20` (id 888) and `--plan --sample-capital 20` (id 889) then gave 19 and 18 `unchanged`, `withheld_by_checks` {} and 0 to send. Meinich accepts the deviation and the full run's `--plan` follows, because:
  - the capital sample takes 4 of its 20 from the payloads that begin with a capital gap, while the full run has 70 of 4 573;
  - the failures lie in that group: of its 4, 1 passed at the first attempt, 1 at the second, and the 2 failed are the other two; the 16 with a profit gap were all explained;
  - in the group with only strengths (1 062 payloads, about 9 % failed in run 770: 95 of 1 041), no stored text opens with «Ingen …», «Det finnes ingen …», «Det er ingen …» or «Selskapet har ingen …», and all 4 of the same 20 passed (3 at the first attempt, 1 at the second);
  - the prompt changes no more in this story. After the full run the failure rate per group (begins with a profit gap, begins with a capital gap, only strengths) is reported against run 770's, as totals.
- **2026-12-04, Meinich (the reading of the 30, the third and last change to the prompt):** the full run (run.step2 id 892, after `--plan --all` id 890 and Meinich's yes to $17,3081; the ceiling of $17,3080 refused in id 891, `deferred-work.md`) explained 4 518 and failed 55 (17 920 924 tokens in, 943 710 out, about $1,1320); `--plan --all` (id 893) gave `unchanged` 4 518, `failed_unchanged` 55, `withheld_by_checks` {} and 0 to send; the dump is `.local/explanation-dumps/20261203T193246Z`. The 30 were drawn by `readingDraw` and read by Meinich. The findings, each counted over the 4 518 explained full-run templates (totals only; the labelled set in parentheses, counted by the orchestrating session after the review session):
  1. «på grensen for beste fjerdedel» reads oddly. It comes from the profit fragment and stands in 3 113 templates (587).
  2. A value between two commas («Totalkapitalrentabiliteten, 49,0 %, er …», «… fjerdedel, {{x.beste}}, ville …») makes heavy sentences. An `egen` or `beste` slot between two commas right after a name or a phrase stands in 4 085 templates (759) and comes from all three fragments.
  3. A placement without «av {{antall}}» («bedre enn 91 %», «av de andre») does not say how many it is among: 1 287 templates (202), 40 of them with «av de andre». 1 278 of the 1 287 hold two or more placement slots; since `{{antall}}` can be written only once (`slot_used_twice`), only one placement can be followed by it.
  4. «English» in the reading concerned the frame around the reading files, not the texts: the next draw writes its frame in Norwegian.
  5. «−106,9 %» is `format.ts`'s minus sign; it stays.
  - 4 395 of the 4 518 templates (818) hit at least one of 1–3, so decision 9's route (a finding becomes a rule, the texts it hits regenerated or withheld) does not hold alone. Meinich's choice:
  - **Three new phrase-test reasons**, each with known-bad and known-good cases, a stricter test and never a weaker one: `on_the_boundary` («på grensen for beste fjerdedel», after `compares_with_boundary`); `value_between_commas` (an `egen` or `beste` slot whose model words before it end in a letter and a comma and after it begin with a comma, after `value_after_direction`); `placement_without_count` (after `placement_without_verb`): the text's first placement slot is followed by «av» and `{{antall}}`, every later one by the fixed phrase «av de sammenlignbare selskapene» (`phrases.ts`); anything else refuses, «av de andre», «av de samme selskapene» and nothing included. The review session first proposed that every placement be followed by «av {{antall}}», which `slot_used_twice` makes impossible for a text with two placements; the orchestrating session found it in the measurement, and Meinich chose the first-then-fixed-phrase rule.
  - **The fragments rewritten** to pass both tests, the three reasons and «no fragment holds the run-237 skeleton», read one after the other as one text:
    - profit: «I {{aar}} er driftsmarginen {{driftsmargin.egen}}, den ligger {{driftsmargin.retning}} og er bedre enn {{driftsmargin.plassering}} av {{antall}}. Hvis driftsmarginen hadde vært {{driftsmargin.beste}}, som er grensen for beste fjerdedel, ville driftsresultatet økt med {{driftsmargin.gap}} per år.»
    - capital: «Omløpshastigheten er {{oml.egen}} og ligger {{oml.retning}}. Hvis den hadde vært {{oml.beste}}, som er grensen for beste fjerdedel, ville den frigjort {{oml.gap}} i kapital én gang, {{oml.rang}}.»
    - strength: «Totalkapitalrentabiliteten er {{totalkapitalrentabilitet.egen}}, den ligger {{totalkapitalrentabilitet.retning}} og er bedre enn {{totalkapitalrentabilitet.plassering}} av de sammenlignbare selskapene.»
  - This is the third and last change to the prompt in this story (after decision 1's profit fragment and 2026-12-03's opening rule); it supersedes the entry above that said the prompt changes no more. The prompt hash changes, so both confirmation samples run again under it, each after its `--plan` and Meinich's yes, against decision 9's thresholds, then the full run; the 30 are drawn again from the new full run, with the frame in Norwegian, and read again.
- **2026-12-04, Meinich (the capital sample misses its threshold a third time, accepted):** under the rewritten fragments and the three new reasons (`a0e4e8f`, `815b656`) the same 20 met theirs: run.step2 id 896 explained 19 of 19 at the first attempt (70 622 tokens in, 3 234 out, about $0,0043). The capital sample did not: id 897 sent 19, 5 and 2 and ended with 17 explained, 1 unchanged (the company of the same 20, written in id 896) and 2 failed, `placement_without_count` 1 and `causal_phrase` 1, 18 of 20 (107 370 tokens in, 16 721 out, about $0,0095). `--plan --sample 20` (id 898) and `--plan --sample-capital 20` (id 899) gave 19 and 18 `unchanged`, `withheld_by_checks` {} and 0 to send. It is the third time with the same pattern: both failures lie among the 4 of the 20 that begin with a capital gap (70 of the full run's 4 573 payloads); one set «av {{antall}}» on the profit's placement rather than the first one, the capital gap's, and one opened again by saying there is no profit gap. Meinich accepts the deviation; the prompt changes no more in this story, and the full run's `--plan` follows.
- **2026-12-04, the I/O matrix's rows for the reading's three reasons** (the matrix is frozen, so they stand here). Each guard was removed once, the file restored after and `git diff` checked:
  - `value_between_commas` (`if (valueBetweenCommas(parts)) return fail(…)` in `phraseTest`): `test/explanation/phrase-known-bad.test.ts` "rejects all 48 known-bad texts, each for its own reason, and each passes the figure test" («the own value between two commas after the name (Story 5.5b, run 892): expected { kind: 'pass' } to deeply equal { kind: 'fail', …(1) }»), and `test/explanation/phrase-test.test.ts` "value_between_commas: the own value after a name" and "value_between_commas: the boundary after a phrase".
  - `on_the_boundary` (`if (hits(REASON.on_the_boundary)) return fail(…)`): the same known-bad test (««på grensen for beste fjerdedel» (Story 5.5b, run 892): expected { kind: 'pass' } …»), and `test/explanation/phrase-test.test.ts` "on_the_boundary: «på grensen for beste fjerdedel», any case and whitespace".
  - `placement_without_count` (`if (placementWithoutCount(parts)) return fail(…)`): the same known-bad test («a placement with no count (Story 5.5b, run 892): expected { kind: 'pass' } …»), and `test/explanation/phrase-test.test.ts` "placement_without_count: no count" and "placement_without_count: «av de andre»".
  - The fragments read as one text, and the placement sentence: `test/explain/run.test.ts` "each fragment of the prompt passes both tests" and "the prompt says what follows the first placement and every later one".

## Review Triage Log

Review pass 1 (2026-12-02), three layers over the diff from `f4df587`: Blind Hunter (BH), Edge Case Hunter (EC), Verification Gap (VG, no gap found). Each verdict was checked against the code by the orchestrating session. Widenings were counted over run 770's 4 367 stored templates and its 177 written refusals, totals only.

| ID | Layer | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|---|
| P1 | BH | The spec is `in-review` while the story stays `in-progress` | low | AGENTS.md: they move in the same commit | patch: story to `review` with the triage |
| P2 | BH, VG | The loader's unknown-status refusal has no test | medium | no test names it; the table's check would still reject the row, with the database's message | patch: a `pending` and an arbitrary status refuse the load |
| P3 | EC, BH, VG | A failed row is inserted without comparing its `dataset` with the manifest's | low | an explained row gets `dataset_mismatch` from the figure test; a failed one loads with any tag | patch: refuse a failed row of another dataset, with a test |
| P4 | EC | `readingDraw` returns fewer than 30 without a signal | low | it slices what it has | patch: throw when fewer than asked, with a test |
| P5 | BH | Comments count run 770's hits as 3 056, 3 112 or 3 052 | low | `request.ts` (3 056), `phrases.ts` (3 112); 3 052 is driftsmargin's alone | patch: each comment says which form it counts |
| P6 | BH, EC | AGENTS.md step 7 states the seeded result while `EXPLANATIONS_IN_SEED` is false; and the guard is read as enforcing the seed state, though it counts document companies only | low | `scripts/seed-export.ts`, `scripts/explain-compute.ts` | patch: step 7's sentence holds once the seed holds explanations; the guard's doc says it counts `register.document` companies outside the manifest only |
| P7 | BH | A passing case labelled «a placement slot» uses `{{driftsmargin.gap}}` | low | `test/explanation/phrase-test.test.ts` | patch: rename, and add the real `{{x.plassering}}` case |
| P8 | BH | One concept, three names (`documentCompaniesOutsideSeed`, `…OutsideManifest`, `document_companies_outside_seed`), and the store reads through a separate reader connection without saying so | low | `scripts/explain.ts`, `scripts/explain-compute.ts`, `scripts/explain/run.ts` | patch: one name; the comment says it reads as `reader` in its own snapshot |
| P9 | BH | No db test restores a failed row and a `sample` row over a seeded identical full-run row, the step 7 case | medium | the restore tests seed no row first | patch: that test |
| P10 | BH | `pnpm seed` reports explained and failed rows as one `loaded` count | low | `LoadResult.explanationsLoaded` | patch: report them apart |
| Q1 | BH | `value_after_direction` misses the reversed order «med {{x.egen}} {{x.retning}}» | medium | **2 stored**, 0 refused; «på» 0, fillers («med hele/sine») 0 | intent_gap: decision 1's shape is Meinich's; asked at the stop before the first `--plan`. **Outcome:** no answer is recorded; the first prompt after that stop (`docs/ai-prompts.md`, Story 5.5b, 2026-12-03 17:19) does not name it, and `value_after_direction` reads only a direction slot, then «med», then a value slot (`src/explanation/phrases.ts:266`). Not adopted; the 2 stored rows were counted in run 770 (recorded by the Epic 5 retrospective, 2026-12-11) |
| Q2 | EC | `compares_with_boundary` misses «høyere/lavere enn beste fjerdedel» | medium | **1 stored**; «større/mindre enn grensen» 0, «høyere/lavere enn den» 0, «… enn {{x.beste}}» 0 | intent_gap: decision 2 named the two phrases; asked at the stop. **Outcome:** no answer is recorded; `compares_with_boundary` holds «høyere/lavere enn grensen» only (`src/explanation/phrases.ts:289–290`). Not adopted; the 1 stored row was counted in run 770 (recorded by the Epic 5 retrospective, 2026-12-11) |
| R1 | EC | The guard does not see changed `key_figures` or `company` rows | low | decision 3 guards the document rows; `pnpm seed` reloads every table | reject; the doc says so (P6) |
| R2 | EC | A manifest-listed company could have extra document years restored | false | Story 5.4's export writes every document row of an allow-listed company (`seed-export` refuses only rows outside the list), so the local dump holds only other companies | reject |
| R3 | EC, BH | A failed row of an orgnr not in `register.company` aborts the load with a raw 23503 | low | the export writes only stored rows, whose orgnr references the company (`ON DELETE CASCADE`); a fix adds a branch for a state the export cannot write | reject |
| R4 | EC | A header without `sample` gives a misleading message | false | the loader requires the header to name exactly the table's columns (`seed-load.ts`, `headerColumns`) | reject |
| R5 | EC | «på» after the direction | false | 0 stored, 0 refused | reject |
| R6 | EC | `restore` compares only the dump header's columns | false | by issue #100's design: a dump is read by its own header | reject |
| R7 | EC | Two dump rows with one key give a misleading 23505 | false | a dump is read from a table keyed `(orgnr, sample)` | reject |
| R8 | BH | The export may write a quoted `""` that the loader then refuses | low | no stored row holds an empty text; CI's round trip refuses the load loudly at once | reject |
| R9 | BH | `readingDraw` may draw a text the card withholds | false | the draw follows the full run, whose `--plan --all` must show `withheld_by_checks` {} (decision 3, step 7) | reject |
| R10 | BH | Decision 4 has no test | false | it lifts a restriction; there is no state to guard | reject |
| R11 | VG | The restore's quoted `""` against NULL has no direct test | low | the md5 check (`row_to_json`) tells them apart and refuses | reject |


Review pass 2 (2026-12-04), four layers over the diff `5057f85..37b42c4` (and `5f35554`'s spec note), `seed/demo/explanation.csv`'s 4 573 data rows left out of the line review and checked apart (every row a full-run row, none `sample`): Blind Hunter (BH), Edge Case Hunter (EC), Verification Gap (VG), Acceptance Auditor (AA). Each verdict was checked against the code by the orchestrating session; the widenings were measured over run 901's 4 541 stored templates (`.local/scratch-5.5b/triage-r2.ts`, `deferred-counts.ts`), totals only. Fixes in one commit after this one.

| ID | Layer | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|---|
| 2-P1 | VG, BH, EC | No e2e renders the card's no-text sentence on a real page, and "outside the demo data" accepted any `data-state` (`/.+/`) | medium | `e2e/` held `shown`, `adjusted` and `/.+/` only; the view tests never render | patch: the state pinned from the company's seeded row; a new test for the first failed seeded row outside the labelled set (`withheld`, the no-text sentence) |
| 2-P2 | VG | The refusal's rounded-up ceiling is not asserted: the test matched any figure | medium | with the refusal back on `dollars`, every test passed | patch: the exact string; with the old rounding: `expected 'Error: the ceiling over all 3 attempt…' to contain 'the ceiling over all 3 attempts $0.00…'` |
| 2-P3 | BH | The README told readers to dump and restore full-run rows newer than the seed; that restore rolls back with 23505, and its message sent them to `pnpm seed` | medium | `scripts/restore-explanations.ts`: a stored key with other values is 23505 | patch: README says to keep such rows by `pnpm seed:export`; the message says so too (its test follows) |
| 2-P4 | BH | README still said `explanation.csv` holds only its header, and the quickstart gave no hint that `pnpm seed` now takes minutes | medium | README «Seed» and the two quickstart blocks | patch: the file's content, the load's checks and count line, about 3–4 minutes |
| 2-P5 | BH | Code comments still said the seed holds no explanation | low | `e2e/synthetic.ts`, `scripts/dump-explanations.ts`, `scripts/explanation-dump-format.ts`, `scripts/seed-format.ts` | patch |
| 2-P6 | BH | AGENTS.md's «the last three» named the wrong items | low | the list's last three are `on_the_boundary`, the verb check and `placement_without_count` | patch: each new reason tagged where it stands (the sentence is this story's own, so it is fixed, not deferred) |
| 2-P7 | EC, AA, BH | "every committed explanation loads with no row withheld" had no guard-removal evidence | medium | the spec said it was not run | patch: the loader made to skip one row, `pnpm seed`, the test fails (`expected [ …(4572) ] to deeply equal [ …(4573) ]`); the loader restored and `pnpm seed` again (4 541, 32, 0 withheld) |
| 2-P8 | BH, AA | "the committed seed holds every full-run row" did not check «every» | low | it asserted only no `sample` row and the two statuses | patch: 4 573 rows, 4 541 and 32, one per company, all 845 of the labelled set (counts only) |
| 2-P9 | BH | `copyTable`'s `explanations` false branch lost its test | low | the `WHERE false` test was replaced | patch: one assertion with `false`, header only |
| 2-P10 | AA | FR-54 and SM-4 in the PRD, `epics.md`'s Story 5.5b criterion and the technical note did not follow the reading's decisions; no `(change)` line | medium | `prd.md` FR-54 categories, SM-4 «37 cases»; `epics.md` «regenerated under the same prompt»; technical note «until then it carries none» | patch: the three categories, 48 cases, the criterion's run-901 route, the note's past tense, and a `(change)` line |
| 2-P11 | AA | Eight `deferred-work.md` entries owned by 5.5b were left open | medium | entries on `WHERE false`, seed time, «ville øke driftsresultatet», the boundary and absence wordings, R4/R8, the e2e `none` state, the profit fragment, the fragment copies | patch: seven closed, each with its run-901 count (every wording 0, «samlet» 2), the seed time as progress for Story 5.7 |
| 2-P12 | AA | No skeleton share after the runs (decision 1) | low | none reported | patch: run 901, 1 703 of 4 541 (37,5 %): the run-237 form 201, decision 1's fragment form 1 610, which the new strength fragment itself writes (it is not the run-237 skeleton the test refuses) |
| 2-D1 | AA | The record of the reading does not say whether the texts add anything a fixed template would not (`epics.md` Story 5.5b), nor which texts were read beyond «the same 30 companies» | — | `epics.md` Story 5.5b's second criterion; deferred entry on a rules-written text | decided (Meinich, 2026-12-04): the texts add little a fixed template would not (2 876 of 4 541 stored templates, 84 % of those with a profit gap, hold the whole profit fragment); a rules-written text is the PRD's open question 28, after v1; the answer is in the session file |
| 2-R1 | EC | `value_between_commas` misses a quote or parenthesis before the comma | low | 0 of 4 541 stored | reject |
| 2-R2 | EC | It misses an aside set off by a dash, parenthesis or semicolon | low | 0 of 4 541; the rule is Meinich's two-comma form | reject |
| 2-R3 | EC, BH, AA | A strength-only text copying the strength fragment is refused every attempt | false | run 901's 14 strength-only failures are 13 `absence_claim` and 1 `causal_phrase`, none `placement_without_count`; the prompt says the first placement takes «av {{antall}}». The test's name stands in the frozen matrix and the change log | reject |
| 2-R4 | EC | `{{antall}}` written before the first placement can never pass | false | Meinich's rule (anything else refuses); 0 of 4 541 stored | reject |
| 2-R5 | EC | Only «av» may stand between the first placement and `{{antall}}` | false | Meinich's rule | reject |
| 2-R6 | EC | `openingOf` slices wrong when a fragment has no slot | false | `test/explain/run.test.ts` asserts the exact openings, so such a fragment fails loudly | reject |
| 2-R7 | EC | The header cut falls back silently when `explanation.csv` is missing | false | `prepareSeed` refuses a manifest-listed file that is missing (`scripts/seed-format.ts`: «listed in manifest.json but missing») | reject |
| 2-R8 | EC | One-send and all-attempts ceilings are rounded up apart | low | only the all-attempts figure is checked, and it passes as printed | reject |
| 2-R9 | BH, AA | The task list and full verification stop before the seed commit | false | step 7 of Meinich's order follows this review | reject |
| 2-R10 | BH | CI's timeout rests on a local estimate | false | decision 7 prescribes that estimate; the CI job's time goes in the PR | reject |
| 2-R11 | BH | `value_between_commas` is narrower than the comment that led to it | false | the rule is Meinich's words (an `egen` or `beste` slot between two commas right after a name or a phrase); `median` between commas after words: 0 of 4 541 | reject |
| 2-R12 | BH | Demo A's e2e checks link texts, not targets; demo B has none | low | targets: `e2e/synthetic-documents.spec.ts` "each figure link reaches its target" and `slotLink`'s unit tests | reject |
| 2-R13 | BH | The session file is not in its pre-merge state | false | step 8 | reject |
| 2-R14 | BH | The committed texts are not in the diff | false | left out by instruction and checked apart; counts in «The seed commit» and now in a test (2-P8) | reject |
| 2-R15 | AA | The capital sample missed its threshold three times | false | each accepted by Meinich in the Spec Change Log | reject |

Review pass 3 (2026-12-04): the review session's review of PR #106 on `44fef09` (https://github.com/IBE160-2026/G97-meinich/pull/106#pullrequestreview-6189401840), drafted by the review session, a separate Claude Code session, and read and posted by Meinich. One finding fixed in its own commit (`983f59d`); every other line comment checked the code with no change. Totals only.

| ID | Where | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|---|
| 3-P1 | `prd.md:1259` (§10 SM-4) | SM-4 still described run 464 (4 257 stored, 316 failed) and said «Story 5.5b's reading of 30 texts answers that», while the seed ships run 901's texts | medium | run.step2 id 901 (4 541 explained, 32 failed after 4 758 requests) and id 956 (`unchanged` 4 541, `failed_unchanged` 32, none withheld) | patch (`983f59d`): the heading and «The full run» describe run 901, run 464 kept as one sentence of history; «What it does not show» became the reading's answer (2 876 of 4 541 templates hold the whole profit fragment) with open question 28; a `(change)` line in `.memlog.md` |
| 3-N1 | `e2e/oversikt.spec.ts:577` | The expected text is built with `fillTemplate` from `src/`, the same filling the card uses through `fillParts`, so the test does not catch a filling defect | small | the links and the state are checked independently; `test/explanation/` tests the filling on its own | noted, no change (the review: an independent oracle could also check that the text holds demo A's driftsmargin as the key-figure table shows it) |
| 3-C1 | `scripts/explain/run.ts`, `scripts/explain-compute.ts`, `src/explanation/phrase-test.ts`, `scripts/seed-load.ts`, `scripts/restore-explanations.ts`, `.github/workflows/ci.yml`, `scripts/explain/request.ts` | the ceiling's `ROUND_UP`; the local-documents guard; `placement_without_count`; the failed rows' unchecked insert; the restore's row comparison; the timeout of 30 (CI took 18 min 11 s, run 47329452999); the three fragments | checked, no finding | the review's line comments | no change |

## Verification

**Commands:** AGENTS.md "Full verification", with the new step 7 order of decision 3.

**An empty group with no reason** (`no_reason` 1 in `--plan --all`, id 883, and in ids 764 and 769–771): correct. `EmptyReason` is null when stage 1 finds no candidate, or when no AS is left after stage 2 (`src/engine/peers.ts`); the page then shows «Fant ingen …» with the widen action (`groupTooSmall`, `src/components/analysis/peer-list.tsx`). No change (Meinich, 2026-12-03).
