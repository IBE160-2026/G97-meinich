// "Hvordan er dette regnet?" (Story 3.7; FR-57, FR-60, FR-64) against the
// production build and the loaded demo seed: the drill-downs of OUTSIDE
// (e2e/seed.ts; Story 5.4: a company outside the demo data with a median
// step, chosen by a fixed rule, as the placeholder demo A was), whose
// values are the engine's, computed here from the seed (e2e/seed.ts); the
// quartile, recomputed from what "Vis fordelingen" shows; the focus moves;
// a company outside the demo data claiming no reconciliation; and every
// surface at 375 and 320 px. Every read after opening a drill-down or "Vis
// fordelingen" first waits for it to be visible.
import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';
import nb from '../src/messages/nb.json' with { type: 'json' };
import { Decimal } from '../src/engine/decimal.ts';
import { formatCount, formatKroner, formatKronerExact, formatPercent, shownPercent, wholeKroner } from '../src/engine/format.ts';
import { apiInputsFromRow } from '../src/engine/inputs.ts';
import { resolveApiInputs } from '../src/engine/key-figures.ts';
import { lineIsApproximate, REGISTER_FIELD_NAMES } from '../src/engine/provenance.ts';
import { percentileInc } from '../src/engine/statistics.ts';
import { DEMO_COMPANIES } from '../src/demo-companies.ts';
import {
  OUTSIDE,
  companyShown,
  dataDate,
  documentFigureOrgnrs,
  expectedBenchmark,
  headerSearch,
  keyFigureRow,
  newestFiling,
  noSidewaysScroll,
  rendered,
} from './seed.ts';

const fill = (id: keyof typeof nb, vars: Record<string, string>) =>
  Object.entries(vars).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, value), nb[id]);
const NBSP = String.fromCharCode(0xa0);
const plain = (text: string) => text.replaceAll(NBSP, ' ');

const orgnr = OUTSIDE.orgnr ?? '';
const navn = OUTSIDE.navn ?? '';
/** A displayed number after an operator, as the drill-down writes it: a negative one in parentheses. */
const operand = (value: string) => (value.startsWith('−') ? `(${value})` : value);

/** The subject's driftsmargin and its profit, as the engine gives them at the default URL. */
function oracle() {
  const benchmark = expectedBenchmark(orgnr, 0);
  const figure = benchmark.driftsmargin;
  const c = figure.comparison;
  if (c.kind !== 'compared' || c.best === null || figure.gap.kind !== 'amount') throw new Error('the subject has a profit amount');
  const row = keyFigureRow(newestFiling(orgnr).brreg_id ?? '');
  const revenue = resolveApiInputs(apiInputsFromRow(row)).sumDriftsinntekter;
  if (revenue === null) throw new Error('the subject has a revenue');
  return {
    c,
    best: c.best,
    gapOre: figure.gap.ore,
    revenueOre: revenue.ore,
    amount: formatKronerExact(figure.gap.ore.toString()),
    atMedian: formatKronerExact(c.median.minus(c.subject).mul(new Decimal(revenue.ore.toString())).toString()),
    driftsresultat: row.driftsresultat_ore,
    sumDriftsinntekter: row.sum_driftsinntekter_ore,
  };
}

const trigger = (scope: Locator | Page, id: string) => scope.locator(`[data-provenance-trigger="${id}"]`);
const body = (scope: Locator | Page, id: string) => scope.locator(`[data-provenance-body="${id}"]`);

/** Opens a drill-down by its trigger and waits for its body. */
async function open(page: Page, id: string): Promise<Locator> {
  await trigger(rendered(page), id).click();
  const drill = body(rendered(page), id);
  await expect(drill).toBeVisible();
  return drill;
}

/** A drill-down's chips, read only inside a retried block, never as a snapshot. */
const chipsOf = (drill: Locator) => drill.locator('[data-provenance-chip]');

