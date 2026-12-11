// What Oversikt's explanation card shows (Story 4.4; FR-52; AD-7, AD-13;
// UX-DR52): the stored text of the company's default analysis, or a fixed
// sentence saying why there is none. Pure: the stored row and the default
// analysis come in, a view goes out, and nothing is generated.
//
// - A stored row is shown only when the figure test (its first checks are
//   the row's status, the analysis, the dataset and the digest: AD-13) and
//   then the phrase test pass against the default analysis computed now.
//   Both run unchanged; a row either refuses is withheld with that reason.
// - The default analysis is band 0 with no `ekskl` (`defaultAnalysis`). On
//   an adjusted group (any exclusion or another band) the text is hidden,
//   and the card says the explanation belongs to the standard group only
//   when the standard group has a text that would be shown (decision 3);
//   otherwise it says what it would say on the standard group.
// - A default analysis that names no gap and no strength has its own
//   sentence (`nothing`, decision 4), whatever the row: `pnpm explain`
//   never writes a text for one.
// - The filled text is cut into parts (`fillParts`, which upper-cases a slot
//   that opens a sentence), each number with where the page shows it
//   (decision 5's table, `slotLink`). Only the parts' text and links leave
//   this module: no slot id, template, digest or analysis.
// - On the `full` dataset (`pnpm seed:full`) no explanation is exported or
//   loaded, so the card says the texts are written for the demo data only
//   (`fullDataset`, Story 5.7, decision 2), after `nothing`, which needs no
//   stored text. The loaded tag is read with the row, whether or not there
//   is one (src/server/analysis.ts, EXPLANATION_SQL).
// - The note about the subject's absent document figures is the card's own
//   (Story 5.5a, decision 1): every state carries the default analysis's
//   note (`ExplanationAnalysis.note`), or null with none or no analysis. It
//   is a fact about the subject's own filing, the same for every group, so it
//   stands in an adjusted group's card too. No model writes it, and the
//   figure test refuses a template that does, so it is shown once.
import { fillParts } from '../explanation/template.ts';
import { figureTest, type FigureTestReason, type StoredTemplate } from '../explanation/figure-test.ts';
import { phraseTest, type PhraseTestReason } from '../explanation/phrase-test.ts';
import {
  COUNT_SLOT,
  WORKING_CAPITAL,
  YEAR_SLOT,
  namesSomething,
  type ExplanationAnalysis,
} from './explanation-payload.ts';
import { log } from '../logger.ts';
import { t } from '../messages/index.ts';
import { KEY_FIGURE_ROWS, type FigureKey } from './key-figure-rows.ts';

/** A loaded dataset's tag. */
export type DatasetTag = 'demo' | 'full';

/** The company's full-run stored row, and the tag of the dataset loaded now (null: no seed is loaded). */
export type StoredExplanation = { readonly row: StoredTemplate; readonly loadedDataset: DatasetTag | null };

/** Why a stored row is not shown: the first check that refused it. */
export type WithheldReason = FigureTestReason | PhraseTestReason;

/**
 * Where a number in the text links to (decision 5): the Oversikt hero's or
 * "Største kapitalgap"'s "Hvordan er dette regnet?", the figure's
 * Nøkkeltall row, or the Peers tab.
 */
export type FigureLink =
  | { readonly kind: 'hero' }
  | { readonly kind: 'capital' }
  | { readonly kind: 'row'; readonly figure: FigureKey }
  | { readonly kind: 'peers' };

/** One piece of the shown text: words, or a slot's text, with its link or none. */
export type CardPart = { readonly text: string; readonly link: FigureLink | null };

export type ExplanationCardView = (
  | { readonly kind: 'shown'; readonly parts: readonly CardPart[] }
  /** The group is adjusted, and the standard group has a text that would be shown. */
  | { readonly kind: 'adjusted' }
  /** No stored full-run row (a stored row beside an empty standard group is withheld as no_analysis). */
  | { readonly kind: 'none' }
  /** The default analysis names no gap and no strength. */
  | { readonly kind: 'nothing' }
  /** The `full` dataset is loaded: it holds no explanation (Story 5.7, decision 2). */
  | { readonly kind: 'fullDataset' }
  /** A stored row a check refused: the no-text sentence, and the reason logged. */
  | { readonly kind: 'withheld'; readonly reason: WithheldReason }
) & {
  /** The default analysis's note, shown by the card itself in every state; null without one or with no analysis. */
  readonly note: string | null;
};

const isFigureKey = (key: string): key is FigureKey => Object.hasOwn(KEY_FIGURE_ROWS, key);

/**
 * Where slot `id` links, by decision 5's table:
 * - `driftsmargin.gap`: the hero's drill-down trigger;
 * - a capital `gap` at rank 1: "Største kapitalgap"'s trigger; at rank 2–3
 *   the figure's Nøkkeltall row, and none for the working-capital total,
 *   which no row shows at full convergence;
 * - `egen`, `median`, `beste`, `plassering`: the figure's Nøkkeltall row;
 * - `antall`: the Peers tab;
 * - `aar`, `retning`, `rang`: none (a year, words). The note is no slot (Story 5.5a).
 * Throws on an id the analysis's payload does not name: the figure test has
 * already refused a template with one.
 */
