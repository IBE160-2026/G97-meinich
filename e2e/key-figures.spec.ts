// The key-figure table (Stories 1.8, 3.1b) against the production build and
// the loaded demo seed: every cell against the engine run on the seed, the
// scroll region, below the floor, `ekskl`, another currency, the phone
// table and the payload; since Story 3.1b, the document rows of a subject
// outside the demo data, the info popover, and every row on the phone; since
// Story 3.2, the two decomposition fold-outs. Story 5.4: the subject is
// OUTSIDE (e2e/seed.ts), a company outside the demo data chosen by a fixed
// rule, as the placeholder demo A was; demo A is in the demo data now, and
// its table is tested in e2e/demo-waterfall.spec.ts.
import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';
import nb from '../src/messages/nb.json' with { type: 'json' };
import {
  formatCount,
  formatKronerExact,
  formatPercent,
  formatPercentNumber,
  formatTurnover,
  formatWholePercent,
} from '../src/engine/format.ts';
import type { Comparison } from '../src/engine/types.ts';
import {
  OUTSIDE as A,
  companies,
  documentFigureOrgnrs,
  covered,
  expectedBenchmark,
  expectedGroup,
  expectedPool,
  expectedTurnover,
  newestFiling,
  noSidewaysScroll,
  notice,
  withFiling,
  PROFIT_DRILL_FIELDS,
  expectProfitInputsStated,
} from './seed.ts';
import { expectNoPeerFields } from './payload.ts';
import { narrow } from '../test/narrow.ts';

