---
title: 'Story 5.5a: The explanation input and the new full run'
type: 'feature'
created: '2026-12-01'
status: 'in-progress'
baseline_commit: '9759702ae3e80e895ae8d769fd2198f2aa1782fa'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-5-context.md'
  - '{project-root}/_bmad-output/implementation-artifacts/spec-4-4-the-explanation-card.md'
  - '{project-root}/_bmad-output/implementation-artifacts/spec-4-3b-the-full-explanation-run.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Ten `deferred-work.md` entries change what the model is sent, the rules its text must pass, or how stored rows are judged, and each forces a new run if it lands after one. Story 4.3b's full run (run.step2 id 464) failed 239 rows only because the model left out the note, a fixed sentence.

**Approach:** Make every digest, prompt and R14 change first, with its tests. Then measure `CENTRAL` again, run two confirmation samples and one full run, each after its `--plan` and Meinich's yes to the ceiling. Issue #102, branch `story/5.5a-explanation-input`, one PR. The spec is kept whole (Meinich, 2026-12-01): everything lands before one paid run.

## Decisions (checkpoint 1, Meinich 2026-12-01; counts from the local database, `.local/scratch-5.5a/`, totals only)

1. **The note (lines 474, 486).**
   - `mangler.dokument` leaves the slot table, the payload and `SLOT_FIELD_MEANINGS`. `ExplanationAnalysis` gets `note: string | null` (`noteMessage`'s text), outside the payload and the digest.
   - The card shows the note itself, as its own paragraph (`data-card="note"`), never inside the model's text, never marked ✦ and never a link. It shows in every card state (`shown`, `adjusted`, `none`, `withheld`, `nothing`) whenever the default analysis has a note. The note is a fact about the subject's own filing, the same for every group, and no model writes it. With no default analysis (an empty standard group), there is no note.
   - The note is never shown twice: the figure test refuses `{{mangler.dokument}}` in a template as `slot_not_in_analysis`, and the card adds its one copy.
   - R14 no longer requires the note. `note_paraphrase` and `NOTE_PARAPHRASES` are unchanged.
   - PRD FR-54 (R14's list), `epics.md` and `.memlog.md` change in the same PR.
   - Class: digest change + prompt-hash change + phrase-test change. Counts: 4 313 payloads get a new digest. 3 951 explained templates hold the slot, none twice. 303 failed rows have the note and no capital gap. The 239 of run 464 that failed only on the note are sent again, because every row goes stale.
2. **`vare` joins `NEVER_STRENGTH`, so it is never Største styrke on the page or a strength in the payload.**
   - The rule is written in three places, and all three gain cost of goods share (3) in the same commit as `NEVER_STRENGTH`: `docs/key-figures.md:180`, `epics.md:2163` (Story 3.4, «no-direction figures and kontantandel never qualify») and `EXPERIENCE.md:188` («6, 8, 13, 14 and kontantandel never qualify»; the review's grep missed this one). The PRD does not state the rule. The ↓ direction stays.
   - Class: digest change + page change. Counts: 49 analyses change (47 explained, 2 failed), and none becomes `nothing_to_explain`.
   - Demo A's Største styrke changes from «Varekostnadsandel, bedre enn 91 %» to «Omløpshastighet driftseiendeler, bedre enn 91 %». Demo B has none, before and after.
   - No e2e asserts demo A's strength card. `test/explain/payload.test.ts` (strength names) and `test/engine/oversikt-cards.test.ts` change.
3. **Rank wording: prompt only.** The rank rule and the fragments stop writing «blant engangsgapene i kapital» after `{{…rang}}`. The legend's `rang` meaning and the slot texts stay. Counts: 249 of the 275 templates with a rank slot hold the doubled wording.
4. **«bedre enn 100 %»: no change.** The page writes the same. Counts: 66 payloads (72 placements), 52 explained templates, 14 failed rows. After the run no change to the prompt, the slot texts or R14 is possible without another run, so 5.5b can only report a finding.
5. **Prompt pattern: fragments per kind.**
   - The one worked pattern becomes one short fragment each for a profit gap, a capital gap and a strength, plus the rule that the fragments show the rules and are not a sentence to copy.
   - Variety is the share of stored templates holding the run-237 skeleton (today 4 227 of 4 257). It is reported for each confirmation and the full run, totals only, and is not a threshold. The phrase test is unchanged.
   - The fallback to the current pattern takes a new sample run, with its own `--plan` and Meinich's yes.
6. **R13: a refusal at the last attempt replaces an older explained row.**
   - A refusal by `parseTemplate`, the figure test or the phrase test at the last attempt, or `stop_max_tokens` at the last attempt, writes a failed row over the stored explained row of the same (orgnr, sample).
   - `no_result_in_batch`, `analysis_changed` and every other failed response leave an explained row standing. Each is counted by reason in `run.step2.counts.stale_kept`.
   - AGENTS.md's write rule is updated, with one test per case.
7. **One way to the default analysis.** `standardAnalysis(orgnr, standardGroup, filing)` in `explanation-payload.ts` (shown group with no `ekskl`, the count check, `explanationAnalysis`) is called by `defaultAnalysis` and by the page's `explanationShown`. A boundary test holds `explanationAnalysis` to `explanation-payload.ts` and tests. A db test shows demo A's and B's digests equal through the page's read (`loadCandidates` with the subject's orgnr) and `pnpm explain`'s (`subjectAnalysis`). Class: code only, 0 digests changed.
8. **X1.**
   - Every run, `--plan` included, runs `figureTest` and `phraseTest` on each stored explained row that would count as `unchanged`.
   - A row they refuse is counted under `withheld_by_checks` by reason and is sent, so it is in the ceiling.
   - `promptHash` covers no check module and no test. Class: code only. Today 0 of 4 257 are refused.
9. **Thresholds, from the run's own `run.step2` record:**
   - the same 20: at least 18 of the 19 sent;
   - the capital sample: at least 19 of 20, `explained` + `unchanged`.
10. **`CENTRAL`.**
    - Measured from run 464's three batches through the results endpoint: reads only, no model call, and the key is never printed.
    - The payload kind of each request comes from the current analysis; the request's digest is checked against it.
    - Only token totals per kind are kept: no text and no orgnr in any file, terminal or spec. The comment in `plan.ts` names run 464.
    - `CENTRAL` is a measured constant, not a guard, so it has no row in the matrix. Implementation Notes record the measurement: run 464, the requests counted, and the token totals per kind (checkpoint 2, Meinich 2026-12-02).
    - `SYNTHETIC_EXPLANATION` (`e2e/synthetic.ts`) holds no `{{mangler.dokument}}`: its subject has no note, so it stays as it is.
11. **Expected `--plan --all` before the full run:** 4 632 analyses, 59 `nothing_to_explain`, 4 573 to send, 287 with a capital gap, `unchanged` 0, `failed_unchanged` 0, `withheld_by_checks` 0.
    - The ceiling over three attempts is about $17,09. It is $17,2029 on today's payloads (run 464's own ceiling, reproduced), and $17,0860 with the note and its legend entry out.
    - The new prompt's length moves it by a few cents; `--plan` gives the real figure.
    - After the run and a restore of its dump: `unchanged` = the run's explained, `failed_unchanged` = its failed, nothing sent, `withheld_by_checks` 0.

## Boundaries & Constraints

**Always:**
- The model is called only after Meinich's yes to each ceiling `--plan` prints. The key stays in `.env`; it is never printed, committed or logged.
- Rows change only through `pnpm seed`, `pnpm restore:documents`, `pnpm restore:explanations` and `pnpm explain`'s own writes. Anything else is asked of Meinich first, and every subagent prompt carries this rule.
- `pnpm dump:explanations` runs before the first write to `register.explanation` and after the full run.
- Blinding: no text, classification or orgnr of the 845 labelled-set companies in any output or committed file. Totals only.
- The figure and phrase tests are never weakened.
- The PR reports each tab's payload growth after gzip against `main`.
- Commits come in logical steps; nothing is pushed before Meinich says so.

**Never:** No change to `seed:export`'s `WHERE false` (5.5b). No change to the prompt, the slot texts or R14 after the full run.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Test that fails with the guard removed |
|---|---|---|---|
| Note as a slot | a template with `{{mangler.dokument}}`, payload with a note | figure test `slot_not_in_analysis` | `test/fixtures/figure-test/known-bad.json` «the note written as a slot» (`test/explanation/known-bad.test.ts`) |
| Note not sent | a payload whose basis is not `read` | no `notes`, no `mangler.dokument` in `slot_fields` or slots | `test/explain/payload.test.ts` "the note is not in what the model is sent" |
| Note left to the card | a payload with a note, template without it | phrase test passes | `test/fixtures/phrase-test/known-good.json` «the note left to the card» |
| Paraphrase | a payload with a note, the template says it in its own words | `note_paraphrase` | `test/fixtures/phrase-test/known-bad.json` «the note in the model's words beside the card's» |
| Card, each state | a note in the analysis; `shown`, `adjusted`, `none`, `withheld`, `nothing` | the note once, its own paragraph, no link, no ✦ | `test/analysis/explanation-card.test.ts` "the card shows the note once when %s" (it.each, 5) |
| Card, no note | analysis with no note, or none | no note | `test/analysis/explanation-card.test.ts` "no note without one in the default analysis" |
| Note on a real page | the seed company outside the demo data (`outsideDemoData()`, basis `not_in_dataset`, no stored text; demo A and B have basis `read` and no note) | card state `none`, the note once in `[data-card="note"]`, no ✦ and no link in it | `e2e/oversikt.spec.ts` "outside the demo data: the card places the note once, with no text" |
| `vare` | `vare` at 0 %, at or beyond beste fjerdedel | not Største styrke, not in `strengths` | `test/engine/oversikt-cards.test.ts` "vare is never Største styrke"; `test/explain/payload.test.ts` strength names |
| Rank wording | `SYSTEM_PROMPT` | no «blant engangsgapene» after a rank slot | `test/explain/run.test.ts` "the prompt writes nothing after a rank slot" |
| Fragments | each fragment, on the fixture analysis | `parseTemplate`, `figureTest`, `phraseTest` pass | `test/explain/run.test.ts` "each fragment of the prompt passes both tests" (replaces "the prompt's worked pattern passes both tests") |
| R13 replaces | an older explained row; the last attempt refused by parse, figure, phrase or `stop_max_tokens` | a failed row replaces it | `test/explain/run.test.ts` "a refusal at the last attempt replaces an older explained row: %s" (4); `test/db/explanation.test.ts` "a final refusal replaces an explained row" |
| R13 keeps | the same row; `no_result_in_batch`, `analysis_changed`, another failed response | the row stands, counted in `stale_kept` | `test/explain/run.test.ts` "%s keeps an older explained row and is counted" (3); `test/db/explanation.test.ts` "a kept row is not replaced" |
| One way | page and explain | one function; equal digests for demo A, B | `test/explanation-boundary.test.ts` "explanationAnalysis is called only by explanation-payload.ts"; `test/db/explanation-default.test.ts` "demo A's and B's digests are the same on the page and in pnpm explain" |
| X1 | a stored explained row the current checks refuse | counted in `withheld_by_checks`, sent, in the ceiling | `test/explain/run.test.ts` "a stored row the checks refuse is sent and counted by reason"; "--plan puts withheld rows in the ceiling" |
</frozen-after-approval>

## Code Map

- `src/analysis/explanation-payload.ts` -- `SLOT_FIELD_MEANINGS`, `explanationAnalysis` (the note at line 408), `defaultAnalysis`; new `standardAnalysis`
- `src/analysis/explanation-card.ts` -- the view gains `note`; `slotLink`'s note case goes; `src/components/analysis/explanation-card.tsx` renders it
- `src/components/analysis/analysis-page.tsx:177-190` -- `explanationShown` → `standardAnalysis`
- `src/analysis/oversikt-cards.ts:109` -- `NEVER_STRENGTH`; `docs/key-figures.md:180`
- `src/explanation/phrase-test.ts:352-365` -- R14; `src/explanation/figure-test.ts:111` -- `slotKind`'s note case
- `scripts/explain/request.ts` -- `SYSTEM_PROMPT` (rules at lines 45, 55, 60, 66 and 67)
- `scripts/explain/plan.ts` -- `CENTRAL`, `decideWork` (X1, which needs the template, the slot ids and the dataset)
- `scripts/explain.ts:96-125` -- the stored read and the upsert (R13); `scripts/explain/run.ts:507-590` -- `fail`/`refuse`/`apply`
- Fixtures and tests with the note: `test/fixtures/{figure-test,phrase-test}/*`, `test/explanation/{phrase-fixture.ts,phrase-test.test.ts,fill.test.ts,known-bad.test.ts}`, `test/analysis/explanation-card.test.ts`, `test/explain/{payload,run}.test.ts`
- Docs: AGENTS.md (the note, R14, the write rule, X1, `withheld_by_checks`); PRD FR-54 line 842; `epics.md`; the PRD's `.memlog.md`

## Tasks & Acceptance

**Execution (one commit per group):**
- [ ] `src/analysis/oversikt-cards.ts`, `docs/key-figures.md`, `epics.md:2163`, `EXPERIENCE.md:188`, tests -- `vare` in `NEVER_STRENGTH`
- [ ] `src/analysis/explanation-payload.ts`, `analysis-page.tsx`, boundary and db tests -- `standardAnalysis`, one way
- [ ] payload, figure test, R14, card and component, fixtures and tests -- the note
- [ ] `scripts/explain/request.ts`, tests -- fragments, the rank rule, the note rules out
- [ ] `scripts/explain.ts`, `run.ts`, `plan.ts`, tests -- R13, X1
- [ ] `scripts/explain/plan.ts` -- `CENTRAL` from run 464 (scratch measurement, totals only)
- [ ] AGENTS.md, PRD, `epics.md`, `.memlog.md`, `deferred-work.md` (resolve the 10, leave the abbreviations open until after the run)
- [ ] Full verification (AGENTS.md 1–7), payload growth per tab
- [ ] Runs: `dump:explanations`; same-20 `--plan`, yes, run; capital `--plan`, yes, run; `--plan --all`, yes, `--all`; `dump:explanations`
- [ ] After the run: every stored row through `figureTest` and `phraseTest` (0 fail), the abbreviation count, the skeleton share; `deferred-work.md` and Implementation Notes

**Acceptance Criteria:**
- Given the full run, when it ends, then every 62.100 AS with a default group has a text, a failure in `run.step2`, or a counted reason, and no stored text fails the figure or phrase test.
- Given the finished run, when 5.5b starts, then no change to the prompt, the slot texts or R14 is left.

## Implementation Notes

## Spec Change Log

## Review Triage Log

## Verification

**Commands:** AGENTS.md "Full verification", steps 1–7 (`dump:explanations` in step 3, `restore:explanations` and `explain --plan --all` in step 7). Each guard of the I/O matrix is removed once, and its failing test's output is recorded here.
