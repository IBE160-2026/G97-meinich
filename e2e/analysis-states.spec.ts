// The analysis route in every state (Stories 1.6b to 1.9), against the
// production build and the loaded demo seed: the specs' I/O matrices
// (covered, uncovered, non-AS, no filing, not found, invalid orgnr), titles,
// tabs and their history and focus, the invalid-settings notice, the header
// search, "Slik fungerer Peerless", and no storage and no sideways scroll in
// any state. The Peers tab, the key-figure table and the Oversikt hero have
// specs of their own.
// The lookup-error state (a failing database) is covered by
// test/analysis-shell.test.ts: the build cannot be made to fail its reads here.
import { expect, test } from './fixtures.ts';
import nb from '../src/messages/nb.json' with { type: 'json' };
import { DEMO_COMPANIES } from '../src/demo-companies.ts';
import { medianStep } from '../src/engine/closable.ts';
import { PANEL_HEADING_ID } from '../src/analysis/view.ts';
import { formatKommune, formatOrgnr } from '../src/engine/format.ts';
import {
  A,
  ABSENT,
  C,
  C_ORGNR,
  NON_AS,
  NON_AS_NO_FILING,
  NO_FILING,
  companyShown,
  coverageSentence,
  dataDate,
  expectedBenchmark,
  h1,
  headerSearch,
  noSidewaysScroll,
  nonCalendar,
  notice,
  panelHeading,
  panelQuestion,
  rendered,
  revenue,
  tabs,
} from './seed.ts';

/** An orgnr in groups of three, with plain spaces percent-encoded, as a hand-typed link may have it. */
const spaced = (orgnr: string): string => `${orgnr.slice(0, 3)}%20${orgnr.slice(3, 6)}%20${orgnr.slice(6)}`;

