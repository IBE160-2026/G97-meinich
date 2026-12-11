# Epic 5 Context: Prove it and make it runnable — measurement, demo seed and About page

<!-- Compiled from planning artifacts. Edit freely. Regenerate with compile-epic-context if planning docs change. -->

## Goal

Epic 5 makes v1 something a sensor can trust, follow and run. Most of it is done:
- The funnel was measured layer by layer against an independent labelled set, and the result switched stages 4 and 5 off in v1.
- A demo seed with demo companies A, B and C is committed behind a closed licence gate. It carries the explanations of a final full run, after a person read 30 of its texts.
- The first visit was reworked, and "Slik fungerer Peerless" is complete.
- Story 5.7 proved that a fresh clone runs from the README with no keys.

What remains is Story 5.9, added by the Epic 5 retrospective (Meinich, 2026-12-11). It closes the epic's loose ends: what the about page claims about the labels, how the phone shows an excluded peer, and the v1 deferred work the retrospective assigned to it. When 5.9 is done, the epic is done, and no v1 claim lacks backing and no v1 entry lacks an owner. Story 5.3 (embeddings) is cut.

## Stories

- Story 5.1: The labelled set (done)
- Story 5.2: Layer-by-layer measurement (done)
- Story 5.3: Embeddings (cut, Meinich 2026-12-08)
- Story 5.4: The demo seed (done)
- Story 5.5a: The explanation input and the new full run (done)
- Story 5.5b: 30 explanations read by a person, and the seed (done)
- Story 5.6: "Slik fungerer Peerless" in full (done)
- Story 5.7: Runs from a fresh clone (done)
- Story 5.8: The first visit — examples, questions and the peer list (done)
- Story 5.9: Epic 5 follow-ups (current, backlog)

## Requirements & Constraints

- **The labeller sentence on the about page.** «Hva er målt» must say who labelled the measurement, as the labelled-set requirement states:
  - One person labelled the blind subsample from description and website only.
  - The remaining pairs got their labels from each company's main revenue model. A language model filled those models in, and the same person checked and accepted them. For those pairs, the text layer is one AI measured against another.
  - Nobody else labelled, and v1 has no second labeller and no κ.
  - The current copy says only «merket av én person».
  - The copy holds no digit, like every `about.measure.*` string. Meinich approves the wording in the spec before it is built. The about-page test holds the sentence whole.
- **Excluded peers on the phone.** An excluded peer is shown as excluded, never hidden. The desktop table already shows every excluded row beyond its first 20. The phone must do the same: it shows every excluded card, in the list's order, even past the first 8 cards, and «Vis alle {n}» reveals the rest. The PRD requirement itself is unchanged. An e2e at 375 px excludes a peer past card 8 and finds its card without pressing «Vis alle». It must fail with the change removed.
- **The deferred v1 entries owned by 5.9.** Each is fixed with a test, or closed with the reason it needs none, by its line in `deferred-work.md`. Two come first, because either can break a grader's run:
  - the reproducible Tesseract image (pin through snapshot.debian.org, or record the full package set);
  - whether pnpm's update notifier or corepack makes a request under the no-egress guard, settled by a run and turned off if it does.

  The rest are tests and guards around these:
  - the seed loader's key check;
  - the canonical-orgnr redirect on a tab;
  - the OCR consistency JSON contract;
  - reporting a killed step-1 run;
  - analysis queries run in `test/db/` on rolled-back rows;
  - the request path reading no `sample` classification;
  - restore-explanations' FK mapping;
  - the db test reaching the page's group through the page's own function;
  - `seed:full --documents` checking its list before `pnpm seed`;
  - the no-egress guard covering or documenting `dns.resolve*`;
  - `pnpm restore:documents`' real path.

  The PR closes issue #111.
- A comment that still credits «Story 5.5's review» is corrected to name Story 5.5b.
- **Standing constraints:**
  - The body never scrolls horizontally at 375 or 320 px.
  - No request leaves for the register or a model host.
  - `pnpm seed` run twice leaves the same state.
  - The figure and phrase tests are never weakened.
  - The PR's «Planning documents:» line names what changed. The PRD is not expected to change.

## Technical Decisions

- **The v1 funnel is stages 1–3.** Both signals are off (`V1_FUNNEL`), so the group equals the pool and no peer is flagged. The list keeps the pool's order: revenue descending, orgnr ascending on ties. Count, funnel and aggregates use the whole group, minus exclusions.
- **List limits** come from one module (`DESKTOP_ROWS` 20, `PHONE_CARDS` 8). The desktop and phone «Vis alle» share one open state. A restore of a peer whose row would be hidden opens the list first.
- **All user-facing copy** lives in `nb.json`. Measurement figures are read from committed reports, never typed into copy.
- **One dataset per database** (AD-9, AD-16). Seed files are written only by `pnpm seed:export` and read only by `pnpm seed`. The licence gate stays closed: document figures appear only for allow-listed companies.
- **Rows change only through the sanctioned paths:** `pnpm seed`, `restore:*`, `seed:full` and the batch steps' own writes. Anything else is asked of Meinich first, and every subagent prompt carries this rule.
  - A database test may create rows only inside a transaction it rolls back.
  - Only AGENTS.md's three synthetic e2e specs commit rows.
  - Dump explanations before `pnpm seed`, and restore them after.
- **Process rules, from the Epic 4 and 5 retrospectives:**
  - Each I/O-matrix row names the test that fails without its guard, and the spec's `## Implementation Notes` shows each guard removed and the test failing.
  - The PR states payload growth after gzip per tab, with numbers.
  - A relayed fact is checked against its primary source.
  - The triage commit goes on the branch before the merge.
  - E2e runs with one worker, one project at a time, `synthetic` last.
  - The review opens with «Utkast: review-sesjonen. Lest og postet av Meinich.» and holds at least one «Meinich:» line comment.

## UX & Interaction Patterns

- On the phone, the Peers tab shows the first 8 cards plus every excluded card, in the list's order, and then «Vis alle {n}». «Ta med igjen» must stay reachable without expanding the list.
- Each peer's name links to its default analysis through `serialize`.
- Exclude and restore behave as before. At the exclusion cap, «Ekskluder» stays `aria-disabled`.

## Cross-Story Dependencies

- The labeller sentence must agree with the committed labelled-set README and the layer-measurement report (5.1, 5.2). It extends the measurement section of 5.6 and must keep that section's report-backed-figure tests passing.
- The phone change builds on 5.8's list limits and «Vis alle», and on Epic 2's exclude and restore.
- The deferred items touch earlier epics' tooling: the step-1 image and ingest runs (Epic 2), the seed and restore scripts (5.4, 5.5b, 5.7), and the no-egress guard (5.7).
- `epic-5` stays in progress until 5.9 is done. Epic 6 (stages 2 and 3) has no stories yet.
