# Epic 4 retrospective

**Date:** 2026-12-01
**Tool:** Claude Code (Opus 5.5): the BMAD session (`bmad-retrospective`), with six read-only investigation subagents it dispatched
**Story / issue:** planning, Epic 4 (stories 4.1–4.4); issue #100 opened for action 4
**Result:**
- commits on `main`: `111f3cc`, `1317035`, `ae866d2` and `b313b56`, and this file's commit;
- retrospective: `_bmad-output/implementation-artifacts/epic-4-retro-2026-12-01.md`;
- PR #97's description: one line corrected (action 9);
- not pushed: local `main` holds session-log commits that stay local, so the review session pushes.

## Goal

Run the Epic 4 retrospective:
- check FR-52, FR-53 and FR-54, AD-7 and AD-13 against the code on `main`, and correct the drift in the same commit;
- count the deferred work Story 5.5 owns, say which entries change the digest, and propose a split;
- sum every model call of the epic from `run.step2`;
- count the guards that first passed with the guard removed;
- credit each finding to the review session, the BMAD session or a subagent;
- find where the review session's prompts were wrong, and where data was deleted without asking;
- set owned action items.

The rules: no model call, no row deleted, neither `pnpm seed` nor `pnpm restore:documents`, nothing about the labelled set's 845 companies but totals, and every claim sourced.

## Prompts that mattered

Both prompts were drafted by the review session and sent by Meinich ("Fra meg"). They are kept verbatim in `docs/ai-prompts.md` by the review session.

- **The opening prompt** listed the PRs and their merge dates, the 16 `owner: Story 5.5` entries, and the points to check. The points included 4.3b's start prompt ("fire kapitalgap, 18 avvisninger") and 4.4's credit for the guard script and the demo B / synthetic-company mix-up. It asked the session to stop before the commit.
- **The answer to the retro** (2026-12-01):
  - the review session's own checks: cost, classify ids, the 16 entries, and the "18" in spec-4-3a;
  - one correction: cite `d652a50`, not the local `a6d3520`;
  - five decisions: split 5.5, the note's direction, FR-54 as examples, the deletion rule into AGENTS.md, the Epic 3 item to `done`;
  - action 4 as its own issue;
  - `docs/ai-prompts.md:6135` left to the review session;
  - commit without pushing.

## What came back, and what was done with it

- **Accepted:**
  - **The drift corrections:** D1–D8 and T1–T5.
  - **The cost:** 13 runs, 21 071 801 tokens in and 2 711 750 out, $1.7315. The review session checked it.
  - **The 5.5 split.** 5.5a takes everything that changes the digest, the prompt or R14, `CENTRAL` and the new run. 5.5b takes the reading and the seed.
  - **The deferred-work assignment:** 11 entries to 5.5a and 8 to 5.5b. This includes three new entries: X1, X4, and 4.3a's R4 and R8.
  - **Actions 1–11.**
- **Corrected by the review session:** the retro and the memlog cited `a6d3520`, a local session-log commit that is not on `origin`. Both now cite `d652a50`, which has the same code.
- **Changed from the proposal by Meinich:**
  - The Epic 3 action-items entry goes to `done`, not `in-progress`, so that each open item stands in one place.
  - FR-54 stays a list of examples, pointing to the full list, instead of becoming a complete list.
- **Found by the BMAD session against the request:**
  - The "18 refusals" were not in 4.3b's start prompt. They came from the 4.3a BMAD session's own #95 comment and spec-4-3a:263. The review session confirmed it.
  - `PHRASE_TEST_REASONS` is defined in `src/explanation/phrases.ts` and only exported by `phrase-test.ts`. The PRD names both.
- **The subagents' reports were checked before use.** Each figure the retro uses was re-read from its file, query or PR: the 16 entries, the `slotLink` exception, the 239 note failures, the gzip gaps in 4.2 and 4.3a, the 4.3b session file's missing PR link, the `decideWork` and TRUNCATE findings, and the sources of the "18".
- **Outward actions, each asked for:**
  - issue #100 opened;
  - one line of PR #97's description replaced, byte for byte, its line endings kept.
- **Verification**, at `d652a50` (the same code as `a6d3520`):
  - `pnpm lint` and `pnpm typecheck` clean;
  - `pnpm test --maxWorkers=2`: 120 files and 2 750 tests passed;
  - the database read only.

## Links

- Retro: `_bmad-output/implementation-artifacts/epic-4-retro-2026-12-01.md`
- Issue #100 (action 4): https://github.com/IBE160-2026/G97-meinich/issues/100
- PRD memlog: two `(change)` lines of 2026-12-01
- `epics.md` Stories 5.5a and 5.5b; `sprint-status.yaml`; `deferred-work.md`
