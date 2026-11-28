---
title: 'Story 4.2: The figure test (FR-53)'
type: 'feature'
created: '2026-11-27'
status: 'done'
baseline_commit: '5341057807cd476ae7d44ee1aaa355ec7ae06649'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-4-context.md'
  - '{project-root}/docs/key-figures.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Story 4.1 stores templates whose only number guard is `parseTemplate`'s digit check. Nothing yet proves that a stored explanation, filled with its slots, shows only numbers the engine computed, each at its slot's place, for its company, year and dataset; and nothing checks a seeded explanation against the loaded dataset (issue #92; FR-53, NFR26/SM-4, AD-7, AD-8, AD-13, AD-16).

**Approach:**
- A pure module in `src/explanation/` (no model, no database): an independent Norwegian number parser, and a figure test that takes a stored row and the current `ExplanationAnalysis` and returns pass or exactly one reason.
- `pnpm explain` runs it after `parseTemplate` and sends refused companies again, in a new batch, up to `MAX_ATTEMPTS`.
- `pnpm seed` loads the other tables, then checks each row of `explanation.csv` and the digest against the loaded dataset in the same transaction and inserts only the rows that pass, reporting the rest with orgnr and reason.
- A committed set of known-bad texts, each with its expected reason, counted in a test title.
- Every count on the page gets a thousands separator (the deferred entry owned by 4.2).

## Decisions (Meinich, 2026-11-27)

1. **Counts:** every count on the page goes through one new `formatCount` in `src/engine/format.ts`, in its own commit (the call sites in the Code Map). Action 10: **956 of the 4 632 default groups have at least 1 000 peers** (the largest has 1 122). Source: the local database as `reader`, through `scripts/explain-compute.ts`'s `coveredAsOrgnrs` and `subjectAnalysis` (band 0, no `ekskl`, `V1_FUNNEL`), 2026-11-27, by a scratch script, totals only. Wider bands give larger counts.
2. **Wrong key figure:** the figure test checks the number level. Each number lies exactly on one slot's span and is the engine's value for that slot id. Whether the name before a slot is its own figure's name is phrase work and moves to FR-54 and Story 4.3, together with the «Driftsmargenen» entry. In this PR:
   - FR-53 in `prd.md` is edited, so «attached to the wrong figure» stands under FR-54/4.3, with a `(change)` line in `.memlog.md`;
   - AC 1 of Stories 4.2 and 4.3 in `epics.md` is edited;
   - the 4.3 entry in `deferred-work.md` gets the name check;
   - the PR's "Planning documents:" line names all of this.
3. **Direction:** only the slot's own phrases, «over medianen», «under medianen» and «lik medianen», written outside a slot are refused (`direction_outside_slot`). «høyere», «lavere» and «ikke» before a direction slot go to 4.3.
4. **Number words:**
   - Refused only as whole words, from one list in `src/explanation/number-words.ts`: to, tre, fire, fem, seks, sju, syv, åtte, ni, ti, elleve, tolv, tretten–nitten, tjue, tretti, førti, femti, seksti, sytti, åtti, nitti, hundre, tusen, million(er), milliard(er), dobbelt, halvparten, minus, pluss.
   - The file says why each ambiguous word is left out: en, ett, én, null, halv, første, andre, tredje; also prosent and prosentpoeng, which are not numbers («driftsmarginen i prosent» passes).
   - Tests: «beste fjerdedel», «totalkapitalrentabilitet» and «tredje største kapitalgapet» pass; «tre», «to» and «fire» as words of their own are refused.
5. **Unreadable means fail.** Each of the six cases fails with its own reason, and every row either passes or gets a reason. Nothing is skipped.
   - `not_explained`: the status is not `explained`, or the template is empty.
   - `slot_not_in_analysis`: a slot id is not in today's table.
   - `slot_ids_mismatch`: `slot_ids` differs from the template's references.
   - `template_refused`: `parseTemplate` refuses the template.
   - `number_across_slot`: a number crosses a slot's edge (e.g. «−{{x.gap}}», «kr {{x.gap}}», «{{a}}{{b}}»).
   - `slot_value_mismatch`: a slot's text does not read as its value.
