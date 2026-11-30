---
title: 'Story 4.3b: The full explanation run'
type: 'feature'
created: '2026-11-29'
status: 'done'
baseline_commit: 'a128be70ab37c0686d1114b9d6f8f56c57533c6d'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-4-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:**
- `register.explanation` is keyed on `orgnr` alone and upserted whole: a sample run, a pending write or a failed rerun can replace a full-run text, and a finished row loses its batch (R13, R12, P4).
- An expired or unknown batch aborts every later run, and pending rows are written in chunks outside a transaction (R16, R17).
- A failed row is sent again by every run (`decideWork`), and a full run's refused texts cannot be read (P3).
- 4.3a's samples missed their thresholds on three open points: the length, `{{antall}}`/`{{aar}}` twice, and the thresholds themselves.

(issue #95; FR-52, FR-54; AD-7, AD-13, AD-16)

**Approach:**
- One migration gives the table a write rule it cannot break.
- The run gains its recovery paths and `--retry-failed`.
- The prompt and payload are settled from measurements made without a model call.
- Two confirmation samples run, then the full run over every 62.100 AS, each after `--plan` and Meinich's yes to its ceiling.

## Decisions (Meinich, checkpoint 1, 2026-11-29)

1. **Length (A):**
   - The payload holds at most two strengths, the first two of `strengthOrder`.
   - The prompt sets the length per item, replacing «Two to four sentences»: one or two sentences for each item, one for the note, nothing else.
   - No test counts sentences.
   - The cap changes the payload of 103 of the 4 632 default groups (3–7 strengths: 45, 26, 25, 6, 1). Read at checkpoint 1 from `.local/scratch-4.3b/count-result.json`, written by `count.ts` beside it over every default analysis through the request path's reads (200 s).
   - Implementation confirms the count by recomputing every default analysis with the cap and counting the digests that change (action point 10). The recount is recorded in Implementation Notes.
2. **`{{antall}}`/`{{aar}}` (A, R11):**
   - The rule «each slot at most once» stays.
   - The prompt's worked pattern is corrected: both slots stand only at the first key figure, and the next key figures are written without them.
   - A test (PR #96 P2) runs the pattern taken out of `SYSTEM_PROMPT` through `parseTemplate` and `phraseTest` with `MINIMAL`, and holds it so.
3. **Thresholds (A, as numbers):**
   - The same 20: at least 18 of the 19 sent are stored after `MAX_ATTEMPTS`.
   - The capital sample: at least 19 of 20 stored.
   - The first attempt is reported, not required.
   - Both thresholds are counted from that run's own record in `run.step2` (`explained` and `failure_reasons`), never from the rows in `register.explanation`: a company that fails now leaves its 4.3a row standing as explained under the old prompt hash, so the table would show more than the run gave (Meinich, 2026-11-29).
   - The capital sample's 20 are counted as that run's `explained` + `unchanged` against 20: an unchanged company was stored with the same digest, model and prompt in an earlier confirmation run (in run 461's plan, one company of the same 20; Meinich, 2026-11-29).
   - Every stored text of both samples is read by the BMAD session.
4. **Table (A), one migration:**
   - `register.explanation` is keyed `(orgnr, sample)`, its status is `explained | failed` (no `pending`), and every row written from a batch keeps its `batch_id`.
   - A new `run.explain_batch` holds the batch id, run id, attempt, `submitted_at`, the requests as jsonb (orgnr, digest, filing year, prompt hash, model, sample), `collected_at` and a lost reason. It is written by `derive` only and inserted in one statement right after submit (R17).
   - The upsert's `WHERE` keeps an explained row from a failed one.
   - The migration refuses when a `pending` row exists, with a test.
   - `markFailed` filters on `sample`, so a sample run never touches a full-run row (R12).
   - The seed is re-exported in this PR and must be byte-identical.
   - AGENTS.md, the technical note and every other place naming `pending` or the table's key are updated. If AD-7 changes, the PRD and the technical note change in this PR, with a `(change)` line in `.memlog.md`.
5. **`--retry-failed` (A):**
   - It covers every failed row under the same digest, model and prompt.
   - A lost batch or an expired request never makes a failed row: its companies are sent again in this run.
   - Each such company counts once in the ceiling and is sent once, never both resumed and sent new.
   - An expired request was not billed (batch-processing docs). A lost batch's earlier requests were billed in their own run and cannot be recovered; nothing in this run is paid twice. A test checks it.
6. **R5/R6** go to Story 5.5. The full run's report gives a total count, over its stored templates and outside slots, of «høyere/lavere enn grensen», «når ikke», «har ikke» and «mangler»; the `deferred-work.md` entry is updated. **P3's three inflections** («omløpshastigheter», «egenkapitalandelene», «kontantandelene») go into `FIGURE_NAMES` now; the guard over nb.json and `SLOT_FIELD_MEANINGS` stays an exact list.
7. **One PR, in this order:**
   1. the machinery and its tests;
   2. bmad-build's code review, fixes in their own commits;
   3. the confirmation runs: the same 20, then the capital sample;
   4. the full run;
   5. full verification;
   6. stop before push.

   If the review changes the prompt or payload, the samples run again. Each run stops at `--plan` until Meinich's yes to its ceiling. `--plan` prints the measured central estimate, weighted by payload kind, beside the ceiling.
8. **`deferred-work.md:284`** reads 4.3b. **`PRICE_DATE`** is 2026-11-29; the price is unchanged ($0.05 / $0.25 per MTok, Batch API, Haiku 5.5).

## Boundaries & Constraints

**Always:**
- **Write rule (R13, R12):**
  - a `failed` row never replaces an `explained` row of the same `(orgnr, sample)`;
  - a sample run never writes, fails or counts as its own a full-run row;
  - `markFailed` (stale rows) is the one named exception, and only within its run's `sample` value.
- **Blinding (P3):**
  - `--all` prints no text, example or orgnr;
  - texts refused at their last attempt go to a gitignored `.local/explain-refused/run-<id>.jsonl` as `{reason, attempt, template}`, without orgnr, and only for companies outside `analysis/labelled-set/document-run.json`;
  - companies inside the set are counted only.
- Every I/O row names the test that fails with its guard removed. The report shows each removal and its output, and lists every change the spec did not ask for, with the output that showed it was needed.
- Tests follow AGENTS.md "Testing". Full verification runs in its order, e2e in the foreground, one project at a time.

**Never:**
- a model call without Meinich's yes to that run's ceiling; the key printed, committed or logged;
- a text, classification or orgnr of a labelled-set company in the terminal, spec, PR, AI log or any committed file;
- a deleted dump, or a deleted sample row (the 39 stay);
- an explanation row in the committed seed (`WHERE false` until Story 5.5);
- weakening `figureTest`, `parseTemplate` or `phraseTest`;
- more than two prompt rounds per sample; on a miss, stop before anything more changes.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Guard test (fails if guard removed) |
|---|---|---|---|
| Failed over explained | explained row; a later write of `failed` for the same `(orgnr, sample)` | the explained row stays; the failure is in `run.step2.failures` | `test/db/explanation.test.ts` "a failed write never replaces an explained row" |
| Explained over failed | failed row; a later explained write | explained | `explanation.test.ts` "an explained write replaces a failed row" |
| Sample beside full | a full-run explained row; a sample run explains and fails the same company | the full-run row is unchanged; the sample row stands beside it | `explanation.test.ts` "a sample row never touches a full-run row" |
| Stale rule in a sample (R12) | full-run explained row; a sample run in which the company has nothing to explain | the full-run row stays explained | `test/explain/run.test.ts` "a sample run's stale rule leaves a full-run row (R12)"; `explanation.test.ts` "markFailed touches only rows of its own sample value" |
| Migration guard | a `pending` row before the migration | the migration raises and changes nothing | `explanation.test.ts` "the migration refuses while a pending row exists": it takes the guard out of the migration file between fixed markers (`-- guard: no pending row` … `-- end guard`), fails when a marker is missing, and runs it in a rolled-back transaction with the status check dropped and a pending row inserted |
| Stale exception under the write rule | a full run; a full-run explained row of a company that now gets no text (nothing to explain, an empty group, no peer group, not covered) | set to failed by `markFailed`, the one named exception to «failed never replaces explained» | `run.test.ts` "a full run's stale rule fails a full-run explained row (the named exception)"; `explanation.test.ts` "markFailed sets an explained row of its own sample value to failed" |
| Coverage | a run over subjects in every state | each subject in exactly one count: explained, failed, unchanged, failed_unchanged, empty by EmptyReason, no_peer_group or nothing_to_explain; the sum equals `subjects` | `run.test.ts` "every subject is in exactly one count, and the counts sum to subjects" |
| Batch kept (P4) | a row stored from a batch | its `batch_id` is that batch's; `run.explain_batch` holds the run, attempt and requests; `collected_at` set in the rows' transaction | `explanation.test.ts` "an explained row keeps its batch"; `run.test.ts` "each stored row names its batch and its batch is collected" |
| Resume | an uncollected batch | collected first, as attempt 1 | `run.test.ts` "resumes an uncollected batch" (replaces "resumes a pending batch") |
| Unknown or gone batch (R16) | an uncollected batch the API does not know, or whose results are gone | recorded lost with its reason; its companies sent in this run; the run goes on | `run.test.ts` "a lost batch is recorded and its companies sent again" (two cases) |
| Not paid twice (decision 5) | a lost batch's companies, and an expired request | each in the ceiling once and sent once | `run.test.ts` "a lost or expired company counts once in the ceiling and is sent once" |
| Expired request | a result `batch_expired` | sent again before the last attempt | `run.test.ts` "an expired request is sent again" |
| Batch record fails (R17) | the `run.explain_batch` insert throws | no requests half-written; the run's error and log name the batch id | `run.test.ts` "a failed batch record writes nothing and names the batch" |
| Across runs | a failed row under the same digest, model and prompt | not sent; counted `failed_unchanged` and printed by `--plan`; sent with `--retry-failed` | `run.test.ts` "a failed row is not sent again unless asked" (two cases); `parseArgs` test for the flag |
| Blinding | `--all` with refused texts, one of a labelled-set company | no text on stdout; the file holds the others with no orgnr; the labelled one counted only | `run.test.ts` "a full run prints no text and writes refused templates without orgnr, never a labelled one" |
| Length cap | a payload with five strengths | two strengths, in `strengthOrder` | `test/explain/payload.test.ts` "the payload holds at most two strengths" |
| Pattern (R11, PR #96 P2) | the worked pattern out of `SYSTEM_PROMPT` | passes `parseTemplate` and `phraseTest` with `MINIMAL`; `{{antall}}` and `{{aar}}` once | `run.test.ts` "the prompt's worked pattern passes both tests" |
| Inflections (P3) | «omløpshastigheter», «egenkapitalandelene», «kontantandelene» | pass `misspelled_figure_name`; the guard's list unchanged | `test/explanation/phrase-test.test.ts` "every listed form passes"; the false-refusal guard test |
| Central estimate | `--plan` | the measured central, weighted by payload kind, beside the ceiling | `run.test.ts` "--plan prints the measured central estimate beside the ceiling" |

</frozen-after-approval>

## Code Map

- `supabase/migrations/<new>_explanation_write_rule.sql` -- the guard (DO block raising on a `pending` row), key `(orgnr, sample)`, status check, `batch_id` check, `run.explain_batch` with grants (derive SELECT, INSERT, UPDATE; revoke from the API roles).
- `scripts/explain.ts` -- `postgresStore`:
  - `write`: upsert on `(orgnr, sample)` with the `WHERE` rule; the chunk loop at `WRITE_CHUNK` goes into one transaction with the batch's `collected_at`;
  - `markFailed`: line 102, add the `sample` filter;
  - `stored`;
  - batch record calls for `run.explain_batch`;
  - `parseArgs` gains `--retry-failed`;
  - the header, lines 15–18.
- `scripts/explain/run.ts`:
  - `send` (lines 558–573): the batch record in place of pending rows;
  - `collect`: `batch_id: null` at line 386; `model.results` unguarded at line 455;
  - `pendingBatches` (line 463): from `run.explain_batch`;
  - `workOf` (lines 241–255): `stale` by sample value;
  - `runExplain` (lines 537–539): sample-only prints, plus the refused-template file;
  - `RESENT_RESPONSE_FAILURES` (line 350): add `batch_expired`.
- `scripts/explain/plan.ts` -- `decideWork`: a failed row is unchanged unless retry; the `pending` count from batches. `CENTRAL`: measured per payload kind (same 20 runs 234 and 237: 2 930 in, 582 out per answer; capital runs 247–252: 3 634 and 1 244).
- `scripts/classify/model-client.ts` -- `createModelClient`: the SDK's not-found or gone results become a typed `BatchUnavailable`; `storedResponses` in `run.ts` can simulate it. `scripts/classify/plan.ts`: `PRICE_DATE`.
- `scripts/explain/request.ts` -- `SYSTEM_PROMPT` line 66 (length) and line 67 (pattern).
- `src/analysis/explanation-payload.ts` -- strengths sliced to two where the payload is built (around line 395).
- `src/explanation/phrases.ts` -- `FIGURE_NAMES`. `src/explanation/phrase-test.ts:352` -- the comment (PR #96 P4).
- `pending` and the key also appear in:
  - `src/explanation/figure-test.ts:100`;
  - `scripts/seed-load.ts:162`;
  - `scripts/seed-format.ts:84` (`primaryKey`);
  - AGENTS.md;
  - the technical note;
  - the PRD;
  - `epics.md`.
- Tests: `test/db/explanation.test.ts`, `test/db/run-grants.test.ts` (`WRITER` map), `test/explain/run.test.ts`, `test/explain/payload.test.ts`, `test/fixtures/explain/responses.json`.
- `.local/scratch-4.3b/` -- measurement scripts and results (gitignored, never committed).

## Tasks & Acceptance

**Execution** (in decision 7's order; small commits, each type-checking):
- [x] The migration, the store, `seed-format.ts`, `seed-load.ts`, the `figure-test.ts` type, `test/db/explanation.test.ts`, `run-grants.test.ts`; the seed re-exported byte-identical.
- [x] `run.ts`, `model-client.ts`, `run.test.ts` and fixtures: R16, R17, expired, R12, P4, decision 5.
- [x] `plan.ts` and `explain.ts` args: `--retry-failed`, the measured central estimate, `PRICE_DATE`.
- [x] The refused-template file, `.gitignore` if needed, and its test.
- [x] The payload cap with the digest recount; the prompt length and pattern with the pattern test; `FIGURE_NAMES`; the comment.
- [x] Code review (bmad-build step 4), with fixes in their own commits.
- [x] The same 20, then the capital sample: `--plan`, Meinich's yes, the run, the report. A fix is its own commit.
- [x] The full run: `--plan --all`, Meinich's yes, the run, the coverage sum, the R5/R6 count, the report.
- [x] Full verification.
- [x] Docs:
  - AGENTS.md;
  - the technical note;
  - the PRD and `.memlog.md` if AD-7, FR-52 or FR-54 change;
  - `epics.md` and `sprint-status.yaml`;
  - `deferred-work.md`;
  - `docs/ai-log.md` (i);
  - the session file.

**Acceptance Criteria:**
- Given both confirmation samples, then decision 3's thresholds hold. Otherwise the run stops and reports.
- Given the full run, then its record's counts sum: subjects = explained + distinct failed orgnrs + Σ `empty` + `nothing_to_explain` + `no_peer_group`.
- Given the full verification in AGENTS.md "Testing", then every step passes and `git status seed/` shows nothing changed.
- Given the PR, then `docs/ai-log.md` states what could go wrong: the write rule on interruption, the cost of a full send that fails, and a text that passes both tests but is unread before 5.5.
- Then no push before Meinich says so.

## Implementation Notes

**Dispatch of 2026-11-29: the first five Execution tasks only** (Meinich's instruction). No code review, no sample or full run, no model call; one `pnpm explain --plan --all` (below). Commits `6e0ffad` … `ae7b1a7` on `story/4.3b-full-explanation-run`, not pushed.

**Guard removals.** Each row's guard was taken out once by `.local/scratch-4.3b/guards.py` (a string replacement in the file, the test run with `-t`, the file restored), output in `.local/scratch-4.3b/guards-result.json`. Every row's test fails with its guard removed:

| Row | Guard removed | Test output |
|---|---|---|
| Failed over explained | the upsert's `WHERE … status = 'failed' or excluded.status = 'explained'` (`scripts/explain.ts`) | `explanation.test.ts` "a failed write never replaces an explained row": `expected [ { status: 'failed', …} ] to deeply equal [ { status: 'explained', …} ]` |
| Explained over failed | the `WHERE` replaced by `status <> 'failed'` | "an explained write replaces a failed row": `expected [ { status: 'failed' …} ] to deeply equal [ { status: 'explained' …} ]` |
| Sample beside full | `and sample = ${sample}` in `markFailed` | "a sample row never touches a full-run row": `expected [ { status: 'failed' …}, …] to deeply equal [ { status: 'explained' …}, …]` |
| Stale rule in a sample (R12), store | the same filter | "markFailed touches only rows of its own sample value": `expected [ [ false, 'failed' ], …] to deeply equal [ [ false, 'explained' ], …]` |
| Stale rule in a sample (R12), run | the run's own-sample filter on `stored()` (`workOf`) | `run.test.ts` "a sample run's stale rule leaves a full-run row (R12)": `expected { nothing_to_explain: 1 } to deeply equal {}` — **passed at first**: `toMatchObject({ stale_failed: {} })` matches any object and the store's filter kept the row; fixed in `312e78b` (asserts `stale_failed` and `failures` with `toEqual`) |
| Migration guard | the `IF … RAISE` inside the DO block | "the migration refuses while a pending row exists": `promise resolved "[]" instead of rejecting` |
| Migration guard, a marker missing | `-- end guard` | the same test: `the markers «-- guard: no pending row» … «-- end guard» are missing` |
| Stale exception, store | `markFailed`'s `status = 'explained'` made `'none'` | "markFailed sets an explained row of its own sample value to failed…": `expected { status: 'explained' …} to deeply equal { status: 'failed' …}` |
| Stale exception, run | the `markFailed` call in `runExplain` | "a full run's stale rule fails a full-run explained row (the named exception)": `expected { orgnr: '100000020', …} to match object { status: 'failed', …}` |
| Coverage | `counts.failed_unchanged = work.failedUnchanged` | "every subject is in exactly one count, and the counts sum to subjects": `expected { plan: false, subjects: 7, …} to match object { …failed_unchanged: 1 … }` |
| Batch kept (P4), run | `batch_id: batchId` in `collect`'s row | "each stored row names its batch and its batch is collected": `Error: a row names another batch` (the in-memory store's check) |
| Batch kept (P4), store | the `collected.count !== 1` refusal; and, separately, the `collected_at` update | "an explained row keeps its batch, and its batch is collected in the same write (P4)": `promise resolved "undefined" instead of rejecting`; `expected { run_id: '313', attempt: 1, … } to deeply equal …` (collected_at null) |
| Resume | the collect loop over uncollected batches | "resumes an uncollected batch": `expected undefined to match object { status: 'explained', … }` |
| Unknown or gone batch (R16) | `instanceof BatchUnavailable` (every error rethrown) | both cases of "a lost batch is recorded and its companies sent again": `Error: batch left-batch is unavailable: not_found` |
| Not paid twice | `decideWork`'s `resumed` set (an empty set) | "a lost or expired company counts once in the ceiling and is sent once": `expected [] to have a length of 1 but got +0` |
| Expired request | `batch_expired` in `RESENT_RESPONSE_FAILURES` | "an expired request is sent again": `expected 1 to be +0` |
| Batch record fails (R17) | the `try`/`catch` naming the batch | "a failed batch record writes nothing and names the batch": `… to throw error matching /batch stored-batch-1 was submitted, b…/ but got 'connection lost'` |
| Across runs | the `failed_unchanged` branch of `decideWork` | "a failed row is not sent again unless asked: not sent…": `expected [ … ] to include '  would send 0; unchanged 0; pending 0'` (the `--retry-failed` case passes, as it should) |
| Across runs, the flag | `retryFailed = true` in `parseArgs` | "--retry-failed is a flag beside the selection, given at most once": `expected { plan: true, … } to match object { … retryFailed: true }` |
| Blinding | the labelled-set filter in `writeRefused` | "a full run prints no text and writes refused templates without orgnr, never a labelled one": `expected [ …(2) ] to deeply equal [ Array(1) ]` |
| Length cap | `.slice(0, MAX_STRENGTHS)` | `payload.test.ts` "the payload holds at most two strengths": `expected [ …(5) ] to deeply equal [ …(2) ]` |
| Pattern | `{{antall}}` written again at the second key figure of the pattern | "the prompt's worked pattern passes both tests": `expected [ '{{antall}}', '{{antall}}' ] to have a length of 1 but got 2` |
| Inflections | «omløpshastigheter» out of `FIGURE_NAMES` | `phrase-test.test.ts` "the inflection «omløpshastigheter» is a form of oml and passes": `expected [ …(11) ] to include 'omløpshastigheter'` |
| Central estimate | the capital kind's measured tokens set to the plain kind's | "--plan prints the measured central estimate beside the ceiling": `expected [ …(12) ] to include '  central, measured per answer by pay…'` |

**The recount (decision 1, action point 10).** `.local/scratch-4.3b/recount-main.mjs`, every covered AS's default analysis through the request path's reads, before and after the cap, on the local database with `.local/document-run-5.4/` restored: 10 371 subjects, 4 632 analyses both times; **103 digests change, all of them groups with three to seven strengths (45, 26, 25, 6, 1), none other**; strengths after: 0 in 3 011, 1 in 752, 2 in 869. Equal to checkpoint 1's count.

**`pnpm explain --plan --all` after the five tasks** (`.local/scratch-4.3b/plan-all-after.txt`): 4 573 to send, 287 with a capital gap; the measured central $1.3929 per send; one send's ceiling $5.7343, over 3 attempts $17.2029 (the prompt is longer, so up from $17.0596). No stale row, none failed_unchanged.

**Local database state.** The migration was applied with `supabase migration up`. To export the seed without `pnpm seed` (the old seed's migration id refuses on the new schema, and `pnpm seed` would truncate the 39 sample rows), the dump's 1 190 documents and 2 368 columns were deleted by key, checked to be exactly `.local/document-run-5.4/`'s and to leave the seed's 1 595 and 3 188 (`.local/scratch-4.3b/unload-dumped-documents.mts`), then `pnpm derive`, `pnpm seed:export`, and `pnpm restore:documents` (2 785, 5 556, 2 537, 10 371, as the README states). The export changed only `manifest.json`'s `migration_id`; every data file is byte-identical. The 39 sample rows stayed in the table throughout, and a copy is in `.local/explanation-samples-4.3b/explanation.json`. **Full verification's `pnpm seed` will truncate them**: put them back from that copy after it (they pass the batch check, being sample rows generated before 2026-11-29).

**Changes the spec did not ask for**, each with what showed it was needed:
- The batch check exempts sample rows generated before 2026-11-29 (only sample rows since review fix R10): the 39 sample rows of runs 234–252 have `batch_id` NULL (4.1's `collect` wrote NULL; query of the local table: 39 rows, 0 with a batch), and their ids were never stored, so a plain «explained ⇒ batch_id» check would refuse the migration or their restore.
- An uncollected batch whose every request is a stale company's is marked collected without being read: otherwise the rewritten "a stale company's request…" case reached the model for nothing (the old test "its batch is never read").
- A failure with no row (`recordFailure`): an expired request at its last attempt, and a lost batch's company at its last attempt or with no analysis to send, are counted `failed` and listed in `run.step2.failures` but write no row (decision 5).
- The worked pattern's driftsmargin part is two sentences, not three, and it now shows a second key figure (totalkapitalrentabilitet, a slot set `MINIMAL` holds): with three sentences it broke decision 1's «one or two sentences for each item», and without a second figure it could not show writing one without `{{antall}}`/`{{aar}}`.
- `test/explanation/real-slots.test.ts` (demo A 39 → 34 slots), `payload.test.ts` (demo A's third strength gone) and run.test.ts's wording count («under medianen» 6 → 4): the cap removes demo A's third strength, andre, and its five slots.
- `test/db/seed.test.ts`'s explained rows got a batch (`ae7b1a7`): the batch check refused them (`pnpm test:db`).
- `--retry-failed` given twice is refused, as the other arguments are.

**Open for the next steps:**
- `test/db/derive.test.ts` "rebuilds exactly the rows the table held" fails on this local database (1 419 of 2 537): it expects the seed's fingerprints only, and the table holds the restored dump's. It passes on a seed-only database, as in CI; full verification runs it after `pnpm seed`, before `pnpm restore:documents`.
- The docs (AGENTS.md, the technical note, the PRD if AD-7 changes, `epics.md`, README's explain section) still name `pending` and the key `orgnr`; they are the Docs task's. `src/explanation/figure-test.ts`'s and the seed loader's types no longer have `pending`.

**Review fixes R1–R12 (2026-11-29, from the Review Triage Log).** One commit each, `0664271` … `da8c01c`. Each guard was removed once with `.local/scratch-4.3b/guards.py` (entries in `guards-more.json`), its test run and the file restored:
- **R1** (`bbeb8ef`): `batchClient` over an injectable `BatchesApi`, which `createModelClient` builds over `client.messages.batches`; four stub tests. Without the 404/410 mapping in `available`: "a batch the API does not know" and "a 410 mid-stream" fail (`expected Error: 404 status 404 … to deeply equal Error: batch b is unavailable: not_found`); without the `results_url` check: "an ended batch with no results_url" fails (`promise resolved "[]" instead of rejecting`); with `entries.next()` outside `available`: "a 410 mid-stream" fails (`expected Error: 410 status 410 … to deeply equal … gone`).
- **R2** (`a74959b`): two DB tests. With the collected-batch refusal skipped for rows: "rows written to a batch already collected are refused" fails (`promise resolved "undefined" instead of rejecting`); with the other-batch check weakened to `batch_id === null`: "a row naming another batch … is refused" fails (the same).
- **R3** (`17540ea`): two run tests. With `attempt > MAX_ATTEMPTS`: "a batch lost at a company's last attempt…" fails (`expected +0 to be 1`, the company dropped silently); without the `batch_lost_no_analysis` branch: "a lost batch's company with no analysis to send…" fails (`TypeError: Cannot read properties of null (reading 'payload')`).
- **R4** (`06cc0be`): `writeRefusedFile` exported and tested in a temporary root. With `w` for `wx`: `promise resolved "undefined" instead of rejecting`; without the mkdir: `ENOENT … run-17.jsonl`.
- **R5** (`b6be89b`): an expired request with neither analysis is recorded only. Without the branch: "an expired request of a company with no analysis to send…" fails (`expected true to be false`, a failed row written).
- **R6** (`0664271`): `pendingBatches` takes only batches of the run's `sample` value. Without the filter: both cases of "…uncollected, outside its ceiling, its company sent new (R12)" fail (`expected [ …(12) ] to include '  would send 1; unchanged 0; pending 0'`).
- **R7** (`8df9421`): the not-a-subject skip in every run. With it only in a full run: "a sample run skips the uncollected request of a company no longer a subject…" fails (`Error: no such subject`).
- **R8** (`3f7fccb`): `withRefusedFile` writes the file also when the run throws. Without the write on the error path: "a run that ends in an error still writes the texts refused before it" fails (`expected [] to deeply equal [ '1' ]`).
- **R9** (`421a34d`): the two log lines; tested by the lost-batch and refused-file tests' exact lines, and a new "a run whose only refused text is a labelled company's writes no file and says so". A log change, no guard.
- **R10** (`8a9b600`): the batch check exempts only `sample` rows before 2026-11-29; the guard block raises "an explained row without a batch that is not a sample row written before 2026-11-29". With the guard's condition made `false`: "the migration refuses, with its message…" fails (`promise resolved "[]" instead of rejecting`). With the old constraint put back on the local database: "a full-run explained row without a batch is refused whatever its generated_at" fails for 2026-11-28 and 2020-01-01 (`promise resolved "[]" instead of rejecting`). `test/db/seed-explanations.test.ts`'s fixture rows (full-run, no batch, 2026-11-27) now carry a batch, since the check refused them. **Applied to the local database** as the owner by `.local/scratch-4.3b/apply-r10.mts`: it refuses any host but `localhost` and `127.0.0.1` (`SUPABASE_DB_URL` read as `test/db` reads it), and in one transaction drops `explanation_batch_check` and adds it as the migration file states; the 39 sample rows pass it. A fresh database gets it from the migration.
- **R11** (`da8c01c`): comments only.
- **R12** (`336deed`): the coverage test sums with `counts.failed` and holds a stale row and a lost batch (8 subjects, `failures` with the stale row's and the lost batch's entries). A test fix, no guard.


**Confirmation run 1, the same 20** (run.step2 id 460; Meinich's yes to $0.0714 after `--plan`, id 459):
- Attempts: [19, 1]. On the first attempt 18 of the 19 sent passed; 1 was refused as `compares_with_boundary` (counted again over the first batch's results, no model call). The company with nothing to explain was not sent.
- Result: 19 explained, 0 failed, `failure_reasons` {}. The threshold (at least 18 of 19, from the run record) is met.
- Cost: 70 777 tokens in and 7 614 out, $0.0054.
- Reading: the BMAD session read all 19 stored texts. They run from 2 to 6 sentences, median 3. None recommends, sums, ranks profit against capital, or speaks of other years. Each follows the worked pattern; the later key figures are written without `{{antall}}`/`{{aar}}`.
- Found in reading: one text reads «bedre enn 100 % av 227 sammenlignbare selskaper», because the placement slot says 100 %. Wording around the capital slots: «kapitalen ville frigjøre … om omløpshastigheten nådde den».

**Confirmation run 2, the capital sample** (run.step2 id 462; Meinich's yes to $0.0724 after `--plan`, id 461):
- Attempts: [19, 3, 1]; 1 unchanged (stored in run 460 under the same digest, model and prompt).
- First attempt: 16 of the 19 sent passed. The 3 refused were `causal_phrase` («, så dette er …»), `absence_claim` («Det er ingen gap i driftsresultatet …») and `wrong_figure_name` (the working capital's parts named outside an aside before `{{arbeidskapital.gap}}`; readable, a refusal that errs towards refusing, as in 4.3a). All three were counted again over the first batch's results, with no model call.
- Result: 19 explained + 1 unchanged = 20 of 20, 0 failed, `failure_reasons` {}. The threshold (at least 19 of 20) is met.
- Cost: 90 591 tokens in and 19 624 out, $0.0094. The largest answer was 2 578 output tokens; none was cut at `max_tokens`.
- Reading: the BMAD session read all 20 capital texts. They run from 2 to 11 sentences. Each names every capital gap with its rank right after its gap, names at most two strengths, never adds or ranks profit against capital, and says nothing of other years.
- Found in reading:
  - «Kundefordringsdagene er 1 dager»: the slot's unit is not singular for 1, from the engine's text, not the model's;
  - «bedre enn 100 %» again, for a cost share;
  - awkward but correct capital wordings («kapitalen ville frigjøres med … kr», «har et kapitalgap på … kr én gang»).

**The full run** (run.step2 id 464; Meinich's yes to $17.2029 after `--plan --all`, id 463; `pnpm explain --all --max-usd 17.21`, 14 min 33 s):
- Before it, a read-only copy of `register.explanation` (39 sample rows: 38 explained, 1 failed) and `run.explain_batch` (5 batches) went to `.local/explanation-backup-4.3b-before-full/`.
- Attempts: [4 573, 685, 420]. On the first attempt 3 888 of 4 573 passed (85 %), on the second 265 of 685, on the third 104 of 420. Three batches, each collected; no batch lost, none expired.
- Result: 4 257 explained, 316 failed; unchanged 0, `failed_unchanged` 0, `stale_failed` none. The run exits 1 because a row failed (`runExplain`).
- Failure reasons: `required_slot_missing` 239, `compares_with_boundary` 30, `absence_claim` 17, `note_paraphrase` 11, `repeated_slot_words` 8, `causal_phrase` 6, `direction_outside_slot` 2, `wrong_figure_name` 1, `figure_without_name` 1, `rank_word_outside_slot` 1.
- `required_slot_missing`: all 239 lack the note `{{mangler.dokument}}`, each a payload with a note and no capital gap, counted over the third batch's results with no model call (`.local/scratch-4.3b/full-why.ts`). 3 951 of the 4 257 explained rows use the note, so the model left it out of about 6 % of the note payloads at every attempt.
- Coverage (from run.step2's counts): explained 4 257 + failed 316 + unchanged 0 + `failed_unchanged` 0 + Σ`empty` 3 724 + `nothing_to_explain` 59 + `no_peer_group` 2 015 + `without_capital_gap` 0 = 10 371 = subjects.
- Blinding: `--all` printed no text. 252 refused templates went to `.local/explain-refused/run-464.jsonl` as `{reason, attempt, template}`; 64 of the labelled set were counted only.
- Cost: 20 247 945 tokens in and 2 503 766 out, $1.6383, against a central estimate of $1.3929 for one send.
- R5/R6 (decision 6): over the 4 257 stored full-run templates, outside slots, «høyere enn grensen», «lavere enn grensen», «når ikke», «har ikke» and «mangler» occur 0 times each.

**The high estimate** (Meinich, 2026-11-29, after run 462): the high output per answer is never below the measured central of its payload kind (`costPlan` in `scripts/explain/plan.ts`). Its test is `test/explain/run.test.ts` "its output is never below the measured central for a payload with a capital gap". With the guard removed it fails: «expected 600 to be greater than or equal to 1244».

## Spec Change Log

- **2026-11-29, Meinich (checkpoint 1):**
  - **Thresholds, replacing 4.3a decision 9 for 4.3b's confirmation runs:** the same 20, at least 18 of the 19 sent stored after `MAX_ATTEMPTS`; the capital sample, at least 19 of 20 stored. The first attempt is reported, not required.
  - **Corrections the review session checked:** run 252 had 17 refusals, not 18 (run.step2 id 252: 34 sent, 17 stored). There are never four capital gaps (`capitalGapOrder` slices at `RANK.length` = 3, `explanation-payload.ts:286`).

- **2026-11-29, Meinich (approval of the spec):**
  - **R16's criterion, stated honestly** (also in `epics.md` Story 4.3b): a result the API still holds is always collected before anything is sent again; a result the API no longer holds is recorded lost, with its reason, in `run.explain_batch` and `run.step2`; sending again is counted in the ceiling. «Never loses a paid request» cannot hold for a batch whose results the API has deleted.
  - **The migration test** takes the guard out of the migration file by fixed markers and fails when they are missing, so it fails when the guard is removed from the migration, not only from the test.
  - **Two more matrix rows:** the stale-row exception under the new write rule, and every subject in exactly one count.

- **2026-11-29, Meinich (yes to the same 20's ceiling, $0.0714, run.step2 id 459):**
  - **The thresholds are counted from the run's own record** (`explained` and `failure_reasons` in `run.step2`), never from `register.explanation`, for both samples (decision 3).
  - **R13: option A.** The write rule stays. The case goes to `deferred-work.md`, owner Story 5.5, with the seed loader's handling: it withholds a row with another digest and writes the reason to stderr.
  - **Deleting rows:** document rows leave and return only through `pnpm seed` and `pnpm restore:documents`, as verification steps 3 and 7 say. Anything else that deletes rows in the database is asked first. The implementation subagent's deletion of the dump's document rows before the seed export is recorded in the session file.

- **2026-11-29, Meinich (yes to the capital sample's ceiling, $0.0724, run.step2 id 461):** the capital threshold counts `explained` + `unchanged` against 20 (decision 3). The high estimate's output is never below the measured central per payload kind, with a test, in its own commit after the capital sample and before `--plan --all`. «bedre enn 100 % av …» goes to `deferred-work.md`, owner 5.5.

- **2026-11-29, Meinich (after the capital sample, run.step2 id 462): «1 dager» is fixed in 4.3b, before `--plan --all`.**
  - **Why now:** `analysisDigest` takes each slot's text. Fixed after the full run, every company with a day value of ±1 would get a new digest; the loader would withhold its text and it would be sent again. The fault is also on the page today.
  - **Measured first,** reading every default analysis with no write: 3 of the 4 632 hold a day slot «1 dager», all in `egen`, and none «−1 dager» (771 day slots in all).
  - **The fix** (`209a497`): `formatDays` writes «1 dag» and «−1 dag». The number parser reads «dag» as the days unit, so `format.ts` stays its oracle (`test/explanation/format-coverage.test.ts`). The figure test is not weakened. A known-good case holds «1 dag».
  - **Guards removed once:** without «dag» in the parser, 7 tests fail; without the singular in `formatDays`, 2 fail.
  - **Tests run:** the unit tests (2 721), and the chromium e2e specs that touch days (`demo-payload`, `demo-waterfall`, `key-figures`, `provenance`: 37 passed).

- **2026-11-29, Meinich (after the full run, run.step2 id 464):**
  - **The 316 failed rows stay failed;** no `--retry-failed` run. 4 257 of 4 573 sent (93 %) after three attempts is 4.3b's measured result. The full run has no threshold of its own (decision 3 set those of the two confirmation runs).
  - **The note to Story 4.4:** 239 of the 316 failed only on `required_slot_missing` for `{{mangler.dokument}}`. The note is fixed text, so the card may place it itself and R14 stop requiring it; 4.4 decides, and 5.5 then runs the text again (`deferred-work.md`).
  - **The rows around full verification:** right before step 3, `register.explanation` and `run.explain_batch` are dumped to `.local/explanation-run-4.3b/` (never deleted) with a count and an md5 over the rows; after step 7 the rows go back as `derive` with INSERT, the count and md5 are compared, and `pnpm explain --plan --all` must give unchanged 4 257, `failed_unchanged` 316 and would send 0.
  - **Upstream:** AD-7's "Coverage" said every 62.100 company has a stored explanation. With the 316 kept failed it says a company has a stored text, a recorded failure or a counted reason (the technical note, `epics.md`'s AD-7 line); FR-52 gains the consequence that a text refused at its last attempt is not stored, with a `(change)` line in the PRD's `.memlog.md`.

## Review Triage Log

### Review of the diff from `a128be7` (2026-11-29)

Three layers: Blind Hunter (BH), Edge Case Hunter (EC) and Verification Gap (VG). The BMAD session checked each finding against the code before its verdict. The diff left out `_bmad-output/`; the spec went to EC as its claims file.

| # | Layer | Finding | Verdict | Route |
|---|---|---|---|---|
| R1 | VG, BH | `createModelClient`'s `ended` and `results` (404, 410, `results_url` null, a 404 mid-stream) are untested; only `toBatchUnavailable` is | medium: a real lost batch could crash the run with every test green | patch: a client built over an injectable batches API, tested with a stub (three cases, and a 529 passes through) |
| R2 | VG, BH | `write`'s one transaction is shown only with no rows; the "row names another batch" guard is untested | medium | patch: DB tests writing rows to a collected batch and with a mismatched `batch_id`, each refused with the table unchanged |
| R3 | VG, BH | `lost()`'s last-attempt branch and `batch_lost_no_analysis` are untested | medium: `>=` → `>` would drop companies silently | patch: one test for each |
| R4 | VG | the real refused-file writer (mkdir, `wx`) is untested | low | patch: the writer exported and tested in a temporary root |
| R5 | EC | `batch_expired` before the last attempt, when the company now has no analysis, goes to `fail()` and writes a failed row | low: against decision 5 | patch: recorded only, no row; a test |
| R6 | EC, BH, VG | `pendingBatches` reads uncollected batches of both `sample` values. A sample run collects a full run's batch and writes its rows (R12). Its lost companies go into the ceiling, and `pending` and `attempts[0]` disagree. The same orgnr can be sent twice in one batch under two sample values | medium | patch: a run collects only batches of its own `sample` value; tests in both directions |
| R7 | EC | in a sample run, a request of a company deleted since (not a subject) is not skipped. Its failed row breaks the FK, the write rolls back, and every later run throws | low | patch: the not-a-subject skip applies in every run |
| R8 | EC, BH | texts refused before a run ends in an error are never written to the refused file | low | patch: written also when the run throws; a test |
| R9 | EC, BH | the refused-file log names the file when none was written, and `lost()` says every company is sent again when some are not | low | patch: the two log lines say what happened |
| R10 | BH, EC | the batch-check exemption rests on a `generated_at` the writer chooses, and an explained row with no batch written on 2026-11-29 before migrating gives a bare check violation | medium | patch: exempt only `sample` rows before 2026-11-29; the guard raises a clear message otherwise; a DB test that a full-run explained row with no batch is refused whatever its date; applied to the local database |
| R11 | BH, VG | stale comments: the header of `run.ts` (pending rows, lines 15, 31–32, 43, 172, 234), the `Options` JSDoc stacked on `retryFailed`, and the `phrases.ts` comment saying the model wrote «omløpshastigheter» (none of the 227 templates holds it) | low | patch: corrected |
| R12 | EC | the coverage test sums distinct failed orgnrs from `failures`, which also hold stale orgnrs (already under their no-text count), `not_covered` and a lost batch's null orgnr | medium: (h)'s sum would double-count in a run with stale rows | patch: the sum uses `counts.failed`, and the test holds a stale row and a lost batch |
| R13 | BH, EC | a failed attempt over an explained row under an older digest, model or prompt is dropped by the write rule: the row stays, later runs send it again, and `--retry-failed` never applies | medium | defer (Meinich, 2026-11-29, option A): the rule stays; `deferred-work.md`, owner Story 5.5 |
| R14 | EC | two runs at once: one collects the other's in-flight batch | low | reject: one run at a time; the fix is a lock |
| R15 | EC | `wx` refuses a refused file from an earlier database with the same run id | low | reject: only after a database reset; refusing is what keeps an old file |
| R16 | EC | constraint names may differ between environments | false | reject: Postgres names unnamed checks deterministically (`explanation_check2` is the third table check of 20261126120000) |
| R17 | EC | AGENTS.md's «a failed or pending non-sample row» names a removed status | false | reject: that sentence is `pnpm classify`'s, about `register.classification` |
| R18 | BH | the refused file's `attempt` is always `MAX_ATTEMPTS` | low | reject: the spec names the field; it holds when a later change keeps earlier refusals |
| R19 | BH | `PRICE_DATE` moved without evidence | false | reject: read on the pricing page 2026-11-29 (decision 8; Design Notes) |
| R20 | BH | `CENTRAL` is hard-coded from runs under the old prompt and payload | low | reject: decision 7 asks for exactly these measurements; the comment names its runs, and the confirmation samples measure again |
| R21 | BH | the write rule lives only in the upsert; no trigger, no FK from `batch_id` to `run.explain_batch` | low | reject: decision 4 names the upsert's `WHERE`; an FK into schema `run` would bind the seed, which never holds `run` |


### Review of PR #97 (review session, 2026-11-30)

Posted on `d2bca63` by Meinich, with CI green: https://github.com/IBE160-2026/G97-meinich/pull/97#pullrequestreview-6117213923. Five line comments, each the review session's. Meinich merged with no change. P3 and P4 go to `deferred-work.md`; P1, P2 and P5 need no change.

| # | Finding | Route |
|---|---|---|
| P1 | `run.ts:800`: between `model.submit` and `recordBatch` a stop leaves a paid batch out of `run.explain_batch`, and the logged id is its only trace; nothing reads it back | acknowledged; no change: the window is small, and the id is in the log |
| P2 | `explain.ts:123`: the write rule is as decision 4 says; its consequence is R13, which is why the confirmation thresholds were counted from `run.step2` | acknowledged; R13 is already on Story 5.5 |
| P3 | `plan.ts:23`: `CENTRAL` is off both ways against the full run, which averaged 3 566 tokens in and 441 out per request (run 464, 5 678 requests); the total was close only because the errors offset | Story 5.5: measured again from run 464 per payload kind, with no model call, before its run (deferred-work.md) |
| P4 | `request.ts:66`: the 239 note omissions are systematic; if Story 4.4 lets the card place the note, R14's change comes with its own known-bad and known-good cases, and the card always shows the note when the payload has it, or it is a weakening | Story 4.4, added to the note's entry (deferred-work.md) |
| P5 | the migration's date exemption, line 57: every one of the 39 sample rows passes the check, and every full-run row has a batch | acknowledged; no change |

## Design Notes

**Measured at checkpoint 1 (2026-11-29, local database, no model call; totals only):**
- **`--plan --all`** (run.step2 id 268, 212 s):
  - 10 371 subjects: 4 632 with a peer group, 3 724 empty groups, 2 015 with no peer group;
  - 59 have nothing to explain; it would send 4 573;
  - ceilings: $5.6865 for one send, $17.0596 over 3 attempts;
  - the code's central estimate is $1.1538 (`CENTRAL`, 250 output tokens per answer).
- **Measured tokens** (runs 234, 237, 247, 250, 252):
  - 145 answers: 492 458 in, 147 949 out;
  - the same 20: 2 930 in and 582 out per answer; the capital sample: 3 634 and 1 244;
  - the central estimate for 4 573 is $1.94 per send at the flat average, or $1.39 weighted by payload kind (287 of 4 632 have a capital gap).
- **Payload** (`.local/scratch-4.3b/count-result.json`):
  - capital gaps: 1 in 115 groups, 2 in 100, 3 in 72;
  - strengths: 0 in 3 011, 1 in 752, 2 in 766, 3–7 in 103;
  - the profit gap in 3 441;
  - the note in 4 313;
  - 845 labelled-set companies have a peer group.
- **`{{antall}}`/`{{aar}}`** (131 complete templates of runs 234–252; `.local/scratch-4.3b/twice-result.json`; issue #95 comment 7257328072):
  - 20 refused for that alone at the time, 19 with today's rules;
  - with the repeat allowed, 14 of the 19 pass;
  - no stored text repeats them.
- **Batch:**
  - 4 573 requests, about 9 KB each, about 41 MB;
  - the limits are 100 000 requests and 256 MB;
  - results stay 29 days; expired requests are not billed (batch-processing docs, read 2026-11-29).
- **R5/R6:** none of the wordings outside slots is in the 131 templates; one is in 4.1's 94. **P3's inflections:** none is in the 227 templates.

## Verification

Full verification in the order of AGENTS.md "Testing".

**Run on 2026-11-29, after the full run, at `b6de4ba`** (logs in `.local/scratch-4.3b/verify-*.log`):
1. `pnpm check:pins`, `pnpm check:env`, `pnpm lint`, `pnpm typecheck`: pass.
2. `pnpm test --maxWorkers=2`: 117 files, 2 721 tests passed.
3. Right before it, `register.explanation` (4 612 rows: 4 573 of the full run, 39 sample) and `run.explain_batch` (8 batches) were dumped to `.local/explanation-run-4.3b/` with a count and an md5 over the rows (`explanation` ordered by `(orgnr, sample)`, `explain_batch` by `batch_id`, which has no orgnr). `pnpm seed` twice and `pnpm seed:export`: `git status seed/` shows nothing changed. The seed emptied `register.explanation`; `run.explain_batch` was untouched (schema `run` is never seeded), its count and md5 unchanged.
4. `pnpm test:db`: 24 files, 249 tests passed. `pnpm test:ingest`: 392 passed.
5. `pnpm build`, `pnpm check:routes`: pass (7 app entries, no server action).
6. E2e, one worker: chromium 209 passed, db-down 7 passed, synthetic (`--no-deps`) 31 passed.
7. `pnpm restore:documents`: 2 785 documents, 5 556 columns, 2 537 fingerprints, 10 371 classification rows.

After step 7 the 4 612 explanation rows went back as `derive` with INSERT, in one transaction refusing a non-empty table (`.local/scratch-4.3b/explanation-run-insert.mts`). The count and md5 of both tables match the dump. `pnpm explain --plan --all` (run.step2 id 486) sent nothing: would send 0, unchanged 4 257, `failed_unchanged` 316, stale rows none.
