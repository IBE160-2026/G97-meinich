---
title: 'Story 5.5a: The explanation input and the new full run'
type: 'feature'
created: '2026-12-01'
status: 'done'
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
- [x] `src/analysis/oversikt-cards.ts`, `docs/key-figures.md`, `epics.md:2163`, `EXPERIENCE.md:188`, tests -- `vare` in `NEVER_STRENGTH`
- [x] `src/analysis/explanation-payload.ts`, `analysis-page.tsx`, boundary and db tests -- `standardAnalysis`, one way
- [x] payload, figure test, R14, card and component, fixtures and tests -- the note
- [x] `scripts/explain/request.ts`, tests -- fragments, the rank rule, the note rules out
- [x] `scripts/explain.ts`, `run.ts`, `plan.ts`, tests -- R13, X1
- [x] `scripts/explain/plan.ts` -- `CENTRAL` from run 464 (scratch measurement, totals only)
- [x] AGENTS.md, PRD, `epics.md`, `.memlog.md`, `deferred-work.md` (resolve the 10, leave the abbreviations open until after the run)
- [x] Full verification (AGENTS.md 1–7), payload growth per tab
- [x] Runs: `dump:explanations`; same-20 `--plan`, yes, run; capital `--plan`, yes, run; `--plan --all`, yes, `--all`; `dump:explanations`
- [x] After the run: every stored row through `figureTest` and `phraseTest` (0 fail), the abbreviation count, the skeleton share; `deferred-work.md` and Implementation Notes

**Acceptance Criteria:**
- Given the full run, when it ends, then every 62.100 AS with a default group has a text, a failure in `run.step2`, or a counted reason, and no stored text fails the figure or phrase test.
- Given the finished run, when 5.5b starts, then no change to the prompt, the slot texts or R14 is left.

## Implementation Notes

**`CENTRAL` (task 6, decision 10; the orchestrating session, 2026-12-02).** Measured over run 464 (run.step2 id 464) by reading its three batches' results back from the results endpoint, with no model call, in a worktree at the baseline `9759702`, so each analysis was computed on unchanged code. Only totals were kept (`.local/scratch-5.5a/central-result.json`): no text, no orgnr.

| | answers | input tokens | output tokens | mean in | mean out |
|---|---|---|---|---|---|
| without a capital gap | 5 342 | 18 945 855 | 2 212 117 | 3 547 | 414 |
| with a capital gap | 336 | 1 302 090 | 291 649 | 3 875 | 868 |
| total | 5 678 | 20 247 945 | 2 503 766 | | |

Every result succeeded, and every request's digest equals its analysis's. The totals equal run 464's own record, with 4 573, 685 and 420 answers per attempt. The old values (2 930/582 and 3 634/1 244, from sample runs) put output too high and input too low.