6. **Location:** the code is in `src/explanation/`, in `number-parser.ts`, `number-words.ts`, `figure-test.ts` and `template.ts`. `parseTemplate` and `fillTemplate` move from `scripts/explain/request.ts` to `template.ts`, and `request.ts` re-exports them. AGENTS.md is corrected in this PR.
7. **Attempts:** `MAX_ATTEMPTS = 3` (in total) in `scripts/explain/request.ts`.
   - **What is sent again:** a template refusal, a figure-test refusal or `stop_max_tokens` is sent again in a new batch of only those companies. `no_result_in_batch` and `analysis_changed` are not.
   - **When a row is written as failed:** only after its last attempt, with its reason in `run.step2.failures`.
   - **Counts:** `run.step2.counts` holds `attempts` (companies sent per attempt).
   - **Resume:** a resumed interrupted run starts again at attempt 1 (no migration).
   - **The ceiling** checked against `--max-usd` is the worst case, `MAX_ATTEMPTS` × the one-send ceiling, checked once before anything is sent. Why: the number Meinich approves is then the most a run can spend, fixed before the first request, with no running total to get wrong. A check before each batch would let a run start that cannot finish its attempts.
   - **What `--plan` prints:** the one-send ceiling and the ceiling over all attempts.
   - **No model call in 4.2:** every test runs on stored responses, and there is no sample run.
   - **The 4.3 entry** ("Refused rows in the full run") is edited: 4.2 owns the attempts within one run. 4.3 keeps sending again across runs (`decideWork`), R13's write rule and P3.
8. **Loader** (corrected by Meinich before approval, 2026-11-27: `loader` holds SELECT, INSERT and TRUNCATE on `register.explanation` and no DELETE, `supabase/migrations/20261126120000_explanation.sql:61`, so the loader never deletes; no migration and no new grant):
   - `loadSeed` loads every other table first. `explanation.csv` is not copied.
   - In the same transaction it reads each row of `explanation.csv`, checks it against the analysis computed in that transaction, and inserts only the rows that pass.
   - `loadSubject` and `loadCandidates` take an optional sql client (default `readerSql()`), and `loadSeed` passes its transaction.
   - A test fails if anything under `src/app` or `src/components` passes a client to either function.
   - AGENTS.md's "readerSql() is the request path's one database client" is corrected to say so.
   - The report is the orgnr and the reason on stderr, never the template's text. It is never written into a committed file, the spec, the PR or `docs/ai-log.md`.
9. **Seed time:** a `deferred-work.md` entry owned by Story 5.5 records:
   - the measurement: run.step2 id 213, `--plan --all`, 205 s for 10 371 subjects, 4 632 with a group;
   - a time limit for `pnpm seed`, because a grader runs the README in 15–20 minutes.
   It also names Story 5.7 (fresh clone).
10. **Known-bad set:** hand-made values only: no real figure from a sample company, and no orgnr.
11. **No analysis** (Meinich, before approval): a row whose company is not in the dataset, has no filing, or has an empty group has no `ExplanationAnalysis`. It fails as `no_analysis`, second in the order, right after `not_explained`. The figure test compares a row with an analysis, so a missing analysis is checked before any comparison. Nothing is skipped.
13. **Compound and inflected number words** (R14, Meinich, 2026-11-28):
    - A word made wholly of words from `NUMBER_WORDS` is refused («tjuetre», «tohundre», «trettifem»).
    - So are the inflections «doblet», «dobbelte» and «halvert», and the fractions «tredjedel» and «fjerdedel».
    - «beste fjerdedel» passes only as that exact phrase; «en fjerdedel av selskapene» is refused.
    - **A guard against false refusals from this rule.** A test runs every word of `src/messages/nb.json` and of the known-good texts through it; «totalkapitalrentabilitet» is a case of its own.
      - The only words that may be refused are words that are themselves in `NUMBER_WORDS`, and only those in a hand-written list in the test: one entry per text, its nb.json key and the word («tre», «tre», «fire»; Meinich, 2026-11-28).
      - The hits must equal that list exactly, so a new hit and a hit that disappears both fail.
      - A comment says why: the page writes fixed numbers in words in its own copy, and the model may not.
    - `NUMBER_WORDS` and decision 4 are unchanged. A model text with «tre nøkkeltall» is still refused as `number_word`.
    - If the guard finds a common word refused, implementation stops and shows the word to Meinich before the list changes.
