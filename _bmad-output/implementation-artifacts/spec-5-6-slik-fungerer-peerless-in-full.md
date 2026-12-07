---
title: 'Story 5.6: "Slik fungerer Peerless" in full'
type: 'feature'
created: '2026-12-06'
status: 'in-review'
baseline_commit: 'd90e2e247f21e1f57d78188402974389ed527508'
route: 'dispatch'
review_loop_iteration: 1
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-5-context.md'
  - '{project-root}/_bmad-output/planning-artifacts/ux-designs/ux-Peerless-2026-10-04/EXPERIENCE.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** `/slik-fungerer-peerless` holds only «Kilder og lisens» (Story 1.6b) and the document-figure paragraph (Story 5.4). A visitor or a grader cannot read how peers are chosen, where AI is used, what was measured, what the product cannot do or how old the data is (FR-72). Issue #105's second comment points out that a visitor clicking through the app sees no AI at all.

**Approach:** One server page with a table of contents and six sections. The copy goes in `nb.json`. The measurement figures are exact fractions in one module, and a test holds each one to a whole line of its committed report. The data age is read from the database by the reader role, with the same failure handling the header search uses. «Kilder og lisens» is kept byte for byte. The technical note points to the UI copy convention (deferred reconcile item 7). No engine, migration or seed change.

## Decisions (checkpoint 1, Meinich 2026-12-06; the review session checked the report lines)

1. **Funnel.** One paragraph per stage under the funnel's stage names (`peers.funnel.stage1–5`): *Bransje og størrelse* «Vi tar med selskaper med samme hovednæring og en omsetning i samme størrelsesintervall. På siden Sammenlignbare kan du gjøre intervallet bredere.»; *Sammenlignbart regnskap* «Selskapene må føre regnskapet på samme måte: samme valuta og regnskapsregler, de samme reglene for små foretak, kalenderår som regnskapsår og ikke avviklingsregnskap.»; *Segment* `peers.funnel.segment.note`; *Forretningsmodell* «Ut fra kostnadene i årsregnskapet kan Peerless anslå hva slags virksomhet et selskap driver, for eksempel om det selger varer eller timer.»; *Klassifisering* «En språkmodell leser formålet og beskrivelsen i Enhetsregisteret og plasserer selskapet i én av fire virksomhetstyper.»; then `peers.funnel.notApplied` and `peers.funnel.wholeBand` verbatim.
2. **Measurement figures**, each held to one whole line of its committed report:
   - SM-1 (`analysis/output/layer-measurement-62100.md`): 900 pairs of 30 companies (`900 pairs of 30 subjects: …`). Industry and size alone, precision 36,6 % (211/576, the L1 row). Fingerprint alone, precision 36,6 % **and** recall 73,0 % (154/421, 154/211, the L2 row). The rule's bounds of 3,0 pp (`Stage 5 is kept if and only if …`). The result, +2,967 pp precision and +1,422 pp recall (the `| Difference | +2,967 pp …` row, :133). The verdict (`**Verdict: stage 5 is not kept.**`). One sentence with no figure: one labeller, no second. Text against L1 is **not** on the page.
   - SM-2 (`analysis/output/ocr-sm2.md`): 20 filings (`- 20 filings, one per cell …`), a small sample, as the report says. 89,9 % of 804 figures read exactly, and 2 of 804 misread (the `| All | 723 | 44 | 35 | 2 | 0 | 804 | 89,9 % |` row, :82). None of the misreads was in a reconciled column, so none reached the calculations (the headline `| All | 20 | 7 | 0 |`, whose 0 is shown and whose 7 is not; both misreads are `failed_reconciliation`, :116, :162). 17 of 20 filings reconciled (:92). «7 før rettingen» is **not** shown: those were errors in the transcriptions, not in the reading.
