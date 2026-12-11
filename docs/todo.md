# To-do — Peerless

Open work that is decided but not yet done. Tick items off here, and move any decision they produce into the brief, the technical note or `AGENTS.md`.

**State on 2026-12-11:** v1 is done (Epic 5). Open work now lives in [sprint-status.yaml](../_bmad-output/implementation-artifacts/sprint-status.yaml), [deferred-work.md](../_bmad-output/implementation-artifacts/deferred-work.md) and the PRD's open questions. This file keeps the early items it recorded, each ticked with where it was done.

## Manual work (calendar time, start early)

- [x] **Score business descriptions by hand.** 50 randomly sampled companies each from 62.100 and 69.202, one question per company: does the description distinguish this company from others with the same code? (yes/no, plus a short business-type label). Sample with a fixed seed and hide the word-list score while scoring, so the proxy does not colour the answers. Turns the 38–56 % estimate in `analysis/output/industry-screening.md` into a measurement. About 30–45 minutes. → Not done as a separate task. The labelled set (Story 5.1) stratifies its subjects by the same question, with the rule written before labelling: [analysis/labelled-set/README.md](../analysis/labelled-set/README.md), "Description quality". 69.202 is not covered in v1.
- [x] **Build the labelled peer set.** For a selection of subject companies, judge which candidates from the same industry and size band are genuine peers — blind to which funnel stage proposed each candidate, so the labels are not coloured by the method being tested. This is the ground truth the project's main result is measured against. Stratify by description quality (from the item above). Needs candidate lists from the engine first; runs alongside the code through week 9. → Story 5.1, [analysis/labelled-set/](../analysis/labelled-set/), measured per funnel layer in Story 5.2: [analysis/output/layer-measurement-62100.md](../analysis/output/layer-measurement-62100.md).
- [x] **Hand-transcribe the OCR reference set.** Every figure in the generated section for 15–20 filings: a seeded random draw from all of 62.100's generated filings (paper excluded), stratified across 2021–2025 and size bands, seed and orgnrs committed (Story 2.3). Measures exact accuracy. Consistency is already measured (`analysis/output/ocr-consistency.md`); this is what turns it into accuracy. → Story 2.3, [analysis/ocr-reference/](../analysis/ocr-reference/), measured in [analysis/output/ocr-sm2.md](../analysis/output/ocr-sm2.md).

## Decisions still open

- [x] **Define the key figures.** For each of the ten or so measures: formula, source (key figures API or OCR), and what happens when a component is missing. Includes what the valuation multiple applies to — EBIT is available from the API, EBITDA needs depreciation from OCR. → `docs/key-figures.md`
- [x] **Confirm the fingerprint features**, including cost of goods and personnel cost share in bands (proposed) or not at all. Check against the labelled set whether the bands blur the benchmark. → Stories 2.5 and 5.2: the features are in `src/engine/fingerprint.ts`. Measured against the labelled set they gave no clear gain, so in v1 the fingerprint does not select peers (`V1_FINGERPRINT_SIGNAL` in `src/engine/peers.ts`), and no share enters selection.
- [x] **Set the minimum group size.** The screening used 10 as a placeholder. → 10 peers, per key figure
- [x] **Check the course requirements** for fixed user roles, since the access model now uses workspace roles (owner/viewer), and for which BMAD artifacts (PRD, UX, epics and stories) are expected before coding. → No fixed roles required. Nothing must be delivered before coding, but the BMAD requirements must be met. The product brief is due 2026-09-27. Solo project.

## Later (stage 2)

- [ ] **Hosted Supabase and the authorisation tests.** A hosted Supabase project in an EU region with anonymous sign-in, CAPTCHA and magic link, a short privacy notice, and the RLS test suite before any feature stores user data (AGENTS.md, "Testing").

## Later (stage 3)

- [ ] **SSB as industry context.** Confirm SSB's licence, attribution and request limits on ssb.no; check whether table 07371 has key figures per industry; work out the SN2007 → SN2025 mapping for 62.100 through Klass. See the SSB section in `docs/data-sources-brreg.md`.

## Before the first line of code

- [x] Choose package manager and test frameworks (e.g. pnpm, Vitest for the engine, Playwright end to end). → pnpm, Vitest and Playwright (AGENTS.md, "Toolchain").
- [x] Set up Supabase CLI locally with migrations in the repo, so RLS policies are tested as SQL against a real database. → `supabase/migrations`. v1 holds no user data, so the RLS tests come with stage 2 (below).
- [x] Settle the money type (integer øre, `bigint`) and record it in `AGENTS.md`. → AGENTS.md, "Money is never a float".
- [x] GitHub Actions running typecheck and tests on every push. → [.github/workflows/ci.yml](../.github/workflows/ci.yml).
- [x] Local Supabase via the CLI for v1. Stage 2: a hosted Supabase project in an EU region with anonymous sign-in, CAPTCHA and magic link, and a short privacy notice. → The v1 part is done (README, "Running Peerless locally"). The stage 2 part is open, below.
- [x] Extend the OCR spike to the older paper-form scans (week 1 in the schedule). → Paper filings are rare and never read; about 88 % of 2021–2025 columns reconcile; five years of development over time, which is now stage 2.
- [x] Confirm the OCR field names in `docs/key-figures.md` against the Brreg-generated section of a real filing. → Stories 2.1 and 2.2: the labels are matched in `ingest/src/peerless_ingest/layout.py`, and `docs/key-figures.md` names each field's source.
