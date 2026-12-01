'use client';
// A link within an analysis (Story 3.5, decision 6): its href is built by
// the URL hook on the page's state with the live share and multiple, so a
// share chosen on Verdi is kept by every later tab change and link. Used by
// the tabs, "· Endre i Verdi", "Se alle {n}", "og {n} til", "Se alle
// nøkkeltall" and the explanation's numbers. No prefetch (Story 2.8): every
// analysis request counts against the rate limit.
//
// Story 4.4: a link may name a fragment, the element it moves focus to
// (`fragmentTarget`): never by opening anything, only by focusing it. On
// another tab the focus manager focuses it once the tab has rendered; on
// the same tab nothing renders, so the click focuses it here.
import Link from 'next/link';
import type { MouseEvent, ReactNode } from 'react';
import type { AnalysisTarget } from '@/analysis/peer-change';
import { useAnalysisUrl } from './analysis-url';
import { fragmentTarget } from './focus-manager';

export function AnalysisLink({
  target,
  fragment,
  className,
  children,
  ...rest
}: {
  readonly target: AnalysisTarget;
  /** The id (or `data-fragment`) of the element the link moves focus to. */
  readonly fragment?: string;
  readonly className?: string;
  readonly children: ReactNode;
  readonly 'aria-current'?: 'page';
  readonly lang?: string;
  readonly 'data-testid'?: string;
  readonly 'data-card'?: string;
}) {
  const { hrefFor, state } = useAnalysisUrl();
  const href = hrefFor(target);
  const sameTab = target.fane === undefined || target.fane === state.fane;
  const onClick =
    fragment === undefined || !sameTab
      ? undefined
      : (event: MouseEvent<HTMLAnchorElement>) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
          // After the router has written the hash: focus scrolls the target into view.
          requestAnimationFrame(() => fragmentTarget(fragment)?.focus());
        };
  return (
    <Link href={fragment === undefined ? href : `${href}#${fragment}`} prefetch={false} className={className} onClick={onClick} {...rest}>
      {children}
    </Link>
  );
}
