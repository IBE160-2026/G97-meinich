---
title: 'Story 4.3a: The phrase test (FR-54)'
type: 'feature'
created: '2026-11-28'
status: 'done'
baseline_commit: 'ad804bdca913df7cb5b68bb7b23a62f99d24e14a'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-4-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Story 4.2's figure test checks numbers only. Nothing refuses a template that recommends («bør», «må redusere»), names the wrong key figure before a slot, contradicts its direction slot, claims what the payload does not say, or holds a self-correction. The payload has no note for a document that failed reconciliation, two rank words that cannot share a sentence, and a count whose noun the model inflects (issue #94; FR-54, AD-7, AD-16).

**Approach:**
- A pure `phraseTest` in `src/explanation/phrase-test.ts`, with every phrase in one file, `src/explanation/phrases.ts`.
- It runs after the figure test, at generation (sent again within `MAX_ATTEMPTS`) and in the seed loader (withheld and reported).
- The payload, legend and prompt are corrected.
- Two approved sample runs try the rules and the prompt before they freeze.
- The full run and its machinery are Story 4.3b.

## Decisions (Meinich, checkpoint 1, 2026-11-28)

1. **Split (ii):**
   - **4.3a:** the phrase test, the name and direction checks, the number words, R14, R15, P1, P2, the legend and the prompt, and the two sample runs (the same 20; 20 with capital gaps).
   - **4.3b:** R13, P4, R16, R17, `decideWork` across runs, P3 and the full run.
   - `epics.md` and `sprint-status.yaml` are split in this PR.
2. **Own function:** `phraseTest`, separate from `figureTest`. `FIGURE_TEST_REASONS` and the figure test's known-bad set are unchanged.
3. **Phrase lists** (in `phrases.ts`):
   - **Recommending, anywhere:** «bør», «burde», «anbefaler», «anbefales», «anbefalt», «anbefaling(en|er|ene)», «må», «måtte», «tilrår», «tilrådes», «oppfordres», «nødt til», «trenger å», «(det) er lurt», «kan med fordel», «lønner seg».
   - **Imperatives that are no other word, anywhere:** «reduser», «øk», «vurder», «senk», «prioriter», «fokuser», «effektiviser», «optimaliser», «sørg».
   - **Imperatives that are also another word**, matched only as the first word of a sentence or after «:»: «kutt», «hev», «flytt», «juster», «selg», «kjøp», «behold», «tenk», «se på».
   - «gjør» and «forbedre» are not listed: their present tense or infinitive is the same word.
   - The legend's `beste` meaning is rewritten without «må».
4. **Names:**
   - Each figure, and `arbeidskapital`, has a hand-written list of its forms in `phrases.ts`: the nb.json label, definite, genitive and plural forms, and paraphrases («omløpshastigheten på driftseiendelene»).
   - **The rule:** a figure slot's governing name is the last name before it anywhere in the template. If there is none, it is the first name after it in its own sentence. No governing name refuses; one that is another figure's refuses.
   - **Pronouns and unlisted paraphrases** are allowed: they read as the last name.
   - **Misspellings:** a word not in the list is refused when it lies within edit distance 1 of a listed form (word of ≥ 8 letters) or 2 (≥ 12 letters).
   - Every listed inflection passes («driftsmarginene» among them).
5. **Direction:**
   - **The clause before a slot:** the model's words since the latest of the sentence start, `.`, `!`, `?`, `,`, `;`, `:`, `(`, `)`, the words «og», «men», «mens», «eller», or the previous slot.
   - **Direction word before a direction slot:** «ikke», «aldri», «høyere», «lavere», «bedre», «dårligere», «mer», «mindre», «over» or «under» in that clause refuses. «bedre enn {{x.plassering}} og {{x.retning}}» passes.
   - **R16:** outside a slot, «over», «under», «lik», «høyere enn», «lavere enn», «bedre enn», «dårligere enn», «rundt» or «nær» before «median(en)», «snittet» or «gjennomsnittet» refuses. So do «snitt(et)» and «gjennomsnitt(et|lig)» alone.
6. **Other wording:**
   - **Absence claims** («ingen gap», «ingen kapitalgap», «ingen styrker», «ingen av nøkkeltallene …») are always refused. The prompt says the text never names what is missing.
   - **Causal words:** «derfor», «fordi», «hvilket betyr», «som betyr», «som følge», and «, så». «altså» and «dermed» are not causal.