test.describe('the key-figure table (Story 1.8)', () => {
  const NBSP = ' ';
  const MINUS = '−';
  const region = (page: Page) => page.getByRole('region', { name: nb['keyFigures.regionLabel'] });
  const desktopRow = (page: Page, figure: string) => region(page).locator(`tr[data-figure="${figure}"]`);
  const cell = (page: Page, figure: string, name: string) => desktopRow(page, figure).locator(`td[data-cell="${name}"]`);
  const pct = (value: { toString(): string }) => formatPercent(value.toString());

  test('every cell matches the engine run on the seed', async ({ page }) => {
    const expected = expectedBenchmark(A.orgnr ?? '', 0);
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`/analyse/${A.orgnr}/nokkeltall`);
    await expect(region(page).locator('caption')).toHaveText(nb['keyFigures.caption']);
    await expect(page.getByText(nb['keyFigures.topNote'])).toBeVisible();
    for (const figure of ['driftsmargin', 'totalkapitalrentabilitet', 'egenkapitalandel'] as const) {
      const c = narrow(expected[figure].comparison, 'compared', figure);
      await expect(cell(page, figure, 'own')).toHaveText(pct(c.subject));
      await expect(cell(page, figure, 'median')).toHaveText(pct(c.median));
      await expect(desktopRow(page, figure).locator('th')).toContainText(
        `${formatCount(c.count)} sammenlignbare brukt · ${formatCount(c.leftOut)} utelatt`,
      );
      const lo = formatPercentNumber(c.lowerQuartile.toString());
      const hi = formatPercentNumber(c.upperQuartile.toString());
      const range = lo.startsWith(MINUS) || hi.startsWith(MINUS) ? `${lo} til ${hi}` : `${lo}–${hi}`;
      await expect(cell(page, figure, 'distribution')).toContainText(`${range}${NBSP}%`);
    }
    // Beste fjerdedel and Plassering for the two figures with a direction; egenkapitalandel has none.
    for (const figure of ['driftsmargin', 'totalkapitalrentabilitet'] as const) {
      const best = narrow(expected[figure].comparison, 'compared', figure).best;
      if (best === null) throw new Error(`the subject's ${figure} has no beste fjerdedel`);
      await expect(cell(page, figure, 'best')).toHaveText(pct(best.quartile));
      await expect(cell(page, figure, 'placement')).toHaveText(`bedre enn ${formatWholePercent(best.percentile.toString())}`);
    }
    expect(narrow(expected.egenkapitalandel.comparison, 'compared', 'egenkapitalandel').best).toBeNull();
    // The fixture's state: the subject's driftsmargin is below beste fjerdedel, a profit amount, followed by
    // its "Hvordan er dette regnet?" (Story 3.7).
    const gap = expected.driftsmargin.gap;
    if (gap.kind !== 'amount') throw new Error(`the subject's driftsmargin gap is ${gap.kind}, not an amount`);
    await expect(cell(page, 'driftsmargin', 'gap')).toHaveText(
      `${formatKronerExact(gap.ore.toString())}${nb['keyFigures.perYear']}${nb['provenance.trigger']}`,
    );
    await expect(cell(page, 'totalkapitalrentabilitet', 'gap')).toHaveText(nb['keyFigures.noKroner']);
    await expect(page.getByText(nb['keyFigures.nonSmall'])).toHaveCount(0);
  });

  test('the table sits in a labelled, focusable scroll region with a visible focus style', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`/analyse/${A.orgnr}/nokkeltall`);
    const r = region(page);
    await expect(r).toHaveAttribute('tabindex', '0');
    await expect(r).toHaveCSS('overflow-x', 'auto');
    await expect(r).toHaveCSS('background-attachment', /local/);
    await r.focus();
    await expect(r).toHaveCSS('outline-style', 'solid');
    // The strips are decorative: hidden from assistive technology, never focusable.
    // One per compared row; since Story 3.2 the margin fold-out's two factors draw their own.
    await expect(r.locator('tr[data-figure]').getByTestId('distribution-strip')).toHaveCount(3);
    const strips = r.getByTestId('distribution-strip');
    await expect(strips).toHaveCount(5);
    await expect(r.locator('[data-testid="distribution-strip"]:not([aria-hidden="true"])')).toHaveCount(0);
    await expect(r.locator('[data-testid="distribution-strip"] :is([tabindex], a, button)')).toHaveCount(0);
  });

  // A covered, non-small AS in NOK with fewer than 10 peers at the default band and at least 10 at the widest.
  const belowFloor = companies
    .filter((c) => covered.has(c.naeringskode1 ?? '') && c.organisasjonsform === 'AS' && withFiling.has(c.orgnr ?? ''))
    .filter((c) => {
      const f = newestFiling(c.orgnr ?? '');
      return f.valuta === 'NOK' && f.smaa_foretak === 'f';
    })
    .find((c) => {
      const narrow = expectedBenchmark(c.orgnr ?? '', 0).driftsmargin.comparison;
      const wide = expectedBenchmark(c.orgnr ?? '', 2).driftsmargin.comparison;
      // At most 20 peers can be excluded (MAX_EKSKL), so the widest pool must be at most 29.
      return narrow.kind === 'below_floor' && narrow.count > 0 && wide.kind === 'compared' && wide.count + wide.leftOut <= 29;
    });

  test('below the floor at the default band: the merged cell and the non-small notice; compared once widened', async ({ page }) => {
    if (belowFloor === undefined) throw new Error('no covered non-small AS below the floor at band 0 in the seed');
    const narrow = expectedBenchmark(belowFloor.orgnr ?? '', 0).driftsmargin.comparison;
    if (narrow.kind !== 'below_floor') throw new Error('not below the floor');
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`/analyse/${belowFloor.orgnr}/nokkeltall`);
    await expect(cell(page, 'driftsmargin', 'own')).toHaveText(pct(narrow.subject));
    const merged = cell(page, 'driftsmargin', 'merged');
    await expect(merged).toHaveText(`For få sammenlignbare (${formatCount(narrow.count)} av 10)`);
    await expect(merged).toHaveAttribute('colspan', '5');
    await expect(page.getByTestId('non-small-notice')).toHaveText(nb['keyFigures.nonSmall']);
    await expect(region(page)).not.toContainText(/\d kr/);

    await page.goto(`/analyse/${belowFloor.orgnr}/nokkeltall?band=2`);
    await expect(cell(page, 'driftsmargin', 'merged')).toHaveCount(0);
    await expect(cell(page, 'driftsmargin', 'median')).toBeVisible();
  });

  test('ekskl takes peers out of every figure: excluded until below the floor, and one out of the subject', async ({ page }) => {
    if (belowFloor === undefined) throw new Error('no covered non-small AS below the floor at band 0 in the seed');
    // The same shown group as the Peers tab: excluded peers leave every aggregate.
    // At most MAX_EKSKL (20) can be excluded, so the subject's widest pool is small.
    const ekskl = expectedGroup(belowFloor.orgnr ?? '', 2)
      .slice(9)
      .map((peer) => peer.orgnr);
    const expected = expectedBenchmark(belowFloor.orgnr ?? '', 2, ekskl).driftsmargin.comparison;
    if (expected.kind !== 'below_floor') throw new Error('not below the floor with the exclusions');
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`/analyse/${belowFloor.orgnr}/nokkeltall?band=2&ekskl=${ekskl.join(',')}`);
    await expect(notice(page)).toHaveText('');
    await expect(cell(page, 'driftsmargin', 'merged')).toHaveText(`For få sammenlignbare (${formatCount(expected.count)} av 10)`);

    const one = expectedGroup(A.orgnr ?? '', 0)[0]?.orgnr ?? '';
    const withoutOne = expectedBenchmark(A.orgnr ?? '', 0, [one]).driftsmargin.comparison;
    if (withoutOne.kind !== 'compared') throw new Error('the subject is not compared without one peer');
    await page.goto(`/analyse/${A.orgnr}/nokkeltall?ekskl=${one}`);
    await expect(desktopRow(page, 'driftsmargin').locator('th')).toContainText(`${formatCount(withoutOne.count)} sammenlignbare brukt`);
    await expect(cell(page, 'driftsmargin', 'median')).toHaveText(pct(withoutOne.median));
  });

  // Every covered AS reporting in USD in the seed has an empty pool, so this
  // checks only that such a page writes no "kr" amount in its table (every
  // figure is below the floor). That the page gives the engine the subject's
  // valuta, and a compared USD subject gets not_nok, is tested in
  // test/analysis/shown-group.test.ts.
  test('a subject not in NOK shows no kroner amount', async ({ page }) => {
    const usd = companies.find(
      (c) =>
        covered.has(c.naeringskode1 ?? '') &&
        c.organisasjonsform === 'AS' &&
        withFiling.has(c.orgnr ?? '') &&
        newestFiling(c.orgnr ?? '').valuta === 'USD',
    );
    if (usd === undefined) throw new Error('no covered AS reporting in USD in the seed');
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`/analyse/${usd.orgnr}/nokkeltall`);
    await expect(page.getByTestId('key-figure-table')).toBeVisible();
    await expect(page.getByTestId('key-figure-table')).not.toContainText(/\d kr/);
  });

  for (const width of [375, 320]) {
    test(`at ${width} px: the phone table, an expansion that opens and closes, no sideways scroll`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(`/analyse/${A.orgnr}/nokkeltall`);
      await expect(region(page)).toBeHidden();
      const phone = page.locator('table[data-layout="phone"]');
      await expect(phone).toBeVisible();
      await noSidewaysScroll(page);
      const button = phone.getByRole('button', { name: nb['fig.driftsmargin'] });
      await expect(button).toHaveAttribute('aria-expanded', 'false');
      await expect(button).toHaveAttribute('aria-controls', 'kf-p-exp-driftsmargin');
      const expansion = page.locator('[id="kf-p-exp-driftsmargin"]');
      await expect(expansion).toBeHidden();
      await button.click();
      await expect(button).toHaveAttribute('aria-expanded', 'true');
      await expect(expansion).toBeVisible();
      await expect(expansion).toContainText(nb['keyFigures.col.median']);
      await noSidewaysScroll(page);
      await button.click();
      await expect(expansion).toBeHidden();
      await expect(async () => {
        const box = await phone.boundingBox();
        if (box === null) throw new Error('phone table not rendered');
        expect(box.x + box.width).toBeLessThanOrEqual(width);
      }).toPass();
    });
  }

  test('the HTML and the RSC payload carry no peer orgnr, peer key-figure amount or server field', async ({ request }) => {
    expectProfitInputsStated(A.orgnr ?? '');
    await expectNoPeerFields(request, `/analyse/${A.orgnr}/nokkeltall`, {
      pool: expectedPool(A.orgnr ?? '', 0),
      marker: nb['keyFigures.regionLabel'],
      // Story 3.7: the subject's one amount is driftsmargin's, outside the demo data.
      fields: PROFIT_DRILL_FIELDS,
    });
  });

  // Story 3.1b: every document row, in key-figures order, and how they read
  // for a subject outside the demo data (not on the manifest's list).
  const ORDER = [
    'driftsmargin',
    'ebitda',
    'vare',
    'lonn',
    'andre',
    'total',
    'omsArsverk',
    'lonnArsverk',
    'kfd',
    'lgd',
    'oml',
    'totalkapitalrentabilitet',
    'egenkapitalandel',
    'kontant',
    'vekst',
  ];
  // The document rows that take the subject's basis: 7 and 8 are not read in v1 on any basis.
  const OUTSIDE_ROWS = ['ebitda', 'vare', 'lonn', 'andre', 'total', 'kfd', 'lgd', 'oml', 'kontant', 'vekst'];

  test('outside the demo data: document rows withheld', async ({ page }) => {
    expect(documentFigureOrgnrs.has(A.orgnr ?? '')).toBe(false);
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`/analyse/${A.orgnr}/nokkeltall`);
    await expect(region(page).locator('tr[data-figure]')).toHaveCount(ORDER.length);
    await expect.poll(() => region(page).locator('tr[data-figure]').evaluateAll((rows) => rows.map((r) => r.getAttribute('data-figure')))).toEqual(ORDER);
    // One State block, and every withheld cell points to it.
    const state = page.getByText(nb['keyFigures.notInDataset.state']);
    await expect(state).toHaveCount(1);
    await expect(state).toBeVisible();
    // NOT_IN_DATASET_ID in src/components/analysis/key-figure-table.tsx.
    const stateId = 'kf-not-in-dataset';
    await expect(state).toHaveAttribute('id', stateId);
    for (const figure of OUTSIDE_ROWS) {
      const own = cell(page, figure, 'own');
      await expect(own, figure).toContainText(nb['analysis.figures.notInDataset']);
      await expect(own, figure).toHaveAttribute('aria-describedby', stateId);
      await expect(cell(page, figure, 'merged'), figure).not.toContainText(/\d/);
    }
    // The API rows are compared as for every company.
    for (const figure of ['driftsmargin', 'totalkapitalrentabilitet', 'egenkapitalandel']) {
      await expect(cell(page, figure, 'median'), figure).toBeVisible();
      await expect(cell(page, figure, 'own'), figure).not.toHaveAttribute('aria-describedby', /./);
    }

    // The info button: a real button named "Mer om dette", toggled by click, Enter and Space,
    // closed by Esc (focus back on the button) and by a click outside.
    const button = cell(page, 'kfd', 'own').getByRole('button', { name: nb['keyFigures.moreAbout'] });
    await expect(button).toHaveText(/ⓘ/);
    await expect(button).toHaveAttribute('aria-controls', 'kf-d-pop-kfd');
    const text = page.locator('[id="kf-d-pop-kfd"]');
    await expect(button).toHaveAttribute('aria-expanded', 'false');
    await expect(text).toBeHidden();
    await button.click();
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    await expect(text.locator('[data-popover-text]')).toHaveText(nb['keyFigures.notInDataset.popover']);
    await expect(text).toBeVisible();
    // Story 5.4: it links to "Kilder og lisens"'s paragraph on the documents.
    await expect(text.getByRole('link', { name: nb['keyFigures.notInDataset.popoverLink'] })).toHaveAttribute(
      'href',
      '/slik-fungerer-peerless#arsregnskap',
    );
    // It stays open while hovered, and when the pointer moves over the text.
    await text.hover();
    await expect(text).toBeVisible();
    // Moving the pointer away does not close it either.
    await page.mouse.move(5, 5);
    await expect(text).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(text).toBeHidden();
    await expect(button).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(text).toBeVisible();
    await page.keyboard.press('Space');
    await expect(text).toBeHidden();
    await button.click();
    await expect(text).toBeVisible();
    await page.getByRole('heading', { level: 2 }).click();
    await expect(text).toBeHidden();
    await expect(button).toHaveAttribute('aria-expanded', 'false');
  });

  for (const width of [375, 320]) {
    test(`phone: every row expands, no sideways scroll (${width} px)`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(`/analyse/${A.orgnr}/nokkeltall`);
      const phone = page.locator('table[data-layout="phone"]');
      await expect(phone).toBeVisible();
      // The cost-share row group's heading spans the three columns.
      await expect(phone.locator('th[scope="rowgroup"]')).toHaveText(nb['keyFigures.costShare.group']);
      await noSidewaysScroll(page);
      const buttons = phone.locator('button[aria-controls^="kf-p-exp-"]');
      await expect.poll(() => buttons.evaluateAll((all) => all.map((b) => b.getAttribute('aria-controls')))).toEqual(
        ORDER.map((figure) => `kf-p-exp-${figure}`),
      );
      for (const figure of ORDER) {
        const button = phone.locator(`button[aria-controls="kf-p-exp-${figure}"]`);
        const expansion = page.locator(`[id="kf-p-exp-${figure}"]`);
        await expect(expansion, figure).toBeHidden();
        await button.click();
        await expect(button, figure).toHaveAttribute('aria-expanded', 'true');
        await expect(expansion, figure).toBeVisible();
        await expect(expansion, figure).toContainText(nb['keyFigures.col.count']);
        await noSidewaysScroll(page);
      }
      // An open info popover on the phone still fits the screen.
      const info = phone.locator('tr:has(button[aria-controls="kf-p-exp-kfd"])').getByRole('button', { name: nb['keyFigures.moreAbout'] });
      await info.click();
      await expect(page.locator('[id="kf-p-pop-kfd"]')).toBeVisible();
      await noSidewaysScroll(page);
      await expect(async () => {
        const box = await phone.boundingBox();
        if (box === null) throw new Error('phone table not rendered');
        expect(box.x + box.width).toBeLessThanOrEqual(width);
      }).toPass();
    });
  }
});

