# Story 4.4: forklaringskortet

## 2026-11-30 kl. 21:02 — Christian Meinich

### Oppgave
Implementere forklaringskortet på Oversikt (Story 4.4, FR-52, issue #98). Kortet skal vise den lagrede teksten fra 4.3b-kjøringen bare ved standard peer-gruppe, bare når digesten stemmer og bare når figur- og frasetesten består. Hvert tall i teksten skal lenke dit siden viser det. Ingen modellkall.

### Plan
- `bmad-build`: issue og branch, sjekkpunkt 1 med målinger uten modellkall, deretter ventet jeg på Meinichs svar.
- Specen: `_bmad-output/implementation-artifacts/spec-4-4-the-explanation-card.md` (beslutning 1–12).
- Implementeringen gjorde en subagent. Code review gikk i tre lag, og rettelsene kom i egne commits.
- Full verifisering fulgte rekkefølgen i AGENTS.md, med prosedyren for forklaringsradene rundt steg 3 og 7.
- Etter stoppen for lite minne: vernene i e2e kjørt på nytt på ferske bygg, og payload målt mot main.

### Resultat
- **Commits:** `013dcb3` … `f0a2c2d` på `story/4.4-explanation-card`, ikke pushet.
- **Kortet:** `lookupExplanation` (`not sample`), `explanationCard` (begge testene i request-pathen), `AiMark`, «Les mer»/«Vis mindre», lenker med fragment, egne setninger for justert gruppe og for «ingenting å forklare».
- **Review:** R1–R8 rettet, R9–R11 er docs, 11 avvist. Triagen står i specen.
- **Full verifisering:** grønn.
  - 2 750 enhetstester, 253 databasetester og 392 ingest-tester;
  - e2e: chromium 211, db-down 7 og synthetic 44.
- **Forklaringsradene:** 4 612 rader og 8 batcher ble kopiert til `.local/explanation-run-4.4/` og lagt inn igjen med samme md5.
- **`--plan --all`:** run.step2 id 528 ga 0 som sendes, 4 257 uendrede og 316 `failed_unchanged`.
- **Vernene i e2e:** kjørt på nytt, ett om gangen, og hvert feilet med vernet fjernet og besto etter tilbakesetting. Bevisene fra første runde er forkastet. Feilen i skriptet ble rapportert av implementeringsagenten selv.
- **Payload:** gzip-veksten mot main er høyst +2,0 kB på en fane (demo A, Oversikt). Worktreen er fjernet.
- **Dokumenter:** FR-52 og `.memlog.md`, AD-7, epics.md, AGENTS.md, deferred-work.md, AI-loggen og `docs/ai-sessions/2026-11-30-story-4-4-explanation-card.md`.
- **PR-utkastet:** ligger i sesjonens scratchpad.

### Åpne punkter
- `vare` på 0 % og merknaden `{{mangler.dokument}}` (plasseringen i kortet, R14 og ny prompt) er flyttet til Story 5.5 i `_bmad-output/implementation-artifacts/deferred-work.md`, med tallene fra sjekkpunktet.
