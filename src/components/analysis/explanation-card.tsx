// Oversikt's explanation card (Story 4.4; FR-52; AD-7, AD-13; UX-DR6, 14,
// 33, 52; EXPERIENCE.md "Explanation card", "AI marking (✦)"): full width on
// the 12-column grid, its kicker "Forklaring" as the card's h3, which a
// reset from the card focuses (`tabIndex -1`).
//
// A server component. The view (src/analysis/explanation-card.ts) arrives
// as text and link targets only: no template, slot id, digest or analysis
// reaches the page. The one client part is the text's "Les mer" toggle
// (explanation-text.tsx).
//
// - A shown text: ✦ before the kicker, the text with each number a link to
//   where the page shows it (decision 5), "Les mer", and the source line
//   with the visible key "✦ KI-generert". Every ✦ is `aria-hidden`, so
//   "KI-generert" is read once for the card (decision 9); no ✦ is on a
//   number or inside a link.
// - Otherwise one slate sentence (`cardSentence`), and on an adjusted group
//   "Tilbakestill" inside it, the peer-change provider's reset, which keeps
//   `andel` and `multippel` and then focuses this card's heading.
// - In every state, last, the note about the subject's absent document
//   figures when the default analysis has one (Story 5.5a, decision 1): its
//   own paragraph, after the model's text and its source line, so it is
//   never read as the model's; no ✦ and no link.
import { cardSentence, type ExplanationCardView, type FigureLink } from '@/analysis/explanation-card';
import { rowFragment } from '@/analysis/key-figure-rows';
import type { AnalysisTarget } from '@/analysis/peer-change';
import { EXPLANATION_HEADING_ID } from '@/analysis/view';
import { t, tParts } from '@/messages';
import { AiMark } from './ai-mark';
import { AnalysisLink } from './analysis-link';
import { ExplanationText } from './explanation-text';
import { HERO_PROVENANCE_ID } from './oversikt-hero';
import { PeerChangeLink } from './peer-action';
import { triggerId } from './provenance-ids';
import { CAPITAL_PROVENANCE_ID } from './small-card';

/** Where a number's link goes and which element it focuses there. */
function linkTarget(link: FigureLink): { readonly target: AnalysisTarget; readonly fragment?: string } {
  switch (link.kind) {
    case 'hero':
      return { target: { fane: 'oversikt' }, fragment: triggerId(HERO_PROVENANCE_ID) };
    case 'capital':
      return { target: { fane: 'oversikt' }, fragment: triggerId(CAPITAL_PROVENANCE_ID) };
    case 'row':
      return { target: { fane: 'nokkeltall' }, fragment: rowFragment(link.figure) };
    case 'peers':
      // A tab change focuses the panel's h2 (UX-DR66).
      return { target: { fane: 'peers' } };
  }
}

export function ExplanationCard({ view }: { readonly view: ExplanationCardView }) {
  const sentence = cardSentence(view);
  return (
    <section
      aria-labelledby={EXPLANATION_HEADING_ID}
      data-testid="card-explanation"
      data-state={view.kind}
      className="min-w-0 rounded-lg border border-divider p-card-padding-phone md:col-span-12 md:p-card-padding"
    >
      <h3 id={EXPLANATION_HEADING_ID} tabIndex={-1} className="m-0 font-sans text-[11px] font-semibold tracking-[0.06em] text-slate uppercase">
        {view.kind === 'shown' ? <AiMark /> : null}
        {t('explanation.card.kicker')}
      </h3>
      {view.kind === 'shown' ? (
        <>
          <ExplanationText more={t('explanation.card.more')} less={t('explanation.card.less')}>
            {view.parts.map((part, i) => {
              if (part.link === null) return part.text;
              const { target, fragment } = linkTarget(part.link);
              return (
                // The position is the key: the text is static per render.
                <AnalysisLink key={i} target={target} fragment={fragment} className="figure underline underline-offset-2" data-card="figure-link">
                  {part.text}
                </AnalysisLink>
              );
            })}
          </ExplanationText>
          <p className="m-0 mt-2 text-[13px] text-slate" data-card="source">
            <span className="font-semibold whitespace-nowrap">
              <AiMark />
              {t('explanation.card.aiKey')}
            </span>{' '}
            {t('explanation.card.source')}
          </p>
        </>
      ) : (
        <p className="m-0 mt-2 text-slate" data-card="empty">
          {view.kind === 'adjusted'
            ? tParts('explanation.card.adjusted', {
                tilbakestill: (
                  <PeerChangeLink key="reset" change={{ kind: 'reset', focus: 'explanation' }} testId="explanation-reset">
                    {t('explanation.card.reset')}
                  </PeerChangeLink>
                ),
              })
            : sentence}
        </p>
      )}
      {view.note !== null ? (
        <p className="m-0 mt-2 text-slate" data-card="note">
          {view.note}
        </p>
      ) : null}
    </section>
  );
}
