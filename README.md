# G97 — HackAIthon

Gruppeprosjekt i **IBE160 Programmering med KI** ved Høgskolen i Molde, høsten 2026 (15 studiepoeng).

Repoet inneholder gruppens applikasjon og dokumentasjon av utvikling, testing og kvalitetssikring med KI.

## Medlemmer

- Christian Meinich

## For the grader

- **Run it:** the seven commands under "Running Peerless locally" below. No API key, account or hosted service is needed. `pnpm seed` takes 2–3½ minutes.
- **What to open:**
  - **Demo A, [TRETOEN AS](http://localhost:3000/analyse/922425620/oversikt):** Oversikt, and on "Nøkkeltall og gap" the margin waterfall.
  - **Demo B, [HUMA AS](http://localhost:3000/analyse/912159329/verdi):** Verdi; type an EV/EBIT multiple to see the value.
  - **Demo C, [KANTALL AS](http://localhost:3000/analyse/967534579):** a company in an industry Peerless does not cover.
  - `/slik-fungerer-peerless` explains the method, what was measured and the limits.
  - Every kroner amount has "Hvordan er dette regnet?", which shows how it was computed.
  - Screenshots of each of these, taken from the demo data on 2026-12-11, are in [docs/screenshots/](docs/screenshots/).
- **Peer selection in v1** is industry and size band only. The business-model fingerprint and the AI classification were measured against a labelled set and gave no clear gain, so both are off (Story 5.2, [analysis/output/layer-measurement-62100.md](analysis/output/layer-measurement-62100.md)). The Peers tab and the about page say so.
- **Some figures are missing on purpose.** The register's API figures cover every 62.100 company. The lines read from filed accounts (cost of goods, personnel, receivables and so on) are in the demo data for 331 companies, so other companies show «Ikke i demodataene». A figure that failed reconciliation is left out with its reason, never guessed. Figures per årsverk need the notes, which v1 does not read. Demo A and B have the most data.
- **How it was built with AI:**
  - The stories are in [epics.md](_bmad-output/planning-artifacts/epics.md) and their status in [sprint-status.yaml](_bmad-output/implementation-artifacts/sprint-status.yaml).
  - Each story went through one issue, one branch and one pull request with a review.
  - [docs/ai-prompts.md](docs/ai-prompts.md) holds the prompts verbatim, [docs/ai-sessions/](docs/ai-sessions/) one file per session, and [docs/ai-log.md](docs/ai-log.md) the lessons, with the AI output that was corrected or rejected.
  - Each epic ends with a retrospective, the latest [Epic 5's](_bmad-output/implementation-artifacts/epic-5-retro-2026-12-11.md).

## Running Peerless locally

**Prerequisites.** Git; Node 24.21.0 (see `.nvmrc`); Docker, running (Docker Desktop on Windows and macOS); and [uv](https://docs.astral.sh/uv/) 0.12.10, needed only for the step-1 tests (`pnpm test:ingest`). pnpm 12.11.2 comes from `packageManager` in `package.json` through corepack. No API key, account, email or hosted service is needed, and nothing the app does at runtime calls the register or a model.

- Node 24.21.0: on Linux and macOS with [nvm](https://github.com/nvm-sh/nvm), run `nvm install` and then `nvm use` in the repository (both read `.nvmrc`), and `nvm use` again in every new shell, since a new shell starts on nvm's default Node; on Windows, install `node-v24.21.0-x64.msi` from <https://nodejs.org/dist/v24.21.0/>.
- uv 0.12.10, with uv's own installer for that version ([installation page](https://docs.astral.sh/uv/getting-started/installation/)): on Linux and macOS `curl -LsSf https://astral.sh/uv/0.12.10/install.sh | sh`; on Windows `powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/0.12.10/install.ps1 | iex"`. Then `uv --version`.
- On Windows, `corepack enable` writes into Node's install directory: when Node lives under `C:\Program Files`, run that one command in a terminal opened as administrator.
- The first `pnpm db:start` pulls the Supabase database images (the step "Start local Supabase Postgres", pull and start, took 51 s on CI run 48108313258 and 77 s on run 47509583138; longer on a home line).
- On Linux, Playwright needs `pnpm exec playwright install --with-deps chromium` for the e2e tests; on Windows and macOS `pnpm exec playwright install chromium` is enough.

```sh
corepack enable
pnpm install --frozen-lockfile
pnpm db:start         # local Postgres with the roles, schemas and register tables
pnpm db:roles         # writes the role passwords, READER_DATABASE_URL among them, into .env
pnpm seed             # loads the committed demo seed (about 2–3½ minutes: it checks every stored explanation; times below)
pnpm build
pnpm start            # http://localhost:3000
```

The front page searches the companies in the local database by name or organisation number; it never calls the register. Choosing a company opens `/analyse/{orgnr}`, the analysis; `/slik-fungerer-peerless` explains the method and the sources.

**Demo companies.** The committed seed holds every 62.100 company's register data and key figures; figures read from the filed documents are committed only for these three demo companies, their peers and the OCR reference set (`seed/allow-list.json`):

- **A — 922425620 TRETOEN AS:** a typical IT consultancy. Its margin is close to its peers' median, every tab is filled from API and document figures, and it shows the margin waterfall.
- **B — 912159329 HUMA AS:** a loss-making software product company with a large gap to its peers. It shows the kroner gap, Verdi and EV/EBIT at full size.
- **C — 967534579 KANTALL AS:** in 69.202, an industry Peerless does not cover. It shows the uncovered state from API figures alone.

Run the production build with `pnpm start`, as above, not `next dev`: the rate limit below and every test assume the built app.

### Full verification (optional)

This section is optional: running or assessing Peerless needs only the commands above. The full verification took about 25 minutes on the development machine: 23 min 48 s from `pnpm check:pins` through the `db-down` project on 2026-12-11 (07:17:20–07:41:08 UTC), and 1.4 min for the `synthetic` project, run separately after it on the same commit. A first run takes longer: it installs Playwright's Chromium, builds the step-1 image and builds the app without a cache.

The checks, in the order of AGENTS.md's "Full verification", one command per line (each step stops the run if it fails, so run the next only when the last succeeded; Windows PowerShell 5.1 has no `&&`):

```sh
pnpm check:pins       # every dependency pinned exactly, no ^ or ~
pnpm check:env        # no NEXT_PUBLIC_ variable in source or config (AD-19)
pnpm lint
pnpm typecheck
pnpm test --maxWorkers=2                # Vitest unit tests
pnpm dump:explanations                  # only when register.explanation holds rows: pnpm seed empties it
pnpm seed                               # twice: the second load leaves the same state
pnpm seed
pnpm seed:export                        # the export reproduces the committed seed:
git diff --exit-code seed/              # exits 1 on any change
pnpm test:db                            # grants, seed, search and the rest against the seeded database (all rolled back)
pnpm test:ingest                        # batch step 1's tests (needs uv)
pnpm build
pnpm check:routes                       # the built app serves only the allowed routes, no server action
pnpm exec playwright install chromium   # once (Linux: --with-deps)
pnpm test:e2e --project=chromium        # Playwright against the built app and the seeded database, at 1280, 375 and 320 px
pnpm test:e2e --project=db-down         # the same build with its database unreachable
pnpm test:e2e --project=synthetic --no-deps   # last: commits and removes synthetic companies
```

CI runs the same checks on every pull request and adds two: it writes the state of every `register` table (row count and md5) after each of the two loads and compares them, and it loads the seed once with the no-egress guard below and checks its log. To compare the two loads' state locally:

```sh
node scripts/seed-state.ts .local/seed-state-1.json   # after the first pnpm seed
node scripts/seed-state.ts .local/seed-state-2.json   # after the second
node scripts/seed-state.ts --compare .local/seed-state-1.json .local/seed-state-2.json   # exits 1, naming each table that differs
```

**No egress.** Both e2e servers run with `test/no-egress.mjs` preloaded (`NODE_OPTIONS=--import`), which refuses and logs every connection and name lookup to a host off the loopback interface, where the local database runs; the run fails on a refused connection, on a server that did not load the guard (stop any `pnpm start` left running first), and on a page that requested another origin. CI also loads the seed once with the guard.

`pnpm test:e2e` runs one worker, locally and on CI (`workers: 1` in `playwright.config.ts`): with Playwright's default, a Chromium for each of half the CPU cores, beside the two production servers, full runs in Stories 2.7 and 2.8 stopped on low memory, and with one worker they passed.

The `synthetic` project's three specs, `e2e/failed-subject.spec.ts`, `e2e/synthetic-currency.spec.ts` and `e2e/synthetic-documents.spec.ts`, add synthetic companies ("SYNTETISK TESTSELSKAP AS", "SYNTETISK USD-SELSKAP AS", "SYNTETISK DOKUMENTSELSKAP AS" and its ten peers) to the local database through `SUPABASE_DB_URL` and remove them again when they end; they refuse any host but `localhost` and `127.0.0.1`. A run stopped halfway leaves them behind; while they are there `pnpm seed:export` refuses (their document columns are not on the allow-list), and `pnpm seed` or the next e2e run (its global setup) removes them.

### Rate limit

Every request the server answers (pages, their RSC payloads and prefetches, 404s and `GET /api/sok`) is counted per client address in `src/proxy.ts`: 60 analysis and 60 search requests a minute (`src/rate-limit/budgets.ts`). Over budget, a page answers 429 with "Det er gjort mange oppslag fra denne adressen på kort tid. Vent litt, og prøv igjen." and no figures, and the search field shows the same text. No address is stored: the counters hold salted hashes in memory only, and the logs (one JSON line per event, `src/logger.ts`) carry no address, header or path. Known v1 limitations:

- The counters live in the one `next start` process. They are not shared between processes or serverless instances and are lost on restart.
- The window is fixed, not sliding: one address can send a full budget at the end of one window and another at the start of the next, up to twice the budget within a minute.
- The address is the rightmost `X-Forwarded-For` entry. With no proxy in front, `next start` fills that header from the socket only when the client sent none, so a client can choose its own key. **A client that sends a new value with every request gets a fresh budget every time, so locally the limit does not stop anyone from harvesting the open pages.** It cannot lift the limit for anyone else, and an exhausted address stays refused. Each covered analysis also reads its industry's whole candidate pool, uncached. This is accepted for the local v1 run; the deployment gate below closes it.
- **Persistent rate limiting is a gate before any public deployment** (technical note, AD-10): the limit must be shared across instances; the client address must be read from what the hosting platform sets, not from a header the client can send, with a test that a client-set `X-Forwarded-For` does not lift anyone else's limit; and an IPv6 address must be keyed by its /64 prefix, since one client usually holds a whole /64.

### Local database

Requires Docker. The Supabase CLI (2.120.0) is a pinned dev dependency, so no global install, account or API key is needed.

```sh
pnpm db:start         # local Postgres; applies supabase/roles.sql and supabase/migrations
pnpm db:roles         # creates .env from .env.example if missing, generates the role passwords into it, applies them
pnpm seed             # load the committed demo seed (see "Seed" below; about 2–3½ minutes)
pnpm test:db          # grants, db:roles, seed and search tests against the seeded database (all rolled back)
pnpm db:reset         # recreate the database from the migrations; run pnpm db:roles again afterwards
pnpm db:stop
```

`pnpm db:roles` never prints a password, never overwrites one already in `.env`, refuses unless `.env` is gitignored, and refuses any database host other than `127.0.0.1` or `localhost`. Running it again leaves `.env` and the passwords unchanged.

### Batch step 1: register data

Step 1 fetches Enhetsregisteret data and the key-figures API filings for every company whose primary industry is declared in `seed/coverage.json`, plus demo company C (`ingest/config.toml`), and stores them as filed, in øre, as the `ingest` role. Filed annual-accounts documents are read by OCR only in a separate run for a given list of companies (`pnpm ingest --documents <file>`, below). It is a manual batch run; the app never calls the register and never reads a document. The register is free and needs no key.

Requires Docker, and uv 0.12.10 for the tests (installed as under "Prerequisites" above; uv installs Python 3.14 from `ingest/.python-version`).

```sh
pnpm db:start        # the database
pnpm db:roles        # INGEST_DATABASE_URL in .env
pnpm test:ingest      # fixture and contract tests: recorded responses, no network; database tests roll back
pnpm ingest           # builds ingest/Dockerfile and runs it once against the local database
pnpm ingest --companies-only   # refreshes only the search fields, and an AS's register text, of companies already stored
pnpm ingest:document-set       # writes seed/document-run.json from the loaded seed (demo A and B and their peer pools)
pnpm ingest:document-set --allow-list   # writes seed/allow-list.json: A, B, C, their peers at bands 0–2, the OCR reference set
pnpm ingest --documents seed/document-run.json   # reads only the filed documents of the listed companies
```

**The OCR reference run (Story 2.3).** The hand-transcribed reference set in `analysis/ocr-reference/` (issue #14) is read by the same document pass:

```sh
pnpm ingest:document-set --reference   # writes analysis/ocr-reference/document-run.json from drawn.json (no database)
pnpm ingest --documents analysis/ocr-reference/document-run.json   # its 20 companies, every 2021–2025 year (97 documents)
pnpm seed:export                       # commits their document rows; the reference orgnrs are on the allow-list
```

**Re-reading stored documents (Story 2.3b).** Every stored document records the reader version that read it, `reader_commit`: the full commit of the last change to `ingest/`, which `pnpm ingest` passes into the container. `pnpm ingest --reread <file>` takes the same list as `--documents` and re-reads every stored document of those companies that another version read, fetching it by its year's path, reading and reconciling it, and replacing it in one transaction with the current version. A document already at the current version is not fetched, so a stopped re-read resumes where it stopped. A re-read that gives fewer columns than are stored (a refusal), that turns a reconciled column into `failed_reconciliation`, an OCR error or a failed fetch replaces nothing: the document keeps its old figures and version, the summary lists it as not replaced with the reason, and the run exits 1. A figure that a column still reconciled no longer holds is replaced, and the summary lists it per document. Both `--documents` and `--reread` refuse to start while `ingest/` has uncommitted changes, so the version always names the code that read.

```sh
pnpm ingest --reread analysis/ocr-reference/document-run.json   # the reference set (97 documents)
pnpm ingest --reread seed/document-run.json                     # the 2.1b acceptance run (1 947 documents, about 11 h)
pnpm analysis:document-run after-2.3b                           # counts over the 2.1b run's rows (local data) for the SM-2 report
```

**The OCR word cache (Story 2.5d).** `--documents`, `--reread` and `--reread-all` keep each document's recognised words in `.local/ocr-cache/`, which `pnpm ingest` creates and mounts into the container. The directory is gitignored and stays on your machine: it holds the words of filed documents, which are never committed. An entry is used only when everything that determines the words is the same: the PDF (by its SHA-256, with the random file identifier the register writes on every fetch set to a fixed value), the Tesseract version, the Norwegian model, the render settings, both passes' options and the code that turns Tesseract's output into words (`ocr.py`, by its SHA-256); anything else runs Tesseract again and replaces the entry. The PDF is always fetched, so a refiled document is read by OCR. A re-read whose words are all cached skips Tesseract's part of the read (about 21 s per document). The summary and `run.step1` give the hits and the misses; deleting the directory only makes the next run slower. `pnpm ingest --reread-all <file>` re-reads every stored document of the listed companies, whatever version read it, under `--reread`'s rules; it does not resume. `pnpm analysis:seed-documents` compares the OCR reference set's rows in the local database with `seed/demo/` (every column but `reader_commit` and `read_at`) and prints the cache's counts for the last runs; it fails when a row differs, when a document was not read by the current reader commit, or when a count cannot be read, and `--cache-proof` also requires the newest run to be a `--reread-all` whose every read was a hit, with no miss:

```sh
pnpm ingest --reread analysis/ocr-reference/document-run.json       # by OCR; fills the cache
pnpm analysis:seed-documents                                        # exit 0: the rows equal the seed's, read by the current reader
pnpm ingest --reread-all analysis/ocr-reference/document-run.json   # again, from the cache
pnpm analysis:seed-documents --cache-proof                          # exit 0 only if that run read every document from the cache
```

**The labelled set's documents (Story 2.5d).** `pnpm ingest:document-set --labelled` writes `analysis/labelled-set/document-run.json` from Story 5.1's draw: its 845 companies, each as `{"orgnr": …, "years": [2025]}`, so only the reference year's document is fetched. A list entry may name its years this way beside a plain orgnr (every year 2021–2025); a later run with more years fetches only the documents not stored.

`pnpm ingest --companies-only` streams the bulk download and fills the business municipality (number and name), the primary industry's name and, for an AS only, the register's two text fields (`aktivitet`, `vedtektsfestetFormaal`) on the companies already in `register.company`. The name is stored only when the register's primary code still equals the stored one; otherwise it is NULL, and the company is named in the summary. It adds and deletes no company, touches no filing, and leaves every other column, `navn` and `read_at` included, unchanged; `search_fields_read_at` records when these were read. Its summary gives the number updated and names every stored company not found in the bulk file, which it leaves untouched. It accepts no other argument.

`pnpm ingest` streams the register's bulk download (about 210 MB), then requests each company's key figures with a short pause between requests. It fetches no filed document. It prints a summary per industry code, names any code the register returned nothing for (an SN2007 code, for example), and names every filing it rejected or failed to write. Inside the container a local database host is reached as `host.docker.internal`.

**Filed documents.** Only `pnpm ingest --documents <file>` reads them: for each listed company, the years in the register's list of documents, 2021–2025 only, each fetched by the year in its path and read in the container (`register.document`, `register.document_column`). Reading takes about 21 s per document, so a run over all of 62.100 (about 33 000 documents) would take days; the summary counts the documents per filing year and status (`reconciled`, `failed_reconciliation`, `not_extracted`, `paper`). A fetch that takes longer than `[documents] fetch_deadline_seconds` (600 s) is abandoned and named as not fetched, and after `max_consecutive_deadlines` (3) such fetches in a row the run stops, records why in `run.step1`, and exits 1 (Story 2.5b). Each document and its two figure columns are committed on their own, so a run can be stopped (Ctrl-C) and started again: a rerun skips every stored company and year and reads nothing twice. A refiled document is therefore not picked up. A paper filing is stored as `paper` and never read; a document the reading library refuses, whose year differs from its path, or on which Tesseract fails is stored as `not_extracted` with the reason. Each read document is reconciled before it is written: the five checks within the document (c1–c5) hold within 5 kr, and this year's figures agree with the key-figures API within max(5 kr, 0.001 %), all set in `[reconciliation]` of `ingest/config.toml` (`docs/data-sources-brreg.md`, "Reconciliation"). Every documents run also reconciles again, from the stored figures and without fetching or reading anything, the documents already stored for the listed companies, so a changed value takes effect on the next run (except for the digits-only gate, which ran at read time under the bound then configured and is not redone from stored figures) and rows restored from an older dump (`extracted`) get their status. Only a reconciled column's figures may reach the engine. Since Story 2.9 the app reads each document's status to say why a document figure is absent, and shows a slate line under the company name when the subject's own document could not be read; the figures themselves are shown from Epic 3.

`pnpm ingest --documents <file>` runs only that document pass, for the orgnrs in `<file>`, a JSON list of nine-digit strings (or `{"orgnr", "years"}` entries, above), mounted read-only into the container. It fetches no bulk data and no key figures; an orgnr that is not a stored company with a covered primary code is refused and named, never fetched. `pnpm ingest --check-list <file>` checks only the list's form by the same rules (each entry a nine-digit orgnr or an `{"orgnr", "years"}` entry with years within 2021–2025, no orgnr or year twice) and exits 0, or 2 with the reason; it opens no database connection, needs no clean `ingest/` and runs no `pnpm derive`. `pnpm ingest:document-set` writes the committed list `seed/document-run.json` from the loaded seed: demo companies A and B and each one's peer pool at the standard size band, assembled by `src/engine` (demo company C is uncovered, so it has no documents to read). The list is input to the run, not seed data; `pnpm seed` and `pnpm seed:export` ignore it. Since Story 5.4 its companies are on the allow-list, and their read documents are in the committed seed (below, "Seed").

The step-1 image also carries Tesseract 5.5 and, at build time, downloads the pinned Norwegian model (`nor.traineddata` from `tessdata_best`, checked against its SHA-256), for reading the filed documents. The OCR tests in `pnpm test:ingest` need no Tesseract on the host; to check the image itself, as CI does:

```sh
docker build --tag peerless-ingest:local ingest
docker run --rm --mount "type=bind,src=$PWD/ingest/tests/fixtures/documents,dst=/fixtures,ro"   --entrypoint /app/.venv/bin/python peerless-ingest:local -m peerless_ingest.image_check /fixtures
```

### Batch step 2: fingerprints

Step 2 derives what the funnel's stage 4 would compare: the business-model fingerprint of every filed document's current column (Story 2.5). In v1 stage 4 is switched off: measured against the labelled set, the fingerprint did not pick clearly better peers than industry and size (Story 5.2, `analysis/output/layer-measurement-62100.md`), so the fingerprints are derived and stored but select nothing, and the peer group is funnel stages 1–3. It runs as the `derive` role (`DERIVE_DATABASE_URL`, written by `pnpm db:roles`), reads only the stored figures, and needs no key, no network and no Docker beyond the local database.

```sh
pnpm derive            # rebuilds register.fingerprint from the reconciled document columns, as derive
pnpm analysis:spread   # writes analysis/output/fingerprint-spread-62100.{json,md}, as reader
```

`pnpm derive` rebuilds the whole table in one transaction and prints totals only: columns read, fingerprints written, columns skipped by reason (not reconciled, no revenue, a negative unexplained cost, a negative balance remainder) and the business types per fingerprint and per company, undetermined included. An input it cannot read makes it exit 1 with nothing written. `pnpm ingest` now ends with `pnpm derive` after a plain run, `--documents`, `--reread` and `--reread-all` (not after `--companies-only`), also when step 1 fails; a failing derive makes `pnpm ingest` exit non-zero and leaves the fingerprints from before. Run `pnpm derive` yourself after `pnpm seed` (`pnpm restore:documents`, below, runs it after a restore), and after a step-1 run that was stopped before it finished: until then the fingerprints are stale. `pnpm analysis:spread` measures the within-band spread of the two banded cost shares over the stored fingerprints; `test/fingerprint-spread.test.ts` checks its committed output.

### Seed

The demo seed is the register data from a step-1 run, committed in `seed/demo/`: one CSV file per table (`company.csv`, `filing.csv`, `key_figures.csv`, `document.csv` and `document_column.csv`, which hold the read documents of the allow-listed companies — demo A and B, their peers whose documents are read, and the OCR reference set — `fingerprint.csv`, step 2's fingerprints of those documents, none for a company in the labelled set, and `explanation.csv`, the full run's explanations, explained and failed, never a `sample` row, since Story 5.5b) and `manifest.json`, which records the seed-format version, the latest migration, the dataset, the industry codes fetched, the orgnrs with document figures, the read-date range and each file's SHA-256. Who writes what under `seed/`: `pnpm seed:export` writes `seed/demo/` and `seed/allow-list.json`; `pnpm ingest:document-set` writes `seed/document-run.json`; `pnpm ingest:document-set --allow-list` writes the allow-list's entries for demo A, B and C and every company in A's and B's groups at bands 0, 1 and 2, each with its reason, which the export then writes back with the OCR reference entries; `seed/coverage.json` declares the covered industries and is the only hand-edited file. The allow-list names the orgnrs whose document figures the seed may hold, and a reviewer approves it in the pull request.

```sh
pnpm db:start        # the database
pnpm db:roles        # LOADER_DATABASE_URL in .env
pnpm seed             # check everything, then truncate and replace every register table, as loader
```

`pnpm seed` checks the manifest version, that the manifest's migration is the latest file in `supabase/migrations`, that every file in `seed/demo/` is listed with a matching checksum, the shape of `seed/coverage.json`, that every declared industry was fetched, and that a `measured: true` entry cites an existing report under `analysis/output/` with a matching SHA-256. Any failure exits non-zero, names the entry and the check, and loads nothing. Then it loads in one transaction, writes `register.covered_industry` from `seed/coverage.json` and stores the manifest in `register.dataset`. Each explained row of `explanation.csv` is checked in the same transaction with the figure test and then the phrase test against the analysis of the rows just loaded, and inserted only when both pass; a withheld row is printed with its orgnr and reason, never its text, and the count line reads `explanations: N explained loaded, M failed loaded, K withheld`. Computing those analyses is most of the load's time: 185 s on the development machine, and 104–106 s on run 48108313258 (2026-12-08) and 172–176 s on run 47509583138 (2026-12-05). Running it twice leaves the same state: CI runs it twice on a freshly migrated database on every pull request, each load limited to 6 minutes, and compares a row count and md5 per table after each (`scripts/seed-state.ts`).

**Measured times** (Story 5.7). From the development machine, CI and a clean machine, a GitHub Codespace with 4 cores and 16 GB (`docs/fresh-clone-checklist.md`, at commit `289c5e2`).

| Step | Development machine (Windows 11, database already pulled) | CI (`ubuntu-latest`) | Codespace (4 cores, 16 GB, Linux) |
|---|---|---|---|
| first `pnpm db:start` (image pull and start) | — | 51 s (run 48108313258) and 77 s (run 47509583138) | — |
| `pnpm seed` | 185 s (198–205 s at Story 5.5b) | 104–106 s on run 48108313258 (2026-12-08) and 172–176 s on run 47509583138 (2026-12-05) | — |
| `pnpm test --maxWorkers=2` | 51 s | — | — |
| lint, typecheck and the two checks | 15 s | — | — |
| `pnpm seed:full --documents` with one company (optional, below) | — | — | 9 787 s, about 2 h 43 min (2026-12-11) |
| its plain `pnpm ingest` | — | — | 9 464 s, about 2 h 38 min (2026-12-11); 9 622 s, about 2 h 40 min, on 2026-12-10 |
| its documents pass, five documents of one company | — | — | 123 s, 111 s of it reading |

**Exporting.** After a step-1 run, `pnpm seed:export` writes `seed/demo/` and `seed/allow-list.json` from the local database as `reader`. It is deterministic: rows in primary-key order with `COLLATE "C"`, so the bytes never depend on the database's collation, and dates and `read_at` in UTC ISO form. Running it twice on the same database gives byte-identical files. It never writes `seed/coverage.json`. It writes fingerprints only for the companies on the allow-list unless `docs/licence-gate.json` records the licence gate as open; Story 5.4 committed it closed, with the assessment in `docs/licence-gate.md` (an absent or unreadable file is closed too, and the export says so on stderr). Gate open or closed, it writes no fingerprint of a company in the labelled set (`analysis/labelled-set/document-run.json`). It refuses, before writing anything, when `register.document_column` holds a figure for an orgnr not on `seed/allow-list.json`, and when a labelled-set company outside the OCR reference draw has a document row, naming a count only. It writes the allow-list back as it read it, plus each orgnr of the committed OCR reference draw (`analysis/ocr-reference/drawn.json`) not already listed, with the reason "OCR-referansesett"; the refusal checks that merged list. Before exporting after the acceptance run, `pnpm seed` restores the committed state.

**Document rows not in the seed.** `pnpm seed` truncates every `register` table and `pnpm db:reset` recreates the database, so both delete the rows a `pnpm ingest --documents` run wrote to `register.document` and `register.document_column`. Since Story 5.4 the committed seed holds the allow-listed companies' documents; the labelled set's stay local (Story 2.5d's run, for `pnpm analysis:layers`), except the eight OCR reference companies in it. Every company the 2.1b run read is on the allow-list, so the Story 5.4 dump holds the labelled set's rows only. `seed/document-run.json` lists 92 companies with no read document: band-0 peers of the new demo A and B that no run has read. Keep them in a local, gitignored dump (data only) and restore it after a reset or a seed load with `pnpm restore:documents`. A fresh clone has none and needs none: the demo runs from the committed seed alone.

```sh
# after a documents run: dump the rows of every orgnr the seed does not export under .local/ (gitignored): those not on
# seed/allow-list.json, and the labelled set's outside the OCR reference draw (Story 5.4); EXPORTED lists the others
EXPORTED=$(node -e 'const fs = require("fs"); const read = (f) => JSON.parse(fs.readFileSync(f, "utf8")); const drawn = new Set(read("analysis/ocr-reference/drawn.json").cells.map((c) => c.orgnr)); const labelled = new Set(read("analysis/labelled-set/document-run.json").map((e) => e.orgnr).filter((o) => !drawn.has(o))); console.log(read("seed/allow-list.json").map((e) => e.orgnr).filter((o) => !labelled.has(o)).map((o) => `'"'"'${o}'"'"'`).join(",") || "'"''"'")')
mkdir -p .local/document-run-<commit>
for t in document document_column; do
  docker exec supabase_db_peerless psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c "\copy (select * from register.$t where orgnr not in ($EXPORTED)) to stdout with (format csv, header)" > .local/document-run-<commit>/$t.csv
done
# after pnpm seed or pnpm db:reset (+ pnpm db:roles, pnpm seed): restore them and derive their fingerprints
pnpm restore:documents                                  # .local/document-run-5.4/, the current dump
pnpm restore:documents .local/document-run-<commit>     # or a named one
```

`pnpm restore:documents [dir]` (`scripts/restore-documents.ts`) copies `document.csv` before `document_column.csv`, naming each file's columns from its own header line, so a dump taken before a nullable column was added still restores. It writes as `loader` (`LOADER_DATABASE_URL`) in one transaction and refuses any host but `localhost` and `127.0.0.1`. It never deletes a file. With no directory named and no `.local/document-run-5.4/` (a fresh clone), it says so, restores nothing, does not run derive and exits 0; a named directory that is missing exits 1. If a row of the dump is already stored, it rolls back, says to run `pnpm seed` first and exits 1. After a restore it runs `pnpm derive`, then prints the counts of documents, columns, fingerprints and classification rows. At Story 2.10 (2026-11-14), the committed seed with `.local/document-run-2.5d/` restored gave 2 785 documents, 5 556 columns, 2 537 fingerprints and 10 371 classification rows; a later seed or dump changes them.

`supabase_db_peerless` is the local database container (`project_id` in `supabase/config.toml`); `<commit>` is the commit the step-1 image was built from. Restore only onto the seed the run was made against: each document row references its company, and its `brreg_id` a key-figures filing. While the rows are present, `pnpm seed:export` refuses (they are not on the allow-list); run `pnpm seed` first. The dump holds only rows the seed does not: the allow-listed orgnrs' rows are in the seed already, and restoring them again would fail on their keys. The older dumps, `.local/document-run-e09a413.sql` and `.local/document-run-bd2ce3e.sql` (pg_dumps of both tables, taken before the reference rows were seeded), hold only the acceptance run's 407 orgnrs, but they restore only onto the schema before Story 2.3b's migration, which added the NOT NULL `register.document.reader_commit`: keep them, and restore a dump taken after that migration (in the CSV form above) onto the current schema. The dump to restore is `.local/document-run-5.4/`, taken by Story 5.4 before the seed was exported: every document and column row of an orgnr that the seed does not export, which are the labelled set's outside the OCR reference draw. At Story 5.4 (2026-11-25) the committed seed with `.local/document-run-5.4/` restored gives 2 785 documents, 5 556 columns, 2 537 fingerprints and 10 371 classification rows. It replaces, as the default, `.local/document-run-2.5d/`, taken right after Story 2.5d's labelled-set run (2026-11-07, run 1412): 2 688 documents of 1 148 orgnrs and 5 362 columns, the 1 947 documents of `.local/document-run-2.5c/` as they were and the labelled set's 741 new 2025 documents, read by reader commit `df34a2d`. It replaces `.local/document-run-2.5c/`, taken right after Story 2.5c's re-read (2026-11-07, C2 step 3 of the story's spec): 1 947 documents of 407 orgnrs and 3 892 columns, every one read by reader commit `b57aaba`. That one replaced `.local/document-run-2.5b/`, taken right after Story 2.5b's re-read (2026-11-06): the same documents, every one read by reader commit `19b541b`, with the four parts of intangible assets; Story 2.5c's R4 count still compares with it (`scripts/document-run-counts.ts`). That one replaced `.local/document-run-2.4/`, taken after Story 2.4's plain run (2026-10-30), which holds the same documents as read before the re-read. The CSV dump before that, `.local/document-run-2ce5a50/`, holds the same rows, but in that run the register replaced the 2025 filing of 823633882 under a new id, and the document row followed it (`ON UPDATE CASCADE`), so it no longer restores onto a seed exported after that run. `.local/document-run-2.4/` predates Story 2.5b's migration, which added four nullable columns, the parts of intangible assets, to `register.document_column`: restored with the column list from its header, as above, those columns stay NULL until a re-read (`test/db/restore-old-dump.test.ts`). Never delete the older dumps.

**A new migration invalidates the seed.** The seed records the latest migration, and `pnpm seed` refuses a seed exported under an older one. The pull request that adds a migration therefore re-exports the seed in the same pull request, on a loaded database and without a reset:

```sh
pnpm exec supabase migration up   # apply the new migration; the loaded data stays
pnpm seed:export                  # commit the changed seed/demo/ with the migration
```

**The seed sequence with step 2 (Story 2.5).** The seed holds fingerprints, so they are derived from the seed's own documents before the export, and derived again once the acceptance run's rows are back:

```sh
pnpm seed               # the committed seed (removes the acceptance run's rows: dump them first, above)
pnpm derive             # fingerprints of the seed's documents
pnpm seed:export        # commit seed/demo/ on its own
pnpm restore:documents  # the current dump, then pnpm derive: fingerprints of every stored document, and the four counts
pnpm analysis:spread    # the within-band spread over them
```

**Classification (Story 2.6).** The classifications are stored, and in v1 they select no peer: stage 5 did not meet the measurement's decision rule (Story 5.2). The app needs no key. Only someone refreshing them runs step 2's `pnpm classify`, which calls the model through the Batch API:

```sh
pnpm classify --plan --sample 300             # what it would send and cost: no key, nothing written
pnpm classify --sample 300 --max-usd 0.20     # a real run: needs ANTHROPIC_API_KEY in .env
```

`--all` takes every AS in a covered industry in place of `--sample`. A real run refuses when its ceiling is above `--max-usd`.

**Explanations (Story 4.1).** Step 2's `pnpm explain` writes the explanation of each covered AS's default analysis through the Batch API. The app needs no key: the committed seed holds the texts of Story 5.5b's full run, and `pnpm seed` checks each with the figure test and the phrase test before it loads it (about three minutes more than a load without them).

```sh
pnpm explain --plan --sample 20               # what it would send and cost: no key, writes only its run record
pnpm explain --sample 20 --max-usd 0.05       # a real run: needs ANTHROPIC_API_KEY in .env
pnpm explain --plan --all                     # every covered AS: the central estimate beside the ceiling
pnpm explain --all --max-usd <ceiling>        # the full run (Story 4.3b); prints totals, never a text
pnpm explain --all --retry-failed --max-usd <ceiling>   # also sends failed rows whose analysis, model and prompt are unchanged
```

A run refuses before any call when its ceiling over all three attempts is above `--max-usd`. It also refuses, before it writes or sends anything, while `register.document` holds companies the loaded seed does not list (after `pnpm restore:documents`): run `pnpm seed` first, so the texts are written against the seed's own analyses (Story 5.5b). `--plan` prints that count. A batch that an interrupted run left uncollected is collected by the next run, so stop it and run it again rather than starting over. Texts refused at their last attempt go to `.local/explain-refused/run-<id>.jsonl`, without an orgnr. `pnpm seed:export` writes every full-run row, never a `sample` row, and `pnpm seed` loads them again; a sample run's rows are kept only by a dump.

**Keeping the explanation rows across `pnpm seed` (issue #100).** `pnpm seed` empties the table and loads the committed full-run rows. The `sample` rows cost a model run to make, so dump them before a seed load and restore them after: the restore skips the rows the seed already holds as identical and inserts the rest. A full-run row newer than the seed (a later `pnpm explain --all`) has the same key as the seed's row with other values, so its restore rolls back with 23505; keep such rows by exporting them into the seed (`pnpm seed:export`) before the load, not by a dump. A fresh clone has no dump and needs none: the restore says so and exits 0.

```sh
pnpm dump:explanations       # a new .local/explanation-dumps/<UTC time>/ with explanation.csv and manifest.json
pnpm seed                    # empties register.explanation and loads the committed rows
pnpm restore:explanations    # the newest dump, or name a directory
pnpm restore:documents       # the companies' documents last, if you have the dump
```

`pnpm dump:explanations` reads the table as `reader` in one read-only transaction and writes counts and md5 per (sample, status) into the manifest, with the CSV's sha256. It refuses an empty table, fewer rows than the newest dump unless `--allow-fewer` is given, and a directory that exists; a table identical to the newest dump writes nothing. `pnpm restore:explanations [dir]` names the dump and its count before it connects, checks the sha256, and inserts the rows as `loader` in one transaction, skipping a row identical to the one already stored under its key (Story 5.5b): an orgnr not in `register.company` (it prints the count only) or a key already stored with another row rolls back, and so does a restored digest that differs from the manifest. Both refuse a host other than `localhost` and `127.0.0.1`, print totals only, and never delete or overwrite a row or a file.

**Recovering an empty local database without a new step-1 run.** If the seed matches the latest migration, `pnpm seed` restores the data. If a new migration is already in the tree and the seed has not been re-exported, load the old seed with the old loader on the old schema, then migrate and export:

```sh
git worktree add ../peerless-seed <last commit whose seed matched>
cp .env ../peerless-seed/.env
cd ../peerless-seed && pnpm install && pnpm db:reset && pnpm db:roles && pnpm seed
cd -   # back in the main tree
pnpm exec supabase migration up
pnpm seed:export
git worktree remove ../peerless-seed
```

Never run `pnpm db:reset` on the only database holding data that is not yet exported and committed.

### The full dataset (`pnpm seed:full`)

This section is optional: running or assessing Peerless needs only the demo seed above. `pnpm seed:full` took about 2 h 43 min in a GitHub Codespace with 4 cores and 16 GB, and it needs the network.

The demo seed holds every 62.100 company's register data but documents only for the demo companies, their peers and the OCR reference set. `pnpm seed:full` builds the `full` dataset on your machine from the same batch steps, and loads it in place of the demo:

```sh
pnpm seed:full                                   # register data and key figures for every covered company, no documents
pnpm seed:full --documents <file>                # also reads the filed documents of the listed companies by OCR
pnpm seed                                        # back to the demo dataset
```

It runs `pnpm dump:explanations` first when `register.explanation` holds rows (a refusal stops it before anything changes), then `pnpm seed` (so the classifications are the committed seed's), then `pnpm ingest` (the register's bulk download, about 210 MB, and every covered company's key figures, then `pnpm derive`), then `pnpm ingest --documents <file>` only when a list is given, and writes the result to `.local/seed-full/` (gitignored; `--out` names another directory, which must be under `.local/`, ignored by git, and empty, absent or an earlier full seed, so it never writes over a dump) before loading it. It needs Docker and the network, calls no model and needs no key. With `--documents <file>`, only the list's form is checked before `pnpm seed` (`pnpm ingest --check-list <file>`; a malformed list stops it with nothing changed). That check builds the step-1 image first, so `seed:full` with a list needs Docker from the start. Whether each listed company is stored and has a covered primary code depends on the database after the seed and the plain ingest, so that is checked only when the documents pass starts, hours in, and such a company is refused and named there. Documents take about 21 s each to read. In a GitHub Codespace with 4 cores and 16 GB, `pnpm seed:full --documents` with one company took 9 787 s (about 2 h 43 min, 2026-12-11), of which the plain ingest took 9 464 s (about 2 h 38 min; 9 622 s on 2026-12-10, 18 253 companies read, 22 206 filings written) and the company's five documents 123 s; it loaded 18 569 companies and 1 600 documents. The `full` dataset carries no explanation text: the texts were written for the demo data, so the card says so on every company. The explanation rows it dumped before `pnpm seed` (the `sample` rows) come back with `pnpm restore:explanations` after you return to the demo with `pnpm seed`. The classifications are the committed seed's; refreshing them for new companies is `pnpm classify` (step 2, needs a key). A run that stops after its `pnpm seed` leaves the demo seed plus whatever step 1 wrote, says so, and `pnpm seed` restores the demo seed. A rerun starts again from the demo seed, whose `pnpm seed` removes the documents the stopped run read, so it reads the listed documents again.

One step-1 failure does not stop it: the withdrawal check's `bulk_absent_share_exceeded`. The seed's companies were read weeks before you run it, and about 1 % of stored companies leave the register's bulk file in six weeks (dissolved, merged or deleted), so `pnpm ingest` finds more than `max_absent_share` (1 %, `ingest/config.toml`) of them absent, takes the bulk file to be truncated, asks about and deletes nothing, and exits 1. After a failed plain ingest `seed:full` reads that run's record in `run.step1` (as `ingest`, read-only) and goes on only when it is a plain run started by this `seed:full`, ended without an exception, its derive exited 0, and its failures are exactly that one. It then says on stderr, and again in its last line, that the withdrawal check was skipped and no company deleted, so the companies absent from the bulk file stay in the full dataset. Any other failure, more than one, an exception or a record it cannot read stops it as before. `pnpm ingest` itself still stops on the check.

If your Node install blocks the `pnpm` shim that `corepack enable` writes, prefix each command with `corepack` instead (`corepack pnpm install …`).

## Product Brief

[_bmad-output/planning-artifacts/briefs/brief-Peerless-2026-09-17/brief.md](_bmad-output/planning-artifacts/briefs/brief-Peerless-2026-09-17/brief.md)

## Technical Note: Architecture

[_bmad-output/planning-artifacts/technical-note-architecture.md](_bmad-output/planning-artifacts/technical-note-architecture.md)

## Data Sources: Brønnøysundregistrene

[docs/data-sources-brreg.md](docs/data-sources-brreg.md)

## Key Figures

[docs/key-figures.md](docs/key-figures.md)

## AI Log

[docs/ai-log.md](docs/ai-log.md)

## AI Sessions

[docs/ai-sessions/](docs/ai-sessions/) — one file per working session with an AI tool, linked from the pull request or commit it produced

[docs/ai-prompts.md](docs/ai-prompts.md) — the prompts sent to the AI, verbatim, and what each one changed

## To-do

[docs/todo.md](docs/todo.md)

## Analysis: Industry Screening

[analysis/output/industry-screening.md](analysis/output/industry-screening.md)

## Analysis: OCR of Filed Accounts

- [analysis/output/filing-eras.md](analysis/output/filing-eras.md) — paper versus generated filings, by year
- [analysis/output/ocr-consistency.md](analysis/output/ocr-consistency.md) — how consistently the generated section reads, by era (the spike's baseline)
- [analysis/output/ocr-sm2.md](analysis/output/ocr-sm2.md) — SM-2: step 1's OCR against the hand-transcribed reference set, and the spike's baseline re-measured (Story 2.3)

To regenerate the SM-2 report: `uv run analysis/ocr/consistency.py` (reads the spike's 2021–2025 filings again in the step-1 image, about 30 minutes, and writes `analysis/output/ocr-consistency-2026.json`), then `pnpm analysis:sm2`, which reads only committed files and rewrites `analysis/output/ocr-sm2.md`.
