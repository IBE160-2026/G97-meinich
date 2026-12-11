// The one server renderer behind both analysis pages (Story 1.6b): the bare
// path and the path with a tab. It reads the subject once as `reader`
// (cached with the layout's read) and, for a covered AS with a filing, its
// candidate filings in one more read (Story 1.7). It then parses the URL
// with the URL module, the candidate pool at each band deciding `ekskl`,
// lets analysisView pick the state, and redirects (307) or renders it.
//
// The redirect is decided before anything below a Suspense boundary renders:
// once a fallback renders, the response has started with status 200 and a
// redirect could only be streamed. So the loading state is a Suspense
// boundary inside this page, after the decision, not a loading.tsx file,
// which would wrap the page and start the stream first. Every read happens
// before that boundary too, the coverage read for an uncovered company
// included, so a failed read answers 500, never a streamed 200.
//
// Nothing here writes: the reader connection is read-only, and no state
// leaves the URL (no cookie, no browser storage).
//
// Story 2.8: a peer-group change (exclude, restore, a band step, reset) is a
// soft navigation to a new URL, rendered here like any other request. The
// page reports `serialize` of the state it parsed to the peer-change
// provider in the layout (PeerChangeCommit), which builds the next change
// on it, and its panel is marked busy while a change is in flight.
//
// Story 3.5: the covered page holds the URL hook's provider
// (AnalysisUrlProvider) around the tabs and the panel, with the URL it
// parsed and whether the median step exists for it, so every link keeps the
// share the browser writes with `history.replaceState`. Verdi receives only
// its wire (src/analysis/verdi-view.ts): the exact amounts and s_med as
// WireDecimals, everything else as strings.
//
// Story 3.7: the drill-downs ("Hvordan er dette regnet?") are built here, on
// the server, from the subject's own filing and the shown group's
// benchmarks (src/analysis/provenance.ts), and reach the page as rendered
// steps: the table's four gap cells, the hero, the capital card and Verdi.
//
// Story 4.4: on Oversikt the stored explanation is read before the Suspense
// boundary, like the subject and the candidates, and checked against the
// default analysis computed from the standard group (band 0, no `ekskl`)
// of the one candidate read, also when the URL shows another group
// (src/analysis/explanation-card.ts). Only the card's view, text and link
// targets, reaches the page.
import { Suspense } from 'react';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import type { Metadata } from 'next';
import {
  PANEL_HEADING_ID,
  PATH_CONTEXT,
  analysisView,
  displayName,
  funnelSubject,
  hasPeerGroup,
  urlContext,
  type AnalysisView,
  type Subject,
} from '@/analysis/view';
import { peerRows } from '@/analysis/peer-rows';
import { verdiWire } from '@/analysis/verdi-view';
import {
  largestCapitalProvenance,
  profitProvenance,
  provenanceSubject,
  tableProvenance,
  waterfallProvenance,
  type ProvenanceSubject,
} from '@/analysis/provenance';
import { explanationCardView, type ExplanationCardView } from '@/analysis/explanation-card';
import { standardAnalysis } from '@/analysis/explanation-payload';
import { isStandardGroup } from '@/analysis/peer-change';
import { driftsmarginComparison, shownGroup, type ShownGroup as ShownGroupOf } from '@/analysis/shown-group';
import { bandFactors, bandSteps } from '@/analysis/size-band';
import { AnalysisUrlProvider } from '@/components/analysis/analysis-url';
import { ApiFigures } from '@/components/analysis/api-figures';
import { CompanyHeader } from '@/components/analysis/company-header';
import { KeyFigureTable } from '@/components/analysis/key-figure-table';
import { AnalysisLoading } from '@/components/analysis/analysis-loading';
import { Oversikt } from '@/components/analysis/oversikt';
import { PeerChangeAlert, PeerChangeCommit, PendingBody } from '@/components/analysis/peer-change';
import { PeerList } from '@/components/analysis/peer-list';
import { SettingsNotice } from '@/components/analysis/settings-notice';
import { StateBlock } from '@/components/analysis/state-block';
import { TabLinks } from '@/components/analysis/tab-links';
import { VerdiPanel } from '@/components/analysis/verdi-panel';
import { verdiProvenance } from '@/components/analysis/verdi-provenance';
import { apiInputsFromRow } from '@/engine/inputs';
import { medianStep } from '@/engine/closable';
import { formatOrgnr } from '@/engine/format';
import { assemblePeerGroup, V1_FUNNEL, type PeerGroup } from '@/engine/peers';
import { failureKind, log } from '@/logger';
import { t } from '@/messages';
import { industryAtSentenceStart, industryInSentence, joinList } from '@/messages/industry';
import { lookupCandidates, lookupExplanation, lookupSubject, type Candidate } from '@/server/analysis';
import { coveredIndustries } from '@/server/search';
import { DEFAULT_BAND, parseSegments, serialize, type AnalysisState, type Band } from '@/url/analysis-state';

