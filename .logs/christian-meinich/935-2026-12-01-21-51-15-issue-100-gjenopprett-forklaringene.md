# Issue #100: gjenopprett forklaringsradene etter pnpm seed

## 2026-12-01 kl. 21:51 — Christian Meinich

### Oppgave
Bygge en committet måte å beholde de 4 612 betalte radene i `register.explanation` (kjøring 464) gjennom `pnpm seed`: en dump som aldri kan ta plassen til en god dump, og en restore som bare setter inn. Dette erstatter scratch-skriptene fra 4.3b og 4.4 (Epic 4-retro X2, tiltak 4).

### Plan
- Sjekkpunkt før kode (a–f). Meinich avgjorde beslutning 1–10 (format, kataloger, vern, rolle, scope, plan-steg, dokumentasjon, 5.5b, UTC og READER-lista).
- Reservekopi med det gamle skriptet før start: `.local/explanation-reserve-100/`.
- Spec: `_bmad-output/implementation-artifacts/spec-gh-100-restore-explanations.md`.
- Implementasjonsagent, tre review-lag og rettelser P1–P8. Deretter full verifisering i AGENTS.md-rekkefølge med de faktiske radene.

### Resultat
- `pnpm dump:explanations` (`scripts/dump-explanations.ts`) og `pnpm restore:explanations` (`scripts/restore-explanations.ts`), med felles format i `scripts/explanation-dump-format.ts`.
- Tester: `test/dump-explanations.test.ts`, `test/restore-explanations.test.ts` og `test/db/restore-explanations.test.ts`.
- AGENTS.md («Full verification» steg 3 og 7, «Things not to do») og README er oppdatert.
- Commits `f1e92a0`..`4ad5357` på `story/100-restore-explanations`. PR #101: https://github.com/IBE160-2026/G97-meinich/pull/101
- Full verifisering:
  - enhetstester 2 785, databasetester 264 og ingest-tester 392;
  - build og `check:routes`;
  - e2e: `chromium` 211, `db-down` 7 og `synthetic` 44. Første e2e-forsøk ble stoppet på grunn av lite minne og kjørt på nytt etter Meinichs klarsignal.
- Dumpen skrev `.local/explanation-dumps/20261201T202112Z/` med 4 612 rader og total md5 `6e19c00fffebe8ec33351cfef22e34ae`.
- Etter seed ×2, `restore:documents` (2 785 dokumenter) og `restore:explanations` var antall og md5 per (sample, status) like som før: 4 257 / 316 / 38 / 1.
- `explain --plan --all` (run.step2 id 570) ga `unchanged` 4 257 og `failed_unchanged` 316.
- Ingen modellkall. Ingen rader ble endret utenom seed, restore og kjøringsoppføringene.
- Sesjonsfil: `docs/ai-sessions/2026-12-01-issue-100-restore-explanations.md`. AI-logg: «2026-12-01 — Issue #100».

### Åpne punkter
- 5.5b: når seeden har forklaringer, ruller restore tilbake på 23505 for nøkler som allerede er seedet. Ført i `_bmad-output/implementation-artifacts/deferred-work.md`, eier 5.5b.
- V3: mappingen fra 23503 i COPY til `MissingCompanies` er bare testet via en fake. Ført i `deferred-work.md`.
- PR #101 venter på Meinichs review på GitHub og grønn CI før merge.
