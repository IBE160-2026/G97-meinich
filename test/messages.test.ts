// t() and the copy Story 1.5b adds (EXPERIENCE.md quotes are authoritative;
// the spec's front-page decisions of 2026-10-15).
import { describe, expect, it } from 'vitest';
import { t } from '../src/messages/index.ts';
import nb from '../src/messages/nb.json' with { type: 'json' };

describe('t', () => {
  it('returns a message without placeholders as written', () => {
    expect(t('search.label')).toBe('Navn eller organisasjonsnummer');
  });

  it('replaces every placeholder', () => {
    expect(t('search.count', { n: '5' })).toBe('5 treff');
    expect(t('industry.inSentence', { navn: 'dataprogrammeringstjenester', kode: '62.100' })).toBe(
      'dataprogrammeringstjenester (62.100)',
    );
  });

  it('throws when a placeholder has no value', () => {
    expect(() => t('search.count')).toThrow(/search\.count.*\{n\}/);
    expect(() => t('search.noMatch', { q: 'x' })).toThrow(/\{industry\}/);
  });

  it('does not expand braces inside a value', () => {
    expect(t('search.noMatch', { q: '{industry}', industry: 'x' })).toBe(
      'Ingen treff på «{industry}». Peerless har foreløpig bare selskaper i x.',
    );
  });
});

describe('Story 1.5b copy', () => {
  it.each([
    ['front.title', 'Se hva gapet til sammenlignbare selskaper er verdt i kroner'],
    ['front.lead', 'Peerless dekker foreløpig {industry}.'],
    ['front.steps.title', 'Slik fungerer det'],
    ['front.steps.1.title', 'Søk opp selskapet'],
    [
      'front.steps.1.body',
      'Skriv inn navn eller organisasjonsnummer. Vi bruker regnskapet selskapet har levert til Brønnøysundregistrene.',
    ],
    ['front.howLink', 'Les hvordan Peerless velger sammenlignbare selskaper og regner ut tallene'],
    ['footer.sources', 'Kilder og lisens'],
    ['search.label', 'Navn eller organisasjonsnummer'],
    ['search.submit', 'Sammenlign'],
    ['search.count', '{n} treff'],
    ['search.loading', 'Henter analysen …'],
    ['search.empty', 'Skriv inn et navn eller et organisasjonsnummer'],
    ['search.orgnrLength', 'Organisasjonsnummeret må ha 9 siffer'],
    ['search.orgnrChecksum', 'Ugyldig organisasjonsnummer'],
    ['search.noMatch', 'Ingen treff på «{q}». Peerless har foreløpig bare selskaper i {industry}.'],
    [
      'search.unknownOrgnr',
      'Peerless har ikke data for dette organisasjonsnummeret ennå. Foreløpig dekker vi {industry}.',
    ],
    ['search.failed', 'Noe gikk galt. Prøv igjen om litt.'],
  ] as const)('%s', (id, text) => {
    expect(nb[id]).toBe(text);
  });

  it('names no industry in any message (coverage comes from the register)', () => {
    for (const [id, text] of Object.entries(nb)) {
      expect(text, id).not.toMatch(/\d{2}\.\d{3}|programmeringstjenester/i);
    }
  });
});

describe('Story 2.1b copy', () => {
  it('names the filed annual accounts among the sources in "Kilder og lisens"', () => {
    expect(t('about.sources.origin')).toBe(
      'Tallene i Peerless kommer fra Brønnøysundregistrene: Enhetsregisteret, nøkkeltallene i Regnskapsregisteret og årsregnskapene som er sendt inn til Regnskapsregisteret.',
    );
  });
});

