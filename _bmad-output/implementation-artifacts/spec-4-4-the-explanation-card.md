---
title: 'Story 4.4: The explanation card'
type: 'feature'
created: '2026-11-30'
status: 'done'
baseline_commit: '886ef3a48582c8527ccf2f92f4d3f1bd3e01cddf'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-4-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:**
- Story 4.3b stored 4 257 explanations (`register.explanation`, `not sample`), but no page shows them. Nothing in `src/` reads the table.
- Oversikt has no explanation card. Its header comment says v1 has none.

(issue #98; FR-52; AD-7, AD-13; UX-DR6, 14, 33, 40, 52, 65, 66)

**Approach:**
- The request path reads the company's `not sample` row and computes the default analysis from the band-0 group the page holds.
- It shows the text only when `figureTest` (its first check is the digest, AD-13) and then `phraseTest` pass.
- The template is filled on the server, and a slot that opens a sentence is upper-cased. Each number is a link to where the page shows it.
- The client gets only the finished text, its links and the "Les mer" toggle.
- Every other state shows a fixed sentence. A withheld row logs its reason without an orgnr.

## Decisions (Meinich, checkpoint 1, 2026-11-30)

The review session checked issue #98, `deferred-work.md` lines 232 and 404, and AD-7 "Display" (technical note line 138) against UX-DR52 (`epics.md` line 304). It found the checkpoint's counts as in run.step2 ids 464 and 486.

1. **`vare` at 0 %: no change in 4.4.**
   - The `deferred-work.md` entry moves to Story 5.5, to be decided before its new run.
   - With the counts: 49 analyses would get a new digest, and 47 stored texts would be hidden.
2. **The note: option B.**
   - The card's placement of the note, R14's change and the new prompt go to 5.5 together, with known-bad and known-good cases.
   - The entries at `deferred-work.md` lines 468 and 478 are updated with the reason. With `phraseTest` in the request path, a template without the note can never be shown, so placing it in the card now would be a branch no row reaches.
3. **No valid default text means the no-text sentence, also when the group is adjusted.** The adjusted sentence ("… Tilbakestill for å se den.") is shown only when the default group has a text that would be shown. With an adjusted group, the no-text sentence covers two cases, each with its own test:
   - no default text;
   - a default text that fails a check in the request path.
4. **`nothing_to_explain` has its own sentence:** «Analysen mot standard peer-gruppe har ingen gap og ingen styrke å forklare.» It goes into `nb.json`, with a test.
5. **Links.** Every number in the text links to where the analysis shows it with its calculation. Words, the year and the note are not links.

   | Slot field | Link target |
   |---|---|
   | `driftsmargin.gap` | the Oversikt hero's "Hvordan er dette regnet?" (`hero-prov-trigger`) |
   | a capital `gap`, rank 1 | "Største kapitalgap" (`card-capital-prov-trigger`) |
   | a capital `gap` (kfd, lgd, oml), rank 2–3 | the figure's Nøkkeltall row (`fane` nokkeltall, row fragment), which holds its gap drill-down |
   | the working-capital total, rank 2–3 | no link: no row shows the total at full convergence (Verdi scales it by `andel`); the count goes in the report |
   | `egen`, `median`, `beste`, `plassering` | the figure's Nøkkeltall row |
   | `antall` | the Peers tab |
   | `aar`, `retning`, `rang`, `mangler.dokument` | no link: the filing year, words, or a fixed note |

   - **What a link does:** it moves focus to its target and never opens the drill-down. The target is scrolled into view with its focus ring visible at 320 px.
     - On Oversikt, the hero and "Største kapitalgap" links focus the "Hvordan er dette regnet?" trigger (`hero-prov-trigger`, `card-capital-prov-trigger`), and the user opens it from there.
     - A Nøkkeltall link focuses the row's heading cell in whichever table is displayed, the desktop or the phone table (`tabIndex -1`).
     - The Peers link focuses the panel `h2`, as a tab change does (UX-DR66).
   - Every link is an `AnalysisLink` built through `useAnalysisUrl`, so no new `/analyse/` string appears outside `src/url/analysis-state.ts` (`test/url-module-boundary.test.ts`).
   - One test runs over every row of the table. No link carries ✦.
   - The AC's new wording goes into the Spec Change Log, `epics.md`, and FR-52 in the PRD, with a `(change)` line in `.memlog.md`.
6. **`figureTest` and `phraseTest` run in the request path.**
   - The event is `analysis.explanationWithheld`, with a closed `reason` field and no orgnr (`test/logger.test.ts`).
   - Measured cost: 0.6 ms median and 2 ms p99 for the tests; 16 ms median for the default analysis. NFR1's test is unchanged.
7. **E2e.**
   - `e2e/synthetic-documents.spec.ts` inserts one hand-written explanation row for its synthetic subject. Its digest comes from `subjectAnalysis` (`scripts/explain-compute.ts`, through Vite's module runner); the row has a `batch_id`, and the spec asserts first that it passes `figureTest` and `phraseTest`.
   - The row is removed by the company's cascade, before and after the spec and in global setup.
   - AGENTS.md's description of the specs that commit rows says so.
   - Demo A's no-text state is tested in the `chromium` project. "Outside the demo seed" is a DB test in a rolled-back transaction.
8. **AD-7 "Display"** is corrected in the technical note and in `epics.md` to agree with FR-52 and UX-DR52 (the adjusted state, decisions 3 and 4), with a `(change)` line.
9. **The AI mark: `AiMark` is used, not a new glyph.**
   - The kicker uses `AiMark spoken={false}`, and the source line `AiMark spoken={false}` before the visible "KI-generert". "KI-generert" is then read once.
   - With the default `spoken`, the kicker would be read a second time beside the visible key.
   - `Mark` and `AI_GLYPH` move from `peer-card.tsx` to `ai-mark.tsx`. What is still unused after that is removed: the `spoken` branch, if no caller uses it. `peers.ai`'s text moves to the key the visible "KI-generert" reads, and `e2e/peers.spec.ts:267` and `test/analysis/peer-funnel.test.ts:71` read the new key.
10. **The spec stays one document** (about 4 500 tokens, accepted).
12. **Links under the clamp (Meinich at approval, 2026-11-30; WCAG 2.4.3, 2.4.7): the text expands when focus enters it.**
    - A `focusin` inside the clamped text expands it before the focused link is painted.
    - Rejected: making the hidden part inert, because which links lie below the clamp depends on the width, and only measuring at render could tell.
    - Expanding works at every width with no measuring. Focus order stays the text's order.
11. **(h):** after the rows are put back, `pnpm explain --plan --all` gives would send 0, unchanged 4 257 and `failed_unchanged` 316, since 4.4 does not change the payload.

## Boundaries & Constraints

**Always:**
- No model call and no API key. The card never generates anything.
- Only `not sample` rows reach the page.
- The payload, the slot texts and `analysisDigest` are unchanged. All 4 257 stored digests match today.
- `figureTest` and `phraseTest` run unchanged and are never weakened.
- Blinding: no text, classification or orgnr of the 845 labelled-set companies in the terminal, spec, PR, AI log, screenshots or any committed file. Demo A (922425620) and B (912159329) are outside the set.
- `pnpm seed:export` keeps `WHERE false` for `register.explanation`.
- Rows are deleted only by `pnpm seed` and `pnpm restore:documents`; anything else is asked first. No dump is deleted.
- The page works at 375 and 320 px with no horizontal body scroll.
- Tests follow AGENTS.md "Testing". Every I/O row's test fails with its guard removed, shown in the report, which also lists every change the spec did not ask for, with the output that showed it was needed.
- Commits in logical steps; no push before Meinich says so.

**Never:**
- the analysis, slot ids, the digest or the template in the client payload;
- ✦ on a number or a link;
- a fourth spec that commits rows;
- an option to `figureTest` or `phraseTest` that skips a check;
- text for an adjusted group (stage 2).

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Guard test (fails if guard removed) |
|---|---|---|---|
| Shown | default group; `not sample` explained row; both tests pass | kicker "Forklaring" with ✦; text clamped to two lines; "Les mer"; source line with "✦ KI-generert" | `e2e/synthetic-documents.spec.ts` "the explanation card shows the stored text"; `test/analysis/explanation-card.test.ts` "a passing row is shown" |
| Sample only | only a `sample` row | no text | `test/db/explanation-read.test.ts` "the card reads only not sample" |
| Sample beside full | a sample and a full-run row | the full-run row | same file, "a sample row never replaces the full-run row" |
| Outside the demo seed | a company not in the manifest; a passing row (rolled back) | shown | same file, "a company outside the demo seed shows its stored text" |
| Digest mismatch | stored digest ≠ current | «Det finnes ingen lagret forklaring for dette selskapet.»; logs `digest_mismatch`, no orgnr | `explanation-card.test.ts` "a digest mismatch is withheld and logged" |
| A test refuses | a row `figureTest` refuses; one `phraseTest` refuses | the no-text sentence; logged with its reason | `explanation-card.test.ts` "a refused row is withheld with its reason" (one case per test) |
| No row / failed row | none; `failed` | the no-text sentence; nothing logged for none, `not_explained` for failed | `explanation-card.test.ts` "no row", "a failed row" |
| Nothing to explain | the default analysis has no gap and no strength | «Analysen mot standard peer-gruppe har ingen gap og ingen styrke å forklare.» | `explanation-card.test.ts` "nothing to explain has its own sentence" |
| Adjusted, valid default text | `ekskl` non-empty or band ≠ 0 | text hidden; «Forklaringen gjelder standard peer-gruppe. Tilbakestill for å se den.» with "Tilbakestill" | `explanation-card.test.ts` "an adjusted group with a valid default text"; `e2e/synthetic-documents.spec.ts` "an adjusted group hides the text" |
| Adjusted, no default text | adjusted; no row | the no-text sentence, no "Tilbakestill" | `explanation-card.test.ts` "an adjusted group without a default text" |
| Adjusted, default text refused | adjusted; a row a test refuses | the no-text sentence, no "Tilbakestill"; logged | `explanation-card.test.ts` "an adjusted group whose default text fails a check" |
| Reset from the card | adjusted URL with `andel` and `multippel` | `ekskl` cleared, band Standard, `andel` and `multippel` kept; text shown; focus on the card heading; the reset announcement | `e2e/synthetic-documents.spec.ts` "Tilbakestill keeps share and multiple and focuses the heading" |
| Links | each row of decision 5's table | its target, or no link; every link an `AnalysisLink`; no ✦ inside a link | `test/analysis/explanation-card.test.ts` "every slot field links as the table says" (asserts the table's length first); `e2e/synthetic-documents.spec.ts` "each figure link reaches its target"; `test/url-module-boundary.test.ts` |
| Sentence start | a slot at the text's start or after `.`, `!` or `?` | first letter upper-cased; mid-sentence unchanged | `test/engine/format.test.ts` "upperFirst"; `test/explanation/fill.test.ts` "upper-cases «bedre enn» at a sentence start, not mid-sentence" |
| ✦ and screen readers | the card shown | every ✦ `aria-hidden`; "KI-generert" in the card's accessible text exactly once | `e2e/synthetic-documents.spec.ts` "✦ is hidden and KI-generert is read once" |
| Les mer | collapsed; a click, or focus moving into a hidden link | expands in place, `aria-expanded` true; target ≥ 24 × 24 px | `e2e/synthetic-documents.spec.ts` "Les mer expands in place", "focus in the text expands it" |
| Tab through the clamped card (decision 12) | chromium, the synthetic subject, the text clamped, 1200 and 320 px | each Tab stop inside the card is in the viewport and not clipped by the clamp; when focus enters a link below the clamp, the toggle is `aria-expanded` true | `e2e/synthetic-documents.spec.ts` "tabbing through the clamped card never focuses a hidden link" (retried assertions only; fails with the `focusin` handler removed) |
| Link targets at 320 px (decision 5) | chromium, 320 px; each link of the synthetic subject's text | its target focused, in the viewport, focus ring visible; no drill-down opened | `e2e/synthetic-documents.spec.ts` "each figure link reaches its target" (at 1200 and 320 px) |
| Phone | 375 and 320 px | the card full width; no body scroll | `e2e/synthetic-documents.spec.ts` "the card at 375 and 320 px" |
| Withheld log | each reason | one JSON line, event `analysis.explanationWithheld`, `reason` from the closed set, no orgnr | `test/logger.test.ts` |
| Payload | the card shown | the scan passes; no template, slot id or digest in the payload | the spec's existing scan, plus "no template or slot id reaches the client" |

</frozen-after-approval>

## Code Map

- `src/server/analysis.ts` -- beside `loadSubject` (:197) and `lookupCandidates` (:350): `loadExplanation(orgnr, sql = readerSql())`, selecting `status, template, slot_ids, filing_year, analysis_digest, dataset` `WHERE orgnr = $1 AND NOT sample`, with the dataset tag from `register.dataset` in the same query. Also a cached `lookupExplanation`. A failed read throws like the others (fixed message, `failureKind`).
- `src/analysis/explanation-card.ts` (new, pure) -- `explanationCard(...)` returns `shown {parts}`, `adjusted`, `none`, `nothing` or `withheld {reason}`.
  - It runs `figureTest`, then `phraseTest`, then `fillTemplate` (`src/explanation/template.ts:125`).
  - `templateParts` (:112) gives each slot its link target from decision 5's table, as data.
  - The reasons come from `FIGURE_TEST_REASONS` and `PHRASE_TEST_REASONS`.
- `src/analysis/explanation-payload.ts` -- reuse `defaultAnalysis` (:456) and `explanationAnalysis` (:351). No change.
- `src/engine/format.ts:265` -- `lowerFirst`; add `upperFirst` beside it.
- `src/components/analysis/analysis-page.tsx`:
  - `resolve()` (:106–159) and `groupAt(band)` (:123) give the band-0 group;
  - the default analysis is computed from it on every covered render (adjusted too, decision 3);
  - `Covered` (:251–330) passes the card's view to `<Oversikt>` (:284).
- `src/components/analysis/oversikt.tsx` -- the 12-column grid (:238). The card is the last `md:col-span-12` child, with h3 `card-explanation`, `tabIndex -1`. Update the header comment (:5–6).
- `src/components/analysis/explanation-card.tsx` (new) -- a server component.
  - The parts, an `AnalysisLink` per linked slot, `AiMark spoken={false}` in the kicker and in the source line.
  - One small `'use client'` toggle for "Les mer": `aria-expanded` and a line clamp; focusin inside the text expands it; the focus ring is never clipped.
- `src/components/analysis/analysis-url.tsx` -- `AnalysisLink` gains an optional fragment; `serialize` is unchanged.
- `src/components/analysis/peer-change.tsx` -- `focusTarget` (:79–91): a reset from the card focuses `card-explanation`. Reuse `nextState` (:51), `withLiveSettings` (:81) and `isStandardGroup` (:129) in `src/analysis/peer-change.ts`. The announcement is `peers.announce.reset`.
- `src/components/analysis/ai-mark.tsx`, `peer-card.tsx:20–40` -- decision 9.
- `src/messages/nb.json` -- `explanation.card.*`: the kicker, Les mer, the source line, the key "KI-generert" (from `peers.ai`), no text, adjusted, reset, and nothing.
- `src/logger.ts` -- `LOG_EVENTS` gains `analysis.explanationWithheld`, and `LogFields` gains `reason`, a closed set checked like `outcome`.
- `src/explanation/figure-test.ts:157`, `phrase-test.ts:337` -- called, never changed.
- `e2e/synthetic.ts` (`insertSyntheticDocuments` :427, the guards :84–137), `e2e/synthetic-documents.spec.ts`, `e2e/global-setup.ts`, `e2e/payload.ts`, `e2e/payload-scan.ts`, `e2e/seed.ts:281` (`noSidewaysScroll`), `e2e/peers.spec.ts:266–267`, and an existing chromium spec on Oversikt for demo A's no-text state.
- Tests:
  - new: `test/db/explanation-read.test.ts`, `test/analysis/explanation-card.test.ts`, `test/explanation/fill.test.ts` (or extended);
  - changed: `test/engine/format.test.ts`, `test/logger.test.ts`, `test/analysis/peer-funnel.test.ts:71`.
- Docs:
  - AGENTS.md, including the specs that commit rows;
  - the technical note's AD-7;
  - PRD FR-52 and `.memlog.md`;
  - `epics.md`: Story 4.4's link AC, AD-7 and the `nothing_to_explain` wording;
  - `deferred-work.md`: 4.4's six entries closed or moved, with 5.5 for `vare`, the note and P4 (decisions 1 and 2);
  - `sprint-status.yaml`, `docs/ai-log.md`, the session file.
- `.local/scratch-4.4/` -- the measurement scripts; gitignored.

## Tasks & Acceptance

**Execution:**
- [x] `src/engine/format.ts` and the fill -- `upperFirst` and the sentence start -- the deferred entry.
- [x] `src/server/analysis.ts` + `test/db/explanation-read.test.ts` -- the `not sample` read with the dataset tag -- the deferred entry.
- [x] `src/analysis/explanation-card.ts` + its test -- the states, the checks and the link table -- AD-13, decisions 3–6.
- [x] `src/logger.ts` + test -- the withheld event -- no silent fallback.
- [x] UI: `explanation-card.tsx`, `oversikt.tsx`, `analysis-page.tsx`, the `AnalysisLink` fragment, the `peer-change.tsx` focus, nb.json, and `AiMark`/`Mark` (decision 9).
- [x] `e2e/synthetic.ts` and `synthetic-documents.spec.ts`; demo A's no-text case in chromium.
- [x] bmad-build code review; fixes in their own commits.
- [x] Payload growth per tab after gzip against `main`, for demo A and B, on a build of each. Over 30 kB on any tab stops for Meinich. B was measured instead of the synthetic subject because both demo companies have a stored text in the local database, so the card is shown for both.
- [x] Full verification (Verification).
- [x] Docs (Code Map).

**Acceptance Criteria:**
- Given every I/O row, then its test passes, and fails with its guard removed (shown in the report).
- Given full verification, then every step passes, and `git status seed/` shows nothing changed.
- Given the rows put back, then `pnpm explain --plan --all` gives would send 0, unchanged 4 257 and `failed_unchanged` 316.
- Given the PR, then it reports each tab's gzip growth. The AI log states what could go wrong with a text shown beside figures it was not built from, and how the request path prevents it.

## Implementation Notes

**Dispatch of 2026-11-30: the Execution tasks before the code review** (Meinich's order). 12 commits, `2cc3e25` … `20e1d98`, not pushed. No model call; no row deleted.

**Guards removed** (each once, the file restored after; output from the implementation report):

| Row | Guard removed | Failing test |
|---|---|---|
| Sentence start | the `OPENS_SENTENCE` upper-casing in `fillParts` | 3 tests in `fill.test.ts`, among them "upper-cases «bedre enn» at a sentence start, not mid-sentence" |
| Sample only / beside full | `and not e.sample` | "the card reads only not sample"; "a sample row never replaces the full-run row" |
| A test refuses (phrase) | the `phraseTest` call | "a refused row is withheld with its reason: the phrase test"; "an adjusted group whose default text fails a check" |
| Digest mismatch, failed row, figure test | the `figureTest` check | 6 tests, among them "a digest mismatch is withheld and logged" and "a failed row" |
| Adjusted, valid text | the adjusted branch of `explanationCard` | "an adjusted group with a valid default text" |
| Adjusted, page | `adjusted: false` in the page | e2e "an adjusted group hides the text" (expected "adjusted", received "shown") |
| Nothing to explain | the `namesSomething` check | "nothing to explain has its own sentence" |
| Links | the rank-1 capital link | "every slot field links as the table says" |
| Links, other tab | `FocusManager` ignoring the hash on a tab change | e2e "each figure link reaches its target" (on `driftsmargin.egen`) |
| Links, same tab | the same-tab focus in `AnalysisLink` | the same test, on `driftsmargin.gap` |
| Withheld log | the log line; the logger's `reason` field | 5 card tests; `test/logger.test.ts` |
| Tab through the clamp | the `focusin` handler | e2e "tabbing through the clamped card never focuses a hidden link"; "focus in the text expands it" (`aria-expanded` expected "true") |
| Reset from the card | the card heading as the reset's focus | e2e "Tilbakestill keeps share and multiple and focuses the heading" (`toBeFocused`) |
| ✦ | `aria-hidden` on `AiMark` | e2e "✦ is hidden and KI-generert is read once" |
| Payload | a slot id in `CardPart` | not runnable: `CardPart` has no such field, so it is a type error before any test runs |

**Changes the spec did not ask for:**
- `provenance-ids.ts`: `triggerId`, `bodyId` and `headingId` move to a plain module. The production server failed with «Attempted to call triggerId() from the server but triggerId is on the client».
- `CAPITAL_PROVENANCE_ID` moves to `small-card.tsx`: otherwise `oversikt.tsx` and the card import each other.
- `loadExplanation` throws on more than one row. Without it, "a sample row never replaces the full-run row" passed with the `not sample` filter removed: the key's order returned the full-run row first.
- `toStoredExplanation` throws on a status or a tag the checks do not allow. With no dataset loaded, a row is withheld as `dataset_mismatch`.
- The event `analysis.explanationFailed` logs a failed read, as the subject and candidate reads do.
- `WITHHELD_REASONS` is written out in `logger.ts`, because the proxy loads the logger and must not import the explanation modules. `test/logger.test.ts` holds the list equal to the two tests' lists.
- `fillTemplate` joins `fillParts`, so `pnpm explain`'s printed examples are upper-cased the same way. No digest changes.
- Hand-written test lists:
  - The false-refusal guard gains two entries: the card's own «ingen gap», «ingen styrke» hit `absence_claim`.
  - `format-coverage` classifies `upperFirst`.
  - A phone-row regex in `key-figure-table.test.ts` allows the row heading's new attributes.
- `whitespace-pre-line`: demo A's stored text has paragraph breaks. Links are underlined.
- `PeerChangeLink` takes `testId`, `PhoneRowToggle` takes `fragment`, and there is a `rowFragment` and an `EXPLANATION_HEADING_ID`.

**Interpretations:**
- The default analysis is computed on Oversikt only, the one tab with the card (adjusted URLs included), not on every tab.
- `nothing` keeps its own sentence on an adjusted group too, since the sentence names the standard group.
- `AiMark` has no `spoken` prop: no caller used the spoken branch (decision 9).
- ✦ is drawn only beside a shown text.
- "Les mer" keeps its label when open; `aria-expanded` gives the state.

**Open before the review:**
- Demo A's two chromium tests fail on this local database, which holds demo A's full-run text. They are to run after full verification's `pnpm seed`.
- `test/db/derive.test.ts` "rebuilds exactly the rows the table held" fails on the restored dump (1 419 of 2 537), as in 4.3b. It passes on a seed-only database.

**Review fixes R1–R8 (2026-11-30)**, one commit each, `e5b207f` … `2199e4d`. The implementation subagent removed each guard once:
- **R1:** with the `catch` rethrowing the driver's error, both new tests in `failed-read.test.ts` fail («expected 'canceling statement due to statement …' to be 'analysis: explanation lookup failed'»). With the read moved to `verdi`, the page test fails («expected null to be an instance of Error»).
- **R2:** the `spokenKi` assertion is removed.
- **R3:** the `none` comment is corrected.
- **R4:** with the label always `more`, "Les mer expands in place" fails («Expected: "Vis mindre"», «Received: "Les mer"»).
- **R5:** the fallbacks now throw. No failing run: with the fixtures present the throw never fires.
- **R6:** with the same-tab focus removed, the new click test fails (`toBeFocused`, «Received: inactive»). A pointer reaches `oml.gap` only after "Les mer", as a reader would.
- **R7:** with the fallback removed, `peer-change-focus.test.ts` fails («expected undefined to be 'fane-tittel'»).
- **R8:** comments only.

**A stale build in the first guard runs** (the subagent's report during R6): its mutation script rebuilt after each mutation but not after restoring it, so some e2e guard runs in the first dispatch used a build with another guard still removed. The unit and database guards need no build and are unaffected.
- **The BMAD session's re-run** (`.local/scratch-4.4/e2e_guards.py`) rebuilds before and after each guard and logs each run to its own file. Its first attempts produced no result: the console encoding, then `pnpm exec`, which fails on a path with a space.
- **The third attempt was stopped by Claude Code** because the machine was low on memory. It is not restarted without Meinich's word.
- The source files were restored by the script's `finally`, and `git status` was clean afterwards.

**The e2e guards on fresh builds** (2026-11-30, Meinich's word after the stop; `.local/scratch-4.4/g.py`, in the foreground, one guard at a time, logs `g-*.log`). The first dispatch's e2e guard evidence is discarded, because its script did not rebuild after restoring a guard. That fault was reported by the implementation subagent itself in its R6 reply, not found by the BMAD session. The procedure:
- `pnpm build`, then a control run of every guarded test with every guard in place: 9 passed.
- For each guard: remove it, build, and run its tests (expected to fail); restore it, and `git diff --stat` must be empty; build again, and run its tests (expected to pass).
- The spec runs serially, so a test after the first failure "did not run". Each test serial mode skipped was therefore run alone with the guard removed (the 320 px variants, the tabbing test).

| Row | Guard removed | Failing test (excerpt) | Restored |
|---|---|---|---|
| Adjusted, page | `adjusted: false` in `explanationShown` | "an adjusted group hides the text": `toHaveAttribute` «Expected: "adjusted"», «Received: "shown"» | diff empty; 1 passed |
| Tab through the clamp | `onFocus={onFocus}` in `explanation-text.tsx` | "focus in the text expands it", and run alone "tabbing through the clamped card never focuses a hidden link" at 1200 px and at 320 px: `explanation-more` «Expected: "true"», «Received: "false"» | diff empty; 3 passed |
| Reset from the card | the card heading as the reset's focus | "Tilbakestill keeps share and multiple and focuses the heading": `#card-explanation` «Expected: focused», «Received: inactive» | diff empty; 1 passed |
| Links, other tab | `FocusManager`'s hash on a tab change | "each figure link reaches its target" at 1200 and, alone, 320 px: `driftsmargin.egen`, `[data-fragment="kf-driftsmargin"]:visible` «Received: inactive» | diff empty; 2 passed |
| Links, same tab | the `requestAnimationFrame` focus in `AnalysisLink` | "a click on a same-tab figure link focuses its trigger and opens nothing", and "each figure link reaches its target" at 1200 and, alone, 320 px: `driftsmargin.gap`, `#hero-prov-trigger` «Received: inactive» | diff empty; 1 and 2 passed |
| ✦ | `aria-hidden` on `AiMark` | "✦ is hidden and KI-generert is read once": `ai-mark` «Expected: "true"», «Received: ""» | diff empty; 1 passed |

**Payload growth** (2026-11-30): HTML bytes per tab, raw / gzip -9, as Stories 3.7 and 3.8 measured them.
- Main is `886ef3a`, built in a worktree outside the repository (`pnpm install --frozen-lockfile`, pnpm 12.11.2 unchanged). The branch is `59959da`.
- One server at a time on port 3200, against the same local database. Demo A and B both have a stored text there, so Oversikt shows the card in the state `shown`.
- Each side was measured twice. The run-to-run difference was at most 25 bytes gzipped.
- The worktree was removed after the measurement. `git worktree remove --force` left `node_modules` on disk, which was deleted and pruned.

| Company / tab | main raw / gzip | branch raw / gzip | growth gzip |
|---|---|---|---|
| A / oversikt | 420 024 / 65 454 | 430 538 / 67 488 | +2 034 |
| A / peers | 536 300 / 47 269 | 536 300 / 47 275 | +6 |
| A / nokkeltall | 568 473 / 60 761 | 570 910 / 61 107 | +346 |
| A / verdi | 189 107 / 31 160 | 189 107 / 31 166 | +6 |
| B / oversikt | 297 547 / 49 875 | 306 185 / 51 371 | +1 496 |
| B / peers | 377 421 / 36 248 | 377 421 / 36 252 | +4 |
| B / nokkeltall | 564 113 / 59 718 | 566 580 / 60 122 | +404 |
| B / verdi | 170 105 / 27 463 | 170 105 / 27 472 | +9 |

- The largest growth is 2.0 kB (A, Oversikt: the card's text and links), far below 30 kB.
- Nøkkeltall grows by the row headings' `tabIndex` and `data-fragment`.
- After the measurement `register.explanation` still holds 4 612 rows with the dump's md5, and `run.explain_batch` 8.

## Spec Change Log

- **2026-11-30, Meinich (checkpoint 1):**
  - The link AC replaces «every figure in the text is a link to its calculation ("Hvordan er dette regnet?", Story 3.7)». Its new wording: «every number in the text is a link to where the analysis shows it with its calculation (decision 5's table); a year, a direction or rank word and the note are not links».
  - Why: Story 3.7's drill-downs exist only for kroner amounts.
  - The change goes into `epics.md` and FR-52 with a `(change)` line.

## Review Triage Log

### Review of the diff from `886ef3a` (2026-11-30)

Three layers: Blind Hunter (BH), Edge Case Hunter (EC) and Verification Gap (VG). The BMAD session checked each finding against the code before giving its verdict. The diff left out `_bmad-output/`, and EC read the spec as its claims file.

| # | Layer | Finding | Verdict | Route |
|---|---|---|---|---|
| R1 | VG | A failed `lookupExplanation` is untested: the fixed message, the log line `analysis.explanationFailed` with only the class and SQLSTATE, and the rejection before the Suspense boundary. `test/analysis/failed-read.test.ts` stops at an earlier read. | medium: a `catch` returning null would turn a database error into a silent "ingen lagret forklaring" with status 200 | patch: extend `failed-read.test.ts` (the lookup; the page on Oversikt with only the explanation query throwing) |
| R2 | BH, EC | `spokenKi` in `test/analysis/peer-list.test.ts` counts markup no component renders since `Mark` was removed, so it cannot fail | low | patch: remove the assertion; `glyphs` and the `aiKey` text check stay |
| R3 | BH | The comment on `ExplanationCardView`'s `none` says "or no default analysis to explain", but a stored row beside an empty standard group is `withheld` (`no_analysis`) | low: the comment is wrong, the code is as tested | patch: correct the comment |
| R4 | BH, EC | "Les mer" keeps its label when open, so the same words collapse the text | low: a sighted user reads "Les mer" on an open text | patch: the label reads "Vis mindre" when open (`explanation.card.less`), with a test |
| R5 | BH | `peers[0]?.orgnr ?? ''` (two synthetic tests) and `A.orgnr ?? ''` (oversikt.spec.ts) are silent fallbacks to `?ekskl=` | low | patch: throw when absent |
| R6 | BH | A same-tab figure link is tested only with focus and Enter, never with a mouse click (the `onClick` path in `AnalysisLink`) | low | patch: an e2e mouse click on `driftsmargin.gap` and on the rank-1 capital gap, the target focused |
| R7 | EC | A reset from the card that commits after the user has left Oversikt focuses nothing: `card-explanation` is not on the page | low | patch: fall back to the panel `h2` |
| R8 | BH | New comment lines in `e2e/global-setup.ts`, `playwright.config.ts` and `focus-manager.tsx` run past the files' wrapping | low | patch: rewrap |
| R9 | BH | AGENTS.md does not describe the new read, the log events, or the committed explanation row | low: the Docs task, not yet run | Docs task (before the PR) |
| R10 | BH | The `deferred-work.md` entry for `AiMark`, `Mark` and `peers.ai` is still open | low | Docs task |
| R11 | BH | UX-DR33, `epics.md:1735` and EXPERIENCE.md:322 say "once per cell; where a basis and a flag share a cell, once for both", which the removed `spoken` branch did | low: true again only if stage 4/5 is turned back on | Docs task: the question-26 entry in `deferred-work.md` says that turning a signal on needs a spoken marker again; UX-DR33 itself is unchanged |
| R12 | BH | A `failed` row logs `warn` `not_explained` on every Oversikt request | false as a defect: the frozen matrix row "No row / failed row" asks for exactly this, so the 316 refused texts are visible in the logs, not silent | reject |
| R13 | BH, EC | `OPENS_SENTENCE` takes every «.» as a sentence end, so a slot after «ca.» or «bl.a.» would be upper-cased mid-sentence | false in the data: over the 4 257 stored templates, 0 of the 3 958 upper-cased slots follow an abbreviation (`.local/scratch-4.4/abbrev.mjs`) | reject |
| R14 | EC | A slot opening a paragraph after text with no final punctuation stays lower case | false in the data: 0 in the 4 257 templates | reject |
| R15 | BH, EC | "Les mer" shows even when the text fits in two lines | low: the stored texts run 2–11 sentences, so two lines at full width hold almost none; measuring adds client code | reject |
| R16 | BH | `fillTemplate` changed meaning for `pnpm explain`'s printed examples | false as a defect: the examples are printed, never stored, and now read as the card shows them (Implementation Notes) | reject |
| R17 | BH | `hashTarget` now skips an element that is not displayed | false: `focus()` on an element that is not displayed did nothing before; now focus falls back to the h1, as with no hash | reject |
| R18 | BH, EC | On a tab change the hash wins over the panel `h2`, or a stale hash moves focus | false: the tab links are built by `hrefFor` without a fragment, so a tab change's URL carries no hash; only the explanation's links set one | reject |
| R19 | EC | Collapsing the text while a link inside it has focus | false: collapsing is a click on the button, which takes the focus | reject |
| R20 | EC | A same-tab fragment whose target is missing fails silently | maybe-false, low if true: the payload's profit gap and rank-1 capital gap come from the same `margin.gap` and `largestCapitalGap` as the hero's and the capital card's drill-downs; the e2e covers both on the synthetic subject | reject |
| R21 | BH | The card does not date its text (`generated_at`) | false as a defect: no FR or UX rule asks for it | reject |
| R22 | BH | The synthetic row's placeholder prompt hash and model id | false: the card never reads either; AD-13's digest and the two tests are the gate | reject |


### Review of PR #99 (review session, 2026-12-01)

Posted on `142caf3` by Meinich, with CI green (run 46515032157): https://github.com/IBE160-2026/G97-meinich/pull/99#pullrequestreview-6137693786. Five line comments, each the review session's. Meinich merged with no change. P1 and P3 go to `deferred-work.md` with owner Story 5.5; P2, P4 and P5 need no change. P2 and P3 repeat R12 and R13 above, which the review session had not read when it wrote them.

| # | Finding | Route |
|---|---|---|
| P1 | `analysis-page.tsx:186`: `explanationShown` repeats the second half of `defaultAnalysis` (`shownGroup` with no `ekskl`, the `analysisCount` check, `explanationAnalysis`) on the group from `groupAt(DEFAULT_BAND)`; if one changes without the other, every text is withheld as `digest_mismatch`, and no unit test holds the two equal | Story 5.5, before it changes the payload (deferred-work.md) |
| P2 | `explanation-card.ts:185`: the 316 failed rows log `warn` `not_explained` on every Oversikt view, an expected state that can drown a real `digest_mismatch` | acknowledged; no change: R12, the frozen matrix row asks for it |
| P3 | `template.ts:129`: the abbreviation count (0 of 3 958) holds for today's templates; a new prompt could write «ca.» or «bl.a.» before a slot | Story 5.5: count again over its new run's templates (deferred-work.md); R13 stands for today's rows |
| P4 | `server/analysis.ts:418`: more than one full-run row now answers 500 instead of showing a sample text | acknowledged; no change |
| P5 | `synthetic-documents.spec.ts:1076`: the e2e's expected text is `fillTemplate`, the card's own `fillParts`, so the upper case is held by `fill.test.ts`'s literal cases | acknowledged; no change |

## Design Notes

**Measured at the checkpoint** (2026-11-30; local database, no model call, totals only; `.local/scratch-4.4/measure.ts`, 344 s, through the request path's reads):
- 10 371 subjects; 4 632 default analyses.
- Stored, `not sample`: 4 257 explained and 316 failed (run.step2 464), plus 39 sample rows. 4 257 + 316 + 59 `nothing_to_explain` = 4 632.
- All 4 257 stored digests match, and all pass `figureTest` (dataset `demo`) and `phraseTest`.
- The note:
  - 4 313 payloads hold one;
  - 3 951 explained templates hold the slot, each exactly once and each with a note in its payload;
  - no explained row lacks it while its payload has one;
  - 303 failed rows have a note and no capital gap.
- With `vare` in `NEVER_STRENGTH` (not done, decision 1): 49 analyses change (47 explained, 2 failed); none is in the labelled set; none becomes `nothing_to_explain`.
- Timing per row:
  - the default analysis: 16 ms median, 48 ms p99, 82 ms max;
  - both tests: 0.6 ms median, 2.0 ms p99, 146 ms max.
- Demo A and B each have a full-run explained row locally; CI has none.

**Upper-casing** happens when the template is filled, not in the payload, so no digest changes.

## Verification

**Commands** (AGENTS.md "Testing", in order; e2e in the foreground, one project at a time):
- Before step 3: dump `register.explanation` and `run.explain_batch` to `.local/explanation-run-4.4/`, with a count and an md5, as `.local/scratch-4.3b/explanation-run-dump.mts` did.
- Steps 1–7.
- After step 7: put the rows back as `derive` with INSERT into the empty table (`explanation-run-insert.mts`), and compare the count and md5.
- `pnpm explain --plan --all` -- expected: would send 0, unchanged 4 257, `failed_unchanged` 316.


**Run on 2026-11-30 at `2199e4d`** (logs in `.local/scratch-4.4/verify-*.log`):
1. `check:pins`, `check:env`, `lint`, `typecheck`: pass.
2. `pnpm test --maxWorkers=2`: 120 files, 2 750 tests passed.
3. Before it, `register.explanation` (4 612 rows) and `run.explain_batch` (8) were dumped to `.local/explanation-run-4.4/`. The md5s are the same as 4.3b's manifest (`6e19c00f…`, `e90a423e…`). `pnpm seed` twice and `pnpm seed:export`: `git status seed/` shows nothing changed.
4. `pnpm test:db`: 25 files, 253 tests passed (with `explanation-read.test.ts` and `derive.test.ts` on the seed). `pnpm test:ingest`: 392 passed.
5. `pnpm build`, `pnpm check:routes`: pass (7 app entries, no server action).
6. E2e, one worker: chromium 211 passed (demo A's two no-text tests included), db-down 7 passed, synthetic (`--no-deps`) 44 passed.
7. `pnpm restore:documents`: 2 785 documents, 5 556 columns, 2 537 fingerprints, 10 371 classification rows.

After step 7 the 4 612 rows went back as `derive` with INSERT into the empty table (`.local/scratch-4.4/explanation-run-insert.mts`). Count and md5 match for both tables. `pnpm explain --plan --all` (run.step2 id 528) gave would send 0, unchanged 4 257, `failed_unchanged` 316 and stale rows none, as predicted, since 4.4 does not change the payload.

**Manual checks:** demo A and B locally at 1200, 375 and 320 px: the card, "Les mer", each link's target, the adjusted state and its reset.