12. **Slot precision** (Meinich, before approval): `slot_value_mismatch` compares against a hand-written table per field and unit, rounded half away from zero. The precision is never read from the text and never computed with `format.ts`:
    - a percent figure's own value, median and best quartile: one decimal of percent;
    - days: whole days;
    - turnover: two decimals;
    - kroner (a figure in kroner, and every `gap`): whole kroner;
    - `plassering`: whole percent;
    - `aar` and `antall`: integers.
    `format-coverage.test.ts` tests the table against `format.ts`'s outputs, so the two cannot drift.

## Boundaries & Constraints

**Always:**
- **Fail closed:** a number token the parser cannot read, or one that does not coincide exactly with one slot's span, fails. Any `\p{N}` character outside a readable number fails as `unreadable_number`.
- **The parser** is written from the formats, not from `format.ts`'s code. `format.ts`'s outputs are its test oracle. It reads:
  - U+00A0, U+202F or a regular space as the thousands separator;
  - a decimal comma;
  - U+2212 or hyphen-minus as minus, and «+»;
  - «kr» before or after, and the units «%», «pp», «dager» and «mill. kr».
  A hyphen between two digits is a range, never a minus.
- **The order of checks is fixed** and the first failure is the reason:
  1. `not_explained`
  2. `no_analysis` (decision 11)
  3. `dataset_mismatch`
  4. `digest_mismatch` (covers the company, the peers and every slot)
  5. `filing_year_mismatch` (the row's `filing_year` against the analysis and the `aar` slot's value)
  6. `slot_not_in_analysis`
  7. `slot_ids_mismatch`
  8. `slot_value_mismatch` (decision 12)
  9. `unreadable_number`
  10. `number_outside_slot`
  11. `number_across_slot`
  12. `number_word`
  13. `direction_outside_slot`
  14. `template_refused` (last: Spec Change Log, 2026-11-27)
- **`figureTest` takes no argument that changes which checks run.** A malformed template gives a reason and never throws.
- **A slot's value** is read in its unit, at the precision of decision 12's table:
  - a figure's own value, median and best quartile in `KEY_FIGURE_ROWS[key].unit`;
  - `plassering` in percent, 0–100;
  - `gap` in øre, shown in whole kroner;
  - `aar` and `antall` as integers;
  - `retning`, `rang` and `mangler.dokument` hold no number.
- **Tests** follow AGENTS.md "Testing". Every I/O row names the test that fails with its guard removed, and the report shows each removal and the failing output.
- **The report** lists every change the spec did not ask for, with the output that showed it was needed (Epic 3 retro action 6).
- **The PR and `docs/ai-log.md`** state what could go wrong:
  - a number the parser does not see: number words, «18-49», «13 545» across two slots, a sign outside the slot, a non-Latin digit;
  - a check weakened later.

