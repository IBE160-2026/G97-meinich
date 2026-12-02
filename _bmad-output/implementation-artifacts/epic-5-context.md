# Epic 5 Context: Prove it and make it runnable — measurement, demo seed and About page

<!-- Compiled from planning artifacts. Edit freely. Regenerate with compile-epic-context if planning docs change. -->

## Goal

Epic 5 turns v1 into something a sensor can trust and run. It measures the peer funnel layer by layer against an independent labelled set; that measurement switched funnel stages 4 and 5 off in v1. It commits a demo seed with three demo companies that shows every v1 feature within what the register's licence allows, behind a licence gate. It makes the final changes to what the explanation model is sent and the rules its text must pass, pays for one new full explanation run, has 30 of those texts read by a person and only then commits the explanations to the demo seed. It completes the "Slik fungerer Peerless" page and proves from a fresh clone that the README alone reaches a complete analysis with no keys. Stories 5.1, 5.2 and 5.4 are done. Remaining order: 5.5a, 5.5b, 5.6, 5.3 (cut first), 5.7 last.

## Stories

- Story 5.1: The labelled set (done)
- Story 5.2: Layer-by-layer measurement (done)
- Story 5.3: Embeddings — last, and cut first
- Story 5.4: The demo seed (done)
- Story 5.5a: The explanation input and the new full run
- Story 5.5b: 30 explanations read by a person, and the seed
- Story 5.6: "Slik fungerer Peerless" in full
- Story 5.7: Runs from a fresh clone

## Requirements & Constraints

- **Binding measurement results:** stage 5 (classification) was not kept (+2.967 pp precision, +1.422 pp recall, below the fixed 3 pp rule), and the fingerprint signal was switched off as well; no band was dropped. In v1 stages 4 and 5 are computed and stored but select nothing: `group` = `pool`, no peer is flagged, every match basis is "Kun bransje og størrelse", and the Peers tab shows stages 1–3 with its note. The fingerprint code, bands, stored fingerprints, classifications and `pnpm derive` stay unchanged so stage 2 can measure again. The ✦ marking appears only on the explanation.
- **Reports** go to `analysis/output/` with generation date and producing script, state no numeric target, and report totals only; nothing committed ties a fingerprint or label to a labelled-set orgnr.
- **Explanation input (5.5a):** every change that alters the payload digest, the prompt hash or the required-slot rule (R14) lands before one new full run, so the run is paid once and Story 5.5b reads the texts that ship. At the spec checkpoint, before code, each owned deferred-work item is decided with its counts (payloads whose digest changes, stored templates affected, failed rows reached; totals only) and classed as digest, prompt-hash, phrase-test or code-only change.
  - The "missing document" note is placed by the card itself, is not in what the model is sent, is never shown twice, and the phrase test still refuses a paraphrase of it; the phrase-test change comes with its own known-bad and known-good cases and is not a weakening.
  - The page and `pnpm explain` build the default analysis through one function, or a test holds their digests equal for demo A and B.
  - `CENTRAL` in the plan is re-measured per payload kind from the previous full run's stored batch results, with no model call, before the new `--plan`.
  - `pnpm explain --plan` counts the stored explained rows the current figure and phrase tests would withhold.
  - The full run needs Meinich's yes to the ceiling `--plan --all` prints. Afterwards every 62.100 default group has a stored text, a failure in step 2's run record, or a counted reason, and no stored text fails either test. Abbreviations before an upper-cased slot are counted over the new templates and the rule changed if any is found.
  - Nothing that changes the prompt, the slot texts or R14 may be left for 5.5b. One was: the profit fragment's «ligger {{driftsmargin.retning}} med {{driftsmargin.egen}}», found in the review of PR #103 and moved to 5.5b by Meinich at the merge (2026-12-02).
