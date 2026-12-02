# Story 5.5a: the explanation input and the new full run

**Date:** 2026-12-01 – 2026-12-02
**Tool:** Claude Code (Opus 5.5). The BMAD session ran `bmad-build`, with one implementation subagent, three review subagents (Blind Hunter, Edge Case Hunter, Verification Gap) and one subagent that recompiled the Epic 5 context. A separate review session checked each prompt and ceiling.
**Story / issue:** #102, Story 5.5a (FR-52, FR-53, FR-54, FR-73)
**Result:** branch `story/5.5a-explanation-input`, commits `9759702` … (the PR links them); spec `_bmad-output/implementation-artifacts/spec-5-5a-the-explanation-input-and-the-new-full-run.md`

## Goal

Make every change to what the model is sent, and to the rules its text must pass, before one new full run, so the run is paid for once and the 30 texts Story 5.5b reads are the ones that ship. Then run two confirmation samples and the full run, each after its `--plan` and Meinich's yes to the ceiling.

## Prompts that mattered

Meinich pasted every «Fra meg:» prompt and every yes to a ceiling. The review session wrote them; they are in `docs/ai-prompts.md` once that section is added.

- **The opening prompt** set the checkpoint before any code, any model call or any data change:
  - (a) the 11 `deferred-work.md` entries owned by 5.5a, each with a proposal, its class and its counts;
  - (b) the note, with direction already set: the card places it, the slot leaves the payload, `note_paraphrase` stays;
  - (c) one way to the default analysis;
  - (d) X1;
  - (e) the prompt's pattern;
  - (f) the runs;
  - (g) the dumps.
  It also set the rules: no model call without a yes, no row change outside the named commands, blinding of the labelled set, no push.
- **Checkpoint 1's answer** gave decisions 1–9 as proposed, with these additions:
  - the note in every card state;
  - the rule's other homes;
  - R13's exact reasons;
  - a demo A/B digest check;
  - `withheld_by_checks` in the ceiling;
  - `CENTRAL` from the results endpoint with totals only.
- **Checkpoint 2's answer** added:
  - `epics.md:2163`;
  - an e2e row for the note on a real page;
  - the `CENTRAL` row out of the matrix, since a measured constant is not a guard.
- **Each run's prompt** gave one yes to one ceiling and asked for a report from that run's `run.step2` row, totals only.

## What came back, and what was done with it

**Accepted:**
- **The note** leaves the slot table, the payload and the legend; the card shows it as its own paragraph in every state. The figure test refuses `{{mangler.dokument}}`, so the note is never shown twice.
- **`vare`** is in `NEVER_STRENGTH`. Demo A's Største styrke changes from Varekostnadsandel to Omløpshastighet driftseiendeler.
- **One way to the default analysis:** both the page and `pnpm explain` call `standardAnalysis`.
- **The prompt** has one fragment per kind of item, and the rank rule no longer adds «blant engangsgapene i kapital».
- **R13** (decision 6): a refusal at the last attempt replaces an older text. Every other failure leaves the text standing and is counted in `stale_kept`.
- **X1:** `--plan` and every run run the figure and phrase tests on each row that would count as unchanged, and count refusals in `withheld_by_checks`.
- **`CENTRAL`** was measured over run 464's 5 678 answers, read back with no model call. Without a capital gap: 3 547 in and 414 out per answer; with one: 3 875 in and 868 out. The totals equal run 464's own.

**Corrected, and how it was caught:**
- **The 100 % count.** At checkpoint 1 the first count of «bedre enn 100 %» was 0. The percent sign follows a no-break space, so the check never matched. The BMAD session saw the impossible zero and counted again: 66 payloads.
- **A wrong fact in a prompt.** Checkpoint 2's prompt said `EXPERIENCE.md` does not state the Største styrke rule. It does, at line 188. The BMAD session found it with grep and changed it in the same commit (spec decision 2).
- **The strength fragment.** The first fragments replaced the run-237 pattern, but the strength fragment was that pattern word for word. Found by the Blind Hunter (Review Triage Log P3); fixed, with a test whose regex is first checked against the old pattern.
- **An untested read that a paid run depends on.** X1 reads columns from `postgresStore.stored()`, and no db test read them back. One dropped column would have made the next run resend every restored row. Found by the Verification Gap reviewer (P1); fixed with a db test.
- **`stale_kept` for expired and lost batches** had no test (P2). Fixed.
- **A wrong code comment.** It said a replaced text was one «the card would withhold anyway». An older-prompt row with an unchanged digest is still shown. Found by the Edge Case Hunter (P4); the comment was corrected.
- **The ceiling prediction.** It was about $17,09 «a few cents» from the old prompt's $17,0860. The fragments made the prompt longer, and `--plan` printed $17,2151.

