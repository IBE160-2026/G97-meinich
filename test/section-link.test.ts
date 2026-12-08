// SectionLink (Story 5.6, review): on the page it links into, a plain <a>, so
// the browser's fragment navigation focuses the section; from any other page
// a next/link, so the client navigation and FocusManager are as before.
// e2e/about.spec.ts "no horizontal scroll at 375 and 320 px" is the browser's
// half: it clicks the footer link on /slik-fungerer-peerless and needs focus
// on #kilder.
import { createElement, type FunctionComponent } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const route = vi.hoisted(() => ({ pathname: '/' }));

vi.mock('next/navigation', () => ({ usePathname: () => route.pathname }));
vi.mock('next/link', () => ({
  default: ({ href, className, children }: { href: string; className?: string; children: unknown }) =>
    createElement('a', { href, className, 'data-next-link': '' }, children as string),
}));

const { hrefPath, SectionLink } = await import('../src/components/section-link.tsx');

// The children go as createElement's third argument (react/no-children-prop), which its types do not count toward the props.
const Linked = SectionLink as FunctionComponent<{ href: string; className?: string }>;

const HREF = '/slik-fungerer-peerless#kilder';
const render = () => renderToStaticMarkup(createElement(Linked, { href: HREF, className: 'c' }, 'Kilder og lisens'));

describe('SectionLink', () => {
  beforeEach(() => {
    route.pathname = '/';
  });

  it('is a plain <a> on the page it links into', () => {
    route.pathname = '/slik-fungerer-peerless';
    expect(render()).toBe(`<a href="${HREF}" class="c">Kilder og lisens</a>`);
  });

  it.each(['/', '/analyse/885583822/oversikt', '/slik-fungerer-peerless/annet'])('is a next/link from %s', (pathname) => {
    route.pathname = pathname;
    expect(render()).toBe(`<a href="${HREF}" class="c" data-next-link="">Kilder og lisens</a>`);
  });

  it('reads the path without its fragment', () => {
    expect(hrefPath(HREF)).toBe('/slik-fungerer-peerless');
    expect(hrefPath('/slik-fungerer-peerless')).toBe('/slik-fungerer-peerless');
  });
});
