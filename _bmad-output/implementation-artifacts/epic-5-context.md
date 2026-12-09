# Epic 5 Context: Prove it and make it runnable — measurement, demo seed and About page

<!-- Compiled from planning artifacts. Edit freely. Regenerate with compile-epic-context if planning docs change. -->

## Goal

Epic 5 turns v1 into something a sensor can trust, follow and run. Done so far: the funnel was measured layer by layer against an independent labelled set, and that switched stages 4 and 5 off in v1. A demo seed with demo companies A, B and C is committed behind a closed licence gate. Explanations went into that seed after a final full run and a person's reading of 30 texts. The first visit was reworked, and the full "Slik fungerer Peerless" page describes the interface as it now ends. What remains is Story 5.7: proof that a fresh clone reaches a complete analysis from the README alone, with no keys, plus `pnpm seed:full` and the deferred runnability items. Story 5.3 (embeddings) is cut (Meinich, 2026-12-08, Story 5.7 decision 1). 5.7 is the last v1 story and gates Epic 6: no stage-2 or stage-3 work starts until it passes.

## Stories

- Story 5.1: The labelled set (done)
- Story 5.2: Layer-by-layer measurement (done)
- Story 5.3: Embeddings — cut (Meinich, 2026-12-08)
- Story 5.4: The demo seed (done)
- Story 5.5a: The explanation input and the new full run (done)
- Story 5.5b: 30 explanations read by a person, and the seed (done)
- Story 5.6: "Slik fungerer Peerless" in full (done)
- Story 5.7: Runs from a fresh clone (current)
- Story 5.8: The first visit — examples, questions and the peer list (done)

## Requirements & Constraints

- **Fresh clone without keys.** On a clean machine with only the README's prerequisites and no keys, the README sequence reaches a complete analysis for A, B and C. That sequence is `corepack enable`, `pnpm install --frozen-lockfile`, `pnpm db:start`, `pnpm db:roles`, `pnpm seed`, `pnpm build`, `pnpm start`: a production build, never `next dev`, with nothing typed in. The full suite also passes, AI test mode included. The PR records the result: machine, date, commands and output.
  - Settled (Story 5.7): the PRD and epics.md say «the README's commands», the seven above, not «five».
- **Every table, policy and function is a migration.** A fresh database reaches the full schema from the migrations alone.
- **No network at runtime.** With the register API and every model host unreachable and no key set, a seeded company's analysis is complete. A test asserts that no request leaves for the register or a model host. The explanation comes only from stored rows that pass the figure and phrase tests against the loaded dataset.
- **Idempotent seed:** running `pnpm seed` twice leaves the same state.
- **Responsive:** on every page and in every state, the body does not scroll horizontally at 320 px.
- **`pnpm seed:full`:**
  - Runs step 1 in Docker (`pnpm ingest`: register data and API key figures for all of 62.100), then `pnpm derive`.
  - Runs `pnpm ingest --documents <list>` before derive only when the user gives a list. Without one it reads no document (test).
  - Exports with `pnpm seed:export` to a gitignored path, never committed. It loads through the same loader as `pnpm seed`, with manifest dataset `full`, truncating and replacing.
  - Never calls a model and needs no key. Classifications come from the committed seed. `pnpm classify` is not part of it (test: the script names no model client).
  - No explanation text on `full` (Story 5.7, decision 3): none is exported, loaded or shown, and the card shows a notice instead.
  - A company whose documents are not read shows its document figures as absent.
  - The README says what it builds: register data and API key figures for all of 62.100, documents only for a list the user gives, about 21 s per document. It also says that new classifications need `pnpm classify`, run separately with a key.
