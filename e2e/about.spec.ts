// "Slik fungerer Peerless" in the browser (Story 5.6; FR-72, UX-DR35,
// UX-DR66): the footer's source line and the "Ikke i demodataene" popover
// land on their sections; at 375 and 320 px the body never scrolls sideways,
// the contents are a bordered box above the sections and the header and
// footer links resolve; at 1280 px the contents stay in view while the page
// scrolls, and a click on an entry moves focus to its section's h2.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';
import { noSidewaysScroll, OUTSIDE } from './seed.ts';
import { ABOUT_SECTIONS } from '../src/components/about-anchors.ts';
import nb from '../src/messages/nb.json' with { type: 'json' };

const PATH = '/slik-fungerer-peerless';
const contents = (page: Page) => page.getByTestId('about-contents');

test('the footer and the popover links land on their sections', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('contentinfo').getByRole('link', { name: nb['footer.sources'] }).click();
  await expect(page).toHaveURL(new RegExp(`${PATH}#kilder$`));
  await expect(page.locator('#kilder')).toBeInViewport();
  await expect(page.locator('#kilder')).toBeFocused();
  await expect(page.locator('#kilder')).toHaveText(nb['about.sources.title']);

  // The "Ikke i demodataene" popover of a company outside the demo data.
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/analyse/${OUTSIDE.orgnr}/nokkeltall`);
  const own = page.getByRole('region', { name: nb['keyFigures.regionLabel'] }).locator('tr[data-figure="kfd"] td[data-cell="own"]');
  await own.getByRole('button', { name: nb['keyFigures.moreAbout'] }).click();
  await page.locator('[id="kf-d-pop-kfd"]').getByRole('link', { name: nb['keyFigures.notInDataset.popoverLink'] }).click();
  await expect(page).toHaveURL(new RegExp(`${PATH}#arsregnskap$`));
  await expect(page.locator('#arsregnskap')).toBeInViewport();
  await expect(page.locator('#arsregnskap')).toBeFocused();
  await expect(page.locator('#arsregnskap')).toHaveText(nb['about.sources.documents']);
});

for (const width of [375, 320]) {
  test(`no horizontal scroll at 375 and 320 px: ${width} px`, async ({ page, request }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(PATH);
    await expect(page.locator('main section h2')).toHaveCount(ABOUT_SECTIONS.length);
    await noSidewaysScroll(page);
    // The contents: a bordered box above the first section, not sticky.
    await expect(contents(page)).toBeVisible();
    // Preflight gives every element a solid border style of width 0, so the width is what shows a border.
    await expect(contents(page)).toHaveCSS('border-top-style', 'solid');
    await expect(contents(page)).toHaveCSS('border-top-width', '1px');
    await expect(contents(page)).toHaveCSS('position', 'static');
    await expect(async () => {
      const box = await contents(page).boundingBox();
      const first = await page.locator(`#${ABOUT_SECTIONS[0]?.id ?? ''}`).boundingBox();
      if (box === null || first === null) throw new Error('not rendered');
      expect(box.y + box.height).toBeLessThanOrEqual(first.y);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
    }).toPass();
    // The header and footer links resolve.
    const how = page.getByRole('banner').getByRole('link', { name: nb['shell.how'], exact: true });
    await expect(how).toHaveAttribute('href', PATH);
    const sources = page.getByRole('contentinfo').getByRole('link', { name: nb['footer.sources'] });
    await expect(sources).toHaveAttribute('href', `${PATH}#kilder`);
    expect((await request.get(PATH)).status()).toBe(200);
    await sources.click();
    await expect(page.locator('#kilder')).toBeFocused();
    await expect(page.locator('#kilder')).toBeInViewport();
    await how.click();
    await expect(page).toHaveURL(new RegExp(`${PATH}$`));
    await expect(page.locator('main h1')).toHaveText(nb['about.title']);
    await noSidewaysScroll(page);
  });
}

test('the contents stay in view and move focus', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(PATH);
  await expect(contents(page)).toHaveCSS('position', 'sticky');
  const links = contents(page).getByRole('link');
  await expect(links).toHaveCount(ABOUT_SECTIONS.length);
  await expect(links).toHaveText(ABOUT_SECTIONS.map((section) => nb[section.title]));
  // Every entry, clicked in turn from the bottom up: the section's h2 takes focus, and the contents stay in view.
  for (const section of [...ABOUT_SECTIONS].reverse()) {
    await contents(page).getByRole('link', { name: nb[section.title], exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${PATH}#${section.id}$`));
    await expect(page.locator(`h2#${section.id}`)).toBeFocused();
    await expect(page.locator(`h2#${section.id}`)).toBeInViewport();
    await expect(contents(page)).toBeInViewport();
  }
  // Scrolled to the end, the contents are still in view. The loop ends on the first section, so
  // the page is scrolled from where it stands to its foot, not only past 0 (Story 5.6 review).
  await page.mouse.wheel(0, 20_000);
  await expect
    .poll(() => page.evaluate(() => window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1))
    .toBe(true);
  await expect(contents(page)).toBeInViewport();
});