**Dispatch of 2026-12-02: the code and documentation tasks only** (Meinich's order: tasks 1–5 and 7; not `CENTRAL`, full verification, the runs or anything after them). Seven commits, `7540df7` … `f90d44c`, on `story/5.5a-explanation-input`, not pushed. No model call, no `pnpm explain` in any mode, no row written or deleted; the only database work was read-only queries and `pnpm test:db` (rolled back).

**Commits:** `7540df7` vare in `NEVER_STRENGTH`; `fdbfa47` `standardAnalysis`; `ac5a048` the note; `226ce8c` the prompt; `6257ba1` R13 and X1; `f90d44c` the docs; and this one, the Implementation Notes.

**Guards removed** (each once, the file restored after and `git diff` checked; unit and db tests through `node node_modules/vitest/vitest.mjs`, since `pnpm exec vitest -t "…"` breaks on the user path with a space; the e2e guard on a fresh build, rebuilt after restoring):

| Row | Guard removed | Failing test (excerpt) |
|---|---|---|
| `vare` | `'vare'` out of `NEVER_STRENGTH` | 4 fail: oversikt-cards "vare is never Største styrke" (expected { kind: 'shown', …(4) } to match object { …(2) }), "strength: 3, 6, 8, 13, 14 and kontant never chosen…"; payload.test "demo A's payload" (expected [ 'Varekostnadsandel', …(1) ] to deeply equal [ …(2) ]), "names each figure's better direction…" |
| One way (boundary) | the page's `standardAnalysis` call replaced by the old `shownGroup` + `explanationAnalysis` | `test/explanation-boundary.test.ts` "explanationAnalysis is called only by explanation-payload.ts": `expected [ Array(1) ] to deeply equal []`; "the page and pnpm explain both call standardAnalysis": `expected false to be true` |
| One way (db) | `if (filing.orgnr === subject.orgnr) continue;` in `assemblePeerGroup` (the page reads candidates without the subject, pnpm explain with every company) | `test/db/explanation-default.test.ts` "demo A's and B's digests are the same on the page and in pnpm explain": `922425620: expected 'a92a6a25…' to be '7fff558c…'` |
| Note as a slot | `id === MISSING_DOCUMENT_SLOT ||` in `figureTest`'s slot check (the case's analysis holds the note's former slot) | `known-bad.test.ts` "rejects all 39 known-bad texts…": «the note written as a slot…: expected { kind: 'fail', …(1) } to deeply equal …» (slot_value_mismatch for slot_not_in_analysis) |
| Note not sent | the note added back to the slot table (`table.add(MISSING_DOCUMENT_SLOT, t(note), null)`) | `payload.test.ts` "the note is not in what the model is sent": `not_in_dataset: expected { id: 'mangler.dokument', …(2) } to be undefined` |
| Note left to the card | R14 requiring the note again (`…(analysis.note === null ? [] : ['mangler.dokument'])` in `required`) | `phrase-known-bad.test.ts` "passes all 8 known-good texts…": `every item named…: expected [ { kind: 'pass' }, …(1) ] to deeply equal [ { kind: 'pass' }, { kind: 'pass' } ]` (every known-good case leaves the note to the card); also "a self-correction: a slot used twice" turns required_slot_missing |
| Paraphrase | `'er ikke med i analysen'` out of `NOTE_PARAPHRASES` | `phrase-known-bad.test.ts` "rejects all 37 known-bad texts…": «the note in the model's words beside the card's (Story 5.5a): expected { kind: 'pass' } to deeply equal { kind: 'fail', …(1) }» |
| Card, each state | `const note = null` in `explanationCard` | 14 tests, among them all five "the card shows the note once when %s" |
| Card, no note | `const note = analysis?.note ?? t('keyFigures.notInDataset.state')` | "no note without one in the default analysis": `none: expected 'Regnskapstallene for dette selskapet …' to be null`; also "a row beside an empty standard group…", "nothing to explain has its own sentence" |
| Rank wording | the old rule back: «…, {{oml.rang}} blant engangsgapene i kapital». The rank is only «blant engangsgapene i kapital»: …» | `run.test.ts` "the prompt writes nothing after a rank slot": `expected [ '{{oml.rang}} ', ' ' ] to deeply equal [ '{{oml.rang}} ', '.' ]` |
| Fragments | the strength fragment's verb removed («og bedre enn {{totalkapitalrentabilitet.plassering}}») | `run.test.ts` "each fragment of the prompt passes both tests": `strength: expected { kind: 'fail', …(1) } to deeply equal { kind: 'pass' }` (placement_without_verb) |
| R13 replaces (run) | `fail(orgnr, item, reason, true)` in `refuse` made `fail(orgnr, item, reason)` | all four "a refusal at the last attempt replaces an older explained row: %s": `expected { orgnr: '100000002', …(11) } to match object { status: 'failed', …(4) }` |
| R13 replaces (db) | the final refusals' upsert without WHERE (every row through the guarded upsert) | `test/db/explanation.test.ts` "a final refusal replaces an explained row": `expected [ { status: 'explained', …(3) } ] to deeply equal [ { status: 'failed', …(3) } ]` |
| R13 keeps (run) | every failed row marked a final refusal (`finalRefusals.add(orgnr)` for any failure, no `countKept`) | all three "%s keeps an older explained row and is counted": `expected { orgnr: '100000011', …(11) } to deeply equal { orgnr: '100000011', …(11) }` |
| R13 keeps (db) | the WHERE of the kept rows' upsert | "a kept row is not replaced", and the existing "a failed write never replaces an explained row", "a sample row never touches a full-run row": `expected [ { status: 'failed', …(3) } ] to deeply equal [ { status: 'explained', …(3) } ]` |
| X1 | every same-digest explained row counted `unchanged` whatever the checks say | "a stored row the checks refuse is sent and counted by reason": `expected [] to deeply equal [ '100000001' ]`; "--plan puts withheld rows in the ceiling": `expected [ …(13) ] to include '  would send 1; unchanged 0; pending 0'`; "with no dataset loaded…" |
| Note on a real page | the note paragraph in `explanation-card.tsx` never rendered (`view.note === 'GUARD-REMOVED'`), on a fresh build | e2e `oversikt.spec.ts` "outside the demo data: the card places the note once, with no text": `[data-card="note"]` `toHaveCount` «Expected: 1», «Received: 0» (run with its `data-state` line taken out, see below) |

**Changes the spec did not ask for:**
- `figureTest` refuses `mangler.dokument` explicitly, whatever the analysis holds, beside the slot leaving the table. Without it the known-bad case «the note written as a slot» could only fail through the fixture's own slot list, so no guard in the code would be removed by taking it out. The case's analysis is given the note's former slot (`extraSlots` in `test/fixtures/figure-test/known-bad.json`, read by `buildAnalysis`), as one built before 5.5a held it.
- The run-181 known-bad templates and four known-good templates of the figure test, and every phrase-test fixture template, lose their trailing `{{mangler.dokument}}`: with the slot gone they would fail on `slot_not_in_analysis` before their own reason. Counts: figure known-bad 38 → 39, the fixture's non-word slots 23 → 22; phrase known-bad 37 (one moved to known-good, one added), known-good 7 → 8.
- `test/explain/payload.test.ts` "the payload holds at most two strengths" looks for the first subject with three strengths, not five: with `vare` out, the search for five ran past the 30 s timeout over the seed.
- The stored responses (`test/fixtures/explain/responses.json`) and `test/db/seed-explanations.test.ts`'s template name demo A's first strength as `oml`, not `vare`; `test/explanation/fill.test.ts` uses `driftsmargin.egen` where it used the note's slot as an arbitrary word slot.
- `test/explain/run.test.ts`'s `storedRow` holds GOOD's stored template, which passes both checks on demo A: with X1 the old one-slot template would be withheld (`required_slot_missing`) and sent, not `unchanged`.
- `Store.write` takes the run's final refusals as a third argument; the Postgres store upserts their rows without the WHERE, and refuses a final refusal that names no failed row of the batch. `stored()` reads the template, slot ids and dataset for X1.
- X1 with no dataset loaded: a stored row is checked against the tag it does not carry and counted as `dataset_mismatch`, as the card does (test "with no dataset loaded, --plan withholds a stored row as dataset_mismatch").
- The technical note's batch-status row and EXPERIENCE.md's explanation-card row state the changes (the note; R13).
- The note is placed last in the card, after the text and its source line or after the sentence, so it is never read as the model's.

**Interpretations:**
- `stale_kept` counts every failure that leaves the run's own explained row standing, `recordFailure`'s too (an expired request or a lost batch at the last attempt), since decision 6 says «every other failed response».
- The `deferred-work.md` entry for `CENTRAL` stays open: its measurement is task 6, left to the orchestrating session. The abbreviation entry stays open until after the run, as the task says.

**Review fixes (coordinator's review, 2026-12-02)**, one commit:
- The profit and strength fragments are rewritten so none holds the run-237 skeleton (test "no fragment holds the run-237 skeleton"); all three still pass "each fragment of the prompt passes both tests". The fragments guard above was taken on the earlier strength fragment.
- `postgresStore.write` is one upsert whose WHERE also admits the final refusals (`or excluded.orgnr::text = any(…)`). With `or` made `and`: "a final refusal replaces an explained row" fails.
- `test/db/explanation.test.ts` "stored() reads back the columns the checks read…": with `slot_ids` out of `stored()`'s SELECT it fails (`expected { …(4) } to deeply equal { …(4) }`).
- `batch_expired` and `batch_lost_not_found` join "%s keeps an older explained row and is counted". With `countKept` out of `recordFailure` both fail.
- `checksRefusal` and `withheld_by_checks` are typed with the figure and phrase tests' reasons; the run header's decision 6 wording is corrected; the R13 entry in `deferred-work.md` answers the question of repeated resends.

**Verification run in this dispatch** (at `f90d44c`):
- `pnpm lint`, `pnpm typecheck`: pass.
- `pnpm test --maxWorkers=2`: 123 files, 2 807 tests passed.
- `pnpm test:db`: 26 of 27 files, 266 of 267 tests passed. The one failure is the known `test/db/derive.test.ts` "rebuilds exactly the rows the table held" (`{ rows: 1419, differing: 2537 }`), which fails on a database with the document dump restored and passes on a seed-only one (Stories 4.3b, 4.4).
- `pnpm build`, `pnpm check:routes`: pass (7 app entries, no server action).
- E2e, chromium, against the already-seeded local database (not reseeded): "outside the demo data: the card places the note once, with no text" and demo A's "the no-text sentence…" both fail on `data-state`, «Expected: "none"», «Received: "withheld"»: the local database holds run 464's 4 257 explained rows, whose digests no longer match after the note and `vare` changes (on CI, which holds no stored text, the state is `none`). With the `data-state` line taken out for one run, not committed, the note test passed (the note once, its text, no ✦, no link). Full verification's `pnpm seed` empties the table, so both run as written there.

**Full verification (the orchestrating session, 2026-12-02, after the review fixes `d2fab0b` and the AI log `a400309`), AGENTS.md steps 1–7:**
1. `check:pins`, `check:env`, `lint`, `typecheck`: pass.
2. `pnpm test --maxWorkers=2`: 123 files, 2 810 tests, pass.
3. `pnpm dump:explanations`: the table was identical to `.local/explanation-dumps/20261201T202112Z` (4 612 rows, md5 `6e19c00fffebe8ec33351cfef22e34ae`), so nothing was written. `pnpm seed` twice and `pnpm seed:export`: `git status seed/` shows nothing changed.
4. `pnpm test:db`: 27 files, 268 tests, pass (`derive.test.ts` too, with the seed loaded and the document dump not restored). `pnpm test:ingest`: 392 passed.
5. `pnpm build`, `pnpm check:routes`: pass.
6. E2e, one worker, one project at a time: `chromium` 212 passed, `db-down` 7 passed, `synthetic --no-deps` 44 passed. The new «outside the demo data: the card places the note once, with no text» ran against the emptied table.
7. `pnpm restore:documents`: documents 2 785, columns 5 556, fingerprints 2 537. `pnpm restore:explanations`: 4 612 rows, md5 per (sample, status) and in total equal to the dump's. `pnpm explain --plan --all`: see below.

- **An incident in step 7, repaired.** Building `main` for the payload measurement, `pnpm install` in a worktree under the scratchpad rewrote the repository's 22 top-level `node_modules` links to that worktree's store (19:42). Steps 1–6 had finished before then; the last e2e log is from 19:41:57.
  - Both restores ran with those links, against an identical install of the same lockfile, and their md5s match.
  - The first `--plan --all` then failed to load `@anthropic-ai/sdk`. `pnpm install --frozen-lockfile` in the repository restored the links: 0 now point outside it.
  - No code, git file or row was touched by it.

**Payload growth per tab against `main`** (`origin/main` `40e8f9a` built in a worktree, both servers on the same seeded database, HTML bytes after gzip -9, `.local/scratch-5.5a/payload-{main,branch}.json`). N is the seed company outside the demo data (e2e `OUTSIDE`, not in the labelled set), whose card now shows the note; demo A and B have basis `read` and no note.

| | Oversikt | Peers | Nøkkeltall | Verdi |
|---|---|---|---|---|
| A | +34 (65 645 → 65 679) | +2 | +3 | +3 |
| B | +5 | −3 | +3 | +3 |
| N | +123 (114 730 → 114 853) | +4 | +2 | +3 |

A's Oversikt grows by its new strength's name (Omløpshastighet driftseiendeler in place of Varekostnadsandel). N's Oversikt grows by the note's paragraph, 296 bytes raw. The other tabs move by −3 to +5 bytes, the build id. Every card's state is `none` (the table is empty after `pnpm seed`).

**`pnpm explain --plan --all` after step 7** (with the old rows restored; run.step2 record written, nothing sent):
- 10 371 subjects, 4 632 with a peer group, 59 nothing to explain, **4 573 to send**, 287 with a capital gap. `unchanged` 0 (every row is stale under the new prompt hash), `withheld_by_checks` none, `failed_unchanged` 0, stale rows none.
- Central $1,3216. One send's ceiling is $5,7384; **the ceiling over 3 attempts is $17,2151**.
- Decision 11 predicted about $17,09 ("a few cents"). The fragments make the prompt longer than the one pattern, so the ceiling is $0,1291 above $17,0860.

**`pnpm explain --plan --sample 20`, the same 20** (run.step2 id 765, nothing sent):
- 41 subjects, 20 with a peer group, 1 nothing to explain, 19 to send, `unchanged` 0, stale rows none.
- Central $0,0055, one send's ceiling $0,0238, **the ceiling over 3 attempts $0,0715**.
- Run 459 had $0,0714 for the same 19.

P8 of the review: the AI log entry is `a400309`; the session file follows the runs.

**Confirmation run 1, the same 20** (run.step2 id 766; Meinich's yes to $0,0715 after `--plan`, id 765; `pnpm explain --sample 20 --max-usd 0.0715`, 3 min 8 s; output to `.local/scratch-5.5a/run-same20.log`, never shown):
- Attempts [19, 1]: one of the 19 was refused at attempt 1 and stored at attempt 2. Result: **19 explained, 0 failed**, `failure_reasons` {}. No text was refused at its last attempt (`refused_written` 0). `stale_kept` {}, `withheld_by_checks` {}.
- **The threshold (at least 18 of 19, from the run record) is met.**
- Cost: 70 359 tokens in and 3 404 out, $0,0044 against a ceiling of $0,0715. Run 460 used 70 777 in and 7 614 out for the same 19; the note's sentence and the old pattern are gone.
- Skeleton share (decision 5, `.local/scratch-5.5a/skeleton.mjs`, totals only): **5 of 19** stored templates hold the run-237 skeleton (4 once, 1 twice), against 4 227 of 4 257 in run 464.

**`pnpm explain --plan --sample-capital 20`, the capital sample** (run.step2 id 767, nothing sent):
- 853 subjects, 349 with a peer group, 329 passed over without a capital gap, 0 nothing to explain. **19 to send, 1 unchanged**: one company is also among the same 20, stored in run 766 under the same digest, model and prompt, as in 4.3b.
- Central $0,0078, one send's ceiling $0,0242, **the ceiling over 3 attempts $0,0726**.
- The comparable ceiling is 4.3b's, $0,0724 (run.step2 id 461, spec-4-3b line 298). `run.step2` stores no ceiling, and 4.3a's spec records its capital runs' costs, not their ceilings.
- Threshold (decision 9): at least 19 of 20, `explained` + `unchanged`, from the run's record.

**Confirmation run 2, the capital sample** (run.step2 id 768; Meinich's yes to $0,0726 after `--plan`, id 767; `pnpm explain --sample-capital 20 --max-usd 0.0726`, 6 min 24 s, exit 1 for its one failed row; output to `.local/scratch-5.5a/run-capital.log`, never shown):
- Attempts [19, 6, 4]: 13 of 19 were stored at the first attempt. Result: **18 explained + 1 unchanged = 19 of 20**, 1 failed, `failure_reasons` {`causal_phrase`: 1}.
- That text was refused at its last attempt and written, with no orgnr, to the gitignored `.local/explain-refused/run-768.jsonl` (`refused_written` 1, `refused_labelled` 0). `stale_kept` {}, `withheld_by_checks` {}.
- **The threshold (at least 19 of 20, `explained` + `unchanged`, from the run record) is met, with nothing to spare.**
- Cost: 113 713 tokens in and 13 446 out, $0,0090 against a ceiling of $0,0726. Run 462 used 90 591 in and 19 624 out for 19 sent, with attempts [19, 3, 1].
- Skeleton share (decision 5, totals only): **10 of the 18** stored in this run (9 once, 1 twice). Over both confirmation runs: 15 of 37.
- R14: the run counts no paragraph lacking a capital gap's rank or gap slot on its own. Its record holds only last-attempt reasons, and `required_slot_missing` is not among them. Earlier attempts' refusals are not recorded by reason.

**For Story 5.5b's reading (Meinich, 2026-12-02), not a threshold:** over both confirmation runs, 15 of the 37 stored templates hold the run-237 skeleton (5 of 19 in run 766, 10 of 18 in run 768), against 4 227 of 4 257 in run 464. The reading counts the share again over the full run's texts and judges whether the text still follows one pattern.

**`pnpm explain --plan --all` before the full run** (run.step2 id 769, nothing sent):
- 4 632 with a peer group, 59 nothing to explain, **4 573 to send**, `unchanged` 0, `withheld_by_checks` none, `stale_failed` none, `failed_unchanged` 0.
- Central $1,3216, one send's ceiling $5,7384, **the ceiling over 3 attempts $17,2151**, the same as run 764 to the cent. Nothing that moves the ceiling has changed since: the sample runs write only `sample` rows.
- R13 (decision 6), from the plan only: `register.explanation` holds 4 257 explained and 316 failed full-run rows (`not sample`), and the plan sends 4 573 = 4 257 + 316. So every one of the 4 257 explained rows is in the send set, and **at most 4 257** can become failed. Only a refusal at the last attempt does that (`parseTemplate`, the figure test, the phrase test, `stop_max_tokens`); every other failure leaves the row standing, counted in `stale_kept`.

**The full run** (run.step2 id 770; Meinich's yes to $17,2151 after `--plan --all`, id 769; `pnpm explain --all --max-usd 17.2151`, 16 min 42 s, exit 1 for its failed rows; output to `.local/scratch-5.5a/run-all.log`, never shown):

| | run 770 (5.5a) | run 464 (4.3b) |
|---|---|---|
| attempts | [4 573, 599, 294] | [4 573, 685, 420] |
| explained | **4 367** | 4 257 |
| failed | **206** | 316 (239 `required_slot_missing`) |
| tokens in / out | 19 400 808 / 1 075 766 | 20 247 945 / 2 503 766 |
| cost | **$1,2390** | $1,6383 |

- `failure_reasons`: `absence_claim` 77, `causal_phrase` 33, `digit_outside_slot` 27, `slot_used_twice` 24, `compares_with_boundary` 15, `direction_outside_slot` 15, `meta_text` 4, `number_word` 2, `unknown_slot` 2, `rank_among_companies` 2, and 1 each for `figure_without_name`, `recommending_phrase`, `repeated_slot_words`, `placement_without_verb`, `rank_word_outside_slot`. No `required_slot_missing`.
- `stale_kept` {}, `lost_batches` 0, `stale_failed` {}. `refused_written` 177, and `refused_labelled` 29 (counted, never written).
- **R13 (decision 6), the old dump against the table** (`.local/scratch-5.5a/after.mjs`, full-run rows):
  - of 4 257 explained before, 4 090 are explained again and **167 are now failed**, each a refusal at its last attempt (`stale_kept` is empty);
  - of 316 failed before, 277 are explained now and 39 failed again;
  - every one of the 4 573 rows was written by run 770.
- **The dump after the run:** `.local/explanation-dumps/20261202T200536Z`, sha256 `6e8e7ad0…cfd92`.
  - full run explained: 4 367 rows, md5 `30efca03d6eb5c0f3201725e4903f978`;
  - full run failed: 206 rows, md5 `f69eb3b14917bca451f22bdf6279b652`;
  - sample explained: 37 rows, md5 `94f23d7463dd76171730891a6c8385a7`;
  - sample failed: 2 rows, md5 `6d5a36a09a58529be0cdace9fbbf78bf`;
  - total 4 612 rows, md5 `4baa5fb48ac70d9080798466b5a57fa8`.
- **No stored text fails the figure or the phrase test.** `pnpm explain --plan --all` after the run (run.step2 id 771, nothing sent) gave `unchanged` 4 367 (= explained), `withheld_by_checks` {}, `failed_unchanged` 206 (= failed), `stale_failed` {} and would send 0. X1 ran both checks on all 4 367 rows.
- **Abbreviations** (the acceptance criterion): over the 4 367 new templates, 1 of 33 985 slots is upper-cased as a sentence's opening, and 0 follow an abbreviation. The rule is unchanged (`deferred-work.md` resolved).
- **Skeleton share** (for 5.5b's reading, not a threshold): 760 of 4 367 templates (17 %), against 4 227 of 4 257 (99 %) in run 464.
- **For 5.5b's reading:** `absence_claim` rose from 17 (run 464) to 77, and `digit_outside_slot` from 0 to 27, among the final refusals. Both are refused, so none is stored, but the reading may look at what the new prompt invites.

## Spec Change Log

- **2026-12-02, Meinich (merge of PR #103 without the review's change):** the last acceptance criterion, that no change to the prompt, the slot texts or R14 is left for 5.5b, is not met. The review of PR #103 found that the profit fragment (`PROMPT_FRAGMENTS.profit`, `scripts/explain/request.ts:51`) writes «ligger {{driftsmargin.retning}} med {{driftsmargin.egen}}», which reads as the distance from the median («ligger under medianen med 4,1 %»), not as the company's own value; 3 052 of run 770's 4 367 stored templates hold it (4 more for another figure), against 0 in the 4.3b dump `20261201T202112Z`, and no phrase-test reason refuses it. Meinich merged without the change and moved it to Story 5.5b: the fragment rewritten, a phrase-test reason with its known-bad and known-good cases, and a new full run after Meinich's yes to its ceiling, before 5.5b draws its 30 texts (`deferred-work.md`, `epics.md` Story 5.5b). The texts of run 770 are therefore not the ones that ship.

## Review Triage Log

Review pass 1 (2026-12-02), three layers over the diff from `9759702`: Blind Hunter (BH), Edge Case Hunter (EC), Verification Gap (VG). Each verdict was checked against the code by the orchestrating session.

| ID | Layer | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|---|
| P1 | VG | `postgresStore.stored()` now selects `template`, `slot_ids`, `filing_year`, `dataset` for X1, and no db test reads them back; one dropped column would make every restored row `withheld_by_checks` and resent | medium | `test/db/explanation.test.ts:369` checks only `orgnr`, `status`, `batch_id`; every X1 test uses `fakeStore` | patch: a db test that a written explained row comes back with those columns and `checksRefusal` passes it |
| P2 | VG, BH | `stale_kept` through `recordFailure` (an expired request, a lost batch at the last attempt) has no test | medium | the kept-row `it.each` covers only `no_result_in_batch`, `analysis_changed`, `batch_errored`; removing `countKept` from `recordFailure` fails nothing | patch: add `batch_expired` and `batch_lost_not_found` cases |
| P3 | BH | The strength fragment is word for word the run-237 skeleton («er {{x.egen}} og ligger {{x.retning}}, og den er bedre enn {{x.plassering}}») that decision 5 replaces; the profit fragment differs only by « i {{aar}}» | medium | `PROMPT_FRAGMENTS.strength` in `scripts/explain/request.ts` matches the skeleton regex of the measurement | patch: no fragment holds the skeleton, with a test |
| P4 | EC | The header comment says a final refusal replaces a row «whose text the card would withhold anyway»; an older-prompt row with an unchanged digest passes both checks and is shown | low | the card checks neither `prompt_hash` nor `model_id` (`explanation-card.ts` `checked`) | patch: the comment says the replacement is decision 6's own (the stored texts are this run's), not that the card withheld them |
| P5 | BH | The two upserts in `postgresStore.write` repeat the column list; R13's exception rests on their difference | low | `scripts/explain.ts` write, two `insert … on conflict` statements | patch: one statement, `… or excluded.orgnr = any(finalRefusals)` |
| P6 | BH | `withheld_by_checks` and `checksRefusal` are typed `string` though the reasons are a closed union | low | `scripts/explain/plan.ts` `checksRefusal(): string \| null` | patch: `FigureTestReason \| PhraseTestReason` |
| P7 | BH | The resolved 4.3b R13 entry says nothing of repeated resends: a row kept by `stale_kept` is sent again by each later `--all` run | low | `deferred-work.md` R13 entry's resolution; run 464 had none of those reasons | patch: the resolution states there is no bound, why (counted per run in `stale_kept`, none in run 464), and that a count above 0 is reported |
| P8 | BH | `docs/ai-log.md` and the session file are not in the diff, though R13 lets a failed row overwrite a stored text | low | AGENTS.md Working style and Git workflow | patch: the orchestrating session writes both before the PR |
| D1 | BH | `test/db/explanation-default.test.ts` rebuilds the page's group by hand; a change to the page's own `groupAt` (band, funnel, candidate read) would pass it | low | the boundary test holds `standardAnalysis`, but the group assembly in `analysis-page.tsx` is pre-existing and untested against the stored digest | defer |
| D2 | BH | The new e2e asserts `data-state="none"` for the company outside the demo data; it breaks once the seed holds that company's text (5.5b) | medium | it holds only while `register.explanation` is empty; demo A's existing no-text e2e has the same dependence | defer to 5.5b |
| R1 | EC | A final refusal overwrites an older explained text the card would still show | false | that is decision 6 (Meinich): the table equals the run's own result, so 5.5b reads only this run's texts | reject |
| R2 | EC, BH | The card shows no note when the standard group is empty | false | frozen decision 1: «With no default analysis (an empty standard group), there is no note» | reject |
| R3 | EC, BH | `--plan` with no dataset loaded counts every explained row as withheld | low | explained rows exist only after `pnpm seed`, which writes `register.dataset`; the card refuses the same way; a fix adds a branch | reject |
| R4 | BH | The Implementation Notes say the `CENTRAL` entry stays open, while task 6 resolves it | low | the note was written before task 6; the fix edits this spec | reject (spec-only) |
| R5 | BH | The story is `in-review` before the runs | false | Meinich's order: review the code, then stop before the first `--plan` | reject |
| R6 | BH | `CENTRAL` was measured under the old prompt and payload | low | the comment says so; the ceiling, not `CENTRAL`, is checked against `--max-usd`; the confirmation runs' token counts are reported at their checkpoints | reject |
| R7 | BH | Decision 9's thresholds are unclear, and the full run has none | false | one of the same 20 is `nothing_to_explain` (4.3b, run 460); the thresholds and the full run without one are Meinich's decisions | reject |
| R8 | BH | The fallback of decision 5 has no trigger | false | checkpoint 1, question 5 («som foreslått»): the fallback follows a confirmation sample below its threshold | reject |
| R9 | VG | Comments in `explanation-payload.ts:334` and `run.ts:285` still name `{{mangler.dokument}}` | false | both describe sample run 234's stored text, which is accurate history | reject |
| R10 | BH | The default-analysis db test never compares a subject with a note | false | the note is outside the digest (decision 1), so it cannot make the two paths' digests differ | reject |

### Review of PR #103 (review session, 2026-12-02)

Posted on `c7e11f7` by Meinich, with CI green (run 46962779241, re-run after the first attempt hit the job's 20-minute limit while installing Playwright): https://github.com/IBE160-2026/G97-meinich/pull/103#pullrequestreview-6158958271. Seven line comments, each the review session's. Meinich merged with no change; the triage is written here after the merge.

| # | Finding | Route |
|---|---|---|
| P1 | `scripts/explain/request.ts:51`: the profit fragment (`PROMPT_FRAGMENTS.profit`, `scripts/explain/request.ts:51`) writes «ligger {{driftsmargin.retning}} med {{driftsmargin.egen}}», which reads as the distance from the median («ligger under medianen med 4,1 %»), not as the company's own value; 3 052 of run 770's 4 367 stored templates hold it (4 more for another figure), against 0 in the 4.3b dump `20261201T202112Z`, and no phrase-test reason refuses it | merged without the change; moved to Story 5.5b by Meinich (Spec Change Log, `deferred-work.md`) |
| P2 | `scripts/explain/request.ts:55`: the fragments are the new skeleton: 3 347 of 4 367 templates hold «Nådde … grensen for beste fjerdedel» from the profit fragment, and 349 open the strength word for word as its fragment does; the skeleton share (760) counts only the run-237 skeleton | to Story 5.5b's reading (`deferred-work.md`) |
| P3 | `scripts/explain/request.ts:82`: `absence_claim` rose from 17 (run 464) to 77 (run 770) among the final refusals; the rule naming «what is not in the analysis» for every company may invite it | to Story 5.5b, with the prompt change of P1 (`deferred-work.md`) |
| P4 | `scripts/explain.ts:134`: the write rule's exception admits only a `finalRefusals` orgnr with a failed row in the same batch | checked; no change |
| P5 | `src/explanation/figure-test.ts:179`: refusing `mangler.dokument` whatever the analysis holds makes the test stricter, with a known-bad case | checked; no change |
| P6 | `src/explanation/phrase-test.ts:360`: R14 no longer requiring the note is no weakening; `required_slot_missing` fell from 239 to 0 | checked; no change |
| P7 | `src/components/analysis/explanation-card.tsx:100`: the note as the card's own paragraph in every state, no ✦ and no link, covered by `e2e/oversikt.spec.ts` | checked; no change |

The review's body also named 12 templates that describe the working capital with «samlet», demo A's among them, for 5.5b's reading (`deferred-work.md`).

## Verification

**Commands:** AGENTS.md "Full verification", steps 1–7 (`dump:explanations` in step 3, `restore:explanations` and `explain --plan --all` in step 7). Each guard of the I/O matrix is removed once, and its failing test's output is recorded here.
