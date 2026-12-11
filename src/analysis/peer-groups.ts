// The peer group at each size band, as the analysis page assembles it
// (Story 5.9, L558). One candidate read gives every band's group, each
// assembled once, on demand, under the v1 funnel (`V1_FUNNEL`: both signals
// off, Story 5.2, so the group is the pool and no peer is flagged). The
// standard group, the one the explanation is checked against whatever the
// URL shows, is the group at the default analysis's band. The page
// (src/components/analysis/analysis-page.tsx) and the database test that
// holds the page's digest equal to `pnpm explain`'s
// (test/db/explanation-default.test.ts) both call `peerGroupsAt`, so a change
// to the band, the funnel or the assembly reaches both
// (test/explanation-boundary.test.ts). Pure.
import { assemblePeerGroup, V1_FUNNEL, type CandidateFiling, type FunnelSubject, type PeerGroup, type SizeBand } from '../engine/peers.ts';
import { DEFAULT_BAND } from './explanation-payload.ts';

/** One band's group, and the orgnrs of its pool (stages 1–3), which `ekskl` is checked against. */
export type BandGroup<C extends CandidateFiling> = { readonly group: PeerGroup<C>; readonly orgnrs: ReadonlySet<string> };

export type PeerGroups<C extends CandidateFiling> = {
  /** The group at `band`, assembled on the first call and kept. */
  readonly at: (band: SizeBand) => BandGroup<C>;
  /** The standard group: the group at the default analysis's band. */
  readonly standard: () => PeerGroup<C>;
};

export function peerGroupsAt<C extends CandidateFiling>(funnel: FunnelSubject, candidates: readonly C[]): PeerGroups<C> {
  const groups = new Map<SizeBand, BandGroup<C>>();
  const at = (band: SizeBand): BandGroup<C> => {
    let entry = groups.get(band);
    if (entry === undefined) {
      const group = assemblePeerGroup(funnel, candidates, band, V1_FUNNEL);
      entry = { group, orgnrs: new Set(group.pool.map((peer) => peer.orgnr)) };
      groups.set(band, entry);
    }
    return entry;
  };
  return { at, standard: () => at(DEFAULT_BAND).group };
}
