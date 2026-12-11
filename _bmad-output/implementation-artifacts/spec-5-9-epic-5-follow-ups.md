---
title: 'Story 5.9: Epic 5 follow-ups'
type: 'chore'
created: '2026-12-11'
status: 'done'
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
- [x] `ingest/Dockerfile`, `test/ingest-image-pins.test.ts` -- the snapshot and the digests; build and compare (L73)
- [x] `playwright.config.ts` -- `npm_config_update_notifier` in `NO_EGRESS`; `deferred-work.md` (L608)
- [x] `src/messages/nb.json`, `test/about/about-page.test.ts` -- F1
- [x] `list-limits.ts`, `peer-list.tsx`, `show-all-toggle.tsx`, `peer-card.tsx`, their unit tests and `e2e/peer-adjust.spec.ts`, `e2e/peers.spec.ts` -- FR-17
- [x] the tests and fixes of L15, L58, L110, L137, L163, L171, L210, L553, L558, L599 and L229, one commit each or a few grouped by area
- [x] `test/no-egress.mjs` header (L612); `src/explanation/phrases.ts:14`
- [x] `deferred-work.md`: each of the 15 entries closed with its commit or reason; AGENTS.md where a script, mode or test it names changes
- [ ] the PR: `Closes #113`, `Closes #111`; payload per tab after gzip; "Planning documents:"

**Acceptance Criteria:**
- Given the 15 entries, when the story is done, then none is open, and each was fixed with a test or closed with its reason.
- Given the full verification in AGENTS.md's order, when it runs, then every step passes and `git status seed/` is clean.

## Spec Change Log

- **2026-12-11, the BMAD session, from the review's blind hunter.** Two places in the spec name the wrong file.
  - I/O row 4 names `test/components/peer-list.test.ts`. The test is `test/analysis/peer-list.test.ts`, with `test/analysis/show-all-toggle.test.ts` beside it.
  - The Code Map puts `peerGroupsAt` in `src/analysis/shown-group.ts`. It lives in `src/analysis/peer-groups.ts`, because `DEFAULT_BAND` comes from `explanation-payload.ts`, which imports `shown-group.ts`, and putting it there would make an import cycle.
  - The frozen row is left as written. This entry is the correction. Nothing in the intent changes.
- **2026-12-11, after the merge of PR #114, Meinich decided (issue #115).** Decision 1's sentence is changed. The text the user sees no longer names the model, but it still says that a language model filled in the revenue models. `about.measure.peers.labeller` now reads, word for word:
  > «Et utvalg av parene er merket av én person, bare ut fra selskapenes beskrivelse og nettside. For resten av parene følger merkingen av hvert selskaps viktigste inntektsmodell, som en språkmodell fylte ut og den samme personen gikk gjennom og godtok. For disse parene er klassifiseringen altså målt mot en annen språkmodells vurdering. Ingen annen person har merket settet, så merkingen er ikke kontrollert mot en annen persons vurdering.»
  - Why: the About page is for users, and the model's name adds nothing for them there. The fact that a language model did the labelling, and that those pairs are measured against another model's judgement, still stands on the page.
  - The PRD (`prd.md:440`, `:1238`), `epics.md`, the technical note, `analysis/labelled-set/README.md` and the measurement report keep naming ChatGPT. They document the measurement, and they are unchanged. Decision 1's own text is left as written. This entry records the change.
  - `test/about/about-page.test.ts` holds the new sentence character for character. The phrase-test guard's five expected hits for the sentence (`test/explanation/phrase-test.test.ts`) are unchanged and pass as they stand.

## Implementation Notes

## Review Triage Log

Review pass 1 (2026-12-11): three reviewers, blind hunter (BH), edge-case hunter (EC) and verification gap (VG), on the diff c60b499..688fc0e.

