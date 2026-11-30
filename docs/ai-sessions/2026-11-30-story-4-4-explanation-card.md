# Story 4.4: the explanation card

**Date:** 2026-11-30
**Tool:** Claude Code (Opus 5.5): the BMAD session with `bmad-build`, two investigation subagents, an implementation subagent, and three review subagents (Blind Hunter, Edge Case Hunter, Verification Gap)
**Story / issue:** #98, Story 4.4 (FR-52)
**Result:** commits from `013dcb3` on `story/4.4-explanation-card` (not pushed); spec `_bmad-output/implementation-artifacts/spec-4-4-the-explanation-card.md`

## Goal

Show the stored explanations of Story 4.3b on Oversikt, under these conditions:
- only the full-run row, only beside the default peer group, and only when it still matches the engine's output (AD-13);
- with fixed sentences for every other state;
- with each number a link to where the page shows it;
- with no model call.

## Prompts that mattered

Meinich's prompts are kept verbatim in `docs/ai-prompts.md` by the review session. The ones that shaped the result:

1. **The start.** Create the issue and the branch, and stop at the checkpoint. Check every number in the prompt against its source.
   - (a) the five deferred entries;
   - (b) stale texts, counted before any payload change;
   - (c) the note, A or B;
   - (d) both tests in the request path;
   - (e) a link table;
   - (f) e2e without a fourth committing spec;
   - (g) the other ACs;
   - (h) the rows around full verification.
2. **Checkpoint 1 answers.** The review session had checked issue #98, `deferred-work.md` lines 232 and 404, and AD-7 against UX-DR52.
   - `vare` goes to 5.5, and the note goes to 5.5 (B).
   - The no-text sentence also covers an adjusted group without a valid default text.
   - `nothing_to_explain` gets its own sentence.
   - The link table is accepted.
   - Both tests run in the request path.
   - The e2e proposal is accepted, with AD-7 corrected.
   - Use `AiMark` rather than a new glyph.
3. **Approval, with one addition.** Links under the clamp must never take focus while hidden (WCAG 2.4.3, 2.4.7), with an e2e test that tabs through the clamped card. Decision 5 must say whether a link moves focus or opens the drill-down.

## What came back, and what was done with it

**Checkpoint 1, corrections to the starting prompt:** found by the BMAD session in Meinich's starting prompt, and confirmed by the review session.
- `deferred-work.md` had a sixth open entry owned by 4.4, at line 232 (`AiMark`, `Mark`, `peers.ai`), which the prompt did not list. Line 404 names 4.4 but is owned by 5.5.
- Every count in the prompt was right: 4 257 explained, 316 failed, 3 951 templates with the note, runs 464 and 486.

**Measured before deciding** (no model call, totals only, `.local/scratch-4.4/measure.ts`):
- all 4 257 stored digests match the current engine;
- all 4 257 pass `figureTest` and `phraseTest`;
- `vare` in `NEVER_STRENGTH` would change 49 digests and hide 47 texts;
- the two tests cost 0.6 ms (median).

**Proposed by the BMAD session and accepted:**
- **Option B for the note.** With `phraseTest` in the request path, a template without the note can never be shown, so placing it in the card in 4.4 would reach no row.
- **The link table.** Story 3.7's drill-downs exist only for kroner amounts, so the AC is reworded: every number links to where the page shows it.
- **Expand on focus, not inert.** Which links lie below the clamp depends on the width.
- **`AiMark spoken={false}` in both places.** With its default, the kicker would be read beside the visible «KI-generert». The subagent then removed the `spoken` prop, since no caller used it.

**Corrected in the AI's output:**
- **Found by guard removal in the implementation dispatch:** the `not sample` test passed with the filter removed, because the key's order returned the full-run row first. `loadExplanation` now refuses more than one row.
- **Found by the build:** `triggerId`, called from a server component, lived in a client module. It moved to `provenance-ids.ts`.
- **Found by the review (spec Review Triage Log):** eight fixes, R1–R8.
  - R1, a failed explanation read untested (Verification Gap);
  - R2, a vacuous `spokenKi` assertion (Blind Hunter, Edge Case Hunter);
  - R3, a wrong comment;
  - R4, "Les mer" on an open text;
  - R5, silent `?? ''` in e2e;
  - R6, mouse clicks untested;
  - R7, a reset's focus when the card is gone;
  - R8, comment widths.
  - R9–R11 were docs. Eleven findings were rejected with their evidence, among them the abbreviation case: 0 of 3 958 sentence-start slots in the stored templates follow an abbreviation.
- **Reported by the subagent itself:** its first e2e guard runs used stale builds. The BMAD session's re-run is described under "Open".

## Verification

Full verification in AGENTS.md's order at `2199e4d`, every step green (spec, Verification):
- 2 750 unit tests;
- 253 database tests and 392 ingest tests;
- e2e: chromium 211, db-down 7, synthetic 44.

The 4 612 explanation rows were dumped before `pnpm seed` and put back after `restore:documents` with matching count and md5. `pnpm explain --plan --all` (run.step2 id 528) gave would send 0, unchanged 4 257 and `failed_unchanged` 316.

## Open

- **The e2e guard re-run on fresh builds.** Claude Code stopped it for low memory; it is not restarted without Meinich's word.
- **The payload growth per tab after gzip against `main`.** It needs a build of `main` beside this branch's, so it waits for the same word.
- **The PR,** not pushed.

## Links

- Issue: #98
- Spec: `_bmad-output/implementation-artifacts/spec-4-4-the-explanation-card.md`
- AI log: `docs/ai-log.md`, 2026-11-30
