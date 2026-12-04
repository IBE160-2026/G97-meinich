import type { Locator } from '@playwright/test';
import { expect, test } from './fixtures.ts';
import { A, noSidewaysScroll, tabs } from './seed.ts';
import nb from '../src/messages/nb.json' with { type: 'json' };

/** The lines `locator` wraps to, polled until the layout settles. */
const expectLineCount = (locator: Locator) =>
  expect.poll(() =>
    locator.evaluate((el) => {
      const lineHeight = parseFloat(getComputedStyle(el).lineHeight);
      return Math.round(el.getBoundingClientRect().height / lineHeight);
    }),
  );

for (const width of [375, 320]) {
  test.describe(`shell at ${width} px`, () => {
    test.use({ viewport: { width, height: 800 } });

    test('renders the header and footer in Norwegian without horizontal scroll', async ({
      page,
    }) => {
      await page.goto('/');

      await expect(page.locator('html')).toHaveAttribute('lang', 'nb');

      const header = page.getByRole('banner');
      await expect(header.getByRole('link', { name: nb['shell.brand'], exact: true })).toHaveAttribute('href', '/');
      await expect(header.getByRole('link', { name: nb['shell.how'], exact: true })).toHaveAttribute(
        'href',
        '/slik-fungerer-peerless',
      );
      await expect(page.getByRole('contentinfo')).toContainText(nb['footer.source']);

      await noSidewaysScroll(page);

      // The link wraps to exactly two lines and stays inside the viewport.
      // Measure with the webfont in place, not the fallback.
      await page.evaluate(() => document.fonts.ready);
      const how = page.getByTestId('header-how');
      await expectLineCount(how).toBe(2);
      await expect(async () => {
        const box = await how.boundingBox();
        if (box === null) throw new Error('header link not rendered');
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
      }).toPass();
    });
  });
}

test('the header link stays on one line on desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  await expectLineCount(page.getByTestId('header-how')).toBe(1);
});

// Story 5.8, decision 1: the tab is «Sammenlignbare», longer than «Peers».
// At 375 px the four labels may wrap, but neither the tab bar nor the body
// scrolls sideways, on any tab; no label is marked as English any more. The
// labels fit on one line at 375 px, so 320 px, the reflow floor, is checked
// too: there they must wrap.
test('the tab bar with Sammenlignbare does not scroll at 375 px', async ({ page }) => {
  for (const [width, fane] of [
    [375, 'oversikt'],
    [375, 'peers'],
    [375, 'nokkeltall'],
    [375, 'verdi'],
    [320, 'peers'],
  ] as const) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(`/analyse/${A.orgnr}/${fane}`);
    const bar = tabs(page);
    await expect(bar.getByRole('link')).toHaveText([nb['tabs.oversikt'], 'Sammenlignbare', nb['tabs.nokkeltall'], nb['tabs.verdi']]);
    await expect(bar.locator('[lang]')).toHaveCount(0);
    await expect
      .poll(() =>
        bar.evaluate((nav) => {
          const list = nav.querySelector('ul');
          return list !== null && nav.scrollWidth <= nav.clientWidth && list.scrollWidth <= list.clientWidth;
        }),
      )
      .toBe(true);
    await noSidewaysScroll(page);
  }
});
