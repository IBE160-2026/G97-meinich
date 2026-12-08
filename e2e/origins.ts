// The browser side of the no-egress check (Story 5.7; FR-73), apart from
// e2e/fixtures.ts so a unit test can reach it without Playwright's runner
// (test/no-egress.test.ts).

/** The origins of the requests in `urls` that are not `own`'s origin; data: and blob: are the page's own. */
export function foreignOrigins(urls: readonly string[], own: string): string[] {
  const origin = new URL(own).origin;
  return urls.flatMap((url) => {
    const parsed = new URL(url);
    if (parsed.protocol === 'data:' || parsed.protocol === 'blob:') return [];
    return parsed.origin === origin ? [] : [parsed.origin];
  });
}