| # | Finding | Verdict | Route |
|---|---|---|---|
| 1 | The snapshot timestamp is held only by its form. Another timestamp with another libpng passes every test and changes the OCR cache key (VG) | medium. Pre-verified; `test/ingest-image-pins.test.ts` checks only `\d{8}T\d{6}Z` | patch: assert `20261019T180000Z` exactly |
| 2 | seed:full calls a failed `--check-list` (for example Docker not running) "not a well-formed document list" (VG, EC) | low. `seed-full.ts:193` reports every non-zero exit that way | patch: tell a refused list apart from a check that did not run |
| 3 | A SIGTERM that comes while the record is started or ended, inside `_end_run_after_error`, or mid-query on the connection, can leave the record open. The docs say flatly that it is ended (VG, EC ×3, BH) | medium. The handler covers the whole `with` block, and the record writes are not masked | patch: the docstring, AGENTS.md and deferred-work say which windows remain. Hardening goes to defer |
| 4 | `--check-list` does not check a dirty `ingest/` or the reader commit, which a `--documents` run refuses after `pnpm seed` (EC) | low. Already true before 5.9; decision 8 covers the list's form only | defer |
| 5 | Percent-encoded digits (`%38%31…`) are not marked compacted (EC) | low. Unlikely to meet in use; the fix adds a path | reject |
| 6 | The duplicated `vurdering` hit in `phrase-test.test.ts` (EC) | false. The word is in the sentence twice, and the guard compares the hits per occurrence; it passed with both and failed with 89 instead of 92 | reject |
| 7 | `sprint-status.yaml` still says in-progress while the spec is in-review (BH) | low | patch: 5-9 to `review` in the same commit |
| 8 | Two places in the frozen spec name the wrong file, and the Spec Change Log is empty (BH) | low | patch: Spec Change Log entry |
| 9 | One task is still unchecked (BH) | low | patch |
| 10 | A spaced orgnr with an unknown tab redirects to Oversikt with no notice (BH) | medium. A silent fallback; without spaces the notice is shown | patch: no redirect when the URL fell back |
| 11 | The new db tests run the scripts' queries as the owner, so a missing grant passes (BH) | medium. The scripts run as `reader` and `loader` | patch: `set local role` |
| 12 | `--check-list` never ran in the built image (BH) | low, settled. The BMAD session ran it in `peerless-ingest:verify` with `--network none` and the list mounted read-only: `seed/document-run.json` gives exit 0 ("well-formed … 535 companies"), a year 2019 gives exit 2 ("every year must be an integer within 2021–2025"). The README should say that seed:full builds the image first | patch: README |
| 13 | The base-image digests may be amd64 only (BH) | false. `docker buildx imagetools inspect` shows both digests as `application/vnd.oci.image.index.v1+json`, a multi-platform index | reject |
| 14 | AGENTS.md says "a Docker image pinned by tag"; http instead of https for the snapshot (BH) | low | patch: the AGENTS.md wording, and a sentence on http (apt checks the signature against the keyring) |
| 15 | L229 is marked resolved although a remainder is untested (BH) | false. Decision 5 (Meinich) accepts that remainder and asks for it to be stated when the entry closes, and it is | reject |
| 16 | The payload is measured only on the first load, not on navigation (BH) | false. The first load's HTML carries the RSC payload (`self.__next_f`), so the cards' strings are counted in it | reject |
| 17 | The e2e excludes index 20, past both limits, and never 8–19, which only the phone hid (BH) | medium. Row 2's new case is not exercised in e2e | patch: an index between 8 and 19 |
| 18 | The new phone test does not check 320 px (BH) | low | reject (unlikely to break; `noSidewaysScroll` runs on 320 elsewhere) |
| 19 | The README does not say seed:full's exit code on a refused list (BH) | low | reject |
| 20 | `epic-5-context.md` still says 5.9 is backlog (BH) | low. A compiled context file | reject |

The two deferred entries (rows 3 and 4) are owned by Epic 6 (Meinich, 2026-12-11): both make the batch tools more robust, and neither is reached from a fresh clone.

## Verification

**Commands:**
- `pnpm check:pins`, `pnpm check:env`, `pnpm lint`, `pnpm typecheck`, `pnpm test --maxWorkers=2` -- clean
- `pnpm dump:explanations`, `pnpm seed` twice, `pnpm seed:export` -- `git status seed/` clean
- `pnpm test:db`, `pnpm test:ingest`, `pnpm build`, `pnpm check:routes`; e2e one project at a time; step 7 -- green
- `docker build` of `ingest/` before and after -- `tesseract --version` and `dpkg-query -W` identical; build time in CI before and after, in the PR

### Area A: L73, L608, L612, phrases.ts (commits c1dbded, 0767e5f)