export type Segments = { readonly orgnr: string; readonly fane?: string };
export type SearchParams = Readonly<Record<string, string | string[] | undefined>>;

/** The query as requested, rebuilt from Next.js's searchParams: "" or "?…". */
export function searchString(searchParams: SearchParams): string {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(searchParams)) {
    if (value === undefined) continue;
    for (const item of Array.isArray(value) ? value : [value]) query.append(name, item);
  }
  const text = query.toString();
  return text === '' ? '' : `?${text}`;
}

/** The peer group as the page shows it (src/analysis/shown-group.ts). */
type ShownGroup = ShownGroupOf<Candidate>;

const NO_POOL: ReadonlySet<string> = new Set();

async function resolve(segments: Segments, searchParams: SearchParams) {
  const search = searchString(searchParams);
  // The path names the company; the query is parsed again below, once the
  // candidate pool is known.
  const path = parseSegments(segments, search, PATH_CONTEXT);
  const subject = path.kind === 'analysis' ? await lookupSubject(path.state.orgnr) : null;

  // Read before analysisView and the redirect decision: an `ekskl` outside
  // the pool sets the notice, which changes how a redirect keeps the query.
  const funnel = subject !== null && hasPeerGroup(subject) ? funnelSubject(subject) : null;
  const candidates =
    funnel !== null && funnel.naeringskode1 !== null
      ? await lookupCandidates(funnel.orgnr, funnel.naeringskode1, funnel.filingYear)
      : [];

  // Each band's group, computed on demand from the one read.
  const groups = new Map<Band, { readonly group: PeerGroup<Candidate>; readonly orgnrs: ReadonlySet<string> }>();
  const groupAt = (band: Band) => {
    if (funnel === null) return null;
    let entry = groups.get(band);
    if (entry === undefined) {
      // The v1 funnel: both signals off (Story 5.2), so the group is the pool and no peer is flagged.
      const group = assemblePeerGroup(funnel, candidates, band, V1_FUNNEL);
      entry = { group, orgnrs: new Set(group.pool.map((peer) => peer.orgnr)) };
      groups.set(band, entry);
    }
    return entry;
  };

  // A subject without a peer group has an empty pool: every `ekskl` item
  // is dropped with the notice. `ekskl` is checked against the candidate
  // pool (stages 1–3); the shown group and every aggregate use the group
  // after stages 4 and 5 (Stories 2.5, 2.6).
  // Story 3.5: `andel=median` is kept where the median step exists for the
  // group the URL names, the group at its band minus its `ekskl`.
  const filing = subject?.filing ?? null;
  const parsed = parseSegments(
    segments,
    search,
    urlContext(
      (band) => groupAt(band)?.orgnrs ?? NO_POOL,
      (band, ekskl) => {
        const entry = groupAt(band);
        return entry === null || filing === null ? null : driftsmarginComparison(entry.group, ekskl, filing);
      },
    ),
  );
  const at = parsed.kind === 'analysis' ? groupAt(parsed.state.band) : null;
  const group =
    at === null || parsed.kind !== 'analysis' || filing === null
      ? null
      : shownGroup(at.group, parsed.state.ekskl, filing);
  // The standard group (band 0), which the explanation is checked against whatever the URL shows.
  const standardGroup = () => groupAt(DEFAULT_BAND)?.group ?? null;
  return { parsed, subject, group, standardGroup, view: analysisView(subject, parsed, search) };
}

