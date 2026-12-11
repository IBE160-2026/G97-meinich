'use client';
// The phone's peer cards and their "Vis alle {n}" (Stories 2.7, 5.9;
// EXPERIENCE.md "Responsive"; FR-17). Every card arrives as display strings
// (PeerDisplayRow and the card labels, all from the server) and is drawn
// here, in one list in the list's order, with the PeerCard markup. Until the
// button is pressed only the first PHONE_CARDS cards and every excluded card
// are drawn (`isRest` in list-limits.ts, the desktop table's rule), so an
// excluded peer never vanishes behind "Vis alle"; the rest are not in the
// HTML, because rendering them up front doubled a large group's page
// (Story 2.7). Pressing the button draws them in place, moves focus to the
// first card it revealed, and the button goes, since there is nothing more
// to show. Without a hidden card there is no button. This module imports no
// engine module and formats nothing.
//
// Story 2.8 (Story 2.7 triage row 14): the open state lives in the
// peer-change provider in the layout, as the band it was opened at, so it
// does not depend on whether Next.js keeps the page's state across a
// navigation. It stays open across exclude and restore, so focus can stay
// on the pressed button in a revealed card, and closes when the band
// changes; PeerList also keys the list by the band. Restoring an excluded
// card past the first PHONE_CARDS opens it first (`openOnRestore`), so the
// card stays in place (Story 5.9). Without the provider (a component test)
// it is local. Never in the URL or storage.
import { useEffect, useRef, useState } from 'react';
import type { PeerDisplayRow } from '@/analysis/peer-rows';
import type { Band } from '@/url/analysis-state';
import { isRest, PHONE_CARDS } from './list-limits';
import { CARD_LIST_CLASS, PeerCard, type PeerCardLabels } from './peer-card';
import { usePeerChange } from './peer-change';

export function ShowAllToggle({
  listId,
  label,
  rows,
  labels,
  band,
  capReached,
}: {
  /** The card list's id, unique on the page; the button controls it. */
  readonly listId: string;
  /** The button's text, "Vis alle {n}". */
  readonly label: string;
  /** Every card, in the list's order, excluded peers marked. */
  readonly rows: readonly PeerDisplayRow[];
  readonly labels: PeerCardLabels;
  /** The band the list was rendered at: it is open only at the band it was opened at. */
  readonly band: Band;
  /** The URL holds MAX_EKSKL exclusions (peer-action.tsx). */
  readonly capReached: boolean;
}) {
  const peerChange = usePeerChange();
  const [localOpen, setLocalOpen] = useState(false);
  const open = peerChange === null ? localOpen : peerChange.showAllBand === band;
  // The first card "Vis alle" reveals, or -1 when every card is shown anyway.
  const firstRest = rows.findIndex((row, index) => isRest(row, index, PHONE_CARDS));
  // Focus moves to the first revealed card only when the button was pressed,
  // not when the list is drawn open again after a change.
  const pressed = useRef(false);
  const list = useRef<HTMLUListElement>(null);

  useEffect(() => {
    if (!open || !pressed.current) return;
    pressed.current = false;
    list.current?.querySelector<HTMLElement>('p[tabindex="-1"]')?.focus();
  }, [open]);

  const show = () => {
    pressed.current = true;
    if (peerChange === null) setLocalOpen(true);
    else peerChange.openShowAll(band);
  };

  return (
    <>
      <ul id={listId} ref={list} className={CARD_LIST_CLASS}>
        {rows.map((row, index) =>
          // The position is the key, so a card keeps its element when the rest are drawn around it.
          open || !isRest(row, index, PHONE_CARDS) ? (
            <PeerCard
              key={index}
              row={row}
              labels={labels}
              first={index === firstRest}
              capReached={capReached}
              openOnRestore={row.excluded && index >= PHONE_CARDS ? band : null}
            />
          ) : null,
        )}
      </ul>
      {open || firstRest === -1 ? null : (
        <button
          type="button"
          aria-expanded={false}
          aria-controls={listId}
          onClick={show}
          className="mt-2 inline-flex min-h-11 items-center rounded-md px-1 text-link underline"
        >
          {label}
        </button>
      )}
    </>
  );
}
