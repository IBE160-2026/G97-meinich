# Epic 5 retrospective

**Date:** 2026-12-11
**Tool:** Claude Code (Opus 5.5): the BMAD session (`bmad-retrospective`), with six read-only investigation subagents it dispatched
**Story / issue:** planning, Epic 5 (stories 5.1, 5.2, 5.4, 5.5a, 5.5b, 5.6, 5.7, 5.8; 5.3 cut); Story 5.9 added
**Result:**
- commits on `origin/main` at `1746364`, made detached: `f621d16` (the retro and the planning corrections), `eb5961f` (AGENTS.md), and this file's commit;
- retrospective: `_bmad-output/implementation-artifacts/epic-5-retro-2026-12-11.md`;
- not pushed by this session: local `main` holds session-log commits that stay local, so the review session pushes the shas.

## Goal

Run the Epic 5 retrospective:
- check the FRs on `epics.md:422` against the code on `origin/main`, and SM-1, SM-2, SM-4, SM-7 and SM-9 against `analysis/output/` and PRD §10;
- correct the drift in the PRD, the technical note and `epics.md` in the same commit;
- count the open deferred work by owner, and find the v1 work with no story;
- sum the epic's model calls from `run.step2` at the code's rates, story by story;
- count the guards whose test passed with the guard removed;
- credit each finding to the review session, the BMAD session or a subagent;
- find where the review session's prompts were wrong, where rows were changed without asking, and how often e2e stopped on memory;
- check who wrote the PR reviews against AGENTS.md's review rule;
- set owned action items and propose a verdict.

The rules:
- no model call;
- no row changed, and no `pnpm seed`, `restore:*`, `seed:full` or `ingest`;
- the database read with SELECT only;
- nothing about the labelled set's 845 companies but totals;
- `docs/ai-prompts.md` not touched;
- every claim sourced.

## Prompts that mattered

All three prompts were drafted by the review session and sent by Meinich ("Fra meg"). The review session keeps them verbatim in `docs/ai-prompts.md`.

- **The opening prompt** gave:
  - the PRs and their merge dates;
  - the 13 `run.step2` ids with their token totals;
  - "no classify run since 2026-11-14";
  - four review-session prompt errors to confirm;
  - the commit procedure on `origin/main`, detached, without pushing.

  It asked the session to stop before the commit.
- **Meinich's answers** (2026-12-11) came through the review session's questions (AskUserQuestion) and were relayed:
  1. accepted-with-open-items;
  2. FR-17 on the phone fixed in the code in Story 5.9, the PRD unchanged;
  3. the review rule with the first-line marking and Meinich's own «Meinich:» comment;
  4. Story 5.9 and AGENTS.md in two commits, with `epic-5` left `in-progress` until 5.9 is done;
  5. action 7 to the review session.

  The review session had checked the two main findings in their sources (`nb.json:338` against FR-70; `rows.slice(0, PHONE_CARDS)` in `peer-list.tsx`) and accepted the session's corrections to its prompt.
- **The third prompt** accepted `f621d16` and `eb5961f` after the review session's check and asked for this file.

## What came back, and what was done with it

### Accepted

- **The drift corrections:**
  - D1–D11 and T1–T2;
  - the new PRD question 29 for two v1 entries no story owned;
  - two `(change)` lines in the PRD's `.memlog.md`.
- **The cost.** 13 runs, 55 817 211 tokens in and 2 992 868 out, $3.5391 at `PRICE_PER_MTOK` ($0.05/$0.25 per million, `scripts/classify/plan.ts:10`). Of that, 5.5a (766, 768, 770) is $1.2524 and 5.5b (875–901) $2.2867. The full-run costs equal the session files'.
- **Story 5.9, Epic 5 follow-ups,** in `epics.md`, which takes:
  - F1, the about page's labeller sentence, which leaves out what FR-70 requires;
  - FR-17's phone case;
  - 15 v1 deferred entries (13, plus issue #111's L229 and L612);
  - the comment in `phrases.ts:14`.
- **The deferred work:** every open entry of `deferred-work.md` owned, 28 open with none unowned. L125 and L167 were closed as done in Story 2.6.
- **The four record corrections (action 6):** spec-5-7 row 40, spec-5-5b Q1/Q2, session 5.7's credit for row 37, session 5.8's guard sentence.
- **AGENTS.md:** Epic 4 actions 6, 7, 8, 10 and 11, and the review rule.
- **`sprint-status.yaml`:** `epic-5-retrospective` done, `epic-5-retro-action-items-table` added, `epic-4-retro-action-items-table` done.

### Corrected in the request, by the BMAD session

- **The last `classify` record** started 2026-11-11 17:59, not after 2026-11-14 (`select mode, max(started_at) from run.step2 group by mode`). "None since 2026-11-14" holds, and so does none since 2026-11-11.
- **5.7's 11:51 date error:** the BMAD session found it, but the review session's own 11:54 prompt corrected it (`docs/ai-prompts.md:8345`), not the BMAD session.
- **"The 15 … and the two from #111":** the retro's list of 15 already held L229 and L612, so Story 5.9 holds 15 entries, not 17.

### Decided by Meinich (2026-12-11)

The five answers above. The verdict overrides the machine verdict, which was `rejected` because `pending_stories` held the cut Story 5.3.

### Done by hand, and why

`sprint_status.py` has no option to add a story key or a `delivery_order` line. `5-9-epic-5-follow-ups` was therefore added to `development_status` and `delivery_order.sequence` by hand, two lines. The rest of the update went through the script, and the file was checked afterwards with `sprint_status.py detect-epic --epic 5` (`story_count` 10).

### Subagent reports, checked before use

Each figure the retro uses was re-read from its file, query, PR or commit. Where a report did not hold, the retro does not follow it:
- FR-14 and FR-16's "latent drift" is not drift for v1: `prd.md:357` and `:384` already say the tab shows neither.
- The report called the about page's labeller sentence "false". The report itself says "nobody else labelled" (`layer-measurement-62100.md:10`), so the retro records it as an omission of what FR-70 requires, not a false statement.
- One "review session's error" admission (`docs/ai-prompts.md:5324`) belongs to Story 4.1 and was left out.
- The quote «Ikke del opp …» was cited to the wrong line. The retro cites `:7330`, `:7507` and `:7703`.
- Error 11, the install-commands prompt pasted back, is recorded as what it was: the review session making a change it had drafted for the BMAD session. It is not an error in the prompt's content.
- 5.5b's Q1 and Q2 had no recorded outcome anywhere. The code holds neither (`src/explanation/phrases.ts:266`, `:289–290`), so spec-5-5b records them as not adopted.

### Verification

- **The database** was read only: `run.step2` with SELECT, as `postgres` through `docker exec supabase_db_peerless psql`.
- **No code changed,** so no tests were run.
- **The deferred-work counts** were made with a parser over the file, before and after the routing.

## Links

- Retro: `_bmad-output/implementation-artifacts/epic-5-retro-2026-12-11.md`
- Commits: `f621d16`, `eb5961f`
- PRD memlog: two `(change)` lines of 2026-12-11; PRD §11 question 29
- `epics.md` Story 5.9; `sprint-status.yaml`; `deferred-work.md`
- Previous retro: `_bmad-output/implementation-artifacts/epic-4-retro-2026-12-01.md`