test.describe('covered company', () => {
  // Story 5.9 (L58): one URL per analysis.
  test('a spaced orgnr on a tab redirects to the canonical tab, keeping the query', async ({ page, request }) => {
    const response = await request.get(`/analyse/${spaced(DEMO_COMPANIES[0].orgnr)}/peers?band=1&utm_source=x`, { maxRedirects: 0 });
    expect(response.status()).toBe(307);
    expect(response.headers().location).toMatch(new RegExp(`/analyse/${A.orgnr}/peers\\?band=1$`));
    await page.goto(`/analyse/${spaced(DEMO_COMPANIES[0].orgnr)}/nokkeltall?band=1`);
    await expect(page).toHaveURL(new RegExp(`/analyse/${A.orgnr}/nokkeltall\\?band=1$`));
    await expect(panelHeading(page, 'nokkeltall', A.navn ?? '')).toBeVisible();
    await expect(notice(page)).toHaveText('');
  });

  test('the bare path answers 307 to Oversikt, keeping the query', async ({ request }) => {
    const bare = await request.get(`/analyse/${A.orgnr}`, { maxRedirects: 0 });
    expect(bare.status()).toBe(307);
    expect(new URL(bare.headers().location ?? '', 'http://x').pathname).toBe(`/analyse/${A.orgnr}/oversikt`);
    const withQuery = await request.get(`/analyse/${A.orgnr}?band=1&utm_source=x`, { maxRedirects: 0 });
    expect(withQuery.status()).toBe(307);
    expect(withQuery.headers().location).toMatch(new RegExp(`/analyse/${A.orgnr}/oversikt\\?band=1$`));
    // A value that falls back is kept as it came, so the target shows the notice.
    const invalid = await request.get(`/analyse/${A.orgnr}?band=x`, { maxRedirects: 0 });
    expect(invalid.headers().location).toMatch(new RegExp(`/analyse/${A.orgnr}/oversikt\\?band=x$`));
  });

  test('shows the company header, four tabs and the title', async ({ page }) => {
    await page.goto(`/analyse/${A.orgnr}`);
    await expect(page).toHaveURL(new RegExp(`/analyse/${A.orgnr}/oversikt$`));
    await expect(page).toHaveTitle(`${A.navn} – Oversikt – Peerless`);
    await expect(h1(page)).toHaveText(A.navn ?? '');
    const meta = page.getByTestId('company-meta');
    await expect(meta).toContainText(formatOrgnr(A.orgnr ?? ''));
    await expect(meta).toContainText(`${A.naeringskode1} ${A.naeringskode1_beskrivelse}`);
    await expect(meta).toContainText(revenue(A.orgnr ?? ''));
    await expect(meta).toContainText(dataDate(A.orgnr ?? ''));

    const links = tabs(page).getByRole('link');
    await expect(links).toHaveText([nb['tabs.oversikt'], nb['tabs.peers'], nb['tabs.nokkeltall'], nb['tabs.verdi']]);
    await expect(links.nth(0)).toHaveAttribute('aria-current', 'page');
    await expect(links.nth(1)).not.toHaveAttribute('aria-current', /.*/);
    await expect(panelHeading(page, 'oversikt', A.navn ?? '')).toBeVisible();
    await expect(notice(page)).toHaveText('');
  });

  // Story 5.8, decision 7: the h2 asks the tab's question, with the company's
  // name where it names it; the tab's label is in the tab bar and the title.
  test("each panel's heading is the question its tab answers", async ({ page }) => {
    const heading = page.locator(`#${PANEL_HEADING_ID}`);
    await page.goto(`/analyse/${A.orgnr}/oversikt`);
    await companyShown(page, A.navn ?? '');
    await expect(heading).toHaveText(`Hvor står ${A.navn}?`);
    const others = [
      ['peers', `Hvem sammenlignes ${A.navn} med, og hvorfor?`],
      ['nokkeltall', 'Hvor er gapene?'],
      ['verdi', 'Hva er det verdt å lukke gapet?'],
    ] as const;
    for (const [fane, question] of others) {
      await tabs(page).getByRole('link', { name: nb[`tabs.${fane}`], exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`/analyse/${A.orgnr}/${fane}$`));
      await expect(heading).toHaveText(question);
      await expect(heading).toHaveText(panelQuestion(fane, A.navn ?? ''));
      // A tab change still moves focus to the panel's h2.
      await expect(heading).toBeFocused();
    }
  });

  test('a tab change pushes history, keeps the settings and focuses the panel heading; Back returns', async ({ page }) => {
    await page.goto(`/analyse/${A.orgnr}/oversikt?band=1`);
    await tabs(page).getByRole('link', { name: nb['tabs.peers'] }).click();
    await expect(page).toHaveURL(new RegExp(`/analyse/${A.orgnr}/peers\\?band=1$`));
    await expect(page).toHaveTitle(`${A.navn} – Sammenlignbare – Peerless`);
    await expect(panelHeading(page, 'peers', A.navn ?? '')).toBeFocused();
    await expect(tabs(page).getByRole('link', { name: nb['tabs.peers'] })).toHaveAttribute('aria-current', 'page');

    await tabs(page).getByRole('link', { name: nb['tabs.nokkeltall'] }).click();
    await expect(page).toHaveURL(new RegExp(`/analyse/${A.orgnr}/nokkeltall\\?band=1$`));
    await expect(page).toHaveTitle(`${A.navn} – Nøkkeltall og gap – Peerless`);

    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`/analyse/${A.orgnr}/peers\\?band=1$`));
    await expect(panelHeading(page, 'peers', A.navn ?? '')).toBeFocused();
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`/analyse/${A.orgnr}/oversikt\\?band=1$`));
  });

  test('a route change to another company focuses its h1', async ({ page }) => {
    await page.goto(`/analyse/${A.orgnr}/oversikt`);
    // Demo A's page is shown before the search navigates away from it.
    await companyShown(page, A.navn ?? '');
    await headerSearch(page).fill(C.orgnr ?? '');
    await headerSearch(page).press('Enter');
    await expect(page).toHaveURL(new RegExp(`/analyse/${C.orgnr}$`));
    await expect(h1(page)).toHaveText(C.navn ?? '');
    await expect(h1(page)).toBeFocused();
  });

  test('a setting that fell back shows the notice once, and the tab still renders', async ({ page }) => {
    await page.goto(`/analyse/${A.orgnr}/peers?band=x`);
    await expect(notice(page)).toHaveText(nb['analysis.notice']);
    await expect(page.locator('[data-testid="settings-notice"] p')).toHaveCount(1);
    await expect(tabs(page).getByRole('link', { name: nb['tabs.peers'] })).toHaveAttribute('aria-current', 'page');
    await expect(page).toHaveURL(new RegExp(`/peers\\?band=x$`));
  });

  // Story 5.4: demo A has no median step at band 0 (its driftsmargin lies above the median), so
  // andel=median falls back to 50 with the median notice, not the invalid-settings notice.
  test('andel=median with no median step shows the median notice only', async ({ page }) => {
    expect(medianStep(expectedBenchmark(A.orgnr ?? '', 0).driftsmargin.comparison).kind).toBe('none');
    await page.goto(`/analyse/${A.orgnr}/verdi?andel=median`);
    await companyShown(page, A.navn ?? '');
    await expect(notice(page)).toHaveText(nb['analysis.notice.median']);
    await expect(notice(page)).not.toContainText(nb['analysis.notice']);
    await expect(page.locator('[data-testid="settings-notice"] p')).toHaveCount(1);
  });

  test('/verdi renders Verdi, with no notice and no redirect (Story 3.5)', async ({ page, request }) => {
    expect((await request.get(`/analyse/${A.orgnr}/verdi`, { maxRedirects: 0 })).status()).toBe(200);
    await page.goto(`/analyse/${A.orgnr}/verdi`);
    await expect(page).toHaveTitle(`${A.navn} – Verdi – Peerless`);
    await expect(tabs(page).getByRole('link', { name: nb['tabs.verdi'] })).toHaveAttribute('aria-current', 'page');
    await expect(panelHeading(page, 'verdi', A.navn ?? '')).toBeVisible();
    await expect(notice(page)).toHaveText('');
  });

  for (const fane of ['foo']) {
    test(`/${fane} renders Oversikt with the notice and no redirect`, async ({ page, request }) => {
      expect((await request.get(`/analyse/${A.orgnr}/${fane}`, { maxRedirects: 0 })).status()).toBe(200);
      await page.goto(`/analyse/${A.orgnr}/${fane}`);
      await expect(page).toHaveURL(new RegExp(`/analyse/${A.orgnr}/${fane}$`));
      await expect(page).toHaveTitle(`${A.navn} – Oversikt – Peerless`);
      await expect(tabs(page).getByRole('link', { name: nb['tabs.oversikt'] })).toHaveAttribute('aria-current', 'page');
      await expect(notice(page)).toHaveText(nb['analysis.notice']);
    });
  }
});

