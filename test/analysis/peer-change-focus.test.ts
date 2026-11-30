// Where focus goes after a reset commits (Story 4.4, review R7): to the
// explanation card's heading after the card's own "Tilbakestill", or to the
// panel's h2 when the card is not on the page; after any other reset to the
// panel's h2. A stand-in document holds the ids present.
import { describe, expect, it } from 'vitest';
import { EXPLANATION_HEADING_ID, PANEL_HEADING_ID } from '../../src/analysis/view.ts';
import { focusTarget } from '../../src/components/analysis/peer-change.tsx';

/** A document holding an element for each id in `ids`, each element its id. */
function doc(ids: readonly string[]) {
  return {
    getElementById: (id: string) => (ids.includes(id) ? ({ id } as unknown as HTMLElement) : null),
    querySelectorAll: () => [] as unknown as NodeListOf<HTMLElement>,
  } as unknown as Pick<Document, 'getElementById' | 'querySelectorAll'>;
}

describe('focusTarget after a reset', () => {
  it('a reset from the card focuses the card heading when it is on the page', () => {
    expect(focusTarget({ kind: 'reset', focus: 'explanation' }, doc([EXPLANATION_HEADING_ID, PANEL_HEADING_ID]))?.id).toBe(EXPLANATION_HEADING_ID);
  });

  it('a reset from the card falls back to the panel h2 when the card is not on the page', () => {
    expect(focusTarget({ kind: 'reset', focus: 'explanation' }, doc([PANEL_HEADING_ID]))?.id).toBe(PANEL_HEADING_ID);
  });

  it('any other reset focuses the panel h2', () => {
    expect(focusTarget({ kind: 'reset' }, doc([EXPLANATION_HEADING_ID, PANEL_HEADING_ID]))?.id).toBe(PANEL_HEADING_ID);
  });
});
