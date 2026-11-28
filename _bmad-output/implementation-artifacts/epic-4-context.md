# Epic 4 Context: Understand the gaps — the explanation

<!-- Compiled from planning artifacts. Edit freely. Regenerate with compile-epic-context if planning docs change. -->

## Goal

Every covered (62.100) company gets a short written explanation of its largest kroner gaps and its strengths, shown on Oversikt and marked ✦ as AI-generated. The text is written ahead of time in batch step 2 from the engine's own default-analysis output, never at request time, and is guarded three ways: an automated figure test (no number the engine did not compute, and none attached to the wrong thing), a recommending-phrase list (the text explains, it never advises), and an input digest (text is shown only beside the exact engine output it was written from). This makes "the model never calculates" an enforced, measured claim (SM-4) rather than a prompt instruction, and it is one of the project's load-bearing results.

## Stories

- Story 4.1: Explanations generated in batch
- Story 4.2: The figure test (FR-53)
- Story 4.3a: The phrase test (FR-54)
- Story 4.3b: The full explanation run
- Story 4.4: The explanation card

## Requirements & Constraints

- **Content:** the text names the largest kroner gaps and the measures where the subject is strong. Which gaps and strengths are named, their direction and their rank words are chosen by the engine, never the model. v1 makes no claim about persistence across years.
- **Slots, not free numbers:** the model writes a template whose figures, direction words and rank words are engine-provided slot references; the stored row keeps the references.
- **Payload hygiene:** the prompt payload is built only from the in-memory default analysis (band 0, no exclusions), every figure formatted by the engine's formatter. A company outside the demo set has only API figures in its payload — no document figure (tested).
- **Figure test:** rejects any figure absent from the engine output, and any present figure attached to the wrong key figure, company, year or direction. Unparseable text fails; nothing is skipped. The parser reads every string the formatter writes (U+00A0 separators, decimal comma, U+2212 minus, the two-decimal exceptions) and model variants (hyphen-minus, regular/narrow spaces, "kr" before or after, "%"). Runs in CI on stored fixtures with no key; a committed set of known-bad texts must always fail. Once it exists it is never weakened.
- **Phrase test:** one reviewable file holds the recommending/imperative phrases ("bør", "anbefaler", "må redusere", …), and no other file holds phrases. Matching is case-insensitive and on word boundaries.
- **At generation:** a figure-test or phrase hit means regenerate; after the configured attempts the explanation is not stored and is written to step 2's run record as failed.
- **At seed load:** the loader runs the figure test, the phrase check and the digest check against the loaded dataset, writes only passing explanations, and reports the rest (with orgnr for digest mismatches).
- **Coverage:** after a full run each covered company has a stored explanation for its default group, a recorded failure, or (empty group) a count under its empty reason in the run record. The full run happens only once the figure and phrase tests exist; earlier runs are approved samples of 20 companies drawn outside the labelled set, marked `sample`, never exported or shown.
- **Cost control:** a real run needs an explicit spending ceiling and refuses above it; a `--plan` mode needs no key and writes nothing but the run record.
- **No runtime dependency:** no model call or register request from any user request; without a key the app runs on stored output, and the no-network test still passes.
- **Each PR** states what could go wrong with the model's input/output (and, for the tests, misses and later weakening, or false matches withholding valid text), recorded in the AI log.

## Technical Decisions

- **No model in a request (AD-7):** the model is called only from batch step 2, model id pinned in configuration, key read only there and through the one model-client module; nothing in the request path names a model host. Each explanation row stores model id and prompt hash.
- **Digest (AD-13):** each row stores the digest of the wire-encoded default analysis it was built from, computed by the one digest function in the engine. The request path shows text only when the current engine yields the same digest for that company and dataset; otherwise it is treated as missing. Nothing writes a "hidden" flag.
- **Dataset tag (AD-9):** explanation rows carry the dataset tag; one dataset is loaded at a time.
- **Writes:** step 2 writes through the derive role's connection; the explanation table references the company `ON DELETE CASCADE` and is covered by the withdrawal-deletion test. The loader is the only other writer and applies the AD-16 load checks.
- **One engine (AD-1), money never float (AD-8):** the payload and every compared figure come from `src/engine`, exact decimals through the shared wire codec; the model performs no arithmetic.
- **Seed export:** stored explanations stay out of the committed seed until the 30-explanation human review (Story 5.5) after the full run.
- **Secrets (AD-19):** no `NEXT_PUBLIC_` variable; the model key never reaches the client or the request path.

## UX & Interaction Patterns

- **Card:** full width on Oversikt's 12-column grid (one column on phone); kicker "Forklaring" with ✦; text clamped to two lines with "Les mer" expanding in place (target at least 24 × 24 px); source line "Skrevet av KI ut fra tall Peerless har regnet ut. Hvert tall finnes i analysen." with key "✦ KI-generert".
- **AI marking:** ✦ only on the explanation as a whole, never on a number; glyph `aria-hidden`; screen readers hear "KI-generert" once for the card.
- **Figures link** to their calculation ("Hvordan er dette regnet?" drill-downs).
- **States:** no stored text or digest mismatch → "Det finnes ingen lagret forklaring for dette selskapet." (nothing generated). Adjusted group (any exclusion or widened band) → text hidden, "Forklaringen gjelder standard peer-gruppe. Tilbakestill for å se den." with "Tilbakestill", which clears exclusions, returns the band to Standard and keeps `andel` and `multippel`; after reset the explanation shows and focus moves to the explanation heading.
- **Outside the demo seed:** a covered company's API-figure explanation is shown as normal.
- **Responsive:** works at 375 px and 320 px with no horizontal body scroll.
- The card reads only non-sample rows (tested with the condition removed). Each tab's gzipped payload growth is reported against `main`; growth above 30 kB is put to Meinich.

## Cross-Story Dependencies

- Build order: 4.1 → 4.2 → 4.3a → 4.3b → 4.4, after Epic 3 and the demo seed (Story 5.4).
- 4.1 produces the slot-based payload, rows and run records that 4.2 and 4.3a validate; 4.2 and 4.3a add their checks both to generation (regenerate/fail) and to the seed loader.
- The full run over every covered company moved from 4.1 to 4.3b, after both tests exist (Story 4.3 split at its checkpoint, Meinich 2026-11-28).
- 4.4 depends on the stored rows, the digest check and the Epic 3 provenance drill-downs (figure links), and takes over the adjusted-group criterion from Story 2.8 (reset via the peer-change provider).
- Story 5.5 (30-explanation review, adds missed phrases to the list) follows Epic 4 and is what brings stored explanations into the committed demo seed.