/**
 * The explanation card's view (Story 4.4): the stored full-run row, checked
 * against the default analysis, the standard group's, through
 * `standardAnalysis`, the one way `pnpm explain` goes too (Story 5.5a,
 * decision 7); an empty standard group has none. A covered subject always
 * has a filing and a group; one without would be a bug, so it throws. A
 * failed read throws before the Suspense boundary (lookupExplanation), so it
 * answers 500.
 */
async function explanationShown(subject: Subject, state: AnalysisState, standard: PeerGroup<Candidate> | null): Promise<ExplanationCardView> {
  const filing = subject.filing;
  if (filing === null || standard === null) throw new TypeError('explanationShown: a covered subject without a filing or a group');
  const { stored, loadedDataset } = await lookupExplanation(subject.orgnr);
  const computed = standardAnalysis(subject.orgnr, standard, filing);
  const analysis = computed.kind === 'analysis' ? computed.analysis : null;
  return explanationCardView({ stored, loadedDataset, analysis, adjusted: !isStandardGroup(state) });
}

export async function analysisMetadata(segments: Segments, searchParams: SearchParams): Promise<Metadata> {
  const { view } = await resolve(segments, searchParams);
  return { title: view.title };
}

/** "{Bransjenavn} ({kode})" as the register names it: the uncovered statement begins with it. */
function uncoveredIndustry(subject: Subject): string {
  const { naeringskode1: code, naeringskode1Beskrivelse: beskrivelse } = subject;
  if (code !== null) return industryAtSentenceStart({ code, beskrivelse });
  return beskrivelse ?? t('analysis.uncovered.unknownIndustry');
}

/**
 * The covered industries as the uncovered statement names them. A failed
 * read throws a new error with a fixed message, so the driver's error goes
 * no further than the one log line below.
 */
async function uncoveredCoverage(): Promise<string> {
  try {
    return joinList((await coveredIndustries()).map(industryInSentence));
  } catch (error) {
    // Only the error's class and its Postgres SQLSTATE reach the log.
    log('error', 'analysis.coverageFailed', { failure: failureKind(error) });
    throw new Error('analysis: coverage lookup failed');
  }
}

function SearchAgain() {
  return (
    <p className="m-0 mt-4">
      <Link href="/" className="inline-flex min-h-6 items-center">
        {t('analysis.searchAgain')}
      </Link>
    </p>
  );
}

/**
 * The Peers tab's rows (Stories 2.7, 2.8): the whole group, excluded peers
 * marked, built here, on the server, so only their strings and orgnrs reach
 * the page; and the size-band steps around the subject's revenue. A covered
 * subject always has a filing; one without would be a bug, so it throws
 * rather than show no peers.
 */
function peersShown(subject: Subject, group: ShownGroup, state: AnalysisState) {
  const funnel = funnelSubject(subject);
  if (funnel === null) throw new TypeError('peersShown: a covered subject without a filing');
  return {
    rows: peerRows(funnel, displayName(subject), group.members, group.valuta, state.ekskl),
    steps: bandSteps(funnel.sumDriftsinntekter, group.valuta),
  };
}

/**
 * What Oversikt reads of the subject. A covered subject always has a
 * filing; one without would be a bug, so it throws rather than render an
 * empty tab (as peersShown does).
 */
