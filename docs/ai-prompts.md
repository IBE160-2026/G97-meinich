# Prompts: how the AI sessions were steered

This file records the prompts the human sent to the AI, verbatim, from Story 1.1 on, and what each one changed in the repository. It complements `docs/ai-sessions/` (one summary per session) and `docs/ai-log.md` (lessons).

## How the work is set up

Two Claude Code sessions run side by side on the same repository:

- **The BMAD session** (a terminal running `claude`) does the work: `/bmad-build` writes the spec, hands it to an implementation subagent, runs three reviewers, and stops for the human at every decision point: spec approval, open questions, push.
- **The review session** (Claude Code in the desktop app) does no story work. The human pastes the BMAD session's output into it, asks what to do, and gets a recommendation. The review session reads the spec, the diff and the database on its own before answering. The human decides, and pastes the instruction they chose back into the BMAD session.

The prompts in the BMAD session below are therefore mostly drafted in the review session and approved by the human. That is deliberate: one AI checks another, and a person decides what goes through. Where a finding came from the review session rather than from the human's own reading, this file says so.

## How this file is produced

Claude Code stores every session as a local transcript (`~/.claude/projects/<project>/<session>.jsonl`). After each story, the human's prompts are extracted from both sessions with their timestamps (UTC). Pasted BMAD output in the review session is shortened to a note in brackets. Menu choices made with the arrow keys are not in the transcript and are noted where they mattered. Before committing, the text is checked for passwords, connection strings, keys and personal data.

---

## Stories 1.1 and 1.2: the toolchain and the read boundary (#1/PR #15, #2/PR #16)

These two stories ran before this file existed. The prompts below were extracted afterwards from the same transcripts, for the Epic 1 retrospective (finding L7). At that time the review session was an earlier desktop session, and the human mostly pasted the BMAD session's output into it to ask what to answer.

### Prompts to the BMAD session

**2026-10-10 19:50**: `/bmad-build`, with Story 1.1 chosen from the menu.

**19:57**
```
Approve and continue. Two small things: update issue #1's branch name to story/1.1-toolchain-and-shell so issue, branch and PR match; and list the dead /slik-fungerer-peerless link in the PR as a known gap closed by story 1.6b. When the PR is open, stop — don't merge.
```
*Changed:* issue, branch and PR #15 share one name. The PR names the link that 404s until 1.6b as a known gap.

**20:54**: Story 1.2, carrying a finding from the review of PR #15.
```
/bmad-build Story 1.2 (local Supabase with roles and grants).
Two additions:
1. Follow-up from the review of PR #15: `check:env` must also fail if `next.config.ts` has an `env` key, since those values are inlined into the client bundle regardless of the NEXT_PUBLIC_ prefix. Add a test for it.
2. Do not push the branch and do not open a PR before I have reviewed the code. Stop when the story is ready for review and give me a summary.
```
```
Yes, this is my request. PR #15 is already merged (3e9c6ce) and the 1.1 branch is deleted, so run `git pull` on main first and verify.
1. Create story/1.2-<slug> from the updated main.
2. Put the env-key check on the Story 1.2 branch, as its own commit, separate from the roles and grants work.
As before: no push and no PR until I have reviewed it.
```
*Changed:* `pnpm check:env` also rejects an `env` key in `next.config.*` (AD-19). Values set there reach the browser bundle whatever their name. The rule "no push before the human has reviewed" started here.

**21:10**: answer to the spec's password question, with four additions.
```
(c), and keep the spec whole.

Add to the spec:
1. ALTER DEFAULT PRIVILEGES must name the role that runs the migrations (FOR ROLE postgres or whichever it is), and the test must create its table as that same role. Otherwise the "tables added later" test proves nothing.
2. Include service_role in the access tests: no access to register, the same as anon and authenticated.
3. db:roles must never overwrite an existing password in .env, never print a password to stdout or a log, generate URL-safe passwords (e.g. hex from crypto.randomBytes), and refuse to write unless .env is gitignored. Test the idempotence: running it twice changes nothing.
4. Test that reader cannot CREATE in any schema — register, app and public — not only register.

Then show me the finished spec before you write any code.
```
*Changed:* without (1), the test for tables added later would have passed without testing anything, because default privileges apply only to objects created by the role they name.

**21:15**
```
Approve and continue — but first add three things to the spec:
1. db:roles refuses unless the host in SUPABASE_DB_URL is 127.0.0.1 or localhost (stage 2 brings a hosted database; the script must never be able to change passwords there). Add a matrix row and a test.
2. Postgres grants EXECUTE on functions to PUBLIC by default. The migration also revokes that default for functions in register and app (ALTER DEFAULT PRIVILEGES FOR ROLE <migration role> ... REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC). The test checks that a function added later in register cannot be executed by anon or reader.
3. Before you write the tests, verify that the role the tests connect as can SET ROLE to reader, anon, authenticated and service_role in Supabase's local Postgres (postgres is not a real superuser there). Record the result and the solution in Implementation Notes.
```
*Changed:* `pnpm db:roles` cannot reach a hosted database. Functions added later are not executable by default. The test setup was checked against Supabase's non-superuser `postgres` before any test relied on it. That check led to `GRANT reader TO postgres WITH INHERIT FALSE, SET TRUE`.

**2026-10-11 09:08**: decisions on the review, before push.
```
Reviewed. Decisions: accept 1 (GRANT reader TO postgres WITH INHERIT FALSE, SET TRUE), accept 2 (the global EXECUTE revoke), accept 3 — but correct the spec so it says what the code does: db:roles reads .env to find SUPABASE_DB_URL, and writes nothing and alters no role before the host check.

Before push, on this branch:
- Change AGENTS.md so the DDL sentence says exactly what the test checks (CREATE/ALTER/DROP in .sql files live only in supabase/migrations; roles.sql holds only CREATE ROLE; db:roles may only run ALTER ROLE … PASSWORD against a local database). Remove that item from deferred-work.md.
- Add to deferred-work.md for stage 2: hosted Supabase does not run supabase/roles.sql automatically; the roles must go with `supabase db push --include-roles` or be created otherwise, or the migration fails on GRANT … TO reader.

Then push the branch and open the PR (Closes #2, list the FRs, link the session file, and add the review triage). Do not merge. Tell me when CI has run — the Supabase start on the runner is untested.
```
*Changed:* `2438e6a` and `b657c3e`, PR #16. The spec and AGENTS.md describe what the code does. The stage-2 trap with hosted roles is recorded in deferred work.

---

## Story 1.3a: batch step 1 ingests register data (#3, PR #17)

### Prompts to the BMAD session

**2026-10-11 09:22**
```
/bmad-build Story 1.3a, issue #3
```

**09:29**: answers to the spec's three open questions, plus one correction the spec had not asked about.
```
1: (b), fast etikett api_whole_units. Ikke gjett enheten. Hvis vi senere trenger
å vite hvor presise beløpene er (f.eks. for avstemming mot dokument i Epic 2),
regnes det ut der det trengs, ikke lagres som om det var et faktum fra registeret.
Rett kriteriet i epics.md, issue #3 og docs/data-sources-brreg.md.
Parse beløp som heltall, ikke float, og avvis beløp som ikke er hele tall.

2: (a) KANTALL AS, 967 534 579.

3: Behold spec-en hel.

I tillegg: nøkkelen på register.filing må inneholde regnskapstype, ikke bare
orgnr + periode. Ellers kolliderer selskaps- og konsernregnskap for samme år.
Bekreft hvordan det er løst i spec-en.

Ingen push/PR før jeg har sett grenen, som i 1.2.
```
*Changed:* the AI recommended (a), inferring the reporting unit from the amounts. This was rejected for a fixed label, because an inferred unit looks like a register fact and would be trusted later. The filing primary key gained `regnskapstype`; without it, company and group accounts for the same year would have overwritten each other silently. Amounts are parsed with `Decimal`. All of this is in the spec, `1340608`.

**09:32**: approval, with two additions after the review session read the spec.
```
Godkjent, med to tillegg i spec-en før du starter:
1. Hvert regnskap skrives i én transaksjon: filing og key_figures sammen,
   eller ingen av dem. Legg til en testrad der skrivingen av key_figures
   feiler og filing-raden ikke blir stående.
2. En test som feiler hvis en avhengighet i ingest/pyproject.toml ikke er
   pinnet med ==, siden check:pins bare leser package.json.
Approve and continue.
```
*Changed:* atomic writes per filing, with a test, and `ingest/tests/test_pins.py`. Neither was in the AI's spec.

**09:59**
```
Underagenten er ferdig – rapporten ligger i agent-resultatet. Ingest-kjøringen
tar ca. 2 timer (17 556 selskaper). Ikke vent på den: gjør diff-gjennomgang,
sjekkene og de tre reviewerne nå, og la kjøringen gå i bakgrunnen. Ikke kjør
db:reset før kjøringen er ferdig, det sletter dataene den skriver.
```
*Changed:* the BMAD session believed it was still waiting for its subagent. The review session saw that the subagent had finished and that the session's own plan included `db:reset`, which would have wiped the running ingest.

**10:04**
```
Ingest-containeren kjører på koden fra før review-rettelsene. Når du
oppsummerer: si eksplisitt om noen rettelse endrer parse, write eller
fetch. Hvis ja, må pnpm ingest kjøres på nytt med det nye imaget (gjerne
bare for KANTALL og et par hundre selskaper) før PR – ellers beskriver
akseptansekriteriet en kjøring av kode som ikke lenger finnes.
```

**10:06**: the AI then proposed a new `--limit` option and a second, partial run. This was rejected:
```
Hva tenker du om dette da?

Endring i planen: stopp den pågående kjøringen (stoic_wilbur) nå – den kjører
kode som erstattes. Ikke legg til --limit. Fullfør review-rettelsene, bekreft
fra diffen at parse.py og write.py er uendret, og kjør test:db og alle sjekker
mens databasen er fri. Kjør deretter pnpm ingest fullt på det endelige imaget,
og bruk den kjøringen i oppsummering, session-fil og PR. Stopp før push.
```
*Changed:* the pre-fix run was stopped and discarded. The AI added a database reset, and the human accepted it ("option 1", 12:10). The acceptance run was one full run on the final image `79cde8e`.

**14:32**: after the review session checked the counts against the database and queried the data itself.
```
Jeg har sjekket tallene mot databasen – de stemmer. To funn fra dataene
som må dokumenteres før push:
1. 105 regnskaper har negativ sumEiendeler (f.eks. 930115746/2025,
   -6 186 121 kr); i 86 er sumEgenkapitalGjeld lik og like negativ –
   registeret leverer det slik. Legg det inn i docs/data-sources-brreg.md
   som verifisert funn, og en post i deferred-work.md for Story 1.4/1.7:
   engine og peer-utvalg må håndtere det eksplisitt.
2. valuta = 'EDT' (ikke ISO) på 920835252 for 2023 og 2024. Samme doc.
La commit 1f98702 være som den er. Commit dette, push grenen og opprett
PR-en (Closes #3), med de to funnene nevnt under kjente begrensninger.
```
*Changed:* `8e1d2fa`. Both findings were recorded and carried into Story 1.4: SIGMA DATA SOLUTIONS, with negative assets, became one of its reference cases. Neither finding came from the BMAD session or its three reviewers. Both came from the review session querying the loaded data.

### The human's own questions in the review session

Besides pasting BMAD output: "hva skal jeg skrive til terminalen?", "Jeg kjører i terminalen med claude for bmad rammeverket", "hvordan får jeg til at maskinen ikke går i dvale?" (the run took 3.5 h), "okei hva er steget videre nå".

### Merged without review

PR #17 was merged before a review was written. The review comment was added afterwards, and from Story 1.4 on the review is written before merging.

---

## Story 1.3b: the seed path, export, load and CI (#4, PR #18)

### Prompts to the BMAD session

**2026-10-11 14:38**
```
/bmad-build Story 1.3b
```
The two open questions were answered from the menu: plain CSV over gzip (diffable, and git compresses anyway), and keep the spec whole.

**14:47**
```
Godkjent, med to tillegg i spec-en før du starter:
1. Eksporten sorterer med ORDER BY … COLLATE "C" på tekstkolonner, så
   rekkefølgen – og dermed checksummene – ikke avhenger av databasens
   collation. Legg til en testrad i matrisen.
2. Dokumenter i README "Seed" og AD-16 hva som skjer når en senere story
   legger til en migrasjon: seeden blir ugyldig, og den må re-eksporteres
   i samme PR (migration up på en lastet database, så seed:export). Beskriv
   også hvordan man kommer seg ut hvis den lokale databasen er tom – uten
   å måtte kjøre hele ingest på nytt, hvis det går.
Approve and continue.
```
*Changed:* collation-independent sort order, and the re-export and recovery procedure in README "Seed" and AD-16. The spec had neither, and without the second, the first later migration would have turned CI red with no documented way out.

**15:24**: the review session ran `pnpm test:ingest` against the seeded database and found two failures.
```
To ting før push:
1. pnpm test:ingest feiler nå lokalt mot den seedede databasen (2 feilet:
   test_run_reports_a_non_whole_amount_and_writes_the_rest og
   test_run_rolls_back_a_failed_filing_and_continues) fordi de antar tomme
   register-tabeller. Rett testene i stedet for å flytte CI-steget: bruk et
   orgnr/brreg_id som ikke finnes i seeden, eller sammenlign før/etter
   innenfor transaksjonen. Begge må bestå både på tom og på seedet database.
   Sett CI-rekkefølgen tilbake til spec-en (seed rett etter test:db), så CI
   faktisk kjører step-1-testene mot en lastet database.
2. Deretter: push og opprett PR-en for issue #4. Nevn postgres.js-patchen
   under kjente begrensninger.
```
*Changed:* `a92f9c3`. The BMAD session had made CI green by moving the seed steps after the step-1 tests, which hid the failure. Anyone following the README would have got red tests. The tests were fixed instead, and CI was restored to the spec's order. When the BMAD session asked whether to trust pasted messages for the rest of the session, the human chose "Yes, and trust pastes".

---

## Story 1.4: the engine calculates and formats correctly (#5, PR #19)

### Prompts to the BMAD session

**2026-10-12 18:11**
```
/bmad-build Story 1.4, issue #5
```

**18:20**
```
1: (a). Begrunnelse som skal stå i key-figures.md: et utledet tall arver
avrundingsusikkerheten fra totalene det er regnet ut fra, så et utledet
beløp innenfor ±5 kr av null kan ikke skilles fra null. Grensen gjelder
bare utledede tall – et oppgitt tall brukes som det er.
Legg til i deferred-work for Story 1.7: selskaper med null eller nesten null
omsetning (4 268 regnskaper i seeden) er sovende og bør ikke være peers i
det hele tatt – det er et utvalgsspørsmål, ikke et engine-spørsmål.

2: Behold spec-en hel.

I tillegg:
- Valuta: deferred-work fra 1.3a nevner Story 1.4 for ukjent valuta
  (EDT). Forholdstallene er valutanøytrale, men formatKroner skriver "kr".
  Si eksplisitt i spec-en hvor valutasjekken hører hjemme (1.7 eller 1.8),
  og oppdater deferred-posten så den ikke peker på 1.4 uten at noe skjer.
- Referansecasene: skriv utregningen for hver case i testfila som kommentar
  (tall i kroner, steg for steg), så jeg kan kontrollregne minst én for
  hånd før merge.
```
*Changed:* the ±5 kr bound has a stated reason in `docs/key-figures.md` and applies only to derived figures. The currency check is assigned to Stories 1.7 and 1.8 instead of being left on 1.4, where nothing would have happened. The reference cases show their working step by step.

**18:26**: `Approve and continue`

**18:48**: `Push og opprett PR-en som lukker #5.`

### Checks before merging

The review session read the reference cases against the seeded database and recomputed four quotients independently: TRACSENSE 2020, and BMC SOFTWARE 2025's margin, ROA and equity ratio. All matched. The human then recomputed TRACSENSE AS 2020 by hand (−1 150 973 / 3 174 472 = −36,3 %) and posted the review on PR #19 before merging.

---

## Story 1.5 split, and Story 1.5a: step 1 stores what search shows (#20, PR #21)

### Prompts to the BMAD session

**2026-10-14 19:30**
```
/bmad-build Story 1.5, issue #6
```

**19:42**: four questions from the spec, answered by typing into the menu. The review session drafted each answer.

*Data gap.* `register.company` had no municipality or industry name. The AI recommended a companies-only refresh.
```
1, med to krav:
- Oppdateringen fyller bare de nye kolonnene på selskaper som allerede
  finnes i register.company. Den legger ikke til og sletter ikke selskaper,
  så selskapssettet fortsatt passer med regnskapene fra 1.3a. Oppsummeringen
  sier hvor mange som ikke ble funnet i bulkfilen.
- Verdiene lagres som registeret leverer dem (kommunenummer og kommunenavn
  fra forretningsadresse, næringskodens beskrivelse), og migrasjonen
  re-eksporterer seeden i samme PR, slik README "Seed" beskriver.
```

*Demo links until Story 5.4.*
```
1, med krav: begge selskapene har et SELSKAP-regnskap i NOK for 2025 med
alle tre API-nøkkeltall beregnbare (ingen negativ sumEiendeler, omsetning
over null). Oppgi orgnr, navn og hvorfor de ble valgt i en kommentar i
src/demo-companies.ts, og at de er midlertidige til Story 5.4.
```

*Header search.*
```
1, med krav: den kompakte varianten har en egen test nå (rendrer, har
label, sender samme søk), og deferred-work-posten peker eksplisitt på
Story 1.6b som stedet der den monteres. Hvis akseptansekriteriet i
epics.md sier at headersøket er en del av 1.5, oppdater det så planen
og koden sier det samme.
```

*Spec size.* The AI recommended keeping the spec whole, as in 1.3b and 1.4. The answer was to split it, because here the data change can be merged and tested without the search page, and one PR mixing Python, SQL, seed data and UI would be hard to review.
```
2, som 1.5a og 1.5b etter samme mønster som 1.3a/1.3b:
- 1.5a: migrasjonen, companies-only-oppdateringen i step 1 og
  re-eksport av seeden. Eget issue, egen gren og egen PR.
- 1.5b: API og søkesiden, med resten av 1.5 sine akseptansekriterier.
Oppdater epics.md, sprint-status.yaml og issue #6 (som blir 1.5b, med et
nytt issue for 1.5a), og skriv i begge spec-ene hvorfor den ble delt.
Start med 1.5a.
```
*Changed:* the planning commit `a5ccd6d` on `main` has new issue #20 for 1.5a, issue #6 rewritten as 1.5b, and `epics.md` with both stories and the reason for the split. Story 1.6b mounts the header search.

**19:47**: approval of the 1.5a spec, with three changes after the review session read it.
```
Godkjent, med tre endringer før du starter:
1. register.immutable_unaccent kaller unaccent med fullt skjemanavn på
   både funksjon og ordbok (f.eks. extensions.unaccent('extensions.unaccent', $1)),
   så resultatet ikke avhenger av search_path.
2. read_at skal ikke beskrive verdier lest senere. Legg til en egen kolonne
   (f.eks. location_read_at timestamptz) som --companies-only setter for de
   tre nye feltene; en vanlig step-1-kjøring setter den lik read_at.
   read_at, navn og regnskapene forblir urørt.
3. Rett delivery-order-linjen ("step N of 12") i de åpne issuene #7 og
   utover så de stemmer med splitten, som del av planleggingscommiten.
Commit planleggingsendringene til main før du lager grenen for 1.5a.
Approve and continue.
```
The BMAD session asked whether the pasted text was really from the human. The answer was: `Ja det er fra meg, kjør`.

*Changed:* the spec itself said the three new values would be "read later than `read_at` says", which is a false read date. They now carry their own `search_fields_read_at`. The wrapper is schema-qualified, and the open issues match the new delivery order.

**20:16**: the implementation found that the spec's grant was wrong. Postgres evaluates an index expression as the role that writes the row, so `ingest` and `loader` also need EXECUTE on the wrapper. The answer, from the menu, was "Accept the wider grant", recorded in the spec's locked section with the reason. A test pins the exact set of roles.

**20:22**: before push, after the review session queried the refreshed data.
```
Fra meg: én ting før push.
920768695 KIRKEBY GÅRDSDRIFT har naeringskode1 62.100 men
naeringskode1_beskrivelse "Produksjon av møbler" – beskrivelsen er for
registerets nye kode, ikke den lagrede. Lagre beskrivelsen bare når
registerets naeringskode1 er lik den lagrede; ellers NULL, og nevnt i
oppsummeringen. Legg til en test for det. Kjør --companies-only på nytt,
re-eksporter seeden, og sjekk at bare den raden endret seg.
Sørg også for at spec-en for 1.5b sier at 504 selskaper mangler kommune
og at søkeresultatet må vise dem uten.
Deretter: push main (planleggingscommiten a5ccd6d) først, så grenen, og
opprett PR-en for #20. La CI kjøre build og e2e.
```
*Changed:* `b2c90e9` and `e43af18`. The refresh had stored the name of the register's new industry code (31.000, furniture) next to the old stored code, 62.100. Neither the BMAD session nor its reviewers had caught it. The review session also checked that the ten original columns of `company.csv` are byte-identical to `main`, row by row, so the diff of 17 558 changed lines is only the added columns.

### Checks before merging

The human posted the review on PR #21 before merging (comment 20:33:58, merge 20:34:12).

---

## Story 1.5b: find a company by name or organisation number (#6, PR #22)

### Prompts to the BMAD session

**2026-10-15 19:00**
```
/bmad-build Story 1.5b, issue #6
```

**19:04**: answers to the spec's open questions on the front-page copy, the industry name and capital letters.
```
Fra meg:
Behold spec-en hel.
1: Godta teksten, men ingressen skal ikke skrive antallet bransjer inn i
   teksten ("én bransje"). Bruk f.eks. "Peerless dekker foreløpig
   {industry}." så den stemmer også når dekningen vokser.
2: (a). Rett akseptansekriteriet i epics.md og issue #6 så det sier at
   bransjenavnet kommer fra registeret.
3: (b). Omgjøringen skjer bare ved visning; databasen beholder registerets
   verdi. Test med bindestreksnavn (AURSKOG-HØLAND → Aurskog-Høland) og
   flerspråklige navn (PORSANGER - PORSÁŊGU - PORSANKI → Porsanger -
   Porsáŋgu - Porsanki, KÅFJORD - GÁIVUOTNA - KAIVUONO).
```
*Changed:* the AI's proposed lead, "Foreløpig dekker Peerless én bransje: {industry}.", wrote the number of industries into the copy, and would have gone wrong as coverage grew. Municipality casing is display-only, and tested on the Sámi-language and hyphenated names.

**19:06**: approval, with two additions after the review session read the spec.
```
Fra meg: godkjent, med to tillegg i spec-en før du starter:
1. /api/sok validerer på serveren: q over 100 tegn gir 400 uten å spørre
   databasen, og et ni-sifret orgnr sjekkes med mod 11 også der. Legg
   begge til i matrisen.
2. Hvis søket bruker LIKE/ILIKE, escapes % og _ i brukerens tekst. Test at
   søket "%" ikke gir alle selskaper.
Approve and continue.
```
*Changed:* the first endpoint open to users had no length limit on input and no server-side orgnr check, and a search for "%" would have matched every company. Both are now in the spec's matrix and tested.

**19:29**: the BMAD session reported, on its own, that its first browser test for "%" passed for the wrong reason: a one-character query returns nothing before any SQL runs. The review session suggested the replacement inputs.
```
Fra meg: bruk "%%" (eller "_%") i browser-testen, så søket kommer forbi
minstelengden på to tegn og faktisk treffer escapingen. Nevn i PR-en at
den første versjonen av testen besto av feil grunn.
```

**19:39**: before push.
```
Fra meg: før push, rett den gamle bransjeteksten nå i stedet for å utsette
den: FR-4, UX-DR41, UX-DR42, UX-DR43 og 1.6b-kriteriene i epics.md,
epic-1-context.md og State Patterns i EXPERIENCE.md skal si at
bransjenavnet og koden kommer fra registeret (som i 1.5b), ikke ha
"programmeringstjenester (62.100)" som fast tekst. Fjern deferred-posten.
Push deretter og opprett PR-en for #6. Nevn i PR-en: demolenkene er
midlertidige til 5.4, lenkene som gir 404 til 1.6a/1.6b, at CI-rekkefølgen
er endret og hvorfor, og at den første "%"-testen besto av feil grunn.
```
*Changed:* `2cc79c7`. The AI had deferred the stale planning text to Story 1.6b, but UX-DR42 and UX-DR43 describe states that this story builds, so the plan and the code disagreed on the PR's own content.

**19:42**: the PR, the AI log and the session file had credited the "%" finding to the human.
```
Fra meg: to rettelser.
1. "%"-funnet er feil kreditert i PR #22, docs/ai-log.md (linje ~356, punkt c)
   og session-fila. Det var du (BMAD-sesjonen) som fant at testen besto av
   feil grunn, under din egen testkjøring. Review-sesjonen foreslo bare
   "%%"/"_%" og at det skulle nevnes i PR-en. Skriv det slik alle tre steder.
2. Ja, oppdater issue #8 så den sier at bransjenavnet kommer fra registeret,
   som epics.md.
```
*Changed:* `aad6eee`. Credit now matches what happened, and issue #8 matches `epics.md`.

### Checks before merging

The human posted the review on PR #22 at 19:45:15 and merged at 19:45:22, before the PR's CI run had finished. The two earlier runs had been cancelled by newer pushes. The run on `aad6eee` finished green at 19:47:48, so build and e2e did pass, but only after the merge. From now on, the merge waits for a green check.

---

## Story 1.6a: one module reads and writes the analysis URL (#7, PR #23)

### Prompts to the BMAD session

**2026-10-15 19:50**
```
/bmad-build Story 1.6a, issue #7
```

**19:53**: answers to the spec's two open questions.
```
Fra meg:
Behold spec-en hel.
1: (a), men isCandidate er en ferdig lukket funksjon fra den som kaller:
   (peerOrgnr: string) => boolean. parse skal ikke vite hvordan poolen
   bygges (bånd e.l.) – det avgjør 1.7 inni funksjonen. 1.6b sender
   en dokumentert "godta alle" til 1.7 finnes.
2: (a). Ukjente parametre ignoreres uten melding, og forsvinner når URL-en
   skrives kanonisk. Test med fbclid og utm_source.
```
*Changed:* the AI proposed `isCandidate(orgnr, { orgnr, band })`, a signature that guessed what Story 1.7 needs to decide pool membership. It is now a closed `(peerOrgnr) => boolean`, so `parse` knows nothing about how the pool is built. Tracking parameters on shared links never trigger the invalid-settings notice.

**19:57**: approval, with one case the spec's matrix lacked.
```
Fra meg: godkjent, med ett tillegg i matrisen før du starter:
en ekskl-verdi lik orgnr-et i stien (selskapet selv) droppes og setter
flagget, uavhengig av isCandidate. Test det.
Approve and continue.
```
*Changed:* `9e77cff`. Until Story 1.7, 1.6b passes an accept-all `isCandidate`, so without this a URL could have excluded the subject from its own peer group and kept that in the canonical URL. `parse` now drops it (`src/url/analysis-state.ts`), tested even when `isCandidate` accepts it.

**20:17**: the BMAD session flagged that its own AGENTS.md sentence ("falls back to its default") did not describe what the code does, and offered to fix it later.
```
Fra meg: rett AGENTS.md-setningen i denne PR-en, så den sier nøyaktig hva
som skjer: en avvist ekskl-verdi droppes, en ukjent fane blir Oversikt,
ukjente parametre ignoreres, øvrige ugyldige verdier faller tilbake til
standard. Push deretter og opprett PR-en (Closes #7, FR-69).
```
*Changed:* `85a3d69`. Fixed in the same PR, because the next story reads that sentence.

During the review the BMAD session asked to read its own diff file in the system temp folder. The human allowed that single read ("Yes, but ask again next time") rather than a standing permission to read outside the project.

### Checks before merging

The human posted the review at 20:21:08. CI on `75e8730` finished green at 20:24:31, and the PR was merged at 20:24:42.

---

## Story 1.6b: open an analysis in the right state (#8, PR #24)

### Prompts to the BMAD session

**2026-10-16 06:18**
```
/bmad-build Story 1.6b, issue #8
```

**06:25**: four questions from the spec, answered by typing into the menu. The menu stores the text without its line breaks, and they are restored here.

*An invalid orgnr in an analysis URL.* The AI recommended rendering the front page's search in place.
```
Fra meg: 1, med krav: siden svarer med HTTP 404 (ikke 200), men viser
forsidens søkefelt med verdien fylt inn og feilmeldingen. Test statuskoden
i e2e for både feil lengde og feil sjekksum.
```

*The header search on a phone*, where 7 px were left for the input at 320 px.
```
Fra meg: 1, med krav: hvis headeren er sticky, skal den ikke være det med
to rader under md (ellers tar den for mye av skjermhøyden på telefon).
Test i e2e ved 320 og 375 px at søkefeltet er minst 200 px bredt og at
body ikke scroller horisontalt.
```

*The "Kilder og lisens" copy.*
```
Fra meg: godta teksten. Sjekk at NLOD-kreditten er ordrett slik
docs/data-sources-brreg.md oppgir den, og legg en post i deferred-work for
Epic 2 (Story 2.1): avsnitt (1) må nevne de innsendte årsregnskapene når
tall lest med OCR vises.
```

*Spec size:* kept whole. The alternative offered moved the about page and the header search into deferred work with no story to own them, and the header search had already been deferred once, from 1.5b.

**06:28**: approval, with two changes to decisions the AI had made on its own.
```
Fra meg: godkjent, med to endringer før du starter:
1. Et gyldig orgnr som ikke finnes i databasen svarer også med HTTP 404
   (med State-blokken og demolenkene), som ugyldig orgnr. Test status i e2e.
2. Det kompakte feltet beholder en ekte label (visuelt skjult er greit);
   placeholderen kommer i tillegg, ikke i stedet. Test at feltet har
   tilgjengelig navn fra label, ikke fra placeholder.
Approve and continue.
```
*Changed:* the spec had a valid but unknown orgnr answering 200, which made every valid orgnr look like a real page. It had also made the placeholder the compact field's only label, which screen readers do not treat as one.

**07:15**: four more questions from implementation, answered in the menu.
```
Fra meg: 1, og ikonknappen er minst 44×44 px under md. Test i e2e at den
har tilgjengelig navn "Sammenlign" og riktig størrelse ved 320 px.
```
```
Fra meg: 2. Databasefeil gir 503, og feilsiden viser den samme
role="alert"-meldingen fra t() ("Noe gikk galt. Prøv igjen om litt.") –
ikke Next.js' standardside. Ingen feildetaljer i svaret. Test status og
melding i e2e med databasen utilgjengelig.
```
```
Fra meg: legg til en synlig h1 (ikke skjult), som fokus flyttes til:
- gyldig orgnr som ikke er i databasen: "Ingen data for dette selskapet"
- ukjent sti: "Fant ikke siden"
Teksten i nb.json. Test i e2e at fokus lander på h1 etter navigasjon.
```
For the 404 pages being empty without JavaScript, the answer was "Accept, keep deferred". Search and analysis need JavaScript anyway.

*Changed:* the AI had first offered to keep HTTP 200 on a database error and defer it to Story 1.10, which is about rate limiting. It also offered a visually hidden h1 and the heading "Fant ikke selskapet", which is wrong for a company that exists in the register but not in Peerless.

**07:40**: the 503 requirement came from the review session and was worded too narrowly. Because Next.js 16.4 cannot set 503 from rendering, the BMAD session built `src/proxy.ts`. The proxy relied on undocumented behaviour, read the database twice per analysis, and ran on every request.
```
Fra meg: før push, bytt ut 503-løsningen. Jeg mente bare "ikke 200 ved
databasefeil", ikke akkurat 503 – proxyen koster for mye (udokumentert
oppførsel, to lesinger, kjører på alle forespørsler).
- Fjern src/proxy.ts. Databasefeil kastes, Next.js svarer 500, og en
  error.tsx/global-error.tsx på riktig nivå viser vår role="alert"-melding
  fra t() uten feildetaljer.
- Behold e2e-testen med databasen utilgjengelig, men forvent 500.
- Rett docs/ai-log.md og session-fila: proxyen ble prøvd og forkastet,
  og hvorfor. Proxyen hører hjemme i Story 1.10 hvis den trengs der.
Deretter: push og opprett PR-en for #8, med demolenkene, orgnr-nøkkelen
og 404 uten JavaScript under kjente begrensninger.
```
*Changed:* `a6d05d8`. The proxy was removed, and the error page renders our alert with status 500. The ai-log keeps the 503 entry and corrects it in a later entry, following the log's own rule that entries are never edited.

### Checks before merging

CI on `a6d05d8` was green before the review. The human posted the review at 08:08:46 and merged at 08:08:54.

---

## Story 1.7: Peerless finds comparable companies, stages 1–3 (#9, PR #25)

### Prompts to the BMAD session

**2026-10-16 08:10**
```
/bmad-build Story 1.7, issue #9
```

**08:20**: answers to the spec's two questions, plus two points the review session raised after reading it.
```
Fra meg:
Behold spec-en hel.
2: Hverken ren (a) eller (c). Bruk (a)-strukturen (vanlig analyse, ingen
   ny sidetilstand), men når grunnen til null peers er at selskapets
   regnskapsår ikke er kalenderår, viser Peers-fanen en egen tekst som
   sier det, f.eks. "Peerless sammenligner foreløpig bare selskaper med
   kalenderår som regnskapsår." Oppdater PRD og UX med én linje.
I tillegg:
- isCandidate(peer, band) endrer en beslutning fra 1.6a. Skriv i spec-en,
  session-fila og AGENTS.md hvorfor: båndet leses av parse selv, så den
  som kaller kan ikke lukke over det.
- Lukk deferred-posten om sovende selskaper: trinn 1 krever omsetning
  innenfor båndet, så selskaper med null omsetning kan ikke bli peers.
  Legg til en testrad som viser det.
```
*Changed:* the AI recommended (c): show the generic "Fant ingen sammenlignbare selskaper" for the 10 % of filings whose year isn't a calendar year, and defer the explanation. That suggests a search found nothing, when no search was made. The engine now returns `emptyReason`, and the Peers tab explains. The AI had changed the 1.6a `isCandidate` signature without saying so. The change was justified, so it was kept and documented as a deliberate reversal.

**08:24**: `Approve and continue`

**08:50**: the review found that 3 346 of the 8 299 covered AS companies (about 40 %) have no positive revenue, and so never get peers. That changed a locked decision in the spec.
```
Fra meg: (a), og ja, hopp over revert. Skriv endringen av den låste
beslutningen inn i spec-ens endringslogg med dato og at jeg godkjente den.
Teksten skal dekke null, negativ og manglende omsetning, f.eks.:
"Peerless finner sammenlignbare selskaper ut fra omsetning, og regnskapet
for {år} har ingen positiv omsetning å sammenligne med."
Test at Peers-fanen viser den for alle tre tilfellene.
```
*Changed:* the AI's wording, "Selskapet har ingen driftsinntekter", was wrong for negative and for missing revenue. The workflow's rule is to revert and re-plan when a locked decision changes. It was set aside here, because the change was one copy string and one branch and the human made it explicitly. The renegotiation is recorded in the spec.

**10:10**: `Fra meg: push og opprett PR-en for #9.`

### Checks before merging

The review session counted the peer group for both demo companies with its own SQL, written from the spec's rules without reading the code. It then ran `assemblePeerGroup` on the same seed data. Both give ADMMIT AS 391 and EXEBENUS AS 393 peers at the standard band. It also confirmed that `src/engine/peers.ts` reads no profit, equity or asset field, so selection uses size only. The human posted the review at 10:12. CI on `27bbeae` finished green at 10:15, and the PR was merged at 10:18.

---

## Story 1.8: the key-figure table with the three API figures and the margin in kroner (#10, PR #26)

### Prompts to the BMAD session

**2026-10-16 10:21**
```
/bmad-build Story 1.8, issue #10
```

**10:28**: the spec reported "no gaps that need your call". The review session found that two deferred-work entries addressed to Story 1.8 were missing from it, and that its strip scale would break on outliers.
```
Fra meg: godkjent, med tre tillegg i spec-en før du starter:
1. Deferred-posten fra 1.3a/1.4: Gap i kroner vises bare når selskapets
   valuta er NOK; ellers en tekst om at beløpet ikke er i kroner. Test med
   et USD-selskap fra seeden.
2. Deferred-posten fra 1.4: utvid ESLint-forbudet (toFixed, toDP/
   toDecimalPlaces, toSignificantDigits, toLocaleString) til src/app og
   src/components, og oppdater AGENTS.md i samme commit. Lukk begge postene.
3. Stripeskalaen klippes (f.eks. 5.–95. persentil) med en markør for verdier
   utenfor, så én ekstrem peer ikke presser resten sammen. Test med en
   gruppe som har én ekstrem verdi.
Approve and continue.
```
*Changed:* without (1), the 85 USD and EUR filings in the seed would have shown a dollar amount followed by "kr". `driftsmarginGap` now returns `not_nok` for them. The ESLint bans and AGENTS.md were updated. The AI's linear min–max strip let one peer at −400 % squeeze every other mark into one end. The strip now uses P5–P95, with a marker for values outside it.

**11:22**: Claude Code stopped the final verification because the machine was critically low on memory: 2.0 GB free of 15.7 GB. The BMAD session did not commit without a full run.
```
Fra meg: jeg har frigjort minne. Kjør verifiseringen i bolker, én om
gangen, og stopp ved første feil: (1) pnpm test, (2) pnpm test:db,
(3) pnpm build && pnpm check:routes, (4) e2e. Merk deretter spec-en
som done og commit.
```
*Changed:* `60b0b93`. All four batches passed: 675 unit, 120 database and 91 e2e tests.

**11:27**: `Fra meg: push og opprett PR-en for #10.`

### Checks before merging

The review session computed the kroner gap independently in SQL: a peer group built from the spec's rules, `percentile_cont` (the same as PERCENTILE.INC), and (beste fjerdedel − own margin) × revenue. It then ran `benchmarkApiFigures` on the same seed data. ADMMIT AS gives 3 215 708 kr and EXEBENUS AS 4 789 071 kr in both. The human posted the review at 11:28. CI on `60b0b93` finished green at 11:32, and the PR was merged at 11:33.

---

## Commit granularity: AGENTS.md rule (on `main`, `5d4b520`)

### Prompts to the review session

**2026-10-16 11:36**: the human asked, with a screenshot of the git graph:
```
Og burde man ha flere små commits til senere?
```
The review session measured the last story commits: `623b29d` (1.6b) had 50 files and +2 616 lines, `27bbeae` (1.7) +2 032, and `60b0b93` (1.8) +2 190, each a whole story in one commit. The cause is that `bmad-build` commits once, after verification. The grading guide counts "noen store commits" against the process criterion. Merged history was left as it is.
```
Legg til i agents og push
```
*Changed:* `5d4b520`. AGENTS.md's Git workflow now says that a story lands as several commits in logical steps (engine, server, UI, e2e, review fixes, docs), each one type-checking on its own, with the full suite run before the first push.

---

## Story 1.9: Oversikt shows the biggest gap first (#11, PR #27)

### Prompts to the BMAD session

**2026-10-16 11:38**: the first story started under the new commit rule.
```
/bmad-build Story 1.9, issue #11 - remember from agents.md - commit i logiske steg som AGENTS.md sier, ikke én commit for hele storyen.
```

**11:44**: approval, with one case the spec's matrix lacked.
```
Fra meg: godkjent, med ett tillegg i matrisen før du starter:
når gruppen er tom fordi emptyReason er satt (subject_non_calendar),
viser hero-kortet samme forklaring som Peers-fanen, ikke "For få
sammenlignbare (0 av 10)". Test med et selskap med avvikende regnskapsår
fra seeden.
Approve and continue.
```
*Changed:* without it, a company whose year isn't a calendar year would have read "For få sammenlignbare (0 av 10)" on Oversikt. That is the misleading message already rejected for the Peers tab in Story 1.7. The test is in `test/analysis/oversikt-hero.test.ts`.

**12:21**: the BMAD session pointed out that the approved wording "På medianen på −3,2 %" repeats "på", and left the decision to the human.
```
Fra meg: endre til "Lik medianen på {verdi}", så den følger samme mønster
som "Over/Under medianen på {verdi}". Egen commit. Push deretter og
opprett PR-en for #11.
```
*Changed:* `1824d67`. The AI's own suggestion, "Lik medianen, −3,2 %", broke the pattern of its two sibling lines.

### Result of the commit rule

The story landed as ten commits of 11 to 453 lines: the engine, the shared amount function, the hero card, the e2e tests, a focus fix, a test fix, the docs, the review fixes (`cd98d6f`, on their own), the review log and the copy change.

### Checks before merging

The spec corrected the mockup, which always said "Over medianen", even for the UX document's own example company, which sits below the median. The hero and the table share one amount function, and a test checks that they agree. The human posted the review at 12:24. CI on `1824d67` finished green at 12:27, and the PR was merged at 12:36.

---

## Story 1.10: the open route is rate-limited without storing anyone (#12, PR #28)

### Prompts to the BMAD session

**2026-10-16 12:39**
```
/bmad-build Story 1.10, issue #12
```

**12:47**: three questions from the spec, answered in the menu. The budgets were set at "60 + 60 per minute". The review session noted that many users behind one shared address share one budget. On the spoofable `X-Forwarded-For` (line breaks restored):
```
Fra meg: 1. Dokumenter det som v1-begrensning i PR-en og arkitekturnotatet.
Kontrollen før utrulling skal kreve at klientadressen leses fra det
plattformen setter (ikke venstre verdi i X-Forwarded-For), og ha en test
som viser at en klientsatt X-Forwarded-For bare gir eget budsjett, ikke
omgår grensen for andre.
```
The spec was kept whole: the test proving that no address is stored is the story's own claim, and deferring it would have left the claim untested. The alternatives offered to the AI's recommendation were a global ceiling and a custom Node server. A global ceiling would let one spoofer lock everyone out. A custom server breaks the "no second server" rule in AGENTS.md.

**12:51**: approval, with two additions after the review session read the spec.
```
Fra meg: godkjent, med to tillegg i spec-en før du starter:
1. Saltet er tilfeldig, lages ved prosessstart (crypto.randomBytes) og
   skrives aldri til fil, env, logg eller database. Test at to prosesser
   gir ulik hash for samme adresse.
2. Når tabellen er full (10 000): fjern utløpte oppføringer først, deretter
   de eldste – aldri tøm hele tabellen, og aldri avvis nye adresser. Test at
   10 000 forfalskede adresser ikke nullstiller budsjettet til en eksisterende.
Approve and continue.
```
*Changed:* the spec said "a salted hash" but not where the salt came from. A hash of an IPv4 address can be reversed by brute force over its 4 billion values unless the salt is secret and ephemeral. It said "capped at 10 000" but not what happens when the table is full. With a client-set header, one person could fill the table and either reset everyone's counters or lock out every new address.

**12:52**: the BMAD session found that the test the human had asked for would fail under plain "oldest first", because the exhausted address is the oldest and would be evicted with a fresh budget. The answer, from the menu, was "Oldest within budget first": an exhausted entry is evicted only when every live entry is exhausted. The comment in `src/rate-limit/limiter.ts` records it as the human's decision.

**13:30**: for the second time (after Story 1.8), Claude Code stopped the verification because the machine was low on memory (2.5 GB free of 15.7 GB). The review session found 13 Claude processes, a browser and VS Code holding most of it.
```
Fra meg: jeg har frigjort minne. Kjør verifiseringen i bolker som i 1.8,
én om gangen, og stopp ved første feil: (1) pnpm typecheck && pnpm test,
(2) pnpm test:db, (3) pnpm build && pnpm check:routes, (4) e2e.
Commit deretter spec-en, push og opprett PR-en for #12.
```
*Changed:* `84d54a5`. All batches passed: 736 unit, 120 database and 114 e2e tests. The story landed as eight commits, with the review fixes on their own in `03d0533` and `f05cc89`.

### Checks before merging

The review session read `src/rate-limit/limiter.ts` on the branch. It confirmed the `randomBytes` salt held only in memory, HMAC keying, and the eviction order. The human posted the review at 13:37, and CI was green on `84d54a5`. The PR was merged at 13:41, before the session file had been updated with the PR link and the review fixes, as the review session had recommended. The review session updated the session file on `main` afterwards.

With PR #28, Epic 1 is complete.

---

## Epic 1 retrospective (on `main`, `d168791`)

### Prompts to the BMAD session

**2026-10-16 13:44**: `/bmad-retrospective Epic 1`

**14:01**: two questions, answered by typing into the menu (line breaks restored). On the verdict:
```
Fra meg: accepted-with-open-items, med frist per punkt:
- Punkt 1 (rå databasefeil i loggen) og punkt 2 (Next.js-versjonen mot
  sikkerhetsvarsler, særlig middleware-omgåelse siden rate limiteren
  ligger i proxyen) lukkes før Epic 2 starter, som én liten PR.
- Punkt 3 (motstridende tekst) går i deferred-work med eier-story.
Skriv fristene inn som tiltak i retrospektiven.
```
The retro's open questions were answered in the box for its second menu question, "which action items to track". The BMAD session therefore tracked all 11 items and said so.
```
Fra meg:
1. Ja: next 16.4.0 er sårbar for GHSA-2464-fhr4-w9xw og GHSA-673q-mjm6-r5xr
   (begge kritiske, rettet i 16.4.1). Pin next og eslint-config-next til
   16.4.2 i oppfølgings-PR-en, og noter det som et bommet AC i retroen.
2. Behold "ikke oppgitt → intet bånd" og rett bare teksten (1 av 4 890
   regnskap har utledet omsetning over 5 kr, og den er negativ).
3. Tiltak 1–5 som én "Epic 1 follow-ups"-PR før Story 2.1.
4. Ja, akseptabelt for lokal v1; AD-10-kontrollen dekker trinn 2.
```
*Changed:* the retro had left open whether `next` 16.4.0 was exposed to the 2026-10-14 advisory. The review session queried GitHub's security advisories for `vercel/next.js`. It found two critical unauthenticated remote-code-execution advisories, both fixed in 16.4.1, while the project pinned 16.4.0. This is recorded as a missed acceptance criterion from Story 1.1 and is fixed in the follow-ups PR before Epic 2.

**14:03**: three corrections before commit.
```
Fra meg: tre rettelser, så commit retroen og sprint-status til main:
1. Sikkerhetsvarslene er verifisert: GHSA-2464-fhr4-w9xw og
   GHSA-673q-mjm6-r5xr, hentet fra GitHubs security advisories for
   vercel/next.js av review-sesjonen, begge kritiske, publisert 2026-10-14,
   rettet i 16.4.1. Skriv kilden i retroen i stedet for "not verified".
2. Tiltak 10: en PR-forfatter kan ikke godkjenne sin egen PR på GitHub.
   Endre til en review med linjekommentarer, sendt som "Comment" via
   Files changed → Start a review, før merge.
3. Sett last_updated tilbake til dag-måned-år (16-10-2026).
```
*Changed:* `d168791`. The retro's action 10 required "an Approve review before merge", which GitHub does not allow the author of a PR to give. It now requires a review with line comments, submitted as "Comment".

**14:09**: the follow-ups PR was started:
```
/bmad-build Epic 1 follow-ups: retro action items 1, 3, 4 og 5 (epic-1-retro-2026-10-16.md). Én PR, logiske commits.
```

### Action 9, done by the review session

The corrections to the AI-process record from findings L4–L8 were made on `main` in a separate worktree, alongside the follow-ups PR:
- PR links in the stale session-file headers;
- "rejected" sections for 1.6a–1.9;
- credit to the review session in the 1.3a, 1.3b and 1.5a session files;
- two correction entries in `docs/ai-log.md`;
- the prompts for Stories 1.1 and 1.2 above.

---

## Epic 1 follow-ups: retro actions 1–5 (#29, PR #30)

### Prompts to the BMAD session

**2026-10-16 14:09**
```
/bmad-build Epic 1 follow-ups: retro action items 1, 3, 4 og 5 (epic-1-retro-2026-10-16.md). Én PR, logiske commits.
```
The review session drafted this command using the action numbers from before the retro renumbered them. It left out the security pin, which had become action 2.

**14:11**: the BMAD session caught the gap: "Action 2 (pin next + eslint-config-next to 16.4.2, both still on 16.4.0) is not in your list. Include it?" The answer, from the menu, was "Include action 2". For action 3, the copy for a derived but unstated revenue, the answer was "Ledger entry only": it goes to Story 2.9, as the retro had decided.

**14:14**: the BMAD session caught an error in the retro itself. Finding D10 proposed lower-casing the industry name on the uncovered page, but there the name begins the sentence. The answer, from the menu, was "A: keep capital".

**14:15**: approval.
```
Fra meg: godkjent. Kjør hele suiten i bolker etter Next.js-oppgraderingen
(særlig e2e for 404-status, 500 via error.tsx og rate limit, som bygger på
Next.js-detaljer), før de andre commitene. Bekreft KANTALL-teksten i e2e.
Approve and continue.
```
*Changed:* the suite ran after the pin commit `6a17ca7` and before the others, because several Epic 1 designs depend on Next.js details: 404 before Suspense, 500 through `error.tsx`, and the proxy.

**2026-10-19 18:39**
```
Fra meg: ja, gjør alt: opprett issue, legg session-fil og ai-log-oppføring
som egne commits på grenen, push og opprett PR-en (Closes #n). Session-fila
skal ha PR-lenken før merge.
```
*Changed:* issue #29 and PR #30. For the first time, the session file and the ai-log entry were in the PR before merge (retro L6). That held except for the merge date, which the review session filled in on `main` afterwards.

### Result

Eleven commits:
- `6a17ca7`: Next.js 16.4.2, with a pnpm release-age exemption for exactly these versions, whose removal is deferred;
- `4325185`: the front page and the uncovered page log only error class and SQLSTATE;
- `4e55a7e`: the database-down e2e test covers every route;
- `2164dae`: the engine may not import Next.js or React;
- `e517794`: the tidiness sweep;
- `7e0994a`: the ledger;
- `368b9df`: the review fixes;
- the remaining four: spec and documentation.

### Checks before merging

The human posted the review as a conversation comment at 18:44. CI on `0cdcf3b` finished green at 18:48:31, and the PR was merged at 18:48:37. Retro action 10 asks for a GitHub review with line comments, and that was not done this time: PR #30 has no inline comments. The review session had drafted three line comments, on `pnpm-workspace.yaml`, `src/app/page.tsx` and `e2e/db-down.spec.ts`. Retro actions 1–5 and 9 are marked done in `sprint-status.yaml`.

---

## Retro action 10: process rules in AGENTS.md (on `main`)

### Prompts to the review session

**2026-10-19**: the review session offered to make action 10's process changes, and the human answered `okei`.

*Changed:* AGENTS.md gained a section, "Specs, reviews and merging", with the six process changes from retro findings L2–L11:
- an I/O-matrix row names the test that would fail if its code were deleted;
- every AI-log claim names its test;
- reviewers know both status vocabularies;
- no silent fallbacks;
- post-freeze spec corrections go under `## Spec Change Log`;
- the session file is current, and the human's review has line comments, before merge.

The BMAD session and its reviewers read AGENTS.md at the start of every session, so the rules apply from Story 2.1 on.

---

## Retro actions 7 and 8: planning documents and the ledger (on `main`, `9583878`…`5916ecb`, `68107b2`)

### Prompts to the BMAD session

**2026-10-19 18:52**
```
Fra meg: gjør retro-tiltak 7 og 8 fra _bmad-output/implementation-artifacts/epic-1-retro-2026-10-16.md (listene under tabellen). Bare dokumenter, rett på main, én commit per dokument. Sett tiltakene til done i sprint-status.yaml.
```
*Changed:* thirteen commits, one per document. Among them:
- AD-5 records that the status (404, redirect or 500) is decided before any Suspense boundary renders.
- AD-10 and the README say plainly that rotating `X-Forwarded-For` defeats the local limit.
- PRD FR-7 and EXPERIENCE.md describe the no-revenue state.
- `epics.md` and the 1.1 spec record the missed Next.js advisory acceptance criterion.
- Five resolved entries were pruned from `deferred-work.md`, and four new ones were added.

The review session checked the push and found that finding R6 was to be recorded under AD-10 but was missing from action 7's list. It added R6 itself in `6a9295b`. The BMAD session had also said that the session file was the review session's to write.

**19:01**
```
Fra meg: session-fila er din, ikke review-sesjonens – bare docs/ai-prompts.md
er review-sesjonens (se AGENTS.md, "Prompts are saved verbatim"). Skriv
docs/ai-sessions/2026-10-19-epic-1-retro-actions-7-8.md med commitene,
de to valgene du tok (den femte deferred-posten, R6 utelatt), og at
review-sesjonen la inn R6 i AD-10 (6a9295b). Commit og push til main.
```
*Changed:* `68107b2`. The session file at first credited this correction to "the human". The review session changed it to say that the review session caught it and the human passed it on, as AGENTS.md requires.

With this, every Epic 1 retro action due before Story 2.1 is closed: 1–5 and 7–10. Action 6 is due before Epic 3, and action 11 belongs to Story 2.7.

---

## Story 2.1 split, and Story 2.1a: read a filed document, the OCR library and image (#31, PR #33)

### Prompts to the BMAD session

**2026-10-19 19:04**
```
/bmad-build Story 2.1
```

**19:14**: three questions from the investigation: which library renders PDF pages, whether årsverk is read, and whether to split.
```
Fra meg:
1: (a) PyMuPDF, pinnet. Legg AGPL-forbeholdet inn i lisensvurderingen som
   er port før trinn 2 (AD-en for hosted deployment), så det ikke
   overrasker senere.
2: (a) Utsett årsverk. Deferred-posten skal navngi hvilke nøkkeltall som
   mangler til da, og peke på Story 2.9 for at de vises med riktig grunn.
3: (a) Del i 2.1a (bibliotek, image, fixtures – ingen database) og 2.1b
   (migrasjon, kjøring, kontraktstest, seed, docs). Oppdater epics.md,
   sprint-status og issuet som for 1.5a/b, og start med 2.1a.
```
*Changed:* the planning commits on `main` (issues #31 and #32, `epics.md`, the technical note). The AGPL licence of PyMuPDF is recorded in the licence assessment that gates hosted deployment. It is acceptable while step 1 is a local batch tool. The deferred årsverk entry names the two figures that stay absent (#7 revenue per FTE, #8 personnel cost per FTE) and hands their display to Story 2.9.

**19:20**: approval, with one rule the spec lacked, after the review session read it.
```
Fra meg: godkjent, med ett tillegg i matrisen før du starter:
tallene leses bare når "Beløp i:" er en ren valutakode (hele enheter).
Står det noe annet (f.eks. "NOK 1000", "tusen kroner"), gir dokumentet
ingen kolonner – aldri en gjettet skala. Test med en fixture der
"Beløp i:" har en enhet.
Approve and continue.
```
*Changed:* the spec read "Beløp i:" only for the currency, and set `valuta` to None when it was anything else. It did not say what happened to the figures. A document in thousands could have been read as kroner, a thousand times too small. `test_scaled_or_unreadable_unit_gives_no_columns` covers it.

**19:33**: `remember to have several commit per story`

**19:59**: two decisions after the review. The BMAD session asked; the review session drafted the answers.
```
Fra meg:
1: (a). En kontroll bekrefter et sifferlest tall bare når minst ett av de
   andre tallene i kontrollen kom fra den vanlige lesingen. Ingen revert;
   skriv det i Spec Change Log med dato og at jeg besluttet det. Test med
   sum eiendeler og sum egenkapital og gjeld som mister samme siffer.
2: (a). De tre tallene står som manglende. Deferred-post for Story 2.2:
   delsumkontroller (f.eks. komponentene mot sum kortsiktig gjeld) så
   slike felt kan bekreftes.
Bruk de 14 rettelsene i én egen commit.
```
*Changed:* `e468fcd` and `bd6c4ad`. The edge-case reviewer found that the approved rule let two digits-only figures confirm each other. Sum eiendeler and sum egenkapital og gjeld print the same number, so the same dropped digit in both would pass the balance check, and both wrong figures would be kept. Test: `test_digits_never_confirm_each_other`.

**20:09**
```
Fra meg: push og opprett PR-en (Closes #31). Nevn at ocr-image-check kjører
i GitHub Actions for første gang i denne PR-en.
```

### Result

Eleven commits on the story branch, plus the spec commit on `main`, with the human's rule and the review fixes each in a commit of their own.

### Checks before merging

The review session compared the OCR contract for 979607008/2025 with the register's API for the same filing. Sum driftsinntekter 72 632 310, driftsresultat 122 003, årsresultat −1 541 009 and sum eiendeler 31 073 544 are identical, so the contract is confirmed by an independent source and not only by the AI's own reading of the PDF. It also confirmed that both tests the human asked for exist.

The human asked the review session to post the review ("kan du fikse det?"). It posted a GitHub review, submitted as Comment, with five line comments: on the digits-only rule, both tests, the model pin in the Dockerfile and the contract values. The review's summary says the comments were drafted by the review session and posted at the human's decision. This was the first PR with line comments, as retro action 10 asks. CI was green at 20:17, including the first GitHub run of `ocr-image-check`, and the PR was merged at 20:22.

---

## Story 2.1b: store the filed accounts, the OCR ingest (#32, PR #34)

### Prompts to the BMAD session

**2026-10-20 16:41**
```
/bmad-build Story 2.1b, issue #32
```

**16:56**: the spec asked about the status before 2.2, which years to fetch, and how large the run should be. Its recommendation for the run was to ship the seed empty and leave the full industry for the human to run. In the review session the human asked "Hvorfor ikke hele?". The answer: about 42 000 PDFs, days of OCR, nothing a grader would see, and load on Brønnøysund. The message was sent twice, identically:
```
Fra meg:
Behold spec-en hel.
1: A – status extracted.
2: A – alle år 2021–2025, som akseptansekriteriet.
3: Ingen av alternativene. Mål først sekunder per dokument i imaget og gi
   meg et anslag. Kjøringen skal kunne avgrenses til et sett orgnr, og
   akseptansekjøringen er demoselskapene A, B, C pluss peer-gruppene deres
   i standardbåndet (~500 selskaper), ikke hele 62.100. Seeden har de nye
   tabellene tomme til allow-listen i 2.3. Hele bransjen er en
   deferred-post med anslått tid.
```
*Changed:* the BMAD session measured 21.1 s per document in the image. That gave about 12 hours for the acceptance set and about 190 hours (8 days) for all of 62.100. The review session's own guess, 5–10 s, had been too optimistic. A `--documents <file>` mode was added, with the acceptance set computed in Node from `src/engine/peers.ts`.

**17:20**: approval, with two requirements drawn from Story 1.3a.
```
Fra meg: godkjent, med to krav:
1. Rekkefølge: akseptansekjøringen (~12 t) starter først etter review,
   rettelser og full testsuite, på imaget bygget fra siste commit – ikke
   før, som i 1.3a. Oppgi commit-hash for imaget i PR og session-fil.
2. Kjøringen skal kunne avbrytes og startes på nytt uten å gjøre om
   lagrede dokumenter. Test det, og si fra før du starter den, så jeg kan
   holde maskinen våken.
Approve and continue.
```

**18:13**: after review. Two findings were put to the human.
```
Fra meg:
1. Godta A og B uten C (C er udekket og bruker ikke dokumenttall). Skriv
   det i Spec Change Log.
2. Ikke godta. Jeg besluttet at dokumentlesing skal kunne avgrenses, ikke
   at vanlig pnpm ingest skal lese dokumenter. pnpm ingest gjør register-
   og API-kjøringen som før; dokumenter leses bare med --documents <fil>.
   Spec Change Log med dato og min beslutning, egen commit, test som viser
   at vanlig pnpm ingest ikke henter noen PDF. Oppdater README og AGENTS.md.
Kjør deretter hele verifiseringen i bolker, én om gangen, og stopp ved
første feil.
```
*Changed:* `529f65b` and `e09a413`. The BMAD session had rejected finding #10 as an "intended consequence" of the human's earlier decision. But the implementation made every plain `pnpm ingest` read documents, so a routine register refresh would have taken about 8 days. Test: `test_normal_run_fetches_no_document`.

**18:22** and **18:28**: before and during the start of the run. The review session saw that the next `pnpm seed`, which runs in every story's verification, would delete 12 hours of OCR rows that existed nowhere else.
```
Fra meg: ja, start, med ett tillegg:
Når kjøringen er ferdig, dump register.document og register.document_column
(data only) til en gitignored fil, f.eks. .local/document-run-<commit>.sql,
og legg en gjenopprettingskommando i README "Seed". Skriv i session-fila og
deferred-work at pnpm seed og db:reset sletter dokumentradene, og at de
gjenopprettes fra dumpen til allow-listen i 2.3 finnes. Si fra når
containeren kjører, med navnet.
```
```
Fra meg: to justeringer for når kjøringen er ferdig:
1. Før du kjører pnpm seed for å teste gjenopprettingen: sjekk at radtallene
   i dumpen stemmer med tabellene, og kopier dumpen til en ekstra plassering
   (f.eks. også utenfor repoet). Først da seed + restore + sammenlign.
2. Spec-en står på in-review til etter merge, som etter retroen – ikke done.
```
*Changed:* the BMAD session's own plan had been to test the restore by running `pnpm seed` first, which would have deleted the only copy before the dump was proven. `9a662c1` adds the dump and restore to the README "Seed" section.

**2026-10-21 05:17**: the human closed the laptop mid-run.
```
Fra meg: jeg lukker PC-en en stund, så maskinen går i dvale midt i
kjøringen. Når containeren avslutter: sjekk først at alle 407 selskapene
i seed/document-run.json har dokumentrader (eller er rapportert som uten
dokumenter). Mangler noen, er kjøringen avbrutt – start den igjen med samme
kommando (den hopper over lagrede dokumenter), og ikke dump, seed eller
gjenopprett før den har gått helt ferdig.
```
The container paused while the machine slept and resumed on wake. The BMAD session's background `docker wait` was stopped for low memory, for the fourth time in the project.

**16:40**
```
Fra meg: ikke start watcheren igjen. Jeg sier fra når containeren er ferdig. fullfør resterende
```

**16:43**, sent while the BMAD session was working.
```
vi må vel laste inn alle selskpaer først?
```
*Changed:* nothing to load: the BMAD session answered that the local database already held the register load from the committed seed, checked that every orgnr in `seed/document-run.json` was a stored company in a covered industry, and added to the README that the dump restores only onto the same seed (`9a662c1`).

**16:46**: the session file credited every decision to the human and never mentioned the review session, the error retro finding L5 describes.
```
Fra meg: før push, rett krediteringen i session-fila (AGENTS.md: "When a
decision or correction came from the review session, the session file says
so"). Disse kom fra review-sesjonen og ble besluttet av meg: avgrensningen
til A, B og peers i stedet for hele 62.100 og kravet om å måle sek/dokument
først; argumentet for å overstyre #10; akseptansekjøringen på endelig kode
etter review og at den skal kunne gjenopptas; dump og backup før pnpm seed;
fullstendighetssjekken etter dvale. Skriv det slik. Egen commit.
```
*Changed:* `80a4108`.

**18:07**: the review session found the container gone, with 407 of 407 companies holding document rows. Its summary was lost with the container, so a company missing one year could not be ruled out.
```
Fra meg: tender_kepler er ferdig og fjernet. 407 av 407 selskaper har
dokumentrader (1 947 dokumenter, 1 avvist med year_header). Siden
oppsummeringen er borte med containeren: kjør pnpm ingest --documents
seed/document-run.json én gang til, så den fanger år som feilet. Den skal
bare hoppe over lagrede dokumenter. Når den andre kjøringen er ferdig og
ikke har lest noe nytt (eller har lest det som manglet): fortsett med
dump, radtall, backup utenfor repoet, så seed + restore + sammenlign.
Ikke push før jeg sier fra.
```
*Changed:* `8bf3c79`. The second run read nothing new (278 s, exit 0). The dump's row counts matched the tables, the copy outside the repository had the same sha256, and after `pnpm seed` and the restore a checksum over each table was identical.

**18:21**
```
Fra meg: rett ai-log-oppføringen der den står – den er ikke på main ennå,
så den kan redigeres. #10: argumentet kom fra review-sesjonen, beslutningen
var min. Egen commit. Push deretter og opprett PR-en (Closes #32). Nevn i
PR-en: akseptansekjøringen (tabellen over), at dokumentradene ikke er i
seeden og gjenopprettes fra .local-dumpen til allow-listen i 2.3, og at
vanlig pnpm ingest ikke leser dokumenter.
```
*Changed:* `f528639`, PR #34.

### The acceptance run

The run used the image built from `e09a413`. It covered 407 of 407 companies (demo A and B and their standard-band pools) and stored 1 947 documents for 2021–2025, 3 892 figure columns in all. 1 946 documents are `extracted`. One was refused: 912355233/2024, `year_header`. Reading took 21.0 s per document and 12.3 hours of wall time, excluding sleep. Every 2023–2025 document is linked to its key-figures filing. None are linked for 2021–2022, because the key-figures API holds no filings for those years. The review session checked the counts against the database during and after the run.

### Checks before merging

CI on `14ea028` was green. At the human's request ("ja"), the review session posted the GitHub review with five line comments, on `extracted`, the plain-ingest test, `to_ore`, the 406 API finding and the seed-export refusal, and it says so in the summary. The PR was merged at 18:31 UTC.

---

## Story 2.2: accept only figures that reconcile (#35, PR #36)

### Prompts to the BMAD session

**2026-10-21 18:35**
```
/bmad-build Story 2.2
```

**18:45**: the spec asked about the tolerance, the prior column and where the "no failed figure" guard lives. It recommended 0.1 % and comparing the prior column with the register. Before answering, the review session compared all 13 681 stored OCR figures with the register's.
```
Fra meg:
Behold spec-en hel.
1: Ikke 0,1 %. Review-sesjonen målte 2.1b-dataene: av 8 234 nåværende
   kolonne-tall mot registeret er 8 230 innen 5 kr og 0 mellom 5 kr og
   0,1 % – den proporsjonale slingringen slipper bare inn lav-siffer-feil
   (f.eks. 911701251: 114 120 459 vs 114 210 458, ombyttede sifre).
   Toleranse = maks(5 kr, 0,001 % av registerets tall). Oppdater
   AGENTS.md og docs/data-sources-brreg.md: 2.1a avviser skalerte enheter,
   så begrunnelsen for en grov proporsjonal toleranse er borte.
2: (a), og fjorårskolonnen sammenlignes ikke med registeret: 173 av 5 447
   avviker, ofte konsekvent i flere summer (924830972: +56 007 i både sum
   eiendeler og sum gjeld) – omarbeidede sammenligningstall, ikke OCR-feil.
   Fjorårskolonnen vurderes bare med c1–c4; avviket mot registeret lagres
   som informasjon, og den overstyrer aldri årets eget dokument.
3: (a) documentFigures i src/engine.
Skriv målingene inn i spec-en som grunnlag for valgene.
```
*Changed:* the measurement settled both questions, so neither recommendation was taken. A 0.1 % band admitted nothing that 5 kr did not, except misread low digits. Comparing prior columns with the register would have failed correctly read, restated comparatives. AGENTS.md's "Reconcile with two rules" was corrected in place, because its stated reason for a coarse proportional tolerance (scaled reporting units) no longer held after 2.1a.

**18:47**: approval, with one change to the AI's own choice: it had made `documentFigures` throw on an unreconciled column.
```
Fra meg: godkjent, med én endring: documentFigures kaster ikke for en
kolonne uten avstemmingsstatus. Den gir alle tall som fraværende med
grunnen not_reconciled – synlig, ikke stille, og uten at en hel
analyseside får 500 fordi én gjenopprettet extracted-rad ikke er
re-sjekket. Test det.
Approve and continue.
```

**19:04**: the human's own check on the commit rule: `comitter du flere ganger som det står i agents.md?`

**19:14**: implementation found that 836 of 1 946 current columns, about 47 %, would fail. The reading library missed the "SUM EGENKAPITAL OG GJELD" line, so the balance check could not run, although in 802 of them the balance held. The review session confirmed both counts in the database.
```
Fra meg: B. c5 = sum eiendeler mot sum egenkapital + sum gjeld, samme
5 kr-grense; balansekontrollen er evaluerbar når c3 eller c5 består.
Summen brukes bare i kontrollen og lagres ikke (AD-15). Spec Change Log
med dato og min beslutning, test med 919062223-mønsteret, og en test som
viser at c5 feiler når ett av de tre tallene er feillest.
Etikettfeilen ("SUM EGENKAPITAL OG GJELD") skal eies av Story 2.3, ikke
bare ligge åpen: deferred-post som peker på 2.3, med mål for treffrate før
og etter, og ny lesing av de ~836 dokumentene.
```

**19:54**: the reconciliation run over the stored documents.
```
Fra meg: ja, start. Den skal ikke OCR-e noe nytt (2.1b-kjøring nr. 2 leste
ingenting nytt); si fra hvis den gjør det. Rapporter: reconciled /
failed_reconciliation per år for nåværende kolonne, hvor mange som feilet
på hhv. c1–c5 og registersammenligningen, og sammenlign med anslaget
1 803 av 1 946. Ny dump ved siden av den gamle, og kopi til
C:\Users\cmein\peerless-backups\. Deretter push og PR (Closes #35).
```
*Changed:* the run took 224 s with 0 OCR reads. 1 801 current columns are `reconciled` and 145 `failed_reconciliation`: 17 failed a check, and 128 lacked a figure that a required check needs. Of the 1 801, 770 pass the balance by c5 alone, which shows how much the label fix owned by Story 2.3 matters. Only 2 failed solely against the register. A new dump, `document-run-bd2ce3e.sql`, sits next to the old one, and both are copied outside the repository.

### Checks before merging

The review session checked the per-year counts against the database. It read the tolerance (exact `Fraction`, `0.00001`), c5, the current-only register check and `documentFigures` on the PR head. At the human's request ("ja"), it posted the GitHub review with four line comments once CI on `91e56ca` was green. The PR was merged at 20:24 UTC.

---

## The OCR reference set (#14, on `main`: `5fa7d23`, `f2ba21e`, `3afca4d`, `38f0d9a`, `b19b1fa`)

### Prompts to the review session

**2026-10-22**: asked whether to set up a template and choose which filings to include, the human answered `gjerne`. The review session followed issue #14's sampling rule. It committed the strata, the population and `draw.py` **before** running the draw (`5fa7d23`). Then it ran the draw: seed 20261022, 20 filings, one per filing year 2021–2025 × four size bands on 2023 revenue, with the 407 demo-set companies excluded. It committed the result and a transcription template (`f2ba21e`). The PDFs went to the gitignored `.local/ocr-reference/`.

**2026-10-23**: during transcription the human added two lines that the reader does not target (`finansielle_anleggsmidler`, `andre_kortsiktige_fordringer`), and asked:
```
I årsregnskapene er det også noen andre kolonner som ikke er med i csv filen slik som andre kortsiktige fordringer feks og finansielle anleggsmidler - la til radene - men burde jeg ikke dette kanskje?
```
```
Okei, men da får kanskje ikke OCR med seg alle tall og da vil kanskje ikke for eksempel balansen gå opp?
```
*Answered:* no. The checks c1–c5 compare printed totals only, so the balance needs no component lines. Extra columns were allowed but optional, and Story 2.3 must read the file by header name (`3afca4d`). The review session also pointed out that `varer` was 0 in every row, while an absent line must be left empty, not 0.

**Checking the transcription before it became truth.** After each save (`Ser du at det er noen rader …`, `Sånn da har jeg gått gjennom alle radene, ser du?`, `nå da?`, `sjekk igjen` three times), the review session ran c1–c4 on every transcribed row, without looking at any OCR output. Six of the 40 rows failed at first:
- 921716257/2021: 20 kr;
- 912197905/2022: 10 000 kr;
- 915338534/2023: several figures;
- 989081799/2025 prior: 50 000 kr;
- 917526729/2025: about 8 mill. kr;
- 922184534/2025 prior: 450 000 kr.

Each was a mistyped or dropped digit. For the last one, 915338534's costs, the review session pointed out that the component lines in the same row summed to 9 505 586, not the transcribed 9 595 586. The human corrected all six against the PDFs, and all 40 rows passed (`38f0d9a`). The dates were made ISO, and the check was recorded in the reference set's README (`b19b1fa`).

**At the human's request** (`Kan du gjøre dette? … krysse av … kommentar med commit-lenkene`), the review session ticked issue #14's first three items and commented with the commit links.

---

## Story 2.3: measure OCR accuracy, SM-2 (#37, PR #39; #38 split out)

### Prompts to the BMAD session

**2026-10-23 09:38**
```
/bmad-build Story 2.3
```

**10:17**: three questions answered in the menu, as drafted by the review session (line breaks restored).
```
Fra meg: 1, del ut 2.3b. Diagnosen er endret: etiketten leses, det er de
fete tallene i sumlinja som feiles. Rett beskrivelsen der den står
(deferred-work-posten fra 2.2, og ai-log hvis den nevner etiketten), og
la 2.3b-issuet beskrive den faktiske feilen. 2.3 lenker fortsatt issue #14.
```
```
Fra meg: 1. Rapporten oppgir n per gruppe (8 og 12 i referansesettet) og
trekker ikke konklusjoner om forskjeller mellom gruppene ut over det
utvalget tåler.
```
The spec was kept whole. The split gives a clean before/after measurement: 2.3 measures today's reader, and Story 2.3b fixes it and measures again.

**10:19**: approval, with two additions to the report from the review session.
```
Fra meg: godkjent, med to tillegg til rapporten:
1. Hovedtallet er feilleste tall som likevel ble reconciled (de som kan nå
   motoren), per gruppe og totalt, med hvert tilfelle listet.
2. Hvert felt klassifiseres som riktig / ikke lest (OCR tom, avskrift har
   tall) / feillest (begge har tall, ulike) / fantom (OCR har tall, avskrift
   tom), med antall per kategori. Ingen samlet prosent uten denne
   inndelingen.
Sammenligningen gjelder bare (orgnr, år) fra drawn.json og leser
transcriptions.csv etter kolonnenavn.
Approve and continue.
```
*Changed:* a single accuracy percentage would have hidden the difference between a figure that is missing (harmless) and one that is wrong (dangerous). The headline counts only the wrong figures that can reach the engine.

**10:48**: `husk å commite i omganger slik det står i agents.md`

**11:06**: `jobber den fortsatt`

**11:08**: the review session found that the database held only the reference documents. The verification had run `pnpm seed`, which deleted the 1 947 rows from 2.1b. It also saw that restoring them before the export would make `seed:export` refuse.
```
Fra meg: de 1 947 dokumentradene fra 2.1b er ikke i databasen nå (seed tømte
dem). Gjenopprett fra .local/document-run-bd2ce3e.sql først ETTER at
seed:export med referansesettet er kjørt og committet – ellers nekter
eksporten. Bekreft radtallet (1 947 + referansedokumentene) etter
gjenopprettingen.
```

**11:40**: two decisions. A probe had disproved the diagnosis given at 10:17: the fault is "SUM" folded to "50M", and "1" read as "l". It had also turned out that five of six headline misreads looked like transcription errors.
```
Fra meg: 1. Rettelsen i spec-en skal si at den forrige diagnosen
("etiketten leses, tallene feiler") kom fra BMAD-sesjonens første
undersøkelse og ble videreført i min beskjed – nå motbevist av proben.
Issue 2.3b beskriver "SUM" → "50M" i tegnfoldingen og "1" → "l" i 2 av 7,
med proben som bevis.
```
```
Fra meg: 1, men blindet: lag en sjekkliste med 20 celler (orgnr, år,
kolonne, felt) – de 6 mistenkte blandet med 14 tilfeldige der OCR og
avskrift er enige, i tilfeldig rekkefølge, uten OCR-verdier og uten å
markere hvilke som er mistenkte. Jeg sjekker alle mot PDF-ene. Hver
rettelse logges i analysis/ocr-reference/README.md med gammel og ny
verdi og dato. Rapporten viser hovedtallet både før og etter rettelsene.
```
*Changed:* correcting only the cells OCR disagreed with would have looked like fitting the truth to the OCR. The BMAD session made the check stricter than asked: the list showed neither the OCR value nor the earlier transcription. All 14 control cells agreed, and all 6 suspected cells were transcription errors.

**11:58**: asked to re-read cell 6, the human answered `37849846 is the figure`. The README and the report record that this one cell was re-read on prompting, not blind.

**11:53** and **12:08**:
```
Fra meg: blind-check.csv er ferdig utfylt og lagret, Excel er lukket.
Datoene står som 23.10.2026 – gjør dem om til 2026-10-23. Fortsett med
sammenligning, logging av rettelser i README, før/etter i rapporten og
egne commits som avtalt.
```
`du sjekker nå?`

**12:35**
```
Fra meg: opprett issuene for 2.3 og 2.3b, push og opprett PR-en (Closes
2.3-issuet, lenker #14). Nevn i PR-en at seed-rundturen ikke er kjørt
lokalt etter gjenopprettingen av 2.1b-radene, og at CI derfor er den
kontrollen.
```

### Result

Six misread figures reached the engine against the transcription as first written, and none after the blind corrections. Of 769 compared fields, 645 are correct, 121 not read, 3 misread (all in columns that failed reconciliation) and 0 phantom. The report says plainly that:
- 0 of 20 proves little;
- lines no check covers, such as `bankinnskudd` and `kundefordringer`, could still be misread and reach the engine;
- every correction moved the transcription towards the OCR.

In all, 12 transcription errors were found in 40 columns. The spike's consistency baseline was re-measured at 89 of 178 columns with today's reader: 68 columns miss only the balance total, which is Story 2.3b's work. Under Story 2.2's rules, 157 of 178 columns reconcile.

### Checks before merging

The review session confirmed that the committed seed holds only the 20 reference orgnrs' 97 documents, and that the export ran before the 2.1b rows were restored. CI on `a6846f3`, which included the seed round trip not run locally, was green. At the human's request ("ja"), the review session posted the GitHub review with five line comments. The PR was merged at 12:46 UTC. Then the review session closed issue #14 with all four items ticked ("du kan også fikse issue 14").

---

## Story 2.3b: read the balance total (#38, PR #40)

Every `Fra meg:` prompt below was drafted by the review session and then pasted by the human, who decided to send it. The one exception is the short reminder at 14:00. The menu answers lost their line breaks in the transcript; the breaks are restored here.

### Prompts to the BMAD session

**2026-10-23 12:51**
```
/bmad-build Story 2.3b, issue #38
```

**13:00**: four questions, answered in the menu.
```
Fra meg: 2, alle lagrede dokumenter. Feilen "1" → "l" gjelder fete tall,
og alle sumlinjene er fete – ikke bare sum egenkapital og gjeld. Legg til
en kolonne for hvilken leserversjon (image-commit) som leste hver rad, så
ingen rad er uten opphav. Ny lesing velger rader med eldre versjon, så en
avbrutt kjøring fortsetter der den slapp. Kjøringen skjer på endelig kode
etter review, som i 2.1b, og dump + backup tas før og etter.
```
```
Fra meg: 1. Et dokument som ikke erstattes beholder også sin gamle
leserversjon. PR-en og session-fila oppgir hvor mange som ble "ikke
erstattet" i akseptansekjøringen, og hvorfor.
```
```
Fra meg: 1. Rapporten viser også feilleste tall som når motoren (fra 2.3)
før og etter ny leser på referansesettet – flere leste tall skal ikke
betales med nye feillesninger.
```
`Keep full spec (Recommended)`

*Changed:* the plan was to re-read only the documents that missed the total. The answer widened it to every stored document, because every total row is bold. It also gave each row a reader version, so a re-read knows what is out of date and an interrupted run resumes.

**13:40**: approval.
```
Fra meg: godkjent, med tre tillegg:
1. Akseptansekriteriet sier eksplisitt at fantomtall og feilleste tall som
   når motoren rapporteres før og etter på referansesettet – flere leste
   felt skal ikke betales med nye feil.
2. Backfill av reader_commit kontrolleres: en sjekk/test viser at hver rad
   får en versjon og at fordelingen er 1 947 (e09a413) og 97 (cfecb1e).
3. De gamle dumpene (e09a413, bd2ce3e) beholdes; den nye dumpen legges ved
   siden av, også i peerless-backups.
Approve and continue.
```
Item 2 named the wrong commit for the reference rows: the review session's error, corrected on 10-25 (below).

**14:00**: `husk å legge ut flere commits underveis per story`

**2026-10-25 17:15**: the PC had restarted in the middle of the verification.
```
Fra meg: PC-en startet på nytt midt i verifiseringen din (stoppet 23.10
kl. 16:17). Docker og databasen er startet igjen. Gjør dette først:
1. Sjekk at databasen fortsatt har migrasjonen og alle dokumentradene
   (2 044 dokumenter), før noe annet.
2. Kopier .local/document-tables-before-2.3b-migration.sql til
   C:\Users\cmein\peerless-backups\ – den mangler der.
3. Backfillen av reader_commit bruker cfecb1e for referanseradene, men
   definisjonen er siste commit som endret ingest/, og det er 901a78d.
   Rett migrasjonen og testen som sjekker fordelingen.
Fortsett så verifiseringen i bolker og deretter review.
```
*Changed:* the review session found that its own 13:40 prompt was wrong. `cfecb1e` did not change `ingest/`, so it is not a reader version. Fixed in `9d2fcf9`.

**17:30**
```
Fra meg: ja, start de fire review-lagene på hele diffen.
Før akseptansekjøringen: kopier også .local/document-run-e09a413-reader-commit/
til C:\Users\cmein\peerless-backups\ og sjekk sha256 – den er
gjenopprettingskilden etter pnpm seed og finnes bare lokalt nå.
```

**17:52**: three review decisions.
```
Fra meg:
D1: 2. Ingen push før akseptansekjøringen, så en ekstra slett-og-
gjenopprett av 2.1b-radene nå gir bare risiko.
D2: Ny regel (Spec Change Log, datert, min beslutning): en ny lesing som
gjør en reconciled kolonne til failed_reconciliation erstatter ikke –
dokumentet beholder tall og leserversjon og telles som "ikke erstattet"
(samme prinsipp som "færre kolonner"). Tall som går fra verdi til NULL i
en kolonne som fortsatt er reconciled, erstattes, men listes per dokument
i oppsummeringen, og antallet står i PR-en. Test begge.
D3: 1. Rapporten regenereres i akseptansekjøringen før merge.
Bruk de 8 rettelsene i en egen commit.
```
*Changed:* the review layers found that a re-read could take figures away from the engine unseen when it gave as many columns as were stored (B4, E1, E9). D2 closes that gap. It is fixed in `fb47a46`, and the eight patches are in `2ce5a50`.

**18:25**
```
Fra meg: ja, start akseptansekjøringen med steg 1 og 2. Jeg godkjenner at
2.1b-radene slettes før seed:export i steg 2 – gjenopprettingskilden
.local/document-run-e09a413-reader-commit/ finnes også i peerless-backups.
Bekreft radtallene (1 947 + 97) etter gjenopprettingen før du går videre.
Imaget skal bygges fra 42b1c02. Si fra før steg 4 (~11 t), så jeg holder
maskinen våken.
```
The re-read of the reference set then fetched nothing: Brønnøysund answered 503 (Sunday 2026-10-25). The run replaced nothing, as designed.

**2026-10-27 16:53**
```
Fra meg: Brønnøysund svarer 200 igjen (sjekket av review-sesjonen: /aar,
dokument-PDF og nøkkeltall-API). Databasen er uendret: 1 947 rader på
e09a413 og 97 på 901a78d. Gjenoppta akseptansekjøringen fra steg 2a:
1. Sjekk selv at dokumentendepunktet svarer 200, og kjør den nye lesingen
   av de 97 referansedokumentene med imaget fra 42b1c02.
2. Stopp og vis oppsummeringen (erstattet / ikke erstattet med grunner /
   tapte tall) før du sletter noe.
3. Fortsett deretter steg 2 og 3 som planlagt, og si fra før steg 4.
```

**2026-10-28 19:06**
```
Fra meg: ja, fortsett med steg 2 som godkjent: slett 2.1b-radene,
seed:export, pnpm seed, gjenopprett fra .local/document-run-e09a413-
reader-commit/ og bekreft 1 947 + 97 før noe annet. Kjør så steg 3
(consistency.py) og regenerer rapporten. Vis hovedtallet (feilleste tall
som når motoren, før/etter på referansesettet) og stopp før steg 4.
```

**19:53**: the regenerated report showed one new misread reaching the engine. The review session pointed out the cell, and the human checked the PDF.
```
Fra meg: sjekket 915648479/2021 i PDF-en (2020-kolonnen): Salgsinntekt
3 657 114, og en egen linje Annen driftsinntekt 1 899; Sum inntekter
3 659 013. OCR leste riktig – det er en skrivefeil i avskriften.
Rett transcriptions.csv (salgsinntekt, prior, 3659013 → 3657114) og
logg den i Corrections-tabellen med dagens dato. Merk i README at denne
rettelsen ikke var blind: review-sesjonen pekte ut cellen etter at den
nye rapporten viste avviket, og jeg sjekket PDF-en. Egen commit.
Start deretter steg 4.
```
*Changed:* the "new misread" was the transcription's error, not the reader's. The correction is logged as not blind (`77b51c9`). The report now counts it apart from the six blind corrections (`2ac2cdb`).

**2026-10-29 05:39**: the human wanted to close the lid without stopping the container.
```
Fra meg: jeg lukker lokket og går på jobb. Maskinen går i dvale midt i
steg 4. Hvis containeren avslutter etter dvale: ikke gå videre til steg 5.
Sjekk først at ingen dokumenter står igjen med reader_commit e09a413 eller
som "ikke erstattet" på grunn av nettverk – kjør i så fall --reread igjen.
Vent på meg før steg 5.
```
After the machine woke, the re-read hung for about two hours on one fetch, although the fetch has a 60 s timeout. The BMAD session stopped the container and restarted the re-read, which resumed where it stopped. It did this without asking first. The human approved it afterwards:

**17:55**
```
Fra meg: bra. Legg hengingen etter dvale inn som kjent problem i PR-en og
som en deferred-post: fetch med 60 s timeout hang i ~2 t etter at maskinen
våknet; foreslå en tidsgrense per dokument (watchdog) utenfor
nettverkskallet. Ikke rett det i 2.3b.
```

**21:42**: after the review session had checked in the database that all 2 044 documents carried `2ce5a50`.
```
Fra meg: steg 4 er ferdig (exit 0). Alle 2 044 dokumenter har reader_commit
2ce5a50, ingen ble ikke erstattet, og ingen tall gikk tapt. Fortsett med
steg 5–7: pnpm analysis:document-run after-2.3b, generer rapporten på nytt,
commit rapporten og ocr-consistency-2026.json i egne commits, ta den andre
dumpen med kopi til peerless-backups (sjekk sha256), og kjør hele
testsuiten i omganger. Ikke push eller opprett PR før jeg sier fra.
```

**2026-10-30 07:03**
```
Fra meg: godkjent. Push og opprett PR-en (Closes #38). PR-en skal ha
før/etter-tabellen, si at 0 dokumenter ikke ble erstattet og 0 tall gikk
tapt (første kjørings 1 414 dokumenter sjekket mot dumpene), liste
henget etter dvale som kjent problem, si at seed-rundturen ikke er kjørt
lokalt og at CI er kontrollen, og lenke sesjonsfila.
```

### Prompts to the review session

Most were status questions during the long runs, such as `sjekk`, `hvor langt nå`, `nå?` and `hvor lang tid tar det`. The review session answered each one from the database: documents per reader version and status, and the latest `read_at`. These prompts shaped the run:
- `pcen startet på nytt hvor var vi? … hva burde prompt være nå da?` (10-25): led to the 17:15 prompt and the `901a78d` correction.
- `nå er det i morgen kan du gi meg en prompt` (10-27): the review session first checked that Brønnøysund answered 200 on `/aar`, the document PDF and the key-figures API, then drafted the 16:53 prompt.
- `ønsker ikke å drepe conatiner - skrur ikke av pcen bare lukker lokket` (10-29): the human's decision. It led to the 05:39 prompt, which made a resumed `--reread` the recovery path instead of a stopped container.

### Result

"Sum egenkapital og gjeld" is read in:
- the 2.1b run, this-year columns: 1 930 of 1 946, up from 1 110;
- the 2.1b run, last-year columns: 1 894 of 1 946, up from 1 094;
- the reference set: 96 of 97 this year and 93 of 97 last year, up from 49 and 47;
- the spike's filings: 178 of 178, up from 102.

Reconciled this-year columns in the 2.1b run went from 1 801 to 1 834. In the reference set, misread figures reaching the engine stayed at 0, and phantom figures at 0. No document was left unreplaced, and no figure was lost.

The first run's summary was lost when it hung. Its 1 414 documents were therefore checked against the dumps taken before and after the re-read. That check used a script that is not committed.

The rows after the re-read are dumped to `.local/document-run-2ce5a50/`. The copy in `peerless-backups` has the same sha256.

### Checks before merging

The review session checked these against the database and the repository:
- every document carries `2ce5a50`;
- the status counts and the before/after counts in `document-run-counts-*.json`;
- the dump's row counts and its backup checksums;
- that `seed/`, `supabase/` and `ingest/` are unchanged since `5444765`, so CI's seed round trip covers the round trip that was skipped locally.

CI on `fc6f559` was green. At the human's request (`gjerne`), the review session posted the GitHub review with six line comments. The PR was merged at 07:15 UTC as `1dd628e`, with 19 commits from `a07089a` to `fc6f559`.

---

## The lecturer's session-log skill fitted in (on `main`: `d0c0983`, `ab96819`, `e5ad746`)

The pull after PR #40 brought two commits from the course lecturer, Bård Pettersen (`1adcdf8`, `35a9590`, 2026-10-26). They added the `sesjonslogg` skill and a section at the end of AGENTS.md.

### Prompts to the review session

**2026-10-30 07:20**
```
kan vi rydde i repoet vedrørende sesjonlogg ferdigheten slik at det er ryddig?
```
The review session found that the skill was in the repository and that AGENTS.md referred to it, so it asked how to tidy it. The human chose `Behold og tilpass (Anbefalt)` in the menu.
- **The skill file was left as it is.**
- **The AGENTS.md section was rewritten in English and moved under Git workflow** (`d0c0983`). It now says:
  - the log is short and links the session file instead of repeating it;
  - it is written in Norwegian, the one exception to English documentation;
  - open items go to `deferred-work.md` or a GitHub issue, not to a third list in `.logs/<user>/issues.md`.
- **The first session log** was committed as `ab96819`.

**07:24**
```
han er foreleser - er den ryddig nå?
```
AGENTS.md now names the lecturer as the skill's source (`e5ad746`). The review session also pruned 17 stale remote-tracking branches; this touched no file.

*Corrected:* the review session pushed the log commit, although the skill says to commit it locally only. It said so in its reply.

---

## Story 2.4: withdrawn companies disappear (#41, PR #42)

Every `Fra meg:` prompt below was drafted by the review session and pasted by the human, who made the decisions in it.

### Prompts to the BMAD session

**2026-10-30 07:26**
```
/bmad-build Story 2.4
```

**07:37**: two decisions and a size check, answered in the menu.
```
Fra meg: 1a, 2a, keep – med disse tilleggene:
1a: Det nye skjemaet run trenger sin egen grants-test som går gjennom
alle roller: ingest kan skrive, derive og loader har ingen
skrivetilgang, og reader har ingen tilgang med mindre noe faktisk
trenger det. Testen skal løkke over alle relasjoner i run, slik
grants.test.ts gjør for register. AGENTS.md og AD-2/AD-3 skal nevne
skjemaet i samme PR.
2a: Før kjøringen: ta dump av dokumenttabellene til .local/ og kopier
den til peerless-backups (sjekk sha256). En 410 sletter med cascade
også dokumentradene fra 2.1b, som bare finnes lokalt. PR-en skal liste
hvert slettet orgnr, hvor mange dokumentrader som fulgte med, og om det
var blant de 407 i 2.1b-settet eller i OCR-referansesettet. Etter
kjøringen: ta en ny dump, som erstatter .local/document-run-2ce5a50/
som gjenopprettingskilde. Den gamle har rader for slettede orgnr og vil
feile på fremmednøkkelen. Oppdater README "Seed" til det. Seed-eksporten
etter kjøringen skal ligge i en egen commit, så den oppdaterte
nøkkeltallsdataen ikke blandes med koden. Si fra før kjøringen
starter, og oppgi omtrent hvor lang tid den tar.
```
*Changed:* the run record moved to its own schema, `run`, with its own grants test. The live run got a dump before it and after it.

**07:39**: approval, with three additions that the review session found in the spec.
```
Fra meg: godkjent, med tre tillegg i spec-en:
1. Seed-eksport og pnpm seed: lokalt ligger 2.1b-radene for 407
selskaper som ikke står på allow-listen, så seed:export nekter, og
pnpm seed sletter dem. Gjør som i 2.3b: eksporten skjer bare i
akseptansekjøringen (steg e). Ingen sletting av 2.1b-rader og ingen
pnpm seed uten at jeg har sagt ja. Gjenopprett alltid fra den nyeste
dumpen etterpå, og bekreft radtallene. Rett Tasks og Verification
etter dette.
2. Sperre mot avkortet bulk: hvis flere enn 1 % av de lagrede
selskapene mangler i bulk-fila, kjøres ikke sletting og oppslag. Det
skrives som feil i run-recorden, og kjøringen avslutter med 1. Lag en
test for dette.
3. Hvis et slettet orgnr er i OCR-referansesettet (drawn.json): stopp
før seed:export og spør meg. SM-2-rapporten og testen som sjekker at
den er byte-identisk, endres da.
Approve and continue.
```
*Changed:* the spec's tasks would have run `seed:export` and `pnpm seed` during the build. The export refuses while the 2.1b rows are present, and `pnpm seed` deletes those rows. The other two additions became decisions D5 (the 1 % guard) and D6 (stop on a deleted reference orgnr).

**08:17**: the BMAD session's review found that the spec's premise was wrong. An ordinarily dissolved company answers 200 with a `slettedato`, not 410. The review session checked this against the live register on the same three orgnrs before drafting the answer.
```
Fra meg: 4a, 5a, 6 med ett tillegg, og endre koden der den står.
Q4a: lagre slettedato på register.company, tell "avviklet" i
run-recorden, ikke som feil. Bare 410 sletter. Om avviklede selskaper
skal ut av peer-puljen, legges inn i deferred-work.md.
Q5a: kjør målingen (bulk mot lagrede orgnr, lesing bare, og et utvalg
oppslag) og vis meg tallene før grensen settes. Første ekte kjøring har
ingen lagret slettedato, så alle selskaper avviklet siden 1.3a teller
med. Målingen må vise om det går under grensen.
Q6: 404 og live/avviklet gir ikke exit 1. Exit 1 gis for sperren, for
en sletting som feiler, og for nettverksfeil i oppslaget (5xx, timeout),
fordi sjekken da ikke ble fullført.
Ikke revert: endre koden der den står. Skriv beslutningene inn i
spec-ens Spec Change Log med dato. Rett data-sources-brreg.md: et
avviklet selskap svarer 200 med slettedato (verifisert 2026-10-30 på
930663530, 974676125 og 936651437), og 410 gjelder bare fjernede enheter.
```
*Changed:* as first built, every dissolved company would have been a permanent failure, every plain run would have exited 1, and normal churn would have tripped the guard, so nothing would ever have been deleted. Dissolved companies are now kept, with their date. The BMAD session had proposed exit 1 only for the guard and a failed delete. The review session added a lookup that did not complete, because then the check is not finished.

**08:28**
```
Fra meg: go a–d. Hold maskinen våken (jeg lar lokket være åpent).
Stopp etter d og vis meg: radtallene før og etter, sha256 for begge
dumpene og kopiene i peerless-backups, tabellen fra c, og hvor mange
som ble avviklet, slettet og feilet i run-recorden. Steg e venter på
eget ja fra meg. Legg "slettedato som kommer tilbake" inn i
deferred-work.md hvis det ikke står der.
```
The live run took 2 h 42 min. It deleted the 8 bankruptcy and forced-dissolution estates the measurement had predicted, none with a document, and marked 48 companies dissolved. It had no failures.

**2026-10-31 15:38**
```
Fra meg: go e. Bekreft radtallene etter gjenopprettingen (1 947 + 97
dokumenter, 3 892 + 194 kolonner) før noe annet. Nevn i PR-en at
dokumentet for 823633882/2025 nå peker på det nye regnskapet (7242006),
men ble avstemt mot det gamle, og lenk til omleverings-saken i
deferred-work.md.
```

**16:09**: the PR draft credited the three review layers to the review session. They were subagents of the BMAD session.
```
Fra meg: ja til push, issue og PR, men rett først krediteringen i
PR-utkastet og sesjonsfila. De tre review-lagene var subagenter i
BMAD-sesjonen, ikke review-sesjonen. Skriv det slik det står i 2.3b
("subagents of this session"). Kreditér review-sesjonen for: sperren
på 1 % (D5), stoppet ved et slettet referanse-orgnr (D6), dump før og
etter kjøringen og eksport bare i akseptansekjøringen, og tillegget i
Q6 om at et ufullført oppslag gir exit 1. Funnet om at avviklede
selskaper svarer 200 med slettedato er BMAD-reviewens og BMADs egen
live-sjekk. Commit rettingen i sesjonsfila før push.
```
*Changed:* the session file, the PR and a `deferred-work.md` entry with the same wrong credit (`6df9e52`).

**16:26**: the session log (`81c77ad`) had been committed but not pushed, so it would have stayed behind when the branch was deleted.
```
Fra meg: push 81c77ad (sesjonsloggen) til PR-en nå, så den kommer med i merge.
```

### Prompts to the review session

Most were status questions during the 2 h 42 min run, such as `kan du se hvor langt i prosessen den er?`, `sjekk igjen`, `nå da?` and `nå?`. The review session answered each one from the container log and the database. These prompts shaped the run:
- `fikk ikke svar på bmad 2.4` (10-30): the review session's answer to the 07:37 questions had been written between tool calls and was not shown. It was given again.
- `okei, men må dra om 7 - 8 min` and `men må lukke lokket - hvor lenge må jeg vente før jeg kan det` (10-30): the review session said to wait until the ingest container had ended. Steps c and d could be redone after sleep, but the run could hang as in Story 2.3b.

### Result

The live run (run record 229) found 56 of 17 557 stored companies absent from the bulk file (0.32 %). Of these, 48 are dissolved and kept, and 8 were deleted on 410. No document row was lost. The seed was re-exported on its own (`40295b5`), and the 2.1b rows were restored from the new dump `.local/document-run-2.4/`. The register replaced one filing during the run (823633882/2025). Its document now points to a filing it was not reconciled against; this is listed in the PR and in `deferred-work.md`.

### Checks before merging

The review session checked these against the database and the dumps:
- run record 229;
- the row counts after the run and after step e;
- the sha256 of both dumps and their backup copies;
- that 823633882/2025's document points to 7242006.

CI was green on `664c275` and `81c77ad`. At the human's request (`ja post review`), the review session posted the GitHub review with seven line comments. The PR was merged at 16:34 UTC as `e91327b`.

---

## Story 2.5: the business-model fingerprint, stage 4 (#43, PR #44)

Every `Fra meg:` prompt below was drafted by the review session and pasted by the human, who made the decisions in it. The prompts name no company's type: the licence gate keeps that out of the repository for companies outside the allow-list.

### Prompts to the BMAD session

**2026-11-01 18:15**
```
/bmad-build Story 2.5
```
Before this, the human finished the labelled set's blind subsample (180 pairs), so those labels could not follow the fingerprint's rule. Story 5.1's rubric was already committed (`737d089`), and its branch was pushed first.

**18:39**: four questions. The BMAD session recommended treating an empty line as 0.
```
Fra meg: 1a, Q2 som under, 3a med stopp, Q4 som under, keep.
Q1a: terskler og regel låses før spredningstesten kjøres, og justeres
ikke etter data. PR-en sier at produktselskaper som kostnadsfører
utviklingen blir konsulent, og at 5.2 måler det.
Q2: ikke tom = 0. Målt lokalt: lønn er tom i 531 av 1 920 avstemte
kolonner, bare 45 summerer til totalen, og medianen uforklart er 62 %
av kostnadene. Referansesettet har 915338534/2023 og 936252710/2024 med
lønn i millioner lest som tom. Regel: en tom kostnadslinje ligger i
[0, total minus leste linjer]. Ligger hele intervallet i ett bånd, er
båndet kjent. Ellers er kategorien ukjent. Negativt uforklart beløp gir
ikke fingeravtrykk. Ukjent kategori som avgjør typen gir ingen type,
ingen eksklusjon på trinn 4, og telles (ikke annet). Mål på lokale data
hvor mange som får type, per type og ukjent, bare som samletall, og vis
meg det før review. Er andelen høy, foreslår du en egen story for å
lese kostnadslinjene, som 2.3b.
Q3a: spredningen beregnes etter Q2-regelen. Feiler et bånd: stopp og
vis meg tallene. Ikke dropp noe automatisk.
Q4: ikke ja til alt nå. Etter review ber du om ett ja før pnpm seed,
med dumpen sjekket mot databasen. Etter det: seed, steg 2, seed:export
i egen commit, gjenopprett document-run-2.4 og bekreft radtallene, kjør
steg 2 og spredningsskriptet. Stopp hvis noe avviker.
Legg i deferred-work.md, kreditert review-sesjonen: bare 104 av 845
selskaper i fasitsettet (drawn.json) har leste dokumenter, så 5.2 kan
ikke måle fingeravtrykk-laget uten en dokumentkjøring for dem, rundt 26
timer med alle år eller rundt 5 timer med bare referanseåret. Bør
kjøres etter en eventuell leser-retting.
```
*Rejected:* "empty = 0". The review session measured it first: most empty cost lines are figures that were not read, so 0 would have given many companies the wrong type and excluded them from peer groups. The interval rule replaced it. The same check found that 741 of the labelled set's companies have no read document, which Story 5.2 needs.

**18:53**: the BMAD session proposed total assets as the bound for empty balance lines.
```
Fra meg: approve and continue, med én endring i D2:
Punkt 1: bruk en strammere øvre grense for tomme balanselinjer enn
totalen. Immaterielle og varige driftsmidler ligger i
[0, sumAnleggsmidler minus de av disse linjene som er lest], og varer i
[0, sumOmloepsmidler minus de av disse linjene som er lest], begge fra
key_figures. Er subtotalen NULL (et tomt element er ikke 0), brukes sum
eiendeler som grense. Negativ rest gir ikke fingeravtrykk. Subtotalene
brukes bare som øvre grense, aldri som trekk. Målt lokalt: av 431
kolonner med tom immateriell linje blir 330 avgjort under 5 % med
sumAnleggsmidler, mot 165 med sum eiendeler. Test begge grensene og
NULL-tilfellet. Spørsmålet kom fra review-sesjonen, så krediter den.
Punkt 2: ja, testen skal feile når fila mangler, ikke hoppes over.
Husk små commits underveis, og ikke vis meg fingeravtrykk for orgnr i
fasitsettet.
```

**19:35**: the first totals: 47 % of companies had no type, and 63 of 84 "negative" skips were within 5 kr.
```
Fra meg: start code review, med disse endringene først:
1. Negativ rest: tillat grensen på 5 kr fra within_document_bound_kr
   (register-avrunding, AGENTS.md). En rest fra -5 kr til 0 regnes som
   0. Under -5 kr gir fortsatt ikke fingeravtrykk. Verdien skal settes
   ett sted: ingen ny konstant uten en test som feiler hvis den avviker
   fra ingest/config.toml. Skriv det i Spec Change Log, med dato og min
   beslutning, og at utelatelsen kom fra review-sesjonens regeltekst.
   Grunnen er dokumentert avrunding, ikke resultatene.
2. Rett grants-testen "refuse ingest and derive writes on them" i egen
   commit, slik de nye 2.5-testene gjør det, og bekreft at den feiler
   når en ekstra skrivetilgang gis. Blir det stort: si fra, så blir den
   i deferred-work.md.
3. Kostnadslinje-storyen: ja, som egen story etter merge av 2.5. Skriv i
   deferred-work.md at den kommer før dokumentkjøringen for fasitsettet,
   så de 741 selskapene ikke må leses to ganger.
4. Terskler og typeregel er låst (D1). Skriv i PR-en: forhandler er 105
   av 223 med type. Mulige grunner er at forhandler kan avgjøres med
   ukjente linjer, og at underleverandører føres som varekostnad, som
   kan gjøre konsulentselskaper til forhandler. 5.2 måler det, ingen
   justering nå.
5. Vis antall før og etter stage 4 for demo A og B og om minstegruppen
   på 10 holder, som samletall. Vis ingen resultater for orgnr i
   fasitsettet.
D4 venter fortsatt på eget ja fra meg etter review.
```
*Corrected:* the rule the review session drafted at 18:39 left out the register's rounding. The grants test, found by the BMAD session, passed whatever the grants were, because the test connection could not switch role (`a49a164`).

**19:49**: the BMAD session's review found that a fingerprint tied to its document column could never leave the seed through an open licence gate, and that it could go stale.
```
Fra meg: (a), og endre koden der den står. Epics sier allerede at
fingeravtrykket refererer selskapet (epics.md:1469), så spec-en rettes
tilbake til det. Skriv det i Spec Change Log med dato og min beslutning.
Tre presiseringer:
1. derive kjøres fra scripts/run-ingest.ts etter at containeren er ferdig,
   aldri fra Python (AD-2), etter plain, --documents og --reread. Plain er
   med fordi den oppdaterer API-subtotalene derive leser.
   --companies-only er ikke med.
2. derive kjøres også når steg 1 avslutter med exit 1, og exit-koden fra
   steg 1 beholdes. Feiler derive, er det synlig og gir exit ulik 0, og de
   gamle radene står (én transaksjon). Test hver av disse, slik at testen
   feiler hvis kallet fjernes.
3. En drept kjøring lar fingeravtrykk stå utdatert til neste derive. Legg
   det i deferred-work.md, og skriv i README at derive må kjøres etter
   gjenoppretting fra dump.
Når porten er åpen, finnes ikke tallene bak andre selskapers fingeravtrykk
i seed. Testen som regner om fingeravtrykkene må derfor regne om de
allow-listede, og telle og si fra om de andre, ikke hoppe over dem i
stillhet.
Triagen er godkjent. Vis meg også før D4, bare som samletall:
- demo A og B før og etter stage 4, og om minstegruppen på 10 holder
- andelen uten type i referanseåret, som er det stage 4 faktisk ser
  (punkt 24)
Ingen resultater for orgnr i fasitsettet. D4 venter på eget ja fra meg.
```

**20:05**: the BMAD session's plan began with `pnpm seed`, which refuses a seed with an older migration id.
```
Fra meg: go D4, men med denne rekkefølgen. pnpm seed nekter nå, fordi
seed-en har en eldre migration_id. Gjør det som i 2.4:
1. Sjekk .local/document-run-2.4/ mot databasen (radtall og sha256).
   Stopp hvis noe avviker.
2. Slett radene utenfor allow-listen i én transaksjon som sjekker antallet
   (1 947 dokumenter, 3 892 kolonner, og 97 + 194 igjen).
3. pnpm derive.
4. pnpm seed:export, seed-en i egen commit.
5. pnpm seed to ganger med samme tall, og ny eksport uendret.
6. Gjenopprett .local/document-run-2.4/ og bekreft 1 947 + 97 og
   3 892 + 194.
7. pnpm derive, deretter pnpm analysis:spread. Feiler et bånd: stopp og
   vis meg tallene.
Kjør hele testsuiten etterpå. Skriv i PR-en, med eksakte tall, hvor mange
i A og B sine grupper som bare er med fordi de mangler type eller
fingeravtrykk, ikke fordi typen stemmer. Ikke push før jeg sier fra.
```

**20:07**: step 1 stopped: the column dump's sha256 differed from a fresh copy. The review session compared the rows itself and found the same rows in another physical order.
```
Fra meg: (a). Review-sesjonen har sammenlignet radene utenfor allow-listen
med dumpen, uavhengig av deg: 3 892 rader, samme kolonner, sortert
identisk. Fortsett med steg 2–7. I steg 6 er kontrollen radtall og sortert
innhold mot dumpen, ikke sha256 av filene. Sha256 av selve dumpfilene skal
fortsatt stemme med kopien i peerless-backups, så sjekk det før steg 2.
Skriv avviket og forklaringen i sesjonsfila. Ikke push før jeg sier fra.
```

**20:17**: the PR draft still had the figure from before the 5 kr change (223).
```
Fra meg: go. Opprett issue, push og opprett PR-en. Bruk tallene fra etter
5 kr-endringen: forhandler er 105 av 225 med type (ikke 223), og 196 uten
type (47 %) per selskap ved nyeste år. Ta med tabellen over hvem som er med
bare på grunn av manglende signal, og at terskeltesten (b60d71b) ble
committet før dataene ble lest (714426f). Si også at
stage 4 foreløpig bare skiller ut en liten del, og at kostnadslinje-storyen
er neste. Push sesjonsloggen sammen med resten, så den er med før merge.
```
*Error in this prompt:* "bare skiller ut en liten del" was the review session's wording, and it was wrong. Corrected at 20:21.

**20:21**
```
Fra meg: rett overskriften i PR-beskrivelsen. "Stage 4 currently removes
only a small part of the group" er feil, og formuleringen kom fra
review-sesjonen. Stage 4 fjerner 149 av 396 for A (38 %) og 147 av 398 for
B (37 %) i standardbåndet, men rundt 80 % av dem som blir igjen er med bare
fordi signalet mangler. Skriv det slik. Vis også, som samletall for A og B
i standardbåndet, hvor mange av de fjernede som er forhandler, produkt og
annet, og knytt det til risikoen for at underleverandører ført som
varekostnad fjerner ekte konsulent-peers. Dette endrer bare PR-teksten:
ingen commit, så CI kjører ikke på nytt. Rett det samme i sesjonsfila hvis
formuleringen står der, i en egen commit.
```

**20:24**: the BMAD session stopped before publishing that breakdown. It would have revealed the type of two named companies outside the allow-list, and it pointed to a further risk in the `produkt` rule.
```
Fra meg: (c), med én endring: sesjonsfila og deferred-work.md er også
offentlige, så typen til A og B skal ikke stå der heller. Ikke oppgi typen
til noe navngitt selskap utenfor allow-listen noe sted i repoet.
I PR-en, uten å navngi noen: rundt 63 % av de fjernede i standardbåndet er
forhandler. To risikoer gjelder regelen:
1. underleverandører ført som varekostnad kan gjøre konsulentselskaper til
   forhandler
2. sum_immaterielle_eiendeler inneholder også utsatt skattefordel og
   goodwill, så et konsulentselskap kan bli produkt, og da fjernes alle
   ekte konsulent-peers. Regelen skiller ikke dette i dag.
5.2 måler begge. D1 er låst, så ingen justering nå.
I deferred-work.md, kreditert BMAD-sesjonen for funnet og review-sesjonen
for neste steg:
- Kostnadslinje-storyen utvides til å lese delene av immaterielle
  eiendeler (utsatt skattefordel, goodwill, FoU), så 5.2 kan vurdere en
  regel som bare teller egenutvikling.
- Story 5.4 må kontrollere demoselskapenes type mot hva de faktisk driver
  med før de låses, lokalt, uten å publisere typen før lisensporten er åpen.
Commit deferred-work.md alene. Ikke endre kode.
```

### Prompts to the review session

```
okei, kan man kjøre 2.5 før man gjør subject subscription?
```
(10-31; meaning the labelling.) The review session answered that only the rubric had to come before Story 2.5, but advised finishing the blind subsample first, because Story 2.5 shows how the fingerprint decides. The human chose that: `okei, da venter jeg til det er fullført`.

`da er labels blind ferdig` (11-01): the review session validated the 180 labels, committed them on the Story 5.1 branch and pushed the branch.

### Result

Of 2 043 current columns, 1 876 have a fingerprint. Of the 421 companies, at each one's newest fingerprinted year: 58 produkt, 49 konsulent, 105 forhandler, 13 annet and 196 (47 %) without a type. Every spread band passed; the threshold test (`b60d71b`) was committed before the data was read (`714426f`). In the standard band stage 4 removes 149 of 396 candidates for A and 147 of 398 for B, but about 80 % of those who remain are in only because a signal is missing. The story to read the cost lines and the parts of intangibles is next, before the labelled set's document run.

### Checks before merging

The review session checked the row counts, the seed's 85 fingerprints, the order of the spread test's commits, and that no demo company's orgnr appears in the changed documentation. CI was green on `5d7e704`. At the human's request (`ja post review`), the review session posted the GitHub review with nine line comments. The PR was merged at 20:38 UTC as `bc30267`.

---

## The PRD drift series brought onto `main` (`21ae99e` to `165e1cf`, `4e1b9d7`)

A Claude Desktop session on 2026-11-04 reviewed the PRD against what Epics 1–2 built (`docs/ai-sessions/2026-11-04-prd-drift-review.md`). The session saved its work as a patch series, with instructions, in the human's Downloads folder. Its own prompts are not in this log: that transcript is not in Claude Code.

### Prompts to the review session

**2026-11-05 18:40**
```
Kan du se på denne fra chat med claude i desktop - er lagt til filer for endringer som gjelder prd og konkurrenter:
```
The review session found that the 12 patches applied without conflict, changed no code, and held no secret or demo orgnr. Every commit hash differed from the instructions, so it did not push. The instructions said not to push if the hashes did not match.

**18:43**
```
ja gjør det du anbefaler
```
The series landed on `main` from `21ae99e` to `165e1cf`, and was pushed with the 2.5 session log (`f9249a6`). The new hashes still differ, for a cause the review session did not find. `4e1b9d7` adds a table from the old hashes to the new ones, because the documents cite the old ones. The series brought the AGENTS.md rule "A decision travels upstream in the PR that makes it", so the review session drafted the prompt that merged `main` into the 2.5b branch (below, 18:51).

`hvordan blir dette bli ferdig med 2.6 først - også merges de?` (18:46): the review session explained that 2.5b is finished and merged first, and 2.6 starts from `main` after that.

*Open:* the four new open questions in PRD §11 (21–24) are not GitHub issues yet.

---

## Story 2.5b: read the cost lines and the parts of intangible assets (#45, PR #46)

Every `Fra meg:` prompt and menu answer below was drafted by the review session and pasted or chosen by the human, who made the decisions in it. Fingerprint results are given as totals only: eight of the reference set's companies are also in the labelled set.

### Prompts to the BMAD session

**2026-11-01 20:41**
```
/bmad-build Story 2.5b: les kostnadslinjene og delene av immaterielle
eiendeler (deferred-work.md, de to postene fra Story 2.5). Opprett
storyen og issuet først. Start med en probe, som i 2.3: finn ut hvorfor
linjene kommer ut tomme, med bevis fra dokumentene, før noe rettes. Mål
før og etter på referansesettet, med feilleste tall som når motoren og
andelen uten type. Flere leste tall skal ikke betales med nye feil.
D1 er låst: ingen endring i terskler eller typeregel. Vis ingen
fingeravtrykk-resultater for orgnr i fasitsettet. Omlesing og
dokumentkjøringen for fasitsettet starter bare etter eget ja fra meg.
```

**20:52**: four questions in the menu. The human chose the recommended option in each:
- "All four lines", meaning every printed part of intangible assets becomes a field;
- "You transcribe them": the human transcribes the parts in the reference set;
- "Decide after probe" for a cost-line sum gate;
- "No, after merge" for the labelled set's document run.

**20:53**
```
Fra meg: approve and continue, med tre endringer. Skriv dem inn i spec-en
før du starter:
1. Avskriften av de fire delene kommer før proben. Lag malen først, uten
   å vise meg noen OCR-verdier. Jeg skriver av, og review-sesjonen sjekker
   at delene summerer til totalen. Vis meg proben først etter at avskriften
   er committet.
2. Seed og omlesing følger rekkefølgen fra 2.5. Ingen pnpm seed og ingen
   sletting av 2.1b-rader uten mitt ja. Rett Tasks og Verification:
   seed:export kan ikke kjøres med 2.1b-radene i databasen. Rekkefølge etter
   ja: dump og backup; --reread av alle lagrede dokumenter; ny dump; slett
   radene utenfor allow-listen i én kontrollert transaksjon; pnpm derive;
   seed:export i egen commit; pnpm seed to ganger og ny eksport uendret;
   gjenopprett fra den nye dumpen og bekreft radtallene; pnpm derive.
   Gjenoppretting fra en dump uten de nye kolonnene må fortsatt virke før
   omlesingen: test det, og README "Seed" må si hvilken dump som gjelder.
3. Legg inn tidsgrensen per dokument (watchdog) fra deferred-work.md i
   denne storyen, med test, i egen commit og før omlesingen, fordi rundt
   40 timer OCR venter. Når den utløper, listes dokumentet som ikke hentet,
   og kjøringen går videre.
```
*Changed:*
- **The transcription came before the probe**, so the human's reading of the parts could not follow the OCR. The template is `e9444da`.
- **The seed steps were reordered.** The spec would have run `seed:export` while the 2.1b rows were in the database, and the export refuses them.
- **The watchdog came into the story.** The 2.3b re-read had hung on a fetch.

**2026-11-05 18:51**: after the PRD drift series landed on `main` (above).
```
Fra meg: main er oppdatert med PRD-rettelsene (f9249a6), også AGENTS.md.
Hent origin/main inn i story/2.5b-read-cost-lines nå, og les den nye regelen
"A decision travels upstream in the PR that makes it". PR-en for 2.5b skal
ha linjen "Planning documents:".
Bygg deretter tidsgrensen per dokument, i egen commit. Jeg redigerer
analysis/ocr-reference/transcriptions.csv i arbeidstreet imens. Ikke rør
den fila, ikke bytt gren, og stage bare de filene du endrer selv, ingen
git add -A. Ikke kjør proben, og ikke vis meg OCR-verdier før avskriften
er committet.
```
The merge is `7174937`, and the watchdog is `6978bde`.

**19:17**
```
Fra meg: avskriften av de fire delene er committet (8e97232). Review-sesjonen
sjekket uten OCR-verdier at delene summerer til totalen i alle 23 kolonner.
Der totalen er 0, står den trykt som 0. Kjør proben nå (read-only, i
step-1-imaget), og stopp ved sjekkpunktet: vis meg årsakene per tom linje med
OCR-ordene som bevis, og foreslått retting, før layout.py eller documents.py
endres. Ta også med om nektede tall-tokens er en årsak, siden det avgjør
Q3. Ikke vis fingeravtrykk for orgnr i fasitsettet.
```
The probe is `bb9d4f4` (`analysis/output/empty-lines-probe.md`). It found four causes:
- refused figure tokens ("l" for 1);
- depreciation in other wordings;
- note references read as letters;
- plurals.

**19:48**: the checkpoint, answered in the menu.
```
Fra meg: godkjent F1–F3, med disse vilkårene (skriv dem i Spec Change Log):
F3: et tall fra sifferpasset slippes bare inn når alle operandene i
sjekken finnes, totalen (sum_driftskostnad eller sum_immaterielle_eiendeler)
er lest i vanlig pass, høyst ett operand kommer fra sifferpasset, og
summen stemmer innen 5 kr. Testene skal bruke probe-tilfellene:
l4 481 267 (sifferpasset gir 4 481 267, riktig 14 481 267), 8 605 8349
og 3 804 3836 skal alle nektes, og ett riktig tilfelle slippes inn.
Ingen reparasjon av tall: Ö skal ikke leses som 0, og linja forblir tom.
F1: den brutte etiketten "Avskrivning på varige driftsmidler og /
immaterielle eiendeler" matches bare som fortsettelse i
resultatregnskapet. Test begge veier: avskrivningslinja leses aldri som
immaterielle eiendeler i balansen, og omvendt.
Dagens matching skal fortsatt matche alt den matcher i dag. Kjør testene
for det.
Jeg sjekker to celler i avskriften mot PDF, ikke blindt, fordi proben
viste OCR-verdien: 922184534/2025 prior lønnskostnad og 927533235/2023
current lønnskostnad. Vent med målingen til det er avklart.
```
In the same menu, the human chose "Som 0, bare i sperren" for a line that was neither read nor offered.

*Changed:* the BMAD session proposed a sum gate for the digits pass. The conditions made it unable to admit a wrong figure:
- the total must come from the plain pass;
- at most one operand may come from the digits pass;
- the probe's three misreads must be refused, by test.

The regression check that every old match still holds became part of F1. That check is the 1 486 matches, all unchanged. The fixes are `281f134`, `8c85ca8` and `bd94b80`.

**20:06**: a follow-up question, answered "Uten rad regnes som 0". The review session's reasoning was that a missing line counted as 0 can never make a wrong figure pass: the sum then does not add up, and nothing is admitted. A row that matched but could not be read leaves the gate not evaluable.

**20:41**: two questions in the menu. "Utvikling" as a variant of research and development was kept ("Ja, behold"). For a blank printed row:
```
1, som 0 i sperren, med to tillegg: (a) en test med 994176021/2021-tilfellet
som viser at sperren ikke slipper inn noe når en trykt linje mangler,
(b) rapporten etter omlesingen oppgir hvor mange tall sperren slapp inn,
og hvor mange av dem som bygde på en blank rad regnet som 0, som samletall.
```
*Changed:* the gate's report counts what it admitted and how many of those rested on an operand counted as 0 (`1514ef5`, `scripts/sum-gates.ts`).

**20:45**
```
Fra meg: begge avskriftscellene er sjekket mot PDF-en, ikke blindt, fordi
proben hadde vist OCR-verdien. Avskriften stemmer i begge, og ingenting
rettes:
- 922184534/2025, kolonnen for 2024, lønnskostnad: 31 286 483. Kostnadene
  summerer til 104 938 509 mot "Sum kostnader" 104 938 508 (1 kr avrunding).
- 927533235/2023, kolonnen for 2023, lønnskostnad: 1 448 646. Kostnadene
  summerer nøyaktig til 2 280 576.
OCR leste 6 som 5 i begge. Med OCR-tallet ville summen vært 999 kr og
100 kr feil, så sperren ville nektet. Skriv dette i sesjonsfila og i
README-en for referansesettet, som en kontroll uten rettelse. Det skal
ikke inn i rettelsestabellen. Fortsett med målingen og kodegjennomgangen.
Omlesingen starter først etter ja fra meg.
```
The check is `3d32823`.

**20:57**: the BMAD session's review found that an abandoned fetch keeps running. If the network hung, every remaining document would wait 600 s, about 330 hours in all.
```
1, stopp etter 3 utløpte hentinger på rad, med tre presiseringer:
(a) En forlatt henting skal aldri føre til en skriving. Resultatet kastes
selv om den blir ferdig senere. Lag en test der hentingen fullføres etter
tidsgrensen og ingenting skrives.
(b) Tråden for en forlatt henting må ikke hindre prosessen i å avslutte
(daemon eller tilsvarende). Kjøringen skal kunne avslutte med kode 1 selv
om tre hentinger fortsatt henger.
(c) Stoppen skrives i run-recorden med grunn, og telleren nullstilles når
en henting lykkes. En ny kjøring fortsetter der den slapp.
```
The stop is `89f45f7` and `19b541b`, with a test for each of (a) to (c).

**21:13**
```
Fra meg: ja til C2, med to endringer:
0. Først: supabase migration up (ingen reset). De fire nye kolonnene
   finnes ikke lokalt nå, så omlesingen ville feilet. Bekreft at
   radtallene er uendret (2 044 dokumenter, 4 086 kolonner, 1 876
   fingeravtrykk) og at kolonnene finnes. Ta dumpen i steg 1 etter dette.
2. Anslaget: 40 timer var omlesing pluss fasitsett til sammen. Mål tiden
   på de første 20 dokumentene og gi meg et ekte anslag. Hold maskinen
   våken gjennom hele kjøringen, ikke bare 4 timer.
Ellers som du skrev, med de ni stegene. Stopp og vis meg tallene etter
steg 2 (erstattet, ikke erstattet med grunn, tapte tall, og hva sperrene
slapp inn), før noe slettes i steg 4. Ingen push før jeg sier fra.
```
*Corrected afterwards:* item 0 rested on a mistake by the review session. It searched for the new columns without the `_ore` ending, found none, and said the migration was not applied. It was applied. The review session said so during the run; the extra step did no harm.

*Changed:* the BMAD session had read "about 40 hours" as the re-read alone. That figure was the review session's, for the re-read and the labelled-set run together. The measured estimate was 20–23 hours; the 2.1b re-read took 11 h 44 min.

**21:46**
```
Fra meg: (a). Jeg kjører keep-awake og omlesingen av 2.1b-radene i mine
egne PowerShell-vinduer. Omlesingen venter til referansesettet er ferdig,
og loggen går til .local\reread-2.1b-2.5b.log. Ikke start noe selv. Når
jeg sier at kjøringen er ferdig, sjekker du run.step1 for begge kjøringene,
at alle dokumenter har ny reader_commit, og at pnpm derive har kjørt, og
viser meg tallene fra steg 2 før noe slettes.
```
Claude Code had stopped the BMAD session's three background commands because the machine was low on memory. The human ran the re-read in their own windows from then on.

**2026-11-06 09:55**: the review session's check of the finished re-read found the misread.
```
Fra meg: Kjøringen er ferdig, og review-sesjonen har sjekket den mot databasen og .local/document-run-2.4/. 1 947 dokumenter er erstattet, ingen tall er tapt eller endret, og 2 941 tall er lagt til. Ett funn som skal med i rapporten og PR-en: av 1 291 kolonner der avskrivninger er nytt og alle kostnadslinjene finnes, summerer 48 ikke til sum_driftskostnad innenfor 5 kr. 36 kolonner i 25 selskaper overstiger totalen (negative_unexplained gikk fra 21 til 35), og 10 av dem i 8 selskaper ligger nøyaktig 21 000 000 kr over, med avskrivninger lest som omtrent 23 mill. Undersøk ett av de åtte selskapene lokalt i PDF-en og si hvorfor: hvilken linje og hvilket siffer. Ikke endre noe i ingest/ nå, for det krever en ny omlesing. Legg rettingen inn i deferred-work.md med tallene, totaler uten orgnr. Vis meg så punkt 3 og 4, med sperrenes tall. Før steg 4: ta en ny dump av dokumenttabellene etter omlesingen til .local/ og en kopi til peerless-backups, og sjekk sha256. Den erstatter .local/document-run-2.4/ som kilde for gjenoppretting. Oppdater README «Seed» til det. Stopp og vis meg sha256 og radtallene (2 044 dokumenter, 4 086 kolonner) før du sletter noe.
```
*Found:* in one PDF, the BMAD session showed that Tesseract reads the leading "2" of a seven-digit depreciation figure as "23" in both passes. That is 21 000 000 kr too much. The column still reconciles, because no check within a document sums the cost lines. Before 2.5b this line was never matched. The BMAD session's count was 7 companies, not 8: the review session had used a looser bound. It also found something more important: all 17 current columns under the total have a fingerprint. The entry is `3d1a03d`, and the new restore source is `.local/document-run-2.5b/` (`970d572`).

**10:04**
```
Fra meg: ja til steg 4–9. Review-sesjonen har sjekket dumpene (sha256 er lik i peerless-backups, og ingen rader i document-run-2.5b/ er på allow-listen) og at document_column i dumpen er identisk med databasen. Kjør slettingen i én kontrollert transaksjon, deretter derive, seed:export i en egen commit, pnpm seed to ganger med uendret re-eksport, gjenoppretting fra .local/document-run-2.5b/, og derive til slutt. Bekreft etter gjenopprettingen: 1 947 + 97 dokumenter, 3 892 + 194 kolonner, og 1 865 fingeravtrykk som er like dem i document-tables-after-2.5b-reread/fingerprint.csv (sammenlign input_digest). Skriv rapporten og PR-utkastet, og ta med: 21-millionersfunnet med lenke til 3d1a03d, de 17 innværende kolonnene under totalen som har fått fingeravtrykk, og linjen «Planning documents:». Stopp før push og vis meg utkastet.
```
The seed is `9b82409`. `test/db/seed.test.ts` hard-coded 85 seed fingerprints, but the re-read makes 86 (`27a9743`).

**10:14**: the BMAD session pointed out that AGENTS.md wants deferred v1 work that no story owns to be a story in `epics.md`, not only an entry in `deferred-work.md`.
```
Fra meg: Story 2.5c i epics.md, ordnet etter 2.5b og før dokumentkjøringen for fasitsettet. Omfang: (1) nekt et siffertoken som er smalere enn antall sifre tilsier (3d1a03d); (2) finn årsaken til de 17 innværende kolonnene som summerer under totalen; (3) vurder en regel i src/engine: når alle kostnadslinjene er lest og ikke summerer til sum_driftskostnad innenfor 5 kr, brukes ikke kolonnen til fingeravtrykk, og grunnen registreres. Denne regelen krever ingen omlesing. Rett «Planning documents:» i PR-utkastet så den nevner 2.5c, og pek oppføringen i deferred-work.md til storyen. Commit det, og push deretter branchen og opprett PR-en. Gi meg lenken, og si fra når CI er grønn.
```
*Changed:* item 3 came from the review session. The digit-width rule catches only this one kind of error, while an engine rule also covers the 17 columns under the total, and needs no re-read. Story 2.5c comes before the labelled set's document run, so its 741 companies are read once, by a fixed reader (`3834156`).

### Prompts to the review session

- `tenkte ikke at jeg trengte labels.csv før story 5.1?` (11-01): the review session confirmed that the 720 remaining pairs are needed only before Story 5.2.
- `hva skal jeg nå da , på 2.5 er det csv` and `hvilke rader skal vi fylle ut` (11-05): the review session listed the 23 columns to transcribe and the rules: empty when a line is not printed, `0` when 0 is printed.
- `Ser du hva som er lagret nå? Har lagt inn for alle - markert i grønt er fordi det ikke står 0 - er tom`, `Står faktisk immatrielle eiendeler og 0 her` and `Ja gjør det nå` (11-05): the review session checked that the parts summed to the total in all 23 columns, with 0 kr off. It reverted Excel's rewrite of every `transcribed_on` date, and committed the transcription as `8e97232`.
- `står dette på den første:` and `Dette på den andre:` (11-05, with screenshots of the two PDFs): the review session confirmed both transcribed cells against the screenshots and drafted the 20:45 prompt.
- `kan jeg få det til powershell slik at maskinen ikke sovner` (11-05): the review session gave a keep-awake command for the human's own window, which ends when no ingest container is running.
- `sjekk` (11-06, four times): the review session followed the re-read from the log and the database. It compared every column with the dump taken before the re-read, which found the overshoot and drafted the 09:55 prompt.

### Result

All 2 044 documents are read by `19b541b`. Nothing was left not replaced, no figure was lost or changed, and no deadline ran out. The 2.1b re-read took 11 h 44 min. The reference set recovers 89,9 % of its figures exactly, up from 83,2 %, with depreciation right in 27 of 27 columns, up from 10. No misread figure reaches the engine from the reference set. The 2.1b fingerprints without a type fell from 49,9 % to 42,2 %. The misread found after the re-read is Story 2.5c.

### Checks before merging

The review session checked these against the database and the dumps:
- the re-read, column by column;
- the new dump's sha256 and its backup copy;
- that the restore dump holds no allow-listed row and equals the database;
- the counts after steps 4–9;
- that the seed commit holds only seed files and the seed's fingerprints only allow-listed companies;
- that the PR text names no orgnr.

CI was green on `b363a6e`. At the human's request (`ja post review`), the review session posted the GitHub review with seven line comments. The PR was merged at 10:33 UTC as `e30ba6d`.

## Story 2.5c: refuse a digit read as two, and cost lines that do not sum (#47, PR #48)

Every `Fra meg:` prompt below was drafted by the review session and pasted by the human, who made the decisions in it, except where noted. Fingerprint results are given as totals only: eight of the reference set's companies are also in the labelled set.

### Prompts to the BMAD session

**2026-11-06 10:43**
```
/bmad-build Story 2.5c: nekt et siffer lest som to, og kostnadslinjer som ikke summerer (epics.md, Story 2.5c, punkt 1–4). Hent main først (f80febf). Opprett issuet og branchen.
Start med en probe, read-only, før noe rettes:
(a) Finn årsaken til de 17 innværende kolonnene som summerer under totalen, med OCR-ordene som bevis. Vis det som totaler per årsak.
(b) Mål regelen for siffertoken-bredde på lagrede ord før den bygges. Hvor mange tokens ville blitt nektet i referansesettet og i 2.1b-radene, og hvor mange av de nektede i referansesettet er riktige etter avskriften? «1» er smalt, så regelen må tåle det. Et riktig tall som blir nektet, er en kostnad, ikke en gevinst.
(c) For punkt 4: tell hvor ofte bankinnskudd, kundefordringer, salgsinntekt og leverandørgjeld er feil i referansesettet i dag, og om en delsumkontroll ville fanget det.
Stopp ved sjekkpunktet og vis meg tallene før koden endres.
D1 er låst: ingen endring i terskler eller typeregel. Regelen i src/engine (punkt 3) er en grunn til å hoppe over en kolonne, ikke en endring i typeregelen. Vis ingen fingeravtrykk-resultater for orgnr i fasitsettet. Alle tall som totaler, uten orgnr.
Omlesingen starter bare etter eget ja fra meg, med samme ni steg som i 2.5b. Gjenopprett fra .local/document-run-2.5b/. Ingen dump slettes. Dokumentkjøringen for fasitsettet er ikke en del av denne storyen.
Små commits underveis. PR-en skal ha linjen «Planning documents:».
```
*Changed:* the probe came first, read-only, and the digit-width rule was measured on stored words before it was built (`e6c1cde`). The issue is #47.

**11:08**
```
Fra meg: fortsett proben, med ett tillegg til (c). Review-sesjonen finner 55 avstemte innværende kolonner i 44 selskaper der salgsinntekt ligger mer enn 5 kr over sum_driftsinntekter, ikke bare de 13 med forhold ≥ 1,4. Noen av avvikene er runde på mindre skala (5 000 000, 300 000, 10 000). Vis i sjekkpunktet, som totaler:
1. hvor mange av de 55 som er siffer-lest-som-to (runde avvik i alle størrelser), hvor mange som er andre lesefeil, og hvor mange som er ekte (for eksempel negativ annen driftsinntekt), med bevis fra et utvalg;
2. det samme for kundefordringer og bankinnskudd mot sumOmloepsmidler fra key_figures, siden begge brukes i fingeravtrykket;
3. hvor mange av disse breddeegelen i (b) ville fanget, og hvor mange en del-mot-sum-kontroll i src/engine ville fanget uten omlesing.
Ingen kodeendring før sjekkpunktet.
```
*Changed:* the review session had found 55 reconciled current columns with `salgsinntekt` above `sum_driftsinntekter`, not only the 13 the probe first counted. The probe then measured that 40 of 56 current cases are genuine (a negative revenue row), which is why R3 does not guard `salgsinntekt`.

**11:13**
```
Fra meg: fint. Ta med i sjekkpunktet om forrige års kolonne når motoren i dag (documentFigures og fingeravtrykket), slik at det er klart om de 123 i forrige års kolonne betyr noe nå eller bare ved en senere bruk.
```
*Changed:* the BMAD session confirmed that the prior column does not reach the engine (`scripts/derive.ts` reads `role = 'current'`), so the 123 prior-column cases matter only for a later use.

**13:08**: the human's own words, not drafted by the review session.
```
er den ikke ferdig nå?
```
*Changed:* none; the probe was still running.

**13:19**: the answers to the four decisions at the probe checkpoint.
```
Fra meg: 1 k = 0,6 med «1» som et helt siffer, 2 ja, 3 ja til begge, 4 ja. Skriv beslutningene og målingene inn i spec-en.
1: begrunnelsen er tallene fra proben: 0 riktige tall tapt i referansesettet, de 7 kolonnene på nøyaktig 21 mill. fanget, og 10 av 11 og 37 av 45 bekreftede salgsinntektsfeil, mot 3 og 3 med k = 0,5. Et nektet token gir et tomt felt, aldri en reparasjon. Testene skal bruke «23 375 956» og «123»-tilfellene fra proben, og et riktig tall med mange «1»-ere som ikke nektes.
2: reglen gjelder bare når alle kostnadslinjene er lest. Grunnen telles i derive, og en kolonne uten fingeravtrykk blir værende i gruppen, som i dag.
3: Q21 i PRD-en og Story 3.1a i epics.md rettes i denne PR-en, med .memlog-linje. Ta med tallet: 40 av 56 tilfeller i innværende år der salgsinntekt overstiger totalen er ekte, så en enkel regel om at en del ikke kan overstige summen, passer ikke for salgsinntekt. Kundefordringer eller bankinnskudd over API-ets sumOmloepsmidler blir tomme med en navngitt grunn, i src/engine, uten omlesing.
4: review-sesjonen finner 18 kolonner for innværende år med negativ verdi for varer. 10 av dem har fingeravtrykk, og alle har inventory = false, så feilen når fingeravtrykket i dag. Tell i rapporten før og etter hvor mange kolonner som har varer lest fra resultatregnskapet, også med positiv verdi. D1 er uendret.
Omlesingen venter på eget ja. Mål tiden, og bruk samme ni steg som i 2.5b.
```
*Changed:* R1 to R4 were written into the spec as decided (`e8f97b3`). Item 4, `varer` read from the income statement, came from the review session: 18 current columns had a negative `varer`, and the 10 with a fingerprint all had `inventory = false`.

**13:23**: the answer to the BMAD session's question whether R2 needs (a) the four main lines read, or (b) every line.
```
Fra meg: (a). Skriv i spec-en at R2 bare gjelder når de fire hovedlinjene er lest, og at en kolonne uten varekostnad eller en annen hovedlinje følger intervallregelen som i dag. Ta med kostnaden fra proben: én trykt nedskrivning som ikke ble lest (1 649 988 kr) mister fingeravtrykket. Tell i rapporten etter omlesingen hvor mange kolonner cost_lines_short_of_total gjelder, og hvor mange av dem som har nedskrivninger NULL. Begge valgene dine er godkjent. Behold spec-en samlet. Sett den til ready-for-dev og fortsett med kode og tester i små commits. Omlesingen venter på eget ja.
```
*Changed:* R2 applies only when the four main lines are read (`58c5b71`). The cost of one printed `nedskrivninger` that was not read is in the spec.

**14:10**: the answers to the two findings of review pass 1 that the BMAD session put to the human (triage 1 and 19).
```
Fra meg: 1: mål det først. Kjør R1 med minustegnet regnet som et tegn på de lagrede ordene i hurtigbufferen, uten OCR, og vis meg hvor mange tall som nektes og hvor mange riktige tall referansesettet mister. Er det 0 tapte riktige tall, tas endringen inn med en test for «-23»-tilfellet, og beslutningen skrives i Spec Change Log. Ellers står hullet som en kjent begrensning i AI-loggen. 2: ja. R3 skal bruke regelen for sammenligning mellom kilder, max(5 kr, 0,001 % av API-tallet), som AGENTS.md krever. Legg verdien ett sted i src/engine, med en test som feiler hvis den avviker fra [reconciliation] i ingest/config.toml. Skriv det i Spec Change Log. Finn årsaken til tidsavbruddene i test:db før PR-en, ikke bare kjør på nytt. Omlesingen venter fortsatt på eget ja.
```
*Changed:* the minus was measured first, with 0 correct figures lost, and then taken in (`b57aaba`). R3 uses the between-sources rule, set once and tested against `ingest/config.toml` (`e9ce2ae`). The `test:db` timeouts were traced to a loader transaction left open after a deliberate foreign-key error, and deferred (`a7465b5`).

**14:25**
```
Fra meg: ja til omlesingen med de ni stegene fra 2.5b. Ta steg 1 (dump og backup, sjekk sha256) nå og si fra når den er ferdig. Omlesingen kjører jeg selv i mine egne PowerShell-vinduer: først referansesettet, så 2.1b-radene, med logg til .local\reread-ref-2.5c.log og .local\reread-2.1b-2.5c.log. Ikke start noe selv. Når jeg sier at kjøringen er ferdig, sjekker du run.step1 for begge kjøringene, at alle dokumenter har ny reader_commit, og at pnpm derive har kjørt. Vis meg tallene fra steg 2 og tiden kjøringen tok, før noe slettes i steg 4. Ingen push før jeg sier fra.
```
*Changed:* the human ran the re-read in their own windows. The review session had recommended a full re-read that night instead of only the reference set: the labelled set's run comes later, and a combined run would have taken about 20 hours.

**2026-11-07 10:06**
```
Fra meg: omlesingen er ferdig, og review-sesjonen har sjekket den mot .local/document-tables-before-2.5c-reread/. Run 782 og 783 endte med 0 ikke erstattet og 0 feil, og alle 2 044 dokumenter har reader_commit b57aaba. Ingen kolonne har gått fra avstemt til ikke avstemt. 139 tall ble tomme: 130 større enn sin egen total, 6 nøyaktig 21 mill. over kostnadstotalen, og resten varer fra resultatregnskapet. Det eneste tallet som kan ha vært riktig, ligger i en fjorårskolonne. Ingen andre tall er endret enn varer. Ett funn til PR-en: i ett selskap-år er beholdning nå ukjent fordi R4 ikke fant varer på balansen, mens neste års regnskap har 3,6 mill. kr som fjorårstall. Det er et tomt felt, ikke et galt tall; noter det i SM-2-rapporten og sesjonsfilen som totaler, uten orgnr.

Gjør i denne rekkefølgen:
1. Legg inn i epics.md en story for dokumentkjøringen for fasitsettet, ordnet etter 2.5c, med en lokal hurtigbuffer for OCR-ordene, kreditert review-sesjonen. Begrunnelse: omlesing har kostet rundt 12 timer tre ganger (2.3b, 2.5b, 2.5c), alle rettingene var etter OCR, og etter fasitsettet blir en omlesing over 35 timer. Vilkår: (a) nøkkelen er PDF-ens sha256, Tesseract-versjonen, traineddata-sha256 og renderinnstillingene, og et avvik gir full OCR som rapporteres, aldri i stillhet; (b) PDF-en hentes fortsatt ved omlesing, så et regnskap som er levert på nytt oppdages; (c) hurtigbufferen er gitignored og ligger bare lokalt, som PDF-ene, til lisensvurderingen i 5.4. Pek oppføringen om fasitsett-kjøringen i deferred-work.md til storyen. Commit planleggingsendringene alene.
2. Ja til steg 3–9 i seed-prosedyren: ny dump med sha256 og kopi i C:\Users\cmein\peerless-backups\, sletting utenfor allow-listen i én kontrollert transaksjon, derive, seed:export i egen commit, pnpm seed to ganger med uendret re-eksport, gjenoppretting av 2.1b-radene, derive. Den nye dumpen erstatter .local/document-run-2.5b/ som gjenopprettingskilde. Oppdater README («Seed») i samme commit som peker til den nye mappen. Slett ingen eldre dump.
3. Kjør hele testsuiten, og vis meg tellingene etter steg 5 og 9 og PR-utkastet med linjen «Planning documents:». Ikke push før jeg sier det.
```
*Changed:* the local OCR word cache was proposed by the review session after three re-reads of about 12 hours each; it is Story 2.5d (`6ee327b`). The BMAD session added the Tesseract options of both passes to the cache key, and the human kept it. The seed is `29bf5fc`, and the restore source is now `.local/document-run-2.5c/` (`46ae913`).

**10:23**
```
Fra meg: review-sesjonen har sjekket steg 3–9, og alt stemmer, med ett unntak. 29bf5fc sier «three figures in the reference set's prior-year columns (salgsinntekt, varekostnad, sum_kortsiktig_gjeld); no current column changed». Diffen viser salgsinntekt i en fjorårskolonne (avstemt), varekostnad i en fjorårskolonne (ikke avstemt) og leverandorgjeld i en nåårskolonne (avstemt). Alle tre er større enn sin egen total, og leverandorgjeld er ikke med i fingeravtrykket. Rett dette i spec-en (C2-avsnittet, steg 6) og i sesjonsfilen, krediter funnet til review-sesjonen, og skriv i PR-teksten at commit-meldingen til 29bf5fc er feil på dette punktet og ikke skrives om. Tesseract-innstillingene i nøkkelen til 2.5d beholdes. e2e: ikke kjør en ny seed-runde, la CI avgjøre det, og skriv årsaken du mener ligger bak i PR-en som en antakelse som CI skal bekrefte. Commit rettingen for seg, push og åpne PR-en mot main.
```
*Changed:* the review session found that `29bf5fc`'s message names the wrong fields and says no current column changed. The BMAD session had split the CSV lines on commas, which shifts the fields after a quoted `digits_pass_fields`. The spec and the session file were corrected (`40e8bf4`), and the commit message was not rewritten. PR #48 was opened.

**10:35**
```
Fra meg: reviewen min er postet på PR #48, med seks linjekommentarer på 5f3d91e. Før merge:
1. Rett PR-teksten. (a) R4-linjen: «emptied or changed in 22 current and 17 prior columns» er feil. Skriv det slik document-run-counts-after-2.5c.json har det: endret 22 og 17, tømt 15 og 14, nylest 4 og 7. (b) Fingeravtrykkene: skriv at 1 757 er de gamle tallene regnet med denne storyens motor, og at tabellen faktisk hadde 1 779 for 2.1b-radene før storyen, så det lagrede tallet gikk fra 1 779 til 1 770. Legg samme presisering i ocr-sm2.md ved raden «1757 of 1946».
2. Linjekommentaren på TARGET_PAGES: page_kind regner en side som resultatside hvis «resultatregnskap» står noe sted i etikettene, før «balanse» sjekkes. Det kan forklare R4-hullet, men det er ikke verifisert. Ikke rett det i denne PR-en. Legg det inn som et punkt i Story 2.5d i epics.md: sjekkes før fasitsettet leses. Krediter review-sesjonen.
3. Oppdater sesjonsfilen: reviewen, hva som ble rettet etter den, og hvem som fant hva. CI var grønn på 5f3d91e med 116 av 116 e2e-tester, og det bekrefter forklaringen på de lokale feilene.
Commit i logiske steg, push, og si fra når CI har kjørt på nytt. Ikke merge.
```
*Changed:* the PR text's R4 counts and the fingerprint count were corrected, and the SM-2 report now gives the stored count beside the engine's (`e79cf32`). The `page_kind` question is item 3 of Story 2.5d, not verified and not fixed here (`8d506be`). The session file has the review (`8ff1b35`).

### Prompts to the review session

- `hva anbefaler du`, `gjerne` and `vil starte` (11-06): the review session recommended that PRD open question 21 go into Story 2.5c and that question 24 become a precondition of Story 2.7 (`f80febf`), and drafted the 10:43 prompt.
- Five pastes of the BMAD session's output during the probe and the build (11-06): the review session checked them against the database and the probe's JSON, and drafted the 11:08, 11:13, 13:19, 13:23 and 14:10 prompts. For R1 it recommended k = 0,6 with "1" counted as a full digit, because the probe showed 0 correct reference figures lost.
- `okei så får vi nå igjen en ny lang kjøring?`, `okei, men må alt lastes inn på nytt? for noen småfeil i noen tall=` and `Ja tenker du at dette er det beste eller burde vi ha en lang kjøring nå?` (11-06): the review session explained why R1 and R4 need a re-read while R2 and R3 do not, and recommended the full re-read that night.
- `Vindu 1 ; og vindu 2:` (11-06, with screenshots): the review session confirmed that the re-read and the keep-awake command were running.
- `er det slik at man må gjennom denne prosessen på nytt igjen kanskje etter denne lange kjøringen også?`, `okei, og ved gjennomgang synes du dette er en god idee=`, `okei, skal jeg skrive til bmad nå?`, `Okei, men burde jeg vente med denne etter kjøringen da eller=` and `okei, men hvis det er likt er ikke det dumt?` (11-06): the review session proposed the local OCR word cache, with its conditions, and advised sending it after the re-read, so the BMAD session would not touch the branch while the run used it.
- `sjekk` and `sjekk igjen nå` (11-06 and 11-07): the review session followed the run from the log and the database, and compared all 4 086 columns with the dump taken before the re-read. It checked each of the 139 emptied figures, and found the R4 gap: one company-year whose stock the next year's document prints.
- `den er grønn`, `ja post review` and `merget` (11-07): the review session confirmed CI, posted the review and did the housekeeping on `main`.

### Result

All 2 044 documents are read by `b57aaba`. Nothing was left not replaced and no deadline ran out. The 2.1b re-read took 11 h 32 min, and the reference set 38 min. No column went from reconciled to not reconciled. 139 figures were emptied, and every one but one, in a prior column, is a misread or `varer` read from the income statement. No figure other than `varer` changed. No column is now exactly 21 000 000 kr over its cost total, against 10 before, and no `varer` is negative, against 33 before. The share of companies without a type is unchanged (175 of 420), so the story made the data more correct, not more complete. The labelled set's run, with the OCR word cache, is Story 2.5d.

### Checks before merging

The review session checked these against the database and the dumps:
- runs 782 and 783 and their counts;
- all 4 086 columns against `.local/document-tables-before-2.5c-reread/`, including each emptied figure, and the fingerprints before and after;
- the new dump's sha256 and its backup copy;
- the counts after steps 5 and 9;
- that the seed commit holds only seed files, and which figures it emptied;
- the PR text's counts, two of which it corrected.

CI was green on `5f3d91e`, with 116 of 116 e2e tests, which confirmed why 7 failed locally: the local database also holds the 2.1b fingerprints. At the human's request (`ja post review`), the review session posted the GitHub review with six line comments. After the corrections, CI was green on `8ff1b35`, and the PR was merged at 10:59 UTC as `c90ad3e`.

## Story 2.5d: the labelled set's document run, with a local OCR word cache (#49, PR #50)

Every `Fra meg:` prompt below, and the 11:04 prompt, was drafted by the review session and pasted by the human, who made the decisions in it. Results for the labelled set are given as totals only: its 720 pairs are not labelled yet.

### Prompts to the BMAD session

**2026-11-07 11:04**
```
/bmad-build Story 2.5d: dokumentkjøringen for fasitsettet, med en lokal hurtigbuffer for OCR-ordene (epics.md, Story 2.5d, punkt 1–3). Hent main først (dc4f737). Opprett issuet og branchen.

Rekkefølge:
1. Probe først, read-only (punkt 3): sjekk om layout.page_kind forklarer R4-hullet (emptied_current_held_by_next_prior = 1), med OCR-ordene som bevis. Tell på de lagrede ordene i analysis/.cache/ocr/probe/ hvor mange sider som har både «resultatregnskap» og «balanse», eller en balanse uten lesbar overskrift, og hvor mange varer som ville blitt lest med en annen regel. Et riktig tall som blir borte, eller et varer fra resultatregnskapet som kommer tilbake, er en kostnad. Vis det som totaler.
2. Stopp ved sjekkpunktet og vis meg: (a) proben og et forslag, retting eller ingen retting; (b) planen for hurtigbufferen: hvor den ligger, hvor stor den blir for 2 044 + fasitsettets dokumenter, og hvordan den kommer inn i og ut av Docker-imaget; (c) hvordan listen for fasitsettet lages (i Node, som pnpm ingest:document-set), og hvor mange dokumenter og timer det blir med alle årene 2021–2025 og med bare referanseåret. Ingen kodeendring før jeg har svart.
3. Hurtigbufferen (punkt 1), etter mitt svar: nøkkelen er PDF-ens sha256, Tesseract-versjonen, traineddata-sha256, renderinnstillingene og innstillingene for begge lesingene. Bare et eksakt treff bruker de lagrede ordene. Et avvik gir full OCR og telles i run.step1, aldri i stillhet. PDF-en hentes fortsatt ved omlesing. reader_commit settes som i dag, også når ordene kommer fra hurtigbufferen. Treff og bom telles per kjøring. Test at en lesing fra lagrede ord gir de samme tallene, status og kontrollene som en lesing gjennom Tesseract.
4. Hurtigbufferen er gitignored og ligger bare lokalt, som PDF-ene, til lisensvurderingen i 5.4. Ingen seed, eksport eller committet fil skal inneholde ordene. Test at .gitignore dekker den.

Kjøringene starter bare etter eget ja fra meg, og jeg kjører dem selv i mine egne PowerShell-vinduer. Før kjøringen: dump og backup med sha256, som i 2.5c. Krever en retting av page_kind at de 2 044 lagrede dokumentene leses på nytt, kommer den omlesingen før fasitsettet, og den fyller hurtigbufferen. Etter kjøringen: en ny dump som gjenopprettingskilde, README «Seed» oppdatert i samme commit, og ingen dump slettes.

D1 er låst: ingen endring i terskler eller typeregel. Vis ingen fingeravtrykk-resultater for orgnr i fasitsettet. Alle tall som totaler, uten orgnr. Hver rad i I/O-matrisen i spec-en skal nevne testen som feiler hvis koden fjernes. Små commits underveis. PR-en skal ha linjen «Planning documents:».
```
*Changed:* the probe came first, read-only (`6a222e5`), and the BMAD session stopped at the checkpoint. The probe showed that every rule that would bring a figure back brings back a wrong one. The issue is #49.

**11:27**: the answers to the four decisions at the checkpoint.
```
Fra meg: 1 ingen retting; proben viser at hver regel som henter tilbake et tall, henter tilbake et galt tall. Skriv det i spec-en.
2 (a), med én kontroll lagt til før fasitsettet: etter at hurtigbufferen er bygget, kjører jeg --reread av referansesettet to ganger, først med OCR (fyller hurtigbufferen), så fra hurtigbufferen. Begge skal gi nøyaktig de samme tallene, status og kontrollene som seeden har nå, og den andre skal ha bare treff. Tell treff og bom, og skriv resultatet i spec-en og PR-en. Det beviser på ekte data at hurtigbufferkoden ikke endrer det som leses. Avvik er en feil som stopper storyen før fasitsettet.
3 (a), som en merge av c0f10a0 fra story/5.1-labelled-set, ikke cherry-pick, så hashene beholdes. 15e1010 (den blinde merkingen) skal ikke med. Skriv i PR-teksten at dette er 5.1-commits tatt med uendret, og at 5.1-PR-en tar resten.
4 (b), bare 2025. Formatet med {"orgnr", "years"} er ny oppførsel: oppdater AGENTS.md, og test at en ny kjøring med flere år bare henter dokumentene som ikke er lagret.
Spec-en kan beholdes samlet. De 720 parene i labels.csv er ikke merket ennå: ingen fingeravtrykk-resultater for orgnr i fasitsettet, heller ikke i terminalen. Kjøringene starter bare etter eget ja fra meg, og jeg kjører dem selv: først dump og backup, så referansesettet to ganger, så fasitsettet. Små commits.
```
*Changed:* written into the spec (`0c57cb0`), and Story 5.1's draw merged unchanged (`7c27af8`). The control before the labelled set, the reference set read twice, was proposed by the review session.

**11:40**
```
Fra meg: (a), --reread-all <file>. Godt fanget. Vilkår: den har nøyaktig de samme reglene som --reread for nekting av orgnr, ikke erstattet, frister, stopp etter tre frister på rad og exit-kode, og forskjellen er bare at reader_commit ikke sjekkes. Test at den leser et dokument som allerede har gjeldende reader_commit, og at --reread fortsatt hopper over det. Den skal også kjøre pnpm derive etterpå, som --reread. Linje i AGENTS.md. Skriptet som sammenligner med seeden skal også telle treff og bom fra run.step1, og bare skrive totaler. Sett spec-en til ready-for-dev og fortsett med kode og tester i små commits. Kjøringene venter på eget ja.
```
*Changed:* `--reread-all` (`2db61f5`, `c460e70`). The BMAD session found that a second `--reread` at the same commit reads nothing, so the control as the review session had drafted it would have proved nothing.

**13:25**: the answers to the three findings of review pass 1 that the BMAD session put to the human (triage 2, 14 and 17), and the CPU features in the key.
```
Fra meg: 1. Ja, legg til sha256 av ocr.py som en sjette del av nøkkelen, lest fra modulfila når kjøringen starter, ikke en konstant, med eget navn i tellingen når den er ulik. Test at en endret ocr.py gir bom med den delen navngitt, at en uendret gir treff, og at sletting av sjekken får en test til å feile. Oppdater spec-en (i Spec Change Log, med dato og meg som beslutningstaker), AGENTS.md og den tekniske notatet. 2. Behold ingest med skrivebeskyttet tilkobling, ingen migrasjon: reader er rollen nettsiden bruker, og skal ikke se run-skjemaet. 3. 36b6117 blir på branchen og går inn med PR-en. Si det i én linje i PR-teksten. CPU-funksjonene i nøkkelen godtar jeg, siden hurtigbufferen er lokal. Kjør hele testsuiten, så åpner du PR-en med «Planning documents:»-linjen. Kjøringene venter på mitt eget ja.
```
*Changed:* `ocr_code_sha256` in the key (`ac61135`) and the decisions in the spec (`f1eb27b`). PR #50 was opened.

**13:41**
```
Fra meg: CI er grønn. Ja til kjøringene. Ta dumpen og backupen nå med sha256, som i 2.5c, og vis meg stiene og hashene. Gi meg så kommandoene for de to kjøringene av referansesettet, med sjekken etter hver, og keep-awake-kommandoen. Jeg kjører dem selv i egne vinduer. Mens en kjøring går, rører du ikke ingest/, databasen eller Docker, og du committer ingenting som endrer ingest/, fordi det endrer reader_commit. Fasitsettet starter jeg først når begge sjekkene har gitt exit 0, og etter mitt eget ja.
```
*Changed:* the dump `.local/document-tables-before-2.5d-runs/` and its backup. The human ran the first proof in their own windows: runs 1242 and 1243.

**15:11**
```
Fra meg: Begge kjøringene av referansesettet er ferdige, og du kan røre ingest/ igjen. Resultat: run 1242 (--reread) og 1243 (--reread-all) leste 97 av 97, 0 feilet og 0 ikke erstattet, 87 avstemt og 10 ikke avstemt, og ga 0 treff og 97 bom «absent» hver. pnpm analysis:seed-documents ga exit 0 etter begge: 97 dokumenter og 194 kolonner er like seeden, og alle er lest av ac61135. --cache-proof ga exit 1 med «0 hits of 97 read» og «97 absent, must be 0». OCR ga altså samme tall tre ganger, men hurtigbufferen traff aldri.

Review-sesjonen fant årsaken: data.brreg.no legger en ny tilfeldig /ID [<…> <…>] i PDF-ens trailer ved hver henting. Ellers er bytene like, sjekket på tre dokumenter fra referansesettet hentet to ganger hver, og hver PDF har nøyaktig én /ID. Derfor gir pdf_sha256 av rå bytes alltid bom «absent», og .local/ocr-cache/ har nå 194 oppføringer for 97 dokumenter.

Retting: nøkkelen og filnavnet bruker sha256 av PDF-en med /ID-arrayen erstattet av en fast verdi. Er det ikke nøyaktig én /ID, er det ingen treff, og bommen telles med årsaken navngitt, aldri stille.

Tester: to PDF-er som bare har ulik /ID, gir samme nøkkel og treff. Én endret byte et annet sted gir bom. Null eller to /ID gir bom med årsak. Fjernes normaliseringen, skal en test feile.

Skriv det inn som en API-felle i docs/data-sources-brreg.md og under «Known API traps» i AGENTS.md, med dato. Føy det til Spec Change Log, med dato og meg som beslutningstaker, siden det endrer nøkkelen jeg bestemte. Før kjøringene 1242 og 1243 inn i spec-en og PR-en som det første forsøket på beviset, mislykket, med tellingene over. Si i sesjonsfila og ai-log at review-sesjonen fant feilen i den ekte kjøringen, og at testene ikke kunne fange den fordi de bruker samme bytes. Hold de gamle oppføringene i hurtigbufferen utenfor. De treffer aldri, og jeg sletter ikke noe nå. Kjør hele testsuiten og push. Gi meg så de samme to kjøringene på nytt med sjekkene. De starter etter mitt ja.
```
*Changed:* the review session found the defect, and the key now hashes the PDF with its `/ID` array fixed (`df34a2d`, `f8e0d1e`). The trap is in `AGENTS.md` and `docs/data-sources-brreg.md` (`951c24b`), and the failed proof is in the spec and the session file (`2f4e3f5`, `53c3fd6`).

**17:09**
```
Fra meg: Beviset er bestått. Run 1410 (--reread, OCR) tok 38 min med 0 treff og 97 bom «absent», og pnpm analysis:seed-documents ga exit 0. Run 1411 (--reread-all) tok 2 min 30 s med 97 treff, 0 bom, 0 uten brukbar /ID og 0 skrivefeil, og --cache-proof ga exit 0. Begge leste 97, med 0 feilet, 0 ikke erstattet og 0 tapte tall, og 87 avstemt og 10 ikke avstemt. Alle 97 er lest av df34a2d. Før det inn i spec-en og PR-en som det andre, beståtte forsøket. Review-sesjonen har sjekket tellingene mot run.step1.

Ja til fasitsettet. Før jeg starter: ta en ny dump og backup med sha256 av de tre tabellene, slik at gjenopprettingspunktet er nøyaktig. Kjør pnpm analysis:document-run before-2.5d. Commit dette, push, og gi meg kommandoen for fasitsettet. Etter kjøringen skriver du bare totaler, ingen fingeravtrykk eller type per orgnr i fasitsettet, heller ikke i terminalen. Mens kjøringen går, rører du ikke ingest/, databasen eller Docker, og du committer ingenting.
```
*Changed:* the passed proof in the spec, and the dump before the labelled set (`b4b5ee7`); the counts before the run (`90175c9`). The human then ran run 1412.

**22:01**
```
Fra meg: Fasitkjøringen er ferdig. Run 1412 (--documents) gikk fra 18:22 til 22:55. 845 listet og 0 nektet. 104 var allerede lagret for 2025. 741 ble lest, med 0 feilet, 0 OCR-feil og 0 asked_not_listed. Av de 741 ble 690 avstemt, 45 ikke avstemt og 6 ikke lest ut. Lagrede dokumenter for de samme selskapene ble avstemt på nytt: 448 avstemt og 39 ikke avstemt. Hurtigbufferen ga 741 bom «absent», 0 uten /ID og 0 skrivefeil. Alle 741 er lest av df34a2d. Dokumenter: 2 044 → 2 785. Fingeravtrykk: 1 856 → 2 537. Review-sesjonen har sjekket dette mot run.step1. Gjør resten nå:
1. pnpm analysis:document-run after-2.5d.
2. Ny dump .local/document-run-2.5d/ med backup og sha256, og README «Seed» oppdatert i samme commit.
3. Seed-eksporten med de ni stegene fra 2.5c, fra allow-lista. Ingen rader fra fasitsettet utenfor allow-lista skal havne i seed/.
4. Før totalene inn i spec-en, sesjonsfila og PR-en.
5. Bare totaler, ingen orgnr, type eller fingeravtrykk per selskap i fasitsettet, heller ikke i terminalen.
Slett ingen dump. Kjør hele testsuiten, push, og si fra når CI er grønn. Da lager review-sesjonen et utkast til reviewen.
```
*Changed:* the counts after the run (`ee35396`), the new restore source in README "Seed" (`a1edd4c`), the seed (`eadadab`), the totals in the spec (`baec193`), and three step-1 tests deferred (`cc2446a`).

**2026-11-08 08:07**
```
Fra meg: Review-sesjonen har sjekket dumpene, databasen, seed-commiten og CI, og alt stemmer. Utsettelsen av de tre stegtestene godtar jeg. Push sesjonsloggen 87a5d5d, så den kommer med i PR-en. Reviewen min kommer på GitHub, og så merger jeg når CI er grønn.
```
*Changed:* the session log `87a5d5d` was pushed to the PR.

### Prompts to the review session

- `okei, gi meg prompt` (11-07): the review session drafted the 11:04 prompt for Story 2.5d.
- Pastes of the BMAD session's output at the checkpoint, after the build and after the PR (11-07): the review session checked them against the code and the branch, and drafted the 11:27, 11:40 and 13:25 prompts. It recommended a sixth key part for `ocr.py`, because stored words would otherwise survive a change to `read_tsv`, and it recommended keeping `reader` away from schema `run`.
- `hva skal jeg nå?`, `Sånn?`, `da har jeg begynt denne i nytt vindu: …`, `når skal jeg kjøre denne …`, `Skal jeg holde dette vinduet åpent mener du?`, `Har kjøringen da startet?` and `Nå kjører den?` (11-07): the review session gave the commands for each run and confirmed from `run.step1` that it had started.
- `sjekk`, `nå`, `hvordan ligger vi an nå`, `okei, kan du se hvor lang tid kjøring 2 har brukt nå`, `ferdig nå?` and `kan du sjekke` (11-07): the review session followed the runs in the database. Following the second run of the first proof, it saw about 20 seconds per document and new cache entries instead of hits. It compared the stored keys, then fetched three reference documents twice each and found that the register writes a new random `/ID` on every fetch.
- `ci er grønn`, `post review` and `merget` (11-08): the review session confirmed CI, posted the review and did the housekeeping on `main`.

### Result

The labelled set's 2025 documents are read: 845 listed, 104 already stored, 741 read and none failed, of which 690 reconciled, 45 did not and 6 could not be read out. Documents went from 2 044 to 2 785, and fingerprints from 1 856 to 2 537. The OCR word cache is proven on real data: the reference set took 38 minutes by OCR and 2 min 30 s from the cache, with 97 hits of 97 and the same figures, status and checks as the seed. The first proof failed with 0 hits, because the cache was keyed on the raw PDF bytes, and `--cache-proof` caught that with exit 1. The tests could not have caught it, because they read the same bytes twice.

### Checks before merging

The review session checked these against `run.step1`, the database and the dumps:
- runs 1242, 1243, 1410, 1411 and 1412 and their counts;
- the `/ID` fix on three reference documents fetched twice each, with the raw bytes different and the key equal;
- the dumps' sha256 against their backups, and the counts after the restore;
- with a CSV parser, that the seed commit `eadadab` changes only `reader_commit` and `read_at` of the 97 reference documents.

CI was green on `87a5d5d`. At the human's request (`post review`), the review session posted the GitHub review with six line comments. The PR was merged at 08:21 UTC on 2026-11-08 as `a5476b1`.

## Story 2.6a: the register text classification reads (#52, PR #53)

Every `Fra meg:` prompt below was drafted by the review session and pasted by the human, who made the decisions in it. Results for the labelled set are not given: its 720 pairs are not labelled yet.

### Prompts to the BMAD session

**2026-11-08 08:58**: the answers at Story 2.6's checkpoint, where 2.6a was split out. The prompt that opened Story 2.6 belongs to that story's section.
```
Fra meg: 
1. Ja til «uklart». Det er ikke en femte type: BUSINESS_TYPES står fast, skjemaet er de fire pluss avstå, og det lagres uten type, som fingeravtrykkets null. Det telles for seg i run-recorden, og andelen skal med i 5.2. Rett AC-en i epics.md.
2. Ingen --include-labelled. Full kjøring gjøres først etter at jeg er ferdig med å merke de 720 parene, og da er de 845 med som alle andre. Før det er 300-prøven utenfor fasitsettet den eneste ekte kjøringen. Den trenger eget OK og skal ikke inn i seeden.
3. Bare AS. seed:export-sperren gjelder bare AS-selskaper i dekket næring, og ikke-AS skal aldri stå som pending. Rett «all 62.100» til AS i FR-73, tekniske notat og PRD.
4. Ja, skill ut 2.6a (tekstfeltene, migrasjon, parser, seed-re-eksport) med eget issue, egen story i epics.md og egen PR. Si hvor mye company.csv vokser.

Seeden: jeg trekker tilbake allow-list-utgangspunktet. FR-73 setter lisensporten bare på fingeravtrykk, og klassifiseringene er NLOD-tekst. Etter full kjøring får seeden alle AS i 62.100, som FR-73 sier. Det eneste vilkåret er blindingen, og den er oppfylt når merkingen er ferdig. Derfor skal ikke tekniske notat, PRD og FR-73 skrives om på dette punktet. 2.6-PR-en holdes åpen til full kjøring og seed er gjort.

Bygg 2.6a først. Stopp før --companies-only og gi meg kommandoen. Jeg kjører den selv. Blindingen og reglene fra forrige melding gjelder fortsatt. Ingen modellkall før jeg har sagt OK til akkurat den kjøringen.
```
*Changed:* Story 2.6a got its own issue (#52), epics story and spec (`6a3f42c`); columns, parser and docs followed (`a5bc619`, `556379a`, `ce45e0d`), and the review fixes (`e5295f5`). The review session had withdrawn the human's earlier starting point that only allow-listed companies could be stored, because FR-73 gates only fingerprints.

**09:13**: the answer to whether text is stored for every company or for an AS only, and three findings by the review session.
```
Fra meg: Bare AS. Andre organisasjonsformer skal ha aktivitet og vedtektsfestet_formaal NULL, også hvis et selskap slutter å være AS og hadde tekst fra før. Tell hvor mange som hoppes over i run.step1, aldri stille, og test begge deler. Grunnen er den samme som for ENK-kommunen i docs/data-sources-brreg.md: offentlig i registeret, men ikke noe Peerless skal samle uten at noe bruker det.

Tre ting til i samme PR:
1. Rett de tre testene i test_documents_run.py nå. Årsaken står i deferred-work.md: de bruker et ekte orgnr som nå har et lagret dokument, og vi utsatte dem til neste story som endrer ingest/, altså denne. Bruk et gyldig orgnr som aldri er lagret, som foreslått der, og lukk oppføringen.
2. seed:export alene virker ikke, fordi den lokale databasen har 2 688 dokumenter utenfor allow-lista. Følg steg 3–9 fra 2.5c: sjekk at .local/document-run-2.5d/ fortsatt er lik radene i databasen, kontrollert sletting i én transaksjon, derive, seed:export i egen commit, pnpm seed to ganger med uendret re-eksport, gjenoppretting og derive. Vis tellingene. Ingen dump slettes.
3. Skriv i PR-en at reader_commit nå flytter seg fra df34a2d uten at tallene endres, at analysis:seed-documents derfor feiler på «current reader» til neste omlesing, og at ingen omlesing trengs for dette.

Kjør hele testsuiten, også pnpm lint, og commit i små steg. Så gir du meg kommandoen for --companies-only. Jeg kjører den selv. Ingenting pushes før seeden er med.
```
*Changed:* the AS rule (`ab27ed0`), the three tests on an orgnr no run stores (`f10ccf6`, `1eeb878`) and the deferred entry closed (`aa57ab0`). Without point 2, `seed:export` would have refused the local database. The human then ran `--companies-only`: run 1708.

**14:19**
```
Fra meg: --companies-only er ferdig, run 1708: 17 802 oppdatert, 81 ikke i bulkfila, 7 475 uten tekst fordi de ikke er AS, 0 feilet. Review-sesjonen har sjekket: 10 327 AS med begge tekstene, 0 andre former med tekst, 2 785 dokumenter, 5 556 kolonner og 2 537 fingeravtrykk.

Gå videre med seeden etter steg 3–9 fra 2.5c, slik du fikk beskjed om. Dump og backup med sha256 først. Sjekk at .local/document-run-2.5d/ er lik radene i databasen. Slett i én kontrollert transaksjon, kjør derive, kjør seed:export i egen commit, kjør pnpm seed to ganger med uendret re-eksport, gjenopprett og kjør derive. Etterpå skal det være 2 785 dokumenter, 5 556 kolonner, 2 537 fingeravtrykk og fortsatt 10 327 AS med tekst. Ingen dump slettes.

Les diffen i seed/demo/company.csv kolonne for kolonne før du committer. Forventet: de to nye kolonnene, search_fields_read_at på 17 802 rader, 28 endrede kommuner (nummer og navn), og 28 rader der naeringskode1_beskrivelse blir tom fordi bulkfilas kode ikke er den lagrede (code_differs 29). Ingen av dem er på allow-lista. Alt annet som endrer seg, er en feil: stopp og si fra. Skriv dette i PR-en. Sjekk også at søket tåler en tom beskrivelse, og navngi testen som viser det.

Til spec-en for 2.6: 2 236 av 10 327 AS har identisk aktivitet og vedtektsfestet_formaal. Send teksten bare én gang i de tilfellene, og la kostnadsanslaget regne med det. Ingen modellkall.

Kjør hele testsuiten etterpå, også de to seed-testene og pnpm lint. Vis meg resultatene og tellingene. Ikke push før jeg sier fra.
```
*Changed:* the seed alone in `c6d990e`, the seed test's column list (`c023e7c`), the sequence in the spec and the session file (`110ba8d`), and identical text sent once in Story 2.6's spec (`1c9c70e`, still on that branch). The review session named the expected diff of `company.csv` before the BMAD session read it, and the comparison found nothing else.

**14:34**
```
Fra meg: Review-sesjonen har sjekket seed-commiten, tellingene, backupen og PR-teksten, og alt stemmer. Du kan pushe story/2.6a-company-text-fields og åpne PR-en med teksten du har skrevet. Identisk tekst under vedtektsfestet_formaal er greit.

Si fra med PR-nummeret når den er åpen. Ikke merge. Ikke start på 2.6 før 2.6a er merget, og ingen modellkall.
```
*Changed:* the branch was pushed and PR #53 opened.

**14:38**
```
Fra meg: Ja, push sesjonsloggen til PR-en, AGENTS.md krever det på en story-branch. Ingen andre endringer. Ikke merge, og ikke start på 2.6.
```
*Changed:* the session log `9023435` was pushed to the PR.

### Prompts to the review session

- `kan vi starte med 2.6 før denne De 720 parene i labels.csv må merkes før Story 5.2. …`, and `hvor mye koster det da? …` (11-08): the review session drafted the prompt that opened Story 2.6. The human's condition, `ikke kjør noe før jeg vet kostnadsanslag ved en kjøring og har sagt OK`, became a rule in it: no model call without an OK for that run.
- Pastes of the BMAD session's output at the Story 2.6 checkpoint and after the 2.6a build (11-08): the review session checked them against the branch and the database, recommended AS only, found the cause of the three failing tests in `deferred-work.md`, and pointed out that a bare `seed:export` would be refused. It drafted the 08:58 and 09:13 prompts.
- `okei limt inn i powershell og kjører nå? Hvor lang tid?` and `ferdig nå` (11-08): the review session confirmed the run had started and checked run 1708 and the counts. It found the 2 236 companies with identical text and the 28 changed municipalities and descriptions, by comparing the old seed with the database, and drafted the 14:19 prompt.
- A paste of the BMAD session's report after the seed (11-08): the review session checked the seed commit, the counts, the backup and the PR text, and drafted the 14:34 prompt.
- `ci er grønn`, `post review` and `merget` (11-08): the review session confirmed CI, posted the review and did the housekeeping on `main`.

### Result

`register.company` has `aktivitet` and `vedtektsfestet_formaal` for an AS only: 10 327 AS have both texts and no other form has any. The seed carries them. Run 1708 updated 17 802 companies, left 81 not in the bulk file untouched and did not store text for 7 475 that are not an AS.

### Checks before merging

The review session checked these against `run.step1`, the database and the seed files:
- run 1708 and its counts;
- that `c6d990e` changes only `company.csv` and `manifest.json`, and that no labelled-set row entered the seed;
- the counts after the restore, and the backup's sha256 against the dump;
- the 28 changed municipalities and 28 emptied descriptions, none on the allow-list.

CI was green on `9023435`. At the human's request (`post review`), the review session posted the GitHub review with seven line comments. The PR was merged at 14:49 UTC on 2026-11-08 as `1d1eaf2`.

## Story 2.6: classification, funnel stage 5 (#51, PR #54)

Every `Fra meg:` prompt below was drafted by the review session and pasted by the human, who made the decisions in it. Results for the labelled set are given as totals only.

### Prompts to the BMAD session

**2026-11-08 08:29**: the prompt that opened Story 2.6.
```
/bmad-build Story 2.6: klassifisering, steg 5 (epics.md, Story 2.6). Hent main først (9d43524). Opprett issuet og branchen.

Stopp ved sjekkpunktet før du endrer kode, og vis meg:
(a) hva som sendes til modellen, kategorisettet og responsskjemaet;
(b) hvor mange selskaper som skal klassifiseres, hvor mange som er no_text, og et kostnadsoverslag for én full kjøring;
(c) hvordan test-modus med lagret output virker, så en fersk klone kjører uten nøkkel;
(d) hva seeden skal inneholde. Den tekniske notatet sier AI-klassifiseringer for hele 62.100, men regelen vår er ingen type for selskaper utenfor allow-lista i repoet, og merkingen av fasitsettet er ikke ferdig. Mitt utgangspunkt er bare allow-listede selskaper til merkingen og lisensvurderingen i 5.4 er gjort. Hvis det gjør et plandokument feil, sier du hvilket og retter det i samme PR;
(e) om en endret prompt gjør at alle selskaper må klassifiseres på nytt, og hva det i så fall koster.

Modell og kostnad: utgangspunktet mitt er claude-haiku-5-5 med batch-API-et. Overslaget lages uten et eneste modellkall, ut fra den faktiske lengden på prompten og på beskrivelsene til et utvalg utenfor fasitsettet, med prisen du oppgir og datoen for den. Vis det som tokens inn, tokens ut (med tenkingen regnet med, og et høyt anslag i tillegg) og dollar, både for hele 62.100 og for bare AS. Etter mitt OK til overslaget kan du be meg om å kjøre en prøve på noen hundre selskaper utenfor fasitsettet for å måle det faktiske tokenforbruket. Da oppgir du også hva prøven koster.

Ingen modellkall, verken prøve eller full kjøring, før jeg har sett kostnadsanslaget for den kjøringen og sagt OK. Dette gjelder hver kjøring for seg. Nøkkelen setter jeg selv, og den skal aldri stå i en commit eller i en logg. Jeg kjører selv de ekte kjøringene.

Blinding: de 720 parene i labels.csv er ikke merket. Ingen klassifisering eller fingeravtrykk per orgnr for de 845 selskapene i analysis/labelled-set/document-run.json, heller ikke i terminalen, spec-en, PR-en eller ai-log. Bare totaler. Prompten og kategoriene skal ikke prøves ut eller justeres på disse selskapene, og du skal ikke åpne labels.csv eller labels-blind.csv. Eksempler og testdata kommer fra andre selskaper.

Ingen dump slettes. .local/document-run-2.5d/ er gjenopprettingskilden etter seed. Hver rad i I/O-matrisen skal nevne testen som feiler hvis koden fjernes. Små commits. PR-en skal ha linjen «Planning documents:».
```
*Changed:* issue #51, the branch and the draft spec with these decisions (`70d3187`). At the checkpoint the register text was found missing, and Story 2.6a was split out; its prompts are in the section above. The cost rule (no model call without an OK for that run) and the blinding rule held for the whole story.

**14:53**, after Story 2.6a was merged.
```
Fra meg: 2.6a er merget. Hent main (a71eb51) og oppdater story/2.6-classification-stage-5 med den. Fortsett Story 2.6 etter svarene jeg allerede har gitt ved sjekkpunktet, og med teksten sendt én gang der feltene er like.

Reglene står: ingen modellkall før jeg har sett kostnadsanslaget for den kjøringen og sagt OK, hver kjøring for seg. Nøkkelen setter jeg selv, og den skal aldri stå i en commit eller i en logg. Jeg kjører de ekte kjøringene selv. Ingen klassifisering eller fingeravtrykk per orgnr for de 845 selskapene i fasitsettet, bare totaler. Ikke åpne labels.csv eller labels-blind.csv.

Bygg og test uten nøkkel, med lagret output. Stopp før 300-prøven og vis meg anslaget for den. Små commits. Ingen push før jeg sier fra.
```
*Changed:* the branch was brought up to date with `main`, and the build followed: the SDK pinned (`d51dee9`), the table and the run record (`9965de9`), stages 4 and 5 (`370c6ce`), `pnpm classify` (`c486873`), the seed and `run.step2` (`d674075`), and docs (`ce3b80b`). The BMAD session stopped before the sample with an estimate.

**15:22**, the OK to the first sample.
```
Fra meg: OK til 300-prøven med --max-usd 0.20. Jeg setter nøkkelen og kjører den selv. Du kjører ikke pnpm classify igjen med noe annet enn --plan, uansett flagg. Det gjelder også kjøringer du regner med stopper av seg selv. Ikke rør databasen eller koden mens prøven går.

Når jeg sier at den er ferdig: logg batch-ID-en rett etter innsending, før raden skrives til databasen, så en stopp der ikke mister en betalt batch. ID-en navngir ingen selskaper. Legg til en test og oppdater issue #51. Full kjøring venter på at merkingen er ferdig og på eget OK.
```
*Changed:* the human ran run 14 himself. The BMAD session had run `pnpm classify` with a $0.01 cap without an OK for that run; nothing was sent, and this prompt limited it to `--plan`.

**15:35**, after run 14.
```
Fra meg: Prøven er ferdig: run 14, 300 sendt, 0 feilet, 186 154 tokens inn og 16 827 ut, omtrent $0,0135. Fordeling: produkt 126, konsulent 56, forhandler 2, annet 53, uklart 63. Review-sesjonen har sjekket at ingen av de 300 er i fasitsettet.

1. Gjør det du lovet: logg batch-ID-en rett etter innsending, før radene skrives, legg til testen og oppdater issue #51.

2. Prompten ser ut til å bruke produkt for lett. «Utvikling og programmering av software» og «Konsept- og programvareutvikling» ble produkt, men teksten viser ikke at selskapet selger egen programvare. Stram inn slik at utvikling av programvare alene ikke er nok til produkt: teksten må vise et eget produkt som selges, ellers uklart hvis den ikke viser hvordan selskapet tjener penger. Bruk bare de 300 i prøven som grunnlag, aldri de 845. Vis meg den nye prompten, hvor mange av de 300 du venter blir endret, og anslaget for en ny prøve med --reclassify-stale. Stopp der.

Ingen kjøring uten nøkkel-OK fra meg. Du kjører bare --plan. Full kjøring venter på merkingen og eget OK.
```
*Changed:* the batch id is logged before any row is written (`2a3bb91`, with a test), and the BMAD session proposed tighter categories.

**15:36**, sent while the BMAD session was still working on 15:35, as an addition to its point 2.
```
Fra meg: Tillegg til punkt 2. Bruk disse grensene i prompten:

- produkt: teksten navngir eller beskriver konkret et eget produkt som selges eller leies ut, for eksempel en plattform, et dataspill, en lisens eller et abonnement. Utvikling av programvare alene er ikke nok.
- konsulent: rådgivning, konsulenttjenester, utvikling for kunder eller utleie av folk.
- forhandler: videresalg av andres produkter.
- annet: drift, hosting, holding eller noe som ikke er noe av det over.
- uklart: bare generelle ord som «programvareutvikling», «IT-tjenester» eller «digitale tjenester og produkter», eller flere virksomheter sidestilt uten at én er hovedsaken.

Blandede tekster: det som står først og er konkret gjelder hvis resten kommer etter «samt» eller lignende. Sidestilte virksomheter gir uklart.

Prompten skal ikke inneholde selskapsnavn. Eksempler bare fra de 300 i prøven, aldri fra de 845. Vis meg den endelige prompten, hvor mange av de 300 du venter endres, og anslaget for en ny prøve. Stopp der.
```
*Changed:* these limits, with the human's answer at 15:40, became the prompt's categories (`47d4675`).

**15:40**, the human's answer to the proposed prompt.
```
Fra meg: Punkt 4: begrens produkt til programvare. Bruk «a software product of the company's own that is sold or rented out, such as a platform, a computer game, a licence or a subscription». Fysiske produkter blir annet.

Legg «utvikling og salg av programvare» og «selge varer og tjenester innen programvare» til i uklart-listen, så de svarene blir stabile.

Punkt 1–3 er greit: uklart er riktig for generelle tekster, og andelen rapporteres i 5.2.

Commit prompten, kjør testene og --plan, og gi meg den endelige kommandoen. OK til én ny prøve på de samme 300 med --reclassify-stale og --max-usd 0.20. Den kjører jeg selv. Etterpå står prompten fast til full kjøring, og den endres ikke etter at fasitsettet er målt.
```
*Changed:* the prompt was committed (`47d4675`) and the spec said when it stands (`57d7bb4`). The human ran sample run 17 himself.

**21:12**, after run 17.
```
Fra meg: Prøve 2 er ferdig (run 17, prompt 2810d26aa8dc): 300 sendt, 0 feilet, produkt 45, konsulent 45, forhandler 0, annet 47, uklart 163. 234 754 tokens inn, 15 171 ut, ca. $0,0155.

Det er strengere enn du ventet (produkt ~75, uklart ~140). Review-sesjonen leste uklart-tekstene: anslagsvis 20–25 av de 163 beskriver eget programvareprodukt konkret ("utvikling og salg av programvare for X"), og modellen svarer ulikt på nesten like tekster. Jeg lar prompten stå som bestemt: uklart tar ingen ut av gruppa, og andelen måles i Story 5.2.

Gjør dette, og ikke noe mer:
1. Før resultatet og denne avgjørelsen inn under Spec Change Log i spec-en for 2.6, med dato og at funnet kom fra review-sesjonen. Kun totaler, og egen commit på branchen.
2. Kjør pnpm classify --plan --all (ingen nøkkel, skriver ingenting) og gi meg kostnadsanslaget for full kjøring.

Ikke endre prompten. Ikke start full kjøring: den venter på at merkingen er ferdig og på min OK.
```
*Changed:* the finding and the decision went into the spec's change log (`1c30dd2`), and `--plan --all` gave the estimate for the full run: $0.73 central, $5.81 ceiling.

**2026-11-13 18:22**, after full run 18, with an addition on Bård Pettersen's PRD feedback pasted in the same message.
```
Fra meg: Full kjøring er ferdig (run 18, prompt 2810d26aa8dc, claude-haiku-5-5, 9 min): 10 326 sendt, 0 feilet, produkt 1 315, konsulent 1 699, forhandler 43, annet 1 379, uklart 5 890 (57 %), no_text 45. 8 069 842 tokens inn, 530 218 ut, ca. $0,54. Ingen rader er pending, failed eller sample. Review-sesjonen har sjekket run.step2 og tabellen.

Fullfør Story 2.6:
1. Før run 18 inn i spec-en og session-fila (kun totaler).
2. Seed-sekvensen som i 2.5c, steg 3–9: dump og backup med sha256, sjekk .local/document-run-2.5d/ mot databasen, slett rader utenfor allow-listen i én sjekket transaksjon, pnpm derive, pnpm seed:export i egen commit, pnpm seed to ganger med uendret re-eksport, gjenopprett .local/document-run-2.5d/, pnpm derive. Klassifiseringene går i seed slik spec-en sier. Rapporter hvor mange klassifiseringsrader seeden fikk, og tallene etter gjenoppretting (forventet 2 785 dokumenter, 5 556 kolonner, 2 537 fingeravtrykk og 10 371 klassifiseringsrader). Ingen dump slettes.
3. Kjør hele suiten med test:db og e2e.
4. Når alt er grønt: push branchen og åpne PR-en med "Planning documents:"-linje og lenke til session-fila. Gi meg PR-nummeret.

Blindingen gjelder fortsatt: ingen klassifisering eller fingeravtrykk per orgnr for de 845 i fasitsettet, hverken i terminal, spec, PR eller ai-log. Bare totaler. Ikke åpne labels.csv, labels-blind.csv eller labels-revenue-model.csv. Ikke kjør pnpm classify igjen.


Fra meg, tillegg til 2.6: Bård Pettersen har lagt tilbakemelding på PRD-en i main (prds/prd-Peerless-2026-09-25/tilbakemelding-prd.md). To punkter hører hjemme i 2.6-PR-en, siden 2.6 har avgjort dem:
1. FR-11: list kategoriene modellen svarer med (produkt, konsulent, forhandler, annet og avståelsen uklart, som lagres som classified uten type), og at et svar utenfor settet lagres som failed og telles i run.step2. Lag konsekvenser som kan testes, og pek på testene.
2. §8 Cost: det faktiske tallet fra run 18 (10 326 selskaper, ca. $0,54, Batch API, kjøres på nytt bare ved endret tekst, prompt eller modell).
Skriv det som regel og konsekvenser, ikke historikk, og legg historikken i .memlog.md med en (change)-linje. Resten av tilbakemeldingen tar vi etter 2.6.
```
*Changed:* run 18 in the spec (`9b7eb53`), FR-11 and §8 Cost (`c0acc0c`), the seed (`77b8813`), the fixes the BMAD session found in the seed sequence (`869a82c`, `4af1694`, `8045ca1`), the docs (`e763091`) and PR #54.

**18:51**: pasted before the review was posted, so the BMAD session found no review and changed nothing.
```
Fra meg: Review på PR #54 er postet. Gjør dette, og ikke noe mer:
1. Rett blinding-påstanden i docs/ai-log.md (linje 825), PR-teksten og session-fila som foreslått i linjekommentaren. Seedens classification.csv har alle 845 selskapene i fasitsettet. Det er riktig at de er der, men teksten skal si det. Merkingen var ferdig før run 18, og den andre merkeren får ikke se fila.
2. Før de to andre kommentarene inn i deferred-work.md som egne punkter med lenke til kommentaren: tokens for feilede svar, og prøverader i forespørselsstien.
3. Oppdater session-fila med review-funnene, med hvem som fant hva (review-sesjonen), og hva som ble rettet eller utsatt.
Én commit for rettingen og én for dokumentasjonen. Push, og si fra når CI er grønn. Ikke merge.
```
*Changed:* nothing; see the next prompt.

**18:53**, after the review was posted.
```
Fra meg: Reviewen er postet nå (https://github.com/IBE160-2026/G97-meinich/pull/54#pullrequestreview-5896391765). Gjør de tre punktene fra forrige melding:
1. Blinding-påstanden: ordlyden står i kommentaren på docs/ai-log.md:825 (https://github.com/IBE160-2026/G97-meinich/pull/54#discussion_r4567327631).
2. deferred-work.md:
   - tokens for feilede svar: https://github.com/IBE160-2026/G97-meinich/pull/54#discussion_r4567327638
   - prøverader i forespørselsstien: https://github.com/IBE160-2026/G97-meinich/pull/54#discussion_r4567327641
3. Session-fila med funnene, kreditert review-sesjonen.
Én commit for rettingen og én for dokumentasjonen. Push, og si fra når CI er grønn. Ikke merge.
```
*Changed:* the blinding claim corrected (`b9f928a`) and two findings deferred, with the review in the session file (`c47b951`).

### Prompts to the review session

- `ikke kjør noe før jeg vet kostnadsanslag ved en kjøring og har sagt OK` (11-08, in the 2.6a section): the rule every model run in this story followed.
- `hvordan finner jeg nøkkelen? …`, `står at max abbonnement inkluderer 100 USD i mnd` and the following questions (11-08): the review session explained the API credit included in the plan, where the key goes, and that it stays in `.env`. The key was saved in `.env.example` by mistake; the human restored that file before any commit, and the review session checked that the key is in no commit on any ref.
- `limt inn til BMAD - men føler vi må ha det mer klart ja` (11-08): the review session drafted the 15:35 and 15:40 prompts after reading run 14's answers on the 300 sample companies only.
- `svart igjen:` with run 17's output (11-08): the review session read the `uklart` texts, found that an estimated 20-25 of 163 describe a product of the company's own, and recommended letting the prompt stand. The human did (21:12).
- `okei så må først bli ferdige med labels` (11-08) to `vi brukte her Chat GPT sin modell til å fylle ut. …` (11-11): the labelling of the 720 pairs, which the full run waited for. That exchange belongs to Story 5.1 and goes in its section.
- `okei, så nå kjører vi full batch kjøring?` (11-11): the review session checked the branch, the database and that no batch was pending; the human had already started run 18.
- `Se svaret:` with run 18's output, and `Først se at sensor har pushet noe som jeg må pulle` (11-13): the review session checked run 18, brought `main` up to date with Bård Pettersen's two commits, summarised his PRD feedback and drafted the 18:22 prompt's addition.
- The BMAD session's report on PR #54, `post review` and `merget` (11-13): the review session reviewed the PR, posted the review at the human's request and did the housekeeping on `main`.

### Result

Every AS in `62.100` with text is classified from its register text by `claude-haiku-5-5` through the Batch API: run 18 sent 10 326, 0 failed, `produkt` 1 315, `konsulent` 1 699, `forhandler` 43, `annet` 1 379, `uklart` 5 890 (57 %), and 45 had no text; about $0.54. Funnel stages 4 and 5 combine the fingerprint and the text, and the seed holds the 10 371 rows.

### Checks before merging

The review session checked these against `run.step2`, the database, the seed and the code:
- runs 14, 17 and 18, and that neither sample held a company of the labelled set;
- stages 4 and 5 for all nine combinations of the two signals;
- that the eleven tests the spec and FR-11 cite exist;
- the seed's 10 371 rows, among them the 845 of the labelled set, which the PR text had said were not there.

CI was green on `c47b951`. At the human's request (`post review`), the review session posted the GitHub review with six line comments. The PR was merged at 19:05 UTC on 2026-11-13 as `2e98a7b`.

## Story 5.1: the labelled set (#13, PR #55), with question 22 and `seed:full` on `main` (`d9fb281`…`d704fd2`, `8e69ac6`…`797429f`)

The rules, the draw and most of the labelling were done with the review session, in the worktree `.local/wt-5.1`; the BMAD session took the PR and the planning changes. Every `Fra meg:` prompt below was drafted by the review session and pasted by the human, who made the decisions in it. The labels are not given per pair.

### Prompts to the BMAD session

Before these, the 2.5d section's prompt of 2026-11-07 11:27 merged the draw's commits into Story 2.5d, so the labelled set's document run could read its list.

**2026-11-13 19:15**: question 22 on `main`, then the Story 5.1 PR.
```
Fra meg: To oppgaver, i denne rekkefølgen.

DEL 1: Q22 (PRD §11), rett på main som planarbeid. Min beslutning, på Bård Pettersens tilbakemelding (tilbakemelding-prd.md, 4.2):
- v1 leveres på demodataene (FR-73). Alt som allerede er lest, er med: dokumentene i seeden (demoselskapene og OCR-referansesettet), og de lokale dokumentene og fingeravtrykkene for fasitsettet, som Story 5.2 måler mot. Det som ikke er med i v1, er dokumentkjøringen for resten av 62.100 (alle selskaper, alle år, ca. 190 timer). Verktøyet for den finnes (pnpm ingest --documents <liste>), så den kan kjøres senere uten ny kode.
- FR-3 og FR-59 skrives om: 62.100 regnes som dekket i v1 for selskapene i seeden, målt mot fasitsettet. Andre 62.100-selskaper får trinn 1–3 og klassifiseringen, slik Story 5.4 sier.
- Nøkkeltall 7 og 8 vises som fraværende i v1, med grunn (FR-21, FR-22). Lesing av aarsverk flyttes til stage 2.
- Q22 flyttes til "Answered". Rett epics.md, den tekniske notatet, docs/key-figures.md hvis den berøres, og deferred-work.md (de to oppføringene). (change)-linje i .memlog.md.
Skriv FR-ene som regel og konsekvenser, ikke historikk. Små commits, push til main, og vis meg hashene.

DEL 2: Story 5.1-PR-en (issue #13). Branchen story/5.1-labelled-set er sjekket ut i worktreen .local/wt-5.1 og har 7 lokale commits som ikke er pushet. Arbeid der, og oppdater den med main etter del 1.
- Merkingen er ferdig. De 180 blinde parene er merket av meg. De 720 andre har to runder: første runde merket av meg, strengere enn kriteriet, og beholdt som første runde. Andre runde er én forretningsmodell per selskap (685 selskaper), fylt ut av en ChatGPT-modell som jeg har gått gjennom og godtatt. Parene regnes ut. README-en i analysis/labelled-set/ har tallene og hvorfor. Bruk tallene derfra.
- Den andre merkeren og κ er ikke oppnådd i v1. Min beslutning: det tas i stage 2. Si det i README-en under "Labelling record" som en mangel, slik FR-70 krever.
- FR-70 og Story 5.1 i epics.md sier "hand-labelled". Rett dem i denne PR-en: de blinde parene er merket av et menneske, andre runde av de 720 av en ChatGPT-modell, og κ er utsatt til stage 2. Rett også den tekniske notatets avsnitt om hva målingen hevder, hvis det sier noe annet. (change)-linje i .memlog.md.
- Session-fil for 5.1, med lenker til commitene. Ta med funnene fra review-sesjonen: den lave andelen ja i første runde og at notatene viste at sektor ble vektlagt. Ta også med beslutningene mine: beholde første runde, gå tilbake til kriteriet, og godta ChatGPT-runden.
- Push og åpne PR-en mot main med "Closes #13", "Planning documents:"-linjen og lenke til session-fila. Gi meg PR-nummeret. Ikke merge.

Ikke åpne labels.csv, labels-blind.csv eller labels-revenue-model.csv. Det du trenger, står i README-en. Ingen dump slettes, og pnpm classify kjøres ikke.
```
*Changed:* part 1 on `main`: the PRD (`d9fb281`), `epics.md` (`de07de3`), the technical note (`cb00c4c`), `docs/key-figures.md` (`1998731`) and `deferred-work.md` (`d704fd2`); the BMAD session added that the pay-level-versus-productivity view is absent too. Part 2: `main` merged into the branch (`8144423`), the shortfall and the counts in the README (`e73a3c8`), FR-70, `epics.md`, PRD §10 and the technical note (`fe34951`, `8a2a9b0`, `f3cb055`), the session file (`f317cda`, `4100f59`) and PR #55. The first point was replaced before it was pasted, after the human asked whether the document runs already made were left out of v1; they were not.

**19:27**, sent while the BMAD session was working, after the review was posted.
```
Fra meg: Reviewen på PR #55 er postet (https://github.com/IBE160-2026/G97-meinich/pull/55#pullrequestreview-5896815047). Gjør dette i worktreen .local/wt-5.1, og ikke noe mer:
1. Formuleringen "one AI's classification with another's" gjelder bare tekstlaget (trinn 5), ikke fingeravtrykket eller bransjekoden. Rett den slik kommentaren foreslår (https://github.com/IBE160-2026/G97-meinich/pull/55#discussion_r4567668083) på alle fire stedene: PRD FR-70, den tekniske notatet (linje 516), README-en for fasitsettet (linje 87) og session-fila. Kreditér funnet til review-sesjonen, og si at feilen startet i README-teksten den skrev selv.
2. Push sesjonsloggen e2d5697 til PR-en, slik AGENTS.md krever.
3. Oppdater session-fila med reviewen: funnet, hva som ble rettet, og mine to beslutninger fra kommentarene på README-en.
Én commit for rettingen og én for session-fila. Push, og si fra når CI er grønn. Ikke merge.
```
*Changed:* the wording corrected in four files (`d46ebb6`), the BMAD session's own session log pushed (`e2d5697`), and the review in the session file (`15c63f0`).

**19:27**: `pnpm seed:full`.
```
Fra meg: pnpm seed:full (FR-73, Story 5.7). Min beslutning, etter Q22: kommandoen lover ikke lenger hele datasettet.
- pnpm seed:full bygger registerdata og API-nøkkeltall for hele 62.100 (pnpm ingest), og leser dokumenter bare for selskapene i en liste brukeren gir (pnpm ingest --documents <liste>). Uten liste leser den ingen dokumenter. Den kaller ingen modell og trenger ingen nøkkel.
- Popover-teksten for "Ikke i demodataene" lover ikke lenger hele datasettet. Den sier at tallene fra årsregnskapsdokumentene bare er lest for demoselskapene i v1. Foreslå en norsk tekst, og vis den til meg før den står i EXPERIENCE.
- Rett FR-73 (både "full"-nivået og avsnittet om hva andre selskaper viser), Story 5.7 i epics.md (kriteriene om seed:full, README-teksten og popover-teksten), EXPERIENCE og den tekniske notatet der de nevner seed:full. (change)-linje i .memlog.md.
Skriv det som regel og konsekvenser, ikke historikk. Små commits rett på main, og vis meg hashene og popover-teksten.
```
*Changed:* the BMAD session paused and asked where the full dataset's classifications and explanations come from, and proposed the popover text.

**19:39**: the answer.
```
Fra meg:
1. PR #55: rett PR-beskrivelsen til samme formulering som i d46ebb6 (tekstlaget, trinn 5). Ingenting annet. Jeg merger etterpå.

2. seed:full, på main:
- Popover-teksten kan brukes som du foreslo: «Tallene fra årsregnskapsdokumentene er i denne versjonen bare lest inn for demoselskapene og sammenligningsgruppene deres. For dette selskapet sammenlignes bare nøkkeltallene fra Regnskapsregisterets API.»
- seed:full kaller aldri en modell. Klassifiseringene tas fra den committede seeden, som har alle AS i 62.100. Den som vil lage nye, kjører pnpm classify for seg selv, med nøkkel. Forklaringene fra demoseeden vises bare der den lagrede digesten stemmer med motoren for datasettet som er lastet, og ellers vises ingen, med beskjed (FR-73, AD-13). Det er ingen ny regel.
- "Runs both batch steps" i Story 5.7 betyr pnpm ingest (med dokumentliste hvis brukeren gir en) og pnpm derive. Klassifisering og forklaringer er ikke med.
Rett FR-73, Story 5.7, den tekniske notatet og EXPERIENCE i små commits rett på main, med (change)-linje i .memlog.md. Vis meg hashene.
```
*Changed:* the PR text corrected, and on `main` the PRD (`8e69ac6`), `epics.md` (`7f0cbee`), the technical note (`cdf9f23`) and EXPERIENCE (`797429f`). The BMAD session added two test requirements and the time per document to Story 5.7.

### Prompts to the review session

- `okei hva er neste steg nå` and `gjerne` (10-30): the review session wrote the sampling frame and rubric before the draw and before Story 2.5 (`737d089`, after `ja det er greit`), then the draw script and its first step (`2c21381`, `dbe2d0d`), in the worktree.
- `se nå`, `sånn - føler konsulenttjenester innen it er beskrvende nok?`, `sånn` and `behold` (10-30): the human scored the subjects' descriptions. The review session found 54 rows left empty before the last scored one and asked for them in order, proposed a sharper rule for "informative", and ran the second step (`d631915`, `c0f10a0`).
- `Okei, kan du beskrive og gi meg excel filene jeg bør jobbe på` and `kan du fylle inn det for meg?` (10-30): the review session explained the sheets and filled in only `labelled_by` and `labelled_on` for the rows the human had labelled, never a label.
- `da er labels blind ferdig` (11-01): the review session checked the 180 blind pairs and pushed them (`15e1010`).
- `kan vi starte med 2.6 før denne De 720 parene i labels.csv må merkes før Story 5.2. …` (11-08): Story 2.6 started while the 720 pairs waited, and its full run waited for them.
- `okei gi meg labels.csv så jeg kan fortsette` and `har fylt den ut` (11-09): the review session checked the format, then found the low share of `ja` against the blind pairs and, from the notes, that sector and wording had been weighed (`7b0a54f`, `ead8f8a`).
- `det kan hende jeg var litt strengere nå. …`, `ønsker det spesifikt som jeg har gjort` and `ja eller hva tenker du? Er det dumt med endring?` (11-09): the human first kept the specific labels; the review session then recommended a second round against the rubric, keeping the first.
- `okei, kan du fylle ut en ny en med din vurdering også kan jeg bekrefte eller avkrefte om ikke OK?` (11-09): the review session declined to pre-fill the labels, because the set measures a Claude model and the human would anchor on its answers, and proposed one revenue model per company with the pair labels computed (`52794dd`).
- `okei, har readme fått med seg at vi går tilbake til det vi opprinnelig ble enige om - ikke sektor nå i første omgang` (11-09): the README was corrected to say so.
- `har fylt ut nå` (11-09), then `vi brukte her Chat GPT sin modell til å fylle ut. Må være OK i denne omgang. …` and `gått gjennom og ser OK ut - noe av oppgaven er jo også basert på å bruke AI så synes det er greit` (11-11): the review session noticed from the timing and the notes that the sheet had not been filled in by hand and asked; the human confirmed it and accepted the round, and the README says so (`c799ff1`, `3a7f322`, `60ae244`).
- `1. enig 2. ok for nå - får eventuelt gjøre dette i steg 2` (11-13): the human accepted the review session's proposal for question 22 and moved the second labeller and κ to stage 2.
- `okei vent 2 sek - all den dokumentkjøringen vi har gjort skal ikke med i v1?` (11-13): the review session clarified that everything already read stays in v1 and rewrote the first point of the 19:15 prompt.
- `A (anbefalt): endre løftet. …` and `1. ja` (11-13): the human chose to change what `seed:full` promises, and asked for the review to be posted.
- A screenshot of the merge conflict (11-13): the review session merged `main` into the branch and kept both `.memlog.md` lines (`b07322c`).

### Result

The labelled set has 30 subjects and 900 pairs. The 180 blind pairs are labelled by the human. The other 720 have a first round by the human, kept as a stricter reading, and a second round by revenue model per company, filled in by a ChatGPT model and accepted by the human, which is the measure; no second labeller or κ in v1. Question 22 is answered: v1 ships on the demo data with everything already read, and `pnpm seed:full` no longer promises the full dataset.

### Checks before merging

The review session checked the README's counts against the label files as it counted them when they were committed, and that FR-70, Story 5.1, PRD §10 and the technical note say who labelled and that κ is stage 2. At the human's request (`1. ja`), it posted the GitHub review with three line comments; one wording, which had started in a README sentence the review session wrote, was corrected. The PR was merged at 19:52 UTC on 2026-11-13 as `0e21eae`.

## Questions 24 and 11, the decision rule for stage 5, and FR-27 (on `main`: `6505191`…`6f969b2`, `85cf736`)

Planning work committed straight to `main` by the BMAD session. Every `Fra meg:` prompt below was drafted by the review session and pasted by the human, who made the decisions in it.

### Prompts to the BMAD session

**2026-11-13 20:03**: question 24 alone, pasted first.
```
Fra meg: Q24 (PRD §11), rett på main som planarbeid. Min beslutning:
Grunnlaget for treff viser hvilke signaler som var med på å holde peeren i gruppa. Et signal teller bare når det gir en forretningstype både for subjektet og for peeren, altså nøyaktig når signals() i src/engine/peers.ts ikke gir null:
- fingeravtrykk og tekst → "Beskrivelse og regnskap" (✦)
- bare fingeravtrykk → "Kun regnskap"
- bare tekst → "Kun beskrivelse" (✦)
- ingen av dem → "Kun bransje og størrelse"
Fingeravtrykk uten type, uklart fra modellen og et subjekt uten type gir altså ikke grunnlag. En flagget peer får "Beskrivelse og regnskap" og taggen "✦ Usikker klassifisering". Grunnlaget avhenger av subjektet og lagres ikke, som flagget.
Rett FR-16 (fjern [NOTE FOR PM]), FR-12 og glossaret hvis de sier noe annet, flytt Q24 til "Answered", og rett Story 2.7 i epics.md (fjern forutsetningen øverst, og skriv regelen inn i kriteriet om "Grunnlag for treff", med en test per kombinasjon), epic-2-context.md (som i dag sier at enhver peer med fingeravtrykk er "Kun regnskap") og den tekniske notatet. (change)-linje i .memlog.md.
Skriv det som regel og konsekvenser, ikke historikk. Små commits rett på main, og vis meg hashene.
```
*Changed:* the PRD (`6505191`), Story 2.7 (`f0210f8`), the Epic 2 context (`7ca31ea`) and the technical note (`a284299`).

**20:04**, sent while the BMAD session was working: the three decisions together, replacing the prompt above.
```
Fra meg: Tre beslutninger, rett på main som planarbeid. Små commits, (change)-linje i .memlog.md for hver, skrevet som regel og konsekvenser, ikke historikk. Vis meg hashene.

1. Q24 (PRD §11): Grunnlaget for treff viser hvilke signaler som var med på å holde peeren i gruppa. Et signal teller bare når det gir en forretningstype både for subjektet og for peeren, altså nøyaktig når signals() i src/engine/peers.ts ikke gir null:
- fingeravtrykk og tekst → "Beskrivelse og regnskap" (✦)
- bare fingeravtrykk → "Kun regnskap"
- bare tekst → "Kun beskrivelse" (✦)
- ingen av dem → "Kun bransje og størrelse"
Fingeravtrykk uten type, uklart fra modellen og et subjekt uten type gir altså ikke grunnlag. En flagget peer får "Beskrivelse og regnskap" og taggen "✦ Usikker klassifisering". Grunnlaget avhenger av subjektet og lagres ikke, som flagget. Rett FR-16 (fjern [NOTE FOR PM]), FR-12 og glossaret hvis de sier noe annet, flytt Q24 til "Answered", og rett Story 2.7 i epics.md (fjern forutsetningen øverst, og skriv regelen inn i kriteriet om "Grunnlag for treff", med en test per kombinasjon), epic-2-context.md (som i dag sier at enhver peer med fingeravtrykk er "Kun regnskap") og den tekniske notatet.

2. Beslutningsregel for trinn 5 (Bård Pettersens tilbakemelding 4.4), før Story 5.2: Story 5.2 sammenligner "fingeravtrykk alene" med "fingeravtrykk + tekst" mot fasiten, med usikker utelatt. Trinn 5 beholdes hvis teksten øker presisjonen med minst 3 prosentpoeng og ikke senker recall med mer enn 3 prosentpoeng. Ellers slås tekstsignalet av i trakten i v1: gruppa bestemmes av fingeravtrykket alene, og ingen peer får grunnlag som hviler på beskrivelsen. Resultatet rapporteres da som at modellen ikke trengtes (§10). Regelen avgjøres på alle merkede par; de blinde parene rapporteres i tillegg for seg. Skriv regelen inn i PRD (§9 og Story 5.2s FR) og i Story 5.2 i epics.md, og si i Q11 at v1 har en beslutningsregel, ikke et kvalitetsmål.

3. FR-27: Totalkostandelen (nøkkeltall 6) har ingen retning, altså ingen gunstig kvartil og ingen persentil, fordi den er en kontroll og en rangering ville rangert driftsmarginen på nytt. Legg den til i setningen om tall uten retning i docs/key-figures.md og i FR-27, og fjern [NOTE FOR PM] i FR-27. Rett Story 3.1a i epics.md hvis den sier noe annet.
```
*Changed:* question 24 was already done with the same content; the decision rule for stage 5 in the PRD (`bca8a98`, in FR-11 and §9) and Story 5.2 (`8b08034`); total cost share with no direction in `docs/key-figures.md` (`544250c`), FR-27 (`acdc504`) and `epics.md` (`6f969b2`).

**20:07**: question 11.
```
Fra meg: Flytt Q11 til "Answered" i PRD §11. Spørsmålet var om v1 skal ha et mål eller bare måle, og det er besvart: en beslutningsregel, ikke et kvalitetsmål. (change)-linje i .memlog.md, én commit rett på main, og push den sammen med loggcommiten c14a7cc. Vis meg hashen.
```
*Changed:* question 11 moved to Answered (`85cf736`).

### Prompts to the review session

- `gjerne` (11-13), after Story 5.1's merge: the review session proposed that the match basis name the signals that took part in keeping a peer, so an undetermined fingerprint, `uklart` and a subject with no type give no basis.
- `hva med disse?`, with the open list (11-13): the review session proposed the decision rule for stage 5 (3 percentage points either way, the text switched off otherwise) and no direction for total cost share, because ranking it would rank the operating margin again.
- `3. Rettelsen på PR #53: ja` (11-13): the review session posted its correction on PR #53 ([reply](https://github.com/IBE160-2026/G97-meinich/pull/53#discussion_r4568041611)): its earlier line comment there had missed `no_text`.
- The BMAD session's report (11-13): the review session checked every place the three rules are stated, and recommended moving question 11 to Answered.

### Result

The match basis names the signals that took part. Stage 5 stays in v1 only if the text raises precision by at least 3 percentage points and lowers recall by no more than 3 (Story 5.2). Total cost share has no direction. Questions 11 and 24 are answered.

## Story 2.7: the Peers tab shows why (#56, PR #57)

Every `Fra meg:` prompt below was drafted by the review session and pasted by the human, who made the decisions in it.

### Prompts to the BMAD session

**2026-11-13 20:09**: the prompt that opened Story 2.7.
```
/bmad-build Story 2.7: The Peers tab shows why (epics.md, Story 2.7). Hent main først (85cf736). Opprett issuet og branchen story/2.7-peers-why.

Stopp ved sjekkpunktet før du endrer kode, og vis meg:
(a) "Hvorfor med": hvilke profilfelter peeren deler med subjektet funksjonen bruker, et par eksempeltekster fra demoselskapene, og hvordan testen viser at ingen modelloutput går inn.
(b) "Grunnlag for treff": funksjonen i src/engine som bygger på signals() i peers.ts, og lista over testene, én per kombinasjon slik Story 2.7 sier. Tekstsignalet kan bli slått av i v1 etter Story 5.2 (FR-11). Vis hvordan grunnlaget og flagget da følger av samme sted, uten egen kode.
(c) Payloaden: hvilke felter per peer som sendes til klienten, og at ingenting utover det som vises er med (AD-4).
(d) Oppsettet på 375 og 320 px: trakten som liste og peerne som kort med "Vis alle {n}".
(e) Norsk tekst for Segment-steget (bare AS i v1, i samsvar med FR-9), "✦ {n} med usikker klassifisering" og ✦-nøkkelen. Den går i nb.json og EXPERIENCE. Vis meg teksten før den står der.

Regler: hver rad i I/O-matrisen nevner testen som feiler hvis koden fjernes. Eksempler og testdata kommer fra demoselskapene A, B og C eller syntetiske selskaper, aldri fra de 845 i fasitsettet, og ingen klassifisering eller fingeravtrykk per orgnr for dem i spec, PR eller ai-log. Små commits, sjekk på telefonbredde underveis, hele suiten før første push, ingen push før jeg sier fra. PR-en skal ha linjen "Planning documents:". pnpm classify kjøres ikke, og ingen dump slettes.
```
*Changed:* issue #56, the branch and the spec (`d6f6ffc`), stopped at the checkpoint with two findings: demo A and B show nothing from stages 4 and 5 in the committed seed, and no seeded subject shows all four bases.

**20:22**: the answers at the checkpoint.
```
Fra meg:
1. Subjektets navn ({ref}), som du anbefaler.
2. Flagget i egen sjette kolonne, slik Story 2.7 sier.
3. 8 kort før "Vis alle {n}".
4. Behold hele spec-en, med oppdelingen av e2e/analysis.spec.ts som første commit, der testene bare flyttes.

Teksten er godkjent med én endring: bruk regelen fra fingeravtrykket i stedet for "vesentlige": "balanseførte immaterielle eiendeler minst 5 % av omsetningen" / "immaterielle eiendeler under 5 % av omsetningen". Hent tallet fra konstanten i src/engine/fingerprint.ts, ikke skriv det inn på nytt.

Om demo A og B: lokalt har begge fingeravtrykk. Bare den committede seeden mangler dem, fordi allow-listen ennå bare har OCR-referansesettet. Story 5.4 legger til A, B og peerne. Teksten deres er uklart, så heller ikke etter 5.4 vil de vise et ✦-grunnlag eller et flagg. Før det inn som et punkt i Story 5.4 i epics.md: vurder et demoselskap der teksten har en type, så demoen viser AI-laget. Skriv det i spec-en og session-fila også.

Godkjent: skriv svarene inn i den låste delen og fortsett med implementeringen. Samme regler som før: små commits, sjekk på 375 og 320 px underveis, hele suiten før første push, ingen push før jeg sier fra.
```
*Changed:* the spec approved, Story 5.4's demo note (`be7711b`), the e2e split as a pure move (`efa1cea`), the engine, copy, page and e2e (`7d32c87`…`2c05f22`), and the review fixes, among them the six approved strings the implementation subagent had rewritten (`5f73ab6`) and the mixed-basis test comparing totals only (`999c9f0`).

**21:19**, after the full suite was stopped for lack of memory during e2e.
```
Fra meg: Kjør pnpm test:e2e --workers=1 mot den committede seeden. Når den er grønn:
1. Gjenopprett .local/document-run-2.5d/ og kjør pnpm derive. Vis radtallene: 2 785 dokumenter, 5 556 kolonner, 2 537 fingeravtrykk og 10 371 klassifiseringsrader.
2. Commit AI-loggen, oppdater session-fila og .logs.
3. Gi meg en kort oversikt over reviewen: hva de tre agentene fant, hva som ble rettet (med commit), utsatt (med lenke til deferred-work.md) og avvist (med grunn). Si også hva som gjorde Peers-siden 2,0 MB, og hva som tok den ned til 0,61 MB.
4. Skriv PR-teksten med "Planning documents:"-linjen, men ikke push før jeg sier fra.
Ingen dump slettes.
```
*Changed:* e2e passed 125 of 125 with one worker after two test fixes (`d193e10`); the 2.5d rows were restored and checked; the docs and log (`6063723`, `8703b80`); the page weight fix was explained (`2359b6f`).

**21:35**.
```
Fra meg: Push branchen og opprett PR-en med teksten i pr-2-7.md. Gi meg PR-nummeret og si fra når CI er grønn. Ikke merge.
```
*Changed:* the branch pushed and PR #57 opened.

### Prompts to the review session

- `gjerne` (11-13): the review session drafted the 20:09 prompt.
- The BMAD session's checkpoint (11-13): the review session checked demo A and B in the database. Both have fingerprints locally; only the committed seed lacks them, because the allow-list holds only the OCR reference set until Story 5.4. Their text is `uklart`, so they would show no ✦ basis even after 5.4, which became the Story 5.4 note. It recommended the BMAD session's answers and the exact 5 % wording for intangibles, and drafted the 20:22 prompt.
- The BMAD session's report that the suite had stopped (11-13): the review session measured the free memory (2.1 GB of 15.7) and drafted the 21:19 prompt with one worker.
- The BMAD session's final report (11-13): the review session read `matchBasis`, `inclusionReason`, the copy in `nb.json` and the PR text, and recommended the push (21:35).
- `post review`, `grønn nå` and `merget` (11-13): the review session waited for green CI, posted the review and did the housekeeping on `main`.

### Result

The Peers tab shows the five-stage funnel with the flagged count, and a peer list with "Hvorfor med", written by rules, and "Grunnlag for treff", from the same `signals()` as the group and the flag. At 375 and 320 px the funnel is a list and the peers are cards.

### Checks before merging

The review session checked `matchBasis` against question 24's rule, that "Hvorfor med" reads no model field, the copy against what the human approved, the restored row counts and the PR text. CI was green on `8703b80`. At the human's request (`post review`), the review session posted the GitHub review with four line comments. The PR was merged at 21:46 UTC on 2026-11-13 as `087d6ef`.

## Story 2.8: adjust the peer group (#58, PR #59)

Every `Fra meg:` prompt below was drafted by the review session and pasted by the human, who made the decisions in it.

### Prompts to the BMAD session

**2026-11-13 21:50**: the prompt that opened Story 2.8.
```
/bmad-build Story 2.8: Adjust the peer group (epics.md, Story 2.8). Lag branchen story/2.8-adjust-peer-group fra origin/main (042fbe1), og opprett issuet.

Stopp ved sjekkpunktet før du endrer kode, og vis meg:
(a) Flyten for ekskluder, ta med igjen, utvid og tilbakestill: serialize, router.push og server-rendering, at ingenting skrives til noen tabell, og hvordan ekskl utenfor poolen ved nytt bånd droppes med merknaden én gang.
(b) Venting og feil: hvordan aria-busy, dimmede tall og "Oppdaterer …" virker med myk navigasjon, og hvordan en feilet endring oppdages, viser role="alert" og lar tallene og URL-en stå på siste gode tilstand. Si hvilken Next.js-mekanisme du bruker, og hvordan testen tvinger fram feilen.
(c) Rate-grensen: analysebudsjettet er 60 forespørsler i minuttet per adresse (src/rate-limit/budgets.ts). Hvor mange forespørsler koster én endring, prefetch medregnet? Hva ser brukeren ved 429 midt i en serie endringer?
(d) De to punktene utsatt fra 2.7 i deferred-work.md: traktens tall med ekskl, og "Vis alle" som husker tilstand på tvers av navigasjon. Hvordan blir begge riktige nå, og med hvilke tester?
(e) Tidsmålingen: testen for at peer-gruppen bygges på under 1 s, og hvordan tiden til ferdig rendret analyse måles og føres i PR-en (NFR1, NFR2).
(f) Norsk tekst: all ny tekst som ikke står ordrett i Story 2.8. Vis meg den før den står i nb.json og EXPERIENCE.

Regler: hver rad i I/O-matrisen nevner testen som feiler hvis koden fjernes. Eksempler og testdata kommer fra demoselskapene eller syntetiske selskaper. Tester som bruker andre subjekter, sammenligner bare totaler og navngir ingen selskaper fra fasitsettet. PR-en sier hva som kan gå galt når URL-tilstand når motoren og når en omregning feiler, med begrunnelse i ai-log. Små commits, sjekk på 375 og 320 px underveis, hele suiten før første push. Kjør e2e med --workers=1 hvis minnet blir knapt. Ingen push før jeg sier fra. PR-en skal ha linjen "Planning documents:". pnpm classify kjøres ikke, og ingen dump slettes.
```
*Changed:* issue #58, the branch and the spec (`ebf0792`), stopped at the checkpoint with three questions: whether a peer's orgnr may reach the page (AD-4), whether the tab links should keep prefetching, which made a change cost three requests against the rate limit, and what the user sees at a 429 in the middle of a series of changes.

**22:03**: the answers at the checkpoint.
```
Fra meg:
1. AD-4: enig. Tillat orgnr for peerne i gruppa (også ekskluderte rader), forby fortsatt orgnr for dem trinn 4 og 5 fjernet, og rett AD-4 i den tekniske notatet i denne PR-en.
2. Prefetch: (a), prefetch={false} på fanelenkene.
3. 429: (a). Skriv unntaket inn i EXPERIENCE "Recompute" og epics.md, med e2e-testen som viser avvisningssiden.
4. Teksten er godkjent med tre endringer:
   - "Omsetning {fra}–{til} mill. kr", for eksempel "Omsetning 3,1–12,4 mill. kr".
   - "Bare størrelsesintervallet kan utvides. Kravene til sammenlignbart regnskap, selskapsform og bransje løsnes aldri."
   - "Du har ekskludert alle sammenlignbare selskaper. Ta med et selskap igjen, eller tilbakestill til standard."
   Dine to egne valg (utvid-knappen på 0,33–3× og formatBandFactor) er greie.

Ett krav til feilhåndteringen: den nye src/app/analyse/[orgnr]/error.tsx fanger også feil ved første lasting av siden. Der må den ikke kalle router.back(), for da sendes en som åpnet lenken direkte tilbake til forrige side, kanskje ut av Peerless. Den skal bare gå tilbake når provideren har en peer-gruppe-endring som venter. Ellers viser den samme feiltilstand som i dag (role="alert", ingen detaljer). e2e/db-down.spec.ts skal fortsatt passere uendret, og legg til en test for at direkte lasting med feil ikke navigerer bort.

Behold hele spec-en. Approve and continue: skriv dette inn i den låste delen og start implementeringen. Samme regler som før, og ingen push før jeg sier fra.
```
*Changed:* the spec approved with the error boundary's guard written into it, the engine, copy, provider, Peers tab and e2e (`b3f7689`…`b658cae`), AD-4 and AD-6 amended and the 429 exception in `epics.md` (`f348250`), and the review fixes (`95f5343`, `c2e57cb`, `1c1eadd`, `d7e08d1`); the BMAD session restored the six singular strings the implementation subagent had reworded, and the full e2e run was stopped for lack of memory.

**2026-11-14 08:05**.
```
Fra meg:

1. Entall: endre de seks nye strengene til «sammenlignbart» (peers.tooSmallOne, peers.tooSmallWidestOne og de fire peers.announce.*One). Ordet bøyes etter «selskap», som er intetkjønn, også når ordet står alene, og da blir det likt med analysis.peerCountOne fra Story 1.7. Det jeg godkjente ved sjekkpunktet var feil. Skriv i spec change log at jeg rettet det etter review-sesjonens påpekning, og rett testen hvis den låser den gamle teksten.

2. Ekskludering nr. 21: ikke avvis funnet, legg det i deferred-work.md. Melding vises, men den skylder på lenken når brukeren har klikket på en knapp. Foreslått løsning: knappen deaktiveres ved MAX_EKSKL ekskluderte, med en egen tekst. Flytt det fra avvist til utsatt i triage-loggen og session-fila.

3. Full e2e: ja, med --workers=1. Hvis den stopper på grunn av minne, si fra i stedet for å starte på nytt. Etterpå: gjenopprett .local/document-run-2.5d/, kjør pnpm derive, og bekreft 2 785 dokumenter, 5 556 kolonner, 2 537 fingeravtrykk og 10 371 klassifiseringsrader. Ingen dump slettes.

Commit rettelsene som en egen review-fix-commit. Ikke push før jeg sier fra.
```
*Changed:* the singular corrected to "1 sammenlignbart" and the 21st exclusion moved from rejected to deferred (`eb38d33`); e2e passed 145 of 145 with one worker, the 2.5d rows were restored and checked, and the session file got the timings (`9f68b6c`).

**08:25**.
```
Fra meg:

Push branchen og åpne PR-en mot main med Closes #58. PR-teksten skal ha:
- Tidene fra den siste kjøringen (tabellen med median per handling, og 87–145 ms for å bygge peer-gruppen).
- At e2e passerte 145 av 145 med --workers=1.
- At test:ingest feilet én gang på en Windows-tilgangsfeil og passerte ved ny kjøring.
- Linjen «Planning documents:» med AD-4 og AD-6 i den tekniske notatet, epics.md og EXPERIENCE.md.
- Avsnittet om hva som kan gå galt.
- Hva som ble rettet, utsatt og avvist i reviewen, og hvem som fant hva.

Si fra når CI er grønn.
```
*Changed:* the branch pushed and PR #59 opened (`27fa837`).

### Prompts to the review session

- `gjerne` (11-13): the review session drafted the 21:50 prompt.
- The BMAD session's checkpoint (11-13): the review session recommended allowing the orgnr of peers in the group but not of those stages 4 and 5 removed, no prefetch on the tab links, the 429 as a documented exception, and three wordings, and found that the new segment error boundary would also catch a first load, where `router.back()` would send the user out of Peerless. It drafted the 22:03 prompt with the guard.
- The BMAD session's report (11-14): the review session checked the strings and found that the singular the human had approved at the checkpoint was wrong, because the word agrees with the neuter "selskap"; it recommended deferring rather than rejecting the 21st exclusion, because the notice blames the link, and drafted the 08:05 prompt.
- The BMAD session's next report (11-14): the review session checked the error boundary, its tests, AD-4 and the restored row counts, and drafted the 08:25 prompt.
- `ci er grønn` and `post review` (11-14): the review session confirmed CI on `27fa837` and posted the review.
- `hvorfor får jeg ikke pullet?` (11-14): the merged branch had been deleted on GitHub; the review session moved the main folder to `main` and did the housekeeping.

### Result

Peers can be excluded and restored, the size band widened one fixed step at a time and the group reset, each a soft navigation to a URL from `serialize`, with nothing written. While a change is pending the figures are dimmed and marked busy; a failed change goes back to the last good URL, and only then. The tab links no longer prefetch, so a change costs one analysis request.

### Checks before merging

The review session checked that the segment's error boundary goes back only while a change is in flight, with tests for both branches, AD-4 as the human amended it, the tab links without prefetch, the two items deferred from Story 2.7, the copy, the restored row counts and the PR text. CI was green on `27fa837`. At the human's request (`post review`), the review session posted the GitHub review with five line comments. The PR was merged at 08:38 UTC on 2026-11-14 as `f583b7f`.

## Story 2.9: missing figures say why (#60, PR #61)

Every `Fra meg:` prompt below was drafted by the review session and pasted by the human, who made the decisions in it.

### Prompts to the BMAD session

**2026-11-14 08:50**: the prompt that opened Story 2.9.
```
/bmad-build Story 2.9: Missing figures say why (epics.md, Story 2.9). Lag branchen story/2.9-missing-figures-reasons fra origin/main, og opprett issuet.

Stopp ved sjekkpunktet før du endrer kode, og vis meg:
(a) Fraværsgrunnene: Absence i src/engine/types.ts har i dag seks grunner (undefined, below_floor, not_in_dataset, failed_reconciliation, not_reconciled, exceeds_api_subtotal), og storyen nevner fem, med «ikke lest i v1» som ny. Vis den fulle unionen etterpå, og hvilken EXPERIENCE-tilstand hver grunn går til gjennom den uttømmende switchen. Foreslå særlig hva not_reconciled og exceeds_api_subtotal skal vise, og hvorfor.
(b) De tolv dokumenttallene: hvilke er de, og hva finnes i motoren før Story 3.1a? Si nøyaktig hva 2.9 leverer (motorens resultat og undertittelen i overskriften) og hva som venter til Epic 3.
(c) Avledning: hvor i src/engine langsiktigGjeld utledes fra sumGjeld og sumKortsiktigGjeld, at ingen avledning skjer i steg 1 (testen over dokumenttabellen), og at et tall som ikke kan utledes, er undefined, aldri 0.
(d) Subjekt med failed_reconciliation: hvilket selskap brukes i e2e-testen og på 375 og 320 px? Et demoselskap, et selskap fra seeden som ikke er i fasitsettet, eller et syntetisk selskap? Vis at det beholder fanene og peer-gruppen og ikke vises som udekket.
(e) not_in_dataset: at grunnen avgjøres fra manifestets document_figure_orgnrs og aldri fra en manglende rad, og hva demo A og B viser i den committede seeden før Story 5.4.
(f) Peers med failed_reconciliation: at de går ut av fordelingen for hvert dokumenttall, men teller for API-tallene, og at antallet utelatte returneres.
(g) Norsk tekst: all ny tekst som ikke står ordrett i Story 2.9, særlig tilstanden for «ikke lest i v1» og eventuelle tilstander for de to ekstra grunnene. Vis meg den før den står i nb.json og EXPERIENCE.

Regler: hver rad i I/O-matrisen nevner testen som feiler hvis koden fjernes. Eksempler og testdata kommer fra demoselskapene eller syntetiske selskaper. Tester som bruker andre subjekter, sammenligner bare totaler og navngir ingen selskaper fra fasitsettet. PR-en sier hva som kan gå galt med fraværsgrunner og utledede komponenter i pengetall, med begrunnelse i ai-log. Små commits, sjekk på 375 og 320 px underveis, hele suiten før første push. Kjør e2e med --workers=1. Hvis den stopper på grunn av minne, si fra i stedet for å starte på nytt. Etter siste seed-lasting: gjenopprett .local/document-run-2.5d/, kjør pnpm derive og bekreft 2 785 dokumenter, 5 556 kolonner, 2 537 fingeravtrykk og 10 371 klassifiseringsrader. Ingen push før jeg sier fra. PR-en skal ha linjen «Planning documents:». pnpm classify kjøres ikke, og ingen dump slettes.
```
*Changed:* issue #60, the branch and the spec draft (`dec1b33`), stopped at the checkpoint with six questions: where the engine stops before Story 3.1a, the two reasons beyond the story's five, the `langsiktigGjeld` test, the synthetic failed subject in e2e, a listed company with no document row, and the copy.

**09:04**: the answers to the first five.
```
Fra meg:
1. A.
2. A, med ett krav: teksten for line_exceeds_api_subtotal sier at en regnskapslinje ikke kunne leses sikkert, ikke at den mangler.
3. B. Rett AC-en i epics.md i denne PR-en.
4. A, med disse kravene: testen rydder både før og etter seg (idempotent, så en krasj ryddes neste gang), det syntetiske orgnr-et står på ett sted, omsetningen ligger utenfor båndene til demo A og B så selskapet aldri havner i en annen tests gruppe, og prosjektet kjører sist. Dette bryter AGENTS.md («The database tests also create objects, but only inside transactions they roll back»), så endre AGENTS.md i samme PR og si hvorfor. Bekreft til slutt tallene i databasen som vanlig.
5. Ikke A. Review-sesjonen fant at det skjer i den committede seeden: 1 av 20 selskaper i manifestet mangler dokumentrad for sitt siste regnskapsår, og lokalt 1 av 1 168. En kastet feil gir 500 for det selskapet og for alle som har det som peer. Finn ut hvorfor raden mangler (bare totaler, ingen orgnr fra fasitsettet), og foreslå enten en egen grunn med egen tekst eller vis at en eksisterende grunn dekker det ærlig. «Kunne ikke leses sikkert» stemmer ikke for et dokument som aldri ble lest. Vis meg det før du går videre.
6. Teksten svarer jeg på når jeg har sett den.
```
*Changed:* the BMAD session traced the listed company with no row, totals only, to a non-calendar year whose filing year, 2026, step 1 never fetches, and proposed `not_read_in_v1` with a scope, `refused` and `document_missing` instead of throwing, with new copy.

**09:09**: the proposal and the copy.
```
Fra meg:
Ja til forslaget: not_read_in_v1 med scope (notes, filing_year, paper), refused, document_missing med logglinje, og de åtte toppgrunnene. Rett grunnlisten i epics.md og AD-15 i denne PR-en. AD-15 skal si at document_missing er det eneste tilfellet som avgjøres av en manglende rad, og hvorfor.

Teksten er godkjent, med to endringer:
- notReadInV1.filingYear: «I denne versjonen leser Peerless årsregnskapene for {fra}–{til}. Regnskapet for {aar} er ikke lest.»
- document_missing får også undertittel i overskriften, samme tekst: «Regnskapet for {aar} er ikke lest inn».
Undertittelen «Regnskapet for {aar} er ikke lest i denne versjonen» for filing_year og paper er godkjent.

Krav:
- Logglinja for document_missing går gjennom src/logger.ts med de faste feltene.
- DOCUMENT_YEARS står på ett sted motoren leser, og en test feiler hvis den og run.py er ulike.
- I/O-matrisen får rader for filing_year (syntetisk selskap med avvikende regnskapsår), refused, paper og document_missing, hver med testen som feiler hvis koden fjernes.

Svarene mine på 1–4 fra forrige runde gjelder. Skriv alt inn i spec-en og vis den før godkjenning.
```
*Changed:* the decisions written into the spec's frozen part, with the eight reasons and the order the basis is decided in.

**09:17**: two additions, then approval.
```
Fra meg:
To tillegg før godkjenning, i den låste delen under beslutning 7:
- Tilkoblingen som databaseeier i e2e-testen kommer fra en miljøvariabel, og testen nekter å kjøre hvis verten ikke er lokal (localhost/127.0.0.1). Ingen ny hemmelighet i noen commit, og .env.example viser variabelen uten passord.
- Det syntetiske selskapet heter noe som tydelig sier at det er syntetisk, for eksempel «Syntetisk Testselskap AS», så det er lett å forstå hvis søket finner det etter en krasj.

Deretter: godkjenn og fortsett. Samme regler som før: små commits, sjekk på 375 og 320 px, hele suiten før push, e2e med --workers=1, gjenopprett 2.5d-dumpen og kjør derive til slutt, og ingen push før jeg sier fra.
```
*Changed:* the spec approved; the engine, copy, states, step-1 test, server and header, and the synthetic e2e subject (`3b524e7`…`338b3f1`), and the docs upstream (`27022ad`). The BMAD session asked whether `.env.example` should lose the local password.

**09:55**: the answer.
```
Fra meg:
Behold SUPABASE_DB_URL slik den er. postgres:postgres er Supabase CLI-ens offentlige standardverdi for den lokale databasen og ingen hemmelighet, og en ny klone skal virke uten å fylle inn noe. Det som beskytter, er at testen nekter å kjøre hvis verten ikke er localhost/127.0.0.1. Rett formuleringen i beslutning 7 under Spec Change Log (min beslutning, etter forslag fra review-sesjonen), og fortsett.
```
*Changed:* the wording of decision 7 corrected in the spec change log; the review fixes (`c5a6a72`) and the triage, session file and AI log (`d68a47e`); e2e passed 150 of 150 with one worker, and the 2.5d rows were restored and checked.

**10:20**.
```
Fra meg:
Push branchen og åpne PR-en mot main med Closes #60. PR-teksten skal ha FR-listen, avsnittet om hva som kan gå galt med fraværsgrunner og utledede komponenter i pengetall, testresultatene (1 271 / 193 / 392 / e2e 150 av 150 med --workers=1, seed:export uendret), at dumpen er gjenopprettet med tallene, hva som ble rettet og avvist i reviewen og hvem som fant hva, og linjen «Planning documents:» slik du listet den. Si fra når CI er grønn.
```
*Changed:* the branch pushed and PR #61 opened (`e67f38d`).

### Prompts to the review session

- `okei, men kan vi gå videre på 2.9?` (11-14): the review session read Story 2.9 against the code and the seed: `Absence` already had six reasons, the twelve document figures are not computed before Story 3.1a, demo A and B are not on the manifest list before Story 5.4, and the seed holds failed documents. It drafted the 08:50 prompt.
- `okei svarer vi på noen av disse spm da?` and `hva anbefaler du, nå eller senere? Ja den er grei` (11-14): the open items; the human approved the text for the 21st exclusion, and the review session corrected the prompt log on `main` (`7e581ce`, `291c5cf`).
- The BMAD session's checkpoint (11-14): the review session checked that no key figure reads `langsiktigGjeld` and that the seed's only failed 2025 document belongs to a labelled-set company, and found that 1 of the 20 companies on the manifest list, and 1 of 1 168 locally, has no document row for its latest filing year, so throwing would answer 500 for that company. It drafted the 09:04 prompt.
- The BMAD session's proposal (11-14): the review session confirmed `DOCUMENT_YEARS`, the non-calendar empty group and the refusal counts, proposed the subline for `document_missing` and a more natural word order, and drafted the 09:09 prompt.
- The spec (11-14): the review session read its frozen part and drafted the 09:17 prompt with the local-host guard and an obviously synthetic name.
- The BMAD session's question on `.env.example` (11-14): the review session recommended keeping `SUPABASE_DB_URL`, the Supabase CLI's public default, because the local-host guard protects and a fresh clone must run without extra steps. It drafted the 09:55 prompt.
- The BMAD session's final report (11-14): the review session checked the row counts, that no synthetic company was left, the host guard, AGENTS.md and the copy, and drafted the 10:20 prompt.
- `post review` and `kan du fikse mergen og deretter resten?` (11-14): the review session posted the review after green CI, moved the main folder to `main` and did the housekeeping.

### Result

Every missing figure carries one of eight absence reasons, decided in the engine and worded through one exhaustive switch. The header shows a slate subline when the subject's own document cannot be used. A listed company with no document row is `document_missing`, logged, and never a 500. One e2e test commits a synthetic company to the local database, the one exception AGENTS.md records.

### Checks before merging

The review session checked `documentBasis` against decision 3, AD-15's exception, the e2e test's host guard and cleanup, AGENTS.md, the copy, the restored row counts and the PR text. CI was green on `e67f38d`. At the human's request (`post review`), the review session posted the GitHub review with five line comments. The PR was merged at 10:32 UTC on 2026-11-14 as `9c31a58`.

## The Epic 2 retrospective (on `main`: `09c8e2a`…`9d64572`)

Planning work committed straight to `main` by the BMAD session. Every prompt below was drafted by the review session and pasted by the human, who made the decisions in it.

### Prompts to the BMAD session

**2026-11-14 10:36**: the prompt that opened the retrospective.
```
/bmad-retrospective Epic 2: Trust the peer group (stories 2.1a–2.9, alle done i sprint-status.yaml). Retrospektiven skrives til _bmad-output/implementation-artifacts/epic-2-retro-2026-11-14.md, som for Epic 1. Planleggingsdokumenter går rett på main i små commits, én per dokument eller tema. Ingen push før jeg sier fra.

Den skal dekke dette:

1. PRD-en mot det Epic 2 bygde (AGENTS.md, «Each epic retrospective checks the PRD …»). Gå FR for FR gjennom FR-ene som epics.md sitt dekningskart gir Epic 2. Si for hver om PRD-en stemmer med koden, og rett avvik i PRD-en med en (change)-linje i .memlog.md. Gjør det samme for den tekniske notatet og epics.md der de er berørt.

2. Faglærerens tilbakemelding på PRD-en (_bmad-output/planning-artifacts/prds/prd-Peerless-2026-09-25/tilbakemelding-prd.md, Bård Pettersen, 48cc54a). Vis meg først en tabell over hvert punkt (4.1–4.4, kvalitetsfunnene i §5 og listen i §6): hva som allerede er gjort (med commit), og hva som gjenstår. 4.1, å skille krav fra byggehistorikk, gjenstår. Foreslå hvordan det gjøres, med FR-24 som i hans eksempel: regelen og 3–6 konsekvenser i PRD-en, og «hvem bestemte hva og når» flyttet til .memlog.md eller addendumet. Ikke skriv om PRD-en før jeg har godkjent forslaget.

3. Ekskludering nr. 21: legg den til som story i epics.md og i sprint-status.yaml (AGENTS.md, «Deferring v1 work that no story owns …»). Teksten under den deaktiverte knappen er godkjent: «Du kan ekskludere opptil 20 selskaper. Ta med et selskap igjen for å ekskludere et annet.» (deferred-work.md). Foreslå hvilken epic den hører til.

4. Funn som gjentar seg, med kilde (commit, PR-review eller session-fil):
- Underagenten skrev om godkjent tekst i både 2.7 og 2.8.
- Full e2e stoppet på grunn av minne, og --workers=1 ble løsningen.
- Review-sesjonen fant ved sjekkpunktet feil som ville gitt 500 eller en uærlig grunn (2.8: router.back() ved første lasting; 2.9: listet selskap uten dokumentrad).
- Promptuttrekket mistet prompter som ble sendt mens BMAD jobbet, og tidene sto i norsk tid i stedet for UTC fra PRD-drift-serien til 2.8 (rettet i 7e581ce).
Legg til andre mønstre du finner, men bare med kilde.

5. Oppfølging av handlingspunktene fra Epic 1-retroen: hvilke er gjort, og hvilke står åpne.

6. Handlingspunkter for Epic 3, hver med eier og hvor det skal skrives inn (AGENTS.md, spec-mal, epics.md).

Regler: ingen klassifisering eller fingeravtrykk per orgnr for de 845 selskapene i fasitsettet, bare totaler. Ingen kode endres. pnpm classify kjøres ikke, og ingen dump slettes. Stopp og vis meg tabellen fra punkt 2 og forslaget til 4.1 før du skriver om PRD-en, og vis retrospektiven før den committes.
```
*Changed:* the draft retrospective, uncommitted: the boundary findings B1–B6, the drift D1–D11 in the PRD, the technical note and `epics.md`, the two deferred items Story 2.9 owned but did not do (W1, W2), the patterns P1–P13, the Epic 1 follow-through, ten action items, and the table of the lecturer's PRD feedback with a proposal for 4.1; it stopped with six questions.

**10:48**: the answers to the six questions.
```
Fra meg:
1. 4.1: skriv om FR-1, FR-24, FR-58 og FR-73 nå (Bårds egne eksempler), med FR-24 som mønster: regelen og 3–6 konsekvenser, og historikken flyttet til .memlog.md eller addendumet. Resten av FR-ene blir et eget handlingspunkt med frist før Epic 5.
2. §0: behold rekkefølgen, men skriv at uenighet er en feil som rettes i samme PR (AGENTS.md, «A decision travels upstream»), ikke en regel man kan lene seg på. AGENTS.md endres ikke.
3. Ja, ta med de små punktene: minimumslisten i 4.2, konsekvenser for FR-46 og de andre FR-ene for stage 2 i 4.3, fjern notatene for FR-16 og FR-27 (Q24 og FR-27 er avgjort), filstiene ut av glossaret, «Around a dozen», og antagelsene i §12.
4. Én story, «2.10 Epic 2 follow-ups», i Epic 2: R2 og R3 (W1), ekskludering nr. 21 med den godkjente teksten (W2), handlingspunkt 5 (punkt 6 fra Epic 1 og kommentarene fra B4) og handlingspunkt 9 (--workers=1 og gjenopprettingen). Epic 2 står som in-progress til den er merget.
5. Ja, skriv statusene fra Epic 1 slik tabellen foreslår.
6. Ja. Godkjent retro med vurderingen accepted-with-open-items. Rett D1–D11, B4 og B5 med én commit per dokument på main, og oppdater retroen med svarene over. Handlingspunkt 8 er review-sesjonens ansvar.

Vis meg diffen for PRD-en (FR-1, FR-24, FR-58, FR-73 og §0) før den committes. Ingen push før jeg sier fra.
```
*Changed:* the PRD's drift against the code (`09c8e2a`) and the small points of the lecturer's feedback (`860cfa5`); the diff for FR-1, FR-24, FR-58, FR-73 and §0 shown uncommitted, with a question whether two FR-73 items should come back.

**11:13**: approval of the PRD diff, with two requirements.
```
Fra meg:
Godkjent, med to krav:
1. FR-58 sier at hver vei inn står i AD-15, men det gjør den ikke i dag. Flytt hele listen over det som fortsatt ikke er voktet inn i AD-15 i det tekniske notatet, i commiten for D10 eller før FR-58 committes, så ingenting forsvinner: feillesning med samme bredde (8 lest som 3) i salgsinntekt, leverandorgjeld eller en kostnadslinje i en kolonne der ikke alle hovedlinjene er lest; kundefordringer eller bankinnskudd for fjoråret; og de to sammen over delsummen mens hver for seg er under. Ta med fila for lisensporten (docs/licence-gate.json med {open, assessment, date}), som du sa.
2. FR-73: legg begge tilbake som et halvt punkt under konsekvens 4: at README-en sier hva pnpm seed:full bygger, og at klassifiseringene kommer fra den committede seeden og nye bare fra pnpm classify.
FR-24-teksten er Bårds eksempel, og den godkjenner jeg nå. Skriv det slik i memlog. Fortsett så med resten, én commit per dokument. Ingen push.
```
*Changed:* the technical note with every path into the engine, guarded and not, in AD-15 and the licence-gate file under AD-16 (`9b5954e`); FR-1, FR-24, FR-58 and FR-73 as rule and consequences, FR-73's half-point restored and FR-24 recorded in the memlog as the lecturer's example approved by the human (`ea68a7c`); Story 2.10 and the ACs for 3.1a and 3.5 in `epics.md` (`6e04f8c`); AGENTS.md (`ed5cbb8`); deferred work (`9da6ed3`); sprint status (`4ccd5fc`); the retrospective (`c680dde`) and the session file (`9d64572`).

**12:44**.
```
Fra meg:
Godkjent. Push main.
```
*Changed:* `main` pushed (`9887364..88fd8ac`).

### Prompts to the review session

- `gjerne` (11-14), after Story 2.9's merge: the review session drafted the 10:36 prompt, with the four recurring findings it had seen in Epic 2's sessions.
- The BMAD session's draft and six questions (11-14): the review session recommended rewriting the lecturer's four examples now and the other FRs before Epic 5, keeping the order of authority in §0 but calling a disagreement a defect, one Story 2.10 in Epic 2 for the follow-ups, and taking action 8, the prompt-extraction check, itself. It drafted the 10:48 prompt.
- The BMAD session's PRD diff (11-14): the review session found that the new FR-58 pointed to a list of unguarded paths that AD-15 did not hold, so two of them would have vanished, recommended restoring FR-73's two items as promises a grader can check against the README, and noted that FR-24's text was the lecturer's example, not one the human had approved before. It drafted the 11:13 prompt.
- The BMAD session's final report (11-14): the review session read AD-15, AD-16, FR-73, the memlog line, Story 2.10, the new ACs and AGENTS.md's stage-4 sentence against `src/engine/peers.ts`, checked 420 against `analysis/output/fingerprint-spread-62100.json`, and recommended the push (12:44).

### Result

Epic 2 is accepted with open items. The PRD, the technical note, `epics.md` and AGENTS.md match what Epic 2 built; four FRs are rule and consequences, the others follow before Epic 5. Story 2.10 carries R2, R3, the 21st exclusion, Epic 1 action 6 and the one-worker e2e, and Epic 2 stays in progress until it is merged.

## Story 2.10: Epic 2 follow-ups (#62, PR #63)

Every `Fra meg:` prompt below was drafted by the review session and pasted by the human, who made the decisions in it.

### Prompts to the BMAD session

**2026-11-14 12:49**: the prompt that opened Story 2.10.
```
Fra meg:
/bmad-build Story 2.10: Epic 2 follow-ups (epics.md, Story 2.10). Lag branchen story/2.10-epic-2-follow-ups fra origin/main, og opprett issuet.

Stopp ved sjekkpunktet før du endrer kode, og vis meg:
(a) Utsatt arbeid: hver oppføring i deferred-work.md som nevner Story 2.10 eller «Epic 2 follow-ups» (minst R2/R3 og ekskludering nr. 21). For hver: tas den inn, eller flyttes den til en navngitt story, og hvorfor (AGENTS.md, «A spec takes in the deferred work …»).
(b) R2: hvor helten og setningen om tom gruppe henter omsetningen, og at regelen «ikke oppgitt gir ikke størrelsesbånd» står uendret (docs/key-figures.md). Foreslå teksten for «omsetningen er ikke oppgitt».
(c) R3: hvilke felt hos subjektet som gjør trinn 2 tomt (valuta som ikke er NOK, regnskapsregler, smaaForetak eller avviklingsregnskap som mangler, og eventuelt andre), og hvor mange subjekter i seeden hvert felt gjelder, bare totaler. Foreslå de nye verdiene for emptyReason og teksten for hver. Filteret selv skal ikke endres.
(d) Ekskludering nr. 21: hvordan knappen blir aria-disabled, kan fortsatt få fokus og beskrives av den godkjente teksten, og hvilken test som feiler hvis et trykk pusher URL-en.
(e) Epic 1-punkt 6 og B4: hva den felles kolonnelista, den omdøpte SubjectFiling-typen og fjerningen av mellomrom i orgnr gjennom src/engine/orgnr.ts erstatter, fil for fil. Det er ren refaktorering: oppførselen endres ikke, og testene som finnes skal bestå uten å endres.
(f) --workers=1: i playwright.config.ts eller i skriptet, og om CI også endres, med hvor lang tid CI bruker i dag og etterpå.
(g) Gjenopprettingen: kommandonavnet, hvilken rolle som skriver, at den nekter alt som ikke er localhost eller 127.0.0.1, at den aldri sletter en dump, hva den gjør når .local/document-run-2.5d/ mangler (en fersk klone), og at den kjører pnpm derive og skriver ut de fire tallene. Hvor i README-en står den, og hvorfor?

Regler: den godkjente teksten for ekskludering nr. 21 går ordrett inn i nb.json, og en test sjekker den ordrett. Underagenten skal ikke skrive om godkjent tekst. All ny tekst vises meg før den står i nb.json og EXPERIENCE. Hver rad i I/O-matrisen nevner testen som feiler hvis koden fjernes, og rapporten viser hva som ble fjernet og hvilken test som feilet. Testdata kommer fra demoselskapene eller syntetiske selskaper. Tester på andre subjekter sammenligner bare totaler og navngir ingen selskaper fra fasitsettet. PR-en sier hva som kan gå galt, med begrunnelse i ai-log. Små commits, og refaktoreringen i egne commits. Sjekk 375 og 320 px underveis. Kjør hele suiten før første push, og e2e med --workers=1. Hvis den stopper på grunn av minne, si fra i stedet for å starte på nytt. Etter siste seed-lasting: gjenopprett .local/document-run-2.5d/, kjør pnpm derive og bekreft 2 785 dokumenter, 5 556 kolonner, 2 537 fingeravtrykk og 10 371 klassifiseringsrader. Ingen push før jeg sier fra. PR-en skal ha linjen «Planning documents:». pnpm classify kjøres ikke, og ingen dump slettes.
```
*Changed:* issue #62, the branch and the spec draft, stopped at the checkpoint with the answers to (a)–(g), the seed's totals per stage-2 field, and five questions: a reason for any other empty stage 2, the funnel with the sentence, which `SubjectFiling` to rename, workers on CI, and the copy.

**13:32**: the answers at the checkpoint.
```
Fra meg:
1. Ja, ta med subject_not_comparable med egen setning, så en tom gruppe aldri står uten grunn.
2. Vis trakten sammen med setningen ved en R3-grunn.
3. Omdøp motorens SubjectFiling til FunnelSubject og fjern aliaset i view.ts. Importlinjene i testene kan endres, og testtittelen i shown-group.test.ts:60 rettes til «after stages 4 and 5». Ingen assert endres.
4. workers: 1 i playwright.config.ts, både lokalt og på CI. README-en sier hvorfor. Mål CI-tiden etter første push og skriv den i PR-en.
5. Teksten er godkjent, med én endring: slå subject_unknown_currency sammen med subject_currency, slik at enhver valuta som ikke er NOK gir «Regnskapet for {aar} er ført i {valuta}, og ingen selskaper i samme næring og størrelse fører regnskap i {valuta}.» Grunnene for felt som ikke er oppgitt, testes med syntetiske subjekter, fordi seeden ikke har noen.
Tillegg til (g): pnpm restore:documents tar kolonnenavnene fra første linje i dumpen, som README-en gjør i dag, slik at eldre dumper også kan gjenopprettes. Standard er .local/document-run-2.5d/.
Spec-en kan holdes samlet. Skriv svarene inn i den frosne delen, sett story og spec til ready-for-dev og fortsett. Ingen push.
```
*Changed:* the spec approved (`f93541e`); the engine, copy, cap and e2e (`bd77ec3`…`8e7321f`), the refactoring in four commits (`872e4e9`…`e6dfcc7`), one worker (`b03a64b`, `4ca4280`), `pnpm restore:documents` (`ed602eb`) and the docs upstream (`2fc0acb`); the review stopped with four intent questions.

**14:15**: the answers to the review's four questions.
```
Fra meg:
1. (a): subject_currency bare når ingen kandidat i trinn 1 har subjektets valuta, eller når koden ikke er ISO 4217. Ellers subject_not_comparable. Teksten er uendret.
2. (a): behold «Utvid» sammen med setningen når et bredere bånd kan hjelpe (subject_currency med kjent kode og subject_not_comparable), og bare når det finnes et bredere steg. Ikke ved et felt som ikke er oppgitt.
3. Ja, rett til «three» med en oppføring i Spec Change Log, med dato og at jeg bestemte det.
4. (a): et syntetisk USD-selskap i e2e/synthetic.ts. Omsetningen skal ligge utenfor båndene til demo A og B på alle steg, og det skal ha kandidater i trinn 1, men ingen i USD, slik at testen viser subject_currency. Det ryddes før og etter, og i global-setup, med samme vern som det første. AGENTS.md får en setning om det. De gamle testene for null og negativ omsetning får stå, og triagen sier at de er eldre enn regelen.
Ikke rull tilbake. Skriv i triagen hvorfor. Rad 14 skal nevne en eier-story i deferred-work.md, for eksempel 5.7. Rett så rad 5–13 og 1–4 i én runde. Etter siste seed-lasting gjenoppretter du med pnpm restore:documents og bekrefter de fire tallene. Kjør hele suiten og e2e med én worker. Ingen push.
```
*Changed:* the review fixes (`4834886`…`23cc0b2`, `409dd63`), the triage and the spec change log (`34afaaf`), the session file and AI log (`d3ec6d7`); the suite and e2e passed with one worker, and the restore printed the four counts.

**14:53**: two corrections before the push.
```
Fra meg:
To rettelser før push:
1. Session-fila og PR-teksten skal si hva review-sesjonen gjorde (AGENTS.md, «When a decision or correction came from the review session …»). Review-sesjonen skrev alle promptene jeg limte inn og anbefalte svarene. Ved sjekkpunktet: å slå valutagrunnene sammen (det gjorde setningen usann, og BMADs review fant det), FunnelSubject og rettingen av testtittelen, workers: 1 både lokalt og på CI, og at restore:documents tar kolonnenavnene fra første linje i dumpen. Etter reviewen: (a) på alle fire spørsmål, og at rad 14 skulle få en eier-story. Skriv for hver at jeg bestemte det, etter anbefaling fra review-sesjonen.
2. I PR-teksten under «What could go wrong»: knappen gjør ingenting ved grensen, og provideren nekter i tillegg. Den er ikke det eneste vernet.
Commit rettelsene, push så branchen og åpne PR-en mot main med Closes #62. Når CI er ferdig, skriv CI-tiden inn i PR-teksten i stedet for TBD, og si fra om CI er grønn.
```
*Changed:* the review session's part credited in the session file and PR draft (`b77619c`); the BMAD session refused the second correction, because the button still called the provider at the cap, and asked whether to describe the code or add the guard.

**14:55**: the guard in the button.
```
Fra meg:
(b). Du har rett: knappen pusher ved grensen i dag, og jeg sjekket ikke koden. Ved sjekkpunktet sa du (d) at onClick ikke skulle gjøre noe ved grensen, og at provideren skulle nekte i tillegg. Implementeringen fulgte ikke det. Legg vernet i knappen i en egen commit, og kjør de to mutasjonene du beskriver. Rett ai-log punkt 3 og PR-teksten, og før funnet i triagen som en ny rad: avvik fra planen ved sjekkpunktet, funnet av BMAD-sesjonen da review-sesjonens tekst ble sjekket mot koden. Kjør enhetstestene og e2e for peer-adjust med én worker. Commit, push branchen, åpne PR-en mot main med Closes #62, og fyll inn CI-tiden når CI er ferdig.
```
*Changed:* the guard (`fe1065d`) and triage row 25 (`7169715`); the branch pushed and PR #63 opened.

**15:24**: the one fix the review required.
```
Fra meg:
Én rettelse før merge: vernet i knappen (peer-action.tsx:57) har ingen test som feiler når det fjernes, fordi provideren også nekter. Legg til en enhetstest som rendrer PeerAction med capReached og en spion som provider, trykker og sjekker at change ikke kalles. Fjern `if (capped) return;` og vis at testen feiler, og sett den på plass igjen. Egen commit, før den i triage-rad 25 og rett «button guard removed: nothing fails» i PR-teksten og ai-log. Push og si fra når CI er grønn.
```
*Changed:* a unit test that fails without the button's guard (`fccfa08`, `7d04f22`).

### Prompts to the review session

- `okei, da kan vi gjøre 2.10?` (11-14): the review session read the deferred entries, the empty reasons in `src/engine/peers.ts` and the two `SubjectFiling` types, and drafted the 12:49 prompt, with the approved text checked verbatim by a test and the refactoring changing no test.
- The BMAD session's checkpoint (11-14): the review session counted the subjects per currency and with unstated revenue in the database, checked the restore plan against the README and the dump, and recommended a reason for any other empty stage 2, the funnel, `FunnelSubject`, one worker everywhere, the column names from the dump's first line, and merging the two currency reasons. That last recommendation made the currency sentence false for most real cases, which the BMAD session's review found. It drafted the 13:32 prompt.
- The BMAD session's report that the subagent was running (11-14): the review session checked that the frozen spec held the answers and the copy verbatim.
- The BMAD session's four intent questions (11-14): the review session recommended (a) on all four, and that the deferred row name an owner story, and drafted the 14:15 prompt.
- The BMAD session's final report (11-14): the review session checked the row counts, `stage2Reason`, the widen rule, the change log, the deferred entry and the PRD, found that the session file credited every decision to the human alone, and drafted the 14:53 prompt. Its second correction rested on the checkpoint's answer (d), not on the code.
- The BMAD session's answer (11-14): the review session confirmed that the button still pushed at the cap, against (d), and drafted the 14:55 prompt.
- `ci er grønn` and `post review` (11-14): the review session found that the button's guard had no test that failed without it, drafted the 15:24 prompt and posted the GitHub review with four line comments. It then removed the guard in a separate worktree and saw the new test fail.
- `merget fikser du også treet i main?` (11-14): the review session moved the main folder to `main` and did the housekeeping.

### Result

An empty group says why: revenue not stated, an unstated stage-2 field, a currency no stage-1 candidate files in, or any other empty stage 2, with the funnel and "Utvid" where a wider band helps. At 20 exclusions every "Ekskluder" is `aria-disabled` and described by the approved text, and both the button and the provider refuse. One list of the API key-figure columns, `FunnelSubject`, `compactOrgnr`, e2e with one worker, and `pnpm restore:documents`.

### Checks before merging

The review session checked `stage2Reason` and the widen rule against the amended decisions, the restore's host check on both URLs, the synthetic USD company's bands and cleanup, the restored row counts, the spec change log, the deferred entry owned by Story 5.7, the PRD's change line and the PR text's credits, and confirmed the new test fails without the button's guard. CI was green on `7d04f22`. At the human's request (`post review`), the review session posted the GitHub review with four line comments. The PR was merged at 15:41 UTC on 2026-11-14 as `955e325`.

## Story 5.2: layer-by-layer measurement (#64, PR #65)

Every `Fra meg:` prompt below was drafted by the review session and pasted by the human, who made the decisions in it.

### Prompts to the BMAD session

**2026-11-15 08:56**: the prompt that opened Story 5.2.
```
Fra meg:
/bmad-build Story 5.2: Layer-by-layer measurement (epics.md, Story 5.2). Lag branchen story/5.2-layer-measurement fra origin/main, og opprett issuet.

Stopp ved sjekkpunktet før du endrer kode, og vis meg:
(a) Data: hva skriptet leser. Etikettene er de blinde parene (labels-blind.csv) og andre runde (parene beregnet fra labels-revenue-model.csv etter regelen i analysis/labelled-set/README.md). Første runde (labels.csv) vises ved siden av som den strengere lesningen. Fingeravtrykk og klassifisering hentes fra den lokale databasen. Si hvilken rolle skriptet bruker, og at det leser gjennom funnelen i src/engine/peers.ts, ikke en kopi av den.
(b) Definisjonene, lag for lag: hva «tatt med» betyr for næringskode og størrelse, for fingeravtrykket, for klassifiseringen alene og samlet, og for de flaggede. Si hvordan et fingeravtrykk uten type, et manglende fingeravtrykk (dokumentet feilet eller ble avvist), uklart og et subjekt uten type telles. Si hva recall måles mot, og hvordan SM-1b skiller seg fra det første laget når kandidatene er trukket fra poolen.
(c) Regelen for trinn 5: nøyaktig hva som sammenlignes («bare fingeravtrykk» og «fingeravtrykk og tekst», usikker holdt utenfor), at «alle merkede par» er de 180 blinde og de 720 fra andre runde, følsomheten med usikker regnet som ja og som nei, og at de blinde parene rapporteres for seg.
(d) Båndene: hvordan presisjon og recall «uten båndet» beregnes for andel varekostnad og andel personalkostnad, uten at utvalget i appen endres.
(e) Rekkefølgen: definisjonene står i den frosne delen, og skriptet og testene (med syntetiske etiketter) er committet før første kjøring på de ekte etikettene. Rapporten nevner commiten. Hvis en feil i skriptet blir funnet etter kjøringen, skal begge resultatene vises, og ingen definisjon endres i det stille.
(f) Begge utfall: hva som endres hvis trinn 5 ikke beholdes (tekstsignalet av, ingen flagg, ingen grunnlag for treff fra beskrivelsen, testene i test/engine/peers.test.ts, PRD §10), og hva som endres hvis et bånd droppes (fingerprint.ts, sjekken i migrasjonen, regelen for type, det tekniske notatet, derive og ny eksport av seeden).
(g) seed/coverage.json: oppføringen med report og sha256, og om pnpm seed kjenner feltene i dag.

Regler: ingen klassifisering eller fingeravtrykk per orgnr for fasitsettet, verken i rapporten, i PR-teksten eller i det du skriver ut underveis. Bare totaler. Skriv ikke ut rader fra etikettfilene. Rapporten går til analysis/output/ med dato og skriptets navn, har ingen tallmål (NFR32), og sier at andre runde er merket av en ChatGPT-modell og godkjent av meg, og at ingen andre har merket parene. Ingen modellkall: pnpm classify kjøres ikke. Stopp etter kjøringen og vis meg resultatet før du endrer noe i funnelen eller fingeravtrykket. Hver rad i I/O-matrisen nevner testen som feiler hvis koden fjernes. Små commits. Etter siste seed-lasting kjører du pnpm restore:documents og bekrefter de fire tallene. Kjør hele suiten før første push, og e2e med én worker. Ingen push før jeg sier fra. PR-en skal ha linjen «Planning documents:». Ingen dump slettes.
```
*Changed:* issue #64, the branch and the spec draft, stopped at the checkpoint with the answers to (a)–(g), the layer definitions, and five questions: what leaving out a band means, the rule for the bands and who decides, the first round's table, the definitions, and the spec's size.

**09:09**: the answers at the checkpoint.
```
Fra meg:
1. (a): uten bånd betyr båndet utvidet til lav–høy, og regelen er uendret. En type som hang på båndet blir uten type og tas med.
2. (a), med to presiseringer. Regelen for bånd brukes på fingeravtrykkslaget (L2) med og uten båndet, ikke på group, så teksten ikke skjuler hva båndet gjør. Tersklene er de samme som for trinn 5, og de fastsettes nå. Regelen gir en anbefaling, men jeg bestemmer, slik FR-13 og det tekniske notatet sier. Går jeg mot regelen, sier rapporten det og hvorfor. Rett epics.md 5.2 i denne PR-en.
3. Første runde får hele lagtabellen, med navnet «den strengere lesningen». Den avgjør ingenting.
4. Definisjonene i (b) og (c) er godkjent, med tre tillegg: en merket kandidat som ikke er i poolen i dag, telles og rapporteres, og den faller aldri ut i det stille (forventet 0). Et lag uten par med ja eller nei får presisjon «ikke definert», ikke 0. Sammenligningen med 3 pp gjøres med brøker eller src/engine/decimal.ts, ikke med flyttall.
5. Hold spec-en samlet.
Skriv svarene inn i den frosne delen, sett spec og story til ready-for-dev og fortsett. Commit skriptet og testene før første ekte kjøring, og stopp etter kjøringen og vis meg resultatet. Ingen push.
```
*Changed:* the spec approved (`1a7e052`), the script and its tests on synthetic labels committed before the first real run (`e6c0624`…`f54067b`), and the first run (`4f26803`): stage 5 not kept by the fixed rule (+2.967 pp precision), both bands recommended dropped; the BMAD session stopped with the result.

**09:28**: the deciding differences, stage 5, and the bands put on hold.
```
Fra meg:
1. Ja: vis de avgjørende differansene med tre desimaler og som brøk, i en ny commit. Rapporten sier at 2,967 pp blir 3,0 med én desimal. Det er visning, ikke en definisjon.
2. Ja: regelen ble satt før resultatet, og trinn 5 beholdes ikke. Slå av tekstsignalet i denne PR-en slik AC-en sier, med tester for hver egenskap, og oppdater PRD §10 og FR-11. register.classification blir liggende. Rapporten kan si at L3 alene hadde best presisjon, men at regelen sammenligner med og uten tekst over fingeravtrykket, og at det ikke endres nå.
3. Vent med båndene. Vis meg først, bare som totaler: L1, L2, L3 og group på de 180 blinde parene alene, testen for båndene på de blinde parene, og om verdikten for trinn 5 og for båndene endrer seg med usikker regnet som ja og som nei. Skriv i rapporten at «uten båndet» i praksis ble «uten fingeravtrykk», fordi regelen for type henger på andel varekostnad, og at testen derfor ikke skiller ett bånd fra fingeravtrykket. Ingen definisjon endres.
Ikke rør seed/coverage.json før rapporten er endelig. Ingen push.
```
*Changed:* the deciding differences shown exact (`6426472`, `ae35466`), the text signal switched off (`9410472`, `cc0e9e4`) and report version 2 (`8a0e875`); the blind pairs alone gave the same verdicts, and no verdict changed with `usikker` counted as `ja` or `nei`.

**09:59**: the fingerprint signal off instead of dropping the bands.
```
Fra meg:
1. Båndene: jeg følger anbefalingen i den formen som gir samme gruppe med minst endring. Slå av fingeravtrykkssignalet slik tekstsignalet er slått av (V1_FINGERPRINT_SIGNAL = false), i stedet for å droppe båndene med migrasjon. Fingerprint.ts, båndene, de lagrede fingeravtrykkene og derive blir som de er, så stage 2 kan måle på nytt. Rapporten skal si at jeg bestemte det ut fra regelen og de blinde parene (25,2 % mot 25,1 % presisjon, −35,6 pp recall), og at testen for båndene ikke skiller ett bånd fra fingeravtrykket. Tester for hver egenskap, og mutasjonene skal feile.
2. Teksten i appen og EXPERIENCE rettes i denne PR-en, nå for både trinn 4 og trinn 5. Vis meg først hvordan trakten, «Grunnlag for treff», «Hvorfor med», «Merknad» og forklaringen for ✦ blir, med ny tekst, før den står i nb.json og EXPERIENCE.
Oppstrøms: list alle steder i PRD-en (FR-10, FR-11, FR-13, FR-14, FR-16, FR-73, §9, §10), det tekniske notatet, epics.md (5.2, 5.4, 5.6) og briefen som lover at trinn 4 eller 5 virker i v1, og foreslå rettelsen. Særlig FR-73 og Story 5.4, som lover at demo B viser at fingeravtrykket skiller et produktselskap fra konsulenter. Ikke rør seed/coverage.json før rapporten er endelig. Ingen push.
```
*Changed:* the fingerprint signal switched off with no migration (`f116a93`, `bb1f870`); the BMAD session proposed the Peers tab's copy and listed about 90 places upstream that promised stages 4 or 5 in v1.

**10:08**: the funnel's copy and the upstream corrections.
```
Fra meg:
1. Trakten: (a), med denne teksten i peers.funnel.notApplied: «Forretningsmodell og klassifisering ble målt mot et fasitsett og ga ikke klart bedre treff, så de brukes ikke til å velge sammenlignbare selskaper i denne versjonen.»
2. Punkt 2–5 er godkjent.
3. Oppstrøms er godkjent, med to endringer. FR-ene får ikke historikk lagt til. Den ble tatt ut i retroen (tilbakemelding 4.1). FR-10, FR-11 og de andre skal si hvordan v1 virker: trinn 4 og 5 beregnes og lagres, men velger ikke, avgjort av målingen i Story 5.2. Historikken går i .memlog.md. Legg til et åpent spørsmål i §11 om å måle trinn 4 og 5 på nytt i stage 2 med den andre merkeren. Briefen rettes der den er feil, ikke med en merknad øverst, fordi AGENTS.md sier «edit it. Do not append a correction elsewhere». Addendumet kan få en datert merknad.
Vis at hvert av de to vernene har en test som feiler når bare det vernet fjernes. Etter siste seed-lasting kjører du pnpm restore:documents og bekrefter de fire tallene. Kjør hele suiten og e2e med én worker. seed/coverage.json oppdateres med sjekksummen til den endelige rapporten. Ingen push.
```
*Changed:* the Peers tab with three stages and the approved sentence (`096062d`, `3da5329`, `a941f9d`, `3f8334a`); the PRD, technical note, `epics.md`, brief, README, AGENTS.md and key figures (`7e45a49`…`be20b5c`); the spec change log (`ac2a12a`), report version 3 with `seed/coverage.json` (`bb9f894`); the review stopped on one question: text against L1 would pass.

**10:42**: the decision kept.
```
Fra meg:
(a): behold avgjørelsen, begge av. Rapporten og PRD §9/§10 sier at tekst mot L1 ville bestått (+3,919 pp, −2,370 pp), at sammenligningen ikke var fastsatt før kjøringen, og at gevinsten ligger innenfor støyen. Avgjørelsen følger den fastsatte regelen, og spørsmål 26 fastsetter tekst mot L1 før neste måling.
Teksten i trakten blir den jeg godkjente. «Ikke klart bedre» stemmer også mot L1, og nyansen hører hjemme i rapporten og på «Slik fungerer Peerless».
Skriv rekkefølgen i Spec Change Log, med dato og hvem som bestemte: trinn 5 av etter regelen, trinn 4 av etter min avgjørelse ut fra de blinde parene, og tekst mot L1 rapportert, men ikke tatt i bruk. Rett så rad 3–18 i én runde. Deretter kommer rapportversjon 4, coverage.json, seeden, hele suiten, e2e med én worker og pnpm restore:documents med de fire tallene. Ingen push.
```
*Changed:* the review fixes (`ff3121a`…`c1a2c56`), the triage and the order of the decisions (`8aeb43c`), question 26 (`e88a6ef`), report version 4 and its checksum (`4397498`), the session file and AI log (`ef0958e`).

**11:12**: the review session's contributions named, then push.
```
Fra meg:
Før push: session-fila og PR-teksten skal nevne de konkrete bidragene fra review-sesjonen, ikke bare den generelle setningen. Ved sjekkpunktet anbefalte den å definere «uten bånd» som båndet utvidet til lav–høy. Det viste seg å måle hele fingeravtrykket og ikke båndet, og review-sesjonen påpekte det selv etter kjøringen. Før dette som en AI-feil som ble rettet. Den anbefalte også de tre tilleggene (poolsjekken, «ikke definert» og brøker). Etter kjøringen ba den om tallene for de blinde parene før avgjørelsen om båndene, og anbefalte å slå av fingeravtrykkssignalet i stedet for en migrasjon. I forslagene rettet den at FR-ene ikke skal få historikk, og at briefen rettes i stedet for å få en merknad øverst. Skriv for hver at jeg bestemte det, etter anbefaling fra review-sesjonen. Commit det, push så branchen og åpne PR-en mot main med Closes #64. Si fra når CI er grønn.
```
*Changed:* the session file, PR text and AI log credit the review session's contributions one by one (`f1d7cff`); the branch pushed and PR #65 opened.

### Prompts to the review session

- `gi meg prompt` (11-14): the review session read Story 5.2 and the labelled set's README, counted in the database, totals only, that all 845 labelled companies are classified (none `sample`) and 776 have a 2025 fingerprint, and drafted the 08:56 prompt: definitions and script committed before any real run, totals only, both outcomes planned.
- The BMAD session's checkpoint (11-15): the review session recommended widening a band to low–high for "without a band", the band rule on L2 with Meinich deciding, the first round's full table, and three additions: a labelled candidate no longer in the pool counted, precision "ikke definert" rather than 0, and fractions or Decimal for the 3 pp comparison. It drafted the 09:09 prompt. Its band definition turned out to measure the whole fingerprint, not the band.
- The BMAD session's result (11-15): the review session recommended keeping the fixed rule's verdict on stage 5, pointed out that its own band definition had measured the whole fingerprint, and asked for the blind pairs before any band decision. It drafted the 09:28 prompt.
- The blind pairs (11-15): the review session noted that with stage 5 off the v1 funnel lost a third of true peers for no precision, and recommended switching the fingerprint signal off rather than dropping the bands with a migration. It drafted the 09:59 prompt.
- The copy and the upstream list (11-15): the review session proposed the funnel sentence's wording, and corrected two parts of the proposal: no history added to the FRs (lecturer feedback 4.1), and the brief edited where wrong rather than given a note at the top (AGENTS.md). It drafted the 10:08 prompt.
- The lost baseline (11-15): the review session recommended keeping both signals off, because switching the text back on against L1 would choose the comparison after the result, and keeping the approved sentence. It drafted the 10:42 prompt.
- The BMAD session's final report (11-15): the review session checked that the report holds no orgnr, the checksum, the row counts and the order of the decisions, found that the credits were only general, and drafted the 11:12 prompt.
- `ci er grønn` and `post review` (11-15): the review session checked the signals, the report, the brief and question 26 and posted the review.
- `merget kan du også fikse main treet` (11-15): the review session moved the main folder to `main` and did the housekeeping.

### Result

Precision and recall for each layer, on 900 labelled pairs, with the blind pairs, `usikker` and the stricter first round reported apart. Stage 5 is not kept by the rule fixed before the run, and stage 4 is switched off by the human's decision from the blind pairs: in v1 both are computed and stored but select nothing, and the group is stages 1–3. Text against L1 would pass the same bounds; it is reported, not used, and question 26 fixes it before stage 2 measures again. `seed/coverage.json` marks 62.100 as measured.

### Checks before merging

The review session checked that the report holds no nine-digit number, the checksum in `seed/coverage.json`, the exact stage-5 comparison, that only the measurement turns the signals on, the brief and the FRs, question 26, the restored row counts and the PR text's credits. CI was green on `f1d7cff`. At the human's request (`post review`), the review session posted the GitHub review with five line comments. The PR was merged at 11:25 UTC on 2026-11-15 as `77b4f12`.

## Story 3.1a: the engine computes every key figure (#66, PR #67)

Every `Fra meg:` prompt below was drafted by the review session and pasted by the human, who made the decisions in it.

### Prompts to the BMAD session

**2026-11-15 14:05**: the prompt that opened Story 3.1a. The same text was pasted a minute earlier, at 14:04, into the previous BMAD session, which did not act on it; the human then opened a fresh session and pasted it there.
```
Fra meg:
/bmad-build Story 3.1a: The engine computes every key figure (epics.md, Story 3.1a). Lag branchen story/3.1a-engine-key-figures fra origin/main, og opprett issuet.

Stopp ved sjekkpunktet før du endrer kode, og vis meg:
(a) Utsatt arbeid: hver oppføring i deferred-work.md som nevner Story 3.1a eller Epic 3, også den om at provenance trenger utledede tellere (FR-64). For hver: tas den inn, eller flyttes den til en navngitt story, og hvorfor.
(b) Nøkkeltallene: for hvert av 1–14 og kontantandel formelen fra docs/key-figures.md, kilden (API eller dokument), retningen og kronebeløpet, og hva som finnes i motoren i dag og hva som er nytt.
(c) Utledning: hvilke dokumentkomponenter som kan utledes fra oppgitte summer (bare i src/engine), at en utledet dokumentomsetning på 5 kr eller mindre ikke regnes som positiv, og at ingenting settes til 0. Si også hvilke stier inn i motoren som ikke er voktet (AD-15), særlig fjorårskolonnen for omsetningsveksten.
(d) Referansetilfellene: hvilke selskaper og år, med kilden. De skal være demoselskaper eller fra OCR-referansesettet, stå på allow-listen og ikke være i fasitsettet. Si hvordan hver forventet verdi regnes ut uten motoren (tallene slik de står i regnskapet, regnet med brøker, med side), og hvilke tilfeller som dekker negativ egenkapital, null omsetning, en manglende komponent og avvikende regnskapsår.
(e) Kroner for 9, 10 og 11: formlene, eksakte desimaler, avrunding bare i formatteren, markert som engangsbeløp, og styrke uten beløp ved eller over beste fjerdedel.
(f) Gulvet: under 10 peers med tall fra samme kilde gir fraværet under gulvet med antallet, og ingen sammenligning eller kroner.
(g) B1–B3: ditt forslag for hver, med antall kolonner der de to kildene for sumOmloepsmidler gir forskjellig svar i dag (bare totaler). Si hva B1 gjør med digestene for fingeravtrykkene, derive og seeden, og at fingeravtrykket ikke velger i v1 (Story 5.2).
(h) Identitetene: hvordan genererte øre-inndata lages, og at likheten er eksakt med Decimal og uten toleranse.
Ny tekst forventes ikke, siden 3.1b viser tallene. Hvis det kommer tekst, vis den til meg først.

Regler: ingen klassifisering, fingeravtrykk eller nøkkeltall per orgnr for fasitsettet. Tall fra dokumentene kommer bare fra selskaper på allow-listen. Hver rad i I/O-matrisen nevner testen som feiler hvis koden fjernes, og rapporten viser hva som ble fjernet og hvilken test som feilet. En formel endres i docs/key-figures.md og i koden i samme commit. Penger er aldri flyttall. PR-en sier hva som kan gå galt med formlene for dokumenttallene og kronebeløpene, med begrunnelse i ai-log, og lister håndutregningen bak hver forventet verdi. Små commits. Etter siste seed-lasting kjører du pnpm restore:documents og bekrefter de fire tallene. Kjør hele suiten før første push, og e2e med én worker. Ingen push før jeg sier fra. PR-en skal ha linjen «Planning documents:». pnpm classify kjøres ikke, og ingen dump slettes.
```
*Changed:* issue #66, the branch and the spec draft, stopped at the checkpoint with the answers to (a)–(h), the reference companies, and six questions: empty cost lines, growth's prior column, B1, B2, B3 and kroner outside NOK.

**14:28**: the answers to the six questions.
```
Fra meg:
1. B, med én endring: når nøyaktig én kostnadslinje er tom, utledes den som sumDriftskostnad minus de andre linjene, også når restbeløpet er større enn 5 kr. Det er en ekte utledning fra den oppgitte summen (AGENTS.md: «Derive missing components … do not default to zero»). Når to eller flere er tomme, settes hver til 0 bare hvis restbeløpet er innenfor 5 kr, som i R2. Ellers er de udefinert. En negativ utledet linje gir udefinert. Alt merkes derived. Vis meg antallet kolonner som får alle fem linjene med denne regelen.
2. B: vekst er line_not_read_safely når API-sjekken til fjorårskolonnen feiler på omsetningen. De kolonnene som ikke kan sjekkes, står som uvoktet i AD-15.
3. A. 4. A. 5. A.
6. Ingen kronebeløp utenfor NOK, med en egen grunn som motoren returnerer. Skriv det i docs/key-figures.md i samme commit som koden.
Spec-en holdes samlet. Skriv svarene inn i den frosne delen og vis meg den før koden endres.
```
*Changed:* the decisions written into the frozen spec; the BMAD session counted 1 815 columns with every cost line under the rule as given and asked whether a remainder within −5 kr should give 0.

**14:36**: the rounding band both ways.
```
Fra meg:
B, med én presisering. Et restbeløp innenfor ±5 kr er avrunding og gir 0, også når det er positivt, både med én og med flere tomme linjer. Når én linje er tom og restbeløpet er over 5 kr, utledes linjen som restbeløpet. Under −5 kr er linjen udefinert, og når flere linjer er tomme og restbeløpet er utenfor ±5 kr, er de udefinert. Alt merkes derived. Bekreft at 1 962 kolonner får alle fem linjene. Frys vedtaket, godkjenn spec-en og fortsett med implementeringen. Ingen push.
```
*Changed:* decision 1 frozen with 1 962 columns (`f5125af`); the engine with exact fractions and every input named (`875b4cd`), the document figures, capital kroner and benchmark (`02cfc13`, `652c9ef`), the reference cases and identity tests (`55dc495`, `1179453`, `0bd257b`), B1–B3 (`fb0e111`, `2083aad`) and the docs upstream (`ad7ef4e`, `8db1eef`); the BMAD session stopped on a matrix row that named the wrong figure for R3.

**15:21**: the R3 row corrected.
```
Fra meg:
Ja, rett raden til «kundefordringer → 9; bankinnskudd → 11 og kontantandel; 10 definert», med en oppføring i Spec Change Log, med dato og at jeg bestemte det. Koden følger docs/key-figures.md (9 leser kundefordringer, 11 og kontantandelen leser bankinnskudd), og raden var feil. La historikken stå. Gå videre til kodegjennomgangen. Ingen push.
```
*Changed:* the row corrected in the spec change log (`54e3f14`), the review triage and fixes (`87545d6`, `dbc5140`), the session file and AI log (`e03aedd`).

**16:09**: the review session's part named, then push.
```
Fra meg:
Før push: session-fila og PR-teksten skal si hva review-sesjonen gjorde (AGENTS.md). Den skrev promptene jeg limte inn og anbefalte svarene. I vedtak 1 rettet den forslaget ditt om å sette tomme linjer til 0: én tom linje utledes som restbeløpet, fordi AGENTS.md sier «derive … do not default to zero», og avrundingsbåndet på ±5 kr gjelder begge veier, også positivt. Den anbefalte vedtak 2–6, og kravet om at referanseselskapene skal stå på allow-listen og være utenfor fasitsettet. Før PR-en regnet den alle de forventede verdiene for de ti dokumenttilfellene på nytt fra transkripsjonene med brøker, uten motoren: 99 av 100 stemmer, og den ene forskjellen er villet (fjorårskolonnen for 936252710 i 2024 feilet avstemmingen). Skriv for hver avgjørelse at jeg tok den etter anbefaling fra review-sesjonen. Commit, push branchen og åpne PR-en mot main med Closes #66. Si fra når CI er grønn.
```
*Changed:* the session file and PR text credit the review session (`f7b5387`); the branch pushed and PR #67 opened.

### Prompts to the review session

- `klar for åpningsprompt` (11-15): the review session read Story 3.1a, the deferred entries and the reference tests, and drafted the 14:05 prompt: expected values computed without the engine, reference companies allow-listed and outside the labelled set, and the unguarded prior-column path named.
- `takk - hvor mange linjer kode har vi pt?` (11-15): the review session counted the tracked lines: about 26 400 of production code and 28 100 of tests.
- The BMAD session's checkpoint (11-15): the review session checked the six reference companies against the allow-list and the labelled set and split the empty cost lines by how many were empty. It found that setting an empty line to 0 when one line was empty defaulted to zero instead of deriving the remainder (AGENTS.md), and recommended the remainder for decision 1 and the BMAD session's options for 2–6. It drafted the 14:28 prompt.
- The BMAD session's question on negative remainders (11-15): the review session recommended one rounding band of ±5 kr for both signs, and checked that the counts sum to 1 962. It drafted the 14:36 prompt.
- The BMAD session's R3 row (11-15): the review session confirmed against `docs/key-figures.md` that figure 9 reads `kundefordringer` and figures 11 and kontantandel read `bankinnskudd`, and drafted the 15:21 prompt.
- The BMAD session's final report (11-15): the review session recomputed every expected value of the ten document cases from the human's transcriptions with fractions, without the engine (99 of 100 matched; the one difference is the failed prior column, by design), found that neither the session file nor the PR draft named the review session, and drafted the 16:09 prompt.
- `er ci grønn` and `post review` (11-15): the review session checked CI and posted the review, moving one comment that named a line outside the diff.
- `merget` (11-15): the review session moved the main folder to `main` and did the housekeeping.

### Result

The engine computes key figures 1–14 and kontantandel as exact fractions, with every input named and whether it was derived. An empty cost line is derived from sum kostnader: within ±5 kr it is 0, one line above 5 kr is the remainder, anything else is undefined. Growth is not read from a prior column the register disagrees with, the capital kroner for 9–11 have no amount outside NOK, both identities hold exactly, and R3 and derive read the document's filing through one fragment.

### Checks before merging

The review session recomputed the ten document cases' expected values independently (99 of 100; the one difference intended), and checked the companies, `documentCostLines`, the prior-column guard, `not_nok`, B2, the restored row counts and the PR text's credits. CI was green on `28b5df1`. At the human's request (`post review`), the review session posted the GitHub review with five line comments. The PR was merged at 16:23 UTC on 2026-11-15 as `e447810`.

## Story 3.1b: the full key-figure table (#68, PR #69)

Every `Fra meg:` prompt below was drafted by the review session and pasted by the human, who made the decisions in it.

### Prompts to the BMAD session

**2026-11-15 16:28**: the prompt that opened Story 3.1b.
```
Fra meg:
/bmad-build Story 3.1b: The full key-figure table (epics.md, Story 3.1b). Lag branchen story/3.1b-full-key-figure-table fra origin/main, og opprett issuet.

Stopp ved sjekkpunktet før du endrer kode, og vis meg:
(a) Utsatt arbeid: hver oppføring i deferred-work.md som nevner Story 3.1b eller tabellen for nøkkeltall og gap. For hver: tas den inn, eller flyttes den til en navngitt story, og hvorfor.
(b) Hvem som kan vise hva: i den committede seeden og lokalt med dumpen, hvor mange subjekter som har minst 10 peers med dokumenttall fra samme kilde (bare totaler). Hvilket subjekt bruker e2e-testen for en full dokumentsammenligning, under gulvet, et subjekt med feilet regnskap (det syntetiske fra 2.9) og «Ikke i demodataene»? Hvis ingen seedet subjekt kan vise en full dokumentrad på CI, foreslå hvordan det testes, og si hva som må vente til Story 5.4.
(c) Radene: gruppene og rekkefølgen mot docs/key-figures.md og EXPERIENCE, og for hver rad hver tilstand den kan ha: verdi, under gulvet, udefinert med årsak, ikke lest i v1 (7 og 8), not_nok, target_not_positive (11), styrke og ingen kronebeløp. Si hvilken tekst hver tilstand bruker, og om tabellen kan sorteres (kontantandel skal ikke kunne det).
(d) Payloaden (AD-4): nøyaktig hva som sendes til siden for hvert tall. Det gjelder subjektets verdi, peerverdiene bak og kronebeløpet. Vis at rå øre-linjer fra dokumentene ikke sendes, og hvilken test som feiler hvis de blir sendt.
(e) Kronecellene: at beløpet fra 3.1a avrundes én gang i formatteren, med «engangsbeløp», og at «Se forklaring av marginen» ikke er en lenke før Story 3.3.
(f) Telefon: mønsteret fra Story 1.8 på 375 og 320 px for alle radene, også gruppen med kostnadsandeler.
(g) Norsk tekst: all ny tekst som ikke står ordrett i Story 3.1b eller EXPERIENCE. Vis meg den før den står i nb.json og EXPERIENCE.

Regler: ingen klassifisering, fingeravtrykk eller nøkkeltall per orgnr for fasitsettet, og ingen tester som navngir selskaper derfra. Tall fra dokumentene kommer bare fra selskaper på allow-listen. Hver rad i I/O-matrisen nevner testen som feiler hvis koden fjernes, og rapporten viser hva som ble fjernet og hvilken test som feilet. Underagenten skal ikke skrive om godkjent tekst, og en test sjekker den ordrett. PR-en sier hva som kan gå galt med payloaden og visningen av kronecellene, med begrunnelse i ai-log. Små commits. Sjekk 375 og 320 px underveis. Etter siste seed-lasting kjører du pnpm restore:documents og bekrefter de fire tallene. Kjør hele suiten før første push, og e2e med én worker. Ingen push før jeg sier fra. PR-en skal ha linjen «Planning documents:». pnpm classify kjøres ikke, og ingen dump slettes.
```
*Changed:* issue #68, the branch and the spec draft, stopped at the checkpoint with the answers to (a)–(g): no subject, in the seed or locally, has 10 peers with document figures, because the manifest lists only the 20 allow-listed orgnrs; and five questions: group headings, the place of the EBITDA margin, the popover, a third committing e2e fixture, and the new copy.

**16:55**: the answers at the checkpoint.
```
Fra meg:
1. A. 2. A. 3. A: egen komponent, ingen ny avhengighet.
4. B: et tredje e2e-oppsett i prosjektet synthetic, med ett syntetisk subjekt og 10 syntetiske peers med avstemte dokumentkolonner på manifestet, under de samme vernene som de to andre (bare lokal vert, navnesjekk før sletting, ryddet før og etter og i global-setup). Omsetningen skal ligge utenfor båndene til demo A og B på alle steg. Skannet av payloaden skal sjekke at ingen dokumentøre fra subjektet eller peerne kommer til siden. Ekskluder én peer for å vise under gulvet (9 av 10). Oppdater AGENTS.md: tre tester lagrer rader.
5. Teksten i (g) er godkjent.
Utsatt arbeid: greit slik du foreslår. Oppføringene som flyttes, skal nevne Story 3.7 som eier i deferred-work.md.
Spec-en holdes samlet. Skriv svarene inn i den frosne delen, sett spec og story til ready-for-dev og fortsett. Ingen push.
```
*Changed:* the spec approved (`952a4f6`); the document benchmark, copy, rows, table and the prior-column test (`233aac3`…`5783e5a`), the phone fix and e2e with the third committing fixture (`4cb75e3`, `43bce8a`, `75f92b6`), the docs (`5ec0b00`), the review fixes and triage (`4720b82`, `f0368d6`, `9bf7a32`); the full verification stopped during `pnpm build` for lack of memory.

**18:31**: one step at a time.
```
Fra meg:
Jeg har lukket det jeg kan. Kjør i denne rekkefølgen, én ting om gangen: pnpm build, så pnpm test:e2e med én worker, så pnpm test:db på nytt så antallet vises. Kjør til slutt pnpm restore:documents og bekreft de fire tallene. Stopper noe på grunn av minne igjen, si fra i stedet for å starte på nytt. Skriv så session-fila, sesjonsloggen og PR-teksten. Ingen push før jeg sier fra.
```
*Changed:* the build, e2e (168 of 168) and `pnpm test:db` (200) passed, the restore printed the four counts; the session file (`ee53628`) set the spec to done while the story stayed at review.

**2026-11-18 18:33**: the days space, the status, the review session's part, then push.
```
Fra meg:
1. Hardt mellomrom foran «dager» er godkjent, slik som de andre enhetene. Før det i Spec Change Log med dato og at jeg bestemte det.
2. Spec-en står på done, men storyen står på review. Sett spec-en til in-review. Den settes til done etter merge, slik som i de andre storyene.
3. Session-fila og PR-teksten skal si hva review-sesjonen gjorde (AGENTS.md). Den skrev promptene jeg limte inn og anbefalte 1A, 2A, 3A og 4B. 4B anbefalte den fordi skannet av payloaden ellers ikke ville fange noe før 5.4. Den la til kravet om at de syntetiske selskapene skal ha omsetning utenfor båndene til A og B, og at AGENTS.md skal si tre tester. Den krevde at oppføringene som ble flyttet, skulle få Story 3.7 som eier. Da bygget stoppet, fant den hvilke prosesser som brukte minnet, og ba om én ting om gangen og tallet for test:db. Skriv for hver avgjørelse at jeg tok den etter anbefaling fra review-sesjonen.
Commit, push branchen og åpne PR-en mot main med Closes #68. Si fra når CI er grønn.
```
*Changed:* the hard space recorded in the spec change log, the spec back to in-review and the review session credited (`85a2376`); the branch pushed and PR #69 opened (`48ced59`).

### Prompts to the review session

- `klar for åpningsprompt til 3.1b` (11-15): the review session read Story 3.1b and drafted the 16:28 prompt, asking which subjects can show a full document comparison on CI, what the payload carries, and every state per row.
- The BMAD session's checkpoint (11-15): the review session recommended 1A, 2A and 3A, and 4B because the payload scan would otherwise catch nothing before Story 5.4; it added that the synthetic companies' revenues lie outside demo A's and B's bands and that AGENTS.md says three tests commit rows, and that the moved deferred entries name Story 3.7. It drafted the 16:55 prompt.
- The BMAD session's report that the build stopped (11-15): the review session measured 2.5 GB free of 15.7, named the processes using it, and drafted the 18:31 prompt with one step at a time and the `test:db` count.
- The BMAD session's final report (11-18): the review session found the spec at done while the story was at review, and no credit for the review session, recommended the hard space, and drafted the 18:33 prompt.
- The BMAD session's report that PR #69 was open (11-18): the review session checked the payload scan, the band guard, the capital amounts by hand and the counts, and drafted the review.
- `ci er grønn post review` (11-18): the review session posted the review.
- `merget - fikser du treet og resten` (11-18): the review session moved the main folder to `main`, put the BMAD session's session-log update, committed after the push, on `main`, and did the housekeeping.

### Result

The Nøkkeltall og gap tab shows every key figure, grouped as in `docs/key-figures.md`: the cost shares under the margin, the check row, the no-direction rows, the capital kroner for 9–11 rounded once with "engangsbeløp", below the floor, a failed subject and "Ikke i demodataene" with its popover and State block, and the phone pattern at 375 and 320 px. Only strings and strip marks reach the client. A third committing e2e fixture, eleven synthetic companies with document figures, gives the payload scan document øre to catch before Story 5.4.

### Checks before merging

The review session checked the payload scan, the synthetic companies' bands and guard, the three capital amounts by hand, the cleanup after e2e, the restored row counts, the statuses and the PR text's credits. CI was green on `48ced59`. At the human's request (`post review`), the review session posted the GitHub review with three line comments. The PR was merged at 18:58 UTC on 2026-11-18 as `3177ac7`.

## Story 3.2: the two decompositions (#70, PR #72)

Every `Fra meg:` prompt below was drafted by the review session and pasted by the human, who made the decisions in it. The BMAD session ran in a fresh transcript, opened with `/clear` at 19:05.

### Prompts to the BMAD session

**2026-11-18 19:05**: the prompt that opened Story 3.2.
```
Fra meg:
/bmad-build Story 3.2: The two decompositions (epics.md, Story 3.2). Lag branchen story/3.2-decompositions fra origin/main, og opprett issuet.

Stopp ved sjekkpunktet før du endrer kode, og vis meg:
(a) Utsatt arbeid: hver oppføring i deferred-work.md som nevner Story 3.2 eller dekomponeringene. For hver: tas den inn, eller flyttes den til en navngitt story, og hvorfor.
(b) Faktorene: hvor driftsmargin og totalkapitalens omløpshastighet (sumDriftsinntekter / sumEiendeler) regnes ut i motoren, hver mot sin egen median og med sin egen grense på 10 peers. Vis testen som feiler hvis et produkt av faktorene noen gang regnes ut eller vises, og testen som feiler hvis omløpshastigheten får beste fjerdedel, Plassering eller kroner, eller kalles nøkkeltall 11.
(c) Lønnsnivå eller produktivitet i v1: at begge faktorene viser tilstanden «ikke lest i v1» fra Story 2.9, at ingen median regnes ut, og hvilken test som viser det.
(d) Komponenten: shadcn og Radix er ikke installert, og 3.1b laget popoveren selv. Foreslå enten en egen komponent med button, aria-expanded, aria-controls, caret med aria-hidden og Enter og Space, eller @radix-ui/react-collapsible festet til eksakt versjon. Si hva du anbefaler og hvorfor.
(e) Telefon: hvordan utfoldingen åpner under radgruppen på 375 og 320 px, og ikke inni raden, sammen med utvidelsesradene fra 3.1b, uten at siden scroller sidelengs.
(f) Payloaden (AD-4): hva som sendes for hver faktor, og at ingen rå øre-tall sendes.
(g) E2e: hvilket subjekt viser «Margin eller kapitalbruk?» med full sammenligning (demo A har API-tallene i seeden), og hvilket viser grensen på 10 peers.
(h) Norsk tekst: all ny tekst som ikke står ordrett i Story 3.2 eller EXPERIENCE. Vis meg den før den står i nb.json og EXPERIENCE.

Regler: ingen klassifisering, fingeravtrykk eller nøkkeltall per orgnr for fasitsettet, og ingen tester som navngir selskaper derfra. Hver rad i I/O-matrisen nevner testen som feiler hvis koden fjernes, og rapporten viser hva som ble fjernet og hvilken test som feilet. Underagenten skal ikke skrive om godkjent tekst, og en test sjekker den ordrett. Spec-en går til in-review sammen med storyen og settes til done først etter merge. PR-en sier hva som kan gå galt når faktorer av pengetall vises side om side, med begrunnelse i ai-log, og hva review-sesjonen bidro med. Små commits. Sjekk 375 og 320 px underveis. Etter siste seed-lasting kjører du pnpm restore:documents og bekrefter de fire tallene. Kjør hele suiten før første push, og e2e med én worker, én ting om gangen. Stopper noe på grunn av minne, si fra i stedet for å starte på nytt. Ingen push før jeg sier fra. PR-en skal ha linjen «Planning documents:». pnpm classify kjøres ikke, og ingen dump slettes.
```
*Changed:* issue #70, the branch and the spec draft, stopped at the checkpoint with the answers to (a)–(h): shadcn and Radix are not installed although epics.md, DESIGN.md and EXPERIENCE.md say they are, EXPERIENCE :220 contradicts the story outside the seed, and six questions: the component, the pay factors outside the seed, the driftsmargin factor's fields, the phone indent, the årsverk deferred entry and the new copy.

**19:15**: the answers at the checkpoint.
```
Fra meg:
1. Egen komponent. Rett alle stedene som sier at shadcn brukes: epics.md, DESIGN.md og EXPERIENCE.md, også stack-linja i EXPERIENCE (:320, «shadcn 4.21»), og det tekniske notatet hvis det står der. Ingenting i koden bruker shadcn.
2. Følg storyen: «ikke lest i v1» også utenfor seeden, og rett EXPERIENCE :220. Motoren gir not_read_in_v1 for 7 og 8 på alle grunnlag.
3. Ja, de samme feltene som omløpshastigheten. 4. 16 px på telefon. 5. Ja, legg til merknaden om v1. 6. Teksten er godkjent.
Til (b): testen som forbyr multiply skal bare gjelde dekomponeringsfaktorene, eller ha en liste over unntak med begrunnelse, så den ikke treffer lovlig regning som kronebeløpene for 9–11. Vis at den feiler når et produkt av faktorene legges inn.
Skriv svarene inn i den frosne delen, sett spec og story til ready-for-dev og fortsett. Ingen push.
```
*Changed:* the spec ready for dev (`e7c0485`, `3762f9f`); the engine's total asset turnover, copy, factor views, the hand-written fold-out, the table and the never-multiplied test (`4c2ccad`…`17516d1`), e2e (`68182a5`), the planning documents with every shadcn statement corrected (`5c6b2ab`), spec and story in review (`40fcda0`); then the review, whose triage asked three questions.

**2026-11-19 07:11**: the answers after the review.
```
Fra meg:
1. A: én linje «Midtre halvdel: x–y %» / «Midtre halvdel: x–y» per sammenlignet faktor, med teksten som finnes fra før.
2. Godta koden («↑ Høyere er bedre» for driftsmarginen, «Ingen retning» for omløpshastigheten). Rett beslutning 3 i Spec Change Log, og skriv at rettelsen kom fra reviewen.
3. Ikke noe issue, og ikke fjern eller endre technology.md. Faglærer (Bård Pettersen) la den inn i 151d56a som referanse for arkitekturarbeidet, og den skal stå. Ta den ut av dokumentlista i spec-en (linje 105). Skriv i triagerad 12 at den er faglærerens referanse og står urørt, og fjern «stray» i ai-log.
Før svarene inn i Spec Change Log med dato og at det er min beslutning. Ta dem i samme omgang som de tolv rettelsene, med rettelsene i en egen commit. Kjør så full verifisering: seed, restore:documents, e2e med én worker, og telling av syntetiske rester etterpå. Ingen push.
```
*Changed:* the triage and the three decisions in the Spec Change Log (`5228cd1`): the midtre halvdel as text for each compared factor, the direction text "↑ Høyere er bedre" accepted and decision 3 corrected, and `technology.md` left untouched as the lecturer's reference; the review fixes (`9956815`) and an import cycle they introduced (`5a50df9`); the session file (`668b0fa`). The full verification passed; the BMAD session asked about a Next.js advisory the build reported and about the credits.

**07:37**: the Next.js issue, the credits, then push.
```
Fra meg:
1. Ja, opprett et GitHub-issue for Next.js-varselet: festet versjon (next 16.4.2), hva varselet sa (med ID hvis det står), at ingen oppgradering er gjort, og at den skal tas som en egen story med full verifisering. Lenk issuet fra loggen i stedet for å ha det som åpent punkt der.
2. Ja, rett sesjonsfila og PR-teksten. Promptene merket «Fra meg» er skrevet av review-sesjonen (en egen Claude-økt) og limt inn av meg. Review-sesjonen anbefalte: å rette alle shadcn-omtalene, også EXPERIENCE :320 og det tekniske notatet; «ikke lest i v1» også utenfor seeden; at produkttesten bare skal gjelde faktorene, og at den skal vises å feile; A for midtre halvdel; å godta koden for retningsteksten; og at technology.md er faglærerens referanse og skal stå urørt (der rettet den premisset ditt). Beslutningene er mine.
Commit rettelsen, og push og opprett PR-en med «Closes #70» etterpå.
```
*Changed:* issue #71 for the Next.js advisory, the session file and PR text crediting the review session (`ddaee67`), the branch pushed and PR #72 opened (`5078c11`).

**07:39**: the same text pasted again.
```
Fra meg:
1. Ja, opprett et GitHub-issue for Next.js-varselet: festet versjon (next 16.4.2), hva varselet sa (med ID hvis det står), at ingen oppgradering er gjort, og at den skal tas som en egen story med full verifisering. Lenk issuet fra loggen i stedet for å ha det som åpent punkt der.
2. Ja, rett sesjonsfila og PR-teksten. Promptene merket «Fra meg» er skrevet av review-sesjonen (en egen Claude-økt) og limt inn av meg. Review-sesjonen anbefalte: å rette alle shadcn-omtalene, også EXPERIENCE :320 og det tekniske notatet; «ikke lest i v1» også utenfor seeden; at produkttesten bare skal gjelde faktorene, og at den skal vises å feile; A for midtre halvdel; å godta koden for retningsteksten; og at technology.md er faglærerens referanse og skal stå urørt (der rettet den premisset ditt). Beslutningene er mine.
Commit rettelsen, og push og opprett PR-en med «Closes #70» etterpå.
```
*Changed:* nothing; the BMAD session had already done it.

### Prompts to the review session

- `klar for åpningsprompt til 3.2` (11-18): the review session read Story 3.2 and drafted the 19:05 prompt, asking where each factor is computed against its own median and floor, which test fails if a product of the factors is ever computed or shown, and whether to write the fold-out or pin Radix.
- The BMAD session's checkpoint (11-18): the review session recommended the BMAD session's six answers, added that every statement that the code uses shadcn must be corrected, the EXPERIENCE stack line (:320) and the technical note included, and that the never-multiplied test must cover the factors only, or list its exceptions with reasons, so it does not hit the capital kroner of 9–11. It drafted the 19:15 prompt.
- The BMAD session's review triage (11-19): the review session recommended A for the midtre halvdel and accepting the code for the direction text, and found that the BMAD session's premise about `architecture/technology.md` was wrong: the lecturer added it in `151d56a` as a reference, so it stays untouched and is no longer called stray. It drafted the 07:11 prompt.
- The BMAD session's final report (11-19): the review session checked the branch's commits, the statuses, the untouched `technology.md`, the restored row counts with no synthetic company, and the never-multiplied test's scope, recommended an issue for the Next.js advisory and crediting the review session, and drafted the 07:37 prompt.
- `sjekk ci` and `post review` (11-19): the review session confirmed the green run on the PR's head, checked every line comment against the diff's hunks, and posted the review.
- `merget - fikser du treet og resten` (11-19): the review session moved the main folder to `main`, deleted the branch, and did the housekeeping.

### Result

The Nøkkeltall og gap tab has two fold-outs. "Margin eller kapitalbruk?" shows driftsmargin and totalkapitalens omløpshastighet, each against its own median with its own strip, midtre halvdel as text and floor of 10 peers, and never multiplied. "Lønnsnivå eller produktivitet?" shows "Ikke lest i denne versjonen" for both factors on every basis. The fold-out is a hand-written component; nothing in the code uses shadcn, and the planning documents now say so.

### Checks before merging

The review session checked the never-multiplied test's scope and its stated limit, the pay fold-out outside the seed, the corrected shadcn statements and the untouched `technology.md`, the restored row counts with no synthetic company left, the statuses and the PR text's credits. CI was green on `5078c11`. At the human's request (`post review`), the review session posted the GitHub review with five line comments. The PR was merged at 08:00 UTC on 2026-11-19 as `bdff57f`.

## Story 3.3: the margin waterfall (#73, PR #74)

Every `Fra meg:` prompt below was drafted by the review session and pasted by the human, who made the decisions in it. The BMAD session went on in the transcript of Story 3.2, without `/clear`, and was compacted once during implementation.

### Prompts to the BMAD session

**2026-11-19 08:06**: the prompt that opened Story 3.3.
```
Fra meg:
/bmad-build Story 3.3: The margin waterfall (epics.md, Story 3.3). Lag branchen story/3.3-margin-waterfall fra origin/main, og opprett issuet.

Stopp ved sjekkpunktet før du endrer kode, og vis meg:
(a) Utsatt arbeid: hver oppføring i deferred-work.md som nevner Story 3.3, marginfossen eller peer-gruppen samlet. For hver: tas den inn, eller flyttes den til en navngitt story, og hvorfor.
(b) Kildene: hvor hvert av de fem tallene kommer fra for subjektet og for hver peer (sumDriftsinntekter, driftsresultat, varekostnad, lonnskostnad, annenDriftskostnad). Si om en kostnadslinje utledet etter regelen fra 3.1a (documentCostLines) teller i P, om utledet omsetning teller, og hva en kolonne som feilet avstemmingen, mangler eller er utelatt etter R2/R3 gjør med P. Vis hvordan «samme avstemte innsending for referanseåret» sjekkes.
(c) Hvor fossen kan vises: P for demo A og demo B i seeden, og lokalt etter restore:documents, som totaler. Varekostnad, lønn og andre driftskostnader finnes bare i dokumentene, og seeden har dem bare for orgnr på allow-listen. Hvis demo A og B kommer under 10 fordi seeden mangler dokumentene, og ikke fordi peerne mangler linjene, er «bare {n} sammenlignbare har alle kostnadslinjene» feil grunn. Vis hva de to viser, og foreslå teksten. Si hvilket subjekt som viser fullt vannfall i e2e (det syntetiske oppsettet fra 3.1b har nøyaktig 10 peers), og hvor testene for 9 og 10 ligger.
(d) Subjektet mangler en komponent: storyen gir samme setning som for færre enn 10 i P, men da kan n være 10 eller mer. Vis hva som vises når subjektets dokument mangler, feilet avstemmingen eller mangler en linje, og gjenbruk tilstandene fra 2.9 og 3.1a der de finnes.
(e) Avrundingen: funksjonen i motoren, i Decimal. Si hvordan like rester avgjøres (fast rekkefølge), at det som skal fordeles alltid er 0–4 kroner og aldri negativt, og hvordan sluttverdien vises når driftsresultat har øre, slik at start + søyler = slutt holder eksakt. Testene: negative søyler, like rester, rest med begge fortegn, og en egenskapstest over mange tilfeldige tilfeller.
(f) Ingen dobbelttelling (FR-30): hvilke beløpsfunksjoner i motoren klynge 1 og 2 tester mot i dag. Økt driftsresultat, implisitt EV og kortsummer kommer i 3.4 og 3.5. Si hvordan testen bygges slik at de storiene arver den og ikke kan legge til en søyle uten at den feiler, og hvilken oppføring i deferred-work eller epics.md som sier det. Testen over alle andel-verdier: hvilke verdier, og hvor de er definert.
(g) Diagrammet: Recharts er ikke installert, selv om EXPERIENCE nevner det i stack-lista. Foreslå håndskrevet SVG, slik som fordelingsstripen, eller Recharts festet til eksakt versjon, og si hva du anbefaler. Vis hvordan role="img", aria-label, «Vis tallene» med tabellen og forced-colors testes. Hvis det blir uten Recharts, rett alle stedene som sier at koden bruker det, slik som med shadcn i 3.2.
(h) Plassering og lenken: hvor «Hva forklarer marginavviket?» står i forhold til utfoldingene fra 3.2, hvordan «Se forklaring av marginen» åpner den og flytter fokus uten ny rute (check:routes), og på telefon (375 og 320 px, 10 px søyler på felles kroneskala).
(i) Utenfor NOK, og utenfor seeden: hva fossen viser for et subjekt som ikke rapporterer i NOK (motoren gir ellers not_nok), og at et 62.100-selskap utenfor seeden viser «Ikke i demodataene».
(j) Payloaden (AD-4): hva som sendes til klienten, bare strenger og søyleposisjoner, ingen rå øre-tall for subjektet eller peerne. Utvid skannet i e2e/payload.ts hvis det trengs.
(k) Norsk tekst: all ny tekst som ikke står ordrett i Story 3.3 eller EXPERIENCE. Vis meg den før den står i nb.json og EXPERIENCE.

Regler: ingen klassifisering, fingeravtrykk eller nøkkeltall per orgnr for fasitsettet, og ingen tester som navngir selskaper derfra. Hver rad i I/O-matrisen nevner testen som feiler hvis koden fjernes, og rapporten viser hva som ble fjernet og hvilken test som feilet. Underagenten skal ikke skrive om godkjent tekst, og en test sjekker den ordrett. Spec-en går til in-review sammen med storyen og settes til done først etter merge. PR-en sier hva som kan gå galt med dekomponeringen, avrundingen og dobbelttelling, med begrunnelse i ai-log, og hva review-sesjonen bidro med. Små commits. Sjekk 375 og 320 px underveis. Etter siste seed-lasting kjører du pnpm restore:documents og bekrefter de fire tallene. Kjør hele suiten før første push, og e2e med én worker, én ting om gangen. Stopper noe på grunn av minne, si fra i stedet for å starte på nytt. Ingen push før jeg sier fra. PR-en skal ha linjen «Planning documents:». pnpm classify kjøres ikke, og ingen dump slettes. technology.md er faglærerens referanse og røres ikke.
```
*Changed:* issue #73, the branch and the spec draft, stopped at the checkpoint with the answers to (a)–(k): no deferred entry names the story, all five figures can come from one reconciled document column, demo A's and B's P is 0 because none of them is on the manifest, the synthetic fixture gives P exactly 10, the remainder lies in 0–4, Recharts is not installed; and nine questions.

**08:17**: the answers at the checkpoint.
```
Fra meg:
1. Ja, alle fem fra den ene avstemte kolonnen. Skriv i ai-log at sluttverdien kan avvike fra API-ets driftsresultat med opptil toleransen mellom kildene, og legg til en test som viser at subjektets margin i fossen vises likt med Driftsmargin-raden. Hvis de kan vises ulikt, si fra.
2. Ja: utledede linjer og utledet omsetning teller, og R2 brukes på P og subjektet. Et subjekt som faller ut på R2, skal ha en egen grunn, ikke «en regnskapslinje mangler». Vis meg teksten.
3. Ja, med «demodataene»: «Ingen forklaring av marginen: regnskapstallene til de sammenlignbare er ikke i demodataene.»
4. Ja, radens fraværsord, men R2 med sin egen grunn (se 2).
5. Ja. 6. Ja, håndskrevet SVG, og rett alle Recharts-omtalene unntatt technology.md og historiske poster.
7. Ja, men registertesten skal finne beløpsfunksjonene selv, ut fra returtypen med TypeScript-kompilatoren eller alle eksporter fra én modul, og ikke ut fra en liste som må huskes. Vis at den feiler når en ny beløpsfunksjon legges til uten å stå i registeret, og når en total tar med en fossesøyle. workingCapitalReleased vises ikke i 3.3. AC-linjene i 3.4 og 3.5 er godkjent.
8. N2–N6 er godkjent, og N1 med rettelsen i 3.
9. Ja.
Skriv svarene inn i den frosne delen, sett spec og story til ready-for-dev og fortsett. Teksten for R2 vil jeg se før den står i nb.json. Ingen push.
```
*Changed:* decisions 1–9 in the frozen spec; two more questions: whether the waterfall's margin can be shown differently from the Driftsmargin row (yes, on a rounding boundary), and the R2 copy.

**08:19**: the margin and the R2 copy.
```
Fra meg:
10. A: fossens «margin {m}» viser dokumentets margin. Ta med begge testene og avviket i ai-log.
11. Godkjent, med år: «Ingen forklaring av marginen: kostnadslinjene i regnskapet for {år} summerer ikke til sum driftskostnader.»
Sett spec og story til ready-for-dev og fortsett. Ingen push.
```
*Changed:* the spec ready for dev (`c315dd5`, `f72a280`); one R2 predicate, the waterfall, the amount registry and working capital released (`6b9b8e8`…`2af3421`), the copy verbatim (`c3ede59`), the view and the fold-out with the link (`47d6301`, `08a5bca`), e2e and its forced-colours fix (`17d8e9a`, `19940fd`), the planning documents with every Recharts statement corrected and the docs (`d8ec631`, `8a48c8a`), spec and story in review (`a93f7a1`), the review triage (`595fa76`) and its fixes (`8e9e4bb`); e2e then stopped for lack of memory, and `test:db` had failed once in one file right after `pnpm seed` and passed on a rerun.

**11:16**: the exclusion test, the too-few copy, the zero bars and `test:db`.
```
Fra meg:
1. Jeg lukker det jeg kan. Kjør e2e igjen når du har gjort punkt 2, med én worker, og tell syntetiske rester etterpå.
2. Godta testen, men gjør den bestemt: slå fast at fixturen har seed-selskaper i båndet (outside.length > 0), forvent N1 uten ternary, og sjekk at outside.length + 1 ≤ 20, så ekskl ikke avvises ved grensen. Rett raden i Spec Change Log.
3. Ja, «for få»-teksten står som godkjent. Legg n = 0 og n = 1 («bare 1 sammenlignbare») inn i deferred-work.md med Story 5.4 som eier.
4. Ja, avvis nullsøylene.
I tillegg: test:db hadde 28 feil i én fil rett etter seed. Prøv å gjenskape det med pnpm seed og test:db rett etter, og si hvilken fil og hvilken feil. CI kjører i samme rekkefølge. Kan det ikke gjenskapes, skriv det i sesjonsfila.
Ingen push.
```
*Changed:* the exclusion e2e test made determinate (`4eb68d1`) and the matrix row corrected in the Spec Change Log, n = 0 and n = 1 deferred to Story 5.4 (`3783c4c`); e2e passed 180 of 180 with one worker; the `test:db` failure did not recur with `pnpm seed` run right before it; the session file and ai-log (`56f3f86`).

**11:35**: push.
```
Fra meg:
Push branchen og opprett PR-en med «Closes #73», linjen «Planning documents:», hva som kan gå galt med dekomponeringen, avrundingen og dobbelttelling, og hva review-sesjonen bidro med. Nevn feilen i test:db som ikke kom igjen. Lenk PR-en i sesjonsfila.
```
*Changed:* the branch pushed, PR #74 opened, and the session file linked to it (`b242c66`).

### Prompts to the review session

- `klar for åpningsprompt til 3.3` (11-19): the review session read Story 3.3, `docs/key-figures.md` and the code, found that varekostnad, lønn and andre driftskostnader exist only in the documents, so P can hold only companies with document figures and "bare {n} sammenlignbare" would give the wrong reason for a seed without them, that one sentence covers both too few peers and a subject missing a component, that the largest-remainder rounding needs a fixed tie order, that Recharts is not installed, and that some of FR-30's totals do not exist before Stories 3.4 and 3.5. It drafted the 08:06 prompt.
- The BMAD session's checkpoint (11-19): the review session checked that cost shares 3–5 divide by the document's revenue and that "no total without both" is already in `docs/key-figures.md`, recommended the BMAD session's answers, "demodataene" rather than "demoversjonen" in N1, an own reason for R2, and that the registry test find the amount functions itself rather than from a list someone must remember. It drafted the 08:17 prompt.
- The BMAD session's two follow-up questions (11-19): the review session recommended A, the document's margin, so the waterfall agrees with its own bars, and the R2 copy with the year. It drafted the 08:19 prompt.
- The BMAD session's report that e2e had stopped (11-19): the review session measured 2.9 GB free of 15.7 and named the processes, found that the exclusion e2e test chose its expected text with a condition on the data and so would pass whatever the fixture held, recommended keeping the too-few copy with n = 0 and n = 1 deferred to Story 5.4 and rejecting the zero bars, and asked for the one-off `test:db` failure to be reproduced, since CI runs `test:db` right after `pnpm seed`. It drafted the 11:16 prompt.
- The BMAD session's final report (11-19): the review session checked the determinate test, the statuses, the counts, the deferred entry and the credits, and drafted the 11:35 prompt.
- `er ci grønn?` and `post review` (11-19): the review session checked the rounding bound by hand, confirmed the green run on the PR's head, checked every line comment against the diff's hunks, and posted the review.
- `merget - fikser du treet og resten` (11-19): the review session moved the main folder to `main`, deleted the branch, and did the housekeeping.

### Result

The Nøkkeltall og gap tab has "Hva forklarer marginavviket?" under Driftsmargin: a hand-written SVG waterfall from the peer group as a whole to the company through four bars, all from one reconciled document column per company, with R2 applied to P and the subject, the total rounded once and the bars by signed largest remainder in exact bigint arithmetic, and "Vis tallene" with its table; on phone, vertical rows. Every engine function returning kroner is registered in `src/engine/amounts.ts`, and `test/engine/no-double-counting.test.ts` finds them from their return types and fails on an unregistered one or on a total that takes a waterfall bar, a cost share or (11).

### Checks before merging

The review session checked the rounding bound (0 ≤ R ≤ k ≤ 4, exact ties in bar order), the registry test and its stated name-not-data-flow gap, the determinate exclusion test, the restored row counts with no synthetic company left, the statuses, the deferred entry and the PR text's credits. CI was green on `c8e1e11`. At the human's request (`post review`), the review session posted the GitHub review with five line comments. The PR was merged at 12:01 UTC on 2026-11-19 as `c7666c9`.

## Story 3.4: the rest of Oversikt (#75, PR #76)

Every `Fra meg:` prompt below was drafted by the review session and pasted by the human, who made the decisions in it. The BMAD session ran in a fresh transcript, opened with `/clear` at 12:06, and was compacted once after the PR was opened.

### Prompts to the BMAD session

**2026-11-19 12:06**: the prompt that opened Story 3.4.
```
Fra meg:
/bmad-build Story 3.4: The rest of Oversikt (epics.md, Story 3.4). Lag branchen story/3.4-oversikt-cards fra origin/main, og opprett issuet.

Stopp ved sjekkpunktet før du endrer kode, og vis meg:
(a) Utsatt arbeid: hver oppføring i deferred-work.md som nevner Story 3.4, Oversikt, kortene eller beeswarm. For hver: tas den inn, eller flyttes den til en navngitt story, og hvorfor.
(b) Største kapitalgap: hvilke beløp kortet velger mellom. Si hva det gjør når bare én av 9 og 10 finnes (key-figures.md:164 viser da delen alene og ingen total), hvordan like beløp avgjøres, at sammenligningen er eksakt i Decimal før avrunding, og hva kortet viser utenfor NOK og når et beløp mangler. Vis testen som feiler hvis 11 legges sammen med 9 eller 10, hvis en kostnadsandel kvalifiserer, eller hvis kortet rangeres mot hero. Nye beløpsfunksjoner registreres i src/engine/amounts.ts og består FR-30-testene.
(c) Hvor kortet kan vises med tall: 9, 10 og 11 finnes bare i dokumentene. Si hva demo A og B viser i seeden og lokalt etter restore:documents (totaler), og hvilket subjekt som viser et kapitalbeløp i e2e (det syntetiske oppsettet fra 3.1b).
(d) Største styrke: hva «høyest Plassering» rangeres på. Plassering vises i hele prosent. Jeg heller mot å rangere på hele prosent med nummeret på nøkkeltallet ved likhet, så valget kan forklares ut fra det brukeren ser. Si hva du anbefaler. Vis at nøkkeltall uten retning og kontantandel aldri kvalifiserer.
(e) Mangler grunnlag: hva som teller som «uten sammenligning» (under grensen, subjektet mangler tallet, ikke i demodataene, ikke lest i v1), i hvilken rekkefølge, og hva demo A og B viser.
(f) Beeswarm: håndskrevet SVG som fordelingsstripen og fossen, ikke et diagrambibliotek. Vis hvordan prikkene pakkes uten overlapp, at det er deterministisk og testet, og hvilken gruppe som tegnes (gruppen minus ekskl, peers uten driftsmargin). Tooltipen er bare en bekvemmelighet: én åpen om gangen på berøring, og over plottet med strek på telefon. «Fem nærmeste»: nærmest i driftsmargin, slik EXPERIENCE :306 sorterer? Si hvordan like avstander avgjøres.
(g) Byte-like verdier: hvor driftsmarginen formateres, så kompaktlisten, «Vis tallene» og Peers-lista viser nøyaktig samme streng, og testen som sjekker det.
(h) Rutenettet: 12 kolonner på desktop og én kolonne på 375 og 320 px uten sidelengs scrolling. Forklaringsraden er Epic 4s: si om den står tom eller ikke er der, uten plassholder.
(i) Payloaden (AD-4): hva som sendes til klienten for beeswarm og kortene, bare strenger og posisjoner, ingen rå øre-tall. Utvid skannet om nødvendig.
(j) Norsk tekst: all ny tekst som ikke står ordrett i Story 3.4 eller EXPERIENCE. Vis meg den før den står i nb.json og EXPERIENCE.
(k) Utenfor storyen: feilen i test:db i 3.3 (28 feil i én fil rett etter seed) passer med oppføringen fra 2.5c i deferred-work.md (:185–188, copyIn i test/db/seed.test.ts, som har 28 tester). Den har ingen eier. Foreslå en eier, men ikke rett den i denne storyen.

Regler: ingen klassifisering, fingeravtrykk eller nøkkeltall per orgnr for fasitsettet, og ingen tester som navngir selskaper derfra. Hver rad i I/O-matrisen nevner testen som feiler hvis koden fjernes, og rapporten viser hva som ble fjernet og hvilken test som feilet. Ingen test velger forventet verdi ut fra dataene med en betingelse; fixturens tilstand slås fast først. Underagenten skal ikke skrive om godkjent tekst, og en test sjekker den ordrett. Spec-en går til in-review sammen med storyen og settes til done først etter merge. PR-en sier hva som kan gå galt (hvilket kapitalbeløp kortet velger, og at det kan leses som et årlig beløp), med begrunnelse i ai-log, og hva review-sesjonen bidro med. Små commits. Sjekk 375 og 320 px underveis. Etter siste seed-lasting kjører du pnpm restore:documents og bekrefter de fire tallene. Kjør hele suiten før første push, og e2e med én worker, én ting om gangen. Stopper noe på grunn av minne, si fra i stedet for å starte på nytt. Ingen push før jeg sier fra. PR-en skal ha linjen «Planning documents:». pnpm classify kjøres ikke, og ingen dump slettes. technology.md er faglærerens referanse og røres ikke.
```
*Changed:* issue #75, the branch and the spec draft, stopped at the checkpoint with the answers to (a)–(k): the capital card's candidates (working capital only when both 9 and 10 are amounts, else the one that is, and 11), compared in exact Decimal before rounding, demo A and B showing no capital amount because none of their peers is on the manifest, the synthetic fixture of Story 3.1b as the e2e subject, a packed beeswarm in hand-written SVG, and nine questions.

**12:19**: the answers at the checkpoint.
```
Fra meg:
1. Ja til reglene i (b), med rollen 'choice' og proben som legger 11 til 9.
2. Ja: hele prosent, og laveste nummer ved likhet.
3. Ja, 7 og 8 teller. Tomtilstanden testes i enhetstestene.
4. B, men skriv i spec-en prikkenes radius og plottets største høyde ved 1280, 375 og 320 px, hva som skjer når svermen ikke får plass innenfor den høyden, og hvordan selskapets markør vises hvis selskapet ligger utenfor P5–P95. Vis meg det før du implementerer.
5. Ja. 6. Ja. 7. Ja, helt utelatt.
8. 1, 2 og 4–11 er godkjent. K2 endres til: «Ingen kapitalgap blant kapitalnøkkeltallene som har grunnlag for sammenligning.»
9. Ja, Story 5.7. Legg til i bevislinjen at 3.3 hadde 28 feil i én fil rett etter seed (2026-11-19). Fila er ikke bekreftet, men seed.test.ts har 28 tester.
Spec-en kan holdes samlet. Skriv svarene inn i den frosne delen. Sett spec og story til ready-for-dev først når du har vist meg svaret på 4. Ingen push.
```
*Changed:* decisions 1–9 in the frozen spec, K2 in the new wording, the `copyIn` entry owned by Story 5.7 with the 3.3 evidence; the beeswarm's geometry shown before implementation: two server-computed layouts, the radius and the maximum height at 1280, 375 and 320 px, the radius stepping down to 2 and then the swarm growing, edge columns outside P5–P95 and the company marker at the axis end.

**12:33**: the geometry approved, with one condition.
```
Fra meg:
Ja. Én betingelse: den skjulte utformingen skal ha display: none, så skjermleseren bare får én role="img" om gangen. E2e skal sjekke at bare én img med aria-label er tilgjengelig ved 1280, 375 og 320 px. Implementeringsrapporten tar med faktisk radius og høyde for demo A og B og hvor mye beeswarm legger til i payloaden, bare som totaler.
Sett spec og story til ready-for-dev og fortsett. Ingen push.
```
*Changed:* the spec ready for dev and the Epic 3 context (`55be9e8`, `dfb8eb2`); the capital choice, the strength predicate and the shown whole percent (`518b2ef`), the copy verbatim (`6231e28`), the cards and the beeswarm (`c1f1dfb`, `95d9730`), e2e (`7eb4048`), two tests that had passed with their guard removed fixed (`409fa18`, `22ae2d6`), the payload trimmed (`3a282f1`), the docs (`f2cc4ff`), spec and story in review (`6d5c2ea`), the review fixes and triage (`7575bb7`, `df3c9df`, `4cd6803`, `af50f93`); the full e2e run then stopped for lack of memory after 59 passed, and the BMAD session asked how to run e2e and reported the Next.js build stopping with `SecurityFatalError`.

**13:47**: e2e one project at a time, and the Next.js error.
```
Fra meg:
2: ett Playwright-prosjekt om gangen med én worker, og ingenting annet kjørende. Kjør synthetic sist med --no-deps, så de andre prosjektene ikke kjøres på nytt. Global setup kjører likevel og rydder. Stopper en kjøring på minne, si fra og ikke start den på nytt. Tell syntetiske selskaper og manifest-oppføringer etter siste kjøring, og bekreft de fire tallene fra restore.
Next.js: ingen oppgradering i denne storyen. Legg en kommentar på issue #71 om at pnpm build nå av og til stopper med SecurityFatalError, med feiltekst og ID hvis den står, og at en ny kjøring går gjennom. Nevn det i PR-teksten som en kjent risiko for CI, med lenke til #71.
Radius 2 på telefon og payloaden er godkjent. Når e2e er grønn: PR-tekst, sesjonsfil og sesjonslogg som du beskrev. Ingen push før jeg sier fra.
```
*Changed:* e2e per project (chromium 160, db-down 7, synthetic with `--no-deps` 22), after a fix the existing `e2e/failed-subject.spec.ts` asked for (`a231239`), with no synthetic company left; a comment on issue #71; the session file and the log (`247cd88`, `44bf54f`).

**14:53**: push.
```
Fra meg:
Legg en kort tilleggskommentar på #71 om at det ble fire ganger i alt i denne økten, ikke tre. Push branchen og opprett PR-en med teksten fra pr-3-4.md. Lenk PR-en i session-fila og commit og push det.
```
*Changed:* a follow-up comment on #71 (four times, not three), the branch pushed, PR #76 opened, and the session file linked to it (`5fdccb6`).

**15:08**: the CI failure.
```
Fra meg:
CI på #76 feilet i e2e/analysis-states.spec.ts:85 («a route change to another company focuses its h1»), også ved retry. Review-sesjonen leste tracen fra CI-artefakten:
- Etter navigasjonen finnes main h1 to ganger. Den gamle (ADMMIT AS) ligger i <div hidden id="S:0">, React-strømmingens Suspense-segment for demo A sin Oversikt, som aldri ble satt inn på plass.
- React 19.3 samler visningen av ferdige grenser ($RB/$RV). Testen søker før demo A sin side er vist, og klientnavigasjonen etterlater segmentet frakoblet.
- Etter 3.4 er Oversikt for demo A omtrent 245 KB tyngre, så vinduet er lengre på CI.
Brukerne merker ingenting, siden segmentet er skjult. Feilen ligger i testen.
Rett testen så den venter til h1 for demo A er synlig med demo A sitt navn før den søker. Behold main h1 og fokussjekken som de er. Søk gjennom e2e etter andre tester som gjør noe rett etter goto på en analyseside uten å vente på synlig innhold først, og rett dem på samme måte, eller si hvorfor de ikke trenger det. Commit dette som en egen review-fix med årsaken i meldingen. Før det inn i spec-ens triage-logg og i session-fila, og skriv at review-sesjonen fant årsaken. Kjør analysis-states.spec.ts lokalt, og push.
```
*Changed:* `companyShown` in `e2e/seed.ts` and its use in the failing test and four others that acted on an analysis page before it was shown (`860b874`), the triage log's row 25 and the session file (`674796c`).

### Prompts to the review session

- `klar for åpningsprompt til 3.4` (11-19): the review session read Story 3.4, `docs/key-figures.md` and the code, found that 9, 10 and 11 exist only in the documents, that `docs/key-figures.md` shows a part of working capital alone when the other is missing, that "highest Plassering" could rank two figures the user sees as equal, and that the 3.3 `test:db` failure matched the unowned `copyIn` entry from Story 2.5c, whose file has 28 tests. It drafted the 12:06 prompt.
- The BMAD session's checkpoint (11-19): the review session recommended the BMAD session's answers, the `choice` role with a probe that adds (11) to (9), ranking on the whole percent with the lowest figure number on a tie, K2's wording, Story 5.7 as the `copyIn` owner, and the beeswarm's geometry shown before implementation. It drafted the 12:19 prompt.
- The beeswarm's geometry (11-19): the review session approved it on the condition that the hidden layout be `display: none` and e2e check one accessible image at 1280, 375 and 320 px, and asked for the measured radius, height and payload. It drafted the 12:33 prompt.
- The BMAD session's status report (11-19): the review session checked the branch, `display: none` and its e2e check, K2, the `choice` registration and its probe, the `copyIn` owner, and the restored row counts, measured 3.0 GB free of 15.7, recommended one Playwright project at a time with `synthetic` last under `--no-deps`, and a comment on #71 rather than an upgrade. It drafted the 13:47 prompt.
- The BMAD session's final report (11-19): the review session checked the scroll-region fix, the PR text and its credits, and the #71 comment, which said three times where the PR said four. It drafted the 14:53 prompt.
- `ci feilet sjekk ut` (11-19): the review session downloaded the Playwright report from the failed run, read the trace, and found demo A's streamed Suspense segment left hidden in the document (`<div hidden id="S:0">`) after the client navigation, React 19.3 batching the reveal of finished boundaries, and the heavier Oversikt making the window longer on CI. It drafted the 15:08 prompt.
- `post review` (11-19): the review session checked the fix, confirmed the green run on the PR's head, checked every line comment against the diff's hunks, and posted the review.
- `merget - fikser du treet og resten` (11-19): the review session moved the main folder to `main`, deleted the branch, and did the housekeeping.

### Result

Oversikt is DESIGN's card grid: the hero, a beeswarm of driftsmargin in hand-written SVG over P5–P95 with edge columns, two server-computed layouts of which the hidden one is `display: none`, the five nearest peers and "Vis tallene", and three small cards. "Største kapitalgap" picks the largest one-off capital amount and never sums (11) with working capital, registered as a `choice` in `src/engine/amounts.ts`; "Største styrke" ranks on the shown whole percent; "Mangler grunnlag" shows the first figure without a comparison. One column on phone.

### Checks before merging

The review session checked the capital choice and its probe, the strength ranking, `display: none` and its e2e check, K2, the restored row counts with no synthetic company left, the statuses, the `copyIn` owner and the PR text's credits, and found the cause of the first CI failure in its trace. CI was green on `674796c`. At the human's request (`post review`), the review session posted the GitHub review with six line comments. The PR was merged at 16:13 UTC on 2026-11-19 as `bbee937`.

## Story 3.5: Verdi, how much is closable (#77, PR #78)

Every `Fra meg:` prompt below was drafted by the review session and pasted by the human, who made the decisions in it. The BMAD session went on in the transcript of Story 3.4, without `/clear`, and was compacted once during implementation.

### Prompts to the BMAD session

**2026-11-19 16:20**: the prompt that opened Story 3.5.
```
Fra meg:
/bmad-build Story 3.5: Verdi — how much is closable (epics.md, Story 3.5). Lag branchen story/3.5-verdi-closable-share fra origin/main, og opprett issuet.

Stopp ved sjekkpunktet før du endrer kode, og vis meg:
(a) Utsatt arbeid: hver oppføring i deferred-work.md som nevner Story 3.5, Verdi, andel, s_med, medianStepExists eller wire, minst :29 og :235. For hver: tas den inn, eller flyttes den til en navngitt story, og hvorfor. For :235 (teller en del som er en styrke som 0 i arbeidskapitalen?): epics-kravet knytter totalen til at begge delene har nok sammenlignbare, så jeg heller mot 0. Si hva du anbefaler, hva det endrer i kapitalkortet fra 3.4 (largestCapitalGap bruker workingCapitalReleased), og hvilke tester som endres.
(b) s_med: hvor den regnes ut, og om den bæres som brøk (src/engine/fraction.ts) eller Decimal. Ved Til medianen er profittbeløpet (M − r) × sumDriftsinntekter, fordi (T − r) forkortes bort. Vis testen som sjekker at beløpet ved medianen blir det samme som (M − r) × sumDriftsinntekter avrundet én gang (EXPERIENCE :371, 212 807 kr), også for et beløp nær en halv krone. Si hvor steget står når n blir 0 eller 100 etter avrunding, eller er lik et fast steg. Si hvilken tilstand og hvilken grunn det deaktiverte steget får når driftsmarginen er under grensen, ikke i NOK, en styrke, r ≥ M eller M = T, for teksten i storyen passer bare «over medianen».
(c) Medianlinjene på kortene: EXPERIENCE :201 sier at hvert kort har sin egen linje «for that figure», mens :238 sier at alle viser «Median: allerede over» når driftsmarginen er over medianen. Foreslå én regel, også for de to delene av arbeidskapitalen, og rett den andre linjen i EXPERIENCE.
(d) Kortene: hva hvert kort viser for demo A og B (9, 10 og 11 finnes bare i dokumentene, så grunnen er grunnlagets ord som på radene og i 3.4, ikke «for få sammenlignbare»), utenfor NOK og som styrke. Si hvilket subjekt som viser kapitalbeløp i e2e (det syntetiske oppsettet fra 3.1b).
(e) Wire og payload (AD-4, AD-6): hver WireDecimal som sendes til Verdi. Det skal bare være subjektets verdier og s_med, ingen peerverdier ut over det som er tillatt fra før. Si hvordan payload-skannene endres: Verdi tillater nøyaktig disse verdiene og ingenting annet, og Oversikt-skannet fra 3.4 står uendret. Vis typetesten som gjør number for penger eller en andel til en typefeil.
(f) URL-hooken og lenkene: det finnes ingen hook og ingen replaceState i koden i dag. Navngi hooken, og list hver lenke og navigering i analysen (faner, «Endre i Verdi», peer-endringene, ekskluder og gjenopprett, bånd, nullstill, tilbake i error.tsx). Si hvilke som leser gjeldende URL etter replaceState. Fanelenker som bygges på serveren, vil ellers miste andel. For B6: hva peer-change-providerens parse-kontekst gjør med andel=median, og testen som feiler hvis den faller tilbake til 50.
(g) Identitetstesten (AD-6), i Node og i en ekte nettlesermotor: Vitest Browser Mode krever en ny avhengighet festet til eksakt versjon. Alternativet er Playwright med en bunt av motoren, uten ny rute (check:routes). Si hva du anbefaler, og hva det koster i CI-tid og minne.
(h) Avrunding og summer: det skalerte beløpet rundes én gang fra den eksakte verdien, ikke fra det avrundede fulle beløpet. Vis hvilken funksjon server og nettleser begge kaller, hvilken rolle den har i amounts.ts, og testen som feiler hvis en vist total legger sammen to kort.
(i) Telefon og tilgjengelighet: radiogroup med roving tabindex, deaktivert steg som fortsatt kan fokuseres, kunngjøring én gang, fokus som blir på steget, mål på minst 24 × 24, fire faner som brytes, 375 og 320 px uten sidelengs scrolling.
(j) Norsk tekst: all ny tekst som ikke står ordrett i Story 3.5 eller EXPERIENCE. Vis meg den før den står i nb.json og EXPERIENCE.

Regler: ingen klassifisering, fingeravtrykk eller nøkkeltall per orgnr for fasitsettet, og ingen tester som navngir selskaper derfra. Hver rad i I/O-matrisen nevner testen som feiler hvis koden fjernes, og rapporten viser hva som ble fjernet og hvilken test som feilet. Ingen test velger forventet verdi ut fra dataene med en betingelse; fixturens tilstand slås fast først. Nettleseren regner bare med src/engine, aldri med Number() på penger. Nye avhengigheter festes eksakt og nevnes i PR-en. Underagenten skal ikke skrive om godkjent tekst, og en test sjekker den ordrett. Spec-en går til in-review sammen med storyen og settes til done først etter merge. PR-en sier hva som kan gå galt med skalering av penger i nettleseren og med wire-kodeken, med begrunnelse i ai-log, og hva review-sesjonen bidro med. Små commits. Sjekk 375 og 320 px underveis. Etter siste seed-lasting kjører du pnpm restore:documents og bekrefter de fire tallene. Kjør hele suiten før første push. E2e kjøres med én worker, ett Playwright-prosjekt om gangen og synthetic sist med --no-deps. Stopper noe på grunn av minne, si fra i stedet for å starte på nytt. Stopper pnpm build med SecurityFatalError, kjør på nytt og noter det (#71), uten å oppgradere. Ingen push før jeg sier fra. PR-en skal ha linjen «Planning documents:». pnpm classify kjøres ikke, ingen dump slettes, og technology.md røres ikke.
```
*Changed:* issue #77, the branch and the spec draft, stopped at the checkpoint with the answers to (a)–(j): the deferred entries, s_med as Decimal with the profit at the median step as (M − r) × revenue and a half-krone rounding example, one median line per figure, the cards for demo A and B and the synthetic subject, the wire set and its payload scan, `useAnalysisUrl` with the live URL as the peer-change base, the identity test in Playwright or Vitest Browser Mode, and eight questions.

**16:41**: the answers at the checkpoint.
```
Fra meg:
1. A: en styrke teller som 0 i arbeidskapitalen.
2. A, med én betingelse. Eksemplet ditt for avrundingen holder ikke. Med 40 sifre og halv opp blir s_med = 0,0000166…667, rundet opp, og full × s_med blir nøyaktig 150,000… øre, altså 2 kr. Med en tredjedel blir det også 150,000… (review-sesjonen regnet begge). Testen består derfor også om profitAtMedian byttes ut med full × s_med. Finn et talleksempel der full × s_med og (M − r) × omsetning gir ulik krone, gjerne ved å søke gjennom mange tall, og vis at testen feiler når vernet fjernes. Finnes det ikke noe slikt med 40 sifre, skriv det i spec-en. Da beskrives testen som en likhetstest mot (M − r) × omsetning, ikke som et vern. EXPERIENCE :371-testen beholdes.
3. Ja til «under 1 %» og «over 99 %», til plasseringen etter et fast steg, til N3–N5, og til at steget utenfor NOK følger r < M < T. I tillegg: når subjektets egen driftsmargin mangler, får det deaktiverte steget samme ord som raden i tabellen.
4. Ja til regelen i (c) og rettelsen av :238. På kapitallinjene er teksten N12 «Median: allerede nådd», fordi «over» leses feil for kundefordringsdager, der lavt er bra. Gevinstkortet beholder «Median: allerede over» fra storyen.
5. Ja til wire-settet og skannet. Skriv i ai-log og PR-en at T kan regnes ut fra profitFull (AD-6), og at M kan regnes ut fra sMed og kan være én peers eksakte margin når antallet er oddetall. Tallene er offentlige regnskapstall.
6. Ja til useAnalysisUrl og AnalysisLink, men ikke den levende URL-en som base for ekskl og band. I dag bygger providerens base på lastGood, som er URL-en serveren tolket. Derfor kommer et ekskl-element serveren forkastet, aldri tilbake (AD-6, Story 2.8). Behold lastGood eller inFlight for ekskl og band, og ta bare andel og multippel fra den levende URL-en. Testen for forkastede ekskl-elementer skal fortsatt være grønn, og B6-testen kommer i tillegg.
7. A: Playwright med vite-bunt, uten ny avhengighet. Rett det tekniske notatet :322 i samme PR.
8. N1–N11 er godkjent, og N12 kommer i tillegg (se 4).
Spec-en kan holdes samlet. Skriv svarene inn i den frosne delen, commit Epic 3-konteksten på branchen, og sett spec og story til ready-for-dev. Ingen push.
```
*Changed:* decisions 1–8 in the frozen spec, among them a real counterexample found by search (1 000 kr against 999 kr) and the provider's base kept for `ekskl` and `band`; the Epic 3 context and the spec ready for dev (`060d88e`, `142b8d6`).

**16:45**: start of implementation.
```
Fra meg:
Start implementeringen. Ingen push.
Implementeringsrapporten skal vise:
- at avrundingstesten feiler når profitAtMedian byttes ut med full × s_med (999 kr i stedet for 1 000 kr);
- at B6-testen feiler med PATH_CONTEXT, og at testen for forkastede ekskl-elementer fortsatt er grønn;
- at Verdi-skannet feiler når en verdi utenfor wire-settet legges til, og at Oversikt-skannet står uendret;
- at identitetstesten i Playwright feiler når formateringen endres på én av sidene;
- at NDC «a scale sums nothing» feiler på proben;
- de fire tallene etter restore:documents og null syntetiske rester;
- hvor mye Verdi legger til i payloaden, bare som totaler.
E2e kjøres med én worker, ett prosjekt om gangen og synthetic sist med --no-deps. Stopper noe på grunn av minne, si fra.
```
*Changed:* a strength counted as 0 in working capital released (`1986694`), the wire codec (`4fa8fca`), s_med, the median step and the amounts at a share with the role `scale` (`e116636`), the view and the control (`29ccfc3`, `267939f`), one URL hook and every analysis link built on it (`0875308`), the Verdi tab (`773722f`), e2e and the identity test (`d4b6a74`), the planning documents (`4b519ff`), the rejected-ekskl unit test (`414f77b`), the AI log (`28a3e86`), spec and story in review (`743a8b9`), the review triage and its fixes (`2201e12`, `1930f9d`, `f8e0cae`, `7eebf64`); the full verification then stopped for lack of memory during `pnpm test`, and the BMAD session asked about copy outside N1–N12 and the notice when a peer change removes the median step.

**18:18**: the copy, the notice and the verification step by step.
```
Fra meg:
Svar på de to spørsmålene:
1. Godkjent: «under 1» / «over 99» og den deaktiverte etiketten «Til medianen for driftsmargin». Før dem inn under New copy i spec-en, med meg som beslutningstaker og dagens dato, og flytt B4 i triagen fra intent_gap til resolved.
2. Varselet beholdes i v1. Skriv en oppføring i deferred-work.md som eies av Story 5.4: et eget varsel når en peer-endring fjerner median-steget, i stedet for «i lenken». E2/B2 skal vise til den.

Start så verifiseringen på nytt. Kjør stegene hver for seg, ikke som én kjede: test, seed, test:db, test:ingest, restore:documents, build, check:routes, og deretter e2e med ett prosjekt om gangen og synthetic --no-deps til slutt. Stopper pnpm test igjen på grunn av minne, prøv pnpm test -- --maxWorkers=2 og si fra at du gjorde det. Rapporten skal ta med tallene etter restore (2 785 / 5 556 / 2 537 / 10 371), null SYNTETISK-rester og 20 oppføringer i manifestet. Ingen push.
```
*Changed:* N13–N15 and the Story 5.4 entry (`c0b1307`); every step green (unit 1874, `test:db` 200, `test:ingest` 392, e2e chromium 175, db-down 7, synthetic 24), with `pnpm build` passing on its second try; the session file and the log (`43992a9`, `87324e3`).

**18:39**: push.
```
Fra meg:
Push branchen og opprett PR-en med teksten i pr-3-5.md. Lenk PR-en i session-fila.
Skriv også en kort oppfølgingskommentar på #71: SecurityFatalError kom tre ganger i Story 3.5, og bygget gikk gjennom på nytt forsøk hver gang. Fortsatt ingen oppgradering.
```
*Changed:* the branch pushed, PR #78 opened, the session file linked to it (`60bcfeb`), and a comment on #71.

**18:54**: the first CI failure.
```
Fra meg:
CI feilet på 60bcfeb. Det er to e2e-feil, og begge er tester som leser for tidlig:
1. e2e/verdi.spec.ts:171 feilet også på nytt forsøk. Testen leser `before` med en gang URL-en er ?andel=median, men replaceState endrer URL-en før React har tegnet kortene på nytt. På CI var `before` derfor fortsatt 50 %-kortene, mens siden etter reload viste median-kortene. Vent på aria-checked="true" på median-steget før `before` leses, og sjekk at `before` inneholder delteksten for median-steget, så testen ikke kan sammenligne mot en utdatert fasit. Vis at testen feiler hvis ventingen fjernes, for eksempel ved å legge inn en kunstig forsinkelse i render.
2. e2e/peers.spec.ts:265 var flaky med «locator('main') resolved to 2 elements». Det er samme løp som i 3.4. expectNoModelMarks (:252) bruker page.locator('main') uten å vente. Vent med companyShown og bruk rendered(page) der.
Ta dem som en egen review-fix-commit, legg inn en rad i Review Triage Log, oppdater session-fila og push. Ingen andre endringer.
```
*Changed:* the reload test waits for the median step before reading its cards, and `expectNoModelMarks` waits for the page and reads the rendered `main` (`9045926`).

**19:10**: the second CI failure.
```
Fra meg:
CI feilet på 9045926 i e2e/synthetic-documents.spec.ts:358, og det er samme løp som i reload-testen. Testen klikker 100-steget og leser cardsBefore (:396) med en gang, før React har tegnet kortene på nytt etter replaceState. På CI var cardsBefore derfor 50 %-kortene. Vent på aria-checked="true" på 100-steget og på at profittkortets deltekst sier 100 % før cardsBefore leses.
Review-sesjonen har sett gjennom de andre engangslesingene i verdi.spec.ts og synthetic-documents.spec.ts, og :396 er det eneste stedet igjen. Bekreft det med et eget søk.
Vis at testen feiler uten ventingen, med samme probe som sist. Kjør synthetic --no-deps lokalt. Lag en egen commit, utvid rad 22 i Review Triage Log (en tredje forekomst, ikke funnet sist fordi bare den feilende testen ble rettet), oppdater session-fila og push.
```
*Changed:* the synthetic Verdi test waits for the 100 step before reading its cards, and, found by the BMAD session's probe, for the 0 step before clicking 100 (`6000e0a`).

### Prompts to the review session

- `klar for åpningsprompt til 3.5` (11-19): the review session read Story 3.5, AD-5 and AD-6, `docs/key-figures.md`, EXPERIENCE and the code, found that a 40-digit s_med could round the median amount the wrong way near a half krone, that EXPERIENCE :201 and :238 contradict each other on the median lines, that the deferred working-capital entry is the story's, that no URL hook or `replaceState` exists so server-built links would lose `andel`, that the 3.4 payload scan forbids the wire values, and that Vitest Browser Mode is not installed. It drafted the 16:20 prompt.
- The BMAD session's checkpoint (11-19): the review session recomputed the half-krone example at 40 digits and found it rounded to the right krone either way, so the test would pass with its guard removed, and found that the live URL as the peer-change base would bring back an `ekskl` item the server had dropped (Story 2.8). It recommended the BMAD session's other answers, the table row's words for a missing own margin, "Median: allerede nådd" on capital lines, where "over" misreads for kundefordringsdager, and writing down what can be derived from the wire. It drafted the 16:41 prompt.
- The BMAD session's ready-for-dev report (11-19): the review session verified the counterexample with Python Decimal (99 950 øre, 1 000 kr, against 99 949,999… øre, 999 kr) and the spec's lines, and drafted the 16:45 prompt.
- The BMAD session's report that verification had stopped (11-19): the review session checked the branch and the triage, measured 3.6 GB free of 15.7, recommended approving the copy, whose sentences it read, and keeping the notice in v1 with an entry for Story 5.4, and running the steps one at a time. It drafted the 18:18 prompt.
- The BMAD session's final report (11-19): the review session checked the commits, N13–N15, the deferred entry, the statuses, the `scale` role, the wire type test, the technical note :322 and the PR text's credits, recommended a comment on #71, and drafted the 18:39 prompt.
- The BMAD session's report that the PR was open (11-19): the review session read the diff and drafted the review; when CI failed on `60bcfeb`, it read the log, found that the reload test read the cards before React rendered them after `replaceState` and that `expectNoModelMarks` read a bare `main` while the stream swapped it (the PR #76 race). It drafted the 18:54 prompt.
- The BMAD session's first fix report (11-19): the review session checked `9045926`; when CI failed on it, it found the same race a third time in the synthetic Verdi test, which had not run in the earlier round, checked the other one-shot reads in both Verdi specs, and drafted the 19:10 prompt.
- The BMAD session's second fix report (11-19): the review session checked `6000e0a` and the BMAD session's fourth occurrence, and confirmed the green run.
- `post review` (11-19): the review session checked every line comment against the diff's hunks and posted the review.
- `merget - fikser du treet og resten` (11-19): the review session moved the main folder to `main`, deleted the branch, and did the housekeeping.

### Result

Verdi opens as the fourth tab: a closable-share control of 0–100 % and "Til medianen for driftsmargin", placed by its exact s_med and disabled with its reason where there is none, and three amount cards that are never summed. The share is scaled in the browser by the server's own engine functions, from exact values that cross as `WireDecimal` strings, and written to the URL with the one `history.replaceState` in `src/`; every analysis link keeps `andel` and `multippel`, and `andel=median` survives a peer change. At the median step the profit is (M − r) × revenue, rounded once; a working-capital part that is a strength counts as 0.

### Checks before merging

The review session checked the counterexample, the provider's base and its two tests, the `scale` role and its probe, the wire grammar and its type test, the restored row counts with no synthetic company left, the statuses and the PR text's credits, and found the causes of both CI failures in their logs. CI was green on `6000e0a`. At the human's request (`post review`), the review session posted the GitHub review with seven line comments. The PR was merged at 19:34 UTC on 2026-11-19 as `fa88ff6`.

## Story 3.6: EV/EBIT, what the uplift is worth (#79, PR #80)

Every `Fra meg:` prompt below was drafted by the review session and pasted by the human, who made the decisions in it. The BMAD session started a new transcript with `/clear` before the first prompt.

### Prompts to the BMAD session

**2026-11-19 19:42**: the prompt that opened Story 3.6.
```
Fra meg:
/bmad-build Story 3.6: EV/EBIT — what the uplift is worth (epics.md, Story 3.6). Lag branchen story/3.6-ev-ebit fra origin/main, og opprett issuet.

Stopp ved sjekkpunktet før du endrer kode, og vis meg:
(a) Utsatt arbeid: hver oppføring i deferred-work.md som nevner Story 3.6, multippel, EV/EBIT eller selskapsverdi. Review-sesjonen fant ingen. Bekreft det med et eget søk.
(b) Engine-funksjonen: navn, signatur og rolle i amounts.ts. Selskapsverdien skal bygge på profitAtShare, så den ved median-steget er (M − r) × omsetning × m, rundet én gang. Vis testen som feiler hvis den regnes som full × s_med × m, og NDC-proben som feiler hvis selskapsverdien legges sammen med et annet kort eller med arbeidskapitalen.
(c) «≈»-regelen: si nøyaktig hva som sammenlignes. Mitt forslag er at det eksakte produktet av den viste økningen i hele kroner og m sammenlignes med round(eksakt økning × m). Vis fixtures med og uten «≈», og en test som feiler hvis regelen snus. Slå fast fixturens tilstand først.
(d) URL og replaceState: det skal fortsatt finnes bare ett kall til history.replaceState i src/. Si hvordan replaceShare blir generell, og hva URL-en blir når feltet tømmes og når verdien er ugyldig. Si om en gyldig multippel bevares når andel eller en peer-endring endrer seg, og pek på testen for det.
(e) Feltet: type="text" med inputmode="decimal"? Si om mellomrom foran og bak godtas, hvordan «6.50» og «06» vises etter blur, og hvordan feltet ser ut ved reload med multippel i URL-en, uten hydreringsfeil. Grensene skal importeres fra URL-modulen, og parseMultippel skal brukes, ikke en kopi.
(f) Deaktivert felt: list hver grunn til at gevinstkortet ikke har noe beløp (styrke, under minstegrensen, ikke NOK, egen margin mangler). Si hvilken tekst feltet viser for hver, og om feltet er disabled eller aria-disabled og kan fokuseres som steget i 3.5. Si hva som vises når URL-en har en multippel mens feltet er deaktivert.
(g) «Ingen kodevei lager en multippel»: hvordan testen er bygd, og hva som får den til å feile. En grep etter tall holder ikke.
(h) Wire, payload og identitet: om det trengs nye wire-verdier (jeg forventer ingen), om Verdi-skannet fra 3.5 står uendret, og hvordan identitetstesten i Playwright utvides med selskapsverdi og produktlinje for flere multipler, også et tilfelle med «≈».
(i) Telefon og tilgjengelighet: felt på 90 px, feilmelding med aria-invalid og aria-describedby, kunngjøring én gang på Enter eller blur og ikke ved blur uten endring, mål på minst 24 × 24, 375 og 320 px uten sidelengs scrolling.
(j) Norsk tekst: all ny tekst som ikke står ordrett i Story 3.6 eller EXPERIENCE, særlig produktlinjen og teksten i feltet når det er deaktivert. Vis meg den før den står i nb.json og EXPERIENCE.

Regler:
- Ingen klassifisering, fingeravtrykk eller nøkkeltall per orgnr for fasitsettet, og ingen tester som navngir selskaper derfra.
- Hver rad i I/O-matrisen nevner testen som feiler hvis koden fjernes. Rapporten viser hva som ble fjernet og hvilken test som feilet.
- Ingen test velger forventet verdi ut fra dataene med en betingelse. Fixturens tilstand slås fast først.
- Nettleseren regner bare med src/engine, aldri med Number() på penger eller på multippelen.
- Hvis en test leser siden etter en endring som skrives med replaceState, venter den først på at endringen er tegnet. Søk gjennom alle slike lesinger, ikke bare den som feiler (PR #78).
- Spec-en går til in-review sammen med storyen og settes til done først etter merge.
- PR-en sier hva som kan gå galt når en multippel brukeren skriver inn brukes på penger, med begrunnelse i ai-log, og hva review-sesjonen bidro med.
- Commit i små steg, og sjekk 375 og 320 px underveis.
- Kjør pnpm restore:documents etter siste seed, og bekreft de fire tallene.
- E2e kjøres med én worker, ett prosjekt om gangen og synthetic sist med --no-deps. Stopper noe på grunn av minne, si fra i stedet for å starte på nytt.
- Stopper pnpm build med SecurityFatalError, kjør på nytt og noter det (#71). Ingen oppgradering.
- Ingen push før jeg sier fra. PR-en har linjen «Planning documents:».
- pnpm classify kjøres ikke, ingen dump slettes, og technology.md røres ikke.
```
*Changed:* issue #79, the branch and the spec draft, stopped at the checkpoint with the answers to (a)–(j): no deferred entry, `valueAtShare` on `profitAtShare` with the role `value` and a rounding example (6 997 kr against 6 996 kr), the "≈" rule on the displayed kroner, `replaceSettings` as the one `replaceState`, the field as `type="text"` with `trim()` and `formatMultiple`, the disabled field's four reasons, a branded `Multiple` minted only by `parseMultippel`, no new wire value, and four questions.

**19:53**: the answers at the checkpoint.
```
Fra meg:
1. B: «1 000 kr × 7 ≈ 6 997 kr». Rett «prefixed» i EXPERIENCE:202, UX-DR28 og akseptansekriteriet i epics.md i samme PR, og legg inn en (change)-linje i memloggene.
2. Ja: E3 står under produktlinjen. E1 og E3 er godkjent.
3. A: en gyldig multippel blir stående i URL-en og vises skrivebeskyttet i det deaktiverte feltet.
4. A: gevinstkortets egne ord for hver grunn, uten ny tekst.
Ja til valueAtShare med rollen 'value' og de tre probene, til replaceSettings og one-replace-state.test.ts, til trim() før parseMultippel, til typen Multiple og no-multiple-source.test.ts, og til at identitetstesten utvides med 999,5 kr-wiren. formatMultiple skal ligge i src/engine/format.ts. Bekreft det i spec-en.
Spec-en kan holdes samlet. Skriv svarene inn i den frosne delen, commit Epic 3-konteksten på branchen, og sett spec og story til ready-for-dev. Ingen push.
```
*Changed:* decisions B ("1 000 kr × 7 ≈ 6 997 kr", with "prefixed" to be corrected in EXPERIENCE, UX-DR28 and `epics.md`), E1 and E3, the multiple kept read-only in the disabled field, and the profit card's own words, in the frozen spec; the Epic 3 context and the spec ready for dev (`a29fc4d`, `01b4083`).

**19:57**: start of implementation.
```
Fra meg:
Start implementeringen i denne sesjonen. Ingen push.
Implementeringsrapporten skal vise:
- at verditesten feiler når valueAtShare regnes som full × s_med × m (6 996 kr i stedet for 6 997 kr);
- at «≈»-testen feiler når regelen snus, og at wholeKroner-testen feiler hvis avrundingen avviker fra formatKronerExact på en halv krone;
- at hver av de tre NDC-probene for 'value' feiler;
- at one-replace-state.test.ts feiler med et ekstra replaceState-kall, og at no-multiple-source.test.ts feiler på begge probene;
- at identitetstesten i Playwright feiler når formateringen av multippelen endres på én av sidene;
- at e2e-testene som leser siden etter replaceSettings, venter på at endringen er tegnet, og hvilke lesinger søket fant;
- de fire tallene etter restore:documents og null syntetiske rester;
- 375 og 320 px for feltet, feilmeldingen og kortet.
E2e kjøres med én worker, ett prosjekt om gangen og synthetic sist med --no-deps. Stopper noe på grunn av minne, si fra.
```
*Changed:* the report items in the spec (`ec492d4`), `valueAtShare` and the approximate product rule (`cdd6553`), `Multiple` (`31fd401`), the copy (`89e0d15`), the EV view (`d322fa7`), the field, the EV section and `replaceSettings` (`1a4505c`), e2e (`841afbf`), the planning documents (`fcedd8f`), spec and story in review (`b477b84`), the review fixes and the triage (`df283ce`, `eb694ae`, `8f51267`, `e476ed2`); the full verification then stopped for lack of memory during `pnpm test`, and the BMAD session asked how to go on.

**2026-11-20 07:01**: the verification step by step.
```
Fra meg:
Alternativ 2. Kjør verifiseringen ett steg om gangen og sjekk ledig minne før hvert steg.
- Kjør pnpm test med --maxWorkers=2. Stopper det igjen, prøv --maxWorkers=1 én gang før du spør meg.
- Kjør resten av kjeden i vanlig rekkefølge: seed, test:db, test:ingest, restore:documents, build og check:routes.
- E2e: én worker og ett prosjekt om gangen, synthetic sist med --no-deps. Feiler build på første forsøk, prøv én gang til og si fra.
- Etter kjeden: tallene etter restore:documents, null SYNTETISK-rester og 20 oppføringer i manifestet.
- Rapporter antall tester per steg og sammenlign med tallene fra før rettelsene: 1 895, 181, 7 og 25. Forklar hver endring.
- Commit ai-log-oppdateringen som et eget steg, før sesjonsfilen.
- Skriv deretter sesjonsfilen, sesjonsloggen og PR-teksten.
Ingen push før jeg sier fra.
```
*Changed:* the AI log (`fbb9088`); every step green (unit 1 895 with `--maxWorkers=2`, `test:db` 200, `test:ingest` 392, e2e chromium 187, db-down 7, synthetic 25), with `pnpm build` passing on its second try; two e2e reads that did not wait for the field's announcement, found by the run and fixed by the BMAD session (`571240e`); the triage outcomes, the session file and the log (`2e1440b`, `5147355`, `e117111`); and the question whether the error text's examples read as a suggested multiple.

**07:37**: the error text, and push.
```
Fra meg:
Feilteksten endres. «for eksempel 6 eller 6,5» foreslår realistiske multipler, og det strider mot FR-32 («never … offers a range»). Teksten forklarer heller ikke hvorfor 6,55 avvises.
Ny tekst: «Skriv inn et tall større enn 0 og høyst 50, med høyst én desimal».
- Oppdater nb.json, epics.md (UX-DR28 og AC-en for Story 3.6), EXPERIENCE og spec-ens Spec Change Log. Skriv at endringen ble foreslått av review-sesjonen og avgjort av meg 2026-11-20. Legg til en (change)-linje i UX-memloggen.
- Søk etter den gamle teksten i src/, e2e/ og test/, og rett alle forekomster.
- Kjør message-testene, typecheck og e2e/verdi.spec.ts. Hele kjeden trengs ikke på nytt, siden endringen bare gjelder tekst.
- Gjør det som én commit. Flytt «Raised, not changed» i PR-teksten til «Fixed», og legg til commiten i sesjonsfilen.
Push deretter og åpne PR-en. Lenk PR-en i sesjonsfilen i en egen commit.
```
*Changed:* the error text "Skriv inn et tall større enn 0 og høyst 50, med høyst én desimal" in the copy, `epics.md`, EXPERIENCE and the spec's change log (`cb187e1`); the branch pushed, PR #80 opened, and the session file updated and linked to it (`febfcba`, `10b024d`).

### Prompts to the review session

- `klar for åpningsprompt til 3.6` (11-19): the review session read Story 3.6, FR-32, EXPERIENCE :202 and :277, `docs/key-figures.md` and the code, found that the "≈" rule did not say what is compared, that the enterprise value is an amount that must build on `profitAtShare` and be registered in `amounts.ts`, that a second URL write would break the one `replaceState`, that the profit card has three more reasons than a strength to show no amount, that "no code path makes a multiple" needs a test a grep cannot pass, that `parseMultippel` refuses surrounding spaces, and that the product line's wording was not given. It drafted the 19:42 prompt.
- The BMAD session's checkpoint (11-19): the review session recomputed the rounding example with Python Decimal (699 650 øre, 6 997 kr, against 699 649,999… øre, 6 996 kr) and both "≈" fixtures, and recommended form B, E3 under the product line, keeping a valid multiple read-only, and the profit card's own words. It drafted the 19:53 prompt.
- The BMAD session's ready-for-dev report (11-19): the review session checked the statuses, the decisions in the spec, `formatMultiple` and the I/O matrix's named tests, and drafted the 19:57 prompt.
- The BMAD session's report that verification had stopped (11-20): the review session checked the branch and the triage, measured 1,9 GB free of 15,7, recommended `--maxWorkers=2` and one step at a time, and drafted the 07:01 prompt.
- The BMAD session's final report (11-20): the review session checked the commits, the statuses, the restored row counts, `571240e` and the PR text, recommended replacing the error text's examples, which FR-32 rules out, with the format, and drafted the 07:37 prompt.
- The BMAD session's report that the PR was open (11-20): the review session read the diff and drafted the review, and recommended pushing the BMAD session's updated session log; it was not pushed before the merge.
- `post review` (11-20): the review session checked every line comment against the diff's hunks and posted the review.
- `merget - fikser du treet og resten` (11-20): the review session moved the main folder to `main`, deleted the branch, and did the housekeeping.

### Result

Verdi gets the field "EV/EBIT-multippel", empty by default and with no suggestion, read by the URL module's own `parseMultippel`, and the card "Økt selskapsverdi": round(exact profit uplift at the share × m), computed in the browser by `valueAtShare` on Story 3.5's wire values, with a product line that reads "≈" when the displayed numbers do not multiply out. The multiple is a branded `Multiple` that only `parseMultippel` makes, written to the URL by `replaceSettings`, still the one `history.replaceState`; both rules are checked with the type checker. Where the profit card has no amount, the field is disabled with the card's own words.

### Checks before merging

The review session checked the rounding example, the "≈" rule, the one `as Multiple`, the two scans, the `value` role, the disabled field, the invalid-settings flag for an invalid `multippel`, the restored row counts with no synthetic company left, the statuses and the PR text's credits. CI was green on `10b024d`. At the human's request (`post review`), the review session posted the GitHub review with eight line comments. The PR was merged at 07:52 UTC on 2026-11-20 as `a5aa92c`.

## Story 3.7: "Hvordan er dette regnet?" (#81, PR #82)

Every `Fra meg:` prompt below was drafted by the review session and pasted by the human, who made the decisions in it. The BMAD session started a new transcript with `/clear` before the first prompt; its context was summarised once (2026-11-20 09:14), which is not a prompt.

### Prompts to the BMAD session

**2026-11-20 07:58**: the prompt that opened Story 3.7.
```
Fra meg:
/bmad-build Story 3.7: "Hvordan er dette regnet?" (epics.md, Story 3.7). Lag branchen story/3.7-provenance fra origin/main, og opprett issuet.

Stopp ved sjekkpunktet før du endrer kode, og vis meg:
(a) Utsatt arbeid: D2 og B9, som storyen eier, og hver annen oppføring i deferred-work.md som nevner 3.7, provenance, drill-down, read_at eller avstemming. For hver: tas den inn, eller flyttes den til en navngitt story, og hvorfor. Bekreft at FigureInput.derived fra 3.1a er det drill-downen leser for avledede tall.
(b) Beløpene: list alle kronebeløp på alle faner: tabellcellene, heroen, Oversikt-kortene med «Største kapitalgap», de tre Verdi-kortene og EV. Si om vannfallets søyler er med og hvorfor. For hvert beløp: hvilken funksjon i amounts.ts det kommer fra, og hvilken formel drill-downen viser. Formelen skal være den motoren bruker: (M − r) × omsetning ved median-steget, (9) + (10) med styrke som 0, og × m med «≈» for EV.
(c) Beste fjerdedel: si hvordan kvartilteksten følger retningen (øvre eller nedre kvartil), at n er gruppen minus ekskl, at metoden er percentileInc i statistics.ts, og hvor «Vis fordelingen» lenker. Lenken skal være en AnalysisLink som beholder innstillingene.
(d) Innsendte verdier: hvilket navn vises for API-felter, og hvilket for dokumentlinjer, som ikke har noe registerfeltnavn? Hvordan vises et avledet tall? Hvilken lesedato vises når et beløp bygger på både API-filingen og dokumentet?
(e) Avstemmingslinjen: lag en sannhetstabell for hvert beløp og hver tilstand, avgjort fra lagret status og manifestet, aldri utledet. API-sjekken dekker bare SHARED_FIELDS i reconcile.py, ikke kundefordringer, varer, leverandørgjeld eller de andre linjene (B9). «Avstemt» må derfor bare stå der hvert tall beløpet bygger på faktisk er sjekket. Foreslå hva som står ellers. Ta med alle tilstandene i AD-15: avvist, papir, dokument mangler, år utenfor 2021–2025 og ikke avstemt. Si hva {felt} blir når det er c1–c5 og ikke API-sjekken som feiler.
(f) Kilden: Brønnøysundregistrene med NLOD-kreditten bare for API-data (FR-65). Foreslå ordlyden for dokumentverdier.
(g) Payload: drill-downen viser feltnavn og innsendte verdier, mens skannene fra 3.1b og 3.4 feiler på dokumentfeltnavn på alle faner. Foreslå hvordan skannet endres uten å bli svakere: aldri øre, aldri en peers dokumentlinjer, og bare formaterte verdier for subjektet. Si hvor mye payloaden vokser.
(h) Verdi og wire: hvordan formellinjen skaleres med andel og multippel i nettleseren, om det trengs nye wire-verdier, og hvordan identitetstesten utvides.
(i) D2: hvor rekkefølgen for benchmark-filing havner i motoren, hva som blir igjen i SUBJECT_SQL, og at e2e-orakelet beholder sin egen kopi.
(j) UI og tilgjengelighet: trigger på hvert beløp, også tabellceller og telefonkort; aria-expanded og aria-controls; om flere kan være åpne samtidig; fokus til overskriften, og «Lukk» eller Esc tilbake til triggeren. Si hva et beløp som ikke er tilgjengelig viser (AC 3). Sjekk 375 og 320 px.
(k) Norsk tekst: all ny tekst som ikke står ordrett i Story 3.7 eller EXPERIENCE. Vis meg den før den står i nb.json og EXPERIENCE.

Regler:
- Ingen klassifisering, fingeravtrykk eller nøkkeltall per orgnr for fasitsettet, og ingen tester som navngir selskaper derfra.
- Hver rad i I/O-matrisen nevner testen som feiler hvis koden fjernes. Rapporten viser hva som ble fjernet og hvilken test som feilet.
- Ingen test velger forventet verdi ut fra dataene med en betingelse. Fixturens tilstand slås fast først.
- Drill-downen henter ingenting fra klienten: ingen ny rute, intet endepunkt, og check:routes er uendret.
- Hvis en test leser siden etter en endring som skrives med replaceState eller etter at en drill-down åpnes, venter den først på at endringen er tegnet. Søk gjennom alle slike lesinger, ikke bare den som feiler.
- Spec-en går til in-review sammen med storyen og settes til done først etter merge.
- PR-en sier hva som kan gå galt: hva drill-downen viser fra de innsendte verdiene, og en avstemmingspåstand som ikke stemmer. Begrunnelsen står i ai-log, og PR-en sier hva review-sesjonen bidro med.
- Commit i små steg, og sjekk 375 og 320 px underveis.
- Kjør pnpm restore:documents etter siste seed, og bekreft de fire tallene.
- E2e kjøres med én worker, ett prosjekt om gangen og synthetic sist med --no-deps. Stopper noe på grunn av minne, si fra i stedet for å starte på nytt.
- Stopper pnpm build med SecurityFatalError, kjør på nytt og noter det (#71). Ingen oppgradering.
- Ingen push før jeg sier fra. PR-en har linjen «Planning documents:».
- pnpm classify kjøres ikke, ingen dump slettes, og technology.md røres ikke.
```
*Changed:* issue #81 and the branch, stopped at the checkpoint with (a)–(k): D2 and B9 taken in, every kroner amount with its function in `amounts.ts` and its formula, the quartile line, the filed values by register name, the data-quality truth table, the source line, the payload scan's conflict with field names in the drill-down, Verdi without a new wire value, D2 in the engine, the trigger and its accessibility, and the new copy; with ten questions.

**08:14**: the answers at the checkpoint.
```
Fra meg:
1. Beløpslisten er godkjent. Vannfallet holdes utenfor, men spec-en skal vise at «Vis tallene» gir nok tall til å regne ut hver søyle. Gjør den ikke det, skal det inn en oppføring i deferred-work.md med en navngitt eier, og en linje i PRD-en under FR-60.
2. n = Comparison.count. «Vis fordelingen» blir en fold-ut inne i drill-downen. Den viser de n verdiene sortert, uten navn og orgnr, og med T markert, så T kan regnes ut for hånd. Rett «linking» i epics.md (UX-DR29 og AC-en) og i EXPERIENCE, og legg inn en (change)-linje.
3. Navnene og formen «avledet: {regel}» er godkjent. Datolinjene blir «Registerets nøkkeltall: Regnskapsår {aar} · hentet {dato}» og «Innsendt årsregnskap: Regnskapsår {aar} · hentet {dato}».
4. Sannhetstabellen er godkjent, og likningsformen for c1–c5 også. L-ukontrollert blir «Ikke kontrollert mot andre tall: {felt}».
5. Kilde for dokumentverdier: «Kilde: Brønnøysundregistrene, årsregnskapet som er sendt inn til Regnskapsregisteret. Lest maskinelt (OCR) og bearbeidet av Peerless.»
6. Skannet er godkjent. Probene skal vise at det feiler på et feltnavn utenfor <code data-provenance-field>, på en peers formaterte dokumentlinje og på de nye kolonnene. Mål veksten før og etter.
7. (h) og (i) er godkjent. Formene for (9)–(11) i drill-downen skal også stå i docs/key-figures.md, som samme beløp, i samme PR.
8. A: beløp som ikke er tilgjengelige, får ingen trigger. Flere drill-downer kan være åpne samtidig.
9. Teksten er godkjent, men L-tekstene bruker FR-71s ord: «Ikke avstemt – regnskapet for {aar} er ikke lest i denne versjonen» for år og papir, «… er ikke lest inn» når dokumentet mangler, og «… kunne ikke leses sikkert» for avvist og ikke avstemt.
10. Spec-en holdes samlet.
Skriv svarene inn i den frosne delen, commit Epic 3-konteksten på branchen, og sett spec og story til ready-for-dev. Ingen push.
```
*Changed:* decisions 1–10 in the spec: the waterfall left out, n = `Comparison.count`, "Vis fordelingen" as a fold-out with T marked, the truth table, failures as equations, FR-71's words, the source line, the field-name marker in the payload scan; the Epic 3 context and the spec ready for dev (`cd50547`, `39e3ee7`). The BMAD session found that "Vis tallene" cannot make a waterfall bar recomputable, and asked four questions.

**08:18**: the four answers, and start of implementation.
```
Fra meg:
1. A: ny Story 3.8 «Vannfallet kan regnes ut for hånd» i epics.md. Legg den inn i sprint-status.yaml som backlog og i dekningskartet for FR-60. Deferred-oppføringen og linjen under FR-60 i PRD-en peker til 3.8.
2. Godkjent: «De {n} verdiene, sortert fra lavest til høyest».
3. Godkjent med to endringer:
   - f står som et tall, uten ordet «andel»: «Beste fjerdedel ligger mellom verdi {k} og {k1}: {a} + {f} × ({b} − {a}) = {T}».
   - «=» byttes med «≈» når regnestykket med de viste tallene ikke gir den viste T. Bruk samme prinsipp som productIsApproximate, avgjort i motoren.
   - Når f = 0: «Beste fjerdedel er verdi {k}: {T}».
   - Testene: én fixture med «=», én med «≈» og én med f = 0, og testen skal feile hvis regelen snus. Ta med både øvre og nedre kvartil.
4. Den nye teksten følger regelen i document-inputs.ts, ±5 kr med begge grenser: «avledet: {regel} = {rest}, innenfor ±5 kr, satt til 0». Testen skal ha en rest på nøyaktig +5 kr og en på −5 kr.
Skriv dette inn i den frosne delen, og start implementeringen i denne sesjonen med D2 i motoren. Ingen push.
Implementeringsrapporten skal vise:
- at hver rad i I/O-matrisen feiler med vernet fjernet, med testnavn og utdata;
- at «Avstemt mot innsendt årsregnskap» aldri står på et beløp som bygger på en input som ikke er sammenlignet, og at testen feiler hvis regelen 8b fjernes;
- at linjen for et 62.100-selskap utenfor demodataene ikke påstår avstemming;
- at skannet feiler på probene fra punkt 6, og hvor mye payloaden vokste;
- at identitetstesten dekker formellinjene i Verdi, også ved median-steget;
- at hver e2e-lesing etter at en drill-down åpnes eller en replaceState-endring venter først (søk, ikke bare feilende tester);
- de fire tallene etter restore:documents, null syntetiske rester og 20 oppføringer i manifestet.
E2e kjøres med én worker, ett prosjekt om gangen og synthetic sist med --no-deps. Stopper noe på grunn av minne, si fra.
```
*Changed:* Story 3.8 "Vannfallet kan regnes ut for hånd" as the waterfall's owner, the fold-out heading, the T line's "=", "≈" and f = 0 forms and the ±5 kr zero form in the spec (`eb4103e`, `36bff2c`); D2 (`2a4ca5c`), the engine's provenance facts (`9dd7e96`), the reads (`5f17b44`), the copy (`8d60d65`), Verdi's share lines (`2d06545`), the view (`15486b3`), the drill-down on every amount (`2aba07d`), the payload scan (`43dd1dc`), e2e (`9131016`, `1db132a`), the compared rule (`75eda8d`), the planning documents (`6a165d7`); the BMAD session's own step-3 fixes (`f9ecd69`, `e6b7287`, `8a7faa9`); and two questions: the wording for a failed column where nothing differed, and the stray `tmp-shot.mjs`.

**11:18**: decision 4's wording, the stray file and the Story 3.4 ternary.
```
Fra meg:

Formuleringen i beslutning 4: nei til «Avvik ved avstemming» når ingenting ble sammenlignet. «Avvik» sier at noe var forskjellig, og det er den samme påstanden som «≠». Review-sesjonen sjekket databasen: 141 kolonner har ingen kontroll med fail og tom api_fail_fields, og alle mangler minst én linje som en påkrevd kontroll trenger.
Behold «Avvik ved avstemming: {felt}» bare når noe faktisk var forskjellig, altså for feltene i api_fail_fields og for likningene til c1–c5 med fail.
Når bare unread er satt, skal linjen være en ny nøkkel i FR-71s ordlyd: «Ikke avstemt – {felt} kunne ikke leses i regnskapet for {aar}». Her er {felt} linjenavnene som <code data-provenance-field>, som i dag. Årstallet må inn i failed-varianten, eller i en egen variant hvis det er ryddigere.
Hvis en kolonne både har en kontroll med fail og linjer som ikke ble lest, vises bare avviket, som nå.
Skriv beslutningen i Spec Change Log med dato. Skriv at review-sesjonen foreslo den og at jeg avgjorde den. Oppdater også dokumentene som lister datakvalitetstekstene ordrett (PRD FR-71, EXPERIENCE, epics.md), med en (change)-linje i memloggen der det trengs.
Testene:
en enhetstest for tilfellet der bare unread er satt, med full forventet tekst;
en enhetstest som viser at en kolonne med både fail og ulest linje får avvikslinjen;
for hver av de to testene: fjern vernet, vis at testen feiler, og legg vernet tilbake.
tmp-shot.mjs: fjern den fra historikken, men ikke slå sammen commit-ene. PR-ene merges med merge-commits, så fila blir ellers liggende på main.
Skriv om 87f0796 så den ikke legger til fila. 2fe466e skal da ikke lenger slette den.
git rebase -i er ikke tilgjengelig her. Bruk for eksempel GIT_SEQUENCE_EDITOR til å markere 87f0796 som edit, eller en annen ikke-interaktiv metode.
Vis tre ting etterpå:
git log story/3.7-provenance -- tmp-shot.mjs er tom;
git diff 7020441 HEAD er tom før de nye commit-ene;
alle commit-meldinger er uendret.
Testen fra Story 3.4, «the capital card shows the engine’s largest amount»: ja, rett den. Samme mønster: sjekk tilstanden i fixturen først, og sammenlign så med én fast verdi. Legg den i en egen review-fiks-commit, og skriv at underagentens søk fant den.

Deretter, som du foreslo: oppdater Implementation Notes og AI-loggen, kjør reviewen og legg triagen i spec-en. Kjør lint, typecheck, pnpm test og de berørte e2e-spec-ene på nytt. Rapporter også tallene etter restore, null SYNTETISK-selskaper og 20 oppføringer i manifestet. Ikke push før jeg sier fra
```
*Changed:* "Ikke avstemt – {felt} kunne ikke leses i regnskapet for {aar}" for a failed column with only unread lines (`6fd35c6`, `a66d6d6`, `6e004f9`), the Story 3.4 test with one fixed value (`9e0f97e`), `tmp-shot.mjs` taken out of the commit that added it, without squashing, the AI log (`4028bf5`), spec and story in review (`fc21355`); review pass 1 with six fixes and the triage (`20fd02f`, `b4d701a`, `c52393f`, `f5471c1`, `9affadc`, `4ccc4dc`, `94c9217`). The full verification then stopped for lack of memory, and the BMAD session asked about two rejections and how to rerun.

**2026-11-22 09:42**: B1 overruled, the payload measured, the verification in parts.
```
Fra meg:

Overstyr avvisningen om at «Avstemt» kan bli foreldet. Rett den i en egen review-fiks-commit. Det trengs ingen ny lagret id. register.document.brreg_id settes av steg 1 bare når året har nøyaktig én SELSKAP-filing, og det er filingen api_check ble kjørt mot (se src/analysis/document-filing.ts).
Vernet: «Avstemt mot innsendt årsregnskap» vises bare når dokumentets brreg_id er lik brreg_id til filingen subjectBenchmarkFiling valgte.
Ellers, også når brreg_id er null eller filingen ikke finnes lenger, gjelder regelen for «Ikke kontrollert mot andre tall: {felt}». Tallene som vises, er da ikke sammenlignet med dokumentet.
Testene:
en enhetstest der id-ene er ulike;
en enhetstest der dokumentets brreg_id er null;
fjern vernet, vis at testene feiler, og legg vernet tilbake.
Hvis brreg_id ikke allerede leses i DOCUMENT_SELECT, legg den til der.
Flytt funnet i Review Triage Log fra «rejected» til «patched». Skriv at review-sesjonen overstyrte avvisningen, og at jeg avgjorde det.
Payload-veksten: avvisningen står, men med målte tall. Mål HTML-størrelsen før (main) og etter (branchen) for oversikt, nøkkeltall og verdi for demo A. Ta med både rå størrelse og gzip-størrelse, og skriv tallene i triagen. Hvis gzip-veksten på verdi er over 30 kB, si fra før du går videre.
Verifiseringen: kjør den i deler, ett steg om gangen.
Sjekk først om dine egne node-prosesser fra den avbrutte kjøringen fortsatt går, for eksempel en next start eller en vitest-worker. Stopp bare de du selv startet, aldri containere.
Rekkefølgen:
lint;
typecheck;
pnpm test --maxWorkers=2;
seed to ganger og seed:export uendret;
test:db;
test:ingest;
pnpm build;
e2e chromium, db-down og synthetic, hver for seg;
pnpm restore:documents.
Etterpå vil jeg se:
tellingene 2 785 / 5 556 / 2 537 / 10 371;
0 SYNTETISK%;
20 oppføringer i manifestets document_figure_orgnrs.
Hvis pnpm build feiler med SecurityFatalError, kjør det én gang til (#71). Ikke oppgrader noe.
Deretter: oppdater session-fila, AI-loggen og sesjonsloggen. Spec-en står på in-review. Ikke push før jeg sier fra.
```
*Changed:* "Avstemt" only when the document's `brreg_id` is the chosen filing's (`93bcd94`, `ae6fcd2`); raw and gzip sizes in the triage (`558f6df`); every verification step green, with the D2 database test given its own time limit (`0a3ae5f`); the AI log, the session file and the session log (`3023093`, `0ec577e`, `c041cda`). The prompt was drafted on 2026-11-20 and pasted on 2026-11-22.

**10:15**: push and PR.
```
Fra meg:

Push branchen og åpne PR-en mot main. PR-teksten skal ha:

Closes #81 og FR-ene;
hvordan det er testet, med verifiseringstabellen og tallene etter restore;
lenke til docs/ai-sessions/2026-11-20-story-3-7-provenance.md;
linjen «Planning documents:» med alt som er oppdatert: PRD FR-60 og FR-71, epics.md med Story 3.8, sprint-status, EXPERIENCE, docs/key-figures.md, AGENTS.md og memloggene;
hva som kan gå galt;
hva review-sesjonen bidro med, kreditert for hvert funn. Ta med B1-overstyringen, formuleringen for uleste linjer, at tmp-shot.mjs ble fjernet fra historikken, ternærtesten fra Story 3.4 og payload-målingen.

Avslutt PR-teksten med attribusjonslinjen. Bind PR-en og si fra når CI er ferdig. Ingen merge.
```
*Changed:* the branch pushed, PR #82 opened with the Planning documents line and the review session's credits, and the session file linked to it (`2d31b4c`).

### Prompts to the review session

- `klar for åpningsprompt til 3.7` (11-20): the review session read Story 3.7, FR-60, FR-64 and FR-71, the deferred entries D2 and B9, `amounts.ts`, `statistics.ts` and the cost-line rule, and found that a reconciliation claim could be untrue for lines no check covers (B9), that field names in the drill-down conflict with the payload scan, that the quartile line must follow the figure's direction, and that the displayed numbers need "≈". It drafted the 07:58 prompt.
- The BMAD session's checkpoint (11-20): the review session checked (a)–(k) against the code and `reconcile.py`'s `SHARED_FIELDS`, and recommended an answer to each of the ten questions, among them FR-71's wording and the source line for document values. It drafted the 08:14 prompt.
- The BMAD session's ready-for-dev report (11-20): the review session recommended a new Story 3.8 for the waterfall, the fold-out heading, the T line with "≈" when the displayed arithmetic does not give the displayed T, and the derived line with tests at exactly +5 and −5 kr. It drafted the 08:18 prompt.
- `hvor mange stories mangler vi?` (11-20): the review session counted from `sprint-status.yaml`: ten v1 stories, eleven with Story 3.8, and Epic 6 without stories.
- The BMAD session's report after step 3 (11-20): the review session counted the failed current columns in the local database (141 of 164 with no failed check and empty `api_fail_fields`, every one lacking a line a required check needs), recommended FR-71's wording over "Avvik ved avstemming", found that PRs merge with merge commits so `tmp-shot.mjs` would stay on main, and recommended fixing the Story 3.4 ternary too. It drafted the 11:18 prompt.
- The BMAD session's report after review pass 1 (11-20, pasted again 11-22): the review session found that step 1 already stores the compared filing in `register.document.brreg_id`, so B1 needs no new id, recommended measuring the payload after gzip, measured 1,2 GB free of 15,7, and drafted the 09:42 prompt. `kan du komme med prompt?` (11-22): it gave the same prompt again.
- The BMAD session's final report (11-22): the review session checked the B1 diff, the restored row counts, the synthetic companies, the manifest and the statuses. `hva skal jeg skrive til bmad`: it drafted the 10:15 prompt.
- `kan du gi meg lenken til github` (11-22): the review session gave the PR's link.
- `CI er grønn, lag review-utkast` (11-22): the review session read the PR text and the diff, checked in the database that B1 changes nothing locally, and drafted the review.
- `post review` (11-22): the review session checked every line comment against the diff's hunks and posted the review.
- `fikser du treet og resten og merged` (11-22): the review session asked whether to merge; the human stopped its merge and merged the PR themselves. `merget - fikser du treet og resten`: the review session moved the main folder to `main`, deleted the branch, and did the housekeeping.

### Result

Every displayed kroner amount (Nøkkeltall's four gap cells, the Oversikt hero, "Største kapitalgap", Verdi's three cards and EV) gets "Hvordan er dette regnet?": a drill-down with the formula in the displayed numbers, the key figure and how beste fjerdedel was found with "Vis fordelingen", the filed values by register name with filing year and read date, and the source with a data-quality line decided from the stored status. "Avstemt" appears only when every input was compared with the filing the page shows. The subject's benchmark filing is chosen in the engine (D2). The waterfall's bars go to Story 3.8.

### Checks before merging

The review session checked B1 against the database (every document with a stored SELSKAP filing carries its `brreg_id`; the 776 without one are from 2021–2022, where no filing is stored), the unread-lines wording, `tmp-shot.mjs` absent from the history, D2, the payload scan and its probes, the payload growth after gzip, the planning documents, the statuses, the restored row counts with no synthetic company left, and the PR text's credits. CI was green on `2d31b4c`. At the human's request (`post review`), the review session posted the GitHub review with eight line comments; its two notes went to `deferred-work.md`, owned by Story 5.4. The human merged the PR at 10:45 UTC on 2026-11-22 as `959b0c2`.

## Story 3.8: the waterfall by hand (#83, PR #84)

Every `Fra meg:` prompt below was drafted by the review session and pasted by the human, who made the decisions in it. The BMAD session started a new transcript with `/clear` before the first prompt.

### Prompts to the BMAD session

**2026-11-22 16:54**: the prompt that opened Story 3.8.
```
Fra meg:

/bmad-build Story 3.8: «Vannfallet kan regnes ut for hånd» (epics.md, Story 3.8). Lag branchen story/3.8-vannfallet-for-hand fra origin/main, og opprett issuet.

Stopp ved sjekkpunktet før du endrer kode, og vis meg:

(a) Utsatt arbeid: oppføringen i deferred-work.md som Story 3.8 eier, og hver annen oppføring som nevner 3.8, vannfallet, waterfall, aggregateShares eller displayWaterfall. Ta også med den nye oppføringen fra reviewen av PR #82: failed_reconciliation er ikke koblet til brreg_id, og id-en leses med parseOre. Den eies av 5.4, men berører dataQuality, som 3.8 gjenbruker. For hver oppføring: tas den inn, eller blir den der den er, og hvorfor.

(b) Beløpene: list hvert kronebeløp i vannfallet. Det gjelder startkolonnen «Peer-gruppen samlet», de fire søylene, sluttkolonnen, summen i oppsummeringen og radene i «Vis tallene». For hvert beløp:
- hvilken funksjon i waterfall.ts det kommer fra, og rollen i amounts.ts (explanation);
- hvilken formel drill-downen viser.
Bekreft at ingen drill-down gjør en søyle til et gap eller legger den til et annet beløp (FR-30), og at test/engine/no-double-counting.test.ts fortsatt fanger det.

(c) Hva siden kan vise uten å nå en peers dokumentlinje:
- Analyser eksklusjon. Med ekskl (opptil MAX_EKSKL = 20) og båndbytte kan en bruker sammenligne to grupper som skiller seg med én peer i P. Vises Aₓ eksakt, eller Σ teller, gir forskjellen den peerens linje.
- Foreslå hvor mange desimaler Aₓ og M vises med. Regn ut hvor stor usikkerhet en slik sammenligning da etterlater i kroner, for demo A sin P med den gjenopprettede dumpen. Bare totaler, ingen orgnr.
- Gjør samme analyse for 3.7s «Vis fordelingen» for (9)–(11): ekskluder én peer, se hvilken verdi som forsvinner, og bruk peerens omsetning. Si hva det eksponerer. AI-loggen for 3.7 sier at ingen verdi kan knyttes til en peer. Si om det stemmer, og foreslå hva som eventuelt bør endres. Ingen kodeendring her før jeg har bestemt meg.

(d) Formelen:
- (Aₓ − cₓ) × R med de viste tallene, og «≈» etter lineIsApproximate når de viste tallene ikke gir det viste beløpet.
- cₓ er subjektets egen linje / R. De egne linjene vises i kroner med registernavn, som i 3.7.
- Hvordan R leses, med documentRevenue og et eventuelt avledet beløp.
- Restposten: R − driftsresultat − de tre linjene for subjektet, og 1 − M − ΣA for gruppen.
- Startkolonnen er M × R, og sluttkolonnen er subjektets driftsresultat.
- Σ søyler = (m − M) × R eksakt.
- Største rest: når avviker en vist søyle fra sin egen avrunding, og hvordan sier drill-downen det? Vis et regneeksempel der det skjer.

(e) Hvordan «samlet» ble funnet:
- n = |P|, og det er en sammenslått andel, ikke en median eller en beste fjerdedel.
- Hvorfor P kan være mindre enn gruppen: antall per grunn, ingen navn.
- Bekreft at vannfallet ikke får «Vis fordelingen». Peerenes kostnadsandeler én for én ville nådd dokumentlinjene deres.

(f) Innsendte verdier og datakvalitet:
- subjektets linjer med registernavn, regnskapsår og innlesingsdato;
- en dokumentverdi er aldri «Avstemt», som i 3.7;
- kildelinjen for OCR-verdier.
Gjenbruk ProvenanceSteps, dataQuality og src/engine/provenance.ts, og lag ingen ny implementasjon av dem. Si hva som må utvides.

(g) Payload-skannet: ingen Σ teller, ingen eksakt brøk og ingen peers linje på noen form. Legg til en probe for en gruppesum i kroner og en for en eksakt Aₓ. Mål payload-veksten, rå og med gzip, på branchen mot main.

(h) Data og tester:
- Vannfallet vises bare når peerenes dokumenter finnes: ikke i seeden på en fersk klon, men i den syntetiske fixturen og lokalt etter restore:documents.
- Si hvilken e2e som dekker hva.
- Regn ut fixturens søyler uavhengig av motoren. Orakelet skal ligge i e2e/synthetic.ts eller i spec-en, ikke i waterfall.ts.

(i) UI og tilgjengelighet:
- hvor utløseren sitter (søylen i grafen, raden i «Vis tallene», eller begge);
- 375 og 320 px;
- fokus til overskriften og tilbake;
- flere drill-downs åpne samtidig, som i 3.7.

(j) Ny tekst: all ny tekst ordrett, til min godkjenning.

Regler, som i 3.7:
- Hver rad i I/O-matrisen navngir testen som feiler når vernet fjernes. Rapporten viser hvert vern fjernet og testen som feilet.
- Ingen forventet verdi velges ut fra data med en betingelse. Sjekk fixturens tilstand først, og sammenlign så med én fast verdi.
- Hver lesing etter en endring venter på det den leser.
- E2e kjøres med én worker og ett prosjekt om gangen, og synthetic sist.
- Kjør pnpm test --maxWorkers=2, og kjør verifiseringen i deler hvis minnet er lavt.
- Feiler pnpm build med SecurityFatalError, kjør det én gang til (#71). Ikke oppgrader noe.
- Rapporter tallene etter restore, 0 SYNTETISK% og 20 oppføringer i manifestet.
- Ikke push før jeg sier fra.
```
*Changed:* issue #83 and the branch, stopped at the checkpoint with (a)–(j): the deferred entry Story 3.8 owns, what the drill-downs would show, what comparing two URLs reveals (with a measurement on demo A, the gate opened in memory, totals only), the data-quality line for the start, end and sum, the read date, the copy, and seven questions. The prompt's premise that demo A would show a waterfall after a restore was wrong.

**17:14**: the answers at the checkpoint.
```
Fra meg:

Premisset: demo A (885583822) står på manifestets document_figure_orgnrs, både i seed/demo/manifest.json og i register.dataset. Review-sesjonen sjekket begge. Det er peerene som ikke står der, og derfor får demo A ikke vannfall lokalt. Rett det i spec-en.

1. A. Skriv argumentet som en invariant i spec-en, ikke som en måling: bare en peer med grunnlag read er med i P, og det krever at den står i manifestet. En slik peers egen side viser linjene sine i kroner, så sammenligningen etter en eksklusjon avslører aldri mer enn peerens egen side. Legg til en test som feiler hvis en peer utenfor manifestet kommer inn i P. Rett påstanden fra 3.7 i en ny oppføring i AI-loggen, og si at review-sesjonen ba om analysen.

2. C: 2 desimaler for Aₓ, cₓ og M i drill-downen, mens tabellen beholder 1. Legg til den eksakte kronelinjen «Aₓ × R − egen linje = søyle». Den avslører ingenting nytt, fordi Aₓ × R = søyle + egen linje, og begge vises allerede. Aₓ × R er et nytt kronebeløp: registrer det i amounts.ts som explanation, og vis at no-double-counting.test.ts fortsatt fanger det hvis det legges til en total.

3. A: en ny rad «Sum av postene» med egen utløser. Drill-downen sier at summen er mot peer-gruppen samlet, ikke beste fjerdedel, slik at den ikke leses som gapet i Driftsmargin-raden.

4. A: «Kontrollert mot registerets nøkkeltall: {felt}», aldri «Avstemt». Linjen vises bare under de samme betingelsene som «Avstemt» i 3.7: api_check bestått, dokumentets brreg_id lik den valgte filingen (B1), og hver input blant SHARED_FIELDS uten å være avledet. En avledet omsetning gir «Ikke kontrollert mot andre tall: {felt}». Testene:
- id-ene er ulike;
- omsetningen er avledet;
- api_check er ikke bestått.
Hver av dem skal feile når vernet fjernes.

5. A: intervallet fra read_at for P. Når alle datoene er like, vises én dato, ikke «{d}–{d}». Legg den formen i (j).

6. Teksten er godkjent med tre endringer:
- «{k} med avvik ved avstemming» blir «{k} som ikke besto avstemmingen». I 3.7 hadde 141 av 164 mislykkede kolonner ingen avvik, bare linjer som ikke kunne leses.
- «Vist som {vist}, ikke {egen}: postene er rundet slik at de til sammen blir {total}.»
- «Vist som {slutt} − ({sum}) = {start}, slik at start og postene til sammen gir {slutt}.»

7. Hold spec-en samlet, som i 3.7.

Deretter: frys spec-en med beslutningene og Spec Change Log, sett den til ready-for-dev, commit, og start implementeringen. Reglene fra åpningsprompten gjelder fortsatt. Ikke push før jeg sier fra.
```
*Changed:* decisions 1–7 in the frozen spec: the comparison across two URLs accepted as an invariant (P lies within the manifest, with a test), two decimals and the exact kroner line "Aₓ × R − egen linje = søyle", "Sum av postene", "Kontrollert mot registerets nøkkeltall" under 3.7's conditions for "Avstemt", the read-date range, and the copy with three changes. The prompt's own premise, that demo A (it named 885583822) is on the manifest, was the review session's mistake: demo A is 813235552 and is not; the BMAD session found that against the code and the database and recorded it in the Spec Change Log. Then the spec ready for dev and the implementation (`2896911` to `5291526`): the outside-P counts, Aₓ × R and each bar's own rounding, `checked`, the copy, the views, the rows, the payload scan, e2e against the hand-written `SYNTHETIC_WATERFALL`, the phone layout, the docs, and review pass 1 with its triage and fixes. The verification then stopped on memory during e2e, and the BMAD session asked about the sum's sentence and peer 5's exception.

**18:20**: e2e again, the sum's sentence and peer 5.
```
Fra meg:

E2e: kjør den på nytt nå. Jeg lukker VS Code først. Kjør ett prosjekt om gangen (chromium, så db-down, så synthetic sist), med én worker. Vent på at elementer finnes før du leser dem, og bruk ingen betingede forventninger. Hvis #71 (SecurityFatalError) dukker opp, kjør det prosjektet én gang til og noter det. Stopper kjøringen på minne, skal du ikke starte den igjen. Si fra til meg i stedet.

Logglinjen notFound.coverageFailed er normal. Review-sesjonen fant den 11 ganger i loggen fra siste CI-kjøring på main (45014310330), som var grønn. Den kommer trolig fra db-down-serveren på 3101, som peker på en database som ikke svarer. Sjekk at linjen ikke kommer fra serveren på 3100.

1. waterfall.prov.sumNotGap endres til: «Summen er avstanden til peer-gruppen samlet, ikke til beste fjerdedel. Den er derfor ikke gapet i Driftsmargin-raden.» Oppdater spec-en og alle tester som leser teksten.

2. Peer 5: unntaket for de to beløpene står. Grunnen er at en generell lekkasje av peer-linjer fortsatt fanges av de ni andre peerene, og at en endring i fixturen flytter tall som 3.1b og 3.7 sjekker. Legg til to sjekker i testen: at pooledShown har nøyaktig to verdier, og at de ni andre peerenes linjer for annenDriftskostnad og avskrivninger fortsatt står i peerOre og ikke er unntatt. Sett B6 i triagen til «accepted, Meinich», med denne begrunnelsen.

Etterpå: lint, typecheck og pnpm test --maxWorkers=2. Les så tellingene etter restore (2 785 / 5 556 / 2 537 / 10 371), sjekk at det er 0 SYNTETISK% og 20 oppføringer i manifestet, og oppdater triagen og session-fila. Ikke push før jeg sier fra.
```
*Changed:* the sentence "Summen er avstanden til peer-gruppen samlet, ikke til beste fjerdedel. Den er derfor ikke gapet i Driftsmargin-raden." and peer 5's exception bounded to exactly two values, with the nine other peers' lines still scanned (`adfbf04`); every step green, the log line shown to come from the db-down server, and the session file (`1845fc6`). The BMAD session asked to confirm its reading of the read-date boundary.

**18:51**: the read-date boundary, and push.
```
Fra meg:

Datogrensen: tolkningen i Spec Change Log er bekreftet. Grensen betyr ingen dato per peer, og intervallet i beslutning 5 er tillatt. Grunnen er den samme som i beslutning 1: hver peer i P står i manifestet, og dens egen side viser allerede når dokumentet ble lest. Det er også et tidspunkt fra vår innlesning, ikke et regnskapstall. Endre oppføringen fra «for Meinich to confirm» til «confirmed by Meinich 2026-11-22», og sett B4 til «accepted, Meinich».

Ingen walkthrough. Push branchen og opprett PR-en. Den skal ha:
- Closes #83;
- FR-ene;
- hvordan det ble testet, med e2e-tallene per prosjekt;
- at den første pnpm build feilet med exit 1 uten kjent årsak, og at den andre gikk igjennom;
- linjen «Planning documents:» med det som ble oppdatert;
- lenke til session-fila;
- review-funnene, rettelsene og de avviste funnene, med hvem som fant hva.

Oppdater session-fila med lenken til PR-en, og commit og push det. Sesjonsloggen forblir lokal.
```
*Changed:* the boundary confirmed as "no read date per peer" and B4 accepted (`1bf8e3f`); the branch pushed and PR #84 opened. The prompt's last line, that the session log stays local, was wrong: the BMAD session had already moved its log commit off the branch.

**18:52** (queued): the log commit belongs in the PR.
```
Fra meg:

Du har rett, og review-sesjonen tok feil. AGENTS.md gjelder: loggcommiten på story-branchen skal være med i PR-en, slik den var i PR #80 og PR #82. Ikke flytt den. La 8cb71d0 ligge på branchen, og push slik jeg beskrev i forrige melding. Oppdater sesjonsloggen med lenken til PR-en, og commit og push den sammen med session-fila.
```
*Changed:* the session-log commit put back on the story branch by cherry-pick as `e5f71a3` (it had been pushed without it), and the session file and log linked to the PR (`d35a9d8`).

**19:14**: the two points of the review draft.
```
Fra meg:

Review-sesjonen har postet reviewen på PR #84. Rett de to punktene der før merge:

1. Spec-en, linje 187: overskriften i Spec Change Log krediterer review-sesjonen for å ha funnet at premisset var feil. Det var review-sesjonen som tok feil, fordi den forvekslet 885583822 med demo A. Premisset ditt om at demo A ikke står i manifestet var riktig. Review-sesjonen bidro med at peerene heller ikke står der. Skriv om overskriften slik, og sjekk at session-fila sier det samme.

2. waterfall.tsx:89: fjern sticky left-0 max-w-[…], kjør e2e-testen som sjekker telefonvisningen (bare den, med én worker), og legg utskriften av feilen i triagen. Hvis testen ikke feiler, før det i triagen som ikke verifisert, og spør meg. Skriv en kort kommentar om hva 4.5rem tilsvarer.

Commit rettelsene som egne commits og push. CI må være grønn igjen før jeg merger.
```
*Changed:* the premise credited correctly in the Spec Change Log (`f276da4`), what 4.5rem is (`bd1f23e`), and the phone fix shown failing without it (`e36d3d7`, `bb08c49`). The prompt said the review was posted; it was still a draft, posted later on `145527a`. The BMAD session measured that at 375 px the steps start 9 px outside the scrolling region, which the e2e did not see, and asked whether to fix it or defer it.

**19:35**: the 9 px fixed in this PR.
```
Fra meg:

Rett det i denne PR-en, ikke før det i deferred-work.

1. Testen: sammenlign drill-down-stegene med den synlige regionen (scroll-regionens bounding box), ikke med skjermen. Krav: stegenes venstre kant ≥ regionens venstre kant, og stegenes høyre kant ≤ regionens høyre kant. Sjekk ved 375 px og 320 px, både når regionen står helt til venstre og når den er scrollet helt til høyre. Bruk en drill-down nederst (restposten) og en øverst (start). Vis at testen feiler på dagens kode (375-tilfellet med 9 px), og legg utskriften i triagen.

2. Rettelsen: målingen viser at den klebrige posisjonen stopper ved cellens høyre kant (326 px). Bredden alene løser det altså ikke for alle scrollposisjoner. Velg den løsningen som gjør testen grønn i alle fire tilfellene. Det kan være at bredden følger regionens synlige bredde i stedet for 100vw, eller at drill-downen på telefon legges utenfor tabellens scroll-region. Fjern 12 px-slakken hvis den ikke lenger trengs, og oppdater kommentaren om 4.5rem.

3. Kjør bare de berørte e2e-testene, med én worker, og deretter synthetic-prosjektet til slutt. Oppdater triagen, session-fila og Spec Change Log. Lag egne commits og push. CI må være grønn før jeg merger.
```
*Changed:* the e2e compares the steps with the region's visible box at 375 and 320 px, scrolled fully left and right, failing in all eight cases on the old code (`0f35e77`); the steps sized by the region, `100cqw − 1.75rem` in a size container, instead of the viewport (`43143d6`); the triage, the change log and the session file (`145527a`).

### Prompts to the review session

- `klar for åpningsprompt til 3.8` (11-22): the review session read Story 3.8, FR-60 and FR-64, the deferred entry, `waterfall.ts` and 3.7's provenance code, and drafted the 16:54 prompt. `kan du lage i kopiformat`: it gave the same prompt in a code block.
- The BMAD session's checkpoint (11-22): the review session checked the manifest in the database, recommended an answer to each of the seven questions (A, C, A, A with tests that fail without their guard, A with a one-date form, the copy with three changes, one spec), and drafted the 17:14 prompt. Its correction of the premise was wrong: it took 885583822 for demo A.
- The BMAD session's report that e2e stopped on memory (11-22): the review session measured 3,4 GB free, found the `notFound.coverageFailed` line 11 times in main's green CI log, recommended a wording for the sum's sentence and keeping peer 5's exception with two added checks, and drafted the 18:20 prompt.
- The BMAD session's verification report (11-22): the review session checked the new commits, the copy and the bounded exception, recommended confirming the read-date reading by decision 1's argument and skipping the walkthrough, and drafted the 18:51 prompt.
- `Én motsetning først: …` (11-22): the review session checked PR #80 and PR #82, found that the BMAD session's log commits went into them as AGENTS.md says, agreed it had been wrong, and drafted the 18:52 prompt.
- The BMAD session's report that PR #84 was open (11-22): the review session checked the PR's commits and the log commit.
- `CI er grønn, lag review-utkast` (11-22): the review session read the diff, recomputed `SYNTHETIC_WATERFALL` by hand, checked the shared fields against `reconcile.py`, found its own demo A mistake recorded in the spec, and drafted the review and the 19:14 prompt.
- The BMAD session's question about the 9 px (11-22): the review session recommended fixing it in the PR, since 375 px is the course's target width, and drafted the 19:35 prompt.
- The BMAD session's report on the phone fix (11-22): the review session checked that the size container is scoped to the waterfall's phone region and the tolerance of one layout unit, found that no review had been posted, and updated the draft to `145527a`.
- `CI er grønn, post review` (11-22): the review session checked every line comment against the diff's hunks and posted the review.
- `merget - fikser du treet og resten` (11-22): the review session moved the main folder to `main`, deleted the branch, and did the housekeeping.

### Result

Every row of the margin waterfall's "Vis tallene" (the start, the four bars, a new "Sum av postene" and the end) gets "Hvordan er dette regnet?": the subject's own lines with their register names, R, Aₓ, cₓ, M and m to two decimals, the kroner line "Aₓ × R − egen linje = søyle", how samlet is pooled, how many peers are outside P and why, the range of P's read dates, and the largest-remainder note where it moved a bar. The start, end and sum read "Kontrollert mot registerets nøkkeltall" under 3.7's conditions for "Avstemt". No sum over P, share beyond two decimals or peer line reaches the page. Comparing two URLs can reveal a peer's line, which is accepted because only a peer on the manifest enters P.

### Checks before merging

The review session recomputed the fixture by hand, checked the manifest invariant and its test, the `checked` rule, the `explanation` role of `pooledOnRevenue`, the payload scan's new probes and peer 5's two values, the copy, the restored row counts with no synthetic company left, the statuses and the PR text's credits. CI was green on `145527a`. At the human's request (`post review`), the review session posted the GitHub review with nine line comments; its two points had been passed to the BMAD session from the draft and were fixed before it was posted. The human merged the PR at 19:55 UTC on 2026-11-22 as `22257fe`.

## The Epic 3 retrospective (on `main`: `0897781`…`4f1a18a`, `a0f3cc1`, `616ac77`)

Planning work committed straight to `main` by the BMAD session, and two commits by the review session. Every `Fra meg:` prompt below was drafted by the review session and pasted by the human, who made the decisions in it. The BMAD session started a new transcript with `/clear` before the first prompt.

### Prompts to the BMAD session

**2026-11-22 20:01**: the prompt that opened the retrospective.
```
/bmad-retrospective Epic 3: See every gap in kroner and what closing it is worth (Story 3.1a, 3.1b og 3.2–3.8, alle done i sprint-status.yaml). Retrospektiven skrives til _bmad-output/implementation-artifacts/epic-3-retro-<dato>.md, med datoen den kjøres, som for Epic 1 og 2. Planleggingsdokumenter går rett på main i små commits, én per dokument eller tema. Ikke push før jeg sier fra.

Den skal dekke dette:

1. PRD-en mot det Epic 3 bygde (AGENTS.md, «Each epic retrospective checks the PRD …»). Gå gjennom FR-ene som dekningskartet i epics.md gir Epic 3, én etter én: FR-21, FR-23, FR-24, FR-26, FR-27, FR-29, FR-30, FR-31, FR-32, FR-60, FR-62, FR-64 og FR-71. For hver: stemmer PRD-en med koden? Oppgi filen eller testen du sjekket mot. Rett avvik i PRD-en med en (change)-linje i .memlog.md. Gjør det samme for den tekniske notatet (særlig AD-6, AD-15 og AD-16), epics.md, EXPERIENCE.md og docs/key-figures.md der de er berørt.

2. Handlingspunkt 11 fra Epic 2-retroen: kuttet av de rundt 22 FR-ene med byggehistorikk, ned til regel og konsekvenser, hadde frist «før Epic 5». Neste steg er Story 5.4 (epics.md :439), så fristen er nå. Vis meg en liste over FR-ene som gjenstår, med omtrentlig størrelse, og foreslå om kuttet gjøres i denne retroen eller som egen jobb før 5.4. Ikke skriv om PRD-en før jeg har godkjent det.

3. Oppfølging av handlingspunktene fra Epic 2-retroen (tabellen «Action items»): hvilke er gjort, med commit, og hvilke står åpne. Handlingspunkt 8 er review-sesjonens. Den rapporterer selv, så bare noter status.

4. Utsatt arbeid: hver oppføring i deferred-work.md som nevner en Epic 3-story, og hver som eies av Story 5.4. Si for hver om den er gjort, flyttet med begrunnelse eller står åpen. Lag en liste over det Story 5.4 arver, også at vannfallet før 5.4 bare vises i den syntetiske fixturen.

5. Funn som gjentar seg, med kilde (commit, PR-review eller session-fil):
- Full verifisering stoppet på minne i 3.6, 3.7 og 3.8. Løsningen var --maxWorkers=2 og ett steg om gangen.
- #71 (SecurityFatalError) stoppet pnpm build i 3.6 og 3.8. Issuet er fortsatt åpent.
- Review-sesjonen fant ved sjekkpunktet ting som ville gitt en usann påstand på siden: B9 og B1 i 3.7 («Avstemt» der ingen sjekk dekket linjen), og det to URL-er avslører i 3.8.
- Review-sesjonen tok selv feil tre ganger i 3.8: demo A (885583822 i stedet for 813235552), at loggen skulle være lokal, og at reviewen var postet før den var det. BMAD-sesjonen fanget de to første.
- Underagenten la til ting spec-en ikke ba om: tmp-shot.mjs i 3.7, og telefonrettelsen i 3.8, som ikke var vist feilende og hadde 9–16 px avvik ved 375 px.
- Tester med betingede forventninger (3.4, rettet i 3.7, 9e0f97e) og e2e som leste før elementet fantes (3.6, 571240e).
- Payload-økning fordi drill-downene rendres to ganger (3.7, 3.8).
- En frossen spec som stred mot en senere beslutning (3.8 B4), og godkjent tekst som var feil (3.7, beslutning 4, «Avvik ved avstemming»).
Legg til andre mønstre du finner, men bare med kilde.

6. Atferdsverifisering uten kodeendringer: lint, typecheck, pnpm test --maxWorkers=2, og etter restore tellingene (2 785 / 5 556 / 2 537 / 10 371), 0 SYNTETISK% og 20 oppføringer i manifestet. Kjør ikke e2e. Si fra hvis noe er annerledes enn i 3.8.

7. Handlingspunkter for 5.4 og Epic 4, hver med eier og hvor det skal skrives inn (AGENTS.md, spec-malen, epics.md eller deferred-work.md).

8. Forslag til akseptdom, og når epic-3 kan settes til done i sprint-status.yaml.

Regler:
- Ingen klassifisering eller fingeravtrykk per orgnr for de 845 selskapene i fasitsettet, bare totaler.
- Ingen kode endres. pnpm classify kjøres ikke, og ingen dump slettes.
- Stopp og vis meg PRD-gjennomgangen fra punkt 1 og forslaget fra punkt 2 før du retter planleggingsdokumentene.
- Vis meg retrospektiven før den committes.
```
*Changed:* the behaviour checks run (every count as in Story 3.8) and the retro's skeleton, uncommitted; the PRD checked FR by FR against the code, with six drifts P1–P6 and findings in the technical note, `epics.md` and `docs/key-figures.md`; the table of the 20 FRs still holding build history; and two questions, FR-64 and the cut. The BMAD session also corrected six of the prompt's recurring findings against their sources: the review session had written them from memory, and among other things the memory stops hit seven of nine stories, not three, and the 3.8 phone fix was needed (its e2e failed without it) and fell short only after it was restored.

**20:12**: FR-64 and the cut.
```
Fra meg:

Rettelsene dine i punkt 5 stemmer. Review-sesjonen skrev premissene fra hukommelsen. Bruk kildene, som du gjør, og si i retroen at premissene ble rettet mot kildene.

1. FR-64: (a). Rett PRD-en og epics.md (:391, :414) til det som er bygd:
- selskapets innsendingsdato i headeren;
- dokumentets lesedato i hver kronedrill-down;
- P sitt datospenn i vannfallets drill-down.
Gi Story 5.4 en AC: når det finnes ekte dokumentpeerer, viser drill-downen for et dokumentbasert peeraggregat (kvartillinjen fra 3.7) regnskapsåret og datospennet for lesingen, med samme regel som waterfallFacts. Ett fellesår holder. Sett en (change)-linje i memloggen som sier at dette er flyttet, ikke droppet.

2. Kuttet: godkjent som foreslått.
- I denne retroen: FR-23, FR-29, FR-30, FR-60, FR-64 og FR-71, sammen med rettelsene P1–P5, én diff per FR. Ta også FR-3s setning om «measured false».
- Resten (13 FR-er, med FR-10, FR-11, FR-13 og FR-28 først) blir en egen PRD-jobb på main før 5.4-spec-en skrives. Målingene i FR-10, FR-11, FR-13 og FR-28 skal flyttes til §10 eller det tekniske notatet før de tas ut av FR-ene, slik FR-58 ble i 9b5954e. Aldri slett et måletall som ikke finnes et annet sted.
- Handlingspunkt 11 settes til in-progress, med fristen «før 5.4-spec-en».

3. Rett også P6, T1–T4 og E2–E3. E4 blir en AC i Story 5.4: vannfallet og drill-downene fra 3.8 vises på minst ett ekte demoselskap i demoseeden.

Gjør det i små commits, én per dokument, rett på main, uten push. Vis meg retroen før den committes.
```
*Changed:* FR-64 corrected to what Epic 3 built, with the aggregate dates moved to a Story 5.4 AC; P1–P6 and the build history of FR-3, FR-23, FR-29, FR-30, FR-60, FR-64 and FR-71 in the PRD and its memlog (`0897781`); T1–T4 in the technical note (`adb6402`); FR-64's coverage and two new Story 5.4 ACs, the waterfall on a real demo company and the aggregate dates (`80b3ed2`); K1 in `docs/key-figures.md` (`fe6d812`); 3.8 in the delivery order and Epic 2 action 11 in progress (`6b57dc5`). The other 13 FRs are a separate PRD job before 5.4's spec. The draft retrospective then asked four questions.

**20:23**: the verdict and the action items.
```
Fra meg:

1. Dommen accepted-with-open-items er godkjent. Sett epic-3 til done i samme commit som retroen.

2. Handlingspunktene er godkjent, med én rettelse. Det finnes ingen grense på 30 kB. Tallet kommer fra review-sesjonens prompt i 3.7 (docs/ai-prompts.md:4087): «Hvis gzip-veksten på verdi er over 30 kB, si fra». Det var en terskel for vekst i én story. Oversikt (53 571) og Nøkkeltall (31 265) ligger allerede over 30 kB som tak. Rett P7 og handlingspunkt 9: «Veksten per fane per story måles etter gzip mot main. En vekst over 30 kB legges fram for Meinich før storyen går videre (terskelen fra 3.7).»

Nr. 4 (#71): jeg avgjør det før PR-en for 5.4, ikke før 5.7, fordi README ber sensor kjøre pnpm build. Endre fristen.

Nr. 7 er review-sesjonens. Den skriver den inn i AGENTS.md sammen med handlingspunkt 8 fra Epic 2.

3. X1: legg den inn i deferred-work.md under 5.4 nå, i samme commit som retroen.

4. action_items i sprint-status: ikke dupliser. Legg inn én linje som peker på tabellen «Action items» i retroen. Det er den som gjelder.

Commit retroen, deferred-work og sprint-status på main. Ikke push. Review-sesjonen pusher, fordi review-sesjonens lokale loggcommiter ligger under dine på main og ikke skal med. Si fra når du er ferdig.
```
*Changed:* the retrospective, accepted with open items, with X1 deferred to 5.4 and Epic 3 `done` (`774df04`): action 9 states a growth threshold per story, since the 30 kB of the draft came from the review session's 3.7 prompt as a threshold, not a limit (Oversikt is 53 571 bytes after gzip); #71 decided before 5.4's PR; actions 7 and Epic 2's 8 the review session's. Then the session file (`3dcf2e0`) and the session log (`4f1a18a`).

**20:29**: the BMAD session's own report, pasted back to it.
```
● Epic 3-retrospektiven er ferdig. Dommen er accepted-with-open-items, og både epic-3 og retrospektiv-nøkkelen står nå som done
  i sprint-status.

  Commiter på main denne økten (ikke pushet):

  ┌─────────┬───────────────────────────────────────────────────────────────────────────────────────────────────────────────┐
  │ Commit  │                                                    Innhold                                                    │
  ├─────────┼───────────────────────────────────────────────────────────────────────────────────────────────────────────────┤
  │ 0897781 │ PRD og memloggen: P1–P6, FR-64 rettet til det som er bygd, historikken kuttet i seks Epic 3-FR-er, og FR-3    │
  ├─────────┼───────────────────────────────────────────────────────────────────────────────────────────────────────────────┤
  │ adb6402 │ Teknisk notat: T1–T4                                                                                          │
  ├─────────┼───────────────────────────────────────────────────────────────────────────────────────────────────────────────┤
  │ 80b3ed2 │ epics.md: FR-64 rettet, og to nye AC-er i Story 5.4                                                           │
  ├─────────┼───────────────────────────────────────────────────────────────────────────────────────────────────────────────┤
  │ fe6d812 │ key-figures.md: K1                                                                                            │
  ├─────────┼───────────────────────────────────────────────────────────────────────────────────────────────────────────────┤
  │ 6b57dc5 │ sprint-status: 3.8 lagt inn i rekkefølgen, handlingspunkt 11 satt til in-progress                             │
  ├─────────┼───────────────────────────────────────────────────────────────────────────────────────────────────────────────┤
  │ 774df04 │ Retroen, X1 i deferred-work.md under 5.4, og sprint-status med epic-3 som done og én peker-linje i            │
  │         │ action_items                                                                                                  │
  ├─────────┼───────────────────────────────────────────────────────────────────────────────────────────────────────────────┤
  │ 3dcf2e0 │ Session-filen docs/ai-sessions/2026-11-22-epic-3-retrospective.md                                             │
  ├─────────┼───────────────────────────────────────────────────────────────────────────────────────────────────────────────┤
  │ 4f1a18a │ Sesjonsloggen, committet alene                                                                                │
  └─────────┴───────────────────────────────────────────────────────────────────────────────────────────────────────────────┘

  Rettelsene dine er tatt inn:
  - 30 kB: P7 og handlingspunkt 9 beskriver nå en terskel for vekst per story, ikke et tak.
  - #71: fristen er før PR-en for 5.4.
  - Handlingspunkt 7: eieren er review-sesjonen, sammen med handlingspunkt 8 fra Epic 2.

  Commit-meldingen til adb6402 skriver «nokkeltall» uten ø. Den kan rettes før review-sesjonen pusher, hvis du vil.

  Main ligger nå 14 commits foran origin/main. Disse står under mine åtte og skal ikke med i pushen, som du sa:
  - e339b33 (Logg: story-3-7-review);
  - 9dd6244 (Logg: story-3-8-review).

  Ingen kode er endret, ingen dump er slettet, og pnpm classify er ikke kjørt.
```
*Changed:* no file. The BMAD session listed the commits below its own on `main`, the review session's five logs and its own updated 3.6 log (`a9dcb52`), and said the review session should check that one before pushing.

### Prompts to the review session

- `klar for retroprompt til epic 3` (11-22): the review session read the Epic 2 retrospective's action items, the coverage map in `epics.md` and the Epic 2 retro prompt, found that Epic 2 action 11 (the PRD cut, due "before Epic 5") was due, since Story 5.4 comes next, and that its own action 8 was open, and drafted the 20:01 prompt. Its recurring findings were written from memory; the BMAD session corrected six against their sources.
- The BMAD session's checkpoint (11-22): the review session checked FR-3's stale sentence against `seed/coverage.json`, FR-64 and FR-21 in the PRD and the delivery order in `sprint-status.yaml`, recommended (a) for FR-64, the cut as proposed with no measurement deleted, and E4 as a 5.4 AC, and drafted the 20:12 prompt.
- The BMAD session's draft retrospective (11-22): the review session found that the "30 kB limit" was its own 3.7 threshold for growth and already exceeded as a limit, that the retro commits sat on top of the review session's unpushed log commits, and recommended no duplicated action items in `sprint-status.yaml`. It drafted the 20:23 prompt.
- The BMAD session's final report (11-22): the review session found that the retrospective and its session file cite the new commits by hash, so pushing without the logs below them would break the references. The human chose to push everything, as after the Epic 2 retrospective, and the review session pushed `main`.
- `gjør 1 og 2` (11-22): the review session wrote Epic 2 action 8 and Epic 3 action 7 into AGENTS.md (`a0f3cc1`), marked them done in both retrospectives and `sprint-status.yaml` (`616ac77`), extended its own prompt check to queued prompts and every line of a prompt, and wrote this section.

### Result

Epic 3 is accepted with open items and `done`. The PRD, the technical note, `epics.md` and `docs/key-figures.md` are corrected to what Epic 3 built; the build history of seven FRs is cut, and the other 13 FRs are a PRD job before Story 5.4's spec. Story 5.4 inherits five deferred entries, X1 and two new ACs: the waterfall on a real demo company and the dates of document-based peer aggregates. #71 is decided before 5.4's PR.

## The PRD's FRs without build history (on `main`: `95bccc4`…`62b4e4f`, `570d7f6`)

Planning work committed straight to `main` by the BMAD session: Epic 2 retro action 11 and Epic 3 retro action 3, the lecturer's point 4.1 (`tilbakemelding-prd.md`). Every `Fra meg:` prompt below was drafted by the review session and pasted by the human, who made the decisions in it.

### Prompts to the BMAD session

**2026-11-22 20:39**: the prompt that opened the cut.
```
Fra meg:

PRD-kuttet, del to (handlingspunkt 11 fra Epic 2, handlingspunkt 3 fra Epic 3): resten av FR-ene med byggehistorikk kuttes ned til regel og konsekvenser, før spec-en for 5.4 skrives. Det er dokumentarbeid rett på main i små commits. Ingen kode endres, og ingenting pushes før jeg sier fra.

Omfang: de 13 FR-ene fra tabellen din i retroen. Det er FR-10, FR-11, FR-13 og FR-28 først, deretter FR-66, FR-4, FR-6, FR-8, FR-16, FR-56, FR-57, FR-65 og FR-70. FR-3, FR-23, FR-29, FR-30, FR-60, FR-64 og FR-71 er allerede gjort (0897781).

Mønster: FR-24 slik faglæreren foreslo (tilbakemelding-prd.md 4.1, ea68a7c). Hvert FR består av regelen og 3–6 konsekvenser som kan testes. Story-henvisninger, datoer, «an earlier version», hvem som bestemte hva og filstier går ut.

Regler:
1. Måletall slettes aldri. Før et tall tas ut av en FR, skal det stå et annet sted: i §10 i PRD-en, i det tekniske notatet eller i en rapport under analysis/output/. Flyttingen gjøres i en egen commit før kuttet, slik FR-58 ble flyttet til AD-15 i 9b5954e. Lag en tabell med tallet, der det sto, og der det står nå.
2. Sjekk det maskinelt: hvert tall med minst tre sifre eller med desimal som forsvinner fra prd.md i kuttet, skal finnes i målstedet. Vis utskriften.
3. Beslutningshistorikken går til .memlog.md som én (change)-linje per FR eller gruppe, med hvem og når, slik ea68a7c gjorde.
4. Regelen skal ikke endres. Hvis et kutt ville endret hva FR-en krever, for eksempel fordi historikken inneholder et vilkår som fortsatt gjelder, skal du stoppe og spørre meg. Gjør det samme hvis en FR viser seg å være utdatert, slik FR-3 var.
5. Sjekk hvem som viser til teksten som går ut: SM-ene i §9, §10, §11, epics.md, det tekniske notatet, AGENTS.md og spec-ene som er i gang. En henvisning til tekst som forsvinner, rettes i samme commit.
6. Ingen klassifisering eller fingeravtrykk per orgnr for de 845 selskapene i fasitsettet, bare totaler. pnpm classify kjøres ikke, og ingen dump slettes.

Rekkefølge og stopp:
- Først: flyttingen av måletallene og kuttet av FR-10, den tyngste. Vis meg tabellen fra regel 1, utskriften fra regel 2 og diffen for FR-10 før du committer.
- Når jeg har godkjent: de andre FR-ene, én commit per FR eller per liten gruppe.
- Til slutt: sett handlingspunkt 11 fra Epic 2 (item-15 i sprint-status) og handlingspunkt 3 fra Epic 3 til done med commitene, og skriv session-fila under docs/ai-sessions/.
```
*Changed:* FR-10's measurements moved to §10 and the cut of FR-10 drafted, with the table of every number, where it stood and where it stands now, and a check (`numcheck.py`) that every number leaving the PRD is stated elsewhere; stopped before committing.

**20:50**: FR-10 approved, with two adjustments.
```
Fra meg:

Godkjent. Commit flyttingen og deretter kuttet med memloggen.

To justeringer før du går videre:
1. I det nye avsnittet i §10: legg til at tallet er det samme i analysis/output/document-run-counts-after-2.5d.json, den siste kjøringen. Review-sesjonen sjekket at 400 og 165 står i både after-2.5b, after-2.5c og after-2.5d.
2. numcheck.py: utvid sjekken til alle tall med minst to sifre og alle tall som står foran %, pp eller «of». «41 %» slapp gjennom nå, og FR-11, FR-13 og FR-28 har slike tall. Kjør den utvidede sjekken også på kuttet av FR-10, og vis utskriften.

Fortsett så med FR-11, FR-13 og FR-28 på samme måte: én flytte-commit og én kutt-commit per FR, med tabellen og sjekk-utskriften. Vis meg det samlet når de tre er klare, før du committer.
```
*Changed:* the move (`95bccc4`, which also states that the counts are the same in the latest run, `after-2.5d.json`) and the cut (`259c2b8`); the check extended to two-digit numbers and percentages; FR-11, FR-13 and FR-28 drafted with their tables.

**20:57**: FR-11, FR-13 and FR-28 approved, with the 2.3b measurement kept.
```
Fra meg:

FR-11, FR-13 og FR-28 er godkjent, med én rettelse. Lag de fem commitene etter at den og de to punktene om FR-10 er gjort.

Rettelsen i §10, kulepunktet om avstemmingsraten: behold målingen fra 2.3b og legg den nyere ved siden av. Ikke bytt ut den ene med den andre. Review-sesjonen leste analysis/output/document-run-counts-after-2.3b.json, som har 1 834 reconciled av 1 946, og after-2.5c.json, som har 1 837 av 1 946. Begge kan stå i én setning, for eksempel: «1 834 of 1 946 (about 94 %) after Story 2.3b, 1 837 after Story 2.5c». Regel 1 gjelder også for §10: et måletidspunkt forsvinner ikke.

To ting fra forrige melding som mangler for FR-10 (95bccc4, 259c2b8):
1. Avsnittet i §10 om udefinerte (prd.md:1249) skal si at 400 og 165 er de samme i analysis/output/document-run-counts-after-2.5d.json.
2. Kjør den utvidede numcheck-sjekken på kuttet av FR-10 og vis utskriften.
Begge kan ligge i én liten commit.

Fortsett deretter med de ni små FR-ene: FR-66, FR-4, FR-6, FR-8, FR-16, FR-56, FR-57, FR-65 og FR-70. Bruk samme regler og én commit per FR eller liten gruppe. Vis meg tabellen og sjekk-utskriften samlet før du committer.
```
*Changed:* FR-11 (`84ae67a`); FR-13's spread moved to §10 and cut (`e266990`, `6618b6f`); FR-28's measurements moved to §10 and the technical note, with §10's reconciliation rate stating 1 834 of 1 946 after Story 2.3b beside 1 837 after Story 2.5c (`90b2ab3`), and cut (`f62aa4f`, `2b6eaec`); the nine small FRs drafted, with four questions.

**21:13**: the four answers.
```
Fra meg:

Godkjent. Svar på de fire spørsmålene:

1. FR-6: flytt [NOTE FOR PM] til §11 som et åpent spørsmål. Ordlyden skal være den samme og spørsmålet ubesvart. Merknaden er ikke et nytt krav, men en merknad som får riktig plass. Lag en (change)-linje i memloggen om at den er flyttet.
2. FR-56: to konsekvenser holder. 3–6 er veiledning. Behold delingen bare hvis begge halvdelene kan testes hver for seg. Ellers tilbakestiller du den.
3. FR-65: la pekeren til docs/data-sources-brreg.md stå. Den viser til et autoritativt dokument og er ikke historikk.
4. epics.md:41: ta ut «(signals() not null)», slik at FR-oversikten følger FR-16-teksten. Gjør det i en egen commit.

Lag så de ni commitene, én per FR med sin memlog-linje. Sett deretter handlingspunkt 11 fra Epic 2 (item-15 i sprint-status) og handlingspunkt 3 i Epic 3-retroen til done med commitene, og skriv session-fila. Ikke push. Si fra når du er ferdig, så pusher review-sesjonen og skriver promptloggen.
```
*Changed:* FR-66, FR-4, FR-6 (its note to the PM moved to §11 as question 27, unanswered), FR-8, FR-16, FR-56 (two halves kept, each testable on its own), FR-57, FR-65 (the pointer to `docs/data-sources-brreg.md` kept) and FR-70 (`7c4b7c6`…`b27d8c4`); FR-16's summary in `epics.md` (`225f998`); both action items done (`388d374`); the session file and the session log (`f21a7f3`, `62b4e4f`).

### Prompts to the review session

- `hvorfor skal vi kutte prd?` (11-22): the review session read the lecturer's point 4.1 and explained where the cut came from, what it does and does not delete, and that it could be dropped as a recorded decision.
- `okei da kjører jeg på med det som anbefales` (11-22): the review session drafted the 20:39 prompt, with its rules: no measurement deleted, a machine check of every number, the rule unchanged, the references checked.
- `og hva skal vi gjøre etter det da` (11-22): the review session listed v1's remaining order from `epics.md`: #71, Story 5.4, Epic 4, Stories 5.5, 5.6, 5.3 and 5.7.
- The BMAD session's FR-10 draft (11-22): the review session checked the 400 and 165 in the `after-2.5b`, `after-2.5c` and `after-2.5d` counts, found that the check missed two-digit numbers such as "41 %", and drafted the 20:50 prompt.
- The BMAD session's FR-11, FR-13 and FR-28 draft (11-22): the review session checked 1 834, 1 837, 1 602 and 1 403 in the count files, found that §10 would lose the 2.3b measurement, and drafted the 20:57 prompt.
- The BMAD session's nine small FRs (11-22): the review session recommended an answer to each of the four questions and drafted the 21:13 prompt.
- The BMAD session's final report (11-22): the review session found one story reference left in FR-6 ("in Story 5.2") and removed it with a memlog line (`570d7f6`), pushed `main` with its own log below the BMAD session's commits, as the human had chosen after the retrospective, and wrote this section.

### Result

The 20 FRs that held build history are rule and consequences: FR-1, FR-24, FR-58 and FR-73 after the Epic 2 retrospective, seven in the Epic 3 retrospective, and the last 13 here. Every number that left an FR is stated in §10, the technical note, the memlog or `analysis/output/`; the decision history is in the memlog. Epic 2 action 11 and Epic 3 action 3 are done.

## Issue #71: Next.js 16.4.6 (PR #85)

Not a story: issue #71, the build's intermittent `SecurityFatalError`, fixed as its own PR before Story 5.4, as the Epic 3 retrospective decided. Both `Fra meg:` prompts below were drafted by the review session and pasted by the human, who made the decisions in them.

### Prompts to the BMAD session

**2026-11-22 21:26**: the prompt that opened the work.
```
Fra meg:

Issue #71: oppgrader Next.js som egen PR før Story 5.4. Lag branchen story/71-next-16-4-6 fra origin/main, og lukk #71 med PR-en (Closes #71).

Review-sesjonen kjørte pnpm audit på main. Det ga sju sårbarheter av moderat grad i next 16.4.2: GHSA-mfr8-8qww-v76h, GHSA-vc7v-qv4w-wrv8, GHSA-7qx7-33qx-rqx2, GHSA-f3mh-rxg3-f5g2, GHSA-pc58-hwjq-p385, GHSA-rhh4-g77r-r9qj og GHSA-vvgp-ww4w-46vf. Alle gjelder versjonene til og med 16.4.4 og er rettet i 16.4.5. Kjør pnpm audit selv og sjekk tallene før du endrer noe.

1. Lås next og eslint-config-next til nøyaktig 16.4.6, som er siste patch på 16.4.x. Skriv versjonen og grunnen i PR-en.
2. zod (høy grad, GHSA-mrhx-c7xc-m3w5) og minimatch (moderat grad) kommer bare inn via utviklingsverktøy: @anthropic-ai/sdk, eslint-config-next og eslint-plugin-react-hooks. Ta dem med bare hvis en vanlig oppgradering av en direkte avhengighet løser dem. Bruk ingen pnpm overrides uten å spørre meg. Ellers noterer du dem i PR-en og i issuet.
3. Full verifisering, ett steg om gangen:
   - check:pins og check:env;
   - lint, typecheck og pnpm test --maxWorkers=2;
   - pnpm seed, test:db og test:ingest;
   - restore:documents med de fire tellingene, 0 SYNTETISK% og 20 oppføringer i manifestet;
   - pnpm build tre ganger på rad, og alle tre skal gå igjennom på første forsøk;
   - check:routes;
   - e2e med én worker, ett prosjekt om gangen, synthetic sist;
   - pnpm audit til slutt: ingen sårbarhet i next.
4. Oppdater docs/ai-log.md med en ny oppføring om hva som kan gå galt med oppgraderingen. Skriv også i AGENTS.md eller det tekniske notatet hvis versjonen står der.
5. Legg et punkt i epics.md under Story 5.7: kjør pnpm audit rett før levering, fordi byggesjekken spør registeret om sårbarheter hver gang den kjører.

Planning documents: epics.md (5.7). Commit i logiske steg. Ikke push før jeg sier fra.
```
*Changed:* `next` and `eslint-config-next` pinned to 16.4.6 (`20f6ad8`), with a lockfile that moves only the Next.js family; Story 5.7's AC to run `pnpm audit` just before delivery (`c2ce742`); the AI-log entry on what could go wrong (`28b5740`); the session file and the session log (`4dab52a`, `3a8680a`). The audit before the change confirmed the review session's seven advisories; zod and minimatch were left, since no direct upgrade moves them, and three builds in a row passed at the first attempt. Not pushed.

**2026-11-24 18:32**: zod moved, minimatch left, and the push.
```
Fra meg:

Branchen stemmer med rapporten din. Review-sesjonen har sjekket diffen i package.json og lockfila (bare Next-pakkene) og påstanden om at byggesjekken stoppet i hver story fra 3.2 til 3.8 (session-filene for 3.2–3.7 og spec-en for 3.8).

1. zod: oppdater bare zod-oppføringen i lockfila til 4.6.7. Den ligger innenfor ^3.25.0 || ^4.0.0, så det er ingen override og ingen endring i package.json. Krav:
   - Diffen i lockfila endrer bare zod. Endres andre pakker, stopper du og spør meg.
   - Lag en egen commit.
   - Kjør på nytt: check:pins, lint, typecheck, pnpm test --maxWorkers=2, pnpm build og pnpm audit. Audit skal ikke vise noen sårbarhet i zod eller next.
   - Begrunnelse: zod har den eneste sårbarheten med høy grad, og pnpm classify i Epic 4 tolker modellsvarene med den.
2. minimatch blir stående. Oppdater PR-teksten, AI-loggen og session-fila: zod er rettet, minimatch står igjen, og grunnen er at den bare brukes av ESLint og ville krevd at hele @typescript-eslint-familien oppdateres.
3. Session-fila: skriv at prompten ble skrevet av review-sesjonen og limt inn av meg.

Push så branchen og åpne PR-en med pr71.md som tekst. Ikke poster noe på #71 ennå.
```
*Changed:* zod 4.6.5 to 4.6.7 in the lockfile alone (`af5999d`), with `package.json` unchanged and no override; the AI log, the session file and the session log updated (`ce1da58`, `4bd5bc0`, `8cbb1a9`, `17ec68a`); the branch pushed and PR #85 opened. `pnpm audit` then showed one moderate advisory, minimatch, and none in zod or `next`.

### Prompts to the review session

- `hva anbefaler du for #71?` (2026-11-22 21:25): the review session ran `pnpm audit` on `main` (seven moderate advisories in `next` 16.4.2, all fixed in 16.4.5; zod high and minimatch moderate through development tools), found that the advisories concern features Peerless does not use (`use cache`, `next/image`, the Edge runtime), recommended a patch upgrade to 16.4.6 over documenting a retried build, because a grader's `pnpm build` could stop on it, and drafted the 21:26 prompt.
- The BMAD session's report (2026-11-24 18:31): the review session checked the `package.json` and lockfile diff (only the Next.js family) and the claim that the build check stopped in every story from 3.2 to 3.8 against the session files and the 3.8 spec. The claim was right; the review session's own summary had named five stories. It recommended refreshing zod's lockfile entry alone, since it is the only high advisory, lies within the SDK's range, and parses the model's answers in Epic 4's `pnpm classify`, and leaving minimatch, used only by ESLint. It drafted the 18:32 prompt.
- The BMAD session's report (2026-11-24 18:44): the review session checked the zod commit, which moves only zod, and its integrity against `npm view zod@4.6.7 dist.integrity`.
- `CI er grønn, lag review-utkast` (2026-11-25 16:22): the review session drafted the review with six line comments, each inside a diff hunk.
- `post review` (2026-11-25 16:26): the review session posted it on `17ec68a`.
- `merget` (2026-11-25 16:26): the review session reset `main`, deleted the branch, added the Merge section to the session file and credited the review session for the 21:26 prompt, the one correction the review named (`1c2cf04`), and wrote this section.

### Result

`next` and `eslint-config-next` are at 16.4.6 and zod at 4.6.7; `pnpm audit` shows minimatch alone, a moderate advisory reached only through ESLint. PR #85 was merged on 2026-11-25 as `159026c` and closed #71. Because the build's check reads advisories live, Story 5.7 runs `pnpm audit` on the delivered commit.

### Checks before merging

- CI green on `17ec68a`.
- The review session's review with six line comments, no change asked for before merge: https://github.com/IBE160-2026/G97-meinich/pull/85#pullrequestreview-6061131218

## Story 5.4: the demo seed (#86, PR #87)

Every `Fra meg:` prompt below was drafted by the review session and pasted by the human, who made the decisions in it. The BMAD session started a new transcript with `/clear` before the first prompt.

### Prompts to the BMAD session

**2026-11-25 16:32**: the prompt that opened the story.
```
Fra meg:

/bmad-build Story 5.4: «The demo seed» (epics.md, Story 5.4, linje 2603–2658). Lag branchen story/5.4-demo-seed fra origin/main, og opprett issuet.

Stopp ved sjekkpunktet før du endrer kode eller data. Les tallene nedenfor selv og si fra hvis noe ikke stemmer. Jeg har dem fra filene som er nevnt.

(a) Utsatt arbeid. Ta inn alt Epic 3-retroen sier at 5.4 arver (epic-3-retro-2026-11-22.md, handlingspunkt 2):
- deferred-work.md 86–89: dokumentradene commites, og README-steget for restore fjernes. Oppføringen sier 407 orgnr, men seed/document-run.json har 412.
- 153–155: fingeravtrykktypen kontrolleres lokalt.
- 242–244: tooFew for n = 0 og n = 1.
- X1: det riktige navnet på grunnen til at peers faller utenfor P.
- 246–248: median-notisen.
- 256–259: dataQuality og brreg_id.
- De to nye AC-ene: vannfallet på et ekte demoselskap, og FR-64s datoer for aggregater.
For hver oppføring: tas den inn, eller flyttes den til en navngitt story, og hvorfor. Søk også i deferred-work.md etter andre oppføringer som nevner 5.4, demo-seeden eller tillatelseslista.

(b) Demoselskapene:
- A og B er plassholdere i src/demo-companies.ts (813235552 og 814739082).
- Foreslå A, som er et typisk konsulentselskap med full analyse, og B, et produktselskap med underskudd og et stort gap. Gi grunnen for hvert valg.
- For hvert forslag: størrelsen på gruppen per båndsteg, og P per båndsteg med den gjenopprettede dumpen. Minst ett selskap må få P ≥ 10, slik at vannfallet vises.
- Kontroller fingeravtrykktypen lokalt mot hva selskapet faktisk gjør (153–155). Typen til et selskap som ikke står på tillatelseslista, skal ikke stå i noe som publiseres.
- Bekreft at C (69.202, [demo_company_c] i ingest/config.toml) fortsatt viser tilstanden for bransje som ikke er dekket.

(c) Tillatelseslista og seeden:
- Hvilke orgnr som kommer på lista: A, B, C, peers for alle tre båndstegene og de 20 i OCR-referansesettet. Gi antallet.
- Hvor mye seed/ vokser, rått og per fil. I dag er den 15 MB.
- Overlapp med fasitsettet (analysis/labelled-set/document-run.json, 845 orgnr): hvor mange av de nye orgnrene på lista som også er der. Bare totalen, aldri et orgnr eller en type per selskap. Hvis det er overlapp, legg frem alternativene for meg før noe eksporteres.

(d) Lisensporten. Skriv et utkast til vurderingen av om det er lav risiko å committe avledede kategorier, med kilder. Lisensen til registeret og NLOD leses fra kilden, ikke fra hukommelsen.
- Vis docs/licence-gate.json for begge utfall, og teksten under «Kilder og lisens» for begge.
- Jeg bestemmer. Ingenting om porten committes før det.

(e) Ny tekst: all ny brukertekst ordrett, til min godkjenning: avsnittet om dokumenttall, tooFew for n = 0 og n = 1, median-notisen, X1, og README-teksten om de tre demoselskapene.

(f) Handlingspunkt 5 i retroen: full verifisering i én dokumentert rekkefølge i AGENTS.md under «Testing», og eventuelt som et skript, i denne PR-en.

(g) Hva kan gå galt: dokumenttall utover det deklarerte utvalget i det offentlige repoet, og en lisenspåstand registeret ikke gjør. Det skal i docs/ai-log.md.

Regler:
- Ingen modellkall. pnpm classify kjøres ikke.
- Ingen dump slettes. .local/document-run-2.5d/ er kilden for restore.
- Hver rad i I/O-matrisen navngir testen som feiler når vernet fjernes, og rapporten viser hvert vern fjernet og testen som feilet.
- Ingen forventet verdi velges ut fra data med en betingelse.
- E2e kjøres med én worker og ett prosjekt om gangen, og synthetic sist.
- pnpm test --maxWorkers=2.
- Commit i logiske steg. Ikke push før jeg sier fra.
```
*Changed:* issue #86, the branch and the draft spec, then checkpoint 1 with no code or data changed: the inherited entries, TRETOEN AS and HUMA AS proposed as A and B with group and P per band step, the allow-list (960) and the seed's growth, the overlap with the labelled set as totals (216 of the new entries), a licence assessment in `docs/licence-gate.md`, all new copy, the verification order and the risks. The BMAD session also found that 8 of the 20 reference companies are in the labelled set and that their fingerprints had been committed since Story 5.1, against AGENTS.md.

**17:18**: the answers to checkpoint 1.
```
Fra meg:

Review-sesjonen har sjekket det sentrale:
- Marginene for 2025 og omsetningen til TRETOEN og HUMA (register.filing og key_figures).
- At A, B og C ikke er i analysis/labelled-set/document-run.json.
- At 8 av de 20 i seed/allow-list.json er i fasitsettet og har fingeravtrykk i seed/demo/fingerprint.csv.
Alle tallene dine stemmer.

Svar:

1. A = 922425620 TRETOEN AS, og B = 912159329 HUMA AS.

2. Velg (ii):
- De 216 føres opp på lista, men dokumentene og fingeravtrykkene deres eksporteres ikke.
- De 8 i referansesettet som også er i fasitsettet: fingeravtrykkene deres tas ut av seeden. Dokumentene deres blir stående, fordi OCR-referansesjekken trenger dem. Gjør det til en regel i eksporten: ingen fingeravtrykksrad for et orgnr i fasitsettet. Lag en test som feiler hvis en slik rad finnes. Testen skal bare vise antallet, aldri et orgnr.
- AI-loggen sier at regelen har vært brutt siden Story 5.1, og at git-historikken fortsatt har de gamle radene.

3. Velg (a): godta at peers uten dokument står på lista. Snevre inn AC-en til «full document figures for A, B and the allow-listed peers whose documents are read». Rett epics.md i samme PR, og skriv det i Spec Change Log.

4. Porten forblir lukket: docs/licence-gate.json med open: false, og vurderingen docs/licence-gate.md committes. Begrunnelse: en åpen port endrer ingenting i v1-seeden, og AC-en sier at porten åpnes bare hvis vurderingen konkluderer slik, ikke at den skal åpnes. «Kilder og lisens» får teksten for lukket port, uten frasen om avledede kategorier.

5. Tekstene er godkjent, med to rettelser:
- waterfall.tooFewOne: «Ingen forklaring av marginen: bare ett sammenlignbart selskap har et avstemt årsregnskap for {aar} med alle kostnadslinjene (av 10 som trengs).»
- analysis.notice.median: bruk «» i stedet for "".
X1 er godkjent som foreslått. README-teksten er godkjent.

6. Bare AGENTS.md under «Testing», ingen pnpm verify.

Restore: det er greit med en ny mappe, .local/document-run-5.4/, som standard. Oppdater AGENTS.md der den nevner .local/document-run-2.5d/. Mappen .local/document-run-2.5d/ slettes ikke.

Det er greit at specen er samlet. Skriv svarene inn i specen og legg frem det endelige sjekkpunktet. Ikke push før jeg sier fra.
```
*Changed:* decisions 1–7 frozen in the spec; the BMAD session added a guard of its own, a refusal of labelled-set document rows outside the reference draw, and asked whether to keep it.

**17:24**: approved, with three additions.
```
Fra meg:

Godkjenn og fortsett. Behold vernet ditt mot dokumentrader fra fasitsettet. Det er et reelt hull.

Tre tillegg før du setter specen til ready-for-dev:

1. Design Notes. Review-sesjonen har sett at seed/demo/classification.csv allerede har klassifiseringer med type for 352 av de 845 i fasitsettet (bare totalen, lest fra den committede fila). Det følger av specen for Story 2.6: «The full run comes after labelling, with the 845 like any other company.» Skriv én setning om hvorfor klassifiseringene publiseres og fingeravtrykkene ikke:
- regelen i AGENTS.md gjelder fingeravtrykk;
- beslutning 2 følger den regelen;
- begge deler kommer etter at fasitsettet ble merket.
Ingen endring i eksporten av klassifiseringer. Det samme skal stå i AI-loggens oppføring om beslutning 2.

2. Oppgave 8, det tekniske notatet. AD-16 sier at restore:documents gjelder «until Story 5.4 commits those rows». Rett teksten til det som gjelder etter beslutning 7: rader som ikke eksporteres, altså fasitsettet og peers som ikke er lest, gjenopprettes fra .local/document-run-5.4/.

3. Oppgave 8, AGENTS.md. Ta med at pnpm ingest:document-set --allow-list skriver seed/allow-list.json, ved siden av seed/document-run.json. Det skal stå hvem som skriver hva i seed/.

Implementer så. Commit i logiske steg. Ikke push før jeg sier fra.
```
*Changed:* the implementation, from `0a1881d`: demo A and B and the allow-list (`5916598`), the export's labelled-set rules (`dce29e6`), the restore default, the copy, the median notice, `dataQuality` and `parseId`, FR-64's peer dates, the about page and the gate (`cebc54a`), the e2e waterfall on demo A (`df5ef56`), the docs and the export itself (`6ebc86e`), and the fixes the export made necessary (`dea74aa`…`5b51ae1`). Two e2e runs were stopped by Claude Code on low memory.

**19:08**: the e2e run after the memory stop.
```
Fra meg:

Jeg har lukket tunge programmer. Review-sesjonen sjekket at ingen Node- eller Playwright-prosesser henger igjen, at port 3000 og 3001 er ledige, og at omtrent 3 GB var ledig før jeg lukket noe.

1. Si først hvordan chromium-kjøringen stoppet: feiltypen og den siste testen som kjørte. Var det minnet, eller en test som feilet?
2. Kjør så de nye og endrede testene først, med én worker og i chromium-prosjektet:
   pnpm test:e2e --project=chromium e2e/demo-waterfall.spec.ts e2e/oversikt.spec.ts e2e/provenance.spec.ts e2e/analysis-states.spec.ts e2e/search.spec.ts e2e/no-ip-stored.spec.ts e2e/rate-limit.spec.ts
3. Kjør så hele chromium. Hvis minnet tar slutt igjen, del kjøringen i to etter filnavn og si hvilke deler som har gått igjennom.
4. Deretter db-down, og synthetic --no-deps til slutt. Etter synthetic: 0 SYNTETISK%, og antallet i manifestet er det samme som før kjøringen.

Si fra hvis manifestet nå har et annet antall enn 20 etter eksporten, og les tallet fra seed/demo/manifest.json.
Så kan du gå videre til review-steget. Ikke push før jeg sier fra.
```
*Changed:* the changed specs first (58 passed), then review pass 1 by three review subagents: 19 findings, 16 patched (`8f697e1`…`04eaad4`, `d630f20`), 3 rejected, the triage in the spec (`e10a88b`); the full verification order on `e10a88b` (chromium 209, db-down 7, synthetic 31); the spec set to `done` with the session file (`835a8d4`) and the session log (`f056744`).

**2026-11-26 18:37**: before the push.
```
Fra meg:

Review-sesjonen har sjekket den committede seeden: 960 på lista; 331 orgnr med dokumenter, ingen utenfor lista og ingen fra fasitsettet utenfor referansetrekningen; 317 med fingeravtrykk, ingen i fasitsettet; 331 i manifestet; seed/ er 15 983 186 byte. Den har også sjekket at porten er lukket, og den er enig i de tre avviste funnene.

Før push:
1. Specen står som status: 'done' (835a8d4), mens storyen står som review. Sett specen til 'in-review', slik AGENTS.md krever. Den settes til done etter merge. Lag en egen commit.
2. Si hvilken commit hele verifiseringsrekkefølgen gikk på (chromium 209, db-down 7, synthetic 31). Hvis det er før review-rettelsene, kjør det som må kjøres på nytt. Skriv commiten i PR-en.

Push så og åpne PR-en med Closes #86. PR-teksten skal ha:
- FR-ene;
- hvordan det er testet, med commiten;
- review-rettelsene og de avviste funnene, med kreditering;
- «Planning documents:» med det som er endret;
- hva som kan gå galt;
- en egen linje om at tillatelseslista må godkjennes i reviewen (AC-en), med tallene 960 / 224 / 331.

Ikke poster noe annet.
```
*Changed:* the spec back to `in-review` (`2d1aba7`); the branch pushed and PR #87 opened with the verified commit and the allow-list's 960 / 224 / 331; the session file linking the PR (`3d90c99`) and the session log (`da0f496`).

### Prompts to the review session

- `noe jeg skal skrive inn til terminal?` (2026-11-25 16:29), after issue #71: the review session said nothing was needed and offered `pnpm install --frozen-lockfile` as a check.
- `gjør det du anbefaler her` (2026-11-25 16:30): the review session ran it (the lockfile up to date, `next` 16.4.6 installed) and did not post the minimatch note, since that needs an explicit yes.
- `post notat` (2026-11-25 16:30): the review session posted the minimatch note on #71 (https://github.com/IBE160-2026/G97-meinich/issues/71#issuecomment-7168099734).
- `gi prompt` (2026-11-25 16:31): the review session marked the Epic 3 retrospective's action 4 done (`06fd41f`), read Story 5.4 in `epics.md` and the retro's actions 2 and 5, checked that `seed/document-run.json` holds 412 orgnrs against the deferred entry's 407, that `seed/allow-list.json` holds 20, that `docs/licence-gate.json` is absent and that `src/demo-companies.ts` holds placeholders, and drafted the 16:32 prompt with a point on the labelled set's overlap.
- The BMAD session's checkpoint 1 (2026-11-25 17:17): the review session checked TRETOEN's and HUMA's 2025 margins and revenues in `register.filing` and `register.key_figures`, that A, B and C are outside `analysis/labelled-set/document-run.json`, and that the 8 overlapping reference companies have fingerprints in `seed/demo/fingerprint.csv`, recommended an answer to each of the six questions (option (ii) with those fingerprints removed, the gate closed because opening it changes nothing in v1, "bare ett sammenlignbart selskap", no `pnpm verify`), and drafted the 17:18 prompt.
- The BMAD session's final checkpoint (2026-11-25 17:20): the review session read the spec, found that the committed `classification.csv` already gives a type for 352 of the 845 labelled-set companies, as Story 2.6 decided, that AD-16 in the technical note still said restore lasts "until Story 5.4", and that `--allow-list` is a new writer under `seed/`, recommended keeping the BMAD session's guard and approving, and drafted the 17:24 prompt.
- The BMAD session's report on the e2e memory stop (2026-11-25 19:07): the review session checked that no Node or Playwright process was left, that ports 3000 and 3001 were free and that about 3 GB of 16 were free, named the programs using the most, and drafted the 19:08 prompt.
- `Neste steg når du sier fra: push og PR med Closes #86. Du kan også få en gjennomgang med bmad-walkthrough først.` (2026-11-26 18:29), the end of the BMAD session's report: the review session counted the committed seed against the allow-list, the labelled set and the reference draw, checked the closed gate, agreed with the three rejected findings, found that `835a8d4` had set the spec to `done` while the story stood at `review`, recommended pushing before a walkthrough, and drafted the 18:37 prompt.
- The BMAD session's report on PR #87 (2026-11-26 18:53): the review session checked that only the spec, the session file and the log changed after `e10a88b`, read the PR text and the export's code, counted the allow-list's 937 peers, and drafted the review with nine line comments, approving the allow-list as the AC requires.
- `post review` (2026-11-26 18:55): the review session posted it on `da0f496`.
- `merget - fikser du treet og resten` (2026-11-26 19:05): the review session reset `main`, deleted the branch, set the spec and the story to `done`, recorded Meinich's decision on finding 16 in the spec's triage log, added the Merge section to the session file with the review session's credit for the prompts (`b00cd53`), and wrote this section.

### Result

Demo A is TRETOEN AS and demo B HUMA AS; C is unchanged. The committed seed holds the documents of 331 allow-listed orgnrs and the fingerprints of 317, none of a labelled-set company outside the reference draw, and the margin waterfall shows on A and B at every band step from a fresh clone. The licence gate is closed, with its assessment committed. PR #87 was merged on 2026-11-26 as `e7cb24f` and closed #86.

### Checks before merging

- CI green on `da0f496`.
- The review session's review with nine line comments, approving the allow-list, no change asked for before merge: https://github.com/IBE160-2026/G97-meinich/pull/87#pullrequestreview-6079224014

## Issue #89: tests assert unconditionally (Epic 3 retro action 8, PR #90), and the opening of Story 4.1 (#88)

Every `Fra meg:` prompt below was drafted by the review session and pasted by the human, who made the decisions in it. The BMAD session started a new transcript with `/clear` before the first prompt. Story 4.1's checkpoint moved retro action 8 into its own issue and PR, built and merged before 4.1's code; Story 4.1's own work continues in the next section.

### Prompts to the BMAD session

**2026-11-26 19:33**: the prompt that opened Story 4.1.
```
Fra meg:

/bmad-build Story 4.1: «Explanations generated in batch» (epics.md, Story 4.1, linje 2345–2378). Lag branchen story/4.1-explanations-batch fra origin/main, og opprett issuet.

Stopp ved sjekkpunktet før du endrer kode eller data. Les tallene og påstandene nedenfor selv, og si fra hvis noe ikke stemmer. Jeg har dem fra filene som er nevnt.

(a) Utsatt arbeid og handlingspunkter:
- Søk i deferred-work.md etter alt som nevner 4.1, Epic 4, forklaring eller explanation. Review-sesjonen fant bare linje 232 (AiMark og ✦), og den tilhører 4.4. For hver oppføring: tas den inn, eller blir den der den er, og hvorfor.
- Epic 3-retroen (epic-3-retro-2026-11-22.md):
  - Handlingspunkt 8 tilhører «first story of Epic 4», altså denne storyen: e2e leser verdier bare med assertions som venter selv, og ingen expect inne i en betingelse, håndhevet med lint der pluginen tillater det. Foreslå hvordan.
  - Handlingspunkt 6, 9 og 10 gjelder hver story. Si hvordan specen dekker dem.
  - Handlingspunkt 11 sier «Epic 4's figure test (FR-54) … Story 4.3». Figurtesten er FR-53 i Story 4.2, og ingen av AC-ene for 4.2 eller 4.3 har punktet om formateringen. Foreslå rettelsen i epics.md.
  - Handlingspunkt 9 sier at veksten måles i «epics.md Story 4.4 AC», men 4.4 har ingen slik AC. Foreslå rettelsen.

(b) Rekkefølgen for modellkallene. AC-en krever at hvert selskap i 62.100 har en lagret forklaring etter en kjøring i steg 2. Figurtesten (4.2) og frasetesten (4.3) finnes ikke ennå. Legg frem alternativene, med det du anbefaler:
- (i) 4.1 kjører modellen og lagrer forklaringene nå;
- (ii) 4.1 bygger kjøringen med testmodus og lagrede svar og kjører bare --plan. Den ekte kjøringen kommer etter 4.3, når begge vernene finnes. AC-en endres da i epics.md og Spec Change Log.
Ingen forklaring som ikke er kontrollert av en test, skal havne i seeden.

(c) Input til modellen:
- Hvilke felt payloaden får fra standardanalysen: kronegapene, styrkene, rekkefølgen og retningsordene. Alt velges av motoren, ikke modellen.
- Hvordan slot-referansene ser ut, og hvordan de lagres.
- Vis payloaden for demo A (922425620) og for ett selskap i 62.100 utenfor tillatelseslista, valgt etter en fast regel. Det siste skal bare ha API-tall.
- Bekreft at payloaden ikke har fingeravtrykk, klassifiseringstype eller noe fra trinn 4 og 5, som er av i v1.
- Fasitsettet: bare totaler. Ingen klassifisering, fingeravtrykk eller forklaringstekst per orgnr for de 845 i analysis/labelled-set/document-run.json skal stå i terminalen, specen, PR-en eller AI-loggen.

(d) Modell og kostnad:
- Hvilken modell, med begrunnelse. Klassifiseringen bruker claude-haiku-5-5 (AGENTS.md).
- Batch API eller ikke.
- Hvor mange selskaper (tell i databasen og si hvor tallet er lest).
- Anslått input og output per kall, og et kostnadsoverslag med tak, som --max-usd i pnpm classify.
- Prisene leses fra dokumentasjonen, ikke fra hukommelsen.
- Ingen modellkall før jeg har godkjent overslaget.

(e) Tabellen og seeden:
- migrasjonen, med ON DELETE CASCADE og grants;
- SEED_TABLES eller LOADER_TABLES;
- digesten (AD-13) og dataset-taggen (AD-9);
- hvor modell-id-en låses;
- testen for sletting fra Story 2.4;
- hvordan seeden eksporteres på nytt i samme PR, fordi PR-en legger til en migrasjon.
Bekreft at nøkkelen bare leses av scripts/classify/model-client.ts eller en tilsvarende enkeltmodul, og at testen for nøkkelgrensen dekker den.

(f) Forespørselsstien: ingen generering ved forespørsel, nøkkelen leses bare i steg 2 (AD-19), og testen for ingen nettverk holder. Si hvilken test som feiler hvis det brytes.

(g) Hva kan gå galt med input og output til modellen. Det skal i docs/ai-log.md.

Regler:
- Ingen modellkall uten mitt ja. API-nøkkelen står bare i .env og skal aldri skrives ut, committes eller logges.
- Ingen dump slettes.
- Hver rad i I/O-matrisen navngir testen som feiler når vernet fjernes, og rapporten viser hvert vern fjernet og testen som feilet.
- Rapporten lister hver endring specen ikke ba om, med utskriften som viser at den trengtes (handlingspunkt 6).
- Mål veksten i payloaden per fane, med gzip, mot main (handlingspunkt 9).
- Ingen forventet verdi velges ut fra data med en betingelse.
- Full verifisering i rekkefølgen under «Testing» i AGENTS.md.
- Commit i logiske steg. Ikke push før jeg sier fra.
```
*Changed:* issue #88, the branch `story/4.1-explanations-batch` and the draft spec, then checkpoint 1 with no code, data or model call: the deferred entries (line 205 taken in), retro actions 6 and 8–11 with corrections to actions 9 and 11, the run order with option (ii+) recommended, the payload of demo A and of a company outside the allow-list, the model and the cost estimate (8 356 companies, Haiku 5.5 on the Batch API), the table and the seed, the request path and the risks, and six questions.

**2026-11-27 08:19**: the answers to Story 4.1's checkpoint.
```
Fra meg:

Svar på sjekkpunktet for Story 4.1. Det review-sesjonen har sjekket står i parentes.

Oppføringer i deferred-work.md:
- Linje 205 tas inn, som du foreslår.
- Oppføringen rett under (prøveklassifiseringer leses i request-stien uten `not cl.sample`) gjelder også register.explanation, som får en sample-kolonne. Skriv i specen at Story 4.4 bare leser `not sample`, og legg en utsatt oppføring som nevner 4.4.

1. Rekkefølge: ii+.
   - 20 prøveselskaper, trukket utenfor analysis/labelled-set/document-run.json, kjørt med --max-usd 0.05. Overslaget ditt er $0.014 (prisene er de samme som PRICE_PER_MTOK i scripts/classify/plan.ts:10).
   - Kjør --plan først og vis meg taket. Ingen kall før jeg sier ja.
   - Etterpå:
     - vis tokentallene, og hvor mange tekster som holdt slot-formatet og hvor mange som ble nektet, med grunn;
     - vis tre tekster med slottene fylt inn, slik at jeg kan vurdere norsken.
   - WHERE false i eksporten må fjernes i 4.3. Legg en utsatt oppføring som nevner 4.3, og si hvilken test som da må endres.
   - Rett AC-en og AD-7 sin dekning i epics.md, og skriv endringen i Spec Change Log med dato og at jeg bestemte det.

2. Modell: claude-haiku-5-5. Vi vurderer på nytt etter prøvekjøringen.

3. Handlingspunkt 8 tas i en egen PR før 4.1-koden, ikke i denne. Det gjelder omtrent 100 omskrivninger i 26 testfiler, og de skal vurderes for seg.
   - Lag et eget issue og en egen branch fra origin/main, som #71 og PR #85.
   - Før du skriver om, list kategoriene av betingede expect og hva hver blir skrevet om til.
   - Eventuelle eslint-disable må ha en grunn. List dem.
   - Rapporten viser for et utvalg av de omskrevne testene at de fortsatt feiler når vernet fjernes.
   - I 4.1-specen flyttes punktet med begrunnelse. Det tar også specen nærmere lengdegrensen.
   - Fullfør spec-arbeidet for 4.1 nå, men bygg PR-en for punkt 8 først, og stopp der for review.

4. Fasitsettets selskaper forklares og eksporteres i den ekte kjøringen, så lenge payload-testen viser at ingen fingeravtrykk eller klassifisering kommer med. Ingen forklaringstekst for de 845 skrives ut per orgnr noe sted, bare totaler.

5. Tom peer-gruppe telles per EmptyReason i run.step2 og er ingen feil. Rett AC-ens «every company gets an explanation or a run-record failure» i Spec Change Log, slik at også tellingen per tom-grunn oppfyller den.

6. Ordene «over/under/lik medianen» og «det største / nest største / tredje største kapitalgapet» er godkjent, med forbehold om tellingene fra --plan. For mangler.dokument gjenbrukes copyen siden har for dokumenttall som ikke er i datasettet, så kortet og siden sier det samme. Vis meg id-en i nb.json.

Varekostnad som styrke: forklaringen følger samme regel som Største styrke på siden (atOrBeyondBest og NEVER_STRENGTH i src/analysis/oversikt-cards.ts:109). NEVER_STRENGTH endres ikke i 4.1. Legg spørsmålet om en varekostnad på 0 % hos et konsulentselskap er en styrke inn som et åpent spørsmål til meg, med hvor mange av de 8 356 selskapene det gjelder, som en total.

Specen kan holdes samlet når punkt 8 er flyttet ut.

Ikke push før jeg sier fra.
```
*Changed:* the spec's decisions, committed on the 4.1 branch as `f96a1cb` (not merged yet); retro action 8 moved into issue #89 and the branch `story/89-test-assertions`: the inventory before the rewrite (`5f9f798`), the Vitest rewrites (`3708974`); an e2e run stopped by Claude Code on low memory after 43 passed tests.

**09:55**: the e2e run after the memory stop.
```
Fra meg:

Ja, kjør resten av e2e, men commit først det som ligger på disk. Review-sesjonen har sjekket at ingen node- eller chromium-prosess henger igjen, at port 3000 og 3001 er ledige og at 4,0 GB av 15,7 GB er fri.

1. Commit i logiske steg, før neste kjøring:
   - e2e-omskrivingene med e2e/history.ts og tidsgrensen for toPass i playwright.config.ts;
   - deretter lint-reglene i eslint.config.mjs med testene i test/lint.test.ts.
   Hver commit skal være ren for lint og typesjekk. Kjør pnpm lint og pnpm typecheck på hver av dem.

2. Oppdater inventaret fra 5f9f798 i en egen commit. Det har 188 steder, men de endelige tallene på origin/main er 215 steder i 34 filer (72 betingede expect og 143 øyeblikksavlesninger). Si hvilke to utvidelser av regelen som ga de nye, og hvor mange hver av dem fant.

3. E2e: én worker, ingenting annet kjører samtidig.
   - Ta chromium i biter på 4–5 spec-filer, med filene oppgitt på kommandolinjen. Til sammen skal bitene dekke alle chromium-specene. analysis-states og demo-payload kjøres på nytt, fordi koden er committet siden.
   - Så --project=db-down, og til slutt --project=synthetic --no-deps.
   - Før hver bit: sjekk at ingen server fra forrige bit står igjen.
   - Stoppes en bit av minnet: si fra hvilken, og ikke start på nytt uten å spørre meg.

4. Rapporten skal vise:
   - Testene som ikke testet det de lovet: for hver av de tre, vernet du fjernet og utskriften fra testen som feilet.
   - For test/db/peers.test.ts: hvilket subjekt testen bruker nå, og at det er valgt med en fast regel, ikke med en betingelse på data.
   - Utvalget av omskrevne tester der vernet ble fjernet og testen feilet.
   - De seks eslint-disable-kommentarene, med fil, linje og grunn.

5. Full verifisering i rekkefølgen under «Testing» i AGENTS.md. Stopp deretter for review.

Ikke push før jeg sier fra.
```
*Changed:* the e2e rewrites with `e2e/history.ts` (`37d1188`), the lint rules with their tests (`dc60ef7`), the inventory at the final 215 sites in 34 files (`bf79ea9`), the session file (`1c06afe`); the three tests that had not tested what they promised, each shown passing before and failing after against the same removed guard; six rewritten tests shown failing with their guard removed; the full verification order on `bf79ea9`, chromium in three runs (209), db-down 7, synthetic 31.

**10:47**: before the push.
```
Fra meg:

Review-sesjonen har sjekket branchen: commitene 5f9f798…1c06afe, at ingenting ligger ukommittert, de seks eslint-disable-kommentarene med linjene og grunnene du oppga, og port 3100/3101 i playwright.config.ts. Du hadde rett om portene. Det var feil i min forrige prompt.

Én ting mangler før push. git diff --stat origin/main..HEAD viser at PR-en ikke endrer AGENTS.md eller noe planleggingsdokument, bare sesjonsfilen.

1. Lag én dokumentasjonscommit:
   - AGENTS.md, «Testing»:
     - e2e leser en verdi bare med en assertion som prøver på nytt (toHaveText, expect.poll, toPass), aldri med en øyeblikksavlesning;
     - ingen expect inne i en betingelse, verken i Vitest eller Playwright;
     - et unntak krever en eslint-disable med grunn, og bare for en grunnlinje lest før handlingen eller en gren på den håndskrevne fasiten.
     Nevn testen i test/lint.test.ts som håndhever regelen.
   - AGENTS.md: setningen som lister hva ESLint forbyr, får de nye reglene, med `no-restricted-syntax` i e2e/ og test/.
   - epic-3-retro-2026-11-22.md:186: marker punkt 8 som løst i #89, med commitene for omskrivingene og lint-reglene.
   - Sjekk om noe i PRD-en, den tekniske notaten eller epics.md beskriver teststrategien på en måte som nå er feil. Hvis ikke, skriv «Planning documents: AGENTS.md and the Epic 3 retro; PRD, technical note and epics.md not affected» i PR-teksten.

2. Push, og åpne PR-en med Closes #89. PR-teksten skal ha:
   - commitene;
   - de to utvidelsene av regelen med tallene (116 + 10 + 17 = 143, og 72 betingede expect, til sammen 215 i 34 filer);
   - de tre testene som ikke testet det de lovet, med den gamle og den nye versjonen mot samme fjernede vern;
   - utvalget på seks med vernet fjernet;
   - de seks eslint-disable-kommentarene;
   - de tre advarslene på 3708974 og hvorfor de ble der;
   - verifiseringen med tall;
   - lenken til sesjonsfilen.

3. Kjør sesjonslogg på branchen, slik at loggen blir med i PR-en.

Story 4.1 venter til denne er merget. Rebase da story/4.1-explanations-batch på main, før du går videre med specen.
```
*Changed:* AGENTS.md "Testing" and its list of ESLint bans, and retro action 8 marked done (`80b0523`); the session log (`9b32c75`); the branch pushed and PR #90 opened; the session file linking the PR (`26e82f2`).

**11:35**: the review session's review of PR #90.
```
Fra meg:

Review-sesjonen har postet et review på PR #90: https://github.com/IBE160-2026/G97-meinich/pull/90#pullrequestreview-6087515087. Les det med gh api repos/IBE160-2026/G97-meinich/pulls/90/reviews og /comments, og sjekk funnene selv før du retter.

Rett dette i egne commits, og vis for hvert punkt at testen feiler når rettelsen fjernes:
1. eslint.config.mjs:124:
   - Lint skal fange en uavventet avlesning lagret i en variabel, .then rett på en avlesning, og avlesninger i en liste til Promise.all utenfor toPass.
   - Legg til tre tilfeller i test/lint.test.ts «rejects a snapshot read in e2e».
   - Sjekk at de tre Promise.all-ene i e2e/oversikt.spec.ts (310, 328, 345), som står inne i toPass, fortsatt er lov.
2. AGENTS.md:104 og eslint.config.mjs:129: en løkke eller it.each med expect får en assertion på lengden først. Endre «filter first and assert the filtered list» til at lengden sjekkes før hvert element. Lint kan ikke se om lista er tom, så dette er en regel i AGENTS.md, ikke i lint. Si om noen løkke i test/ eller e2e/ i dag kan gå over en tom liste, med fil og linje.
3. test/db/peer-assembly-time.test.ts: legg en oppføring i deferred-work.md med Story 5.7 som eier. Den feilet én gang på CI med 1 084 ms uten kodeendring, og ble grønn da den ble kjørt på nytt.
4. Sesjonsfilen:
   - Skriv hva som kom fra review-sesjonen: anbefalingen om egen PR (jeg bestemte), utkastet til prompten som er sitert, kravet om å oppdatere inventaret, funnet som ga 80b0523, omkjøringen av CI-jobben, og dette reviewet.
   - Legg til review-rettelsene og eventuelle avviste funn, med hvem som fant dem.
   - Legg til en Review Triage-seksjon.

Etterpå: pnpm lint, pnpm typecheck og pnpm test --maxWorkers=2. E2e trengs bare hvis en fil i e2e/ endres; i så fall bare de berørte specene, med én worker. Push, og vis CI-status. Ikke merge.
```
*Changed:* lint catches a read kept unawaited and awaited later, `.then` on a read and reads for `Promise.all` (`d30a7b0`); the rule that a loop with an `expect` asserts its list's length first (`e097ae6`); the deferred entry for `peer-assembly-time` owned by Story 5.7 (`32a01dd`); the session file crediting the review session, with the review fixes and the triage log (`f65d9ca`). A subagent of the BMAD session found 27 loops that could run over an empty list, and the session asked whether to fix them here.

**11:57**: fix the 27 loops in this PR.
```
Fra meg:

Rett de 27 løkkene i denne PR-en. AGENTS.md sier nå (e097ae6) at en løkke med expect sjekker lengden på lista først. Står de 27 urettet, bryter koden en regel som PR-en selv har skrevet inn.

1. For hver av de 27:
   - Bruk det eksakte antallet (toHaveLength(n)) der det er kjent fra en fast fixture, seeden eller den håndskrevne fasiten.
   - Bruk .not.toHaveLength(0) bare der antallet varierer, og skriv grunnen.
   - Der en grense sjekkes (search.spec.ts:304 og test/db/search.test.ts:65, rows.length < 8), skal en tom liste feile: sjekk både en nedre og en øvre grense, eller det eksakte antallet for søket.
   - run-grants.test.ts:77/88/99/109: lista skal ikke være ikke-tom bare fordi en søskentest kjørte. Gjør hver test uavhengig av rekkefølgen.
2. test/engine/reference-cases.test.ts:660, med tilfellet på 326 der notRead: []: si om tilfellet skal ha en ikke-tom notRead eller om sjekken skal deles i to, én for tilfellene med leste linjer og én som sier at lista er tom der det er meningen. Velg det som ikke endrer fasiten. Hvis fasiten må endres, stopp og spør meg.
3. Én eller to commits for omskrivingene. Vis for et utvalg på minst fem, og alltid :660, at testen feiler når lista tømmes.
4. Oppdater sesjonsfilen: lista over de 27 med hva hver ble, og Review Triage.
5. pnpm lint, pnpm typecheck, pnpm test --maxWorkers=2, så pnpm test:db (run-grants og search ligger der). E2e bare for e2e/search.spec.ts, med én worker.

Push, og vis CI-status. Ikke merge.
```
*Changed:* every loop asserts its list's length, exactly where the count is fixed, the literal search tests expect `[]`, `run-grants` reads its relations in each test, and the two reference cases with no unread line have a test of their own, the expected table unchanged (`a9aa5db`); the session file lists the 27 (`13b5a29`).

**12:41**: the review session's finding on `a9aa5db`.
```
Fra meg:

Review-sesjonen har lest a9aa5db og fant ett punkt i test/engine/reference-cases.test.ts:647: `expect(stated.length > 0).toBe(actual.source === 'document')` henter fasiten fra motorens egen output. Rapporterer motoren `api` for et dokumenttall og leser da ingen linjer, består testen likevel. Den riktige kilden er kjent fra kallet: linje 660 gjelder alltid dokumenttall, og linje 672 gjelder alltid API-tall.

1. Gi checkDocument en parameter `source: 'document' | 'api'`, sendt fra hvert kall.
   - Sjekk `expect(actual.source).toBe(source)`.
   - Endre sjekken på linje 647 til `.toBe(source === 'document')`.
   - Det endrer ingen fasit.
2. Vis at testen feiler når motoren melder feil kilde for ett dokumenttall, for eksempel ved å la computeDocumentKeyFigures sette source 'api' for én nøkkel. Vis også at den gamle versjonen besto i samme tilfelle.
3. Egen commit. Legg funnet til i Review Triage i sesjonsfilen, kreditert review-sesjonen.
4. pnpm lint, pnpm typecheck, pnpm test --maxWorkers=2. Push, og vis CI-status. Ikke merge.
```
*Changed:* `checkDocument` takes the figure's source from each call and asserts `actual.source` against it, shown failing with the engine giving one document figure the source `api` (`b479ba8`); the triage row (`476e398`).

### Prompts to the review session

- `gi prompt for Epic 4` (2026-11-26 19:18): the review session read Epic 4's stories in `epics.md`, the Epic 3 retro's open actions and `deferred-work.md`, found that action 11 names the wrong story and FR and that action 9 points at an AC Story 4.4 does not have, recommended building Story 4.1's run in test mode before the figure and phrase tests exist, and drafted the 19:33 prompt.
- The BMAD session's checkpoint 1 for Story 4.1 (2026-11-27 08:15): the review session counted the 8 356 AS in 62.100 with a filing, checked that the prices match `PRICE_PER_MTOK` in `scripts/classify/plan.ts`, that the entry at `deferred-work.md:205` exists, and that `NEVER_STRENGTH` decides the Oversikt's strongest figure, found the deferred entry on sample classifications that Story 4.4 must also heed, recommended a PR of its own for action 8, and drafted the 08:19 prompt.
- The BMAD session's report on the e2e memory stop (2026-11-27 09:53): the review session checked that no Node or Chromium process was left and that 4.0 GB of 15.7 GB were free, and drafted the 09:55 prompt.
- The BMAD session's report that the PR was ready for review (2026-11-27 10:39): the review session checked the six commits, the six `eslint-disable` comments and the ports, found that the PR changed neither AGENTS.md nor the retro, and drafted the 10:47 prompt.
- The BMAD session's report on PR #90 (2026-11-27 11:12): the review session found CI red in `test/db/peer-assembly-time.test.ts` at 1 084 ms, with the PR changing neither that test nor `src/`, and that the BMAD session's log is numbered 950 like one of the review session's own local logs.
- `kjør den for meg` (2026-11-27 11:14): the review session reran the failed job, and it passed.
- `ja du sier i fra?` (2026-11-27 11:23): the review session said it would, and did when the job ended.
- `lag review-utkast` (2026-11-27 11:28): the review session read the diff, probed the lint rule with `eslint --stdin` and found four forms it let through, and drafted the review with six line comments.
- `post review` (2026-11-27 11:34): the review session posted it on `26e82f2`.
- The BMAD session's report on the review fixes (2026-11-27 11:54): the review session read the four commits and recommended fixing the 27 loops in this PR, since AGENTS.md now required it, and drafted the 11:57 prompt.
- The BMAD session's verification after the 27 loops (2026-11-27 12:27): the review session read `a9aa5db`, found that one new assertion took its expected value from the engine's output, and drafted the 12:41 prompt.
- The BMAD session's report that CI was green on `476e398` (2026-11-27 13:03): the review session read `b479ba8`, checked that the session file credits the review session, and said the PR could be merged.
- `merget - fikser du treet og resten` (2026-11-27 13:04): the review session reset `main`, deleted the branch, added the Merge section to the session file (`12281f3`), and wrote this section.

### Result

Every test asserts unconditionally: no `expect` inside a condition in Vitest or Playwright, e2e reads a page value only through a retried assertion, and a loop with an `expect` asserts its list's length first. Lint enforces the first two (`test/lint.test.ts` "test assertions (Epic 3 retro action 8)"), and AGENTS.md "Testing" states all three. 215 sites in 34 files and 27 loops were rewritten. Three tests that had passed without testing were fixed, and so was a fourth assertion found in review. PR #90 was merged on 2026-11-27 as `afe9a8e` and closed #89. Story 4.1's spec waits on its branch for a rebase.

### Checks before merging

- CI green on `476e398`. The first run on `26e82f2` failed in `peer-assembly-time` and passed when the job was rerun.
- The review session's review with six line comments: https://github.com/IBE160-2026/G97-meinich/pull/90#pullrequestreview-6087515087, and its finding on `a9aa5db`, sent in the 12:41 prompt.

## Story 4.1: explanations generated in batch (#88, PR #91)

Every `Fra meg:` prompt below was drafted by the review session and pasted by the human, who made the decisions in it. The BMAD session started a new transcript with `/clear` before the first prompt. Its earlier prompts for Story 4.1 (the opening at 2026-11-26 19:33 and the checkpoint answers at 2026-11-27 08:19) are in the previous section.

### Prompts to the BMAD session

**2026-11-27 13:17**: rebase the 4.1 branch on PR #90.
```
Fra meg:

PR #90 er merget som afe9a8e (gh pr view 90), og #89 er lukket. Retroens handlingspunkt 8 er dermed ferdig på main.

1. Rebase story/4.1-explanations-batch på origin/main. Branchen har én commit, f96a1cb, med specen og kjørerekkefølgen i epics.md.
   - Løs eventuelle konflikter i epics.md og retroen uten å miste noe fra main.
   - Specen skal vise til #89/PR #90 for punkt 8, ikke beskrive det som arbeid i 4.1.
2. Sjekk specen mot det som nå står på main:
   - AGENTS.md «Testing» har reglene for assertions (ingen expect i en betingelse, e2e leser bare med en assertion som prøver på nytt, en løkke sjekker lengden først). Alle nye tester i 4.1 skal følge dem, og pnpm lint håndhever de to første.
   - deferred-work.md har oppføringen for peer-assembly-time (Story 5.7). Den gjelder ikke 4.1.
3. Vis meg specen til godkjenning, før du endrer kode:
   - I/O-matrisen, med testen som feiler for hver rad.
   - Spec Change Log med beslutningene fra 2026-11-27.
   - Planen for prøvekjøringen: --plan-utskriften (ingen nøkkel, ingen kall), taket og --max-usd 0.05.
   - De utsatte oppføringene som nevner 4.3 og 4.4.
   - Det åpne spørsmålet om varekostnad som styrke, med totalen.
   Ingen modellkall før jeg sier ja til taket.

Ikke push før jeg sier fra.
```
*Changed:* the branch rebased on `origin/main` and the spec brought up to date with it (`323c249`, `b609ce0`), waiting for approval with no code, no model call and no push.

**14:00**: the spec approved, with matrix rows and an owner.
```
Fra meg:

Specen godkjennes når disse to punktene er rettet. Review-sesjonen har lest specen på b609ce0.

1. I/O-matrisen mangler rader for vern som specen selv beskriver. Legg dem til, hver med testen som feiler:
   - Digest (AD-13), spec linje 48: en endret peer, et endret tall i en slot eller en endret ordlyd for en slot gir en ny digest, og den samme analysen gir den samme digesten.
   - Lagrede kolonner: model_id er claude-haiku-5-5, prompt_hash er hashen av prompten som ble sendt, og dataset er lest fra register.dataset.
   - Kjørepost: hver kjøring av pnpm explain, også --plan og prøvekjøringen, skriver én post i run.step2 med modusen explain og tellingene. Det gjelder også når kjøringen ender med exit 1.
   - Samme valg som siden: for demo A, demo B og selskapet med bare API-tall er den første styrken i payloaden den samme som strengthCard sin (src/analysis/oversikt-cards.ts), og rekkefølgen på kapitalgapene er den samme som largestCapitalGap sin. Fasiten hentes fra de to funksjonene, ikke fra payload-modulen.
   - Nøkkelen: en ekte kjøring uten ANTHROPIC_API_KEY nektes med exit 1 og sender ingenting. Nøkkelen skrives ikke ut, verken i loggen eller i run.step2.
   - Punkt 10: --plan skriver ut tellingen per formulering for retning og rang.
2. Oppføringen om WHERE false får én eier, Story 4.3, fordi det er der ekte forklaringer lagres. Rett deferred-work.md og Spec Change Log punkt 7.

Varekostnad som styrke stopper ikke 4.1. Legg spørsmålet inn som en utsatt oppføring for Story 4.4, med totalene du har (62 av 8 356, hvorav 45 med nøyaktig 0 %, telt 2026-11-27 som reader).

Når dette er gjort: sett specen til ready-for-dev og begynn på koden. Commit i logiske steg. Stopp før modellkallet og vis meg --plan-utskriften for --sample 20 og prisen lest på nytt fra prissiden. Ingen kall før jeg sier ja. Ikke push før jeg sier fra.
```
*Changed:* the matrix rows for the digest, the stored columns, the run record, the same choice as the page, the refusal without a key and the wording counts (`0dde614`); the build up to the stop before the model call: the model client generic over request params (`5993045`), the payload, slot table and digest (`d06c90a`), `register.explanation` and the seed re-export (`4224031`), `pnpm explain` with test mode and `--plan` (`f0fc9a0`), the docs (`7ac5672`) and an AC corrected to the matrix's run record (`1361539`); then `--plan --sample 20` with a ceiling of $0.0065.

**16:42**: yes to the first sample run, with the price date.
```
Fra meg: Ja til taket på $0,0065 (--plan --sample 20, kjørepost id 165 og 178 i run.step2, lest i den lokale databasen). Gjør dette i rekkefølge:

Prisdatoen. Sett PRICE_DATE i scripts/classify/plan.ts til 2026-11-27 i en egen commit, siden prisen ble lest på nytt i dag og ikke er endret. Kjør --plan --sample 20 på nytt og sjekk at bare datoen er endret.
Kjøringen. Kjør pnpm explain --sample 20 --max-usd 0.05.
Rapporten. Den skal ha med:
Utfall: antall forklart og feilet, med feilgrunn (stop_max_tokens, unknown_slot, digit_outside_slot osv.).
Tokens og kostnad: faktiske tokens inn og ut mot anslaget, og faktisk kostnad.
Kjøreposten: id-en i run.step2.
Eksempeltekstene: de som kjøringen skriver ut, ferdig utfylt. Ta med teksten for det ene selskapet som har kapitalgap, også hvis den ikke er blant eksemplene. Sjekk hver tekst mot reglene:
ingen anbefaling;
resultatgap og kapitalgap er aldri lagt sammen eller rangert mot hverandre;
rangord bare ved sitt eget kapitalgap;
ingenting om andre år eller trender.
Hva prøvekjøringen ikke dekker: si i rapporten, i sesjonsfilen og i PR-en at kapitalgap-teksten bare er prøvd på én tekst, og legg det som et punkt for 4.3.
Ingen orgnr. Ikke i rapporten, sesjonsfilen eller PR-en.
PR-teksten. Nevn at endringen i ingest/tests/test_run_record.py flytter reader_commit, så pnpm analysis:seed-documents melder referansedokumentene som lest av en eldre versjon til neste --reread.

Ikke push før jeg sier fra.
```
*Changed:* `PRICE_DATE` set to 2026-11-27 (`6cbdcc9`); sample run 181: 13 of 20 explained, 7 refused for `digit_outside_slot`, $0.0019; three wording errors in every stored text (`beste` as one company, the gap to the median, «medianen medianen») (`9df12c3`).

**16:52**: read the refused texts, fix the wording in 4.1, sample again.
```
Fra meg: Svar på de to spørsmålene i rapporten din fra prøvekjøringen (run.step2 id 181):

Les resultatene fra batchen på nytt. Det gjelder batchen fra kjøring 181. Les nøkkelen fra .env, og skriv den aldri ut. Det skal ikke gjøres noe modellkall.
Skriv de sju avviste tekstene ordrett i sesjonsfilen, uten orgnr. Marker hvert siffer utenfor en slot.
Skill ut svaret til selskapet med kapitalgap, og vurder det mot de fire reglene.
Rett ordlyden i 4.1, før PR-en.
Payloaden skal si hva hvert felt betyr, i en forklaring som står én gang og ikke per slot. Forklaringen skal ikke ha sifre.
beste er grensen for beste fjerdedel i gruppen, ikke ett selskap.
gap er kroner per år ved full tilnærming til beste fjerdedel, ikke til medianen.
Teksten i retning har allerede ordet «medianen», så det skal ikke gjentas etter sloten.
For en kostnadsandel er lavere bedre, så beste fjerdedel kan ligge under selskapets egen verdi.
Rett også prompten mot sifrene du fant i punkt 1.
Legg til en test som viser at forklaringen er med i payloaden. Payload-testen skal fortsatt finne verken orgnr, navn eller registertekst.
Ny prøvekjøring med de samme 20. Rekkefølgen i sampleOrder er fast, så resultatene kan sammenlignes med kjøring 181.
Si hvordan kjøringen sender alle 20 på nytt når prompt-hashen er endret.
Kjør --plan først. Er taket ≤ $0,01, har du ja til pnpm explain --sample 20 --max-usd 0.05 uten ny stopp. Er det høyere, stopp.
La en prøvekjøring skrive ut hver avviste tekst sammen med grunnen, slik den skriver ut eksemplene. Teksten skal aldri lagres, og orgnr skal aldri vises. Da forklarer neste prøvekjøring seg selv.
Rapporten. Den skal ha med:
kjøring 181 og den nye kjøringen side om side: forklart, feilet med grunn, tokens og kostnad;
om hver av de tre feilene i ordlyden er borte i de lagrede tekstene;
om teksten med kapitalgap nå er lagret og holder reglene. Hvis ja, rett den utsatte oppføringen for 4.3 til å si det. Hvis nei, vis den avviste teksten.
Utsatt oppføring. antall-sloten og company-header.tsx:53 bruker String(...) uten tusenskille («1036»), utenom format.ts. Sett 4.4 som eier, med en begrunnelse, eller en annen story du kan begrunne bedre.

Ikke push før jeg sier fra.
```
*Changed:* the seven refused texts read from batch 181 with no model call (the year and the count written as digits); the payload's field legend (`0f0a279`), the prompt's rules and the printed refused texts (`2cb42f3`, `7535588`); sample run 185: 20 of 20, $0.0027, the three errors gone (`7f47723`); a test counting only its own rows (`06a7739`).

**17:45**: the legend in bokmål, repeated words as a rule, the count as the page's phrase.
```
Fra meg: Svar på rapporten fra kjøring 185 (run.step2 id 185, 20 forklart; tellingene er lest fra register.explanation i den lokale databasen). Rett dette i 4.1:

1. Forklaringen av feltene på bokmål. slot_fields skal bruke sidens egne ord:
   - «beste fjerdedel», aldri «kvartil»;
   - «median»;
   - «bedre enn», slik keyFigures.placement skriver det.
   16 av 20 lagrede maler skriver nå «kvartil», og ingen skriver «fjerdedel». Prompten skal si at teksten skrives på bokmål selv om JSON-nøklene er på engelsk.

2. Dobbeltord som avvisningsgrunn i parseTemplate. Avvis en mal der ordene rett før en slot gjentar starten på slotens tekst, eller ordene rett etter gjentar slutten. Det skal sammenlignes uten å skille store og små bokstaver.
   - Sjekk mot «bedre enn {{x.plassering}}» (12 av 20 maler nå) og «{{x.retning}} medianen».
   - Gi grunnen et eget navn i TemplateRefusal.
   - Legg til en matriserad med test som feiler når regelen fjernes.

3. antall med sidens frase. Teksten i sloten skal være analysis.peerCount eller analysis.peerCountOne, som i company-header.tsx:53, så modellen ikke bøyer substantivet selv. Tusenskillet blir fortsatt hos 4.2, slik din oppføring sier.

4. Ny kjøring med de samme 20. Kjør --plan først. Er taket ≤ $0,01, har du ja til pnpm explain --sample 20 --max-usd 0.05 uten ny stopp. Er det høyere, stopp.

5. Rapporten. Den skal ha med:
   - 181, 185 og den nye kjøringen side om side;
   - hvor mange maler som skriver «kvartil», «fjerdedel», «bedre enn bedre enn» og engelsk;
   - hvor mange som ble avvist for dobbeltord;
   - om teksten med kapitalgap fortsatt holder reglene.

6. Til 4.3 i triage-loggen. Disse skal ikke rettes her:
   - «Driftsmargenen»;
   - setningen uten verb;
   - at mangler.dokument blir omskrevet før sloten brukes.
   Det er arbeid for 4.3 sine frasetester.

Ikke push før jeg sier fra.
```
*Changed:* the legend in the page's words and `antall` as `analysis.peerCount` (`16a30ec`), `repeated_slot_words` in `parseTemplate` (`9f97ee5`); sample run 193: 9 of 20, 6 cut at `max_tokens` and 5 refused for repeated words (`6720b0d`).

**17:56**: `MAX_TOKENS` 2 000, the sentence boundary, a stop rule.
```
Fra meg: Svar på rapporten fra kjøring 193 (run.step2 id 193: 9 forklart, 11 feilet, stop_max_tokens 6 og repeated_slot_words 5; lest i den lokale databasen).

1. MAX_TOKENS til 2 000, og behold tenkingen. Kjøring 185 hadde tenking og forklarte 20 av 20, og feilene i 193 er svar som ble kuttet. Oppdater Spec Change Log med begrunnelsen.

2. Dobbeltord sammenlignes ikke over ., ! eller ?, i begge retninger. Testtilfeller:
   - «{{x.retning}}. Medianen …» godtas;
   - «… medianen. {{x.retning}}» godtas;
   - «bedre enn {{x.plassering}}» avvises fortsatt.
   Matriseraden skal fortsatt feile når regelen slås av.

3. Test peerCountOne med en håndlaget analyse med én sammenlignbar. Payload-modulen er ren, så det trengs ikke noe selskap i seeden.

4. Ny kjøring med de samme 20. Kjør --plan først. Er taket ≤ $0,015, har du ja til pnpm explain --sample 20 --max-usd 0.05 uten ny stopp. Er det høyere, stopp.

5. Når prøvingen stopper:
   - Er minst 18 av 20 forklart, og ingen lagret tekst har «kvartil», «bedre enn bedre enn», engelsk eller gap mot medianen, stopper prøvingen i 4.1. Det som gjenstår, går til 4.3.
   - Er resultatet dårligere, stopp og rapporter før du endrer noe mer.

6. Rapporten skal ha med:
   - 181, 185, 193 og den nye kjøringen side om side;
   - feil per grunn;
   - antall maler med «kvartil», «fjerdedel», «bedre enn bedre enn» og engelsk;
   - om teksten med kapitalgap fortsatt holder reglene.

7. Til triage-loggen, med utsatt oppføring:
   - Til 4.3:
     - frasen som lar plasseringen følge av gapet;
     - «Ingen av nøkkeltallene ligger under grensen …», som sier mer enn payloaden;
     - at mangler.dokument leses som at selskapet ikke har tall i det hele tatt;
     - modellens egen kommentar på engelsk i en tekst («Let me correct: …»).
   - Til 4.4: stor forbokstav når en setning begynner med en slot. Den løses der kortet fyller inn malen (lowerFirst finnes i format.ts), ikke i prompten.

Ikke push før jeg sier fra.
```
*Changed:* `MAX_TOKENS` 2 000 with thinking kept (`126a941`), repeated words compared within a sentence (`ba60bf7`), `peerCountOne` tested with a hand-made group (`0c5606a`); sample run 195: 9 of 20, 10 refused for «bedre enn» before the placement slot (`2082793`).

**18:33**: the placement slot as only the percent, with «bedre enn» required in code.
```
Fra meg: Alternativ 1, med en regel i koden i tillegg (run.step2 id 195: 9 forklart, repeated_slot_words 10, unknown_slot 1; lest i den lokale databasen).

1. Plasseringssloten blir bare prosenten («66 %»), laget med format.ts som før. Leseren ser fortsatt «bedre enn 66 %», ordrett som keyFigures.placement.
   - Ny avvisningsgrunn i parseTemplate: hver {{x.plassering}} må stå rett etter «bedre enn» i samme setning, uten å skille store og små bokstaver. Ellers avvises malen. Gi grunnen et eget navn i TemplateRefusal.
   - Testtilfeller:
     - «bedre enn {{x.plassering}}» godtas;
     - «blant de {{x.plassering}} beste» avvises;
     - «bedre enn. {{x.plassering}}» avvises.
   - Ny matriserad med test som feiler når regelen slås av.
   - Oppdater slot_fields og prompten så de sier at modellen skriver «bedre enn» foran plasseringen.
   - Skriv beslutningen og begrunnelsen i Spec Change Log: modellen skrev «bedre enn» i 12 av 20 tekster uten regelen og 10 av 20 med den, og det leseren ser, er uendret.

2. Kreditering i sesjonsfilen: testtilfellet du la til for punktum bakover, «… bedre enn. {{driftsmargin.plassering}} …», er din rettelse. Mitt tilfelle, «… medianen. {{x.retning}}», ville blitt godtatt uansett.

3. Siste kjøring i 4.1, på de samme 20. Kjør --plan først. Er taket ≤ $0,015, har du ja til pnpm explain --sample 20 --max-usd 0.05 uten ny stopp. Er det høyere, stopp. Etter denne kjøringen gjør du ingen flere prompt-endringer eller kjøringer i 4.1, uansett resultat. Det som gjenstår, går til 4.3 med utsatt oppføring.

4. Til triage-loggen for 4.3:
   - {{retning}} uten nøkkeltall foran (unknown_slot);
   - «høyere-er-bedre», en direkte oversettelse av better;
   - andelen avviste maler i den siste kjøringen. 4.3 trenger en plan for hvordan avviste rader sendes på nytt i hele kjøringen, siden decideWork bare regner forklarte rader som uendret.

5. Rapporten skal ha med:
   - alle fem kjøringene side om side;
   - feil per grunn;
   - ordtellingene som før;
   - om teksten med kapitalgap er lagret og holder reglene.
   Etter det går du videre til review-steget og sesjonsfilen.

Ikke push før jeg sier fra.
```
*Changed:* the placement slot's text the percent only (`223be1b`), `placement_without_bedre_enn` (`8bd3324`); sample run 199, 4.1's last by decision: 17 of 20, $0.0036, the five runs $0.0168 together (`bcc1eb2`); three review layers on the diff, R1–R26, the fixes in `9241e95`…`8a60830`, the triage (`b35824b`), the session file (`59912ba`).

**19:07**: R13 and R15 to 4.3, Story 5.5 commits the seed, e2e before push.
```
Fra meg: Svar på punkt 1–4 i rapporten etter kjøring 199 (run.step2 id 199: 17 forklart, placement_without_bedre_enn 3; summen av 181–199 er 170 030 / 32 797 tokens, $0,0168; lest i den lokale databasen).

1. R13: utsett til 4.3. Oppføringen skal si at 4.3 bestemmer nøkkelen og skriveregelen for register.explanation før hele kjøringen:
   - en feilet eller ventende rad overskriver aldri en forklart rad;
   - en prøverad overskriver aldri en rad fra en hel kjøring.
   Til da kjøres ingen prøvekjøring etter en hel kjøring.

2. R15: utsett til 4.3. Oppføringen skal si at tilstandene document_missing, refused, failed_reconciliation og not_reconciled får en merknad med sidens egne ord. Den skal også si at en tekst aldri kan si «ingen kapitalgap» når kapitaltallene mangler.

3. R25: Story 5.5 committer forklaringene i seeden. Se epics.md:2698 («writes the stored explanations into the committed demo seed»), mens 4.3 gjør hele kjøringen (epics.md:164).
   - Rett AGENTS.md fra «WHERE false until Story 4.3 guards the full run» til 5.5.
   - Rett oppføringen for 4.3 som løfter WHERE false.
   - Rett alt annet i specen eller dokumentene som sier 4.3 om dette.
   - PR-teksten skal ha linjen «Planning documents:» med det som ble endret.

4. docs/ai-log.md: rettelsen er grei fordi oppføringen aldri har vært på main. Nevn den i sesjonsfilen.

5. E2e før push. AGENTS.md sier at hele testsuiten kjøres før første push.
   - Sjekk at det ikke henger igjen Node- eller Chromium-prosesser, og si hvor mye minne som er ledig.
   - Kjør chromium i deler, slik dere gjorde i #89. Kjør deretter --project=db-down, og til slutt --project=synthetic --no-deps.
   - Rapporter antall beståtte tester per kjøring.

6. Sett specen til done og story-en til review i sprint-status.yaml i samme commit. Vis meg deretter commit-listen siden 8df1e63.

Ikke push før jeg sier fra.
```
*Changed:* Story 5.5 named as the story that commits explanations to the seed, in AGENTS.md, the deferred entry, comments and the spec (`3da5973`); e2e with one worker (chromium 66, 77 and 66, `db-down` 7, `synthetic` 31); the spec set to `done` (`272e3e3`).

**19:27**: the spec back to `in-review`, then push.
```
Fra meg: Én rettelse før push. Den er review-sesjonens feil, ikke din: punkt 6 i forrige prompt ba deg sette specen til done. AGENTS.md sier at specen står på in-review mens story-en står på review i sprint-status.yaml, og settes til done først ved merge. Det samme ble rettet i 5.4 (835a8d4 → 2d1aba7).

1. Sett specen tilbake til in-review i en egen commit. sprint-status.yaml har allerede 4.1 på review. Skriv i sesjonsfilen at feilen kom fra review-sesjonens prompt.

2. Commit-antallet: git rev-list --count 8df1e63..story/4.1-explanations-batch gir 47, ikke 50. Rett tallet der du har skrevet det.

3. PR-teksten:
   - Fjern den doble «Planning documents»: behold linjen «Planning documents:» og dropp overskriften rett over.
   - Legg til én linje under «Review»: utkastene til promptene og funnene underveis kom fra review-sesjonen, en egen Claude Code-økt. Det gjelder «kvartil» mot sidens «fjerdedel» i kjøring 185, rettingen av ordlyden i 4.1, at dobbeltord og «bedre enn» ble regler i parseTemplate, og R13, R15 og R25. Krediteringen står i sesjonsfilen.

4. Deretter: push branchen, opprett PR-en med Closes #88 fra pr-4-1.md, legg PR-lenken inn i sesjonsfilen i en egen commit, og push igjen. Rapporter PR-nummeret og commit-hashen CI kjører på.
```
*Changed:* the spec back to `in-review` (`d0e5463`), the review session's credit in the session file (`2935f35`), the session log (`895cdff`); the branch pushed and PR #91 opened; the session file linking the PR (`e589766`).

### Prompts to the review session

- The end of `merget - fikser du treet og resten` (2026-11-27 13:04, previous section): after the housekeeping, the review session drafted the 13:17 prompt.
- The BMAD session's checkpoint after the rebase (2026-11-27 13:58): the review session read the spec on `b609ce0`, found no matrix rows for the digest, the stored columns, the run record, the same choice as the page and the refusal without a key, recommended Story 4.3 as the owner of lifting `WHERE false` (corrected to Story 5.5 at 19:06), and drafted the 14:00 prompt.
- The BMAD session's interim report on the price (2026-11-27 14:06): the review session said no answer was needed.
- The BMAD session's stop before the model call (2026-11-27 16:37): the review session recomputed the ceiling from the Batch prices, read plan records 165 and 178 in `run.step2`, checked the restored document counts and the sample draw in `scripts/explain/plan.ts`, found the stale price date and that only one of the 20 had a capital gap, and drafted the 16:42 prompt.
- The BMAD session's report on run 181 (2026-11-27 16:50): the review session read the run record and the examples in the session file, found that `antall` is written with `String(...)`, as the page's header is, and drafted the 16:52 prompt.
- The BMAD session's report on run 185 (2026-11-27 17:38): the review session counted the stored templates, found «kvartil» in 16 of 20 and «fjerdedel» in none against the page's «beste fjerdedel», proposed repeated slot words as a refusal in `parseTemplate` and the count as the page's phrase, and drafted the prompt.
- `kan jeg få i format til å kopiere` (2026-11-27 17:44): the review session gave the prompt as one copyable block, pasted at 17:45.
- The BMAD session's report on run 193 (2026-11-27 17:55): the review session read the run record, recommended `MAX_TOKENS` 2 000 with thinking kept, a stop rule of 18 of 20, and upper-casing a sentence-initial slot in Story 4.4, and drafted the 17:56 prompt.
- The BMAD session's report on run 195 (2026-11-27 18:31): the review session recommended the placement slot as only the percent with «bedre enn» required in code, the next run as 4.1's last, and drafted the 18:33 prompt. Its own test case for a full stop before a slot would have passed anyway; the BMAD session's case was the one that crossed it.
- The BMAD session's report on run 199 and the review (2026-11-27 19:06): the review session summed the five runs in `run.step2`, found that `epics.md:2698` gives Story 5.5 the seed export while AGENTS.md said 4.3, and drafted the 19:07 prompt. Its point 6 asked for the spec to be set to `done`, which was wrong.
- The BMAD session's report before push (2026-11-27 19:25): the review session caught that error in its own prompt, counted 47 commits (not 50), read the PR draft, and drafted the 19:27 prompt.
- The BMAD session's report on PR #91 (2026-11-27 19:30): the review session checked the spec status, found that the CI run on `895cdff` was cancelled, not passed, and waited for the run on `e589766`, which passed.
- `lag review-utkast` (2026-11-27 19:46): the review session read the diff and the stored capital-gap text, and drafted the review with six line comments: the rank words, the count's noun, refused texts in a full run, batch provenance, and two acknowledgements.
- `post review` (2026-11-27 19:49): the review session posted it on `e589766`.
- `merget` (2026-11-27 19:50): the review session reset `main`, deleted the branch, set the spec and the story to `done`, put the review's P1–P4 in the spec's triage log and `deferred-work.md` for Story 4.3, added the Merge section to the session file (`c10f7a7`), and wrote this section.

### Result

`pnpm explain` builds each covered AS's default analysis through the request path's own reads, sends a closed slot table to `claude-haiku-5-5` on the Batch API, and stores only templates that `parseTemplate` accepts: no digit outside a slot, no unknown slot, «bedre enn» before every placement, no word repeating a slot's own. Five sample runs on the same 20 companies, each after Meinich's yes to its ceiling, cost $0.0168 and ended at 17 of 20 explained, below the threshold of 18; what remains goes to Story 4.3. No explanation reaches the seed until Story 5.5. PR #91 was merged on 2026-11-27 as `c145245` and closed #88.

### Checks before merging

- CI green on `e589766`. The run on `895cdff` was cancelled by the next push.
- The review session's review with six line comments, no change asked for before merge: https://github.com/IBE160-2026/G97-meinich/pull/91#pullrequestreview-6092786567

## Story 4.2: the figure test (#92, PR #93)

Every `Fra meg:` prompt below was drafted by the review session and pasted by the human, who made the decisions in it. The BMAD session started a new transcript with `/clear` before the first prompt.

### Prompts to the BMAD session

**2026-11-27 19:57**: the prompt that opened the story.
```
Fra meg:

/bmad-build Story 4.2: «The figure test (FR-53)» (epics.md, Story 4.2, linje 2381–2422). Lag branchen story/4.2-figure-test fra origin/main, og opprett issuet.

Stopp ved sjekkpunktet før du endrer kode eller data. Les tallene og påstandene nedenfor selv, og si fra hvis noe ikke stemmer. Jeg har dem fra filene som er nevnt.

(a) Utsatt arbeid og handlingspunkter:
- Søk i deferred-work.md etter alt som nevner 4.2, figure test eller FR-53. Review-sesjonen fant én oppføring med 4.2 som eier: linje 299, tallet i antall-sloten og i company-header.tsx:53, skrevet med String(...) uten tusenskille. For hver oppføring: tas den inn, eller blir den der den er, og hvorfor.
  Hvis du tar inn tusenskillet: si hvilke e2e-tester som leser antallet i overskriften, og hvordan de endres.
- Epic 3-retroen (epic-3-retro-2026-11-22.md), handlingspunkt 11: figurtesten leser de samme strengene som siden, også unntakene med to desimaler (formatPercentFine, formatTurnover). Det står som en AC i epics.md. Si hvordan specen oppfyller den, og hvilken test som feiler hvis det brytes.
- Handlingspunkt 6 og 10 gjelder hver story. Si hvordan specen dekker dem.

(b) Hva figurtesten sjekker, når teksten er en mal med slots. parseTemplate (scripts/explain/request.ts) nekter allerede sifre utenfor en slot. Legg frem alternativene for hvert ledd i AC-en, med det du anbefaler:
- Tall som mangler i motorens output: den utfylte teksten leses med parseren uavhengig av slotene. Hvert tall som finnes, skal være verdien til en slot i analysens slot-tabell, på samme plass i teksten.
- Riktig nøkkeltall: hvordan testen avgjør at et tall står ved det nøkkeltallet slot-id-en sier. For eksempel: navnet foran sloten i samme setning skal være slotens eget navn fra nb.json. Eller: dette er frasearbeid for 4.3.
- Riktig selskap og år: digesten og aar-sloten.
- Riktig retning: retningsslotene er motorens. Skal testen også nekte retningsord skrevet utenfor en slot («over», «under», «høyere», «lavere»)?
- «a text it cannot parse fails; nothing is skipped»: hva det betyr for en mal.
- Hvor koden ligger: en ren modul som både step 2 og lasteren kan importere, uten modell og uten database.

(c) Parseren:
- Formatene i AC-en: U+00A0 og U+202F, vanlig mellomrom, desimalkomma, U+2212 og bindestrek som minus, «kr» før eller etter, og «%».
- Hvilke av de rundt 28 eksporterte funksjonene i src/engine/format.ts som kan havne i en slot, og hvordan testen beviser at parseren leser hver av dem. Ett forslag er en test som går gjennom eksportene, slik at en ny funksjon som ikke er dekket, feiler.
- Tall skrevet med ord («tre», «fem prosent»): fanges de her eller i 4.3?

(d) Nye forsøk og kjøreposten:
- AC-en krever at en avvist tekst lages på nytt «after the configured attempts». I dag finnes ingen slik innstilling, og 4.1 sender én batch. Foreslå hvor innstillingen ligger, hvordan en ny batch sendes for de avviste, og hvordan det henger sammen med R13 og P3 i deferred-work.md, som tilhører 4.3.
- Ingen modellkall i denne storyen uten mitt ja til et tak. Kan alt testes med lagrede svar?

(e) Seed-lasteren (AD-13, AD-16):
- Figurtesten og digest-sjekken ved pnpm seed. Lasteren skriver bare forklaringer som består, og rapporterer resten med orgnr.
- Lasteren må regne ut standardanalysen for hvert selskap med en forklaring. Mål tiden for alle AS i 62.100, for eksempel med pnpm explain --plan --all, og si om det holder for pnpm seed. Seeden har ingen forklaringer før Story 5.5.
- Hvilken fixture-seed (test/fixtures/seed) testen bruker, og at seed:export fortsatt skriver WHERE false.

(f) «Never weakened»:
- Et committet sett med kjente dårlige tekster, der hver skal feile, på håndlagde analyser. Prøvetekstene fra 4.1 finnes bare ordrett i docs/ai-sessions/2026-11-27-story-4-1-explanations-batch.md, fordi seeden ble lastet på nytt.
- Hva hindrer at settet krymper eller at en sjekk svekkes senere? Ett forslag er en test som teller tilfellene i tittelen, som test/fingerprint-seed.test.ts.
- Ingen orgnr i fixturene.

(g) Hva kan gå galt: et tall parseren ikke ser, og en sjekk som kan svekkes senere (AGENTS.md Working style). Det skal i docs/ai-log.md.

Regler:
- Ingen modellkall uten mitt ja. API-nøkkelen står bare i .env og skal aldri skrives ut, committes eller logges.
- Ingen dump slettes.
- Hver rad i I/O-matrisen navngir testen som feiler når vernet fjernes, og rapporten viser hvert vern fjernet og testen som feilet.
- Rapporten lister hver endring specen ikke ba om, med utskriften som viser at den trengtes (handlingspunkt 6).
- Tester følger AGENTS.md «Testing»: ingen expect i en betingelse, og en løkke sjekker lengden på lista først.
- Full verifisering i rekkefølgen under «Testing» i AGENTS.md.
- Commit i logiske steg. Ikke push før jeg sier fra.
```
*Changed:* issue #92, the branch `story/4.2-figure-test` and the draft spec, then checkpoint 1 with no code: the deferred entry on counts written without a thousands separator taken in, `--plan --all` measured (run.step2 id 213: 10 371 subjects, 4 632 with a group), and ten questions with recommendations.

**2026-11-27 20:14**: the answers to the ten questions.
```
Fra meg: Svar på sjekkpunktet for 4.2. Review-sesjonen har sjekket branchen (8b58a64, uten upstream), issue #92, run.step2 id 213 (plan, 10 371 selskaper, 4 632 med gruppe, 205 s ifølge posten) og e2e/failed-subject.spec.ts:60 og e2e/peers.spec.ts:48.

1. A: alle antall på siden får tusenskille, i én egen commit. Tell før specen fryses hvor mange grupper som har minst 1 000 sammenlignbare (handlingspunkt 10), og si hvor tallet er lest.

2. A, med dette i samme PR:
   - FR-53 i PRD-en (prd.md) endres så «attached to the wrong figure» står hos FR-54/4.3, med en (change)-linje i .memlog.md.
   - AC 1 for 4.2 og 4.3 i epics.md endres.
   - 4.3-oppføringen får sjekken av navnet foran sloten, sammen med «Driftsmargenen».
   - Linjen «Planning documents:» i PR-en nevner dette.

3. A.

4. A, med tre endringer:
   - Bare hele ord treffer. Test at «beste fjerdedel», «totalkapitalrentabilitet» og «tredje største kapitalgapet» godtas, og at «tre», «to» og «fire» som egne ord avvises.
   - «prosent» og «prosentpoeng» tas ut av lista. De er ikke tall, og «driftsmarginen i prosent» skal godtas.
   - Lista ligger i én fil med en kommentar om hvorfor hvert tvetydig ord er utelatt.

5. A: alle seks tilfellene feiler, hvert med sin egen grunn.

6. A. Rett AGENTS.md i samme PR, fordi den sier at parseTemplate ligger i scripts/explain/request.ts.

7. MAX_ATTEMPTS = 3 er godkjent. Taket som sjekkes mot --max-usd, skal dekke alle forsøk. Det betyr verste tilfelle, MAX_ATTEMPTS × taket for én sending, eller en sjekk før hver ny batch mot det som er igjen av --max-usd. Velg ett, begrunn det, og lag en test som feiler uten.
   - --plan skal skrive ut taket for alle forsøk.
   - Ingen prøvekjøring i 4.2.

8. A, med en vakt: en test som feiler hvis noe under src/app eller src/components sender en klient til loadSubject eller loadCandidates. Rett også AGENTS.md der den sier at readerSql() er den eneste klienten i forespørselsstien.
   - Orgnr på stderr er greit, men aldri malens tekst, og aldri i en committet fil, specen, PR-en eller AI-loggen.

9. Oppføring i deferred-work.md med 5.5 som eier. Ta med målingen fra run.step2 id 213 og et tidskrav for pnpm seed, siden en sensor kjører README-en på 15–20 minutter. Nevn det også for 5.7, ferskt klonet repo.

10. A: håndlagde verdier, ingen ekte tall fra prøveselskapene og ingen orgnr.

Behold specen samlet. Skriv svarene inn som beslutninger, fyll ut matrisen, og legg specen frem for godkjenning før du skriver kode.
```
*Changed:* the decisions frozen in the spec, 956 of the 4 632 default groups counted at 1 000 peers or more (action 10), the ceiling over all attempts chosen as the worst case, and the spec put forward for approval.

**20:29**: approved, with three corrections.
```
Fra meg: Specen godkjennes etter tre rettelser. Review-sesjonen har lest specen på disk (20,7 kB, matrisen med 23 rader) og migrasjonen supabase/migrations/20261126120000_explanation.sql.

1. Lasteren sletter ikke. Migrasjonen gir loader bare SELECT, INSERT og TRUNCATE på register.explanation, ikke DELETE. Endre beslutning 8:
   - lasteren laster de andre tabellene først;
   - deretter sjekker den hver rad fra explanation.csv mot analysen i samme transaksjon;
   - den setter inn bare radene som består.
   Da trengs ingen migrasjon og ingen ny tilgang. Matriseraden for lasteren skal feile hvis en rad som ikke består, likevel settes inn.

2. En rad uten analyse. Hvis selskapet ikke finnes i datasettet, ikke har regnskap eller har tom gruppe, finnes ingen ExplanationAnalysis. Legg til en egen grunn, for eksempel no_analysis, først i rekkefølgen etter not_explained eller der du kan begrunne den. Lag en matriserad og et tilfelle i settet med dårlige tekster. Ingenting skal hoppes over.

3. Presisjonen i slot_value_mismatch kommer fra en håndskrevet tabell per felt og enhet (prosent med én desimal, kroner hele, dager hele, omløpshastighet med to desimaler og så videre), med avrunding half away from zero. Den skal ikke leses fra teksten og ikke regnes med format.ts. Lag et testtilfelle der verdien 0,134 med teksten «13 %» feiler. Tabellen testes mot format.ts sine utdata i format-coverage-testen, slik at de to ikke kan skli fra hverandre.

Skriv rettelsene inn i den frosne blokken (beslutning 8, rekkefølgen og matrisen), og sett specen til ready-for-dev. Da er det «Godkjenn og fortsett»: implementer i denne sesjonen, én oppgave om gangen i rekkefølgen i Tasks, med logiske commits. Stopp og rapporter når den fulle verifiseringen er ferdig. Ikke push.
```
*Changed:* the spec ready for development (`5341057`); `formatCount` and every count through it (`1eb2f15`), the template functions moved to `src/explanation/` (`24deedc`), the number reader, the number words and the precision table (`592c5e8`, `06940b5`, `7a2f124`), the figure test with its tests and the known-bad and known-good sets (`f4f3906`, `e7b581e`, `19ea29b`); the implementation subagent's `options.parseTemplate` hook, and the BMAD session's question about it.

**21:20**: `template_refused` last, the hook removed.
```
Fra meg: A. Flytt template_refused til sist i rekkefølgen, etter direction_outside_slot, og fjern kroken options.parseTemplate helt.

1. Fjern kroken i en egen commit, ikke ved å skrive om de tre commitene. Commit-meldingen skal si hvorfor: den lot hvem som helst som kaller figureTest, slå av siffersjekken. figureTest skal ikke ha noe argument som endrer hvilke sjekker som kjører.

2. Med template_refused sist møter sjekkene foran maler som parseTemplate ellers ville stoppet. Legg til en test som viser at figureTest gir en grunn og aldri kaster unntak for ødelagte maler: «{{», «}}», «{{a», «{{}}», «{{{a}}}», «{{a.gap}}}» og en tom streng. Hvert tilfelle skal ha en forventet grunn i en håndskrevet tabell.

3. Matriseradene «Variants», «Other digits» og «every reason has a known-bad case» skal nå oppfylles med den ekte parseTemplate. «٣» skal gi unreadable_number eller number_outside_slot, ikke template_refused. Vis at testene feiler når figurtestens egen tallsjekk fjernes.

4. Spec Change Log: «2026-11-27, Meinich: template_refused flyttet til sist, fordi parseTemplate sin siffersjekk ellers gjør number_outside_slot og unreadable_number for \p{Nd} uoppnåelige med den ekte koden. Funnet av implementasjonssubagenten. Kroken options.parseTemplate er avvist som en svekkelse.» Oppdater rekkefølgen i den frosne blokken.

Fortsett deretter med oppgave 5.
```
*Changed:* the spec's order and change log (`ecca3d5`), the hook removed (`cba69f9`), a reason and no exception for a malformed template (`f21ebb8`); the attempts and the ceiling (`76a8723`, `7d15c2e`), the optional client (`bf998f8`), the loader check before insert (`b4f06a2`, `5e4bee9`), the client boundary test (`76dde96`), AGENTS.md and the planning documents (`b2b5567`, `3eebae0`, `47280ca`); review pass 1, R1–R25, with the fixes (`c57f28a`, `3771faf`, `394d666`, `e99780c`) and the triage (`a7b580c`), the AI log and session file (`1f3481c`); e2e stopped by Claude Code on low memory after 55 passed tests.

**2026-11-28 17:32**: R14 into 4.2, and the full verification again.
```
Fra meg: Svar på rapporten for 4.2. Review-sesjonen har sjekket branchen: 1f3481c, 28 commits over origin/main (ikke 26), 38 dårlige og 10 gode tekster i test/fixtures/figure-test/, og ingen options i src/explanation/figure-test.ts.

1. R14: ja, ta den i 4.2, i en egen commit med en matriserad og en Spec Change Log-linje (Meinich, 2026-11-28).
   - Nekt et ord som består helt av ord fra NUMBER_WORDS («tjuetre», «tohundre», «trettifem»).
   - Nekt bøyningene doblet, dobbelte og halvert, og brøkene tredjedel og fjerdedel.
   - «beste fjerdedel» godtas bare som den eksakte frasen. «en fjerdedel av selskapene» skal avvises. Test begge.
   - Vern mot falske avvisninger: en test kjører hvert ord i src/messages/nb.json og i de gode tekstene gjennom regelen, og alle skal bestå. «totalkapitalrentabilitet» skal være med som eget tilfelle.
   - Hvis testen finner et vanlig ord som blir avvist, stopp og vis meg ordet før du endrer lista.
   - Vis at hver nye test feiler når regelen fjernes.

2. Verifisering etter R14: hele rekkefølgen i AGENTS.md «Testing» fra trinn 1, fordi koden er endret.
   - Ikke bruk CLAUDE_CODE_DISABLE_BG_SHELL_PRESSURE_REAP. Kjør e2e i forgrunnen, slik du gjorde i 4.1.
   - Kjør chromium i tre deler med fem spec-filer hver, deretter db-down og til slutt synthetic --no-deps.
   - Sjekk før hver kjøring at portene 3100 og 3101 er ledige og at ingen Node- eller Chromium-prosess henger igjen. Si hvor mye minne som er ledig.
   - Kjør pnpm restore:documents til slutt.
   - Rapporter antall beståtte tester per kjøring.

Deretter sesjonsfila og sesjonsloggen. Ikke push.
```
*Changed:* decision 13 in the spec (`a420865`); the implementation subagent stopped, as asked, when the guard against false refusals hit «tre» and «fire» in the page's own copy.

**17:40**: the guard as an exact list of the page's own number words.
```
Fra meg: A. Vernet i beslutning 13 var for bredt formulert av review-sesjonen: «alle ord i nb.json skal bestå» treffer sidens egne faste tall med ord («Tre nøkkeltall fra regnskapet», «Kontroll av de tre andelene», «fire poster»). Meningen var å fange falske avvisninger fra den nye R14-regelen.

1. Vernet godtar unntak bare for ord som selv står i NUMBER_WORDS, og bare dem som står i en håndskrevet liste i testen. Lista har én oppføring per tekst: nøkkelen i nb.json og ordet («tre», «tre», «fire»).
   - Testen sjekker at treffene er nøyaktig lik lista, ikke bare tillatt av den. Et nytt treff og et treff som forsvinner skal begge feile.
   - En kommentar sier hvorfor: siden skriver faste tall med ord i egen tekst, mens modellen ikke får skrive tall med ord.
2. NUMBER_WORDS og beslutning 4 er urørt. Et testtilfelle viser at en modelltekst med «tre nøkkeltall» fortsatt avvises som number_word.
3. Spec Change Log: «2026-11-28, Meinich: vernet i beslutning 13 gjelder falske avvisninger fra R14-regelen. Sidens egne tall med ord i nb.json står i en eksakt liste over forventede treff. Den første formuleringen var review-sesjonens og for bred.»

Gjør deretter resten av beslutning 13 i én commit, med testene og vernene vist feilende, og kjør full verifisering slik jeg beskrev. Ikke push.
```
*Changed:* the guard's change log (`219e4eb`), compound and inflected number words (`f5865b0`); the full verification from step 1, e2e in the foreground (chromium 66, 77 and 66, `db-down` 7, `synthetic` 31); the session file, the AI log and a deferred entry (`bbe18d8`, `5f8fe23`, `3617087`), the session log (`d1788ed`).

**18:16**: push and PR.
```
Fra meg: Push og PR. Review-sesjonen har sjekket branchen: d1788ed, 35 commits over origin/main, specen in-review, story-en review, sesjonsloggen 945 i egen commit, og ingen orgnr eller nøkler i test/fixtures/figure-test (de to niesifrede tallene er oppdiktede øre-verdier).

1. Push story/4.2-figure-test, og opprett PR-en med Closes #92. PR-teksten skal ha:
   - FR-53, NFR26 (SM-4) og invariantene AD-7, AD-8, AD-13 og AD-16;
   - hva figurtesten sjekker: de 14 grunnene i fast rekkefølge, med template_refused sist, og at figureTest ikke har noe argument som endrer hvilke sjekker som kjører;
   - hva som kan gå galt (AC-en og Working style):
     - tall parseren ikke ser: tallord utenfor lista, som «dusin», «kvart» og «hundrevis», er overlatt til 4.3;
     - en sjekk som kan svekkes senere, og hva som hindrer det: settet med dårlige tekster med en grunn per tilfelle, antallet i testtittelen, og vernet mot falske avvisninger med sin eksakte liste;
   - nye forsøk og taket over alle forsøk, og at ingen modellkall er gjort i 4.2;
   - lasteren: sjekker hver rad før den settes inn, sletter aldri, og skriver orgnr og grunn på stderr, aldri teksten;
   - formatCount, og at 956 av 4 632 standardgrupper har minst 1 000 sammenlignbare (lest som reader i den lokale databasen);
   - den fulle verifiseringen med tallene per kjøring;
   - review: 25 funn, hva som er rettet, utsatt og avvist, og en linje om hvilke funn og rettelser som kom fra review-sesjonen (vernet som var for bredt formulert, de tre rettelsene før godkjenning, A for template_refused, R14). Krediteringen står i sesjonsfila;
   - «Planning documents:» med PRD-en (FR-53 og FR-54) og .memlog.md, epics.md 4.2/4.3 AC 1, deferred-work.md, retroraden for handlingspunkt 11 og AGENTS.md.
   Ingen orgnr i PR-teksten.
2. Legg PR-lenken inn i sesjonsfila i en egen commit, og push igjen.
3. Rapporter PR-nummeret og commit-hashen CI kjører på.
```
*Changed:* the branch pushed and PR #93 opened; the session file linking the PR (`860d36f`).

### Prompts to the review session

- `gi prompt for 4.2` (2026-11-27 19:56): the review session read Story 4.2 in `epics.md` (lines 2381–2422), the deferred entry owned by 4.2, the Epic 3 retro's action 11, the payload and templates and the seed loader on `main`, found that "attached to the wrong key figure" needs a definition for templates, that no retry setting exists, and that the loader must compute every default analysis, and drafted the 19:57 prompt.
- The BMAD session's checkpoint (2026-11-27 20:08): the review session checked the branch, issue #92, run.step2 id 213 and the e2e lines, recommended the BMAD session's answers with additions (the PRD and FR-53 edited with the wrong-figure check moved to 4.3, whole-word number words without «prosent», the ceiling over all attempts, a client-boundary test), and drafted the 20:14 prompt.
- The BMAD session's spec for approval (2026-11-27 20:20): the review session read the spec on disk, found that `loader` holds no DELETE on `register.explanation`, that a row with no analysis had no reason, and that the precision must come from a hand-written table rather than the text, and drafted the 20:29 prompt.
- The BMAD session's question on the hook (2026-11-27 21:20): the review session recommended moving `template_refused` last and removing the hook, checked that «²» is `\p{No}` and passes `parseTemplate`, asked for a test that a malformed template gives a reason and no exception, and drafted the 21:20 prompt.
- The BMAD session's report after the memory stop (2026-11-28 17:32): the review session checked the branch (28 commits, not 26), the fixture counts and that the hook was gone, recommended taking R14 in 4.2 with a guard against false refusals, and running e2e again in the foreground, not with the reaping turned off, and drafted the 17:32 prompt.
- The BMAD session's report that the guard hit (2026-11-28 17:40): the review session found that its own wording of the guard had been too broad, recommended an exact list of the page's number words, and drafted the 17:40 prompt.
- The BMAD session's report on the full verification (2026-11-28 18:15): the review session checked the branch, the statuses, the session log and that the nine-digit numbers in the fixtures were øre values, not orgnrs, and drafted the 18:16 prompt.
- The BMAD session's report on PR #93 (2026-11-28 18:27): the review session found the run on `d1788ed` cancelled and watched the run on `860d36f`.
- `lag review-utkast` (2026-11-28 18:27): the review session read the figure test, the parser, the attempts and the loader, probed the parser and the number words on the branch with `node --experimental-strip-types`, and drafted the review with five line comments.
- `post review` (2026-11-28 18:32): the review session posted it on `860d36f`, with CI green.
- `merget` (2026-11-28 18:33): the review session reset `main`, deleted the branch, set the spec and the story to `done`, put the review's P1 (Story 4.3) and P2 (Story 5.5) in the spec's triage log and `deferred-work.md`, added the Merge section to the session file (`16bc14e`), and wrote this section.

### Result

The figure test (FR-53) checks every stored explanation, filled with its slots, against the engine's analysis: 14 reasons in a fixed order with `template_refused` last, no switch that turns a check off, a parser that fails closed, a hand-written precision table held to `format.ts`, and a known-bad set of 38 texts that must each fail for its own reason. `pnpm explain` sends a refused company again up to three times under a ceiling over all attempts, and `pnpm seed` checks each explanation before it is inserted. Every count on the page goes through `formatCount`. No model call was made. PR #93 was merged on 2026-11-28 as `c3aaf56` and closed #92.

### Checks before merging

- CI green on `860d36f`. The run on `d1788ed` was cancelled by the next push.
- The review session's review with five line comments, no change asked for before merge: https://github.com/IBE160-2026/G97-meinich/pull/93#pullrequestreview-6099566316

## Story 4.3a: the phrase test (#94, PR #96)

Every `Fra meg:` prompt below was drafted by the review session and pasted by the human, who made the decisions in it. The two prompts that are only `ja` were typed by the human straight to the BMAD session, each a yes to a ceiling its `--plan` had printed. The BMAD session started a new transcript with `/clear` before the first prompt.

### Prompts to the BMAD session

**2026-11-28 18:36**: the prompt that opened the story.
```
Fra meg:

/bmad-build Story 4.3: «The phrase test (FR-54)» (epics.md, Story 4.3, linje 2425–2459). Lag branchen story/4.3-phrase-test fra origin/main, og opprett issuet.

Stopp ved sjekkpunktet før du endrer kode eller data. Les tallene og påstandene nedenfor selv, og si fra hvis noe ikke stemmer. Jeg har dem fra filene som er nevnt.

(a) Utsatt arbeid. deferred-work.md har ni oppføringer med 4.3 som eier (linje 294, 305, 316, 331, 343, 352, 360, 365 og 387):
- kapitalgap-teksten, prøvd på én tekst;
- feilene i ordlyden fra kjøring 185, 193, 195 og 199;
- avviste rader i hele kjøringen;
- R14, R16 og R17;
- R13 (nøkkel og skriveregel);
- R15 (merknader for dokumenttilstandene);
- P1–P4 fra reviewet av PR #91 (rangordene, substantivet etter antall, avviste tekster i hele kjøringen, batch_id);
- tallordene fra reviewet av PR #93.
For hver: tas den inn, eller flyttes den til en navngitt story, og hvorfor. Søk også etter 4.3 ellers i fila.

(b) Størrelsen. Frasetesten, de ni oppføringene og hele kjøringen er mye for én PR. Legg frem alternativene, med det du anbefaler:
- (i) én story;
- (ii) 4.3a med frasetesten, navnesjekken og rettingene, og 4.3b med hele kjøringen, slik 3.1a og 3.1b ble delt. epics.md og sprint-status endres da i samme PR.

(c) Frasetesten:
- Lista ligger i én fil, med samsvar uten å skille store og små bokstaver og på ordgrenser.
- Hvilke fraser og bøyninger som står der: «bør», «burde», «anbefaler», «anbefales», «må», imperativer som «reduser», «øk», «vurder» og «kutt», «det er lurt», «kan med fordel». Hvordan skilles en imperativ fra et vanlig ord?
- Falske treff: forklaringen av feltet beste i SLOT_FIELD_MEANINGS (src/analysis/explanation-payload.ts) sier selv «verdien et selskap må nå for å høre til den beste fjerdedelen». Foreslå et vern som i 4.2: lista kjøres over nb.json, SLOT_FIELD_MEANINGS og de gode tekstene, og treffene skal være nøyaktig en håndskrevet liste.
- Navnet foran en slot: hva regnes som navnet, hvordan behandles bøyde former («driftsmarginen»), pronomen og omskrivinger («omløpshastigheten på driftseiendelene»), og hvor ligger lista over stammer?
- «høyere», «lavere» og «ikke» foran en retningsslot, og andre retningsfraser enn de tre (R16 fra 4.2).
- Mål før reglene fryses: kjør hver foreslåtte regel over tekstene fra prøvekjøringene i 4.1, som står ordrett i docs/ai-sessions/2026-11-27-story-4-1-explanations-batch.md. Si hvor mange som ville blitt avvist, og om avvisningen er riktig. Bare totaler.
- Hvor sjekken kjører: ved generering, med nye forsøk innenfor MAX_ATTEMPTS, og i lasteren, der raden holdes tilbake. Og som egen funksjon eller som en grunn i figurtesten?

(d) Kjøringen:
- R13: nøkkelen og skriveregelen for register.explanation. Trengs en migrasjon? Da eksporteres seeden på nytt, og test/db/grants.test.ts sjekkes.
- Nye forsøk på tvers av kjøringer (decideWork), R16 (en utløpt batch) og R17 (pending-rader uten transaksjon).
- P3: hvordan avviste tekster i hele kjøringen kan leses uten orgnr, for eksempel i en lokal fil som er gitignored. Ingen tekst for de 845 selskapene i analysis/labelled-set/document-run.json, verken i terminalen, specen, PR-en eller AI-loggen. Bare totaler.
- Endringer i prompten og payloaden (P1, P2, R15) endrer prompt-hashen og digesten. Bekreft at ingen lagrede rader rammes.

(e) Ny tekst (handlingspunkt 10): for hver ny merknad eller formulering (R15, P1, P2), tell hvor mange av de 4 632 standardgruppene den gjelder (run.step2 id 213), og si hvor tallet er lest.

(f) Modell og kostnad for hele kjøringen:
- Les prisen på nytt fra prissiden.
- Mitt overslag fra kjøring 199 (41 080 tokens inn og 5 999 ut for 20 selskaper) er omtrent $0,8 per sending og rundt $8 som tak over tre forsøk for 4 632 selskaper. Regn det ut selv med pnpm explain --plan --all, og vis begge takene.
- Foreslå en prøvekjøring på de samme 20 selskapene med den nye prompten før hele kjøringen, og et krav for å gå videre, slik 4.1 hadde 18 av 20.
- Ingen modellkall før jeg har sagt ja til hvert tak.

(g) Hva kan gå galt: fraser lista ikke ser, og falske treff som holder tilbake gyldig tekst (AC-en og Working style). Det skal i docs/ai-log.md.

Regler:
- Ingen modellkall uten mitt ja til taket. API-nøkkelen står bare i .env og skal aldri skrives ut, committes eller logges.
- Ingen dump slettes.
- seed:export skriver fortsatt WHERE false. Story 5.5 committer forklaringene.
- Hver rad i I/O-matrisen navngir testen som feiler når vernet fjernes, og rapporten viser hvert vern fjernet og testen som feilet.
- Rapporten lister hver endring specen ikke ba om, med utskriften som viser at den trengtes (handlingspunkt 6).
- Tester følger AGENTS.md «Testing».
- Full verifisering i rekkefølgen under «Testing» i AGENTS.md, med e2e i forgrunnen og chromium i tre deler.
- Commit i logiske steg. Ikke push før jeg sier fra.
```
*Changed:* issue #94, the branch `story/4.3-phrase-test` from `ad804bd` and the draft spec, then checkpoint 1 with no code: the nine deferred entries owned by 4.3 routed, `--plan --all` measured (run.step2 id 231), and the split into 4.3a and 4.3b proposed. The BMAD session found the prompt's claim that every 4.1 sample text was verbatim in the 4.1 session file to be wrong: only 28 were.

**18:53**: the answers at checkpoint 1.
```
Fra meg: Svar på sjekkpunkt 1 for 4.3. Review-sesjonen har sjekket run.step2 id 231 (plan, 4 632 grupper, rangord 287/172/72 som i id 213), issue #94, branchen (ad804bd) og nb.json («analysis.documentFailed» har {aar}). Påstanden min om at alle tekstene fra 4.1 sto ordrett i sesjonsfila var feil.

1. (ii), med én endring: prøvekjøringene på de samme 20 og de 20 med kapitalgap ligger i 4.3a, fordi de prøver reglene og prompten 4.3a fryser. R13-faren gjelder først når hele kjøringen har lagret rader. 4.3b får R13, P4, R16, R17, decideWork på tvers av kjøringer, P3 og hele kjøringen. Endre epics.md og sprint-status i 4.3a sin PR.

2. Egen phraseTest i src/explanation/phrase-test.ts, som anbefalt.

3. Lista og imperativregelen som foreslått. Skriv om forklaringen av beste så den ikke har «må».

4. Navneregelen som foreslått, med to endringer:
   - redigeringsavstand gjelder bare ord på minst 8 bokstaver (avstand 1), og 12 eller flere (avstand 2);
   - test at «driftsmarginene» og andre bøyninger på lista godtas.
   Vernet fra 4.2 (nb.json, SLOT_FIELD_MEANINGS og de gode tekstene, med en eksakt liste over forventede treff) dekker også navneregelen og feilstavingene.

5. Retningsregelen og R16 som foreslått, men definer «leddet foran en retningsslot» presist i specen. «bedre enn {{x.plassering}} og {{x.retning}}» skal godtas, med en egen test.

6. Fraværspåstander avvises alltid, og prompten sier at teksten ikke skal nevne det som mangler. «altså» og «dermed» er ikke årsaksord.

7. Tallordene i figurtestens liste, med vernet over nb.json. En ny regel i figurtesten skal gjøre den strengere, aldri løsere.

8. R15: notatet for failed_reconciliation skal ikke ha noe tall. Bruk sidens formulering uten år, for eksempel «analysis.figures.reason.lineNotReadSafely», eller en ny nb-tekst uten tall. Figurtesten endres ikke. Hvis du mener året må med, legg det frem før du bygger det.
   P1 og P2 som foreslått, med P2 som en ny nb-id for slot-teksten.

9. R13 og P4 med run.explain_batch, og --retry-failed for decideWork, alt i 4.3b.

10. Kravene til prøvekjøringene som foreslått: minst 17 av 20 består på første forsøk, minst 19 av 20 er lagret etter tre forsøk, og du har lest alle lagrede tekster. For de 20 med kapitalgap: utvalget trekkes etter en fast regel utenfor merket sett, og hver tekst holder de fire reglene. Ingen kall før jeg har sagt ja til hvert tak.

11. Ja: les batchresultatene fra kjøringene 181–199 på nytt før reglene fryses. Det er ikke et modellkall, og nøkkelen skal aldri skrives ut. Tekstene lagres i .local/ (gitignored) og committes aldri. Mål reglene på alle malene, og skriv bare totaler i specen.

Skriv svarene inn som beslutninger, fyll ut matrisen, og legg specen for 4.3a frem for godkjenning før du skriver kode.
```
*Changed:* the split, with both sample runs in 4.3a; the batch results of runs 181–199 read again through the results endpoint, no model call (94 texts, kept in `.local/`); every rule measured on them, totals only; the decisions in the spec and the spec for 4.3a put forward for approval.

**19:00**: approved, with the line-break rule dropped and two rounds per sample.
```
Fra meg: Godkjenn og fortsett, med disse avklaringene. Review-sesjonen har lest specen for 4.3a (20,6 kB, beslutning 1–10, matrisen med 29 rader, beslutning 9 med prøvekjøringene).

1. Linjeskift-regelen droppes, som du anbefaler: målingen viser at den sto alene én gang, og da var den feil. De andre ordlydsreglene (samme slot to ganger, rangord, meta, engelsk, «høyere-er-bedre», plassering uten verb) beholdes.

2. Den feilaktige avvisningen av «bedre enn {{driftsmargin.plassering}} henholdsvis {{…}}» blir stående, fordi den feiler i retning av å avvise, ikke å slippe gjennom. Skriv den i specen som kjent. Prompten sier at hvert nøkkeltall navngis rett foran sin egen slot.

3. Grense for prøvingen: høyst to runder med endring av prompten per prøveutvalg. Holder ikke kravene etter det, stopp og rapporter før noe mer endres. Hver kjøring stopper ved --plan til jeg har sagt ja til taket.

4. Sett specen til ready-for-dev med disse tre punktene i Spec Change Log (Meinich, 2026-11-28). Oppdater issue #94 til 4.3a, og opprett issuet for 4.3b.

Implementer én oppgave om gangen i rekkefølgen i Tasks, med logiske commits. Stopp før første prøvekjøring og vis meg --plan-utskriften med taket og prisen. Ikke push.
```
*Changed:* the spec ready for development (`7ba1485`), #94 renamed to 4.3a and #95 opened for 4.3b; stricter number words (`96dc14e`), the phrase test with its lists and sets (`ba94490`, `603b796`, `cfcb591`, `b2f8283`, `aab10f4`), the payload's note, rank words, count and legend (`7b550d7`), the test in generation and in the prompt (`3073ccf`, `6b0058e`), `--sample-capital` (`82346b0`) and the loader (`569f4b8`); stopped at `--plan` (run.step2 ids 232 and 233).

**20:26**: yes to both ceilings, $0.0423 and $0.0436.
```
Fra meg: Ja til begge takene. Review-sesjonen har lest run.step2 id 232 og 233 (begge plan: true, sent 0, 0 tokens, tallene som i rapporten) og regnet ut takene på nytt med $0,05 inn og $0,25 ut per MTok: $0,0141 × 3 = $0,0423 og $0,0145 × 3 = $0,0436.

1. Kjør pnpm explain --sample 20 --max-usd 0.05 først. Rapporter:
   - run.step2-id-en;
   - selskaper sendt per forsøk;
   - bestått på første forsøk;
   - lagret etter siste forsøk;
   - avvisninger per grunn, adskilt for parseTemplate, figurtesten og frasetesten;
   - faktisk pris.
   Les hver lagrede tekst og hver avviste tekst, og si hvilke regler de avviste brøt.

2. Holder kravene (≥ 17 av 20 på første forsøk, ≥ 19 av 20 lagret), kjør pnpm explain --sample-capital 20 --max-usd 0.05 og rapporter det samme. Sjekk i tillegg at rangordene står riktig i hver tekst med to eller tre kapitalgap.

3. Holder ikke kravene: høyst to runder med endring av prompten per utvalg. Hver runde stopper ved --plan til jeg har sagt ja. Endres prompten under kjøring 2, kjøres de samme 20 én gang til med den endelige prompten. Det er også en ny stopp ved --plan.

4. Prøveradene blir stående som sample. Ingen push. Full verifisering når koden er frosset, med e2e i forgrunnen som før.

Taket er i alt $0,0423 + $0,0436. Alt utover det krever et nytt ja.
```
*Changed:* sample run 234 (attempts 20, 5 and 2; 15 of 20 on the first attempt, 19 stored; $0.0090), below the threshold; prompt round 1 (`d02bcd8`) and the next `--plan` (id 235).

**20:44**: no call without anything to explain, and no comparison with the boundary.
```
Fra meg: Ja til taket på $0,0432 for de samme 20 med ny prompt, men gjør først to endringer i koden. Review-sesjonen har lest run.step2 id 234 (forsøk [20, 5, 2], 19 explained, 1 failed på placement_without_verb, 75 531/20 891 tokens = $0,0090) og id 235 (plan, $0,0144 × 3 = $0,0432), commit d02bcd8 og register.explanation (19 explained og 1 failed, alle sample). Den korteste lagrede malen er bare «{{mangler.dokument}}».

1. Ingen modellkall uten noe å forklare. Har payloaden verken gap eller styrker, sendes ingenting. Selskapet telles med egen grunn i run.step2.counts, slik en tom gruppe gjør, og får ingen rad. Lag en rad i matrisen med test og en linje i Spec Change Log (Meinich, 2026-11-28, regler før modell). Si i 4.3b-issuet (#95) og i 4.4-delen av epics.md hva kortet viser for et slikt selskap, eller at 4.4 avgjør det.

2. Modellen sammenligner ikke mot grensen. «over»/«under» utenfor en slot, i en setning som viser til {{x.beste}}, «grensen» eller «beste fjerdedel», avvises med en egen grunn i frasetesten. Lag kjente dårlige tekster for setningen fra run 234 og for en der lavere er bedre. Mål regelen på de 94 malene fra 4.1 og de 19 fra run 234 før den tas i bruk, og rapporter treffene. Tar den gode tekster, stopp og vis dem. Prompten sier at egen verdi aldri sammenlignes med grensen i ord.

3. «Driftsmarginen ville øke driftsresultatet med {{gap}}» og den feilaktige avvisningen av «og ligger …, bedre enn» står som kjent i specen. Den første tas med i gjennomlesingen av 30 tekster i 5.5 (deferred-work.md).

4. Kjør --plan --sample 20 på nytt etter endringene. Er taket fortsatt ≤ $0,0432, kjør pnpm explain --sample 20 --max-usd 0.05 uten ny stopp. Er det høyere, stopp. Rapporter det samme som sist, og fyll ut én tabellrad per tekst.

5. Endringene i punkt 1 og 2 er kode, ikke en promptrunde, men det samlede utfallet teller som runde 1. Holder ikke kravet, har du én runde igjen, så stopp og rapporter. Kapitalkjøringen krever fortsatt sitt eget ja ved --plan. Ingen push.
```
*Changed:* `compares_with_boundary` measured and added (`286a3b2`), `nothing_to_explain` (`9b80865`), the spec, `epics.md` and deferred work (`735291f`); sample run 237 (19 and 3 sent, 16 of 19 on the first attempt, all 19 stored; $0.0053).

**21:19**: the threshold recorded as not met, and stale rows failed.
```
Fra meg: Alternativ 3, men skriv det som det er. Review-sesjonen har lest run.step2 id 237 (forsøk [19, 3], 19 explained, 0 failed, nothing_to_explain 1, 68 063/7 618 tokens = $0,0053), commitene 286a3b2, 9b80865 og 735291f, og register.explanation.

1. Kravet om 17 av 20 på første forsøk er ikke nådd: 16 av 19 sendt. Skriv det slik i specen (Spec Change Log, Meinich, 2026-11-28): kravet er ikke nådd, og jeg går videre fordi alle 19 sendte ble lagret, de to avvisningene på første forsøk var riktige, og den tredje var max_tokens, som taket regner med. Selskapet uten kall telles ikke som bestått. Den siste runden brukes ikke.

2. En gammel rad blir stående. register.explanation har fortsatt raden fra run 234 for selskapet som nå har nothing_to_explain: malen er bare «{{mangler.dokument}}», den har en annen prompt-hash, og den består figurtesten, fordi analysen er uendret. Når et selskap har nothing_to_explain og en lagret rad, settes raden til failed med grunnen nothing_to_explain (derive har UPDATE), og det telles. Lag en test som starter med en lagret rad. Gjelder det også et selskap med tom gruppe og en gammel rad, så gjør det samme der, eller si i specen hvorfor ikke. Kjør regelen på dette utvalget uten modellkall (--plan eller tilsvarende), og vis at raden er failed etterpå.

3. Ensartet tekst. At 15 av 19 tekster er mønsteret nesten ordrett, skrives som et funn i specen og deferred-work.md, med eier gjennomlesingen av 30 tekster i Story 5.5 og retroen for Epic 4. Spørsmålet der er om modellen gir noe utover en fast mal. Det rettes ikke nå.

4. Kjør så --plan --sample-capital 20 og stopp med utskriften. Kravet er strengt: minst 85 % av de sendte bestått på første forsøk, minst 19 av 20 lagret, og alle tekster lest, med rangordene sjekket. Prompten endres ikke før kapitalkjøringen.

5. Commit sprint-status.yaml med det den skal ha. Ingen push.
```
*Changed:* a stored row of a company that gets no text set to failed (`3b6422a`), shown without a model call (run.step2 id 245); the spec, deferred work and sprint status (`227c487`); the capital sample's `--plan` (id 246).

**21:33**: yes to the capital sample's ceiling, $0.0425.
```
Fra meg: Ja til taket på $0,0425 for pnpm explain --sample-capital 20 --max-usd 0.05. Review-sesjonen har lest run.step2 id 245 (sent 0, 0 tokens, unchanged 19, stale_failed nothing_to_explain 1) og id 246 (plan, $0,0142 × 3 = $0,0425), og register.explanation (19 explained med den nye prompt-hashen, raden fra 234 failed).

1. Kravene som tall: minst 17 av de 19 sendte bestått på første forsøk, og minst 19 av 20 lagret, med den uendrede raden fra 237 medregnet. Skriv tallene slik i rapporten.

2. Punkt 2 og 3 står. Regelen for stale rader gjelder også tom gruppe og ingen gruppe. Spørsmålet om tekst skrevet av regler blir stående i deferred-work.md, eid av gjennomlesingen i 5.5 og retroen for Epic 4. Endres FR-52, endres PRD-en i samme PR.

3. Rapporter det samme som for kjøring 237, med én tabellrad per tekst. Sjekk i hver tekst at hvert rangord står ved sitt eget gap, og at «nest største» og «tredje største» står i riktig rekkefølge. Si for de 13 med to gap og de 4 med tre om ett gap mangler i teksten.

4. Holder kravene, kjør full verifisering i rekkefølgen i AGENTS.md, med e2e i forgrunnen, én prosjekt om gangen. Oppdater så sesjonsfila og AI-loggen, og stopp før push. Holder de ikke, stopp og rapporter. Prompten endres ikke uten mitt ja.
```
*Changed:* capital run 247 (19, 11 and 7 sent; 8 of 19 on the first attempt, 14 of 20 stored; $0.0180), below the thresholds, with four false `wrong_figure_name` refusals from the BMAD session's own name rule.

**21:45**: round 1 for the capital sample, with the name rule narrowed to an aside.
```
Fra meg: Ta 1–3, med disse endringene. Review-sesjonen har lest run.step2 id 247 (forsøk [19, 11, 7], 13 explained, 6 failed: stop_max_tokens 3, wrong_figure_name 2, slot_used_twice 1; 131 583/45 582 tokens = $0,0180), register.explanation (32 explained og 6 failed med prompt-hash 31dc3f27) og scripts/explain/request.ts:70-72 (adaptive thinking med effort: 'low' allerede).

1. Navneregelen. Delnavnene godtas foran en arbeidskapital-slot bare når de står i et innskudd rett etter arbeidskapitalnavnet, som «Arbeidskapitalen, målt i kundefordrings- og leverandørgjeldsdager, gir …». «Det siste arbeidskapital… i setningen» er for vidt. Disse må fortsatt avvises, og legges i known-bad:
   - «Arbeidskapitalen er høy, men leverandørgjeldsdagene gir et gap på {{arbeidskapital.gap}}»;
   - et delnavn foran sin egen slot med feil del, for eksempel «kundefordringsdagene» foran {{lgd.gap}}.
   Mål regelen på de 94, 19 og 37 malene før den tas i bruk, og rapporter hvilke avvisninger som forsvinner og hvilke som kommer til.

2. «slik at» til årsaksordene, målt på samme måte først. Tar regelen gode tekster, stopp og vis dem.

3. MAX_TOKENS 4 000, med thinking og effort uendret. Rapporter først fordelingen av output_tokens for de 23 svarene i run 247 som ikke ble kuttet (min, median, maks), så vi ser om 4 000 er nok. Skriv i Spec Change Log (Meinich, 2026-11-28) at det sentrale anslaget i --plan bommet for kapitalpayloader: omtrent 250 tokens ut per svar anslått mot omtrent 1 230 i snitt, kuttede svar medregnet. Si i #95 at det sentrale anslaget for den hele kjøringen må regnes på nytt fra målte tokens før 4.3b ber om ja.

4. Kravene står uendret. Dette teller som runde 1 for kapitalutvalget. De samme 20 kjøres på nytt med den endelige prompten som en bekreftelse, ikke som en runde. Holder den ikke, stopp.

5. Kjør --plan for begge utvalgene etter endringene, og stopp med begge utskriftene og takene. Ikke noe modellkall uten mitt ja. Ingen push.
```
*Changed:* the aside rule (`2582eb9`), «slik at» as a causal phrase (`2da7974`), `MAX_TOKENS` 4 000 (`a7f7af0`) and the spec (`7c4bb3d`); stopped at `--plan` (ids 248 and 249).

**22:08**: the human's yes to the ceiling of round 1.
```
ja
```
*Changed:* capital run 250 (20, 4 and 1 sent; 16 of 20 on the first attempt, 19 stored; $0.0103), below the threshold.

**22:24**: round 2, the last for the capital sample.
```
Fra meg: Runde 2, den siste for kapitalutvalget. Review-sesjonen har lest run.step2 id 250 (forsøk [20, 4, 1], 19 explained, 1 failed på causal_phrase, 88 584/23 577 tokens = $0,0103) og alle 20 malene med prompt-hash 897f0643 i register.explanation. Første forsøk ga 16 av 20 mot kravet 17, og 19 av 20 ble lagret.

1. Åpningen: presiseringen i prompten, ja.

2. Gap som mangler: både regel og prompt. Regelen: hvert element i capital_gaps_one_off har sin gap-slot og sin rang-slot i teksten, også når payloaden har både arbeidskapitalen og delene. Mål den på de lagrede malene fra 237, 247 og 250 før den tas i bruk. Rapporter hvor mange den avviser, og om noen av avvisningene er feil.

3. Rangordets plass: regelen, rang-sloten i samme setning som og etter sin egen gap-slot. I tillegg avvises «selskap» etter en rang-slot i samme ledd. Run 250 har «{{arbeidskapital.gap}}, og det er {{arbeidskapital.rang}} blant de sammenlignbare selskapene i {{aar}} av {{antall}}»: rangen er blant selskapets egne engangsgap, ikke blant selskapene. Den setningen skal i known-bad, og prompten sier at rangen bare er «blant engangsgapene i kapital».

4. Run 250 har «kapitalen ville frigjøres med engang med {{oml.gap}}». «Med engang» betyr umiddelbart. Frasetesten avviser «med engang», «med en gang» og «umiddelbart», målt først på samme måte. Prompten bruker «én gang».

5. {{antall}} to ganger: ingen endring.

6. Etter endringene: --plan --sample-capital 20, og stopp med utskriften og taket. Holder ikke kravene etter runde 2, stopp og rapporter med tallene. Da avgjør jeg om kravet for første forsøk skal vurderes på nytt i 4.3b, og det endres ikke nå. Bekreftelsen med de samme 20 kommer etterpå, med sin egen --plan og mitt ja. Ingen push.
```
*Changed:* every capital gap with its rank, right after its gap, never among the companies, and «med engang» refused (`70f2a55`); the prompt and the rank legend (`50703a0`), the spec (`d0d1032`); stopped at `--plan` (id 251).

**22:59**: the human's yes to the ceiling of round 2.
```
ja
```
*Changed:* capital run 252 (20, 10 and 4 sent; 10 of 20 on the first attempt, 17 stored, 3 failed on `slot_used_twice`; $0.0190), below the thresholds.

**23:16**: the trial ends, with no further model call.
```
Fra meg: Prøvingen i 4.3a avsluttes her, uten flere modellkall. Review-sesjonen har lest run.step2 id 252 (forsøk [20, 10, 4], 17 explained, 3 failed, alle slot_used_twice, 128 697/50 281 tokens = $0,0190; $0,0616 i alt over 234, 237, 247, 250 og 252), commitene 70f2a55, 50703a0 og d0d1032, og scripts/explain/request.ts:66 («Two to four sentences»).

1. Specen sier at kravene ikke ble nådd, med tallene. De samme 20: 15 av 20, så 16 av 19 på første forsøk. Kapitalutvalget: 8 av 19, 16 av 20 og 10 av 20 på første forsøk, og 14, 19 og 17 av 20 lagret. Spec Change Log (Meinich, 2026-11-29): jeg avslutter prøvingen fordi frasetesten avviste riktig overalt utenom etikettfeilen. Lengden, {{antall}} og {{aar}}, og kravene flyttes til 4.3b. Oppdater #95 og 4.3b i epics.md med disse tre punktene.

2. Etikettfeilen rettes i 4.3a. «Arbeidskapitalen (kundefordringsdager og leverandørgjeldsdager)» godtas, både i bestemt form og med parentes som innskudd. Bruk de to setningene fra run 252 i known-good. Lag known-bad for en del i parentes etter et annet nøkkeltall, for eksempel «Driftsmarginen (kundefordringsdager) … {{arbeidskapital.gap}}». Mål regelen på alle lagrede og avviste maler fra 234–252, uten modellkall, og rapporter endringene.

3. Til 4.3b, ikke gjort nå: mål uten modellkall, på alle maler fra 234–252, hvor mange avvisninger som skyldes bare {{antall}} eller {{aar}} to ganger, og om noen av dem hadde et annet problem. Skriv tallet i #95. Jeg avgjør regelen i 4.3b. Det samme gjelder lengden i prompten, og om kravet blir minst 95 % lagret etter tre forsøk på begge utvalg, med første forsøk bare rapportert. Der kjøres bekreftelsen med begge utvalgene med den endelige prompten, hver med sin --plan og mitt ja, før den hele kjøringen.

4. Prøveradene blir stående som sample. Kjør så full verifisering i rekkefølgen i AGENTS.md, med e2e i forgrunnen, ett prosjekt om gangen. Oppdater sesjonsfila (med kreditering av funn fra review-sesjonen: grensesammenligningen, raden som ble stående, rang blant selskaper, «med engang», og at anslaget i --plan bommet), AI-loggen og deferred-work.md. Stopp før push.
```
*Changed:* the working-capital label in the definite form and with a parenthesis (`d14b835`), the thresholds recorded as not met and the length, the repeated `{{antall}}`/`{{aar}}` and the thresholds moved to 4.3b (`d819bca`); the full verification (e2e chromium 82, 59 and 68, `db-down` 7, `synthetic` 31), the docs (`81ffadd`) and the session log (`84280e5`).

**2026-11-29 11:03**: the PRD first, then code review.
```
Fra meg: Bra. Review-sesjonen har sjekket at branchen har 29 commits og ren arbeidskopi, at den eneste loggcommiten er din (84280e5, 943), at /.local/ står i .gitignore (linje 67), og at planleggingsdokumentene som er endret er epics.md, AGENTS.md, ai-log.md og sesjonsfila. PRD-en er ikke endret.

1. Før code review: PRD-en (prds/prd-Peerless-2026-09-25/prd.md), med en (change)-linje i .memlog.md (Meinich, 2026-11-29):
   - FR-54: det styrende navnet er det siste før sloten eller det første etter den i setningen. En del av arbeidskapitalen leses som totalen bare i et innskudd (komma eller parentes) rett etter totalens navn. Nevn i én setning de øvrige reglene frasetesten har: alle kapitalgap med sin rang, rangen rett etter sitt eget gap og aldri blant selskapene, ingen sammenligning av egen verdi med grensen, og «med engang».
   - FR-52: et selskap uten gap og uten styrker får ingen tekst og ingen modellkall. En gammel rad for et selskap som ikke får tekst, settes til failed. Hva kortet viser, avgjør 4.4.
   Commit dette for seg.

2. Kjør så code review-steget i bmad-build. Triagen skrives i specens Review Triage Log, og rettelsene i egne commits. Sett deretter specen til in-review og storyen til review i samme commit.

3. PR-teksten skal ha «Planning documents:» med PRD-en, .memlog.md, epics.md, AGENTS.md og deferred-work.md. Den skal også ha tabellen over kravene som ikke ble nådd, og summen $0,0616.

Stopp før push og vis meg PR-utkastet.
```
*Changed:* FR-52 and FR-54 in the PRD with a `(change)` line in `.memlog.md` (`ecb2b9d`); three review layers with 21 findings, nine fixed in their own commits (`a84d4ae`, `10dccbb`, `0f5a587`, `c6f40e7`, `60f361b`, `1bf6f99`, `37a4ea8`, `03c0c5b`), four deferred and eight rejected; the spec `in-review` and the story `review` (`7c64914`), the session file (`32f2377`) and the PR draft.

**11:40**: the dangling hash, the credits and the tests again.
```
Fra meg: Nesten klar. Review-sesjonen har lest PR-utkastet (.local/scratch-4.3/pr-body.md), sesjonsfila og branchen (40 commits, ren). PRD-commiten heter ecb2b9d på branchen. 905c9c3 finnes ikke på noen branch.

1. Sesjonsfila linje 83: 905c9c3 → ecb2b9d. Søk etter andre hasher fra før omskrivingen i spec, sesjonsfil, AI-logg og PR-tekst, og sjekk at hver hash som nevnes, finnes i git log origin/main..HEAD eller på main.

2. Krediteringer, i sesjonsfila og PR-teksten:
   - linje 29 og «The starting claim»: det var review-sesjonens startprompt som sa at alle tekstene fra 4.1 sto ordrett;
   - linje 56 og «Meinich narrowed it»: innsnevringen til et innskudd rett etter navnet, og known-bad-eksempelet med en del etter et annet nøkkeltall, kom fra review-sesjonens prompt etter run 247, og Meinich vedtok den;
   - linje 64: linjeskift-regelen ble droppet etter review-sesjonens anbefaling, og grensen på to runder per utvalg var også review-sesjonens forslag.
   Endre «Meinich's decisions set the split, the rules, the round limits» i PR-teksten tilsvarende: forslagene var review-sesjonens, beslutningene Meinichs.

3. Etter rettelsene: kjør hele pnpm test:db, pnpm test:ingest, pnpm build og pnpm check:routes, og før tallene inn i PR-teksten. Skriv at e2e ikke ble kjørt på nytt fordi rettelsene ikke berører src/app eller src/components, og nevn commiten e2e ble kjørt på.

4. Commit rettelsene for seg. Deretter: push, gh pr create med utkastet, sesjonsfila med lenke til PR-en, og sesjonsloggen. Si fra med PR-nummeret og CI-kjøringen.
```
*Changed:* the session file's hash and the review session's credits in the session file and the PR text (`80c123e`); the unit, database and step-1 tests, build and routes again after the review fixes; the branch pushed, PR #96 opened, the session file linking it (`1ff6840`) and the session log (`f62ab4e`).

### Prompts to the review session

- `gi prompt for 4.3` (2026-11-28 18:35): the review session read Story 4.3 in `epics.md` (lines 2425–2459) and the nine deferred entries owned by 4.3, proposed the split into 4.3a and 4.3b, and drafted the 18:36 prompt. Its claim there that every 4.1 sample text was verbatim in the 4.1 session file was wrong.
- The BMAD session's checkpoint 1 (2026-11-28 18:51): the review session checked run.step2 id 231, issue #94, the branch and `nb.json`, acknowledged its wrong claim, recommended the split with both sample runs in 4.3a, and drafted the 18:53 prompt.
- The BMAD session's spec for approval (2026-11-28 18:59): the review session read the spec, recommended dropping the line-break rule, keeping the false refusal of «henholdsvis» as known, and at most two prompt rounds per sample, and drafted the 19:00 prompt.
- The BMAD session's stop before the first sample run (2026-11-28 20:18): the review session read run.step2 ids 232 and 233, computed both ceilings again at $0.05 in and $0.25 out per MTok, and drafted the 20:26 prompt.
- The BMAD session's report on run 234 (2026-11-28 20:39): the review session read runs 234 and 235, `d02bcd8` and `register.explanation`, found a stored template that was only `{{mangler.dokument}}` and a text comparing the own value with the boundary, and drafted the 20:44 prompt.
- The BMAD session's report on run 237 (2026-11-28 21:14): the review session found that run 234's row for the company with nothing to explain still stood and passed the figure test, recommended recording the threshold strictly as not met, and drafted the 21:19 prompt.
- The BMAD session's `--plan` for the capital sample (2026-11-28 21:32): the review session read runs 245 and 246 and drafted the 21:33 prompt.
- The BMAD session's report on run 247 (2026-11-28 21:42): the review session read run 247, `register.explanation` and `scripts/explain/request.ts`, proposed narrowing the name rule to an aside right after the total's name with known-bad cases, found that `--plan`'s central estimate assumed about 250 output tokens per answer against about 1 230 measured, and drafted the 21:45 prompt.
- The BMAD session's four options after run 250 (2026-11-28 22:23): the review session read run 250's 20 templates, found the working capital's parts left out, the rank written as a rank among the companies, and «med engang» for a one-off amount, and drafted the 22:24 prompt.
- The BMAD session's report on run 252 (2026-11-28 23:14): the review session read run 252, the commits and the prompt's «Two to four sentences», recommended ending the trial and moving the length, the repeated slots and the thresholds to 4.3b, and drafted the 23:16 prompt.
- The BMAD session's report that verification was green (2026-11-29 11:01): the review session checked the branch, the one log commit, `.gitignore` and the planning documents, found the PRD not updated for FR-52 and FR-54, and drafted the 11:03 prompt.
- The BMAD session's PR draft after code review (2026-11-29 11:35): the review session found the PRD commit named by a hash on no branch and three credits given to the wrong session, and drafted the 11:40 prompt.
- The BMAD session's report on PR #96 (2026-11-29 14:02): the review session checked CI green on `f62ab4e`, every hash, the credits and the 39 sample rows in the database.
- `lag review-utkast` (2026-11-29 14:03): the review session read the phrase test, the run, the loader and the prompt, probed the prompt's pattern, the misspelling check and the number words on the branch with a temporary Vitest file, deleted afterwards, and drafted the review with seven line comments.
- `post review` (2026-11-29 14:07): the review session posted it on `f62ab4e`, with CI green.
- `merget` (2026-11-29 14:08): the review session reset `main`, deleted the branch, set the spec and the story to `done`, put the review's P1–P7 in the spec's triage log and P2, P3, P4 and P6 in `deferred-work.md`, added the Merge section to the session file (`dd36c99`), and wrote this section.

### Result

The phrase test (FR-54) checks every explanation the figure test passed for advice, a slot under the wrong key figure's name, a direction or comparison in the model's own words, ranks, absences, causes, sums, other years, meta text and English, each refusal one reason in a fixed order, with every phrase in one file and a known-bad set that must each fail for its own reason. It runs at generation, where a refused text is sent again, and in `pnpm seed`. A company with nothing to explain gets no call and no row, and a stored row of a company that no longer gets a text is set to failed. Five sample runs cost $0.0616 in all; the thresholds were not met, and the trial was ended with the length, the repeated slots and the thresholds moved to 4.3b (#95). PR #96 was merged on 2026-11-29 as `196e92d` and closed #94.

### Checks before merging

- CI green on `f62ab4e` (run 46258814801). The run on `80c123e` was cancelled by the next push.
- The review session's review with seven line comments, no change asked for before merge: https://github.com/IBE160-2026/G97-meinich/pull/96#pullrequestreview-6103220748

## Story 4.3b: the full explanation run (#95, PR #97)

Every `Fra meg:` prompt below was drafted by the review session and pasted by the human, who made the decisions in it. The one prompt that is only `ja kjør` was typed by the human straight to the BMAD session, a yes to the full run's ceiling its `--plan --all` had printed. The BMAD session started a new transcript with `/clear` before the first prompt.

### Prompts to the BMAD session

**2026-11-29 14:16**: the prompt that opened the story.
```
Fra meg:

/bmad-build Story 4.3b: «The full explanation run» (issue #95; epics.md, Story 4.3b, linje 2460–2497). Lag branchen story/4.3b-full-explanation-run fra origin/main (a128be7). Issuet finnes alt, så ikke lag et nytt.

Stopp ved sjekkpunktet før du endrer kode eller data. Les tallene og påstandene nedenfor selv, og si fra hvis noe ikke stemmer. Jeg har dem fra kildene som er nevnt.

(a) Utsatt arbeid. deferred-work.md har ti åpne oppføringer med 4.3b som eier (linje 334, 347, 357, 371, 415, 420, 425, 430, 435 og 440):
- avviste rader på tvers av kjøringer (decideWork, --retry-failed);
- R16 (en utløpt eller ukjent batch) og R17 (pending-rader skrevet uten transaksjon);
- R13 (nøkkelen og skriveregelen for register.explanation);
- P3 (avviste tekster i hele kjøringen lest uten orgnr) og P4 (hvilken batch en rad kom fra);
- R5/R6 (sammenligninger og fraværspåstander frasetesten ikke ser; 4.3b eller 5.5);
- R11 (mønsteret i prompten skriver {{antall}} og {{aar}} for hvert nøkkeltall, mot regelen om én gang);
- R12 (markFailed i en prøvekjøring kan sette en rad fra hele kjøringen til failed);
- P2–P4 fra reviewet av PR #96 (en test som holder mønsteret i prompten gjennom phraseTest, de tre bøyningene som avvises som feilstavede, den utdaterte kommentaren i phrase-test.ts:352).
For hver oppføring: tas den inn, eller flyttes den til en navngitt story, og hvorfor? Søk også etter «4.3b» og «Story 4.3,» ellers i fila.

(b) De tre punktene fra 4.3a (issue #95, kommentaren fra 2026-11-28T23:23 og epics.md). Legg frem et forslag til hvert:
1. Lengden. Prompten sier «Two to four sentences» (scripts/explain/request.ts:66), mens frasetesten krever fortjenestegapet, hvert kapitalgap med sin rang, en slot fra den første styrken og notatet. Tekstene i kjøring 252 hadde 4–9 setninger. Skal kravet stå i setninger, i maks antall kapitalgap og styrker i payloaden, eller begge? Si hvor mange av de 4 632 standardgruppene (run.step2 id 231) som har to, tre eller fire kapitalgap.
2. {{antall}} og {{aar}} to ganger. Tell uten modellkall, over alle maler fra kjøring 234–252, lagrede og avviste, hvor mange avvisninger som skyldes bare dette, og om noen av dem hadde en annen feil. Bruk batchresultatene i .local/ eller les dem på nytt fra results-endepunktet; det er ikke et modellkall, og nøkkelen skrives aldri ut. Skriv tallet i #95 før regelen bestemmes. Ta R11 med i forslaget.
3. Tersklene. Mitt forslag er minst 95 % lagret etter tre forsøk på begge utvalgene (19 av 20 hver), og at første forsøk bare rapporteres. Si om du er uenig.

(c) Skriveregelen (R13, R12, P4):
- En failed- eller pending-rad overskriver aldri en explained-rad, og en prøverad overskriver aldri en rad fra hele kjøringen. Regelen for utdaterte rader (markFailed) er et navngitt unntak, og en prøvekjøring rører aldri en rad fra hele kjøringen.
- Hver rad beholder batchen den kom fra.
- Trengs en migrasjon (for eksempel run.explain_batch eller en endret nøkkel)? I så fall eksporteres seeden på nytt i samme PR, test/db/grants.test.ts sjekkes, og AGENTS.md oppdateres.

(d) Robusthet (R16, R17, decideWork):
- En utløpt eller ukjent batch, eller en feil mens pending-radene skrives, skal verken stoppe alle senere kjøringer eller miste en betalt forespørsel.
- En failed-rad med samme digest, modell og prompt sendes ikke på nytt uten at det bes om det (--retry-failed).
- Lag én test per tilfelle, på lagrede svar i test/fixtures/explain/, uten nøkkel.

(e) Kostnad og overslag (issue #95, kommentaren fra 2026-11-28T21:57):
- Les prisen på nytt fra prissiden. PRICE_DATE i scripts/classify/plan.ts er 2026-11-27.
- Regn ut det sentrale overslaget fra målte tokens per svar, ikke fra CENTRAL i scripts/explain/plan.ts. Mine tall fra run.step2 id 234, 237, 247, 250 og 252: 145 svar, 492 458 tokens inn og 147 949 ut. Det gir omtrent 3 400 inn og 1 020 ut per svar, og rundt $0,0004 per svar.
- Vis begge takene fra pnpm explain --plan --all: én sending og alle tre forsøk. Mitt grove anslag er rundt $17 over tre forsøk for 4 632 selskaper med MAX_TOKENS 4 000. Sett tallet nothing_to_explain inn i planen.
- Si hvor lang tid --plan --all tar, og hvor stor batchen blir.

(f) Rekkefølgen for modellkallene. Hver kjøring stopper ved --plan til jeg har sagt ja til taket:
1. de samme 20 (--sample 20) med den endelige prompten;
2. kapitalutvalget (--sample-capital 20);
3. hele kjøringen (--all), først når begge holder tersklene.
Rapporter for hver: run.step2-id, sendt per forsøk, bestått på første forsøk, lagret, avvisninger per grunn (parseTemplate, figurtesten og frasetesten hver for seg) og faktisk pris. Les alle lagrede tekster i prøveutvalgene. Holder ikke kravene: høyst to runder med endring av prompten per utvalg, og stopp før noe mer endres.

(g) Blinding (P3). Hele kjøringen tar med de 845 selskapene i analysis/labelled-set/document-run.json:
- Ingen tekst, klassifisering eller orgnr for dem i terminalen, specen, PR-en, AI-loggen eller noen committet fil. Bare totaler.
- Bekreft i koden at --all ikke skriver ut eksempeltekster eller avviste tekster, slik en prøvekjøring gjør (scripts/explain.ts:15–18).
- Avviste tekster fra hele kjøringen skrives til en gitignored fil i .local/, uten orgnr, og bare for selskaper utenfor det merkede settet. Foreslå hvordan.

(h) Dekningen (siste AC i epics.md): etter hele kjøringen har hvert 62.100-selskap enten en lagret forklaring, en feil i run.step2, en telling under sin EmptyReason, en telling under nothing_to_explain eller ingen filing. Vis at summen går opp, med tallene fra run.step2.

(i) Hva kan gå galt, i docs/ai-log.md (Working style): skriveregelen ved avbrudd, kostnaden ved en full sending som feiler, og en tekst som slipper gjennom begge testene i hele kjøringen uten at noen leser den før 5.5.

Regler:
- Ingen modellkall uten mitt ja til taket. API-nøkkelen står bare i .env og skal aldri skrives ut, committes eller logges.
- Ingen dump slettes. Prøveradene (39, sample) og en eventuell backup i .local/ beholdes.
- seed:export skriver fortsatt WHERE false. Story 5.5 committer forklaringene.
- Hver rad i I/O-matrisen navngir testen som feiler når vernet fjernes, og rapporten viser hvert vern fjernet og testen som feilet.
- Rapporten lister hver endring specen ikke ba om, med utskriften som viser at den trengtes (handlingspunkt 6).
- Endres FR-52, FR-54 eller AD-7, endres PRD-en og den tekniske notatet i samme PR, med en (change)-linje i .memlog.md.
- Tester følger AGENTS.md «Testing».
- Full verifisering i rekkefølgen under «Testing» i AGENTS.md, med e2e i forgrunnen, én prosjekt om gangen.
- Commit i logiske steg. Ikke push før jeg sier fra.
```
*Changed:* the branch `story/4.3b-full-explanation-run` from `a128be7` and the draft spec, then checkpoint 1 with no code: the ten deferred entries owned by 4.3b routed, `{{antall}}`/`{{aar}}` measured over the templates of runs 234–252 with no model call (comment on #95), and `--plan --all` (run.step2 id 268). The BMAD session found three errors in the prompt: run 252 had 17 refusals, not 18; there are never four capital gaps; and the central estimate was off both ways.

**14:31**: the answers at checkpoint 1.
```
Fra meg: Svar på sjekkpunkt 1 for 4.3b. Review-sesjonen har sjekket run.step2 id 268 (plan: 10 371 selskaper, 4 632 med peer-gruppe, nothing_to_explain 59, rangord 287/172/72), id 252 (34 sendt, 17 lagret, altså 17 avvisninger), capitalGapOrder (kuttet ved RANK.length = 3, explanation-payload.ts:286), register.explanation (35 explained og 4 failed, alle sample) og kommentaren i #95. Rettelsene dine stemmer. Spørsmålet mitt om fire kapitalgap bygde på en feil antakelse.

1. Lengden: A. Høyst to styrker i payloaden, og prompten setter lengden per punkt. Tell hvor mange av de 4 632 gruppene den nye payloaden endrer (handlingspunkt 10). Du har 103; bekreft tallet i specen og si hvor det er lest.

2. {{antall}}/{{aar}}: A. Regelen beholdes, og mønsteret i prompten rettes så de bare står ved det første nøkkeltallet (R11). Testen fra P2 kjører mønsteret gjennom parseTemplate og phraseTest og holder det slik.

3. Tersklene: A, skrevet som tall. De samme 20: minst 18 av 19 sendte lagret. Kapitalutvalget: minst 19 av 20 lagret. Første forsøk rapporteres, men er ikke et krav. Skriv det i Spec Change Log (Meinich, 2026-11-29).

4. Tabellen: A, med disse tilleggene:
   - Migrasjonen nekter hvis det finnes en pending-rad, med en test.
   - markFailed filtrerer på sample, så en prøvekjøring aldri rører en rad fra hele kjøringen (R12).
   - Seeden eksporteres på nytt i samme PR og skal være byte-lik.
   - AGENTS.md, den tekniske notatet og alle andre steder som nevner pending eller nøkkelen i register.explanation, oppdateres. Endres AD-7, endres PRD-en og notatet i samme PR, med en (change)-linje i .memlog.md.

5. --retry-failed: A. En tapt batch eller en expired-forespørsel som sendes på nytt, regnes med i taket og betales ikke to ganger. Lag en test for det.

6. R5/R6 til Story 5.5, med en total telling av ordlagene i de lagrede tekstene fra hele kjøringen, og oppdater oppføringen i deferred-work.md. De tre bøyningene fra P3 legges inn nå, og vernet over nb.json og SLOT_FIELD_MEANINGS skal fortsatt gi en eksakt liste.

7. Delingen: én PR, men med denne rekkefølgen:
   1. maskineriet og testene;
   2. code review-steget i bmad-build, med rettelsene i egne commits;
   3. bekreftelseskjøringene: de samme 20, så kapitalutvalget;
   4. hele kjøringen;
   5. full verifisering;
   6. stopp før push.
   Endrer reviewet prompten eller payloaden, kjøres prøveutvalgene på nytt. Hver kjøring stopper ved --plan til jeg har sagt ja til taket, og --plan viser det målte, vektede sentrale overslaget ved siden av taket.

8. deferred-work.md:284 rettes til 4.3b, og PRICE_DATE flyttes til 2026-11-29, som du foreslår.

Skriv svarene inn som beslutninger, fyll ut matrisen, og legg specen frem for godkjenning før du skriver kode.
```
*Changed:* decisions 1–8 in the spec, the I/O matrix filled in, and the spec put forward for approval.

**14:41**: approved, with R16's criterion stated honestly, the migration guard read from its file, and two more matrix rows.
```
Fra meg: Godkjenn og fortsett, med disse tilleggene. Review-sesjonen har lest specen (17,4 kB, beslutning 1–8, matrisen med 17 rader, Spec Change Log 2026-11-29).

1. Beslutning 5: ja, slik du har skrevet den. Skriv også akseptkriteriet fra R16 ærlig, i Spec Change Log (Meinich, 2026-11-29) og i Story 4.3b i epics.md:
   - et resultat API-et fortsatt har, hentes alltid før noe sendes på nytt;
   - et resultat API-et ikke lenger har, føres som tapt med grunn i run.explain_batch og run.step2;
   - prisen for å sende på nytt regnes med i taket.
   «Never loses a paid request» kan ikke holdes for en batch der API-et har slettet resultatene.

2. Testen for migrasjonen: som foreslått, men testen henter vernet ut av migrasjonsfila med en fast markør og feiler hvis markøren mangler. Den skal feile hvis vernet fjernes fra migrasjonen, ikke bare hvis det fjernes fra testen.

3. To nye rader i matrisen, hver med en navngitt test:
   - Unntaket for utdaterte rader under den nye skriveregelen: i en full kjøring setter markFailed fortsatt en explained-rad fra hele kjøringen til failed, når selskapet ikke får tekst. Det er det navngitte unntaket fra regelen om at en failed-rad aldri overskriver en explained-rad.
   - Dekningen: i en kjøring havner hvert selskap i nøyaktig én telling: explained, failed, uendret, failed_unchanged, tom gruppe per EmptyReason, ingen peer-gruppe eller nothing_to_explain. Summen er lik subjects.

4. Sett specen til ready-for-dev. Implementer én oppgave om gangen i rekkefølgen i Tasks, med logiske commits. Stopp før første bekreftelseskjøring, og vis meg --plan-utskriften med taket og det målte, vektede sentrale overslaget. Ikke push.
```
*Changed:* the spec approved and the epic context recompiled (`22c6b66`); the new key, no pending status and `run.explain_batch` (`6e0ffad`), the write rule and batch record (`480ca70`), lost batches and expired requests (`64d1327`), `--retry-failed`, the measured central estimate and `PRICE_DATE` (`f9e7fde`), the refused file (`1791bdd`), two strengths (`6b8c4a2`), the prompt's length and pattern (`6182e1b`), the inflections (`87967e1`) and the docs (`efa62e2`, `7a5fe07`, `656f922`, `925197a`); the code review's twelve fixes, each its own commit (`312e78b`, `0664271` … `da8c01c`), and its triage log (`693c1e1`); stopped at `--plan` (run.step2 id 459).

**16:10**: yes to the same 20's ceiling, $0.0714, with R13 to 5.5 and the thresholds counted from the run record.
```
Fra meg: Ja til taket på $0,0714. Kjør pnpm explain --sample 20 --max-usd 0.08. Review-sesjonen har sjekket:
- run.step2 id 459: taket, og at det sentrale overslaget bruker CENTRAL i scripts/explain/plan.ts (582 og 1 244 utdata-tokens);
- at migrasjonen 20261129120000_explanation_write_rule.sql er lik constrainten i databasen;
- at det er 2 785 dokumenter og 5 556 kolonner, og at dumpene under .local/ er urørt;
- at de 39 prøveradene er der (35 explained, 4 failed).

R13: A. Før det i deferred-work.md med eier 5.5. Ta med at lasteren holder tilbake en rad med annen digest og skriver grunnen til stderr, så det ikke er en stille fallback.

Ett tillegg: terskelen (minst 18 av 19 lagret) telles fra denne kjøringens counts i run.step2 (explained og failed_reasons), ikke fra radene i register.explanation. Feiler et selskap nå, blir den gamle raden fra 4.3a stående som explained under den gamle prompt-hashen. Da ville tabellen vist bedre resultat enn kjøringen faktisk ga. Skriv det i specen der tersklene står, og bruk det samme for kapitalprøven.

Om slettingen: neste gang tar du dokumentradene ut og inn igjen bare med pnpm seed og pnpm restore:documents, slik steg 3 og 7 i verifiseringen sier. Spør meg før noe annet sletter rader i databasen. Før det i sesjonsfila slik det skjedde.

Etter kjøringen: rapporter attempts, hvor mange som ble godkjent på første forsøk, explained og failed per grunn, og kostnaden. Totaler bare. Stopp før kapitalprøven og vis meg --plan for den.
```
*Changed:* the threshold rule, R13 and the session file (`9a72fb8`); confirmation run 460 (19 and 1 sent, 19 explained, $0.0054) in the spec (`9c12ba5`); the capital sample's `--plan` (id 461).

**16:24**: yes to the capital sample's ceiling, $0.0724.
```
Fra meg: Ja til taket på $0,0724. Kjør pnpm explain --sample-capital 20 --max-usd 0.08.

Review-sesjonen har lest run.step2 id 460:
- attempts [19, 1], 19 explained, 0 failed, ingen failure_reasons;
- 70 777 tokens inn og 7 614 ut, altså $0,0054;
- terskelen på 18 av 19 er nådd.
I id 461 er ett selskap uendret, og taket er 3 × $0,0241.

1. Ja: tell explained + unchanged i kjøring 461 mot 20. Selskapet som er uendret, ble lagret i kjøring 460 med samme digest, modell og prompt. Skriv regelen i specen der tersklene står, og la nevneren være 20.

2. Ja: det høye overslaget for utdata skal aldri være lavere enn det som er målt per payloadtype. Gjør det i en egen commit etter kapitalprøven, men før --plan --all. Legg til en test som feiler hvis det høye overslaget ligger under CENTRAL for en av payloadtypene.

3. Før «bedre enn 100 % av …» i deferred-work.md med eier Story 5.5, som en del av gjennomgangen av 30 tekster. Motoren regner riktig, men formuleringen leses rart når selskapet er best.

Rapporter deretter attempts, hvor mange som ble godkjent på første forsøk, explained, unchanged og failed per grunn, og kostnaden. Bare totaler. Stopp før --plan --all.
```
*Changed:* the capital threshold counting the unchanged row, «bedre enn 100 %» to 5.5 (`1ba25f6`); capital run 462 (19, 3 and 1 sent, 19 explained and 1 unchanged, $0.0094) in the spec (`262f1ff`); the high estimate never below the central (`206a7e9`).

**16:42**: «1 dag» fixed before the full run.
```
Fra meg: Kapitalprøven er godkjent. Review-sesjonen har lest run.step2 id 462: attempts [19, 3, 1], 19 explained, 1 unchanged, 0 failed. 90 591 tokens inn og 19 624 ut gir $0,0094. Sammen med kjøring 460 kostet bekreftelsene $0,0148.

«Kundefordringsdagene er 1 dager»: rett dette nå, i 4.3b, før --plan --all. Ikke send det videre til 4.4 eller 5.5.
Grunnen: analysisDigest i src/analysis/explanation-payload.ts regner digesten med teksten i hver slot. Retter vi formatDays (src/engine/format.ts:198) etter den fulle kjøringen, får alle selskaper med en dagverdi på ±1 en ny digest, lasteren holder tilbake tekstene deres, og de må sendes på nytt. Feilen står også på siden i dag.

1. Tell først, i en --plan-kjøring uten skriving utover posten: hvor mange selskaper har en dag-slot med tekst «1 dager» eller «−1 dager»? Rapporter bare totalene.
2. Lag én commit som retter formatDays til «1 dag» og «−1 dag». Tallleseren (src/explanation/number-parser.ts) må lære enheten «dag», og format.ts skal fortsatt være fasiten for den (test/explanation/format-coverage.test.ts). Dette svekker ikke figurtesten. Legg til et known-good-tilfelle med «1 dag». Vis at testen feiler når vernet er fjernet. Kjør enhetstestene og e2e-testene for chromium som berører dager.
3. Før rettingen i Spec Change Log (Meinich, 2026-11-29), med grunnen ovenfor.
4. Kjør pnpm explain --plan --all. Rapporter:
   - subjects, with_peer_group, nothing_to_explain og tomme grupper per grunn;
   - would send, unchanged og stale_failed;
   - størrelsen på batchen;
   - det sentrale, det høye og taket for én sending og over tre forsøk.
   Stopp der. Den fulle kjøringen starter ikke før jeg har sagt ja til taket.
```
*Changed:* `formatDays` writes the singular for ±1 and the number reader reads «dag» (`209a497`), measured first and recorded in the Spec Change Log (`502a50f`); `--plan --all` (run.step2 id 463, ceiling $17.2029 over three attempts).

**18:00**: the human's yes to the full run's ceiling.
```
ja kjør
```
*Changed:* full run 464 (4 573, 685 and 420 sent; 4 257 explained, 316 failed; $1.6383) in the spec (`31012c4`) and the README (`e4bdeb7`).

**21:10**: the 316 failed rows stay, and the rows copied around full verification.
```
Fra meg: Review-sesjonen har lest run.step2 id 463 og 464, register.explanation, run.explain_batch og .local/explain-refused/run-464.jsonl:
- forsøkene var [4573, 685, 420]; 4 257 explained og 316 failed;
- feilgrunnene summerer til 316;
- 20 247 945 tokens inn og 2 503 766 ut, altså $1,6383;
- dekningen går opp: 4 257 + 316 + 3 724 + 59 + 2 015 = 10 371;
- 252 avviste maler er skrevet og 64 fra det merkede settet bare talt, til sammen 316, uten orgnr;
- alle 8 batchene er hentet inn.

1. Kopien: ja, slik du foreslår, med disse tilleggene:
   - Rett før steg 3 dumper du dataene i register.explanation og run.explain_batch til en ny mappe, .local/explanation-run-4.3b/. Den mappa skal aldri slettes, og du nevner den i sesjonsfila.
   - Ta også med antall og en md5 over radene, sortert på (orgnr, sample), for begge tabellene.
   - Etter steg 7 (pnpm restore:documents) legger du radene inn igjen som derive med INSERT.
   - Sammenlign deretter antall og md5.
   - Kjør pnpm explain --plan --all. Den sender ingenting og skriver bare posten. Forvent unchanged 4 257, failed_unchanged 316 og would send 0.
   - Avviker noe, stopper du og rapporterer. Rapporter bare totalene.

2. De 316: la dem stå som failed. Ingen --retry-failed. 93 % etter tre forsøk er det målte resultatet for 4.3b, og det står slik i specen.
   Før dette i deferred-work.md med eier Story 4.4: 239 av de 316 feilet bare på required_slot_missing for {{mangler.dokument}}. Merknaden er en fast tekst. Etter «rules before model» kan kortet sette den inn selv, deterministisk, og R14 kan slutte å kreve den i malen. 4.4 avgjør dette, og 5.5 kjører i så fall teksten på nytt med den nye prompten.

3. Kjør så full verifisering i rekkefølgen i AGENTS.md, med kopien rundt steg 3 og 7 som over. Stopp før push og vis meg utkastet til PR-en.
```
*Changed:* the note to Story 4.4 (`b6de4ba`), the resolved deferred entries (`55835a3`), AD-7 and FR-52 (`40651f5`), the AI log (`82a474d`), and full verification with the copy in `.local/explanation-run-4.3b/`, count and md5 matching after the rows went back, and `--plan --all` sending nothing (run.step2 id 486) (`6433594`); the PR draft.

**2026-11-30 17:16**: the credits corrected before the PR.
```
Fra meg: Review-sesjonen har sjekket utkastet mot databasen og branchen:
- register.explanation: full 4 257/316, prøver 38/1;
- run.explain_batch: 8 batcher;
- dokumentradene: 2 785 dokumenter og 5 556 kolonner;
- manifestet i .local/explanation-run-4.3b/: 4 612 og 8 rader, med md5;
- run.step2 id 486: unchanged 4 257, failed_unchanged 316, ingenting sendt;
- id 485 er derive fra restore:documents;
- specen står på in-review og storyen på review.
Tallene i utkastet stemmer.

Rett to ting i PR-teksten og i sesjonsfila (AGENTS.md: hvert funn krediteres den som gjorde det), i én commit:

1. «Corrections to the starting prompt, checked by the review session» står feil vei. Skriv: found by the BMAD session in the review session's starting prompt, confirmed by the review session.

2. Krediter disse funnene til review-sesjonen, hvert på én linje:
   - «1 dag» ble rettet før den fulle kjøringen fordi analysisDigest tar med teksten i hver slot. En senere retting ville gjort de lagrede tekstene til de berørte selskapene utdaterte.
   - Tersklene telles fra posten i run.step2: en rad som feilet i en bekreftelseskjøring, ville ellers latt 4.3a-raden stå som explained. Du hadde sagt at R13 ikke rammet noen kjøring i 4.3b.
   - Ved godkjenningen av specen: radene for unntaket for utdaterte rader og for dekningen, og at testen for migrasjonen henter vernet ut av migrasjonsfila med en markør.
   - Etter den fulle kjøringen: merknaden settes inn av kortet etter «rules before model» (4.4), og beviset med --plan --all etter at radene var lagt inn igjen (id 486).

Deretter: kjør sesjonslogg-skillen, push branchen og opprett PR-en med den rettede teksten. Rapporter PR-nummeret og CI-kjøringen. Ikke merge.
```
*Changed:* the starting prompt's corrections credited to the BMAD session and four findings to the review session, in the session file and the PR text (`402b5c1`); the session log (`d2bca63`); the branch pushed and PR #97 opened.

### Prompts to the review session

- `gi prompt for 4.3b` (2026-11-29 14:14): the review session read Story 4.3b in `epics.md`, the deferred entries owned by 4.3b and the comments on #95, and drafted the 14:16 prompt. One of its claims was wrong: four capital gaps (there are at most three). The prompt also pointed to the comments on #95 for the count of refusals in run 252; the 18 there came from the Story 4.3a session (its #95 comment and `spec-4-3a-the-phrase-test.md`), and run 252 had 17. This entry first credited both errors to the review session's prompt; the Epic 4 retrospective (action 9) found that, and the review session corrected it.
- The BMAD session's checkpoint 1 (2026-11-29 14:29): the review session checked run.step2 ids 252 and 268, `capitalGapOrder` and `register.explanation`, acknowledged both errors, and drafted the 14:31 prompt.
- The BMAD session's spec for approval (2026-11-29 14:38): the review session read the spec, recommended stating R16's criterion as the API allows, reading the migration guard from its file by a marker, and adding rows for the stale-row exception and for coverage, and drafted the 14:41 prompt.
- The BMAD session's stop before the first sample run (2026-11-29 16:09): the review session read run.step2 id 459, `CENTRAL`, the migration against the database, the document counts and the sample rows, found that a failed confirmation-run company would leave its 4.3a row explained, so the thresholds had to be counted from the run record, and drafted the 16:10 prompt.
- The BMAD session's report on run 460 (2026-11-29 16:23): the review session read runs 460 and 461 and drafted the 16:24 prompt.
- The BMAD session's report on run 462 (2026-11-29 16:41): the review session read run 462, found that `analysisDigest` takes each slot's text, so «1 dager» had to be fixed before the full run, and drafted the 16:42 prompt.
- The BMAD session's report on the full run (2026-11-29 21:09): the review session read runs 463 and 464, `run.explain_batch` and the refused file, checked the cost and coverage, proposed the copy with count and md5 and the `--plan --all` proof, and the note placed by the card by "rules before model", and drafted the 21:10 prompt.
- The BMAD session's PR draft (2026-11-30 17:15): the review session checked it against the database and the branch, found the starting prompt's corrections credited the wrong way and four of its own findings not credited, and drafted the 17:16 prompt.
- The BMAD session's report on PR #97 (2026-11-30 17:19): the review session found its own 4.3a session log and the BMAD session's 4.3b log both numbered 942, and renumbered its own after the merge.
- `lag review-utkast` (2026-11-30 17:19): the review session read the migration, the write rule, the batch recovery, the model client, the cost plan and the tests on the branch, and drafted the review with five line comments.
- `post review` (2026-11-30 17:32): the review session posted it on `d2bca63`, with CI green.
- `merget` (2026-11-30 17:35): the review session reset `main`, deleted the branch, set the spec and the story to `done`, put the review's P1–P5 in the spec's triage log and P3 and P4 in `deferred-work.md`, added the Merge section to the session file (`85eb8d9`), and wrote this section.

### Result

`register.explanation` is keyed `(orgnr, sample)` with no pending status, and every sent batch is recorded in `run.explain_batch` before the wait, so an interrupted run's batch is collected first and a lost one is recorded and sent again. A failed row is sent again only with `--retry-failed`, and the texts refused at their last attempt go to a gitignored file without orgnr. Both confirmation samples met their thresholds, and the full run explained 4 257 of the 4 573 companies with a peer group and something to explain (93 %); 239 of the 316 failures lacked only the fixed note, which goes to Story 4.4. The model calls of the story cost $1.6531. PR #97 was merged on 2026-11-30 as `962d043` and closed #95.

### Checks before merging

- CI green on `d2bca63` (run 46471742482). The run on `402b5c1` was cancelled by the next push.
- The review session's review with five line comments, no change asked for before merge: https://github.com/IBE160-2026/G97-meinich/pull/97#pullrequestreview-6117213923

## Story 4.4: the explanation card (#98, PR #99)

Every `Fra meg:` prompt below was drafted by the review session and pasted by the human, who made the decisions in it. The BMAD session started a new transcript with `/clear` before the first prompt.

### Prompts to the BMAD session

**2026-11-30 17:47**: the prompt that opened the story.
```
Fra meg:

/bmad-build Story 4.4: «The explanation card» (epics.md, Story 4.4, linje 2492–2532). Det finnes ikke noe issue ennå. Opprett et som navngir storyen og FR-52, og lag branchen story/4.4-explanation-card fra origin/main (886ef3a).

Stopp ved sjekkpunktet før du endrer kode eller data. Les tallene og påstandene nedenfor selv, og si fra hvis noe ikke stemmer. Jeg har dem fra kildene som er nevnt.

(a) Utsatt arbeid. deferred-work.md har fem åpne oppføringer med 4.4 som eier (linje 278, 288, 328, 468 og 478):
- kortet leser bare `not sample`, med en test som feiler når betingelsen fjernes;
- om en varekostnadsandel på 0 % er en styrke (NEVER_STRENGTH i src/analysis/oversikt-cards.ts);
- stor forbokstav når en slot står først i teksten eller etter «.», «!» eller «?», med en upperFirst ved siden av lowerFirst i src/engine/format.ts;
- merknaden {{mangler.dokument}}: kortet setter den inn selv, etter «rules before model»;
- R14 endres i så fall med egne known-bad- og known-good-tilfeller, og kortet viser alltid merknaden når payloaden har en.
Søk også etter «4.4» ellers i fila. For hver oppføring: tas den inn, eller flyttes den til en navngitt story, og hvorfor?

(b) Utdaterte tekster. Etter Story 4.3b har den lokale databasen 4 257 explained og 316 failed rader fra hele kjøringen (run.step2 id 464 og 486). analysisDigest (src/analysis/explanation-payload.ts) regner digesten med teksten i hver slot. Enhver endring i payloaden eller slot-tekstene gir de berørte selskapene ny digest, og da skjules tekstene deres.
- For hvert forslag som endrer payloaden (særlig NEVER_STRENGTH): tell først, med --plan og uten modellkall, hvor mange lagrede tekster som blir utdaterte. Rapporter bare totaler.
- Ny tekst krever en ny kjøring med modellen. Den hører til 5.5, ikke 4.4, med mindre du foreslår noe annet med en begrunnelse.

(c) Merknaden. 3 951 av de 4 257 lagrede malene har allerede {{mangler.dokument}}. Hvis kortet skal sette inn merknaden selv:
- hvordan unngår du at den står to ganger i de lagrede malene?
- hva skjer med de 239 som feilet bare på merknaden?
Foreslå enten (A) at kortet setter inn merknaden bare når malen mangler slotten, eller (B) at regelen endres i 5.5 sammen med en ny prompt og kortet ikke endres nå. Si hva hver løsning betyr for frasetesten.

(d) Visningen i request-pathen (AD-13):
- Kortet viser en tekst bare når digesten stemmer med standardanalysen for selskapet og datasettet.
- Mitt forslag: kjør også figureTest og phraseTest i request-pathen før teksten vises. Begge er rene og raske. En rad som feiler, vises som «Det finnes ingen lagret forklaring …», og grunnen logges gjennom src/logger.ts uten orgnr, så det ikke blir en stille fallback. Si om du er uenig, og hva det koster i tid mot NFR1.
- Hver slot fylles på serveren. Klienten får bare den ferdige teksten og «Les mer». Payload-skanningen i e2e skal fortsatt bestå.

(e) Lenkene. «Every figure in the text is a link to its calculation» (Story 3.7): Story 3.7 ga en forklaring bare til kronebeløp.
- Lag en tabell over hvert slot-felt (egen, median, beste, plassering, gap, retning, rang, antall, aar, mangler.dokument) med lenkemål: en eksisterende forklaring, en rad i nøkkeltalltabellen, eller ingen lenke, med grunn.
- Foreslå formuleringen av AC-en hvis den ikke kan holdes som skrevet. Det skal stå i Spec Change Log og i epics.md.

(f) E2e. Seeden har ingen forklaringer før 5.5 (seed:export skriver WHERE false). Foreslå hvordan tilstanden med tekst testes i CI uten modellkall. For eksempel kan e2e/synthetic-documents.spec.ts legge inn en håndskrevet mal for sitt syntetiske selskap, med digesten regnet ut av den samme koden som request-pathen bruker. Da kommer det ingen fjerde spec som committer rader, og AGENTS.md trenger bare en setning om dette. Si om du har en bedre måte.

(g) De andre AC-ene, hver med en test som feiler når vernet fjernes:
- når peer-gruppen er justert, skjules teksten, «Tilbakestill» beholder andel og multippel, og fokus flyttes til overskriften;
- tilstanden «nothing_to_explain»: samme tekst som når ingen forklaring er lagret, eller en egen. Foreslå;
- ✦ er aria-hidden, og «KI-generert» leses én gang;
- bredden 375 og 320 px, «Les mer» minst 24 × 24 px;
- veksten i payload etter gzip per fane mot main. Over 30 kB legges frem for meg.
Les UX-DR6, 14, 33, 40, 52, 65 og 66 i epics.md og EXPERIENCE.md/DESIGN.md under _bmad-output/planning-artifacts/ux-designs/.

(h) Lokale data og verifisering. Full verifisering kjører pnpm seed, som tømmer register.explanation. Bruk prosedyren fra 4.3b: kopien i .local/explanation-run-4.3b/ (manifest med antall og md5) legges inn igjen som derive med INSERT etter steg 7. Sammenlign antall og md5, og bekreft med --plan --all at ingenting ville blitt sendt. Med payload-endringer etter (b) blir tallene for «unchanged» andre. Forutsi dem først, og forklar avviket.

Regler:
- Ingen modellkall i denne storyen. API-nøkkelen trengs ikke og skal ikke brukes.
- Ingen rader slettes utenom pnpm seed og pnpm restore:documents. Spør meg før noe annet sletter rader. Ingen dump slettes.
- Blinding: ingen tekst, klassifisering eller orgnr for de 845 selskapene i analysis/labelled-set/document-run.json i terminalen, specen, PR-en, AI-loggen, skjermbilder eller noen committet fil. Demo A (922425620) og B (912159329) er ikke med i settet. Tekstene deres kan vises.
- seed:export skriver fortsatt WHERE false. 5.5 committer forklaringene.
- Hver rad i I/O-matrisen navngir testen som feiler når vernet fjernes, og rapporten viser hvert vern fjernet og testen som feilet.
- Rapporten lister hver endring specen ikke ba om, med utskriften som viser at den trengtes.
- Endres FR-52, AD-7 eller AD-13, endres PRD-en, det tekniske notatet og epics.md i samme PR, med en (change)-linje i .memlog.md.
- Tester følger AGENTS.md «Testing». Siden skal fungere ned til 320 px.
- Full verifisering i rekkefølgen i AGENTS.md, med e2e i forgrunnen, ett prosjekt om gangen.
- Commit i logiske steg. Ikke push før jeg sier fra.
```
*Changed:* issue #98, the branch `story/4.4-explanation-card` from `886ef3a` and the draft spec; checkpoint 1 with no code: the five deferred entries owned by 4.4 routed, `vare` at 0 % measured (49 analyses with a new digest, 47 stored texts hidden), the note's counts, the link table, the request-path tests timed (0.6 ms and 16 ms median), all with no model call.

**18:06**: the answers at checkpoint 1.
```
Fra meg: Svar på sjekkpunkt 1 for 4.4. Review-sesjonen har sjekket:
- issue #98;
- deferred-work.md linje 232 (AiMark) og linje 404 (eier 5.5);
- AD-7 «Display» i technical-note-architecture.md, linje 138, mot UX-DR52 i epics.md, linje 304.
Tallene dine stemmer med det jeg har sett i run.step2 id 464 og 486.

1. 0 % varer: ingen endring i 4.4. Flytt oppføringen til 5.5, før den nye kjøringen, med tallene dine: 49 analyser med ny digest og 47 lagrede tekster som ville blitt skjult.
2. Merknaden: (B). Plasseringen i kortet, endringen i R14 og den nye prompten tas samlet i 5.5, med known-bad- og known-good-tilfeller. Oppdater oppføringene på linje 468 og 478 med begrunnelsen din: med phraseTest i request-pathen kan en mal uten merknaden aldri vises.
3. Justert gruppe uten en gyldig standardtekst: vis setningen om at ingen forklaring er lagret. Det samme gjelder når standardteksten finnes, men feiler testene i request-pathen. Lag en test for hvert av de to tilfellene.
4. nothing_to_explain: ja, en egen setning, «Analysen mot standard peer-gruppe har ingen gap og ingen styrke å forklare.» Legg den i nb.json og lag en test.
5. Lenkene: ja, som i tabellen din. Hver lenke bygges med AnalysisLink/useAnalysisUrl, så ingen ny «/analyse/»-streng kommer utenfor src/url/analysis-state.ts (test/url-module-boundary.test.ts). Lag en test som går over hver rad i tabellen. Ingen lenke får ✦. Formuleringen føres i Spec Change Log, epics.md og FR-52, med en (change)-linje.
6. figureTest og phraseTest i request-pathen: ja, med hendelsen analysis.explanationWithheld og et lukket reason-felt, uten orgnr (test/logger.test.ts).
7. E2e: ja. Oppdater også AGENTS.md der de tre specene som committer rader står beskrevet: synthetic-documents.spec.ts committer nå også en forklaringsrad for sitt syntetiske selskap. Den fjernes med kaskaden før og etter, og i global setup.
8. AD-7: ja. Rett det i technical-note-architecture.md og epics.md slik at det stemmer med FR-52 og UX-DR52, med en (change)-linje.

AiMark: bruk den i kortet i stedet for å lage et eget ✦-tegn. Den gjør allerede det AC-en krever (aria-hidden ✦ og «KI-generert» én gang). Flytt Mark ut av peer-card.tsx og fjern bare det som fortsatt ikke brukes etter det. Er det en grunn til ikke å bruke AiMark, så si den.

Specens lengde: godtatt, og den holdes samlet.

(h): forvent 0 som sendes, 4 257 uendrede og 316 failed_unchanged, siden 4.4 ikke endrer payloaden.

Før svarene inn som beslutninger og legg specen frem for godkjenning.
```
*Changed:* decisions 1–11 in the spec: `vare` and the note to Story 5.5, the no-text sentence for an adjusted group without a valid text, the `nothing_to_explain` sentence, the link table, both tests in the request path with `analysis.explanationWithheld`, the synthetic explanation row, AD-7 corrected and `AiMark` reused; the spec put forward for approval.

**18:08**: approved, with the links under the clamped text and what the hero's and capital card's links do.
```
Fra meg: Godkjenn og fortsett, med ett tillegg. Review-sesjonen har lest specen: 19,2 kB, beslutning 1–11 og 19 rader i matrisen.

Tillegg: lenkene i den kuttede teksten. Når teksten er kuttet til to linjer, kan lenkene i den skjulte delen fortsatt nås med Tab. Da havner fokus på noe som ikke synes (WCAG 2.4.7 og 2.4.3). Velg én av to løsninger og før den i specen:
- den skjulte delen er inert så lenge teksten er kuttet;
- eller teksten utvides når fokus går inn i den.
Legg til en rad i matrisen med en e2e-test (chromium, på det syntetiske selskapet) som tabber gjennom kortet mens teksten er kuttet. Testen skal feile når vernet fjernes. Skriv også i beslutning 5 hva lenkene til hero-prov-trigger og card-capital-prov-trigger gjør: flytter de fokus, eller åpner de drill-downen? Målet må få synlig fokus ved 320 px.

Sett deretter specen til ready-for-dev og implementer én oppgave om gangen i rekkefølgen i Tasks, med logiske commits. Kjør code review-steget i bmad-build, med rettelsene i egne commits og triage i specen. Deretter full verifisering i rekkefølgen i AGENTS.md, med prosedyren for radene fra (h) rundt steg 3 og 7. Rapporter veksten i payload etter gzip per fane mot main. Stopp før push og vis meg resultatet og PR-utkastet. Ingen modellkall.
```
*Changed:* decision 12 (focus entering the text expands it) and its matrix row; the spec approved (`013dcb3`, `bafd591`); `upperFirst` and `fillParts` (`2cc3e25`, `311c5f9`), the read (`706e225`), the card's view and its link table (`ec712d0`, `10138b7`), the closed log reason (`ca285a6`), `AiMark` (`4e1959f`), the fragments and focus (`b83ed0f`, `5bdd587`), the card on Oversikt (`b802fc9`), the e2e (`bd94d3d`, `20e1d98`), the implementation notes (`bb1e328`, `7651479`); the code review's triage R1–R22 (`67170c1`) and its fixes, each its own commit (`e5b207f` … `2199e4d`); the docs (`bfc098f`); full verification at `2199e4d` with the explanation rows copied and put back (`59959da`). Stopped before two steps: the e2e guards on fresh builds, after the implementation subagent reported that its script had not rebuilt after restoring a guard, and the payload against `main`.

**19:49**: yes to both, one at a time in the foreground.
```
Fra meg: Ja til begge, én om gangen i forgrunnen. Review-sesjonen har sjekket:
- branchen: 27 commits etter 886ef3a, ren, 59959da;
- run.step2 id 528: 4 257 uendrede, 316 failed_unchanged, 0 sendt;
- register.explanation: full 4 257/316, prøver 38/1;
- run.explain_batch: 8 batcher;
- register.document: 2 785;
- specen står på in-review.

1. Vernene i e2e:
   - Start med pnpm build og en kontrollkjøring av de berørte specene. Alle skal bestå.
   - For hvert vern: fjern det, bygg, kjør testen og vis at den feiler. Sett vernet tilbake, sjekk at git diff er tom, bygg og vis at testen består igjen.
   - Bare ett vern skal være fjernet om gangen.
   - Får du for lite minne, kjør vernene i mindre grupper. Ikke kjør dem parallelt.
   - Rapporter per rad: vernet, utdraget fra testen som feilet, og kontrollen etter at vernet er satt tilbake.
   - Består en test med vernet fjernet, er det et funn. Stopp og vis meg det.
   - Før i sesjonsfila at feilen i skriptet til implementeringsagenten ble funnet av BMAD-sesjonen selv, og at e2e-bevisene fra første runde ble forkastet.

2. Payload:
   - Lag en worktree av origin/main (886ef3a) utenfor repoet, kjør pnpm install --frozen-lockfile og pnpm build der. Ikke oppdater pnpm.
   - Mål gzip-størrelsen per fane (oversikt, peers, nokkeltall, verdi) for demo A og B. Bruk den samme lokale databasen og én server om gangen.
   - Bygg så branchen og mål det samme.
   - Rapporter en tabell med main, branch og vekst per fane og selskap.
   - Over 30 kB på en fane: stopp og legg det frem.
   - Fjern worktreen med git worktree remove når målingen er ferdig, og si fra at du har gjort det.

3. Etterpå: legg tallene inn i specen og PR-utkastet i stedet for TODO-ene, og sjekk at radene i register.explanation fortsatt er 4 612 med samme md5. Stopp før push og vis meg PR-utkastet.
```
*Changed:* the e2e guards run again on fresh builds, every one failing with its guard removed and passing when restored, and the payload growth against `main` in a worktree (largest +2 034 bytes gzip, demo A's Oversikt), both in the spec and the session file (`f0a2c2d`); the session log (`f0d8dfb`). The BMAD session corrected the prompt: the script's fault was reported by the implementation subagent itself, not found by the BMAD session.

**21:14**: the payload checklist item corrected, then push and the PR.
```
Fra meg: Review-sesjonen har sjekket rapporten og fant at den stemmer:
- branchen står på f0d8dfb, og f0a2c2d endrer bare specen og sesjonsfila;
- bare hovedworktreen er igjen, og C:\Dev\ibe160-main-886ef3a er borte;
- register.explanation har 4 257/316 fra hele kjøringen og 38/1 fra prøvene, 4 612 til sammen, som i .local/explanation-run-4.3b/manifest.json;
- run.explain_batch har 8 batcher, og siste run.step2 er 528;
- PR-utkastet har ingen TODO, og tallene stemmer med specen.
Krediteringen er riktig: det var implementeringsagenten som rapporterte feilen i skriptet.

Én rettelse før push: sjekklistepunktet på linje 178 i specen sier «for demo A and the synthetic subject», men målingen gjaldt demo A og B. Rett punktet så det sier det som ble målt. Skriv én setning om hvorfor B ble brukt i stedet for det syntetiske selskapet: begge demoselskapene har en lagret tekst i den lokale databasen. Commit det som en egen liten commit.

Push deretter branchen og opprett PR-en med pr-4-4.md som tekst. Rapporter PR-nummeret og CI-kjøringen, men ikke merge.
```
*Changed:* the checklist names demo A and B (`73863d7`); the branch pushed and PR #99 opened.

**21:16**: the session file brought up to date before the review.
```
Fra meg: Review-sesjonen har sjekket at PR #99 står på 73863d7, at CI-kjøring 46514716696 går på samme commit, og at 73863d7 bare endrer én linje i specen.

Oppdater sesjonsfila nå, i én liten commit:
- Lenk PR #99 og issue #98.
- Erstatt «The PR, not pushed» under «Open» med det som faktisk står åpent: reviewen og merge.
- Før inn 73863d7 blant commitene.

Push. Det er greit at den kjørende CI-en blir avbrutt. Rapporter den nye committen, CI-kjøringen og hvilket resultat den fikk når den er ferdig. Ikke merge.
```
*Changed:* the session file links PR #99 and issue #98 and lists what is open (`142caf3`).

### Prompts to the review session

- `gi prompt for 4.4` (2026-11-30 17:39): the review session read Story 4.4 in `epics.md`, the deferred entries owned by 4.4, `analysisDigest` and run.step2 ids 464 and 486, and drafted the 17:47 prompt.
- The BMAD session's checkpoint 1 (2026-11-30 18:06): the review session checked issue #98, the deferred entries and AD-7 against UX-DR52, recommended keeping the payload unchanged in 4.4 so no stored text goes stale, option B for the note, and reusing `AiMark`, and drafted the 18:06 prompt.
- The BMAD session's spec for approval (2026-11-30 18:08): the review session read the spec, found that links in the clamped text could take focus while hidden (WCAG 2.4.3, 2.4.7), and drafted the 18:08 prompt.
- The BMAD session's report before push (2026-11-30 19:48): the review session checked the branch, run.step2 id 528, `register.explanation`, `run.explain_batch` and the document count, and drafted the 19:49 prompt. It credited the script's fault to the BMAD session, which the BMAD session corrected.
- The BMAD session's report with the guards and the payload (2026-11-30 21:13): the review session checked the branch, the worktree, the rows against the manifest in `.local/explanation-run-4.3b/` and the PR draft, found the checklist item naming the synthetic subject instead of demo B, and drafted the 21:14 prompt.
- The BMAD session's report on PR #99 (2026-11-30 21:16): the review session checked the PR, the CI run and `73863d7`, and drafted the 21:16 prompt.
- `lag review-utkast` (2026-11-30 21:19): the review session read the read, the card's view, the filling, the logger, the links and the page on the branch, and drafted the review with five line comments. Two of them repeat R12 and R13 of the BMAD session's own review, which the review session had not read.
- A message queued while the review session drafted the review (2026-11-30 21:19), the BMAD session's report passed on by the human: «Commit 142caf3 er pushet til PR #99. CI-kjøring 46515032157 (https://github.com/IBE160-2026/G97-meinich/actions/runs/46515032157) går på den, og jeg melder resultatet når den er ferdig.» The review session checked the run's state and kept the draft unposted until CI was green.
- `post review` (2026-12-01 18:41): the review session posted it on `142caf3`, with CI green.
- `merget` (2026-12-01 18:43): the review session reset `main`, deleted the branch, set the spec and the story to `done`, put the review's P1–P5 in the spec's triage log and P1 and P3 in `deferred-work.md`, added the Merge section to the session file (`461bd59`), and wrote this section.

### Result

Oversikt shows the stored explanation of Story 4.3b's full run beside the standard peer group, only when the figure test and the phrase test pass against the default analysis computed now; every other case reads a fixed sentence, and a withheld row logs its reason from a closed set with no orgnr. Each number links to where the page shows it and only moves focus. The note and `vare` at 0 % go to Story 5.5 with the new prompt. No model call was made. PR #99 was merged on 2026-12-01 as `46d31ef` and closed #98.

### Checks before merging

- CI green on `142caf3` (run 46515032157). The run on `73863d7` was cancelled by the next push.
- The review session's review with five line comments, no change asked for before merge: https://github.com/IBE160-2026/G97-meinich/pull/99#pullrequestreview-6137693786

## Epic 4 retrospective (commits on `main`)

Both `Fra meg:` prompts below were drafted by the review session and pasted by the human, who made the decisions in them. The BMAD session started a new transcript with `/clear` before the first. The retrospective is documentation and went straight to `main`; the BMAD session committed it locally, and the review session pushed it without the local log commits, which gave the commits new hashes.

### Prompts to the BMAD session

**2026-12-01 18:49**: the prompt that opened the retrospective.
```
Fra meg:

/bmad-retrospective Epic 4: «Understand the gaps — the explanation» (epics.md, linje 2341–2532). Retroen er dokumentasjon og committes rett på main. Det trengs ingen branch.

Tallene og påstandene nedenfor er hentet fra kildene som er nevnt. Sjekk dem selv, og si fra hvis noe ikke stemmer.

Grunnlag:
- Storyene og PR-ene (gh pr list --state merged):
  - 4.1: PR #91, merget 2026-11-27.
  - 4.2: PR #93, 2026-11-28.
  - 4.3a: PR #96, 2026-11-29.
  - 4.3b: PR #97, 2026-11-30.
  - 4.4: PR #99, 2026-12-01.
  - Alle står som done i sprint-status.yaml. Epic-4 står som in-progress, og epic-4-retrospective som optional.
- Til hver story finnes en spec under _bmad-output/implementation-artifacts/, en sesjonsfil i docs/ai-sessions/ og en seksjon i docs/ai-prompts.md. Reviewene fra review-sesjonen ligger på PR-ene, og triagen står i specens Review Triage Log.
- Forrige retro: _bmad-output/implementation-artifacts/epic-3-retro-2026-11-22.md. Gå gjennom handlingspunktene derfra og i action_items i sprint-status.yaml: hvilke ble fulgt i Epic 4, og hvilke ble det ikke? Bruk bevis, ikke inntrykk.

Det retroen skal dekke:
1. PRD-drift (krav i AGENTS.md):
   - Gå gjennom FR-ene som Epic 4 dekker i epics.md sitt coverage map, FR for FR, mot koden på main (46d31ef eller nyere).
   - Gjelder minst FR-52, FR-53 og FR-54, og AD-7 og AD-13 i det tekniske notatet.
   - Rett avvik i PRD-en med en (change)-linje i .memlog.md, og i det tekniske notatet og epics.md, i samme commit som retroen.
2. Utsatt arbeid:
   - Tell oppføringene i deferred-work.md med owner Story 5.5. Jeg talte 16 med «owner: Story 5.5». Sjekk tallet.
   - Lag en kort oversikt over hva 5.5 da må ta:
     - payload-endringer: vare ved 0 % og merknaden;
     - prompt og R14;
     - CENTRAL;
     - defaultAnalysis på siden;
     - tellingen av forkortelser;
     - eventuelt annet.
   - Si hvilke oppføringer som endrer digesten og dermed skjuler lagrede tekster, og hvilke som bare er kode.
   - Er 5.5 blitt for stor for én story, foreslå en deling med begrunnelse. Ikke gjør delingen uten mitt ja.
3. Modellkall og kostnad:
   - Summer hvert modellkall i Epic 4 fra run.step2 (mode explain og classify, hvis noen), med tokens inn og ut og pris.
   - Oppgi id-ene og spørringen du brukte. Bare totaler.
4. Prosess:
   - Hvor mange vern besto testen med vernet fjernet, per story (fra Implementation Notes)?
   - Hvilke funn kom fra review-sesjonen, hvilke fra BMAD-sesjonen, og hvilke fra en subagent?
   - Hvor tok review-sesjonens prompter feil? Minst: 4.3b startprompten (fire kapitalgap, 18 avvisninger) og 4.4 (krediteringen av feilen i vern-skriptet, demo B mot det syntetiske selskapet). Krediter hvert funn riktig.
   - Hvor slettet eller endret noen data uten å spørre?
5. Handlingspunkter:
   - Hvert punkt skal ha eier, en sjekk som viser at det er gjort, og hvilken story det gjelder (særlig 5.5).
   - Før dem inn i action_items i sprint-status.yaml på samme måte som tidligere retroer.
   - Sett epic-4 og epic-4-retrospective til done.

Regler:
- Ingen modellkall. API-nøkkelen skal ikke brukes.
- Ingen rader slettes, og du kjører verken pnpm seed eller restore:documents. Retroen leser bare fra databasen.
- Blinding: ingen tekst, klassifisering eller orgnr for de 845 selskapene i analysis/labelled-set/document-run.json. Bare totaler.
- Hver påstand i retroen navngir fila, spørringen, PR-en eller committen den bygger på (Epic 3 retro, handling 7).
- Stopp før commit og vis meg retroen, PRD-endringene og forslagene til handlingspunkter.
```
*Changed:* the retrospective `epic-4-retro-2026-12-01.md` with 13 drift corrections in the PRD, the technical note and `epics.md`, Epic 4's model calls summed from `run.step2` (13 explain runs, $1.7315), the 16 entries owned by Story 5.5 sorted by effect, and 11 proposed actions. The BMAD session found that the «18 refusals» was not in the review session's 4.3b prompt but came from the Story 4.3a session, and that `docs/ai-prompts.md` credited it wrongly.

**19:09**: the answers to the retrospective's five questions.
```
Fra meg: Svar på retroen for Epic 4. Review-sesjonen har sjekket:
- kostnaden selv fra run.step2: 13 kjøringer, id 181–464, 21 071 801 inn og 2 711 750 ut, $1,7315;
- classify-kjøringene 14, 17 og 18 er fra 8. og 11. november (Epic 2);
- 16 oppføringer med «owner: Story 5.5»;
- «18» står i spec-4-3a-the-phrase-test.md:263, ikke i 4.3b-prompten. Det har du rett i.

Én rettelse: .memlog.md-linjen viser til a6d3520. Det er en lokal loggcommit som ikke finnes på origin. Bruk d652a50 (origin/main, samme kode). Gjør det samme overalt ellers i retroen og driftrettelsene der a6d3520 står.

1. 5.5 deles i 5.5a og 5.5b, som du foreslår.
   - 5.5a: alt som endrer digesten, prompten eller R14, ny måling av CENTRAL, og ny fullkjøring.
   - 5.5b: lesingen av 30 tekster og seed-eksporten.
   - Begrunnelse: de 30 tekstene må leses etter siste kjøring.
   - Skriv begge i epics.md med AC-er, oppdater sprint-status.yaml og delivery_order, og fordel de 16 oppføringene i deferred-work.md på 5.5a eller 5.5b etter tabellen din.
2. Merknaden avgjøres ved sjekkpunktet i 5.5a, med tallene. Skriv i oppføringene på linje 474 og 485 at retningen er: kortet setter inn merknaden selv, slotten fjernes fra det modellen får, og frasetesten fortsatt avviser omskrivinger av merknaden.
3. FR-54: ikke en fullstendig liste. La PRD-en navngi kategoriene, si uttrykkelig at lista er eksempler, og vise til PHRASE_TEST_REASONS i src/explanation/phrase-test.ts og known-bad-settet som den fullstendige lista. Legg til en (change)-linje.
4. Ja, sett regelen om sletting av rader i AGENTS.md under «Things not to do» i denne committen, som i handlingspunkt 5.
5. Sett epic-3-retro-action-items-table til done, ikke in-progress, med en merknad om at punkt 6, 9 og 10 føres videre som punkt 6 og 7 i Epic 4. Da finnes hvert åpent punkt bare ett sted.

Handlingspunkt 4 (gjenoppretting av forklaringsradene etter pnpm seed) blir et eget issue og en liten PR før 5.5a. Lag issuet nå og pek på det fra punkt 4.

Handlingspunkt 9: docs/ai-prompts.md:6135 retter review-sesjonen selv. Ikke rør den fila. Ta de andre linjene i punkt 9.

Commit på main, men ikke push. Lokal main har loggcommits som skal bli lokale, så review-sesjonen pusher. Skriv sesjonsloggen som før, og si fra med hashene når du er ferdig.
```
*Changed:* Story 5.5 split into 5.5a and 5.5b, the note's direction recorded for 5.5a's checkpoint, FR-54's list named as examples with `PHRASE_TEST_REASONS` as the full list, the row rule in AGENTS.md, the Epic 3 table closed with its open actions carried into Epic 4's, and issue #100 for action 4: `111f3cc`, `1317035`, `ae866d2`, `b313b56`, `13339b4`. The memlog's reference to the local log commit `a6d3520` was replaced by `d652a50`.

### Prompts to the review session

- `gi prompt for 4.5` (2026-12-01 18:47): the review session found that Epic 4 has no Story 4.5, that `delivery_order` in `sprint-status.yaml` goes on to 5.5, and that AGENTS.md asks for the epic's retrospective first, and drafted the 18:49 prompt. While it worked, the human asked: «er det 4.5 som er neste i rekken nå i v1?», which its answer covered.
- `okei limt inn retro for 4` (2026-12-01 18:49): the review session listed what it would check in the report.
- The BMAD session's retrospective (2026-12-01 19:06): the review session summed the explain runs' tokens from `run.step2` itself, found the classify runs to be Epic 2's, confirmed the BMAD session's finding on the «18 refusals», found the memlog citing the local commit `a6d3520` and that a push from the BMAD session would carry the local log commits, recommended answers to the five questions, and drafted the 19:09 prompt.
- The BMAD session's note that the retrospective was done (2026-12-01 19:20): the review session cherry-picked the five commits onto `origin/main`, corrected `docs/ai-prompts.md` for the «18 refusals» and the retrospective's session file for the new hashes (`0a713d6`), and pushed.

### Result

Epic 4 is `done`. The PRD, the technical note and `epics.md` match the code on `main`; Story 5.5 is split into 5.5a, which takes every change to the digest, the prompt or R14 and the new full run, and 5.5b, which takes the 30-text reading and the seed. The row rule is in AGENTS.md, and the one risk to paid rows, that `pnpm seed` empties `register.explanation`, became issue #100.

## Issue #100: restore the explanation rows after `pnpm seed` (PR #101)

Every `Fra meg:` prompt below was drafted by the review session and pasted by the human, who made the decisions in it. The BMAD session started a new transcript with `/clear` before the first prompt. The 19:50 prompt opens with a wrong claim of the review session's: that the starting prompt had been pasted twice. Nothing was pasted twice; the message the BMAD session had answered was a `/loop` reminder from the retrospective, «Fortsett Epic 4-retroen når agentene er ferdige.», which fired in this session at 19:37 after the `/clear` (transcript, `scheduled_task_fire`). The review on PR #101 repeats the wrong claim.

### Prompts to the BMAD session

**2026-12-01 19:26**: the prompt that opened the issue.
```
Fra meg:

/bmad-build Issue #100: «Restore the explanation rows after pnpm seed» (Epic 4 retro, action 4). Les issuet og retroen (_bmad-output/implementation-artifacts/epic-4-retro-2026-12-01.md, X2 og action 4). Lag branchen story/100-restore-explanations fra origin/main (0a713d6).

Stopp ved sjekkpunktet før du endrer kode. Les tallene og påstandene nedenfor selv, og si fra hvis noe ikke stemmer. Kildene står ved hvert punkt.

Det review-sesjonen har lest:
- Constraints på register.explanation (pg_constraint i den lokale databasen):
  - FK til register.company med ON DELETE CASCADE;
  - ingen FK til run.explain_batch;
  - explanation_batch_check krever batch_id for explained-rader, med unntak for prøverader fra før 2026-11-29.
- .local/ har dumpene explanation-run-4.3b/ og explanation-run-4.4/ (JSON og manifest.json), og i tillegg explanation-backup-4.3b-before-full/ og explanation-samples-4.3b/.
  - Ingen av dem slettes eller skrives over.
  - Skriptene ligger i .local/scratch-4.4/explanation-run-dump.mts og explanation-run-insert.mts.
- package.json har bare restore:documents (scripts/restore-documents.ts).

Sjekkpunktet:
(a) Format og plassering:
   - CSV med header, som restore:documents, eller JSON, som de manuelle dumpene? Foreslå med begrunnelse.
   - Skal pnpm restore:explanations kunne lese de eksisterende JSON-dumpene, eller tas en ny dump fra databasen slik den er nå (4 612 rader)?
(b) Vern mot tap. Dette er det viktigste:
   - Dumpen skriver aldri over en eksisterende dump. Bruk en ny katalog per dump, eller nekt å skrive når katalogen finnes.
   - Den nekter å dumpe en tom register.explanation, og en tabell med færre rader enn siste dump, med mindre et eget flagg sier noe annet.
   - Begrunnelse: en dump tatt etter pnpm seed må aldri kunne ta plassen til en god dump.
   - Foreslå hvordan restore velger dump. Navngitt katalog, eller den nyeste med flest rader?
(c) Rolle og transaksjon:
   - Gjenopprett som loader eller derive, i én transaksjon.
   - Nekt alle verter utenom localhost og 127.0.0.1.
   - En nøkkel (orgnr, sample) som allerede finnes, ruller alt tilbake og ber deg kjøre pnpm seed først.
   - Si hvilken rolle du velger og hvorfor, og om den trenger nye grants (test/db/grants.test.ts).
(d) run.explain_batch:
   - Bekreft i scripts/seed-load.ts at pnpm seed ikke rører schema run.
   - Bekreft at dumpen derfor bare trenger register.explanation, eller foreslå å ta med run.explain_batch som en ren kopi uten restore.
(e) Etter restore:
   - Skriv ut antall og md5 per (sample, status).
   - Si om restore skal kjøre pnpm explain --plan --all selv, eller om det står som eget steg i AGENTS.md. --plan skriver en run.step2-rad.
(f) Dokumentasjon:
   - AGENTS.md «Full verification»: dumpen før steg 3, og gjenopprettingen i steg 7 etter restore:documents.
   - Si om README trenger noe. En sensor har ingen forklaringsrader før 5.5b.

Regler:
- Ingen modellkall. API-nøkkelen skal ikke brukes.
- Ingen rader slettes. Dumpen leser, og restore setter bare inn. Spør meg før noe annet sletter eller endrer rader, også i tester (de ruller tilbake som test/db gjør). Ta regelen med i alle prompter til subagenter.
- Verifiser til slutt med de radene vi faktisk har. Først ny dump (4 612 rader). Kjør deretter full verifisering i rekkefølgen i AGENTS.md, med pnpm seed to ganger, og så restore:documents og restore:explanations. Vis antall og md5 før og etter, og pnpm explain --plan --all med unchanged 4 257 og failed_unchanged 316.
- Ta også en manuell kopi med det gamle skriptet til en ny katalog før du begynner, så vi har en reserve hvis den nye koden feiler.
- Blinding: ingen tekst, klassifisering eller orgnr fra de 845 selskapene i analysis/labelled-set/document-run.json. Bare totaler.
- Hver rad i I/O-matrisen navngir testen som feiler når vernet fjernes. Rapporten viser hvert vern fjernet og testen som feilet, i specens Implementation Notes.
- Commit i logiske steg. Ikke push før jeg sier fra. Lokal main har loggcommits som ikke skal pushes. Branchen lages fra origin/main.
```
*Changed:* the branch `story/100-restore-explanations` from `0a713d6`, a reserve copy of the 4 612 rows in `.local/explanation-reserve-100/` with the old script, and the draft spec with seven open questions.

**19:50**: the answers at checkpoint 1.
```
Fra meg: Startprompten for #100 ble limt inn to ganger. Se bort fra den andre. Her er svarene på sjekkpunktet. Review-sesjonen har lest spec-gh-100-restore-explanations.md og sjekket at .local/explanation-reserve-100/ har 4 612 rader med md5 6e19c00fffebe8ec33351cfef22e34ae, som i .local/explanation-run-4.4/manifest.json.

1. Format: CSV med header, med COPY i begge retninger, som du anbefaler. De fire JSON-dumpene ligger urørt som reserve.
2. Kataloger: .local/explanation-dumps/<UTC>/, laget ikke-rekursivt og med wx. Restore bruker den nyeste dumpen hvis ingen katalog er oppgitt. Den skriver alltid ut hvilken katalog den bruker, og antallet fra manifestet, før den kobler til.
3. Vernene i dumpen: som foreslått. En tom tabell nektes alltid. Færre rader enn den nyeste dumpen nektes uten --allow-fewer. En identisk tabell gir exit 0 uten ny kopi. Et manifest som ikke kan leses, gir nekt.
4. Restore kjøres som loader, uten nye grants. sha256 sjekkes før tilkobling. Alt skjer i én transaksjon, og telling og md5 per (sample, status) kontrolleres mot manifestet. Ett tillegg: et orgnr i dumpen som ikke finnes i register.company etter seed (23503), ruller tilbake med en klar melding. Meldingen gir bare antallet, ikke orgnr. Lag en test for dette.
5. Bare register.explanation, lest som reader i en read-only-transaksjon.
6. pnpm explain --plan --all blir et eget steg i AGENTS.md, steg 7, etter begge restore-kommandoene.
7. AGENTS.md og README som foreslått, også rettelsen av «until Story 5.5» til 5.5b.

Notatet om 5.5b: ja. Før det inn i deferred-work.md med eier 5.5b. Når seeden har forklaringer, ruller restore tilbake på 23505 for nøkler som allerede er seedet. 5.5b må derfor avgjøre om identiske rader skal hoppes over, eller om dumpen ikke trengs lenger.

Før svarene inn som beslutninger, fyll ut I/O-matrisen med en test per vern, og legg specen frem for godkjenning. Reglene fra startprompten gjelder fortsatt: ingen modellkall, ingen sletting, bare totaler, ikke push.
```
*Changed:* decisions 1–8 in the spec, the missing-company count before the copy with its own matrix row, the 5.5b entry in `deferred-work.md`, and the spec put forward for approval (`f1e92a0`).

**19:53**: approved, with the TimeZone guard and the `READER_DATABASE_URL` list.
```
Fra meg: Godkjenn og fortsett, med to tillegg. Review-sesjonen har lest specen: beslutning 1–8, 18 rader i matrisen og oppføringen for 5.5b i deferred-work.md.

1. Tidssone: md5 regnes med row_to_json over timestamptz, så resultatet avhenger av TimeZone i sesjonen.
   - Både dumpen og restore skal sette TimeZone til UTC i transaksjonen.
   - Legg til en rad i matrisen: DB-testen setter TimeZone til Europe/Oslo før kallet og viser at md5 er lik den i UTC. Testen skal feile hvis UTC-innstillingen fjernes.
2. READER_DATABASE_URL: AGENTS.md lister skriptene som leser variabelen. Sjekk test/reader-url.test.ts. Står lista der, legg dump-explanations til både i testen og i AGENTS.md, og vis at testen feiler uten den.

Sett deretter specen til ready-for-dev og implementer som planlagt, med logiske commits.
- Hver subagent-prompt tar med regelen om rader, forbudet mot modellkall og blindingen, og sier at det ikke skal pushes.
- Fjern hvert vern i tur og orden og vis testen som feiler, i Implementation Notes.
- Kjør code review-steget med rettelsene i egne commits og triagen i specen.

Full verifisering i rekkefølgen i AGENTS.md, med de nye kommandoene selv:
- pnpm dump:explanations (4 612 rader, total md5 6e19c00fffebe8ec33351cfef22e34ae);
- pnpm seed to ganger, seed:export og git status seed/;
- de øvrige stegene;
- pnpm restore:documents og pnpm restore:explanations;
- pnpm explain --plan --all, som skal gi unchanged 4 257 og failed_unchanged 316.

Vis antall og md5 per (sample, status) før og etter. Feiler restore, bruk reserven i .local/explanation-reserve-100/ med det gamle skriptet, og si fra til meg.

Stopp før push og vis meg resultatet og PR-utkastet.
```
*Changed:* the format module, the dump, the restore and their tests (`be1a70d`, `e040bc9`, `2c58a95`, `f936f6d`), `package.json` (`d6369be`), AGENTS.md and the README (`ef2a35f`), the guard removals, one of which passed at first and was fixed (`804d3fd`), the report (`b763f06`), the review's triage and its fixes P1–P8 (`b452b9c`, `9c5c3e9`, `ef5a84a`, `72022d1`). `test/reader-url.test.ts` held no script list, so `dump-explanations.ts` went into AGENTS.md's list only. Full verification stopped after the seed: the first e2e run was stopped for low memory.

**20:32**: e2e against the seeded state, then step 7.
```
Fra meg: Kjør e2e nå, mot den seedede tilstanden uten forklaringer. Jeg har lukket VS Code og Vivaldi for å frigjøre minne. Review-sesjonen har sjekket:
- .local/explanation-dumps/20261201T202112Z/manifest.json har 4 612 rader med total md5 6e19c00fffebe8ec33351cfef22e34ae, og de fire md5-ene per gruppe stemmer med tallene dine;
- register.explanation er tom, og register.document har 1 595 rader etter seed.

1. Kjør pnpm build hvis det ikke er bygget etter siste kodeendring, og deretter pnpm check:routes.
2. E2e med én worker og ett prosjekt om gangen, i forgrunnen:
   - --project=chromium (del opp som før hvis minnet tar slutt);
   - --project=db-down;
   - --project=synthetic --no-deps.
3. Steg 7:
   - pnpm restore:documents;
   - pnpm restore:explanations uten katalog, slik at standardvalget også blir testet. Den skal velge 20261201T202112Z og skrive det ut før den kobler til;
   - pnpm explain --plan --all.
4. Rapporter:
   - antall og md5 per (sample, status) etter restore mot tallene før seed;
   - run.step2-id-en til planen, med unchanged 4 257 og failed_unchanged 316;
   - register.document 2 785.

Feiler restore, ikke prøv deg frem. Si fra med feilmeldingen, så tar vi reserven sammen.
Stopp etterpå og vis meg resultatet og PR-utkastet.
```
*Changed:* e2e green in all three projects, `restore:documents`, `restore:explanations` with no directory, which chose `20261201T202112Z`, and `--plan --all` (run.step2 id 570: `unchanged` 4 257, `failed_unchanged` 316), the counts and md5 per group equal before and after (`eb7edf5`); the AI log and session file (`4becf22`).

**20:50**: the Spec Change Log, then push and the PR.
```
Fra meg: Ja til begge. Review-sesjonen har sjekket:
- branchen har 15 commits etter 0a713d6 og ingen av loggcommitene fra lokal main;
- register.explanation har 4 257/316 fra hele kjøringen og 38/1 fra prøvene;
- register.document har 2 785 rader;
- run.step2 id 570 gir unchanged 4 257, failed_unchanged 316 og 0 sendt;
- .local/explanation-dumps/ har én katalog, 20261201T202112Z.

1. Spec Change Log: ja. Lag én oppføring datert 2026-12-01, «Meinich, before push, recommended by the review session», med:
   - de syv endringene specen ikke ba om (fra «Changes the spec did not ask for»), hver med grunnen sin;
   - vernene fra P1–P8 (partial-katalogen, CSV-sjekken ved identisk dump, digest over dumpens header, readExplanations i ett read-only-snapshot, rundturen med dumpens egen CSV, og de manglende fil- og manifest-tilfellene), med testen hvert vern har.
   Ikke rediger den låste matrisen. Oppføringen sier at disse radene kommer i tillegg. Sett B8 i triagen til «resolved in the Spec Change Log».
2. Push: git push -u origin story/100-restore-explanations, og opprett PR-en med utkastet ditt. Bare branchen pushes.
3. Skriv sesjonsloggen etter push, commit den på branchen og push den, så den kommer med i PR-en. Den skal ikke på lokal main.

Rapporter PR-nummeret og CI-kjøringen. Ikke merge.
```
*Changed:* the unrequested changes and the review's guards in the Spec Change Log (`4ad5357`), the session log (`f82570c`), the branch pushed and PR #101 opened.

### Prompts to the review session

- `gi prompt for #100` (2026-12-01 19:25): the review session read issue #100, the constraints of `register.explanation` in `pg_constraint`, the dumps in `.local/` and `package.json`, named the risk of a dump taken after `pnpm seed` replacing a good one, and drafted the 19:26 prompt.
- The BMAD session's reply that a message seemed meant for another session (2026-12-01 19:50): the review session read the draft spec, recommended its seven proposals with a count-only message for missing companies, and drafted the 19:50 prompt, wrongly taking the reply to mean the starting prompt had been pasted twice.
- The BMAD session's checkpoint with the spec (2026-12-01 19:52): the review session read the decisions and the matrix, found that no row failed without the TimeZone setting, and drafted the 19:53 prompt.
- The BMAD session's stop after the seed (2026-12-01 20:32): the review session checked the dump's manifest, the empty table and the machine's free memory, named the programs using it, and drafted the 20:32 prompt.
- The BMAD session's PR draft (2026-12-01 20:49): the review session checked the branch, the restored rows, run.step2 id 570 and the dump directory, and drafted the 20:50 prompt.
- The BMAD session's report on PR #101 (2026-12-01 20:53): the review session found that the CI run it named had been cancelled by the session log's push, and named the run that counted.
- `lag review-utkast` (2026-12-01 20:54): the review session read the dump, the restore and the format module on the branch, counted the labelled-set companies' rows in the table (a total only), and drafted the review with five line comments.
- `post review` (2026-12-01 21:06): the review session posted it on `f82570c`, with CI green.
- `merget` (2026-12-01 21:07): the review session reset `main`, deleted the branch, set the spec to `done`, put the review's P1–P5 in its triage log, added the Merge section to the session file, where it also credited the approval prompt to the review session (`4102494`), and wrote these two sections.

### Result

`pnpm dump:explanations` writes `register.explanation` to a new local dump with counts and md5 per (sample, status) and refuses any dump that could replace a better one; `pnpm restore:explanations` puts the newest dump, or a named one, back as `loader` in one transaction and checks the digests. AGENTS.md's full verification runs both. Full verification ran with the real rows and gave the same counts and md5 before and after. No model call was made. PR #101 was merged on 2026-12-01 as `f12a0e5` and closed #100.

### Checks before merging

- CI green on `f82570c` (run 46742438131). The run on `4ad5357` was cancelled by the next push.
- The review session's review with five line comments, no change asked for before merge: https://github.com/IBE160-2026/G97-meinich/pull/101#pullrequestreview-6140170998. Its triage went into the spec after the merge, not before it as Epic 4 retro action 10 asks.

## Story 5.5a: the explanation input and the new full run (#102, PR #103)

Every `Fra meg:` prompt below was drafted by the review session and pasted by the human, who made the decisions in it and gave every yes to a ceiling. The BMAD session started a new transcript with `/clear` before the first prompt. The 17:28 prompt holds an error of the review session's: it said `EXPERIENCE.md` did not hold the rule for «Største styrke», which the BMAD session found it did.

### Prompts to the BMAD session

**2026-12-01 21:12**: the prompt that opened the story.
```
Fra meg:

/bmad-build Story 5.5a: «The explanation input and the new full run» (epics.md, Story 5.5a, linje 2710–2748). Opprett et issue som navngir storyen og FR-52, FR-53, FR-54 og FR-73. Lag branchen story/5.5a-explanation-input fra origin/main (40e8f9a).

Stopp ved sjekkpunktet før du endrer kode, kaller modellen eller endrer data. Les tallene og påstandene nedenfor selv, og si fra hvis noe ikke stemmer. Kildene står ved hvert punkt.

(a) Utsatt arbeid. deferred-work.md har 11 oppføringer med «owner: Story 5.5a», på linje 292, 419, 459, 464, 469, 474, 481, 486, 493, 498 og 503 (talt med grep). De gjelder: vare ved 0 %, prompt-mønsteret, rangordet, R13s stale rader, «bedre enn 100 %», merknaden (to oppføringer), CENTRAL, defaultAnalysis på siden, forkortelsene og X1. Søk også etter «5.5a» og «Story 5.5,» ellers i fila.
   Gjør dette for hver oppføring:
   - Si hva du foreslår, og klass forslaget: digest-endring, prompt-hash-endring, frasetest-endring eller bare kode.
   - Tell det som rammes, med bare totaler og uten modellkall: payloads som får ny digest, lagrede maler som berøres, og failed-rader som nås.
   Tall fra 4.4-sjekkpunktet (spec-4-4-the-explanation-card.md, linje 36, 346–350):
   - vare i NEVER_STRENGTH endrer 49 analyser (47 explained, 2 failed);
   - 4 313 payloads har merknaden;
   - 3 951 explained-maler har slotten.
   Tell disse tallene på nytt mot dagens database.

(b) Merknaden (linje 474 og 486): retningen er bestemt (Meinich, retroen 2026-12-01).
   - Kortet setter inn merknaden selv.
   - Slotten mangler.dokument fjernes fra det modellen får.
   - Frasetesten avviser fortsatt omskrivinger av merknaden (note_paraphrase).
   Vis hvordan merknaden aldri kan vises to ganger, og hvilke known-bad- og known-good-tilfeller endringen i R14 får. Endringen skal ikke svekke testen. Si hva som skjer med de 239 som feilet bare på merknaden (run.step2 id 464).

(c) Én vei til standardanalysen (linje 493): siden (explanationShown i analysis-page.tsx) og pnpm explain (defaultAnalysis) skal gå gjennom én funksjon. Alternativet er en test som holder digestene like for demo A og B. Foreslå én av dem.

(d) X1 (linje 503): --plan skal telle de lagrede explained-radene som dagens figur- og frasetest ville holdt tilbake. Si hvordan, og om promptHash også skal dekke phrases.ts og testene.

(e) Prompt-mønsteret (linje 419): 15 av 19 tekster i prøvekjøring 237 fulgte det innarbeidede mønsteret nesten ord for ord. Foreslå hva prompten skal si, og hvordan det måles uten at det endrer det frasetesten krever.

(f) Kjøringene, hver med eget --plan og mitt ja til taket før modellen nås:
   1. CENTRAL måles på nytt fra resultatene til run 464 per payload-type, uten modellkall, før første --plan (linje 481).
   2. To bekreftelsesprøver med den endelige prompten, som i 4.3b: de samme 20 og 20 med kapitalgap. Foreslå tersklene, og tell dem fra run.step2, ikke fra tabellen (R13).
   3. Hele kjøringen: pnpm explain --all, etter mitt ja til taket fra --plan --all.
   Til sammenligning kostet 4.3b $1,6383 mot et tak på $17,2029 (run.step2 id 464).
   Etter hele kjøringen: tell forkortelser foran en slot med stor forbokstav over de nye malene (linje 498), og vis at ingen lagret tekst feiler figur- eller frasetesten.

(g) Radene vi har:
   - Kjør pnpm dump:explanations før noe som skriver til register.explanation. Den nyeste dumpen er .local/explanation-dumps/20261201T202112Z/ (4 612 rader, total md5 6e19c00fffebe8ec33351cfef22e34ae), så en identisk tabell skriver ingen ny.
   - Etter hele kjøringen tas en ny dump.
   - Full verifisering bruker dump:explanations og restore:explanations etter AGENTS.md, steg 3 og 7.
   - Forutsi --plan-tallene etter restore.

Regler:
- Modellkall bare etter mitt ja til hvert tak som --plan skriver ut. API-nøkkelen ligger bare i .env og skal aldri skrives ut, committes eller logges.
- Ingen rader slettes eller endres utenom pnpm seed, restore:documents, restore:explanations og pnpm explain sine egne skrivinger. Spør meg før noe annet. Ta regelen med i alle prompter til subagenter.
- Blinding: ingen tekst, klassifisering eller orgnr for de 845 selskapene i analysis/labelled-set/document-run.json i terminalen, specen, PR-en, AI-loggen eller noen committet fil. Bare totaler. Demo A (922425620) og B (912159329) er ikke med i settet.
- seed:export skriver fortsatt WHERE false. Det er 5.5b som løfter det.
- Hver rad i I/O-matrisen navngir testen som feiler når vernet fjernes. Rapporten viser hvert vern fjernet og testen som feilet, i specens Implementation Notes (retro-punkt 6).
- Endres FR-52, FR-54, AD-7 eller AD-13, endres PRD-en, det tekniske notatet og epics.md i samme PR, med en (change)-linje i .memlog.md.
- Payload-vekst etter gzip per fane mot main, hvis src/components, src/app eller nb.json endres (retro-punkt 7).
- Full verifisering i rekkefølgen i AGENTS.md, med e2e i forgrunnen og ett prosjekt om gangen.
- Commit i logiske steg. Ikke push før jeg sier fra. Lokal main har loggcommits som ikke skal pushes, så branchen lages fra origin/main.
```
*Changed:* issue #102, the branch `story/5.5a-explanation-input` from `40e8f9a`, and the draft spec with the eleven owned `deferred-work.md` entries counted and classed, stopped at checkpoint 1.

**21:37**: the answers at checkpoint 1.
```
Fra meg: Svar på sjekkpunktet for 5.5a. Specen holdes samlet: alt skal inn før én betalt kjøring.

1. Merknaden: som foreslått, med ett tillegg. Si i specen om kortet viser merknaden også når teksten er withheld, none, nothing eller adjusted. Den kommer ikke lenger fra modellen, så den kan vises uten teksten. Foreslå hva som er riktig, og lag en korttest per tilstand. Rett PRD FR-54, epics og .memlog i samme PR.
2. vare i NEVER_STRENGTH: ja. Det endrer også «Største styrke» på Oversikt.
   - Sjekk docs/key-figures.md: står det en retning for varekostnadsandelen, endres dokumentet i samme commit.
   - Si om demo A eller B får en annen styrke på siden. Hvis ja: hvilke e2e-forventninger endres?
3. Rangordet: som foreslått, bare prompten.
4. «bedre enn 100 %»: ingen endring. Før det inn som en beslutning. AC-en sier at 5.5b ikke kan endre prompten, slot-tekstene eller R14 uten en ny kjøring, så 5.5b kan bare melde et funn.
5. Prompt-mønsteret: som foreslått, med fragmenter per type og andelen med skjelett rapportert uten terskel. Sjekk 4 227 av 4 257 med et skript, med bare totaler. Fallbacken krever en ny prøverunde med eget --plan og mitt ja.
6. R13: ja, men si hvilke grunner som erstatter en eldre explained-rad.
   - Mitt forslag: en mal som er avvist på siste forsøk (parseTemplate, figurtesten eller frasetesten) og max_tokens erstatter.
   - no_result_in_batch, analysis_changed og andre feilede svar erstatter ikke, og telles hver for seg.
   - Oppdater skriveregelen i AGENTS.md og lag en test per tilfelle.
7. Én vei til standardanalysen: som foreslått, med en grensetest for explanationAnalysis. Vis også at digestene for demo A og B er like på siden og i --plan.
8. X1: som foreslått. promptHash dekker ikke testene, og sjekken kjøres per rad. withheld_by_checks tas med i taket.
9. Tersklene: som i 4.3b. De samme 20: minst 18 av 19. Kapitalprøven: minst 19 av 20. Begge telles fra run.step2.

CENTRAL: det er greit å lese resultatene for run 464 fra results-endepunktet. Det er ikke et modellkall, og nøkkelen skal aldri skrives ut.
- Resultatene inneholder tekster for selskaper i det merkede settet. Lagre bare tokentotaler per payload-type, ingen tekst og ingen orgnr, i fil, terminal eller spec.
- Kommentaren i plan.ts navngir run 464.

Forventet --plan --all før hele kjøringen: 4 632 analyser, 59 nothing_to_explain, 4 573 sendes. Det stemmer med dekningen i 4.3b. Forutsi også taket.

Før svarene inn som beslutninger, fyll ut I/O-matrisen med en test per vern, og legg specen frem for godkjenning. Ingen kode, ingen modellkall og ingen dataendring før det.
```
*Changed:* decisions 1–11 in the spec with the I/O matrix, put forward for approval.

**2026-12-02 17:28**: approved, with three additions.
```
Fra meg: Godkjenn og fortsett, med tre tillegg. Review-sesjonen har lest specen: beslutning 1–11, 14 rader i matrisen og oppgavene.

1. Regelen for «Største styrke» står også i epics.md:2163 (Story 3.4): «no-direction figures and kontantandel never qualify». Endre den der i samme commit som NEVER_STRENGTH og docs/key-figures.md, slik at vare er med. PRD-en og EXPERIENCE.md har ikke regelen (grep).
2. Legg til en e2e-rad for merknaden på en ekte side:
   - Finn et selskap i seeden (helst demo A eller B, ellers det syntetiske) der standardanalysen har merknaden.
   - Vis at den står én gang, i eget avsnitt (data-card="note"), uten ✦ og uten lenke, også når ingen tekst er lagret.
   - Sjekk også om SYNTHETIC_EXPLANATION i e2e/synthetic.ts har {{mangler.dokument}}. Har den det, rettes malen.
3. Ta CENTRAL-raden ut av matrisen. Testen feiler ikke om målingen fjernes, så den er ikke et vern. Før målingen i Implementation Notes med run 464, antall forespørsler og tokentotaler per type, uten tekst og uten orgnr.

Sett deretter specen til ready-for-dev og implementer oppgavene i rekkefølge, med logiske commits.
- Hver subagent-prompt tar med regelen om rader, forbudet mot modellkall, blindingen og at det ikke skal pushes.
- Fjern hvert vern i tur og orden og vis testen som feiler, i Implementation Notes.
- Kjør code review-steget med rettelsene i egne commits og triagen i specen.
- Full verifisering i rekkefølgen i AGENTS.md, med dump:explanations i steg 3 og restore:explanations og --plan --all i steg 7. Rapporter payload-veksten per fane mot main.

Stopp før første --plan med tak, og vis meg oppsummeringen av implementeringen og taket. Ingen modellkall før mitt ja.
```
*Changed:* the spec ready for dev (`9759702`); `vare` in `NEVER_STRENGTH` with `docs/key-figures.md`, `epics.md` and `EXPERIENCE.md` (`7540df7`); `standardAnalysis` (`fdbfa47`); the note placed by the card (`ac5a048`); the prompt's fragments (`226ce8c`); R13 and X1 (`6257ba1`); the docs (`f90d44c`); the guard removals (`6a1a42e`); `CENTRAL` measured over run 464's answers with no model call (`0bdf2df`); the review's triage and its fixes, among them a strength fragment that was the run-237 skeleton word for word (`f8e26f1`, `d2fab0b`); the AI log (`a400309`); full verification and the plans' ceilings, run.step2 ids 764 and 765 (`c88b35b`).

**18:54**: yes to the same 20's ceiling.
```
Fra meg: Ja til $0,0715. Kjør pnpm explain --sample 20 --max-usd 0.0715.

Review-sesjonen sjekket før svaret:
- git log origin/main..HEAD: 13 commits fra 9759702 til c88b35b, arbeidskopien ren.
- run.step2 id 764 (--plan --all): with_peer_group 4 632, nothing_to_explain 59, unchanged 0, withheld_by_checks {}, stale_failed {}.
- run.step2 id 765 (--plan --sample 20): with_peer_group 20, nothing_to_explain 1, 19 å sende.
- CENTRAL-kommentaren i scripts/explain/plan.ts (0bdf2df): 20 247 945 inn og 2 503 766 ut, lik counts i run.step2 id 464.
- register.explanation før kjøringen: 4 257 explained og 316 failed med sample = false, 38 explained og 1 failed med sample = true. Dumpen .local/explanation-dumps/20261201T202112Z dekker dem.

Rapporter etter kjøringen, fra run.step2-raden den skriver:
- id, explained, failed per grunn, attempts per forsøk og tokens inn og ut med faktisk kostnad;
- hvor mange av de 19 som er lagret, mot terskelen på minst 18;
- skjelettandelen etter beslutning 5, som totaler;
- om noen tekst ble avvist på siste forsøk, med grunnen og ingen tekst. Prøven trekkes utenfor det merkede settet, men vis ingen orgnr likevel.

Stopp før --plan for kapitalprøven, så tar jeg stilling til det taket.

wt-main i scratchpaden din er ikke registrert som git worktree (git worktree list viser bare C:/Dev/ibe160), så den kan bare slettes. Det gjør jeg selv.
```
*Changed:* run 766: 19 of 19 stored for $0,0044 (`6293a7e`).

**19:01**: the capital sample's plan.
```
Fra meg: Kjør pnpm explain --plan --sample-capital 20, og stopp med taket før noe sendes.

Review-sesjonen sjekket run 766 i run.step2:
- explained 19, attempts [19, 1], failure_reasons {}, refused_written 0;
- 70 359 inn og 3 404 ut, som gir $0,0044;
- run 460 brukte 70 777 inn og 7 614 ut for de samme 19.
register.explanation: sample = true har fortsatt 38 explained og 1 failed, og sample = false har 4 257 og 316, urørt.

I rapporten om planen vil jeg ha:
- run.step2-id-en, with_peer_group, hvor mange som sendes og nothing_to_explain;
- sentralanslaget, taket for én sending og taket over tre forsøk;
- det tilsvarende taket fra 4.3a, med run-id-en det er lest fra;
- terskelen fra beslutning 9 for denne prøven (19 av 20).

Ingen orgnr eller tekst.
```
*Changed:* run 767, the same counts as 4.3b's run 461 (`fbdeb7c`).

**19:21**: yes to the capital sample's ceiling.
```
Fra meg: Ja til $0,0726. Kjør pnpm explain --sample-capital 20 --max-usd 0.0726.

Review-sesjonen sjekket run.step2 id 767 mot id 461 fra 4.3b. Disse tellingene er like:
- with_peer_group 349, without_capital_gap 329, unchanged 1, nothing_to_explain 0, no_peer_group 179;
- fordelingen av tomme grupper.
Utvalget er altså det samme. Taket fra 4.3b, $0,0724, står i spec-4-3b under Spec Change Log, 2026-11-29.

Rapporter etter kjøringen, fra run.step2-raden den skriver:
- id, explained, unchanged, failed per grunn, attempts per forsøk, tokens inn og ut og faktisk kostnad;
- explained + unchanged mot terskelen på 19 av 20;
- skjelettandelen etter beslutning 5, som totaler;
- om noen tekst ble avvist på siste forsøk, med grunnen og ingen tekst;
- antall avsnitt uten rang- eller gap-slot for et kapitalgap (R14), hvis kjøringen teller det.

Ingen orgnr og ingen tekst. Stopp før --plan --all.
```
*Changed:* run 768: 18 explained and 1 unchanged, 19 of 20, for $0,0090; one text refused at its last attempt (`ce77fe1`).

**19:41**: the full run's plan.
```
Fra meg: Kapitalprøven har bestått. Kjør pnpm explain --plan --all på nytt, og stopp med taket før noe sendes.

Review-sesjonen sjekket før svaret:
- run.step2 id 768: explained 18, unchanged 1, attempts [19, 6, 4], failure_reasons {"causal_phrase": 1}, refused_labelled 0, 113 713 inn og 13 446 ut ($0,0090).
- register.explanation: sample = true gikk fra 38 explained og 1 failed til 37 og 2. Den eldre teksten ble erstattet etter R13, beslutning 6. sample = false har fortsatt 4 257 og 316.
- run-768.jsonl, som ikke er i det merkede settet, ble lest av review-sesjonen. Avvisningen er riktig: teksten har «så vi begynner med kapitalgapene», en påstand om at noe mangler og en tenkt situasjon («om den nådde grensen … ville den»).

I rapporten om planen vil jeg ha:
- run.step2-id-en, with_peer_group, hvor mange som sendes, nothing_to_explain, unchanged, withheld_by_checks og stale_failed;
- sentralanslaget, taket for én sending og taket over tre forsøk, ved siden av run 764 ($17,2151);
- hvor mange av de 4 257 forklarte radene fra hele kjøringen som kan bli failed etter R13. Det holder med det som kan tas ut av planen, som totaler.

Skjelettandelen, 15 av 37 maler over begge prøvene, skal inn i specen som et punkt for 5.5b-lesingen. Det er ikke en terskel.

Ingen orgnr og ingen tekst.
```
*Changed:* run 769, the ceiling $17,2151, and the skeleton share as a point for 5.5b (`81e7463`).

**19:48**: yes to the full run's ceiling.
```
Fra meg: Ja til $17,2151. Kjør pnpm explain --all --max-usd 17.2151, og ta pnpm dump:explanations etterpå.

Review-sesjonen sjekket run.step2 id 769:
- plan true, with_peer_group 4 632, nothing_to_explain 59;
- unchanged 0, failed_unchanged 0, withheld_by_checks {}, stale_failed {}.
Det er de samme tellingene som i id 764.
Dumpen .local/explanation-dumps/20261201T202112Z har de gamle radene fra hele kjøringen. Branchen står på 81e7463, arbeidskopien er ren.

Rapporter etter kjøringen, fra run.step2-raden den skriver:
- id, explained, failed per grunn, attempts per forsøk, stale_kept, lost_batches, refused_labelled, tokens inn og ut og faktisk kostnad;
- sammenligning med run 464: attempts [4573, 685, 420], 4 257 explained, 316 failed, hvorav 239 required_slot_missing, $1,6383;
- hvor mange av de 4 257 forklarte radene fra 4.3b som nå er failed etter R13;
- dumpens katalog, antall og md5 per (sample, status).

Kjør deretter pnpm explain --plan --all, som ikke sender noe. Akseptkriteriet sier at ingen lagret tekst skal feile figur- eller frasetesten. Den nye planen skal derfor vise unchanged lik explained fra kjøringen, withheld_by_checks {} og failed_unchanged lik failed.

Tell også forkortelsene foran en slot med stor forbokstav over de nye malene (akseptkriteriet), og skjelettandelen, begge som totaler.

Ingen orgnr og ingen tekst. Stopp etter rapporten, før push.
```
*Changed:* run 770: 4 367 explained and 206 failed for $1,2390, against 4 257 and 316 for $1,6383 in run 464; the dump `20261202T200536Z`; run 771, with every stored text passing both tests (`cdb6291`).

**20:21**: the session file, the status, push and the PR.
```
Fra meg: Klarsignal. Skriv sesjonsfilen, sett specen til in-review og storyen til review i sprint-status.yaml i samme commit, skriv sesjonsloggen, push branchen og opprett PR-en.

Review-sesjonen sjekket før svaret:
- run.step2 id 770: explained 4 367, attempts [4573, 599, 294], failure_reasons summerer til 206, refused_written 177 + refused_labelled 29 = 206, stale_kept {}, lost_batches 0, 19 400 808 inn og 1 075 766 ut ($1,2390).
- run.step2 id 771: unchanged 4 367, failed_unchanged 206, withheld_by_checks {}, sent 0.
- .local/explanation-dumps/20261202T200536Z/manifest.json: total 4 612, md5 4baa5fb48ac70d9080798466b5a57fa8, gruppene som i rapporten.
- git diff --stat c88b35b..HEAD: bare specen og deferred-work.md, så full verifisering står.

Sesjonsfilen:
- Krediter review-sesjonen for det den gjorde:
  - Den skrev hver «Fra meg:»-prompt og hvert ja til et tak, som Meinich limte inn.
  - Den sjekket hvert tak mot run.step2 (764/769, 765, 767 mot 461).
  - Den leste den avviste teksten i run-768.jsonl, som ikke er fra det merkede settet, og fant avvisningen riktig.
  - Den fant at wt-main ikke var registrert som git worktree.
- Før modellkallene per kjøring: 766 $0,0044, 768 $0,0090, 770 $1,2390, til sammen $1,2524.
- Før hendelsen med pnpm install i main-worktreen og rettingen.

PR-en:
- Closes #102, FR-ene og lenke til sesjonsfilen.
- En linje «Planning documents:» som nevner PRD (FR-52, FR-54, SM-4) med memlog, epics.md, det tekniske notatet, AGENTS.md, EXPERIENCE.md og docs/key-figures.md.
- Hvordan det er testet, med tabellen over full verifisering og vernene.
- Run 770 mot 464, og at 167 selskaper mistet en tekst etter R13 (beslutning 6).
- Hva som kan gå galt (AGENTS.md Working style).
- Hva til 5.5b: skjelettandelen 760 av 4 367, absence_claim 77, digit_outside_slot 27 og e2e-testen som antar tom tabell (D2).

Ingen orgnr og ingen tekst i PR-en eller i committede filer. Når PR-en er opprettet, rapporter PR-nummeret, siste commit og CI-kjøringen som gjelder.
```
*Changed:* the session file (`e4bae4b`), the session log (`c7e11f7`), the branch pushed and PR #103 opened.

### Prompts to the review session

- `gi prompt for 5.5a` (2026-12-01 21:10): the review session read Story 5.5a in `epics.md`, counted the entries owned by 5.5a in `deferred-work.md` and took the 4.4 checkpoint's counts from its spec, and drafted the 21:12 prompt.
- The BMAD session's checkpoint with nine proposals (2026-12-01 21:36): the review session recommended them with the additions in the 21:37 prompt (the note in every card state, R13's reasons, the expected `--plan --all`).
- The BMAD session's spec put forward for approval (2026-12-02 17:27): the review session read decisions 1–11 and the matrix and drafted the 17:28 prompt, wrongly saying that `EXPERIENCE.md` did not hold the rule for «Største styrke».
- `kan jeg sjekke ut hvordan siden ser ut nå?` (2026-12-02 17:29) and `ferdig, stopp serveren` (2026-12-02 17:37): the review session started a local dev server, showed demo A's Oversikt with its explanation card, and stopped it.
- `okei, og er det slik at det er noe som endres inne her på frontend på de gjenværende tingene vi har igjen på v1?` (2026-12-02 17:49): the review session listed, from `epics.md` and `sprint-status.yaml`, what each remaining v1 story changes on the page.
- The BMAD session's report before the first ceiling (2026-12-02 18:54): the review session checked the branch, run.step2 ids 764 and 765, the `CENTRAL` totals against run 464 and the table before any write, found that `wt-main` was no longer a registered git worktree, and drafted the 18:54 prompt.
- The reports of runs 766, 767, 768 and 769 (2026-12-02 19:00, 19:21, 19:33 and 19:47): the review session checked each against `run.step2` and `register.explanation`, compared run 767 with 4.3b's run 461, read the refused text of run 768 (not in the labelled set) and found the refusal right, and drafted the 19:01, 19:21, 19:41 and 19:48 prompts.
- The report of run 770 (2026-12-02 20:16): the review session checked runs 770 and 771, the dump's manifest and that only the spec had changed since full verification, and drafted the 20:21 prompt.
- `v` (2026-12-02 20:37): the review session asked whether the message was meant to be longer.
- The BMAD session's report on PR #103 (2026-12-02 20:37): the review session checked the branch, the statuses and the orgnrs in the changed documents.
- `lag review-utkast` (2026-12-02 20:38): the review session read the diff, read demo A's and B's stored templates and counted over the stored ones (totals only), and found that the profit fragment writes «ligger {{driftsmargin.retning}} med {{driftsmargin.egen}}» in 3 052 of 4 367 texts and in none of 4.3b's. It drafted the review with seven line comments, one asking for that change before merge.
- A screenshot of the cancelled CI run, then `hvor?` (2026-12-02 20:46) and `hvilken av disse?` (2026-12-02 20:47): the review session found that the job had hit its 20-minute limit while installing Playwright, with no failed test, and showed where to re-run it.
- `post review` (2026-12-02 21:02): the review session posted it on `c7e11f7`, with CI green on the re-run.
- `merget` (2026-12-02 21:03), then `tok ikke med rettingen` (2026-12-02 21:03) and `ja, legg det i 5.5b` (2026-12-02 21:04): the review session reset `main`, deleted the branch, and moved the change to Story 5.5b as Meinich decided: the spec set to `done` with a Spec Change Log entry that its last acceptance criterion is not met and the triage P1–P7, two `deferred-work.md` entries, `epics.md` Story 5.5a and 5.5b, `epic-5-context.md`, AGENTS.md, `sprint-status.yaml` and the session file's Merge section (`744a198`); and wrote this section.

### Result

The model is no longer sent the missing-document note: the card places it itself. Cost of goods share never qualifies as «Største styrke». The page and `pnpm explain` reach the default analysis one way. A refusal at the last attempt replaces an older text, and `--plan` counts stored texts the current checks would withhold. The new full run (run 770) stored 4 367 texts and failed 206, for $1,2390, and no stored text fails either test. The review found a misleading wording from the new prompt in 3 052 of those texts; Meinich merged without the change and moved it, with a new full run, to Story 5.5b. PR #103 was merged on 2026-12-02 as `3d86fcc` and closed #102.

### Checks before merging

- CI green on `c7e11f7` (run 46962779241), on its re-run: the first attempt was cancelled at the job's 20-minute limit while installing Playwright.
- The review session's review with seven line comments, one asking for a change before merge: https://github.com/IBE160-2026/G97-meinich/pull/103#pullrequestreview-6158958271. Its triage went into the spec after the merge.

## Story 5.5b: 30 explanations read by a person, and the seed (#104, PR #106)

Every `Fra meg:` prompt below was drafted by the review session and pasted by the human, who made the decisions in it, gave every yes to a ceiling and read the 30 texts twice. The BMAD session's transcript was compacted twice during the story (2026-12-02 23:18 and 2026-12-04 10:51); those summaries are not prompts. Four prompts hold errors of the review session's, each found by the BMAD session: the 18:25 prompt corrects the count of 52 in the 18:11 prompt, which named only two of the four opening forms behind it; the 07:09 prompt's rule c asked for «av {{antall}}» after every placement, which `slot_used_twice` forbids; the 07:45 prompt expected most of run 892's rows under `withheld_by_checks`, which counts only rows under the same prompt; and the 10:54 prompt's premise, that the seed loader reads the candidates again for each row, missed the cache in `candidatesOf`.

### Prompts to the BMAD session

**2026-12-02 21:10**: the prompt that opened the story.
```
Fra meg:

/bmad-build Story 5.5b: «30 explanations read by a person, and the seed» (epics.md, Story 5.5b, linje 2751–2783). Opprett et issue som navngir storyen og FR-52, FR-54 og FR-73. Lag branchen story/5.5b-explanation-review fra origin/main (b1c3f9c).

Stopp ved sjekkpunktet før du endrer kode, kaller modellen eller endrer data. Les tallene og påstandene nedenfor selv, og si fra hvis noe ikke stemmer. Kildene står ved hvert punkt.

(a) Utsatt arbeid. deferred-work.md har 12 åpne oppføringer med «owner: Story 5.5b», på linje 287, 391, 396, 410, 415, 426, 519, 524, 529, 542, 547 og 552 (talt med grep). Søk også etter «5.5b» og «Story 5.5» ellers i fila.
   For hver oppføring: si hva du foreslår, og klass forslaget som prompt-endring, frasetest-endring, seed/loader-endring, e2e-endring eller bare lesing. Tell det som rammes, med bare totaler.

(b) Først: profilfragmentet (linje 547; 5.5a-specen, Spec Change Log 2026-12-02 og triage P1).
   - PROMPT_FRAGMENTS.profit i scripts/explain/request.ts:51 gir «ligger {{driftsmargin.retning}} med {{driftsmargin.egen}}». Det leses som avstanden til medianen.
   - Review-sesjonen talte i register.explanation (status = 'explained', not sample): 3 052 av 4 367 maler har mønsteret for driftsmargin, og 4 til for et annet nøkkeltall. Dumpen .local/explanation-dumps/20261201T202112Z fra 4.3b har 0. Tell på nytt.
   - Foreslå:
     - et nytt fragment;
     - en ny grunn i frasetesten med known-bad- og known-good-tilfeller;
     - hvor mange lagrede maler grunnen treffer.
   - Testen «no fragment holds the run-237 skeleton» må fortsatt bestå.

(c) Før den nye kjøringen. Alt som endrer prompten eller R14 må inn før den, fordi en endring etterpå krever en ny kjøring (lærdommen fra 5.5a).
   - Mål hver kandidatregel fra oppføringene til lesingen over de 4 367 malene fra run 770, som totaler:
     - linje 415: «Driftsmarginen ville øke driftsresultatet»;
     - linje 426: «høyere/lavere enn grensen», «når ikke grensen» og fravær;
     - linje 524: R4 «, blant selskapene» og R8 «ettårig/enårig»;
     - linje 552: kopier av fragmentene, absence_claim (17 → 77 blant avvisningene på siste forsøk) og «samlet» (12 maler).
   - Foreslå hvilke som blir frasetestregler eller endringer i prompten før kjøringen, og hvilke som venter på lesingen.
   - Det de 30 tekstene avslører etterpå, kan bare bli frasetestregler, med regenerering under samme prompt eller tilbakeholdelse, slik akseptkriteriet sier.

(d) Blindingen. Spørsmålet er mitt å avgjøre; legg det frem med tallene.
   - Alle de 845 selskapene i analysis/labelled-set/document-run.json har en rad i register.explanation: 816 explained og 29 failed. Review-sesjonen talte mot fila, bare totaler.
   - Promptene våre har sagt «ingen tekst for de 845 i noen committet fil». Regelen i AGENTS.md gjelder bare fingerprint-resultater, og 5.4 publiserte klassifiseringene til 352 av dem (spec-5-4, linje 234).
   - Hvis seeden skal ta med tekstene deres, må regelen i promptene endres. Hvis ikke, må eksporten utelate dem med en talt grunn, og akseptkriteriet «every 62.100 default group has one … or a counted reason» må dekke det.
   - Si hva hvert valg betyr for eksporten, lasteren, testene og hva sensor ser for disse selskapene.
   - Foreslå også om de 30 tekstene skal trekkes utenfor settet, som --sample gjør.

(e) Kjøringene, hver med eget --plan og mitt ja til taket før modellen nås:
   1. To bekreftelsesprøver med den endelige prompten, som i 5.5a: de samme 20 (minst 18 av 19) og kapitalprøven (minst 19 av 20), talt fra run.step2.
   2. Hele kjøringen: pnpm explain --all, etter mitt ja til taket fra --plan --all.
   Til sammenligning kostet run 770 $1,2390 mot et tak på $17,2151.
   Etter kjøringen: --plan --all skal vise unchanged lik explained, withheld_by_checks {} og failed_unchanged lik failed. Tell også mønsteret fra (b) og skjelettandelen.

(f) Lesingen av de 30:
   - Trekningen gjøres med frøet registrert, og jeg leser tekstene.
   - Vis dem fylt med verdiene slik siden viser dem, uten orgnr. Leveres som en fil under .local/, som er gitignored.
   - Resultatet føres i docs/ai-sessions/ etter akseptkriteriet.

(g) Seeden:
   - seed:export løfter WHERE false og skriver aldri en sample-rad.
   - Lasteren:
     - avviser en sample-rad (linje 410);
     - bruker namesSomething (linje 519);
     - dekker de to gapene på linje 396;
     - måler tiden pnpm seed bruker (linje 391).
   - Restore og e2e:
     - restore:explanations og 23505 (linje 529);
     - e2e-testene som antar en tom tabell (linje 542).
   - CI:
     - jobben har timeout-minutes: 20 (.github/workflows/ci.yml:18);
     - PR #103 sin første kjøring stoppet på grensen, og den nye kjøringen tok 13 min;
     - si hva seeden med forklaringer legger til, og om grensen må endres;
     - seed/demo/explanation.csv har i dag bare header (117 byte).
   - Foreslå om failed-rader eksporteres.

(h) Radene vi har:
   - register.explanation har 4 367 explained og 206 failed med sample = false, og 37 og 2 med sample = true.
   - Den nyeste dumpen er .local/explanation-dumps/20261202T200536Z (4 612 rader, total md5 4baa5fb48ac70d9080798466b5a57fa8).
   - Kjør pnpm dump:explanations før noe som skriver til tabellen, og ta en ny dump etter hele kjøringen.

Regler:
- Modellkall bare etter mitt ja til hvert tak som --plan skriver ut. API-nøkkelen ligger bare i .env og skal aldri skrives ut, committes eller logges.
- Ingen rader slettes eller endres utenom pnpm seed, restore:documents, restore:explanations og pnpm explain sine egne skrivinger. Spør meg før noe annet. Ta regelen med i alle prompter til subagenter.
- Blinding, inntil jeg har avgjort (d): ingen tekst, klassifisering eller orgnr for de 845 i terminalen, specen, PR-en, AI-loggen eller noen committet fil. Bare totaler. Demo A (922425620) og B (912159329) er ikke med i settet.
- Hver rad i I/O-matrisen navngir testen som feiler når vernet fjernes. Rapporten viser hvert vern fjernet og testen som feilet, i specens Implementation Notes.
- Endres FR-52, FR-54, FR-73, AD-7, AD-13 eller AD-16, endres PRD-en, det tekniske notatet og epics.md i samme PR, med en (change)-linje i .memlog.md.
- Payload-vekst etter gzip per fane mot main, hvis src/components, src/app eller nb.json endres.
- Full verifisering i rekkefølgen i AGENTS.md, med e2e i forgrunnen og ett prosjekt om gangen.
- Commit i logiske steg. Ikke push før jeg sier fra. Lokal main har loggcommits som ikke skal pushes, så branchen lages fra origin/main.
```
*Changed:* issue #104, the branch `story/5.5b-explanation-review` from `b1c3f9c`, and the draft spec with the twelve owned `deferred-work.md` entries and nine questions, stopped at checkpoint 1; question 3 found that run 770 was made after `restore:documents`, on document rows of 837 companies the seed does not hold.

**21:19**: the answers at checkpoint 1.
```
Fra meg: Svar på sjekkpunkt 1 for 5.5b. Specen holdes samlet.

Review-sesjonen sjekket spørsmål 3: register.document har 2 785 rader for 1 168 selskaper lokalt, mot 331 selskaper i seed/demo/document.csv. De 837 ekstra kom fra restore:documents i steg 7 i 5.5a, før run 770.

1. Profilfragmentet: som foreslått, og value_after_direction som foreslått.
   - Det nye fragmentet ligner skjelettet fra run 237 («er {{x.egen}}, den ligger {{x.retning}} og er bedre enn»). Tell også den formen i skjelettandelen etter hver kjøring, som totaler.
   - Testen «no fragment holds the run-237 skeleton» skal fortsatt bestå.
2. Før kjøringen: som foreslått. compares_with_boundary får «høyere/lavere enn grensen», med egne known-bad-tilfeller. Det andre venter på lesingen, og absence_claim-regelen i prompten står.
3. Kjøringene: ja, i databasen slik pnpm seed etterlater den, uten restore:documents. To tillegg:
   - Et vern: en ekte pnpm explain-kjøring (ikke --plan) nektes når register.document har rader for selskaper som seeden ikke har. Feilmeldingen sier hvorfor og ber om pnpm seed først. Foreslå hva den skal sammenligne med (manifestet eller seed/demo/document.csv), og lag en test.
   - AGENTS.md steg 7: når seeden har forklaringer, vil --plan --all etter restore:documents holde tilbake opptil 4 481 tekster som digest_mismatch. Foreslå ny rekkefølge eller nytt forventet resultat for steg 7, og hva den lokale visningen viser etter restore:documents.
4. Blindingen: A. Eksporten skriver også tekstene til de 845. Regelen i AGENTS.md gjelder fingerprint-resultater, 5.4 publiserte klassifiseringene, og tekstene lages bare fra seed-data.
   - Specen, PR-en, AI-loggen og terminalen viser fortsatt bare totaler for de 845, aldri tekst eller orgnr.
   - Avviste tekster fra det merkede settet skrives fortsatt aldri til run-<id>.jsonl (P3).
   - De 30 trekkes utenfor settet.
   - Skriv beslutningen og begrunnelsen i specen, og rett AGENTS.md hvis den sier noe annet.
5. Seed og laster: som foreslått. Si i specen hvordan en failed-rad i seeden oppfyller akseptkriteriet «a failure recorded in step 2's run record», siden run.step2 ikke er i seeden.
6. restore:explanations: som foreslått.
7. CI: mål tiden først. Hev timeout-minutes til 30 bare hvis tiden med seeden og PR #103 sin rene kjøring på 13 min til sammen nærmer seg 20. Første kjøring på PR #103 stoppet på grensen fordi installasjonen av Playwright tok 6 min.
8. E2e: som foreslått.
9. Terskler og trekning: som foreslått.

Skriv svarene inn som beslutninger, fyll ut I/O-matrisen med en test per vern og legg specen frem til godkjenning. Ingen kode, ingen modellkall og ingen dataendring før det.
```
*Changed:* decisions 1–9 in the spec, with the guard against local document rows, the new order of AGENTS.md step 7 and blinding answer A, put forward for approval.

**21:22**: approved, with two additions.
```
Fra meg: Godkjenn og fortsett, med to tillegg. Review-sesjonen har lest specen: beslutning 1–9, 17 rader i matrisen og oppgavene.

1. value_after_direction tar også komma før «med». Review-sesjonen talte i register.explanation (status = 'explained', not sample):
   - 3 056 maler har «{{x.retning}} med {{x.egen/median/beste}}»;
   - 58 til har «{{x.retning}}, med {{x.egen}}», som leses på samme måte («ligger under medianen, med 4,1 %»);
   - 0 har «på» eller plassering etter retningen.
   Regelen treffer da 3 112 maler. Legg til et known-bad-tilfelle med komma, og hold known-good-tilfellet «{{x.retning}}, med en grense … {{x.beste}}» bestående, der «med» ikke står rett foran en verdislot. Rett tallet i beslutning 1 og i matrisen.
2. Beslutning 7: de 13 minuttene fra PR #103 inkluderer allerede to pnpm seed. Regnestykket blir 13 min + 2 × det forklaringene legger til per pnpm seed. Rett setningen.

Sett deretter specen til ready-for-dev og implementer oppgavene i rekkefølge, med logiske commits.
- Hver subagent-prompt tar med regelen om rader, forbudet mot modellkall, blindingen (bare totaler for de 845) og at det ikke skal pushes.
- Fjern hvert vern i tur og orden og vis testen som feiler, i Implementation Notes.
- Kjør code review-steget med rettelsene i egne commits og triagen i specen.
- Full verifisering steg 1–6 i rekkefølgen i AGENTS.md. Rapporter payload-veksten per fane mot main.

Stopp før første --plan med tak, og vis meg oppsummeringen av implementeringen, at vernet slår til når dokumentradene er lagt tilbake, og taket. Ingen modellkall før mitt ja.
```
*Changed:* the spec ready for dev (`f4df587`, `cdb5520`); the profit fragment (`2e577bd`); `value_after_direction` with the comma and `compares_with_boundary` widened (`fdaae4c`); the guard and `readingOrder` (`0960c49`); the loader's guards and the export (`5dcf7a1`); `restore:explanations` skipping identical rows (`33fdc61`); the docs (`656001d`, `ee1921f`); the review's triage and fixes (`3a07bc9`, `5057f85`, `ea23d02`); verification steps 1–6, the guard shown on the real database (run.step2 id 875) and the same 20's plan (id 876) (`ef8841b`).

**2026-12-03 17:19**: yes to the same 20's ceiling.
```
Fra meg: ja til taket $0,0715 for de samme 20. Review-sesjonen har lest run.step2 id 875 (explain, document_companies_outside_manifest 837, sent 0) og id 876 (plan, 0 utenfor manifestet, 41 subjekter, 20 med peer-gruppe, 1 nothing_to_explain, unchanged 0). Databasen er slik `pnpm seed` etterlot den: register.document har 331 selskaper, og register.dataset.manifest lister 331 i document_figure_orgnrs. Docker Desktop var stoppet en stund og er oppe igjen. Containerne er ikke restartet.

Kjør `pnpm explain --sample 20 --max-usd 0.0715`. Ikke kjør restore:documents før seed-commiten, slik step 7 sier. Rapporter deretter:
- run.step2-id, explained og failed per grunn, faktisk kostnad og tokens;
- antall lagrede maler som har `retning}} med {{` (skal være 0), og hvor mange som har det nye profilfragmentet ordrett;
- at ingen lagret tekst feiler figurtesten eller frasetesten.
Bare totaler for selskaper i det merkede settet, aldri tekst eller orgnr.

Lag deretter planen for kapitalprøven (`pnpm explain --plan --sample-capital 20`), og stopp før taket. Ikke send noe uten mitt ja.
```
*Changed:* run 877: 19 of 19 explained on the first attempt; the plans 878 and 879.

**17:29**: yes to the capital sample's ceiling.
```
Fra meg: ja til taket $0,0726 for kapitalprøven. Review-sesjonen har lest run.step2: id 877 ga 19 forklart av 19 sendt på første forsøk, uten feilgrunner, med 66 784 inn- og 3 092 ut-tokens. Id 878 viser unchanged 19 og tom withheld_by_checks. Id 879 har de samme tellingene som 767 fra 5.5a (853 subjekter, 349 med peer-gruppe, 329 uten kapitalgap, 179 uten peer-gruppe). I register.explanation har ingen forklart mal `retning}} med {{`, og 8 av 19 har det nye profilfragmentet ordrett.

Kjør `pnpm explain --sample-capital 20 --max-usd 0.0726`. Rapporter deretter:
- run.step2-id, explained, unchanged og failed per grunn, faktisk kostnad og tokens;
- hvor mange av de lagrede malene som har det nye profilfragmentet ordrett, og hvor mange som har `retning}} med {{` (skal være 0);
- at ingen lagret tekst feiler figurtesten eller frasetesten.
Bare totaler for selskaper i det merkede settet, aldri tekst eller orgnr.

Lag deretter `pnpm explain --plan --all` og stopp før taket for hele kjøringen. Ikke send noe uten mitt ja.

n
```
*Changed:* run 880: 17 explained and 1 unchanged, 18 of 20 against decision 9's 19, two texts refused as `causal_phrase`.

**18:11**: stop before the full run, and a prompt change for texts with no profit gap.
```
Fra meg: ikke kjør hele kjøringen ennå.

1. Kapitalprøven når ikke terskelen. Run.step2 id 880 viser explained 17 + unchanged 1 = 18 av 20, mens beslutning 9 krever minst 19 av 20. Review-sesjonen har lest begge avviste tekstene i .local/explain-refused/run-880.jsonl (ingen fra det merkede settet). Begge åpner med at selskapet ikke har noe driftsgap («Ingen driftsgap er registrert, så vi begynner med kapitalgapene» og «Det finnes ingen driftsresultatgap, så vi begynner …»). Avvisningene er riktige. Skriv avviket i Spec Change Log, med «Meinich, 2026-12-03».

2. Mønsteret går igjen i 5.5a-kjøringen. I .local/explain-refused/run-770.jsonl mangler {{driftsmargin.gap}} i 148 av 177 avviste maler. Det gjelder alle 65 absence_claim (52 åpner med «Ingen …» eller «Det finnes ingen …») og alle 29 causal_phrase. Dumpen 20261202T200536Z har 961 lagrede forklarte maler uten {{driftsmargin.gap}}. Feilraten er altså omtrent 13 % for selskaper uten driftsgap, mot under 1 % for dem med. Linje 85 i scripts/explain/request.ts forbyr allerede dette, men modellen gjør det likevel. Kontroller tallene selv før du bygger på dem.

3. Foreslå én målrettet endring i prompten for payloads der profit_gaps_per_year er tom, for eksempel at første setning skal ha formen til kapitalfragmentet. Den skal stå i Spec Change Log som et unntak fra «ingen annen endring i prompten», med begrunnelsen over. Figurtesten og frasetesten svekkes ikke, og testen «no fragment holds the run-237 skeleton» skal fortsatt bestå. Mål først med tall hva endringen treffer, uten modellkall. Stopp deretter, før noe er sendt, og vis meg endringen og planen for de samme 20.

4. «no_reason 1» er riktig oppførsel. EmptyReason er null når trinn 1 ikke finner noen, eller når ingen AS står igjen etter trinn 2. Siden viser da «Fant ingen …» med en knapp for å utvide båndet (groupTooSmall i src/components/analysis/peer-list.tsx). Ingen endring trengs. Skriv gjerne én linje om dette i Verification.

Ikke kjør restore:documents. Bare totaler for selskaper i det merkede settet, aldri tekst eller orgnr.
```
*Changed:* the miss and `no_reason` in the spec (`a8e032f`); the opening of a text with no profit gap taken from its first item's fragment (`openingOf`), measured before any call; the plans 884 and 885.

**18:25**: the wording approved, yes to both ceilings, and the count of 52 corrected.
```
Fra meg: ordlyden er godkjent, og ja til begge takene: de samme 20 $0,0719 (run.step2 id 884) og kapitalprøven $0,0768 (id 885). Review-sesjonen har lest git diff (bare specen, scripts/explain/request.ts og test/explain/run.test.ts er endret) og begge planpostene: 0 utenfor manifestet, tom withheld_by_checks og ingenting sendt.

Rettelse til tallet 52: regelen var en mal i run-770.jsonl med reason absence_claim som begynner med «Ingen» (13), «Det finnes ingen» (33), «Det er ingen» (5) eller «Selskapet har ingen» (1). Til sammen er det 52. Den forrige prompten nevnte bare de to første formene, og de gir 46. Feilen var review-sesjonens. Bruk 46 med de to formene, eller 52 med de fire, og skriv regelen sammen med tallet i specen.

Rekkefølge:
1. Commit først, i de to stegene du foreslo: avviket i specen, deretter prompten med testen og specens unntak.
2. Kjør `pnpm explain --sample 20 --max-usd 0.0719`, og deretter `pnpm explain --sample-capital 20 --max-usd 0.0768`.
3. Rapporter for hver kjøring:
   - run.step2-id, explained, unchanged og failed per grunn, faktisk kostnad og tokens;
   - om terskelen er nådd (minst 18 av 19 og minst 19 av 20);
   - for kapitalprøven: hvordan det gikk med de 4 som begynner med et kapitalgap;
   - antall lagrede maler som åpner med åpningen til et fragment ordrett, og antall med `retning}} med {{` (skal være 0);
   - at ingen lagret tekst feiler figurtesten eller frasetesten.
4. Hvis begge tersklene er nådd: kjør hele testsuiten (`pnpm test --maxWorkers=2`), lag `pnpm explain --plan --all`, og stopp før taket. Hvis en terskel ikke er nådd: stopp og vis de avviste malene, som ikke kommer fra det merkede settet.

Ikke kjør restore:documents. Bare totaler for selskaper i det merkede settet, aldri tekst eller orgnr.
```
*Changed:* the prompt change committed with its test (`c5cd8ff`); runs 886 (19 of 19) and 887 (17 explained and 1 unchanged, 18 of 20); the plans 888 and 889.

**19:00**: the second miss accepted.
```
Fra meg: jeg godtar avviket i kapitalprøven. Review-sesjonen har lest run.step2 id 886 (19 av 19), 887 (17 forklart + 1 uendret, failed causal_phrase 1 og wrong_figure_name 1), 888 og 889 (tom withheld_by_checks, 0 å sende), og commitene a8e032f og c5cd8ff, som ligger før kjøringene.

1. Skriv det andre avviket i Spec Change Log med «Meinich, 2026-12-03». Ta med begrunnelsen:
   - kapitalprøven tar 4 av 20 som begynner med et kapitalgap, mens hele kjøringen har 70 av 4 573 slike payloads;
   - feilene ligger i den gruppen;
   - i gruppen som bare har styrker (1 062 payloads, omtrent 9 % feil i run 770) åpner ingen lagret tekst med «Ingen …», og alle 4 i de samme 20 besto;
   - prompten endres ikke mer i denne storyen.
2. Kjør `pnpm test --maxWorkers=2`.
3. Lag `pnpm explain --plan --all` og stopp før taket. Rapporter:
   - taket for én sending og over alle forsøk, og det sentrale estimatet;
   - antall som skal sendes, unchanged, stale_failed og withheld_by_checks;
   - document_companies_outside_manifest (skal være 0);
   - sammenligning med run.step2 id 769 og 883.
4. Etter hele kjøringen, når den er godkjent, skal du rapportere feilraten per gruppe mot run 770, bare som totaler. Gruppene er: begynner med profittgap, begynner med kapitalgap (70), og bare styrker (1 062). Det måler endringen i prompten.

Ikke kjør restore:documents. Bare totaler for selskaper i det merkede settet, aldri tekst eller orgnr.
```
*Changed:* the second miss in the Spec Change Log with Meinich's reasons (`34fdec1`); the full run's plan, run 890, with the ceiling $17,3080.

**19:10**: yes to the full run's ceiling.
```
Fra meg: ja til taket $17,3080 for hele kjøringen. Review-sesjonen har lest run.step2 id 890 (10 371 subjekter, 4 632 med peer-gruppe, 59 nothing_to_explain, unchanged 0, tom stale_failed og withheld_by_checks, 0 utenfor manifestet, tomme grupper som i 769 og 883) og commit 34fdec1. Arbeidstreet er rent.

Kjør `pnpm explain --all --max-usd 17.3080`. Når den er ferdig:
1. Kjør `pnpm dump:explanations`, slik specen sier for tiden etter hele kjøringen. Rapporter katalogen og antall og md5 per (sample, status).
2. Lag `pnpm explain --plan --all`. Den skal vise unchanged lik antall forklarte og failed_unchanged lik antall feilede, tom withheld_by_checks og 0 å sende.
3. Rapporter, bare som totaler:
   - run.step2-id, explained og failed per grunn, forsøkene, faktisk kostnad og tokens;
   - lost_batches og stale_kept;
   - feilraten per gruppe mot run 770: begynner med profittgap (3 441), begynner med kapitalgap (70) og bare styrker (1 062);
   - antall lagrede maler med `retning}} med {{` (skal være 0);
   - antall lagrede maler som har profittfragmentet ordrett, og hvor mange som åpner ordrett med åpningen til kapital- eller styrkefragmentet;
   - andelen maler med skjelettet, med begge formene fra beslutning 1;
   - «samlet» om arbeidskapitalen, og hvor mange som åpner med «Ingen …», «Det finnes ingen …», «Det er ingen …» eller «Selskapet har ingen …».
4. Stopp deretter, før du trekker de 30. Jeg vil se tallene før lesingen.

Ikke kjør restore:documents. Bare totaler for selskaper i det merkede settet, aldri tekst eller orgnr.
```
*Changed:* run 891 refused before the model: the plan printed the ceiling rounded to nearest, below the exact ceiling. Nothing was sent.

**19:17**: yes to $17,3081.
```
Fra meg: ja til $17,3081 for hele kjøringen. Review-sesjonen har lest run.step2 id 891 (0 sendt, 0 tokens, tom stale_failed), og register.explanation har fortsatt bare 36 forklarte og 2 feilede prøverader. Kontrollen nektet riktig: dollars() i scripts/explain/run.ts:397 bruker toFixed(4), som runder til nærmeste, mens kontrollen sammenligner med det eksakte taket.

Kjør `pnpm explain --all --max-usd 17.3081`. Gjør deretter trinn 1–3 fra forrige prompt, og stopp før trekningen av de 30.

Skriv til slutt et punkt i deferred-work.md, eiet av denne storyen eller av Story 5.7. Punktet: --plan og avvisningsmeldingen skal runde taket opp til fire desimaler (ROUND_UP), så tallet som vises alltid går gjennom --max-usd. Ta med en test der det eksakte taket ligger mellom to firedesimalstall. Run.step2 id 891 er beviset. Ikke endre koden før hele kjøringen er ferdig og tallene er rapportert.

Ikke kjør restore:documents. Bare totaler for selskaper i det merkede settet, aldri tekst eller orgnr.
```
*Changed:* run 892: 4 518 explained and 55 failed for $1,1320; the dump `20261203T193246Z`; run 893 with every stored text passing both tests; the rounding as a `deferred-work.md` entry (`a220065`).

**19:51**: draw the 30.
```
Fra meg: tallene er godkjent. Review-sesjonen har lest run.step2 id 892 (4 931 sendt over 4 573, 261 og 97, 4 518 forklart, refused_written 51, refused_labelled 4, lost_batches 0) og 893 (unchanged 4 518, failed_unchanged 55, tom withheld_by_checks), manifestet i .local/explanation-dumps/20261203T193246Z (4 611 rader, md5 per gruppe som rapportert) og commit a220065.

Trekk de 30 nå, etter beslutning 9: readingDraw med seedstrengen peerless-5.5b-reading, bare forklarte rader fra hele kjøringen og ingen prøverader, utenfor det merkede settet. Fyll dem med fillParts slik siden viser dem, og skriv dem uten orgnr til .local/reading-5.5b/. Lag én fil per tekst, nummerert 01–30, og én oversiktsfil. Under hver tekst skal merknaden stå, hvis analysen har en, slik kortet viser den.

Rapporter:
- filene som er skrevet;
- fordelingen av de 30 på de tre gruppene (begynner med profittgap, begynner med kapitalgap, bare styrker);
- hvor mange som har profittfragmentet ordrett, skjelettet (begge formene) og «samlet»;
- at alle 30 består figurtesten og frasetesten mot dagens analyse.

Stopp deretter. Jeg leser de 30 selv før noe mer skjer. Funn blir regler i frasetesten, målt over alle lagrede maler først, slik beslutning 9 sier.

Ikke kjør restore:documents. Bare totaler for selskaper i det merkede settet, aldri tekst eller orgnr.
```
*Changed:* the 30 texts drawn with `readingDraw` outside the labelled set and written to `.local/reading-5.5b/`, every one passing both tests.

**2026-12-04 07:09**: Meinich's reading of the 30, and the third prompt change.
```
Fra meg: lesingen av de 30 er gjort (Meinich, 2026-12-04). Funnene er tellet av review-sesjonen over de 4 518 forklarte, ikke-prøve-radene i register.explanation (bare totaler):
1. «på grensen for beste fjerdedel» høres rart ut. Det kommer fra profittfragmentet og står i 3 113 maler.
2. En verdi mellom to komma («Totalkapitalrentabiliteten, 49,0 %, er …», «…fjerdedel, {{x.beste}}, ville …») gir tunge setninger. Mønsteret ', {{x.egen|beste}}, ' står i 4 085 maler og kommer fra alle tre fragmentene.
3. En plassering uten «av {{antall}}» («bedre enn 91 %», «av de andre») sier ikke hvor mange det gjelder. Det står i 1 287 maler, 40 av dem med «av de andre».
4. «Engelsk» gjaldt rammen rundt lesefilene, ikke tekstene. Skriv rammen på norsk ved neste trekning.
5. «−106,9 %» er minustegnet fra format.ts. Det skal ikke endres.
4 395 av 4 518 maler treffer minst ett av punktene 1–3. Derfor holder ikke beslutning 9 alene, og jeg velger dette:

- Skriv alt dette i Spec Change Log med «Meinich, 2026-12-04»: funnene, tallene, at dette er tredje og siste endring i prompten i denne storyen, og at de 30 trekkes og leses på nytt fra den nye kjøringen.
- Tre nye grunner i frasetesten, med known-bad- og known-good-tilfeller. De gjør testen strengere, aldri svakere:
  a) «på grensen for beste fjerdedel»;
  b) en egen- eller beste-slot mellom to komma rett etter et navn eller en frase;
  c) en plassering-slot som ikke følges av «av {{antall}}».
  Mål hver grunn over alle lagrede maler før du endrer prompten, og rapporter totalene.
- Skriv om alle tre fragmentene så de består begge testene, de nye grunnene og testen «no fragment holds the run-237 skeleton». Ordlyden jeg ønsker:
  - profitt: «I {{aar}} er driftsmarginen {{driftsmargin.egen}}, den ligger {{driftsmargin.retning}} og er bedre enn {{driftsmargin.plassering}} av {{antall}}. Hvis driftsmarginen hadde vært {{driftsmargin.beste}}, som er grensen for beste fjerdedel, ville driftsresultatet økt med {{driftsmargin.gap}} per år.»
  - kapital: «Omløpshastigheten er {{oml.egen}} og ligger {{oml.retning}}. Hvis den hadde vært {{oml.beste}}, som er grensen for beste fjerdedel, ville det frigjøre {{oml.gap}} i kapital én gang, {{oml.rang}}.»
  - styrke: «Totalkapitalrentabiliteten er {{totalkapitalrentabilitet.egen}}, den ligger {{totalkapitalrentabilitet.retning}} og er bedre enn {{totalkapitalrentabilitet.plassering}} av {{antall}}.»
  Hvis en formulering ikke består en test, si hvilken og hvorfor, og foreslå den minste endringen. Ikke svekk testen.
- Commit i logiske steg: spec, testgrunner, fragmenter. Lag deretter planene for de samme 20 og for kapitalprøven, og stopp før takene.

Ikke kjør restore:documents. Bare totaler for selskaper i det merkede settet, aldri tekst eller orgnr.
```
*Changed:* the BMAD session stopped before any commit: rule c, as written, conflicted with `slot_used_twice` in 1 278 of its 1 287 hits, and it offered three alternatives.

**07:13**: alternative 1, with two adjustments.
```
Fra meg: alternativ 1, med to justeringer. Feilen i grunn c var review-sesjonens: den så ikke at {{antall}} bare kan brukes én gang (slot_used_twice). Tellingene dine (1 278 av 1 287 med to eller flere plasseringer) er godtatt.

1. Grunn c: den første plasseringen i teksten følges av «av {{antall}}». Hver senere plassering følges av den faste frasen «av de sammenlignbare selskapene», lagt i phrases.ts. Alt annet avvises, også «av de andre», «av de samme selskapene» og ingenting. Hvis «av de sammenlignbare selskapene» krasjer med en eksisterende regel, si hvilken og stopp.
2. Styrkefragmentet: «Totalkapitalrentabiliteten er {{totalkapitalrentabilitet.egen}}, den ligger {{totalkapitalrentabilitet.retning}} og er bedre enn {{totalkapitalrentabilitet.plassering}} av de sammenlignbare selskapene.» Fragmenttesten leser de tre fragmentene etter hverandre som én tekst, slik du foreslo.
3. Kapitalfragmentet: «… Hvis den hadde vært {{oml.beste}}, som er grensen for beste fjerdedel, ville den frigjort {{oml.gap}} i kapital én gang, {{oml.rang}}.» Det er parallelt med «ville … økt» i profittfragmentet.
4. Åpningstesten fra 3. desember oppdateres til «Totalkapitalrentabiliteten er». Det er ventet og ingen svekkelse. openingOf skal fortsatt hente ordene fra fragmentene.

Ellers som du beskrev:
- Spec Change Log med «Meinich, 2026-12-04»: funnene, tallene, valget for c med review-sesjonens feil, tredje og siste endring i prompten, og at de 30 trekkes og leses på nytt med ramme på norsk.
- Frasetesten får tre nye grunner med known-bad- og known-good-tilfeller, plassert slik du foreslo.
- Fragmentene skrives om, med testene.
- Tre commits. Kjør deretter hele testsuiten, lag planene for de samme 20 og for kapitalprøven, og stopp før takene.

Rapporter også hvor mange av de 4 518 lagrede malene de tre grunnene avviser med den endelige c.

Ikke kjør restore:documents. Bare totaler for selskaper i det merkede settet, aldri tekst eller orgnr.
```
*Changed:* the reading and the change in the spec (`80ec3da`); the three fragments rewritten, with «ville den frigjort» as the capital fragment's smallest change, and a prompt sentence on the placements' counts (`a0e4e8f`); `value_between_commas`, `on_the_boundary` and `placement_without_count` (`815b656`); the plans 894 and 895.

**07:32**: yes to both samples' ceilings.
```
Fra meg: ja til $0,0724 for de samme 20 (run.step2 id 894) og $0,0773 for kapitalprøven (id 895). Review-sesjonen har lest commitene 80ec3da, a0e4e8f og 815b656, diffen i scripts/explain/request.ts, src/explanation/phrases.ts og test/explanation/phrase-test.test.ts, og planpostene: 20 og 349 med peer-gruppe, unchanged 0, tom withheld_by_checks, 0 utenfor manifestet. Setningen om plasseringene i SYSTEM_PROMPT skal stå.

Kjør `pnpm explain --sample 20 --max-usd 0.0724`, og deretter `pnpm explain --sample-capital 20 --max-usd 0.0773`. Rapporter for hver kjøring:
- run.step2-id, explained, unchanged og failed per grunn, forsøkene, faktisk kostnad og tokens;
- om terskelen er nådd (minst 18 av 19 og minst 19 av 20);
- hvor mange lagrede maler de tre nye grunnene og value_after_direction ville avvist (skal være 0), og hvor mange som følger hvert fragment ordrett;
- at ingen lagret tekst feiler figurtesten eller frasetesten.

Hvis begge tersklene er nådd: lag `pnpm explain --plan --all` og stopp før taket. Rapporter taket rundet opp, i tillegg til det planen viser. Hvis en terskel ikke er nådd: stopp og vis de avviste malene, som ikke kommer fra det merkede settet.

Ikke kjør restore:documents. Bare totaler for selskaper i det merkede settet, aldri tekst eller orgnr.
```
*Changed:* runs 896 (19 of 19) and 897 (17 explained and 1 unchanged, 18 of 20); the plans 898 and 899.

**07:45**: the third miss accepted.
```
Fra meg: jeg godtar avviket i kapitalprøven igjen, 18 av 20. Review-sesjonen har lest run.step2 id 896 (19 av 19 på første forsøk), 897 (17 forklart + 1 uendret, failed causal_phrase 1 og placement_without_count 1, forsøk 19, 5 og 2), 898 og 899 (tom withheld_by_checks, 0 å sende, refused_labelled 0), og arbeidstreet er rent på 815b656.

1. Skriv avviket i Spec Change Log med «Meinich, 2026-12-04»: tredje gang med samme mønster, begge feilene blant de 4 av 20 som begynner med et kapitalgap (70 av 4 573 i hele kjøringen), de samme 20 fikk 19 av 19, og prompten endres ikke mer i denne storyen. Commit.
2. Lag `pnpm explain --plan --all` og stopp før taket. Rapporter:
   - taket over alle forsøk slik planen viser det, og rundet opp til neste fjerdedesimal;
   - taket for én sending og det sentrale estimatet;
   - antall som skal sendes, unchanged, stale_failed og withheld_by_checks per grunn (de fleste av run 892s rader ventes her);
   - document_companies_outside_manifest (skal være 0);
   - sammenligning med id 890.

Ikke kjør restore:documents. Bare totaler for selskaper i det merkede settet, aldri tekst eller orgnr.
```
*Changed:* the third miss in the Spec Change Log (`baca3d7`); the full run's plan, run 900, with the ceiling $17,4065 and none withheld by the checks.

**07:55**: yes to the full run's ceiling.
```
Fra meg: ja til $17,4065 for hele kjøringen. Review-sesjonen har lest run.step2 id 900 (10 371 subjekter, 4 632 med peer-gruppe, 59 nothing_to_explain, unchanged 0, failed_unchanged 0, tom stale_failed og withheld_by_checks, 0 utenfor manifestet, tomme grupper som i 890) og commit baca3d7. Arbeidstreet er rent. Forventningen min om withheld_by_checks var feil: X1 teller bare rader med samme digest, modell og prompt.

Kjør `pnpm explain --all --max-usd 17.4065`. Når den er ferdig:
1. Kjør `pnpm dump:explanations`. Rapporter katalogen og antall og md5 per (sample, status). Ingen eldre dump slettes.
2. Lag `pnpm explain --plan --all`. Den skal vise unchanged lik antall forklarte og failed_unchanged lik antall feilede, tom withheld_by_checks og 0 å sende.
3. Rapporter, bare som totaler:
   - run.step2-id, explained og failed per grunn, forsøkene, faktisk kostnad og tokens, lost_batches og stale_kept;
   - feilraten per gruppe mot run 892 og 770: begynner med profittgap (3 441), begynner med kapitalgap (70) og bare styrker (1 062);
   - antall lagrede maler som treffer value_after_direction, value_between_commas, on_the_boundary og placement_without_count (skal alle være 0);
   - antall som følger hvert fragment ordrett.
4. Trekk de 30 på nytt fra denne kjøringen, med readingDraw og seedstrengen peerless-5.5b-reading. Bare forklarte rader fra hele kjøringen, ingen prøverader, utenfor det merkede settet. Skriv dem til en ny mappe, .local/reading-5.5b-2/, og la den første trekningen stå. Rammen skal være på norsk («Tekst 01», «Gruppe», «Regnskapsår», «Merknad»). Fyll tekstene med fillParts, og skriv merknaden slik kortet viser den. Rapporter fordelingen på gruppene, og at alle 30 består figurtesten og frasetesten.
5. Stopp deretter. Jeg leser de 30 på nytt.

Ikke kjør restore:documents. Bare totaler for selskaper i det merkede settet, aldri tekst eller orgnr.
```
*Changed:* run 901: 4 541 explained and 32 failed for $1,1154; the dump `20261204T081007Z`; run 902; the failure rate per group against runs 892 and 770; the 30 drawn again from run 901 into `.local/reading-5.5b-2/`, with a Norwegian frame.

**08:25**: no findings in the second reading; the seed commit.
```
Fra meg: lesingen av de 30 fra run 901 (.local/reading-5.5b-2/) er gjort: ingen funn (Meinich, 2026-12-04). Review-sesjonen har lest run.step2 id 901 (4 541 forklart, 32 feilet, 4 758 sendt, 0 tapte batcher), 902 (unchanged 4 541, failed_unchanged 32, tom withheld_by_checks) og manifestet i .local/explanation-dumps/20261204T081007Z (4 611 rader, md5 per gruppe som rapportert). Arbeidstreet er rent på baca3d7. Gå videre til seed-commiten.

Rekkefølge, i logiske commits:

1. Lesingen i specen og i session-filen i docs/ai-sessions/: første lesing (run 892, fem kommentarer, tallene og hva de førte til) og andre lesing (run 901, de samme 30 selskapene, ingen funn). Kryss av «The draw and Meinich's reading». Matrisen er frosset, så legg testnavnene for value_between_commas, on_the_boundary og placement_without_count i Spec Change Log, med fil og navn for hver test som feiler når vakten fjernes.

2. Avrundingen fra deferred-work.md (eiet av 5.5b, før seed-commiten, bevis run.step2 id 891):
   - --plan og avvisningsmeldingen runder taket opp (ROUND_UP) til fire desimaler, slik at tallet som vises alltid går gjennom --max-usd.
   - Ta med en test der det eksakte taket ligger mellom to firedesimalstall, og vis at den feiler med den gamle avrundingen.
   - Bekreft at promptHash ikke endres. `pnpm explain --plan --all` skal fortsatt vise unchanged 4 541 og failed_unchanged 32.
   - Merk punktet som løst i deferred-work.md.

3. Seed-commiten:
   - Sett EXPLANATIONS_IN_SEED til true.
   - Kjør `pnpm seed:export` på databasen slik den står nå: seedet og med run 901, uten restore:documents.
   - `seed/demo/explanation.csv` skal ha 4 573 rader fra hele kjøringen (4 541 forklart og 32 feilet), ingen prøverader, og alle i det merkede settet, etter beslutning 4.
   - Kjør `pnpm seed` to ganger. Hver gang skal den laste 4 541 forklarte og 32 feilede, og holde tilbake 0. Kjør deretter `pnpm seed:export`, og `git status seed/` skal vise at ingenting er endret.
   - Erstatt testen «the committed seed holds no explanation» med «every committed explanation loads with no row withheld».
   - Mål tiden `pnpm seed` bruker med og uten forklaringene. Bestem CI-timeouten etter beslutning 7 (13 min + 2 × tillegget), og skriv tallene.

4. E2e etter beslutning 8:
   - demo A sitt kort viser den lagrede teksten, og hvert tall er en lenke;
   - for selskapet utenfor demodataene står merknaden én gang;
   - den tredje none-sjekken følger selskapet den leser.

5. Payload-veksten per fane etter gzip mot main. Skriv den i specen, og senere i PR-en.

6. En egen review-runde (bmad-code-review) på alt som har kommet siden 5057f85. Triagen skal ligge i specens Review Triage Log som runde 2, og rettingene i en egen commit.

7. Full verifisering i AGENTS.md-rekkefølgen, steg 1–7, med det nye steg 7:
   - `pnpm restore:explanations` fra dumpen 20261204T081007Z: den skal hoppe over 4 573 identiske rader og sette inn de 38 prøveradene;
   - `pnpm explain --plan --all`: unchanged lik antall forklarte i seeden, failed_unchanged lik antall feilede, tom withheld_by_checks og 0 å sende;
   - `pnpm restore:documents` til slutt.
   Kryss av de siste oppgavene i Tasks, og flytt specen og storyen videre etter reglene.

8. AI-loggen med tester for hver påstand, «Planning documents:»-linjen klar (PRD FR-73 og epics.md hvis ordlyden om seeden endres, med (change) i .memlog.md), session-filen og sesjonsloggen.

Stopp før push og PR. Rapporter commitene, tallene fra steg 3, 5 og 7, triagen fra steg 6 og om CI-timeouten endres.

Regler som gjelder hele veien:
- Rader endres bare gjennom pnpm seed, restore:documents, restore:explanations og explain sine egne skrivinger. Spør meg før noe annet.
- restore:documents kjøres først i steg 7.
- Ingen modellkall uten mitt ja.
- Bare totaler for selskaper i det merkede settet, aldri tekst eller orgnr i terminal, spec, PR eller logg. Seedfilen er unntaket, etter beslutning 4.
```
*Changed:* the two readings in the spec and the session file (`0591028`); the ceiling rounded up (`c3f5fd4`); the full run's rows in the seed (`b279f4f`); e2e for the seeded card (`37b42c4`); the payload growth per tab (`5f35554`); review pass 2 and its fixes (`d9a0194`, `f6042d8`). The chromium e2e run stopped on low memory, and the BMAD session asked about the seed time and review finding 2-D1.

**10:54**: the answers to both questions, and a fix to the seed time first.
```
Fra meg: svar på de to spørsmålene, og én retting først. Review-sesjonen har lest commitene 0591028–f6042d8 (arbeidstreet er rent), scripts/seed-load.ts:265 (subjectAnalysis per rad) og scripts/explain-compute.ts:94 (subjectAnalysis kaller candidatesOf for hver rad).

1. Seed-tiden skal rettes nå (Meinich, 2026-12-04). pnpm seed bruker 198 s mot 2,5 s fordi lasteren leser kandidatene i hele bransjen på nytt for hver av de 4 573 radene. pnpm explain leser dem én gang per bransje og år.
   - Les kandidatene én gang per (naeringskode1, filingYear) i lastetransaksjonen, for eksempel med et kart som lever like lenge som lastingen.
   - Figurtesten og frasetesten skal kjøres som før mot den samme analysen.
   - Ta med en test som viser at kandidatene leses én gang per bransje og år, og som feiler når kartet fjernes.
   - Mål pnpm seed på nytt, to ganger.
   - Vurder CI-timeouten på nytt etter beslutning 7 (13 min + 2 × tillegget). Hvis estimatet ikke lenger nærmer seg 20, går timeouten tilbake til 20. Skriv tallene i specen og README.
   - Egen commit.

2. Svaret på 2-D1 (Meinich, 2026-12-04): tekstene tilfører lite som en fast mal ikke ville gjort. 2 876 av 4 541 lagrede maler (84 % av dem med driftsresultatgap) har hele profittfragmentet ordrett, og modellen binder stort sett bare sammen styrker og kapitalgap i rekkefølgen payloaden allerede gir. Dette er et funn for prosjektets hovedmåling, «regler før modell»: en deterministisk mal kunne laget de fleste tekstene, og den er en kandidat etter v1. Skriv svaret i session-filen. Legg også funnet inn som et åpent spørsmål i PRD-en eller som et punkt i epics.md for tiden etter v1, med en (change)-linje i .memlog.md. Ikke bare i deferred-work.md.

3. Full verifisering på nytt fra steg 1, fordi koden er endret. E2e kjøres med én worker og ett prosjekt om gangen, synthetic sist: --project=chromium, --project=db-down og --project=synthetic --no-deps. Hvis chromium stopper på minne igjen, stopp og si fra. Ikke del opp eller hopp over tester.

4. Steg 7 slik AGENTS.md sier: restore:explanations fra dumpen 20261204T081007Z (skal hoppe over 4 573 identiske rader og sette inn 38), pnpm explain --plan --all (unchanged 4 541, failed_unchanged 32, tom withheld_by_checks, 0 å sende), og restore:documents til slutt.

5. Steg 8: AI-loggen med tester for hver påstand, «Planning documents:»-linjen, Tasks krysset av, spec og story flyttet videre etter reglene, session-filen og sesjonsloggen.

Stopp før push og PR. Rapporter den nye seed-tiden, CI-timeouten, e2e-tallene per prosjekt og tallene fra steg 7.

Regler: rader endres bare gjennom pnpm seed, restore:documents, restore:explanations og explain sine egne skrivinger. Spør meg før noe annet. Ingen modellkall. Bare totaler for selskaper i det merkede settet.
```
*Changed:* the BMAD session stopped before the fix: it measured the load phase by phase and found that the candidates are already read once per industry and year, and that the time goes to `defaultAnalysis`. Meinich's answer to 2-D1 as the PRD's open question 28 (`8ca6a68`).

**11:06**: alternative 1, keeping the CI timeout at 30.
```
Fra meg: alternativ 1. Premisset i punkt 1 var review-sesjonens feil. Den så at subjectAnalysis kaller candidatesOf, men ikke kartet (WeakMap per klient, så per bransje og år) i scripts/explain-compute.ts:34. Review-sesjonen har lest den koden og commit 8ca6a68.

1. Behold CI-timeouten på 30 minutter. Skriv målingen din i specen, fase for fase (kandidatlesinger 0,8 s, defaultAnalysis 138,3 s, loadSubject 32,4 s, figurtesten 1,6 s, frasetesten 1,9 s), sammen med begrunnelsen for 30 etter beslutning 7. README beholder «3–4 minutter».
2. Legg til testen som låser at kandidatene leses én gang per bransje og år når flere rader går gjennom den samme klienten. Den skal feile når kartet i candidatesOf fjernes. Vis feilen. Egen commit.
3. Lag et punkt i deferred-work.md, eiet av Story 5.7: pnpm seed bruker omtrent 3,3 min på forklaringene, nesten alt i defaultAnalysis (ca. 30 ms per rad). Det er motorarbeid, som også påvirker digesten, og det krever en egen beslutning. Ta med målingen og tallene for CI-timeouten.
4. Deretter: full verifisering fra steg 1, steg 7 og steg 8 som i forrige prompt. E2e kjøres med ett prosjekt om gangen, og du stopper og sier fra hvis chromium går tom for minne. Stopp før push og PR.

Regler: rader endres bare gjennom pnpm seed, restore:documents, restore:explanations og explain sine egne skrivinger. Spør meg før noe annet. Ingen modellkall. Bare totaler for selskaper i det merkede settet.
```
*Changed:* the test that pins one candidate read per industry and year (`395e0f0`); the measurement and the timeout's reason in the spec (`7b270eb`); full verification steps 1–7 again, with step 7's new order, run.step2 id 956; the AI log, the session file and the session log (`8c2a939`, `0aa4932`, `b896a00`).

**11:53**: push and open the PR.
```
Fra meg: push og åpne PR-en. Review-sesjonen har lest run.step2 id 956 (unchanged 4 541, failed_unchanged 32, tom withheld_by_checks), seed/demo/explanation.csv (4 573 rader: 4 541 forklarte og 32 feilede, ingen prøverader), ci.yml (timeout-minutes 30) og specens og sprint-status' status. Den har også skannet diffen mot origin/main: ingen lagt til linje har orgnr fra det merkede settet, og det finnes ingen nøkler.

1. Push story/5.5b-explanation-review.
2. Åpne PR mot main med tittelen «Story 5.5b: 30 explanations read by a person, and the seed». Brødteksten skal ha:
   - Closes #104, og FR-52, FR-54 og FR-73;
   - de tre endringene i prompten (profittfragmentet, åpningen uten driftsresultatgap, de tre fragmentene etter lesingen), hver med tallene den bygde på;
   - kjøringene med run.step2-id og kostnad: 877, 880, 886, 887, 892, 896, 897 og 901, til sammen omtrent $2,29, hver etter Meinichs ja til taket. Avviket i kapitalprøven tre ganger, godtatt av Meinich med begrunnelse;
   - de to lesingene (run 892: fem kommentarer; run 901: ingen funn) og svaret på 2-D1, med PRD-ens åpne spørsmål 28;
   - payload-veksten per fane etter gzip, seed-tiden fase for fase og CI-timeouten på 30 med begrunnelsen;
   - hvordan det er testet: full verifisering steg 1–7 med tallene;
   - «Planning documents:»-linjen din, ordrett;
   - lenke til session-filen i docs/ai-sessions/;
   - bare totaler for selskaper i det merkede settet. Si at seedfilen har tekstene deres etter beslutning 4.
3. Legg PR-lenken inn i session-filen, commit og push.
4. Rapporter PR-nummeret og CI-status. Ikke merge.
```
*Changed:* the branch pushed, PR #106 opened and linked in the session file (`44fef09`).

**13:01**: the review's one finding.
```
Fra meg: reviewen av PR #106 er postet (https://github.com/IBE160-2026/G97-meinich/pull/106#pullrequestreview-6189401840, review-sesjonen, på 44fef09). Én ting skal rettes før merge, i linjekommentaren på prd.md:1259.

1. PRD §10, SM-4: oppdater til kjøringen som leveres. Kildene er run.step2 id 901 (4 541 forklart og 32 feilet etter 4 758 sendt) og id 956 (unchanged 4 541, failed_unchanged 32), lest av review-sesjonen.
   - Overskriften og «The full run» skal beskrive run 901: 4 541 lagret og 32 registrert som feilet, uten at noen lagret tekst feiler figurtesten eller frasetesten. Behold run 464 med sine tall som historikk i én setning.
   - Erstatt «What it does not show»-setningen med svaret fra lesingen: tekstene tilfører lite en fast mal ikke ville gjort (2 876 av 4 541 maler har hele profittfragmentet ordrett), med henvisning til åpent spørsmål 28.
   - Legg en (change)-linje i .memlog.md.
2. Legg triagen av reviewen inn i specens Review Triage Log som review-sesjonens runde. Ett funn rettes (SM-4). Resten er sjekket uten endring, og e2e/oversikt.spec.ts:577 er notert som en liten ting.
3. Én commit for PRD-en og en egen for triagen. Push, og rapporter CI-status. Ikke merge.

Bare totaler for selskaper i det merkede settet.
```
*Changed:* SM-4 in the PRD describes run 901, with a `(change)` line (`983f59d`); the triage as review pass 3 (`03d6f9c`).

### Prompts to the review session

- `gi prompt for 5.5b` (2026-12-02 21:08): the review session read Story 5.5b in `epics.md`, counted the entries owned by 5.5b in `deferred-work.md`, counted the labelled set's rows in `register.explanation` (totals only), and drafted the 21:10 prompt, with the blinding as Meinich's decision (d).
- The BMAD session's checkpoint with nine questions (2026-12-02 21:18): the review session checked question 3 in the database (document rows of 1 168 companies against 331 in the seed) and drafted the 21:19 prompt with Meinich's answers.
- The BMAD session's spec put forward for approval (2026-12-02 21:21): the review session counted «{{x.retning}}, med {{x.egen}}» (58 more templates) and drafted the 21:22 prompt.
- `nå?` (2026-12-03 17:16), `docker oppe men hvor skal bmad videre nå?` (2026-12-03 17:18) and two screenshots of the BMAD session with `Da er vi riktig sted her sant?` (2026-12-03 17:20) and `Hva skjer her nå?` (2026-12-03 17:29): the review session read run.step2 ids 875 to 879 and the branch, confirmed where the BMAD session was, explained that the text at the bottom of the window came from `/auto-mode-setup`, not the BMAD session, and drafted the 17:19 and 17:29 prompts.
- The BMAD session's report of run 880 and `no_reason 1` (2026-12-03 18:09): the review session found the capital sample below its threshold, which the report had not said, read the two refused texts (not in the labelled set), counted the same pattern in run 770's refusals, found `no_reason` correct by the rule of Story 2.10, and drafted the 18:11 prompt.
- The reports of the prompt change, runs 886 and 887, the plan 890, the refusal 891 and run 892 (2026-12-03 18:24, 2026-12-03 18:59, 2026-12-03 19:08, 2026-12-03 19:16 and 2026-12-03 19:50): the review session checked each against `run.step2`, the branch and the dump's manifest, found the rounding behind run 891's refusal in `scripts/explain/run.ts`, and drafted the 18:25, 19:00, 19:10, 19:17 and 19:51 prompts.
- The report of the draw (2026-12-03 20:03) and `hvordan leser jeg de 30 tekstene?` (2026-12-03 20:05): the review session checked that `.local/` is gitignored, gave five questions to ask of each text and opened the texts in the file pane.
- `se kommentarer:` (2026-12-04 07:08), with Meinich's five comments on the 30 texts:
  > * på grensen for beste fjerdedel = høres litt rart ut å skrive
  > * Det som er på engelsk må på norsk
  > * Trenger ikke bindestrek her: I 2025 er driftsmarginen −106,9 %
  > * Dårlig setning med mye komma: Totalkapitalrentabiliteten, 49,0 %, er bedre enn 91 % og ligger over medianen.
  > * "Av de andre" er litt dårlig bruk av ord i sammenligning med andre

  The review session counted each over the 4 518 stored templates (totals only): three came from the prompt's fragments and together hit 4 395 templates, the English was the reading files' frame, and the minus sign is `format.ts`'s. It drafted the 07:09 prompt, with rule c wrong.
- The BMAD session's report of the conflict in rule c (2026-12-04 07:12): the review session agreed that the error was its own and drafted the 07:13 prompt with alternative 1 and «av de sammenlignbare selskapene».
- The report of the three commits and the plans (2026-12-04 07:30): the review session checked the fragments word for word and the order of the commits, and drafted the 07:32 prompt.
- The report of runs 896 and 897, and `går det ikke fint med 18 da?` (2026-12-04 07:45): the review session answered yes, because the sample takes 4 of 20 from a group of 70 in 4 573, and drafted the 07:45 prompt.
- The reports of plan 900 and of run 901 with the new draw (2026-12-04 07:55 and 2026-12-04 08:21): the review session checked the exact ceiling ($17,40645135), the run, the plan 902 and the dump, opened the new texts in the file pane, and drafted the 07:55 prompt.
- `ingen funn, gi prompt for seed-commiten` (2026-12-04 08:23): the review session read the spec's open tasks and the deferred rounding entry, and drafted the 08:25 prompt.
- The BMAD session's report with two questions (2026-12-04 10:49): the review session asked Meinich both with two choices; Meinich chose «Lite (anbefalt)» for 2-D1 and «Rett nå (anbefalt)» for the seed time, and the review session drafted the 10:54 prompt, with a wrong premise about the candidate reads.
- The BMAD session's report that the premise did not hold (2026-12-04 11:03): the review session read `candidatesOf`'s cache, said the error was its own, and drafted the 11:06 prompt.
- The report of full verification (2026-12-04 11:53): the review session read run.step2 id 956, the seed file, `ci.yml` and the statuses, scanned the diff for labelled-set orgnrs and keys, and drafted the 11:53 prompt.
- The report of PR #106 (2026-12-04 12:05): the review session checked the PR's head, body and CI.
- `lag review-utkast` (2026-12-04 12:18): the review session read the whole diff and found that SM-4 in the PRD still described run 464, and drafted the review with nine line comments.
- `post review` (2026-12-04 13:00): the review session posted it on `44fef09` and drafted the 13:01 prompt.
- The report of the SM-4 fix (2026-12-04 13:07) and `ci er grønn` (2026-12-04 13:26): the review session checked `983f59d` and `03d6f9c` and CI.
- `merget` (2026-12-04 13:27): the review session reset `main`, deleted the branch, set the spec and the story to `done`, moved the seed-time entry co-owned with Story 5.7 to that story, added the session file's Merge section (`cc29951`), and wrote this section.

### Result

Three prompt changes, each from a measurement: the profit fragment no longer writes a value after its direction; a text with no profit gap opens with its first item's name; and after Meinich's reading of 30 texts the three fragments were rewritten and three phrase-test reasons added. The full run the seed ships (run 901) stored 4 541 texts and failed 32, for $1,1154; the story's model calls cost about $2,29 in all. A second reading of the same 30 companies found nothing. Meinich's answer to 2-D1, that the texts add little a fixed template would not, is the PRD's open question 28. `seed/demo/explanation.csv` holds the 4 573 full-run rows, the labelled set's included by decision 4; `pnpm seed` takes about 3,3 min with them, and CI's limit is 30 minutes. PR #106 was merged on 2026-12-04 as `b9d2c1b` and closed #104.

### Checks before merging

- CI green on `44fef09` (run 47329452999, 18 min 11 s) and on `03d6f9c` (run 47339833883).
- The review session's review with nine line comments, one asking for a change before merge (SM-4), fixed in `983f59d`: https://github.com/IBE160-2026/G97-meinich/pull/106#pullrequestreview-6189401840.

## Story 5.8: The first visit — examples, questions and the peer list (#105, PR #107)

Every `Fra meg:` prompt below was drafted by the review session and pasted by the human, who made the decisions in it. The story began as issue #105 («UX changes before Story 5.7»), planned on `main` and built before Story 5.6. The BMAD session's transcript was compacted once (2026-12-04 17:21); that summary is not a prompt. The 18:10 prompt is the BMAD session's own report, pasted back into it by the human. Two prompts hold errors of the review session's, each found by the BMAD session: the 09:20 prompt asked for `pnpm test:db` and `pnpm test:ingest` to be listed as run, though neither had run in full on the branch; and the 09:53 prompt gave 68 of demo B's band-0 peers in the labelled set, where the three reason forms in `seed/allow-list.json` that name B at band 0 give 72.

### Prompts to the BMAD session

**2026-12-04 13:34**: the prompt that turned issue #105 into a story.
```
Fra meg:

Planlegging på main, ingen kode ennå: gjør issue #105 («UX changes before Story 5.7», https://github.com/IBE160-2026/G97-meinich/issues/105) til en story. Issuet sier selv at planleggingen legger den til i epics.md eller i en eksisterende story. Review-sesjonen har lest issuet og de to kommentarene, og sjekket at epics.md ikke har noen story for det (Story 5.1–5.7, linje 2538–2816). sprint-status.yaml har 5.6 og 5.7 i backlog, og 5.5b er done (PR #106, b9d2c1b).

1. Les issuet og begge kommentarene selv. Funnene er fra en ren klone av b1c3f9c, før 5.5b. Sjekk hvert punkt mot main i dag (9431279) og si hvilke som fortsatt gjelder. Tallene i punktene (296 selskaper, siden er 12 900 px høy, «midtre halvdel −13,3 til 13,3 %») skal leses på nytt, ikke tas for gitt.

2. Foreslå en ny story før 5.6, med nummer og tittel. Punkt 1–8 i «In scope before 5.7» er omfanget. Hvert punkt skal ha et akseptkriterium og være koblet til FR-ene det gjelder: forsiden er FR-61, fanene FR-62, og peer-lista og trakten er FR-10 og FR-15. Sjekk koblingen i PRD-en selv. Ta med:
   - punkt 3: lenken bygges med serialize i src/url/analysis-state.ts, ingen annen fil i src/ skal inneholde /analyse/, og den åpner ett selskap om gangen, ikke screening (PRD §5);
   - punkt 5: setningen skal bygge på den committede rapporten analysis/output/layer-measurement-62100.md, ikke på et tall skrevet inn for hånd;
   - punkt 8 er en kontroll, ikke en kjent feil;
   - «Explicitly not in this issue» står som utenfor omfanget, med grunnen fra issuet.

3. Spørsmål jeg avgjør ved sjekkpunktet, med din anbefaling for hvert:
   - Blir fanen «Peers» til «Sammenlignbare»?
   - Skal fossefallet stå åpent som standard på Nøkkeltall og gap, eller vises på Oversikt?
   - Lages storyen eller noen av punktene i den før eller etter 5.6?

4. Den andre kommentaren («The AI story») gjelder Story 5.6 og README, ikke denne storyen. Sjekk om Story 5.6 i epics.md allerede har avsnittet «Hvor KI brukes», med klassifiseringsresultatet lest fra den committede rapporten. Foreslå den minste tilføyelsen hvis det mangler. Den første kommentaren (demo-fortellingen) er presentasjonsmateriale og blir ikke kode.

5. Når jeg har godkjent: storyen i epics.md, en ny rad i sprint-status.yaml (backlog), og eventuelle endringer i EXPERIENCE.md, hver med (change)-linje i sin .memlog.md. Commit på main i logiske steg. Gi issue #105 en tittel som navngir storyen og FR-ene, slik AGENTS.md krever.

Stopp etter punkt 1–4 og legg frem forslaget. Ingen kode, ingen modellkall, og ingen rader endres.
```
*Changed:* no change; the BMAD session checked the issue's points against `main`, read the numbers again from the built app, and put forward Story 5.8 with decisions A–C and the addition to Story 5.6.

**13:48**: A, B and C approved, with three corrections.
```
Fra meg: A ja («Sammenlignbare», URL-segmentet peers beholdes), B ja (åpen på Nøkkeltall og gap, ikke på Oversikt), C ja (Story 5.8, bygges før 5.6, i én PR; punkt 7 kuttes først hvis tiden blir knapp). Ja til tilføyelsen i Story 5.6, og ta også med setningen om frasetesten (FR-54).

Review-sesjonen har sjekket forslaget mot repoet. Tre rettelser før du skriver storyen inn:

1. Demo C finnes ikke i src/demo-companies.ts. DEMO_COMPANIES har bare A (922425620) og B (912159329), og C står i [demo_company_c] i ingest/config.toml. Akseptkriterium 1 skal si hvordan C kommer inn på forsiden, for eksempel at C legges til i src/demo-companies.ts og at test/db/demo-companies.test.ts sjekker C mot den lastede seeden og config.toml. Foreslå det du mener er riktigst.

2. Peer-lista er sortert på omsetning, synkende (src/engine/peers.ts:420). De 20 første er altså de 20 største. Skriv i akseptkriterium 4 at rekkefølgen er uendret og ikke rangerer på et resultatmål (PRD §5).

3. FR-73 er «Running locally» (prd.md:1018) og hører ikke til punkt 1. Ta den ut, med mindre du har en grunn. Si i så fall hvilken.

I tillegg: akseptkriterium 2 skal si at fanelinja med «Sammenlignbare» ikke gir sidelengs scrolling i 375 px. Det skal testes i e2e.

Skriv deretter inn storyen i epics.md, raden i sprint-status.yaml (backlog, før 5.6 i leveringsrekkefølgen), endringene i EXPERIENCE.md og tilføyelsen i 5.6, med (change)-linjer, i egne commits på main. Gi issue #105 ny tittel som navngir storyen og FR-ene, og push. Rapporter commitene og den nye tittelen. Ingen kode, ingen modellkall, og ingen rader endres.
```
*Changed:* Story 5.8 in `epics.md` (`ec54562`), its sprint-status row (`f091dfc`), EXPERIENCE.md (`ea08793`) and Story 5.6's AI section with the phrase test (`23de45e`), on `main`; issue #105 retitled with the story and its FRs.

**13:55**: `/bmad-build` Story 5.8, stopping at checkpoint 1.
```
Fra meg:

/bmad-build Story 5.8: «The first visit — examples, questions and the peer list» (epics.md, Story 5.8, linje 2861 og utover). Issuet finnes: #105, med tittel som navngir storyen og FR-ene. Lag branchen story/5.8-first-visit fra origin/main (23de45e), ikke fra lokal main: lokal main har 18 loggcommits som skal forbli lokale.

Stopp ved sjekkpunktet før du endrer kode. Les tallene og påstandene nedenfor selv, og si fra hvis noe ikke stemmer. Kildene står ved hvert punkt.

(a) Utsatt arbeid. Søk i deferred-work.md etter «5.8», «#105», «first visit» og oppføringer om forsiden, Peers-lista, fold-outs og beeswarm-etikettene. Si for hver treff om specen tar den inn eller flytter den, med grunn.

(b) Spørsmål til sjekkpunktet, med din anbefaling for hvert:
   - Ordlyden i de fire h2-spørsmålene (epics.md sier at den avgjøres ved sjekkpunktet).
   - Teksten i punkt 7: kantetikettene og «Mangler grunnlag».
   - Linjen under hver demolenke på forsiden.

(c) Det review-sesjonen har sett, som specen skal ta stilling til:
   1. Prefetch. Når peer-navnene blir lenker, kan 20 synlige lenker hente hver sin analyse på forhånd i produksjon. Det treffer databasen og analysebudsjettet i src/proxy.ts (AD-10). AGENTS.md sier at fanelenkene ikke henter på forhånd. Foreslå samme regel for peer-lenkene, og en test som feiler hvis den fjernes.
   2. AGENTS.md sier «demo A, B and C (src/demo-companies.ts; C is [demo_company_c] in ingest/config.toml)». Det må stemme med den nye konstanten for C, i samme PR.
   3. UX-DR19 i epics.md:268 slutter med «all open in v1», som kan leses som at alle fold-outs står åpne. Foreslå en ordlyd som sier det du mener.
   4. Punkt 5: testen som leser analysis/output/layer-measurement-62100.md, skal feile når vakten fjernes. Si i I/O-matrisen hvilken tekst i rapporten den leser.
   5. Punkt 8: regn ut kvartilene for demo A for hånd fra gruppens sorterte verdier, etter regelen i docs/key-figures.md (PERCENTILE.INC). Skriv utregningen i specen, ikke bare resultatet.

(d) Regler som gjelder hele veien:
   - Ingen modellkall.
   - Rader endres bare gjennom pnpm seed, restore:documents, restore:explanations og explain sine egne skrivinger. Spør meg før noe annet. Når register.explanation har rader før pnpm seed, kjører du pnpm dump:explanations først, slik AGENTS.md steg 3 sier.
   - Bare totaler for selskaper i det merkede settet, aldri tekst eller orgnr.
   - E2e med én worker og ett prosjekt om gangen, synthetic sist. Stopper chromium på minne, stopp og si fra. Ikke del opp eller hopp over tester.
   - Commit i logiske steg. Review-rettinger i en egen commit.
   - Hver rad i I/O-matrisen navngir testen som feiler når koden fjernes. Implementeringsrapporten viser vakten som ble fjernet og testens utdata.

Lag issue-kommentar bare hvis noe i issuet er feil. Stopp ved sjekkpunkt 1 med specutkastet.
```
*Changed:* the branch `story/5.8-first-visit` from `23de45e` with its upstream removed; the spec draft with eleven decisions, the hand quartile check for demo A and three questions; a correction comment on #105.

**14:03**: approved, with the answers and a sharper prefetch test.
```
Fra meg: Godkjenn og fortsett. Svar på spørsmål 1–3:

1. h2-spørsmålene som du anbefaler, med Verdi som «Hva er det verdt å lukke gapet?».
2. Punkt 7 som du anbefaler: «‹ {k} utenfor» / «{k} utenfor ›» på en egen linje, forklaringslinjen beholdes, og «Også uten grunnlag: {figurer}» med «Se alle i Nøkkeltall og gap».
3. Demolenkene som du anbefaler: overskriften «Prøv et eksempel», A til Nøkkeltall og gap, B til Oversikt og C til sin egen side. Beskrivelsen «konsulentselskap» om A skal i specen vise til kilden sin, kommentaren i src/demo-companies.ts («a typical IT consultancy»).

Specen holdes samlet.

Review-sesjonen har lest rettelsen på #105 (2026-12-04 14:00 UTC, stemmer med peers() i v1-analysis.html), MAX_EKSKL = 20 i src/url/analysis-state.ts:47 og prefetch={false} i src/components/analysis/analysis-link.tsx:48 og tab-links.tsx.

Én skjerping: e2e-testen «peer links prefetch nothing» venter et fast sekund og krever null forespørsler. En slik test kan bestå selv med prefetch på. Implementeringsrapporten skal vise testens utdata med prefetch={false} fjernet fra peer-lenken, og testen skal feile der. Feiler den ikke pålitelig, foreslå en vakt som gjør det, før du går videre.

Regler som før: ingen modellkall; rader endres bare gjennom pnpm seed, restore:documents, restore:explanations og explain sine egne skrivinger, og pnpm dump:explanations kjøres før pnpm seed når register.explanation har rader; bare totaler for det merkede settet; e2e med én worker og ett prosjekt om gangen, synthetic sist; commit i logiske steg. Stopp før push og PR.
```
*Changed:* the spec (`0395f39`); demo C as its own constant (`ca4fd05`); the front page's examples (`31b6451`); «Sammenlignbare» and the h2 questions (`5a0494f`); peer links and the 20-row table (`51602be`); the whole-band sentence (`1586497`); the margin waterfall open by default (`597904e`); Oversikt's edge counts, «Mangler grunnlag» and the hero card (`b1e2422`); the false-refusal guards (`e1fbef9`); the tab bar at 320 px (`739c2d3`); the docs (`fbaaf96`). The prefetch test was changed to wait for the request and failed 3 of 3 times with the guard removed. The first full chromium run stopped on low memory after 79 passed.

**14:58**: the order of the remaining steps, so e2e runs once.
```
Fra meg: ta det i denne rekkefølgen, så kjøres hele e2e bare én gang, på den endelige koden.

Review-sesjonen har lest branchen (ca4fd05..fbaaf96 oppå 0395f39, ingenting pushet) og talt tegnene i nb.json: 0 CR på 1586497 og 420 på b1e2422. Fila er ikke -text. git check-attr gir «text: unspecified», og .gitattributes har ingen regel for den. Rettingen til LF er riktig uansett.

1. Rett nb.json tilbake til LF i en egen commit. Diffen mot 1586497 skal bare vise de nye og endrede nøklene.
2. Mål høyden på demo Bs Sammenlignbare-fane i 1280 px etter endringen, med samme metode som før-tallet på 12 904 px, og skriv begge i specen.
3. Review-runde med bmad-code-review på alt fra 0395f39. Triagen legges i specens Review Triage Log, og rettingene i en egen commit. Ta med:
   - de fire tilleggene utenfor specen som du listet. Hvert skal enten inn i specen som en beslutning med test, eller tas ut;
   - den delte åpen-tilstanden for «Vis alle»: si om de skjulte telefonkortene endrer noe som måles, som payload per fane eller DOM-størrelse, og om det trengs en endring.
4. Kjør de raske kontrollene på nytt etter rettingene: check:pins, check:env, lint, typecheck, pnpm test --maxWorkers=2, build og check:routes.
5. Stopp der og si fra, så jeg kan lukke programmer eller starte maskinen på nytt før e2e. Deretter kjører du --project=chromium, --project=db-down og --project=synthetic --no-deps, én worker og ett prosjekt om gangen, og så steg 7.

Regler som før: ingen modellkall; rader endres bare gjennom pnpm seed, restore:documents, restore:explanations og explain sine egne skrivinger; bare totaler for det merkede settet; ikke del opp eller hopp over tester. Stopp før push og PR.
```
*Changed:* `nb.json` back to LF (`c4ed05b`); demo B's Sammenlignbare tab measured at 1 663 px against 12 904 px; review pass 1 with 24 findings, fixed in `fa2b8d5` and `78b0c93`, triaged in `7f2bb10`; the fast checks passed.

**15:56**: e2e, step 7, the guards and the docs.
```
Fra meg: maskinen er klar, og Docker er oppe. Review-sesjonen har lest branchen: c4ed05b, fa2b8d5, 78b0c93 og 7f2bb10 ligger oppå fbaaf96, nb.json har 0 CR, sprint-status har 5.8 i review, og arbeidstreet er rent.

1. Sjekk at databasen svarer (pnpm db:start om nødvendig) og at .next er bygget fra HEAD. Bygg på nytt hvis du er i tvil.
2. Kjør e2e med én worker og ett prosjekt om gangen: --project=chromium, så --project=db-down, så --project=synthetic --no-deps. Rapporter antall bestått, feilet og hoppet over for hvert. Stopper chromium på minne igjen, stopp og si fra. Ikke del opp eller hopp over tester.
3. Steg 7 slik AGENTS.md sier: pnpm restore:explanations (rapporter antall satt inn og hoppet over, og md5 per gruppe mot dumpen), pnpm explain --plan --all (unchanged, failed_unchanged, withheld_by_checks og antall å sende), og pnpm restore:documents til slutt.
4. Vis at de fire nye vaktene feiler med vakten fjernet: prefetch på forsiden, åpen-tilstanden på desktop, lenkehøyden på telefon og kantetikettene. Ta med testens utdata for hver. Sett koden tilbake etterpå, bygg .next på nytt fra HEAD og kjør check:routes, og vis at arbeidstreet er rent.
5. Sesjonsfila i docs/ai-sessions/, AI-loggen med en test for hver påstand og «Planning documents:»-linjen. Stopp før push og PR.

Regler som før: ingen modellkall; rader endres bare gjennom pnpm seed, restore:documents, restore:explanations og explain sine egne skrivinger; bare totaler for det merkede settet.
```
*Changed:* the first full chromium run on `7f2bb10` had 3 failures in the exclusion-cap tests, which now open «Vis alle» first (`528fbeb`); the rerun was stopped on low memory.

**18:10**: the BMAD session's own report, pasted back.
```
Ikke kjørt ennå: db-down, synthetic --no-deps, steg 7 (restore:explanations, explain --plan --all, restore:documents),
  demonstrasjonen av at de fire nye vaktene feiler når de fjernes, og sesjonsfila med AI-loggen.

  Arbeidstreet er rent, og ingenting er pushet. Ingen modellkall er gjort, og ingen rader er endret i denne delen.

  Kjøringene stoppes bare når minnet er kritisk lavt mens økten står i ro. Det kan derfor hjelpe å lukke flere programmer. Du
  kan også starte Claude Code med CLAUDE_CODE_DISABLE_BG_SHELL_PRESSURE_REAP=1 i miljøet, så stoppes ikke bakgrunnskommandoer
  automatisk. Den variabelen må settes før Claude Code startes; det har ingen effekt å sette den fra en kommando i økten. Si
  fra når maskinen er klar, så starter jeg chromium på nytt fra begynnelsen og fortsetter med resten.
```
*Changed:* no change.

**18:11**: build `.next` and wait for Meinich's e2e run.
```
Fra meg: maskinen er klar. Sjekk at databasen svarer (pnpm db:start om nødvendig), og bygg .next fra HEAD med pnpm build og pnpm check:routes. Ikke start e2e. Jeg kjører de tre prosjektene selv i en egen terminal og limer inn sammendraget. Vent på det før du går videre.
```
*Changed:* `.next` built from `528fbeb`, `check:routes` passed, the database answering.

**2026-12-05 09:05**: the e2e results, and on to step 7.
```
Fra meg: e2e er kjørt på .next bygget fra 528fbeb, én worker, ett prosjekt om gangen, i fanen "e2e 5.8" i Terminal-panelet (Meinichs terminal, ikke en bakgrunnskommando):
- pnpm test:e2e --project=chromium: 227 passed (17.9m), 0 failed, 0 skipped. De nye 5.8-testene er med: peers.spec.ts «each peer's name opens its own analysis», «peer links prefetch nothing», «the funnel says the group is the whole band», «the table shows 20 rows, then all in order»; search.spec.ts «the front page links demo A, B and C with what each shows», «the front page's demo links prefetch nothing»; shell.spec.ts «the tab bar with Sammenlignbare does not scroll at 375 px».
- pnpm test:e2e --project=db-down: 7 passed (1.1m).
- pnpm test:e2e --project=synthetic --no-deps: 44 passed (2.9m).
Review-sesjonen sjekket etterpå med psql som postgres: 4 573 rader i register.explanation, 1 595 i register.document og 0 selskaper med navn som begynner på SYNTETISK. git status er rent.

Gå videre med steg 7, demonstrasjonen av de fire vaktene (bygg .next på nytt fra HEAD og kjør check:routes etterpå, og vis at arbeidstreet er rent), sesjonsfila, AI-loggen med en test for hver påstand og «Planning documents:»-linjen. Stopp før push og PR.

Til demonstrasjonen: e2e-vaktene trenger en server bygget uten vakten. Kjør bare den ene testen med --project=chromium -g "<testnavn>", ikke hele prosjektet. Stopper en kjøring på minne, si fra, så kjører Meinich den i terminalen sin.
```
*Changed:* step 7 (38 rows restored, 4 573 skipped as identical; the plan would send 0; the document rows back); each new guard shown failing, the open-state test only with both its guards removed (`38940cc`); the session file, the AI log and the guard table in the spec (`353818e`); the session log.

**09:20**: the log number, and push and open the PR.
```
Fra meg: review-sesjonen har sjekket 38940cc, 353818e og 90ebe57 mot branchen, og telt med psql: explanation (f, explained) 4 541, (f, failed) 32, (t, explained) 36, (t, failed) 2; document 2 785, document_column 5 556, fingerprint 2 537. Ingen lagt til linje utenfor seed/ har et orgnr fra analysis/labelled-set/document-run.json.

1. Loggnummeret: lokal main har allerede .logs/christian-meinich/931-2026-12-04-14-31-52-story-5-5b-review.md og 930-2026-12-04-14-52-49-story-5-8-planlegging.md (git ls-tree main .logs/christian-meinich/), som ikke er på origin. Gi sesjonsloggen nummer 929 med git mv, og endre 90ebe57 med --amend (den er ikke pushet og holder bare loggfila). Rett lenker til fila hvis noe peker på den.
2. Push branchen og opprett PR-en mot main:
   - Closes #105, FR-ene (FR-61, FR-62, FR-15, FR-16, FR-17, FR-27, FR-30), hvordan det er testet (hurtigsjekkene, test:db, test:ingest, de tre e2e-prosjektene med tallene over, og tabellen over vaktene), lenke til docs/ai-sessions/2026-12-04-story-5-8-first-visit.md, «Planning documents:»-linjen og hva review pass 1 fant og rettet i AI-generert kode.
   - Si fra med PR-nummeret og CI-runnen. Ikke merge.
```
*Changed:* the session log renumbered 929 (`264ee35`); the branch pushed and PR #107 opened. The BMAD session did not list `test:db` or `test:ingest` as run, and the PR says CI runs both.

**09:27**: the session file links the PR and credits each finding.
```
Fra meg: review-sesjonen har lest PR #107 (gh pr view 107) og commiten 264ee35 (bare 929-loggfila). Oppdater docs/ai-sessions/2026-12-04-story-5-8-first-visit.md i én docs-commit, og push den:
- lenke til PR #107 og CI-run 47503890221;
- review-rettingene og de avviste funnene, som i PR-teksten;
- kreditering av hvert funn. Dette kom fra review-sesjonen:
  - i planleggingen: demo C finnes ikke i src/demo-companies.ts; rekkefølgen er omsetning synkende (PRD §5); FR-73 hører ikke til punkt 1; e2e-testen for fanelinja på 375 px;
  - i byggingen: prefetch på peer-lenkene (AD-10); AGENTS.md-setningen om demo C; den tvetydige ordlyden i UX-DR19; at prefetch-testen må vises feilende med vakten fjernet;
  - loggnummeret 931 → 929;
  - at e2e ble kjørt i Meinichs terminal i stedet for som bakgrunnskommando.
- Én feil i review-sesjonens egen prompt: den ba om å liste test:db og test:ingest som kjørt. BMAD-sesjonen påpekte at de ikke var kjørt i sin helhet lokalt, og PR-en sier at CI kjører dem.
Si fra når den er pushet og hva CI sier. Ikke merge.
```
*Changed:* `5271b53`.

**09:53**: the review's findings.
```
Fra meg: review-sesjonen har postet reviewen på PR #107 (review 6202153895, 9 linjekommentarer, mot 5271b53; CI 47504423893 grønn). Gjør rettingene i én review-fix-commit og docs i en egen, og push:

1. e2e/peers.spec.ts:401 og :292: premisset «Demo A and B are not in the labelled set, so their peers' names may be printed» er feil. Grunnene i seed/allow-list.json gir 101 av A sine bånd 0-peers og 68 av B sine i settet (bare totaler). Min beslutning: et peer-navn i en testfeil bryter ikke blindingen, fordi blindingen gjelder fingeravtrykksresultater (Story 5.5b, beslutning 4) og v1 viser verken fingeravtrykk eller klassifisering i peer-lista. Skriv det i begge kommentarene, med henvisning til beslutningen. Testene endres ikke. Linje 308 beholder sin regel, for de testene gjelder subjekter der trakten slik den er bygget ville flagget eller snevret inn.
2. Det utsatte punktet om søkefeltets demolenker: rett det i denne PR-en. I src/components/search-field.tsx:489 skal lenkene ha prefetch={false} og gå rett til Oversikt (serialize med fane 'oversikt'), slik peer-lenkene gjør. Legg til en e2e-test for tilstanden uten treff etter mønster av forsidens prefetch-test, vis at den feiler med vakten fjernet (bare den testen, -g), og marker punktet i deferred-work.md som løst med commit-hash.
3. Sesjonsfila: rett CI-lenken til 47504423893 (grønn på 5271b53) og legg til reviewen med funnene, kreditert review-sesjonen. Legg reviewens funn i spec-ens Review Triage Log.
4. Demolenkene på forsiden (24 px) endres ikke. Før det inn som avvist i triage-loggen, med begrunnelsen at minstekravet i DESIGN.md er oppfylt.

Kjør lint, typecheck og pnpm test, bygg .next og kjør de e2e-testene som er berørt. Si fra hvis noe skal kjøres i terminalen min. Ikke merge.
```
*Changed:* both comments on the blinding premise carry Meinich's decision, and the search's demo links go straight to Oversikt with `prefetch={false}` and a test that failed with the guard removed (`988b84a`); the review in the spec's triage log, rows 27–36, and the session file (`a9bebca`).

### Prompts to the review session

- `okei, også må vi kanskje fikse isssue?` (2026-12-04 13:32) and, queued, `det nye som er lagt inn før 5.6=` (2026-12-04 13:32): the review session read issue #105 and its two comments, checked that `epics.md` had no story for it, and drafted the 13:34 prompt.
- The BMAD session's proposal (2026-12-04 13:45): the review session found that demo C is not in `src/demo-companies.ts`, that the peer list is sorted by revenue descending (`src/engine/peers.ts:420`), and that FR-73 is «Running locally», and drafted the 13:48 prompt with Meinich's answers to A–C.
- The report of the four planning commits (2026-12-04 13:54): the review session checked them on `origin/main` and the new title of #105, and drafted the 13:55 prompt, raising prefetch on the peer links (AD-10), AGENTS.md's sentence on demo C and UX-DR19's wording.
- The spec at checkpoint 1 (2026-12-04 14:00): the review session checked the correction comment on #105, `MAX_EKSKL` and the tab links' `prefetch={false}`, and drafted the 14:03 prompt, asking for the prefetch test to be shown failing.
- The report that e2e stopped on low memory, with the CRLF finding (2026-12-04 14:57): the review session counted the CR in `nb.json` on both commits, found that the file is not `-text`, and drafted the 14:58 prompt.
- The report of steps 1–4 (2026-12-04 15:56): the review session checked the four commits, `nb.json` and the sprint status, and drafted the 15:56 prompt.
- The report that e2e had stopped again (2026-12-04 18:11): the review session read the free memory and the largest processes, advised against the environment variable the report suggested, and drafted the 18:11 prompt, with e2e run in Meinich's own terminal.
- The report that the machine was ready (2026-12-04 18:34, pasted again 2026-12-04 22:16): the review session checked HEAD, the build time of `.next` and the row counts, and ran the three e2e projects one at a time in a Terminal panel tab.
- `sjekk` (2026-12-05 08:59): the review session read the tab (chromium 227 passed, db-down 7, synthetic 44), counted the rows after the run, and drafted the 09:05 prompt.
- The report of step 7, the guards and the docs (2026-12-05 09:19): the review session checked the three commits, counted the rows by (sample, status) and the document tables, scanned the diff for labelled-set orgnrs, found that the session log's number 931 was taken on local `main`, and drafted the 09:20 prompt.
- The report of PR #107 (2026-12-05 09:26): the review session read the PR's body and CI, agreed that its own prompt had been wrong about `test:db` and `test:ingest`, and drafted the 09:27 prompt.
- The report of `5271b53` (2026-12-05 09:31): the review session checked both CI runs and advised folding the CI link into the review's fix commit.
- `lag review-utkast` (2026-12-05 09:32): the review session read the diff and drafted nine line comments: the blinding premise in `e2e/peers.spec.ts`, the deferred entry with no owning story and the front page's 24 px links, and six checks with no change asked.
- `post review` (2026-12-05 09:50): the review session posted it on `5271b53` and drafted the 09:53 prompt, with 68 for demo B where 72 is right.
- The report of `988b84a` and `a9bebca` (2026-12-05 10:02): the review session recounted 72 for demo B and checked the fixes.
- `ci er grønn` (2026-12-05 10:24): the review session checked CI on `a9bebca` and that the PR could be merged.
- `merget` (2026-12-05 10:26): the review session reset `main`, deleted the branch, set the spec and the story to `done`, added the session file's Merge section (`d90c947`), and wrote this section.

### Result

Issue #105's points became Story 5.8 and were built before Story 5.6 in one PR. The front page links demo A, B and C under «Prøv et eksempel»; the tab is «Sammenlignbare» and each panel's heading asks its question; peer names link to their own Oversikt with no prefetch; the desktop table shows 20 rows before «Vis alle»; one sentence says the group is the whole band; the margin waterfall is open on Nøkkeltall og gap; Oversikt's edge counts read «utenfor» and «Mangler grunnlag» names the other figures. Demo B's Sammenlignbare tab went from 12 904 px to 1 663 px. E2e was run in Meinich's own terminal after two runs stopped on low memory. The review moved the search's demo links into the story and recorded that a peer's name in a test failure does not break the blinding (Story 5.5b, decision 4). PR #107 was merged on 2026-12-05 as `131e28c` and closed #105.

### Checks before merging

- CI green on `5271b53` (run 47504423893, 19 min 8 s) and on `a9bebca` (run 47507260371, 19 min 2 s).
- E2e on `528fbeb`: chromium 227 passed, db-down 7, synthetic 44.
- The review session's review with nine line comments, two asking for a change before merge, fixed in `988b84a`: https://github.com/IBE160-2026/G97-meinich/pull/107#pullrequestreview-6202153895.

## Story 5.6: "Slik fungerer Peerless" in full (#108, PR #109)

Every `Fra meg:` prompt below was drafted by the review session and pasted by the human, who made the decisions in it. The story ran in two BMAD sessions: the first was compacted once (2026-12-06 17:35) and then ended, and that summary is not a prompt. The second began with no history, so its first prompt gives the state read from git and from the first session's transcript. E2e was run in Meinich's own Terminal panel by the review session, which read the final lines. One prompt holds an error of the review session's, found by the BMAD session: the 21:34 prompt asked for chromium to be run without first putting the database back to the state `pnpm seed` leaves, after step 7 had restored the sample and document rows.

### Prompts to the BMAD session

**2026-12-06 15:51**: `/bmad-build` Story 5.6, stopping at checkpoint 1.
```
Fra meg:

/bmad-build Story 5.6: «"Slik fungerer Peerless" in full» (epics.md, linje 2785–2816, FR-72). Det finnes ikke noe issue for den ennå (gh issue list har ingen åpne): opprett ett med tittel som navngir storyen og FR-72, slik AGENTS.md krever. Lag branchen story/5.6-about-page fra origin/main (d90e2e2), ikke fra lokal main, som har 19 loggcommits som skal forbli lokale, og fjern upstream.

Stopp ved sjekkpunkt 1 før du endrer kode. Les tallene og påstandene nedenfor selv, og si fra hvis noe ikke stemmer. Kildene står ved hvert punkt.

(a) Utsatt arbeid. Review-sesjonen fant ingen oppføring i deferred-work.md som nevner 5.6 (grep etter «5.6»). Søk selv etter «5.6», «Slik fungerer», «about page» og «FR-72». epics.md:240 har «deferred reconcile item 7» (en peker fra technical-note-architecture.md til EXPERIENCE-vokabularet og meldingsfilene), og storyen tar den. Sjekk om notatet allerede har en slik peker.

(b) Målingene. Begge rapportene finnes: analysis/output/layer-measurement-62100.md (SM-1) og analysis/output/ocr-sm2.md (SM-2). Setningen «Målingen pågår …» skal derfor ikke vises. Foreslå i specen:
   - hvilke tall fra hver rapport siden viser, med ordlyd på norsk, og hvilken linje i rapporten hvert tall leses fra;
   - hvordan testen feiler når siden viser et måletall uten rapport bak, etter mønster av test/analysis/whole-band-report.test.ts (som leser hele linjer fra rapporten). Testen skal feile når vakten fjernes. Si i I/O-matrisen hvilken tekst den leser;
   - om SM-4 (figurtesten) og frasetesten skal ha tall på siden, eller bare de to faste setningene i akseptkriteriet. Les PRD §10 (SM-4, prd.md:1259) først;
   - klassifiseringsresultatet og regelen (minst 3,0 pp mer presisjon og høyst 3,0 pp mindre recall), lest fra SM-1-rapporten, slik issue #105 sin andre kommentar ber om.

(c) Spørsmål til sjekkpunktet, med din anbefaling for hvert:
   - Ordlyden i seksjonene, særlig de fem trinnene i trakten uten formler, og at trinn 4 og 5 er målt og slått av i v1. Den må stemme med peers.funnel.notApplied og peers.funnel.wholeBand i nb.json fra Story 5.8.
   - Hva «data age» skal vise, og hvor tallet kommer fra (AD-18, register.filing.read_at, datasettets tag?). Det skal leses, ikke skrives for hånd.
   - Begrensningene: hver av de fem i akseptkriteriet med én setning, og om noe mangler.
   - Innholdsfortegnelsen: sticky på desktop og en boks med ramme på telefon. Hvordan den holdes i sync med seksjonene.

(d) Det som skal holdes uendret: «Kilder og lisens» og dokumentavsnittet (#arsregnskap), som Story 5.4 la dem, og anker-id-ene som footeren og «Ikke i demodataene» lenker til (src/components/about-anchors.ts). En test skal feile hvis de endres.

(e) Regler som gjelder hele veien:
   - Ingen modellkall.
   - Rader endres bare gjennom pnpm seed, restore:documents, restore:explanations og explain sine egne skrivinger. Spør meg før noe annet. Når register.explanation har rader før pnpm seed, kjører du pnpm dump:explanations først, slik AGENTS.md steg 3 sier.
   - Bare totaler for selskaper i det merkede settet, aldri tekst eller orgnr.
   - All tekst går i nb.json. Tall på siden går gjennom src/engine/format.ts.
   - E2e med én worker og ett prosjekt om gangen, synthetic sist. Stopper en kjøring på minne, stopp og si fra, så kjører jeg den i terminalen min. Ikke del opp eller hopp over tester.
   - Commit i logiske steg. Review-rettinger i en egen commit.
   - Hver rad i I/O-matrisen navngir testen som feiler når koden fjernes. Implementeringsrapporten viser vakten som ble fjernet og testens utdata.
   - Planning documents: endrer storyen noe i PRD-en, technical-note-architecture.md, epics.md eller EXPERIENCE.md, skjer det i samme PR, med en (change)-linje.

Stopp ved sjekkpunkt 1 med specutkastet.
```
*Changed:* issue #108; the branch `story/5.6-about-page` from `d90e2e2`; the spec draft with nine questions on the funnel wording, the measurement figures, the AI sentences, the data age, the limitations, the contents and the front page's promise.

**16:00**: approved, with the answers and the report lines the review session checked.
```
Fra meg: Godkjenn og fortsett. Review-sesjonen har sjekket rapportene: +2,967 pp står i analysis/output/layer-measurement-62100.md:133, og regelen er L2 mot L2 + tekst (:187). Tekst mot L1 (+3,919/−2,370) er «reported, not used» (:189). L1 og L2 har begge presisjon 36,6 %, og L2 har recall 73,0 % (:42–43). ocr-sm2.md:82 har 89,9 % av 804, med 2 feillest, og :92 har 17 av 20. Issue #108 og branchen stemmer.

Svar på spørsmål 1–9:
1. Som du anbefaler: trinnnavnene fra trakten, og peers.funnel.notApplied og peers.funnel.wholeBand ordrett.
2. Som du anbefaler, med to endringer:
   - SM-1: vis både presisjon og recall for fingeravtrykket alene (36,6 % og 73,0 %). Med presisjonen alene ser det ut som fingeravtrykket ikke gjorde noe. Tekst mot L1 står ikke på siden.
   - SM-2: ikke vis «7 før transkripsjonene ble rettet». De var feil i fasiten, ikke i lesingen. Si heller at 2 av 804 tall ble feillest, at ingen av dem var i en avstemt kolonne og derfor ingen nådde beregningene, og at 20 regnskap er et lite utvalg (slik rapporten sier). Hvert tall holdes fortsatt til én hel linje i rapporten.
3. Som du anbefaler: bare de to faste setningene.
4. Som du anbefaler: «Målingen pågår …» fjernes, og EXPERIENCE-raden og UX-DR64 markeres som erstattet, med (change)-linjer i samme PR.
5. Som du anbefaler, uten nyeste regnskapsår. Siden får nå en databaselesning, så e2e/db-down.spec.ts «/slik-fungerer-peerless, which reads only the header coverage, still answers 200» endres i samme PR. Den skal dekke at siden svarer 200 og sier at datoene ikke kunne leses. Loggfeltet går gjennom src/logger.ts med en fast hendelse. Les datoene som reader gjennom readerSql().
6. Som du anbefaler, med den sjette begrensningen. Momssetningen skal vise til docs/key-figures.md der regelen står. Bransjenavnet leses fra databasen.
7. Som du anbefaler.
8. Ja: front.steps.2.body rettes i denne PR-en. «AI built it» står ikke på siden. Det tas i README eller rapporten (Story 5.7).
9. Specen holdes samlet.

Commit specen og epic-5-context.md før koden, i hver sin commit.

Regler som før: ingen modellkall; rader endres bare gjennom pnpm seed, restore:documents, restore:explanations og explain sine egne skrivinger, og pnpm dump:explanations kjøres før pnpm seed når register.explanation har rader; bare totaler for det merkede settet; e2e med én worker og ett prosjekt om gangen, synthetic sist, og stopper en kjøring på minne, stopp og si fra; commit i logiske steg; hver rad i I/O-matrisen navngir testen som feiler når vakten fjernes. Stopp før push og PR.
```
*Changed:* the spec (`dc22f16`), the Epic 5 context (`83396f1`), the story in progress (`be8a51f`); an implementation subagent built the «Kilder og lisens» capture (`363e319`), the measurement figures (`9e8ead8`), the data age read as `reader` (`042d71e`), the page (`baece75`), its e2e and the db-down test (`9cc25eb`), the planning documents and AGENTS.md (`c900d71`) and the implementation notes (`6067009`). Every step but e2e passed; the first chromium run was stopped on low memory, and the session reported five copy questions and the frozen row 5's error about the space before a unit.

**2026-12-07 17:57**: the second BMAD session, with the state and Meinich's answers to the five copy questions.
```
Fra meg: Fortsett Story 5.6 «"Slik fungerer Peerless" in full» (FR-72, issue #108). Forrige økt ble avsluttet, så du har ikke historikken. Sjekk det jeg skriver her mot repoet før du handler.

Tilstand (lest av review-sesjonen med git log origin/main..HEAD og fra forrige økts transkript 65e2011a-cfb7-49a3-994c-de3bb063af83.jsonl):
- Branch story/5.6-about-page, 10 lokale commits fra dc22f16 til 6067009. Rent arbeidstre. Ikke pushet, ingen PR.
- Spec: _bmad-output/implementation-artifacts/spec-5-6-slik-fungerer-peerless-in-full.md (status in-progress). Les hele, også Decisions, I/O-matrisen, Implementation Notes og Verification. Les også AGENTS.md om /slik-fungerer-peerless.
- Forrige økt rapporterte følgende. Det er bestått: check:pins, check:env, lint, typecheck, pnpm test (2 873), dump:explanations (ingen endring), seed to ganger og seed:export uten endring, test:db (287), test:ingest (392), build og check:routes. Vaktene for rad 1–8 og 11–12 er vist å feile.
- Ikke kjørt: e2e i alle tre prosjektene (chromium ble stoppet på lite minne), steg 7, skjermbilder på 1280, 375 og 320 px, review, sesjonsfil, AI-logg og sesjonslogg.

Mine svar på spørsmålene fra forrige økt:
1. «Treffsikkerhet» blir «dekning» overalt i about.*.
2. about.measure.ocr.engine sier «… så ingen av dem nådde beregningene», uten tall. En test skal kreve at tallet i rapportlinjen er 0 så lenge setningen står, på samme måte som reportSaysBothOff. Rad 6 skal fortsatt holde.
3. about.measure.peers.fingerprint slutter med «I denne versjonen er trinnet slått av.» i stedet for «og derfor brukes den ikke». Grunnen er at stopp av trinn 4 var min beslutning (layer-measurement-62100.md, linje 187–188).
4. about.limits.small får en setning om at et selskap derfor kan få færre eller ingen sammenlignbare selskaper.
5. Filstien fjernes fra about.limits.vat. Testen fortsetter å kreve at punktet står i docs/key-figures.md.
6. Teksten agenten la til utover spec-en godtas.
7. Rad 5: skriv en linje i Spec Change Log om mellomrommet før enhet. Datoen er i dag, og beslutningen er min.
Sjekk at hver tekstendring fortsatt består figure- og phrase-testens forventede lister.

Rekkefølge:
a) Sjekk at Docker og databasen kjører (pnpm db:start ved behov). Ikke stopp noen containere.
b) Gjør tekstendringene og Spec Change Log-linjen i én egen commit. Kjør deretter steg 1–2, og steg 3 med dump:explanations før seed.
c) Kjør pnpm build og check:routes, og stopp der. Jeg kjører e2e selv i en terminalfane, ett prosjekt om gangen med én worker og synthetic til slutt, slik vi gjorde i 5.8. Ikke start e2e selv.
d) Når jeg har gitt deg resultatene: kjør steg 7 (restore:explanations, explain --plan --all, restore:documents), og oppgi antallene. Vis at vaktene for rad 9 og 10 og e2e-delen av rad 2 og 8 feiler når vakten fjernes: bygg .next uten vakten og kjør bare den ene testen. Ta skjermbilder.
e) Gjennomfør review pass 1, med triage i spec-en. Skriv sesjonsfilen i docs/ai-sessions/ og ai-log. Sett spec-en til in-review og storyen til review i samme commit. Skriv sesjonsloggen med neste ledige nummer under .logs/christian-meinich/ (928 er tatt på lokal main, så sjekk der).
f) Stopp før push og PR, og rapporter.

Regler som gjelder hele tiden:
- Ingen modellkall.
- Rader endres bare med seed, restore:documents og restore:explanations. Spør meg før enhver annen DELETE, TRUNCATE eller UPDATE.
- Bare totaler for det merkede settet.
- Små commits.
- Ingen push.
- Gi disse reglene til alle subagenter.
```
*Changed:* the copy after the answers, the OCR sentence held to its report by `reportSaysNoMisreadReachedEngine`, and the Spec Change Log (`9e7a0b6`); steps 1–5 passed. The session found that `pnpm dump:explanations` refused 38 fewer rows than the newest dump, the sample rows `pnpm seed` empties, and ran it without `--allow-fewer`.

**18:37**: the e2e results, with the footer's focus failure, to be fixed in the code.
```
Fra meg: E2e-resultatene på .next bygget fra 9e7a0b6. Review-sesjonen kjørte dem i terminalfanen min og leste sluttlinjene der.
- chromium: 230 bestått, 2 feilet (9,1 min).
- db-down: 7 bestått, også «/slik-fungerer-peerless answers 200 and says the dates could not be read».
- synthetic --no-deps: 44 bestått.
Etterpå (psql): register.explanation har 4 541 explained og 32 failed, ingen sample. register.document har 1 595 rader. Ingen SYNTETISK-selskaper. 331 document_figure_orgnrs i register.dataset, likt seed/demo/manifest.json.

Begge feilene er e2e/about.spec.ts:37 «no horizontal scroll at 375 and 320 px» (375 og 320), på linje 61: expect(locator('#kilder')).toBeFocused() får «inactive». Review-sesjonens lesning, som du skal sjekke:
- Footer-lenken er en Next <Link> (src/components/site-footer.tsx).
- FocusManager (src/components/analysis/focus-manager.tsx, useEffect på pathname) flytter bare fokus når pathname endres. Et klikk på footer-lenken mens man står på /slik-fungerer-peerless endrer bare hashen, så ingen får fokus.
- Innholdslisten bruker vanlige <a>, og der fokuserer nettleseren selv. Det er derfor 1280-testen består.
- Feilen finnes allerede på main. Testen avdekker den, men lager den ikke.

Min beslutning: rett koden, ikke testen. En tastaturbruker som trykker på footer-lenken på denne siden, skal få fokus på #kilder, slik som fra andre sider og fra innholdslisten.
- Velg løsningen selv, og begrunn den.
- Den skal ikke endre fokus ved fanebytte eller ved vanlig navigasjon. Ta med FocusManager-testene som finnes.
- Skriv en linje i Spec Change Log og en rad i triage. Vis at about.spec.ts:37 feiler uten rettingen og består med den.

Deretter:
1. Kjør steg 1–2 og pnpm build og check:routes. Stopp og si fra. Jeg kjører e2e igjen i alle tre prosjektene, fordi FocusManager gjelder alle sider.
2. Når jeg har gitt deg resultatet, fortsett med punkt d) til f) fra forrige prompt:
   - steg 7 med dump 20261204T081007Z, med antall og md5 per (sample, status);
   - vaktene for rad 9 og 10 og e2e-delen av rad 2 og 8;
   - skjermbilder;
   - review pass 1;
   - sesjonsfil, ai-log, spec in-review og story review i samme commit;
   - sesjonslogg.
   Stopp før push.

Reglene gjelder fortsatt:
- Ingen modellkall.
- Rader endres bare med seed og restore.
- Bare totaler for det merkede settet.
- Små commits.
- Ingen push.
- Reglene gis videre til alle subagenter.
```
*Changed:* `SectionLink`, a plain `<a>` on the page it links into and a `next/link` elsewhere, with `FocusManager` unchanged (`8bfca1f`), its change-log line and triage (`38cf5d9`) and a lint fix (`1adc69a`); `about.spec.ts:37` shown failing without the fix.

**19:15**: the e2e results, the db-down time limit as found, not fixed, and on to the guards, review and docs.
```
Fra meg: E2e på .next bygget fra 1adc69a. Review-sesjonen kjørte dem i terminalfanen min og leste sluttlinjene.
- chromium: 232 bestått (7,9 min). Begge about.spec.ts:37 består nå.
- synthetic --no-deps: 44 bestått.
- db-down første gang: 6 bestått, 1 feilet. db-down.spec.ts:40 «/analyse/922425620/oversikt?band=x answers 500 …» fikk tidsavbrudd: page.goto overskred testgrensen på 30 000 ms.
- db-down kjørt på nytt alene: 7 bestått, men den samme testen tok 28,2 s.

Feilen kommer ikke fra 5.6. Testen er uendret på branchen. I CI-kjøringen for PR #107 (gh run view 47507260371 --log) tok de tre analysestiene i db-down.spec.ts:40 allerede 18,0 s, 19,5 s og 18,8 s. Den ligger altså nær grensen fra før.
- Ikke rett den i denne storyen.
- Før den opp i deferred-work.md med tallene over og en story som eier den. Gi en begrunnelse, eller foreslå et GitHub-issue, så avgjør jeg.
- Skriv den i PR-en under «found, not fixed».

Fortsett nå med d) til f):
- steg 7 fra dump 20261204T081007Z, med antall og md5 per (sample, status), explain --plan --all (skal sende 0) og restore:documents med antallene;
- vaktene for rad 9 og 10 og e2e-delen av rad 2 og 8, hver vist feilende uten vakten (bygg uten vakten og kjør bare den ene testen);
- skjermbilder på 1280, 375 og 320 px;
- review pass 1, med triage under «Before pass 1»-tabellen;
- sesjonsfil og ai-log;
- spec in-review og story review i samme commit;
- sesjonslogg med neste ledige nummer.
Stopp før push og PR.

Reglene gjelder fortsatt:
- Ingen modellkall.
- Rader endres bare med seed og restore.
- Bare totaler for det merkede settet.
- Små commits.
- Ingen push.
- Reglene gis videre til alle subagenter.
```
*Changed:* the row 9 test, which could not fail because Tailwind gives every element `border-style: solid` at width 0, now holds the border's width (`8c2c0e0`); the db-down entry in `deferred-work.md` (`5df5569`); review pass 1 with 28 rows, fixed in `71acfb0`…`9ba2deb`, among them each table figure held to its column and each sentence held whole; spec in review (`7d469fb`), session file and AI log (`f97ffc7`) and the session log (`5e74079`). `test:db` and `test:ingest` were stopped on low memory.

**20:28**: `test:db`, `test:ingest` and e2e results, 5.7 as the db-down entry's owner, and Meinich's decisions on the copy rows 12–17 and the result sentence.
```
Fra meg: Testene på seed-tilstanden og .next bygget fra 9ba2deb er kjørt. Review-sesjonen kjørte dem i terminalfanen min og leste sluttlinjene.
- test:db: 287 bestått (28 filer).
- test:ingest: 392 bestått.
- chromium: 232 bestått (9,6 min).
- synthetic --no-deps: 44 bestått.
- db-down: 6 bestått, 1 feilet. Det er det kjente bruddet: db-down.spec.ts:40 «/analyse/922425620/oversikt?band=x» gikk ut på tid etter 30,1 s. Det står allerede i deferred-work.md med 5.7 som eier. Jeg godtar 5.7 som eier.

Mine beslutninger på tekstvalgene (triage pass 1, rad 12–17) og på din egen setning:
- 12 about.funnel.intro: stryk «, og hvert trinn tar bort selskaper som ikke passer». Setningen blir «Peerless velger sammenlignbare selskaper i fem trinn.», og resten står som før.
- 13 peers.funnel.wholeBand: la den stå. Beslutning 1 krever at den er ordrett lik fanen, og en endring der hører ikke til denne storyen.
- 14 about.age.filings og filingsOneDay: snevre inn til nøkkeltallene, for eksempel «Nøkkeltallene ble lest fra Brønnøysundregistrene mellom {fra} og {til}.», fordi bare register.filing.read_at leses.
- 15 about.ai.explanation: «hvert tall i den lenker til der Peerless har regnet det ut» blir «tallene i den lenker til der Peerless har regnet dem ut». Årstallet og rangordet er ingen lenker.
- 16 front.steps.2.title: la den stå. Brødteksten sier nå hva gruppen velges ut fra.
- 17 about.funnel.stage1: «På siden Sammenlignbare» blir «På fanen Sammenlignbare».
- about.ai.result: «Endringen ble {presisjon} i presisjon og {dekning} i dekning.» blir «Klassifiseringen endret presisjonen med {presisjon} og dekningen med {dekning}.». Testene som holder setningen hel og plassholderne på riktig sted, skal fortsatt feile ved ombytting.

Gjør dette:
1. Gjør tekstendringene i én commit. Før beslutningene inn i triage-radene 12–17 (dato 2026-12-07, besluttet av Meinich) og skriv en linje i Spec Change Log. Oppdater de håndskrevne forventede listene i figure- og phrase-testen hvis treffene endres, og si hvilke.
2. Kjør steg 1–2 og pnpm build og check:routes. Stopp og si fra. Jeg kjører e2e i alle tre prosjektene i terminalen min.
3. Når jeg har gitt deg resultatet:
   - kjør steg 7 (restore:explanations fra 20261204T081007Z, explain --plan --all, restore:documents) med antallene;
   - oppdater sesjonsfilen, testtallene i spec-ens Verification og sesjonslogg 927 med en ny seksjon;
   - stopp før push og PR.

Reglene gjelder fortsatt:
- Ingen modellkall.
- Rader endres bare med seed og restore.
- Bare totaler for det merkede settet.
- Små commits.
- Ingen push.
- Reglene gis videre til alle subagenter.
```
*Changed:* the copy (`8b44fb5`) and the decisions in the triage and the change log (`f1c80b9`).

**20:58**: the e2e results on `f1c80b9`, step 7 and the docs.
```
Fra meg: E2e på .next bygget fra f1c80b9. Review-sesjonen kjørte dem i terminalfanen min og leste sluttlinjene.
- chromium: 232 bestått (10,4 min).
- db-down: 7 bestått (1,3 min). db-down.spec.ts:40 «oversikt?band=x» gikk igjennom denne gangen. Den feilet etter 30,1 s i forrige runde, på 9ba2deb.
- synthetic --no-deps: 44 bestått (2,0 min).
Etterpå (psql): register.explanation har 4 541 explained og 32 failed, ingen sample. register.document har 1 595 rader. Ingen SYNTETISK-selskaper. 331 document_figure_orgnrs.

Testene før tekstendringene, på seed-tilstanden og 9ba2deb: test:db 287 bestått (28 filer), test:ingest 392 bestått.

Fortsett:
1. Kjør steg 7: restore:explanations fra 20261204T081007Z med antall og md5 per (sample, status), explain --plan --all (skal sende 0) og restore:documents med antallene.
2. Oppdater sesjonsfilen og spec-ens Verification med tallene over. Skriv også at db-down-bruddet kom på 1adc69a og 9ba2deb, men ikke på f1c80b9.
3. Legg en ny seksjon i sesjonslogg 927.
4. Stopp før push og PR, og rapporter commitene.

Reglene gjelder fortsatt:
- Ingen modellkall.
- Rader endres bare med seed og restore.
- Bare totaler for det merkede settet.
- Små commits.
- Ingen push.
```
*Changed:* step 7 (38 rows restored, 4 573 skipped as identical; the plan would send 0; 2 785 documents back); Verification and `deferred-work.md` (`1274bc2`), the session file (`b55e45d`) and the session log (`4fa7ef6`).

**21:08**: push and open the PR.
```
Fra meg: Review-sesjonen har sjekket det du rapporterte:
- git log: 32 commits over origin/main, rent arbeidstre.
- psql etter steg 7: 4 541/32/36/2 per (sample, status), 2 785 dokumenter, 5 556 kolonner, 2 537 fingeravtrykk.
- .local/screenshots/story-5.6/: 7 skjermbilder.
- Ingen lagt til linje utenfor seed/ har et orgnr fra analysis/labelled-set/document-run.json.

Push branchen og åpne PR-en mot main. PR-teksten skal ha:
- Closes #108 og FR-72.
- Hvordan det er testet: kommandoene og tallene fra Verification. E2e ble kjørt i Meinichs terminal, og review-sesjonen leste sluttlinjene.
- Lenke til docs/ai-sessions/2026-12-06-story-5-6-about-page.md.
- Hva reviewen fant og rettet i AI-generert kode, blant annet:
  - footerens fokus på samme side (SectionLink);
  - rad 9-testen som ikke kunne feile (border-style uten bredde);
  - tallene holdt til riktig kolonne, ikke bare riktig linje;
  - resultatsetningen med «+2,967 pp høyere».
- «Planning documents:» med det som er oppdatert, eller «none affected».
- «Found, not fixed»: db-down.spec.ts:40, med tallene og eier 5.7.
- Skjermbilder: skriv at Meinich legger dem ved fra .local/screenshots/story-5.6/.

Når PR-en er åpnet: legg PR-lenken inn i sesjonsfilen i en egen commit, push den, og rapporter PR-nummeret og CI-kjøringen.
Ikke merge, og ikke be om review.
```
*Changed:* PR #109 opened; the session file links it (`c478955`).

**21:34**: the review's findings, with Meinich's yes to both copy choices.
```
Fra meg: Review-sesjonen har postet review 6230011486 på PR #109 med 10 linjekommentarer, på c478955. Se https://github.com/IBE160-2026/G97-meinich/pull/109#pullrequestreview-6230011486. Les kommentarene med gh api repos/IBE160-2026/G97-meinich/pulls/109/comments før du handler.

Rett dette i én review-commit (bare dokumenter):
1. docs/ai-log.md, punkt 3 i Story 5.6-oppføringen (linje 1390): setningen som siteres, «Endringen ble +2,967 pp i presisjon …», er ikke lenger på siden. Skriv den nåværende ordlyden i about.ai.result: «Klassifiseringen endret presisjonen med {presisjon} og dekningen med {dekning}.» Skriv også at den kom fra meg etter review pass 1 (8b44fb5). Testen som nevnes, skal fortsatt holde det oppføringen sier.
2. Sesjonsfilen: legg CI-kjøringen ved PR-lenken. Run 47919625632 på c478955 er grønn og tok 19 min. 47919591144 på 4fa7ef6 ble avbrutt av pushen etter.

Mine beslutninger på de to tekstvalgene, i en egen commit:
3. FR-72 «not by instruction» (kommentaren på nb.json:324): ja. Legg til en egen setning rett etter about.ai.figureTest, med egen nøkkel eller i samme avsnitt, slik du mener er ryddigst: «Regelen håndheves av testen, ikke ved å be språkmodellen om å følge den.»
   - Ikke endre about.ai.figureTest. Den er epics.md-setningen ordrett.
   - Sjekk figure- og phrase-testens forventede lister, og si hvilke treff som kom til.
   - Rad 6-testen (ingen \p{N} i about.ai.*) skal fortsatt holde.
4. about.age.notUpdated (kommentaren på nb.json:357): ja. «… regnskapsåret og datoen tallene ble lest» blir «… regnskapsåret og datoen tallene ble hentet».
Skriv en linje i Spec Change Log for 3 og 4, datert 2026-12-07, besluttet av Meinich.

Kjør steg 1–2 og pnpm build og check:routes. Stopp, og si fra. Jeg kjører e2e chromium i terminalen min.

Etter at jeg har gitt deg resultatet:
- skriv reviewen inn i spec-ens triage som pass 2, med hvem som fant hva;
- oppdater sesjonsfilen med review-rettingene, hvem som fant dem og det som ble avvist;
- push.
Rapporter commitene og CI-kjøringen. Ikke merge.

Reglene gjelder fortsatt:
- Ingen modellkall.
- Rader endres bare med seed og restore.
- Bare totaler for det merkede settet.
- Små commits.
```
*Changed:* the AI log quotes the sentence the page holds, and the session file names the CI run (`1270026`); `about.ai.notInstruction` and «hentet» (`cb00caa`). The BMAD session pointed out that the database stood as step 7 leaves it, so chromium had to wait for `pnpm dump:explanations` and `pnpm seed`.

**21:50**: the chromium result after the seed, step 7 again, pass 2 and push.
```
Fra meg: Review-sesjonen har kjørt dette i terminalfanen min og lest sluttlinjene:
- pnpm dump:explanations: skrev ingenting, tabellen var lik 20261204T081007Z (4611 rader, md5 484f81d4…);
- pnpm seed;
- pnpm test:e2e --project=chromium på .next bygget fra cb00caa: 232 bestått (7,9 min).
Etterpå (psql): register.explanation har 4 541 explained og 32 failed, register.document 1 595, ingen SYNTETISK-selskaper. git status seed/ er rent.
Takk for at du sa fra om seed-tilstanden. Det hadde review-sesjonen glemt.

At du rettet ai-log på stedet er greit. Oppføringen hører til denne PR-en og er ikke merget. Skriv det i triagen.

Fortsett:
1. Kjør steg 7 på nytt fra 20261204T081007Z, med antall og md5 per (sample, status), explain --plan --all (skal sende 0) og restore:documents.
2. Skriv reviewen inn i spec-ens triage som pass 2, med hvem som fant hva. Ta med e2e-resultatet over i Verification.
3. Oppdater sesjonsfilen med review-rettingene, hvem som fant dem og det som ble avvist, og legg en ny seksjon i sesjonslogg 927.
4. Push. Rapporter commitene og CI-kjøringen. Ikke merge.

Reglene gjelder fortsatt:
- Ingen modellkall.
- Rader endres bare med seed og restore.
- Bare totaler for det merkede settet.
- Små commits.
```
*Changed:* step 7 with the same counts; review pass 2 in the triage with eleven rows (`8a56779`), the session file (`d502b38`) and the session log (`0723eda`), pushed.

### Prompts to the review session

- `gi prompt for 5.6` (2026-12-05 10:30): the review session drafted the `/bmad-build` prompt, which Meinich pasted the next day.
- The checkpoint 1 report with nine questions (2026-12-06 15:56): the review session checked the report lines it would cite (`layer-measurement-62100.md` lines 42–43, 133, 187 and 189; `ocr-sm2.md` lines 82 and 92) and the read dates in the database, and drafted the 16:00 prompt with three adjustments: precision and recall both for L2, the OCR result without the count before the transcriptions were corrected, and the db-down test changed in the same PR.
- `hvor er vi nå og hva skal jeg skrive til BMAD - forrige økt ble avsluttet så har ikke samtalehistorikken i bmad` (2026-12-07 17:54): the review session read the branch with git and the first BMAD session's transcript, found the build stopped before e2e with five copy questions, recommended an answer to each, and drafted the 17:57 prompt.
- The report of steps b and c (2026-12-07 18:23): the review session checked `9e7a0b6`, the build time of `.next`, the row counts and the dump's sample groups, ran the three e2e projects in a Terminal panel tab, traced the two failures to `FocusManager` following only the pathname, and drafted the 18:37 prompt.
- The report of the footer fix (2026-12-07 19:00): the review session checked `SectionLink`, ran e2e again, ran db-down a second time after a timeout, compared CI for PR #107 (18,0–19,5 s on the same paths), and drafted the 19:15 prompt.
- The report of steps d to f (2026-12-07 20:06): the review session checked the commits and the build, ran `test:db`, `test:ingest` and e2e in the tab, and recommended answers to the six copy rows and a wording for the result sentence.
- `ja til alle, gi prompt når testene er ferdige` (2026-12-07 20:13): the review session read the results (db-down timed out again) and drafted the 20:28 prompt.
- The report of the copy (2026-12-07 20:36): the review session checked the diff of `nb.json`, ran e2e, all green, and drafted the 20:58 prompt.
- The report of step 7 and the docs (2026-12-07 21:07): the review session checked the commits, the row counts and the screenshots, scanned the added lines for labelled-set orgnrs and secrets, and drafted the 21:08 prompt.
- The report of PR #109 (2026-12-07 21:17): the review session checked the PR and its CI run.
- `lag review-utkast` (2026-12-07 21:31): the review session read the diff, the reports behind the figures and FR-72, and drafted ten line comments: the AI log's stale quotation, the CI link, two copy choices left to Meinich, and six checks with no change asked.
- `post review` (2026-12-07 21:33): the review session posted it on `c478955` and drafted a prompt with the two copy choices open.
- `bytt ut med det du anbefaler` (2026-12-07 21:34): the review session put its recommendation, yes to both, into the 21:34 prompt.
- The report of the review fixes (2026-12-07 21:37): the review session ran `pnpm dump:explanations`, `pnpm seed` and chromium in the tab, as the BMAD session had pointed out, and drafted the 21:50 prompt.
- The report of the push (2026-12-08 16:33): the review session checked CI on `0723eda` and that the PR could be merged, and reminded Meinich to attach the screenshots.
- `merget` (2026-12-08 16:35): the review session reset `main`, deleted the branch, set the spec and the story to `done`, added the session file's Merge section (`8ad5ea5`), and wrote this section.

### Result

`/slik-fungerer-peerless` now has a contents list and six sections: how peers are chosen, under the funnel's own stage names; where AI is used, that it never calculates and that a test, not an instruction, enforces it; the SM-1 and SM-2 figures, each held to its cell of a committed report; six limitations; «Kilder og lisens» byte for byte as before; and the age of the data, read as `reader`, with the page answering 200 when the read fails. The e2e for the page found a focus fault already on `main`, and the footer's link now focuses «Kilder og lisens» from the page itself too. The review found a test that could not fail and figures held only to their row. The db-down analysis paths run close to the e2e time limit; Story 5.7 owns that. PR #109 was merged on 2026-12-08 as `a814412` and closed #108.

### Checks before merging

- CI green on `c478955` (run 47919625632, 19 min) and on `0723eda` (run 47928207846, 19 min).
- E2e: chromium 232 on `cb00caa` after `pnpm seed`; db-down 7 and synthetic 44 on `f1c80b9`; `test:db` 287 and `test:ingest` 392 on `9ba2deb`.
- The review session's review with ten line comments, one asking for a change before merge, fixed in `1270026`: https://github.com/IBE160-2026/G97-meinich/pull/109#pullrequestreview-6230011486.

## Story 5.7: Runs from a fresh clone (#110, PR #112)

Every `Fra meg:` prompt below was drafted by the review session and pasted by the human, who made the decisions in it, most of them through questions the review session asked him. The BMAD session was compacted twice (2026-12-09 21:32 and 2026-12-11 08:36); the summaries are not prompts. The clean-machine run took place in a GitHub Codespace that the review session created and drove through `gh codespace ssh` from Meinich's machine, and the review session also ran e2e and step 7 in Meinich's Terminal panel. Two things below were done differently from the rest. One prompt was pasted back into the review session, which then made that change itself (2026-12-10 18:21). One prompt holds an error of the review session's that the BMAD session found (2026-12-11 11:51). The review session posted its review from Meinich's GitHub account, which `gh` is signed in to, and Meinich did not add a review of his own before merging. AGENTS.md asks for one.

### Prompts to the BMAD session

**2026-12-08 16:54**: `/clear`, then `/bmad-build` Story 5.7, stopping at checkpoint 1.
```
Fra meg:

/bmad-build Story 5.7: «Runs from a fresh clone» (epics.md, linje 2817–2860; FR-73, NFR31/SM-9, NFR29/SM-7). Det finnes ikke noe issue for den ennå (gh issue list --state open er tom). Opprett ett med en tittel som navngir storyen og FR-ene, slik AGENTS.md krever. Lag branchen story/5.7-fresh-clone fra origin/main (30af3f6), ikke fra lokal main: der ligger 20 loggcommits som skal forbli lokale (git rev-list --count origin/main..main). Fjern upstream.

Stopp ved sjekkpunkt 1 før du endrer kode. Les selv tallene og påstandene nedenfor, og si fra hvis noe ikke stemmer. Kilden står ved hvert punkt.

(a) Rekkefølgen. sprint-status.yaml:125–126 setter 5-3-embeddings-last-and-cut-first («cut first») før 5.7, og begge står i backlog. Epic 6 venter på 5.7 (sprint-status.yaml:128). Legg spørsmålet fram ved sjekkpunktet: kuttes 5.3, eller bygges den etter 5.7? Gi din anbefaling. Blir den kuttet, si hvilke dokumenter som må endres (epics.md, sprint-status, PRD-en hvis et FR eller en SM nevner den) og hvordan det skal stå der.

(b) Utsatt arbeid. Review-sesjonen fant seks oppføringer i deferred-work.md som Story 5.7 eier (grep etter «5.7»). Søk selv også etter «fresh clone» og «Runs from». For hver oppføring: ta den inn i specen eller flytt den til en navngitt story, og begrunn valget.
   - linje 191: loader-transaksjonen i seed-testen blir stående åpen etter den bevisste FK-feilen i copyIn, så de neste seed-testene går i timeout på 60 s (Story 3.4, beslutning 9);
   - linje 229: ingen test kjører den ekte veien i pnpm restore:documents (loaderDb, runDerive, tellespørringen) (Story 2.10);
   - linje 276: grensen på 1 s i test/db/peer-assembly-time.test.ts har liten margin på CI (PR #90);
   - linje 393–397: en tidsgrense for pnpm seed som feiler over en målt tid, og README-timingen på en ren maskin. 5.5b målte 198–205 s med forklaringene mot 2,5 s uten;
   - linje 399: andelen defaultAnalysis har av lastetiden (omtrent 30 ms per rad), med en egen beslutning fra Meinich (2026-12-04);
   - linje 590: e2e/db-down.spec.ts:40 går nær Playwrights grense på 30 000 ms for analysestiene.

(c) Akseptkriteriene. Undersøk hvert av dem, og foreslå i specen hvordan det oppfylles og hvilken test som feiler når vakten fjernes:
   - Ren maskin: hvordan Meinich tester README-ens kommandoer fra en fersk klon (egen katalog? egen maskin?), hva PR-en skal registrere, og at demo A, B og C nås og hele suiten går grønn. Svaret sier hvor lang tid hvert steg tok.
   - Testen uten nettverk: hva den stenger, og hvordan den beviser at ingenting i forespørselsstien eller i pnpm seed når registeret eller en modell.
   - pnpm seed to ganger gir samme tilstand: hva som allerede dekker det (CI laster seeden to ganger og gjør git diff seed/), og hva som mangler.
   - pnpm seed:full: pnpm ingest og pnpm derive uten modell, eksport til en gitignorert sti og lasting med datasettet «full». --documents bare med en liste. Klassifiseringer fra den committede seeden, forklaringer bare der digesten stemmer, ellers en notis. pnpm classify er ikke med. README-en skal si hva den bygger (omtrent 21 s per dokument).
     VIKTIG: seed:full endrer register-radene i den lokale databasen (bulk-oppdatering, mulige slettinger på 410, og lasting av et annet datasett). Ikke kjør den mot den lokale databasen uten mitt ja. Foreslå hvordan den testes uten å røre utviklingsdatabasen, eller hva som må dumpes først og hvordan tilstanden gjenopprettes.
   - Popover-teksten «Ikke i demodataene» fra EXPERIENCE: finnes den allerede (Story 5.4), og hva tester den?
   - Ingen horisontal scrolling ved 320 px på hver side: hvilke sider og tilstander, og hvilken e2e-test.
   - pnpm audit: issue #71 ble lukket 2026-11-25 av PR #85 (next 16.4.2 → 16.4.6, se issue-kommentaren). Kjør pnpm audit på nytt nå og si hva den viser. Den ene som sto igjen var minimatch, via ESLint. Resultatet skal stå i PR-en.
   - PR-en sier at CI har lastet seeden siden Story 1.3b. Les ci.yml og si fra hvilken commit det gjelder.

(d) README-en: gå gjennom «Running Peerless locally» (README.md:11) til «Seed» (README.md:145) som en sensor ville gjort det, i 15–20 minutter på en ren maskin. List hvert steg som mangler, er feil eller tar lengre tid enn README-en sier.

(e) Regler som gjelder hele veien:
   - Ingen modellkall. API-nøkkelen ligger bare i .env og skal aldri skrives ut, committes eller logges.
   - Rader endres bare gjennom pnpm seed, restore:documents, restore:explanations og explain sine egne skrivinger. Spør meg før noe annet, også før seed:full eller ingest mot den lokale databasen. Når register.explanation har rader før pnpm seed, kjører du pnpm dump:explanations først, slik AGENTS.md steg 3 sier. Ingen dump slettes.
   - Ikke stopp eller slett containere.
   - Bare totaler for selskaper i det merkede settet, aldri tekst eller orgnr.
   - All tekst går i nb.json. Tall på siden går gjennom src/engine/format.ts.
   - E2e med én worker og ett prosjekt om gangen, synthetic sist. Databasen skal være i seed-tilstand før e2e, og steg 7 kommer etterpå. Stopper en kjøring på minne, stopper du og sier fra, så kjører jeg den i terminalen min. Ikke del opp eller hopp over tester.
   - Commit i logiske steg, med review-rettinger i en egen commit. Ingen push før jeg sier det.
   - Hver rad i I/O-matrisen navngir testen som feiler når koden fjernes. Implementeringsrapporten viser vakten som ble fjernet og testens utdata.
   - Planning documents: endrer storyen noe i PRD-en, technical-note-architecture.md, epics.md eller EXPERIENCE.md, skjer det i samme PR, med en (change)-linje.

Stopp ved sjekkpunkt 1 med specutkastet og spørsmålene, hvert med din anbefaling.
```
*Changed:* issue #110 and the branch `story/5.7-fresh-clone` from `30af3f6`, with no upstream; the spec draft and nine questions at checkpoint 1, nothing committed.

**17:13**: Meinich's answers to checkpoint 1, from his answers in the review session (17:04).
```
Fra meg:

Svar på sjekkpunkt 1 for Story 5.7. Skriv dem inn som beslutninger i specen, med dato 2026-12-08 og Meinich som den som bestemte, og gå videre.

1. Story 5.3: Kutt. Gjør det i en egen commit i denne PR-en, med endringene du listet:
   - epics.md: 5.3 merkes «Cut». FR-68, FR-72 og rekkefølgelisten rettes.
   - sprint-status.yaml: 5-3 får kommentaren «# cut (Meinich, 2026-12-08)» og tas ut av delivery_order.
   - PRD-en: FR-68, :1082, :1119 og SM-1 med tre lag rettes.
   - Den tekniske notaten: :337, :448, :559 og :602 rettes. pgvector blir stående under Deferred.
   Legg en (change)-linje i hver .memlog.md som hører til.

2. «Five commands»: Rett ordlyden til «README-ens kommandoer» i akseptkriteriet (epics.md:2828), i FR-73 (epics.md:76 og PRD-en, «~five») og i technical-note-architecture.md:526. README-en presses ikke ned til fem. Før rettingen inn under ## Spec Change Log, fordi storyen var formulert slik.

3. Forklaringer på full: Ingen tekst på full. Figurtesten endres ikke. AGENTS.md sier at den aldri svekkes, og på full-data blir pool-ene større, så digestene ville nesten aldri stemme uansett.
   - seed:full laster ikke explanation.csv. Kortet viser en notis i stedet. Foreslå ordlyden ved neste sjekkpunkt. Utgangspunktet ditt, «Forklaringene er skrevet for demodataene …», må omskrives siden ingen vises.
   - Rett FR-73 (epics.md:76 og PRD-en, «explanations shown only where their digest matches») og AD-13 til dette i samme PR, med (change)-linjer.
   - En test skal feile hvis en full-lasting likevel setter inn en forklaring.

4. Ren maskin: En annen fysisk PC med Docker. Lag en sjekkliste jeg kan følge der: hver kommando fra README-en i rekkefølge, hva jeg skal notere (tid per steg, Windows-versjon, Docker-versjon, feil) og hva PR-en skal registrere. Den kjøres etter at README-endringene er committet. Ikke lag en ny klon eller stack på denne maskinen.

5. seed:full uten å røre utviklingsdatabasen: Den automatiske testen bruker falske steg og en tilbakerullet lasting av en liten full-fixture, slik du foreslo. En ekte kjøring skjer bare på den andre PC-en: pnpm seed:full med en dokumentliste på ett selskap, med tiden notert. Hvis en full ingest tar for lang tid, sier vi det i PR-en og i README-en i stedet for å la være å nevne det. Den kjøres aldri mot databasen her.

6. defaultAnalysis-andelen: Godtas for v1. Linje 399 lukkes med beslutningen, og CI-tidsgrensen (timeout-minutes: 6 på seed-stegene) er vakten.

7. restore:documents (linje 229): Flytt den ut av 5.7. En test av den ekte veien ville committe rader og bli den fjerde slike testen, og AGENTS.md sier at det er nøyaktig tre (2.9, 2.10 og 3.1b). En fersk klon har dessuten ingen dump, så veien er ikke en del av det sensoren kjører. Følg AGENTS-regelen om utsatt v1-arbeid: gi oppføringen en navngitt eier med begrunnelse.

8. cross-spawn: Løft den til 7.1.1 bare i lockfila, slik PR #85 gjorde med zod. Den ligger innenfor ^7.0.6. minimatch står som før. Etterpå skal pnpm audit vise 0 kritiske og 0 høye. Lim inn utdataene i PR-en sammen med next-resultatet.

Specen holdes samlet. Commit i logiske steg:
   1. kuttet av 5.3 og dokumentrettingene;
   2. copyIn og testene for seed to ganger;
   3. nettverkstesten;
   4. seed:full;
   5. 320 px;
   6. db-down og peer-assembly;
   7. README;
   8. lockfila.

Ellers som foreslått:
   - nettverkstesten med preload, nettleserfixture og en markør som feiler når preloaden mangler;
   - en digest per tabell etter hver seed;
   - 320 px for alle tilstandene du listet;
   - db-down under 10 s per sti;
   - median av 5 kjøringer etter oppvarming for peer-assembly, fortsatt under 1 000 ms;
   - README-funnene i (d).

Reglene fra første prompt gjelder fortsatt:
   - ingen modellkall;
   - rader endres bare gjennom pnpm seed, restore:documents, restore:explanations og explain sine egne skrivinger;
   - pnpm dump:explanations før pnpm seed når tabellen har rader;
   - ingen containere stoppes, og ingen dump slettes;
   - bare totaler for det merkede settet;
   - e2e med én worker og ett prosjekt om gangen, synthetic sist, på en seedet database;
   - ingen push før jeg sier det.

Stopp ved neste sjekkpunkt med den oppdaterte specen og notisteksten for full.
```
*Changed:* decisions 1–8 in the spec, dated 2026-12-08 and credited to Meinich; the notice text proposed at the second checkpoint.

**17:52**: the notice text, five additions to the frozen spec, and approval to go on without another checkpoint.
```
Fra meg:

Notistekst: A, «Forklaringstekstene er bare skrevet for demodataene. Med det fulle datasettet vises ingen forklaring.», med id-en explanation.card.fullDataset.

Beslutning 7 er godtatt. Oppføringen på deferred-work.md:229 blir stående med issuen som eier og en lenke til den.

Før specen låses, legger du inn dette i den frosne blokken:

1. Gi hver av disse fire vaktene en egen rad i I/O-matrisen, med testen som feiler når vakten fjernes:
   - copyIn: tilkoblingen er ledig etter testen som skal få lastingen til å feile (deferred-work.md:191);
   - db-down under 10 s per sti (:590);
   - medianen av 5 kjøringer for peer-assembly under 1 000 ms (:276);
   - timeout-minutes: 6 på seed-stegene i CI.

2. db-down: Målet på 10 s må kunne feile. Sett en grense per test i db-down-prosjektet, for eksempel 15 s, slik at en sti som igjen tar 18 s feiler, og ikke først ved 30 s. Si i specen hvor grensen settes.

3. seed:full og klassifiseringene: Si hvor seed:full henter de committede klassifiseringene når databasen er tom, eller når den allerede holder full. Velg ett av to:
   - seed:full kjører pnpm seed først;
   - seed:full nekter med en melding når register.classification ikke har seedens rader.
   Legg til en rad i matrisen med en test for valget.

4. Nettverksvakten patches på lavt nivå (net.Socket.prototype.connect og DNS-oppslag). test/no-egress.test.ts viser at fetch, http.get/https.get og en rå net.connect mot en ikke-lokal vert alle blir avvist, og at en tilkobling til databasen slipper gjennom.

5. README-oppgaven sier hva seed:full bygger, og at dokumentpasset tar omtrent 21 s per dokument, slik akseptkriteriet krever.

Når dette står i specen: godkjenn og fortsett i denne sesjonen. Du trenger ikke et nytt sjekkpunkt med mindre noe av det over ikke passer, og da stopper du og sier fra.

Reglene fra første prompt gjelder fortsatt, og nevn dem i hver subagent-prompt:
   - ingen modellkall;
   - rader endres bare gjennom pnpm seed, restore:documents, restore:explanations og explain sine egne skrivinger;
   - pnpm dump:explanations før pnpm seed når tabellen har rader;
   - seed:full og pnpm ingest kjøres aldri her;
   - ingen containere stoppes, og ingen dump slettes;
   - bare totaler for det merkede settet;
   - e2e med én worker og ett prosjekt om gangen, synthetic sist, på en seedet database. Stopper en kjøring på minne, stopper du og sier fra;
   - commit i de åtte stegene;
   - ingen push.
```
*Changed:* the spec frozen with the four guards as their own I/O rows; the eight commits, `b7c49a8` (Story 5.3 cut and the planning documents) to `e7510dd` (the lockfile), 17:55–18:26; the BMAD session's verification, which stopped before `test:db` finished.

**2026-12-09 20:22**: the review session's run of the whole verification on `e7510dd`, a correction to the report, and on to review.
```
Fra meg: Hele verifiseringen på story/5.7-fresh-clone (e7510dd) er kjørt i rekkefølgen i AGENTS.md, og alt er grønt. Kilde: Meinichs terminalfane c2 og review-sesjonens bakgrunnskjøringer.

- pnpm test:db: 294/294 bestått på 426 s. Den første kjøringen hadde to timeouts i seed.test.ts, men klokken telte da gjennom maskinens nattesøvn. Med maskinen våken var omkjøringen grønn (de to testene tok 10,5 s og 9,9 s). copyIn-testen tok 750 ms, seed-full-testene besto («a full load inserts no explanation» også), og medianene for peer-assembly lå på 352–461 ms.
- pnpm test:ingest: 392 bestått på 28,46 s.
- pnpm build og pnpm check:routes: grønne, «7 app entries … no server action».
- e2e chromium: 234 bestått på 11,7 min. Egress-loggen viste 5 lastede prosesser og ingen refused.log.
- e2e db-down: 12 bestått på 20,7 s. 500-stiene svarte på 675–769 ms.
- e2e synthetic --no-deps: 44 bestått på 2,6 min.
- pnpm restore:explanations: 38 satt inn, 4 573 hoppet over. Totalt 4 611 rader, md5 484f81d48a723038bc96850d3cfd3ada, likt med dumpen.
- pnpm explain --plan --all: 0 selskaper utenfor manifestet, unchanged 4541, failed_unchanged 32, ingen avvist av kontrollene, would send 0, $0.0000.
- pnpm restore:documents: dokumenter 2 785, kolonner 5 556, fingeravtrykk 2 537, klassifiseringsrader 10 371.

En rettelse til rapporten din: backoff er 0,1 s mellom forsøkene (`backoff: () => 0.1` i src/server/db.ts), ikke «hvert tiende sekund». Kodekommentaren og ai-log er riktige, så ingen kodeendring trengs.

Gå videre til review (steg 4). Ingen push og ingen PR før Meinich sier ja. Endre eller slett ingen rader utenom pnpm seed, restore:documents og restore:explanations, og spør Meinich før du gjør noe annet med rader.
```
*Changed:* review pass 1, 33 findings in the triage, 19 fixed, 3 deferred and 11 rejected (`d934dd0`); the spec at `in-review` and the story at `review` (`7395e06`). The BMAD session was compacted at 21:32; the summary is not a prompt.

**2026-12-10 17:54**: the review session's rerun on `7395e06`, and three findings of its own (review pass 2).
```
Fra meg: Review-sesjonen har kjørt verifiseringen på nytt på 7395e06, og alt er grønt. Kilde: Meinichs terminalfane «omkjoring 5.7», 2026-12-09.
- lint og typecheck uten feil.
- pnpm test --maxWorkers=2: 2915/2915 bestått.
- dump:explanations skrev ingenting: tabellen er identisk med 20261204T081007Z.
- pnpm seed: 4541 forklarte, 32 feilede, 0 holdt tilbake.
- pnpm test:db: 297/297 bestått på 405 s.
- e2e db-down: 12/12 bestått på 12,0 s.
- seed:export, deretter git diff --exit-code seed/: ingen endring.
- Teardown fjernet den nye peerless-egress-katalogen.
- Steg 7: restore:explanations satte inn 38 og hoppet over 4573, md5 484f81d4… likt med dumpen. explain --plan --all: unchanged 4541, failed_unchanged 32, sender 0, $0. restore:documents: 2785 dokumenter, 5556 kolonner, 2537 fingeravtrykk.
Chromium og synthetic er ikke kjørt på nytt. Ingen fil under src/ er endret siden e7510dd, og i e2e/ er bare global-teardown.ts endret.

Tre funn fra review-sesjonen, som ikke er med i pass 1:

1. `&&` i README feiler i Windows PowerShell 5.1, som er standardskallet på Windows 11 og det sjekklisten sier sensoren skal åpne. PowerShell 5.1 kjenner ikke `&&`, så linjen gir en parserfeil og ingenting kjører. Kilde: grep -n "&&" README.md på 7395e06. Dette gjelder linjene sensoren følger:
   - :55 `pnpm seed && pnpm seed`
   - :56 `pnpm seed:export && git diff --exit-code seed/`
   - :59 `pnpm build && pnpm check:routes`
   - :102 og :169 `pnpm db:start && pnpm db:roles`
   Forslag: én kommando per linje, med kommentaren på den første. Da stopper leseren selv ved feil, slik «each step stops the run if it fails» sier. Gjenopprettingsblokken ved :256–264 (cp, cd -) er bare for vedlikehold og kan bli som den er.
   Det samme gjelder sjekklisten:
   - :58 `pnpm check:pins; pnpm check:env; pnpm lint; pnpm typecheck`
   - :65 `pnpm build; pnpm check:routes`
   `;` stopper ikke ved feil, men teksten over tabellen sier at hvert steg stopper kjøringen. Del dem opp, eller skriv at hver kommando kjøres for seg.

2. docs/fresh-clone-checklist.md:20 bruker `Get-Date -AsUTC`. Parameteren -AsUTC finnes bare i PowerShell 7 og gir «A parameter cannot be found» i 5.1, som er skallet på den andre PC-en. Bytt til `(Get-Date).ToUniversalTime()`, som virker i begge.

3. Sjekklisten (:30) sjekker ut story/5.7-fresh-clone, men branchen finnes ikke på origin. Kilde: `git ls-remote --heads origin story/5.7-fresh-clone` gir 0 linjer, og `git branch -vv` viser ingen upstream. Kjøringen på den andre PC-en kan derfor ikke starte før branchen er pushet. Push gjør du først når Meinich sier ja. Skriv rekkefølgen inn i sesjonsfilen og PR-teksten: push, så PC-kjøringen, så commiten med tidene.

Rett 1 og 2 i én egen review-fix-commit. Før funnene inn i specens Review Triage Log som pass 2, kreditert review-sesjonen, med 3 som en prosessrad (route: Meinich). Etter commiten: kjør pnpm lint og pnpm test --maxWorkers=2, ettersom no-hardcoded-copy og ci-workflow-testene leser README og ci.yml. Ingen push og ingen PR før Meinich sier ja. Endre eller slett ingen rader utenom pnpm seed, restore:documents og restore:explanations, og spør Meinich før du gjør noe annet med rader.
```
*Changed:* one command per line in the README and the checklist, and `(Get-Date).ToUniversalTime()` (`4faa35c`); pass 2 in the triage, rows 34–36, credited to the review session (`cadbdab`).

**18:04**: Meinich's answers on row 21 and on pushing the branch, from the review session (18:04).
```
Fra meg: Meinich har svart på begge spørsmålene (AskUserQuestion i review-sesjonen, 2026-12-10):

1. Rad 21: rettes i denne PR-en. AGENTS.md sier at fila skal stemme med koden i samme commit, og pnpm seed:full er en ny kommando som erstatter hver register-tabell. I «Things not to do» skal regelen «Do not delete or change rows in the local database except through …» få med `pnpm seed:full`, med tre vilkår:
   - Den dumper register.explanation selv før sin `pnpm seed` (`pnpm dump:explanations`, når tabellen har rader).
   - Den erstatter de lokale dokumentradene. `pnpm seed` setter demoen tilbake, og `pnpm restore:documents` og `pnpm restore:explanations` setter de lokale radene tilbake, i rekkefølgen i steg 7.
   - På utviklingsmaskinen spørres Meinich før den kjøres. Den er laget for den andre PC-en og for en sensor.
   Hold teksten kort og i samme stil som resten av avsnittet. Sjekk også at «Full verification» og seed:full-avsnittet i Stack ikke sier noe som strider mot dette. Gjør så tre ting: sett rad 21 i Review Triage Log fra defer til patch, med commiten; lukk eller oppdater posten i deferred-work.md; og legg til en linje i specens Spec Change Log med dato og «Meinich». Kjør pnpm lint og pnpm test --maxWorkers=2 etterpå.

2. Push: ja, men bare branchen, og ingen PR ennå. Når commiten for rad 21 er inne og testene er grønne: git push -u origin story/5.7-fresh-clone. Review-sesjonen har sjekket grunnlaget med git fetch og git log origin/main..HEAD på cadbdab: 12 commits, ingen «Logg:»-commits, basen 30af3f6 ligger på origin/main, og branchen er ikke bak. Etter push-en skal git log origin/main..HEAD fortsatt ikke vise noen «Logg:»-commit. PR-en åpnes etter kjøringen på den andre PC-en og commiten med tidene, slik rad 36 sier.

Ingen PR før Meinich sier ja. Endre eller slett ingen rader utenom pnpm seed, restore:documents og restore:explanations, og spør Meinich før du gjør noe annet med rader. Rapporter commit-hashen, testresultatet og utskriften fra push-en.
```
*Changed:* `pnpm seed:full` in AGENTS.md's rule on changing local rows (`df89f63`); row 21 patched, the deferred entry resolved and a Spec Change Log line (`f851af6`); the branch pushed, with no PR.

**18:16**: no second PC; the clean machine is a GitHub Codespace.
```
Fra meg: Meinich har ikke en andre PC. Svaret kom i AskUserQuestion i review-sesjonen 2026-12-10: kjøringen på ren maskin gjøres i en GitHub Codespace. Review-sesjonen har kjørt `gh api repos/IBE160-2026/G97-meinich/codespaces/machines` og ser at repoet har basicLinux32gb (2 kjerner, 8 GB) og standardLinux32gb (4 kjerner, 16 GB). Vi bruker 4-kjernersmaskinen. Grunnen er at en ny klone på utviklingsmaskinen ville delt Docker og Supabase-stacken med utviklingsdatabasen (db:roles bytter rollepassordene, seed erstatter radene), og stacken stoppes ikke.

1. Specen: Endre beslutning 4 til «Ren maskin er en GitHub Codespace (standardLinux32gb, 4 kjerner/16 GB, Linux) på story/5.7-fresh-clone, etter docs/fresh-clone-checklist.md. Windows-spesifikke steg (corepack som administrator, PowerShell 5.1) blir ikke testet på ren maskin. De er sjekket på utviklingsmaskinen og ved lesing, og PR-en sier det.» Legg til en linje i Spec Change Log: 2026-12-10, Meinich, ingen andre PC. Sjekk om «second PC»/«clean Windows PC» står i PRD-en, epics.md, technical note, epic-5-context.md, README eller deferred-work.md, og rett det der, med (change)-linjer i memlogene etter oppstrømsregelen. Oppdater også rad 36 i triage-loggen, slik at rekkefølgen er push (gjort, f851af6), Codespace-kjøringen, så commiten med tidene.

2. Sjekklisten: Skriv om docs/fresh-clone-checklist.md for Codespacen. Behold tabellene og seksjon 5 («What the PR records»). Endringene:
   - Seksjon 0: Meinich oppretter Codespacen i nettleseren (Code → Codespaces → New with options, branch story/5.7-fresh-clone, 4-core). Ta tiden fra «Create». Maskintabellen skal ha Linux-kommandoer: `uname -a`, `nproc`, `free -h`, `docker version`, `git --version`, `node -v`, `date -u`. Codespacen kloner repoet selv, så klonesteget blir «Codespacen åpnet på branchen», og `git status` og `git log -1` noteres.
   - Forutsetningene, slik README-ens Linux-vei sier: Node 24.21.0 med `nvm install` (leser .nvmrc) og deretter `nvm use`, uv 0.12.10 med den versjonsfestede installasjonen fra uv-dokumentasjonen (sjekk den eksakte kommandoen i README-en og bruk den, ikke en du gjetter), `corepack enable` (ingen administrator), og `pnpm exec playwright install --with-deps chromium`. Står noe av dette ikke i README, er det et funn som skal skrives ned.
   - Tidtaking: `time <kommando>`.
   - Seksjon 3: `mkdir -p .local && echo '["812664522"]' > .local/one-company.json`, så `time pnpm seed:full --documents .local/one-company.json`.
   - Nettlesersjekkene: Codespacen videresender port 3000, så siden åpnes via «Ports»-fanen. 320 px-sjekken gjøres med enhetsmodus i utviklerverktøyene.
   - En sluttlinje: slett Codespacen etterpå (en stoppet Codespace beholder lagringen sin).
   Ingen Windows-kommandoer i Codespace-delen.

3. Kjør pnpm lint og pnpm test --maxWorkers=2. Gjør endringene i små commits (spec og planleggingsdokumenter, så sjekklisten), og push dem til origin/story/5.7-fresh-clone. Meinich har sagt ja til push av branchen. Det gjelder ikke PR. Sjekk etter push at git log origin/main..HEAD ikke har noen «Logg:»-commit.

Ingen PR før Meinich sier ja. Endre eller slett ingen rader utenom pnpm seed, restore:documents, restore:explanations og pnpm seed:full (den siste bare etter Meinichs ja på denne maskinen), og spør Meinich før du gjør noe annet med rader. Rapporter commit-hashene, testresultatet og hvilke dokumenter du rettet.
```
*Changed:* decision 4 and every «second PC» in the spec, AGENTS.md, the README, the AI log and deferred work (`c2dafc7`); the checklist rewritten for a Linux Codespace (`1adb02d`); pushed. The BMAD session found that the README gave no install command for Node or uv. The review session drafted the next prompt for that, Meinich pasted it back into the review session instead of the BMAD session, and the review session made the change itself (`dcacbf2`, `d74408d`, 18:23), so that prompt is not in the BMAD transcript.

**2026-12-11 07:08**: `seed:full` stopped in the Codespace on the withdrawal check, and Meinich's fix.
```
Fra meg: seed:full stoppet i codespacen. Meinich har bestemt rettelsen, og den skal inn i Story 5.7 (denne PR-en).

Hva som skjedde (kilde: ~/fc-full.log og run.step1 id 33 i codespace-databasen, lest av review-økten 2026-12-10):
- pnpm seed:full --documents .local/one-company.json startet 19:02:56 UTC. Plain ingest leste 18 253 selskaper og skrev 22 206 regnskaper, med veggtid 9 622 s. Derive skrev 1 454 fingeravtrykk.
- Uttrekkssjekken stoppet kjøringen: run.step1 id 33 failures = [{"orgnr": null, "stage": "withdrawal", "reason": "bulk_absent_share_exceeded: 185 of 17883 stored companies absent from the bulk file (1.03 %, limit 1.00 %); no unit asked about, nothing deleted"}]. Det var den eneste feilen.
- Ingest gikk ut med exit 1. seed:full stoppet med «pnpm ingest failed (exit 1); stopped», etter 9 845,6 s totalt. Dokumentene, eksporten og lastingen ble aldri kjørt.
- Årsak: seedens selskapsrader ble lest 2026-10-11 og 2026-10-30. Det viser read_at på de radene run 33 ikke oppdaterte: 289 rader, 241 av dem uten slettedato, og 75 av dem under_avvikling. Etter seks uker er ca. 1 % borte fra hele bulk-filen. Det er vanlig frafall, ikke en avkortet fil (se seen-settet i run.py:1274–1289, som tar alle enheter uansett kode). Andelen vokser med seedens alder, så en sensor vil alltid treffe dette.

Meinichs beslutning:
seed:full tåler denne ene feilen og ingen andre.
- Når plain `pnpm ingest` går ut med feilkode, leser seed:full step-1-postene for kjøringen. Det gjør den som `ingest` gjennom INGEST_DATABASE_URL med default_transaction_read_only på, som scripts/compare-seed-documents.ts gjør, fordi `reader` ikke har tilgang til skjema `run`.
- Fortsett bare når alle disse holder:
  1. den nyeste posten er en plain-kjøring startet av denne seed:full-kjøringen;
  2. posten er avsluttet uten exception;
  3. failures består av nøyaktig én post med stage withdrawal og en reason som begynner med bulk_absent_share_exceeded.
- Da fortsetter seed:full (eventuelt med --documents, eksport og lasting). Den sier på stderr at uttrekkssjekken ble hoppet over, med antallet, og at ingen selskaper ble slettet, så de borte selskapene ligger i det fulle datasettet. Den gjentar dette i sluttlinjen.
- I alle andre tilfeller stopper den som nå: en annen feil, flere feil, en post som ikke kan leses, ingen post, eller en exception.
- Ingen stille fallback (AGENTS.md "No silent fallbacks"). Vernet i `pnpm ingest` selv, max_absent_share = 0.01 i ingest/config.toml, er uendret.

Gjør:
1. Kode i scripts/seed-full.ts og tester med falske steg i test/seed-full.test.ts. Testene skal dekke at den fortsetter ved bare bulk_absent_share_exceeded, og at den stopper ved en annen withdrawal-feil, ved to feil, ved en exception-post, ved en post fra en annen kjøring og ved en uleselig post. Hver rad i I/O-matrisen skal navngi testen som feiler når vernet fjernes, og implementasjonsrapporten skal vise den feilende testen.
2. README "The full dataset": fortell om tilfellet. Sett inn den målte tiden: plain ingest 9 622 s (ca. 2 t 40 min) i en GitHub Codespace med 4 kjerner og 16 GB. Hele seed:full-tiden fyller vi inn etter den nye kjøringen.
3. AGENTS.md (seed:full-beskrivelsen), spec-rad i triage med kreditering («found: review session, codespace run; decided: Meinich»), og Spec Change Log 2026-12-10 Meinich. Sjekk om PRD, technical note eller epics.md blir feil (linjen "Planning documents:").
4. En ekstra observasjon fra codespacen: i et nytt skall er standard-Node fortsatt v24.22.2 til `nvm use` kjøres. Sørg for at README-linjen «nvm install og deretter nvm use i repoet» dekker det, eller nevn at hvert nytt skall trenger `nvm use`.

Regler:
- Ikke kjør seed:full eller pnpm ingest på utviklingsmaskinen. Review-økten kjører på nytt i codespacen etter push.
- Ingen rader endres eller slettes utenom pnpm seed / restore:documents / restore:explanations / seed:full. Spør Meinich før noe annet.
- Ingen modellkall. Commit i logiske steg, full verifisering i AGENTS.md-rekkefølge før push, og push etter Meinichs ja. Ingen PR ennå.
- Alle subagent-prompter skal ha med disse reglene.
```
*Changed:* `toleratedWithdrawal` with a test per guard, and `runIngest`/`IngestOutcome` (`8c09e5e`); the README, AGENTS.md and the AI log (`1b3ab09`); triage row 38, the Spec Change Log, the PRD and the technical note (`289c5e2`). The BMAD session's full verification crashed on memory in `synthetic` (07:41), and it stopped and said so. The session was compacted at 08:36.

**11:48**: the Codespace's `seed:full` run, its figures and the three pages.
```
Fra meg: seed:full er kjørt ferdig i codespacen (peerless-5-7-fresh-vgv4v97gpxp2xp7, commit 289c5e2), kjørt av review-sesjonen. Kilde: ~/fc-full2.log i codespacen og review-sesjonens curl mot pnpm start der.

Tall (fra ~/fc-full2.log):
- pnpm seed:full --documents .local/one-company.json: exit 0, 9 787,3 s (ca. 2 t 43 min). Startet 08:31:34 UTC 2026-12-11.
- Vanlig pnpm ingest: «Wall time: 9464 s» (første forsøk 2026-12-10: 9 622 s).
- Uttrekkssjekken: run.step1 id 34, «194 of 17883 stored companies absent from the bulk file (1.08 %, limit 1.00 %)». seed:full-linjen «pnpm ingest exited 1 with one failure, tolerated …» kom på stderr og i siste linje.
- Dokumentkjøringen: run.step1 id 35. 812664522: 2021–2024 reconciled, 2025 failed_reconciliation. «read: 5 documents in 111.3 s of reading», «Wall time: 123 s».
- derive: 1 599 current document columns read, 1 458 fingerprints written.
- Siste linje: «seed:full: loaded full: company 18569, document 1600, explanation 0», deretter «seed:full: loaded the full dataset from .local/seed-full; …».
- git status --short etterpå: tom.

Sider (pnpm build og pnpm start i codespacen, curl):
- /analyse/812664522/nokkeltall: ingen «Ikke i demodataene». Siden sier «Regnskapet for 2025 kunne ikke leses sikkert» med «Avvik ved avstemming: sumEiendeler ≠ sumEgenkapitalGjeld». 2025 er sammenligningsåret.
- /analyse/922425620/oversikt: «Forklaringstekstene er bare skrevet for demodataene. Med det fulle datasettet vises ingen forklaring.»
- Et 62.100-AS utenfor demoen, uten dokumenter: dokumentradene viser «Ikke i demodataene».

Gjør dette i én commit på story/5.7-fresh-clone (ikke push):
1. README «Measured times»: Codespace-tallene (4 kjerner, 16 GB) og seed:full totalt ca. 2 t 43 min, hvorav vanlig ingest ca. 2 t 40 min.
2. README: hovedveien skal stå alene. Seksjonene om pnpm seed:full og om full verifisering skal begynne med én setning om at de er valgfrie: ikke nødvendige for å kjøre eller vurdere Peerless, de tar omtrent X og seed:full trenger nett. Rammen er AGENTS.md «What is graded»: en sensor bruker ca. 15–20 minutter.
3. docs/fresh-clone-checklist.md: fyll inn seed:full-tabellen med tallene over. Endre raden «812664522 on «Nøkkeltall og gap»: document figures shown?» til at dokumentradene ikke viser «Ikke i demodataene», men tall eller grunnen til at et dokument ikke kunne leses. Gjør tilsvarende endring i seksjon 5. Skriv utfallet over, slik siden viste det.
4. Spec-en: I/O-raden eller triage for seed:full-kjøringen med disse tallene, «found: review session, Codespace run».
5. Legg tallene inn i PR-teksten når den skrives (ikke åpne PR ennå).

Regler: ingen modellkall, ingen sletting av rader utenom pnpm seed / restore:* / seed:full, ikke kjør seed:full eller pnpm ingest på utviklingsmaskinen, ingen orgnr fra det merkede settet. 812664522 står ikke der: grep i analysis/labelled-set/document-run.json gir 0 treff.
```
*Changed:* the Codespace column in «Measured times», the two optional sections and the checklist's figures, with the 812664522 row asking for figures or a reason (`a15cde7`).

**11:51**: the review session's `synthetic` and step 7, and the source of the 25 minutes.
```
Fra meg: a15cde7 er sjekket av review-sesjonen mot ~/fc-full2.log og curl-kjøringen, og tallene stemmer. To ting:

1. Synthetic og steg 7 er kjørt, av review-sesjonen i Meinichs terminal (fanen «synthetic 5.7», C:\Dev\ibe160) på 289c5e2 2026-12-10, etter OOM-krasjet ditt. a15cde7 endrer bare tekst, så de gjelder:
   - pnpm test:e2e --project=synthetic --no-deps: 44 passed, 1,4 min. Ledig minne før start: 3,9 av 15,7 GB, ingen gjenværende Next-server.
   - pnpm restore:explanations: dump 20261204T081007Z, 38 satt inn, 4 573 hoppet over, totalt 4 611, md5 484f81d48a723038bc96850d3cfd3ada.
   - pnpm explain --plan --all: outside manifest 0, would send 0, unchanged 4541, failed_unchanged 32, withheld_by_checks tom, $0.
   - pnpm restore:documents: documents 2785, columns 5556, fingerprints 2537, classification 10371.
   Ta disse med i PR-teksten under testing, kreditert review-sesjonen. Ikke kjør dem på nytt.

2. README «Full verification (optional)»: «about 25 minutes on the development machine up to its last e2e project (2026-12-11)». Si hvilken kjøring tallet kommer fra (dine steg-tider: test 51 s, seed ×2, test:db, test:ingest, build, chromium 8,2 min, db-down 11,7 s?). Hvis summen ikke er ca. 25 min, rett tallet. Er det fra kjøringen 2026-12-10, ikke 12-11, rett datoen. Legg en eventuell rettelse i en egen commit, og ikke push.

Ingen modellkall, ingen rader endret, ingen seed:full eller ingest her.
```
*Changed:* the README names the run behind the full verification's time (`474cf9c`). This prompt holds an error of the review session's, found by the BMAD session: it dated the `synthetic` and step 7 run 2026-12-10, although it ran after the BMAD session's crash at 07:41 on 2026-12-11.

**11:54**: the date corrected.
```
Fra meg: Du har rett om datoen, og meldingen min var feil. Synthetic og steg 7 gikk 2026-12-11, ikke 2026-12-10. Kilden er run.step2 id 1204 (mode explain, explain --plan --all), lest i den lokale databasen: startet 2026-12-11 08:25:58 UTC, ferdig 08:29:15 UTC. Synthetic gikk like før, etter OOM-krasjet ditt kl. 07:41 UTC. Skriv 2026-12-11 i PR-teksten, og nevn run.step2 id 1204 for explain --plan. 474cf9c er sjekket og godtatt. Ikke push. PR-en venter på Meinichs ja.
```
*Changed:* the PR text gives 2026-12-11 and `run.step2` id 1204.

**12:04**: Meinich's yes to the PR.
```
Fra meg: Meinich har sagt ja til PR. story/5.7-fresh-clone er pushet av review-sesjonen (origin står på 474cf9c, `git push` gav 289c5e2..474cf9c). Codespacen er slettet. Kjøreloggene ligger i .local/codespace-5-7/fc-logs.tgz (gitignorert, lokalt). Den har fc-full2.log, fc-full-1.log, fc-verify.log, fc-demo.log, fc-prereq.log, fc-audit.log og fc-run.sh. Pek dit i PR-teksten i stedet for til ~/fc-full2.log, som ikke finnes lenger. Endre også kildehenvisningen i spec-rad 39 og sjekklisten til .local/codespace-5-7/fc-logs.tgz (fc-full2.log) i en egen liten commit, og si fra før push.

Åpne PR-en mot main med gh pr create:
- Tittel: Story 5.7: Peerless runs from a fresh clone
- «Closes #110», og FR-ene historien implementerer, slik epics.md og specen oppgir dem.
- Hva som er gjort: README-hovedveien, seed:full med den ene tålte step-1-feilen, runIngest/IngestOutcome, sjekklisten og målte tider.
- Testing:
  - din fulle verifisering 2026-12-11 med steg-tidene;
  - review-sesjonens synthetic og steg 7 2026-12-11 på 289c5e2 (run.step2 id 1204);
  - codespace-kjøringen: seksjon 0–2 grønne, audit, og seed:full 9 787 s med tallene fra sjekklisten. Kreditert review-sesjonen.
- Review-funn og rettelser så langt, med hvem som fant dem: uttrekkssjekken fra review-sesjonens codespace-kjøring, avgjort av Meinich; 812664522-raden; datoen på synthetic.
- «Planning documents: PRD, technical note, PRD-memlog».
- Lenke til sesjonsfilen i docs/ai-sessions/.
- Avslutt med 🤖 Generated with [Claude Code](https://claude.com/claude-code).

Ikke merge. Etter at PR-en er åpnet, gi meg nummeret og lenken. Ingen modellkall, ingen rader endret.
```
*Changed:* PR #112; the log archive as the source of rows 38 and 39 (`8179ef1`); the session file (`8cfe5ab`).

**12:07**: the session log before the push, and the PR's link to the session file.
```
Fra meg: 8179ef1 og 8cfe5ab er sjekket av review-sesjonen og godtatt. Seksjon 0–2 på d74408d stemmer: fc-full2.log i .local/codespace-5-7/fc-logs.tgz viser «Updating d74408d..289c5e2».

1. Skriv sesjonsloggen nå, med sesjonslogg-skillen, før push. AGENTS.md: «On a story branch, that commit goes into the PR». Den committes alene, som skillen sier.
2. PR #112: lenken «AI session» er relativ (docs/ai-sessions/…). I en PR-beskrivelse løses den mot PR-ens URL og blir brutt. Bytt til https://github.com/IBE160-2026/G97-meinich/blob/story/5.7-fresh-clone/docs/ai-sessions/2026-12-08-story-5-7-fresh-clone.md med gh pr edit 112 --body-file. Ingen annen endring i teksten.
3. Ikke push. Si fra når loggen er committet, så pusher review-sesjonen alle tre commitene samlet etter Meinichs ja.

Ingen modellkall, ingen rader endret.
```
*Changed:* the session log (`9984d07`); the PR's link made absolute.

**12:58**: PR #112 merged; close the story on `main`.
```
Fra meg: PR #112 er merget. Kilde: gh pr view 112 viser MERGED 2026-12-11T12:54:26Z, merge-commit 197df5a. Issue #110 er CLOSED (gh issue view 110). Review-sesjonens review er lagt ut som «Comment»: https://github.com/IBE160-2026/G97-meinich/pull/112#pullrequestreview-6298599054, med én nit på test/no-egress.mjs:4 (dns.resolve* stoppes ikke, så kommentaren lover for mye).

Avslutt Story 5.7 på main, slik du gjorde i 8ad5ea5 for 5.6:
1. Spec-frontmatter status: done. sprint-status.yaml 5-7-runs-from-a-fresh-clone: done.
2. Sesjonsfila docs/ai-sessions/2026-12-08-story-5-7-fresh-clone.md får en merge-seksjon: PR #112, merge-commit 197df5a, CI-run 48779785987 grønn, review-sesjonens review (lenken over) med niten. Si om Meinich har lagt inn sin egen GitHub-review.
3. Niten: legg den i deferred-work.md med eier (Epic 6 / #111 eller en ny issue), eller rett kommentaren nå i samme commit. Velg det første om du er i tvil.
4. Viktig: lokal main har review-sesjonens Logg:-commits, som aldri skal pushes. Commit derfor på origin/main, ikke på lokal main: git fetch; git switch --detach origin/main; gjør endringene; commit. Ikke push. Si fra med commit-hashen, så pusher review-sesjonen med git push origin <sha>:main etter Meinichs ja. Deretter git switch main og git rebase origin/main.

Ingen modellkall, ingen rader endret.
```
*Changed:* the spec and the story at `done`, the session file's merge section, and the review's nit deferred to #111 (`3e94894`, on `197df5a`, pushed by the review session).

### Prompts to the review session

- `gi prompt for 5.7` (2026-12-08 16:50): the review session checked `origin/main` (`30af3f6`, 20 local log commits ahead), issue #71 (closed by PR #85), 5.3's place before 5.7 in `sprint-status.yaml` and the six deferred entries naming 5.7, and drafted the 16:54 prompt.
- The checkpoint 1 report (2026-12-08 17:02): the review session checked issue #110, the branch, `pnpm audit` (cross-spawn 7.0.6 with 1 critical and 2 high, minimatch with 2 moderate, both only through typescript-eslint), the loader's refusal of a failed row from another dataset and the three places that said «five commands». It asked Meinich three questions, and he answered «Kutt 5.3 (Recommended)», «Ingen tekst på full (Recommended)» and «En annen PC» (17:04). It answered question 7 differently from the BMAD session: `restore:documents` moved out of 5.7, since a real-path test would be a fourth row-committing test. It drafted the 17:13 prompt.
- The updated spec (2026-12-08 17:34): the review session checked the decisions against the answers, that the figure test was untouched and that `about.age.dataset.full` existed, and found five things to put into the spec before it froze: four guards with no I/O row, a db-down limit that could not fail before 30 s, where `seed:full` gets the committed classifications, how low the no-egress guard patches, and the README's sentence on what `seed:full` builds. It drafted the 17:52 prompt.
- The implementation report (2026-12-08 20:38): the review session ran the verification in a Terminal panel tab and read the diff. `backoff: () => 0.1` is right and the report's «every tenth second» wrong, and the README's CI times should give the range 104–176 s.
- `hva nå?` (2026-12-09 18:00), `si fra når test:db er ferdig` (18:02), `ja, kjør test:db på nytt` (18:04), `si fra når test:db er ferdig` (18:05), `si fra når restore:documents er ferdig` (18:41), `nå` (20:16): `test:db` had two timeouts in `seed.test.ts` whose clocks ran through the machine's night's sleep (one of them 68 515 668 ms). The rerun was green, and so were `test:ingest`, the build, the three e2e projects and step 7. The review session's wait loop for `restore:documents` followed an older pnpm process instead of the restore, so it missed the end until Meinich asked. It drafted the 20:22 prompt.
- `nå?` (2026-12-09 21:22) and `ja, start omkjøringen` (21:23): the review session read review pass 1 (`d934dd0`, `7395e06`), reran the verification on `7395e06`, all green, and found three things of its own: the README's `&&` lines fail in Windows PowerShell 5.1, the checklist's `Get-Date -AsUTC` needs PowerShell 7, and the branch was not on origin.
- `gi prompt til BMAD med de tre funnene` (2026-12-10 17:54): the review session drafted the 17:54 prompt.
- The pass 2 report (2026-12-10 18:03): the review session asked Meinich two questions, and he answered «Push nå, uten PR (Recommended)» and «Rett i denne PR-en (Recommended)» (18:04). It drafted the 18:04 prompt.
- The row 21 report (2026-12-10 18:06): the review session checked `df89f63`, `f851af6` and the push.
- `har ikke en annen pc å gjøre det på` (2026-12-10 18:11): the review session listed the repository's Codespace machine types with `gh api`. Meinich answered «GitHub Codespace (Recommended)» (18:14), and the review session drafted the 18:16 prompt.
- The Codespace report (2026-12-10 18:20): the review session checked `c2dafc7` and `1adb02d`, recommended putting the Node and uv install commands into the README before the run, and drafted a prompt for it. Meinich pasted that prompt back into the review session (18:21), which made the change itself: Node's installer from nodejs.org/dist/v24.21.0 and uv's version-pinned install scripts, each URL checked to answer 200, lint and unit tests, `dcacbf2` and `d74408d`, pushed. The finding is credited to the BMAD session in triage row 37.
- `kjør sjekklisten i codespacen for meg` (2026-12-10 18:28) and `har logget inn` (18:30): `gh` lacked the `codespace` scope, which Meinich granted with `gh auth refresh`. The review session created the Codespace (standardLinux32gb, 4 cores, 16 GB) on the story branch, ran the checklist's sections 0 and 1, and checked demo A, B and C and the 320 px width through a forwarded port.
- `si fra når verifiseringen er ferdig` (2026-12-10 18:50): section 2, the full verification, was green in 20 minutes, and `pnpm audit` showed 2 moderate, none in `next`.
- `si fra når seed:full er ferdig` (2026-12-10 19:06), `langt igjrn?` (19:28), `la den gå, si fra når den er ferdig` (19:36), `langt igjen?` (20:08): progress estimates. `seed:full` stopped at 21:47 after a 9 622 s plain ingest, on the withdrawal check (`run.step1` id 33, 185 of 17 883 companies absent, 1.03 %). The review session read `read_at` of the rows the run had not refreshed in the Codespace's database, found ordinary attrition in a seed six weeks old rather than a truncated bulk file, and asked Meinich two questions. He answered «seed:full tåler bare denne (Recommended)» and «Behold den (Recommended)» (21:50). It drafted the 07:08 prompt.
- `hva skjer nå` (2026-12-11 07:08): no commit yet, and the Codespace had stopped on its own after 30 idle minutes.
- The report of the fix and the crash (2026-12-11 08:23) and `si fra når steg 7 er ferdig` (08:26): the review session checked the three commits, ran `synthetic` (44 passed in 1.4 min, 3.9 GB free and no Next server left) and step 7 in the Terminal panel tab, `explain --plan --all` as `run.step2` id 1204.
- `ja, push og kjør seed:full i codespacen` (2026-12-11 08:30): the review session pushed `289c5e2`, pulled it in the Codespace and started `seed:full` again at 08:31.
- `okei og etter denne er kjørt så er vi ferdig med 5.7?` (2026-12-11 08:37), `okei og for sensor vil det også ta to timer å sette dette opp hos seg?` (08:38), `ja greit å få tatt med det - rammen var at det skulle kjøres på 15-20 min ?` (08:40), `flott` (08:40): the review session listed what was left, measured the README's main path at about 6–7 minutes in the Codespace plus installing Docker, quoted AGENTS.md's 15–20 minutes, and proposed marking `seed:full` and the full verification optional, with their measured times.
- `si fra når seed:full er ferdig` (2026-12-11 09:11) and `langt igjen?` (09:50): `seed:full` ended at 11:14 with exit 0 in 9 787 s, the tolerated failure said on stderr and in the last line. The review session rebuilt, started the server and read three pages: 812664522's 2025 document failed reconciliation, so the page gives that reason instead of figures, the explanation card's notice on 922425620, and «Ikke i demodataene» on a company with no documents. It drafted the 11:48 prompt.
- The `a15cde7` report (2026-12-11 11:51): the review session checked the figures against the log and drafted the 11:51 prompt, which dated its own run wrongly.
- The `474cf9c` report (2026-12-11 11:53): the BMAD session had found the wrong date. The review session read `run.step2` id 1204 (started 08:25:58) and drafted the 11:54 prompt.
- The BMAD session's check of id 1204 (2026-12-11 12:03) and `ja, push, åpne PR og slett codespacen` (12:03): the review session pushed `474cf9c`, copied the Codespace's logs to the gitignored `.local/codespace-5-7/fc-logs.tgz`, deleted the Codespace, and drafted the 12:04 prompt.
- The PR report (2026-12-11 12:06): the review session checked from the log archive that sections 0–2 ran on `d74408d`, found the PR's relative link to the session file, and drafted the 12:07 prompt.
- The session log report (2026-12-11 12:08) and `ja, push` (12:09): the review session pushed `9984d07` and, while CI ran, read the whole diff.
- `post review` (2026-12-11 12:27): the review session posted its review with one nit: `test/no-egress.mjs`'s comment says it refuses every name lookup, but `dns.resolve*` is not patched.
- `merget` (2026-12-11 12:54): the review session rebased its local log commits onto `origin/main` and drafted the 12:58 prompt.
- The `3e94894` report (2026-12-11 13:00): the review session checked the commit and confirmed the BMAD session's finding that PR #112 holds only the review session's review, posted from Meinich's account.
- `ja, push og skriv ai-prompts` (2026-12-11 13:01): the review session pushed `3e94894` to `main` and wrote this section.

### Result

v1 runs from a fresh clone. In a GitHub Codespace, the README's main path took about 6–7 minutes from the clone to a running app. The full verification was green there, and the README now gives install commands for Node and uv, one command per line, which Windows PowerShell 5.1 can run. A no-egress guard refuses and logs any connection off the loopback interface from both e2e servers, the browser and CI's first seed load. A second `pnpm seed` must leave the same count and md5 per table. `pnpm seed:full` builds and loads the local `full` dataset from the existing steps and loader, with no explanation text and a notice on the card instead. It tolerates exactly one step-1 failure, the withdrawal check that a seed six weeks old always trips, and says so. It took 2 h 43 min in the Codespace, and the README marks it and the full verification as optional. Story 5.3 was cut. The `copyIn` and db-down entries in deferred work were closed, and the `restore:documents` entry moved to #111. PR #112 was merged on 2026-12-11 as `197df5a` and closed #110.

### Checks before merging

- CI green on `9984d07` (run 48779785987, 17 min). CI runs only on pull requests and on `main`, so this was the branch's first CI run.
- The BMAD session's verification on `289c5e2` (2026-12-11): unit tests 2 934, `test:db` 299, `test:ingest` 392, chromium 234, db-down 12. The review session ran `synthetic` (44) and step 7 on the same commit after the BMAD session's run crashed on memory.
- The Codespace on `d74408d` and `289c5e2`: sections 0–2 green (unit tests 2 915, `test:db` 297, chromium 234, db-down 12, synthetic 44), `pnpm audit` with 2 moderate and none in `next`, and `seed:full` exit 0 in 9 787 s. The logs are kept locally in `.local/codespace-5-7/fc-logs.tgz`.
- The review session's review, with one nit deferred to #111: https://github.com/IBE160-2026/G97-meinich/pull/112#pullrequestreview-6298599054. Meinich did not add a GitHub review of his own.

## Epic 5 retrospective (commits on `main`)

Every `Fra meg:` prompt below was drafted by the review session and pasted by the human, who made the decisions in them through questions the review session asked him. The BMAD session started a new transcript with `/clear` before the first prompt. The retrospective is documentation and went straight to `main`. The BMAD session committed it on a detached `origin/main`, so the local log commits stayed out, and the review session pushed it.

The retrospective lists twelve errors in the review session's prompts during Epic 5 (its table «Review-session prompt errors»). Its action 7 asks the review session to credit two of them here, which the retrospective found credited to no one:

- **Error 1 (issue #100, 2026-12-01 19:50):** the review session claimed that the BMAD session's starting prompt had been pasted twice. The message the BMAD session had answered was a `/loop` reminder from the Epic 4 retrospective, and the review on PR #101 repeats the wrong claim. The review session found the error itself while it wrote the #100 section of this file from the transcript (the `scheduled_task_fire` entry); the section names the error, but not who found it.
- **Error 11 (Story 5.7, 2026-12-10 18:21):** the review session drafted a prompt for the BMAD session on the README's install commands. Meinich pasted it back into the review session, which made the change itself (`dcacbf2`, `d74408d`) instead of handing it back. The missing commands were the BMAD session's finding (spec-5-7, triage row 37). The review session noticed the paste itself and told Meinich not to send the prompt on, but the change should have gone back to the BMAD session.

### Prompts to the BMAD session

**2026-12-11 13:32**: `/clear`, then the prompt that opened the retrospective.
```
Fra meg:

/bmad-retrospective Epic 5: «Prove it and make it runnable — measurement, demo seed and About page» (epics.md, linje 2536–2931; FR-liste på epics.md:422). Retroen er dokumentasjon og går rett på main, uten branch. Lokal main har 21 Logg:-commits som aldri skal pushes (git rev-list --count origin/main..main). Commit derfor på origin/main (1746364): git fetch; git switch --detach origin/main. Ikke push. Review-sesjonen pusher med git push origin <sha>:main etter Meinichs ja, og etterpå git switch main og git rebase origin/main.

Tallene og påstandene under har review-sesjonen lest fra kildene som står ved hvert punkt. Sjekk dem selv, og si fra hvis noe ikke stemmer.

Grunnlag:
- Storyene og PR-ene (gh pr list --state merged):
  - 5.1: PR #55, 2026-11-13.
  - 5.2: #65, 11-15.
  - 5.4: #87, 11-26.
  - 5.5a: #103, 12-02.
  - 5.5b: #106, 12-04.
  - 5.8: #107, 12-05.
  - 5.6: #109, 12-08.
  - 5.7: #112, 12-11.
  - 5.3 er kuttet (Meinich, 2026-12-08). I sprint-status.yaml står den som backlog med kommentaren «cut».
  - Tre PR-er i samme periode hører ikke til noen Epic 5-story: #85 (issue #71), #90 (Epic 3 retro, handling 8, issue #89) og #101 (issue #100, Epic 4 retro, handling 4). Ta dem med der de besvarer et handlingspunkt.
  - epic-5 står som in-progress og epic-5-retrospective som optional.
- Hver story har en spec under _bmad-output/implementation-artifacts/, en sesjonsfil i docs/ai-sessions/ og en seksjon i docs/ai-prompts.md. Review-sesjonens reviewer ligger på PR-ene, og triagen står i specens Review Triage Log.
- Forrige retro er epic-4-retro-2026-12-01.md, med handlingspunktene 1–11 i tabellen «Action items». sprint-status.yaml:261 peker dit med status open. For hvert punkt: ble det fulgt i Epic 5? Svar med bevis (commit, fil, PR), ikke inntrykk. Punkt 7 (payload etter gzip), 8 (videresendte tall sjekkes mot primærkilden), 10 (triage-commit før merge) og 11 (chromium-oppdeling) står åpne.

Retroen skal dekke:

1. PRD-drift (AGENTS.md):
   - Gå FR for FR gjennom FR-ene på epics.md:422 mot koden på origin/main: FR-3, 10, 11, 13–17, 27, 30, 54, 61, 62, 64, 65, 68, 70, 72 og 73.
   - Sjekk også suksessmålene Epic 5 skulle levere (SM-1, SM-2, SM-4, SM-7, SM-9) mot de committede rapportene i analysis/output/ og PRD §10.
   - Rett avvik i PRD-en med en (change)-linje i .memlog.md. Rett også det tekniske notatet og epics.md, i samme commit som retroen.
2. Utsatt arbeid:
   - Tell de åpne oppføringene i deferred-work.md etter eier, særlig de som peker på Epic 6, #111 eller en story som ikke finnes.
   - Si hvilke som er v1-arbeid og ikke har noen story, og foreslå eier etter AGENTS.md-regelen (story i epics.md eller et åpent spørsmål i PRD-en).
3. Modellkall og kostnad:
   - Review-sesjonen har lest run.step2 (mode explain, started_at >= 2026-12-01, counts->>'plan' = 'false'). Det gir 13 kjøringer, id 766, 768, 770, 875, 877, 880, 886, 887, 891, 892, 896, 897 og 901, med 55 817 211 tokens inn og 2 992 868 ut. Ingen classify-kjøringer siden 2026-11-14.
   - Sjekk dette selv. Regn ut prisen med satsene koden bruker (scripts/explain/plan.ts), og si hvilken story hver kjøring hørte til.
   - Bare totaler.
4. Prosess:
   - Hvor mange vern besto testen med vernet fjernet, per story? Hent det fra Implementation Notes.
   - Hvilke funn kom fra review-sesjonen, hvilke fra BMAD-sesjonen, og hvilke fra en subagent?
   - Hvor tok review-sesjonens prompter feil? Minst disse:
     - 5.6, 21:34: chromium ble bedt kjørt uten pnpm seed først.
     - 5.7, 2026-12-11 11:51: feil dato på synthetic og steg 7, funnet av deg.
     - 5.7: ventesløyfen fulgte feil prosess ved restore:documents.
     - 5.7, 2026-12-10 18:21: prompten om installasjonskommandoene ble limt tilbake i review-sesjonen, som gjorde endringen selv.
     Let også i ai-prompts-seksjonene etter «an error of the review session's». Krediter hvert funn riktig.
   - Hvor slettet eller endret noen rader uten å spørre (Epic 4 retro, handling 5)?
   - Maskinen: hvor ofte stoppet en e2e-kjøring på minne, og hva ble gjort?
5. Review-regelen. AGENTS.md sier at «the human's review is a GitHub review with line comments». Review-sesjonen poster med gh, som er logget inn som Meinich, så hver review på Epic 5-PR-ene står som CMEINICH. PR #112 har bare review-sesjonens review (gh api repos/IBE160-2026/G97-meinich/pulls/112/reviews). Sjekk de andre Epic 5-PR-ene på samme måte: hvilke har en review som Meinich skrev selv, og hvordan ser man forskjellen? Foreslå hvordan regelen skal stå i AGENTS.md (for eksempel en merking i review-teksten, eller at Meinich alltid legger til sin egen), men ikke endre den uten mitt ja.
6. Handlingspunkter:
   - Hvert punkt har eier, en sjekk som viser at det er gjort, og hvilken story eller epic det gjelder (Epic 6, #111).
   - Før dem inn i action_items i sprint-status.yaml slik Epic 4-retroen gjorde: én oppføring som peker på tabellen.
   - Sett epic-4-retro-action-items-table til done med en merknad om hva som står åpent og videreføres.
   - Sett epic-5 og epic-5-retrospective til done.
7. Akseptvurdering: foreslå accepted, accepted-with-open-items eller ikke, med kriteriene lest fra storyenes AC-er i epics.md.

Regler:
- Ingen modellkall. API-nøkkelen ligger bare i .env og skal aldri skrives ut, committes eller logges.
- Ingen rader endres eller slettes. Ikke kjør pnpm seed, restore:*, seed:full eller ingest. Retroen leser bare fra databasen.
- Blinding: ingen tekst, klassifisering eller orgnr for de 845 selskapene i analysis/labelled-set/document-run.json. Bare totaler.
- Hver påstand i retroen navngir fila, spørringen, PR-en eller committen den bygger på (Epic 3 retro, handling 7).
- Ikke rør docs/ai-prompts.md. Den skriver review-sesjonen.
- Stopp før commit, og vis meg retroen, PRD-endringene, forslaget til review-regelen og forslagene til handlingspunkter.
```
*Changed:* the retrospective `epic-5-retro-2026-12-11.md` and corrections to the PRD, its memlog, `epics.md` and the technical note, in the working copy and not committed, with seven proposed actions and three questions for Meinich. The BMAD session added that the last classify run was on 2026-11-11, and corrected one credit: the 11:51 date error in Story 5.7 was corrected by the review session's own 11:54 prompt, after the BMAD session found it.

**13:45**: Meinich's answers to the retrospective's questions.
```
Fra meg: Meinichs svar på retroen for Epic 5 (AskUserQuestion i review-sesjonen, 2026-12-11). Før dem inn som beslutninger i retroen, med dato og «Meinich».

Review-sesjonen har sjekket de to hovedfunnene i kildene, og begge stemmer:
- nb.json:338 («Fasitsettet er merket av én person …») mot FR-70 «Who labels» i prd.md.
- peer-list.tsx: telefonen viser rows.slice(0, PHONE_CARDS), og ekskluderte kort etter det ligger bak «Vis alle».
Rettelsene dine til prompten min (classify 2026-11-11, og at min 11:54-prompt rettet datoen) er riktige.

1. Akseptvurdering: accepted-with-open-items.
2. FR-17 på telefon: koden rettes i Story 5.9. Telefonen skal alltid vise de ekskluderte kortene, slik desktop gjør. PRD-en endres ikke.
3. Review-regelen: merking og egen kommentar. Første linje i hver review review-sesjonen poster er «Utkast: review-sesjonen. Lest og postet av Meinich.», og Meinich legger inn minst én linjekommentar med egne ord, merket «Meinich:». Skriv regelen om i AGENTS.md «Specs, reviews and merging» etter det, og si at de 11 tidligere reviewene ble skrevet av review-sesjonen og postet fra Meinichs konto.
4. Story 5.9 og AGENTS.md skal inn nå, i to commits:
   a. Retro-commiten:
      - epic-5-retro-2026-12-11.md og rettelsene i PRD, .memlog.md, epics.md og teknisk notat;
      - Story 5.9 «Epic 5 follow-ups» i epics.md med AC-er: F1 (About-setningen om hvem som merket; Meinich godkjenner ordlyden i 5.9-specen), FR-17 på telefon, de 15 v1-oppføringene for kode og test (L73 og L608 først), phrases.ts:14 og de to fra #111;
      - rutingen av de andre åpne oppføringene til Q18, Q23 og ett nytt PRD-spørsmål;
      - L125 og L167 lukket;
      - de fire rettelsene i handlingspunkt 6;
      - sprint-status via sprint_status.py: 5-9 i backlog og i delivery_order, epic-5-retrospective done, én action_items-oppføring som peker på retroens tabell, og epic-4-retro-action-items-table done med merknad om hva som videreføres.
      Epic-5 blir stående in-progress til 5.9 er done, siden en story i epicen fortsatt er åpen. Si fra hvis sprint_status.py eller retro-skillen krever noe annet.
   b. AGENTS.md-commiten: Epic 4 handling 6, 7, 8, 10 og 11, med steg 6 slik minnet faktisk ble håndtert (én worker, ett prosjekt om gangen; en kjøring som stopper på minne kjøres av review-sesjonen i Meinichs terminal), og review-regelen fra punkt 3.
5. Handlingspunkt 7 tar jeg: egne feil 1 og 11 krediteres i ai-prompts-seksjonen for retroen.

Commit på origin/main, detached (1746364), i to commits som over. Ikke push. Gi meg hashene, så pusher review-sesjonen med git push origin <sha>:main etter at Meinich har lest. Ingen modellkall, ingen rader endret, ikke rør docs/ai-prompts.md.
```
*Changed:* the retrospective, the planning documents, Story 5.9 in `epics.md`, every open entry in `deferred-work.md` with an owner, four records corrected, and `sprint-status.yaml` (`f621d16`); AGENTS.md with Epic 4's actions 6, 7, 8, 10 and 11 and the review rule (`eb5961f`). 5-9 was added to `sprint-status.yaml` by hand, since `sprint_status.py` cannot add a story.

**13:50**: the session file before the push, and the session log after it.
```
Fra meg: f621d16 og eb5961f er sjekket av review-sesjonen og godtatt (git log, git show --stat, diffen i AGENTS.md). Ikke push.

1. Sesjonsfila for retroen: legg den som en tredje commit oppå eb5961f, fortsatt detached, slik 2026-12-01-epic-4-retrospective.md ble lagt. Den skal ha med Meinichs beslutninger fra 2026-12-11 (AskUserQuestion i review-sesjonen), rettelsene dine til prompten min (classify 11-11, og at datofeilen ble rettet av min 11:54-prompt), og at 5-9 ble lagt inn for hånd fordi sprint_status.py ikke kan legge til en story. Gi meg hashen.
2. Etter at review-sesjonen har pushet: git switch main, git rebase origin/main, og så sesjonsloggen som en lokal Logg:-commit. Den pushes aldri.

Ingen modellkall, ingen rader endret, ikke rør docs/ai-prompts.md.
```
*Changed:* the retrospective's session file (`bbe323b`), pushed by the review session with the two commits before it.

### Prompts to the review session

- `gi prompt for epic 5 retro` (2026-12-11 13:15): the review session read the merged PRs since 2026-11-14 with `gh pr list`, Epic 5's FR list (`epics.md:422`), the open actions in the Epic 4 retrospective's table, and the explain runs since 2026-12-01 in `run.step2` (13 runs, 55 817 211 tokens in and 2 992 868 out). It drafted the 13:32 prompt. It added a question of its own: every review on the Epic 5 PRs stands as Meinich's account, because `gh` is signed in there, so GitHub does not show which reviews Meinich wrote.
- The BMAD session's retrospective (2026-12-11 13:44): the review session checked the two main findings in the source, the About page's labeller sentence (`nb.json:338`) against FR-70's «Who labels», and the phone's peer cards (`peer-list.tsx`, `PHONE_CARDS`) against FR-17. It asked Meinich four questions, and he answered «Accepted-with-open-items (Recommended)», «Rett koden i 5.9 (Recommended)», «Merking + egen kommentar (Recommended)» and «Begge nå, egne commits (Recommended)» (13:44). It drafted the 13:45 prompt. It decided one thing itself, and said so: `epic-5` stays `in-progress` until Story 5.9 is done.
- The report of the two commits (2026-12-11 13:49): the review session checked `f621d16` and `eb5961f` (parents, files, the AGENTS.md diff) and drafted the 13:50 prompt.
- `ja, push når sesjonsfila er inne` (2026-12-11 13:50): the review session waited for the session file's commit on top of `eb5961f`, checked that it held only that file, with no secret and no orgnr, and pushed `bbe323b` to `main`. It then wrote this section in a separate worktree, since the BMAD session's working copy was still detached.

### Result

Epic 5 is accepted with open items (Meinich, 2026-12-11). The PRD, the technical note and `epics.md` are corrected to the code on `main`, and Story 5.9, «Epic 5 follow-ups», takes the open v1 work: the About page's sentence on who labelled the set (FR-70), the excluded peers on the phone (FR-17), and 15 deferred entries. Every open entry in `deferred-work.md` has an owner. AGENTS.md takes in the Epic 4 actions still open, and a new review rule: each review the review session drafts opens by saying so, and Meinich adds at least one comment in his own words. `epic-5` stays `in-progress` until 5.9 is done. Epic 5's model calls were 13 explain runs, $3.5391 at the code's rates by the retrospective's sum.

## Story 5.9: Epic 5 follow-ups (#113, PR #114)

Every `Fra meg:` prompt below was drafted by the review session and pasted by the human, who made the decisions in them. The BMAD session kept the transcript it had used for the Epic 5 retrospective. Its first prompt below closes the retrospective: it rebases local `main` and writes the session log after the review session had pushed the retrospective's commits.

The review session's 5.9 prompt gave the deferred entries by the line numbers `epics.md` lists for them (L15, L58 and so on). The retrospective's commit had moved them by adding owner lines, so the numbers no longer pointed at the entries. The BMAD session found this, and its spec gives both the retrospective's numbers and the current lines. It was a premise the review session took from a relaying document instead of reading `deferred-work.md` itself, the kind of error Epic 4 retro action 8 names.

PR #114's review is the first under the review rule the Epic 5 retrospective added. The review session drafted it as a pending review from Meinich's account (`gh api`), opening with «Utkast: review-sesjonen. Lest og postet av Meinich.», with four line comments. Asked to add Meinich's comment too, it declined to write one in his name and asked for his words. Meinich gave them: «Jeg har sjekket About-setningen med ChatGPT og godkjenner den». The review session added them verbatim, marked «Meinich:», at `src/messages/nb.json:338`, and submitted the review as Comment at Meinich's request (review 6302549542, 16:40:31, 22 seconds before Meinich merged).

### Prompts to the BMAD session

**2026-12-11 13:54**: `main` rebased after the retrospective's push.
```
Fra meg: Review-sesjonen har pushet bbe323b til main, og deretter c60b499 (ai-prompts-seksjonen for retroen, i en egen worktree som er fjernet igjen). origin/main er c60b499 (git log origin/main -1). Gjør nå git fetch, git switch main og git rebase origin/main, og skriv sesjonsloggen som en lokal Logg:-commit. Den pushes aldri. Ingen modellkall, ingen rader endret.
```
*Changed:* local `main` rebased on `c60b499`, and the BMAD session's retrospective log (`21f6068`, local only).

**13:56**: the prompt that started Story 5.9.
```
Fra meg:

Først, hvis du ikke har gjort det fra forrige melding: git fetch, git switch main, git rebase origin/main, og sesjonsloggen for retroen som en lokal Logg:-commit. Review-sesjonen ser at arbeidskopien står detached på bbe323b, og at lokal main ennå ikke er rebaset på origin/main (c60b499). Logg:-commitene pushes aldri.

/bmad-build Story 5.9: «Epic 5 follow-ups» (epics.md, linje 2933–2978; FR-70, FR-72, FR-17, og v1-oppføringene i deferred-work.md som Epic 5-retroen ga til denne storyen). Det finnes ikke noe issue for den ennå. Det eneste åpne issuet er #111 (gh issue list --state open). Opprett ett issue med en tittel som navngir storyen og FR-ene, slik AGENTS.md krever. Lag branchen story/5.9-epic-5-follow-ups fra origin/main (c60b499), ikke fra lokal main, som har 21 Logg:-commits (git rev-list --count origin/main..main). Fjern upstream.

Stopp ved sjekkpunkt 1 før du endrer kode. Tallene og påstandene under har review-sesjonen lest fra kildene ved hvert punkt. Sjekk dem selv, og si fra hvis noe ikke stemmer.

(a) Utsatt arbeid. grep «Story 5.9» i deferred-work.md gir 15 treff: L15, L58, L73, L110, L137, L159, L163, L171, L210, L229, L553, L558, L599, L608 og L612, slik epics.md:2957–2971 lister dem. Ta hver inn i specen med linjenummer, og si for hver om den rettes med en test eller lukkes med en begrunnelse. L73 og L608 først, fordi begge kan stoppe en sensors kjøring.

(b) Det du må legge fram ved sjekkpunktet, hvert med din anbefaling:
   - F1, About-setningen (nb.json:338, about.measure.peers.labeller). Foreslå ordlyden etter FR-70 «Who labels» i prd.md. Ingen sifre (about.measure.*), og hele setningen holdt i test/about/about-page.test.ts. Meinich godkjenner ordlyden før den bygges. Sjekk at resten av «Hva er målt» og MEASUREMENT (src/analysis/measurement.ts) fortsatt stemmer med setningen.
   - FR-17 på telefon (peer-list.tsx, rows.slice(0, PHONE_CARDS)): ekskluderte kort etter kort 8 skal alltid vises i listens rekkefølge, slik isRestRow gjør på desktop, og «Vis alle {n}» viser resten. Si hvordan antallet n regnes når ekskluderte allerede vises, og hvordan restore og MAX_EKSKL oppfører seg. E2e ved 375 px skal feile når endringen fjernes.
   - L73, Tesseract-pinningen: snapshot.debian.org eller hele pakkesettet registrert. Det endrer step-1-imaget, så si hvordan du viser at lesingen er uendret: ocr-image-check mot samme forventede JSON, og OCR-cachenøkkelen (tesseract --version og modellens sha256). Ingen ingest og ingen re-read mot den lokale databasen.
   - L608: CI-seedlastingen kjører allerede med no-egress-vakten og har ikke logget noe avvist (ci.yml, «No egress during the seed load»). Si om det avgjør spørsmålet for pnpm og corepack, eller hvilken kjøring som trengs.
   - L229, den ekte veien i restore:documents: AGENTS.md tillater nøyaktig tre tester som committer rader, og Story 5.7 flyttet oppføringen ut av den grunn (spec-5-7, beslutning 7). Anbefal enten en test innenfor regelen, eller at begrunnelsen registreres og godtas av Meinich. Ikke lag en fjerde committende test.
   - L612: rett kommentaren i test/no-egress.mjs, eller patch dns.resolve* med en probe i test/no-egress.test.ts. Anbefal ett av dem.
   - phrases.ts:14: kommentaren skal navngi Story 5.5b. Sjekk at bare kommentaren endres, og at ingen frase endres. promptHash dekker ingen sjekkmodul, men si om digesten eller lagrede tekster påvirkes.
   - #111 lukkes av denne PR-en.

(c) Det som gjelder fra AGENTS.md etter Epic 5-retroen (eb5961f):
   - Implementation Notes i specen har én linje per I/O-rad, med vernet som ble fjernet og testens feilutskrift.
   - Triagen committes på branchen før merge.
   - PR-en oppgir payload-veksten etter gzip per fane, i bytes, siden storyen endrer src/components og nb.json.
   - Review-sesjonens review begynner med «Utkast: review-sesjonen. Lest og postet av Meinich.».
   - Fakta i prompter leses fra primærkilden.

(d) Regler som gjelder hele veien. Ta dem med i hver subagent-prompt:
   - Ingen modellkall. API-nøkkelen ligger bare i .env og skal aldri skrives ut, committes eller logges.
   - Rader endres bare gjennom pnpm seed, restore:documents, restore:explanations, seed:full og batch-stegenes egne skrivinger. Spør Meinich før noe annet. Kjør pnpm dump:explanations før pnpm seed når tabellen har rader. seed:full og pnpm ingest kjøres aldri på denne maskinen. Ingen dump slettes, og ingen containere stoppes.
   - Bare totaler for selskaper i det merkede settet, aldri tekst eller orgnr.
   - All tekst går i nb.json. Tall går gjennom src/engine/format.ts.
   - E2e med én worker og ett prosjekt om gangen, synthetic sist, på en seedet database, og steg 7 etterpå. Stopper en kjøring på minne, prøves den ikke på nytt, deles ikke opp og hoppes ikke over. Du stopper og sier fra, så kjører review-sesjonen den i Meinichs terminal.
   - Commit i logiske steg, med review-rettinger i en egen commit. Ingen push og ingen PR før Meinich sier ja.
   - Planning documents: endrer storyen noe i PRD-en, det tekniske notatet, epics.md eller EXPERIENCE.md, skjer det i samme PR, med en (change)-linje. PRD-en ventes ikke å endres.

Stopp ved sjekkpunkt 1 med specutkastet, forslaget til About-setningen og spørsmålene, hvert med din anbefaling.
```
*Changed:* issue #113, the branch `story/5.9-epic-5-follow-ups` from `c60b499`, and the spec draft, with a proposed wording for the about page's sentence and eight questions. The BMAD session corrected the prompt on two points: the deferred entries' line numbers had moved, and CI sets `CI=true`, which turns pnpm's update notifier off, so CI's clean no-egress log does not settle L608.

**14:06**: Meinich's answers at checkpoint 1.
```
Fra meg: Svar på sjekkpunkt 1 for 5.9. Meinich har bestemt dette 2026-12-11. Før det inn som beslutninger i specen.

Review-sesjonen sjekket mot kildene: issue #113 (gh issue view), branchen på c60b499 uten upstream, FR-70 «Who labels» (prd.md:440) og «Who labelled the second round» i analysis/labelled-set/README.md. Rettelsene dine til prompten er riktige: L-numrene etter retro-commiten, og at CI=true slår av oppdateringsvarselet i pnpm.

1. F1: ordlyden din godkjennes med to endringer. (a) Navngi modellen, slik FR-70 og README gjør: «… som språkmodellen ChatGPT fylte ut …», og så «… målt mot ChatGPTs vurdering» i stedet for «en annen språkmodells». (b) «Ingen andre har merket settet» blir «Ingen annen person har merket settet». Ellers motsier setningen seg selv. Vis den endelige setningen i specen. Hele setningen holdes i about-page.test.ts.
2. FR-17: som du foreslår. n er totalen, og restore av et kort etter kort 8 åpner lista først.
3. L73: snapshot.debian.org med basisimagene pinnet på digest, og beviset som du foreslår. I tillegg: oppgi byggetiden for step-1-imaget i CI før og etter i PR-en. Blir den vesentlig lengre eller ustabil, er fallback å registrere pakkesettet (dpkg-query -W) og la CI sjekke det. Si fra før du bytter. Ingen ingest og ingen re-read.
4. L608: lukk med begrunnelse, og ta med forsikringen for oppdateringsvarselet i pnpm. Ikke slå av nettverket for corepack, fordi en fersk klon må kunne laste ned pnpm.
5. L229: test innenfor regelen, som du foreslår. Specen sier hva som fortsatt ikke er testet ende til ende.
6. L612: rett kommentaren.
7. L159: lukk når L137 er på plass, som du foreslår. Specen sier at SIGKILL (docker kill, OOM) ikke kan fanges, og at run-posten da blir stående åpen.
8. L599: før pnpm seed kan bare listens form sjekkes: orgnr, år og dubletter, slik read_document_list avviser en feilformet liste. Om et selskap er lagret og dekket, avhenger av databasen etter seed og den vanlige ingesten, så den sjekken blir der den er. --check-list sjekker bare formen, uten database. Er det enklere å gjøre den samme formsjekken uten en ny modus i step 1, så si det og anbefal.

Omfang: specen holdes samlet, og implementeringen gis til underagenter per område. Hver underagent-prompt har med reglene fra startprompten (d), særlig: ingen modellkall, rader endres bare gjennom de navngitte skriptene, bare totaler for det merkede settet, e2e med én worker og ett prosjekt om gangen og synthetic sist, og stopp ved minnefeil. Commit i logiske steg.

Godkjenn og fortsett når beslutningene er ført inn. Ingen push og ingen PR før Meinich sier ja.
```
*Changed:* the decisions in the spec (`b113e54`), then the build in four areas: the step-1 image and the comments (`c1dbded`, `0767e5f`), the about page and the phone list (`d3ed85d`, `c83cf54`, `a226eb8`), the TypeScript and database tests (`636ea24`, `2939f53`, `964547e`, `0f88db5`, `d9138dd`, `2fb7c80`, `60dd6ca`, `a210487`) and the Python entries (`248354c`, `25eae96`, `7fb1304`), the 15 entries closed (`688fc0e`), the full verification, a review by three reviewers with 20 findings, nine fixed in five commits (`cd19155`, `5561b5b`, `58b1392`, `7bb7802`, `12534b3`), the triage (`f22c7d7`) and the session file (`61a097b`).

**16:17**: the two deferred findings, the push and the PR.
```
Fra meg: Review-sesjonen har sjekket rapporten mot databasen.
- run.step1 har ingen rader fra 2026-12-11, så ingen ingest er kjørt.
- register.explanation har f/explained 4541, f/failed 32, t/explained 36 og t/failed 2.
- run.step2 id 1232 (plan): unchanged 4541, failed_unchanged 32, withheld_by_checks {}, sent 0.
- register.document har 2785 rader, og derive id 1233 kom etter restore.
- Arbeidskopien er ren på bcc95ca.

1. De to utsatte funnene, SIGTERM mens run-posten skrives og at seed:full avviser en skitten ingest/ etter pnpm seed: før dem i deferred-work.md med eier Epic 6. Begrunnelse: begge gjør batch-verktøyene mer robuste, og ingen av dem nås fra en fersk klon (Meinich, 2026-12-11). Commit det på branchen sammen med en linje i specens triagelogg.
2. Push branchen og lag PR-en. Den lukker #113 og #111 og skal ha:
   - FR-ene;
   - testene som er kjørt, med antall per steg;
   - payload-veksten per fane etter gzip, i bytes;
   - «Planning documents:» med AGENTS.md og det tekniske notatet, og PRD og epics.md som ikke berørt;
   - lenke til sesjonsfila.
   Mål byggetiden for step-1-imaget i CI før og etter. Før er den siste kjøringen på main, etter er denne PR-ens CI. Legg tallene inn i PR-en når CI er ferdig.
3. Ingen merge. Review-sesjonen skriver review-utkastet, som Meinich leser og poster med sin egen «Meinich:»-kommentar.
```
*Changed:* the two findings owned by Epic 6 (`17ca200`), the branch pushed and PR #114 opened, with the step-1 image's build time in CI before (16 s on `c60b499`) and after.

**16:41**: after the merge.
```
Fra meg: PR #114 er merget som 88bdc36 (gh pr view 114: MERGED 2026-12-11T16:40:53Z). #113 og #111 er lukket (gh issue view). Review-sesjonens review 6302549542 ble sendt inn 16:40:31Z, før merge. Den har merkingen «Utkast: review-sesjonen. Lest og postet av Meinich.» og fem linjekommentarer: fire fra review-sesjonen og én fra Meinich ved nb.json:338, «Meinich: Jeg har sjekket About-setningen med ChatGPT og godkjenner den». Ordene er Meinichs egne. Review-sesjonen la dem inn i den pending reviewen etter at Meinich ba om det.

Lag done-commiten på origin/main (88bdc36), detached. Ikke push.
1. spec-5-9 får status done.
2. I sprint-status.yaml: 5-9 done og epic-5 done, siden 5.9 var den siste storyen. epic-5-retro-action-items-table settes til done med en merknad om at handling 1–3 ble levert i 5.9 (PR #114) og 4–7 i retro-commitene. Bruk sprint_status.py der den kan.
3. Retroens tabell over handlingspunkter: handling 1–3 settes til done med PR #114.
4. Sesjonsfila for 5.9 får en merge-seksjon med PR-en, merge-commiten, review-id-en, hvem som skrev hva i reviewen (se over), og nit-en om «Every mode writes one run record» i AGENTS.md:26. Si om nit-en rettes i denne commiten eller føres i deferred-work.md. Det er en dokumentrettelse, så den kan rettes her.
5. Etterpå: git switch main, git rebase origin/main (etter at review-sesjonen har pushet), og så sesjonsloggen som en lokal Logg:-commit som aldri pushes.

Gi meg hashen. Ingen modellkall, ingen rader endret, ikke rør docs/ai-prompts.md.
```
*Changed:* spec, story, Epic 5 and the retrospective's action table done, the session file's merge section, and AGENTS.md's run-record sentence corrected for `--check-list`, the review's nit (`1d6bac5`, pushed by the review session).

### Prompts to the review session

- `gi prompt for 5.9` (2026-12-11 13:54): the review session read Story 5.9 in `epics.md` (lines 2933–2978), counted the entries naming the story in `deferred-work.md` (15), and listed the open issues (#111 only). It drafted the 13:56 prompt, with the decisions it expected at the checkpoint: L229 within the rule of three row-committing tests, and proof that the reading is unchanged after L73.
- `er dette siste ting å gå gjennom får v1 er ferdig?` (2026-12-11 13:55): the review session read `sprint-status.yaml` on `origin/main` and answered that 5.9 is the last open v1 story, with 5.3 cut and Epic 6 outside v1. It proposed a tidiness check of the repository before hand-in.
- The BMAD session's report that `main` was rebased (2026-12-11 13:55): the review session checked the rebase and the log commit (`git merge-base`, `git show --stat`) and committed its own session log locally.
- `ja etter 5.9 tar vi en ryddesjekk: …` (2026-12-11 13:57): the review session saved the decision in its memory: report the findings first, delete nothing without a yes.
- `si fra når BMAD har sjekkpunkt 1 for 5.9` (2026-12-11 14:00): the review session watched the BMAD transcript. At the checkpoint it checked issue #113, the branch, FR-70 «Who labels» in the PRD and the labelled set's README. It recommended naming ChatGPT in the about page's sentence and «Ingen annen person», so the sentence does not contradict itself. It also found that a full list check before `pnpm seed` would refuse valid lists, since only the list's form can be checked then. It drafted the 14:06 prompt.
- The BMAD session's report that the decisions were in the spec (2026-12-11 14:10): the review session read `b113e54` and found the decisions recorded as given. After each area it read the commits. For L73 it ran `dpkg-query -W` and `tesseract --version` in the old and the new image itself: 167 lines each, byte-identical. For L137 it checked that the image's `ENTRYPOINT` makes Python PID 1, so SIGTERM reaches it. After the full verification it checked `run.step1`, `run.step2` and `register.explanation` against the report: no ingest had run, and the 38 sample rows were back. It drafted the 16:17 prompt.
- `skal jeg legge ved prompt først eller?` (2026-12-11 16:16): the review session answered that the prompt itself is the yes to push and open the PR.
- The BMAD session's report that PR #114 was open (2026-12-11 16:19): the review session bound the PR, read the source diff and drafted the review while CI ran.
- `er pnpm audit noe som bør kjøres?` (2026-12-11 16:31): the review session ran `pnpm audit`. It found 2 moderate advisories in `minimatch`, a lint dependency, and none in `next`, the same state Story 5.7 accepted. It proposed running it again just before hand-in.
- `hvor mange linjer kode har vi i prosjektet nå?` (2026-12-11 16:32): the review session counted the tracked lines per area: about 43 700 of application and pipeline, 52 900 of tests and 42 700 of Markdown.
- `kan du gjøre en sjekk opp mot hva sensor ser etter og objektiv gi meg en karakter på hvert punkt?` (2026-12-11 16:33): the review session graded the seven criteria in AGENTS.md from the repository and GitHub. It said it is not neutral, and that the grading guide itself is not in the repository. It found `docs/todo.md` out of date.
- `gjør den visuelle gjennomgangen nå` (2026-12-11 16:36): the review session ran the production build and went through every tab at 1280 px and 375 px. It found no sideways scroll, and no console or server error. Its findings: «peer-gruppen» beside «sammenlignbare» in the copy, the explanation card at the bottom of Oversikt, a «Hvorfor med» that says nearly the same for every peer, and an EV/EBIT figure that appears only when the field loses focus.
- `post review` (2026-12-11 16:39): the review session created the review as pending and asked Meinich to add his own comment.
- `kan ikke du legge det inn?` (2026-12-11 16:40): the review session declined to write Meinich's comment itself, and offered to add his own words.
- `Jeg har sjekket About-setningen med ChatGPT og godkjenner den` (2026-12-11 16:40): the review session added it verbatim and submitted the review.
- `merget` (2026-12-11 16:41): the review session checked the merge (`88bdc36`), the closed issues and that the review was submitted before the merge. It drafted the 16:41 prompt.
- `si fra når BMAD har done-commiten klar` (2026-12-11 16:41) and `og etter det må vi gjøre oppryddningsjobben?` (16:42): the review session checked `1d6bac5`, including the corrected sentence in AGENTS.md, and pushed it. It listed the tidiness work.
- `skriv ai-prompts og start ryddejobben` (2026-12-11 17:40): the review session wrote this section.

### Result

Story 5.9 is done, and with it Epic 5 and v1 as planned. The about page says how the labelled set was labelled and names ChatGPT, in the wording Meinich approved. The phone shows an excluded peer past card 8 as the desktop does. The 15 entries the retrospective assigned are fixed with a test that fails with the fix removed, or closed with a reason. Among them: the step-1 image reads one Debian snapshot with its bases pinned by digest, and its package set is byte-identical to the image it replaces. CI was green, and #113 and #111 are closed. The two findings the review deferred are owned by Epic 6.

## Before hand-in: tidiness and the final check (commits on `main`)

After Story 5.9 the review session did the tidiness check Meinich had decided on (2026-12-11 13:57) and a final check of the repository. The documentation went straight to `main` in `1e6ef51`. The merged story branches were deleted on GitHub and locally, and old Docker image tags were removed from the development machine. None of that is in a commit.

The review session made three errors here:

- **The «peer-gruppen» finding.** In its visual review it called «peer-gruppen» beside «sammenlignbare» an inconsistency and proposed a PR to change it. Before drafting that PR it read the UX memlog and found that the vocabulary is Meinich's decision: running text says «sammenlignbare selskaper», and «peer-gruppe» is the term (`_bmad-output/planning-artifacts/ux-designs/ux-Peerless-2026-10-04/.memlog.md:48`; «peer-gruppen samlet» is in the PRD's glossary, `prd.md:161`). It withdrew the proposal. The finding was a premise not read from its source.
- **The session-log prompt.** Its first prompt for the BMAD session's log assumed the 5.9 log was not yet written. Meinich saw it was already in the repository; it came with PR #114, in `bcc95ca`. The review session had missed it because local `main` was behind GitHub. For the same reason it had given its own local log the same number, 922, which it changed to 921. The corrected prompt is below. The first one was never pasted.
- **The branch count.** It first said four `story/*` branches were left. There were two, each both local and on GitHub, and it found this when it listed them before deleting.

### Prompts to the BMAD session

**2026-12-11 18:04**: the session log for the done-commit, corrected.
```
Fra meg: Rettelse av forrige prompt. Sesjonsloggen din for 5.9 (.logs/christian-meinich/922-2026-12-11-16-47-13-story-5-9-epic-5-oppfolging.md) ligger allerede på GitHub via PR #114 (bcc95ca). Review-sesjonens lokale logg er omnummerert til 921. Arbeidskopien står på main, rebaset på origin/main (1e6ef51), og er ren. Ikke rebase.

Legg done-commiten (1d6bac5) til som en ny dato-seksjon nederst i din egen 922-fil, med commiten og hva den satte til done, og ikke som en ny fil. Commit den lokalt som en Logg:-commit som bare inneholder den fila. Den pushes aldri.

Ingen modellkall, ingen rader endret, ikke rør docs/ai-prompts.md. Gi meg hashen.
```
*Changed:* a dated section for `1d6bac5` added to the BMAD session's own 5.9 log (`80da665`, local only, never pushed).

### Prompts to the review session

- `hav foreslår du?` (2026-12-11 17:52, sent while the review session's question on the tidiness items was open): the review session recommended all four items and their order. It said the «peer-gruppen» PR was the least important.
- `ja, gjør alle fire` (2026-12-11 17:52): the review session checked that both branches were merged and deleted them. `story/5.9-epic-5-follow-ups` was already gone on GitHub. It removed eight local Docker image tags and kept `peerless-ingest:local`, which `pnpm ingest` uses. It drafted the README's section for the grader and `docs/todo.md` in a separate worktree. It checked every relative link in both files and that no test reads the README's text, and withdrew the «peer-gruppen» PR (above).
- `ja, commit og push` (2026-12-11 17:54): the review session committed and pushed `1e6ef51`, and committed its own session log locally.
- `kjør pnpm audit nå` (2026-12-11 17:56): run on a lockfile identical to `origin/main`'s: 2 moderate advisories in `minimatch`, none in `next`, none high or critical.
- `er den commitet i reposiory?` (2026-12-11 17:56): the review session answered that the result of the 16:31 run is in the Story 5.9 section of this file, and that the audit report itself is never committed.
- `okei da venter vi med push men bburde ikke dette endres i rep av det som er i github?` (2026-12-11 17:58) and `er der det hentes` (17:58): the review session switched the working copy from a detached HEAD to `main` and rebased it on `origin/main`. It answered that a grader clones `main` from GitHub, and that the local log commits are never pushed.
- `gi prompt til BMAD om sesjonsloggen` (2026-12-11 18:03): the review session drafted a prompt on a wrong premise (above).
- `vel jo ser det har kommet i repo - hva gjelder denne prompten` (2026-12-11 18:03): the review session found the 5.9 log on GitHub, renumbered its own local log, and drafted the corrected 18:04 prompt.
- The BMAD session's report of `80da665` (2026-12-11 18:20): the review session checked that the commit holds only the BMAD session's log file and stays local.
- `gi en sluttsjekk av repoet før innlevering` (2026-12-11 18:20): the review session checked `origin/main`:
  - CI green on `1e6ef51`;
  - no open PR or issue, and `main` the only branch;
  - all 53 specs `done`, with nothing open in `sprint-status.yaml` but the cut 5.3 and Epic 6;
  - only `.env.example` tracked, and no key or address in the tree.

  What remained: an audit on the day of hand-in, and this section.
- `skriv den nå og push` (2026-12-11 18:21): the review session wrote this section.

### Result

The repository on GitHub holds `main` only, with CI green on its last commit. The README opens with what a grader runs, what to open in the three demo companies, why peer selection in v1 is industry and size band only, and where the process evidence is. `docs/todo.md` is ticked with where each item was done. `pnpm audit` on 2026-12-11 found nothing in `next` and nothing high or critical. It should be run again on the day of hand-in.

## Before hand-in: the About sentence, the report and the last check (#115, PR #116)

Between the section above and the hand-in, the session logs on `main` were pushed, the About page stopped naming ChatGPT (PR #116), and screenshots were added for the grader. The review session also helped with the reflection report. The report is delivered on WISEflow and is not in this repository.

**What the review session did in the report:** it checked the facts against the repository, corrected them, made eight cuts, and wrote section 7.4 out from Meinich's own notes, which are below word for word.

**The review session's errors here:**

- **The brief.** It said no peer carries a reason of its own in v1, and Meinich approved the edit (`779d5f3`) on that account. It is wrong: the Peers tab has the column «Hvorfor med» (PRD FR-16), and v1 leaves out only the match basis and the flag. The review session found it when preparing this section, because its own visual review had named that column. The brief has its earlier text back, and its memlog records the correction.
- **An amount without a link.** It called the unlinked working-capital total in the AI explanation an inconsistency and promised an entry in `deferred-work.md`. It is a decision in `spec-4-4-the-explanation-card.md` (line 51), so no entry was made.
- **Two misreadings in the report check.** It counted 100 entries in `docs/ai-log.md`, where one heading is the template, so the report's 99 was right. It also said a placeholder was gone that was still there.

### Prompts to the BMAD session

**2026-12-11 19:11**: the About page stops naming ChatGPT.
```
Fra meg: En liten oppfølging etter Story 5.9, før innleveringen på mandag. Meinich vil at About-siden ikke skal navngi ChatGPT, men at den fortsatt skal si at en språkmodell fylte ut inntektsmodellene. Det er en kodeendring (src/messages/nb.json), så den går gjennom issue → branch → PR etter AGENTS.md.

Fakta, med hvor review-sesjonen leste dem på origin/main (e8b372c). Sjekk hvert av dem selv før du gjør noe:
- Setningen er about.measure.peers.labeller i src/messages/nb.json:338. Den er decision 1 i spec-5-9-epic-5-follow-ups.md (rundt linje 74–77, Meinich, 2026-12-11, checkpoint 1).
- test/about/about-page.test.ts:116 holder hele setningen tegn for tegn.
- test/explanation/phrase-test.test.ts:595–600 holder fem forventede treff fra setningen: «viktigste», «, så», «beskrivelse» og «vurdering» to ganger.
- PRD-en (prd.md:440, :1238), epics.md, teknisk notat, analysis/labelled-set/README.md og målerapporten navngir ChatGPT. De står uendret, fordi de er dokumentasjonen av målingen. Bare teksten brukeren ser, endres.
- Siden 1d6bac5 er bare dokumentasjon pushet til main: ai-prompts, README-delen for sensor, docs/todo.md, briefen (779d5f3), docs/screenshots/ (e8b372c) og loggene. Ingen kode er endret.

Ny setning, ordrett (Meinich, 2026-12-11):
«Et utvalg av parene er merket av én person, bare ut fra selskapenes beskrivelse og nettside. For resten av parene følger merkingen av hvert selskaps viktigste inntektsmodell, som en språkmodell fylte ut og den samme personen gikk gjennom og godtok. For disse parene er klassifiseringen altså målt mot en annen språkmodells vurdering. Ingen annen person har merket settet, så merkingen er ikke kontrollert mot en annen persons vurdering.»

Det som skal gjøres:
1. Kjør git pull --ff-only på main først. Opprett så et GitHub-issue som sier at det er en oppfølging av Story 5.9, decision 1, og at det gjelder FR-70. Lag en branch etter prosjektets mønster.
2. Endre nb.json:338 og about-page.test.ts:116 til den nye setningen. Kjør phrase-test-testen. Endrer treffene seg, skal du ikke justere listen for å få den grønn. Stopp og vis meg treffene.
3. Legg en oppføring under «## Spec Change Log» i spec-5-9 med dato, hvem som bestemte og hvorfor: modellen navngis ikke i teksten brukeren ser, men opplysningen om at en språkmodell merket står. Decision 1 rettes ikke i selve teksten. Det er change-loggen som sier at den er endret.
4. Commit i logiske steg: kopien og testen, deretter spec-loggen, deretter sesjonsfila.
5. Kjør steg 1–2 i «Full verification» (pins, env, lint, typecheck, pnpm test --maxWorkers=2), så pnpm build og e2e for about-siden med én worker (--project=chromium e2e/about.spec.ts er nok, siden bare én tekst endres). Ikke seed, og ingen rader endres.
6. PR-en lenker issuet, lister FR-70, sier hvordan det ble testet, oppgir payload-vekst per fane etter gzip mot main i bytes (AGENTS.md, også når den er uendret) og har linjen «Planning documents: none affected». Den lenker sesjonsfila.
7. Gi meg PR-nummeret og commit-hashene før review. Ikke merge.

Regler:
- Ingen modellkall.
- Ingen rader endres eller slettes, utenom de faste kommandoene, og heller ikke de uten å spørre.
- Ikke rør docs/ai-prompts.md.
- Ikke push main. Sesjonsloggen går med på branchen.
```
*Changed:* PR #116 (`1e11c3a`, `0187840`, `e2c20cf`, `f3dbc4b`, `4aa2eba`), merged as `b8c4b3b`.

**2026-12-13 15:59**: the session file after the merge.
```
Fra meg: PR #116 er merget av Meinich 2026-12-11 20:05 UTC som b8c4b3b, og issue #115 er lukket (gh pr view 116, gh issue view 115). Branchen er slettet på GitHub. Spec 5.9 står allerede som done, så ingen status endres.

1. Kjør git switch main && git pull --ff-only og slett den lokale branchen story/5.9-about-no-chatgpt (git branch -d).
2. Legg en seksjon «## Review and merge» i docs/ai-sessions/2026-12-11-story-5-9-about-no-chatgpt.md. Den skal ha med:
   - review 6305599182 (gh api repos/IBE160-2026/G97-meinich/pulls/116/reviews), postet som Comment fra Meinichs konto, med første linje «Utkast: review-sesjonen. Lest og postet av Meinich.»;
   - review-sesjonens tre linjekommentarer, ved nb.json:338, spec-5-9:138 og about-page.test.ts:116;
   - Meinichs egen kommentar ved spec-5-9:138, ordrett «Meinich: begrunnelsen kan stå»;
   - at begrunnelsen i Spec Change Log («Why: …») ble skrevet av BMAD-økten og godtatt av Meinich. Review-sesjonen pekte på at Meinich ikke hadde oppgitt noen grunn selv;
   - ingen review-funn ble rettet, og ingen ble avvist;
   - merge-hashen.
3. Commit bare den fila på main, med en melding som sier hva og hvorfor. Ikke push, det gjør review-sesjonen. Gi meg hashen.

Regler:
- Ingen modellkall.
- Ingen rader endres.
- Ikke rør docs/ai-prompts.md.
- Sesjonsloggen din oppdateres ikke nå. Den tas med i neste logg.
```
*Changed:* `1f89f1e`.

### Prompts to the review session

- `hvorfor er review og logg ikke sammen her?` (2026-12-11 18:23, with a screenshot of the commit graph): the review session explained that logs on a story branch go into its PR, while logs committed on `main` had stayed local, and advised pushing them.
- `ja, push loggene` (2026-12-11 18:24): the review session checked that the 25 local commits touched only `.logs/`, and pushed them (`1c33bc8..9c074f6`). Until then the logs committed on `main` had been kept local.
- `si fra når CI er grønn` (2026-12-11 18:24): the review session followed the run on `9c074f6`, which was green.
- `ja fordi det skal være med på innlebering?` (2026-12-11 18:24): the review session answered yes: what is on `main` at hand-in is what the grader sees.
- `okei, si fra når den er grønn` (2026-12-11 18:25): the same run.
- `er det noe mer som må gjøres før innlevering?` (2026-12-11 18:37): the review session listed the audit on the day, this section, an optional tag and three design findings it advised leaving.
- `må levere senest mandag og og fredag i dag. Videre hvis du ser på det så skal det også leveres en review som teller 30%.` (2026-12-11 18:40, with the reflection report attached and another Claude chat's assessment of it pasted in): the review session checked the report's claims against the repository. Four were wrong, among them «900 selskapspar jeg vurderte for hånd», and several counts were out of date.
- `ja, rett punkt 1–4 og tallene` (2026-12-11 18:42): the review session edited the report file, which is not in this repository.
- `rett den doble setningen på linje 20 også` (2026-12-11 18:43): done in the report.
- `okei, kan du starte localhost slik at jeg får den opp i nettleser?` (2026-12-11 18:44): the review session served the existing build on port 3007.
- `flott! Lurer videre på om proposal (heter ikke det men er det) er oppdatert for eksmepel i repoet med tanke på v1?` (2026-12-11 18:46): the review session compared the brief with v1 and named one difference, wrongly (above).
- `ja, rett briefen og push` (2026-12-11 18:47): `779d5f3`, reverted in substance on 2026-12-13 (above).
- `Kan vi fjerne chat gpt herfra? Et utvalg av parene er merket av én person, bare ut fra selskapenes beskrivelse og nettside. For resten av parene følger merkingen av hvert selskaps viktigste inntektsmodell, som språkmodellen ChatGPT fylte ut og den samme personen gikk gjennom og godtok. For disse parene er klassifiseringen altså målt mot ChatGPTs vurdering. Ingen annen person har merket settet, så merkingen er ikke kontrollert mot en annen persons vurdering.` (2026-12-11 18:49): the review session said the sentence is Story 5.9's decision 1, advised keeping the fact that a language model labelled the pairs, and proposed the wording without the name.
- `ja, gi prompt til BMAD` (2026-12-11 18:50): the review session drafted the 19:11 prompt to the BMAD session.
- `tar det lang tid?` (2026-12-11 18:52): an estimate, and a note that the local server had to stop before the build.
- `ja, stopp serveren` (2026-12-11 18:54): the server was stopped.
- `lurer på en ting - er det noe vi nå på kort tid kan implementere fra v2 for å øke appen enda mer - slik at den ser og blir bedre ut før innleveringen?` (2026-12-11 18:54): the review session advised against starting stage 2 before hand-in.
- `jaa bare føler appen ble litt halvveis` (2026-12-11 18:55): the review session answered that v1 is the core flow the brief promised, and offered to check one design finding.
- `ja, sjekk 3.6-specen` (2026-12-11 18:57): applying the multiple on Enter or blur is a decision (`spec-3-6`, decision 6; EXPERIENCE.md), so nothing was changed.
- `okei, hjelp meg med skjermbilder til rapporten` (2026-12-11 18:57): eleven screenshots of the running app.
- `si fra når BMAD har PR-en klar` (2026-12-11 19:01): a watch on the BMAD session.
- `hjelp meg med 7.4 i rapporten` (2026-12-11 19:01): the review session gave questions to answer, not text, since the template asks the student to write this part alone.
- `lært: hvordan man sturkturer et prosjekt med agenter, prd, struktur, gjennomganger, promptstruktur. Videre skulle jeg ønske at appen ble mer gjennomgående - se v2 og v3 for faktisk ønske - og fikk gjort få justeringer underveis fordi målet var å fullføre v1. Skulle vært bedre på å planlegge for tiden da jeg klarte v1 - men appen for vurdering er klar men ikke så god som ønsket. Videre så var det skuffende at KI klassifiseringen som skulle være en god del av arbeidet ikke nådde målet og ikke ble med for v1 - da jeg ikke fikk tid til å lage denne bedre og fulgte derfor prd - lærte at ikke bare AI kan ta feil men jeg også - fagbakgrunnen min hjalp meg med ideer og kontroller av utregninger etc - tar med meg masse inn i jobben og veldig interesseant å kunne for senere prosjekter` (2026-12-11 19:05): the review session ordered the notes.
- `kan du sy det sammen til en tekst? ikke gjenta` (2026-12-11 19:05): the review session wrote the notes out as a text of about 200 words.
- `sett dette inn i 7.4` (2026-12-11 19:07): inserted in the report.
- `ja, foreslå kutt i kapittel 2 og 3` (2026-12-11 19:07): eight cuts were proposed, each of something the report says elsewhere.
- `ja, gjør alle åtte kuttene` (2026-12-11 19:08): the cuts were made.
- `legg inn bildene` (2026-12-11 19:08): the screenshots were added to the report's appendix.
- `Legg bildene i repoet, for eksempel i docs/skjermbilder/, og bytt stiene til GitHub-lenker. Da vises de for alle som åpner rapporten. Det betyr én push til main, som kan gå sammen med mandagspushen.` (2026-12-11 19:09): `e8b372c`: the screenshots in `docs/screenshots/`, linked from the README.
- `si fra når BMAD har PR-en klar` (2026-12-11 19:10): the BMAD session had not been given its prompt yet, and the review session said so.
- `gi meg prompten` (2026-12-11 19:11): the same prompt again, with the new commit on `main`.
- `okei ellers, er vi klare?` (2026-12-11 19:11): a list of what was left.
- `si fra når BMAD har PR-en klar` (2026-12-11 19:12): the review session checked PR #116 against the agreed wording when it was opened. It also found that the BMAD session had written a reason for the change that Meinich had not given.
- `begrunnelsen kan stå` (2026-12-11 19:38): the reason stands. The review session drafted the review.
- `gjør det du` (2026-12-11 20:02): asked to write Meinich's line comment too, the review session used the words of 19:38 unchanged, marked «Meinich:», and submitted review 6305599182 from Meinich's account.
- `hvor er pr-en` (2026-12-11 20:05): the link.
- `merget` (2026-12-11 20:05): the merge `b8c4b3b` was checked, and the 2026-12-13 prompt to the BMAD session was drafted.
- `si fra når BMAD har done-commiten klar` (2026-12-11 20:18): a watch on the BMAD session.
- `ja, push når den er klar` (2026-12-13 15:58): the commit was not there yet. When it came, the review session checked it and pushed `1f89f1e`.
- The BMAD session's report of `1f89f1e` (2026-12-13 16:02): the review session checked the commit and pushed it.
- `si fra når CI er grønn` (2026-12-13 16:03): green on `1f89f1e`.
- `ta den siste pushen nå` (2026-12-13 16:39): the audit, the correction of the brief and this section.

### Result

`pnpm audit` on 2026-12-13, on the lockfile of `1f89f1e`: 2 moderate advisories in `minimatch` (GHSA-g3hv-75wg-m249 and GHSA-c859-jr93-m5j4), which comes in through the lint tooling. None is in `next`, and none is high or critical.

---

## Going forward

After each merged story, and after planning or documentation work committed straight to `main`, the prompts from both sessions are added here in the same form: verbatim, with what changed and the commit or PR it landed in.