export function slotLink(id: string, analysis: ExplanationAnalysis): FigureLink | null {
  if (id === YEAR_SLOT) return null;
  if (id === COUNT_SLOT) return { kind: 'peers' };
  const [figure = '', field = ''] = id.split('.');
  switch (field) {
    case 'retning':
    case 'rang':
      return null;
    case 'gap': {
      const { profit_gaps_per_year: profit, capital_gaps_one_off: capital } = analysis.payload;
      if (profit.some((item) => item.slots.some((slot) => slot.id === id))) return { kind: 'hero' };
      const rank = capital.findIndex((item) => item.slots.some((slot) => slot.id === id)) + 1;
      if (rank === 0) throw new Error(`the payload names no gap ${id}`);
      if (rank === 1) return { kind: 'capital' };
      if (figure === WORKING_CAPITAL) return null;
      if (!isFigureKey(figure)) throw new Error(`no key-figure row for ${id}`);
      return { kind: 'row', figure };
    }
    case 'egen':
    case 'median':
    case 'beste':
    case 'plassering':
      if (!isFigureKey(figure)) throw new Error(`no key-figure row for ${id}`);
      return { kind: 'row', figure };
    default:
      throw new Error(`no link rule for ${id}`);
  }
}

/** The tag that is not `tag`: with no dataset loaded, no tag equals the row's. */
const otherTag = (tag: DatasetTag): DatasetTag => (tag === 'demo' ? 'full' : 'demo');

type Checked = { readonly kind: 'none' } | { readonly kind: 'withheld'; readonly reason: WithheldReason } | { readonly kind: 'pass'; readonly parts: CardPart[] };

/** The stored row against the default analysis: none, the first refusal, or the filled text. */
function checked(stored: StoredExplanation | null, analysis: ExplanationAnalysis | null): Checked {
  if (stored === null) return { kind: 'none' };
  const { row, loadedDataset } = stored;
  // With no dataset loaded, the figure test gets the tag the row does not carry, so it refuses the row
  // as dataset_mismatch at that check's own place in its order.
  const figures = figureTest(row, analysis, loadedDataset ?? otherTag(row.dataset));
  if (figures.kind === 'fail') return { kind: 'withheld', reason: figures.reason };
  // The figure test passed, so there is an analysis and a template.
  if (analysis === null || row.template === null) throw new Error('the figure test passed a row with no analysis or text');
  const phrases = phraseTest(row, analysis);
  if (phrases.kind === 'fail') return { kind: 'withheld', reason: phrases.reason };
  const parts = fillParts(row.template, analysis.slots).map(
    (part): CardPart => (part.kind === 'text' ? { text: part.text, link: null } : { text: part.text, link: slotLink(part.id, analysis) }),
  );
  return { kind: 'pass', parts };
}

/**
 * The card's view. `analysis` is the company's default analysis now (null
 * when its standard group is empty); `adjusted` whether the page shows
 * another group (`!isStandardGroup`).
 */
export function explanationCard({
  stored,
  loadedDataset,
  analysis,
  adjusted,
}: {
  readonly stored: StoredExplanation | null;
  /** The tag of the dataset loaded now, read whether or not the company has a row (null: no seed is loaded). */
  readonly loadedDataset: DatasetTag | null;
  readonly analysis: ExplanationAnalysis | null;
  readonly adjusted: boolean;
}): ExplanationCardView {
  const note = analysis?.note ?? null;
  if (analysis !== null && !namesSomething(analysis.payload)) return { kind: 'nothing', note };
  if (loadedDataset === 'full') return { kind: 'fullDataset', note };
  const result = checked(stored, analysis);
  switch (result.kind) {
    case 'none':
      return { kind: 'none', note };
    case 'withheld':
      return { kind: 'withheld', reason: result.reason, note };
    case 'pass':
      return adjusted ? { kind: 'adjusted', note } : { kind: 'shown', parts: result.parts, note };
  }
}

/** The sentence a card without a shown text reads (UX-DR52, decision 4); null for a shown text. */
export function cardSentence(view: ExplanationCardView): string | null {
  switch (view.kind) {
    case 'shown':
      return null;
    case 'adjusted':
      return t('explanation.card.adjusted', { tilbakestill: t('explanation.card.reset') });
    case 'none':
    case 'withheld':
      return t('explanation.card.noText');
    case 'nothing':
      return t('explanation.card.nothing');
    case 'fullDataset':
      return t('explanation.card.fullDataset');
  }
}

/**
 * The card's view as the page builds it: `explanationCard`, and for a
 * withheld row one log line with its reason (no silent fallback). The line
 * names no company: the event and the reason only.
 */
export function explanationCardView(input: Parameters<typeof explanationCard>[0]): ExplanationCardView {
  const view = explanationCard(input);
  if (view.kind === 'withheld') log('warn', 'analysis.explanationWithheld', { reason: view.reason });
  return view;
}
