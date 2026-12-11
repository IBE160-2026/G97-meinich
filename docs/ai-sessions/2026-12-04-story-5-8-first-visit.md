# Story 5.8: The first visit — examples, questions and the peer list

**Date:** 2026-12-04 – 2026-12-05
**Tool:** Claude Code (Opus 5.5). The BMAD session planned and built the story with `bmad-build`, an implementation subagent and a four-layer `bmad-code-review` in subagents (Blind Hunter, Edge Case Hunter, Verification Gap, Acceptance Auditor). A separate review session read the branch and checked each state before Meinich's next prompt.
**Story / issue:** #105, Story 5.8 (FR-61, FR-62, FR-15, FR-16, FR-17, FR-27, FR-30)
**Result:** branch `story/5.8-first-visit` from `origin/main` at `23de45e`, commits `0395f39`..`988b84a` and the docs after it; PR [#107](https://github.com/IBE160-2026/G97-meinich/pull/107), CI run [47504423893](https://github.com/IBE160-2026/G97-meinich/actions/runs/47504423893), green on `5271b53` (run 47503890221 on `264ee35` was cancelled by the next push). Planning on `main`: `ec54562`, `f091dfc`, `ea08793`, `23de45e`. Spec `_bmad-output/implementation-artifacts/spec-5-8-the-first-visit-examples-questions-and-the-peer-list.md`

## Goal

Turn issue #105, found by running a fresh clone as a first-time visitor, into a story, and build it. The front page links worked examples. Each tab asks its question. The peer list is a list a visitor can follow: names that link, 20 rows before «Vis alle» and a sentence on why the group is the whole band. Oversikt's edge counts say what they count.

## Prompts that mattered

Meinich pasted every «Fra meg:» prompt; the review session wrote several of them. They go into `docs/ai-prompts.md` when that section is added.

- **Planning (2026-12-04):** make issue #105 a story with no code, no model call and no row change. Then four points from the review session (13:48 UTC):
  - demo C is not in `src/demo-companies.ts`, so it gets its own constant, held to `ingest/config.toml` and the seed;
  - the peer list stays sorted by revenue, descending, and ranks nothing on a benchmarked measure (PRD §5);
  - FR-73 does not belong to the front page point;
  - the tab bar with «Sammenlignbare» must not scroll at 375 px, tested in e2e.
  Then: commit on `main` in steps, retitle #105, push.
- **The build:** start from `origin/main` at `23de45e`, not local `main`, and stop at checkpoint 1. The review session added four points (13:55 and 14:03 UTC):
  - the peer links must not prefetch, since each prefetch reads the database against the analysis budget (AD-10), with a test that fails when it is removed;
  - AGENTS.md's sentence on demo C must match the new constant, in the same PR;
  - UX-DR19's «all open in v1» could be read as every fold-out open, so it needed a clear wording;
  - the prefetch test must be shown failing with its guard removed.
  The build's rules: no model call; rows change only through `pnpm seed`, the two restores and the batch steps' own writes; totals only for the labelled set; e2e one worker, one project at a time; every I/O row names the test that fails without its code.
- **Checkpoint 1 («Godkjenn og fortsett»):** Verdi's question «Hva er det verdt å lukke gapet?»; the edge labels «‹ {k} utenfor» and «{k} utenfor ›» on their own line, with the legend kept; «Også uten grunnlag: {figurer}» and «Se alle i Nøkkeltall og gap»; the front page heading «Prøv et eksempel», with A → Nøkkeltall og gap, B → Oversikt and C → its own page; the spec kept whole; the prefetch test shown failing with `prefetch={false}` removed.
- **After the build:** fix `nb.json`'s line endings, measure demo B's height, run the review with four additions beyond the spec and the shared «Vis alle» state as questions, the fast checks, and stop before e2e so memory could be freed.
- **2026-12-05:** e2e ran in Meinich's own terminal instead of as a background command in the session, the review session's proposal after two runs in the session were killed on low memory. Then step 7, the four guards shown failing, and these documents; stop before push and PR.
- **2026-12-05, push and PR:**
  - The review session found that 931 was already taken on local `main` (930 and 931 are not on `origin`). The session log was renamed 931 → 929 with `git mv` and the log commit amended (`264ee35`).
  - The review session's prompt asked for `test:db` and `test:ingest` to be listed as run. That was wrong: the BMAD session pointed out that neither had been run in full locally on this branch, only `test/db/demo-companies.test.ts` on its own. The PR says so and that CI runs both.

## What came back, and what was done with it

- **Accepted:** the spec's eleven decisions as built, in ten implementation commits (`ca4fd05`..`fbaaf96`). Demo B's Sammenlignbare tab at 1280 px is 1 663 px tall, down from 12 904 px. Demo A's driftsmargin quartiles were computed by hand from the 434 sorted values by PERCENTILE.INC (Q1 −13,3 %, Q3 13,3 %, 222 of 434 worse). They match the page, and the symmetry is a coincidence (spec Design Notes).
- **Corrected by the BMAD session:**
  - `nb.json` was committed with CRLF in `b1e2422`, so every line showed as changed. Fixed in `c4ed05b`.
  - The first full chromium run had 3 failures. The Story 2.10 exclusion-cap tests pressed row 21, which is now behind «Vis alle». Fixed in `528fbeb` by opening it first, as a visitor would.
  - The guard demonstration found that the open-state test passed with the provider's state removed. Either of two guards keeps it green, and the comment claimed only one. Corrected in `38940cc` (spec triage rows 25 and 26).
- **Review pass 1** (`bmad-code-review`, four layers in subagents): 24 findings, triaged in the spec's Review Triage Log and credited per layer.
  - Fixed in `fa2b8d5` (code and tests) and `78b0c93` (docs):
    - **Peer links went to the bare path** (Blind Hunter). `/analyse/{orgnr}` redirects a covered company to Oversikt, so each click cost two requests against the analysis budget (AD-10). They now link to `/analyse/{orgnr}/oversikt`.
    - **Peer name links were 24 px tall on the phone** (Blind Hunter), below the 44 px target. Now `min-h-11 md:min-h-6`, and the e2e test checks the height.
    - **No test held the front page's `prefetch={false}` or the desktop open state** (Verification Gap, Acceptance Auditor). Tests added.
    - **The edge-label test hard-coded the edge columns' x** (Blind Hunter). It now reads the layout from `src/analysis/beeswarm.ts`.
    - **Four additions beyond the spec** (Acceptance Auditor): restore opens «Vis alle», the line-through on the link, no prefetch on the front page, and the search tests scoped to the search form. Each is now a recorded decision with a test (spec Change Log (a)–(d)).
    - **Smaller fixes** (Blind Hunter, Acceptance Auditor): `DESKTOP_ROWS` moved into `list-limits.ts`; a database test for demo B's front-page line; demo B's height and decision 10's evidence recorded in the spec.
  - Rejected:
    - **«Rows past 20 unreachable without JavaScript»** (all four layers). The panel is a streamed Suspense segment, so no row ever rendered without JavaScript, before or after this story. The implementation agent showed it with a curl of the built page.
    - **Seven low findings** (Blind Hunter, Edge Case Hunter, Acceptance Auditor), each with its reason in the triage log (rows 15–18, 20, 21, 24).
  - Deferred: the search field's own demo links (pre-existing since Story 1.6b), in `deferred-work.md`.
  - Meinich asked whether the shared «Vis alle» state changes anything measured (Acceptance Auditor, row 13). The payload per tab and the initial HTML are unchanged, so it stays.
- **Verification (2026-12-04 – 2026-12-05):**
  - Fast checks passed: pins, env, lint, typecheck, and 2 855 unit tests in 124 files. So did build and check:routes. `pnpm test:db` and `pnpm test:ingest` were not run in full locally; CI runs both on PR #107.
  - E2e by Meinich on `.next` from `528fbeb`: chromium 227 passed, 0 failed, 0 skipped; db-down 7 passed; synthetic 44 passed.
  - `pnpm restore:explanations`: 38 inserted and 4 573 skipped as identical. The md5 per group equals the dump's manifest (`20261204T081007Z`): full run explained 4 541, `2ddd7225…`; failed 32, `1f3b9f38…`; sample explained 36, `72d15b4e…`; sample failed 2, `b8607a20…`; total 4 611, `484f81d4…`.
  - `pnpm explain --plan --all`: unchanged 4 541, failed_unchanged 32, withheld_by_checks none, would send 0.
  - `pnpm restore:documents`: 2 785 documents, 5 556 columns, 2 537 fingerprints.
  - Each guard was removed once, and the outputs are in the spec's triage log. Two tests did not fail at first: row 4's tab-bar test passed at 375 px with the wrapping removed, so it now also checks 320 px (spec :137), and row 26's test passed with either of its two guards removed alone and fails only with both, recorded as redundant on purpose (spec :192, :202) (corrected (Epic 5 retrospective, 2026-12-11)).
  - CI run 47504423893 on `5271b53`: green in 19 min, including the database tests and the step-1 tests.
- **The PR review** (2026-12-05, GitHub review 6202153895 on `5271b53`, nine line comments). The review session drafted it and Meinich posted it. Every finding is the review session's; the decisions are Meinich's. Triage in the spec, rows 27–36:
  - **The blinding premise in `e2e/peers.spec.ts`.** Two comments said demo A's and B's peers may be named because A and B are not in the labelled set. Many of their peers are in it: 101 of A's and 72 of B's band-0 peers. The review said 68 for B; the BMAD session recounted 72 over the three reason forms in `seed/allow-list.json` that name B at band 0. Meinich decided that a peer's name in a test failure does not break the blinding, which covers fingerprint results (Story 5.5b, decision 4), and v1's peer list shows no fingerprint or classification. Both comments now say that; the tests are unchanged (`988b84a`).
  - **The deferred search demo links had no owning story.** Meinich decided to fix them in this PR. They now go straight to Oversikt with `prefetch={false}`. The new test «the search's demo links prefetch nothing» failed with the guard removed (four `_rsc` requests), and the entry in `deferred-work.md` is marked resolved (`988b84a`). AGENTS.md follows in the same commit.
  - **The front page's demo links are 24 px tall on the phone.** Rejected by Meinich: DESIGN.md's minimum is met.
  - **The session file linked the cancelled CI run.** Fixed here.
  - **Six checks with no change asked:** demo B's «underskudd» line, the whole-band sentence, the peer href, the table's two guards, `openOnRestore` and demo C.
  - **After the fix:** lint, typecheck and 2 855 unit tests passed. `.next` was built from `988b84a` and check:routes passed. `e2e/search.spec.ts` 32 passed and `e2e/peers.spec.ts` 28 passed.

## Merge

- **CI:** green on `5271b53` (run 47504423893, 19 min 8 s) and on the final head `a9bebca` (run 47507260371, 19 min 2 s), with the database tests and the step-1 tests. Run 47503890221 on `264ee35` was cancelled by the next push.
- **Review:** the review session drafted it and Meinich posted it on `5271b53`, with nine line comments: https://github.com/IBE160-2026/G97-meinich/pull/107#pullrequestreview-6202153895. Two asked for a change before merge, the blinding premise in `e2e/peers.spec.ts` and the deferred search demo links with no owning story; both were fixed in `988b84a`, with the triage in the spec (rows 27–36, `a9bebca`). The review's count for demo B (68) was wrong; the BMAD session recounted 72.
- **Merged:** PR #107 by Meinich, 2026-12-05 10:26:14 UTC, as `131e28c`. Issue #105 is closed.
- `deferred-work.md`: the one entry from this story is resolved in `988b84a`; no other entry names Story 5.8.

## Links

- PR [#107](https://github.com/IBE160-2026/G97-meinich/pull/107), CI run [47504423893](https://github.com/IBE160-2026/G97-meinich/actions/runs/47504423893) (green on `5271b53`)
- The PR review, [6202153895](https://github.com/IBE160-2026/G97-meinich/pull/107#pullrequestreview-6202153895)

- AI-log entry "2026-12-04 — Story 5.8: the first visit, peer links against the analysis budget, and a test with two guards"
- Spec: Decisions, I/O matrix, Design Notes (the quartile check), Implementation Notes, Spec Change Log (a)–(g), Review Triage Log rows 1–26
- `deferred-work.md`, "code review of spec-5-8"
- Planning documents: EXPERIENCE.md (and its memlog), `epics.md` (Story 5.8's Verdi question, UX-DR13, UX-DR19, UX-DR23), AGENTS.md, and the PRD's memlog (a `(change)` line); the PRD's FRs are unchanged
