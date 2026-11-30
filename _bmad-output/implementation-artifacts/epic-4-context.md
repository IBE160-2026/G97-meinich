# Epic 4 Context: Understand the gaps — the explanation

<!-- Compiled from planning artifacts. Edit freely. Regenerate with compile-epic-context if planning docs change. -->

## Goal

Every covered (62.100) company gets a short written explanation of its largest kroner gaps and its strengths. It is shown on Oversikt and marked ✦ as AI-generated. The text is written ahead of time in batch step 2 from the engine's own default-analysis output, never at request time. Three guards protect it:
- a figure test: every number lies exactly on an engine-provided slot and is the engine's value for that slot;
- a phrase test: the text explains, never advises, and names the right thing beside each slot;
- an input digest: a text is shown only beside the exact engine output it was written from.

This turns "the model never calculates" into an enforced, measured claim (SM-4) rather than a prompt instruction, and it is one of the project's load-bearing results. Stories 4.1–4.3b are done: the batch, both tests and the full run. Story 4.4, the card, is what remains.

## Stories

- Story 4.1: Explanations generated in batch
- Story 4.2: The figure test (FR-53)
- Story 4.3a: The phrase test (FR-54)
- Story 4.3b: The full explanation run
- Story 4.4: The explanation card

## Requirements & Constraints

- **Content:** the text names the largest kroner gaps and at most two strengths, the first two in strength order. The engine, never the model, decides which gaps and strengths are named and their direction and rank words. v1 makes no claim about persistence across years.
- **Slots, not free numbers:** the model writes a template of `{{id}}` slot references. Figures, direction words and rank words are slots, and the stored row keeps the references. The card fills the template.
- **Payload hygiene:** the payload comes only from the in-memory default analysis (band 0, no exclusions), every figure formatted by the engine's formatter. It holds no orgnr, name, register text, peer, fingerprint or classification. Outside the demo set it holds only API figures.
- **Figure test (numbers):** pure. It returns pass or exactly one reason, in a fixed order. It rejects:
  - a figure absent from the engine output, or one in the wrong place (another company's, year's or dataset's, or not its slot's value);
  - a sign, unit or digit beside a slot;
  - a direction phrase outside its slot;
  - a number word;
  - unparseable text.

  The number parser reads every string the formatter writes, plus the variants a model might write. A committed known-bad set must always fail. The test is never weakened.
- **Phrase test (wording):** pure, with every phrase in one reviewable file. It matches without case and on word boundaries. It checks:
  - the recommending and imperative phrase list;
  - a slot's governing name;
  - direction words against their slot;
  - the required slots: the profit gap, every capital gap with its rank right after it, a slot of the first strength, and the note;
  - no comparison of the own value with the boundary in words;
  - no causal, absence, sum, other-year or meta wording.

  It has its own known-bad and known-good sets. Dropping a requirement is a weakening unless the same change makes the card guarantee what was required.
- **Generation:** a refused template, or one cut at the token limit, is sent again in new batches of only those companies, up to three attempts in all. After the last attempt the company has no row (or a failed row), and its reason is in step 2's run record.
- **Seed load:** the loader runs the figure test, the phrase test and the digest check against the dataset just loaded. It inserts only the rows that pass and reports the rest by orgnr and reason, never by text.
- **Coverage, as measured:** the full run sent 4 573 companies, stored 4 257 and recorded 316 failures. 239 of the failures lacked only the fixed note slot `{{mangler.dokument}}`. Every other covered company is counted under its empty-group reason, `no_peer_group` or `nothing_to_explain`. The failed rows stay failed: no retry run was made.
- **What the card may show:** only an `explained`, non-sample row whose digest matches the current engine output. A failed row, a missing row and a digest mismatch all show the same no-text state.
- **No runtime dependency:** no model or register call from any request. Without a key the app runs on stored output, and the no-network test still passes.
- **Each PR** states what could go wrong, recorded in the AI log. For the card PR this includes payload growth: each tab's gzipped payload growth is reported against `main`, and growth above 30 kB goes to Meinich before the story goes on.

## Technical Decisions