test.describe('uncovered company (demo company C)', () => {
  test('shows the header, the State block, three API figures and the search link; no tabs', async ({ page }) => {
    const response = await page.goto(`/analyse/${C.orgnr}`);
    expect(response?.status()).toBe(200);
    await expect(page).toHaveTitle(`${C.navn} – Peerless`);
    await expect(h1(page)).toHaveText(C.navn ?? '');
    await expect(page.getByTestId('company-meta')).toContainText(revenue(C.orgnr ?? ''));
    await expect(page.getByTestId('company-meta')).toContainText(dataDate(C.orgnr ?? ''));
    await expect(tabs(page)).toHaveCount(0);

    const block = page.getByTestId('state-block');
    await expect(block).toContainText(nb['analysis.uncovered.kicker'], { ignoreCase: true });
    await expect(block).toContainText(
      `${C.naeringskode1_beskrivelse} (${C.naeringskode1}) er ikke dekket ennå. Foreløpig sammenligner Peerless bare selskaper innen ${coverageSentence}. Her er selskapets egne nøkkeltall fra Brønnøysundregistrene.`,
    );
    for (const key of ['driftsmargin', 'totalkapitalrentabilitet', 'egenkapitalandel']) {
      // One decimal, a decimal comma and U+00A0 before "%" (format.ts).
      await expect(page.getByTestId(`figure-${key}`)).toHaveText(/^−?\d+,\d %$/);
    }
    await expect(page.getByText(nb['analysis.figures.noPeers'])).toBeVisible();
    await expect(page.getByRole('link', { name: nb['analysis.searchAgain'] })).toHaveAttribute('href', '/');
    // No peer group, median, beste fjerdedel, Plassering or kroner gap.
    // (The note above names them only to say they are not shown.)
    await expect(page.locator('main dl')).toHaveCount(1);
    await expect(page.locator('main dl')).not.toContainText(/median|beste fjerdedel|Plassering|bedre enn/i);
    await expect(page.locator('main dt')).toHaveCount(3);
    await expect(page.locator('main section')).not.toContainText(/\bkr\b/);
  });

  test('a tab redirects (307) to the bare path, keeping the query', async ({ request }) => {
    const response = await request.get(`/analyse/${C.orgnr}/peers?band=2`, { maxRedirects: 0 });
    expect(response.status()).toBe(307);
    expect(response.headers().location).toMatch(new RegExp(`/analyse/${C.orgnr}\\?band=2$`));
  });

  // Story 5.9 (L58): the bare path has one URL too.
  test('a spaced orgnr on the bare path redirects to the canonical one, keeping the query', async ({ page, request }) => {
    const response = await request.get(`/analyse/${spaced(C_ORGNR)}?band=2`, { maxRedirects: 0 });
    expect(response.status()).toBe(307);
    expect(response.headers().location).toMatch(new RegExp(`/analyse/${C.orgnr}\\?band=2$`));
    await page.goto(`/analyse/${spaced(C_ORGNR)}`);
    await expect(page).toHaveURL(new RegExp(`/analyse/${C.orgnr}$`));
  });
});