**Never:**
- a model call, or a sample run;
- the key printed, committed or logged;
- an orgnr or a real sample figure in a fixture;
- a template's text in the loader's report;
- an explanation row in the committed seed (`WHERE false` stays until 5.5);
- deleting a dump;
- weakening `parseTemplate`;
- a client passed to `loadSubject` or `loadCandidates` from `src/app` or `src/components`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Guard test (fails if guard removed) |
|---|---|---|---|
| Format strings (action 11) | every export of `format.ts`, incl. `formatPercentFine`, `formatTurnover`, `formatCount` | each is classified (number text / value / text without number), and the parser reads every number-text output back to its rounded value, negative, zero and ≥ 1 000 included | `test/explanation/format-coverage.test.ts` "every export of format.ts is classified"; "the parser reads every number string format.ts writes" |
| Variants | «-501 428 kr», «−501 428 kr», «1 170 000 kr» (regular space), U+202F, «kr 1 170 000», «8,02 %», «2,85» | read as the number; each, outside a slot, fails `number_outside_slot` | `test/explanation/number-parser.test.ts` (one case per variant); `test/explanation/figure-test.test.ts` "a variant outside a slot is refused: …" |
| Range | «18-49 dager» | 18 and 49, never −49 | `number-parser.test.ts` "a hyphen between digits is a range" |
| Sign or unit outside the slot | «−{{x.gap}}», «kr {{x.gap}}», «{{a}}{{b}}» | `number_across_slot` | `figure-test.test.ts` "a sign or unit beside a slot …" (three cases) |
| Slot text and value disagree | a slot whose text is not its value in its unit; a percent slot of value 0,134 with the text «13 %» | `slot_value_mismatch` | `figure-test.test.ts` "a slot whose text is not its value"; "0,134 written as «13 %» is refused" |
| Precision table (decision 12) | the hand-written table per field and unit | each entry's rounding equals what `format.ts` writes for that unit, ties and negatives included | `format-coverage.test.ts` "the precision table matches format.ts" |
| No analysis (decision 11) | a row whose company is not in the dataset, has no filing, or has an empty group | `no_analysis`; also a known-bad case | `figure-test.test.ts` "a row without an analysis" (three cases) |
| Other digits | «٣», «²» outside a slot | `unreadable_number` | `figure-test.test.ts` "a numeric character that is no readable number" |
| Company | another subject's analysis | `digest_mismatch` | `figure-test.test.ts` "another company's analysis" |
| Year | `filing_year` ≠ the analysis's, or ≠ the `aar` value | `filing_year_mismatch` | `figure-test.test.ts` "another year" (two cases) |
| Dataset | `dataset` ≠ the loaded tag | `dataset_mismatch` | `figure-test.test.ts` "another dataset" |
| Unreadable (decision 5) | the six cases | each with its own reason | `figure-test.test.ts` one test per reason |
| Number words (decision 4) | «tre», «to», «fire» as words; «beste fjerdedel», «totalkapitalrentabilitet», «tredje største kapitalgapet», «i prosent» | refused `number_word`; the others pass | `figure-test.test.ts` "number words: …" |
| Compound and inflected number words (R14, Meinich 2026-11-28) | «tjuetre», «tohundre», «trettifem»; «doblet», «dobbelte», «halvert»; «tredjedel», «fjerdedel»; «en fjerdedel av selskapene»; «beste fjerdedel»; «totalkapitalrentabilitet»; every word of `src/messages/nb.json` and of the known-good texts | the first eight refused `number_word`; «beste fjerdedel» passes only as that exact phrase; «tre nøkkeltall» in a template refused; every other word passes, and the refused words of nb.json equal the hand-written list exactly | `figure-test.test.ts` "compound and inflected number words: …"; "«beste fjerdedel» passes, «en fjerdedel av selskapene» is refused"; "no word of nb.json or the known-good texts is refused" |
| Direction (decision 3) | «under medianen» outside a slot | `direction_outside_slot` | `figure-test.test.ts` "a direction phrase outside its slot" |
| Known-bad set | `test/fixtures/figure-test/known-bad.json` | each fails with its stated reason; the count is in the title and equals the file's length | `test/explanation/known-bad.test.ts` "rejects all N known-bad texts, each for its own reason" |
| Known-good set | `test/fixtures/figure-test/known-good.json` | each passes | `known-bad.test.ts` "passes all M known-good texts" |
| Every reason covered | the reason union | each reason is the stated reason of at least one known-bad case | `known-bad.test.ts` "every reason has a known-bad case" |
| Attempts | stored responses: refused, refused, good; and refused ×3 | the first is stored at attempt 3; the second is failed after 3 with its reason; `counts.attempts` is [n, …] | `test/explain/run.test.ts` "a refused company is sent again, up to MAX_ATTEMPTS"; "failed after the last attempt, with its reason" |
| Not resent | `no_result_in_batch`, `analysis_changed` | failed at once | `run.test.ts` "a missing result is not sent again" |
| Ceiling | `--max-usd` between 1× and 3× the one-send ceiling | refused, nothing sent; `--plan` prints both ceilings | `run.test.ts` "refuses when the ceiling over all attempts is above --max-usd"; "--plan prints the ceiling over all attempts" |
| Figure test in step 2 | a template `parseTemplate` accepts but the figure test refuses (a number word) | sent again, then failed | `run.test.ts` "the figure test refuses what parseTemplate accepts" |
| Loader (AD-16, decision 8) | the committed seed plus explanation rows built in the test (orgnrs from `src/demo-companies.ts`): demo A good, demo A bad, a stale digest, and a company with no analysis | only the good row is inserted, never one that fails; the others are on stderr with orgnr and reason, never the text; no DELETE is issued; rolled back | `test/db/seed-explanations.test.ts` "inserts only explanations that pass, and names the rest"; "a stale digest is withheld"; "a row without an analysis is withheld" |
| Committed seed | `seed/demo/explanation.csv` | header only; export `WHERE false` | `test/db/seed.test.ts` "the committed seed holds no explanation" (unchanged) |
| Client boundary (decision 8) | `src/app`, `src/components` | no call passes a client to `loadSubject` or `loadCandidates` | `test/request-path-client.test.ts` |
| Counts (decision 1) | 1036 | «1 036» (U+00A0) everywhere a count is shown | `test/engine/format.test.ts` "formatCount groups thousands"; `test/analysis/company-header.test.ts` "a count of 1 036"; e2e oracles use `formatCount`; `failed-subject.spec.ts:60` admits U+00A0 |
| Move | `parseTemplate` in `src/explanation/template.ts` | 4.1's tests pass unchanged | `test/explain/run.test.ts` (existing); `test/classify/key-boundary.test.ts` |