- **No model in a request:** the model is called only from batch step 2, with the model id pinned. The key is read only by the one model-client module, and nothing under `src/` names a model host or imports `scripts/explain`.
- **Digest:** each row stores the digest of the wire-encoded default analysis it was built from, made by the one engine digest function. The request path shows the text only when the current engine yields the same digest for that company and dataset. This is the one place "not shown" is decided; nothing writes a hidden flag. Each slot's text feeds the digest, so a change to any formatter output a slot uses invalidates stored texts. That is why «1 dag» was fixed before the full run.
- **Table:** `register.explanation` is keyed `(orgnr, sample)`, with status `explained | failed`. Each row carries the digest, prompt hash, model id, dataset tag and batch id, and references the company `ON DELETE CASCADE`. A failed write never replaces an explained row, and a sample run never touches a full-run row. Step 2 writes as `derive`, and `reader` holds SELECT.
- **One engine and exact money:** every compared or displayed figure comes from `src/engine` as an exact decimal through the shared wire codec. The model does no arithmetic.
- **Template module:** `parseTemplate` and `fillTemplate` live in `src/explanation/template.ts` and are usable by the request path.
- **Seed export:** stored explanations stay out of the committed seed (`WHERE false`) until Story 5.5's 30-text review.
- **Secrets:** no `NEXT_PUBLIC_` variable, and the model key never reaches the client or the request path.

## UX & Interaction Patterns

- **Card:**
  - full width on Oversikt's 12-column grid, one column on phone;
  - kicker "Forklaring" with ✦;
  - text clamped to two lines, with "Les mer" expanding in place (a target of at least 24 × 24 px);
  - source line "Skrevet av KI ut fra tall Peerless har regnet ut. Hvert tall finnes i analysen." with the key "✦ KI-generert".
- **AI marking:** ✦ appears only on the explanation as a whole, never on a number. The glyph is `aria-hidden`, and screen readers hear "KI-generert" once for the card. In v1 nothing else carries ✦: `AiMark`, `Mark` in `peer-card.tsx` and `peers.ai` in `nb.json` are unused, and the card either renders them or removes them.
- **Figures link** to their calculation through the "Hvordan er dette regnet?" drill-downs.
- **States:**
  - No usable row (none, failed, or a digest mismatch): "Det finnes ingen lagret forklaring for dette selskapet." Nothing is generated. A nothing-to-explain company shows the same state unless the card decides a wording of its own.
  - Adjusted group (any exclusion or a widened band): the text is hidden, and the card reads "Forklaringen gjelder standard peer-gruppe. Tilbakestill for å se den." with "Tilbakestill". Reset clears exclusions, returns the band to Standard, and keeps `andel` and `multippel`. Afterwards the explanation shows, and focus moves to the explanation heading.
- **Outside the demo seed:** a covered company's API-figure explanation is shown as normal.
- **Responsive:** the card works at 375 px and 320 px with no horizontal body scroll. Live-region and focus rules follow the status table.

## Cross-Story Dependencies

- **Build order:** 4.1 → 4.2 → 4.3a → 4.3b → 4.4, after Epic 3 and the demo seed (Story 5.4). Only 4.4 remains.
- **4.4 depends on:**
  - the stored rows and the digest check;
  - the Epic 3 provenance drill-downs, for the figure links;
  - the peer-change provider, for the reset it takes over from Story 2.8.
- **Deferred work owned by 4.4:**
  - Read only `not sample` rows, with a test that fails when the condition is removed.
  - Upper-case a slot that starts a sentence when the card fills it. This needs an upper-casing counterpart beside `lowerFirst` in `format.ts`, with a test.
  - Decide whether a 0 % cost-of-goods share counts as a strength.
  - Settle the unused ✦ components.
  - Decide whether the card places the fixed note itself so that the phrase test stops requiring `{{mangler.dokument}}`. Changing the test needs its own known-bad and known-good cases, and the card must then always show the note. If 4.4 makes that change, Story 5.5 runs the text again.
- **Story 5.5**, the 30-explanation review, follows Epic 4. It:
  - adds missed phrases to the list;
  - handles «bedre enn 100 %» and the seed loader's handling of sample rows;
  - brings stored explanations into the committed demo seed.