7. **Number words** (PR #93): the figure test's list gets stricter, never looser.
   - New words: «dobbel», «tredel», «tredeler», «fjerdedeler», «tredjedeler», «dusin», «kvart», «hundrevis», «tusenvis».
   - A listed number word followed by one of the closed suffixes «årig», «årige», «dobbel», «dobbelt», «del», «deler», «fold», «foldig» is refused («toårig», «fireårig»).
   - «trefjerdedeler» follows from the compound rule.
   - 4.2's guard over nb.json stays exact.
8. **R15, P1, P2:**
   - **R15:** every document basis other than `read` and `not_in_dataset` gets the `mangler.dokument` slot, with a new nb.json text for its state and no number in it. The figure test is unchanged: the slot stays a word.
   - **P1:** `explanation.rank.2` and `explanation.rank.3` become «det nest største kapitalgapet» and «det tredje største kapitalgapet».
   - **P2:** the `antall` slot's text is new nb ids, `explanation.peerCount` «{n} sammenlignbare selskaper» and `explanation.peerCountOne` «1 sammenlignbart selskap». The page header keeps `analysis.peerCount`.
9. **Sample runs**, each after `--plan` and Meinich's yes to its ceiling:
   - **The same 20** (`sampleOrder`). It passes when at least 17 of 20 pass every check on the first attempt, at least 19 of 20 are stored after `MAX_ATTEMPTS`, and the BMAD session has read every stored text.
   - **20 with capital gaps.** Drawn by a fixed rule: `sampleOrder` outside the labelled set, the first 20 whose payload has a capital gap. Each stored text holds the four rules: no recommendation; profit and capital gaps never added or ranked against each other; each rank word by its own gap; nothing about other years.
   - **On a miss:** stop and report before anything changes.
10. **Measured before the rules freeze:** the batch results of runs 181–199 were read again (no model call), kept in `.local/` only. Totals in Design Notes.

## Boundaries & Constraints

**Always:**
- Matching without case, in NFC, on word boundaries (`(?<![\p{L}\p{N}])…(?![\p{L}\p{N}])`); a multi-word phrase matches across any whitespace. Only the model's words are read, never a slot's text.
- `phraseTest(row, analysis)` takes no argument that changes which checks run, never throws, and returns pass or the first reason of `PHRASE_TEST_REASONS`, in this order:
  1. `recommending_phrase`
  2. `required_slot_missing` (R14: `driftsmargin.gap` when the payload has the profit gap; the first capital item's `.gap`; a slot of the first strength; `mangler.dokument` when the payload has the note)
  3. `slot_used_twice`
  4. `figure_without_name`
  5. `wrong_figure_name`
  6. `misspelled_figure_name`
  7. `direction_word_before_slot`
  8. `direction_phrase_outside_slot`
  8a. `compares_with_boundary` («over» or «under» outside a slot in a sentence that holds a `beste` slot, «grensen» or «beste fjerdedel»; Spec Change Log 2026-11-28, second entry)
  9. `placement_without_verb` (the clause before `{{x.plassering}}` holds none of «er», «gjør», «ligger», «var», «står», «presterer», «plasserer», «kommer», «befinner»)
  10. `rank_word_outside_slot` («størst», «største», «minst», «minste», «viktigste»)
  11. `absence_claim`
  12. `causal_phrase`
  13. `sum_phrase` («til sammen», «totalt», «i alt», «sammenlagt», «summen»)
  14. `other_years` («i fjor», «fjorårets», «tidligere år», «neste år», «trend», «utvikling», «fremover», «framover», «varig», «vedvar…», «vil fortsette», «over tid»)
  15. `note_paraphrase` («demoversjon», «dokumenttall», «regnskapstall», «datasettet», «ikke lastet», «uten tall»)
  16. `meta_text` («rettere», «riktig tekst», «teksten», «beskrivelse», «vurdering», «slot», «json», «malen», «i stedet», «skal skrive», «skal ikke gjentas»)
  17. `english_text` (the, is, are, let, me, of, and, this, that, with, must, should, since, writing, properly)
  18. `literal_better` («høyere-er-bedre», «lavere-er-bedre»)
- **A guard against false refusals** (as 4.2 decision 13). Every matcher runs over every string of `src/messages/nb.json` (placeholders removed) and `SLOT_FIELD_MEANINGS`; `phraseTest` runs over the figure test's known-good templates. The hits equal a hand-written list exactly. A common word refused there stops implementation and goes to Meinich.
- `phrase-test.ts` holds no phrase: every string literal in it is an import path or holds no letter.
- Generation: `parseTemplate` → `figureTest` → `phraseTest`. A phrase refusal is sent again like a figure refusal; after the last attempt it is failed with its reason in `run.step2`. Sample runs print each finally refused text with its reason, never an orgnr.
- Loader: `phraseTest` after `figureTest`; a withheld row goes to stderr as orgnr and reason, never its text.
- Every I/O row names the test that fails with its guard removed; the report shows each removal and its failing output; the report lists every change the spec did not ask for, with the output that showed it was needed.
- Tests follow AGENTS.md "Testing"; full verification in its order, e2e in the foreground, chromium in three parts.

**Never:**
- a model call without Meinich's yes to its ceiling; the key printed, committed or logged;
- a text of a labelled-set company (`analysis/labelled-set/document-run.json`) anywhere outside the database; totals only in the spec, PR and AI log;
- a deleted dump;
- an explanation row in the committed seed (`WHERE false` until 5.5);
- weakening `figureTest` or `parseTemplate`;
- a migration (R13 and P4 are 4.3b's).

## I/O & Edge-Case Matrix

| Scenario | Input | Expected | Guard test (fails if guard removed) |
|---|---|---|---|
| Recommending | «Selskapet bør», «BØR», «må redusere», «kan med fordel» | `recommending_phrase` | `test/explanation/phrase-test.test.ts` "recommending phrases: …" |
| Word boundary | «børsen», «måned», «måte», «anbefalingsverdig» | pass | `phrase-test.test.ts` "a word containing a phrase passes: …" |
| Imperative | «Reduser kostnadene», «Kutt kostnadene.»; «et kutt i kostnadene» | the first two refused; the third passes | `phrase-test.test.ts` "imperatives: …" |
| Required slots (R14) | the profit gap, the largest capital gap, the first strength or the note left out | `required_slot_missing` | `phrase-test.test.ts` "a template that leaves out …" (four cases) |
| Slot twice | `{{driftsmargin.egen}}` twice | `slot_used_twice` | `phrase-test.test.ts` "a slot used twice" |
| No name | «{{driftsmargin.egen}} ligger {{driftsmargin.retning}}.» | `figure_without_name` | `phrase-test.test.ts` "a figure slot with no name" |
| Wrong name | «Totalkapitalrentabiliteten er {{driftsmargin.egen}}» | `wrong_figure_name` | `phrase-test.test.ts` "another figure's name before a slot" |
| Name after, pronoun | «{{driftsmargin.egen}} er driftsmarginen …»; «Driftsmarginen … Den ligger {{driftsmargin.retning}}» | pass | `phrase-test.test.ts` "a name after the slot in its sentence", "a pronoun after the name" |
| Inflections | every listed form, «driftsmarginene» among them | pass | `phrase-test.test.ts` "every listed form passes" |
| Labels | every `fig.*` in nb.json | matched by its own entry | `phrase-test.test.ts` "every figure label is its own name" |
| Misspelling | «Driftsmargenen» (1), a 12+ letter name with 2 edits; a 7-letter word | the first two refused; the third passes | `phrase-test.test.ts` "misspelled names: …" |
| Direction word | «ligger ikke {{x.retning}}», «høyere {{x.retning}}»; «bedre enn {{x.plassering}} og {{x.retning}}» | first two refused; third passes | `phrase-test.test.ts` "a direction word in the clause before …", "«og» starts a new clause" |
| R16 | «over median», «under snittet», «høyere enn medianen», «gjennomsnittet» | `direction_phrase_outside_slot` | `phrase-test.test.ts` "direction phrases outside a slot: …" |
| Verbless placement | «, og bedre enn {{x.plassering}}» | `placement_without_verb` | `phrase-test.test.ts` "a placement without a verb" |
| Model rank word | «Det største engangsgapet …» | `rank_word_outside_slot` | `phrase-test.test.ts` "a rank word outside a slot" |
| Absence | «ingen kapitalgap», «Ingen av nøkkeltallene …» | `absence_claim` | `phrase-test.test.ts` "absence claims: …" |
| Causal | «, så selskapet er», «derfor»; «altså», «dermed» | first two refused; last two pass | `phrase-test.test.ts` "causal words: …" |
| Sum, years, note, meta, English, literal | one case each | its reason | `phrase-test.test.ts` one test per reason |
| Every reason | `PHRASE_TEST_REASONS` | each is the stated reason of a known-bad case | `test/explanation/phrase-known-bad.test.ts` "every reason has a known-bad case"; "rejects all N …"; "passes all M known-good …" |
| False-refusal guard | nb.json, `SLOT_FIELD_MEANINGS`, figure-test known-good | hits equal the hand-written list | `phrase-test.test.ts` "the phrase lists refuse only the listed words of nb.json, the legend and the good texts" |
| One file | `phrase-test.ts` | no string literal with a letter but imports | `test/explanation/phrase-file.test.ts` |
| Number words | «toårig», «fireårig», «en tredel», «dobbel», «trefjerdedeler», «dusin», «kvart», «hundrevis» | `number_word` | `test/explanation/figure-test.test.ts` "number words of PR #93: …"; 4.2's nb.json guard unchanged |
| R15 | each of `failed_reconciliation`, `not_reconciled`, `refused`, `document_missing`, `not_read_in_v1` | `mangler.dokument` with its state's text, no digit; `read` none | `test/explain/payload.test.ts` "every document state but read has its note" |
| P1 | three capital gaps | «det største / det nest største / det tredje største kapitalgapet» | `payload.test.ts` "the rank words each begin with «det»" |
| P2 | 1 and 1 036 peers | «1 sammenlignbart selskap», «1 036 sammenlignbare selskaper» | `payload.test.ts` "writes antall with its noun" (two cases) |
| Legend | `SLOT_FIELD_MEANINGS` | no «må», no digit | `payload.test.ts` "the legend holds no recommending phrase" |
| Generation | stored responses: phrase-refused, then good; refused ×3 | stored at attempt 2; failed after 3 with the phrase reason | `test/explain/run.test.ts` "a phrase refusal is sent again, …" |
| Loader | demo A good; demo A with «bør» | the second withheld, orgnr and reason on stderr, no text | `test/db/seed-explanations.test.ts` "a row with a listed phrase is withheld" |
| Nothing to explain | a payload with no profit gap, no capital gap and no strength | no call, no row, counted as `nothing_to_explain` in `run.step2.counts` and printed by `--plan`; a sample still draws it | `test/explain/run.test.ts` "sends nothing for a payload with no gap and no strength, writes no row, and counts it"; "a sample draws a company with nothing to explain and counts it, …"; "--plan says how many have nothing to explain" |
| Stale row | a stored explained or pending row of a company with nothing to explain, an empty group or no peer group; a failed row | the first set to failed with its reason in `run.step2.failures` and `counts.stale_failed`, no model call, a pending one not resumed; a failed row unchanged; `--plan` counts and writes nothing | `test/explain/run.test.ts` "a stale row of a company that now gets no text …" (five cases); `test/db/explanation.test.ts` "sets a stale explained or pending row to failed, …" |
| Working-capital aside | «Arbeidskapitalen, målt i kundefordrings- og leverandørgjeldsdager, gir {{arbeidskapital.gap}}»; «Arbeidskapitalen er høy, men leverandørgjeldsdagene gir … {{arbeidskapital.gap}}»; «Kundefordringsdagene gir … {{lgd.gap}}» | the first passes; the other two `wrong_figure_name` | `test/explanation/phrase-test.test.ts` "a part of the working capital in an aside …" (two cases), "a working-capital part still governs as itself: …" (four cases); `phrase-known-bad.test.ts` (two cases) |
| «slik at» | «…, slik at driftsresultatet ville øke med {{driftsmargin.gap}}» | `causal_phrase` | `phrase-test.test.ts` "causal words: «slik at» is refused (sample run 247)" |
| The label in the definite form | «Arbeidskapitalen (kundefordringsdager og leverandørgjeldsdager) ville frigjøre {{arbeidskapital.gap}} …» (run 252); «Arbeidskapitalen (målt i kundefordringsdager) gir …»; «Driftsmarginen (kundefordringsdager) gir {{arbeidskapital.gap}}» | the first two pass; the third `wrong_figure_name` | `phrase-known-bad.test.ts` "passes all 7 known-good texts …" (two cases of run 252) and the known-bad case; `phrase-test.test.ts` "a part of the working capital in an aside …" (two cases), "a part in parentheses after another key figure" |
| Every capital gap with its rank | a payload with oml and lgd, or the working-capital total with kfd and lgd; a capital item's gap or rank left out | `required_slot_missing` | `test/explanation/phrase-test.test.ts` R14 tests (the second capital gap, a rank, the working capital's parts); `phrase-known-bad.test.ts` (two cases) |
| Rank after its own gap | the rank in the sentence before its gap (run 250), before it in the same sentence, in the next sentence, with no gap, after another figure's gap; right after its gap in its sentence | the first five `rank_not_after_its_gap`; the last passes | `phrase-test.test.ts` "a rank … is refused" (five cases) and the passing case; `phrase-known-bad.test.ts` |
| Rank among the companies | «{{arbeidskapital.rang}} blant de sammenlignbare selskapene» (run 250); «{{oml.rang}} blant engangsgapene i kapital» | the first `rank_among_companies`; the second passes | `phrase-test.test.ts` "a rank among the companies is refused (sample run 250)"; `phrase-known-bad.test.ts` |
| Immediately | «med engang», «med en gang», «umiddelbart»; «én gang» | the first three `immediate_word`; «én gang» passes | `phrase-test.test.ts` four cases; `phrase-known-bad.test.ts` |
| Boundary comparison | run 234's «… egen verdi ligger over den»; a cost share «under grensen» (lower is better); «under {{x.beste}}»; the boundary named without a comparison | the first three `compares_with_boundary`; the last passes | `test/explanation/phrase-test.test.ts` "the own value compared with the boundary: …" (six cases); `phrase-known-bad.test.ts` (two cases) |
| Capital sample | `--sample-capital 20` | the first 20 of `sampleOrder` outside the labelled set with a capital gap | `run.test.ts` "a capital sample draws only subjects with a capital gap, in sampleOrder" |

</frozen-after-approval>

## Code Map

- `src/explanation/figure-test.ts` -- unchanged but its call order; `templateParts` in `template.ts` cuts slots from text.
- `src/explanation/number-words.ts` -- `NUMBER_WORDS`, `isNumberWord` (compound DP): add the words and the suffix rule.
- `src/analysis/explanation-payload.ts` -- `SLOT_FIELD_MEANINGS` (beste: «må nå»; `mangler.dokument`: «ikke er i datasettet»), `RANK`, `countText` (line 305), `notes` (line 351, `not_in_dataset` only).
- `src/analysis/absence-state.ts` -- the document states' page words, for the new note texts.
- `src/messages/nb.json` -- `explanation.rank.*`, new `explanation.peerCount(One)`, new note texts.
- `scripts/explain/request.ts` -- `SYSTEM_PROMPT`: absence, causal and rank words, naming each figure, each slot once, no self-comment.
- `scripts/explain/run.ts` -- `collect` (line 339ff): `phraseTest` after `figureTest`; `select`/`Selection` for `--sample-capital`; `scripts/explain.ts` `parseArgs`.
- `scripts/seed-load.ts` -- `loadExplanations`: `phraseTest` after `figureTest`.
- `test/explanation/known-bad.test.ts` -- its slot-text table (`nb['explanation.rank.*']`) follows P1.
- `test/fixtures/explain/responses.json` -- stored responses for the new run tests.
- `.local/scratch-4.3/` -- the measurement scripts and texts (gitignored, never committed).

## Tasks & Acceptance

**Execution** (one commit each, in this order):
- [x] `src/explanation/number-words.ts`, `test/explanation/figure-test.test.ts` -- decision 7.
- [x] `src/explanation/phrases.ts`, `src/explanation/phrase-test.ts`, `test/explanation/phrase-test.test.ts`, `phrase-file.test.ts`, `test/fixtures/phrase-test/*.json`, `phrase-known-bad.test.ts` -- the phrase test, its guard and sets.
- [x] `src/messages/nb.json`, `src/analysis/explanation-payload.ts`, `test/explain/payload.test.ts`, `test/explanation/known-bad.test.ts` -- R15, P1, P2, the legend.
- [x] `scripts/explain/run.ts`, `scripts/explain.ts`, `scripts/explain/request.ts`, `test/explain/run.test.ts`, `test/fixtures/explain/responses.json` -- generation, the prompt, `--sample-capital`.
- [x] `scripts/seed-load.ts`, `test/db/seed-explanations.test.ts` -- the loader.
- [x] Sample runs (no commit unless a fix follows, each its own commit): `--plan`, Meinich's yes, the run, the report.
- [ ] Review fixes (a separate commit).
- [x] Docs: AGENTS.md, `epics.md` (4.3a/4.3b), `sprint-status.yaml`, PRD and `.memlog.md` if FR-54 changes, `deferred-work.md` (resolved, or moved to 4.3b), `docs/ai-log.md`, session file.

**Acceptance Criteria:**
- Given the full verification in AGENTS.md "Testing", then every step passes and `git status seed/` shows nothing changed.
- Given both sample runs, then decision 9's thresholds hold, or the run stops and reports.
- Given the PR, then it states what could go wrong (phrases the list misses, false refusals) and `docs/ai-log.md` records it.

## Design Notes

**Measurement (decision 10).** The batch results of sample runs 181–199 were read again through the results endpoint: 100 results, 94 texts, 6 cut at `max_tokens`. Each was checked against today's payload of its company (the same 20, `sampleOrder`). Totals only:
- **Texts with at least one hit:** 62 of 94. By run: 181 13/20, 185 11/20, 193 9/14, 195 13/20, 199 16/20.
- **Hits per rule:**

  | Rule | Hits |
  |---|---|
  | absence | 40 |
  | note paraphrase | 15 |
  | required slots | 12 |
  | causal | 12 |
  | slot twice | 9 |
  | R16/direction | 9 (each one of 4.2's three phrases) |
  | no name | 5 |
  | meta | 5 |
  | placement without verb | 4 (run 199 only, the one run with today's placement slot) |
  | recommending | 3 (two «må», one «bør») |
  | rank word | 2 |
  | English | 2 |
  | misspelling | 2 |
  | wrong name | 1 |
  | literal «høyere-er-bedre» | 1 |
  | direction word before a slot | 0 |
  | imperative | 0 |

- **Judged by reading each hit:**
  - every hit is a correct refusal, with two exceptions;
  - the wrong-name hit («bedre enn {{driftsmargin.plassering}} henholdsvis {{…}}») is a false refusal, but the same text is refused for an absence claim too;
  - a line-break rule (proposed at the checkpoint) had one sole hit, a valid text with a paragraph break before `{{mangler.dokument}}`. Self-corrections are caught by `slot_used_twice` and `meta_text`. It is not in the list (Open Question 1).
- **Prompt:** with run 199's prompt, 16 of 20 texts would be refused, so decision 9's threshold needs the prompt changes.

**Measured at checkpoint 1 over the 4 632 default groups:**
- **Plan:** run.step2 id 231, `--plan --all`: one send's ceiling $3.0219; over 3 attempts $9.0656; central $0.8310.
- **R15:** 10 groups are `failed_reconciliation`; 0 are any other non-read state.
- **P1:** 172 groups (72 with a third).
- **P2:** the text of all 4 632 changes; 6 groups have one peer.
- **Stored rows:** `register.explanation` holds 0 rows locally, and the committed seed none, so no stored row is affected by the prompt hash or the digests.

**Known false refusal.** «bedre enn {{driftsmargin.plassering}} henholdsvis {{totalkapitalrentabilitet.plassering}}» is refused as `wrong_figure_name`. It stays: it errs towards refusing, not letting through (Spec Change Log, point 2).

**Known, not refused** (Meinich, 2026-11-28, after sample run 234):
- «Driftsmarginen ville øke driftsresultatet med {{driftsmargin.gap}}»: a margin does not raise a result; the reading of 30 texts in Story 5.5 looks for it (`deferred-work.md`).
- «Leverandørgjeldsdagene er … og ligger …, bedre enn {{lgd.plassering}}» is refused as `placement_without_verb`, although it reads well: a false refusal that errs towards refusing.

## Spec Change Log

- **2026-11-28, Meinich (approval of the spec):**
  1. **The line-break rule is dropped.** It was the sole hit once in the 94 templates, and that hit was a false refusal. Self-corrections are caught by `slot_used_twice` and `meta_text`. The other wording rules in Boundaries stay: slot twice, rank word, meta, English, «høyere-er-bedre» and placement without a verb.
  2. **The false `wrong_figure_name` refusal of «… henholdsvis …» stays**, recorded as known in Design Notes. The prompt says each key figure is named right before its own slot.
  3. **At most two rounds of prompt changes per sample** (decision 9). If the thresholds still fail after that, stop and report before anything more changes. Each run stops at `--plan` until Meinich's yes to its ceiling.
- **2026-11-28, Meinich (after sample run 234, run.step2 id 234: 15 of 20 on the first attempt, 19 stored):**
  1. **Rules before model:** a payload with no profit gap, no capital gap and no strength is sent nothing, gets no row and is counted as `nothing_to_explain` (run 234 stored a text that was only `{{mangler.dokument}}`). A sample still draws it, so the same 20 stay the same companies (the BMAD session's choice). What the card shows for such a company is Story 4.4's (epics.md, Story 4.4).
  2. **The model never compares the own value with the boundary:** `compares_with_boundary`, a new phrase reason after `direction_phrase_outside_slot`. Measured before use: 11 of the 94 templates of 4.1 hit, each a comparison with the boundary (or a median phrase beside it), all already refused; 1 of the 19 stored of run 234, that sentence; no good text. The legend's `beste` meaning drops «grensen kan ligge under selskapets egen verdi … kan den ligge over» (Story 4.1's wording, which invited the comparison) for «Sammenlign aldri selskapets egen verdi med grensen i egne ord»; the prompt says the same.
  3. **Known, not refused:** the two cases in Design Notes.
  4. **Rounds:** these code changes and the prompt change in `d02bcd8` together are round 1 for the same 20; one round is left.
- **2026-11-28, Meinich (after sample run 237, run.step2 id 237):**
  1. **The first-attempt threshold is not met:** 16 of the 19 sent passed on the first attempt (84 %; decision 9 asks at least 17 of 20, 85 %). The company with nothing to explain is not counted as passed. The trial goes on anyway: all 19 sent were stored, the two first-attempt refusals were right (a self-correction in English with the note written out, and `{{antall}}` and `{{aar}}` twice), and the third was `stop_max_tokens`, which the ceiling allows for. The last round is not used.
  2. **A stale row is failed:** run 234's row for the company that now has nothing to explain («{{mangler.dokument}}» alone, another prompt hash) still passed the figure test, the analysis being unchanged. A stored explained or pending row of a company that gets no text (nothing to explain, an empty group, no peer group; the last two by the BMAD session, for the same reason) is set to failed with that reason, before anything is sent, with no model call, and counted (`stale_failed`). Run on this sample with nothing to send (run.step2 id 245: sent 0, 0 tokens, `stale_failed` nothing_to_explain 1): the row is failed afterwards.
  3. **Uniform text, a finding:** 15 of the 19 stored texts of run 237 are the prompt's worked pattern almost word for word. Not corrected now; Story 5.5's reading of 30 texts and the Epic 4 retrospective ask whether the model gives anything beyond a fixed template (`deferred-work.md`).
  4. **The capital sample (as decided after run 237):** strict thresholds (at least 85 % of those sent pass on the first attempt, at least 19 of 20 stored, every text read and its rank words checked); the prompt is not changed before it.

- **2026-11-28, Meinich (after the capital sample, run.step2 id 247: 8 of 19 sent passed on the first attempt, 14 of 20 stored; stop_max_tokens 14 of 37 answers, and four false `wrong_figure_name` refusals):**
  1. **The working-capital aside:** before an `arbeidskapital` slot, a part's name (kfd, lgd) reads as the total's only inside an aside set off by commas right after the total's name; «the last arbeidskapital… in the sentence» was too wide. Measured per text before use: no result changes over the 94 templates of 4.1 and those of runs 234 and 237; over the 23 not cut in run 247, the four aside refusals become passes and none is added.
  2. **«slik at» is causal.** Measured the same way: one text of run 247 is refused, the one that held it; no other result changes; the guard lists the page's own two rounding sentences.
  3. **`MAX_TOKENS` 4 000**, thinking and effort unchanged. The 23 answers of run 247 not cut used 288 to 1 907 output tokens, median 533. **The central estimate of `--plan` missed for capital payloads:** about 250 output tokens per answer estimated against about 1 230 on average measured (45 582 over 37, cut answers included). Issue #95 says the full run's central estimate is recomputed from measured tokens before 4.3b asks for a yes.
  4. **Rounds:** these changes are round 1 for the capital sample. The same 20 are run again with the final prompt as a confirmation, not a round; if that does not hold, stop.

- **2026-11-28, Meinich (after the capital sample, round 1, run.step2 id 250: 16 of 20 on the first attempt, 19 of 20 stored, no `stop_max_tokens`, $0.0103):** round 2, the last for the capital sample.
  1. **The opening:** the prompt says that with no profit gap the text begins with the first capital gap and never says there is none.
  2. **Every capital gap with its rank, rule and prompt:** R14 now requires every item of `capital_gaps_one_off` with its gap and its rank slot, the working capital's parts too (it required the first item's gap).
  3. **The rank right after its own gap:** `rank_not_after_its_gap` (the rank in the same sentence as its own gap and after it) and `rank_among_companies` («selskap…» in the clause after a rank slot); the prompt and the `rang` legend say the rank is only «blant engangsgapene i kapital».
  4. **«med engang», «med en gang», «umiddelbart»** are refused (`immediate_word`); the prompt says «én gang».
  5. **Measured per text before use**, over the templates of 4.1, 234, 237, 247 and 250: no change in 4.1, 234 and 237 (the 19 stored of 237 unaffected); of 247's 13 stored, 2 refused, each missing a capital gap; of 250's 19 stored, 6 refused (3 missing capital gaps, 1 rank before its gap, 1 rank among the companies, 1 «med engang»), each right. One text of 247, already refused at the time, now fails `rank_not_after_its_gap` for «… {{oml.gap}} … . Dette er {{oml.rang}} blant kapitalgapene.»: readable, refused by the rule, a refusal that errs towards refusing. The false-refusal guard has no new hit.
  6. **{{antall}} twice:** no change.
  7. **If the thresholds fail after round 2:** stop and report; whether the first-attempt threshold is reconsidered is decided for 4.3b, not now.

- **2026-11-29, Meinich (after the capital sample, round 2, run.step2 id 252: 10 of 20 on the first attempt, 17 of 20 stored; 3 failed, all `slot_used_twice`; $0.0190):** **the trial in 4.3a ends here, with no more model calls.**
  1. **The thresholds of decision 9 were not met.** The same 20: 15 of 20 (run 234), then 16 of 19 (run 237) on the first attempt; all sent stored in 237. The capital sample: 8 of 19 (run 247), 16 of 20 (run 250) and 10 of 20 (run 252) on the first attempt; 14, 19 and 17 of 20 stored. The trial ends because the phrase test refused rightly everywhere but the label fault below; five sample runs in 4.3a cost $0.0616 (runs 234, 237, 247, 250, 252).
  2. **The label fault is corrected in 4.3a:** «Arbeidskapitalen (kundefordringsdager og leverandørgjeldsdager)», the definite form of the page's label, is a name of the total, and a parenthesis right after the total's name is an aside like the commas (`d14b835`). Measured over the 224 templates of 4.1 and runs 234–252, no model call: the two refusals of run 252 become passes; nothing else changes.
  3. **Moved to Story 4.3b:** the text's length (the prompt's «Two to four sentences» against naming every capital gap and strength; texts of run 252 run to 4–9 sentences); `{{antall}}` and `{{aar}}` written twice (12 and 4 of run 252's 18 refusals), with a count over every template of runs 234–252, made without a model call, of the refusals caused by that alone and whether any of them had another fault; and the thresholds, whether at least 95 % stored after three attempts on both samples with the first attempt only reported. In 4.3b, both samples are run with the final prompt as a confirmation, each with its own `--plan` and Meinich's yes, before the full run (epics.md Story 4.3b; issue #95).
  4. **The sample rows stay** as `sample` in the local database.

## Review Triage Log

### Review of the diff from `ad804bd` (2026-11-29)

Three layers: Blind Hunter (BH), Edge Case Hunter (EC) and Verification Gap (VG). The BMAD session checked each finding against the code before its verdict. VG's one finding is R1, which BH also raised (the header said VG found none; corrected by the Epic 4 retrospective, 2026-12-01).

| # | Layer | Finding | Verdict | Route |
|---|---|---|---|---|
| R1 | VG, BH | `stale_failed` is counted in `workOf` before the ceiling check, and `markFailed` runs after it: a run refused for its ceiling records stale rows as failed although none were, and leaves them standing although failing them costs no call | medium | patch: fail the stale rows before the ceiling check |
| R2 | EC | a stale pending company excluded from `pendingBatches` but sharing its batch with a resumed company: its result reaches `apply`, which throws "the batch returned a company it was not asked about" and aborts the run | high | patch: `collect` skips (and counts the tokens of) a result of an excluded stale company |
| R3 | EC | «{{oml.rang}} blant {{antall}}» passes `rank_among_companies`: the clause after the rank is read as text only, and `{{antall}}`'s text holds «selskaper» | medium | patch: `{{antall}}` in the clause after a rank slot refuses too |
| R4 | EC | «{{x.rang}}, blant selskapene» passes: the clause ends at the comma | low | reject: unlikely wording; widening to the sentence would refuse «{{oml.rang}}, og selskapet …»; Story 5.5's reading adds missed phrasing |
| R5 | EC | «høyere/lavere enn grensen», «når ikke grensen» compare with the boundary and pass (the list is «over», «under») | medium | defer: Meinich's decision named the two words; a wider list needs measuring; to 4.3b or 5.5 (deferred-work.md) |
| R6 | EC | absence stated with «ikke» or «mangler» («har ikke kapitalgap», «nøkkeltallene mangler») passes `absence_claim` | medium | defer: as R5 (deferred-work.md) |
| R7 | EC, BH | a stored explained or pending row of a company that left coverage (no longer 62.100 or AS) is never failed; the PRD's FR-52 line says a stale text is set to failed | medium | patch: an `--all` run fails stored rows of companies outside `subjects()`, reason `not_covered` |
| R8 | EC | «ettårig», «enårig»: «en»/«ett» are not number words, so the suffix rule misses them | low | reject: «endel» (some) would be refused by a prefix rule; unlikely wording; 5.5's reading |
| R9 | EC, BH | abbreviations («bl.a.», «f.eks.», «dvs.») split sentences: `rank_not_after_its_gap` and the sentence-start imperatives could refuse valid text, and `compares_with_boundary` could miss its sentence | low | reject: the model has written none in 224 templates; errs mostly towards refusing; named in the PR's risks |
| R10 | EC | `payload.strengths[0]` with no slots would make R14 unsatisfiable | false | reject: `figureSlots` always gives a strength five slots (`explanation-payload.ts`) |
| R11 | BH | the prompt's worked pattern writes «av {{antall}} i {{aar}}» and says «Write each key figure the same way», against «each slot at most once»: the likely cause of run 252's 16 repeated-slot refusals | medium | defer: the length and `{{antall}}`/`{{aar}}` moved to 4.3b (Meinich, 2026-11-29); recorded in #95 |
| R12 | BH | `markFailed` turns explained rows failed, also in a sample run against a full-run row, while 4.3b's R13 AC says a failed row never overwrites an explained one | medium | defer: no full-run row exists in 4.3a; 4.3b's write rule must name the stale-row exception and keep a sample run off full-run rows (#95, deferred-work.md) |
| R13 | BH | the new R15 note wordings («kunne ikke leses sikkert», «er ikke lest inn», «er ikke med i analysen») are in no `note_paraphrase` list | medium | patch: add them, measured first, with the guard's expected hits |
| R14 | BH | the frozen reason order in Boundaries lacks the three later reasons' places | low | reject: the fix edits this spec; the Spec Change Log entries name each new reason and where it stands |
| R15 | BH | the spec status `in-progress` and an empty Verification section | low | reject: `in-progress` is bmad-build's own status; the spec goes to `in-review` with this review; verification results are in the session file |
| R16 | BH | the AI log names run 247 for «ville øke driftsresultatet»; it was run 234 | low | patch: correct the run in the entry, which is unmerged |
| R17 | BH | 4.3a also changes FR-52 (nothing to explain, stale rows) but «Implements» names FR-54 only | low | patch: epics.md and issue #94 name FR-52 too |
| R18 | BH | number-word inflections pass: «tredjedels», «fjerdedels», «halvdelen», «trippel», «dusinet» | low | patch: list them in the figure test's list (stricter), the nb.json guard exact |
| R19 | BH | `ENGLISH_WORDS` holds Norwegian spellings («is», «and», «must», «let») and `META_TEXT` ordinary words («i stedet», «vurdering»); the guard covers only the app's copy | low | reject: none occurred in 224 templates; named in the PR's risks |
| R20 | BH | AGENTS.md and the run.ts header say `--plan` "writes nothing" for stale rows, while `--plan` writes its run record | low | reject: the same paragraph says `--plan` writes only its record; no reader is misled about rows |
| R21 | BH | the seed loader's order (figure test before phrase test) is untested | low | patch: a row failing both is withheld with the figure test's reason |

**Fixes** (each its own commit, each guard removed once with its test failing; reported by the fix subagent and read by the BMAD session): R1 `10dccbb`, R2 `0f5a587`, R3 `c6f40e7`, R7 `60f361b`, R21 `1bf6f99`, R13 `37a4ea8`, R18 `03c0c5b`; R16 and R17 `a84d4ae`, which also defers R5, R6, R11 and R12 to `deferred-work.md` (R11 and R12 on #95). R13 and R18 were measured before commit over the 224 templates of 4.1 and runs 234–252: no result changes, and none of the 227 texts holds a new number word. After the fixes: check:pins, check:env, lint, typecheck, 2 670 unit tests, and `test/db/seed-explanations.test.ts` with `test/db/explanation.test.ts` (22) pass; the full verification before them is in Implementation Notes.


### Review of PR #96 (review session, 2026-11-29)

Posted on `f62ab4e` by Meinich: https://github.com/IBE160-2026/G97-meinich/pull/96#pullrequestreview-6103220748. Seven line comments, each the review session's. P2, P3 and P5 were probed on the branch with a temporary Vitest file, which was deleted afterwards. Meinich merged with no change, so P2, P3, P4 and P6 go to `deferred-work.md`. P1 is already there (the text length, on #95). P5 and P7 need no change.

| # | Finding | Route |
|---|---|---|
| P1 | `request.ts:66` still says «Two to four sentences», while R14 requires the profit gap, every capital gap with its rank, the first strength and the note | Story 4.3b (#95), already deferred with the text length |
| P2 | the prompt's worked pattern (`request.ts:67`) passes `phraseTest` (probed with `MINIMAL`), but no test keeps it so; it also teaches «ville øke», already a 5.5 entry | Story 4.3b (#95): a test that runs the pattern through `parseTemplate` and `phraseTest` (deferred-work.md) |
| P3 | `misspelled_figure_name` refuses three correct inflections missing from `FIGURE_NAMES`: «omløpshastigheter», «egenkapitalandelene», «kontantandelene» (probed); a false refusal costs an attempt, never a wrong text | Story 4.3b (#95), if they appear among the refusals (deferred-work.md) |
| P4 | the comment at `phrase-test.ts:352` says «the largest capital gap», while the code requires every capital gap with its gap and rank slot | Story 4.3b (#95), a one-line comment fix (deferred-work.md) |
| P5 | «ettårig» passes `isNumberWord` while «toårig» is refused, since «ett» is deliberately not listed | acknowledged; no change: an inflected adjective, not an amount |
| P6 | with the article, the rank slot reads «det nest største kapitalgapet blant engangsgapene i kapital», which says the same twice | Story 5.5's reading of 30 texts (deferred-work.md) |
| P7 | stale rows are set to failed before the ceiling check and before `deps.model()`, so a refused or keyless run still writes them | acknowledged; correct: it costs nothing and the reason is in `run.step2.failures` (R1) |

## Verification

Full verification in the order of AGENTS.md "Testing".