test.describe('ekskl on a subject with no pool', () => {
  for (const [label, orgnr] of [
    ['uncovered (demo C)', C_ORGNR],
    ['non-AS', NON_AS.orgnr ?? ''],
  ] as const) {
    test(`${label}: the bare path with an ekskl shows the notice`, async ({ page }) => {
      await page.goto(`/analyse/${orgnr}?ekskl=${A.orgnr}`);
      await expect(notice(page)).toHaveText(nb['analysis.notice']);
    });
  }
});

test.describe('non-AS company in a covered industry', () => {
  test('shows the header, the non-AS State block, three API figures and the search link; no tabs, no count', async ({ page }) => {
    const response = await page.goto(`/analyse/${NON_AS.orgnr}`);
    expect(response?.status()).toBe(200);
    await expect(page).toHaveTitle(`${NON_AS.navn} – Peerless`);
    await expect(h1(page)).toHaveText(NON_AS.navn ?? '');
    await expect(page.getByTestId('company-meta')).toContainText(dataDate(NON_AS.orgnr ?? ''));
    await expect(page.getByTestId('company-meta')).not.toContainText('sammenlignbare');
    await expect(tabs(page)).toHaveCount(0);
    const block = page.getByTestId('state-block');
    await expect(block).toContainText(nb['analysis.nonAs.kicker'], { ignoreCase: true });
    await expect(block).toContainText(nb['analysis.nonAs.body']);
    await expect(page.locator('main dt')).toHaveCount(3);
    await expect(page.getByText(nb['analysis.figures.noPeers'])).toBeVisible();
    await expect(page.getByRole('link', { name: nb['analysis.searchAgain'] })).toHaveAttribute('href', '/');
    await noSidewaysScroll(page);
  });

  test('a tab redirects (307) to the bare path', async ({ request }) => {
    const response = await request.get(`/analyse/${NON_AS.orgnr}/peers`, { maxRedirects: 0 });
    expect(response.status()).toBe(307);
    expect(response.headers().location).toMatch(new RegExp(`/analyse/${NON_AS.orgnr}$`));
  });

  test('without a filing it is in the no-filing state', async ({ page }) => {
    const response = await page.goto(`/analyse/${NON_AS_NO_FILING.orgnr}`);
    expect(response?.status()).toBe(200);
    await expect(page.getByTestId('state-block')).toHaveText(nb['analysis.noFiling']);
    await expect(tabs(page)).toHaveCount(0);
  });
});

