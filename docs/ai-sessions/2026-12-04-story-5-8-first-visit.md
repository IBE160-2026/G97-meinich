# Story 5.8: The first visit — examples, questions and the peer list

**Date:** 2026-12-04 – 2026-12-05
**Tool:** Claude Code (Opus 5.5). The BMAD session planned and built the story with `bmad-build`, an implementation subagent and a four-layer `bmad-code-review` in subagents (Blind Hunter, Edge Case Hunter, Verification Gap, Acceptance Auditor). A separate review session read the branch and checked each state before Meinich's next prompt.
**Story / issue:** #105, Story 5.8 (FR-61, FR-62, FR-15, FR-16, FR-17, FR-27, FR-30)
**Result:** branch `story/5.8-first-visit` from `origin/main` at `23de45e`, commits `0395f39`..`38940cc`; PR not yet opened. Planning on `main`: `ec54562`, `f091dfc`, `ea08793`, `23de45e`. Spec `_bmad-output/implementation-artifacts/spec-5-8-the-first-visit-examples-questions-and-the-peer-list.md`

## Goal

Turn issue #105, found by running a fresh clone as a first-time visitor, into a story, and build it. The front page links worked examples. Each tab asks its question. The peer list is a list a visitor can follow: names that link, 20 rows before «Vis alle» and a sentence on why the group is the whole band. Oversikt's edge counts say what they count.

## Prompts that mattered

Meinich pasted every «Fra meg:» prompt; the review session wrote several of them. They go into `docs/ai-prompts.md` when that section is added.

- **Planning (2026-12-04):** make issue #105 a story with no code, no model call and no row change. Then three corrections from the review session: demo C gets its own constant, not a place in `DEMO_COMPANIES`; the peer list stays sorted by revenue; FR-73 is not listed. Commit on `main` in steps, retitle #105, push.
- **The build:** start from `origin/main` at `23de45e`, not local `main`, and stop at checkpoint 1. Rules: no model call; rows change only through `pnpm seed`, the two restores and the batch steps' own writes; totals only for the labelled set; e2e one worker, one project at a time; every I/O row names the test that fails without its code.
- **Checkpoint 1 («Godkjenn og fortsett»):** Verdi's question «Hva er det verdt å lukke gapet?»; the edge labels «‹ {k} utenfor» and «{k} utenfor ›» on their own line, with the legend kept; «Også uten grunnlag: {figurer}» and «Se alle i Nøkkeltall og gap»; the front page heading «Prøv et eksempel», with A → Nøkkeltall og gap, B → Oversikt and C → its own page; the spec kept whole; the prefetch test shown failing with `prefetch={false}` removed.
- **After the build:** fix `nb.json`'s line endings, measure demo B's height, run the review with four additions beyond the spec and the shared «Vis alle» state as questions, the fast checks, and stop before e2e so memory could be freed.
- **2026-12-05:** Meinich ran e2e in their own terminal after two runs in the session were killed on low memory. Then step 7, the four guards shown failing, and these documents; stop before push and PR.

## What came back, and what was done with it

- **Accepted:** the spec's eleven decisions as built, in ten implementation commits (`ca4fd05`..`fbaaf96`). Demo B's Sammenlignbare tab at 1280 px is 1 663 px tall, down from 12 904 px. Demo A's driftsmargin quartiles were computed by hand from the 434 sorted values by PERCENTILE.INC (Q1 −13,3 %, Q3 13,3 %, 222 of 434 worse). They match the page, and the symmetry is a coincidence (spec Design Notes).
- **Corrected by the BMAD session:**
  - `nb.json` was committed with CRLF in `b1e2422`, so every line showed as changed. Fixed in `c4ed05b`.
  - The first full chromium run had 3 failures. The Story 2.10 exclusion-cap tests pressed row 21, which is now behind «Vis alle». Fixed in `528fbeb` by opening it first, as a visitor would.
  - The guard demonstration found that the open-state test passed with the provider's state removed. Either of two guards keeps it green, and the comment claimed only one. Corrected in `38940cc` (spec triage rows 25 and 26).
- **Review pass 1:** 24 findings, triaged in the spec's Review Triage Log and credited per layer.
  - Fixed in `fa2b8d5` and `78b0c93`:
    - the prefetch tests;
    - the open-state test;
    - peer links straight to Oversikt instead of the redirecting bare path (Blind Hunter; AD-10's budget);
    - 44 px phone targets (Blind Hunter);
    - the edge-label test reading the layout;
    - `list-limits.ts`;
    - the four additions recorded as decisions with tests.
  - Rejected:
    - «rows past 20 unreachable without JavaScript» (all four layers): the panel is a streamed Suspense segment, so no row ever showed without JavaScript;
    - seven low findings, each with its reason.
  - Deferred: the search field's own demo links (pre-existing since Story 1.6b), in `deferred-work.md`.
  - Meinich asked whether the shared «Vis alle» state changes anything measured. The payload per tab and the initial HTML are unchanged, so it stays.
- **Verification (2026-12-04 – 2026-12-05):**
  - Fast checks passed: pins, env, lint, typecheck, and 2 855 unit tests in 124 files. So did build and check:routes.
  - E2e by Meinich on `.next` from `528fbeb`: chromium 227 passed, 0 failed, 0 skipped; db-down 7 passed; synthetic 44 passed.
  - `pnpm restore:explanations`: 38 inserted and 4 573 skipped as identical. The md5 per group equals the dump's manifest (`20261204T081007Z`): full run explained 4 541, `2ddd7225…`; failed 32, `1f3b9f38…`; sample explained 36, `72d15b4e…`; sample failed 2, `b8607a20…`; total 4 611, `484f81d4…`.
  - `pnpm explain --plan --all`: unchanged 4 541, failed_unchanged 32, withheld_by_checks none, would send 0.
  - `pnpm restore:documents`: 2 785 documents, 5 556 columns, 2 537 fingerprints.
  - Each guard was removed once with its test failing; the outputs are in the spec's triage log.

## Links

- AI-log entry "2026-12-04 — Story 5.8: the first visit, peer links against the analysis budget, and a test with two guards"
- Spec: Decisions, I/O matrix, Design Notes (the quartile check), Implementation Notes, Spec Change Log (a)–(g), Review Triage Log rows 1–26
- `deferred-work.md`, "code review of spec-5-8"
- Planning documents: EXPERIENCE.md (and its memlog), `epics.md` (Story 5.8's Verdi question, UX-DR13, UX-DR19, UX-DR23), AGENTS.md, and the PRD's memlog (a `(change)` line); the PRD's FRs are unchanged
