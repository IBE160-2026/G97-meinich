// The analysis with the database unreachable (Story 1.6b, human decision
// 2026-10-16, revised: "not 200 on a database failure"): the subject read
// throws, Next.js answers HTTP 500, and the analysis error boundary
// (src/app/analyse/error.tsx, rendered on the client inside the root layout)
// shows the lookup-error state — role="alert"
// "Noe gikk galt. Prøv igjen om litt." — with no detail of the error in the
// response. The front page fails the same way on its coverage read (retro
// R1), shown by the global error page (src/app/global-error.tsx), and the
// search endpoint answers 500 {}. With the sources page below, every route
// in `pnpm check:routes` is requested here. Runs against the second server
// in playwright.config.ts, whose READER_DATABASE_URL points at a closed port.
import { expect, test } from './fixtures.ts';
import { expectHistoryLength, historyLength } from './history.ts';
import nb from '../src/messages/nb.json' with { type: 'json' };
import { DEMO_COMPANIES } from '../src/demo-companies.ts';
import { noSidewaysScroll } from './seed.ts';

const ORGNR = DEMO_COMPANIES[0].orgnr; // demo company A; any valid orgnr is read
// What an error could leak: the driver's message, the address, the role,
// the query, Next.js's own error page.
const DETAILS = [
  /ECONNREFUSED/i,
  /127\.0\.0\.1/,
  /:1\b\/postgres/,
  /postgres(ql)?:\/\//i,
  /PostgresError/,
  /register\./,
  /select /i,
  /stack/i,
  /Application error/i,
  /Internal Server Error/i,
  /subject lookup failed/i,
  /coverage lookup failed/i,
];
// Next.js puts the error's digest, a hash it logs on the server, into the
// RSC payload ({"digest":"…"}); it is no detail of the error and it is not
// rendered. The page shows no digest text.
const RENDERED_DETAILS = [...DETAILS, /digest/i];

const FAILING_PATHS = ['/', `/analyse/${ORGNR}`, `/analyse/${ORGNR}/peers`, `/analyse/${ORGNR}/oversikt?band=x`] as const;

// Story 5.7 (deferred-work.md, the db-down entry): the analysis paths took 18-30 s, because postgres.js's reconnect
// backoff grew with every failed connection (src/server/db.ts). Each answer must now come within 10 s, measured
// around the request and the navigation; the `db-down` project's own limit is 15 s (playwright.config.ts).
const ANSWER_MS = 10_000;

for (const path of FAILING_PATHS) {
  test(`${path} answers 500 with the alert and no error details`, async ({ page, request }) => {
    const asked = performance.now();
    const response = await request.get(path, { maxRedirects: 0 });
    expect(performance.now() - asked).toBeLessThan(ANSWER_MS);
    expect(response.status()).toBe(500);
    const body = await response.text();
    for (const detail of DETAILS) expect(body, String(detail)).not.toMatch(detail);

    const opened = performance.now();
    const shown = await page.goto(path);
    expect(performance.now() - opened).toBeLessThan(ANSWER_MS);
    expect(shown?.status()).toBe(500);
    // Next.js serves its error shell and renders on the client: the root
    // layout with src/app/analyse/error.tsx in it, or for / the global error
    // page, not its default error page.
    await expect(page.locator('html')).toHaveAttribute('lang', 'nb');
    await expect(page.locator('main [role="alert"]')).toHaveText(nb['search.failed']);
    await expect(page.locator('main h1, main h2, main dl')).toHaveCount(0);
    await expect(page.getByRole('banner').getByRole('link', { name: nb['shell.brand'], exact: true })).toBeVisible();
    await expect(page.getByRole('contentinfo')).toContainText(nb['footer.source']);
    // The rendered text, as innerText reads it: the RSC payload's scripts are not shown.
    for (const detail of RENDERED_DETAILS) await expect(page.locator('body'), String(detail)).not.toContainText(detail, { useInnerText: true });
  });
}

test('the search endpoint answers 500 with an empty object', async ({ request }) => {
  const response = await request.get('/api/sok?q=admmit');
  expect(response.status()).toBe(500);
  expect(await response.json()).toEqual({});
});

// Story 5.6: the about page reads the data age and the covered industries.
// A failed read is logged (about.dataAgeFailed) and the page still answers
// 200, with every section, and with the data-age section and the coverage
// sentence saying the figures could not be read, and no error detail. The
// header renders without its search when its own read fails.
test('/slik-fungerer-peerless answers 200 and says the dates could not be read', async ({ page, request }) => {
  const response = await request.get('/slik-fungerer-peerless');
  expect(response.status()).toBe(200);
  const body = await response.text();
  for (const detail of DETAILS) expect(body, String(detail)).not.toMatch(detail);

  const shown = await page.goto('/slik-fungerer-peerless');
  expect(shown?.status()).toBe(200);
  await expect(page.locator('main h1')).toHaveText(nb['about.title']);
  await expect(page.locator('main section h2')).toHaveCount(6);
  await expect(page.getByTestId('about-age')).toHaveText(nb['about.age.failed']);
  await expect(page.getByTestId('about-limit-coverage')).toHaveText(nb['about.age.failed']);
  await expect(page.getByTestId('documents-credit')).toHaveText(nb['about.sources.documents']);
  await expect(page.locator('main [role="alert"]')).toHaveCount(0);
  for (const detail of RENDERED_DETAILS) await expect(page.locator('body'), String(detail)).not.toContainText(detail, { useInnerText: true });
});

// Story 5.7 (UX-DR68): the error states and the about page with the database down, at 320 px.
test.describe('at 320 px', () => {
  test.use({ viewport: { width: 320, height: 800 } });

  for (const path of FAILING_PATHS) {
    test(`${path}: the alert does not scroll sideways`, async ({ page }) => {
      await page.goto(path);
      await expect(page.locator('main [role="alert"]')).toHaveText(nb['search.failed']);
      await noSidewaysScroll(page);
    });
  }

  test('/slik-fungerer-peerless with the dates unread does not scroll sideways', async ({ page }) => {
    await page.goto('/slik-fungerer-peerless');
    await expect(page.getByTestId('about-age')).toHaveText(nb['about.age.failed']);
    await noSidewaysScroll(page);
  });
});

// Story 2.8: the analysis's error boundaries go back only while a
// peer-group change is in flight. A direct load that fails shows the alert
// where it was opened and never navigates.
test('a direct load with an error does not navigate away', async ({ page }) => {
  const path = `/analyse/${ORGNR}/peers?band=1`;
  await page.goto(path);
  await expect(page.locator('main [role="alert"]')).toHaveText(nb['search.failed']);
  const entries = await historyLength(page);
  // Long enough for a Back the boundary would have sent.
  await page.waitForTimeout(1000);
  const url = new URL(page.url());
  expect(`${url.pathname}${url.search}`).toBe(path);
  await expectHistoryLength(page).toBe(entries);
  await expect(page.locator('main [role="alert"]')).toHaveText(nb['search.failed']);
});
