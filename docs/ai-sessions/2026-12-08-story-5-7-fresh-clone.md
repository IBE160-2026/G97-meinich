# Story 5.7: Runs from a fresh clone

**Date:** 2026-12-08 to 2026-12-11
**Tool:** Claude Code (Claude Opus 5.5), the BMAD session through `bmad-build`; a separate review session checked its output and ran the clean-machine run
**Story / issue:** #110, Story 5.7 (FR-73, NFR29/SM-7, NFR31/SM-9)
**Result:** PR #112, merged as `197df5a`; branch `story/5.7-fresh-clone`, `b7c49a8` … `9984d07`; spec `_bmad-output/implementation-artifacts/spec-5-7-runs-from-a-fresh-clone.md` (decisions, Spec Change Log, Review Triage Log rows 1–39)

## Goal

Show that v1 runs from a fresh clone on a clean machine from the README alone, with no key or account, and that no request leaves for the register or a model host. Build `pnpm seed:full`, check the states not yet checked at 320 px, and close the deferred entries that name the story.

## Prompts that mattered

Meinich's prompts reached this session through the review session, which relayed them. They are summarised here; `docs/ai-prompts.md` gets them verbatim from the transcripts.

- Checkpoint 1 (2026-12-08): decisions 1–7 in the spec. Story 5.3 is cut. The README's commands are those it lists (2b). There is no explanation text on `full`, with a notice (3). The clean machine is the Codespace (4). `seed:full` runs `pnpm seed` first, so the classifications are the seed's (7b).
- Review pass 2 (the review session, 2026-12-09): the README's `&&` lines and the checklist's `Get-Date -AsUTC` fail in Windows PowerShell 5.1, and the branch had to be pushed before a clean machine could check it out (rows 34–36).
- Row 21, Meinich, 2026-12-10: «`pnpm seed:full`» joins AGENTS.md's rule on changing local rows, with its own explanation dump, the step-7 restores, and his yes before it runs on the development machine.
- No second PC, Meinich, 2026-12-10: the clean machine is a GitHub Codespace (standardLinux32gb, 4 cores, 16 GB). The checklist was rewritten for Linux.
- Meinich, 2026-12-10, after the review session's Codespace run stopped on the withdrawal check: `seed:full` tolerates exactly the one failure `bulk_absent_share_exceeded`. Nothing else is tolerated, `max_absent_share` stays unchanged, and the run says so on stderr and in its last line.
- 2026-12-11: record the Codespace's `seed:full` figures. Mark the full verification and `seed:full` as optional in the README. The checklist's row on 812664522 asks for figures or the reason a document could not be read.

## What came back, and what was done with it

- **Accepted:**
  - the no-egress guard (`test/no-egress.mjs`) on both e2e servers, the browser and CI's first seed load;
  - the seed-twice state check (`scripts/seed-state.ts`);
  - `pnpm seed:full` over the existing steps and loader;
  - `runIngest`/`IngestOutcome`, so a failing derive is no longer hidden behind step 1's code;
  - `toleratedWithdrawal` with one test case per guard, each guard removed in turn (17 in all) and a named test failing;
  - the README for a clean machine, the checklist, and the measured times.
- **Corrected by the review session:**
  - Pass 2, rows 34–36: PowerShell 5.1 and the push order.
  - Row 37, the install commands for Node and uv: found by the BMAD session while rewriting the checklist, and patched by the review session at Meinich's request, as the spec's row 37 says (corrected (Epic 5 retrospective, 2026-12-11)).
  - Row 40, the final review's nit on the no-egress header: deferred to Story 5.9 (added (Epic 5 retrospective, 2026-12-11)).
  - Row 38: `seed:full` stopped on every grader's machine, since the seed's companies are weeks old. Found in the review session's Codespace run; Meinich decided the fix.
  - Row 39: the Codespace run's figures. The 812664522 row now expects figures or a reason, since its 2025 filing failed reconciliation.
  - The date of the review session's synthetic and step-7 run: the BMAD session noticed that the relayed «2026-12-10» came before its own OOM crash at 07:41 UTC on 2026-12-11. The review session confirmed 2026-12-11 from `run.step2` id 1204.
- **Stopped and reported, not retried:** the BMAD session's full verification on 2026-12-11. The `synthetic` project crashed on memory (Target crashed, worker exit 3221225794), and Claude Code killed the task. Following the rule «stop and say so; do not split or skip tests», the session did not restart it. The review session ran `synthetic` and step 7 in Meinich's terminal.
- **Rejected:** the findings marked reject or false in the Review Triage Log (rows 23–33), each with its reason.

## Merge

- **CI:** green on the final head `9984d07` (run 48779785987, 2026-12-11 12:10–12:27 UTC).
- **Review:** the review session's final pass on `9984d07`, posted as «Comment» from Meinich's account: https://github.com/IBE160-2026/G97-meinich/pull/112#pullrequestreview-6298599054. It is the PR's only review; Meinich posted no separate review of his own. Nothing blocked the merge. It has one nit, inline on `test/no-egress.mjs:4`: the header says the guard refuses «every outgoing socket and name lookup», but `dns.resolve*` and `dns.Resolver` go through c-ares, not `dns.lookup`, and are not refused (only the DNS query could leave; the TCP connect after it is refused). Nothing calls `dns.resolve` today, and AGENTS.md names the four patched calls correctly. Deferred to issue #111 in `deferred-work.md`.
- **Merged:** PR #112 by Meinich, 2026-12-11 12:54:26 UTC, as `197df5a`. Issue #110 is closed.

## Links

- Issue #110; the PR's text holds the test runs and the Codespace figures.
- Spec: decisions, Spec Change Log, Review Triage Log.
- `docs/ai-log.md`, the Story 5.7 entry.
- `docs/fresh-clone-checklist.md`; the Codespace logs are kept locally in `.local/codespace-5-7/fc-logs.tgz` (gitignored).
- Planning documents updated: PRD, technical note, PRD memlog.
