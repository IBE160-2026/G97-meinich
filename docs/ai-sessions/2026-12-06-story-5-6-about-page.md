# Story 5.6: "Slik fungerer Peerless" in full

**Date:** 2026-12-06 – 2026-12-07
**Tool:** Claude Code (Opus 5.5). Two BMAD sessions built the story: the first (transcript `65e2011a-cfb7-49a3-994c-de3bb063af83`) wrote the spec, built the page and stopped when chromium e2e ran out of memory. The second (this file's author) made Meinich's copy decisions, fixed what e2e found, showed the remaining guards failing, ran step 7 and a four-layer `bmad-code-review` in subagents (Blind Hunter, Edge Case Hunter, Verification Gap, Acceptance Auditor). A separate review session read the branch and the e2e results and wrote several of the prompts.
**Story / issue:** #108, Story 5.6 (FR-72; UX-DR35, UX-DR64, UX-DR66)
**Result:** branch `story/5.6-about-page`, commits `dc22f16`..HEAD; PR [#109](https://github.com/IBE160-2026/G97-meinich/pull/109).

## Goal

Make `/slik-fungerer-peerless` say how peers are chosen, where AI is used, what was measured, what the product cannot do and how old the data is (FR-72). Every measurement figure is held to a line of its committed report. «Kilder og lisens» stays byte for byte.

## Prompts that mattered

Meinich pasted every «Fra meg:» prompt. The review session wrote several of them and stated the facts in them with where it read them. They go into `docs/ai-prompts.md` when that section is added.

- **2026-12-06, first session:** the spec with ten decisions at checkpoint 1, then the build in logical commits. It stopped before e2e (chromium stopped on low memory) and left seven questions.
- **2026-12-07, this session, Meinich's answers:**
  - «Treffsikkerhet» becomes «dekning».
  - The OCR sentence carries no number, and a test holds it to the report's 0.
  - The fingerprint sentence ends «I denne versjonen er trinnet slått av.», since stopping stage 4 was his decision.
  - The small-company limitation says a company can get fewer or no peers.
  - The VAT sentence loses the file path.
  - The copy beyond the spec is accepted.
  - Row 5's space before a unit goes in the Spec Change Log.
  - Each copy change is checked against the figure and phrase tests' expected lists.
  - Stop before e2e, which Meinich runs himself.
- **2026-12-07, after e2e on `9e7a0b6`:** two failures, both `e2e/about.spec.ts:37` at 375 and 320 px, `#kilder` not focused after the footer link. The review session diagnosed it: `next/link` on the same page and `FocusManager` on pathname. It also pointed out that the fault was on `main` before the story. Meinich's decision: fix the code, not the test, without changing focus on a tab change or other navigation.
- **2026-12-07, after e2e on `1adc69a`:**
  - chromium 232 passed, synthetic 44 passed.
  - db-down timed out once on `/analyse/922425620/oversikt?band=x`, and took 28,2 s on a rerun. The review session pointed out that CI for PR #107 already took 18–19,5 s on those paths.
  - Meinich's instructions: not fixed here; recorded in `deferred-work.md` with an owner, and named in the PR under «found, not fixed».
  - Then step 7, the remaining guards, screenshots, review pass 1, these documents and the status commit, stopping before push.
- **2026-12-07, after review pass 1:**
  - On the seeded database at `9ba2deb`: `test:db` 287 and `test:ingest` 392 passed. On `.next` from `9ba2deb`: chromium 232 and synthetic 44 passed; db-down had the same timeout of `db-down.spec.ts:40`, after 30,1 s.
  - Meinich accepted Story 5.7 as the timeout's owner.
  - His decisions on the six copy rows (triage pass 1, rows 12–17):
    - the funnel's intro drops «, og hvert trinn tar bort selskaper som ikke passer»;
    - `peers.funnel.wholeBand` stands, since decision 1 requires it verbatim;
    - the filings sentence is narrowed to «Nøkkeltallene ble lest …», since only `register.filing.read_at` is read;
    - «tallene i den lenker til der Peerless har regnet dem ut»;
    - the front page's step title stands;
    - «På fanen Sammenlignbare».
  - He also replaced the BMAD session's result sentence with «Klassifiseringen endret presisjonen med {presisjon} og dekningen med {dekning}.», and asked that the swap test still fail.
- **2026-12-07, after e2e on `f1c80b9`:**
  - chromium 232, db-down 7, synthetic 44 passed; `db-down.spec.ts:40` passed this time.
  - Then step 7 again, these numbers in the session file and the spec, and a new section in session log 927.
- **2026-12-07, PR #109 and review pass 2:**
  - Open the PR with the verification, the review findings, «Planning documents:», «Found, not fixed» and the screenshots left for Meinich to attach.
  - Then the review session's GitHub review 6230011486, with 10 line comments. Fix the AI log's quote and the CI run in one docs commit.
  - Meinich's decisions: yes to FR-72's «not by instruction» as its own sentence, and yes to «hentet».
  - After chromium on `cb00caa`: step 7 again, pass 2 in the triage, these documents, and push.

## What came back, and what was done with it

- **Accepted:**
  - The copy decisions as one commit (`9e7a0b6`). The 0 left `MEASUREMENT` (14 figures), and `reportSaysNoMisreadReachedEngine` holds the sentence to the OCR report's headline, with probes. «dermed» replaces a second «derfor» in `about.limits.small`; the BMAD session's choice, said in the report.
  - The focus fix: `SectionLink` (`8bfca1f`) is a plain `<a>` on the page it links into and a `next/link` elsewhere. `FocusManager` is untouched, because Next.js fires no `hashchange` on a hash-only `Link` push. A fix there would have had to watch clicks or history on every page. Without the fix, the two tests failed with «inactive» on a build of the reverted footer. With it, all four tests in `e2e/about.spec.ts` passed.
  - Step 7, from dump `20261204T081007Z`, run twice with the same counts: before the step-4 rerun, and after the e2e on `f1c80b9`:
    - `restore:explanations` inserted 38 and skipped 4 573. md5 per group: full-run explained 4 541 `2ddd7225…`, full-run failed 32 `1f3b9f38…`, sample explained 36 `72d15b4e…`, sample failed 2 `b8607a20…`, total 4 611 `484f81d4…`, each equal to the manifest.
    - `explain --plan --all`: would send 0; unchanged 4 541; failed unchanged 32; none withheld by the checks; 0 companies outside the manifest.
    - `restore:documents`: documents 2 785, columns 5 556, fingerprints 2 537, classification rows 10 371.
  - The guards, each removed in its own build and only its test run:
    - **Row 2:** `SOURCES_ID` changed. "the footer and the popover links land on their sections" failed on the URL.
    - **Row 8:** the `try/catch` in `read()` removed; the page answered 500. Playwright's db-down readiness URL is the about page itself, so the project could not start. The server was started by hand under a temporary config that kept only the 3100 server. The test then failed on `expect(response.status()).toBe(200)`.
    - **Row 9:** the phone border removed (see below).
    - **Row 10:** `md:sticky` removed; failed with `static`.
  - Screenshots at 1280 (top, full, scrolled), 375 and 320 px are in `.local/screenshots/story-5.6/`, for the PR; there was no sideways overflow at any width. Their dates are the seed's: the documents' latest read is later after `restore:documents`, but on the same day.
- **Corrected, and how it was caught:**
  - **Row 9's test could not fail.** With the phone contents' border removed, "no horizontal scroll at 375 and 320 px" still passed: Tailwind's preflight gives every element `border-style: solid` at width 0. Caught by the BMAD session while showing the guard. The test now needs `border-top-width: 1px` (`8c2c0e0`), and fails with `0px` without the border.
  - **Review pass 1.** Findings are credited to their layers in the spec's Review Triage Log; 28 rows, nine fixed in code, tests or docs, two by Spec Change Log lines, six left as decisions for Meinich:
    - The page read «+2,967 pp høyere presisjon». `formatPercentagePointsFine` signs its value, and the copy added «høyere». Raised by three layers; fixed in `71acfb0`.
    - No test held which figure fills which placeholder. Raised by Verification Gap; fixed in `ea7cc40`; a swap now fails.
    - A figure was held to its report line, not its cell. Raised by Verification Gap and Blind Hunter; fixed in `6529580`: 32 in place of 17 now fails.
    - The data age hid dates read when no dataset tag was loaded (`23cea2b`).
    - The six copy rows went to Meinich. His decisions are in `8b44fb5` and the spec in `f1c80b9`. The figure and phrase tests' expected lists did not change, and the swap test still fails with the new result sentence (shown).
    - A wheel check that passed at any `scrollY > 0`; `Number()` on a count; a second `datasetTag`; AGENTS.md and `epic-5-context.md` behind the code.
- **Review pass 2** (the review session's review 6230011486; spec Review Triage Log, pass 2):
  - **Fixed after findings by the review session:**
    - The AI log quoted the replaced sentence «Endringen ble …». It now quotes Meinich's wording, and the test it names holds that (`1270026`). The entry was edited in place, against the AI log's own rule. The entry belongs to this PR and is not merged, and Meinich accepted that.
    - The session file gained the CI run (`1270026`).
    - Two copy points, by Meinich's decision (`cb00caa`):
      - «Regelen håndheves av testen, ikke ved å be språkmodellen om å følge den.» stands as its own paragraph after the figure test's sentence, which stays verbatim. FR-72 asks for «not by instruction».
      - «… datoen tallene ble hentet», as the analysis page writes it.
    - The figure and phrase tests' expected lists did not change.
  - **Checked, no change:** six comments were the review session's own checks. They covered the dataset subquery, the one `try`, `SectionLink`, the cell with «17 of 20», FR-72's pending state and the db-down figures.
  - **Raised by the BMAD session:** chromium for pass 2 was about to run on the database as step 7 left it. Meinich's terminal ran `dump:explanations` (nothing written) and `pnpm seed` first; the review session had missed it.
- **Rejected, and why:** the review rows marked false or low-rejected in the spec, each with its reason:
  - one failed read showing in both places is row 8 as specified;
  - the misreads' columns follow from the headline's 0;
  - the VAT path was Meinich's decision;
  - the literal oracles in two e2e tests are deliberate.
- **Found, not fixed:** `e2e/db-down.spec.ts:40` runs close to the 30 s limit. It timed out on `.next` from `1adc69a` and from `9ba2deb`, but not from `f1c80b9`. Recorded in `deferred-work.md` (`5df5569`), owner Story 5.7, accepted by Meinich on 2026-12-07.
- **An environment note:** `pnpm test:db` after step 7 failed `test/db/derive.test.ts` (1 419 against 2 537 fingerprints), because the local document rows were restored. Step 4 comes before step 7. The session dumped (no change: the table equalled `20261204T081007Z`), seeded twice and exported (`seed/` unchanged), and started `test:db` and `test:ingest` on the seed. Claude Code stopped that command on low system memory before it ended. Meinich then ran `test:db` (287) and `test:ingest` (392) on the seed, and step 7 was run again after the last e2e.
- **Rules kept:** no model call (`explain` ran only with `--plan`). Rows changed only through `pnpm seed`, `restore:explanations` and `restore:documents`. No orgnr, label or text of a labelled-set company in any document. No push.

## Verification at the end

- On `f1c80b9`: check:pins, check:env, lint, typecheck; 2 882 unit tests; build and `check:routes`.
- On the seed at `9ba2deb`: `test:db` 287 (28 files), `test:ingest` 392.
- E2e on `.next` from `f1c80b9`: chromium 232 (10,4 min), db-down 7 (1,3 min), synthetic 44 (2,0 min).
- On `cb00caa` (pass 2): steps 1–2 (2 882), build and `check:routes`; chromium 232 (7,9 min) after `pnpm seed`; then step 7 a third time, with the same counts.
- After the e2e, Meinich read with psql: `register.explanation` held 4 541 explained and 32 failed, no sample; `register.document` 1 595; no SYNTETISK company; 331 `document_figure_orgnrs`.
- Then step 7, with the counts above.

## Merge

- **CI:** green on `c478955` (run 47919625632, 19 min) and on the final head `0723eda` (run 47928207846, 19 min). Run 47919591144 on `4fa7ef6` was cancelled by the next push.
- **Review:** the review session drafted it and Meinich posted it on `c478955`, with ten line comments: https://github.com/IBE160-2026/G97-meinich/pull/109#pullrequestreview-6230011486. One asked for a change before merge, the AI log quoting a sentence the page no longer held; it was fixed in `1270026`, with the CI run in this file. Meinich decided both copy choices the review left to him, the FR-72 sentence «not by instruction» and «hentet» for «lest», in `cb00caa`. The triage is in the spec, pass 2.
- **E2e before merge:** chromium 232 passed on `.next` from `cb00caa`, after `pnpm dump:explanations` and `pnpm seed` (the BMAD session pointed out that the database stood as step 7 leaves it); db-down 7 and synthetic 44 on `f1c80b9`.
- **Merged:** PR #109 by Meinich, 2026-12-08 16:35:15 UTC, as `a814412`. Issue #108 is closed.
- `deferred-work.md`: the one entry from this story, the db-down time limit, is owned by Story 5.7 (Meinich, 2026-12-07).

## Links

- Spec: `_bmad-output/implementation-artifacts/spec-5-6-slik-fungerer-peerless-in-full.md` (Spec Change Log, Review Triage Log)
- Issue: #108
- PR: [#109](https://github.com/IBE160-2026/G97-meinich/pull/109). CI run [47919625632](https://github.com/IBE160-2026/G97-meinich/actions/runs/47919625632) on `c478955`: green, 19 min. Run 47919591144 on `4fa7ef6` was cancelled by the push after it.
- AI log: `docs/ai-log.md`, 2026-12-07 entry
- Session log: `.logs/christian-meinich/927-…`
