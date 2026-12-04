# Story 5.5b: 30 explanations read by a person, and the seed

**Date:** 2026-12-02 – 2026-12-04
**Tool:** Claude Code (Opus 5.5). The BMAD session ran the story; a separate review session checked each prompt, each ceiling and each run record before Meinich's next prompt.
**Story / issue:** #104, Story 5.5b (FR-52, FR-54, FR-73)
**Result:** branch `story/5.5b-explanation-review` (the PR links the commits); spec `_bmad-output/implementation-artifacts/spec-5-5b-30-explanations-read-by-a-person-and-the-seed.md`

## Goal

Rewrite the profit fragment, tighten the phrase test, run two confirmation samples and one full run on the database as `pnpm seed` leaves it, have a person read 30 of the texts, and put the full run's texts in the committed seed.

## Prompts that mattered

Meinich pasted every «Fra meg:» prompt and every yes to a ceiling; the review session wrote them. They are in `docs/ai-prompts.md` once that section is added.

- **Checkpoint 1 (2026-12-02)** gave decisions 1–9: the profit fragment and `value_after_direction`, the boundary wordings, the runs on the seeded database with the local-documents guard, publishing the labelled set's texts (decision 4), the loader's guards, the restore that skips identical rows, CI's timeout, the e2e changes, and the thresholds and the draw.
- **Each run's prompt** gave one yes to one ceiling and asked for a report from that run's `run.step2` record, totals only for the labelled set.
- **2026-12-03, after the first capital sample (id 880, 18 of 20):** a targeted prompt change for payloads with no profit gap, logged as an exception to «no other change to the prompt».
- **2026-12-04, after the first reading:** three new phrase-test reasons and the three fragments rewritten, the third and last change to the prompt.
- **2026-12-04, after the second reading:** no finding; go on to the seed commit.

## What came back, and what was done with it

**The runs** (every one after its `--plan` and Meinich's yes; `run.step2` ids, totals only):

| Run | What | Result |
|---|---|---|
| 877 | same 20, decision 1's fragment | 19 of 19 |
| 880 | capital sample | 18 of 20 (threshold 19): both failures open by saying there is no profit gap |
| 886 / 887 | both samples, the no-profit-gap opening rule | 19 of 19 / 18 of 20, accepted (Meinich) |
| 892 | full run | 4 518 explained, 55 failed, about $1,1320 |
| 896 / 897 | both samples, the rewritten fragments and three new reasons | 19 of 19 / 18 of 20, accepted a third time (Meinich) |
| 901 | full run | 4 541 explained, 32 failed, about $1,1154 |

Failure rate by what the text begins with (runs 770 → 892 → 901): a profit gap 35 → 11 → 1 of 3 441; a capital gap 55 → 25 → 17 of 70; only strengths 116 → 19 → 14 of 1 062.

**The reading.** The first draw (run 892) gave Meinich five comments; three of them (`på grensen for beste fjerdedel`, a value between two commas, a placement without its count) stood in 4 395 of the 4 518 templates. They became three phrase-test reasons (`value_between_commas`, `on_the_boundary`, `placement_without_count`), each with known-bad and known-good cases, and the three fragments were rewritten to pass them. The second draw (run 901) is the same 30 companies; no finding.

**Does a text add anything a fixed template would not?** (`epics.md` Story 5.5b; review triage 2-D1, raised by the review's Acceptance Auditor.) Meinich's answer, 2026-12-04: little. 2 876 of the 4 541 stored templates (84 % of those with a profit gap) hold the whole profit fragment word for word, and the model mostly joins the strengths and capital gaps in the order the payload already gives. This is a finding for the project's main measurement, «rules before model»: a deterministic template could write most of the texts. It is a candidate after v1, recorded as the PRD's open question 28 with a `(change)` line in its `.memlog.md`; v1 keeps the model's texts.

**Corrected, and how it was caught:**
- **A rule that could not be met.** The review session's first form of the placement rule asked every placement to be followed by «av {{antall}}». `{{antall}}` can be written once (`slot_used_twice`), so every text with two placements, 1 278 of the 1 287 it hit, would have been refused. The BMAD session found it when it measured the rule before changing anything, and Meinich chose the first placement with «av {{antall}}», every later one with «av de sammenlignbare selskapene».
- **A count in a prompt.** The review session gave 52 `absence_claim` texts opening with «Ingen» or «Det finnes ingen»; those two forms give 46, and 52 needs «Det er ingen» and «Selskapet har ingen» too. Found by the BMAD session counting again; the spec states the rule with each number.
- **The ceiling that refused its own figure.** `--plan` printed $17,3080, Meinich said yes to it, and the run refused: `--plan` rounded to the nearest, the check compared the exact ceiling (id 891). Found when the run stopped before sending; a second yes to $17,3081, and a `deferred-work.md` entry owned by this story.
- **The order of two commits.** The prompt asked for the phrase-test reasons before the fragments; the BMAD session committed the fragments first so each commit passes its own tests (the old fragments fail the new reasons), and said so.

## Links

- Spec: Decisions, Implementation Notes («The reading»), Spec Change Log 2026-12-03 and 2026-12-04, Review Triage Log.
- `deferred-work.md`: the ceiling's rounding (id 891).