- **The "Ikke i demodataene" popover** uses exactly this text: «Tallene fra årsregnskapsdokumentene er i denne versjonen bare lest inn for demoselskapene og sammenligningsgruppene deres. For dette selskapet sammenlignes bare nøkkeltallene fra Regnskapsregisterets API.» It names no command and promises no full dataset (test on the message file).
- **Before delivery:** run `pnpm audit` on the delivered commit. It must show no advisory in `next`, because the build's security check otherwise stops a sensor's `pnpm build`. Fix any advisory with a patch upgrade and record the result in the PR.
- **The PR notes** that CI has migrated a fresh database and loaded the committed seed on every PR since Story 1.3b. This run is the final confirmation on a clean machine.
- **Deferred work owned by 5.7** (each needs a decision or a fix):
  - A seed test's loader transaction can stay open after the deliberate FK error in `copyIn`, timing out later seed tests at 60 s.
  - `pnpm restore:documents`'s real path (the loader transaction, the spawned `pnpm derive`, the count query) has no test. Moved to issue #111 (Story 5.7, decision 7).
  - `pnpm seed` with explanations takes about 198–205 s, nearly all of it in `defaultAnalysis` (about 30 ms a row). This needs a time limit that fails above a measured time, and the README timing ("3–4 minutes") confirmed on a clean machine. Making it faster is engine work that changes what the digest rests on, so it needs its own decision. CI `timeout-minutes` is 30 and may return to 20. Decided (Story 5.7, decision 6): accepted for v1, and each of CI's two seed steps is held to `timeout-minutes: 6`.
  - `test/db/peer-assembly-time.test.ts` holds NFR1's 1 s with little margin on slow CI. Decide on a median, a warm-up or a CI margin that still fails on genuine slowness. Decided: the median of five runs after a warm-up.
  - The `e2e/db-down.spec.ts` analysis-path test runs close to Playwright's 30 s limit and can fail on time alone. Fixed: the reader's reconnect backoff is 0,1 s, and each answer is held under 10 s.

## Technical Decisions

- **One dataset per database** (AD-9, AD-16):
  - `pnpm seed` and `pnpm seed:full` truncate and replace, and the loaded manifest records which dataset is loaded.
  - Document rows, fingerprints and explanations carry a provenance tag.
  - Seed files are written only by `pnpm seed:export` and read only by the loader.
  - The allow-list test reads every committed seed file regardless of tag.
- **Licence gate closed:** document figures appear only for `seed/allow-list.json`, and the full seed is never committed.
- **No model and no register call in a request** (AD-7). Explanations are shown only when the digest matches (AD-13) and the figure and phrase tests pass, at load and when the page is served. Those tests are never weakened.
- **`pnpm seed` empties `register.explanation`.** Dump first with `pnpm dump:explanations` and restore with `pnpm restore:explanations`. No other row DELETE, TRUNCATE or UPDATE without Meinich's consent, and every subagent prompt carries this rule.
- **No secrets** (AD-19):
  - Local values are Supabase CLI defaults or optional, listed in `.env.example`.
  - Role passwords are generated into the gitignored `.env` by `pnpm db:roles`.
  - No `NEXT_PUBLIC_` variable is used.
- **The two batch steps** are Python step 1 (Docker) and Node step 2, with Postgres the only hand-off. Neither is a service, and nothing a user can reach depends on them.
- **Full verification follows AGENTS.md's fixed order.** E2e runs with one worker, the `synthetic` project last. Local document and explanation rows are restored only after the seed export.

## UX & Interaction Patterns

- Reflow floor of 320 CSS px. Tables and charts sit in their own `overflow-x: auto` containers, and the body never scrolls sideways (UX-DR68).
- A 62.100 company outside the demo seed:
  - It gets the same three-stage funnel.
  - Its API rows are compared normally.
  - Its document rows read "Ikke i demodataene", with the info popover linking to the document-figure paragraph in "Kilder og lisens".

## Cross-Story Dependencies

- 5.7 relies on the committed demo seed (5.4, with 5.5b's explanations) and on the about page and first visit (5.6, 5.8). It changes none of their behaviour.
- If 5.3 is built after all, it must keep 5.6's report-backed-figure test passing and must not reach the request path.
- Epic 6 (stages 2 and 3) is blocked until 5.7 passes.