test.describe('covered company with no filing', () => {
  test('shows identification only and the no-filing sentence', async ({ page }) => {
    const response = await page.goto(`/analyse/${NO_FILING.orgnr}`);
    expect(response?.status()).toBe(200);
    await expect(h1(page)).toHaveText(NO_FILING.navn ?? '');
    const meta = page.getByTestId('company-meta');
    await expect(meta).toContainText(formatOrgnr(NO_FILING.orgnr ?? ''));
    await expect(meta).toContainText(NO_FILING.naeringskode1 ?? '');
    await expect(meta).toContainText(formatKommune(NO_FILING.forretningsadresse_kommune ?? ''));
    await expect(meta).not.toContainText(/Omsetning|Regnskapsår/);
    await expect(tabs(page)).toHaveCount(0);
    await expect(page.getByTestId('state-block')).toHaveText(nb['analysis.noFiling']);
  });

  test('a tab redirects (307) to the bare path', async ({ request }) => {
    const response = await request.get(`/analyse/${NO_FILING.orgnr}/oversikt`, { maxRedirects: 0 });
    expect(response.status()).toBe(307);
    expect(response.headers().location).toMatch(new RegExp(`/analyse/${NO_FILING.orgnr}$`));
  });
});

// Neither 404 state is reachable by a client navigation from the UI: the
// search opens only a company it found, and every link points to a page that
// exists. So the router is driven directly (Next.js's window.next.router,
// the same router a Link uses). An unknown path is not covered: for a path
// no route matches, Next.js turns router.push into a full page load (checked
// with a marker on window), so there is no client navigation to test, and a
// full load moves no focus.
test.describe('a client navigation to a 404 state focuses its h1', () => {
  for (const [target, heading] of [[`/analyse/${ABSENT}`, nb['notFound.noDataTitle']]] as const) {
    test(`${target} → "${heading}"`, async ({ page }) => {
      await page.goto(`/analyse/${A.orgnr}/oversikt`);
      await companyShown(page, A.navn ?? '');
      await page.waitForFunction(() => (window as { next?: { router?: unknown } }).next?.router !== undefined);
      await page.evaluate((url) => {
        (window as unknown as { next: { router: { push: (href: string) => void } } }).next.router.push(url);
      }, target);
      await expect(page).toHaveURL(new RegExp(`${target}$`));
      // The old page and the 404 can briefly both be in the document.
      await expect(h1(page)).toHaveCount(1);
      await expect(h1(page)).toHaveText(heading);
      await expect(h1(page)).toBeFocused();
    });
  }
});

test('an unknown path answers 404 with the h1 "Fant ikke siden"', async ({ page }) => {
  const response = await page.goto('/finnes-ikke');
  expect(response?.status()).toBe(404);
  await expect(h1(page)).toHaveText(nb['notFound.pageTitle']);
  await expect(page.getByTestId('state-block')).toContainText(nb['notFound.page']);
});

test('a valid orgnr not in the database answers 404 with the not-found state and the demo links', async ({ page }) => {
  const response = await page.goto(`/analyse/${ABSENT}`);
  expect(response?.status()).toBe(404);
  await expect(page).toHaveTitle('Peerless');
  await expect(h1(page)).toHaveText(nb['notFound.noDataTitle']);
  const block = page.getByTestId('state-block');
  await expect(block).toContainText(
    `Peerless har ikke data for dette organisasjonsnummeret ennå. Foreløpig dekker vi ${coverageSentence}.`,
  );
  for (const demo of DEMO_COMPANIES) {
    await expect(block.getByRole('link', { name: demo.navn })).toHaveAttribute('href', `/analyse/${demo.orgnr}`);
  }
  await expect(headerSearch(page)).toHaveCount(1);
});

