---
title: 'Story 5.8: The first visit — examples, questions and the peer list'
type: 'feature'
created: '2026-12-04'
status: 'in-review'
baseline_commit: '23de45e76ae1eebd0a679c733f3e143f399e8098'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-5-context.md'
  - '{project-root}/_bmad-output/planning-artifacts/ux-designs/ux-Peerless-2026-10-04/EXPERIENCE.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** A first-time visitor (issue #105, a fresh clone of `b1c3f9c` read on 2026-12-03, rechecked on `main` at `9431279` on 2026-12-04) sees nothing until they search. The tab headings repeat the tab names, and one tab is labelled in English («Peers»). Peer names cannot be clicked. Demo B's Peers tab lists all 296 peers (12 904 px tall at 1280 px), and nothing says the group is the whole size band because stages 4 and 5 were measured and switched off. The best chart, «Hva forklarer marginavviket?», starts closed. On Oversikt the edge labels read as axis values, «og 1 til» names nothing, and the hero card is 693 px tall around 346 px of content.

**Approach:** Copy and layout only. No engine, query, migration or seed change. Demo links on the front page; each tab's question as its `h2`; «Sammenlignbare» as the label, with the URL segment `peers` kept; peer names linked through `serialize` with no prefetch; 20 rows, then «Vis alle {n}» on the desktop; one sentence on the whole band, held to the committed layer report; the waterfall open by default; the three Oversikt points (cut first). Demo A's quartiles are checked by hand (Design Notes).

## Decisions (epics.md Story 5.8 and the checkpoint before this spec, Meinich 2026-12-04)

1. The tab is labelled «Sammenlignbare». The URL segment and the `fane` value stay `peers`.
2. The waterfall is open by default on Nøkkeltall og gap, on desktop and phone. Oversikt gets no waterfall.
3. Built after 5.5b and before 5.6, in one PR. The Oversikt points (the 7th AC) are cut first if time runs short.
4. Demo C becomes `DEMO_COMPANY_C` in `src/demo-companies.ts`, apart from `DEMO_COMPANIES`, so the search's two states keep linking A and B only. `test/db/demo-companies.test.ts` holds it equal to `[demo_company_c]` in `ingest/config.toml` and to the loaded seed. Step 1 and `scripts/document-set.ts` keep reading `config.toml`.
5. The peer list's order is unchanged: revenue descending, orgnr ascending (`src/engine/peers.ts:420`). The first 20 are the largest by revenue, never a ranking on a benchmarked measure (PRD §5, FR-13).
6. Peer links never prefetch, like the tab links (AD-10: each prefetch is a database read and spends the analysis budget in `src/proxy.ts`).
7. **The `h2` questions** (checkpoint 1, Meinich 2026-12-04): Oversikt «Hvor står {selskap}?», Sammenlignbare «Hvem sammenlignes {selskap} med, og hvorfor?», Nøkkeltall og gap «Hvor er gapene?», Verdi «Hva er det verdt å lukke gapet?» (Verdi values a share of the gap at a multiple; «gapet verdt i kroner» is the hero's amount). `{selskap}` is `displayName`, as in the page title.
8. **Point 7 copy** (checkpoint 1): the edge labels «‹ {k} utenfor» and «{k} utenfor ›», on their own line below the tick labels (the beeswarm's bottom margin grows by one line; on the tick line they would collide with the outer ticks in the 320-unit phone viewBox); the legend line «Prikkene ved kantene ligger utenfor skalaen.» stays. «Mangler grunnlag»: «Også uten grunnlag: {figurer}» (every other figure without a basis, in the table's order, through `joinList`), and the link «Se alle i Nøkkeltall og gap» to that tab.
9. **The front page examples** (checkpoint 1): the heading «Prøv et eksempel», then A, B, C in that order, each name as `src/demo-companies.ts` writes it, linked, with one line:
   - A, to its Nøkkeltall og gap: «Et konsulentselskap nær medianen: se hva som forklarer avviket i driftsmargin.» («konsulentselskap» and «nær medianen» rest on `src/demo-companies.ts`: "A … a typical IT consultancy … its 2025 driftsmargin is close to its band-0 group's median", Story 5.4, decision 1.)
   - B, to Oversikt: «Et selskap med underskudd: se gapet i kroner og hva det kan være verdt.» (`src/demo-companies.ts`: "B … a loss-making software product company".)
   - C, to its own page: «Et selskap i en bransje Peerless ikke dekker ennå: tre nøkkeltall, uten sammenligning.»
   No industry is named in a literal (AGENTS.md).
10. **The prefetch guard must be shown to fail** (checkpoint 1, review session): the implementation report shows the output of `e2e/peers.spec.ts` "peer links prefetch nothing" with `prefetch={false}` removed from the peer link, and the test fails there. If it does not fail reliably with a fixed wait, the guard is strengthened (for example waiting for the prefetch request itself with a bound) before the work goes on.
11. The spec is kept whole (about 3 000 tokens, over the 1 600 guideline; Meinich, checkpoint 1).

## Boundaries & Constraints

**Always:** every href to an analysis comes from `serialize` (`/analyse/` in no other `src/` file). Copy lives in `nb.json`. Every number goes through `format.ts`. The body never scrolls horizontally at 375 and 320 px. AGENTS.md, EXPERIENCE.md and epics.md's UX-DR lines are updated in the same PR. E2e runs with one worker, one project at a time, `synthetic` last; an existing test is adapted (for example opening «Vis alle» to reach row 21+), never split or skipped. Commits come in logical steps, with the review fixes in their own commit.

**Never:** a model call. Rows changed other than through `pnpm seed`, `restore:documents`, `restore:explanations` or `explain`'s own writes (`pnpm dump:explanations` before any `pnpm seed` while `register.explanation` has rows). Several named companies side by side, a sort on a computed figure, or "find companies like this" (PRD §5). Any orgnr or text of a labelled-set company in an output. Industry charts on the front page (FR-61, stage 3). Five years of figures (FR-28, stage 2). Showing a model classification in the peer list (Story 5.2's measurement).

