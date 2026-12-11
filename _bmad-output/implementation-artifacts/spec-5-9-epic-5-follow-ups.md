---
title: 'Story 5.9: Epic 5 follow-ups'
type: 'chore'
created: '2026-12-11'
status: 'in-progress'
baseline_commit: 'c60b499414cba6aafc60a9d43573306a7fcb3f42'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-5-context.md'
  - '{project-root}/_bmad-output/implementation-artifacts/epic-5-retro-2026-12-11.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Three things are left over from Epic 5:
- The about page says the labelled set was «merket av én person» (`nb.json:338`). It does not say what FR-70 requires (`prd.md:440`): 720 of the 900 pairs take their label from revenue models a language model filled in, so for them the text layer is one AI measured against another.
- On the phone, an excluded peer past card 8 is hidden behind «Vis alle» (`peer-list.tsx:248–252`), where FR-17 says it is "shown as excluded rather than vanishing".
- Fifteen v1 entries of `deferred-work.md` have Story 5.9 as their owner (Epic 5 retro, Meinich 2026-12-11).

**Approach:**
- Change the sentence to wording Meinich approves.
- Show the phone's excluded cards by the desktop's rule.
- Fix each of the 15 entries with a test, or close it with its reason, L73 and L608 first.
- Rename the comment in `phrases.ts:14`.
- Close issue #113 and issue #111.

## Boundaries & Constraints

**Always:**
- Every user-facing string lives in `nb.json`, and every number goes through `src/engine/format.ts`. `about.measure.*` holds no digit.
- Each I/O row names the test that fails without its guard. `## Implementation Notes` shows each guard removed and that test's failing output (AGENTS.md, Epic 4 retro action 6).
- A database test creates rows or objects only inside a transaction it rolls back. Only the three synthetic e2e specs commit rows.
- E2e runs with one worker, one project at a time, `synthetic` last, on a seeded database, with step 7 afterwards. A run that stops on memory is not retried, split or skipped: stop and say so.
- The PR states the payload growth per tab after gzip, in bytes, against `main`.
- The triage is committed on the branch before the merge.
- Commits come in logical steps, with the review fixes in their own commit.
- Every subagent prompt carries the rules below.

**Never:**
- No model call. The API key is never printed, committed or logged.
- Rows change only through `pnpm seed`, `restore:documents`, `restore:explanations`, `seed:full` and the batch steps' own writes; anything else is asked of Meinich first. Run `pnpm dump:explanations` before `pnpm seed`.
- `pnpm ingest`, a re-read and `seed:full` are never run on this machine. No dump is deleted and no container is stopped.
- Nothing about the labelled set's 845 companies but totals.
- No fourth row-committing test.
- No change to a phrase, the figure test, the phrase test, the digest or `promptHash`.
- No push and no PR before Meinich says yes.

## I/O & Edge-Case Matrix

