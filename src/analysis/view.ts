// Which state an analysis URL opens in (Story 1.6b; FR-2, FR-3, FR-4,
// FR-69; EXPERIENCE.md "State Patterns", "Invalid URL state"). Pure: the
// subject as read from the database and the parsed URL in, the state, any
// redirect, the effective tab, the notice flag and the page title out. The
// pages and the layout only carry out what this decides.
//
//   invalid orgnr                     → 404 with the front page (layout)
//   valid orgnr, not in the database  → 404 with the not-found state (layout)
//   no SELSKAP filing                 → bare path is the result; a tab redirects to it
//   filing, industry not covered      → bare path is the result; a tab redirects to it
//   filing, covered, not an AS        → bare path is the result; a tab redirects to it
//                                       (Story 1.7: it can never have peers in v1)
//   filing, covered, an AS            → bare path redirects to Oversikt; a tab renders
//                                       (Story 3.5: Verdi too)
//
// Every redirect keeps the query. With no fallback it is written
// canonically by `serialize`; when a value fell back, the query is kept as
// it came, so a fallback in the query is parsed again on the target and
// still shows the notice there. A fallback in the tab itself (an unknown
// tab, or verdi) is not carried: an uncovered or no-filing company has no
// tabs, so its redirect to the bare path drops the tab, and the target shows
// the notice only if its query has a fallback.
//
// Story 5.9 (L58): an orgnr segment with spaces ("813 235 552") redirects
// to the canonical orgnr, on every tab and on the bare path of a
// company with no tabs, so an analysis has one URL. The spaces are no
// fallback: the target shows no notice for them. A covered company's URL
// that also fell back (an unknown tab, a value in the query) is not
// redirected for its spaces: it renders with its notice, as the same URL
// without spaces does, since a redirect to the tab parsed would turn an
// unknown tab into Oversikt and lose the notice. A company with no tabs
// redirects as above, the query as it came.
//
// Story 3.5: `urlContext` resolves `andel=median` with the engine's median
// step on driftsmargin for the peer group the URL names (its band and
// exclusions), so the token is kept exactly where the step exists. Story
// 5.4: where it is not, the median notice is shown instead of the
// invalid-settings notice (a peer change can lead there), and a redirect
// keeps the query as it came, as for any fallback.
import { medianStep } from '../engine/closable.ts';
import type { DocumentBasis } from '../engine/document-inputs.ts';
import { formatOrgnr } from '../engine/format.ts';
import type { BusinessType, Fingerprint } from '../engine/fingerprint.ts';
import { parseOre, type ApiKeyFiguresRow } from '../engine/inputs.ts';
import { PEER_LEGAL_FORM, type FunnelSubject } from '../engine/peers.ts';
import type { StoredDocumentFacts } from '../engine/provenance.ts';
import type { Comparison } from '../engine/types.ts';
import { t } from '../messages/index.ts';
import {
  defaultState,
  serialize,
  type Band,
  type Fane,
  type ParseContext,
  type ParseResult,
} from '../url/analysis-state.ts';

/**
 * For parsing only the path (which company, which tab), where no peer group
 * is at hand: the layout's 404 decision. Every `ekskl` item is accepted and
 * no median step exists; the page parses the query with `urlContext`, and
 * the client parses its base URL with the server's median step (Story 3.5,
 * src/analysis/peer-change.ts).
 */
export const PATH_CONTEXT: ParseContext = {
  isCandidate: () => true,
  medianStepExists: () => false,
};

/**
 * What `parse` is told about the subject's peer group on the page:
 * `isCandidate(peer, band)` asks whether `peer` is in the candidate pool
 * (funnel stages 1–3) at the band `parse` read from the same URL. A subject
 * with no pool (not covered, no filing, not an AS) passes a pool that is
 * always empty. `driftsmarginAt(band, ekskl)` is the subject's driftsmargin
 * compared with that group (the group at `band` minus `ekskl`), or null with
 * no group; `andel=median` is kept only where the engine's median step
 * exists on it (Story 3.5), and otherwise falls back to 50 with the notice.
 */
