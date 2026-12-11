# Technical note: architecture — Peerless

Supplements the product brief. Data sources are documented separately in `docs/data-sources-brreg.md`.

---

## Guiding principles

**The engine calculates, the model explains.** The language model is used for two things: classification of business activity, and explanatory text. It must never perform arithmetic. The boundary is enforced in code and verified by an automated test that rejects generated text containing figures absent from the engine's output.

**Rules first, model on the remainder.** Where a problem can be solved deterministically, it is solved deterministically. The model receives only the cases the rules do not cover. Both layers are measured separately, and the difference between them is the project's central AI result.

**Authorization in the database, not in the code.** Row-level security means a fault in the application layer is not sufficient to leak data across users.

---

## Architecture invariants

The binding decisions that keep independently built parts consistent. Each has a stable id that stories cite; an id is never reused or renumbered. Everything else in this note is context or seed. Rationale is in the run log, `_bmad-output/planning-artifacts/architecture/architecture-Peerless-2026-10-10/.memlog.md`; the review findings each rule closes are in `reviews/` beside it. `[ADOPTED]` marks a decision the owner made or reality settled. Status: final, 2026-10-10 — AD-1 to AD-19 are all adopted.

**Paradigm: a batch-built read model.** Two batch steps build everything that can be computed ahead of a request and write it to Postgres. The request path reads, parses the URL, runs the pure engine and renders. In v1 nothing a user does writes to the database.

```mermaid
flowchart LR
  subgraph Sources
    API["Brønnøysund APIs<br/>register data, key figures"]
    DOC["Filed documents<br/>scanned pages"]
  end
  LLM["Model API<br/>external, batch only"]
  subgraph Batch["Batch, never in a request"]
    PY["Step 1 · Python<br/>download, OCR, reconcile<br/>figures as filed, in øre"]
    TS["Step 2 · TypeScript<br/>src/engine: fingerprints<br/>model: classification, explanation<br/>FR-53 check, digests"]
    EXP["pnpm seed:export"]
  end
  subgraph DB["Postgres (Supabase)"]
    REG[("register schema<br/>public data<br/>not exposed via REST")]
    APP[("app schema · stage 2<br/>user data, RLS")]
  end
  SEED["Seed files + manifest<br/>demo: committed<br/>full: built locally"]
  LOAD["pnpm seed · loader<br/>src/engine: FR-53 and digest check"]
  subgraph Next["Next.js server"]
    URLM["URL module<br/>parse, serialize"]
    SOK["GET /api/sok<br/>identification fields, max 8"]
    ENG["src/engine"]
    RENDER["Server render"]
  end
  BR["Browser<br/>rendered analysis"]
  ENGB["src/engine, browser bundle<br/>share and EV scaling only"]

  API --> PY
  DOC --> PY
  PY -->|figures as filed, filing status| REG
  REG -->|raw figures| TS
  TS <--> LLM
  TS -->|fingerprints, classifications, explanations| REG
  REG --> EXP --> SEED
  SEED --> LOAD -->|manifest-listed rows only| REG
  BR -->|analysis URL, rate-limited| URLM --> ENG
  BR -->|search, rate-limited| SOK
  REG -->|SELECT, reader role| ENG
  REG -->|SELECT, reader role| SOK
  ENG --> RENDER -->|figures of this analysis, wire codec| BR
  BR -.->|scaling only| ENGB
  PY -.->|stage 2, app.purge_withdrawn| APP
  APP -.->|stage 2, user JWT + RLS| Next

  classDef stage2 stroke-dasharray: 5 5
  class APP stage2
```

### AD-1 — One engine `[ADOPTED]`

- **Binds:** every derived figure — key figures, distributions, percentiles, kroner, fingerprints, default analyses, digests, the figures an explanation may cite.
- **Prevents:** two implementations of `docs/key-figures.md` drifting apart, and an FR-53 check run against an engine the user never sees.
- **Rule:** all arithmetic that produces a derived figure lives in `src/engine`, pure TypeScript with no database or framework imports. The Next.js server, the browser (closable-share and EV scaling only, AD-6), batch step 2 and the seed loader import it. Python never computes or stores a ratio, distribution or amount; its arithmetic only checks reconciliation (AD-15).

### AD-2 — Two batch steps, one writer per table `[ADOPTED]`