/** A target of at least 24 × 24 px, measured once laid out. */
async function expectTarget(target: Locator, label = ''): Promise<void> {
  await expect(async () => {
    const box = await target.boundingBox();
    expect(box?.width ?? 0, label).toBeGreaterThanOrEqual(24);
    expect(box?.height ?? 0, label).toBeGreaterThanOrEqual(24);
  }).toPass();
}

test.describe('the drill-down (Story 3.7)', () => {
  test('values equal the engine: the driftsmargin cell, at the default URL', async ({ page }) => {
    const o = oracle();
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`/analyse/${orgnr}/nokkeltall`);
    await companyShown(page, navn);
    const drill = await open(page, 'kf-d-prov-driftsmargin');
    // Focus on the heading (decision 9).
    await expect(drill.getByRole('heading', { name: nb['provenance.trigger'] })).toBeFocused();
    // The four steps.
    for (const step of ['formula', 'figure', 'filed', 'source'] as const) await expect(drill).toContainText(nb[`provenance.step.${step}`]);
    // The fixture's state, by the displayed-operand rule: (T − r) × revenue from the displayed T, r
    // and revenue is not the displayed amount, so the line reads "≈"; a negative r is in parentheses.
    const T = formatPercent(o.best.quartile.toString());
    const r = formatPercent(o.c.subject.toString());
    const shown = shownPercent(o.best.quartile.toString()).minus(shownPercent(o.c.subject.toString())).mul(wholeKroner(o.revenueOre.toString()));
    expect(lineIsApproximate(shown, wholeKroner(o.gapOre.toString()))).toBe(true);
    await expect(async () => {
      const lines = (await chipsOf(drill).allInnerTexts()).map(plain);
      expect(lines[0]).toBe('(T − r) × sumDriftsinntekter');
      expect(lines[1]).toBe(plain(`(${T} − ${operand(r)}) × ${formatKroner(o.revenueOre.toString())} ≈ ${o.amount} ${nb['keyFigures.perYear']}`));
      expect(lines).toContain(`T = ${plain(formatPercent(o.best.quartile.toString()))}`);
      expect(lines).toContain(`M = ${plain(formatPercent(o.c.median.toString()))}`);
      expect(lines.some((line) => line.startsWith('r = driftsresultat / sumDriftsinntekter') && line.endsWith(plain(formatPercent(o.c.subject.toString()))))).toBe(true);
    }).toPass();
    await expect(drill).toContainText(
      fill('provenance.best', { T: formatPercent(o.best.quartile.toString()), kvartil: nb['provenance.quartile.upper'], n: formatCount(o.c.count) }),
    );
    // The filed values, their data date, the source and the data-quality line: the subject is outside the demo data.
    // "Registerets nøkkeltall: " and the header's data date (the same filing year and read date).
    expect(nb['provenance.date.api'].endsWith(nb['analysis.dataDate'])).toBe(true);
    await expect(async () => {
      const text = plain(await drill.innerText());
      expect(text).toContain(plain(`driftsresultat ${formatKroner(o.driftsresultat ?? '')}`));
      expect(text).toContain(plain(`sumDriftsinntekter ${formatKroner(o.sumDriftsinntekter ?? '')}`));
      expect(text).toContain(plain(nb['provenance.date.api'].replace(nb['analysis.dataDate'], dataDate(orgnr))));
      expect(text).toContain(plain(nb['provenance.source.api']));
    }).toPass();
    await expect(drill.locator('[data-provenance-quality]')).toHaveText(nb['provenance.quality.notInDataset']);
  });

  test('values equal the engine: Verdi at andel=median&multippel=6.5', async ({ page }) => {
    const o = oracle();
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`/analyse/${orgnr}/verdi?andel=median&multippel=6.5`);
    await companyShown(page, navn);
    const profit = await open(page, 'verdi-prov-profit');
    // The median step's profit is (M − r) × sumDriftsinntekter, and its amount the card's.
    // No share line on the profit at the median step: its formula replaces it.
    // (A share line is "{full} kr × {andel} % = {a}".)
    await expect(async () => {
      const lines = (await chipsOf(profit).allInnerTexts()).map(plain);
      expect(lines).toContain('(M − r) × sumDriftsinntekter');
      expect(lines.some((line) => line.endsWith(`${plain(o.atMedian)} ${nb['keyFigures.perYear']}`))).toBe(true);
      expect(lines.filter((line) => / kr × [\d ]+ %/.test(line))).toEqual([]);
    }).toPass();
    await expect(rendered(page).getByTestId('verdi-profit').locator('[data-card="amount"]')).toHaveText(
      fill('verdi.profit.value', { a: o.atMedian, full: o.amount }),
    );
    // EV: the same steps, with the product line the card shows.
    const ev = await open(page, 'verdi-prov-ev');
    await expect(async () => {
      const product = plain(await rendered(page).getByTestId('verdi-ev').locator('[data-ev="product"]').innerText());
      expect((await chipsOf(ev).allInnerTexts()).map(plain)).toContain(product);
    }).toPass();
  });

  // Review: the share line the browser writes into Verdi's drill-down, at 50 % and after a share change.
  test('Verdi: the profit drill-down’s share line is its own card’s, and follows the share', async ({ page }) => {
    const o = oracle();
    // Øre to the whole kroner the page shows, rounded half away from zero (decimal.js's ROUND_HALF_UP).
    const wholeKr = (oreValue: Decimal) => oreValue.div(100).toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
    const line = (percent: number) => {
      const factor = new Decimal(percent).div(100);
      const amount = o.gapOre.mul(factor);
      return {
        // The sign, computed here and not by the app (review): "=" where the shown full, in whole
        // kroner, × the share is the shown amount in whole kroner; "≈" otherwise.
        approximate: !wholeKr(o.gapOre).mul(factor).eq(wholeKr(amount)),
        text: (sign: '=' | '≈') =>
          plain(`${formatKronerExact(o.gapOre.toString())} × ${percent} % ${sign} ${formatKronerExact(amount.toString())}`),
      };
    };
    const at50 = line(50);
    const at25 = line(25);
    const sign = (at: ReturnType<typeof line>) => (at.approximate ? '≈' : '=');
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`/analyse/${orgnr}/verdi`);
    await companyShown(page, navn);
    const drill = await open(page, 'verdi-prov-profit');
    await expect.poll(async () => (await chipsOf(drill).allInnerTexts()).map(plain)).toContain(at50.text(sign(at50)));
    await rendered(page).locator('[data-share-step="25"]').click();
    // Wait for the share to render before reading the drill-down (PR #78).
    await expect(rendered(page).locator('[data-share-step="25"]')).toHaveAttribute('aria-checked', 'true');
    await expect(drill.locator('[data-provenance-chip]', { hasText: ' × 25' })).toHaveCount(1);
    await expect(async () => {
      const lines = (await chipsOf(drill).allInnerTexts()).map(plain);
      expect(lines).toContain(at25.text(sign(at25)));
      expect(lines).not.toContain(at50.text(sign(at50)));
    }).toPass();
  });

  test('outside the demo data: no reconciliation claim', async ({ page }) => {
    // The fixture's state: the subject is not on the committed manifest's list of orgnrs with document figures.
    expect(documentFigureOrgnrs.size).toBeGreaterThan(0);
    expect(documentFigureOrgnrs.has(orgnr)).toBe(false);
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`/analyse/${orgnr}/nokkeltall`);
    await companyShown(page, navn);
    // One trigger in the desktop table: driftsmargin's; no capital cell has an amount.
    await expect(rendered(page).locator('table[data-layout="desktop"] [data-provenance-trigger]')).toHaveCount(1);
    for (const key of ['kfd', 'lgd', 'oml']) await expect(trigger(rendered(page), `kf-d-prov-${key}`)).toHaveCount(0);
    const drill = await open(page, 'kf-d-prov-driftsmargin');
    await expect(drill.locator('[data-provenance-quality]')).toHaveText(nb['provenance.quality.notInDataset']);
    await expect(drill).not.toContainText(nb['provenance.quality.reconciled']);
    // Oversikt: the hero has its drill-down, the capital card none.
    await page.goto(`/analyse/${orgnr}/oversikt`);
    await companyShown(page, navn);
    await expect(trigger(rendered(page), 'hero-prov')).toBeVisible();
    await expect(trigger(rendered(page), 'card-capital-prov')).toHaveCount(0);
  });

  test('"Vis fordelingen": n sorted values, no name, T marked, and T recomputes from them', async ({ page }) => {
    const o = oracle();
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`/analyse/${orgnr}/nokkeltall`);
    await companyShown(page, navn);
    const drill = await open(page, 'kf-d-prov-driftsmargin');
    await drill.getByRole('button', { name: nb['provenance.showDistribution'] }).click();
    const list = drill.locator('[data-provenance-distribution] ol');
    await expect(list).toBeVisible();
    await expect(drill).toContainText(fill('provenance.distribution.caption', { n: formatCount(o.c.count) }));
    await expect(list.locator('li')).toHaveCount(o.c.count);
    await expect(async () => {
      const texts = await list.locator('li').allInnerTexts();
      expect(texts).toHaveLength(o.c.count);
      // Values only: a percent each, never a name or an orgnr.
      // A value of 1 000 % or more has a thousands space, as format.ts writes it.
      for (const value of texts) expect(plain(value)).toMatch(/^−?\d{1,3}(?: \d{3})*,\d %$/);
      const values = texts.map((value) =>
        new Decimal(plain(value).replace(' %', '').replaceAll(' ', '').replace(',', '.').replace('−', '-')).div(100),
      );
      for (let i = 1; i < values.length; i += 1) expect((values[i] as Decimal).gte(values[i - 1] as Decimal)).toBe(true);
      // PERCENTILE.INC at 0,75 on the shown values, written as the page writes T.
      expect(formatPercent(percentileInc(values, '0.75').toString())).toBe(formatPercent(o.best.quartile.toString()));
    }).toPass();
    // The fixture's state: h = (n − 1) × 0,75 has the fraction f = 0,25 for the subject's n, so T lies
    // between two values and both are marked.
    expect(new Decimal(o.c.count - 1).mul('0.75').mod(1).toString()).toBe('0.25');
    await expect(list.locator('li[data-marked]')).toHaveCount(2);
  });

  test('focus: opening moves it to the heading; Lukk and Esc return it to the trigger', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`/analyse/${orgnr}/oversikt`);
    await companyShown(page, navn);
    const button = trigger(rendered(page), 'hero-prov');
    await expect(button).toHaveAttribute('aria-expanded', 'false');
    await expect(button).toHaveAttribute('aria-controls', 'hero-prov-body');
    const drill = await open(page, 'hero-prov');
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    await expect(drill.getByRole('heading', { name: nb['provenance.trigger'] })).toBeFocused();
    await drill.getByRole('button', { name: nb['provenance.close'] }).click();
    await expect(drill).toBeHidden();
    await expect(button).toBeFocused();
    // Esc with focus inside.
    await button.click();
    await expect(drill).toBeVisible();
    await expect(drill.getByRole('heading', { name: nb['provenance.trigger'] })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(drill).toBeHidden();
    await expect(button).toBeFocused();
  });

  // Review: the open state is kept by id outside React, so it must be forgotten when the drill-down
  // unmounts; otherwise the next company's hero drill-down, with the same id, opens unasked.
  test('a drill-down open on one company is closed on the next, after a client navigation', async ({ page }) => {
    const [, demoB] = DEMO_COMPANIES;
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`/analyse/${orgnr}/oversikt`);
    await companyShown(page, navn);
    await open(page, 'hero-prov');
    await headerSearch(page).fill(demoB.navn);
    await page.getByRole('option', { name: demoB.navn }).first().click();
    await companyShown(page, demoB.navn);
    // The fixture's state: demo B's hero has a drill-down too.
    const button = trigger(rendered(page), 'hero-prov');
    await expect(button).toBeVisible();
    await expect(button).toHaveAttribute('aria-expanded', 'false');
    await expect(body(rendered(page), 'hero-prov')).toBeHidden();
  });

  // DESIGN.md: a register field name may break anywhere, so the longest one never widens the page.
  // The subject's own names are short, so the longest register name is put into a chip of the most
  // deeply indented drill-down, Verdi's EV, at 320 px, as a field name is written.
  test('phone: the longest register field name wraps inside its chip at 320 px', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto(`/analyse/${orgnr}/verdi?multippel=6.5`);
    await companyShown(page, navn);
    const drill = await open(page, 'verdi-prov-ev');
    const longest = Object.values(REGISTER_FIELD_NAMES).reduce((a, b) => (b.length > a.length ? b : a));
    expect(longest).toBe('ordinaertResultatFoerSkattekostnad');
    const chip = drill.locator('[data-provenance-chip]').first();
    await chip.evaluate((element, name) => {
      const code = document.createElement('code');
      code.setAttribute('data-provenance-field', '');
      code.textContent = name;
      element.append(code);
    }, longest);
    await expect(chip.locator('code', { hasText: longest })).toBeVisible();
    await noSidewaysScroll(page);
    await expect(async () => {
      const box = await chip.boundingBox();
      if (box === null) throw new Error('chip not rendered');
      expect(box.x + box.width).toBeLessThanOrEqual(320);
    }).toPass();
  });

  for (const width of [375, 320]) {
    test(`phone: every surface open at ${width} px, no sideways scroll, targets at least 24 × 24`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      const targets: Locator[] = [];
      // Nøkkeltall: the driftsmargin row's expansion, its drill-down and its distribution.
      await page.goto(`/analyse/${orgnr}/nokkeltall`);
      await companyShown(page, navn);
      const phone = rendered(page).locator('table[data-layout="phone"]');
      await phone.locator('th button').first().click();
      const table = await open(page, 'kf-p-prov-driftsmargin');
      await table.getByRole('button', { name: nb['provenance.showDistribution'] }).click();
      await expect(table.locator('[data-provenance-distribution] ol')).toBeVisible();
      await noSidewaysScroll(page);
      targets.push(trigger(rendered(page), 'kf-p-prov-driftsmargin'), table.getByRole('button', { name: nb['provenance.close'] }));
      for (const target of targets.splice(0)) await expectTarget(target);
      // Oversikt's hero, and Verdi's profit card and EV.
      const surfaces: readonly (readonly [string, readonly string[]])[] = [
        [`/analyse/${orgnr}/oversikt`, ['hero-prov']],
        [`/analyse/${orgnr}/verdi?multippel=6.5`, ['verdi-prov-profit', 'verdi-prov-ev']],
      ];
      for (const [url, ids] of surfaces) {
        await page.goto(url);
        await companyShown(page, navn);
        for (const id of ids) {
          const drill = await open(page, id);
          await drill.getByRole('button', { name: nb['provenance.showDistribution'] }).click();
          await expect(drill.locator('[data-provenance-distribution] ol')).toBeVisible();
          // Several open at once: each stays open while the next opens.
          for (const shown of ids.slice(0, ids.indexOf(id))) await expect(body(rendered(page), shown)).toBeVisible();
          for (const target of [trigger(rendered(page), id), drill.getByRole('button', { name: nb['provenance.close'] }), drill.getByRole('button', { name: nb['provenance.showDistribution'] })]) {
            await expectTarget(target, id);
          }
        }
        await noSidewaysScroll(page);
      }
    });
  }
});