export function urlContext(
  poolAt: (band: Band) => ReadonlySet<string>,
  driftsmarginAt: (band: Band, ekskl: readonly string[]) => Comparison | null,
): ParseContext {
  return {
    isCandidate: (peer, band) => poolAt(band).has(peer),
    medianStepExists: ({ band, ekskl }) => {
      const comparison = driftsmarginAt(band, ekskl);
      return comparison !== null && medianStep(comparison).kind === 'exists';
    },
  };
}

/** The id of the analysis panel's heading, which a tab change focuses. */
export const PANEL_HEADING_ID = 'fane-tittel';

/** The id of the explanation card's heading on Oversikt, which a reset from the card focuses (Story 4.4). */
export const EXPLANATION_HEADING_ID = 'card-explanation';

/** The four tabs, in order (Story 3.5 opens Verdi). */
export const OPEN_FANER = ['oversikt', 'peers', 'nokkeltall', 'verdi'] as const satisfies readonly Fane[];
export type OpenFane = (typeof OPEN_FANER)[number];

/** The amounts of the subject's filing the header and the API figures read (src/engine/inputs.ts). */
export type SubjectKeyFigures = ApiKeyFiguresRow;

/** The subject's newest SELSKAP filing by filing_year: the benchmark-year filing. */
export type SubjectFiling = {
  readonly filingYear: number;
  readonly regnskapstype: string;
  /** ISO date, "YYYY-MM-DD". */
  readonly periodeFra: string;
  /** ISO date, "YYYY-MM-DD". */
  readonly periodeTil: string;
  readonly valuta: string | null;
  readonly regnskapsregler: string | null;
  readonly smaaForetak: boolean | null;
  readonly avviklingsregnskap: boolean | null;
  /** When step 1 read the filing from the register (AD-18). */
  readonly readAt: Date;
  /** The register's id of this filing (`register.filing.brreg_id`). */
  readonly brregId: bigint;
  readonly keyFigures: SubjectKeyFigures;
  /** The stored fingerprint for `filingYear` (Story 2.5); null when there is none. */
  readonly fingerprint: Fingerprint | null;
  /** The stored classification's type (Story 2.6); null when there is none, or the model abstained. */
  readonly classification: BusinessType | null;
  /**
   * Where the subject's document figures come from for `filingYear`, or why
   * none do (Story 2.9): the header's subline. It never changes the state:
   * a subject whose own document failed keeps its tabs and peer group
   * (FR-71), so `analysisView` does not read it.
   */
  readonly documentBasis: DocumentBasis;
  /**
   * When the year's document was read and its current column's stored
   * checks (Story 3.7): the provenance drill-down's data date and
   * data-quality line. Server only.
   */
  readonly documentFacts: StoredDocumentFacts;
};

/** One company as the analysis reads it: register.company, its coverage and its newest filing. */
export type Subject = {
  readonly orgnr: string;
  /** The current name; a company renamed between filings is one row by orgnr. */
  readonly navn: string | null;
  readonly organisasjonsform: string | null;
  readonly naeringskode1: string | null;
  readonly naeringskode1Beskrivelse: string | null;
  readonly kommune: string | null;
  /** Its naeringskode1 has a row in register.covered_industry. */
  readonly covered: boolean;
  /** Null when the company has no SELSKAP filing in the loaded data. */
  readonly filing: SubjectFiling | null;
};

export type AnalysisStateKind = 'covered' | 'uncovered' | 'non-as' | 'no-filing' | 'not-found' | 'invalid-orgnr';