// Story 2.8: the copy approved at the checkpoint (Meinich, 2026-11-13), as
// EXPERIENCE.md quotes it.
describe('Story 2.8 copy', () => {
  it.each([
    ['peers.band.label', 'Størrelsesintervall'],
    ['peers.band.range', 'Omsetning {fra}–{til} mill. kr'],
    [
      'peers.band.fixed',
      'Bare størrelsesintervallet kan utvides. Kravene til sammenlignbart regnskap, selskapsform og bransje løsnes aldri.',
    ],
    [
      'peers.allExcluded',
      'Du har ekskludert alle sammenlignbare selskaper. Ta med et selskap igjen, eller tilbakestill til standard.',
    ],
    ['peers.tooSmall', 'Peer-gruppen har bare {n} sammenlignbare. Med under 10 viser vi ingen median eller kroner.'],
    ['peers.tooSmallWiden', 'Utvid størrelsesintervallet'],
    ['peers.widened.body', 'Utvidet størrelsesintervall ({b}). Dette er ikke standard peer-gruppe.'],
    ['peers.widened.back', 'Tilbake til standard ({b})'],
    ['peers.funnel.excluded', '{n} ekskludert av deg → {m} i analysen'],
    ['peers.col.action', 'Handling'],
    ['peers.action.excludeName', 'Ekskluder {navn}'],
    ['peers.action.restoreName', 'Ta med igjen {navn}'],
    ['peers.excluded', 'Ekskludert'],
    ['peers.reset', 'Tilbakestill til standard'],
    ['peers.announce.excluded', '{navn} er ekskludert. {m} sammenlignbare i analysen.'],
    ['peers.announce.restored', '{navn} er tatt med igjen. {m} sammenlignbare i analysen.'],
    ['peers.announce.band', 'Størrelsesintervall {b}. {n} sammenlignbare.'],
    ['peers.announce.reset', 'Standard peer-gruppe er gjenopprettet. {n} sammenlignbare.'],
    ['peers.pending', 'Oppdaterer …'],
    ['peers.failed', 'Kunne ikke oppdatere analysen. Prøv igjen.'],
  ] as const)('%s', (id, text) => {
    expect(nb[id]).toBe(text);
  });
});

// Story 2.9: the copy approved in the spec (Meinich, 2026-11-14, decision 6),
// as EXPERIENCE.md quotes it.
describe('Story 2.9 copy', () => {
  it.each([
    ['analysis.documentFailed', 'Regnskapet for {aar} kunne ikke leses sikkert'],
    ['analysis.documentNotRead', 'Regnskapet for {aar} er ikke lest i denne versjonen'],
    ['analysis.figures.documentMissing', 'Regnskapet for {aar} er ikke lest inn'],
    ['analysis.figures.notReadInV1', 'Ikke lest i denne versjonen'],
    [
      'analysis.figures.notReadInV1.notes',
      'Antall årsverk står i notene til årsregnskapet. Denne versjonen av Peerless leser ikke notene.',
    ],
    [
      'analysis.figures.notReadInV1.filingYear',
      'I denne versjonen leser Peerless årsregnskapene for {fra}–{til}. Regnskapet for {aar} er ikke lest.',
    ],
    [
      'analysis.figures.notReadInV1.paper',
      'Regnskapet for {aar} er levert på papir. Denne versjonen av Peerless leser ikke papirregnskap.',
    ],
    ['analysis.figures.reason.lineNotReadSafely', 'en regnskapslinje kunne ikke leses sikkert'],
    ['analysis.figures.notInDataset', 'Ikke i demodataene'],
  ] as const)('%s', (id, text) => {
    expect(nb[id]).toBe(text);
  });
});