| # | Scenario | Expected | Test that fails without the guard |
|---|---|---|---|
| 1 | About page, «Hva er målt» | Decision 1's sentence, whole | `test/about/about-page.test.ts` "each measurement sentence has each figure in its own place" (the sentence is added to its list) |
| 2 | 375 px, `ekskl` = a peer at index ≥ 8 | 9 cards before «Vis alle», the excluded card in the list's order, without pressing it | `e2e/peer-adjust.spec.ts` "an excluded peer past card 8 is shown on the phone without «Vis alle»" |
| 3 | 375 px, restore that card | Focus on its «Ekskluder», no card vanishes | the same spec, "restoring it keeps focus" |
| 4 | Phone list | One list in order; «Vis alle {n}» shows only when a non-excluded card is past 8 | `test/components/peer-list.test.ts` (updated: an excluded row at index 9 is in the HTML before the button) |
| 5 | Step-1 image | Apt reads snapshot.debian.org at a fixed time; the base images are pinned by digest | `test/ingest-image-pins.test.ts` "the Dockerfile reads apt from one snapshot and pins its bases by digest" |
| 6 | Same image, before and after | `tesseract --version` and `dpkg-query -W` equal; `ocr-image-check` gives the same expected JSON; the cache key is unchanged | CI `ocr-image-check`; the two listings in Implementation Notes |
| 7 | `checkPrimaryKey` (L15) | The export refuses a seed table whose key disagrees | `test/db/seed.test.ts` "the export refuses a seed table whose primary key disagrees with SEED_TABLES" |
| 8 | `/analyse/<spaced orgnr>/<tab>` (L58) | Redirects to the canonical tab, query kept | `test/analysis/view.test.ts` "a spaced orgnr on a tab redirects…"; `e2e/analysis-states.spec.ts` |
| 9 | consistency JSON (L110) | Python writes and TS reads one fixture | `ingest/tests/test_consistency_contract.py`; `test/ocr-sm2.test.ts` "parseConsistency reads the contract fixture" |
| 10 | SIGTERM to step 1 (L137) | `run.step1` ended with `Terminated`, exit 143 | `ingest/tests/test_run_record.py::test_sigterm_ends_record` |
| 11 | `SPREAD_SQL`, document-run counts (L163, L171) | Run on rolled-back rows | `test/db/fingerprint-spread.test.ts`; `test/db/document-run-counts.test.ts` |
| 12 | A `sample` classification (L210) | Read as none by `SUBJECT_SQL` and `CANDIDATES_SQL` | `test/db/peers.test.ts` "a sample classification is not read" (subject and candidate) |
| 13 | 23503 from the COPY (L553) | `MissingCompanies(undefined)` | `test/db/restore-explanations.test.ts` "a 23503 from the insert itself …" |
| 14 | Page group (L558) | The page and the db test call one `peerGroupsAt` | `test/explanation-boundary.test.ts` "the page assembles its group through peerGroupsAt" |
| 15 | `seed:full --documents bad.json` (L599) | Refused before `pnpm seed` | `test/seed-full.test.ts` "a malformed --documents list is refused before pnpm seed" |
| 16 | `restore:documents` real path (L229) | The count query, the derive command and its exit mapping each tested | `test/db/restore-documents.test.ts` "the count query reads the four tables"; `test/restore-documents.test.ts` "runs scripts/derive.ts with this Node" and "a signal or spawn error is exit 1" |

## Decisions (Meinich, 2026-12-11, checkpoint 1)

1. **F1.** `about.measure.peers.labeller` becomes, word for word, and `test/about/about-page.test.ts` holds the whole sentence:
   > «Et utvalg av parene er merket av én person, bare ut fra selskapenes beskrivelse og nettside. For resten av parene følger merkingen av hvert selskaps viktigste inntektsmodell, som språkmodellen ChatGPT fylte ut og den samme personen gikk gjennom og godtok. For disse parene er klassifiseringen altså målt mot ChatGPTs vurdering. Ingen annen person har merket settet, så merkingen er ikke kontrollert mot en annen persons vurdering.»

   The model is named as FR-70 (`prd.md:440`) and `analysis/labelled-set/README.md` name it; «Ingen annen person» keeps the sentence from contradicting itself. It holds no digit; `MEASUREMENT` and the rest of «Hva er målt» are unchanged.