export type AnalysisView = {
  readonly state: AnalysisStateKind;
  /** Where a 307 sends the request, or null when the URL renders as it is. */
  readonly redirect: string | null;
  /** The tab rendered and marked aria-current; null where there are no tabs. */
  readonly fane: OpenFane | null;
  /** Show "Noen innstillinger i lenken var ugyldige …" under the company header. */
  readonly notice: boolean;
  /** Show "«Til medianen for driftsmargin» gjelder ikke …" there (Story 5.4). */
  readonly medianNotice: boolean;
  readonly title: string;
};

/** Whether the subject can have a peer group: a filing, a covered industry, an AS. */
export function hasPeerGroup(subject: Subject): boolean {
  return subject.filing !== null && subject.covered && subject.organisasjonsform === PEER_LEGAL_FORM;
}

/** The subject's benchmark filing as the funnel reads it, or null without a filing. */
export function funnelSubject(subject: Subject): FunnelSubject | null {
  const filing = subject.filing;
  if (filing === null) return null;
  return {
    orgnr: subject.orgnr,
    naeringskode1: subject.naeringskode1,
    filingYear: filing.filingYear,
    sumDriftsinntekter: parseOre(filing.keyFigures.sum_driftsinntekter_ore),
    regnskapstype: filing.regnskapstype,
    periodeFra: filing.periodeFra,
    periodeTil: filing.periodeTil,
    valuta: filing.valuta,
    regnskapsregler: filing.regnskapsregler,
    smaaForetak: filing.smaaForetak,
    avviklingsregnskap: filing.avviklingsregnskap,
    fingerprint: filing.fingerprint,
    classification: filing.classification,
  };
}

/** The company as written in a title: its name, or its orgnr in groups of three. */
export function displayName(subject: Pick<Subject, 'orgnr' | 'navn'>): string {
  return subject.navn ?? formatOrgnr(subject.orgnr);
}

/**
 * Decides the state of one analysis request. `search` is the query as
 * requested ("" or "?…"); a redirect keeps it (see above).
 */
export function analysisView(subject: Subject | null, parsed: ParseResult, search: string): AnalysisView {
  const brand = t('shell.brand');
  if (parsed.kind !== 'analysis') {
    return { state: 'invalid-orgnr', redirect: null, fane: null, notice: false, medianNotice: false, title: brand };
  }
  if (subject === null) {
    return { state: 'not-found', redirect: null, fane: null, notice: false, medianNotice: false, title: brand };
  }
  const { state, invalidSettings, medianFallback, orgnrCompacted } = parsed;
  const query = search === '' || search.startsWith('?') ? search : `?${search}`;
  const fellBack = invalidSettings || medianFallback;
  const redirectTo = (fane: Fane | null): string =>
    fellBack ? serialize({ ...defaultState(state.orgnr), fane }) + query : serialize({ ...state, fane });

  // Precedence: no filing, then uncovered, then not an AS.
  if (!hasPeerGroup(subject)) {
    const kind = subject.filing === null ? 'no-filing' : !subject.covered ? 'uncovered' : 'non-as';
    if (state.fane !== null || orgnrCompacted) {
      return { state: kind, redirect: redirectTo(null), fane: null, notice: false, medianNotice: false, title: brand };
    }
    return {
      state: kind,
      redirect: null,
      fane: null,
      // No peer group here, so the median notice's "for denne peer-gruppen" would not be true:
      // the median fallback shows the generic notice (Story 5.4 review).
      notice: invalidSettings || medianFallback,
      medianNotice: false,
      title: t('analysis.title.company', { selskap: displayName(subject) }),
    };
  }

  if (state.fane === null || (orgnrCompacted && !fellBack)) {
    return {
      state: 'covered',
      redirect: redirectTo(state.fane ?? 'oversikt'),
      fane: null,
      notice: false,
      medianNotice: false,
      title: brand,
    };
  }
  const fane: OpenFane = state.fane;
  return {
    state: 'covered',
    redirect: null,
    fane,
    notice: invalidSettings,
    medianNotice: medianFallback,
    title: t('analysis.title.tab', { selskap: displayName(subject), fane: t(`tabs.${fane}`) }),
  };
}
