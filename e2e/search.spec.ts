// The front page and its search (Story 1.5b), against the production build
// and the loaded demo seed. A navigation is checked by its URL: the bare
// analysis path of a covered company redirects to its Oversikt tab
// (Story 1.6b; the analysis pages are tested in e2e/analysis-states.spec.ts and the specs beside it).
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';
import nb from '../src/messages/nb.json' with { type: 'json' };
import { DEMO_COMPANIES, DEMO_COMPANY_C } from '../src/demo-companies.ts';
import { formatOrgnr } from '../src/engine/format.ts';
import { noSidewaysScroll } from './seed.ts';

// A covered company in the seed, found by name in the typing tests (the
// placeholder demo A until Story 5.4; now a peer of demo A or B).
const ADMMIT = '813235552';
const [DEMO_A, DEMO_B] = DEMO_COMPANIES;
const UNKNOWN = '910000004'; // valid modulus 11, not in the seed
const MISTYPED = '813235553';

const combobox = (page: Page) => page.getByRole('combobox', { name: nb['search.label'] });
const status = (page: Page) => page.locator('main [role="status"]');
const alert = (page: Page) => page.locator('main [role="alert"]');
const submit = (page: Page) => page.getByRole('button', { name: nb['search.submit'] });
// The search's own demo links sit in its form; the front page's examples
// (Story 5.8) link A and B as well, outside it.
const searchForm = (page: Page) => page.locator('main form');
const examples = (page: Page) => page.getByRole('region', { name: nb['front.examples.title'] });

// Every request to /api/sok the page makes.
function trackSearches(page: Page): string[] {
  const urls: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/sok') urls.push(request.url());
  });
  return urls;
}

test.describe('front page', () => {
  test('has the title, one headline, the coverage sentence, three steps and the about link', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle('Peerless');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(nb['front.title']);
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    // The industry comes from register.covered_industry and the register's name.
    await expect(page.getByText('Peerless dekker foreløpig 62.100 Dataprogrammeringstjenester.')).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: nb['front.steps.title'] })).toBeVisible();
    const steps = page.locator('main ol > li');
    await expect(steps).toHaveCount(3);
    await expect(steps.nth(0)).toContainText(nb['front.steps.1.title']);
    await expect(steps.nth(0)).toContainText(nb['front.steps.1.body']);
    await expect(page.getByRole('link', { name: nb['front.howLink'] })).toHaveAttribute('href', '/slik-fungerer-peerless');
    // The header carries no search on the front page; there is no SaaS button.
    await expect(page.getByRole('banner').getByRole('combobox')).toHaveCount(0);
    await expect(page.getByRole('combobox')).toHaveCount(1);
    await expect(page.getByText(/Kom i gang/i)).toHaveCount(0);
  });

  test('the front page links demo A, B and C with what each shows', async ({ page }) => {
    await page.goto('/');
    await expect(examples(page).getByRole('heading', { level: 2 })).toHaveText(nb['front.examples.title']);
    const items = examples(page).getByRole('listitem');
    await expect(items).toHaveCount(3);
    // A to Nøkkeltall og gap, B to Oversikt, C to its own page: serialize's
    // paths for those states, written out here as the oracle.
    const expected = [
      [DEMO_A, `/analyse/${DEMO_A.orgnr}/nokkeltall`, nb['front.examples.a']],
      [DEMO_B, `/analyse/${DEMO_B.orgnr}/oversikt`, nb['front.examples.b']],
      [DEMO_COMPANY_C, `/analyse/${DEMO_COMPANY_C.orgnr}`, nb['front.examples.c']],
    ] as const;
    for (const [index, [company, href, line]] of expected.entries()) {
      const link = items.nth(index).getByRole('link');
      await expect(link).toHaveText(company.navn);
      await expect(link).toHaveAttribute('href', href);
      await expect(items.nth(index)).toContainText(line);
    }
    await examples(page).getByRole('link', { name: DEMO_COMPANY_C.navn }).click();
    await page.waitForURL(`**/analyse/${DEMO_COMPANY_C.orgnr}`);
    await expect(page.getByRole('heading', { level: 1 })).toContainText(DEMO_COMPANY_C.navn);
    for (const width of [375, 320]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/');
      await expect(examples(page).getByRole('link')).toHaveCount(3);
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth && document.body.scrollWidth <= window.innerWidth))
        .toBe(true);
    }
  });

  // AD-10: each prefetch would be a database read against the visitor's
  // analysis budget on every front-page view, so no demo link prefetches, in
  // view or hovered. Waits a bounded time for the prefetch request itself.
  test("the front page's demo links prefetch nothing", async ({ page }) => {
    const demos = new Set([DEMO_A.orgnr, DEMO_B.orgnr, DEMO_COMPANY_C.orgnr]);
    const isDemoRequest = (url: string) => {
      const orgnr = /^\/analyse\/(\d{9})/.exec(new URL(url).pathname)?.[1];
      return orgnr !== undefined && demos.has(orgnr);
    };
    const requested: string[] = [];
    page.on('request', (request) => {
      if (isDemoRequest(request.url())) requested.push(request.url());
    });
    await page.goto('/');
    const links = examples(page).getByRole('link');
    await expect(links).toHaveCount(3);
    for (const index of [0, 1, 2]) {
      await links.nth(index).scrollIntoViewIfNeeded();
      await links.nth(index).hover();
    }
    const prefetched = await page.waitForRequest((request) => isDemoRequest(request.url()), { timeout: 3_000 }).then(
      (request) => request.url(),
      () => null,
    );
    expect(prefetched).toBeNull();
    expect(requested).toEqual([]);
  });

  test('the footer links "Kilder og lisens" to the sources section', async ({ page }) => {
    await page.goto('/');
    const footer = page.getByRole('contentinfo');
    await expect(footer).toContainText(`${nb['footer.source']} · ${nb['footer.sources']}`);
    await expect(footer.getByRole('link', { name: nb['footer.sources'] })).toHaveAttribute(
      'href',
      '/slik-fungerer-peerless#kilder',
    );
  });

  test('the live region and the alert are present and empty on load', async ({ page }) => {
    await page.goto('/');
    await expect(status(page)).toHaveCount(1);
    await expect(status(page)).toHaveText('');
    await expect(alert(page)).toHaveCount(1);
    await expect(alert(page)).toHaveText('');
    await expect(combobox(page)).toHaveAttribute('aria-expanded', 'false');
  });
});

