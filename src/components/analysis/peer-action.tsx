'use client';
// The Peers tab's change controls (Story 2.8; FR-17, FR-18): the row action
// "Ekskluder {Navn}" / "Ta med igjen {Navn}", and the one-off actions
// "Tilbakestill til standard", "Utvid størrelsesintervallet" and "Tilbake
// til standard (0,5–2×)". Each asks the peer-change provider for a change,
// which pushes the URL `serialize` writes for the latest requested state.
//
// The row action is a button whose visible label is the verb and whose
// accessible name names the peer. It carries the peer's orgnr as
// `data-peer-action`, so after the change commits the provider can put
// focus back on the same peer's button (AD-4 as amended on 2026-11-13: a
// group member's orgnr may reach the page). It is never disabled while a
// change is pending: a second press builds on the first.
//
// Story 2.10 (FR-17): at MAX_EKSKL exclusions every "Ekskluder" is
// `aria-disabled="true"`, never `disabled`, so it stays focusable and its
// reason can be read: `aria-describedby` points at the cap text, which the
// list renders once with EXCLUSION_CAP_ID. A press then does nothing, and
// the provider refuses an exclude at the cap as well, also one pressed while
// the 20th is in flight, before the page shows the cap; "Ta med igjen" is
// never disabled.
//
// Story 5.8 (the desktop table) and Story 5.9 (the phone cards): each list
// hides the rows past its first ones until "Vis alle {n}", but always shows
// an excluded row. Restoring a peer whose row would then be hidden
// (`openOnRestore`, its band) first opens "Vis alle" at that band, so the
// row stays in place and focus stays on its button, as for every other
// restore.
//
// The one-off actions are links to the URL of the same change, built by the
// URL hook (Story 3.5: on the page's state with the live share and
// multiple), so they work without JavaScript; with it, a click is the same
// soft navigation as every other change.
import type { MouseEvent, ReactNode } from 'react';
import { t } from '@/messages';
import type { Band } from '@/url/analysis-state';
import { useAnalysisUrl } from './analysis-url';
import { usePeerChange, type PeerChange } from './peer-change';

/** The id of the cap text, rendered once on the Peers tab, that every capped "Ekskluder" is described by. */
export const EXCLUSION_CAP_ID = 'ekskluderingsgrense';

export function PeerAction({
  orgnr,
  navn,
  excluded,
  capReached,
  openOnRestore = null,
}: {
  readonly orgnr: string;
  /** The peer's name as the row shows it. */
  readonly navn: string;
  readonly excluded: boolean;
  /** The URL holds MAX_EKSKL exclusions: "Ekskluder" is aria-disabled. */
  readonly capReached: boolean;
  /** The band at which a restore opens "Vis alle", or null (Stories 5.8, 5.9). */
  readonly openOnRestore?: Band | null;
}) {
  const peerChange = usePeerChange();
  const capped = capReached && !excluded;
  return (
    <button
      type="button"
      data-peer-action={orgnr}
      aria-label={excluded ? t('peers.action.restoreName', { navn }) : t('peers.action.excludeName', { navn })}
      aria-disabled={capped ? 'true' : undefined}
      aria-describedby={capped ? EXCLUSION_CAP_ID : undefined}
      onClick={() => {
        // At the cap a press does nothing; the provider refuses it too.
        if (capped) return;
        if (excluded && openOnRestore !== null) peerChange?.openShowAll(openOnRestore);
        peerChange?.change(excluded ? { kind: 'restore', orgnr, navn } : { kind: 'exclude', orgnr, navn });
      }}
      className="inline-flex min-h-11 min-w-6 items-center px-1 whitespace-nowrap text-link underline aria-disabled:cursor-not-allowed aria-disabled:text-slate aria-disabled:no-underline md:min-h-6"
    >
      {excluded ? t('peers.action.restore') : t('peers.action.exclude')}
    </button>
  );
}

export function PeerChangeLink({
  change,
  children,
  testId,
}: {
  readonly change: PeerChange;
  readonly children: ReactNode;
  readonly testId?: string;
}) {
  const peerChange = usePeerChange();
  // The URL of this change, for a click without JavaScript.
  const href = useAnalysisUrl().hrefFor({ change });
  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (peerChange === null || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    peerChange.change(change);
  };
  return (
    <a href={href} onClick={onClick} className="inline-flex min-h-11 items-center md:min-h-6" data-testid={testId}>
      {children}
    </a>
  );
}