- **Binds:** ingestion, the seed, every table in the `register` schema.
- **Prevents:** two writers of one entity, and Python logic leaking into derived data.
- **Rule:**
  - Step 1 (Python, containerised) writes register data, API key figures, and document figures as filed with a per-filing status (AD-14, AD-15). It also deletes a company the register answers with `410 Gone` (FR-66): only a plain run, only for a stored orgnr absent from the bulk file, and only on an explicit 410 from the unit endpoint, with one `DELETE FROM register.company` that cascades through every `register` table (Story 2.4). A unit answering 200 with `slettedato` is dissolved, not withdrawn: step 1 stores the date in `register.company.slettedato` and deletes nothing; every step-2 table references the company `ON DELETE CASCADE`.
  - **Each step records its runs in schema `run`, outside `register`.** Step 1 writes `run.step1` (Story 2.4): one row per run in any mode (`plain`, `companies_only`, `documents`, `reread`), inserted at the start and ended with `ended_at`, counts per outcome, every failure as `{orgnr, stage, reason}`, every deleted orgnr and, when the run ended in an exception, its class and message. `--reread-all` (Story 2.5d) is recorded as mode `reread` with `reread_all: true` in its counts, and the document modes' counts hold the OCR word cache's hits and misses (`ocr_cache` on or off, `ocr_cache_hit`, `ocr_cache_miss_absent`, `ocr_cache_miss_key` with `ocr_cache_miss_key_parts`, `ocr_cache_miss_unreadable`, `ocr_cache_miss_pages`, `ocr_cache_write_failed`). Step 2 adds `run.step2` (Story 2.6). The run records are never seeded or loaded.
  - Step 2 (Node scripts in this repository, not a service) reads those and writes fingerprints, classifications and stored explanations. Default analyses are computed in step 2's memory, as inputs to explanations and the measurement; they are not stored, and the request path computes every analysis itself.
  - **Fingerprints (Story 2.5).** `pnpm derive` (`scripts/derive.ts`) is the first step-2 script. As `derive`, it reads every current `register.document_column` row with the key-figures filing its document belongs to (`register.document.brreg_id`), derives each fingerprint with `src/engine/fingerprint.ts` from what `documentFigures` passes, and rebuilds `register.fingerprint` whole in one transaction: TRUNCATE, then INSERT. It deletes nothing anywhere else and prints totals only. `derive` holds SELECT on `register.document`, `register.document_column` and `register.key_figures` and SELECT, INSERT and TRUNCATE on `register.fingerprint` (`test/db/grants.test.ts`). The table references `register.company (orgnr)` `ON DELETE CASCADE ON UPDATE CASCADE`, not the document column it was derived from, so the seed can hold a fingerprint without the figures behind it, and a company deleted after a 410 takes its fingerprints with it (`ingest/tests/test_run_record.py::test_gone_unit_is_deleted_everywhere`; spec change log, review pass 1). Since a fingerprint does not follow an in-place change to its column, `pnpm ingest` (`scripts/run-ingest.ts`) runs `pnpm derive` after the step-1 container ends: after a plain run (which refreshes the API subtotals derive reads), `--documents`, `--reread` and `--reread-all` (Story 2.5d), never after `--companies-only`, also when step 1 exits non-zero (whose code is kept). A failing derive is named on stderr and makes the runner exit non-zero; its one transaction leaves the old rows standing (`test/run-ingest.test.ts`). A killed run leaves the fingerprints stale until the next `pnpm derive`.
  - In a batch build each table has exactly one writing step. The seed loader (AD-16) is the one other declared writer: it writes only rows from manifest-listed files, runs FR-53, FR-54 and the digest check (AD-13) at load, and is the only writer of a seeded database except two local ones: `pnpm restore:documents` (Story 2.10), which puts back as `loader`, from `.local/document-run-5.4/`, the document rows the committed seed does not hold (the labelled set's, except the eight OCR reference companies in it; every company the 2.1b run read is on the allow-list; Story 5.4, decision 7), and the three synthetic e2e specs named under AD-16. Both refuse any host but `localhost` and `127.0.0.1`.
  - **`register.covered_industry` is declared in `seed/coverage.json` and written only by the loader.** Neither batch step writes it. The loader writes one row per entry in that committed declaration file, each code with its FR-3 measurement status (`{"code": "62.100", "measured": false}`). The status is set to true only once the industry's measurement report exists and is referenced by path and checksum (AD-16, Epic 5); the row, not the status, is what makes a company covered in the app. Step 1 reads the same file to decide which industries to fetch (AD-16).
  - Neither step nor the loader runs in a request, and nothing a user reaches depends on any of them being up.

### AD-3 — Schema and grants `[ADOPTED]`

- **Binds:** all tables and roles.
- **Prevents:** data access decided by application code, and schema drift between the batch steps and the app.
- **Rule:** all DDL lives in `supabase/migrations`; the batch steps and the loader never run DDL. The one exception is `CREATE ROLE`, which lives in `supabase/roles.sql`, the CLI's place for cluster-level roles, with no password in it. Public data lives in the `register` schema; step 1, step 2 and the loader each have their own role — `ingest`, `derive` and `loader`, next to the request path's `reader` — with write grants only on the tables AD-2 gives them, each reached through its own `<ROLE>_DATABASE_URL`. The one DELETE grant is `ingest`'s on `register.company` (Story 2.4); the cascades run as the table owner. Schema `run` holds the run records: each step's role may SELECT, INSERT and UPDATE its own table, and `reader`, `loader` and the other step have nothing there, `reader` not even `USAGE` (`test/db/run-grants.test.ts`). `anon` and `authenticated` have no `USAGE` on `register`. User data (stage 2) lives in the `app` schema behind row-level security, with `is_anonymous` false required on every policy for saved or user-entered data. The boundary is database grants, not code.

### AD-4 — The read path `[ADOPTED]`

- **Binds:** every page and server function that reads public data.
- **Prevents:** harvesting the dataset around the rate limit through the public anon key.
- **Rule:** the `register` schema is not exposed through Supabase's REST interface. Next.js reads it server-side over a direct connection as a SELECT-only `reader` role, whose connection string never reaches the client (AD-19). v1 has no open JSON endpoints except the listed search endpoint (AD-12). Pages are rendered on the server, and the browser receives only the figures of the analysis it shows, embedded in the page: every peer's value behind each shown figure, excluded rows included. The orgnr of every peer in the group, excluded rows included, may reach the page too, because "Ekskluder" writes it into the URL; a pool peer that funnel stage 4 or 5 removed never does (Meinich, 2026-11-13, Story 2.8). In v1 stages 4 and 5 remove no one, so `group` = `pool` and every pool peer's orgnr may reach the page (Story 5.2). The service role is never used in a request.

### AD-5 — The URL is the only request state `[ADOPTED]`

- **Binds:** `/analyse/{orgnr}` and `/analyse/{orgnr}/{fane}` and their parameters: excluded peers, size-band step, closable share, EV/EBIT multiple (FR-69).
- **Prevents:** unvalidated input reaching the engine, and two parsers or writers disagreeing about the same address.
- **Rule:** one module, `src/url/analysis-state.ts`, exports `parse` and `serialize`. The server, client components and every link use it, and nothing else builds or reads an analysis URL. Its canonical grammar:
  - **Path:** `/analyse/{orgnr}/{fane}`, with `fane` one of `oversikt`, `peers`, `nokkeltall`, `verdi`. For a covered company `/analyse/{orgnr}` redirects to `oversikt`. For an uncovered company, and for a covered-industry company with no filing in the loaded data, `/analyse/{orgnr}` is the result, and any `{fane}` redirects to it.
  - **Orgnr:** spaces stripped, nine digits passing modulus 11. A wrong length shows "Organisasjonsnummeret må ha 9 siffer"; nine digits with a wrong check digit show "Ugyldig organisasjonsnummer" (EXPERIENCE.md).
  - **`ekskl`:** comma-separated orgnrs, sorted, de-duplicated, at most 20, each in the **candidate pool**: the companies left after funnel stages 1–3 at the current band step.
  - **`band`:** `0`, `1` or `2`.
  - **`andel`:** `0`, `25`, `50`, `75`, `100` or `median` ("Til medianen"). The server resolves `median` to the exact s_med; where none exists (r ≥ median) the token is invalid.
  - **`multippel`:** in (0, 50] in steps of 0.1, written with a point, read with a point or a decimal comma. The client field validators import the same bounds.
  - **Canonical form:** a parameter at its default is omitted, and `serialize(parse(url))` is canonical. "Default peer group" is a predicate on parsed state, not on the URL string.
- An invalid value falls back to its default in EXPERIENCE.md and raises its invalid-settings notice. This includes an exclusion outside the candidate pool and any exclusion beyond 20; nothing is dropped silently. Nothing else carries state in v1.
- **Status codes and streaming (Story 1.6b; human decision 2026-10-16):** an invalid orgnr (wrong length or check digit) and a valid orgnr not in the loaded data answer HTTP **404**, never 200. Every status is therefore decided before the response streams: the subject lookup, the one candidate read for a covered AS, every `notFound()` and every 307 redirect run before any Suspense boundary renders, because once a fallback renders the response is a streamed 200. So the analysis loading state is a Suspense boundary inside the page, after those decisions, and there is no `loading.tsx` (one below the layout turned every redirect into a streamed meta refresh). A `notFound()` thrown before streaming is rendered by the root `src/app/not-found.tsx`, never a nested `src/app/analyse/not-found.tsx`; it tells the invalid-orgnr and not-found states apart from the pathname. In Next.js 16.4 that 404 is its error shell with the content rendered on the client, so it shows nothing without JavaScript (`deferred-work.md`). A failed database read answers 500, never 200 (AGENTS.md; `e2e/db-down.spec.ts`).

### AD-6 — Where recalculation runs `[ADOPTED]`

- **Binds:** peer adjustment, the closable-share control, EV, every exact value passed from a server component to a client component.
- **Prevents:** candidate data in the browser, and server and browser showing different amounts for the same URL.
- **Rule:**
  - **Server:** computes the peer group, distributions, full-convergence amounts and the exact s_med for the URL state.
  - **Peer changes:** exclude, restore, widen and reset are soft navigations, `router.push` to a URL from `serialize`, rendered on the server, one history entry each. A client provider in the `[orgnr]` layout, which survives query-only navigations, builds each URL on the latest requested state (a second change while one is pending builds on the first, else on `serialize` of the state the server last parsed, so an `ekskl` item the server dropped never returns), and holds the pending state, the announcements and the failure alert. While one is pending the previous figures stay dimmed under `aria-busy`. A failure keeps the last good URL and figures (EXPERIENCE.md, "Recompute"): a render error during the change answers 200 with the error in the RSC payload, and the `[orgnr]` segment's error boundary goes back (`router.back()`, served from the router cache) and resets, only while a change is in flight; any other error shows the lookup-error state and never navigates. The one exception (Meinich, 2026-11-13): a change refused by the rate limit (429) is not an RSC payload, Next.js loads the new URL as a full page, and the user sees the refusal there. The tab links do not prefetch, so a change costs one analysis request against the AD-10 budget (Story 2.8).
  - **Share and EV:** the browser scales these with the same `src/engine` function and writes them with `window.history.replaceState`, never `router.replace`. Client components read them from `useSearchParams`. Every link and navigation builds on the current URL, so share and EV survive it. All URL writes go through one hook that serializes a single state object.
  - **Wire codec:** `src/engine/wire.ts` is the one codec for exact values sent to the browser. Values travel as full-precision decimal strings, never pre-rounded to øre and never as `number`. A branded `WireDecimal` type makes a `number` for money or a ratio a type error in client props. The server renders its own scaled amounts through the same round trip.
  - **Test:** a test asserts identical output from server and browser for the same wire values, run in Node and in a real browser engine (`e2e/wire-identity.spec.ts`, Story 3.5).
  - **Built (Story 3.5):** the wire set is the subject's own profit uplift at full convergence and at the median step, the exact s_med, and the capital amounts (9), (10), their total and (11) at full convergence; every other value crosses as a finished string (`verdiWire` in `src/analysis/verdi-view.ts`). The one hook is `useAnalysisUrl()` (`src/components/analysis/analysis-url.tsx`), whose `replaceSettings({ andel?, multippel? })` (Story 3.6; `replaceShare` in Story 3.5) is the only `history.replaceState` in `src/` (`test/one-replace-state.test.ts`), writing the share and the multiple and nothing when the URL would not change; every analysis link is built by it on the server's state with the live share and multiple, and the peer-change provider keeps `ekskl` and `band` from the change in flight or the last good URL and takes `andel` and `multippel` from the live URL, parsed with the server's median step (`peerChangeHref` in `src/analysis/peer-change.ts`). **Built (Story 3.6):** EV adds no wire value: the browser computes it by `valueAtShare` from the profit's own wire values. The multiple is a branded `Multiple` (`src/engine/closable.ts`) that only `parseMultippel` in the URL module makes, with the one `as Multiple` in `src/`; it is called only by `parse` and the multiple field, never on a literal (`test/no-multiple-source.test.ts`), so no code path produces a multiple.

### AD-7 — No model call in a request `[ADOPTED]`

- **Binds:** classification, explanation, FR-52, FR-53, FR-54, FR-73.
- **Prevents:** a key, a cost or a failure mode in the request path, and text that cites figures the user cannot see.
- **Rule:**
  - **Model:** in v1 it is called only from batch step 2, with the model id pinned in configuration, and the key exists only there. Each classification and explanation row stores the model id and a prompt hash.
  - **Coverage:** every 62.100 company has, for its default peer group, a stored explanation, a failure recorded in step 2's run record after the last attempt, or a count there under its empty-group reason or `nothing_to_explain`; only the first is shown. The text is built against the dataset it ships in, and outside the demo set from the API figures present there. The full run of Story 4.3b stored 4 257 of the 4 573 it sent and recorded 316 failures (run.step2 id 464).
  - **FR-53:** runs at generation, at seed load (AD-16) and in the request path before a text is shown.
  - **FR-54:** explanations explain and never recommend, enforced by test as well as by prompt. A phrase list kept in one reviewable file in the repository (`src/explanation/phrases.ts`, Story 4.3a) is checked at generation, where a hit means the explanation is regenerated, up to three sends in one run, after which it is not stored and its reason is in step 2's run record, and at seed load, where a hit means it is withheld and reported, never shown. Before the demo seed is published, 30 random stored explanations are read and the result recorded in `docs/ai-sessions/`; any recommending phrasing the list missed is added to it.
  - **Display:** an explanation is shown only beside its default peer group, and only when its digest matches (AD-13) and the figure test and the phrase test pass against the default analysis in the request path (Story 4.4). On an adjusted group the card shows EXPERIENCE.md's adjusted state when the default group has a text that would be shown, and the no-stored-explanation state otherwise; a default analysis that names no gap and no strength has its own sentence (Story 4.4, decisions 3 and 4).
  - **No network:** a test asserts that no request to the register or a model host leaves the app during an analysis (FR-73). Without a key the app runs on the stored output.

### AD-8 — Money and rounding `[ADOPTED]`

- **Binds:** the engine, the server render, the browser, the batch, the reader.
- **Prevents:** float error, and amounts that differ by a krone between places.
- **Rule:**
  - **Filed amounts** are integer øre (`bigint`, AD-14).
  - **Derived amounts and ratios** are exact decimals in **decimal.js 10.6.0**, pinned exactly: the one decimal library. `src/engine` exports the only configured constructor (`Decimal.clone`, with precision and rounding mode fixed there).
  - **Reading:** postgres.js returns `int8` and `numeric` as strings. They are parsed into `bigint` or `Decimal`, never through `Number()`. A `number` never holds money (AD-6).
  - **Rounding** happens only at display, in the one formatter (Consistency conventions), as `docs/key-figures.md` specifies, including its exceptions (whole-percent percentile, two-decimal turnover ratios, largest-remainder waterfall, and the two-decimal shares and margins of the waterfall's drill-downs).

### AD-9 — Seed levels and dataset tags `[ADOPTED]`

- **Binds:** seed files, the loader, CI.
- **Prevents:** document-derived figures beyond the declared sample reaching the public repository, and a stale tag fooling the check.
- **Rule:**
  - **One dataset at a time:** one schema serves both levels, and a database holds one dataset at a time. `pnpm seed` and `pnpm seed:full` truncate and replace, and the loaded manifest records which dataset is loaded (AD-16).
  - **Tags:** document-figure rows, fingerprint categories and stored explanations carry a dataset tag recording which dataset produced the row. The tag is provenance only.
  - **Allow-list test:** a CI test reads every committed seed file regardless of tag. It fails on document figures for any orgnr not in the committed `seed/allow-list.json`: demo companies A, B and C, A's and B's peers at all three band steps, and the OCR reference filings (a seeded draw from all of 62.100, reason "OCR-referansesett"). It also reads the committed OCR reference set. `seed:export` writes the list and a reviewer approves it.
  - **Peer-group test:** a second test asserts that A's and B's computed peer groups at all three steps are subsets of that list.
  - **Idempotence:** loading a seed twice leaves the same state, under test (FR-73).
  - **Licence gate:** committing fingerprint categories for companies outside the allow-list waits for the licence gate (FR-73), closed since Story 5.4. Allow-listed companies keep theirs either way, except the labelled set's: the allow-list is its own accepted sample, and no committed file ties a fingerprint result to a labelled-set company.

### AD-10 — Rate limiting without storing users `[ADOPTED]`

- **Binds:** every request surface in AD-12 in v1.
- **Prevents:** breaking "v1 stores no user data" by persisting IP addresses, and a surface that escapes the limit.
- **Rule:**
  - **Counters:** v1 limits requests per IP with in-memory counters held on `globalThis` in the single local server process.
  - **Choke point:** the limit is applied at one place, the Next.js proxy, matching every AD-12 surface, RSC payloads and soft navigations included. Search and analysis renders count in separate budgets, set in one config module.
  - **Refusal:** a refusal renders EXPERIENCE.md's refusal state with no figures.
  - **No IP stored:** no IP is written anywhere, logs included (AD-19).
  - **Run command:** the README runs `pnpm start`, not `next dev`.
  - **Limit of the design:** this does not hold across serverless instances, which is why persistent rate limiting is a gate before any public deployment.
  - **Client address (Story 1.10):** the key is the rightmost `X-Forwarded-For` entry, hashed with a random per-process salt, so no long-lived structure holds an address (the request's headers hold it only while that request is handled). Under `next start` with no proxy in front, Next.js sets that header from the socket only when the client sent none, and the proxy cannot see the socket, so a client can choose its own key. In v1 this is a documented limitation, accepted for the local run (Meinich, Epic 1 retro, 2026-10-16): **a client that sends a new `X-Forwarded-For` value with each request gets a fresh budget each time, so the local limit does not stop harvesting through the open route.** What holds is that a chosen key cannot lift anyone else's limit, and an exhausted address stays refused whatever other values arrive (tested). The cost of each request is not bounded either: a covered-AS analysis reads the whole candidate pool for its industry (`lookupCandidates`), with no cross-request cache. The deployment gate below closes this before stage 2. A full table (10 000 keys per budget) drops expired entries first, then the oldest entry within budget, and an exhausted entry only when every live one is exhausted; it is never cleared and never refuses a new address. The window is fixed, not sliding, so one address can send up to twice the budget across a window boundary; a v1 limitation. A request with no or an empty `X-Forwarded-For` is keyed to the hash of the empty string, so all such clients share one budget; `next start` always sets the header, so this cannot happen in the local run (Epic 1 retro R6, accepted for v1).
  - **Deployment gate:** persistent rate limiting before any public deployment has three requirements: the counters are shared by every instance; the client address is read from what the platform sets, not from the leftmost or any client-supplied `X-Forwarded-For` value, with a test that a client-set `X-Forwarded-For` only gets its own budget and does not lift the limit for anyone else; and an IPv6 address is keyed by its /64 prefix, not the full address, since one client usually holds a whole /64.

### AD-11 — User data from stage 2 `[ADOPTED]`

- **Binds:** accounts, workspaces, saved analyses, own figures.
- **Prevents:** user data reached through the `reader` role, or through code that filters by user id.
- **Rule:** user data is read and written through Supabase with the user's own JWT, under row-level security, and never through the `reader` role or the service role. The only other writes into `app` are the functions in AD-17. The authorisation suite exists before the first feature that stores user data.

### AD-12 — The request surface is listed `[ADOPTED]`

- **Binds:** every HTTP surface the Next.js app exposes.
- **Prevents:** an unlisted endpoint escaping the rate limit or the "figures of this analysis only" rule, and a search that harvests financial data.
- **Rule:**
  - **Surfaces:** besides static assets, v1 exposes exactly these: `GET /`, `/slik-fungerer-peerless`, `/analyse/{orgnr}` and `/analyse/{orgnr}/{fane}` with their RSC payloads, and `GET /api/sok?q=`.
  - **Search:** `/api/sok` returns identification fields only: name, orgnr, primary industry (`naeringskode1`) and municipality. It returns at most 8 rows and never a financial field. It reads through `reader`, matches names with `pg_trgm` over an IMMUTABLE `unaccent` wrapper, matches orgnrs by an exact index, and sits behind the per-IP limit (AD-10).
  - **Server actions** are banned in v1.
  - **Test:** a test over the built route manifest fails on any surface not listed here.

### AD-13 — Stored derived rows carry a digest of their inputs `[ADOPTED]`

- **Binds:** stored explanations, fingerprint categories, classifications, the seed loader, the request path.
- **Prevents:** text or categories built from one engine or dataset being shown beside another's figures.
- **Rule:**
  - **Explanations:** each stores a digest of the exact engine output it was built from: the wire-encoded default analysis (AD-6) for that company and dataset. The request path shows it only when the current engine yields the same digest for that company and dataset. Otherwise it is hidden as missing. The digest check is one of the figure test's first checks (`digest_mismatch`), and the request path shows a text only when the figure test and the phrase test pass (AD-7, Display). There is no engine-version hard fail; the only status step 2 writes to hide a text is `failed`, on a row that no longer gets one (`stale_failed`). On the `full` dataset no explanation is exported or loaded at all, and the card shows a notice (Story 5.7, decision 3); the figure test is unchanged.
  - **Fingerprints:** each stores a digest of its raw inputs. They need no model, so step 2 rebuilds them in full on every run. A CI test recomputes them for the allow-listed companies from the committed figures and fails on a mismatch.
  - **Classifications:** each stores a digest of the description text it was made from. Changed text is reclassified on the next run.
  - **Digest function:** there is one, in `src/engine`.

### AD-14 — The raw-figure contract `[ADOPTED]`

- **Binds:** every amount column in `register`, step 1, the seed files, the reader.
- **Prevents:** a factor-100 or factor-1000 error between the writer and the reader of a raw figure.
- **Rule:**
  - **Columns:** every amount column in `register` is `bigint` øre, named after the register field with the suffix `_ore`, and a column comment states the unit. Nothing is stored as `numeric` or a float.
  - **Reporting unit:** the key-figures API returns whole currency units and has no unit field (verified 2026-10-11: 923609016, reporting in USD millions, returns `sumEiendeler` 127 220 000 000). Step 1 parses each amount as a whole number, never through a float, rejects one that is not whole, and multiplies by 100. It stores `reporting_unit` as the fixed label `api_whole_units` and never guesses a unit; precision, where reconciliation needs it, is computed there, not stored.
  - **Contract test:** a test runs step 1's writer on a fixture filing (979607008, 2025) against a freshly migrated database and asserts hand-checked øre values. This test is also step 1's schema contract.

### AD-15 — Figures are stored as filed, with a status `[ADOPTED]`

- **Binds:** step 1's output, the engine's input and output types, the renderer.
- **Prevents:** two derivations of one component, and a missing value rendered as the wrong absence or as zero.
- **Rule:**
  - **Stored as filed:** step 1 stores each figure as filed (øre, or NULL for an empty element) with its stated totals. It may derive internally to check reconciliation, but never stores a derived value. Derivation of missing components lives only in `src/engine`.
  - **Per filing:** each filing stores its filing year (from `regnskapsperiode`), read date (AD-18) and reporting unit. It also stores a status (`reconciled`, `failed_reconciliation`, `not_extracted` or `paper`; `extracted` only for a row read before Story 2.2 and not yet reconciled again) and the result of each check: per document column c1–c5 (c5, sum eiendeler = sum egenkapital + sum gjeld, checks the balance when the stated total was not read; its sum is never stored), the API comparison (`api_check`, `api_fail_fields`) and the column's own status (Story 2.2). The document's status is its current column's; a prior-year column is accepted on its own c1–c5, and its API comparison is information only.
  - **Tables (Story 2.1b):** a filed document is a row of `register.document`, keyed `(orgnr, filing_year)`, the year being the one in the register's list of filed documents and the document path, never a requested `år`. It holds the layout, status, refusal, reporting unit (`unit_text`, `valuta`), `read_at`, the dataset tag and, when exactly one SELSKAP key-figures filing has the same orgnr and year, its `brreg_id`. Each figure column read from it is a row of `register.document_column`, keyed `(orgnr, filing_year, role)` with `role` `current` or `prior`, holding the year the column states, the within-document check results (c1–c4; c5 since Story 2.2), the fields taken from the digits-only pass and the figures as `<field>_ore`: 23 from Story 2.1b, and since Story 2.5b the four parts of intangible assets (`forskning_og_utvikling`, `konsesjoner_patenter`, `goodwill`, `utsatt_skattefordel`), nullable, which the fingerprint does not read. Story 2.5b also lets two sum gates admit a digits-only figure of a cost line or a part (the lines against a plain-pass total within the 5 kr bound), in the reading library only, never in the column status; and each document fetch has a deadline (`[documents] fetch_deadline_seconds`), past which the document is not fetched and the run goes on and exits 1. Story 2.2 adds each column's `status`, `api_check` and `api_fail_fields`, set when the document is written and set again from the stored figures by every documents run; `extracted` (read, not reconciled) stays allowed so that a dump of the Story 2.1b run restores. Only a `reconciled` column's figures reach the engine, through `documentFigures` in `src/engine/document-inputs.ts`. `register.filing.status` keeps describing the API filing and is not written by the document pass.
  - **Absence reasons (Story 2.9):** the engine's `Absence` (`src/engine/types.ts`) names eight reasons a value is absent:
    - undefined (FR-23), with its cause: a zero or negative denominator, a missing component that cannot be derived, or a document line not read safely (a current `kundefordringer` or `bankinnskudd` above the API subtotal, R3; `exceeds_api_subtotal` itself stays an input-level absence in `document-inputs.ts`, not a reason);
    - below the floor (FR-22);
    - not in this dataset (the orgnr is not on the loaded manifest's `document_figure_orgnrs`);
    - failed reconciliation (FR-71);
    - not reconciled (a column with no status yet, restored from a pre-2.2 dump);
    - refused (`not_extracted`: refused at reading);
    - document missing (listed, a filing year v1 reads, and no stored document);
    - not read in v1 (the notes, for key figures 7 and 8; a filing year outside `DOCUMENT_YEARS`, 2021–2025, the years step 1 fetches; a paper filing).
  - **Basis, in order:** `documentBasis` (`src/engine/document-inputs.ts`) decides once per company, from the manifest, the filing year and the stored statuses: not on the list → not in this dataset; filing year outside 2021–2025 → not read in v1; no document row → document missing; `paper` → not read in v1; `not_extracted` → refused; otherwise the current column through `documentFigures`. Key figures 7 and 8 are not read in v1 on every basis. Nothing throws.
  - **Document missing is the one reason decided from a missing row,** and only after the manifest and the year have ruled out every other explanation: a company the manifest lists has document figures in the dataset, so for a year step 1 reads, a missing row is a gap in the load, not a fact about the company. It is shown, never a zero, and logged as `analysis.documentMissing` (no orgnr), once per subject read and once per candidate read that meets it, so the gap is visible in the logs as well as on the page. A subject read that finds no `register.dataset` row, where every company is outside the dataset, logs `analysis.datasetMissing`. "Not in this dataset" is never inferred from a missing row.
  - Each reason maps to exactly one EXPERIENCE.md state through an exhaustive switch (`src/analysis/absence-state.ts`) that fails to compile on a new reason.
  - **Paths into the engine, guarded and not (FR-58).** No OCR digit is repaired, and only a reconciled column's figures reach the engine. Guarded:
    - R1, at reading: a figure token narrower than 0.6 × its digits (plus one for a leading minus) × the page's pitch is refused, in both passes (Story 2.5c).
    - The sum gates: a cost line or a part of intangible assets refused by the plain pass enters from the digits-only pass only when the lines sum to their plain-pass total within the within-document bound (Story 2.5b).
    - R3, in the engine: a current-year `kundefordringer` or `bankinnskudd` above the key-figures API's `sumOmloepsmidler` of the same filing by more than the between-sources rule is absent (`exceeds_api_subtotal`; a key figure reading it is undefined, `line_not_read_safely`). The line or the subtotal is wrong, so a correct line can be dropped (Story 2.5c). The filing is the one in `register.document.brreg_id`, joined by `pnpm derive` and by the request path through one fragment, `DOCUMENT_FILING_JOIN` in `src/analysis/document-filing.ts` (Story 3.1a, B2; `test/db/document-filing.test.ts`).
    - Growth's prior column, in the engine: revenue growth (14) does not use a reconciled prior-year column whose `api_check` fails on `sum_driftsinntekter`; the growth is undefined, `line_not_read_safely` (Story 3.1a, decision 2).
    - R2, in the fingerprint: a column whose four main cost lines are read and fall short of sum kostnader by more than 5 kr gives no fingerprint (Story 2.5c).

    Still unguarded:
    - a misread of the same width (8 read as 3) in `salgsinntekt`, `leverandorgjeld`, or a cost line of a column where not every main line is read;
    - a prior-year `kundefordringer` or `bankinnskudd` (the API holds no subtotal for the prior year);
    - a prior-year `sum_driftsinntekter` with no API filing of its own year to check against (`api_check` `not_evaluable`), which revenue growth (14) uses: 1 017 of the 2 430 reconciled current columns with a reconciled prior column in the local document run (2026-11-15; 20 more fail the API on it and are not used) (Story 3.1a, decision 2);
    - `kundefordringer` and `bankinnskudd` together above the subtotal while each is within it.

    These are shown, not guarded (Story 3.7, decision 4; Story 2.3's B9 closes with it, and no ingest guard is added): every kroner amount's drill-down ends with a data-quality line decided from the stored status, the column's `api_check` and the manifest, never inferred. An input counts as compared only when it is one of the figures both sources hold (`SHARED_FIELDS`), stated in the API, read in the document and `api_check` passed; R3 is not a comparison. An amount with an input not compared reads "Ikke kontrollert mot andre tall: {felt}", so a document amount ((9), (10), (11) and what is built on them) is never "Avstemt mot innsendt årsregnskap" (`dataQuality` in `src/engine/provenance.ts`). Since Story 3.8 the margin waterfall's start, end and sum, whose inputs are all compared, read "Kontrollert mot registerets nøkkeltall: {felt}" instead; only a call with `checkable` gets that line, and any other document amount whose inputs are all compared throws, so the story that adds one decides its line.

### AD-16 — One seed path, with a manifest `[ADOPTED]`

- **Binds:** `pnpm seed`, `pnpm seed:full`, `pnpm seed:export`, the loader, `supabase/config.toml`, migrations.
- **Prevents:** a second producer of seed files, a load that skips FR-53, and a seed that does not match the schema.
- **Rule:**
  - **One hand-off:** Postgres is the only hand-off between batch steps.
  - **Producing and consuming:** seed files are written only by `pnpm seed:export`, deterministically (sorted, stable formatting), and read only by the loader. `pnpm seed:full` runs step 1 (`pnpm ingest`, and `pnpm ingest --documents <list>` only when the user gives a list) and `pnpm derive`, never a model, exports to a gitignored path and loads through the same loader.
  - **Manifest:** each seed carries a manifest recording:
    - the manifest (seed-format) version;
    - the latest migration id;
    - the dataset, `demo` or `full`;
    - the industry codes step 1 fetched for this dataset, taken from `seed/coverage.json` at the run;
    - the orgnrs with document figures;
    - the read-date range;
    - each file with its checksum.
  - **Coverage declaration:** `seed/coverage.json` is the one hand-edited file under `seed/`, a committed list of entries such as `{"code": "62.100", "measured": false}`. It is data, not code: adding an industry is one line there, and no application code names an industry. Step 1 reads it to decide which industries to fetch; the loader reads it and writes `register.covered_industry` from it (AD-2). The loader refuses a declared code that the manifest's fetched codes do not include, so an industry is never offered before its data is pre-warmed (FR-59). Flipping `measured` needs no re-export.
  - **`measured: true` must cite its report:** the loader accepts `measured: true` only when the entry references the measurement report in `analysis/output/` by path and checksum — `{"code": "62.100", "measured": true, "report": "analysis/output/<file>.md", "sha256": "…"}` — and that file exists with a matching SHA-256. A `measured: true` entry with no reference, a missing file or a checksum mismatch makes the loader fail loudly and load nothing. "Measured" therefore means a referenced report exists, not that someone set a flag.
  - **Load checks:** the loader refuses a manifest whose version or migration id does not match, and any file that is unlisted or fails its checksum. The loaded manifest is stored as one row in `register.dataset`.
  - **Explanations at load:** the loader checks each explanation against the analysis computed from the rows just loaded, by FR-53 (whose first checks include the digest, AD-13) and then FR-54. It writes only those that pass and reports each withheld row to stderr as its orgnr and reason, never its text. Since Story 5.5b (decision 5) it also withholds, as `nothing_to_explain`, an explained row whose analysis names no gap and no strength; inserts unchecked a failed row with no text and no slot ids, the full run's recorded outcome; and refuses the load on a `sample` row, an unknown status, a failed row that holds a text or slot ids, and a quoted empty field. The export writes every full-run row, explained and failed, and never a `sample` row, so an export and a load give the same rows back, and a withheld row shows as a change to the committed seed.
  - **CLI and CI:** Supabase CLI auto-seeding is disabled in `supabase/config.toml`. From the story that introduces the seed (Story 1.3b), CI migrates a fresh database and loads the committed demo seed on every pull request, so runnability is known throughout development rather than only at the end.
  - **Format (Story 1.3b):** plain CSV, one file per table, written by `COPY … TO STDOUT (FORMAT csv, HEADER)` and read back by `COPY … FROM STDIN`, so no amount is parsed in JS. The demo seed lives in `seed/demo/` (`company.csv`, `filing.csv`, `key_figures.csv`, `manifest.json`); the manifest is JSON with sorted keys, and `seed/allow-list.json` sits beside it. Files are LF and UTF-8, and `.gitattributes` marks `seed/**`, `analysis/output/**` and `test/fixtures/seed/**` `-text` so line-ending conversion never changes a checksummed byte. The export runs with `TimeZone = UTC` and `DateStyle = ISO, YMD`, so `read_at` and the dates round-trip byte for byte (AD-18).
  - **Collation-free order:** rows are sorted by primary key with `COLLATE "C"` on every text and char key column, so the row order, and with it the checksums, never depends on the database's collation. The export checks the declared key against the catalog.
  - **Migration id:** the latest file name in `supabase/migrations`, without `.sql`, both at export and at load: neither `reader` nor `loader` can read `supabase_migrations.schema_migrations`.
  - **Fetched codes:** the codes in `seed/coverage.json` with at least one company whose `naeringskode1` is that code in the exported database. Demo company C's industry is not declared, so it is never among them.
  - **Loader writes:** the loader checks everything before it connects, then, as `loader` in one transaction, asserts that the `register` tables are exactly the ones it knows, truncates them all in one statement, copies the files in foreign-key order and writes `register.covered_industry` and `register.dataset`. Three exceptions, as AGENTS.md states them, all in the Playwright project `synthetic` and all through `e2e/synthetic.ts`: `e2e/failed-subject.spec.ts` (Story 2.9), `e2e/synthetic-currency.spec.ts` (Story 2.10) and `e2e/synthetic-documents.spec.ts` (Story 3.1b) commit synthetic companies to a local database as the database owner, removing them before and after their run and in Playwright's global setup. The first and the third also add their orgnrs to `register.dataset`'s `document_figure_orgnrs` for the run; the second adds none. Each refuses any host but `localhost` and `127.0.0.1`, and no other test or step writes `register.dataset`. A table a later migration adds without a seed decision makes the load and the grants test fail instead of keeping stale rows. `loader` holds SELECT, INSERT and TRUNCATE on every `register` table and nothing else; SELECT lets the round-trip test export inside the loader's own uncommitted transaction.
  - **Re-export with each migration:** a new migration invalidates the seed, because the loader refuses an older migration id. The pull request that adds a migration runs `supabase migration up` on a loaded database and then `pnpm seed:export`, and commits the new seed in the same pull request.
  - **Recovery from an empty local database without a new ingest:** if the seed matches the latest migration, `pnpm seed`. If a new migration is already in the tree, run the old loader on the old schema — a `git worktree` at the last commit whose seed matched (with `.env` copied), `pnpm install`, `pnpm db:reset`, `pnpm db:roles`, `pnpm seed` — then, in the main tree, `pnpm exec supabase migration up` and `pnpm seed:export` (README, "Seed").

### AD-17 — One path from batch into `app` (stage 2) `[ADOPTED]`

- **Binds:** FR-66 in stage 2, and every write to `app` not made with a user's JWT.
- **Prevents:** a batch holding the service role, a withdrawn company surviving in saved work, and an anonymous session writing a table.
- **Rule:**
  - **Purge:** `app.purge_withdrawn(orgnr)`, a `SECURITY DEFINER` function in a migration, is the only path from batch into `app`. Only step 1's role can execute it. It is audit-logged with a system actor and performs exactly FR-66's subject and peer edits.
  - **Other system writes** (the audit log, the description-classification cache, rate-limit counters) likewise go only through named `SECURITY DEFINER` functions in migrations. The description cache is keyed by a hash of the text and scoped to the session.
  - **Tests:** the authorisation suite asserts that `anon` and `authenticated` cannot call `purge_withdrawn`, and that an anonymous JWT cannot insert into any `app` table directly.

### AD-18 — Data time `[ADOPTED]`

- **Binds:** step 1, export and load, the engine, the renderer.
- **Prevents:** a read date overwritten by the load time, a clock in the engine, and server and browser showing different dates.
- **Rule:**
  - **Read date:** step 1 stamps `read_at timestamptz` per filing at fetch, and export and load preserve it.
  - **Filing year:** taken from the returned `regnskapsperiode`, never from the requested year.
  - **No clock in the engine:** the benchmark year is derived from the subject's latest filing. The engine chooses that filing (Story 3.7, D2): `SUBJECT_SQL` returns every SELSKAP filing of the subject, and `subjectBenchmarkFiling` in `src/engine/peers.ts` takes the newest year and `benchmarkFiling`'s order (the latest `periode_til`, `periode_fra` and register id), the one place that order is written.
  - **Formatting:** dates are formatted on the server only, in `Europe/Oslo`.
  - **Refresh:** a manual batch run (FR-64).

### AD-19 — Config, secrets and logs `[ADOPTED]`

- **Binds:** environment variables, role credentials, the server logger, error rendering, the client bundle.
- **Prevents:** a secret in the client bundle or the repository, an IP in a log, and a failure rendered as partial figures.
- **Rule:**
  - **Environment variables:** every one is server-only. **In v1 no `NEXT_PUBLIC_` variable exists**, and a CI grep fails on any. **From stage 2** the check allows exactly `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`, listed by name, for browser sign-in — nothing else. `.env.example` mirrors this: the two stage-2 entries are present but commented out. `READER_DATABASE_URL` is read only in `src/server/db.ts`, which starts with `import 'server-only'` and holds one postgres.js client per process. The model key is read only by step 2.
  - **Imports:** an ESLint `no-restricted-imports` rule forbids `src/server/**` and `postgres` in any `'use client'` module and in `src/engine/**`.
  - **No secret to run v1:** every local value is a Supabase CLI default or optional, documented in `.env.example`. Role passwords are set from `.env` and never committed.
  - **Logs:** one server logger module writes structured logs with no IP address and no personal data. Nothing logs request headers.
  - **Errors:** an error in the request path renders EXPERIENCE.md's lookup-error state, with no partial figures.

**Dependency direction.** `src/engine` depends on nothing in the project. The URL module depends only on the engine. The Next.js app, batch step 2 and the seed loader depend on the engine. Batch step 1 depends on neither. The browser reaches data only through the rendered page and `/api/sok`.

**Consistency conventions.**

| Concern | Convention |
|---|---|
| Display formatting | `src/engine/format.ts` is the only formatter. It takes decimal strings and pins its characters explicitly rather than trusting the ICU: U+00A0 as thousands separator and before "kr" and "%", a decimal comma, and U+2212 as minus. Unit tests pin the exact output bytes. The server render, the browser, step 2's prompt builder and the FR-53 checker all use it. |
| UI copy | Every user-facing string is bokmål in `src/messages/nb.json`, read through `t(id, vars)`; no component holds copy of its own, and a test fails on hard-coded strings in `src/app` and `src/components`. The words come from EXPERIENCE.md's vocabulary (its Vocabulary table, Voice and tone, and each state's drafted text), which a new message follows; running text says «sammenlignbare selskaper», never «peers» (Story 5.6, deferred reconcile item 7). Numbers inside copy are placeholders filled through `format.ts`. |
| Covered industries | `register.covered_industry` is written only by the loader, from the committed declaration `seed/coverage.json` (AD-2, AD-16). Code and copy read it, and the literal `62.100` appears in no application code. |
| Fingerprint shape | One type, in `src/engine/fingerprint.ts`, with the five FR-73 categories (inventory, cost-of-goods band, capitalised intangibles, asset-intensity band, personnel-cost band). Each band is stored as a range (`*_lo`, `*_hi`), since an empty line can leave it spanning bands; the yes/no categories are NULL when unknown. Migration CHECKs mirror every value set and lo ≤ hi, and the request path parses the columns with one validator that throws on anything else (Story 2.5). |
| Batch status | Classification status is one of `classified`, `no_text`, `failed` or `pending`. `seed:export` refuses to run while a covered-industry row is `failed` or `pending`. An explanation row is `explained` or `failed`, keyed by company and whether it is a sample's: a failed write never replaces an explained one, except the failed row of a refusal at the last attempt, which replaces an older explained one (Story 5.5a, R13), a sample never touches a full run's row, and each row keeps the batch it came from; a sent batch is recorded with its requests before the run waits, so an interrupted run collects it, and a batch whose results the API no longer holds is recorded lost and sent again (Story 4.3b). Each batch run writes a run record: start, end, counts per status, model id and prompt hash. `pnpm seed` prints it. |
| Model provenance | Each classification and explanation row stores the model id and a prompt hash (AD-7). |
| Errors and logs | See AD-19. Batch failures are written to the run record, never swallowed. |

**Stack (seed, verified 2026-10-10).**

- **Runtime:** Node 24 LTS (`.nvmrc` 24.21.0).
- **Framework:** Next.js 16.4 (App Router; pin the patched 16.4.x due 2026-10-14), with Cache Components off. React 19.3. TypeScript 6.x, strict.
- **UI:** Tailwind 4.3. No chart library: charts are hand-written SVG (Story 3.3, decision 6, Meinich 2026-11-19). No shadcn: nothing in the code uses it, and interactive components are hand-written (Story 3.2, decision 1, Meinich 2026-11-18).
- **Package manager:** pnpm 12, pinned through `packageManager`.
- **Tests and CI (chosen in Story 1.1):** Vitest 5 for unit tests. AD-6's identity test runs in Playwright Test's `chromium` project, on a vite bundle of the same modules the page ships, loaded into an empty page with no route (`e2e/wire-identity.spec.ts`; Story 3.5, decision 7, Meinich 2026-11-19: no new dependency, where Vitest Browser Mode would add its Playwright provider). Playwright Test renders the built app for page-level checks such as phone width. CI is GitHub Actions (`.github/workflows/ci.yml`): exact-pin check, `NEXT_PUBLIC_` check, lint, typecheck, unit tests, build and Playwright on every pull request.
- **Database:** Supabase CLI 2.120, pinned exactly. Local Postgres 17 with `pg_trgm` and `unaccent` for name search.
- **Reader connection:** postgres.js 3.4.9, no ORM, in a `server-only` module. It returns `int8` and `numeric` as strings, never passed through `Number()`.
- **Decimal library:** decimal.js 10.6.0, pinned exactly (AD-8).
- **Step 1:** Python 3.14 (`.python-version`) with `uv` from an image pinned by digest and a committed `uv.lock`. Tesseract 5.5 with `nor` from `tessdata_best`, pinned by commit, in Docker, on a base image pinned by digest, with every Debian package from one snapshot.debian.org timestamp (Story 5.9); PDF pages rendered with PyMuPDF, pinned exactly (Story 2.1a).

**Deferred, with the reason it can wait.**

- **Hosted deployment** (Vercel, hosted Supabase): v1 runs locally from the README. It arrives with stage 2, behind three gates: the licence assessment (which also covers PyMuPDF, the AGPL-3.0 library step 1 renders the filed documents with: acceptable while step 1 is a local batch tool that is neither served nor distributed, to be reassessed before step 1 runs on hosted infrastructure; Story 2.1a), persistent rate limiting (shared counters, and the client address from what the platform sets, not a client-set header; AD-10), and a refresh cadence.
- **Render caching:** Cache Components is off in v1, and every analysis renders dynamically from the URL. It is revisited with the stage-2 deployment. Any cache then keys on the canonical parsed URL state (AD-5) and the loaded manifest (AD-16), and every seed load invalidates it.
- **Automatic refresh cadence:** v1 refreshes manually and shows the read date (AD-18). A cadence shaped to the filing window is a gate before any public deployment.
- **Embeddings** (pgvector): would be computed in batch step 2 for the measurement only, never user-facing. **Cut** from v1 with Story 5.3 (Meinich, 2026-12-08), so pgvector stays here.

---

## Data ingestion

**Bulk download.** Company data and key figures are loaded in bulk per industry. This is free and fast, and covers the first three stages of the funnel.

**Documents are extracted ahead of use, not on demand.** OCR takes seconds to tens of seconds per filing, so it cannot run inside a user request. A batch job pre-warms a company's documents before the product offers its document-derived figures, and the result is stored permanently; a company whose documents are not read shows those figures as absent with a reason. In v1 that is every 62.100 company outside the seed (PRD FR-3, FR-59). Lazy on-demand extraction was the original design; it is not viable once extraction means OCR.

This bounds the cost by the size of the covered industries rather than by the register, which is why coverage is added industry by industry, each only once it is measured.

**The subject of the analysis** is always extracted in full detail across several years, since it is a single company.

**Every filed document of 2021–2025 is fetched and read**, not every other year, although each document carries a prior-year column (Meinich, 2026-10-20, Story 2.1b, as its acceptance criteria say). Both columns of each document are stored, the prior-year column with the year it states. Measured on the development machine, one document takes a median of 21 s to read, so v1 reads the documents of the companies in the seed — demo A and B and their standard-band pools (`seed/document-run.json`, about 400 companies) and the OCR reference set — and the 2025 document of each labelled-set company, which stays local for the measurement. The run over the rest of 62.100, about 8 400 companies, about 33 000 documents and about 190 hours, is not part of v1; `pnpm ingest --documents <list>` performs it with no new code. The notes are not read, so `aarsverk` has no value in v1 and key figures 7 and 8 are absent with that reason; reading it is stage 2 (PRD FR-21).

**Licence obligations sit on the ingestion job and on the interface.** The open APIs are NLOD 2.0, which permits commercial use, modification and redistribution, and requires the source and licence to be credited and any modification declared — every figure shown is recomputed, so that declaration applies. The register also states that an entity returning `410 Gone` should be treated as a request that copies and caches remove it, so the batch job deletes a withdrawn company rather than flagging it. Saved analyses are a record of what was computed on their stated read date, with this one exception: as subject, the withdrawn company's figures are removed and the workspace keeps only a notice; as peer, its row and name are removed while already-computed aggregates are kept with a note that one peer was removed. No data about the entity survives anywhere (PRD FR-66). One gap is open and is a gate before any public deployment, not a v1 blocker: the register licences the key-figures API but not the filed documents, and twelve of the fifteen key figures come from those documents. Clause references and URLs are in `docs/data-sources-brreg.md`.

---

## Document extraction

**The filed documents contain no text layer.** Every page of every filing served by the register is a single full-page raster image — verified on 264 pages across all 15 available years for the primary test company. There is no rule-based text extraction path, because there is nothing to parse. Full evidence in `docs/data-sources-brreg.md`.

Extraction is therefore an OCR pipeline: render the page at high resolution, recognise words with their bounding boxes, group them into rows and columns by position, then parse the numbers. Extraction targets the Brreg-generated section, which is three pages with a layout identical across all companies. That fixed layout is what makes this tractable — column boundaries are calibrated once and reused, rather than inferred per document.

**Every extracted figure is checked twice, under two different rules, and neither is exact equality.**

*Within* the document, a tight absolute bound of a few kroner. The register presents whole kroner rounded from underlying øre, so a stated subtotal can legitimately differ from the sum of its components by a krone — verified on three subtotals in the primary test filing. Demanding exactness would reject valid filings.

*Between* sources — the document against the API's key figures — max(5 kr, 0.001 % of the API figure). The proportional term admits a millions reporter's rounding as the API states it (1 000 000 on 127 220 000 000 is 0.00079 %); it is small because the reading library refuses scaled reporting units, and on the Story 2.1b run no current-column figure lay between 5 kr and 0.1 % off the register, so a coarser tolerance would only admit low-digit errors such as swapped digits (Meinich, 2026-10-21; `docs/data-sources-brreg.md`, "Reconciliation"). Both values are set once in `ingest/config.toml`.

The distinction matters because the two error scales are so far apart. The filing's own rounding is a krone or two; recognition errors observed in the feasibility spike were wrong by orders of magnitude. An absolute bound of a few kroner admits the former and catches the latter, while a proportional tolerance alone would hide both.

A failure blocks the filing rather than degrading the analysis silently.

**The data quality flag is derived from these arithmetic checks, not from recognition confidence.** A generic engine reported mean confidence 0.974 on these pages while misreading several figures; confidence is not a signal here.

**A first feasibility measurement exists and the premise holds.** On a recent filing, untuned and with a generic engine, 11 of 14 authoritative figures were recovered exactly, and position-based row grouping reconstructed label-to-value rows correctly across both year columns. All remaining failures were digit assembly rather than recognition, which is code we control. Detail and headroom in `docs/data-sources-brreg.md`.

**The older filings are measured, and the answer is five years.** Paper filings have no generated section and are never read; they are a small remainder before 2014. The generated section keeps its fixed layout back to 2011. Read twice — plain, then digits-only where the plain read gave nothing — and kept only where it reconciles, about 88 % of columns verify for 2021–2025 and about 60 % for 2011–2016, with 71 of 71 figures agreeing with the key figures API. Development over time, from stage 2, therefore covers 2021–2025. Older generated years are used where they reconcile, not promised. Detail in `docs/data-sources-brreg.md`.

---

## Industries covered first

**v1 covers 62.100 Dataprogrammeringstjenester only**, as the teacher's feedback of 2026-10-06 recommended: start with one industry, get the core flow working and measured there, and add industries later. 69.202 Regnskapsføring og bokføring and 43.210 Elektrisk installasjonsarbeid are screened (`analysis/output/industry-screening.md`) and come in stage 3, each offered only once its own measurement exists.

62.100 is where classification has most to prove. With five or more employees there are about 1 000 companies, and their operating margins run from −46 % to +9 % between the first and third quartile. Loss-making product companies and profitable consultancies share one code. In stage 3, 69.202 is the natural control — about 800 companies, 93 % describing core bookkeeping, margins within 12 points — and comparing the two shows *when* the model earns its place, not only that it does. 69.202 is also the primary user's own industry.

43.210 would follow: the largest population, and the only one where receivables and inventory put the OCR-derived ratios to work.

---

## Peer group — a five-stage funnel

**Status in v1 (Story 5.2; Meinich, 2026-11-15):** stages 1–3 select. Stages 4 and 5 are computed in the batch and stored, but the request path runs the funnel with both signals off (`V1_FUNNEL` in `src/engine/peers.ts`, from `V1_FINGERPRINT_SIGNAL = false` and `V1_TEXT_SIGNAL = false`), because measured against the labelled set neither gave clearly better peers than industry and size (PRD §10). So `group` = `pool`, no peer is flagged, every match basis is "Kun bransje og størrelse", and the Peers tab («Sammenlignbare» since Story 5.8) shows stages 1–3 with a note that the other two are not used and a sentence that the group is therefore the whole band (`peers.funnel.notApplied`, `peers.funnel.wholeBand`). No migration: `src/engine/fingerprint.ts`, the bands, `register.fingerprint`, `register.classification` and `pnpm derive` are unchanged, and the rules below are as built in the engine (their display, the basis, the flag and the flagged count, is not built), so stage 2 can measure them again (PRD §11, question 26).

1. **Coarse filter**, rules. Industry code and size band — `sumDriftsinntekter` from the same filing as the figures being compared, by default 0.5 to 2 times the subject's, loosenable one fixed step at a time to 0.33 to 3 times and then 0.25 to 4 times. Every band includes both bounds: [0.5×, 2×], [0.33×, 3×], [0.25×, 4×]. Revenue, never `sumEiendeler` and never the register's employee count, which is today's figure rather than the accounting year's. Hundreds of thousands → a few hundred.
2. **Comparability filter**, rules. Currency, accounting rules, `smaaForetak`, `avviklingsregnskap`, accounting period, `regnskapstype`. All exposed as fields in the API.
3. **Segmentation**, rules. In v1, legal form only: `AS`. Stage 1's band is the only size step, and geography is not used for 62.100; it enters only with a later industry that calls for it, named to the user. A subject that is not an AS gets its own state, "Peerless sammenligner foreløpig bare aksjeselskaper", with its own API figures and no peer group.
4. **Business-model fingerprint**, rules. Reads what kind of business a company is from its own accounts: cost of goods sold as a share of revenue, whether it carries inventory, capitalised intangible assets such as self-developed software, fixed-asset intensity, with cost of goods share and personnel cost share in coarse bands. Built to separate a reseller, a product company and a consultancy even when all three describe themselves as "Programvareutvikling"; against the labelled set it did not do so better than industry and size. Computed for every company whose accounts are extracted; selects nothing in v1.
5. **Classification**, model. Reads the company name, secondary industry codes, the statement of purpose and the business description, and gives each company one business type from the fixed set, or the abstention `uklart`; the funnel compares the candidate's type with the subject's by rule. Where the text and the fingerprint disagree, the candidate is flagged rather than resolved by either. A company with nothing to classify on is stored as unclassified, not guessed at, and can still be a peer on stages 1–4. Stored for every AS; selects nothing in v1.

**Never select on what is being benchmarked.** If peers were chosen for having a similar margin, every margin gap would be close to zero and the analysis would show nothing. The fingerprint therefore uses only features that say *what kind* of business a company is, never *how well* it is run: no margins, returns or productivity. Cost of goods share and personnel cost share are both business-model markers and benchmarked ratios, so they enter selection only in coarse bands and are benchmarked within the band. That is a deliberate trade-off, recorded under decision points.

**The subject can be described by the user (stage 2).** The subject is the one company whose classification matters most, and the user knows what it does. An optional sentence entered by the user takes precedence over the register's description for the subject. It belongs to the workspace, and for anonymous sessions it is used for that analysis and not stored. It is sent to the model only to classify, and the model can answer only with fixed categories, so text written to steer the model cannot change more than the category it lands in.

Classification runs once per company at ingestion, in batch step 2 (AD-7), never at search time. The one exception is a description the user enters for the subject: it is classified once, when entered, and the result is cached against that text and rate-limited with the open route. No peer is ever classified at search time. Each company is stored with its status and one business type (or none), with the model id, prompt hash and text digest, so the request path reads a stored row and never calls a model.

Each peer's inclusion reason is generated deterministically from the profile fields it shares with the subject, and states what the match rests on, one of four tiers: description and accounts, accounts alone, description alone, or industry and size alone. The tier names the signals that took part in keeping the peer in the group, and a signal counts only when it gives a business type for both the subject and the peer, exactly when `signals()` in `src/engine/peers.ts` is not null: fingerprint and text → description and accounts; fingerprint only → accounts alone; text only → description alone; neither → industry and size alone. A fingerprint with no type, the model's `uklart` and a subject with no type give no basis; a flagged peer has both signals and is description and accounts. The tier depends on the subject, so it is computed in the request and never stored, like the flag (PRD FR-16). The model classifies; it does not write the justification. In v1, with both signals off, every peer is industry and size alone; the peer list shows no tier and no flag, and "Hvorfor med" is only «Samme bransje, omsetning {forhold}× {selskap}».

**Rules fixed by the stories (Story 2.5; Meinich, 2026-11-01, fixed before any share was seen).** Not adjusted after data.

- **Business types** (`BUSINESS_TYPES` in `src/engine/fingerprint.ts`; Story 2.6 uses the set unchanged):
  - `produkt`: the company's own software, as a licence or a subscription;
  - `konsulent`: hours or projects delivered by its own staff, staffing included;
  - `forhandler`: resells products made by others;
  - `annet`: operations, hosting or holding, or accounts that show none of the above.
- **Categories**, from the `current` column of a filing year, only when it is reconciled and its stated `sum_driftsinntekter` is positive. The fingerprint never derives an empty revenue as the key figures may (Story 3.1a, B1, Meinich 2026-11-15): a reconciled column always states it, because check c1 needs it, so the branch is unreachable (`test/fingerprint-seed.test.ts`, "every committed reconciled column states its revenue"). Shares are of that column's `sum_driftsinntekter`, compared exactly, each band's lower edge inclusive:
  - cost of goods (`varekostnad`): low < 10 %, mid < 40 %, high;
  - personnel cost (`lonnskostnad`): low < 30 %, mid < 60 %, high;
  - asset intensity (`sum_varige_driftsmidler`): low < 10 %, mid < 50 %, high;
  - inventory: `varer` > 0;
  - capitalised intangibles: `sum_immaterielle_eiendeler` ≥ 5 % of revenue.
- **An empty line is not 0.** It lies in an interval, and a category is known only when its whole interval gives one band or one answer; otherwise it is a band range or, for yes/no, unknown.
  - An empty cost line lies in [0, U], where U is `sum_driftskostnad` minus the cost lines that were read (unbounded if `sum_driftskostnad` is empty).
  - An empty intangibles or fixed-assets line lies in [0, `sum_anleggsmidler` − the other of the two, if read]; empty `varer` in [0, `sum_omloepsmidler` − `kundefordringer` and `bankinnskudd`, if read]. Both subtotals come from the key-figures filing the document belongs to and are used only as upper bounds. A NULL subtotal is not 0: the bound is then the column's `sum_eiendeler` minus every asset line that was read.
  - A negative U or bound down to −5 kr is the register's rounding and counts as 0; below −5 kr there is no fingerprint (spec change log, Meinich 2026-11-01). The 5 kr is `within_document_bound_kr` in `ingest/config.toml`; the engine's copy, `ROUNDING_TOLERANCE_ORE`, is tested against it (`test/engine/fingerprint-tolerance.test.ts`). A bound computed from an API subtotal (`sum_anleggsmidler`, `sum_omloepsmidler`) compares document lines with an API figure and takes the between-sources rule instead, max(5 kr, 0.001 % of the subtotal) (Story 3.1a, B3, Meinich 2026-11-15; it changed 0 fingerprints when it was introduced); U and the `sum_eiendeler` fallback stay within one document and keep 5 kr.
  - **Two rules on stored figures (Story 2.5c; Meinich, 2026-11-06).** When `varekostnad`, `lonnskostnad`, `avskrivninger` and `annen_driftskostnad` are read and, with `nedskrivninger` (empty counted as 0), fall short of `sum_driftskostnad` by more than 5 kr, there is no fingerprint (`cost_lines_short_of_total`): a read line is misread, so its share cannot be trusted. A column with a main line empty keeps the interval above; lines over the total stay `negative_unexplained`. A current `kundefordringer` or `bankinnskudd` above `sum_omloepsmidler` + max(5 kr, 0.001 % of it) is not used and counts as an empty line (R3, `guardCurrentAssets`, absence `exceeds_api_subtotal`); either the line or the register's subtotal is wrong. R3 does not check a prior column, nor the two lines together above the subtotal. Neither changes the bands, the threshold, the rule or the inputs.
- **The rule**, first match wins:
  1. `forhandler`: cost of goods high, or cost of goods mid with inventory;
  2. `produkt`: capitalised intangibles;
  3. `annet`: asset intensity high;
  4. `konsulent`: personnel cost mid or high, with cost of goods low;
  5. `annet` otherwise.

  `businessType` runs it over every value an unknown category can take and gives a type only if all agree. Otherwise the company is undetermined: it has no type, is not excluded at stage 4, and is counted as undetermined, not `annet`. A product company that expenses its development has no capitalised intangibles and becomes `konsulent`. Story 5.2 measured the fingerprint as a whole, not this case; a rule counting only capitalised own development is left for stage 2's measurement.
- **Where it is stored.** `register.fingerprint`, one row per company and filing year, referencing the company (not its document column), rebuilt whole by every `pnpm derive` and after every `pnpm ingest` run that can change stored figures (AD-2). With the licence gate open, the seed holds fingerprints of companies outside the allow-list without the figures behind them; CI recomputes the allow-listed ones (`test/fingerprint-seed.test.ts`).
- **Stage 4 in the request.** The subject's fingerprint for its benchmark year is compared with each candidate's for the same year (left joins in `SUBJECT_SQL` and `CANDIDATES_SQL`). With the fingerprint signal on, a candidate of another type is removed, unless its text gives the subject's type; then it is kept and flagged (stage 5). One with no fingerprint or no type stays, and a subject with neither leaves stage 4's count equal to stage 3's. `pool` stays stages 1–3: `ekskl`, the document set and the 5.1 frame read it. `group`, the pool after stages 4 and 5, is what every aggregate uses. In v1 (`V1_FUNNEL`) the fingerprints are still read but the signal is off, so stage 4 removes no one and `group` = `pool`; `assemblePeerGroup` takes `FunnelOptions`, and Story 5.2's measurement runs it with the signals on.
- **Within-band spread (FR-13).** For cost of goods share and personnel cost share, in each band with n ≥ 10 read shares (each 62.100 company's newest fingerprinted year; an empty line gives no share), the interquartile range (`PERCENTILE.INC`) is at least 2 percentage points. A band below n 10 is reported only. `pnpm analysis:spread` writes `analysis/output/fingerprint-spread-62100.{json,md}`, and `test/fingerprint-spread.test.ts`, committed with its threshold before the script ran, fails on a band below it or a missing file. A failing band goes to Meinich; nothing is dropped automatically.

**Combining the fingerprint and the text (settled 2026-10-10, FR-14; built in Story 2.6, inactive in v1).** With both signals off in v1 this rule decides nothing, flags no one and is kept as built for stage 2. The fingerprint and the classification use one shared set of business types, defined once in `src/engine`: produkt, konsulent, forhandler and annet, fixed with their meanings in Story 2.5 (above). The fingerprint derives a type from a company's own accounts (Story 2.5); the model answers with one of the same types (Story 2.6). Each signal present for both the subject and a candidate says whether the candidate is the subject's type:

- **Both present and agreeing** → that decides: kept if both give the subject's type, removed if both give another. Two signals that give different types, neither of them the subject's, agree that the candidate is not the subject's type, and it is removed.
- **Both present and disagreeing** — one gives the subject's type, the other does not → the candidate is kept and flagged "Usikker klassifisering" (FR-14). Neither signal overrides the other, and the model is never asked to adjudicate.
- **Only one present** → that one decides.
- **Neither present** → the candidate stays on stages 1–3 alone (match basis "Kun bransje og størrelse").

A signal missing for the subject counts as missing for every candidate. In the funnel counts, stage 4 removes a candidate whose fingerprint gives another type unless its text gives the subject's type, and stage 5 removes a candidate whose text gives another type and that has no fingerprint; a flagged candidate is removed at neither.

**Measured layer by layer.** Each stage is scored against the labelled set on its own and in combination: industry code and size alone; adding the fingerprint; adding text through model classification. (A layer of text through embeddings, stored with pgvector, was planned and cut with Story 5.3, Meinich 2026-12-08.) The report then shows where the improvement comes from, not only that there is one. If the fingerprint alone captures most of it, that is a finding: the model was needed less than expected. **Measured (Story 5.2, `analysis/output/layer-measurement-62100.md`, 2026-11-15)**, on 900 pairs with `usikker` left out: industry and size 36.6 % precision / 100 % recall, fingerprint alone 36.6 % / 73.0 %, classification alone 40.6 % / 97.6 %, the funnel as built 39.5 % / 74.4 %. The stage-5 rule gave +2.967 pp precision, so stage 5 is not kept; the band rule recommended dropping both bands but could not tell a band from the fingerprint, and Meinich switched the fingerprint off too (status above).

The user sees how many companies remain after each stage and can widen the size band when the group becomes too small. In v1 the size band is the only loosenable criterion; loosening legal form or geography is stage 3 (FR-18), and comparability is never offered.

---

## Calculation engine

Every key figure, its source, direction and translation to kroner is defined in `docs/key-figures.md`; the engine implements exactly that document.

Pure functions with no dependency on the database or the framework. Figures in, figures out. Tested in isolation against reference cases with hand-calculated expected values.

Money is handled as integer øre for filed amounts and exact decimals (decimal.js) for derived ones, never floating point (AD-8). Missing components are derived here and only here (AD-15).

Non-calendar and changed financial years are excluded by the comparability filter (FR-8); nothing is adjusted.

---

## Pages

**Front page.** A short description of Peerless, the search field (company name or organisation number, searched in the seed database and never the register live), "Slik fungerer det" in three steps and a link to the About page. From stage 3, below it, an overview of each covered industry: the median margin over time, the spread in personnel cost share, the share of companies growing. Overviews show aggregates only, never named companies, are computed by the same engine from the same stored figures, and follow the minimum group size. Named rankings are out of scope: a top list collects recognition errors and small-base outliers, and a wage-share ranking misleads wherever subcontractors are booked outside payroll. Stage 3 also shows industry context from Statistics Norway (SSB) — market size, growth and profitability over time — as context only, never mixed into the peer benchmark.

**Analysis tabs.** Overview, peers, key figures and gaps, and value in v1; development over time joins them in stage 2.

**About page**, "Slik fungerer Peerless" (v1): how peers are chosen, where AI is used and that it never calculates, what has been measured, the limitations, the data sources and licence, and how old the data is (Story 5.6). Each measurement figure is an exact count or fraction in `src/analysis/measurement.ts`, held by a test to one line of its committed report; the data age is read at request time as `reader` (the min and max of `register.filing.read_at` and `register.document.read_at`, and the loaded dataset), and a failed read is logged and said on the page, which still answers 200.

**Portfolio front page (stage 2).** A signed-in user's front page lists every company they follow — that is, every company with a saved analysis in one of their workspaces — with its latest position, what has changed since the last filing and the largest gaps. It reads saved analyses only. User-arranged widgets are deferred.

---

## Access control

**Anonymous sessions (stage 2).** In v1 there is no sign-in of any kind. From stage 2, a visitor without an account gets a Supabase anonymous sign-in, so every request still carries a real `auth.uid()`. There is one access model, not two: row-level security, the audit log and rate limiting all work unchanged. When the visitor registers, the anonymous user is converted in place and keeps what it did.

**What an anonymous session changes lives in the URL** — organisation number, active tab, excluded peers, the size-band step, the closable share, the EV/EBIT multiple — and not in the database. No anonymous session writes to any table, which is what lets the `is_anonymous` rule below hold without exception, and the address reproduces the same analysis when refreshed, bookmarked or passed on. Everything carried this way is either public register data or the user's own choice of parameter; a workspace identifier or an unfiled figure must never be allowed into it. This is not browser storage. And because a URL is user input, every value in it is validated on each request rather than trusted for having come from a link the product itself generated. At registration the URL state is written into the new workspace — that write is what conversion in place actually consists of.

**The trap:** anonymous users hold the `authenticated` Postgres role. A policy that only checks for an authenticated user admits them. Every policy on saved or user-entered data must also require `is_anonymous` to be false in the JWT, and the authorisation tests include an anonymous attacker.

**Workspaces.** Saved work belongs to a workspace. Membership carries a role, `owner` or `viewer`. Row-level security keys every user-scoped table to workspace membership. An adviser is a user with many workspaces; there is no adviser role.

**Invitation** is by email, into a single workspace, as viewer. Share links are out of v1.

**The account wall applies from stage 2.** v1 has no accounts and stores no user data; every analysis is open and read-only. From stage 2: open to anyone: the front page and industry overviews, lookup, the peer group and its adjustment, key figures, percentiles, gaps in kroner, the closable-share control and valuation, and a five-year sparkline per key figure, always drawn with the peer median as a faint reference line, as a preview. Needs an account: the full development-over-time view, the decomposition views, PDF export, saved analyses and history, unfiled figures, workspaces, invitations and the portfolio front page.

**A user's own unfiled figures** live in their own table, keyed to a workspace. The owner writes, viewers read, anonymous sessions never read. Aggregate queries read only the tables holding filed accounts, so leaking unfiled figures into a peer median would require changing the query, not forgetting a filter. Removing a member revokes access immediately, since every policy goes through membership. When the filing for the same year arrives, it takes precedence and the user-entered figures are kept only as history.

**Year-to-date entry** follows the same rules with one added: the owner states how many months the figures cover, **nothing is annualised**, and only ratios are produced — a kroner amount would need a twelve-month revenue base. The primary comparison is the owner's own same period in the previous year, entered by them, which is what makes seasonality largely cancel; the company's last filed full year and the peer distribution are shown as whole years and labelled as such. Because nothing is scaled, the engine's rule that no figure is ever estimated holds without an exception, and so does the exclusion of forecasting from scope.

**Minimum group size: 10 peers** before any aggregate is shown, counted per key figure after companies with an undefined value are left out. Below the floor the row persists with the company's own value, and the aggregate cells report how many comparable values exist against the ten required, so a thin figure is visible as thin rather than missing. This is a quality threshold, not a confidentiality control: aggregates are computed only from public filings.

**The open route** is rate-limited per IP from v1, and per session with a CAPTCHA on anonymous sign-in from stage 2, to stop register harvesting. The explanation text depends only on public figures and the peer group, so it is generated once for the **default** peer group and cached, rather than produced per visit. In v1 an adjusted peer group hides the text and says it belongs to the standard peer group, with an action that restores that group, so the explanation is only ever shown beside the figures it describes. A signed-in user can regenerate it for an adjusted group behind a rate limit; an anonymous session never triggers generation at all.

**The audit log** is append-only, with actor, timestamp and prior state. Anonymous actors are logged by their anonymous id.

---

## Running Peerless locally

A sensor must be able to run Peerless from a fresh clone without our keys.

**Database.** The Supabase CLI runs Postgres and auth locally in Docker (`supabase start`). Every table and policy is a migration in the repository.

**Seed data, in two levels from the start.** The batch steps write to Postgres, and `pnpm seed:export` turns that database into seed files with a manifest — register data, key figures, document figures as filed with each filing's status, fingerprint results, AI classifications and stored explanations; the loader is the only way back in (AD-16). Running the app never needs OCR, the register API or a model. Because the register states no licence for the filed documents and the repository is public:

- **demo**, committed and loaded with `pnpm seed`: register data and API key figures for all of 62.100 and AI classifications for every AS in it; **fingerprint results for the allow-listed companies whose documents are read for the seed, never for a company in the labelled set** (Story 5.4, decision 2: no committed file ties a fingerprint result to one) — the derived categories inventory yes/no, cost-of-goods band, capitalised intangibles yes/no, asset-intensity band and personnel-cost band, never the document figures behind them — and no other, since v1 reads no other company's documents for the seed (PRD FR-3), so every other 62.100 subject gets stages 1–3 and a stored classification; and **full document-derived figures for A, B and the allow-listed peers whose documents are read** (Story 5.4, decision 3: every peer at all three size-band steps is allow-listed, but the 2.1b run read band 0 only and no further OCR run is part of v1), plus the OCR reference filings, so widening the band on A or B keeps P well above 10. The labelled set's document rows are not committed, except the documents of the eight OCR reference companies in it; they stay in a local dump that `pnpm restore:documents` puts back. **A** is a typical 62.100 consultancy with its full peer group — the whole analysis. **B** is a loss-making 62.100 product company with a large gap against a group chosen by stages 1–3. **C** is a 69.202 bookkeeping firm — the "not yet covered" state, from API figures alone. Every other 62.100 company gets the same funnel and a peer group, compares its API figures as normal, and shows its own document-based figures — and any figure needing its peers' document figures — as "Ikke i demodataene", with a note that the document figures are read only for the demo companies and their peer groups in this version. "For få sammenlignbare" stays reserved for genuine below-floor cases.
- **Licence gate.** Before the demo seed is first published, a short licence assessment is recorded in the repository, assessing whether committing derived categories is low risk compared with reproducing document figures. The gate opens only if the assessment concludes so; otherwise fingerprint categories are committed for the allow-listed companies only. In v1 the seed is the same either way, because no company outside the allow-list has its documents read for it; an open gate matters once a later document run reads more. The gate is the file `docs/licence-gate.json` (`{open, assessment, date}`); an absent or unreadable file counts as closed, and `pnpm seed:export` says so on stderr. Story 5.4 recorded it **closed** (Meinich, 2026-11-25; assessment in `docs/licence-gate.md`): the assessment finds derived categories low risk, but an open gate changes nothing in the v1 seed. Open or closed, no fingerprint of a labelled-set company is exported.
- **full**, built locally with `pnpm seed:full`: register data and API key figures for all of 62.100 (`pnpm ingest`, then `pnpm derive`), and documents only for the companies in a list the user gives (`pnpm ingest --documents <list>`, about 21 s per document); without a list it reads no document, so it does not promise the full dataset. It never calls a model and needs no key: it runs `pnpm seed` first, so classifications are the committed seed's, and new ones come only from `pnpm classify` run separately with a key. It exports and loads no explanation, and on `full` the card shows a notice instead of a text (Story 5.7, decision 3; AD-13). It tolerates one step-1 failure only, the withdrawal check's `bulk_absent_share_exceeded`, read from `run.step1` as `ingest`; it then deletes no company and says so, so `full` can hold companies the register has since withdrawn (Story 5.7, Meinich 2026-12-10). Never committed while the filed documents' licence is unresolved.

Adding an industry later is the pipeline, a measurement and a seed refresh — no app or schema change.

**AI in test mode.** No request calls a model (AD-7). From Story 5.5b's seed commit the demo seed carries the stored explanation of each 62.100 company that has one for its default peer group (AD-7, Coverage), and the full run's failed rows, never a `sample` row, generated against the demo dataset as `pnpm seed` loads it (a real `pnpm explain` run refuses while `register.document` holds a company the loaded manifest does not list; Story 5.5b, decision 3), so without an API key the app shows the same text (`EXPLANATIONS_IN_SEED` is true since that commit, the full run of run.step2 id 901; before it `seed:export` wrote `register.explanation` with `WHERE false` and the card showed its no-stored-explanation state). The figure and phrase tests run in CI on committed known-bad and known-good fixtures and stored model responses, again when a seed is loaded, and in the request path, which shows a text only while its digest matches the current engine output (AD-13).

**Rate limiting** in a local run is an in-memory per-IP counter that stores nothing (AD-10).

**Configuration.** No secret is needed: local values are Supabase CLI defaults or optional, listed in `.env.example`, and role passwords are never committed (AD-19).

**No email in v1**, since there are no accounts.

**README.** The README's commands — `corepack enable`, `pnpm install --frozen-lockfile`, `pnpm db:start`, `pnpm db:roles`, `pnpm seed`, `pnpm build`, `pnpm start` — and the three demo organisation numbers with what each demonstrates. It is not cut to five (Story 5.7, decision 2b).

---

## Test strategy

**Authorization tests** are written as soon as stage 2 introduces user-scoped data, before any feature that stores it. They attempt every forbidden access pattern and expect rejection: across workspaces, including those held by the same owner; reading another user's data; an anonymous session reading or writing saved data; a viewer writing; an invited viewer reaching a workspace they were not invited to; calling an endpoint unauthenticated; and calling `app.purge_withdrawn` or inserting into an `app` table as `anon` or `authenticated` (AD-17).

**Reference cases** for the engine: real filed accounts with hand-calculated expected values, including edge cases — negative equity, zero revenue, missing components, and a non-calendar financial year, asserted as excluded (FR-8).

**OCR accuracy, measured against a hand-transcribed set.** For 15–20 filings — a seeded random draw from all of 62.100's generated filings, stratified across 2021–2025 and across size bands, with the seed and the drawn orgnrs committed — every figure in the generated section is transcribed by hand, and the pipeline's output is compared against it field by field. Reported as the share of figures recovered exactly, and separately as the share of filings passing the internal consistency check, split between recent filings and older scans. This is the measurement that decides which document-derived ratios the product can honestly offer.

**A labelled classification set**, to a stated sampling frame and started in week 1: **30 subject companies in 62.100, 30 candidates each, drawn at random from the subject's size band rather than from the funnel's output** — about 900 judgements. Drawing from the band and not from the funnel is what gives recall a denominator, since a genuine comparable the funnel never proposed then counts against it. Stratified by description quality, so precision and recall are reported separately for informative and uninformative descriptions, and reported per layer of the funnel. With one industry the result says whether the model adds anything within 62.100; the contrast with a homogeneous industry comes with stage 3. An industry is offered in the product only once its own measurement exists. Fallback if the set comes in small: pool the description cohorts, stated as a smaller claim rather than a quiet one.

**What the measurement claims, and what it cannot.** The headline is the **layer-by-layer ablation** — how much each layer adds, and whether the model adds anything beyond the accounts-based fingerprint. That can come back "no". The comparison against industry code alone is a **sanity check, not the claim**: the labeller judges comparability on the criteria the fingerprint encodes, so industry code is expected to lose, and blinding to funnel stage removes provenance bias rather than that circularity. Three partial defences, all reported: the rubric is written and dated before the fingerprint's feature list is fixed; a subsample is labelled from description and website only, blind to the accounts; and a second labeller judges about 50 pairs with Cohen's κ reported. v1 has the first two. The second labeller and κ are stage 2, and their absence is stated with the result. **Result (Story 5.2):** neither the fingerprint nor the classification gave clearly better peers than industry and size, and both are switched off in v1 ("Measured layer by layer" above; PRD §10). **Who labelled.** The blind subsample is labelled by a person; the other 720 pairs by each company's main revenue model, filled in by a ChatGPT model and accepted by a person, with each pair's label computed. For those pairs, the text layer (stage 5) is one AI's classification measured against another's, from another vendor, and the measurement claims no more than that; the fingerprint and industry code are not AI.

**Synthetic cohorts** at and below the minimum group size, to test that no aggregate is shown below it.

**An automated test** that rejects generated text containing figures outside the engine's output.

**Tests the PRD and the ADs make load-bearing**, each written in the story that builds its unit:

- FR-30: the two-cluster no-double-counting assertions. FR-21: the two exact identities.
- FR-13: the per-industry within-band spread test. FR-18: no loosening step admits a comparability failure.
- FR-73: no request to the register or a model leaves the app during an analysis (AD-7); loading the seed twice leaves the same state (AD-9).
- AD-6: server and browser give identical output from the same wire values, in Node and in a real browser engine.
- AD-9: the tag-blind allow-list test and the peer-group subset test. AD-13: recomputed fingerprints for the allow-listed companies.
- AD-12: the route-manifest test. AD-14: step 1's contract test against a migrated database. AD-16: CI migrates a fresh database and loads the committed demo seed.

---

## Stack

**The application:** Next.js and TypeScript. Supabase for PostgreSQL, authentication and row-level security (pgvector for embeddings is Deferred: Story 5.3 is cut). An LLM API for classification and explanation, called only from batch step 2 in v1 (AD-7).

**The ingestion pipeline, in two batch steps** (AD-1, AD-2). Step 1 is Python, managed with `uv`: it loads company data and key figures in bulk, renders and OCRs the filed documents, reconciles them and writes the figures as filed, in øre, with each filing's status (AD-14, AD-15) — it never computes a ratio. Tesseract requires a system binary, so step 1 is containerised; this is also what makes it reproducible outside the machine it was written on. Step 2 is Node scripts in this repository: it uses `src/engine` to compute fingerprints and, in memory, default analyses, calls the model for classification and explanation, and runs the figure-validation test against the same engine.

**The boundary between them is deliberate and it is not a matter of taste.** Neither batch step serves a user request; both write to Postgres and are never in the request path. Everything a user can reach goes through Next.js. In v1 it reads public data server-side as a SELECT-only role (AD-4); from stage 2 the user's own token reaches the database for user data and row-level security enforces access (AD-11).

That is the whole rationale. Authorization is what this project is assessed on most strictly, and row-level security is a stronger guarantee than per-endpoint checks because a fault in the application layer is then not sufficient to leak data. Introducing a second request-serving service would mean forwarding the user's identity through it correctly on every path — and getting that wrong once means queries run with the service role and row-level security is silently bypassed. Python is used where it is genuinely the better tool, which is OCR and document processing, and nowhere that weakens that guarantee.

---

## Performance targets

Peer group assembly under one second, since it reads stored key figures and profiles; measured as the median of five timed runs after one warm-up run (Meinich, 2026-12-08, Story 5.7), so one slow run on a busy machine does not fail it.

A complete analysis under a few seconds, because it reads stored figures for every company involved — the subject included. The subject must be in a covered industry to receive a **peer analysis**, and covered industries are fully pre-warmed, so no recognition happens at query time. An uncovered company is not turned away empty-handed: it is shown the three API-sourced key figures from the register's latest-year summary — operating margin, return on assets, equity ratio — with no peer group and no comparison of any kind. The twelve figures needing a document component are simply absent, because nothing has been extracted for that industry and extraction never runs during a request. No documents are fetched or OCR'd during a user request, for the subject or for peers. In v1 no model call is reachable from a user request. Stage 2 adds exactly two: classifying a user-entered subject description, once per text and cached against that text; and a signed-in user regenerating the explanation for an adjusted peer group. Both are rate-limited, and regeneration additionally requires an account. Peer group assembly triggers neither.

The OCR pipeline has no interactive budget. It runs as a batch job and is measured on throughput and accuracy, not latency. Since Story 2.5d step 1 keeps each document's recognised words in a local, gitignored cache (`.local/ocr-cache/`), keyed by the PDF's sha256 with its `/ID` array fixed (the register writes a new random one on every fetch), the Tesseract version, the model's sha256, the render settings, both passes' options and the sha256 of `ocr.py` (read from the module file at run time, since that code turns page images into words), so a re-read after a fix that comes after OCR skips Tesseract; only an exact key match is used, and the cache is never committed or put in the image before the licence assessment (Story 5.4).

---

## Schedule

Thirteen weeks.

| Week | Content |
|---|---|
| 1 | Project setup: Next.js, local Supabase, migrations, seed loader, CI. Labelled set and hand-transcription start |
| 2 | **First working analysis page:** organisation number → API figures → peer group (funnel stages 1–3) → table |
| 3 | Calculation engine per `docs/key-figures.md` with reference cases; kroner gaps and the closable-share control |
| 4–5 | OCR pipeline into the seed data, the two reconciliation rules, data quality flags |
| 6 | Fingerprint and classification for 62.100, stored; "Hvorfor med" and match basis (switched off in v1 after the week-8 measurement) |
| 7 | Explanation layer with AI test mode and the figure-validation test |
| 8 | Layer-by-layer measurement against the labelled set |
| 9 | Final check at 320 px, About page, README, a run from a fresh clone |
| 10–12 | Stage 2: accounts, workspaces, row-level security and the authorisation suite, development over time, own figures, PDF |
| 13 | Report and documentation |

**Phone width is checked in every UI story**, at 375 px and the 320 px floor (EXPERIENCE.md, Foundation), as part of its acceptance; week 9 only repeats it across the whole product.

**The OCR question was answered before week one.** Five years of development over time, paper filings never read, older generated years where they reconcile. What remains is exact accuracy against a hand-transcribed set, which runs alongside the code.

**Two pieces of manual work start early and run alongside the code**, because they are calendar work rather than coding work and they are what the project's results rest on: the hand-transcribed OCR reference set, and the labelled classification set. Deferring either to the week it appears in the table above is how they end up too small to report.

**If time runs short:** stage 3, then stage 2 from the end of its list, then embeddings — which is why the measurement reports three layers without them and four with. Embeddings were cut (Story 5.3, Meinich 2026-12-08), so it reports three. v1 is not cut. Never the labelled set, the OCR measurement, or — once stage 2 stores user data — the authorisation suite.

Requirements that carry a success metric are load-bearing for the graded result; the rest are product. The cut order draws from the product group first by design, and the single exception is development over time, which the OCR measurement covers and where only the interface is cut.

**Workflow from the first line of code.** Planning documents may be committed straight to `main`; code goes through one GitHub issue, one branch (`story/<id>-<slug>`) and one pull request per story, with the PR linking the issue, the FRs, the test evidence and the AI session file, and recording what review found in AI-generated code. The grading guide looks for branches, pull requests, issues and traces of code review, and this is where they come from. Detail in `AGENTS.md`, "Git workflow".

**AI sessions** are saved in `docs/ai-sessions/`, one file per working session, linked from the PR or commit it produced.

**An AI log** (`docs/ai-log.md`) is kept from week one: what was asked for, what came back, what was wrong, how it was caught. Particular attention to authorization checks proposed in the client rather than on the server, floating point applied to money, and parsers that read an empty element as zero.

---

## Course requirements — IBE160

Kept out of the product brief, which follows the template provided. Collected here for internal use.

**Difficulty: hard.** Four processing stages with a defined data flow, integration against external public APIs, extraction from documents, a statistics engine computing distributions over dynamically assembled groups, a model-based classification stage whose accuracy determines the result and is measured against a baseline, an open anonymous route that must resist harvesting while sharing one access model with registered users, per-workspace roles with invitation and isolation between workspaces, and database-enforced multi-tenancy.

**Security/login: no accounts in v1, by decision.** Following the teacher's feedback of 2026-10-06, v1 has no accounts: the filed figures are public, and v1 stores nothing about its users. v1's security is input validation, secrets kept server-side, a rate-limited open route and no stored user data. Login, workspaces with roles, row-level security and the authorisation suite are the first items of stage 2 — protecting what the solution then adds on top of the public figures: the user's unfiled figures, activity and saved analyses, which reveal strategy for an investor and a client list for an adviser. In stage 2: anonymous sessions separated from registered users within one access model, per-workspace roles with isolation enforced by row-level security, invitation by email, an audit log, and automated authorization testing. The grading guide does not require login; its criterion 2 counts several user roles, which stage 2 delivers.

**Online purchase/sale: no.** Not within the scope of this version.

**Data in.** Key figures from filed annual accounts and company data — industry code, employees, registration date, business description — from public registers. Annual accounts as documents. The user's own unfiled figures. Adjustments to the peer group. The share of the gap to be closed, and the valuation multiple.

**Data out.** Industry overviews for covered industries, without named companies. Key figures for the company across the years available. The distribution within the peer group with median and favourable quartile (upper or lower, by the direction of the key figure). The company's position on the distribution per key figure. Decomposition of return into margin and asset turnover. Each deviation quantified in kroner. Profit uplift; working capital released, which is the receivable-days and payable-days amounts and only those; capital released from operating assets as a **separate** amount never added to the previous one, because its capital base already contains trade receivables; and implied enterprise value at a multiple the user supplies. Four amounts at the chosen closable share, never one total. A data quality flag per filing. Explanatory text with traceable figures. PDF export. Audit log.

**Decision points.** How much autonomy the model has in accepting or rejecting a peer group candidate — settled (Story 2.6): the model only assigns a type, rules compare it, and a disagreement with the fingerprint is flagged, never decided by the model; and since Story 5.2 the model decides nothing in v1, because stage 5 did not meet the decision rule. Which comparability criteria are hard exclusions and which are merely flagged — settled: all six comparability fields are hard exclusions and none of them is loosenable, and loosening reaches the size band and segmentation only. The minimum group size, weighed against coverage in thin industries — set at 10 peers. Whether the explanation layer is ever allowed to calculate, and how the boundary is enforced rather than merely instructed. Which key figures are included and how each is defined — settled in `docs/key-figures.md`, including EV/EBIT as the valuation basis. Whether the reference point is the median or the favourable quartile — settled: always the favourable quartile, with the closable share scaling the gap to it and the median shown only as context and as a marker on the control. How long fetched public data is cached, against the risk of showing stale figures — settled for v1 as disclosure rather than cadence: every figure carries its filing year and the date it was read, and the batch refresh is triggered manually. An automatic cadence is a gate before any public deployment, shaped to the summer filing window rather than a fixed interval. Whether a user's unfiled figures may ever enter a group aggregate — settled: never, enforced structurally. What an anonymous session may do, and where the account wall sits. Which fingerprint features are used, and whether personnel cost share — also a benchmarked ratio — enters at all, in bands, or not — settled for the build: five categories with fixed band edges, personnel cost among them, set before any share was seen (Story 2.5, "Rules fixed by the stories" above), and the within-band spread test passed for all six cost-share bands on the 420 companies fingerprinted before the labelled set's document run. Whether each band earns its place was measured against the labelled set in Story 5.2: the rule recommended dropping both but could not tell a band from the fingerprint, and Meinich decided to switch the fingerprint signal off in v1 instead, leaving the bands unchanged for stage 2.