3. **SM-4 and the phrase test:** only the two fixed sentences, no figures.
4. **«Målingen pågår …»** is not in `nb.json` and has no code path. EXPERIENCE's "Measurement pending" row and UX-DR64 are marked as replaced by the results, with `(change)` lines in this PR.
5. **Data age:** the `register.filing.read_at` range («Registeropplysningene og nøkkeltallene ble lest fra Brønnøysundregistrene mellom {fra} og {til}.»), the `register.document.read_at` range («Tallene fra årsregnskapene ble lest mellom {fra} og {til}.»), a sentence per dataset tag through an exhaustive switch (`demo` «Dette er demodataene som følger med Peerless.»), and «Dataene oppdateres ikke automatisk. Hver analyse viser regnskapsåret og datoen tallene ble lest.». No newest filing year. With no dataset loaded: «Ingen data er lastet.». Read as `reader` through `readerSql()`. A failed read is logged through `src/logger.ts` with the fixed event `about.dataAgeFailed`, and the page answers 200 with `about.age.failed`. `e2e/db-down.spec.ts`'s test «/slik-fungerer-peerless, which reads only the header coverage, still answers 200» is changed in this PR to cover both.
6. **Limitations:** VAT in receivable days, with no digit («opptil en fjerdedel»). Its source is `docs/key-figures.md`, "Known limitations": a test holds the sentence to that bullet's heading line, and the page names the document as where the rule is stated. Cost lines booked differently. FTEs, which stand in the notes that v1 does not read, so the per-FTE figures are absent, and the register's employee count is today's. `smaaForetak`. Only {bransje}, read from `coveredIndustries()`. A sixth: only companies whose financial year is the calendar year get comparable companies.
7. **Contents and order:** `utvalg` «Slik velges sammenlignbare selskaper», `ki` «Hvor KI brukes», `maling` «Hva er målt», `begrensninger` «Begrensninger», `kilder` «Kilder og lisens» (kept), `dataalder` «Hvor gamle er tallene». One `ABOUT_SECTIONS` drives both the list and the sections. Sticky in a left column on md+, a bordered box above the sections on phone.
8. `front.steps.2.body` is corrected in this PR (v1 shows no match basis). «AI built it» is not on the page; it belongs to the README or the report (Story 5.7).
9. The spec is kept whole (about 3 400 tokens; Meinich).
10. The spec and `epic-5-context.md` are committed before any code, each in its own commit. Stop before push and PR.

## Boundaries & Constraints

**Always:** copy in `nb.json`, numbers through `src/engine/format.ts`, dates through `formatReadDate` (AD-18). Running text says «sammenlignbare selskaper». The body never scrolls horizontally at 375 and 320 px. E2e with one worker, one project at a time, `synthetic` last; a stop on memory is reported, never split or skipped. Commits in logical steps, review fixes in their own commit. Planning documents are changed in this PR with a `(change)` line.

**Never:** a model call. Rows changed other than through `pnpm seed`, `restore:documents`, `restore:explanations` or `explain`'s own writes (`pnpm dump:explanations` first when `register.explanation` has rows). Any orgnr, label or text of a labelled-set company; totals only. A measurement figure typed into `nb.json`. An industry code or name as a literal. A change to `#kilder`, `#arsregnskap` or their copy.

## I/O & Edge-Case Matrix

Each row names the test that fails when its code is removed. The implementation report shows the guard that was removed and that test's output.

| # | Scenario | Expected | Fails if removed |
|---|---|---|---|
| 1 | Contents list | One `ABOUT_SECTIONS` array drives the list and the sections. Each link targets an `h2` with that id, in the same order. | `test/about/about-page.test.ts` "the contents list every section in order, each to its own h2" |
| 2 | «Kilder og lisens» | The rendered `#kilder` section equals `test/fixtures/about/kilder.html`, captured at d90e2e2 before any change. The ids `kilder` and `arsregnskap` are unchanged. | same file, "Kilder og lisens is as Story 5.4 left it"; `e2e/about.spec.ts` "the footer and the popover links land on their sections" |
| 3 | Funnel section | Five stages under the funnel's own stage names (`peers.funnel.stage1–5`). Then `peers.funnel.notApplied` and `peers.funnel.wholeBand` verbatim, the latter only while `reportSaysBothOff` (exported from the 5.8 test's logic into `src/analysis/measurement.ts`). | `test/about/about-page.test.ts` "the funnel says what the Sammenlignbare tab says" |
| 4 | AI section | The two sentences of epics.md, character for character (hand-written in the test). Classification described as stored and choosing no peer. | same file, "the two test sentences stand verbatim" |
| 5 | Measurement figures | Each `MEASUREMENT` figure (exact fraction or count) formatted with `format.ts` appears in its named line. That line occurs exactly once in the committed report. The reports write U+00A0 before «%» and «pp», as `format.ts` does, so the strings are compared as they are. | `test/analysis/measurement-report.test.ts` "every figure is on its line of the committed report" |
| 6 | Unbacked figure | The rendered measurement section, with every `MEASUREMENT` value removed, holds no `\p{N}`. The `about.measure.*` keys hold no `\p{N}`. | same file, "the section shows no number without a report behind it" (probe: a key with «40 %» and a figure whose line is absent both fail) |
| 7 | Data age | The min–max of `register.filing.read_at`, the min–max of `register.document.read_at` and `register.dataset.dataset`, read as `reader`, equal an independent SQL in the test | `test/db/about-data-age.test.ts` "reads the loaded read dates and the dataset tag" |
| 8 | Database down | The page answers 200. The data-age section and the coverage sentence show `about.age.failed`, and `about.dataAgeFailed` is logged. | `e2e/db-down.spec.ts` (extended) "/slik-fungerer-peerless answers 200 and says the dates could not be read" |
| 9 | 375 and 320 px | No horizontal scroll. The contents are a bordered box above the sections, and header and footer links resolve. | `e2e/about.spec.ts` "no horizontal scroll at 375 and 320 px" |
| 10 | 1280 px, scrolled | The contents stay in view (`position: sticky`), and a click focuses the section's `h2` (UX-DR66) | `e2e/about.spec.ts` "the contents stay in view and move focus" |
| 11 | Limitations | The six sentences render. The covered industry comes from `coveredIndustries()`, never a literal. The VAT sentence's source bullet is in `docs/key-figures.md`. | `test/about/about-page.test.ts` "the limitations name the covered industry from the register", "the VAT limitation rests on docs/key-figures.md" |
| 12 | Front page step 2 | `front.steps.2.body` no longer promises a reason per company | `test/about/about-page.test.ts` "the front page promises no match basis" |