test.describe('typing', () => {
  test('searches once after a pause and lists the results in the combobox', async ({ page }) => {
    const searches = trackSearches(page);
    await page.goto('/');
    await combobox(page).pressSequentially('admm', { delay: 40 });
    const listbox = page.getByRole('listbox');
    await expect(listbox).toBeVisible();
    await expect(combobox(page)).toHaveAttribute('aria-expanded', 'true');
    // The field controls the listbox: the same generated id on both, read together.
    await expect(async () => {
      const id = await listbox.getAttribute('id');
      expect(id).toBeTruthy();
      expect(await combobox(page).getAttribute('aria-controls')).toBe(id);
    }).toPass();
    const options = listbox.getByRole('option');
    await expect(options.first()).toContainText('ADMMIT AS');
    await expect(options.first()).toContainText('813 235 552 · 62.100 Dataprogrammeringstjenester · Vindafjord');
    // At most eight, and the status names how many are shown.
    await expect(async () => {
      const shown = await options.count();
      expect(shown).toBeLessThanOrEqual(8);
      expect(await status(page).textContent()).toBe(`${shown} treff`);
    }).toPass();
    // One request for the whole word, and nothing navigated.
    expect(searches).toHaveLength(1);
    await expect(page).toHaveURL('/');
  });

  test('arrow keys move, Escape closes, Enter opens the active result', async ({ page }) => {
    await page.goto('/');
    await combobox(page).fill('admmit');
    const first = page.getByRole('option').first();
    await expect(first).toBeVisible();
    await expect(combobox(page)).not.toHaveAttribute('aria-activedescendant', /.+/);

    await combobox(page).press('ArrowDown');
    await expect(async () => {
      const id = await first.getAttribute('id');
      expect(id).toBeTruthy();
      expect(await combobox(page).getAttribute('aria-activedescendant')).toBe(id);
    }).toPass();
    await expect(first).toHaveAttribute('aria-selected', 'true');

    await combobox(page).press('Escape');
    await expect(combobox(page)).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByRole('listbox')).toBeHidden();

    await combobox(page).press('ArrowDown');
    await expect(combobox(page)).toHaveAttribute('aria-expanded', 'true');
    await combobox(page).press('Enter');
    await page.waitForURL(`**/analyse/${ADMMIT}/oversikt`);
  });

  test('a click on a result opens it', async ({ page }) => {
    await page.goto('/');
    await combobox(page).fill('admmit');
    await page.getByRole('option', { name: /ADMMIT AS/ }).click();
    await page.waitForURL(`**/analyse/${ADMMIT}/oversikt`);
  });

  test('typing the ninth digit opens nothing; fewer digits make no request and no error', async ({ page }) => {
    const searches = trackSearches(page);
    await page.goto('/');
    await combobox(page).pressSequentially('81323555', { delay: 20 });
    await page.waitForTimeout(600);
    expect(searches).toHaveLength(0);
    await expect(combobox(page)).not.toHaveAttribute('aria-invalid', 'true');
    await expect(status(page)).toHaveText('');

    await combobox(page).press('2');
    await expect(page.getByRole('option')).toHaveCount(1);
    await page.waitForTimeout(400);
    await expect(page).toHaveURL('/');
  });

  test('folds accents: "algard" finds ÅLGÅRD DATA AS', async ({ page }) => {
    await page.goto('/');
    await combobox(page).fill('algard');
    await expect(page.getByRole('option', { name: /ÅLGÅRD DATA AS/ })).toBeVisible();
  });

  test('a result without a municipality shows orgnr and industry only', async ({ page }) => {
    await page.goto('/');
    await combobox(page).fill('fujitsu finland');
    const option = page.getByRole('option', { name: /FUJITSU FINLAND OY/ });
    await expect(option).toContainText('811 873 772 · 62.100 Dataprogrammeringstjenester');
    await expect(option).not.toContainText('Dataprogrammeringstjenester ·');
  });

  test('a result without an industry name shows the code alone', async ({ page }) => {
    // 920768695 KIRKEBY GÅRDSDRIFT: stored under 62.100 with a NULL
    // naeringskode1_beskrivelse (Story 1.5a), municipality BÆRUM.
    await page.goto('/');
    await combobox(page).fill('920768695');
    const option = page.getByRole('option', { name: /KIRKEBY GÅRDSDRIFT/ });
    await expect(option.locator('span').nth(1)).toHaveText('920 768 695 · 62.100 · Bærum');
  });
});