for (const [input, message] of [
  ['12345678', nb['search.orgnrLength']],
  ['123456789', nb['search.orgnrChecksum']],
] as const) {
  test(`an invalid orgnr (${input}) answers 404 with the front page and "${message}"`, async ({ page }) => {
    const response = await page.goto(`/analyse/${input}`);
    expect(response?.status()).toBe(404);
    await expect(page).toHaveTitle('Peerless');
    await expect(h1(page)).toHaveText(nb['front.title']);
    const field = page.locator('main').getByRole('combobox', { name: nb['search.label'] });
    await expect(field).toHaveValue(input);
    await expect(field).toHaveAttribute('aria-invalid', 'true');
    await expect(field).toHaveAccessibleDescription(message);
    // The hero search takes the header search's place, as on the front page.
    await expect(headerSearch(page)).toHaveCount(0);
  });
}

test.describe('the header search', () => {
  test('is on every page but the front page', async ({ page }) => {
    await page.goto('/');
    await expect(headerSearch(page)).toHaveCount(0);
    for (const url of [`/analyse/${A.orgnr}/oversikt`, `/analyse/${C.orgnr}`, `/analyse/${NO_FILING.orgnr}`, '/slik-fungerer-peerless']) {
      await page.goto(url);
      await expect(headerSearch(page), url).toHaveCount(1);
    }
  });

  test('takes its accessible name from the label, not the placeholder', async ({ page }) => {
    await page.goto('/slik-fungerer-peerless');
    const field = headerSearch(page);
    await expect(field).toHaveAttribute('placeholder', nb['search.label']);
    await expect(field).toHaveAccessibleName(nb['search.label']);
    await field.evaluate((el) => el.removeAttribute('placeholder'));
    await expect(field).toHaveAccessibleName(nb['search.label']);
  });

  test('can be used twice: the loading state is cleared after each navigation', async ({ page }) => {
    await page.goto(`/analyse/${C.orgnr}`);
    await headerSearch(page).fill(A.navn ?? '');
    await page.getByRole('banner').getByRole('option', { name: A.navn ?? '' }).first().click();
    await expect(page).toHaveURL(new RegExp(`/analyse/${A.orgnr}/oversikt$`));
    await companyShown(page, A.navn ?? '');
    await expect(headerSearch(page)).not.toHaveAttribute('readonly', /.*/);
    await expect(page.getByRole('banner').locator('[role="status"]')).toHaveText('');

    await headerSearch(page).fill(C.orgnr ?? '');
    await headerSearch(page).press('Enter');
    await expect(page).toHaveURL(new RegExp(`/analyse/${C.orgnr}$`));
    await expect(headerSearch(page)).not.toHaveAttribute('readonly', /.*/);
    await expect(page.getByRole('banner').getByRole('button', { name: nb['search.submit'] })).toBeEnabled();
  });

  test('opening the company already shown does not leave it loading', async ({ page }) => {
    await page.goto(`/analyse/${A.orgnr}/oversikt`);
    await companyShown(page, A.navn ?? '');
    await headerSearch(page).fill(A.orgnr ?? '');
    await headerSearch(page).press('Enter');
    await expect(page).toHaveURL(new RegExp(`/analyse/${A.orgnr}/oversikt$`));
    await expect(headerSearch(page)).not.toHaveAttribute('readonly', /.*/);
    await expect(page.getByRole('banner').getByRole('button', { name: nb['search.submit'] })).toBeEnabled();
  });
});