## I/O & Edge-Case Matrix

Each row names the test that fails when its code is removed. The implementation report shows the guard removed and that test's output.

| # | Scenario | Expected | Fails if removed |
|---|---|---|---|
| 1 | `/` | Links to A, B and C under the search, each with its line, hrefs from `serialize`; no horizontal scroll at 375/320 | `e2e/search.spec.ts` "the front page links demo A, B and C with what each shows" |
| 2 | C's constant | Equal to `[demo_company_c]` and stored under that name with an uncovered primary code | `test/db/demo-companies.test.ts` "demo company C matches ingest/config.toml and the seed" |
| 3 | Any tab | `h2` = the tab's question with `displayName`; focus on it after a tab change | `e2e/analysis-states.spec.ts` "each panel's heading is the question its tab answers" |
| 4 | 375 px, any tab | Tab bar and body: `scrollWidth ≤ clientWidth` | `e2e/shell.spec.ts` "the tab bar with Sammenlignbare does not scroll at 375 px" |
| 5 | Peers, desktop and phone | Each name links to `serialize({orgnr: peer})`, the excluded included | `e2e/peers.spec.ts` "each peer's name opens its own analysis" |
| 6 | Peers loaded, list scrolled, first link hovered, 1 s | No request to any `/analyse/{peer}` | `e2e/peers.spec.ts` "peer links prefetch nothing" |
| 7 | 296 peers, desktop | 20 rows + «Vis alle 296»; pressing it shows all in order and focuses row 21's link | `e2e/peers.spec.ts` "the table shows 20 rows, then all in order" |
| 8 | `ekskl` = peer #50 | Its row is shown among the first, «Ta med igjen» reachable | `e2e/peer-adjust.spec.ts` "an excluded peer past row 20 stays shown" |
| 9 | `V1_FUNNEL` both off | Sentence `peers.funnel.wholeBand` under the funnel | `e2e/peers.spec.ts` "the funnel says the group is the whole band" |
| 10 | The report | `reportSaysBothOff` requires the exact lines `**Verdict: stage 5 is not kept.**` and `2. **Stage 4 off, by Meinich's decision.**` of `analysis/output/layer-measurement-62100.md`, and `V1_FUNNEL` with both signals false | `test/analysis/whole-band-report.test.ts` (committed report passes; a text without either line, and a funnel with a signal on, fail) |
| 11 | Nøkkeltall og gap | Waterfall fold-out `aria-expanded="true"` on load (desktop and phone); the other two `false` | `e2e/key-figures.spec.ts` "the waterfall is open on load, the other fold-outs closed" |
| 12 | Oversikt, B | Edge labels per decision 8; «Mangler grunnlag» per decision 8; hero card height = its content | `e2e/oversikt.spec.ts` "edge labels say what they count", "Mangler grunnlag names the others", "the hero card is as tall as its content" |
| 13 | `peers` in a URL | Opens Sammenlignbare; title "{Selskap} – Sammenlignbare – Peerless" | `test/analysis/view.test.ts` (row 109 updated) |