</frozen-after-approval>

## Code Map

- `scripts/explain/request.ts`: `parseTemplate`, `fillTemplate`, `SLOT_REFERENCE` and `TemplateRefusal` move to `src/explanation/template.ts`. `src/` may not import `scripts/explain` (`test/classify/key-boundary.test.ts`). The prompt, `MODEL_ID`, `MAX_TOKENS` and the new `MAX_ATTEMPTS` stay here.
- `src/analysis/explanation-payload.ts`:
  - reused: `Slot` (id, text, `WireDecimal` value), `YEAR_SLOT`, `COUNT_SLOT`, `MISSING_DOCUMENT_SLOT`, `analysisDigest`, `ExplanationAnalysis`;
  - line 306 (the count) uses `formatCount`;
  - line 303 (the year) keeps `String(...)`, since a year takes no separator.
  The slot unit comes from `KEY_FIGURE_ROWS[key].unit` (`src/analysis/key-figure-rows.ts`).
- `src/engine/format.ts`: 28 exports, classified in the Design Notes; the new one is `formatCount`.
- `scripts/explain/run.ts`:
  - `collect` (234): `parseTemplate` and then `figureTest`; collects the companies to send again;
  - `runExplain` (323): one batch; it now loops up to `MAX_ATTEMPTS`;
  - the ceiling check is ×`MAX_ATTEMPTS`;
  - `planLines` prints both ceilings.
  The stored responses are in `test/fixtures/explain/responses.json`.
- `scripts/seed-load.ts`:
  - `loadSeed` (121): copies every table but `explanation`; after the dataset row, it reads `explanation.csv`'s rows, checks each and inserts only those that pass;
  - `main` (163) prints the withheld rows;
  - plain `node`, so the analysis is reached through `runnerImport` as in `scripts/explain.ts:106–118`.
  Keep `loadSeed(tx, plan)` callable from `test/db/` directly.
- `src/server/analysis.ts`: `loadSubject` (187) and `loadCandidates` (325) take `sql = readerSql()`. `scripts/explain-compute.ts` `subjectAnalysis` and `candidatesOf` pass it through. The candidate cache is keyed per client.
- `test/db/seed.test.ts`: plans are built from the committed seed with files replaced in `plan.files` (line 322); the same pattern for explanation rows.
- **Counts** (decision 1), each `String(...)` of a count becomes `formatCount`:
  - `company-header.tsx:53`, `peer-list.tsx:214,310`, `peer-funnel.tsx:100,108,127`, `oversikt-hero.tsx:74`;
  - `key-figure-rows.ts:262,288`, `decomposition-view.ts:98,104`, `beeswarm.ts:361,362,463,477,483,518`, `size-band.ts:77`, `peer-change.ts:135`;
  - `provenance.ts:238,240,241,251,254,787,788,833`, `absence-state.ts:109`, `oversikt-cards.ts:159`, `waterfall-view.ts:185`, `search-field.tsx:467`.
  Not counts, so they stay: years, `MIN_PEERS`, `DAYS_PER_YEAR`, share steps and keys.
