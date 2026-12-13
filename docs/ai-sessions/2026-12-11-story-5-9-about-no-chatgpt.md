# Story 5.9 follow-up: the About page does not name ChatGPT

**Date:** 2026-12-11
**Tool:** Claude Code (Opus 5.5). The BMAD session did the work itself, with no subagent and no model call.
**Story / issue:** [#115](https://github.com/IBE160-2026/G97-meinich/issues/115), a follow-up to Story 5.9, decision 1 (FR-70). The earlier session is [2026-12-11-story-5-9-epic-5-follow-ups.md](2026-12-11-story-5-9-epic-5-follow-ups.md).
**Result:** branch `story/5.9-about-no-chatgpt` from `main` at `e8b372c`. PR [#116](https://github.com/IBE160-2026/G97-meinich/pull/116), merged as `b8c4b3b`.
- `1e11c3a`: the copy and its test.
- `0187840`: the spec's change-log entry.
- This file.

## Goal

Meinich wants the About page to stop naming ChatGPT, while it still says that a language model filled in the revenue models (2026-12-11). Only `about.measure.peers.labeller` in `src/messages/nb.json` changes. The documents of the measurement keep the model's name: the PRD, `epics.md`, the technical note, `analysis/labelled-set/README.md` and the measurement report.

## Prompts that mattered

Meinich pasted one «Fra meg:» prompt, which the review session wrote. It goes into `docs/ai-prompts.md` when the review session adds that section.

The prompt gave:
- the new sentence, word for word;
- the facts, each with where the review session read it on `origin/main` (`e8b372c`);
- seven steps;
- the rules: no model call, no rows changed, no edits to `docs/ai-prompts.md`, and no push to `main`.

Step 2 said that if the phrase-test guard's hits changed, the list must not be adjusted to get it green, and the session must stop and show the hits.

## What was checked, and what came back

- **The facts.** Each was checked before anything was changed, after `git pull --ff-only` (to `e8b372c`), and each held:
  - the sentence is at `nb.json:338`;
  - decision 1 is in the spec at lines 74–77;
  - `about-page.test.ts:116` holds the sentence whole;
  - `phrase-test.test.ts:595–600` holds the five expected hits;
  - only documentation has changed since `1d6bac5`.
- **Other uses of the name.** `grep` for «ChatGPT» in `src`, `test`, `e2e` and `scripts` found two more besides the sentence and its test. Both are the layer measurement's report text: `scripts/layer-measurement.ts:841` and `test/fixtures/layer-measurement/synthetic-report.md:10`. They document the measurement, like the report itself, and were left unchanged.
- **The phrase-test guard.** `test/explanation/phrase-test.test.ts` passed with its list untouched. The new sentence gives the same five hits: «viktigste», «, så», «beskrivelse» and «vurdering» twice. So the session did not need to stop.
- **The page.** The built about page holds «en annen språkmodells vurdering» and no «ChatGPT»; `main`'s held «ChatGPT» 4 times.

## Verification

- `pnpm check:pins`, `pnpm check:env`, `pnpm lint` and `pnpm typecheck` passed.
- `pnpm test --maxWorkers=2`: 133 files, 2952 tests passed.
- `pnpm build` and `pnpm check:routes` passed.
- `pnpm test:e2e --project=chromium e2e/about.spec.ts`, one worker: 4 passed.

No seed was run and no row was changed, as the prompt said. One change was not asked for: the comment above the sentence in `about-page.test.ts` now says that decision 1 was changed in the Spec Change Log.

## Payload per tab after gzip

The method:
- Initial HTML, `gzip -9`, in bytes.
- Each build ran as `pnpm start` on the same database.
- Two runs per build. `main` is `e8b372c`.
- Demo C's tabs redirect to the bare path, so C is measured there.

The analysis pages vary by a few bytes from run to run on the same build.

| Page | `main` (two runs) | Branch (two runs) |
|---|---|---|
| `/slik-fungerer-peerless` | 7 060, 7 060 | 7 057, 7 055 |
| A Oversikt | 66 297, 66 295 | 66 299, 66 295 |
| A Peers | 53 744, 53 743 | 53 750, 53 747 |
| A Nøkkeltall | 60 831, 60 832 | 60 838, 60 833 |
| A Verdi | 30 681, 30 681 | 30 685, 30 682 |
| B Oversikt | 50 613, 50 613 | 50 618, 50 614 |
| B Peers | 40 742, 40 744 | 40 747, 40 744 |
| B Nøkkeltall | 59 748, 59 748 | 59 751, 59 747 |
| B Verdi | 27 169, 27 170 | 27 174, 27 169 |
| C (`/analyse/967534579`) | 4 558, 4 558 | 4 560, 4 559 |

The about page shrinks by 3 to 5 bytes. The other pages differ from `main` by at most 7 bytes. That is the same order as the spread between two runs of one build, which is up to 5 bytes. The change touches only the about page's copy.

## Review and merge

- **Review [6305599182](https://github.com/IBE160-2026/G97-meinich/pull/116):** submitted 2026-12-11T20:03:22Z as Comment from Meinich's account. Its first line is «Utkast: review-sesjonen. Lest og postet av Meinich.».
- **The review session's three line comments:**
  - At `src/messages/nb.json:338`: the wording equals the approved one character for character. The sentence still says that a language model labelled the pairs, so the About page still agrees with the PRD (FR-70).
  - At `spec-5-9-epic-5-follow-ups.md:138`: the reason was written by the BMAD session, and Meinich accepted it on 2026-12-11 in the review session.
  - At `test/about/about-page.test.ts:116`: the test holds the whole sentence, so a later change to the text fails it.
- **Meinich's own comment:** at `spec-5-9-epic-5-follow-ups.md:138`, word for word «Meinich: begrunnelsen kan stå».
- **The reason.** The BMAD session wrote the reason in the Spec Change Log entry («Why: …»), and Meinich accepted it. The review session pointed out that Meinich had not given a reason of their own.
- **Findings:** none was fixed, and none was rejected.
- **The merge:** Meinich merged the PR on 2026-12-11 at 20:05 UTC as `b8c4b3b`. Issue #115 is closed, and the branch is deleted on GitHub and locally.

## Open

None.