test.describe('Slik fungerer Peerless', () => {
  test('has the title, the h1, its sections and "Kilder og lisens" with the accepted copy', async ({ page }) => {
    await page.goto('/slik-fungerer-peerless');
    await expect(page).toHaveTitle('Slik fungerer Peerless – Peerless');
    await expect(h1(page)).toHaveText('Slik fungerer Peerless');
    // Story 5.6: six sections, "Kilder og lisens" the fifth.
    const headings = page.locator('main section h2');
    await expect(headings).toHaveText([
      nb['about.funnel.title'],
      nb['about.ai.title'],
      nb['about.measure.title'],
      nb['about.limits.title'],
      'Kilder og lisens',
      nb['about.age.title'],
    ]);
    await expect(headings.nth(4)).toHaveAttribute('id', 'kilder');
    const section = page.locator('main section[aria-labelledby="kilder"]');
    await expect(section).toContainText(nb['about.sources.origin']);
    await expect(page.getByTestId('nlod-credit')).toHaveText(
      'Inneholder data under Norsk lisens for offentlige data (NLOD) tilgjengeliggjort av Brønnøysundregistrene',
    );
    await expect(section.getByRole('link', { name: nb['about.sources.nlodLicence'] })).toHaveAttribute(
      'href',
      'https://data.norge.no/nlod/no/2.0',
    );
    await expect(section.getByRole('link', { name: nb['about.sources.nlodLicensor'] })).toHaveAttribute(
      'href',
      'https://data.brreg.no',
    );
    await expect(section).toContainText(nb['about.sources.processed']);
    await expect(section).toContainText(nb['about.sources.endorsement']);
    // Story 5.4: the document-figure paragraph, apart from the NLOD credit, with the gate closed
    // (no derived-categories phrase).
    const documents = page.getByTestId('documents-credit');
    await expect(documents).toHaveText(nb['about.sources.documents']);
    await expect(documents).toHaveAttribute('id', 'arsregnskap');
    await expect(section).not.toContainText('avledede kategorier');
  });

  test('the "Ikke i demodataene" link lands on the document-figure paragraph', async ({ page }) => {
    await page.goto('/slik-fungerer-peerless#arsregnskap');
    await expect(page.locator('#arsregnskap')).toBeInViewport();
    await expect(page.locator('#arsregnskap')).toBeFocused();
  });

  test('the header and footer links resolve on every page, the footer link to the section', async ({ page, request }) => {
    for (const url of ['/', `/analyse/${A.orgnr}/peers`, `/analyse/${C.orgnr}`, `/analyse/${ABSENT}`, '/slik-fungerer-peerless']) {
      await page.goto(url);
      const how = page.getByRole('banner').getByRole('link', { name: nb['shell.how'], exact: true });
      await expect(how, url).toHaveAttribute('href', '/slik-fungerer-peerless');
      const sources = page.getByRole('contentinfo').getByRole('link', { name: nb['footer.sources'] });
      await expect(sources, url).toHaveAttribute('href', '/slik-fungerer-peerless#kilder');
    }
    expect((await request.get('/slik-fungerer-peerless')).status()).toBe(200);
    await page.goto('/');
    await page.getByRole('contentinfo').getByRole('link', { name: nb['footer.sources'] }).click();
    await expect(page).toHaveURL(/\/slik-fungerer-peerless#kilder$/);
    await expect(page.locator('#kilder')).toBeInViewport();
    await expect(page.locator('#kilder')).toBeFocused();
  });
});

test('nothing is written to browser storage or cookies in any state', async ({ page, context }) => {
  for (const url of [
    `/analyse/${A.orgnr}`,
    `/analyse/${A.orgnr}/peers?band=x`,
    `/analyse/${C.orgnr}`,
    `/analyse/${NO_FILING.orgnr}`,
    `/analyse/${ABSENT}`,
    '/analyse/12345678',
    '/slik-fungerer-peerless',
  ]) {
    await page.goto(url);
    await expect(rendered(page)).toBeVisible();
  }
  await expect
    .poll(() =>
      page.evaluate(async () => ({
        local: window.localStorage.length,
        session: window.sessionStorage.length,
        databases: (await indexedDB.databases()).length,
      })),
    )
    .toEqual({ local: 0, session: 0, databases: 0 });
  expect(await context.cookies()).toEqual([]);
});

for (const width of [375, 320]) {
  test.describe(`at ${width} px`, () => {
    test.use({ viewport: { width, height: 800 } });

    test('no state scrolls sideways; the header search is a full-width second row at least 200 px wide', async ({ page }) => {
      // Every page but an invalid orgnr's has the header search (its hero search takes the place).
      for (const url of [
        `/analyse/${A.orgnr}/oversikt`,
        `/analyse/${A.orgnr}/peers?band=x`,
        `/analyse/${C.orgnr}`,
        `/analyse/${NO_FILING.orgnr}`,
        `/analyse/${ABSENT}`,
        '/slik-fungerer-peerless',
        // Story 5.7 (UX-DR68): the states not checked at phone width before: not an AS, an empty peer group (on
        // Oversikt and on the Peers tab, where the empty-group block stands), and an unknown route's 404.
        `/analyse/${NON_AS.orgnr}`,
        `/analyse/${nonCalendar.orgnr}/oversikt`,
        `/analyse/${nonCalendar.orgnr}/peers`,
        '/finnes-ikke',
      ]) {
        await page.goto(url);
        await expect(rendered(page)).toBeVisible();
        await noSidewaysScroll(page);
        await expect(headerSearch(page), url).toHaveCount(1);
        await expect(async () => {
          const field = await headerSearch(page).boundingBox();
          const brand = await page.getByRole('banner').getByRole('link', { name: nb['shell.brand'], exact: true }).boundingBox();
          if (field === null || brand === null) throw new Error(`${url}: header not rendered`);
          expect(field.width, url).toBeGreaterThanOrEqual(200);
          expect(field.y, url).toBeGreaterThan(brand.y + brand.height - 1);
        }).toPass();
      }
      for (const url of ['/analyse/12345678', '/analyse/123456789']) {
        await page.goto(url);
        await expect(rendered(page)).toBeVisible();
        await noSidewaysScroll(page);
        await expect(headerSearch(page), url).toHaveCount(0);
      }
    });

    test('the header search button is a 44 px icon named "Sammenlign", and the field keeps 200 px', async ({ page }) => {
      await page.goto(`/analyse/${A.orgnr}/oversikt`);
      const button = page.getByRole('banner').locator('button[type="submit"]');
      await expect(button).toHaveAccessibleName(nb['search.submit']);
      await expect(button.locator('svg')).toBeVisible();
      await expect(async () => {
        const box = await button.boundingBox();
        const field = await headerSearch(page).boundingBox();
        if (box === null || field === null) throw new Error('header search not rendered');
        expect(box.width).toBeGreaterThanOrEqual(44);
        expect(box.height).toBeGreaterThanOrEqual(44);
        expect(field.width).toBeGreaterThanOrEqual(200);
      }).toPass();
    });

    test('the tabs wrap rather than scroll', async ({ page }) => {
      await page.goto(`/analyse/${A.orgnr}/oversikt`);
      // Measure the tabs once shown, not in the hidden streamed segment.
      await companyShown(page, A.navn ?? '');
      const nav = tabs(page);
      // Story 3.5: all four, each a target of at least 24 × 24 px.
      await expect(nav.getByRole('link')).toHaveCount(4);
      await expect(async () => {
        const boxes = await nav.getByRole('link').evaluateAll((links) => links.map((link) => ({ width: link.getBoundingClientRect().width, height: link.getBoundingClientRect().height })));
        for (const box of boxes) {
          expect(box.width).toBeGreaterThanOrEqual(24);
          expect(box.height).toBeGreaterThanOrEqual(24);
        }
        const sizes = await nav.evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }));
        expect(sizes.scroll).toBeLessThanOrEqual(sizes.client);
      }).toPass();
      await noSidewaysScroll(page);
    });
  });
}

// Story 5.7 (UX-DR68): the analysis loading state, the Suspense fallback, at 320 px. With JavaScript off the streamed
// panel is never swapped in, so the fallback stays on the page and can be measured.
test.describe('the loading state at 320 px', () => {
  test.use({ viewport: { width: 320, height: 800 }, javaScriptEnabled: false });

  test('the skeleton does not scroll sideways', async ({ page }) => {
    await page.goto(`/analyse/${A.orgnr}/oversikt`);
    await expect(page.getByTestId('analysis-skeleton')).toBeVisible();
    await noSidewaysScroll(page);
  });
});

test('on desktop the header search sits inline between the wordmark and the link', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto(`/analyse/${A.orgnr}/oversikt`);
  await expect(async () => {
    const field = await headerSearch(page).boundingBox();
    const how = await page.getByTestId('header-how').boundingBox();
    if (field === null || how === null) throw new Error('header not rendered');
    expect(Math.abs(field.y + field.height / 2 - (how.y + how.height / 2))).toBeLessThanOrEqual(12);
    expect(field.x + field.width).toBeLessThan(how.x);
  }).toPass();
});