test.describe('submit', () => {
  test('a nine-digit orgnr that matches exactly goes straight to the analysis', async ({ page }) => {
    await page.goto('/');
    await combobox(page).fill(formatOrgnr(DEMO_A.orgnr));
    await submit(page).click();
    await page.waitForURL(`**/analyse/${DEMO_A.orgnr}/oversikt`);
  });

  test('a valid orgnr not in the database shows the not-in-database copy and the demo links', async ({ page }) => {
    await page.goto('/');
    await combobox(page).fill(UNKNOWN);
    await combobox(page).press('Enter');
    await expect(status(page)).toHaveText(
      'Peerless har ikke data for dette organisasjonsnummeret ennå. Foreløpig dekker vi dataprogrammeringstjenester (62.100).',
    );
    // Straight to Oversikt, not the bare path, which redirects (review of PR #107).
    await expect(searchForm(page).getByRole('link', { name: DEMO_A.navn })).toHaveAttribute('href', `/analyse/${DEMO_A.orgnr}/oversikt`);
    await expect(searchForm(page).getByRole('link', { name: DEMO_B.navn })).toHaveAttribute('href', `/analyse/${DEMO_B.orgnr}/oversikt`);
    // C is the front page's example only, never the search's (decision 4).
    await expect(searchForm(page).getByRole('link')).toHaveCount(2);
    await expect(page).toHaveURL('/');
  });

  test('a name with no match shows the no-match copy in the live region and the demo links', async ({ page }) => {
    await page.goto('/');
    await combobox(page).fill('zzqxjvw');
    await submit(page).click();
    await expect(status(page)).toHaveText(
      'Ingen treff på «zzqxjvw». Peerless har foreløpig bare selskaper i dataprogrammeringstjenester (62.100).',
    );
    await expect(searchForm(page).getByRole('link', { name: DEMO_A.navn })).toBeVisible();
    await expect(page.getByRole('option')).toHaveCount(0);
  });

  // Review of PR #107: the search's own demo links, shown with no match,
  // prefetch nothing either, in view or hovered, as the front page's examples
  // do (AD-10). Waits a bounded time for the prefetch request itself.
  test("the search's demo links prefetch nothing", async ({ page }) => {
    const demos = new Set([DEMO_A.orgnr, DEMO_B.orgnr]);
    const isDemoRequest = (url: string) => {
      const orgnr = /^\/analyse\/(\d{9})/.exec(new URL(url).pathname)?.[1];
      return orgnr !== undefined && demos.has(orgnr);
    };
    const requested: string[] = [];
    page.on('request', (request) => {
      if (isDemoRequest(request.url())) requested.push(request.url());
    });
    await page.goto('/');
    await combobox(page).fill('zzqxjvw');
    await submit(page).click();
    const links = searchForm(page).getByRole('link');
    await expect(links).toHaveCount(2);
    for (const index of [0, 1]) {
      await links.nth(index).scrollIntoViewIfNeeded();
      await links.nth(index).hover();
    }
    const prefetched = await page.waitForRequest((request) => isDemoRequest(request.url()), { timeout: 3_000 }).then(
      (request) => request.url(),
      () => null,
    );
    expect(prefetched).toBeNull();
    expect(requested).toEqual([]);
  });

  test('an empty field shows the empty message and makes no request', async ({ page }) => {
    const searches = trackSearches(page);
    await page.goto('/');
    await combobox(page).fill('   ');
    await submit(page).click();
    await expect(status(page)).toHaveText(nb['search.empty']);
    expect(searches).toHaveLength(0);
  });

  for (const [input, message] of [
    [MISTYPED, nb['search.orgnrChecksum']],
    ['81323555', nb['search.orgnrLength']],
    ['8132355520', nb['search.orgnrLength']],
  ] as const) {
    test(`"${input}" shows "${message}" with the error state, and no request`, async ({ page }) => {
      const searches = trackSearches(page);
      await page.goto('/');
      await combobox(page).fill(input);
      await expect(combobox(page)).not.toHaveAttribute('aria-invalid', 'true');
      await submit(page).click();
      const field = combobox(page);
      await expect(field).toHaveAttribute('aria-invalid', 'true');
      await expect(field).toHaveAccessibleDescription(message);
      await expect(status(page)).toContainText(message);
      await expect(field).toHaveCSS('border-top-width', '2px');
      expect(searches).toHaveLength(0);
    });
  }

  test('validates on blur, not while typing', async ({ page }) => {
    await page.goto('/');
    await combobox(page).fill(MISTYPED);
    await page.waitForTimeout(400);
    await expect(combobox(page)).not.toHaveAttribute('aria-invalid', 'true');
    await combobox(page).blur();
    await expect(combobox(page)).toHaveAttribute('aria-invalid', 'true');
    await expect(status(page)).toHaveText(nb['search.orgnrChecksum']);
  });

  test('a name containing digits is a name search', async ({ page }) => {
    await page.goto('/');
    await combobox(page).fill('1881 Media');
    await submit(page).click();
    await expect(combobox(page)).not.toHaveAttribute('aria-invalid', 'true');
    await expect(status(page)).not.toContainText(nb['search.orgnrLength']);
  });

  test('loading: the field is read-only, the button disabled and "Henter analysen …" announced', async ({ page }) => {
    let release: () => void = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route('**/api/sok**', async (route) => {
      await held;
      await route.continue();
    });
    await page.goto('/');
    await combobox(page).fill(UNKNOWN);
    await submit(page).click();
    await expect(status(page)).toHaveText(nb['search.loading']);
    await expect(combobox(page)).toHaveAttribute('readonly', '');
    await expect(submit(page)).toBeDisabled();
    release();
    await expect(status(page)).toContainText('Peerless har ikke data');
    await expect(submit(page)).toBeEnabled();
  });
});

