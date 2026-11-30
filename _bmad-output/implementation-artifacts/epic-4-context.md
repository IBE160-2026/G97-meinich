# Epic 4 Context: Understand the gaps — the explanation

<!-- Compiled from planning artifacts. Edit freely. Regenerate with compile-epic-context if planning docs change. -->

## Goal

Every covered (62.100) company gets a short written explanation of its largest kroner gaps and its strengths, shown on Oversikt and marked ✦ as AI-generated. The text is written ahead of time in batch step 2 from the engine's own default-analysis output, never at request time, and is guarded three ways: a figure test (every number lies exactly on an engine-provided slot and is the engine's value for it), a phrase test (the text explains, never advises, and names the right thing beside each slot), and an input digest (text is shown only beside the exact engine output it was written from). This makes "the model never calculates" an enforced, measured claim (SM-4) rather than a prompt instruction, and it is one of the project's load-bearing results.

## Stories

- Story 4.1: Explanations generated in batch
- Story 4.2: The figure test (FR-53)
- Story 4.3a: The phrase test (FR-54)
- Story 4.3b: The full explanation run
- Story 4.4: The explanation card

## Requirements & Constraints

- **Content:** the text names the largest kroner gaps and the measures where the subject is strong. Which gaps and strengths are named, their direction and rank words are chosen by the engine, never the model. v1 makes no claim about persistence across years.
- **Slots, not free numbers:** the model writes a template whose figures, direction words and rank words are engine-provided slot references; the stored row keeps the references.
- **Payload hygiene:** the payload is built only from the in-memory default analysis (band 0, no exclusions), every figure formatted by the engine's formatter; no orgnr, name, register text, peer, fingerprint or classification. A company outside the demo set has only API figures in its payload (tested).
- **Figure test (numbers):** rejects any figure absent from the engine output, or present but in the wrong place — another company's, year's or dataset's, or not its slot's value. A sign, unit or digit beside a slot fails; a direction phrase («over/under/lik medianen») outside its slot fails; a number word fails (one reviewable list). Unparseable text fails; nothing is skipped. The parser reads every string the formatter writes (U+00A0, decimal comma, U+2212, the two-decimal exceptions) and model variants (hyphen-minus, regular/narrow spaces, "kr" before or after, "%"). Runs in CI on stored fixtures with no key; a committed known-bad set must always fail. Never weakened.
- **Phrase test (wording):** recommending/imperative phrases live in one reviewable file, and no other file holds phrases; matching is case-insensitive, on word boundaries. It also checks that a slot's governing name (last name before it, or first after it, in its sentence) is that figure's own — a working-capital part may read as the total only in an aside right after the total's name; a word before a direction slot does not contradict it; every capital gap appears with its rank right after it, never among the companies; no own-value-versus-boundary comparison in words; no «med engang» for a one-off amount.
- **At generation:** a refused template (or one cut at the token limit) is sent again within the run, up to three attempts in all, in new batches of only those companies; after the last it is not stored and is written to step 2's run record as failed.
- **At seed load:** the loader runs the figure test, the phrase test and the digest check against the dataset just loaded, inserts only passing rows, and reports the rest by orgnr and reason, never text.
- **Nothing to explain / stale text:** a company whose default analysis names no gap and no strength gets no text and no model call (counted as `nothing_to_explain`); a previously stored text of a company that no longer gets one is set to failed so it is never shown.
- **Coverage:** after the full run each covered company has a stored explanation for its default group, a recorded failure, or a count under its empty reason or `nothing_to_explain`. Before it, only approved sample runs of 20 companies drawn outside the labelled set, marked `sample`, never exported or shown.
- **Full-run settlement (4.3b):** 4.3a's samples missed its first-attempt thresholds, so before the full run: settle text length (prompt's sentence count against naming every capital gap and strength), the doubled `{{antall}}`/`{{aar}}` refusals (counted without a model call over the stored sample templates), and thresholds (proposed ≥ 95 % stored after three attempts on both samples, first attempt only reported); then rerun both samples with the final prompt, each with its own `--plan` and Meinich's yes. A failed/pending row never overwrites an explained one, a sample row never overwrites a full-run row, rows keep their batch; a failed row under the same digest, model and prompt is not resent unless asked; an expired/unknown batch or a write failure must not block later runs or lose a paid request. Refused texts are readable without an orgnr; no labelled-set company's text is printed or committed.
- **Cost control:** a real run needs `--max-usd` and refuses when the ceiling over all attempts exceeds it; `--plan` needs no key and writes only the run record.
- **No runtime dependency:** no model call or register request from any user request; without a key the app runs on stored output, and the no-network test still passes.
- **Each PR** states what could go wrong (model input/output; for the tests, misses, false matches withholding valid text, and later weakening), recorded in the AI log.

