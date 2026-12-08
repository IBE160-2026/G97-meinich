'use client';

// A link to a section of a page (the footer's "Kilder og lisens", Story 5.6).
// From another page it is a next/link: a client navigation, after which
// FocusManager focuses the element the hash names. On the page itself it is a
// plain <a>: next/link would only push the hash and scroll, and FocusManager,
// which follows the pathname, would see no change, so a keyboard user would
// be left where they were. A plain <a> makes the browser's own fragment
// navigation, which focuses the target (tabIndex -1), as the contents list of
// /slik-fungerer-peerless does. The pathname never changes, so FocusManager
// is untouched, and a tab change or any other navigation focuses as before.
// e2e/about.spec.ts "no horizontal scroll at 375 and 320 px" clicks it there.
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

export interface SectionLinkProps {
  /** A path with a fragment, e.g. "/slik-fungerer-peerless#kilder". */
  readonly href: string;
  readonly className?: string;
  readonly children: ReactNode;
}

/** The path part of a link's href, without its fragment. */
export function hrefPath(href: string): string {
  const hash = href.indexOf('#');
  return hash === -1 ? href : href.slice(0, hash);
}

export function SectionLink({ href, className, children }: SectionLinkProps) {
  const pathname = usePathname();
  if (pathname === hrefPath(href)) {
    return (
      <a href={href} className={className}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={className}>
      {children}
    </Link>
  );
}
