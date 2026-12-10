# Fresh-clone checklist (Story 5.7)

Story 5.7's acceptance run: Peerless from a fresh clone on a second, clean Windows PC with Docker, following the README alone, with no key and no account (FR-73, NFR31/SM-9). Run it after the README commit of the Story 5.7 branch, on a machine that has never held this repository. Do not copy `.env`, `.local/` or `node_modules/` from the development machine.

Note the time of every step (a phone stopwatch is enough, or the `Measure-Command` lines below) and copy every error message whole. The last section says what goes into the pull request.

## 0. The machine

Write down before you start:

| What | How (PowerShell) | Value |
|---|---|---|
| Windows edition and build | `[Environment]::OSVersion.Version`; `(Get-ComputerInfo).OsName` | |
| CPU and memory | `(Get-ComputerInfo).CsProcessors.Name`; `(Get-ComputerInfo).CsTotalPhysicalMemory` | |
| Docker Desktop and engine | `docker version` (both Client and Server) | |
| Git | `git --version` | |
| Node | `node -v` (must be 24.21.0, `.nvmrc`) | |
| uv | `uv --version` (0.12.10, for `pnpm test:ingest`) | |
| Network | home line or other, roughly how fast | |
| Date and time (UTC) | `(Get-Date).ToUniversalTime()` | |

Prerequisites the README names: Git, Node 24.21.0, Docker Desktop running (WSL 2 backend), and uv 0.12.10 for the step-1 tests. Install exactly these and nothing else from the project. If one of them is missing from the README or named wrongly, that is a finding: write it down.

## 1. The README's commands (the demo)

Open PowerShell. `corepack enable` writes into Node's install directory: when Node lives under `C:\Program Files`, run that one command in a PowerShell opened with "Run as administrator", and the rest in an ordinary one.

| # | Command | Time | Notes / errors |
|---|---|---|---|
| 1 | `git clone https://github.com/IBE160-2026/G97-meinich.git peerless; cd peerless; git checkout story/5.7-fresh-clone` | | |
| 2 | `corepack enable` (administrator shell if needed) | | |
| 3 | `pnpm install --frozen-lockfile` | | |
| 4 | `pnpm db:start` (the first run pulls the Supabase images) | | |
| 5 | `pnpm db:roles` | | |
| 6 | `pnpm seed` | | |
| 7 | `pnpm build` | | |
| 8 | `pnpm start` | | leave it running |

To time a step: `Measure-Command { pnpm seed | Out-Default }` prints the time after the command's own output.

With `pnpm start` running, open `http://localhost:3000` in a browser and check, for each demo company:

| Company | URL | What must show | OK? |
|---|---|---|---|
| A — 922425620 TRETOEN AS | `/analyse/922425620` | Oversikt with the hero, the explanation card with a text, all four tabs filled, the margin waterfall on Nøkkeltall og gap | |
| B — 912159329 HUMA AS | `/analyse/912159329` | a large gap in kroner, Verdi and EV/EBIT | |
| C — 967534579 KANTALL AS | `/analyse/967534579` | the uncovered-industry state with three API figures, no tabs | |
| About | `/slik-fungerer-peerless` | every section, the data age read | |

Also open one of them with the browser window narrowed to phone width (or the developer tools' device mode at 320 px): the page must not scroll sideways. Stop `pnpm start` with Ctrl-C before the next section.

## 2. The full verification (AGENTS.md, steps 1–6)

In this order, one command per row; each step stops the run if it fails, so run the next only when the last succeeded. Step 3 starts with `pnpm dump:explanations`, as AGENTS.md asks whenever `register.explanation` holds rows: on a fresh clone it writes the first dump, of the seed's own rows, under `.local/` (gitignored), which is harmless.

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
| 6a | `pnpm exec playwright install chromium` (once) | | |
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

This replaces the demo dataset in the second PC's database with the `full` one. It needs Docker and the network: step 1 downloads the register's bulk file (about 210 MB) and requests the key figures of every 62.100 company, and the documents pass reads one company's filed documents by OCR (about 21 s per document). It calls no model and needs no key.

Write the one-company list (a 62.100 company whose documents the seed does not hold):

```powershell
New-Item -ItemType Directory -Force .local | Out-Null
'["812664522"]' | Out-File -Encoding ascii .local\one-company.json
Measure-Command { pnpm seed:full --documents .local/one-company.json | Out-Default }
```

| What | Value |
|---|---|
| Total time | |
| Time of the plain `pnpm ingest` (from its own output) | |
| Documents read for the one company, and their time | |
| The last line (`seed:full: loaded the full dataset …`) | |
| 812664522 on «Nøkkeltall og gap»: document figures shown? | |
| `git status` afterwards (must show nothing new: `.local/` is ignored) | |

Then `pnpm build` is not needed again; `pnpm start` and open `/analyse/812664522`, the listed company, on «Nøkkeltall og gap»: its rows from the filed documents must show figures, not «Ikke i demodataene». Record what it shows (and, if a document could not be read, the reason the page gives). Then open `/analyse/922425620`: the explanation card must say «Forklaringstekstene er bare skrevet for demodataene. Med det fulle datasettet vises ingen forklaring.» Open a 62.100 company outside the demo data: its document rows read «Ikke i demodataene».

If the full ingest takes too long to finish in the time you have, stop it with Ctrl-C, write down how far it got (its output names the industry and the count) and how long it ran: the PR and the README then say so. Afterwards `pnpm seed` puts the demo dataset back.

## 4. The audit

On the delivered commit:

| Command | Output (copy whole) |
|---|---|
| `pnpm audit` | must show nothing in `next`, and no critical or high |

## 5. What the PR records

- The machine table from section 0, and the date and time (UTC).
- Every command of sections 1–3 with its time and its result, and the total time from the clone to the first page of demo A.
- Whether A, B and C opened as described, and the 320 px check.
- The e2e counts per project (passed, failed, flaky) and the slowest `db-down` test's time.
- The `pnpm seed:full` run: its total time, the plain ingest's time, the document count and time for the one company, whether 812664522 shows its document figures on «Nøkkeltall og gap», and the card's notice.
- The `pnpm audit` output.
- Every place where the README was wrong, missing a step or unclear, with what you did instead.
- That CI has migrated a fresh database and loaded the committed seed on every pull request since Story 1.3b (`d1e79bb`, PR #18), so this run is the final confirmation on a clean machine, not the first.

The README's timings are updated from this run in a follow-up commit on the branch.