test.describe('failure', () => {
  test('a failed request shows the alert and no results', async ({ page }) => {
    await page.route('**/api/sok**', (route) => route.fulfill({ status: 500, body: '{}' }));
    await page.goto('/');
    await combobox(page).fill('admmit');
    await expect(alert(page)).toHaveText(nb['search.failed']);
    await expect(page.getByRole('option')).toHaveCount(0);
    await expect(combobox(page)).toHaveAttribute('aria-expanded', 'false');
  });

  // Story 5.7 (UX-DR68): the failure state at phone width.
  test('at 320 px the failure alert does not scroll sideways', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.route('**/api/sok**', (route) => route.fulfill({ status: 500, body: '{}' }));
    await page.goto('/');
    await combobox(page).fill('admmit');
    await expect(alert(page)).toHaveText(nb['search.failed']);
    await noSidewaysScroll(page);
  });

  test('a network error on submit shows the alert', async ({ page }) => {
    await page.route('**/api/sok**', (route) => route.abort());
    await page.goto('/');
    await combobox(page).fill(DEMO_A.orgnr);
    await submit(page).click();
    await expect(alert(page)).toHaveText(nb['search.failed']);
    await expect(page).toHaveURL('/');
  });
});

test.describe('the API', () => {
  test('answers 400 for q over 100 characters and for a mistyped orgnr', async ({ request }) => {
    expect((await request.get(`/api/sok?q=${'a'.repeat(101)}`)).status()).toBe(400);
    expect((await request.get(`/api/sok?q=${MISTYPED}`)).status()).toBe(400);
  });

  // Two characters, so the query gets past the route's two-character minimum
  // and reaches the LIKE escaping. A single "%" returns [] before any query.
  for (const query of ['%%', '_%']) {
    test(`"${query}" does not return every company`, async ({ request }) => {
      const response = await request.get(`/api/sok?q=${encodeURIComponent(query)}`);
      expect(response.status()).toBe(200);
      // No stored name contains "%" or "_" (the seed, as test/db/search.test.ts says), so a literal match finds
      // none, and an unescaped wildcard would return the first 8: exactly [] tells them apart.
      expect(await response.json()).toEqual([]);
    });
  }

  test('accepts no method but GET', async ({ request }) => {
    expect((await request.post('/api/sok?q=admmit')).status()).toBe(405);
  });
});