// Story 3.2: the two decomposition fold-outs (FR-26). The subject is not on
// the manifest's list, so it is outside the demo data: the
// margin fold-out is compared (both factors are API), the pay fold-out is
// not read in v1.
test.describe('the decomposition fold-outs (Story 3.2)', () => {
  const region = (page: Page) => page.getByRole('region', { name: nb['keyFigures.regionLabel'] });
  const phone = (page: Page) => page.locator('table[data-layout="phone"]');
  const companyName = A.navn ?? '';

  /** What a compared factor shows for the engine's comparison. */
  async function expectFactor(
    factor: Locator,
    label: string,
    c: Extract<Comparison, { readonly kind: 'compared' }>,
    format: (value: string) => string,
  ): Promise<void> {
    await expect(factor).toContainText(label);
    await expect(factor).toContainText(companyName);
    await expect(factor).toContainText(format(c.subject.toString()));
    await expect(factor).toContainText(`${formatCount(c.count)} sammenlignbare brukt · ${formatCount(c.leftOut)} utelatt`);
    await expect(factor).toContainText(`${nb['keyFigures.col.median']}${format(c.median.toString())}`);
    await expect(factor.getByTestId('distribution-strip')).toHaveCount(1);
    // No beste fjerdedel, Plassering or kroner in a factor.
    await expect(factor).not.toContainText(/bedre enn|kronebeløp|\d kr/);
  }

  test('margin or capital: each factor against the engine', async ({ page }) => {
    const api = expectedBenchmark(A.orgnr ?? '', 0);
    const margin = api.driftsmargin.comparison;
    const turnover = expectedTurnover(A.orgnr ?? '', 0).comparison;
    if (margin.kind !== 'compared' || turnover.kind !== 'compared') {
      throw new Error('the subject: both factors are compared at the default band');
    }
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`/analyse/${A.orgnr}/nokkeltall`);
    const fold = region(page).locator('tr[data-foldout="margin"]');
    // An h3 whose name is the heading alone: the caret is aria-hidden.
    await expect(fold.getByRole('heading', { level: 3 })).toHaveAccessibleName(nb['keyFigures.foldout.margin']);
    const button = fold.getByRole('button', { name: nb['keyFigures.foldout.margin'] });
    await expect(button).toHaveAttribute('aria-expanded', 'false');
    await expect(button).toHaveAttribute('aria-controls', 'kf-d-fold-margin');
    const body = page.locator('[id="kf-d-fold-margin"]');
    await expect(body).toBeHidden();
    await button.click();
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    await expect(body).toBeVisible();
    const factors = body.locator('[data-factor]');
    await expect(factors).toHaveCount(2);
    await expectFactor(factors.nth(0), nb['fig.driftsmargin'], margin, formatPercent);
    await expectFactor(factors.nth(1), nb['fig.tkOml'], turnover, formatTurnover);
    await expect(factors.nth(1)).toContainText(nb['keyFigures.dir.none']);
    await expect(body).not.toContainText(nb['fig.oml']);
    // Neither product of the factors is shown.
    for (const product of [margin.subject.mul(turnover.subject), margin.median.mul(turnover.median)]) {
      await expect(body).not.toContainText(formatPercent(product.toString()));
      await expect(body).not.toContainText(formatTurnover(product.toString()));
    }

    // "Lønnsnivå eller produktivitet?": both factors not read in v1, with no median, count or strip.
    const pay = region(page).locator('tr[data-foldout="pay"]');
    const payButton = pay.getByRole('button', { name: nb['keyFigures.foldout.pay'] });
    await payButton.click();
    await expect(payButton).toHaveAttribute('aria-controls', 'kf-d-fold-pay');
    const payBody = page.locator('[id="kf-d-fold-pay"]');
    const payFactors = payBody.locator('[data-factor]');
    await expect(payFactors).toHaveCount(2);
    for (const [i, label] of [nb['fig.lonnArsverk'], nb['fig.omsArsverk']].entries()) {
      await expect(payFactors.nth(i)).toContainText(label);
      await expect(payFactors.nth(i)).toContainText(nb['analysis.figures.notReadInV1']);
      await expect(payFactors.nth(i)).toContainText(nb['analysis.figures.notReadInV1.notes']);
    }
    await expect(payBody).not.toContainText(nb['keyFigures.col.median']);
    await expect(payBody).not.toContainText('sammenlignbare brukt');
    await expect(payBody.getByTestId('distribution-strip')).toHaveCount(0);
  });

  // Story 3.3: the subject is outside the demo data, so "Hva forklarer marginavviket?" reads "Ikke i demodataene".
  test('the waterfall is not in the demo data', async ({ page }) => {
    for (const [width, scope, layout] of [
      [1280, region, 'd'],
      [375, phone, 'p'],
    ] as const) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`/analyse/${A.orgnr}/nokkeltall`);
      const button = scope(page).getByRole('button', { name: nb['keyFigures.foldout.waterfall'] });
      // Open on load since Story 5.8.
      await expect(button).toHaveAttribute('aria-expanded', 'true');
      await expect(button).toHaveAttribute('aria-controls', `kf-${layout}-fold-waterfall`);
      const body = page.locator(`[id="kf-${layout}-fold-waterfall"]`);
      await expect(body).toBeVisible();
      await expect(body.getByTestId('waterfall-absent')).toHaveText(nb['analysis.figures.notInDataset']);
      await expect(body.locator('svg')).toHaveCount(0);
      await expect(body).not.toContainText(/\d\skr/);
      // Story 3.8: no waterfall, so no drill-down of one, anywhere on the page.
      await expect(page.locator('[data-provenance-trigger*="-wf-prov-"]')).toHaveCount(0);
      await noSidewaysScroll(page);
    }
  });

  // Story 5.8, decision 2: "Hva forklarer marginavviket?" is open when the
  // page loads, on the desktop and the phone; the two decompositions stay
  // closed. A press still closes and opens it.
  test('the waterfall is open on load, the other fold-outs closed', async ({ page }) => {
    for (const [width, scope, layout] of [
      [1280, region, 'd'],
      [375, phone, 'p'],
    ] as const) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`/analyse/${A.orgnr}/nokkeltall`);
      const waterfall = scope(page).getByRole('button', { name: nb['keyFigures.foldout.waterfall'] });
      await expect(waterfall).toHaveAttribute('aria-expanded', 'true');
      await expect(page.locator(`[id="kf-${layout}-fold-waterfall"]`)).toBeVisible();
      for (const which of ['margin', 'pay'] as const) {
        await expect(scope(page).getByRole('button', { name: nb[`keyFigures.foldout.${which}`] })).toHaveAttribute('aria-expanded', 'false');
        await expect(page.locator(`[id="kf-${layout}-fold-${which}"]`)).toBeHidden();
      }
      await waterfall.click();
      await expect(waterfall).toHaveAttribute('aria-expanded', 'false');
      await expect(page.locator(`[id="kf-${layout}-fold-waterfall"]`)).toBeHidden();
    }
  });

  /** Side by side from md: the second factor on the first's row, to its right. */
  async function sideBySide(page: Page, body: Locator): Promise<void> {
    await expect(async () => {
      const first = await body.locator('[data-factor]').nth(0).boundingBox();
      const second = await body.locator('[data-factor]').nth(1).boundingBox();
      if (first === null || second === null) throw new Error('factors not rendered');
      expect(second.y).toBe(first.y);
      expect(second.x).toBeGreaterThanOrEqual(first.x + first.width);
    }).toPass();
  }

  /** Stacked below md, at full width: the fold-out spans the phone table and stays on the screen. */
  const stacked = (width: number) => async (page: Page, body: Locator): Promise<void> => {
    await expect(async () => {
      const first = await body.locator('[data-factor]').nth(0).boundingBox();
      const second = await body.locator('[data-factor]').nth(1).boundingBox();
      const table = await phone(page).boundingBox();
      const box = await body.boundingBox();
      if (first === null || second === null || table === null || box === null) throw new Error('fold-out not rendered');
      expect(second.y).toBeGreaterThanOrEqual(first.y + first.height);
      expect(box.width).toBeGreaterThan(table.width * 0.9);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
    }).toPass();
  };

  for (const [width, scope, layout, expectLayout] of [
    [1280, region, 'd', sideBySide],
    [375, phone, 'p', stacked(375)],
    [320, phone, 'p', stacked(320)],
  ] as const) {
    test(`fold-outs: keyboard and phone (${width} px)`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`/analyse/${A.orgnr}/nokkeltall`);
      for (const which of ['margin', 'pay'] as const) {
        const button = scope(page).getByRole('button', { name: nb[`keyFigures.foldout.${which}`] });
        await expect(button).toBeVisible();
        await expect(button).toHaveAttribute('aria-controls', `kf-${layout}-fold-${which}`);
        const body = page.locator(`[id="kf-${layout}-fold-${which}"]`);
        // Closed by default; Enter and Space each open and close it, from the keyboard.
        await expect(button).toHaveAttribute('aria-expanded', 'false');
        await expect(body).toBeHidden();
        await button.focus();
        await page.keyboard.press('Enter');
        await expect(button).toHaveAttribute('aria-expanded', 'true');
        await expect(body).toBeVisible();
        // Side by side from md, stacked below it.
        await expectLayout(page, body);
        await noSidewaysScroll(page);
        // Each key both ways: Enter closes, Space opens and closes.
        await page.keyboard.press('Enter');
        await expect(button).toHaveAttribute('aria-expanded', 'false');
        await expect(body).toBeHidden();
        await page.keyboard.press('Space');
        await expect(button).toHaveAttribute('aria-expanded', 'true');
        await expect(body).toBeVisible();
        await page.keyboard.press('Space');
        await expect(button).toHaveAttribute('aria-expanded', 'false');
        await expect(body).toBeHidden();
      }
    });
  }
});