function oversiktSubject(subject: Subject) {
  const filing = subject.filing;
  if (filing === null) throw new TypeError('oversiktSubject: a covered subject without a filing');
  return { name: displayName(subject), keyFigures: filing.keyFigures, documentBasis: filing.documentBasis };
}

/**
 * What the drill-downs read of the subject: its filing's API inputs, read
 * date and document (a covered subject always has a filing, as for
 * oversiktSubject), and the read dates of the peers each capital figure's
 * comparison counts (Story 5.4, FR-64).
 */
function drillDownSubject(subject: Subject, group: ShownGroup): ProvenanceSubject {
  const filing = subject.filing;
  if (filing === null) throw new TypeError('drillDownSubject: a covered subject without a filing');
  return provenanceSubject(apiInputsFromRow(filing.keyFigures), filing, group.capitalPeerDates);
}

/** What Verdi reads of the subject: its filing (a covered subject always has one, as for oversiktSubject). */
function verdiShown(subject: Subject, group: ShownGroup) {
  const filing = subject.filing;
  if (filing === null) throw new TypeError('verdiShown: a covered subject without a filing');
  return verdiWire({
    api: group.benchmark,
    document: group.documentBenchmark,
    basis: filing.documentBasis.kind,
    filingYear: group.filingYear,
    keyFigures: filing.keyFigures,
    selskap: displayName(subject),
  });
}

function Covered({
  subject,
  state,
  view,
  group,
  explanation,
}: {
  readonly subject: Subject;
  readonly state: AnalysisState;
  readonly view: AnalysisView;
  readonly group: ShownGroup;
  /** The explanation card's view on Oversikt; null on every other tab. */
  readonly explanation: ExplanationCardView | null;
}) {
  if (view.fane === null) return null;
  if ((view.fane === 'oversikt') !== (explanation !== null)) throw new Error('the explanation is read for Oversikt and only there');
  const peers = view.fane === 'peers' ? peersShown(subject, group, state) : null;
  const href = serialize(state);
  const hasMedianStep = medianStep(group.benchmark.driftsmargin.comparison).kind === 'exists';
  const drillDown = drillDownSubject(subject, group);
  return (
    <AnalysisUrlProvider href={href} medianStep={hasMedianStep}>
      <PeerChangeCommit
        href={href}
        count={group.analysisCount}
        bandLabel={bandFactors(state.band)}
        medianStep={hasMedianStep}
        renderId={crypto.randomUUID()}
      />
      <TabLinks active={view.fane} />
      <section aria-labelledby={PANEL_HEADING_ID} className="px-gutter-phone pt-6 md:px-gutter-desktop md:pt-8">
        <h2 id={PANEL_HEADING_ID} tabIndex={-1} className="m-0 text-xl">
          {t(`analysis.question.${view.fane}`, { selskap: displayName(subject) })}
        </h2>
        <PeerChangeAlert />
        <PendingBody>
          {view.fane === 'oversikt' && explanation !== null ? (
            <Oversikt
              group={group}
              subject={oversiktSubject(subject)}
              provenance={{
                hero: profitProvenance(drillDown, group.benchmark.driftsmargin),
                capital: largestCapitalProvenance(drillDown, group.documentBenchmark),
              }}
              explanation={explanation}
            />
          ) : null}
          {peers !== null ? (
            <PeerList
              rows={peers.rows}
              counts={group.counts}
              emptyReason={group.emptyReason}
              filingYear={group.filingYear}
              valuta={group.valuta}
              unstatedField={group.unstatedField}
              state={state}
              steps={peers.steps}
              analysisCount={group.analysisCount}
              excludedCount={group.excludedInGroup.length}
            />
          ) : null}
          {view.fane === 'nokkeltall' ? (
            <KeyFigureTable
              benchmark={group.benchmark}
              turnoverBenchmark={group.turnoverBenchmark}
              documentBenchmark={group.documentBenchmark}
              waterfall={group.waterfall}
              companyName={subject.navn ?? formatOrgnr(subject.orgnr)}
              smaaForetak={group.smaaForetak}
              filingYear={group.filingYear}
              provenance={tableProvenance(drillDown, group.benchmark, group.documentBenchmark)}
              waterfallProvenance={waterfallProvenance(drillDown, group.waterfall, group.waterfallFacts)}
            />
          ) : null}
          {view.fane === 'verdi' ? (
            <VerdiPanel
              wire={verdiShown(subject, group)}
              provenance={verdiProvenance(drillDown, group.benchmark, group.documentBenchmark)}
            />
          ) : null}
        </PendingBody>
      </section>
    </AnalysisUrlProvider>
  );
}