// Story 3.1b: the copy approved in the spec (Meinich, 2026-11-15, decision 5),
// verbatim, and the strings it takes from EXPERIENCE.md.
describe('Story 3.1b copy', () => {
  it.each([
    ['keyFigures.caption', 'Nøkkeltall mot sammenlignbare selskaper'],
    ['keyFigures.middleHalfDays', 'midtre halvdel {lo}–{hi}\u00a0dager'],
    ['keyFigures.middleHalfDaysNegative', 'midtre halvdel {lo} til {hi}\u00a0dager'],
    ['keyFigures.middleHalfDaysLabelled', 'Midtre halvdel: {lo}–{hi}\u00a0dager'],
    ['keyFigures.middleHalfDaysLabelledNegative', 'Midtre halvdel: {lo} til {hi}\u00a0dager'],
    ['keyFigures.middleHalfTurnover', 'midtre halvdel {lo}–{hi}'],
    ['keyFigures.middleHalfTurnoverNegative', 'midtre halvdel {lo} til {hi}'],
    ['keyFigures.middleHalfTurnoverLabelled', 'Midtre halvdel: {lo}–{hi}'],
    ['keyFigures.middleHalfTurnoverLabelledNegative', 'Midtre halvdel: {lo} til {hi}'],
    ['analysis.figures.reason.salesNotPositive', 'salgsinntekten er null eller negativ'],
    ['analysis.figures.reason.costsNotPositive', 'varekostnad og andre driftskostnader er til sammen null eller negative'],
    ['analysis.figures.reason.operatingAssetsNotPositive', 'eiendelene utenom bankinnskudd er null eller negative'],
    ['analysis.figures.reason.priorRevenueNotPositive', 'fjorårets omsetning er null eller negativ'],
    ['keyFigures.targetNotPositive', 'Ingen kronebeløp: beste fjerdedel er ikke over null'],
    ['keyFigures.checkRow', 'Kontroll av de tre andelene'],
    ['fig.ebitda', 'EBITDA-margin'],
    ['fig.vare', 'Varekostnadsandel'],
    ['fig.lonn', 'Lønnskostnadsandel'],
    ['fig.andre', 'Andel andre driftskostnader'],
    ['fig.total', 'Total kostnadsandel'],
    ['fig.omsArsverk', 'Omsetning per årsverk'],
    ['fig.lonnArsverk', 'Lønnskostnad per årsverk'],
    ['fig.kfd', 'Kundefordringsdager'],
    ['fig.lgd', 'Leverandørgjeldsdager'],
    ['fig.oml', 'Omløpshastighet driftseiendeler'],
    ['fig.kontant', 'Kontantandel'],
    ['fig.vekst', 'Omsetningsvekst'],
    ['keyFigures.moreAbout', 'Mer om dette'],
    [
      'keyFigures.notInDataset.popover',
      'Tallene fra årsregnskapsdokumentene er i denne versjonen bare lest inn for demoselskapene og sammenligningsgruppene deres. For dette selskapet sammenlignes bare nøkkeltallene fra Regnskapsregisterets API.',
    ],
    ['keyFigures.notInDataset.state', 'Regnskapstallene for dette selskapet er ikke lastet inn i demoversjonen.'],
    ['keyFigures.costShare.kroner', 'Se forklaring av marginen'],
    ['keyFigures.oneOff', 'engangsbeløp'],
    ['keyFigures.costShare.group', 'Forklarer marginavviket – summeres ikke'],
  ] as const)('%s', (id, text) => {
    expect(nb[id]).toBe(text);
  });
});