- **Row 5 (the image pins):** the guard was taken out twice.
  - With the Dockerfile reverted to HEAD, `test/ingest-image-pins.test.ts` fails on the `FROM` lines: `expected [ …(2) ] to deeply equal [ Array(2) ]` (`+ "FROM python:3.14.7-slim-trixie"`, line 36).
  - With only the sources block removed, it fails with `expected [] to have a length of 2 but got +0` (line 42).
- **Row 6 (the reading is unchanged):** the before image is `peerless-ingest:local` (apt layer 2026-10-19). The after image is `peerless-ingest:snapshot`, built from snapshot `20261019T180000Z`.
  - `dpkg-query -W; tesseract --version` gives 167 lines in both, with the same sha256 (636742e6…) and an empty diff.
  - Two other timestamps were tried in a dry run, and both differ: 20260918T000000Z (libcurl4t64, libexpat1, libpng16 deb13u5) and 20261211T000000Z (libbrotli1, libfreetype6, krb5, libnghttp2).
  - Today's live mirror differs in 7 packages.
  - The parts of the cache key that come from the image are identical in both images: the version report's sha256, the traineddata sha256 and PyMuPDF 1.28.2.
  - `image_check` on the new image prints `matches` for both fixtures, and both are cache hits.
- **The bases:** `python@sha256:51dafde8…` is the base the local image was built from. `uv@sha256:2bb3ebca…` gives uv binaries with the same sha256 as before.
- **Local build times** (`--no-cache`, bases already pulled): 39 s with the snapshot (apt 19.4 s), against 33 s from the live mirror (apt 15.4 s). The CI times before and after go in the PR.
- **L608:** `npm_config_update_notifier: 'false'` is added to `NO_EGRESS`. No test holds `NO_EGRESS`'s contents, so this is insurance only, as decision 4 says.
- **Not asked for:** the `NO_EGRESS` comment in `playwright.config.ts` claimed "every socket and name lookup", the same claim as L612. It was corrected together with the header of `test/no-egress.mjs`.

### Area B: F1 and FR-17 on the phone (commits d3ed85d, c83cf54, a226eb8)

- **Row 1:** with `nb.json` set back to HEAD, the test fails: `× each measurement sentence has each figure in its own place` … `AssertionError: Et utvalg av parene er merket av én person, …: expected '<section aria-labelledby="maling" …' to contain '>Et utvalg av parene …'`.
- **Row 2:** with `isRest(row, index, PHONE_CARDS)` replaced by `index >= PHONE_CARDS` and the app rebuilt, two tests fail:
  - `✘ e2e/peer-adjust.spec.ts:320 › an excluded peer past card 8 is shown on the phone without «Vis alle»` fails with `toHaveCount … Expected: 9  Received: 8`;
  - `:335` fails too, with `element(s) not found`.
- **Row 3:** with `openOnRestore={null}` and the app rebuilt, `:320` passes and `✘ :335 › restoring it keeps focus` fails: `toHaveAccessibleName … Expected: "Ekskluder FDVHUSET AS" … element(s) not found`.
- **Row 4:** with the same swap, three vitest tests fail:
  - `× shows 8 cards and every excluded card on the phone …` (`expected [ 'P0 AS', … (5) ] to deeply equal [ … (6) ]`);
  - `× shows no "Vis alle" when every card fits`;
  - `× is closed at another band` (`show-all-toggle.test.ts`).
- **Not asked for:**
  - The new sentence adds three hits to the false-refusal guard's exact hit list in `test/explanation/phrase-test.test.ts`: `rank_word_outside_slot` «viktigste», `meta_text` «beskrivelse», and a second `meta_text` «vurdering». Without them the guard failed with `expected [ … (92) ] to deeply equal [ … (89) ]`.
  - Only the expected list changed. No phrase and no matcher changed.
  - The phone list's id is now `sammenlignbare-kort` (it was `flere-sammenlignbare`; no test used the old id).
- **Payload**, initial HTML gzip -9 against HEAD 0767e5f, which has no UI change against `main`:
  - Peers: demo A 56 531 → 55 037 (−1 494), demo B 42 915 → 41 298 (−1 617). The first 8 cards now travel as strings.
  - About page: 7 022 → 7 140 (+118).
  - Oversikt, Nøkkeltall and Verdi (A, B): 0 to +4 (noise).
  - Demo C, every tab: 4 592 → 4 594.
