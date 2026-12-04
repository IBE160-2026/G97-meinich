# Epic 5 Context: Prove it and make it runnable — measurement, demo seed and About page

<!-- Compiled from planning artifacts. Edit freely. Regenerate with compile-epic-context if planning docs change. -->

## Goal

Epic 5 turns v1 into something a sensor can trust, follow and run. It measured the peer funnel layer by layer against an independent labelled set (which switched funnel stages 4 and 5 off in v1), committed a demo seed with demo companies A, B and C behind a closed licence gate, and committed explanations to that seed after one final full run and a person's reading of 30 texts. What remains: the first visit (Story 5.8: demo examples on the front page, each tab's question as its heading, a Norwegian tab name, linked peer names, a shorter peer list, the margin waterfall open), the full "Slik fungerer Peerless" page describing the interface as it ends, optional embeddings, and proof that a fresh clone reaches a complete analysis from the README alone with no keys. Stories 5.1, 5.2, 5.4, 5.5a and 5.5b are done. Remaining order: 5.8, 5.6, 5.3 (cut first), 5.7 last.

## Stories

- Story 5.1: The labelled set (done)
- Story 5.2: Layer-by-layer measurement (done)
- Story 5.3: Embeddings — last, and cut first
- Story 5.4: The demo seed (done)
- Story 5.5a: The explanation input and the new full run (done)
- Story 5.5b: 30 explanations read by a person, and the seed (done)
- Story 5.6: "Slik fungerer Peerless" in full
- Story 5.7: Runs from a fresh clone
- Story 5.8: The first visit — examples, questions and the peer list

## Requirements & Constraints

- **Binding measurement result:** stage 5 (classification) was not kept (below the fixed rule of at least 3,0 pp more precision and at most 3,0 pp less recall) and the fingerprint signal is off. In v1 stages 4 and 5 are computed and stored but select nothing: `group` = `pool`, no peer flagged, no match basis shown, the Peers tab shows stages 1–3 with its note. Fingerprint code, bands, classifications and `pnpm derive` stay unchanged. Any measurement figure shown anywhere is read from the committed report `analysis/output/layer-measurement-62100.md`; reports give totals only and never tie a label or fingerprint to a labelled-set orgnr.
- **First visit (5.8):**
  - Front page links A, B and C under the search field, one line each (B: the gap in kroner and Verdi; A: the margin waterfall; C: an uncovered industry). C is its own constant beside `DEMO_COMPANIES`, so search no-match/unknown states keep linking A and B only; a DB test checks C against `[demo_company_c]` in `ingest/config.toml` and the loaded seed (stored name, primary industry not covered).
  - Tab labels: Oversikt, Sammenlignbare, Nøkkeltall og gap, Verdi; the URL segment stays `peers`; page title follows the label; «Peers» and its `lang="en"` allowance go. Each panel `h2` is the tab's question with the company name (wording settled at the spec checkpoint); a tab change still focuses that `h2`. The tab bar fits at 375 px, labels wrapping, no horizontal scroll.
  - Every peer name (table, phone cards, excluded rows) links to that peer's default analysis; one link opens one company — nothing places named companies side by side, ranks them on a computed figure or offers "find companies like this".
  - Groups over 20 on desktop show the first 20 rows plus every excluded row, in list order (revenue descending, orgnr ascending), then «Vis alle {n}» revealing the rest in place with focus on the first revealed row; phone keeps 8 cards. Count, funnel and aggregates still use the whole group. The PR states demo B's tab height at 1280 px before and after.
  - One sentence beside the funnel note says why the group is every company in the same industry, size band, comparable accounts and legal form AS; no figure; a test fails if it shows while the report does not say stage 5 not kept / stage 4 off, or while either `V1_FUNNEL` signal is on.
  - «Hva forklarer marginavviket?» open by default (desktop and phone), the two factor fold-outs closed; Oversikt shows no waterfall (it would read as an amount to add to profit uplift). Payload unchanged.
  - Oversikt items (cut first): beeswarm edge labels say what they count, «Mangler grunnlag» names the figures or its destination, hero card as tall as its content.
  - Demo A's driftsmargin quartiles are checked by hand per `docs/key-figures.md` and recorded in the PR; only a difference is a defect.
  - Out of scope: side-by-side named companies, industry charts on the front page, five-year figures, showing each peer's model classification.