- **Explanation review and seed (5.5b):** first the profit fragment is rewritten, a phrase-test reason refuses a direction slot followed by «med» and a value slot, and a new full run is made after Meinich's yes to its ceiling. Then 30 stored texts from that run are drawn at random (draw seed recorded) and read by a person; the result (texts read, problematic phrasing, whether texts add anything over a fixed template, what was done) is recorded in `docs/ai-sessions/`. Missed recommending phrasing is measured over every stored template before it joins the phrase list; texts it hits are regenerated under the same prompt or withheld, and the 30 pass afterwards. Then `pnpm seed:export` writes the stored explanations (never a `sample` row) into the demo seed; `pnpm seed` loads them with the figure test, phrase test and digest check passing, refuses a `sample` row, and inserts no row whose analysis names nothing; export and load round-trip. The seed load time with explanations is measured and stated for 5.7.
- **About page (5.6):** builds on "Kilder og lisens" and its document-figure paragraph as 5.4 left them, adding a table of contents and sections: the five funnel stages in plain language without formulas, stating stages 4 and 5 were measured and switched off; where AI is used (classification stored only, the explanation) with the exact sentence "En automatisk test sjekker hver lagrede forklaring mot tallene Peerless har regnet ut. En tekst med et tall som ikke finnes i beregningen, kommer ikke gjennom testen og tas ikke med."; SM-1 and SM-2 figures read from committed reports (a test fails on a figure with no report), otherwise "Målingen pågår. Resultatene publiseres her når de foreligger."; limitations (VAT in receivable days, cost-line classification, FTEs from the notes, the `smaaForetak` limit, only 62.100 covered); data age.
- **Embeddings (5.3):** batch-only, stored with pgvector, written only by `derive`, referencing the company `ON DELETE CASCADE` and covered by the withdrawal-deletion test; no request path reads them and no peer is chosen by them. SM-1 shows three layers without and four with them; the about page's measurement section updates to four layers. pgvector moves into the stack in the technical note in the same PR.
- **Fresh clone (5.7):** on a clean machine with no keys, the README's five commands reach a complete analysis for A, B and C and the full test suite passes; a no-network test proves no request leaves for the register or a model host; seeding twice gives the same state; every page has no horizontal body scroll at 320 px; `pnpm audit` shows no advisory in `next` just before delivery (fix by patch upgrade, record in the PR).
- **`pnpm seed:full`:** runs step 1 (documents only for a list the user gives) then `pnpm derive`, never calls a model or needs a key, exports to a gitignored path and loads through the same loader with dataset `full`. Classifications come from the committed seed; explanations show only where their digest matches. README states the cost (about 21 s per document) and that new classifications need `pnpm classify` with a key. The "Ikke i demodataene" popover uses EXPERIENCE's exact text, naming no command and promising no full dataset.

## Technical Decisions

- **No model in a request (AD-7):** explanations and classifications are produced in batch step 2 with model id and prompt hash stored; the request path reads stored rows and shows a text only beside the default group, when its digest matches and the figure and phrase tests pass against the current default analysis.
- **Digests (AD-13):** an explanation stores the digest of the wire-encoded default analysis it was built from. Any change to the payload or slot texts changes digests and makes stored rows stale, which is why 5.5a front-loads every such change. A row that no longer gets a text is set `failed` (`stale_failed`).
- **The figure test and phrase test are never weakened;** changes to them come with known-bad and known-good cases.
- **One seed path (AD-16):** seed files are written only by `pnpm seed:export` and read only by `pnpm seed`; the loader checks each explanation against the analysis computed from the rows just loaded and reports withheld rows by orgnr and reason, never text. `seed:export` writes `register.explanation` with `WHERE false` until 5.5b.
- **Datasets and allow-list (AD-9):** one dataset per database; loading truncates and replaces. Document figures stay limited to `seed/allow-list.json`; the licence gate (`docs/licence-gate.json`) is closed.
- **Batch steps (AD-2):** Python step 1 and Node step 2, Postgres the only hand-off, neither a service.
- **Row safety:** `pnpm seed` empties `register.explanation`; dump with `pnpm dump:explanations` before seeding and restore with `pnpm restore:explanations` after. No other delete or update of rows without Meinich's consent.
- **Risk statements:** 5.3's PR states what could go wrong (an embedding reaching a peer group or the request path) and records it in `docs/ai-log.md`.

## UX & Interaction Patterns

- **Explanation card:** the note about missing documents is placed by the card, not the model's text; each number links to where the page shows it; adjusted groups show the adjusted sentence and «Tilbakestill».
- **About page:** table of contents sticky on desktop, a bordered box on phone; header and footer links resolve; no horizontal body scroll at 375 px and 320 px.

## Cross-Story Dependencies

- 5.5a needs the explanation-row dump and restore (issue #100, merged) so a seed does not lose the paid run; its full run is the last before the seed.
- 5.5b makes the one prompt change 5.5a left and its new full run, reads only that run, and may make no other change to the prompt, slot texts or R14; it then commits explanations to the demo seed, which 5.7 times and confirms.
- 5.6 builds on 5.4's "Kilder og lisens" and the committed SM-1 and SM-2 reports; 5.3 later updates its measurement section.
- 5.3 is optional and cut first; it re-runs SM-1.
- 5.7 comes last; Epic 6 (stage 2/3) does not start until it passes.