- **E2e:** `--project=chromium e2e/peer-adjust.spec.ts e2e/peers.spec.ts` passed 56/56, with no memory stop.
- **Database:** before, `register.explanation` held 4 611 rows. `pnpm dump:explanations` wrote nothing because the table equals `.local/explanation-dumps/20261204T081007Z`. Then `pnpm seed` ran: 4 541 explained and 32 failed rows loaded, 0 withheld.

### Area C: the TypeScript and database entries (commits 636ea24, 2939f53, 964547e, 0f88db5, d9138dd, 2fb7c80, 60dd6ca, a210487)

- **Row 7 (L15):** with `await checkPrimaryKey(sql, table)` commented out, the test fails with `AssertionError: expected undefined to be an instance of SeedRefusal`. A first version failed only on a later allow-list refusal. The test now copies the committed allow-list into its scratch root, so without the guard the export goes through.
- **Row 8 (L58):**
  - Without `|| orgnrCompacted` in the covered branch, four tests fail: `× a spaced orgnr on a tab redirects to the canonical tab, query kept: oversikt|peers|nokkeltall|verdi` (`- "fane": null, + "fane": "oversikt"`).
  - Without it in the branch with no tabs, three tests fail (uncovered, no filing, not an AS).
  - With `orgnrCompacted: false` hard-coded, eight tests fail.
  - E2e with both guards removed and the app rebuilt: `✘ e2e/analysis-states.spec.ts:45` and `✘ :214`, `Expected: 307 Received: 200`.
- **Row 11, L163:** four breaks, each caught.
  - asc instead of desc fails with `[ 'reconciled', '2024000' ]` against `'2025000'`.
  - Without the role filter: `length of 1 but got 2`.
  - Without the industry filter: `length of 1 but got 319`.
  - The lateral join on the document: `got 2`.
- **Row 11, L171:** `readDocumentRun` was extracted unchanged. Five breaks, each caught.
  - The documents query not limited: `deeply equal` fails.
  - The columns query not limited: `length of 2 but got 4`.
  - `digits_pass_fields::text`: `expected false to be true`.
  - The fingerprints query not limited: `deeply equal` fails.
  - The engine filter: `expected 2 to be 1`.
- **Row 12 (L210):**
  - With the fix only in the candidate query: `+ "subjectSample": "konsulent"`.
  - With the fix only in the subject query: `+ "candidateSample": "konsulent"`.
- **Row 13 (L553):** without the 23503 mapping, the test fails with `expected PostgresError: insert or update on table … to be an instance of MissingCompanies`.
- **Row 14 (L558):** `peerGroupsAt` lives in `src/analysis/peer-groups.ts`, not in `shown-group.ts`. `DEFAULT_BAND` comes from `explanation-payload.ts`, which imports `shown-group.ts`, so putting it there would make an import cycle.
  - With the page set back to its `groupAt` closure, `× the page assembles its group through peerGroupsAt` fails.
  - With `standard()` at band 1, `explanation-default` fails on demo A's digest (`7fff558c…` against `97a48eaf…`).
- **Row 16 (L229):** `restoreCounts`, `deriveCommand` and `deriveExit` are exported. Five breaks, each caught.
  - Classification counted as fingerprints: `- "fingerprints": 1, + 2`.
  - The document counted as columns: `- "columns": 4, + 3`.
  - The path `derive.mts`: `deeply equal` fails.
  - `status ?? 0`: `expected +0 to be 1`.
  - A spawn error mapped to 0: `expected +0 to be 1`.
- **Not asked for:**
  - The L58 e2e first asserted the notice with `toHaveCount(0)`. The status region is always rendered, so it now asserts `toHaveText('')`.
  - A spaced orgnr together with an unknown tab on a covered company lands on Oversikt with no tab notice. A comment in `view.ts` says so.
- **Memory:** the full `pnpm test:db` was stopped for low memory and was not retried. Each changed db file passed on its own. The full run belongs to the final verification.

### Area D: the Python entries (commits 248354c, 25eae96, 7fb1304)

- **Row 9 (L110):** both sides of the contract fail when their side breaks.
  - Python: with `column_entry` writing `"status"`, `test_report_functions_write_the_contract_fixture` fails (`-          "column_status": "reconciled",`).
  - TS: with `parseConsistency` reading `c.status`, `× parseConsistency reads the contract fixture` fails (`column_status must be a string`).
  - `pnpm analysis:sm2` changes only the "Generated" line of `ocr-sm2.md`. The file was restored afterwards.
