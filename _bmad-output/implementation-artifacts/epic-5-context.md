# Epic 5 Context: Prove it and make it runnable — measurement, demo seed and About page

<!-- Compiled from planning artifacts. Edit freely. Regenerate with compile-epic-context if planning docs change. -->

## Goal

Epic 5 turns v1 into something a sensor can trust, follow and run. It measured the peer funnel layer by layer against an independent labelled set (which switched funnel stages 4 and 5 off in v1), committed a demo seed with demo companies A, B and C behind a closed licence gate, committed explanations to that seed after a final full run and a person's reading of 30 texts, and reworked the first visit (demo examples on the front page, each tab's question as its heading, linked peer names, a shorter peer list, the margin waterfall open). What remains: the full "Slik fungerer Peerless" page describing the interface as it now ends, optional embeddings (cut first), and proof that a fresh clone reaches a complete analysis from the README alone with no keys. Stories 5.1, 5.2, 5.4, 5.5a, 5.5b and 5.8 are done. Remaining order: 5.6, 5.3 (cut first), 5.7 last.

## Stories

- Story 5.1: The labelled set (done)
- Story 5.2: Layer-by-layer measurement (done)
- Story 5.3: Embeddings — last, and cut first
- Story 5.4: The demo seed (done)
- Story 5.5a: The explanation input and the new full run (done)
- Story 5.5b: 30 explanations read by a person, and the seed (done)
- Story 5.6: "Slik fungerer Peerless" in full
- Story 5.7: Runs from a fresh clone
- Story 5.8: The first visit — examples, questions and the peer list (done)

## Requirements & Constraints

- **Binding measurement result:** stage 5 (classification) was not kept under the rule fixed before the run (at least 3,0 pp more precision and at most 3,0 pp less recall), and the fingerprint signal is off. In v1 stages 4 and 5 are computed and stored but select nothing: the group is the whole band of same industry, size band, comparable accounts and legal form AS; no peer flagged, no match basis shown. Every measurement figure shown anywhere is read from committed reports (`analysis/output/layer-measurement-62100.md`, the SM-2 report); reports give totals only and never tie a label or fingerprint to a labelled-set orgnr.
- **About page (5.6):** keeps "Kilder og lisens" and its document-figure paragraph exactly as the demo-seed story left them; adds a table of contents and sections:
  - the five funnel stages in plain language, no formulas, and that stages 4 and 5 were measured and switched off in v1;
  - where AI is used: classification (computed and stored, chooses no peer in v1) and the explanation; the model never calculates; the exact sentences «En automatisk test sjekker hver lagrede forklaring mot tallene Peerless har regnet ut. En tekst med et tall som ikke finnes i beregningen, kommer ikke gjennom testen og tas ikke med.» and «En annen automatisk test stopper en tekst som gir råd eller påstår årsaker, og den tas heller ikke med.»; the classification's fixed rule, result and decision;
  - measurement: SM-1/SM-2 figures from committed reports, otherwise «Målingen pågår. Resultatene publiseres her når de foreligger.» as a plain paragraph with no placeholder figures; a test fails if the page shows a measurement figure with no report behind it;
  - limitations: VAT in receivable days, cost-line classification, FTEs from the notes, the `smaaForetak` limit, only 62.100 covered;
  - data age.
  - The page must describe the interface as 5.8 left it (Norwegian tab names, tab questions, «Vis alle», the open waterfall). The technical note gains a pointer to EXPERIENCE's vocabulary and the message files as the UI copy convention.
- **Embeddings (5.3):** batch-only, pgvector, written only by `derive`, company FK `ON DELETE CASCADE`, covered by the withdrawal-deletion test; no module in `src/app` or `src/server` queries them and no peer is chosen by them. SM-1 shows three layers without and four with embeddings; the about page's measurement section updates from the report; pgvector moves into the technical note's stack in the same PR; the PR states what could go wrong (an embedding reaching a group or the request path) and records it in `docs/ai-log.md`.
- **Fresh clone (5.7):**
  - On a clean machine with no keys, the README's five commands reach a complete analysis for A, B and C and the full suite (AI test mode included) passes; result recorded in the PR (machine, date, commands, output).
  - A no-network test proves no request leaves for the register or a model host; seeding twice gives the same state; no horizontal body scroll at 320 px on every page and state.
  - `pnpm seed:full` runs step 1 (`pnpm ingest`; `--documents <list>` only when a list is given, otherwise no document read, tested) then `pnpm derive`, never a model or key (`pnpm classify` not part of it; test that the script names no model client); exports to a gitignored path and loads through the same loader with dataset `full`, truncating and replacing; committed classifications reused; explanations shown only where their digest matches, otherwise none with a notice. README says what it builds (register and API key figures for all of 62.100, documents only for a given list, about 21 s per document) and that new classifications need `pnpm classify` with a key.
  - The "Ikke i demodataene" popover uses EXPERIENCE's exact text, names no command and promises no full dataset (test on the message file).
  - `pnpm audit` just before delivery shows no `next` advisory (patch upgrade if needed, recorded in the PR). The PR notes CI has loaded the committed seed on a fresh database since Story 1.3b.
  - Deferred work owned here: a seed test's loader transaction can stay open after the deliberate FK error in `copyIn`, timing out later seed tests; `pnpm restore:documents`'s real path (loader transaction, spawned derive, counts) has no test; a time limit on `pnpm seed` with explanations (measured 198–205 s; README says 3–4 minutes) and the README timing on a clean machine.

## Technical Decisions

- **No model in a request:** explanations and classifications are stored by batch step 2; a text is shown only beside the default group when its digest matches and the figure and phrase tests pass. Those tests are never weakened.
- **One seed path:** seed files written only by `pnpm seed:export`, read only by `pnpm seed`, which checks every explanation against the analysis from the rows just loaded. `pnpm seed` empties `register.explanation`: dump with `pnpm dump:explanations` before, restore with `pnpm restore:explanations` after. No other row delete or update without Meinich's consent, and every subagent prompt carries this rule.
- **Licence gate closed:** document figures limited to `seed/allow-list.json`; one dataset per database, loading truncates and replaces.
- **URLs:** every analysis href built by `serialize` in `src/url/analysis-state.ts`; `/analyse/` in no other `src/` file.
- **Copy and numbers:** all user-facing text in `src/messages/nb.json`; every displayed number through `src/engine/format.ts`.
- **Batch steps:** Python step 1 and Node step 2, Postgres the only hand-off, neither a service.

## UX & Interaction Patterns

- About page: sections with a table of contents, sticky on desktop, a bordered box on phone; footer source line on every page links to its sources section; header and footer links resolve.
- Phone first: body never scrolls horizontally at 375 and 320 px; tables and charts in their own `overflow-x: auto` container.
- Headings: `h1` company name or page title; `h2` the tab's question or page section; `h3` cards and fold-outs.
- Running text says «sammenlignbare (selskaper)», never «peers».

## Cross-Story Dependencies

- 5.6 reads the committed SM-1/SM-2 and layer-measurement reports and describes the interface 5.8 built; 5.3, if built, updates its measurement section and must keep 5.6's report-backed-figure test passing.
- 5.7 comes last, takes in the deferred seed and restore items above, and gates Epic 6: no stage-2/3 work until it passes.
