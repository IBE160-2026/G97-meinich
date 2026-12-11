---
title: 'Story 5.7: Runs from a fresh clone'
type: 'feature'
created: '2026-12-08'
status: 'done'
baseline_commit: '30af3f60075e1da56ea75d7dc5b2845eb1e39283'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-5-context.md'
  - '{project-root}/_bmad-output/planning-artifacts/epics.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** v1 is not yet shown to run from a fresh clone on a clean machine without the authors' keys (FR-73, NFR31/SM-9, NFR29/SM-7; issue #110). Nothing proves that no request leaves for the register or a model host. `pnpm seed:full` does not exist. Several states are unchecked at 320 px, and six deferred entries that name this story are open.

**Approach:** Close the gaps with tests that fail when their guard is removed:
- a no-egress guard on the built server and on `pnpm seed`;
- a per-table seed-state comparison across two loads;
- `pnpm seed:full` as a wrapper over the existing batch steps and loader;
- the missing 320 px states;
- the deferred timing and flake fixes.

Then Meinich runs the README from a fresh clone in a GitHub Codespace, following a checklist, and the PR records the run together with `pnpm audit`.

## Decisions (Meinich, 2026-12-08)

1. **Story 5.3 is cut.** Its own commit in this PR edits:
   - `epics.md`: 5.3 marked «Cut»; the FR-68 and FR-72 coverage lines and the order list corrected.
   - `sprint-status.yaml`: 5-3 gets `# cut (Meinich, 2026-12-08)` and leaves the delivery order.
   - PRD: FR-68, :1082, :1119, and SM-1 with three layers.
   - Technical note: :337, :448, :559, :602. pgvector stays Deferred.

   Each document that keeps a `.memlog.md` gets a `(change)` line.
2. **Notice under `full` (approved).** `explanation.card.fullDataset`: «Forklaringstekstene er bare skrevet for demodataene. Med det fulle datasettet vises ingen forklaring.» It replaces `explanation.card.noText` on `full`. `explanation.card.nothing`, which is computed and needs no stored text, still comes first.
2b. **"Five commands" becomes "the README's commands"** in the AC (`epics.md:2828`), in FR-73 (`epics.md:76`, and the PRD's «~five»), and in technical note :526. The README is not cut to five. The correction is recorded under Spec Change Log.
3. **No explanation text on `full`. The figure test is unchanged.** Under `full`:
   - `pnpm seed:full` neither exports nor loads `explanation.csv`.
   - The card shows a notice instead; its wording is proposed at checkpoint 1b.
   - A test fails if a `full` load inserts an explanation.
   - FR-73 (`epics.md:76` and the PRD, «explanations shown only where their digest matches») and AD-13 are corrected to say this, in this PR, with `(change)` lines.
4. **Clean machine.** The clean machine is a GitHub Codespace (standardLinux32gb, 4 cores/16 GB, Linux) on `story/5.7-fresh-clone`, following `docs/fresh-clone-checklist.md`. The Windows-specific steps (`corepack enable` as administrator, PowerShell 5.1) are not tested on a clean machine; they are checked on the development machine and by reading, and the PR says so. No second clone or stack is made on the development machine.
5. **Testing `seed:full`.**
   - Automated: fake steps, plus a rolled-back load of a small `full` fixture.
   - Real run: in the Codespace only, `pnpm seed:full` with a one-company document list, timed. If a full ingest takes too long, the PR and the README say so.
   - It never runs against the development database.
6. **`defaultAnalysis`'s share of the seed's load time (deferred-work.md:399) is accepted for v1.** The entry is closed with this decision. The guard is `timeout-minutes: 6` on CI's seed steps.
7. **`restore:documents`' real path (deferred-work.md:229) moves out of 5.7.** A real-path test would commit rows and be a fourth such test, where AGENTS.md allows exactly three. A fresh clone has no dump. The entry stays in deferred-work.md with a GitHub issue for Epic 6's first follow-ups as its owner, linked from the entry.
7b. **Classifications under `seed:full`.** `seed:full` runs `pnpm seed` first, so `register.classification` always holds the committed seed's rows, whether the database starts empty, holds `demo` or holds `full`. When `register.explanation` holds rows, it runs `pnpm dump:explanations` before that `pnpm seed`. If the dump refuses (for example, fewer rows than the newest dump), `seed:full` stops before the seed with the dump's message. The order is: dump if rows, then `pnpm seed`, then `pnpm ingest`, then `--documents <file>` if a list is given, then export, then the `full` load.
7c. **db-down's limit can fail.**
   - The `db-down` project in `playwright.config.ts` gets `timeout: 15_000`, so a path that again takes 18 s fails there and not only at 30 s.
   - In `e2e/db-down.spec.ts`, each test measures its `request.get` and its `page.goto` with `performance.now()` and asserts each is under 10 000 ms. This is a duration, not a page value.
7d. **The network guard patches at a low level:** `net.Socket.prototype.connect`, `tls.connect`, `dns.lookup` and `dns.promises.lookup`. `fetch` (undici), `http.get`/`https.get` and a raw `net.connect` all pass through these.
8. **`cross-spawn` goes to 7.1.1 in the lockfile only**, as PR #85 did for zod. minimatch stays. Afterwards `pnpm audit` shows 0 critical and 0 high, and its output goes into the PR beside the result for `next`.
9. The spec is kept whole. It lands in eight commits:
   1. the 5.3 cut and the document corrections;
   2. `copyIn` and the seed-twice tests;
   3. the no-network test;
   4. `seed:full`;
   5. 320 px;
   6. db-down and peer-assembly;
   7. the README;
   8. the lockfile.

   Review fixes go in their own commit.

## Boundaries & Constraints

**Always:**
- Calls and secrets:
  - No model call.
  - `ANTHROPIC_API_KEY` stays in `.env` and is never printed, committed or logged.
- Database rows:
  - Rows change only through `pnpm seed`, `restore:documents`, `restore:explanations` and `explain`'s own writes.
  - `pnpm dump:explanations` runs before `pnpm seed` when `register.explanation` holds rows.
  - No dump is deleted and no container is stopped.
  - `pnpm seed:full` and `pnpm ingest` never run here.
- Output: totals only for labelled-set companies.
- Copy: all of it in `nb.json`; every displayed number goes through `src/engine/format.ts`.
- E2e:
  - one worker, one project at a time, `synthetic` last, on the seeded database;
  - AGENTS.md step 7 after.
- I/O matrix: each row names the test that fails without its code. The implementation report shows the guard removed and the test's output.

**Never:**
- No change to the figure test or the phrase test.
- No fourth row-committing test.
- `seed:full` is never in the request path.
- No push before Meinich says so.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Test that fails without it |
|---|---|---|---|
| No egress, unit | guard preloaded in a child process | `fetch`, `http.get`, `https.get` and a raw `net.connect` to a non-local host are each refused and logged; a connection to the local database host and port passes | `test/no-egress.test.ts`: "refuses fetch", "refuses http.get and https.get", "refuses a raw net.connect", "lets the database connection through" |
| No egress, server | built app on the seeded DB, every e2e project | no socket to any host but the DB's; the browser requests only its own origin | `e2e/global-teardown.ts`: the guard log is empty and the load marker is present (a missing preload fails); `e2e/fixtures.ts` cross-origin listener |
| copyIn | `test/db/seed.test.ts` "rolls back a load that fails after TRUNCATE" | after the deliberate FK error, the loader connection is idle (`pg_stat_activity` shows no `idle in transaction` for it) | `test/db/seed.test.ts` "leaves no open transaction after a failed COPY" (deferred-work.md:191) |
| db-down timing | each of the 4 paths on the server whose DB is unreachable | `request.get` and `page.goto` each under 10 000 ms; project limit 15 000 ms | `e2e/db-down.spec.ts` "… answers 500 …" with its duration asserts; `playwright.config.ts` `db-down` `timeout` (deferred-work.md:590) |
| Peer assembly | demo A and B, bands 0–2, with exclusions | warm-up run, then the median of 5 runs under 1 000 ms | `test/db/peer-assembly-time.test.ts` (deferred-work.md:276) |
| Seed time guard | CI's two seed steps | each step has `timeout-minutes: 6`; a slower load fails CI | `test/ci-workflow.test.ts` "both seed steps carry timeout-minutes 6" (reads `.github/workflows/ci.yml`) |
| `seed:full`, classifications | empty DB, `demo` DB or `full` DB | dump explanations if rows, `pnpm seed`, then ingest; classifications are the seed's | `test/seed-full.test.ts` "runs pnpm seed before ingest", "dumps explanations first when the table holds rows", "stops before the seed when the dump refuses" |
| No egress, seed | `pnpm seed` with the guard preloaded (CI) | load completes, guard log empty, marker present | CI step "Load the demo seed (no egress)"; `test/no-egress.test.ts` |
| Seed twice | second `pnpm seed` | per-table digest of every `register` table (excluding `register.dataset.loaded_at`) equals the first load's | `scripts/seed-state.ts` and the CI step comparing its two outputs |
| `seed:full`, no list | `pnpm seed:full` | `pnpm ingest` (derive included), export to `.local/seed-full/`, load as `full`; no `--documents` | `test/seed-full.test.ts` "without a list reads no document" |
| `seed:full`, list | `pnpm seed:full --documents <file>` | plain ingest, then `--documents <file>`, then export and load | `test/seed-full.test.ts` "with a list runs the documents pass after the plain run" |
| `seed:full`, no model | its import graph | names no model client, `scripts/classify` or `scripts/explain` | `test/classify/key-boundary.test.ts` (extended) |
| `seed:full`, path | output dir | under `/.local/`; refuses a path git does not ignore | `test/seed-full.test.ts` "refuses an output path git does not ignore" |
| `seed:full`, the tolerated withdrawal failure (change log 2026-12-10) | plain ingest exits 1, derive 0, one new `run.step1` record: plain, ended, no exception, failures exactly `[{orgnr: null, stage: withdrawal, reason: bulk_absent_share_exceeded: …}]` | goes on (documents, export, load); stderr and the last line say the check was skipped, no company deleted, the absent companies stay | `test/seed-full.test.ts` "goes on after only bulk_absent_share_exceeded, and says so on stderr and in its last line" |
| `seed:full`, any other step-1 outcome | another withdrawal reason or stage, an orgnr, two failures, an exception, not ended, another mode, no record or two since the baseline, unreadable failures or entry, `run.step1` unreadable, derive failed, step 1 not run or another exit code | stops before the documents pass with the reason and the demo-seed message | `test/seed-full.test.ts` "stops after %s, before the documents pass, and says why" (one case per condition; each guard removed fails its case) |
| `seed:full`, `run.step1` read | the real step and the queries | as `ingest`, `default_transaction_read_only` on; id as text, ended as boolean, failures as parsed jsonb | `test/db/seed-full.test.ts` "the real step reads run.step1 as ingest through INGEST_DATABASE_URL, read-only", "reads the records above the baseline with the types toleratedWithdrawal reads" |
| `run-ingest`, codes apart | step 1 exits 1, derive 1 | `runIngest` gives `{exit: 1, step1: 1, derived: 1}` | `test/run-ingest.test.ts` "runIngest gives step 1 and derive their own codes, …" |
| `full` and explanations | `full` load | no `explanation.csv` written or read; `register.explanation` empty after the load; card shows the `full` notice | `test/db/seed-full.test.ts` "a full load inserts no explanation"; `test/analysis/explanation-card.test.ts` "on full data the card shows the full notice" |
| Popover | `keyFigures.notInDataset.popover` | EXPERIENCE's text; no `pnpm`, no `seed:full`, no «hele datasettet» | `test/messages.test.ts` :171 and a new "names no command" case |
| 320 px | each state under Tasks | body does not scroll sideways | the named e2e tests |

</frozen-after-approval>

## Code Map

- `scripts/seed-format.ts:18,21,340,380`
  - Holds `SEED_DIR`, `DATASET = 'demo'`, the dataset refusal and `defaultSeedPaths`.
  - Parameterise the dir and the dataset; `demo` stays the default.
- `scripts/seed-export.ts:143–310`
  - `exportSeed(outRoot)`.
  - The allow-list and labelled-set refusals are publication guards: kept for `demo`, skipped for `full` only under `/.local/`.
  - For `full`, no explanation file. Classifications come from the DB, as loaded from the committed seed.
- `scripts/seed-load.ts:114,197–288,385`
  - `copyIn` (deferred-work.md:191).
  - `loadExplanations` is skipped for `full`.
- `scripts/run-ingest.ts:43–50,88–102,251–265`
  - Runs derive itself.
  - `seed:full` calls `main(root, [])`, then `['--documents', file]`, and never `pnpm derive` again.
- `src/server/analysis.ts:381`, `src/analysis/explanation-card.ts:65–134` -- the loaded dataset at request time; the card states (a new `full` state).
- `src/server/about.ts:37,52`, `nb.json` `about.age.dataset.full` -- the existing `full` copy.
- `test/db/peers.test.ts:124,325` -- network spies and the forbidden-host list to reuse.
- `playwright.config.ts:26,62–78` -- two `webServer`s. Add `NODE_OPTIONS=--import` of the guard and `NEXT_TELEMETRY_DISABLED=1`.
- `e2e/seed.ts:291` -- `noSidewaysScroll`.
- `test/db/peer-assembly-time.test.ts:27` -- `LIMIT_MS`.
- `e2e/db-down.spec.ts:40` -- the analysis paths take 18–30 s although the DB at `127.0.0.1:1` refuses at once.
- `.github/workflows/ci.yml:18,64–68` -- the seed steps: 106 s and 104 s on 2026-12-08. CI has seeded since `d1e79bb` (PR #18, Story 1.3b).
- `.gitignore:67` -- `/.local/`.

## Tasks & Acceptance

**Execution** (grouped by decision 9's commits):
1. Planning docs, `sprint-status.yaml`, the memlogs -- decisions 1–3, with Spec Change Log entries.
2. Seed loading and the seed-twice check:
   - `scripts/seed-load.ts` `copyIn`, `test/db/seed.test.ts` -- end the COPY on the reject path; assert the connection is idle after the failing-load test.
   - `scripts/seed-state.ts`, `.github/workflows/ci.yml`, `test/ci-workflow.test.ts` -- a digest per table after each load, compared; `timeout-minutes: 6` on both seed steps, held by the test.
3. `test/no-egress.mjs`, `test/no-egress.test.ts`, `playwright.config.ts`, `e2e/fixtures.ts`, `e2e/global-teardown.ts`, `ci.yml` -- the guard on both servers and on CI's seed; the browser fixture; the teardown.
4. `seed:full`:
   - `scripts/seed-full.ts`, `package.json`, `seed-format.ts`, `seed-export.ts`, `seed-load.ts`, `test/seed-full.test.ts`, `test/db/seed-full.test.ts` -- the wrapper; the dir and dataset parameters; the rolled-back `full` fixture load.
   - `explanation-card.ts`, `nb.json`, `test/messages.test.ts` -- the `full` notice and the popover check.
5. e2e at 320 px:
   - not an AS; empty peer group; search failure; unknown route 404;
   - the three db-down 500 states and the about page with the DB down;
   - the failed subject's `verdi`;
   - the loading fallback, held by a route delay if that is deterministic; otherwise the PR names it as unchecked.
6. Timing tests:
   - `e2e/db-down.spec.ts`, `src/server/db.ts` -- find the 18 s; each path answers within 10 s (deferred-work.md:590).
   - `test/db/peer-assembly-time.test.ts` -- the median of 5 runs after warm-up stays under 1 000 ms (deferred-work.md:276).
7. Docs and the README:
   - `README.md` -- Design Notes' findings and the Codespace's timings (a follow-up commit after the run). It also covers `pnpm seed:full`:
     - what it builds: register data and API key figures for all of 62.100, and documents only for a list the user gives, at about 21 s per document;
     - that it runs `pnpm seed` first;
     - that it calls no model and needs no key;
     - that it shows no explanation text;
     - that new classifications need `pnpm classify`, run separately with a key;
     - how long a full ingest took in the Codespace.
   - `docs/fresh-clone-checklist.md` -- every README command in order, what to note (time per step, OS and Docker versions, Node, errors), and what the PR records.
   - `deferred-work.md` -- the entries at :191, :276, :393, :399 and :590 marked resolved or closed with their decision. :229 gets its owner: a GitHub issue for Epic 6's first follow-ups, because no v1 story owns a dev-only path that a fresh clone never runs.
   - `AGENTS.md` -- `seed:full`, the guard, `seed-state`.
8. `pnpm-lock.yaml` -- `cross-spawn` 7.1.1.

**Acceptance Criteria:**
- **Fresh clone.** Given the Codespace with only the README's prerequisites and no keys, when the checklist runs, then demo A, B and C open and steps 1–6 of the full verification pass. The PR records the time per step, and the real `seed:full` run on one company.
- **Audit.** Given the delivered commit, when `pnpm audit` runs, then nothing is in `next` and nothing is critical or high. The output is in the PR.
- **CI history.** Given the PR, it says that CI has loaded the committed seed on a fresh database since Story 1.3b (`d1e79bb`, PR #18).

## Spec Change Log

- 2026-12-08, Meinich: the AC's «the README's five commands» reads «the README's commands» (decision 2b). The README has seven, and the story was worded from technical note :526.
- 2026-12-08, Meinich: FR-73's «explanations shown only where their digest matches» reads «no explanation text on `full`, with a notice» (decision 3).
- 2026-12-10, Meinich: `pnpm seed:full` joins AGENTS.md's rule on changing local rows, with its own explanation dump, the local rows put back by `pnpm seed` and the step-7 restores, and his yes before it runs on the development machine (triage row 21, `df89f63`).
- 2026-12-10, Meinich: there is no second PC. The clean machine is a GitHub Codespace (standardLinux32gb, 4 cores/16 GB, Linux) on `story/5.7-fresh-clone` (decision 4), because a new clone on the development machine would share Docker and the Supabase stack with the development database (`pnpm db:roles` changes the role passwords, `pnpm seed` replaces the rows), and that stack is not stopped. The Windows-specific steps are checked on the development machine and by reading, not on a clean machine.
- 2026-12-10, Meinich: `pnpm seed:full` tolerates one step-1 failure, the withdrawal check's `bulk_absent_share_exceeded`, and no other (triage row 38). The Codespace run stopped on it after a 9 622 s plain ingest (`run.step1` id 33: 185 of 17 883 stored companies absent, 1.03 %), because the seed's companies were read in October and about 1 % leave the bulk file in six weeks. After a failed plain ingest it reads the records its run started, as `ingest`, read-only, and goes on only on that one failure, said on stderr and in its last line; four I/O rows added. `max_absent_share` in `ingest/config.toml` is unchanged.

## Review Triage Log

Pass 1 (2026-12-09): Blind Hunter (BH), Edge Case Hunter (EC), Verification Gap (VG); one finding the BMAD session made itself (own).

| # | Finding (layer) | Verdict | Evidence | Route |
|---|---|---|---|---|
| 1 | `--out` under `.local/` lets the `full` export `rmSync` every unknown entry: `--out .local/explanation-dumps` or `.local/document-run-5.4` deletes dumps (BH, EC, VG, own) | high | `scripts/seed-export.ts` full branch removes every entry not named in the export; `outputRefusal` accepts any `.local/` subdirectory | patch |
| 2 | `test/db/seed-full.test.ts` makes its output dir under `<root>/.local` with `mkdtempSync`, which fails ENOENT on a fresh clone without `.local/` (EC) | high | line 53; `.local/` is gitignored, so a clone has none until something creates it; the second PC runs `pnpm test:db` | patch |
| 3 | A failure after `pnpm seed` (ingest, documents pass, export or load) says "the full seed was not loaded" while the DB holds the demo seed plus partial step-1 writes under the `demo` tag (BH, EC×3) | medium | `seedFull` returns after step 2 has truncated and reloaded and step 1 has written; no message says to run `pnpm seed`; export/load rejections are not caught | patch |
| 4 | `loadExplanation`'s no-row branch keeps the loaded tag, which no test asserts; dropping it would hide the `full` notice (VG) | medium | `test/db/explanation-read.test.ts` "a company with no row reads as none" checks only `.stored` | patch |
| 5 | `readSeedState`, the digest behind CI's seed-twice check, is never run by a test (VG, BH) | medium | `test/seed-state.test.ts` runs only `--compare` on hand-written JSON | patch |
| 6 | `seedFull`'s stops after a failing `pnpm seed` and a failing `--documents` pass have no test (VG, BH) | medium | the `seed` fake option is unused; the ingest-failure test fails the plain ingest first | patch |
| 7 | The copyIn test's top-level `loader.begin` would commit a reload if the failing plan ever stopped failing (EC) | medium | `test/db/seed.test.ts` "leaves no open transaction after a failed COPY" has no Rollback guard, unlike its neighbours | patch |
| 8 | README says a stopped `seed:full` "reads nothing twice"; its `pnpm seed` truncates the documents a stopped run read (BH) | medium | README `seed:full` section, last sentence; `seedFull` step 2 | patch |
| 9 | The checklist says `restore:explanations` finds no dump, after its own step 3a wrote one (BH) | medium | `docs/fresh-clone-checklist.md` section 2 | patch |
| 10 | The checklist's `seed:full` section never checks that the listed company's documents loaded (BH) | medium | section 3 checks only the card notice and another company | patch |
| 11 | README "Checks" uses `git status seed/`, which always exits 0, and says "as CI runs them" while CI's seed-state and egress checks are absent locally (BH) | medium | README line 56; CI uses `git diff --exit-code seed/` | patch |
| 12 | `docs/ai-log.md`'s new entry has claims that name no test (BH) | medium | the 5.3 cut and the pool `max` claim; "caught by removing each guard" overstates the copyIn destroy | patch |
| 13 | `test/db/seed-full.test.ts` hard-codes `company: 17883` (BH) | medium | line 75; any legitimate re-export changes it | patch |
| 14 | The median of five holds NFR1's 1 s differently, and the PRD does not say so (BH) | medium | Meinich decided the median (checkpoint 1b); the PRD's NFR1 still reads as one run | patch |
| 15 | README repeats "most of the load's time" and lost the duration (BH) | low | README line 165 | patch |
| 16 | CI seed timings differ across ci.yml (104–106 s), README (176/172 s) and the spec (105 s); `db:start` 77 s vs 51 s (BH, own) | low | both CI runs are real: 47509583138 (2026-12-05) and 48108313258 (2026-12-08); state the range once | patch |
| 17 | `epic-5-context.md` still lists 5.3 as backlog, restore:documents as 5.7's, "five commands" open and CI at 30 min (BH) | low | the file was compiled before decisions 1–7 | patch |
| 18 | Each Playwright run leaves a `peerless-egress-*` dir in the OS temp dir (BH) | low | `playwright.config.ts` creates it; nothing removes it | patch |
| 19 | README `seed:full` section lacks the pending full-ingest timing and that dumped `sample` rows come back with `restore:explanations` after `pnpm seed` (BH) | low | spec task 7 lists both | patch |
| 20 | `--documents` list is validated only after `pnpm seed` and a full ingest (EC) | medium | run-ingest refuses a malformed list late; an early check would duplicate the Python list rules | defer |
| 21 | AGENTS.md's row-change rule does not name `pnpm seed:full`, which replaces every register table (BH) | medium | AGENTS.md "Things not to do"; the fix is a policy edit in an agent-context file, Meinich's to make; Meinich chose the fix on 2026-12-10, `df89f63` | patch |
| 22 | The guard's env does not turn off pnpm's update notifier or corepack's network, which could log a refusal on a grader's machine (own) | maybe-false | Meinich's runs logged no refusal (5 processes); settle by running e2e with an expired pnpm update-check cache | defer |
| 23 | Importing `test/no-egress.mjs` for `checkLog` installs the guard in the Playwright runner and the vitest worker (EC) | low | no test or runner makes a non-loopback connection; the fix is a module split | reject |
| 24 | `PEERLESS_EGRESS_DIR ??=` reuses a dir set in the shell (EC) | low | only when a developer sets it by hand | reject |
| 25 | Only the `page` fixture records browser requests (EC, BH) | false | the one other context, `e2e/rate-limit.spec.ts:111`, is Playwright's API client, not an app page | reject |
| 26 | `about:blank` (origin `null`) would count as foreign (EC) | low | Playwright fires no request event for `about:blank` | reject |
| 27 | `dns.resolve*`, `dns.Resolver` and `dgram` are not patched (EC, BH) | low | a call to the register or a model host needs a TCP connect, which the patched `Socket.connect` refuses | reject |
| 28 | `localhost.` and hex IPv4-mapped loopback are refused (EC) | low | a false positive only; nothing uses those forms | reject |
| 29 | A partly written log line makes `checkLog` throw (EC) | low | only after a process is killed mid-append; the throw still fails the run | reject |
| 30 | `parseState` throws a TypeError on a null entry (EC) | low | the files are written by the same script | reject |
| 31 | «Ikke i demodataene» reads oddly under `full` (BH) | low | the AC fixes the popover text verbatim; `full` is local-only | reject |
| 32 | The spec says `loaded_at`, which does not exist (EC) | low | the fix edits this spec | reject |
| 33 | The spec's status and decision cross-references (BH) | false | `in-progress` was the step-3 status, now `in-review`; the change log's "(decision 2)" is corrected to 2b | reject |

Pass 2 (2026-12-09): the review session (RS), after its re-run of the verification on 7395e06 (Meinich's terminal tab «omkjoring 5.7»; all green, chromium and synthetic not re-run).

| # | Finding (layer) | Verdict | Evidence | Route |
|---|---|---|---|---|
| 34 | README's `&&` lines fail with a parser error in Windows PowerShell 5.1, the default shell on Windows 11 and the one the checklist opens (RS) | high | `grep -n "&&" README.md` on 7395e06: :55, :56, :59, :102, :169; one command per line now, and the "Checks" lead-in says to run the next only when the last succeeded. The maintainer-only restore block (`cd ../peerless-seed && …`) is unchanged | patch |
| 35 | The checklist's `Get-Date -AsUTC` exists only in PowerShell 7 ("A parameter cannot be found" in 5.1), and its `;`-joined rows (:58, :65) do not stop on a failure although the text says each step does (RS) | medium | `docs/fresh-clone-checklist.md` :20, :58, :65; now `(Get-Date).ToUniversalTime()` and one command per row (1a–1d, 5a–5b) | patch |
| 36 | The checklist checks out `story/5.7-fresh-clone`, which is not on origin, so the clean-machine run cannot start before a push (RS) | process | `git ls-remote --heads origin story/5.7-fresh-clone` gave 0 lines; `git branch -vv` showed no upstream. Order: push (done on Meinich's yes, `f851af6`), then the Codespace run (decision 4), then the commit with its timings; written into the session file and the PR text | Meinich |
| 37 | README's prerequisites name Node 24.21.0 and uv 0.12.10 but give no command to install either; :102 repeats the uv link (BMAD session, while rewriting the checklist for the Codespace; patched by the review session on Meinich's request, 2026-12-10) | medium | `README.md` :13 and :102 on `1adb02d`. Now: Node by `nvm install` and `nvm use` on Linux and macOS (read `.nvmrc`), `node-v24.21.0-x64.msi` from nodejs.org/dist on Windows; uv by its versioned installer, `https://astral.sh/uv/0.12.10/install.sh` and `install.ps1` (the form "Request a specific version by including it in the URL" on docs.astral.sh/uv/getting-started/installation/; both URLs answered 200, redirecting to `releases.astral.sh/github/uv/releases/download/0.12.10/`); :102 points to the prerequisites; checklist rows 1–2 follow the README | patch |
| 38 | `pnpm seed:full` stops on every grader's machine: the plain ingest's withdrawal check refuses when more than 1 % of the stored companies are absent from the bulk file, and the seed's companies were read in October (found: review session, Codespace run; decided: Meinich) | high | `.local/codespace-5-7/fc-logs.tgz` (`fc-full.log`; the Codespace is deleted) and `run.step1` id 33 in the Codespace database (2026-12-10): one failure, `bulk_absent_share_exceeded: 185 of 17883 …`, exit 1 after 9 622 s; 289 seed rows not refreshed, read 2026-10-11 and 2026-10-30. Fixed in `8c09e5e`: only that failure is tolerated, and said | patch |
| 39 | The Codespace's `seed:full` run on `289c5e2`, with one company's documents, recorded (found: review session, Codespace run) | record | `.local/codespace-5-7/fc-logs.tgz` (`fc-full2.log`, copied from the Codespace before it was deleted; local, gitignored) and the review session's curl against `pnpm start` there (2026-12-11): `pnpm seed:full --documents .local/one-company.json` exit 0 in 9 787,3 s (about 2 h 43 min), started 08:31:34 UTC; plain ingest «Wall time: 9464 s»; `run.step1` id 34 «194 of 17883 stored companies absent from the bulk file (1.08 %, limit 1.00 %)», tolerated, said on stderr and in the last line; documents run id 35: 812664522 2021–2024 reconciled, 2025 `failed_reconciliation`, «read: 5 documents in 111.3 s of reading», «Wall time: 123 s»; derive read 1 599 current columns and wrote 1 458 fingerprints; «seed:full: loaded full: company 18569, document 1600, explanation 0»; `git status --short` empty. Pages: 812664522 on «Nøkkeltall og gap» shows no «Ikke i demodataene», and 2025, the compared year, reads «Regnskapet for 2025 kunne ikke leses sikkert», «Avvik ved avstemming: sumEiendeler ≠ sumEgenkapitalGjeld»; 922425620's Oversikt shows the full-dataset notice; a 62.100 AS outside the demo with no documents shows «Ikke i demodataene». README «Measured times» and the `seed:full` section, and checklist section 3 and 5, carry these figures; the checklist's row on 812664522 now asks for figures or the reason a document could not be read, not figures alone | patch |
| 40 | The final review of PR #112 (GitHub review 6298599054, on `9984d07`, one nit): `test/no-egress.mjs:4` says the guard refuses «every outgoing socket and name lookup», but it patches `dns.lookup` and `dns.promises.lookup` only, so a `dns.resolve*` query could leave; the TCP connect after it is refused (RS) | low | nothing calls `dns.resolve` today, and AGENTS.md names the four patched calls correctly | defer: `deferred-work.md` (L612), owner Story 5.9. Added to this log after the merge (Epic 5 retrospective, 2026-12-11); the merge was not held for it |

## Design Notes

README walk-through, from "Running Peerless locally" to "Seed". It was read, not run:
1. Prerequisites lack uv 0.12.10, which `pnpm test:ingest` needs. On Linux, Playwright needs `install --with-deps chromium`.
2. On Windows, `corepack enable` needs an administrator shell when Node lives under Program Files.
3. The first `pnpm db:start` pulls the Supabase images, which the README does not say: 51 s on CI, and longer on a home line.
4. The "Checks" block omits `pnpm test:db`, `pnpm test:ingest` and the e2e project order.
5. :59 names one row-committing spec; there are three.
6. `pnpm seed` is given as 3–4 min. It took 198–205 s on the development machine and 105 s on CI; the Codespace's figure replaces it.
7. There is no total time, while a grader has 15–20 minutes.
8. `pnpm seed:full` is absent.