for (const width of [375, 320]) {
  test.describe(`at ${width} px`, () => {
    test.use({ viewport: { width, height: 800 } });

    test('the field and a full-width button stack, the steps stack, targets are at least 24 px, no sideways scroll', async ({
      page,
    }) => {
      await page.goto('/');
      await expect(async () => {
        const field = await combobox(page).boundingBox();
        const button = await submit(page).boundingBox();
        if (field === null || button === null) throw new Error('field or button not rendered');
        expect(button.y).toBeGreaterThanOrEqual(field.y + field.height);
        expect(Math.abs(button.width - field.width)).toBeLessThanOrEqual(1);
        expect(field.height).toBe(56);
        expect(button.height).toBe(52);
      }).toPass();

      const steps = page.locator('main ol > li');
      await expect(async () => {
        const boxes = await steps.evaluateAll((items) => items.map((item) => item.getBoundingClientRect().toJSON()));
        for (let i = 1; i < boxes.length; i += 1) expect(boxes[i].y).toBeGreaterThan(boxes[i - 1].y + boxes[i - 1].height - 1);
      }).toPass();

      // With the results list and the no-match state open as well.
      await combobox(page).fill('data');
      await expect(page.getByRole('option').first()).toBeVisible();

      const targets = page.locator('main a, main button, main input, footer a, [role="option"]');
      await expect(async () => {
        for (const box of await targets.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()))) {
          expect(box.width).toBeGreaterThanOrEqual(24);
          expect(box.height).toBeGreaterThanOrEqual(24);
        }
      }).toPass();

      await expect(async () => {
        const scroll = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          bodyScrollWidth: document.body.scrollWidth,
          innerWidth: window.innerWidth,
        }));
        expect(scroll.scrollWidth).toBeLessThanOrEqual(scroll.innerWidth);
        expect(scroll.bodyScrollWidth).toBeLessThanOrEqual(scroll.innerWidth);
      }).toPass();

      await combobox(page).fill('zzqxjvw');
      await submit(page).click();
      await expect(searchForm(page).getByRole('link', { name: DEMO_B.navn })).toBeVisible();
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    });
  });
}

test('on desktop the field and button sit side by side and the steps in three columns', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto('/');
  await expect(async () => {
    const field = await combobox(page).boundingBox();
    const button = await submit(page).boundingBox();
    if (field === null || button === null) throw new Error('field or button not rendered');
    expect(field.height).toBe(60);
    expect(Math.abs(button.y - field.y)).toBeLessThanOrEqual(1);
  }).toPass();
  await expect
    .poll(async () => new Set(await page.locator('main ol > li').evaluateAll((items) => items.map((i) => i.getBoundingClientRect().y))).size)
    .toBe(1);
});