- **Row 10 (L137):**
  - With the handler not installed, the test fails: `AssertionError: SIGTERM did not stop the run`.
  - With the previous handler not restored, it fails: `assert <Handlers.SIG_IGN: 1> is <function … stand_in>`.
  - The test uses `signal.raise_signal`, which runs the Python handler on Windows too.
- **Row 15 (L599):** each of the three guards fails when removed.
  - Without the check in `seedFull`: `× a malformed --documents list is refused before pnpm seed` (`expected +0 to be 2`).
  - Without the runner's branch: `× --check-list runs no derive` fails.
  - Without the step-1 branch: `test_check_list_mode_opens_no_connection` fails (`assert 2 == 0`).
- **Not asked for:**
  - `.gitattributes` gets `test/fixtures/ocr-consistency/** -text`, because the Python test compares bytes and autocrlf would change them.
  - A second Python test holds the committed `ocr-consistency-2026.json` to the contract form.
  - A second SIGTERM is ignored while the record is written.
  - The check-list container runs with `--network none`.
  - Six `seed-full` order expectations now start with `ingest --check-list`.
  - README and AGENTS.md describe `--check-list` (now five step-1 arguments) and the SIGTERM record.
- **Checks run:** 396 step-1 tests on the host, lint and typecheck. No rows were changed.

### Full verification (HEAD 688fc0e, AGENTS.md steps 1–7, all pass)

1. pins, env, lint and typecheck: clean.
2. `pnpm test --maxWorkers=2`: 2950 tests passed.
3. `pnpm dump:explanations` refused, as expected, because the table holds 4573 seeded rows and the newest dump 4611. `pnpm seed` ran twice, each time 4541 explained, 32 failed and 0 withheld. `seed-state` reported the same state after both loads. `seed:export` left `git status seed/` clean.
4. `pnpm test:db`: 305 passed. `pnpm test:ingest`: 396 passed.
5. Build and `check:routes`: pass.
6. E2e: chromium 238 passed, db-down 12 passed, synthetic 44 passed. No run stopped on memory.
7. Restores:
   - `restore:explanations` inserted 38 rows and skipped 4573. Each (sample, status) group matches the manifest in count and md5.
   - `explain --plan --all`: unchanged 4541, failed_unchanged 32, withheld none, would send 0, 0 companies outside the manifest.
   - `restore:documents`: derive wrote 2537 fingerprints.

The step-1 image was built (from cache) and passed `ocr-image-check`.

### Review fixes (pass 1)

- **Row 1** (cd19155): `test/ingest-image-pins.test.ts` now holds `20261019T180000Z` itself. With the Dockerfile at 20260918T000000Z it fails: `expected [ '20260918T000000Z', …(1) ] to deeply equal [ '20261019T180000Z', …(1) ]`. The Dockerfile gives the reason for http, which is the signature check against the keyring.
- **Rows 10 and 11** (5561b5b): the covered branch no longer redirects a spaced orgnr when the URL fell back.
  - With the old condition, five tests fail. One is `× a spaced orgnr with an unknown tab is not redirected and keeps the notice` (`- "notice": true … + "notice": false`).
  - `SPREAD_SQL` and `readDocumentRun` now run under `set local role reader`, and `restoreCounts` under `loader`.
- **Rows 2, 3 and 12** (58b1392):
  - seed:full says "the list check did not run (exit N)" when step 1 never started. With that branch forced false, the new test fails.
  - `run.py` and AGENTS.md name SIGTERM's open windows.
  - The README says the list check builds the image first.
- **Row 14** (7bb7802): AGENTS.md says the bases are pinned by digest.
- **Row 17** (12534b3): the phone e2e excludes peer index 9.
  - With the phone's `isRest` removed, `✘ :322` fails (`Expected: 9 Received: 8`) and so does `✘ :337` (`element(s) not found`).
  - Restored, the spec passes 28/28.
- **After the fixes:** lint and typecheck are clean, and `pnpm test` passes 2952 tests.
- **Deferred:** rows 3 (the hardening) and 4 are new entries in `deferred-work.md`.