2. **FR-17.** n in «Vis alle {n}» stays the total (`rows.length`), as on the desktop. An excluded card past card 8 is always shown, in the list's order, in one client list using the desktop's rule (`index >= limit && !excluded`); the hidden rest stays out of the HTML (Story 2.7). Restoring a card past 8 opens the list first (`openOnRestore`). `MAX_EKSKL` is unchanged.
3. **L73.** apt reads `snapshot.debian.org` at the timestamp whose packages equal the current image's, with `Check-Valid-Until: no`; the `uv` and `python` bases are pinned by digest. Shown unchanged by identical `tesseract --version` and `dpkg-query -W` before and after, `ocr-image-check` against the same expected JSON, and the cache key (upstream versions only). The PR states the step-1 image's build time in CI before and after. If it becomes much longer or unstable, the fallback is to record the package set (`dpkg-query -W`) and have CI check it; that switch is said to Meinich first. No ingest, no re-read.
4. **L608.** Closed with its reason (pnpm 12's notifier is in its native binary; corepack downloads only a missing pnpm; a run with empty state refused nothing; `CI=true` alone would hide it). Insurance: `npm_config_update_notifier=false` in `NO_EGRESS` (`playwright.config.ts`). Corepack's network is **not** turned off: a fresh clone must be able to download pnpm.
5. **L229.** Tested within the three-committing-tests rule: the count query in a rolled-back `test/db` case; the derive command and its exit mapping as unit tests; `restoreInto` is already tested rolled back. Still untested end to end, and said in `deferred-work.md` when the entry closes: the CLI's own wiring (`loaderDb`'s `sql.begin` around `restoreInto` with a real `loader` connection, and a real `pnpm derive` spawned and run to its end), exercised only by hand in step 7.
6. **L612.** The header of `test/no-egress.mjs` is corrected to name what it patches and to say that `dns.resolve*` and `dns.Resolver` are not patched, and why (a DNS query reaches no register or model host; the connect after it is refused).
7. **L159.** Closed once L137 is in: `docker stop` sends SIGTERM, step 1 ends its record, and the runner derives as after any non-zero step 1. SIGKILL (`docker kill`, the OOM killer) cannot be caught: the record then stays open, which `pnpm seed` already prints as "not ended", and derive does not run until the next `pnpm ingest`, `restore:documents` or `pnpm derive`.
8. **L599.** Before `pnpm seed`, only the list's form can be checked (orgnr, years, duplicates, as `read_document_list` refuses a malformed list); whether a company is stored and covered depends on the database after the seed and the plain ingest, so that check stays where it is, and the README says so. The form check is a step-1 mode `--check-list <file>` that runs `read_document_list` only, with no database and no derive, called by `seedFull` before the dump and `pnpm seed`. (Considered and not chosen: calling `read_document_list` on the host through `uv run`, which needs no new mode but makes uv a prerequisite of `seed:full`, where the README makes it one of the tests only.)
9. **Scope.** The spec stays whole; implementation goes to subagents per area, each prompt carrying the start prompt's rules (d).

</frozen-after-approval>

## Code Map