- **E2e:**
  - `e2e/peers.spec.ts:48` and :164, `e2e/peer-adjust.spec.ts:44`, :81 and :245, and the `key-figures.spec.ts` count strings use `formatCount`;
  - `e2e/failed-subject.spec.ts:60` admits U+00A0 in its regex.
- **Docs:**
  - AGENTS.md: `parseTemplate`'s place, the client sentence, the figure test, `MAX_ATTEMPTS`, the loader check;
  - `prd.md` and its `.memlog.md`, `epics.md` 4.2/4.3 AC 1, `deferred-work.md` (the count entry resolved, the 4.3 attempts entry, the name check, the 5.5 seed-time entry), the Epic 3 retro action 11 row, `docs/ai-log.md`, `sprint-status.yaml`.
- **Sources for the known-bad set:** `docs/ai-sessions/2026-11-27-story-4-1-explanations-batch.md` (run 181's seven templates at :160–173; run 193 at :325–330; run 199 at :508ff). The figures are replaced with hand-made values.

## Tasks & Acceptance

**Execution** (one commit each, in this order):
- [x] `src/engine/format.ts`, `test/engine/format.test.ts`, the count call sites, `test/analysis/company-header.test.ts`, e2e oracles -- `formatCount` and every count through it -- decision 1.
- [x] `src/explanation/template.ts`, `scripts/explain/request.ts` -- the move, with 4.1's tests unchanged.
- [x] `src/explanation/number-parser.ts`, `number-words.ts`, `test/explanation/number-parser.test.ts`, `format-coverage.test.ts` -- the parser.
- [x] `src/explanation/figure-test.ts`, `test/explanation/figure-test.test.ts`, `test/fixtures/figure-test/*.json`, `test/explanation/known-bad.test.ts` -- the figure test and the sets.
- [x] `scripts/explain/run.ts`, `scripts/explain/request.ts`, `test/explain/run.test.ts`, `test/fixtures/explain/responses.json` -- attempts and the ceiling.
- [x] `src/server/analysis.ts`, `scripts/explain-compute.ts`, `scripts/seed-load.ts`, `test/db/seed-explanations.test.ts`, `test/request-path-client.test.ts` -- the loader check.
- [x] Review fixes (a separate commit).
- [x] Docs: AGENTS.md, PRD and memlog, epics.md, deferred-work.md, the retro row, `docs/ai-log.md`, the session file, `sprint-status.yaml`.

**Acceptance Criteria:**
- Given the full verification in AGENTS.md "Testing", then every step passes, and `git status seed/` shows nothing changed.
- Given `pnpm explain --plan`, then it prints the one-send ceiling and the ceiling over all attempts, and sends nothing.
- Given the payload measurement, the request path's payload per tab grows only by the count's separators.

## Implementation Notes

- One implementation subagent, one task at a time, each reviewed by the BMAD session before the next. Commits from `1eb2f15` to `3eebae0`, then the review fixes `c57f28a`, `3771faf`, `394d666` and `e99780c`.
- Task 4 first added a hook (`options.parseTemplate`) to reach `number_outside_slot`. It was rejected; see the Spec Change Log.
- Changes the spec did not ask for, each with the test that fails without it, are listed in the session file `docs/ai-sessions/2026-11-27-story-4-2-figure-test.md`. The main ones are the resumable pending companies inside the ceiling, and the refused load when rows exist with no check.
- R14 (compound and inflected number words) was taken into 4.2 as decision 13 (Meinich, 2026-11-28).

## Spec Change Log

- **2026-11-28, Meinich:** the guard in decision 13 is for false refusals from the R14 rule. The page's own numbers in words in `nb.json` («Tre nøkkeltall fra regnskapet», «Kontroll av de tre andelene», «fire poster») are in an exact list of expected hits. The first wording, «every word of nb.json must pass», was the review session's and too broad.

- **2026-11-28, Meinich:** R14 is taken into 4.2 as decision 13: compound number words, the inflections «doblet», «dobbelte» and «halvert», the fractions «tredjedel» and «fjerdedel», and «beste fjerdedel» only as the exact phrase. A guard against false refusals runs every word of `nb.json` and of the known-good texts through the rule.

- **2026-11-27, Meinich:** `template_refused` moved last in the order. Before the move, `parseTemplate`'s digit check made `number_outside_slot` and `unreadable_number` for `\p{Nd}` unreachable with the real code. Found by the implementation subagent. The hook `options.parseTemplate` is rejected as a weakening and removed in its own commit. A test shows that `figureTest` gives a reason, and never throws, for each of these malformed templates: «{{», «}}», «{{a», «{{}}», «{{{a}}}», «{{a.gap}}}» and an empty string. Each expected reason is in a hand-written table.

## Review Triage Log

### Review of the diff from `5341057` (2026-11-27)

Three layers: Blind Hunter (BH), Edge Case Hunter (EC) and Verification Gap (VG). The BMAD session checked each finding against the code before its verdict.

| # | Layer | Finding | Verdict | Route |
|---|---|---|---|---|
| R1 | VG | the `antall` slot's grouping is pinned by no test: with `String(...)` back in `explanation-payload.ts`, or at a view site other than the header, every test passes; the `resolved:` line in `deferred-work.md` cites tests that do not reach the slot | medium | patch: a payload test with 1 036 peers, a view test with a count ≥ 1 000, and the `resolved:` line corrected |
| R2 | BH | no rendered page shows a grouped count (the demo groups are under 1 000) | low | patch, with R1: the view-level unit test |
| R3 | VG | a retried company's `sample` flag is not asserted on attempts 2 and 3 | medium | patch: a sample-mode retry test |
| R4 | VG | the loader's dataset check is not tested through the loader | medium | patch: "a row from another dataset is withheld" |
| R5 | VG | the real payload's days, turnover, kroner-unit and `mangler.dokument` slots never meet `figureTest`, so a drift in `key-figure-rows.ts` would refuse whole classes of text unseen | medium | patch: every real slot of demo A and B through `figureTest` |
| R6 | BH | a payload fault (`slot_value_mismatch`, digest, year or dataset) is sent again as if the model were at fault | low | reject: decision 7 resends every figure-test refusal; R5's test catches the payload faults in CI before any run |
| R7 | BH, VG | `moduleRunnerCheck`, the CLI's real path, is run by no test | medium | patch: a test that `moduleRunnerCheck(root)()` resolves both functions |
| R8 | EC | a magnitude after a unitless slot («{{x.egen}} mrd.», «mill», «MNOK», «‰») reads as the slot's number | medium | patch: the parser reads these as units, so the token crosses the slot's edge |
| R9 | EC | an en dash or «±» right before a slot («–{{x.gap}}») is read as no sign, though a reader sees a minus | medium | patch: an en dash or «±» with no digit before it and a digit after it is a sign |
| R10 | EC | text in NFD («åtte» with a combining ring) splits into letters and slips past the number words | low | patch: NFC before the word and phrase checks |
| R11 | EC, BH | `counts.attempts[0]` leaves out the resumed companies | low | patch: they count at attempt 1 |
| R12 | BH | formatting slips: `const name =options…` (`run.ts`), `export type LoadResult ={` (`seed-load.ts`) | low | patch |
| R13 | BH | the known-good set holds six texts; templates `parseTemplate` accepted in 4.1 are not replayed | medium | patch: the stored templates in the 4.1 session file, as templates, with hand-made values |
| R14 | BH, EC | compound and inflected number words pass: «tjuetre», «tohundre», «trettifem», «dobbelte», «doblet», «halvert», «tredjedel», «dusin» | medium | intent gap, put to Meinich: taken into 4.2 as decision 13 (2026-11-28) |
| R15 | BH | after a withheld row, `pnpm seed:export` cannot write `explanation.csv` back unchanged, and `parseCsv` maps `""` to NULL as COPY would not | medium | defer: Story 5.5 lifts `WHERE false` and owns the export's rule and round trip |
| R16 | BH | `DIRECTION_PHRASE` matches only the three phrases («over median», «under snittet» pass) | low | defer: decision 3 sends the rest to 4.3's phrase test; the 4.3 entry gets these |
| R17 | BH | an unknown `status` is withheld as `not_explained`; `dataset` is cast | low | reject: each is withheld and reported with its orgnr, not silent; a value that is neither tag fails `dataset_mismatch` |
| R18 | EC | a malformed `filing_year` or `slot_ids` refuses the whole load | low | reject: a malformed seed file refuses, as the other loader checks do |
| R19 | EC | `subjectAnalysis` throwing aborts the seed | false | reject: it throws only on an engine invariant, and a loud failure there is correct |
| R20 | EC | a blank line in `explanation.csv` raises a field-count refusal | false | reject: the committed header-only file loads (`test/db/seed-explanations.test.ts` "the committed seed loads zero explanations"), so the trailing line break gives no row |
| R21 | EC | a resumed run starts again at attempt 1, so a company can be sent more than three times across resumes | false | reject: decision 7 says a resumed run starts at attempt 1 |
| R22 | EC | a stop between `collect` and `send` leaves rows pending on an ended batch | low | reject: the next run collects that batch and continues at attempt 1, as decision 7 allows |
| R23 | BH | `request-path-client.test.ts` misses renamed imports, spread arguments, `src/proxy.ts` and other `src/server` modules | low | reject: no such call exists, and the test covers the decision's scope (`src/app`, `src/components`) |
| R24 | BH | «every count through `formatCount`» is not enforced by lint; `String(MIN_PEERS)` remains | low | reject: `MIN_PEERS` is a fixed 10, not a counted value |
| R25 | BH, VG | no session file or `docs/ai-log.md` entry on the branch | false | reject: the Docs task writes both after this review, before the PR |


### Review of PR #93 (review session, 2026-11-28)

Posted on `860d36f` by Meinich: https://github.com/IBE160-2026/G97-meinich/pull/93#pullrequestreview-6099566316. Each finding is the review session's, probed on the branch with `node --experimental-strip-types`. Meinich merged with no change, so both go to `deferred-work.md`; three further comments acknowledged `figureTest`'s fixed signature, `SLOT_PRECISION` and the ceiling's safe overcount of resumed companies.

| # | Finding | Route |
|---|---|---|
| P1 | number words that pass `numberWordsIn`: «toårig» and «fireårig» (a number word joined to another word), «en tredel», «dobbel», «trefjerdedeler» | Story 4.3, beside «dusin», «kvart» and «hundrevis» (deferred-work.md) |
| P2 | the loader does not read `sample`: a `sample = true` row in `explanation.csv` that passes the figure test would be loaded; no risk while the export writes `WHERE false` | Story 5.5, which lifts `WHERE false` (deferred-work.md) |

## Design Notes

**`format.ts` exports (28 before `formatCount`):**
- **Number text, which the parser must read:** `formatKroner`, `formatKronerExact`, `formatSignedKroner`, `formatMillions`, `formatMillionsNumber`, `formatPercent`, `formatPercentFine`, `formatPercentNumber`, `formatFactor`, `formatWholePercentNumber`, `formatWholePercent`, `formatPercentagePoints`, `formatPercentagePointsFine`, `formatDays`, `formatDaysNumber`, `formatTurnover`, `formatMultiple`, `formatBandFactor`, `formatOrgnr`, `formatReadDate` (read as 3 and 2026).
- **Values, not text:** `wholePercent`, `wholeKroner`, `shownPercent`, `shownPercentFine`, `shownDays`, `shownTurnover`.
- **Text without numbers:** `formatKommune`, `lowerFirst`.
- **In a slot today:** `formatPercent`, `formatDays`, `formatTurnover`, `formatKronerExact`, `formatWholePercent`, and the year and the count.

**The span rule, example.** The template «Gapet er −{{driftsmargin.gap}} per år.» fills to «Gapet er −2 125 096 kr per år.». The parser reads one token, «−2 125 096 kr». It starts one character before the slot's span, so the check is `number_across_slot`, although no digit stands outside a slot.

**Measurements (2026-11-27, local database):**
- `pnpm explain --plan --all` (run.step2 id 213): 205 s, 10 371 AS subjects, 4 632 with a peer group.
- The committed seed holds no explanation, so `pnpm seed` gains nothing until Story 5.5.

## Verification

Full verification in the order of AGENTS.md "Testing", plus the payload growth per tab after gzip against `main`.
