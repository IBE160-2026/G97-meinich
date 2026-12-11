# Fresh-clone checklist (Story 5.7)

Story 5.7's acceptance run: Peerless from a fresh clone on a clean machine, a GitHub Codespace (standardLinux32gb: 4 cores, 16 GB, Linux) on `story/5.7-fresh-clone`, following the README alone, with no key and no account (FR-73, NFR31/SM-9; spec decision 4). A new clone on the development machine would share Docker and the Supabase stack with the development database, so the clean machine is the Codespace. Do not copy `.env`, `.local/` or `node_modules/` into it.

The Windows-specific steps (`corepack enable` as administrator, Windows PowerShell 5.1) are not tested here: they are checked on the development machine and by reading, and the PR says so. Every command below runs in the Codespace's bash terminal.

Time every step with `time <command>` (bash prints `real` after the command's own output) and copy every error message whole. The last section says what goes into the pull request.

## 0. The machine

In the browser, on the repository's page: **Code → Codespaces → … → New with options**, branch `story/5.7-fresh-clone`, machine type 4-core. Time from pressing **Create** until the terminal is ready.

| What | Command | Value |
|---|---|---|
| Time from «Create» to a ready terminal | (stopwatch) | |
| OS and kernel | `uname -a` | |
| CPU cores | `nproc` | |
| Memory | `free -h` | |
| Docker (client and server) | `docker version` | |
| Git | `git --version` | |
| Node before the install below | `node -v` | |
| Date and time (UTC) | `date -u` | |
| The branch and commit the Codespace opened | `git status`; `git log -1` | |

### The prerequisites

The README's prerequisites: Git, Node 24.21.0 (`.nvmrc`), Docker running, uv 0.12.10 for the step-1 tests, pnpm through corepack, and on Linux Playwright's `--with-deps`. Install exactly these and nothing else from the project. Where the README gives no command for a step, that is a finding: write it down, with the command you used instead.

| # | Command | Time | Notes / errors |
|---|---|---|---|
| 1 | Node, as the README's Linux line says: `nvm install` (reads `.nvmrc`), then `nvm use`, then `node -v` (must be 24.21.0) | | |
| 2 | uv, as the README's Linux line says: `curl -LsSf https://astral.sh/uv/0.12.10/install.sh \| sh`, then `uv --version` (must be 0.12.10; open a new terminal if `uv` is not found, and note it) | | |
| 3 | `corepack enable` (no administrator on Linux) | | |
| 4 | `pnpm exec playwright install --with-deps chromium` (run it after section 1's `pnpm install`; the README's Linux line) | | |

## 1. The README's commands (the demo)

The Codespace has already cloned the repository on the branch: the clone step is «the Codespace opened on the branch», recorded in section 0.

| # | Command | Time | Notes / errors |
|---|---|---|---|
| 1 | Codespace opened on `story/5.7-fresh-clone` (section 0) | | |
| 2 | `time pnpm install --frozen-lockfile` | | |
| 3 | `time pnpm db:start` (the first run pulls the Supabase images) | | |
| 4 | `time pnpm db:roles` | | |
| 5 | `time pnpm seed` | | |
| 6 | `time pnpm build` | | |
| 7 | `pnpm start` | | leave it running |

With `pnpm start` running, open the **Ports** tab, find port 3000 and open its forwarded address in the browser. Check, for each demo company:

| Company | Path | What must show | OK? |
|---|---|---|---|
| A — 922425620 TRETOEN AS | `/analyse/922425620` | Oversikt with the hero, the explanation card with a text, all four tabs filled, the margin waterfall on Nøkkeltall og gap | |
| B — 912159329 HUMA AS | `/analyse/912159329` | a large gap in kroner, Verdi and EV/EBIT | |
| C — 967534579 KANTALL AS | `/analyse/967534579` | the uncovered-industry state with three API figures, no tabs | |
| About | `/slik-fungerer-peerless` | every section, the data age read | |

Also open one of them in the developer tools' device mode at 320 px wide: the page must not scroll sideways. Stop `pnpm start` with Ctrl-C before the next section.

## 2. The full verification (AGENTS.md, steps 1–6)

In this order, one command per row, each as `time <command>`; each step stops the run if it fails, so run the next only when the last succeeded. Step 3 starts with `pnpm dump:explanations`, as AGENTS.md asks whenever `register.explanation` holds rows: on a fresh clone it writes the first dump, of the seed's own rows, under `.local/` (gitignored), which is harmless.

| # | Command | Time | Result (counts, pass/fail) |
|---|---|---|---|
| 1a | `pnpm check:pins` | | |
| 1b | `pnpm check:env` | | |
| 1c | `pnpm lint` | | |
| 1d | `pnpm typecheck` | | |
| 2 | `pnpm test --maxWorkers=2` | | |
| 3a | `pnpm dump:explanations` | | |
| 3b | `pnpm seed` (second load) | | |
| 3c | `pnpm seed:export` then `git diff --exit-code seed/` | | must exit 0 with no output |
| 4a | `pnpm test:db` | | |
| 4b | `pnpm test:ingest` (needs uv) | | |
| 5a | `pnpm build` | | |
| 5b | `pnpm check:routes` | | |
| 6a | Playwright's browser: installed with the prerequisites (section 0, row 4) | | |
| 6b | `pnpm test:e2e --project=chromium` | | |
| 6c | `pnpm test:e2e --project=db-down` | | |
| 6d | `pnpm test:e2e --project=synthetic --no-deps` | | |

The e2e runs start their own servers (ports 3100 and 3101) with the no-egress guard preloaded; make sure no `pnpm start` is still running. If a run stops on memory, write down where and with how much free memory, and do not split or skip tests.

AGENTS.md's step 7 (restoring local rows) has nothing to restore on a fresh clone. `pnpm restore:explanations` finds the dump step 3a wrote, and every row in it is one the seed already holds, so it skips them all: it must print 0 inserted. `pnpm restore:documents` finds no document dump, says so and exits 0. Run both once to confirm that:

| Command | Output |
|---|---|
| `pnpm restore:explanations` | |
| `pnpm restore:documents` | |

## 3. `pnpm seed:full` with one company

This replaces the demo dataset in the Codespace's database with the `full` one. It needs Docker and the network: step 1 downloads the register's bulk file (about 210 MB) and requests the key figures of every 62.100 company, and the documents pass reads one company's filed documents by OCR (about 21 s per document). It calls no model and needs no key.

Write the one-company list (a 62.100 company whose documents the seed does not hold) and run it:

```sh
mkdir -p .local && echo '["812664522"]' > .local/one-company.json
time pnpm seed:full --documents .local/one-company.json
```

| What | Value |
|---|---|
| Source | `.local/codespace-5-7/fc-logs.tgz` (`fc-full2.log`; the review session's run, copied from the Codespace before it was deleted; local, gitignored) |
| Total time (`real`) | 9 787,3 s, about 2 h 43 min; exit 0 (started 08:31:34 UTC 2026-12-11, commit `289c5e2`) |
| Time of the plain `pnpm ingest` (from its own output) | «Wall time: 9464 s» (first attempt, 2026-12-10: 9 622 s) |
| The withdrawal check | `run.step1` id 34: «194 of 17883 stored companies absent from the bulk file (1.08 %, limit 1.00 %)»; «pnpm ingest exited 1 with one failure, tolerated …» on stderr and in the last line |
| Documents read for the one company, and their time | `run.step1` id 35: five documents, 2021–2024 reconciled, 2025 `failed_reconciliation`; «read: 5 documents in 111.3 s of reading», «Wall time: 123 s» |
| derive | 1 599 current document columns read, 1 458 fingerprints written |
| The last line (`seed:full: loaded the full dataset …`) | «seed:full: loaded full: company 18569, document 1600, explanation 0», then «seed:full: loaded the full dataset from .local/seed-full; …» |
| 812664522 on «Nøkkeltall og gap»: the document rows show figures or the reason a document could not be read, never «Ikke i demodataene»? | yes: no «Ikke i demodataene»; 2025, the compared year, reads «Regnskapet for 2025 kunne ikke leses sikkert» with «Avvik ved avstemming: sumEiendeler ≠ sumEgenkapitalGjeld» |
| `git status` afterwards (must show nothing new: `.local/` is ignored) | empty |

Then `pnpm build` is not needed again; run `pnpm start`, open port 3000 from the **Ports** tab, and go to `/analyse/812664522`, the listed company, on «Nøkkeltall og gap»: its rows from the filed documents must not show «Ikke i demodataene», but figures, or the reason a document could not be read. Record what it shows. On 2026-12-11 (review session, `pnpm build` and `pnpm start` in the Codespace, read with curl) it showed no «Ikke i demodataene»; its 2025 filing, the compared year, failed reconciliation, so the page read «Regnskapet for 2025 kunne ikke leses sikkert» with «Avvik ved avstemming: sumEiendeler ≠ sumEgenkapitalGjeld». `/analyse/922425620/oversikt` showed the card's notice, and a 62.100 company outside the demo data with no documents showed «Ikke i demodataene» on its document rows. Then open `/analyse/922425620`: the explanation card must say «Forklaringstekstene er bare skrevet for demodataene. Med det fulle datasettet vises ingen forklaring.» Open a 62.100 company outside the demo data: its document rows read «Ikke i demodataene».

If the full ingest takes too long to finish in the time you have, stop it with Ctrl-C, write down how far it got (its output names the industry and the count) and how long it ran: the PR and the README then say so. Afterwards `pnpm seed` puts the demo dataset back.

## 4. The audit

On the delivered commit:

| Command | Output (copy whole) |
|---|---|
| `pnpm audit` | must show nothing in `next`, and no critical or high |

## 5. What the PR records

- The machine table from section 0, with the time from «Create» to a ready terminal, and the date and time (UTC).
- The prerequisites of section 0 and every README finding there (no install command for Node or uv, or any other).
- Every command of sections 0–3 with its time and its result, and the total time from «Create» to the first page of demo A.
- Whether A, B and C opened as described, and the 320 px check.
- The e2e counts per project (passed, failed, flaky) and the slowest `db-down` test's time.
- The `pnpm seed:full` run: its total time, the plain ingest's time, the document count and time for the one company, whether 812664522's document rows on «Nøkkeltall og gap» show figures or the reason a document could not be read, never «Ikke i demodataene» (2026-12-11: no «Ikke i demodataene»; 2025 «kunne ikke leses sikkert», «Avvik ved avstemming: sumEiendeler ≠ sumEgenkapitalGjeld»), and the card's notice.
- The `pnpm audit` output.
- Every place where the README was wrong, missing a step or unclear, with what you did instead.
- That CI has migrated a fresh database and loaded the committed seed on every pull request since Story 1.3b (`d1e79bb`, PR #18), so this run is the final confirmation on a clean machine, not the first.
- That the clean machine was a Linux Codespace, so the Windows-specific steps were checked on the development machine and by reading, not on a clean machine.

The README's timings are updated from this run in a follow-up commit on the branch.

Afterwards, delete the Codespace (**Code → Codespaces → … → Delete**): a stopped Codespace keeps its storage.