## Technical Decisions

- **No model in a request (AD-7):** the model is called only from batch step 2, model id pinned in configuration, key read only through the one model-client module; nothing in the request path names a model host. Each row stores model id and prompt hash.
- **Digest (AD-13):** each row stores the digest of the wire-encoded default analysis it was built from, via the one engine digest function. The request path shows text only when the current engine yields the same digest for that company and dataset; otherwise it is missing. Nothing writes a "hidden" flag.
- **Dataset tag (AD-9):** rows carry the dataset tag; one dataset is loaded at a time.
- **Writes:** step 2 writes as the derive role; the table references the company `ON DELETE CASCADE` and is covered by the withdrawal-deletion test. The loader is the only other writer and applies the AD-16 load checks.
- **One engine (AD-1), money never float (AD-8):** payload and every compared figure come from `src/engine`, exact decimals through the shared wire codec; the model performs no arithmetic.
- **Pure checks:** figure and phrase tests are pure functions returning pass or exactly one reason from a fixed order; no argument changes which checks run; a malformed template yields a reason, never an exception.
- **Seed export:** stored explanations stay out of the committed seed until the 30-explanation human review (Story 5.5) after the full run.
- **Secrets (AD-19):** no `NEXT_PUBLIC_` variable; the model key never reaches the client or the request path.

## UX & Interaction Patterns

- **Card:** full width on Oversikt's 12-column grid (one column on phone); kicker "Forklaring" with ✦; text clamped to two lines with "Les mer" expanding in place (target at least 24 × 24 px); source line "Skrevet av KI ut fra tall Peerless har regnet ut. Hvert tall finnes i analysen." with key "✦ KI-generert".
- **AI marking:** ✦ only on the explanation as a whole, never on a number; glyph `aria-hidden`; screen readers hear "KI-generert" once for the card. In v1 nothing else carries ✦.
- **Figures link** to their calculation ("Hvordan er dette regnet?" drill-downs).
- **States:** no stored text or digest mismatch → "Det finnes ingen lagret forklaring for dette selskapet." (nothing generated); a nothing-to-explain company shows the same unless the card story decides its own wording. Adjusted group (any exclusion or widened band) → text hidden, "Forklaringen gjelder standard peer-gruppe. Tilbakestill for å se den." with "Tilbakestill", which clears exclusions, returns the band to Standard and keeps `andel` and `multippel`; after reset the explanation shows and focus moves to the explanation heading.
- **Outside the demo seed:** a covered company's API-figure explanation is shown as normal.
- **Responsive:** works at 375 px and 320 px with no horizontal body scroll.
- The card reads only non-sample rows (tested with the condition removed). Each tab's gzipped payload growth is reported against `main`; growth above 30 kB is put to Meinich.

## Cross-Story Dependencies

- Build order: 4.1 → 4.2 → 4.3a → 4.3b → 4.4, after Epic 3 and the demo seed (Story 5.4). 4.1, 4.2 and 4.3a are done.
- 4.1 produced the slot-based payload, rows and run records; 4.2 and 4.3a added their checks to both generation (retry/fail) and the seed loader.
- 4.3b owns the run machinery (write rules, cross-run retry, batch recovery), the prompt settlement and the full run; the full run moved there from 4.1 once both tests existed.
- 4.4 depends on the stored rows, the digest check and the Epic 3 provenance drill-downs (figure links), and takes over the adjusted-group criterion from Story 2.8 (reset via the peer-change provider).
- Story 5.5 (30-explanation review, adds missed phrases to the list) follows Epic 4 and brings stored explanations into the committed demo seed.