</frozen-after-approval>

## Code Map

- `src/app/slik-fungerer-peerless/page.tsx` -- becomes the async reader (`await connection()`, data age and coverage with try/catch → `log`), rendering a new `src/components/about-body.tsx` (pure, takes `dataAge` and `coverage`, unit-rendered).
- `src/components/about-anchors.ts` -- keeps `DOCUMENTS_PARAGRAPH_ID`/`_HREF`; adds `SOURCES_ID = 'kilder'` (footer `site-footer.tsx` uses it) and `ABOUT_SECTIONS`.
- `src/server/about.ts` (new, `import 'server-only'`) -- `loadDataAge(sql = readerSql())`: one statement of min/max of `register.filing.read_at` and `register.document.read_at` plus `(select dataset from register.dataset)`. Dates come back as `Date`, and the tag is checked like `datasetTag` in `src/server/analysis.ts:394`.
- `src/server/search.ts` `coveredIndustries`, `src/messages/industry.ts` `industryInSentence`/`joinList` -- reuse for the limitation.
- `src/components/header-search-slot.tsx` -- the failure pattern to copy.
- `src/analysis/measurement.ts` (new) -- `MEASUREMENT` (id, numerator/denominator or count, formatter, report, line) and `reportSaysBothOff`, moved out of `test/analysis/whole-band-report.test.ts`, which then imports it.
- `src/engine/format.ts` -- `formatPercent`, `formatPercentagePoints`, `formatPercentagePointsFine`, `formatCount`, `formatReadDate`; no new formatter.
- `src/messages/nb.json` -- `about.toc.*`, `about.funnel.*`, `about.ai.*`, `about.measure.*`, `about.limits.*`, `about.age.*`. The existing `about.sources.*` stays untouched.
- `src/logger.ts` -- add the event `about.dataAgeFailed` to the closed set.
- `e2e/db-down.spec.ts:69` -- extend. `e2e/about.spec.ts` -- new. `test/check-routes.test.ts` -- unchanged (same route).
- Deferred work: no entry names 5.6, «Slik fungerer», «about page» or FR-72 (grep 2026-12-06). epics.md:240 item 7 is taken here. `technical-note-architecture.md` has no pointer to the copy convention today; it only cites EXPERIENCE.md per state (lines 108, 114, 138 …).

## Tasks & Acceptance

**Execution:**
- [x] `test/fixtures/about/kilder.html` -- capture `#kilder` from d90e2e2's render first (row 2).
- [x] `src/analysis/measurement.ts`, `test/analysis/measurement-report.test.ts`, `test/analysis/whole-band-report.test.ts` -- figures and the report tests (rows 3, 5, 6).
- [x] `src/server/about.ts`, `test/db/about-data-age.test.ts`, `src/logger.ts` -- data age (row 7).
- [x] `nb.json`, `about-anchors.ts`, `about-body.tsx`, `page.tsx`, `site-footer.tsx`, `test/about/about-page.test.ts` -- the page (rows 1–4, 11).
- [x] `e2e/about.spec.ts`, `e2e/db-down.spec.ts` -- rows 8–10.
- [x] `technical-note-architecture.md` (the copy-convention pointer; item 7 marked done in epics.md:240), EXPERIENCE.md rows 52 and 249, epics.md UX-DR35/UX-DR64, PRD FR-72 if a decision changes it, AGENTS.md (the about page reads the data age as `reader`), each with a `(change)` line.

**Acceptance Criteria:**
- Given epics.md Story 5.6's criteria, when the PR is reviewed, then each holds as the matrix row that implements it shows. The PR has the «Planning documents:» line and screenshots at 1280, 375 and 320 px.

## Implementation Notes

