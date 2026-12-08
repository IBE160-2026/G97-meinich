// "Slik fungerer Peerless" (FR-72; Story 1.6b, 5.4, 5.6; EXPERIENCE.md
// "Slik fungerer Peerless"): a table of contents and six sections, in the
// order of ABOUT_SECTIONS, which drives both. Pure: the page reads the data
// age and the covered industries and passes them in, so the whole body
// renders in a unit test.
//
// - Utvalg: the five funnel stages in plain words, under the funnel's own
//   stage names, then, while the funnel reads neither signal (V1_FUNNEL),
//   the Sammenlignbare tab's own note and whole-band sentence verbatim.
// - KI: where a model is used, that it never calculates, the two test
//   sentences, and the classification's fixed rule and result.
// - Måling: the SM-1 and SM-2 figures, each from src/analysis/measurement.ts,
//   which holds it to a line of its committed report; the copy around them
//   holds no digit (test/analysis/measurement-report.test.ts).
// - Begrensninger: six limitations; the covered industry from the register.
// - Kilder og lisens: kept byte for byte as Story 5.4 left it
//   (test/fixtures/about/kilder.html).
// - Dataalder: the read dates of the loaded filings and documents and the
//   loaded dataset, or that they could not be read.
//
// The contents are a bordered box above the sections on the phone and a
// sticky left column from `md`. Each entry is a plain in-page link to its
// section's h2, which takes focus (tabIndex -1).
import type { ReactNode } from 'react';
import type { DatasetTag } from '@/analysis/explanation-card';
import { formatMeasurement, type MeasurementId } from '@/analysis/measurement';
import { formatReadDate } from '@/engine/format';
import { V1_FUNNEL, type FunnelOptions } from '@/engine/peers';
import { t, tParts, type MessageId } from '@/messages';
import { industryInSentence, joinList, type CoveredIndustry } from '@/messages/industry';
import type { DataAge, ReadRange } from '@/server/about';
import { ABOUT_SECTIONS, DOCUMENTS_PARAGRAPH_ID, SOURCES_ID, type AboutSectionId } from './about-anchors';

export type DataAgeState = ({ readonly kind: 'read' } & DataAge) | { readonly kind: 'failed' };

export type CoverageState =
  | { readonly kind: 'read'; readonly industries: readonly CoveredIndustry[] }
  | { readonly kind: 'failed' };

export interface AboutBodyProps {
  readonly dataAge: DataAgeState;
  readonly coverage: CoverageState;
  /** Which signals the funnel reads; the request path's V1_FUNNEL unless a test says otherwise. */
  readonly funnel?: FunnelOptions;
}

const NLOD_URL = 'https://data.norge.no/nlod/no/2.0';
const SOURCE_URL = 'https://data.brreg.no';

const P = 'm-0 mb-3';
const H2 = 'm-0 mb-3 text-xl md:text-[22px]';
const H3 = 'm-0 mt-5 mb-2 text-base font-semibold';

const FUNNEL_STAGES: readonly { readonly name: MessageId; readonly body: MessageId }[] = [
  { name: 'peers.funnel.stage1', body: 'about.funnel.stage1' },
  { name: 'peers.funnel.stage2', body: 'about.funnel.stage2' },
  { name: 'peers.funnel.stage3', body: 'peers.funnel.segment.note' },
  { name: 'peers.funnel.stage4', body: 'about.funnel.stage4' },
  { name: 'peers.funnel.stage5', body: 'about.funnel.stage5' },
];

const m = (id: MeasurementId): string => formatMeasurement(id);

function title(id: AboutSectionId): MessageId {
  const section = ABOUT_SECTIONS.find((entry) => entry.id === id);
  if (section === undefined) throw new RangeError(`no about section ${id}`);
  return section.title;
}

function Heading({ id }: { readonly id: AboutSectionId }) {
  return (
    <h2 id={id} tabIndex={-1} className={H2}>
      {t(title(id))}
    </h2>
  );
}

