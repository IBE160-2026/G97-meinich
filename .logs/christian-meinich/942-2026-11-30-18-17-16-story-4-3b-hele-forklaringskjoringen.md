# Story 4.3b: hele forklaringskjøringen

## 2026-11-30 kl. 18:17 — Christian Meinich

### Oppgave
Bygge Story 4.3b (issue #95):
- en skriveregel for `register.explanation` som ikke kan brytes;
- gjenoppretting av tapte og utløpte batcher;
- ingen ny sending av rader som har feilet, uten `--retry-failed`;
- avviste tekster som kan leses uten orgnr.

Deretter to bekreftelseskjøringer og den fulle kjøringen over alle 62.100-AS, hver etter ditt ja til taket.

### Plan
- Sjekkpunkt 1 før noen kode. Specen ble godkjent: `_bmad-output/implementation-artifacts/spec-4-3b-the-full-explanation-run.md`.
- Rekkefølgen fra beslutning 7: maskineri og tester, code review med rettelser i egne commits, bekreftelseskjøringer, den fulle kjøringen, full verifisering og stopp før push.
- Sesjonsfila: `docs/ai-sessions/2026-11-29-story-4-3b-full-explanation-run.md`.

### Resultat
- PR #97 (https://github.com/IBE160-2026/G97-meinich/pull/97), branchen `story/4.3b-full-explanation-run`, fra `a128be7`.
- Kjøringer, hver etter `--plan` og ditt ja:

  | Kjøring | run.step2 | Resultat | Kostnad |
  |---|---|---|---|
  | De samme 20 | 460 | 19 forklart | $0,0054 |
  | Kapitalutvalget | 462 | 19 forklart + 1 uendret | $0,0094 |
  | Hele kjøringen | 464 | 4 257 forklart, 316 feilet | $1,6383 (taket var $17,2029) |

- Begge tersklene er nådd. Dekningen i kjøring 464 går opp mot 10 371 subjects.
- «1 dager» er rettet før den fulle kjøringen (`209a497`).
- Code review i tre lag: R1–R12 er rettet, R14–R21 avvist og R13 utsatt til 5.5.
- AD-7 «Coverage» og FR-52 er oppdatert etter at de 316 får stå som failed (`40651f5`).
- Full verifisering er grønn:
  - 2 721 enhetstester;
  - `test:db` 249 og `test:ingest` 392;
  - e2e: chromium 209, db-down 7, synthetic 31.
- Forklaringsradene ble dumpet til `.local/explanation-run-4.3b/` før seed, med antall og md5. Mappa skal aldri slettes. Etter `restore:documents` ble radene lagt inn igjen, og antall og md5 stemte. `--plan --all` (id 486) sendte deretter ingenting.

### Åpne punkter
- Din GitHub-review med linjekommentarer, grønn CI og merge av PR #97.
- Til Story 4.4: merknaden `{{mangler.dokument}}` kan settes inn av kortet (239 av de 316 feilet bare på den). Se `deferred-work.md`.
- Til Story 5.5: R13 (en rad forklart under en eldre digest), «bedre enn 100 %», R5/R6 og lesingen av 30 tekster. Se `deferred-work.md`.