- **Row 5, the space before a unit.** The report tables write U+00A0 before «%» and «pp», but the rule's sentence (`Stage 5 is kept if and only if …`, layer report line 127) writes a plain space («3,0 pp»). `MEASUREMENT.ruleBound.line` holds the line as committed, and `standsIn` in `test/analysis/measurement-report.test.ts` lets the space before a unit match either; everything else is compared as it is. The report is not changed.
- **Row 6's sections.** The classification's rule and result stand in the KI section (epics.md puts them under where AI is used), so the no-unbacked-figure check runs over the rendered `ki` and `maling` sections, and over every `about.ai.*` and `about.measure.*` key.
- **Data age copy beyond the spec.** When both ends of a range format to the same day the page writes one date (`about.age.filingsOneDay`, `about.age.documentsOneDay`), as FR-64's peer dates do. The `full` tag's sentence, «Dette er et fullt datasett for bransjene Peerless dekker, bygget fra Brønnøysundregistrene.», is not in the spec; it is the switch's second case and is shown only after `pnpm seed:full` (Story 5.7).
- **One failure for both reads.** The page reads the data age and the covered industries in one `try` (`Promise.all`); either failing logs one `about.dataAgeFailed` and shows `about.age.failed` in both places. The log line is held by `test/about/about-page-read.test.ts`, since the e2e server's log is not read.
- **Guard lists.** The new copy's number words («fem», «fire», «to», «fjerdedel») and phrase-matcher hits are added to the hand-written expected lists in `test/explanation/figure-test.test.ts` and `test/explanation/phrase-test.test.ts`; no matcher changes.
- **`e2e/analysis-states.spec.ts`**'s about-page test, which asserted «Kilder og lisens» as the only `h2`, now asserts the six section headings and scopes the copy checks to `#kilder`'s section.
- **`loadDataAge`** takes an optional client like the other request-path reads, and `test/request-path-client.test.ts` covers it.

## Spec Change Log