function Contents() {
  return (
    <nav
      aria-labelledby="innholdsliste"
      className="mb-8 border border-divider px-4 py-3 md:sticky md:top-6 md:mb-0 md:self-start md:border-0 md:p-0"
      data-testid="about-contents"
    >
      <h2 id="innholdsliste" className="m-0 mb-2 text-base font-semibold">
        {t('about.toc.title')}
      </h2>
      <ol className="m-0 grid list-none gap-1 p-0 text-[15px]">
        {ABOUT_SECTIONS.map((section) => (
          <li key={section.id}>
            <a href={`#${section.id}`} className="inline-flex min-h-6 items-center">
              {t(section.title)}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

function Funnel({ funnel }: { readonly funnel: FunnelOptions }) {
  const bothOff = !funnel.textSignal && !funnel.fingerprintSignal;
  return (
    <section aria-labelledby="utvalg" className="text-[15px] leading-[1.55]">
      <Heading id="utvalg" />
      <p className={P}>{t('about.funnel.intro')}</p>
      {FUNNEL_STAGES.map((stage) => (
        <div key={stage.name} data-testid="about-funnel-stage">
          <h3 className={H3}>{t(stage.name)}</h3>
          <p className={P}>{t(stage.body)}</p>
        </div>
      ))}
      {bothOff ? (
        <>
          <p className={`${P} mt-5`} data-testid="about-funnel-not-applied">
            {t('peers.funnel.notApplied')}
          </p>
          <p className="m-0" data-testid="about-funnel-whole-band">
            {t('peers.funnel.wholeBand')}
          </p>
        </>
      ) : null}
    </section>
  );
}

function Ai() {
  return (
    <section aria-labelledby="ki" className="text-[15px] leading-[1.55]">
      <Heading id="ki" />
      <p className={P}>{t('about.ai.intro')}</p>
      <p className={P}>{t('about.ai.explanation', { merke: t('explanation.card.aiKey') })}</p>
      <p className={P} data-testid="about-figure-test">
        {t('about.ai.figureTest')}
      </p>
      <p className={P} data-testid="about-not-instruction">
        {t('about.ai.notInstruction')}
      </p>
      <p className={P} data-testid="about-phrase-test">
        {t('about.ai.phraseTest')}
      </p>
      <p className={P}>{t('about.ai.classification')}</p>
      <p className={P}>{t('about.ai.terms')}</p>
      <p className={P}>{t('about.ai.rule', { grense: m('ruleBound') })}</p>
      <p className="m-0">
        {t('about.ai.result', { presisjon: m('precisionDifference'), dekning: m('recallDifference') })}
      </p>
    </section>
  );
}

function Measurement() {
  return (
    <section aria-labelledby="maling" className="text-[15px] leading-[1.55]">
      <Heading id="maling" />
      <h3 className={H3}>{t('about.measure.peers.title')}</h3>
      <p className={P}>{t('about.measure.peers.set', { par: m('pairs'), selskaper: m('subjects') })}</p>
      <p className={P}>{t('about.measure.peers.industry', { presisjon: m('industryPrecision') })}</p>
      <p className={P}>
        {t('about.measure.peers.fingerprint', { presisjon: m('fingerprintPrecision'), dekning: m('fingerprintRecall') })}
      </p>
      <p className={P}>{t('about.measure.peers.labeller')}</p>
      <h3 className={H3}>{t('about.measure.ocr.title')}</h3>
      <p className={P}>{t('about.measure.ocr.sample', { innleveringer: m('ocrFilings') })}</p>
      <p className={P}>
        {t('about.measure.ocr.figures', { tall: m('ocrFigures'), andel: m('ocrExact'), feil: m('ocrMisread') })}
      </p>
      <p className={P}>{t('about.measure.ocr.engine')}</p>
      <p className="m-0">
        {t('about.measure.ocr.reconciled', { avstemt: m('ocrReconciled'), innleveringer: m('ocrReconciledOf') })}
      </p>
    </section>
  );
}

function Limitations({ coverage }: { readonly coverage: CoverageState }) {
  const industries = coverage.kind === 'read' ? joinList(coverage.industries.map(industryInSentence)) : null;
  return (
    <section aria-labelledby="begrensninger" className="text-[15px] leading-[1.55]">
      <Heading id="begrensninger" />
      <ul className="m-0 grid gap-3 pl-5" data-testid="about-limits">
        <li data-testid="about-limit-vat">{t('about.limits.vat')}</li>
        <li>{t('about.limits.costLines')}</li>
        <li>{t('about.limits.fte')}</li>
        <li>{t('about.limits.small')}</li>
        <li data-testid="about-limit-coverage">
          {industries === null ? t('about.age.failed') : t('about.limits.coverage', { bransje: industries })}
        </li>
        <li>{t('about.limits.calendar')}</li>
      </ul>
    </section>
  );
}

function Sources() {
  return (
    <section aria-labelledby={SOURCES_ID} className="text-[15px] leading-[1.55]">
      <h2 id={SOURCES_ID} tabIndex={-1} className="m-0 mb-3 text-xl md:text-[22px]">
        {t('about.sources.title')}
      </h2>
      <p className="m-0 mb-3">{t('about.sources.origin')}</p>
      <p className="m-0 mb-3 break-words" data-testid="nlod-credit">
        {tParts('about.sources.nlod', {
          lisens: (
            <a key="lisens" href={NLOD_URL}>
              {t('about.sources.nlodLicence')}
            </a>
          ),
          lisensgiver: (
            <a key="lisensgiver" href={SOURCE_URL}>
              {t('about.sources.nlodLicensor')}
            </a>
          ),
        })}
      </p>
      <p className="m-0 mb-3">{t('about.sources.processed')}</p>
      <p className="m-0 mb-3">{t('about.sources.endorsement')}</p>
      <p id={DOCUMENTS_PARAGRAPH_ID} tabIndex={-1} className="m-0" data-testid="documents-credit">
        {t('about.sources.documents')}
      </p>
    </section>
  );
}

/** The sentence for a loaded dataset: every tag has one. */
function datasetSentence(tag: DatasetTag): MessageId {
  switch (tag) {
    case 'demo':
      return 'about.age.dataset.demo';
    case 'full':
      return 'about.age.dataset.full';
  }
}

/** A read range as the page writes it: one date when both ends fall on the same day. */
function rangeSentence(range: ReadRange, between: MessageId, oneDay: MessageId): string {
  const from = formatReadDate(range.from);
  const to = formatReadDate(range.to);
  return from === to ? t(oneDay, { dato: from }) : t(between, { fra: from, til: to });
}

function DataAgeSection({ dataAge }: { readonly dataAge: DataAgeState }) {
  return (
    <section aria-labelledby="dataalder" className="text-[15px] leading-[1.55]">
      <Heading id="dataalder" />
      <div data-testid="about-age">
        {dataAge.kind === 'failed' ? (
          <p className="m-0">{t('about.age.failed')}</p>
        ) : dataAge.dataset === null && dataAge.filings === null && dataAge.documents === null ? (
          <p className="m-0">{t('about.age.none')}</p>
        ) : (
          <>
            {dataAge.filings === null ? null : (
              <p className={P}>{rangeSentence(dataAge.filings, 'about.age.filings', 'about.age.filingsOneDay')}</p>
            )}
            {dataAge.documents === null ? null : (
              <p className={P}>{rangeSentence(dataAge.documents, 'about.age.documents', 'about.age.documentsOneDay')}</p>
            )}
            {dataAge.dataset === null ? null : <p className={P}>{t(datasetSentence(dataAge.dataset))}</p>}
            <p className="m-0">{t('about.age.notUpdated')}</p>
          </>
        )}
      </div>
    </section>
  );
}

export function AboutBody({ dataAge, coverage, funnel = V1_FUNNEL }: AboutBodyProps) {
  const sections: Readonly<Record<AboutSectionId, ReactNode>> = {
    utvalg: <Funnel funnel={funnel} />,
    ki: <Ai />,
    maling: <Measurement />,
    begrensninger: <Limitations coverage={coverage} />,
    [SOURCES_ID]: <Sources />,
    dataalder: <DataAgeSection dataAge={dataAge} />,
  };
  return (
    <main id="innhold" className="flex-1 px-gutter-phone pt-8 pb-6 md:px-gutter-desktop md:pt-12">
      <div className="mx-auto max-w-[1000px]">
        <h1 tabIndex={-1} className="m-0 mb-6 text-[28px] leading-[1.15] md:text-[34px]">
          {t('about.title')}
        </h1>
        <div className="md:grid md:grid-cols-[200px_minmax(0,1fr)] md:items-start md:gap-12">
          <Contents />
          <div className="grid min-w-0 max-w-[720px] gap-10">
            {ABOUT_SECTIONS.map((section) => (
              <div key={section.id} className="min-w-0">
                {sections[section.id]}
              </div>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}
