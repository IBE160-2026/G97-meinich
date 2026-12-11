// One phone card of the Peers tab (Stories 2.7, 2.8): name; revenue and
// driftsmargin; reason; the exclude or restore action. No basis and no flag
// in v1 (Story 5.2).
// Drawn by the phone's card list (show-all-toggle.tsx), the first cards and
// every excluded one at once and the rest on "Vis alle" (Story 5.9), all
// with the same markup. It takes every label as a string and imports no
// engine module; the action (peer-action.tsx) reads its own labels. The list's
// classes style the cards from the outside (CARD_LIST_CLASS), which keeps
// each card's markup short. An excluded peer's card stays, in slate, its
// name struck through and tagged "Ekskludert" (DESIGN.md "Peer list").
//
// Story 5.8: the name links to the peer's own analysis (`row.href`, built by
// `serialize` on the server), excluded or not. It never prefetches (decision
// 6, AD-10): each prefetch would be a database read against the visitor's
// analysis budget, as for the tab links. It is 44 px tall on the phone and
// 24 px from `md`, as the row action is (DESIGN.md target-phone).
import Link from 'next/link';
import type { PeerDisplayRow } from '@/analysis/peer-rows';
import type { Band } from '@/url/analysis-state';
import { PeerAction } from './peer-action';

/** The labels a card shows, from t() on the server. */
export type PeerCardLabels = {
  readonly omsetning: string;
  readonly driftsmargin: string;
  readonly reason: string;
  /** "Ekskludert", the excluded peer's tag. */
  readonly excluded: string;
};

export const CARD_LIST_CLASS =
  'm-0 list-none p-0 [&>li]:border-b [&>li]:border-divider [&>li]:py-3 [&_p]:m-0 [&_p]:font-semibold [&_p]:break-words ' +
  '[&_dl]:m-0 [&_dl]:mt-1 [&_dl]:grid [&_dl]:grid-cols-[auto_minmax(0,1fr)] [&_dl]:gap-x-3 [&_dl]:gap-y-1 [&_dl]:text-[13px] ' +
  '[&_dt]:text-slate [&_dd]:m-0 [&_dd]:break-words [&_dd:nth-of-type(-n+2)]:figure';

/**
 * The name, linked to the peer's analysis; struck through and tagged
 * "Ekskludert" when the peer is excluded. The strike is on the link itself:
 * a line-through on a parent does not reach an inline-flex child.
 */
export function PeerName({ row, excludedTag }: { readonly row: PeerDisplayRow; readonly excludedTag: string }) {
  const name = (
    <Link
      href={row.href}
      prefetch={false}
      data-peer-link=""
      className={`inline-flex min-h-11 items-center md:min-h-6${row.excluded ? ' line-through' : ''}`}
    >
      {row.navn}
    </Link>
  );
  if (!row.excluded) return name;
  return (
    <>
      {name}{' '}
      <span
        className="inline-flex items-center rounded-sm border border-divider px-1.5 text-[11.5px] font-semibold whitespace-nowrap text-slate no-underline"
        data-testid="peer-excluded"
      >
        {excludedTag}
      </span>
    </>
  );
}

export function PeerCard({
  row,
  labels,
  first,
  capReached,
  openOnRestore,
}: {
  readonly row: PeerDisplayRow;
  readonly labels: PeerCardLabels;
  /** The first card "Vis alle" reveals: it takes focus. */
  readonly first: boolean;
  /** The URL holds MAX_EKSKL exclusions (peer-action.tsx). */
  readonly capReached: boolean;
  /** The band at which a restore opens "Vis alle", for an excluded card past the first ones, or null (Story 5.9). */
  readonly openOnRestore: Band | null;
}) {
  return (
    <li data-testid="peer-card" data-excluded={row.excluded ? 'true' : undefined} className={row.excluded ? 'text-slate' : undefined}>
      <p tabIndex={first ? -1 : undefined}>
        <PeerName row={row} excludedTag={labels.excluded} />
      </p>
      <dl>
        <dt>{labels.omsetning}</dt>
        <dd>{row.omsetning}</dd>
        <dt>{labels.driftsmargin}</dt>
        <dd>{row.driftsmargin}</dd>
        <dt>{labels.reason}</dt>
        <dd>{row.hvorforMed}</dd>
      </dl>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px]">
        <PeerAction
          orgnr={row.orgnr}
          navn={row.navn}
          excluded={row.excluded}
          capReached={capReached}
          openOnRestore={openOnRestore}
        />
      </div>
    </li>
  );
}
