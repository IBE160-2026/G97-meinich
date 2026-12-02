# Story 5.5a: forklaringsinput og ny full kjøring

## 2026-12-02 kl. 21:22 — Christian Meinich

### Oppgave
Gjøre alle endringer i det modellen får og i reglene teksten må bestå, før én ny betalt kjøring, slik at tekstene 5.5b leser er de som sendes ut (issue #102, branch `story/5.5a-explanation-input`). Deretter to bekreftelsesprøver og hele kjøringen, hver etter `--plan` og Meinichs ja til taket.

### Plan
- `bmad-build`: sjekkpunkt 1 og 2 med tellinger og beslutninger 1–11. Spec: `_bmad-output/implementation-artifacts/spec-5-5a-the-explanation-input-and-the-new-full-run.md`.
- Implementering ved en subagent, review i tre lag med rettelser i egen commit, og full verifisering etter AGENTS.md.
- Kjøringer: de samme 20, kapitalprøven og hele kjøringen, hver med sitt `--plan`-tak.
- Sesjonsfil: `docs/ai-sessions/2026-12-02-story-5-5a-explanation-input.md`.

### Resultat
- **Kode:**
  - Kortet setter inn merknaden selv, og den sendes ikke lenger til modellen.
  - `vare` er aldri en styrke.
  - Siden og `pnpm explain` går gjennom `standardAnalysis`.
  - Prompten bruker fragmenter per type.
  - R13: en avvisning på siste forsøk erstatter en eldre tekst.
  - X1: `withheld_by_checks`.
  - `CENTRAL` er målt fra run 464.
- **Commits:** `7540df7` … `e4bae4b`. Rettelsene etter review ligger i `d2fab0b`.
- **Full verifisering:** grønn. 2 810 enhetstester, 268 db-tester, 392 ingest-tester, e2e 212 + 7 + 44, og `seed/` uendret.
- **Payload-vekst etter gzip:** høyst +123 B (Oversikt med merknaden).
- **Kjøringer:**
  - 766: 19 av 19, $0,0044.
  - 768: 19 av 20, $0,0090.
  - 770: 4 367 explained og 206 failed, $1,2390.
  - Til sammen $1,2524.
- **Etter kjøringen:** plan 771 viser `unchanged` 4 367 og `withheld_by_checks` {}. Ingen lagret tekst feiler figur- eller frasetesten.
- **R13:** 167 tekster fra 4.3b ble failed.
- **Forkortelser** foran en slot med stor forbokstav: 0. Skjelettandel: 760 av 4 367.
- **Dumper:** `.local/explanation-dumps/20261202T200536Z`, 4 612 rader, md5 `4baa5fb48ac70d9080798466b5a57fa8`.
- **Hendelse:** `pnpm install` i main-worktreen skrev om repoets `node_modules`-lenker. Det ble rettet med `pnpm install --frozen-lockfile`, og ingen kode eller rader ble berørt (sesjonsfilen).
- **Videre:** PR-en opprettes etter denne loggen (`Closes #102`).

### Åpne punkter
Etter AGENTS.md føres åpent kodearbeid i `_bmad-output/implementation-artifacts/deferred-work.md`, ikke i `issues.md`:
- D1: sidens egen gruppeoppbygging er ikke testet mot den lagrede digesten.
- D2 (eier 5.5b): e2e-testene for kortet antar tom forklaringstabell.
- Til 5.5b-lesingen (spec, Implementation Notes): skjelettandelen 760 av 4 367, `absence_claim` 77 og `digit_outside_slot` 27 blant avvisningene.