// Story 5.7 (FR-73): the "Ikke i demodataene" popover names no command and promises no full dataset, so a company
// outside the demo seed is never told to run anything or wait for more data.
describe('the not-in-dataset popover', () => {
  it('names no command', () => {
    const text = nb['keyFigures.notInDataset.popover'];
    expect(text).not.toMatch(/pnpm|seed:full|seed|ingest|`/i);
    expect(text).not.toMatch(/hele datasettet|det fulle datasettet|fullt datasett/i);
  });
});

// Story 3.2: the copy approved in the spec (Meinich, 2026-11-18, decision 6), verbatim.
describe('Story 3.2 copy', () => {
  it.each([
    ['fig.tkOml', 'Totalkapitalens omløpshastighet'],
    ['keyFigures.foldout.margin', 'Margin eller kapitalbruk?'],
    ['keyFigures.foldout.pay', 'Lønnsnivå eller produktivitet?'],
  ] as const)('%s', (id, text) => {
    expect(nb[id]).toBe(text);
  });
});

// Story 3.3: the copy approved in the spec (Meinich, 2026-11-19, decisions 8 and 11), verbatim.
describe('Story 3.3 copy', () => {
  it.each([
    ['keyFigures.foldout.waterfall', 'Hva forklarer marginavviket?'],
    ['waterfall.start', 'Peer-gruppen samlet'],
    ['waterfall.bar.varekostnad', 'Varekostnad'],
    ['waterfall.bar.lonnskostnad', 'Lønn'],
    ['waterfall.bar.annenDriftskostnad', 'Andre driftskostnader'],
    ['waterfall.bar.residual', 'Avskrivninger og øvrige poster'],
    ['waterfall.tag', 'Mot peer-gruppen samlet: {x}, ikke beste fjerdedel'],
    ['waterfall.neverAdded', 'Dette forklarer avviket. Det er ikke et gap som skal lukkes, og det legges aldri til økt driftsresultat.'],
    ['waterfall.notMedian', 'Mot peer-gruppen samlet, ikke medianen'],
    ['waterfall.notLoaded', 'Ingen forklaring av marginen: regnskapstallene til de sammenlignbare er ikke i demodataene.'],
    [
      'waterfall.shortOfTotal',
      'Ingen forklaring av marginen: kostnadslinjene i regnskapet for {aar} summerer ikke til sum driftskostnader.',
    ],
    ['waterfall.margin', 'margin {m}'],
    ['waterfall.shares', '{own} mot {all}'],
    ['waterfall.lower', 'lavere enn samlet'],
    ['waterfall.higher', 'høyere enn samlet'],
    ['waterfall.summary', 'Fra {start} (peer-gruppen samlet) til {end}, fire poster, sum {sum}'],
    ['waterfall.legend.favourable', 'Hever marginen mot samlet'],
    ['waterfall.legend.unfavourable', 'Senker marginen mot samlet'],
    ['waterfall.legend.residual', 'Restpost, uten retning'],
    ['waterfall.table.caption', 'Marginavviket mot peer-gruppen samlet, i kroner'],
    ['waterfall.table.post', 'Post'],
    ['waterfall.table.all', 'Samlet'],
    ['waterfall.table.kroner', 'Kroner'],
    ['waterfall.table.reference', 'Referanse'],
    ['chart.showNumbers', 'Vis tallene'],
    ['chart.hideNumbers', 'Skjul tallene'],
  ] as const)('%s', (id, text) => {
    expect(nb[id]).toBe(text);
  });
});

// Story 3.4, decision 8: the approved copy, verbatim; C1–C11 and K2, K7 are the spec's names.
describe('Story 3.4 copy', () => {
  it.each([
    ['oversikt.capital.kicker', 'Største kapitalgap'],
    ['oversikt.strength.kicker', 'Største styrke'],
    ['oversikt.missing.kicker', 'Mangler grunnlag'],
    ['oversikt.capital.notPerYear', 'Ikke per år, og legges ikke til resultatet.'],
    ['oversikt.capital.none', 'Ingen kapitalgap: ingen av kapitalnøkkeltallene ligger under beste fjerdedel.'],
    ['oversikt.strength.none', 'Ingen nøkkeltall ligger på eller over beste fjerdedel.'],
    ['oversikt.missing.none', 'Alle nøkkeltall har grunnlag for sammenligning.'],
    ['oversikt.missing.more', 'Også uten grunnlag: {figurer}'],
    ['oversikt.missing.seeAll', 'Se alle i {fane}'],
    ['oversikt.beeswarm.seeAll', 'Se alle {n}'],
    ['oversikt.beeswarm.selected', '(valgt selskap)'],
    // C1, C2, K2
    ['oversikt.capital.amount', 'Frigjort kapital: {belop} (engangsbeløp)'],
    ['oversikt.capital.workingCapital', 'Arbeidskapital (kundefordringsdager og leverandørgjeldsdager)'],
    ['oversikt.capital.noGap', 'Ingen kapitalgap blant kapitalnøkkeltallene som har grunnlag for sammenligning.'],
    // C4, C5, C6
    ['oversikt.beeswarm.heading', 'Driftsmargin blant sammenlignbare'],
    [
      'oversikt.beeswarm.summary',
      'Driftsmargin for {n} sammenlignbare. {selskap} {own}, median {median}, beste fjerdedel {best}, bedre enn {plassering}.',
    ],
    ['oversikt.beeswarm.legend.company', '{selskap} {v}'],
    ['oversikt.beeswarm.legend.median', 'Median {v}'],
    ['oversikt.beeswarm.legend.best', 'Beste fjerdedel {v}'],
    // K7, C8, C9, C10, C11
    ['oversikt.beeswarm.noMargin', '{k} uten driftsmargin er ikke med i plottet.'],
    ['oversikt.beeswarm.nearest', 'Nærmeste i driftsmargin'],
    ['oversikt.beeswarm.caption', 'Driftsmargin for sammenlignbare selskaper'],
    ['oversikt.beeswarm.revenue', 'Omsetning {v}'],
    ['oversikt.beeswarm.edgeLow', '‹ {k} utenfor'],
    ['oversikt.beeswarm.edgeHigh', '{k} utenfor ›'],
    ['oversikt.beeswarm.edgeLegend', 'Prikkene ved kantene ligger utenfor skalaen.'],
  ] as const)('%s', (id, text) => {
    expect(nb[id]).toBe(text);
  });
});

// Story 3.5: the story's copy and EXPERIENCE's, verbatim, and N1–N12
// (Meinich, 2026-11-19; the spec's Design Notes).
describe('Story 3.5 copy', () => {
  it.each([
    ['tabs.verdi', 'Verdi'],
    ['keyFigures.editInVerdi', 'Endre i Verdi'],
    ['keyFigures.topNoteWithEdit', 'Viser gap ved full tilnærming · {endre}'],
    ['verdi.control.label', 'Hvor mye av gapet som lukkes'],
    ['verdi.step.median', 'Til medianen for driftsmargin ({n} %)'],
    ['verdi.step.medianNone', 'Til medianen for driftsmargin'],
    ['verdi.median.share', 'Median nås ved {n} % av gapet. Medianen gjelder driftsmargin.'],
    ['verdi.median.above', '{selskap} ligger allerede over medianen. Medianen gjelder driftsmargin.'],
    ['verdi.median.applies', 'Medianen gjelder driftsmargin.'],
    ['verdi.profit.kicker', 'Økt driftsresultat per år'],
    ['verdi.workingCapital.kicker', 'Frigjort arbeidskapital'],
    ['verdi.oml.kicker', 'Frigjort kapital i driftseiendeler'],
    ['verdi.profit.value', '{a} av {full} per år'],
    ['verdi.capital.value', '{a} av {full}'],
    ['verdi.workingCapital.noTotal', 'Ingen sum – én del mangler grunnlag'],
    ['verdi.noTarget', 'Ikke beregnet – for få sammenlignbare på {figur}'],
    ['verdi.cardMedian.share', 'Median nås ved {x} %'],
    ['verdi.cardMedian.above', 'Median: allerede over'],
    [
      'verdi.profit.strength',
      '▲ Styrke. Driftsmarginen er på eller over beste fjerdedel, så det er ikke noe økt driftsresultat å regne ut.',
    ],
    ['verdi.announce.profit', 'Økt driftsresultat per år: {a} av {full}.'],
    // N1–N12
    ['verdi.step.medianUnder', 'Til medianen for driftsmargin (under 1 %)'],
    ['verdi.step.medianOver', 'Til medianen for driftsmargin (over 99 %)'],
    ['verdi.median.at', '{selskap} ligger på medianen. Medianen gjelder driftsmargin.'],
    [
      'verdi.median.isBest',
      'Medianen er lik beste fjerdedel, så til medianen er det samme som 100 %. Medianen gjelder driftsmargin.',
    ],
    ['verdi.median.belowFloor', 'Ingen median – for få sammenlignbare på driftsmargin. Medianen gjelder driftsmargin.'],
    ['verdi.profit.share', 'ved {andel} av gapet'],
    ['verdi.capital.share', 'engangsbeløp, ved {andel} av gapet'],
    ['verdi.part', '{figur}: {verdi}'],
    ['verdi.cardMedian.under', 'Median nås ved under 1 %'],
    ['verdi.cardMedian.over', 'Median nås ved over 99 %'],
    ['verdi.announce.share', 'Viser {andel} av gapet.'],
    ['verdi.cardMedian.reached', 'Median: allerede nådd'],
    // N13–N15, approved after review (Meinich, 2026-11-19)
    ['verdi.share.under', 'under 1'],
    ['verdi.share.over', 'over 99'],
  ] as const)('%s', (id, text) => {
    expect(nb[id]).toBe(text);
  });
});

// Story 3.6: the story's copy and EXPERIENCE's, verbatim, and E1–E3
// (Meinich, 2026-11-19; the spec's Design Notes).
describe('Story 3.6 copy', () => {
  it.each([
    ['verdi.ev.label', 'EV/EBIT-multippel'],
    ['verdi.ev.kicker', 'Økt selskapsverdi'],
    ['verdi.ev.empty', 'Verdi beregnes når du legger inn en multippel. Peerless foreslår ingen multippel.'],
    ['verdi.ev.error', 'Skriv inn et tall større enn 0 og høyst 50, med høyst én desimal'],
    ['verdi.ev.announce', 'Økt selskapsverdi: {v}.'],
    // E1–E3
    ['verdi.ev.product', '{a} × {m} = {v}'],
    ['verdi.ev.productApprox', '{a} × {m} ≈ {v}'],
    ['verdi.ev.explanation', 'Økt driftsresultat per år ganger multippelen du har lagt inn.'],
  ] as const)('%s', (id, text) => {
    expect(nb[id]).toBe(text);
  });
});

// Story 3.7: the story's copy and EXPERIENCE's, verbatim, and the copy
// approved at the checkpoint (Meinich, 2026-11-20; the spec's Design Notes).
describe('Story 3.7 copy', () => {
  it.each([
    ['provenance.trigger', 'Hvordan er dette regnet?'],
    ['provenance.close', 'Lukk'],
    ['provenance.showDistribution', 'Vis fordelingen'],
    ['provenance.quality.reconciled', 'Avstemt mot innsendt årsregnskap'],
    ['provenance.quality.notInDataset', 'Ikke avstemt – årsregnskapet er ikke i demodataene'],
    ['provenance.quality.failed', 'Avvik ved avstemming: {felt}'],
    // New copy approved (Meinich, 2026-11-20)
    ['provenance.step.formula', 'Formel'],
    ['provenance.step.figure', 'Nøkkeltall'],
    ['provenance.step.filed', 'Innsendte verdier'],
    ['provenance.step.source', 'Kilde'],
    [
      'provenance.best',
      'Beste fjerdedel {T} = {kvartil} kvartil av {n} verdier (lineær interpolasjon, som PERCENTILE.INC i Excel)',
    ],
    ['provenance.quartile.upper', 'øvre'],
    ['provenance.quartile.lower', 'nedre'],
    ['provenance.fromDocument', 'Fra årsregnskapet'],
    ['provenance.derived', 'avledet: {regel}'],
    ['provenance.date.api', 'Registerets nøkkeltall: Regnskapsår {aar} · hentet {dato}'],
    ['provenance.date.document', 'Innsendt årsregnskap: Regnskapsår {aar} · hentet {dato}'],
    ['provenance.quality.notCompared', 'Ikke kontrollert mot andre tall: {felt}'],
    ['provenance.quality.notReadInV1', 'Ikke avstemt – regnskapet for {aar} er ikke lest i denne versjonen'],
    ['provenance.quality.documentMissing', 'Ikke avstemt – regnskapet for {aar} er ikke lest inn'],
    ['provenance.quality.notReadSafely', 'Ikke avstemt – regnskapet for {aar} kunne ikke leses sikkert'],
    ['provenance.strengthPart', '{del} er en styrke og teller som 0'],
    ['provenance.largestOf', 'Det største av {liste}'],
    [
      'provenance.source.api',
      'Kilde: Brønnøysundregistrene, nøkkeltallene i Regnskapsregisteret. Inneholder data under Norsk lisens for offentlige data (NLOD) tilgjengeliggjort av Brønnøysundregistrene. Bearbeidet av Peerless.',
    ],
    [
      'provenance.source.document',
      'Kilde: Brønnøysundregistrene, årsregnskapet som er sendt inn til Regnskapsregisteret. Lest maskinelt (OCR) og bearbeidet av Peerless.',
    ],
    // Also approved (Meinich, 2026-11-20, second answer)
    ['provenance.distribution.caption', 'De {n} verdiene, sortert fra lavest til høyest'],
    [
      'provenance.distribution.between',
      'Beste fjerdedel ligger mellom verdi {k} og {k1}: {a} + {f} × ({b} − {a}) = {T}',
    ],
    [
      'provenance.distribution.betweenApprox',
      'Beste fjerdedel ligger mellom verdi {k} og {k1}: {a} + {f} × ({b} − {a}) ≈ {T}',
    ],
    ['provenance.distribution.at', 'Beste fjerdedel er verdi {k}: {T}'],
    // Decision 4's split (Meinich, 2026-11-20; proposed by the review session): a failed column
    // whose required check could not read a line, with nothing that differed.
    ['provenance.quality.linesNotRead', 'Ikke avstemt – {felt} kunne ikke leses i regnskapet for {aar}'],
    ['provenance.derivedZero', 'avledet: {regel} = {rest}, innenfor ±5 kr, satt til 0'],
    // Decision 7: Verdi's share line, a formula line of numbers and symbols.
    ['provenance.share', '{full} × {andel} = {a}'],
    ['provenance.shareApprox', '{full} × {andel} ≈ {a}'],
  ] as const)('%s', (id, text) => {
    expect(nb[id]).toBe(text);
  });
});

describe('Story 3.8 copy', () => {
  it.each([
    // Approved (Meinich, 2026-11-22)
    ['waterfall.table.sum', 'Sum av postene'],
    [
      'waterfall.prov.pooled',
      'Peer-gruppen samlet er én sammenslått andel over de {n} selskapene som har alle linjene i årsregnskapet for {aar}: summen av linjen delt på summen av omsetningen. Det er ikke en median eller beste fjerdedel.',
    ],
    ['waterfall.prov.outside', '{n} av {gruppe} sammenlignbare er med. Ikke med: {liste}.'],
    ['waterfall.prov.reason.notInDataset', '{k} ikke i demodataene'],
    ['waterfall.prov.reason.documentMissing', '{k} uten innlest årsregnskap'],
    ['waterfall.prov.reason.notReadInV1', '{k} ikke lest i denne versjonen'],
    ['waterfall.prov.reason.notReadSafely', '{k} kunne ikke leses sikkert'],
    ['waterfall.prov.reason.failed', '{k} som ikke besto avstemmingen'],
    ['waterfall.prov.reason.shortOfTotal', '{k} der kostnadslinjene ikke summerer til sum driftskostnader'],
    ['waterfall.prov.reason.componentMissing', '{k} med en linje som mangler'],
    ['waterfall.prov.reason.revenueNotPositive', '{k} uten positiv omsetning'],
    ['waterfall.prov.reason.otherYear', '{k} med regnskap for et annet år'],
    ['waterfall.prov.rounded', 'Vist som {vist}, ikke {egen}: postene er rundet slik at de til sammen blir {total}.'],
    ['waterfall.prov.startShown', 'Vist som {slutt} − ({sum}) = {start}, slik at start og postene til sammen gir {slutt}.'],
    ['provenance.quality.checked', 'Kontrollert mot registerets nøkkeltall: {felt}'],
    ['waterfall.prov.date', 'Peer-gruppen samlet: Regnskapsår {aar} · årsregnskapene hentet {fra}–{til}'],
    ['waterfall.prov.dateOne', 'Peer-gruppen samlet: Regnskapsår {aar} · årsregnskapene hentet {dato}'],
    // Decision 3's sentence, worded by Meinich (2026-11-22).
    ['waterfall.prov.sumNotGap', 'Summen er avstanden til peer-gruppen samlet, ikke til beste fjerdedel. Den er derfor ikke gapet i Driftsmargin-raden.'],
  ] as const)('%s', (id, text) => {
    expect(nb[id]).toBe(text);
  });
});

// Story 5.4: the copy approved at checkpoint 1 (Meinich, 2026-11-25,
// decision 5), verbatim. waterfall.tooFew replaces Story 3.3's wording, which
// named only the cost lines (X1).
describe('Story 5.4 copy', () => {
  it.each([
    [
      'about.sources.documents',
      'Tall fra innsendte årsregnskap er lest av Peerless fra dokumentene i Regnskapsregisteret hos Brønnøysundregistrene. Registeret oppgir ingen lisens for disse dokumentene. Demoversjonen inneholder derfor bare et avgrenset utvalg av slike tall.',
    ],
    ['keyFigures.notInDataset.popoverLink', 'Om tallene fra årsregnskapene'],
    [
      'waterfall.tooFew',
      'Ingen forklaring av marginen: bare {n} sammenlignbare har et avstemt årsregnskap for {aar} med alle kostnadslinjene (av 10 som trengs).',
    ],
    [
      'waterfall.tooFewOne',
      'Ingen forklaring av marginen: bare ett sammenlignbart selskap har et avstemt årsregnskap for {aar} med alle kostnadslinjene (av 10 som trengs).',
    ],
    [
      'waterfall.tooFewNone',
      'Ingen forklaring av marginen: ingen sammenlignbare har et avstemt årsregnskap for {aar} med alle kostnadslinjene (av 10 som trengs).',
    ],
    ['analysis.notice.median', '«Til medianen for driftsmargin» gjelder ikke for denne peer-gruppen, så andelen er satt til 50 %.'],
    ['provenance.date.peers', 'Peer-gruppen: Regnskapsår {aar} · årsregnskapene hentet {fra}–{til}'],
    ['provenance.date.peersOne', 'Peer-gruppen: Regnskapsår {aar} · årsregnskapene hentet {dato}'],
  ] as const)('%s', (id, text) => {
    expect(nb[id]).toBe(text);
  });

  // The gate is closed (decision 4): the derived-categories phrase, which
  // belongs to an open gate only, is in no message.
  it('the source paragraph has no derived-categories phrase while the gate is closed', () => {
    expect(Object.values(nb).some((text) => text.includes('avledede kategorier'))).toBe(false);
  });
});