- `src/messages/nb.json:338` -- `about.measure.peers.labeller`; `src/components/about-body.tsx:162` renders it
- `test/about/about-page.test.ts:98–120` -- the measurement-sentence list (8 today) the new sentence joins
- `src/components/analysis/peer-list.tsx:70–72` `isRestRow`; `:171` n; `:216` `openOnRestore`; `:238–270` `PeerCards`
- `src/components/analysis/show-all-toggle.tsx` -- renders the rest only when open (Story 2.7: no doubled payload); open state `peerChange.showAllBand`
- `src/components/analysis/list-limits.ts` -- `PHONE_CARDS` 8, `DESKTOP_ROWS` 20; the place for one shared `isRest(row, index, limit)`
- `src/components/analysis/peer-card.tsx:92`, `peer-action.tsx:59–70` -- `openOnRestore`, the cap
- `e2e/peer-adjust.spec.ts:293` (the desktop's excluded row past 20, the model for row 2), `:312–330`; `e2e/peers.spec.ts:432–435` (8 cards → 9)
- `ingest/Dockerfile:9–19` -- the bases by tag; apt `tesseract-ocr=5.5.0-1+b1 libtesseract5=5.5.0-1+b1` from the live mirror
- `.github/workflows/ci.yml:138–143` `ocr-image-check`; `ingest/src/peerless_ingest/image_check.py`; `ocr.py:59–75` the version report
- `playwright.config.ts:41–45, 95–109`; `test/no-egress.mjs:1–12` (the header)
- `scripts/seed-export.ts:107` `checkPrimaryKey`, called from `copyOut:127`
- `src/url/analysis-state.ts:173` `compactOrgnr`; `src/analysis/view.ts:197, :238`; `test/url/analysis-state.test.ts:89` ("without the flag" stays)
- `analysis/ocr/consistency.py:131–175`; `scripts/ocr-sm2.ts:129` `parseConsistency`
- `ingest/src/peerless_ingest/run.py:1636` `main`, `:1705` `except BaseException`; `ingest/tests/test_run_record.py:421`
- `scripts/fingerprint-spread.ts:52` `SPREAD_SQL`; `scripts/document-run-counts.ts:332–371` (to `readDocumentRun`)
- `src/server/analysis.ts:124, :303` -- `and not cl.sample` in the ON clause; `test/db/peers.test.ts:270`
- `scripts/restore-explanations.ts:248–257`; `test/db/restore-explanations.test.ts` `dumpOf`
- `src/components/analysis/analysis-page.tsx:133–145, :169` `groupAt` → `peerGroupsAt` in `src/analysis/shown-group.ts`; `test/db/explanation-default.test.ts:44–48`
- `scripts/seed-full.ts:181–186`; `ingest/src/peerless_ingest/run.py:1591` `read_document_list`; `scripts/run-ingest.ts`
- `scripts/restore-documents.ts:194–222` `loaderDb`, `runDerive`
- `src/explanation/phrases.ts:14` -- comment only. `promptHash` (`scripts/explain/request.ts:131`) hashes the prompt, the settings and the legend, so the change affects no digest and no stored text.
- `deferred-work.md` -- the retro's L-numbers are the entries' lines before the retro's routing commit. Their lines now are 18, 66, 83, 122, 153, 176, 181, 191, 231, 251, 576, 582, 624, 634 and 639.

## Tasks & Acceptance

**Execution:**
- [ ] `ingest/Dockerfile`, `test/ingest-image-pins.test.ts` -- the snapshot and the digests; build and compare (L73)
- [ ] `playwright.config.ts` -- `npm_config_update_notifier` in `NO_EGRESS`; `deferred-work.md` (L608)
- [ ] `src/messages/nb.json`, `test/about/about-page.test.ts` -- F1
- [ ] `list-limits.ts`, `peer-list.tsx`, `show-all-toggle.tsx`, `peer-card.tsx`, their unit tests and `e2e/peer-adjust.spec.ts`, `e2e/peers.spec.ts` -- FR-17
- [ ] the tests and fixes of L15, L58, L110, L137, L163, L171, L210, L553, L558, L599 and L229, one commit each or a few grouped by area
- [ ] `test/no-egress.mjs` header (L612); `src/explanation/phrases.ts:14`
- [ ] `deferred-work.md`: each of the 15 entries closed with its commit or reason; AGENTS.md where a script, mode or test it names changes
- [ ] the PR: `Closes #113`, `Closes #111`; payload per tab after gzip; "Planning documents:"

**Acceptance Criteria:**
- Given the 15 entries, when the story is done, then none is open, and each was fixed with a test or closed with its reason.
- Given the full verification in AGENTS.md's order, when it runs, then every step passes and `git status seed/` is clean.

## Spec Change Log

## Implementation Notes

## Review Triage Log

## Verification

**Commands:**
- `pnpm check:pins`, `pnpm check:env`, `pnpm lint`, `pnpm typecheck`, `pnpm test --maxWorkers=2` -- clean
- `pnpm dump:explanations`, `pnpm seed` twice, `pnpm seed:export` -- `git status seed/` clean
- `pnpm test:db`, `pnpm test:ingest`, `pnpm build`, `pnpm check:routes`; e2e one project at a time; step 7 -- green
- `docker build` of `ingest/` before and after -- `tesseract --version` and `dpkg-query -W` identical; build time in CI before and after, in the PR