/** The uncovered and non-AS states: a State block, the subject's own API figures, a way on. No peers. */
function OwnFigures({
  subject,
  kicker,
  body,
}: {
  readonly subject: Subject;
  readonly kicker: string;
  readonly body: string;
}) {
  if (subject.filing === null) return null;
  return (
    <div className="px-gutter-phone pt-6 md:px-gutter-desktop md:pt-8">
      <StateBlock kicker={kicker}>
        <p className="m-0">{body}</p>
      </StateBlock>
      <ApiFigures filing={subject.filing} />
      <SearchAgain />
    </div>
  );
}

export async function AnalysisPage({
  segments,
  searchParams,
}: {
  readonly segments: Segments;
  readonly searchParams: SearchParams;
}) {
  const { parsed, subject, group, standardGroup, view } = await resolve(segments, searchParams);
  // The layout has already answered 404 for both; this keeps the types honest.
  if (parsed.kind !== 'analysis' || subject === null) notFound();
  if (view.redirect !== null) redirect(view.redirect);
  // Read before the Suspense boundary, like the subject and the candidates.
  const coverage = view.state === 'uncovered' ? await uncoveredCoverage() : '';
  const explanation =
    view.state === 'covered' && view.fane === 'oversikt' ? await explanationShown(subject, parsed.state, standardGroup()) : null;
  return (
    <Suspense fallback={<AnalysisLoading />}>
      <AnalysisBody subject={subject} state={parsed.state} view={view} group={group} coverage={coverage} explanation={explanation} />
    </Suspense>
  );
}

function AnalysisBody({
  subject,
  state,
  view,
  group,
  coverage,
  explanation,
}: {
  readonly subject: Subject;
  readonly state: AnalysisState;
  readonly view: AnalysisView;
  readonly group: ShownGroup | null;
  /** The covered industries, for the uncovered statement; "" in every other state. */
  readonly coverage: string;
  /** The explanation card's view on a covered Oversikt; null otherwise. */
  readonly explanation: ExplanationCardView | null;
}) {
  const coveredGroup = view.state === 'covered' ? group : null;

  return (
    <main id="innhold" className="flex-1">
      <CompanyHeader
        subject={subject}
        peerCount={coveredGroup?.analysisCount}
        widened={coveredGroup !== null && state.band !== DEFAULT_BAND}
      />
      <SettingsNotice show={view.notice} median={view.medianNotice} />
      {coveredGroup !== null ? (
        <Covered subject={subject} state={state} view={view} group={coveredGroup} explanation={explanation} />
      ) : null}
      {view.state === 'uncovered' ? (
        <OwnFigures
          subject={subject}
          kicker={t('analysis.uncovered.kicker')}
          body={t('analysis.uncovered.body', { bransje: uncoveredIndustry(subject), industry: coverage })}
        />
      ) : null}
      {view.state === 'non-as' ? (
        <OwnFigures subject={subject} kicker={t('analysis.nonAs.kicker')} body={t('analysis.nonAs.body')} />
      ) : null}
      {view.state === 'no-filing' ? (
        <div className="px-gutter-phone pt-6 md:px-gutter-desktop md:pt-8">
          <StateBlock>
            <p className="m-0">{t('analysis.noFiling')}</p>
          </StateBlock>
        </div>
      ) : null}
    </main>
  );
}
