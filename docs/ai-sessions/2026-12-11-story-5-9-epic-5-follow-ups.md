# Story 5.9: Epic 5 follow-ups

**Date:** 2026-12-11
**Tool:** Claude Code (Opus 5.5). The BMAD session planned and built the story with `bmad-build`:
- three read-only investigation subagents;
- four implementation subagents, one per area: the image and the no-egress guard, the about page and the phone list, the TS and database entries, and the Python entries;
- a verification subagent;
- a three-layer review in subagents: blind hunter, edge-case hunter and verification gap.

**Story / issue:** #113, Story 5.9 (FR-70, FR-72, FR-17). #111 closes with the same PR.
**Result:** branch `story/5.9-epic-5-follow-ups` from `origin/main` at `c60b499`, commits `b113e54`..`17ca200`. PR [#114](https://github.com/IBE160-2026/G97-meinich/pull/114), merged as `88bdc36`.

## Goal

Take on what the Epic 5 retrospective (`_bmad-output/implementation-artifacts/epic-5-retro-2026-12-11.md`) left for v1:
- the about page's sentence on who labelled the labelled set (FR-70);
- the phone's excluded peer cards past card 8 (FR-17);
- the fifteen `deferred-work.md` entries the retro gave Story 5.9, L73 and L608 first.

## Prompts that mattered

Meinich pasted every «Fra meg:» prompt; the review session wrote them. They go into `docs/ai-prompts.md` when the review session adds that section.

- **The build:**
  - Make one issue and a branch from `origin/main` with no upstream.
  - Stop at checkpoint 1 with the spec draft, a proposed about-page sentence and every question, each with a recommendation.
  - Check the review session's facts.
  - The rules for the whole way:
    - no model call;
    - rows change only through the named scripts;
    - totals only for the labelled set;
    - copy in `nb.json`;
    - e2e with one worker, one project at a time, and a stop on memory;
    - commits in steps, and no push or PR before Meinich's yes.
- **Checkpoint 1 (Meinich's decisions, 2026-12-11):**
  1. F1 names ChatGPT and says «Ingen annen person».
  2. n stays the total.
  3. The Debian snapshot with the bases pinned by digest; CI's build time before and after goes in the PR, and a fallback to the package list only after asking.
  4. L608 is closed, with the update-notifier insurance but corepack's network left on.
  5. L229 is tested within the three-test rule, and the spec says what stays untested.
  6. The L612 comment is corrected.
  7. L159 is closed with L137, and SIGKILL is named.
  8. L599 checks the list's form only.
  9. The spec is kept whole and implemented per area.

## What came back, and what was done with it

- **Corrected by the BMAD session at checkpoint 1:**
  - The prompt's L-numbers were the lines before the retro's routing commit. The entries now start on other lines, and the spec gives both.
  - CI's clean no-egress log does not settle L608, because `CI=true` turns pnpm's update notifier off.
  - The review session agreed with both corrections.
- **Investigation:** for L608, the subagent ran `pnpm start` and `pnpm check:env` under the guard with an empty `LOCALAPPDATA`. Nothing was refused and no update-check state was written, so the reason L608 is closed rests on that run.
- **L599, a recommendation dropped:** after Meinich's answer, the BMAD session looked at calling `read_document_list` on the host through uv. It needs less code, but it would make uv a prerequisite of `seed:full`, where the README makes uv one of the tests only. Meinich's `--check-list` was built instead, and the spec records the alternative.
- **Accepted, per area:** the spec's `## Implementation Notes` hold the guard removed and the failing output for every I/O row. In short:
  - L73: the snapshot `20261019T180000Z` gives byte-identical `dpkg-query -W` and `tesseract --version`. The live mirror is already 7 packages off.
  - FR-17: the phone uses the desktop's rule in one client list. The Peers page's HTML is 1.5–1.6 kB smaller after gzip.
  - Eight TS and database entries, and three Python entries.
- **Not asked for, kept, each with its reason in the notes:**
  - The same false claim corrected in `playwright.config.ts`'s `NO_EGRESS` comment.
  - Three hits added to the false-refusal guard's list for the new sentence.
  - `peerGroupsAt` in its own module, to avoid an import cycle.
  - `.gitattributes` for the byte-compared fixture.
  - `--network none` for the list check.
- **Memory:** one full `pnpm test:db` was stopped for low memory during area C. It was not retried; the full verification ran it later to the end (305 passed).
- **Full verification:** AGENTS.md steps 1–7 all pass.
  - 2950 unit tests, 305 database tests and 396 step-1 tests pass.
  - E2e: chromium 238, db-down 12, synthetic 44.
  - The seed loads to the same state twice, and the export leaves `seed/` clean.
  - Step 7's restores match the manifest.
- **The review (pass 1):** 20 findings, all in the spec's `## Review Triage Log`.
  - Fixed in five review-fix commits:
    - the exact snapshot timestamp (verification gap);
    - a silent fallback for a spaced orgnr with an unknown tab (blind hunter);
    - the db tests now run as the scripts' roles (blind hunter);
    - seed:full's message when the list check did not run (verification gap, edge-case hunter);
    - SIGTERM's open windows stated (edge-case hunter, verification gap, blind hunter);
    - the phone e2e at index 9 (blind hunter);
    - the AGENTS.md wording on the image pins (blind hunter).
  - Rejected, each with its reason:
    - four as false, among them amd64-only digests (both are multi-platform indexes);
    - five as low.
  - Two deferred.
  - The BMAD session settled the blind hunter's "`--check-list` never ran in the image" by running it in `peerless-ingest:verify`.

## The PR and the merge

- **PR [#114](https://github.com/IBE160-2026/G97-meinich/pull/114):** pushed after Meinich's yes.
  - Before that, Meinich gave the two deferred entries Epic 6 as owner (17ca200).
  - Step 1's image build in CI took 16 s on `main` (run 48796525134) and 23 s on the PR (run 48823416763, green). `ocr-image-check` took 55 s and 56 s. The snapshot was stable, so the fallback in decision 3 was not needed.
- **Review 6302549542:** submitted 2026-12-11T16:40:31Z, before the merge, opening with «Utkast: review-sesjonen. Lest og postet av Meinich.». It has five line comments.
  - The review session wrote four of them:
    - a nit at AGENTS.md;
    - three checks, at `ingest/Dockerfile`, `show-all-toggle.tsx` and `run.py`.
  - Meinich wrote one, at `nb.json:338`, in Meinich's own words: «Meinich: Jeg har sjekket About-setningen med ChatGPT og godkjenner den». The review session added it to the pending review at Meinich's request.
- **The merge:** 2026-12-11T16:40:53Z as `88bdc36`. #113 and #111 are closed.
- **The nit:** AGENTS.md:26 said "Every mode writes one run record in `run.step1`", but `--check-list` writes none, as the same paragraph says further on. It is a document fix, so it is fixed in the done commit on `main`: "Every run mode (all but `--check-list`, which writes none) …". It needs no `deferred-work.md` entry.

## Open

- The two entries deferred by the review are owned by Epic 6 (Meinich, 2026-12-11).
