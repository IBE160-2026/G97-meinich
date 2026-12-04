'use client';
// "Vis alle {n}" under the desktop peer table (Story 5.8; EXPERIENCE.md
// "Peer list"). The server renders every row, in the list's order (revenue
// descending, orgnr ascending), and marks with `data-rest` the rows past the
// shown set: the first DESKTOP_ROWS and every excluded row. Until the button
// is pressed, this wrapper hides the marked rows with CSS
// (`[data-rest-hidden] tr[data-rest]` in globals.css), so the order, the
// HTML and the payload stay as they were; pressing it shows them in place
// and moves focus to the name link of the first row it revealed, and the
// button goes, since there is nothing more to show.
//
// The open state is the peer-change provider's `showAllBand`, shared with
// the phone cards' toggle (show-all-toggle.tsx): it stays open across
// exclude and restore and closes when the band changes; PeerList keys this
// wrapper by the band as well. Without the provider (a component test) it
// is local. Never in the URL or storage. It imports no engine module and
// formats nothing: the label comes from the server.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Band } from '@/url/analysis-state';
import { usePeerChange } from './peer-change';

export function TableShowAll({
  band,
  label,
  controls,
  hasRest,
  children,
}: {
  /** The band the table was rendered at: it is open only at the band it was opened at. */
  readonly band: Band;
  /** The button's text, "Vis alle {n}". */
  readonly label: string;
  /** The id of the table's scroll region, which the button controls. */
  readonly controls: string;
  /** Whether any row is marked `data-rest`; without one there is no button. */
  readonly hasRest: boolean;
  /** The table, its rest rows marked. */
  readonly children: ReactNode;
}) {
  const peerChange = usePeerChange();
  const [localOpen, setLocalOpen] = useState(false);
  const open = peerChange === null ? localOpen : peerChange.showAllBand === band;
  // Focus moves to the first revealed row only when the button was pressed,
  // not when the table is drawn open again after a change.
  const pressed = useRef(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open || !pressed.current) return;
    pressed.current = false;
    box.current?.querySelector<HTMLElement>('tr[data-rest] a')?.focus();
  }, [open]);

  const show = () => {
    pressed.current = true;
    if (peerChange === null) setLocalOpen(true);
    else peerChange.openShowAll(band);
  };

  return (
    <div ref={box} data-rest-hidden={open || !hasRest ? undefined : ''} data-testid="peer-table">
      {children}
      {open || !hasRest ? null : (
        <button
          type="button"
          aria-expanded={false}
          aria-controls={controls}
          onClick={show}
          className="mt-2 hidden min-h-11 items-center rounded-md px-1 text-link underline md:inline-flex"
        >
          {label}
        </button>
      )}
    </div>
  );
}