- **About page (5.6):** keeps "Kilder og lisens" and its document-figure paragraph as 5.4 left them, adds a table of contents and sections: the funnel in plain language without formulas (stages 4 and 5 measured and switched off); where AI is used, with the exact sentences «En automatisk test sjekker hver lagrede forklaring mot tallene Peerless har regnet ut. En tekst med et tall som ikke finnes i beregningen, kommer ikke gjennom testen og tas ikke med.» and «En annen automatisk test stopper en tekst som gir råd eller påstår årsaker, og den tas heller ikke med.», plus the classification's fixed rule and result; SM-1/SM-2 figures from committed reports (a test fails on a figure with no report), otherwise «Målingen pågår. Resultatene publiseres her når de foreligger.»; limitations (VAT in receivable days, cost-line classification, FTEs from the notes, the `smaaForetak` limit, only 62.100 covered); data age. The technical note points to EXPERIENCE's vocabulary and the message files as the UI copy convention.
- **Embeddings (5.3):** batch-only, pgvector, written only by `derive`, company FK `ON DELETE CASCADE`, covered by the withdrawal-deletion test; no request path reads them and no peer is chosen by them. SM-1 shows four layers; the about page updates; pgvector enters the technical note's stack in the same PR; the PR states what could go wrong and records it in `docs/ai-log.md`.
- **Fresh clone (5.7):** on a clean machine with no keys, the README's five commands reach a complete analysis for A, B and C and the full suite passes; a no-network test proves no request leaves for the register or a model host; seeding twice gives the same state; no horizontal body scroll at 320 px on every page and state; `pnpm audit` shows no `next` advisory just before delivery (patch upgrade if needed, recorded in the PR). `pnpm seed:full` runs step 1 (documents only for a given list) then `pnpm derive`, never a model or key, exports to a gitignored path and loads through the same loader with dataset `full`; explanations show only where their digest matches. The "Ikke i demodataene" popover uses EXPERIENCE's exact text, naming no command.

## Technical Decisions

- **No model in a request:** explanations and classifications are stored by batch step 2; the request path shows a text only beside the default group, when its digest matches and the figure and phrase tests pass. Those tests are never weakened.
- **One seed path:** seed files are written only by `pnpm seed:export` and read only by `pnpm seed`, which checks every explanation against the analysis computed from the rows just loaded. `pnpm seed` empties `register.explanation`: dump with `pnpm dump:explanations` before, restore with `pnpm restore:explanations` after. No other row delete or update without Meinich's consent.
- **Licence gate closed:** document figures limited to `seed/allow-list.json`; one dataset per database, loading truncates and replaces.
- **URLs:** every analysis href is built by `serialize` in `src/url/analysis-state.ts`; `/analyse/` appears in no other `src/` file (boundary test).
- **Copy and numbers:** all user-facing text in `src/messages/nb.json`; every displayed number through `src/engine/format.ts`.
- **Batch steps:** Python step 1 and Node step 2, Postgres the only hand-off, neither a service.

## UX & Interaction Patterns

- Headings: `h1` company name; `h2` the tab's question (not its label) or page section; `h3` cards and fold-outs. Tab changes move focus to the panel `h2`.
- Phone first: tables and charts in their own `overflow-x: auto` container; body never scrolls horizontally at 375 and 320 px.
- About page table of contents: sticky on desktop, a bordered box on phone; header and footer links resolve.
- Running text says «sammenlignbare (selskaper)», never «peers».

## Cross-Story Dependencies

- 5.8 follows the done 5.5b and precedes 5.6, so the about page describes the final interface; its EXPERIENCE.md, UX-DR lines and `nb.json` must match what is built.
- 5.6 reads the committed SM-1/SM-2 and layer-measurement reports; 5.3, if built, updates its measurement section.
- 5.7 comes last, times the seed load with explanations (measured in 5.5b), and gates Epic 6: no stage-2/3 work until it passes.
