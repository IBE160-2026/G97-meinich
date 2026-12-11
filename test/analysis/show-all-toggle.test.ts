// "Vis alle {n}" across peer-group changes (Story 2.8; Story 2.7 triage row
// 14). The open state is the band it was opened at, held by the
// peer-change provider in the layout: drawn open
// again after an exclude or a restore at the same band, closed at another
// band. PeerList keys the toggle by the band as well
// (test/analysis/peer-list.test.ts).
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { PeerDisplayRow } from '../../src/analysis/peer-rows.ts';
import { PeerChangeContext, type PeerChangeValue } from '../../src/components/analysis/peer-change.tsx';
import { PHONE_CARDS } from '../../src/components/analysis/list-limits.ts';
import { ShowAllToggle } from '../../src/components/analysis/show-all-toggle.tsx';
import type { Band } from '../../src/url/analysis-state.ts';

const row = (i: number): PeerDisplayRow => ({
  orgnr: `9000000${String(i).padStart(2, '0')}`,
  excluded: i === 1 || i === 9,
  href: `/analyse/9000000${String(i).padStart(2, '0')}`,
  navn: `P${i} AS`,
  omsetning: '1,0 mill. kr',
  driftsmargin: '1,0 %',
  hvorforMed: 'Samme bransje',
});

// Eleven cards: two excluded, one among the first PHONE_CARDS and one past them.
const ROWS = Array.from({ length: 11 }, (_, i) => row(i));

const labels = {
  omsetning: 'Omsetning',
  driftsmargin: 'Driftsmargin',
  reason: 'Hvorfor med',
  excluded: 'Ekskludert',
};

function provider(showAllBand: Band | null): PeerChangeValue {
  const noop = () => undefined;
  return {
    isPending: false,
    failed: false,
    change: noop,
    commit: noop,
    hasChangeInFlight: () => false,
    fail: noop,
    showAllBand,
    openShowAll: noop,
  };
}

function render(showAllBand: Band | null, band: Band): string {
  const toggle = createElement(ShowAllToggle, { listId: 'flere', label: 'Vis alle 11', rows: ROWS, labels, band, capReached: false });
  return renderToString(createElement(PeerChangeContext.Provider, { value: provider(showAllBand) }, toggle));
}

const names = (html: string) => [...html.matchAll(/data-peer-link=""[^>]*>([^<]*)<\/a>/g)].map((m) => m[1]);

describe('ShowAllToggle across peer-group changes', () => {
  it('is drawn open when the provider says it was opened at this band: an exclude or restore keeps it open', () => {
    const html = render(1, 1);
    expect(html.match(/data-testid="peer-card"/g)).toHaveLength(ROWS.length);
    expect(names(html)).toEqual(ROWS.map((r) => r.navn));
    expect(html).not.toContain('aria-controls="flere"');
    // An excluded peer's card keeps its restore action.
    expect(html).toContain('data-peer-action="900000001"');
    // Focus goes to the first card that was hidden: the first past PHONE_CARDS that is not excluded.
    expect(html.match(/<p tabindex="-1">/g)).toHaveLength(1);
    expect(html).toMatch(new RegExp(`<p tabindex="-1"><a data-peer-link=""[^>]*>P${PHONE_CARDS} AS</a>`));
  });

  // Story 5.9 (FR-17): closed, the first PHONE_CARDS cards and every excluded card, in the list's order.
  it('is closed at another band: a band change closes it', () => {
    const html = render(1, 2);
    expect(names(html)).toEqual(['P0 AS', 'P1 AS', 'P2 AS', 'P3 AS', 'P4 AS', 'P5 AS', 'P6 AS', 'P7 AS', 'P9 AS']);
    expect(html).toContain('aria-controls="flere"');
  });

  it('is closed until it is opened', () => {
    expect(render(null, 0)).toContain('aria-controls="flere"');
  });
});