</frozen-after-approval>

## Code Map

- `src/demo-companies.ts` -- add `DEMO_COMPANY_C`; `DEMO_COMPANIES` (A, B) unchanged, used by `search-field.tsx:488` and `not-found-body.tsx:56`.
- `src/components/front-page-body.tsx` -- the example block under the search. It also renders on the invalid-orgnr page, so the block shows there too. No hooks; `serialize` imports only from `src/engine`.
- `src/url/analysis-state.ts` -- `serialize`; reuse it, write no new path builder.
- `src/components/analysis/analysis-page.tsx:312` -- the `h2` shows `t(\`tabs.${fane}\`)`; switch it to a new `analysis.question.{fane}` key. Keep `PANEL_HEADING_ID` and `tabIndex`.
- `src/analysis/view.ts:246` -- the title uses the tab label (follows the rename).
- `src/messages/nb.json` -- `tabs.peers` → «Sammenlignbare»; new keys for the questions, the examples, `peers.funnel.wholeBand` and point 7; `oversikt.missing.more` changes.
- `src/analysis/peer-rows.ts` -- `PeerDisplayRow` gains `href` (from `serialize`, built on the server; the orgnr is already on the page as `data-peer-action`, AD-4 as amended 2026-11-13).
- `src/components/analysis/peer-card.tsx:29` `PeerName` -- the name as `<Link href prefetch={false}>`; the excluded tag unchanged.
- `src/components/analysis/peer-list.tsx` -- the desktop table renders every row (as today); rows past the shown set (the first 20 plus every excluded row) carry `data-rest` and are hidden until a new client wrapper beside `show-all-toggle.tsx` opens it, with the open state in the provider's `showAllBand` (shared with the phone toggle). The order is untouched, and payload and HTML stay as today.
- `src/components/analysis/peer-funnel.tsx:121` -- the sentence goes beside `peers.funnel.notApplied`, under the same condition.
- `src/components/analysis/fold-out.tsx` -- `defaultOpen` prop; `key-figure-table.tsx:346` passes it for `which === 'waterfall'` (both `DesktopFoldOut` and `PhoneFoldOuts`).
- `src/analysis/beeswarm.ts:360-362`, `beeswarm-chart.tsx:189-193` -- edge labels; the bottom margin (`BELOW`) grows by one line (decision 8).
- `src/analysis/oversikt-cards.ts:152-165`, `oversikt.tsx:262` -- «Mangler grunnlag».
- `src/components/analysis/oversikt.tsx:240` -- hero card `md:self-start` (or equivalent).
- `src/components/analysis/tab-links.tsx`, `analysis-link.tsx:48` -- the no-prefetch precedent.
- Tests that name «Peers» through `nb['tabs.peers']` follow the key. `e2e/analysis-states.spec.ts:73,82` expect the `h2` to be the tab label, and change to the question. `test/analysis/view.test.ts:109`.
- AGENTS.md -- the demo-company sentence (C's constant), «the tab links do not prefetch» → «the tab links and the peer links», the funnel sentence.
- EXPERIENCE.md rows 46/48/58/186/194/199/293 (done on main), plus point 7 copy. epics.md UX-DR19 wording (Design Notes).
- Deferred work: no entry names 5.8, #105 or the first visit. Two are near and stay where they are. #7 (rate limit per `X-Forwarded-For`) is the AD-10 deployment gate's, stage 2, and the no-prefetch rule keeps this story from adding to it. Q26's unrendered stage-4/5 copy (`peers.funnel.stage4` …) is owned by PRD question 26, and the new sentence does not touch it.

## Tasks & Acceptance

**Execution:**
- [ ] `src/demo-companies.ts`, `test/db/demo-companies.test.ts` -- C's constant and its test (row 2).
- [ ] `src/messages/nb.json`, `src/components/front-page-body.tsx` -- examples (row 1).
- [ ] `nb.json`, `analysis-page.tsx`, `view.ts` -- rename and questions; adapt the tests that read `tabs.peers` (rows 3, 4, 13).
- [ ] `peer-rows.ts`, `peer-card.tsx`, `peer-list.tsx`, new client wrapper -- links, no prefetch, 20 + «Vis alle» (rows 5–8).
- [ ] `peer-funnel.tsx`, `nb.json`, `test/analysis/whole-band-report.test.ts` -- the sentence and its report test (rows 9, 10).
- [ ] `fold-out.tsx`, `key-figure-table.tsx` -- waterfall open (row 11).
- [ ] `beeswarm.ts`, `beeswarm-chart.tsx`, `oversikt-cards.ts`, `oversikt.tsx` -- point 7 (row 12; cut first).
- [ ] AGENTS.md, EXPERIENCE.md, epics.md UX-DR19 -- documents follow; PR line «Planning documents:».

**Acceptance Criteria:**
- Given epics.md Story 5.8's eight criteria, when the PR is reviewed, then each holds as the matrix row that implements it shows, and the PR records demo B's Peers height at 1280 px before (12 904 px) and after, and Design Notes' quartile check.

## Design Notes

**UX-DR19 wording (review session, point 3):** "…all three open to everyone in v1, with no account wall (FR-26); each closed by default except «Hva forklarer marginavviket?», which opens by default (Story 5.8)." The same split for EXPERIENCE.md's Fold-out row ("All open to everyone in v1").

**Point 8: demo A's driftsmargin quartiles by hand** (2026-12-04, the local seeded database read as `reader`, read-only). The group is the 434 orgnrs of the built page's Peers tab (`data-peer-action`), matching «434 sammenlignbare brukt · 0 utelatt». Each value is `driftsresultat_ore / sum_driftsinntekter_ore` of the 2025 SELSKAP filing (2025-01-01–2025-12-31), all 434 defined, sorted ascending, Decimal at 40 digits. `PERCENTILE.INC` (docs/key-figures.md): h = (n − 1) × p, k = ⌊h⌋ + 1, f = h − ⌊h⌋, Q = x_k + f × (x_{k+1} − x_k).
- Q1: h = 433 × 0,25 = 108,25 → k = 109, f = 0,25; x₁₀₉ = −0,134887…, x₁₁₀ = −0,127580…; Q1 = −0,134887 + 0,25 × 0,007308 = **−0,133060** → −13,3 %.
- Median: h = 216,5 → x₂₁₇ = 0,030268…, x₂₁₈ = 0,031325…; M = **0,030797** → 3,1 %.
- Q3: h = 324,75 → x₃₂₅ = 0,132763…, x₃₂₆ = 0,133334…; Q3 = 0,132763 + 0,75 × 0,000571 = **0,133191** → 13,3 %.
- Own 3,4 %; 222 of 434 worse, 0 equal → 51,2 % → «bedre enn 51 %».

The page's «midtre halvdel −13,3 til 13,3 %», median 3,1 % and «bedre enn 51 %» are right. The symmetry is a coincidence (13,306 % against 13,319 %), so this is no defect and no test follows.

## Verification

**Commands** (AGENTS.md "Full verification", in order): `pnpm check:pins`, `check:env`, `lint`, `typecheck`; `pnpm test --maxWorkers=2`; `pnpm dump:explanations` (rows exist), `pnpm seed` ×2, `seed:export`, `git status seed/` clean; `pnpm test:db`, `test:ingest`; `pnpm build`, `check:routes`; `pnpm test:e2e --project=chromium`, `--project=db-down`, `--project=synthetic --no-deps`; then step 7 (`restore:explanations`, `explain --plan --all`, `restore:documents`).

## Implementation Notes

Written by the implementation subagent, 2026-12-04; for the review to check.

- **Copy not quoted in the spec.** `peers.funnel.wholeBand` reads «Derfor består peer-gruppen av alle aksjeselskaper i samme bransje og samme størrelsesintervall som fører sammenlignbart regnskap.» (no figure; `test/analysis/whole-band-report.test.ts` "holds no figure"). «Se alle i Nøkkeltall og gap» is `oversikt.missing.seeAll` "Se alle i {fane}" filled with `tabs.nokkeltall`, so the tab's name is written once.
- **`reportSaysBothOff` lives in the test file** (`test/analysis/whole-band-report.test.ts`): nothing in the request path reads the report. The test renders `PeerFunnel` with `V1_FUNNEL` (sentence shown) and with each signal on (not shown) and checks the committed report's two exact lines.
- **The front page's demo links do not prefetch either** (`prefetch={false}`), for the same reason as decision 6: each would be a database read against the visitor's analysis budget on every front-page view.
- **Restoring a peer past row 20 opens «Vis alle» first** (`openOnRestore` on `PeerAction`, `src/components/analysis/peer-action.tsx`). Without it the restored row would be hidden on the next render and focus would leave the pressed button, against EXPERIENCE's "focus stays on the same button". `e2e/peer-adjust.spec.ts` "an excluded peer past row 20 stays shown" restores the peer and checks the focus.
- **The strike-through is on the link itself.** `line-through` on a parent does not reach an `inline-flex` child, so an excluded peer's link carries the class (`test/analysis/peer-list.test.ts` "draws an excluded row struck through …" updated).
- **The desktop rows are hidden by one CSS rule**, `[data-rest-hidden] tr[data-rest] { display: none }` in `globals.css`, set by the client wrapper `TableShowAll`; the server's HTML and the RSC payload hold every row as before.
- **The beeswarm's label baselines are in the layout** (`axis.tickLabelY`, `axis.edgeLabelY`), so the client chart imports no value from `src/analysis/beeswarm.ts`; `BELOW` grows from 24 to 36.
- **The false-refusal guards list three new copy hits** (`test/explanation/figure-test.test.ts`: `front.examples.c` «tre»; `test/explanation/phrase-test.test.ts`: `front.examples.a` «nær medianen», `peers.funnel.wholeBand` «derfor»). Both lists are hand-written for page copy; no check changed.
- **Demo B's Sammenlignbare tab at 1280 px** is 1 663 px tall after this story, against 12 904 px before (measured by the main session with the same method: Playwright, viewport 1280×900, `document.documentElement.scrollHeight` after load and 1,5 s, 20 visible rows).
- **Decision 10's evidence:** with `prefetch={false}` removed from the peer link, `e2e/peers.spec.ts` "peer links prefetch nothing" failed 3 of 3 runs, each on a request to `/analyse/916530889?_rsc=…`.
- **The shared «Vis alle» state** (desktop table and phone cards): the payload per tab and the initial HTML are unchanged (the phone's rest rows were already sent as strings). After «Vis alle» is opened, the DOM grows on the client by the hidden phone cards only (`display: none`, not in the accessibility tree, not prefetched). Nothing measured changes, so it stays.
- **Without JavaScript** (review pass 1, P1 not applied): the analysis panel is streamed inside a Suspense boundary, and on demo B's Peers page the table sits in the segment `<div hidden id="S:2">`, which only the inline script reveals; without JavaScript the page shows the loading skeleton, before this story as after it. A `<noscript>` style for the hidden rows would therefore change nothing a visitor sees, and its test could not pass.
- **Row 4's test also checks 320 px.** At 375 px the four labels fit on one line, so with the tab bar's wrapping removed (`flex-nowrap` and `whitespace-nowrap`) the test still passed; at 320 px it fails.


## Spec Change Log

**2026-12-04, BMAD session at review pass 1, under Meinich's rule of 2026-12-04 that each addition beyond the spec becomes a decision with a test or is removed:**

- (a) Restoring a peer past row 20 opens «Vis alle» first (`openOnRestore`), so its row and the focus on its button stay. Test: `e2e/peer-adjust.spec.ts` "an excluded peer past row 20 stays shown".
- (b) The front page's demo links do not prefetch (AD-10). Test: `e2e/search.spec.ts` "the front page's demo links prefetch nothing".
- (c) The line-through sits on the name link itself, a consequence of the link (a parent's line-through does not reach an inline-flex child). Test: `test/analysis/peer-list.test.ts` "draws an excluded row struck through, tagged «Ekskludert», with «Ta med igjen {Navn}»".
- (d) The search e2e tests are scoped to the search form, a test adaptation now that A and B are linked twice on the front page; it also checks that C is not among the search's links (`e2e/search.spec.ts` "a valid orgnr not in the database shows the not-in-database copy and the demo links").
- (e) `peers.funnel.wholeBand` reads, as built, «Derfor består peer-gruppen av alle aksjeselskaper i samme bransje og samme størrelsesintervall som fører sammenlignbart regnskap.» Test: `test/analysis/whole-band-report.test.ts`.
- (f) Peer name links go straight to the peer's Oversikt, `serialize` of its default state with `fane: 'oversikt'`, not to the bare path, which redirects: two requests against the analysis budget per click (AD-10). Tests: `test/analysis/peer-rows.test.ts` "a row has only the shown fields", `e2e/peers.spec.ts` "each peer's name opens its own analysis". Demo C's front-page link keeps the bare path, an uncovered company's canonical page.
- (g) Without JavaScript every desktop row shows: **not adopted.** The review proposed a `<noscript>` style; the panel is streamed and stays hidden without JavaScript (Implementation Notes), so there is no state in which it would apply. Left to the review session and Meinich.

## Review Triage Log

### Pass 1 (2026-12-04, `bmad-code-review` on `0395f39..c4ed05b`; layers: Blind Hunter, Edge Case Hunter, Verification Gap, Acceptance Auditor; triage by the BMAD session)

Fixes in `fa2b8d5` (code and tests) and `78b0c93` (docs). Each row names the layer that raised it.

| # | Finding | Layer | Verdict | Disposition |
|---|---|---|---|---|
| 1 | `nb.json` written with CRLF in `b1e2422` (420 CR, 0 in `1586497`), every line shown as changed | BMAD session's own reading of the diff | low | Fixed, `c4ed05b` (before the review layers ran) |
| 2 | Desktop rows past 20 unreachable without JavaScript | Edge Case Hunter, Blind Hunter, Verification Gap, Acceptance Auditor | false | The analysis panel is a streamed Suspense segment (`<div hidden id="S:2">`, `main` stays `aria-busy`) that only the inline script reveals, so without JavaScript no row was ever shown, before this story as after it (implementation agent, curl of the built `/analyse/912159329/peers`). Change Log (g) |
| 3 | The front page's demo links' `prefetch={false}` fails no test | Verification Gap, Acceptance Auditor | medium | Fixed: `e2e/search.spec.ts` "the front page's demo links prefetch nothing" |
| 4 | The desktop table's open state untested across an exclusion and a band change | Verification Gap | medium | Fixed: `e2e/peer-adjust.spec.ts` "\"Vis alle\" at 1280 px stays open across an exclusion and closes when the band changes" |
| 5 | Peer links go to the bare path, which redirects a covered company to Oversikt: two analysis-budget requests per click (AD-10) | Blind Hunter | medium | Fixed: `href` is `/analyse/{orgnr}/oversikt`; `test/analysis/peer-rows.test.ts`, `e2e/peers.spec.ts`. Demo C keeps the bare path, its canonical page |
| 6 | Peer name links 24 px tall on the phone, below the 44 px target (UX-DR4) | Blind Hunter | medium | Fixed: `min-h-11 md:min-h-6`; `e2e/peers.spec.ts` "each peer's name opens its own analysis" checks at least 44 px |
| 7 | The front page lines state facts no test holds | Blind Hunter | low | Fixed for B: `test/db/demo-companies.test.ts` "demo B has a negative 2025 driftsresultat"; A's «nær medianen» rests on the hand check in Design Notes |
| 8 | The edge-label test hard-codes the edge columns' x | Blind Hunter | low | Fixed: reads `DESKTOP`/`PHONE` from `src/analysis/beeswarm.ts` |
| 9 | `DESKTOP_ROWS` lives in `phone-cards.ts` | Blind Hunter | low | Fixed: renamed `list-limits.ts` |
| 10 | Additions beyond the spec not recorded (restore opens «Vis alle», no prefetch on the front page, line-through on the link, search tests scoped) | Acceptance Auditor | medium | Each kept as a decision with its test: Spec Change Log (a)–(d); EXPERIENCE.md and AGENTS.md follow |
| 11 | Demo B's height after, and decision 10's evidence, not recorded | Blind Hunter, Acceptance Auditor | medium | Fixed: Implementation Notes (1 663 px after, 12 904 px before; the prefetch test failed 3 of 3 runs with its guard removed) |
| 12 | `peers.funnel.wholeBand`'s wording not in the spec | Blind Hunter | low | Recorded: Change Log (e) |
| 13 | Shared «Vis alle» state renders the hidden phone cards when the desktop table opens | Acceptance Auditor (asked by Meinich) | false | Payload per tab and initial HTML unchanged (the phone rows were already sent as strings); only the client DOM grows after «Vis alle» is pressed, `display:none`, out of the accessibility tree, nothing prefetched. Nothing measured changes, so no change (Implementation Notes) |
| 14 | The search field's own demo links to A and B prefetch and go through the bare-path redirect | Acceptance Auditor | medium, pre-existing (Story 1.6b) | Deferred: `deferred-work.md`, "code review of spec-5-8" |
| 15 | `openOnRestore` opens «Vis alle» even if the restore then fails, and does nothing without a provider | Blind Hunter, Edge Case Hunter | low | Rejected: a restore always changes the URL (the provider refuses only an exclude at the cap), a failed request leaves only more rows shown, and every page has the provider; the no-provider path is component tests |
| 16 | A band reached by Back/Forward reopens «Vis alle» if it was opened at that band | Edge Case Hunter | low | Rejected: the same per-band rule the phone toggle has had since Story 2.8, and the visitor opened it at that band |
| 17 | `BELOW` is 36 even with no edge labels | Edge Case Hunter | low | Rejected: the axis runs P5–P95, so a group with a comparison almost always has dots past both ends; a conditional geometry is more than the blank line is worth |
| 18 | «Derfor består peer-gruppen av alle …» beside "{n} ekskludert av deg" | Blind Hunter | low | Rejected: the sentence says how the group is chosen (PRD glossary, "Peer group": the funnel's group, which the user then adjusts); the exclusion line below it says what the user took out |
| 19 | The hero test may pass without `md:self-start` | Blind Hunter | false | It failed with the guard removed: hero gap 333 px against at most 1 (implementation report, `buildA.txt`) |
| 20 | «Vis alle» has a fixed `aria-expanded={false}` | Blind Hunter | low | Rejected: the button is removed on open, as the phone toggle's has been since Story 2.7 |
| 21 | `key={band}` repeats the provider's per-band state | Blind Hunter | low | Rejected: harmless, and the no-provider path needs it |
| 22 | Spec and story status not moved to review | Blind Hunter, Acceptance Auditor | low | Fixed with this log: spec `in-review`, story `review` |
| 23 | No session file or sesjonslogg yet | Blind Hunter | low | Before the PR (AGENTS.md); not a code finding |
| 24 | Row 7 says "row 21's link", the code focuses the first revealed row | Acceptance Auditor | low | Rejected: the fix would edit the frozen spec; the code follows EXPERIENCE.md ("the first row it reveals") |

The e2e guards for findings 3, 4, 6 and 8 are shown failing in the full e2e run, which waits until memory is freed (Meinich, 2026-12-04).

### Full verification and the guard demonstration (2026-12-04 – 2026-12-05, BMAD session; e2e run by Meinich)

| # | Finding | Found by | Verdict | Disposition |
|---|---|---|---|---|
| 25 | The first full chromium run after pass 1 (on `7f2bb10`): 224 passed, 3 failed. The three Story 2.10 exclusion-cap tests excluded the first 20 peers and then pressed row 21's action, which on desktop is now behind «Vis alle» | the e2e run | medium (the tests, not the behaviour) | Fixed in `528fbeb`: they press «Vis alle» first, as a visitor would; nothing split or skipped |
| 26 | `e2e/peer-adjust.spec.ts` "\"Vis alle\" at 1280 px stays open across an exclusion and closes when the band changes" passed with the provider's `showAllBand` removed from `table-show-all.tsx` (local state only), and with PeerList's `key={band}` removed alone; it failed only with both removed (21 rows expected at band 1, 690 shown). Its comment said it guards the shared state | the BMAD session, removing the guard | low | The two guards are redundant on purpose (row 21: the key serves the no-provider path). The comment now names both and the test that holds the provider's own share: "an excluded peer past row 20 stays shown" fails with the provider's state removed (the restored peer's action not found). `38940cc` |

E2e on `.next` built from `528fbeb`, one worker, one project at a time, in Meinich's terminal: chromium 227 passed, 0 failed, 0 skipped (17,9 min); db-down 7 passed; synthetic `--no-deps` 44 passed.

Each new e2e guard removed once, `.next` built without it, and only that test run (`--project=chromium -g`):

| Guard removed | Test | Result |
|---|---|---|
| `prefetch={false}` on the front page's demo links (`front-page-body.tsx`) | `e2e/search.spec.ts` "the front page's demo links prefetch nothing" | failed: `expect(requested).toEqual([])` received six `_rsc` requests, two each for A's Nøkkeltall og gap, B's Oversikt and C's page |
| `min-h-11` on the peer name link (`peer-card.tsx`) | `e2e/peers.spec.ts` "each peer's name opens its own analysis" | failed: expected ≥ 44, received 20,296875 |
| the provider's `showAllBand` and `key={band}` (row 26) | `e2e/peer-adjust.spec.ts` "\"Vis alle\" at 1280 px stays open …" | failed with both removed: expected 21 rows, received 690; passed with either alone removed |
| the provider's `showAllBand` alone | `e2e/peer-adjust.spec.ts` "an excluded peer past row 20 stays shown" | failed: the restored peer's action not found within 5 s |
| the edge labels' wording, back to «‹ {k}» / «{k} ›» (`nb.json`) | `e2e/oversikt.spec.ts` "edge labels say what they count" | failed: the page showed «‹ 15» and «15 ›» where «‹ 15 utenfor» and «15 utenfor ›» were expected |

After each run the code was put back with `git checkout`, and after the last `.next` was built again from HEAD (`528fbeb`), `pnpm check:routes` passed (7 app entries, no server action) and `git status` was clean.

### Review of PR #107 (2026-12-05, GitHub review 6202153895 on `5271b53`; drafted by the review session, posted by Meinich; decisions by Meinich)

| # | Finding | Found by | Verdict | Disposition |
|---|---|---|---|---|
| 27 | `e2e/peers.spec.ts` (the Story 5.8 describe, and the same premise in Story 2.7's demo A row test) said demo A's and B's peers may be named because A and B are not in the labelled set. Many of their peers are: 101 of A's 430 and 72 of B's 290 band-0 peers, by `seed/allow-list.json`'s reasons (the review said 68 for B; the BMAD session counted 72 over the three reason forms that name B at band 0). A guard run's failure had printed one such name | review session | medium | Fixed in `988b84a`, comments only, by Meinich's decision: a peer's name in a test failure does not break the blinding, which covers fingerprint results (Story 5.5b, decision 4), and v1's peer list shows no fingerprint or classification. The tests are unchanged; the mixed-basis and flagged-subject tests keep their rule that a failure prints no name |
| 28 | Row 14's deferred entry named no story that owns it (AGENTS.md: deferred v1 work needs an owning story or an open question) | review session | medium | Fixed in this PR by Meinich's decision (`988b84a`): the search's demo links go to Oversikt with `prefetch={false}`; `e2e/search.spec.ts` "the search's demo links prefetch nothing" failed with the guard removed (four `_rsc` requests); `deferred-work.md` marks the entry resolved |
| 29 | The front page's demo links are 24 px tall on the phone, while the peer links were raised to 44 px | review session | low | Rejected by Meinich: DESIGN.md's minimum (24 px) is met, as for the footer link and «Slik fungerer Peerless» |
| 30 | The session file linked CI run 47503890221, cancelled by the next push | review session | low | Fixed: it links run 47504423893, green on `5271b53` |
| 31–36 | Checked with no change asked: demo B's «underskudd» line against 2025's `register.key_figures` (the database test pins driftsresultat, not årsresultat); the whole-band sentence and its test; the peer href to `/oversikt`; the table's CSS hiding and its two guards (row 26); `openOnRestore` set only at index 20 or later; `DEMO_COMPANY_C` against `ingest/config.toml` and the seed | review session | — | No change |

After `988b84a`: lint, typecheck and `pnpm test --maxWorkers=2` (124 files, 2 855 tests) passed; `.next` built from it, `check:routes` passed; `e2e/search.spec.ts` 32 passed and `e2e/peers.spec.ts` 28 passed (`--project=chromium`, one worker).