**Rejected, and why:** ten review findings, each with its evidence in the spec's Review Triage Log (R1–R10). For example, R1, «a final refusal removes a text the card would still show», is decision 6 itself. Two findings are deferred:
- D1: the page's own group assembly is untested against the stored digest.
- D2: the new e2e test assumes an empty table, which 5.5b must change.

**The incident with `pnpm install` in a worktree.** To measure payload growth against `main`, the BMAD session built `origin/main` in a worktree under its scratchpad. `pnpm install` there rewrote the repository's 22 top-level `node_modules` links to point into that worktree.
- Steps 1–6 of full verification had already finished (last e2e log 19:41:57; links rewritten at 19:42).
- The two restores of step 7 ran against an identical install of the same lockfile, and their md5s match.
- The first `--plan --all` failed to load the SDK, which is how the change was found. `pnpm install --frozen-lockfile` in the repository restored the links, and 0 now point outside it. No code, git file or row was touched.
- Removing the worktree failed on long paths. The review session found that `git worktree list` no longer showed it, so the folder could simply be deleted; Meinich deleted it.

## The model calls

| Run | What | Ceiling | Cost | Result |
|---|---|---|---|---|
| 766 | the same 20 | $0,0715 | $0,0044 | 19 of 19 stored (threshold 18) |
| 768 | the capital sample | $0,0726 | $0,0090 | 18 explained + 1 unchanged = 19 of 20 (threshold 19) |
| 770 | the full run | $17,2151 | $1,2390 | 4 367 explained, 206 failed |
| | **total** | | **$1,2524** | |

Plan runs 764, 765, 767, 769 and 771 made no model call. After the full run, plan run 771 counts `unchanged` 4 367 and `withheld_by_checks` {}, so no stored text fails the figure or phrase test. Under R13, 167 of 4.3b's 4 257 texts are now failed rows.

## Credit

- **Meinich** made decisions 1–11 and gave every yes to a ceiling.
- **The review session**:
  - wrote each «Fra meg:» prompt and each yes to a ceiling, which Meinich pasted;
  - checked each ceiling against `run.step2`: 764 against 769, 765, and 767 against 4.3b's 461;
  - read the text refused in `run-768.jsonl`, not in the labelled set, and found the refusal right («så vi begynner med kapitalgapene», a claim that something is missing, and a supposed situation);
  - found that `wt-main` was no longer a registered git worktree.
- **The BMAD session** made the counts, the spec, the measurement of `CENTRAL`, the triage, full verification and the runs. It also found that checkpoint 2's prompt was wrong about `EXPERIENCE.md`.
- **The implementation subagent** wrote the code, the tests, the guard removals and the review fixes.

## Merge

- **CI:** green on `c7e11f7`, run 46962779241. Its first attempt was cancelled at the job's 20-minute limit after 226 of 263 e2e tests had passed, because installing Playwright Chromium took 6 min 9 s instead of about 20 s; Meinich re-ran it.
- **Review:** the review session posted it on `c7e11f7`, with seven line comments: https://github.com/IBE160-2026/G97-meinich/pull/103#pullrequestreview-6158958271. One asked for a change before merge (P1): the profit fragment writes «ligger {{driftsmargin.retning}} med {{driftsmargin.egen}}», read as the distance from the median, in 3 052 of run 770's 4 367 texts, against 0 in 4.3b. Its triage (P1–P7) was added to the spec's Review Triage Log by the review session after the merge.
- **Merged without that change:** PR #103 by Meinich, 2026-12-02 21:03 UTC, as `3d86fcc`. Meinich moved the change to Story 5.5b: the fragment, a phrase-test reason and a new full run before 5.5b draws its texts. The spec's Spec Change Log, `deferred-work.md`, `epics.md` Story 5.5a and 5.5b and `epic-5-context.md` say so. Story 5.5a's last acceptance criterion is not met.
- Issue #102 is closed. Story 5.5b is next.

## Links

- AI log: `docs/ai-log.md`, «2026-12-02 — Story 5.5a: the explanation input before one paid run, and a write rule that lets a failure replace a text».
- Spec: Decisions 1–11, I/O matrix, Implementation Notes (guards, `CENTRAL`, full verification, payload growth, the runs), Review Triage Log.
- `deferred-work.md`: all eleven entries owned by 5.5a resolved (`CENTRAL` and the abbreviations among them); two entries from the review (D1, D2).
- Planning documents: the PRD (FR-52, FR-54, SM-4) with `.memlog.md`, `epics.md`, the technical note, AGENTS.md, `EXPERIENCE.md` and `docs/key-figures.md`.