- **2026-12-07, Meinich. Row 5, the space before a unit.** Row 5 says the reports write U+00A0 before «%» and «pp» and that the strings are compared as they are. The rule's sentence in `analysis/output/layer-measurement-62100.md` (`Stage 5 is kept if and only if …`) writes a plain space («3,0 pp»). The comparison therefore lets the space before a unit match either U+00A0 or a plain space (`standsIn` in `test/analysis/measurement-report.test.ts`); everything else is compared as it is, and the report is not changed.
- **2026-12-07, Meinich. Decision 2, the misreads that reached the calculations.** The page no longer shows the headline's 0. `about.measure.ocr.engine` ends «… så ingen av dem nådde beregningene», with no number, and `MEASUREMENT` loses `ocrMisreadReachingEngine` (14 figures). `reportSaysNoMisreadReachedEngine` in `src/analysis/measurement.ts` holds the sentence to the report as `reportSaysBothOff` holds the whole-band sentence: the `All` row of the headline table in `analysis/output/ocr-sm2.md` must end in 0 (`test/analysis/measurement-report.test.ts` "stands on the page only while the OCR report says 0", with probes). Row 6 holds unchanged.
- **2026-12-07, Meinich. Copy.** «Treffsikkerhet» is «dekning» throughout `about.*` (the placeholder `{treff}` is `{dekning}`). `about.measure.peers.fingerprint` ends «I denne versjonen er trinnet slått av.», since stage 4 is off by Meinich's decision (layer report, lines 187–188), not by the measurement alone. `about.limits.small` adds that a company can therefore get fewer or no comparable companies. `about.limits.vat` no longer names the file path; the test still holds the sentence to `docs/key-figures.md`'s bullet. The copy the implementation added beyond the spec (the one-day data-age sentences, the `full` tag's sentence) is accepted.
- **2026-12-07, Meinich. The footer link focuses `#kilder` on the about page too.** E2e on `9e7a0b6` failed `e2e/about.spec.ts` "no horizontal scroll at 375 and 320 px" at 375 and 320 px: after a click on the footer's «Kilder og lisens» on `/slik-fungerer-peerless`, `#kilder` was not focused. The footer link was a `next/link`, which on the same page only pushes the hash and scrolls, and `FocusManager` follows the pathname, which does not change. The fault was on `main` before this story; row 9's test found it. Meinich decided to correct the code, not the test. `SectionLink` (`src/components/section-link.tsx`) is a plain `<a>` on the page it links into, so the browser's fragment navigation focuses the target as the contents list's links do, and a `next/link` from any other page; `FocusManager` is unchanged, so a tab change and any other navigation focus as before (`test/section-link.test.ts`).
- **2026-12-07, BMAD session (review pass 1, triage rows 10 and 11). Rows 3 and 8 say where their checks are.** Row 8's log line (`about.dataAgeFailed`) is held by `test/about/about-page-read.test.ts`, as Implementation Notes say; the e2e test holds the 200 answer and the two sentences, since the e2e server's log is not read. Row 3's «only while `reportSaysBothOff`»: the body shows `notApplied` and `wholeBand` while the funnel reads neither signal, and the test requires `reportSaysBothOff` of the committed report, as Story 5.8's `PeerFunnel` does; a changed report fails the test, not the page.
- **2026-12-07, BMAD session (review pass 1, triage rows 2 and 3). Row 5 holds a figure to its cell.** A table row's figure in `MEASUREMENT` names its column, and the test reads the cell under that header; each measurement sentence is also held whole with hand-written values (`test/about/about-page.test.ts` "each measurement sentence has each figure in its own place").
- **2026-12-07, Meinich. Copy after review pass 1 (triage rows 1 and 12–17).** `about.funnel.intro` loses «, og hvert trinn tar bort selskaper som ikke passer». `about.funnel.stage1` says «På fanen Sammenlignbare», replacing decision 1's «På siden». `about.age.filings` and `about.age.filingsOneDay` say «Nøkkeltallene ble lest fra Brønnøysundregistrene …», replacing decision 5's «Registeropplysningene og nøkkeltallene», since only `register.filing.read_at` is read. `about.ai.explanation` says «tallene i den lenker til der Peerless har regnet dem ut»; the year and the rank word are not links. `about.ai.result` begins «Klassifiseringen endret presisjonen med {presisjon} og dekningen med {dekning}.». `peers.funnel.wholeBand` and `front.steps.2.title` stand. The figure and phrase tests' expected lists are unchanged.
- **2026-12-07, Meinich. Copy after review 6230011486 on PR #109.** FR-72 asks the page to say that the model never calculating is enforced by a test, not by instruction. A new key, `about.ai.notInstruction`, «Regelen håndheves av testen, ikke ved å be språkmodellen om å følge den.», stands as its own paragraph right after `about.ai.figureTest`, which stays epics.md's sentence verbatim (`test/about/about-page.test.ts` "the two test sentences stand verbatim"). `about.age.notUpdated` ends «… regnskapsåret og datoen tallene ble hentet», as the analysis page's «hentet {dato}». The figure and phrase tests' expected lists are unchanged, and row 6 holds.

## Review Triage Log

### Before pass 1 (2026-12-07, e2e on `9e7a0b6`; Meinich ran the three projects, the review session read the results)

| # | Finding | Raised by | Verdict | Disposition |
|---|---|---|---|---|
| 1 | The footer's «Kilder og lisens», clicked on `/slik-fungerer-peerless`, leaves `#kilder` unfocused (`e2e/about.spec.ts:61` at 375 and 320 px, «inactive»); on `main` before this story | e2e, chromium; the review session's reading (`next/link` and `FocusManager` on pathname), checked by the BMAD session against the code | medium | Fixed (Meinich: the code, not the test): `SectionLink` in `src/components/section-link.tsx`, `test/section-link.test.ts`. Without it the two tests fail with «inactive» on a build of the reverted footer; with it all four of `e2e/about.spec.ts` pass. Spec Change Log, 2026-12-07 |
| 2 | Removing the phone contents' border left row 9's test passing: Tailwind's preflight gives every element `border-style: solid` at width 0 | BMAD session, while showing row 9's guard | medium | Fixed, `8c2c0e0`: the test also needs `border-top-width: 1px`; without the border it fails with `0px` |

### Pass 1 (2026-12-07, `bmad-code-review` on `d90e2e2..1adc69a` plus `8c2c0e0`; layers: Blind Hunter, Edge Case Hunter, Verification Gap, Acceptance Auditor; triage by the BMAD session)

Fixes in `71acfb0`, `ea7cc40`, `6529580`, `23cea2b`, `4965e7d`, `e58c591` (code and tests) and `a2cd3fb`, `9ba2deb` (docs). Each row names the layer that raised it. Rows 12–17 were left to Meinich, who decided them on 2026-12-07; the copy changes are in one commit after the triage.

| # | Finding | Layer | Verdict | Disposition |
|---|---|---|---|---|
| 1 | `about.ai.result` read «Den ga +2,967 pp høyere presisjon og +1,422 pp høyere dekning»: `formatPercentagePointsFine` writes the plus, the copy said «høyere» too | Blind Hunter, Edge Case Hunter, Acceptance Auditor | medium | Fixed, `71acfb0`: «Endringen ble {presisjon} i presisjon og {dekning} i dekning.» The value keeps its sign, which `standsIn` needs. The wording was the BMAD session's; Meinich, 2026-12-07: «Klassifiseringen endret presisjonen med {presisjon} og dekningen med {dekning}.» The placeholder swap still fails "each measurement sentence has each figure in its own place" (shown) |
| 2 | No test held which figure fills which placeholder: swapping `presisjon` and `dekning` in `about.ai.result`, or `avstemt` and `innleveringer`, passed | Verification Gap | medium | Fixed, `ea7cc40`: `test/about/about-page.test.ts` "each measurement sentence has each figure in its own place", values written by hand; the swap in `about.ai.result` fails it (shown) |
| 3 | `MEASUREMENT` was held to its report line, not its cell: `ocrReconciled` as 32 (Passing) or `ocrMisread` as 0 (phantom) passed | Verification Gap, Blind Hunter | medium | Fixed, `6529580`: each table figure names its column, `backed` reads the cell under that header, and a table row's figure without a column is refused; `ocrReconciled` as 32 fails (shown), with probes |
| 4 | With no `register.dataset` row but filings loaded, the data age said «Ingen data er lastet.» and hid the dates | Edge Case Hunter, Verification Gap | low | Fixed, `23cea2b`: that sentence only when nothing is read, the dataset sentence only with a tag; "shows the read dates it has when no dataset tag is loaded" fails without the fix (shown) |
| 5 | The 1280 px test's wheel check passed whenever `scrollY > 0`, which the loop could leave it | Edge Case Hunter | low | Fixed, `4965e7d`: polls for the page's foot |
| 6 | `test/db/about-data-age.test.ts` read `count(*)::text` through `Number()` | Blind Hunter | low | Fixed, `4965e7d`: `count(*) > 0` |
| 7 | `src/server/about.ts` had its own copy of `datasetTag` | Blind Hunter | low | Fixed, `e58c591`: calls the exported one in `src/server/analysis.ts` |
| 8 | AGENTS.md did not name `SectionLink` or `reportSaysNoMisreadReachedEngine` | Blind Hunter | low | Fixed, `a2cd3fb` (with the column check) |
| 9 | `epic-5-context.md` kept «Målingen pågår» as the fallback that decision 4 replaced | Acceptance Auditor | low | Fixed, `9ba2deb`. The bullet's "describe the interface as 5.8 left it" is not broken: the page names no element 5.8 removed |
| 10 | Row 8 names the e2e test for the log line, which the e2e server's log does not show | Acceptance Auditor | low | Spec Change Log, 2026-12-07: the log line is held by `test/about/about-page-read.test.ts` |
| 11 | Row 3 says «only while `reportSaysBothOff`», but the body gates on the funnel's signals and the report is read by the test | Acceptance Auditor | low | Spec Change Log, 2026-12-07: as Story 5.8's `PeerFunnel`; the test fails if the report changes |
| 12 | `about.funnel.intro` says «fem trinn, og hvert trinn tar bort selskaper», which v1's stages 4 and 5 do not | Acceptance Auditor | low | Fixed (Meinich, 2026-12-07): «Peerless velger sammenlignbare selskaper i fem trinn.», the rest as before |
| 13 | `peers.funnel.wholeBand`, verbatim by decision 1, says «peer-gruppen», against the rule «sammenlignbare selskaper» in running text | Acceptance Auditor | low | Kept (Meinich, 2026-12-07): decision 1 requires the tab's sentence verbatim, and a change there is not this story's |
| 14 | `about.age.filings` says «Registeropplysningene og nøkkeltallene» but reads only `register.filing.read_at`; the search fields carry `search_fields_read_at` | Blind Hunter | low | Fixed (Meinich, 2026-12-07): `about.age.filings` and `filingsOneDay` say «Nøkkeltallene ble lest …», since only `register.filing.read_at` is read |
| 15 | `about.ai.explanation` says «hvert tall i den lenker», but a year and a rank word are not links (`slotLink`) | Blind Hunter | low | Fixed (Meinich, 2026-12-07): «tallene i den lenker til der Peerless har regnet dem ut» |
| 16 | `front.steps.2.title` «Se hvem du sammenlignes med og hvorfor» still promises a why | Acceptance Auditor | low | Kept (Meinich, 2026-12-07): the body now says what the group is chosen from |
| 17 | `about.funnel.stage1` says «På siden Sammenlignbare», `about.ai.*` says «fanen Oversikt» | Blind Hunter | low | Fixed (Meinich, 2026-12-07): «På fanen Sammenlignbare» |
| 18 | One failed read (`Promise.all`) shows `about.age.failed` in both places and logs one event | Edge Case Hunter, Blind Hunter | false | Row 8 asks for both places to say so; Implementation Notes, "One failure for both reads" |
| 19 | An empty `register.covered_industry` would render «bare .» | Edge Case Hunter | low, rejected | Not reachable on a seeded database (one covered industry); the fix adds a branch |
| 20 | `test/db/about-data-age.test.ts` asserts the literal `'demo'` | Edge Case Hunter | false | `pnpm test:db` runs on the loaded demo seed (AGENTS.md), and the literal states that; the read is compared with the owner's SQL |
| 21 | The OCR sentence's runtime parity with `reportSaysBothOff` | Edge Case Hunter | false | Both hold the report in a test only; the whole-band sentence's runtime gate is the funnel's signals, not the report |
| 22 | A null `documents` range with a dataset loaded is dropped without a word | Blind Hunter | low, rejected | A null range means no rows of that kind, not a failed read, which says so |
| 23 | The VAT limitation names a document a visitor cannot open | Blind Hunter | false | Meinich's decision of 2026-12-07 (answer 5) removed the path |
| 24 | «De feilleste tallene sto i kolonner som ikke stemte» rests on nothing a test reads | Blind Hunter | false | The headline counts misreads in reconciled columns; with 2 misreads on the page (held to the report) and 0 there, they stood in columns that did not reconcile |
| 25 | `e2e/db-down.spec.ts` counts 6 sections, `e2e/analysis-states.spec.ts` writes «Kilder og lisens» as a literal | Blind Hunter | low, rejected | Both are oracles written in the test: a seventh section should fail them, and the literal is the accepted copy |
| 26 | «Innhold» is an h2 beside the six sections | Blind Hunter | low, rejected | The contents are a landmark with its own heading; the tests read `main section h2` |
| 27 | The spec is `in-progress`, its tasks unchecked, no session file or AI-log entry | Blind Hunter, Acceptance Auditor | false | Written in this pass: the status commit sets the spec to `in-review` and the story to `review` |
| 28 | The PR's «Planning documents:» line and screenshots | Acceptance Auditor | false | For the PR; screenshots at 1280, 375 and 320 px are in `.local/screenshots/story-5.6/` |

### Pass 2 (2026-12-07, the review session's GitHub review 6230011486 on PR #109, at `c478955`, 10 line comments; triage by the BMAD session)

Fixes in `1270026` (docs) and `cb00caa` (copy, by Meinich's decision). Each row names who raised it.

| # | Finding | Raised by | Verdict | Disposition |
|---|---|---|---|---|
| 1 | `docs/ai-log.md:1390` quoted «Endringen ble +2,967 pp i presisjon …», which Meinich's wording replaced in `8b44fb5` | review session | low | Fixed, `1270026`: the entry quotes the sentence the page holds and says it came from Meinich after pass 1; the test it names holds it. The entry was edited in place, against `ai-log.md`'s rule that entries are never edited, because it belongs to this PR and is not merged (Meinich, 2026-12-07) |
| 2 | The session file named the PR but not its CI run | review session | low | Fixed, `1270026`: run 47919625632 on `c478955`, green, 19 min; 47919591144 on `4fa7ef6` cancelled by the next push |
| 3 | FR-72's «not by instruction» is not on the page (`nb.json:324`) | review session | low | Fixed by Meinich's decision, `cb00caa`: `about.ai.notInstruction` as its own paragraph after `about.ai.figureTest`, which stays verbatim; Spec Change Log |
| 4 | `about.age.notUpdated` says «lest», the analysis page «hentet» (`nb.json:357`) | review session | low | Fixed by Meinich's decision, `cb00caa`: «… datoen tallene ble hentet» |
| 5 | `src/server/about.ts:37`: can the dataset subquery return more than one row? | review session | false | Checked by the review session: `register.dataset` holds at most one row (`id … CHECK (id = 1)`); no change |
| 6 | `src/app/slik-fungerer-peerless/page.tsx:25`: one `try` over both reads | review session | false | Checked: as Implementation Notes and row 8 say; the log line is held by `test/about/about-page-read.test.ts`; no change |
| 7 | `src/components/section-link.tsx:32`: does the fix change focus elsewhere? | review session | false | Checked: `FocusManager` unchanged; chromium 232 on `f1c80b9` covers the tab-change and navigation focus tests; no change |
| 8 | `src/analysis/measurement.ts:92`: 17 and 20 in one cell | review session | false | Checked against `ocr-sm2.md` lines 88–92; the probes refuse 32 and 0; the whole-sentence test holds their order; no change |
| 9 | The PRD's FR-72 «until then … pending» | review session | false | Checked: both reports exist, so the requirement is in its first state; no change |
| 10 | `deferred-work.md:590`: the db-down figures and the owner | review session | false | Checked against the terminal; Meinich accepted 5.7; no change |
| 11 | Chromium for pass 2 was about to run on the database as step 7 leaves it (local document rows, `sample` rows), not as `pnpm seed` leaves it | BMAD session | medium | Meinich's terminal ran `dump:explanations` (nothing written) and `pnpm seed` before chromium; step 7 was run again after it |

### Found, not fixed

- `e2e/db-down.spec.ts:40`, the analysis paths, run close to the 30 000 ms test limit (one timeout on `.next` from `1adc69a`, 28,2 s on a rerun; 18,0–19,5 s in CI for PR #107). It timed out again on `.next` from `9ba2deb` (30,1 s) and passed on `f1c80b9`. Unchanged by this story. `deferred-work.md`, owner Story 5.7, accepted by Meinich on 2026-12-07 (`5df5569`).

## Verification

**Commands** (AGENTS.md "Full verification", in order):
1. `pnpm check:pins`, `check:env`, `lint`, `typecheck`.
2. `pnpm test --maxWorkers=2`.
3. `pnpm dump:explanations` (rows exist), `pnpm seed` ×2, `seed:export`; `git status seed/` is clean.
4. `pnpm test:db`, `test:ingest`.
5. `pnpm build`, `check:routes`.
6. `pnpm test:e2e --project=chromium`, `--project=db-down`, `--project=synthetic --no-deps`.
7. `restore:explanations`, `explain --plan --all`, `restore:documents`.

**Results** (2026-12-07):
- Steps 1–2 on the review fixes (`9ba2deb`), again on the copy after Meinich's decisions (`f1c80b9`), and on pass 2 (`cb00caa`): pins, env, lint, typecheck; 2 882 unit tests. `pnpm build` and `check:routes` pass.
- Step 3: the table equalled dump `20261204T081007Z` (4 611 rows), so `dump:explanations` wrote nothing. Seed ×2 loaded 4 541 explained and 32 failed, withholding 0; `seed:export` left `seed/` unchanged.
- Step 4 on `1adc69a`: 287 and 392 passed. The rerun on the review fixes in the session was stopped by Claude Code on low system memory. Meinich's run on the seeded database at `9ba2deb`: `test:db` 287 passed (28 files), `test:ingest` 392 passed. The later copy commit changes no database code.
- Step 6 (Meinich's terminal, the review session read the results), one project at a time, one worker, `synthetic` last:
  - `.next` from `1adc69a`: chromium 232, synthetic 44; db-down 6 and 1 timeout of `e2e/db-down.spec.ts:40`, 7 on a rerun alone (the test 28,2 s).
  - `.next` from `9ba2deb`: chromium 232, synthetic 44; db-down 6 and the same timeout, after 30,1 s.
  - `.next` from `f1c80b9`: chromium 232 (10,4 min), db-down 7 (1,3 min), synthetic 44 (2,0 min). `db-down.spec.ts:40` passed this time.
  - The timeout came on `1adc69a` and `9ba2deb`, not on `f1c80b9`; the test is unchanged by this story (Review Triage Log, «Found, not fixed»; `deferred-work.md`, owner Story 5.7, accepted by Meinich on 2026-12-07).
  - `.next` from `cb00caa` (pass 2), after `dump:explanations` (nothing written) and `pnpm seed`: chromium 232 passed (7,9 min). Meinich's psql then read 4 541 explained and 32 failed, 1 595 documents and no SYNTETISK company; `seed/` was clean.
  - After the runs on `f1c80b9` (Meinich's psql): `register.explanation` 4 541 explained and 32 failed, no sample; `register.document` 1 595 rows; no SYNTETISK company; 331 `document_figure_orgnrs`.
- Step 7, run three times with the same counts: before the step-4 rerun, after the e2e on `f1c80b9`, and after the chromium run on `cb00caa`:
  - `restore:explanations` from `20261204T081007Z`: 38 inserted, 4 573 skipped as identical. md5 per (sample, status), each equal to the manifest:
    - full run explained: 4 541, `2ddd72258efdfa775f0bdcbedb449843`;
    - full run failed: 32, `1f3b9f3849e8862127e4a2d43324b6da`;
    - sample explained: 36, `72d15b4e328fa8150ffdb1db05a71c15`;
    - sample failed: 2, `b8607a20a51ba4aa28f4b0bcbbac66fd`;
    - total: 4 611, `484f81d48a723038bc96850d3cfd3ada`.
  - `explain --plan --all`: would send 0; unchanged 4 541; failed unchanged 32; none withheld by the checks; no stale rows; 0 document companies outside the manifest.
  - `restore:documents`: documents 2 785, columns 5 556, fingerprints 2 537, classification rows 10 371.
- The guard demonstrations (each in its own build, only its test run):
  - Row 2 (e2e): `SOURCES_ID` changed; "the footer and the popover links land on their sections" fails on the URL.
  - Row 8: `try/catch` removed; the db-down server's readiness URL is this page, so the server was started by hand under a temporary config. The test fails on `expect(response.status()).toBe(200)`, received 500.
  - Row 9: the phone border removed; fails `border-top-width` with `0px` (after `8c2c0e0`; before it, the test passed, triage before pass 1, row 2).
  - Row 10: `md:sticky` removed; fails with `static`.
  - The footer fix: with the old footer, `e2e/about.spec.ts:37` fails at 375 and 320 px with «inactive».
  - Rows 1–8 and 11–12 (unit parts) were shown in the first session.
- Screenshots at 1280, 375 and 320 px: `.local/screenshots/story-5.6/`, for the PR.
