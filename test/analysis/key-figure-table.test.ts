// The Nøkkeltall og gap table (Stories 1.8, 3.1b), rendered on the server:
// every row of the specs' I/O matrices, the merged cell's `headers`, the
// decorative strip, the sr-only cells of rows with no direction, the
// non-small notice, the phone table's expansion buttons, the scroll region
// and its edge fade; and, since Story 3.1b, every key figure's row in
// `docs/key-figures.md` order, the cost-share row group, the check row, the
// capital kroner, each absence's words and the outside-the-demo-data state.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DistributionStrip } from '../../src/components/analysis/distribution-strip.tsx';
import { keyFigureTableView, middleHalfText, stripMarks } from '../../src/analysis/key-figure-rows.ts';
import { KeyFigureTable } from '../../src/components/analysis/key-figure-table.tsx';
import {
  benchmarkApiFigures,
  benchmarkDocumentFigures,
  benchmarkTotalAssetTurnover,
  type ApiBenchmark,
  type DocumentBenchmark,
  type TurnoverBenchmark,
} from '../../src/engine/benchmark.ts';
import { Decimal } from '../../src/engine/decimal.ts';
import { compareFigure } from '../../src/engine/statistics.ts';
import type { ApiInputs, Comparison, FigureResult } from '../../src/engine/types.ts';
import type { DocumentBasis } from '../../src/engine/document-inputs.ts';
import { marginWaterfall, outsideCommonSet, type MarginWaterfall } from '../../src/engine/waterfall.ts';
import { formatKronerExact, formatPercent, formatTurnover } from '../../src/engine/format.ts';
import { t } from '../../src/messages/index.ts';
import nb from '../../src/messages/nb.json' with { type: 'json' };
import { defaultState } from '../../src/url/analysis-state.ts';
import { column, daysBasis, FAILED, NOT_IN_DATASET, readBasis, TEN_PEERS } from './document-fixture.ts';
import { withUrl } from './url-provider.ts';
import { provenanceSubject, tableProvenance, waterfallProvenance } from '../../src/analysis/provenance.ts';

const NBSP = ' ';
const MINUS = '−';

const NONE: ApiInputs = {
  sumDriftsinntekter: null,
  driftsresultat: null,
  sumDriftskostnad: null,
  sumEiendeler: null,
  sumEgenkapitalGjeld: null,
  sumEgenkapital: null,
  sumGjeld: null,
};

// EXPERIENCE.md's reference company: 351 000 kr on 16 714 286 kr, assets 10 000 000 kr, equity 40 %.
const SUBJECT: ApiInputs = {
  ...NONE,
  sumDriftsinntekter: 1_671_428_600n,
  driftsresultat: 35_100_000n,
  sumEiendeler: 1_000_000_000n,
  sumEgenkapital: 400_000_000n,
};

function peer(margin: string, ek: string): ApiInputs {
  return {
    ...NONE,
    sumDriftsinntekter: 100_000_000n,
    driftsresultat: BigInt(new Decimal(margin).mul(100_000_000).toFixed(0)),
    sumEiendeler: 200_000_000n,
    sumEgenkapital: BigInt(new Decimal(ek).mul(200_000_000).toFixed(0)),
  };
}

// Upper quartile of driftsmargin exactly 0,091.
const MARGINS = ['0.01', '0.02', '0.03', '0.04', '0.05', '0.06', '0.091', '0.091', '0.091', '0.2'];
const EK = ['0.1', '0.2', '0.3', '0.35', '0.4', '0.45', '0.5', '0.55', '0.6', '0.7'];
const TEN = MARGINS.map((m, i) => peer(m, EK[i] ?? '0.4'));

/** The document figures of a subject outside the demo data: every document row is absent. */
const OUTSIDE: DocumentBenchmark = benchmarkDocumentFigures({ kind: 'not_in_dataset' }, [], 'NOK');

/** The margin waterfall of a subject outside the demo data (Story 3.3). */
const OUTSIDE_WATERFALL: MarginWaterfall = marginWaterfall({ kind: 'not_in_dataset' }, [], 2025, 'NOK');

/** Total asset turnover of SUBJECT against TEN: compared, the margin fold-out's second factor (Story 3.2). */
const TURNOVER: TurnoverBenchmark = benchmarkTotalAssetTurnover(SUBJECT, TEN);

/**
 * The table's drill-downs (Story 3.7) for a subject with SUBJECT's API
 * inputs and `basis`, the document basis `documentBenchmark` was computed
 * from: the table refuses an amount without its drill-down.
 */
function drillSubject(basis: DocumentBasis, documentBenchmark: DocumentBenchmark = OUTSIDE) {
  // A failed column names what failed (step 1 always stores its checks): here c1.
  const failed = { checks: { c1: 'fail', c2: 'pass', c3: 'pass', c4: 'pass', c5: 'pass' }, apiCheck: 'pass', apiFailFields: [], figures: column({}) } as const;
  const facts = {
    readAt: basis.kind === 'read' || basis.kind === 'failed_reconciliation' ? new Date('2026-10-21T08:00:00Z') : null,
    brregId: 1n,
    current: basis.kind === 'failed_reconciliation' ? failed : null,
  };
  // Story 5.4 (FR-64): each capital figure's compared peers, all read on one date.
  const at = new Date('2026-10-21T08:00:00Z');
  const dates = (figure: 'kfd' | 'lgd' | 'oml') => {
    const { comparison } = documentBenchmark[figure];
    const count = comparison.kind === 'compared' ? comparison.count : 0;
    return { count, readDates: count === 0 ? null : { from: at, to: at } };
  };
  return provenanceSubject(
    SUBJECT,
    { filingYear: 2025, readAt: new Date('2026-10-03T08:00:00Z'), brregId: 1n, documentBasis: basis, documentFacts: facts },
    { kfd: dates('kfd'), lgd: dates('lgd'), oml: dates('oml') },
  );
}

function drillDowns(benchmark: ApiBenchmark, documentBenchmark: DocumentBenchmark, basis: DocumentBasis) {
  return tableProvenance(drillSubject(basis, documentBenchmark), benchmark, documentBenchmark);
}

/**
 * The waterfall's drill-downs (Story 3.8) for `basis`: P is the whole group
 * here, every document read on one date.
 */
function waterfallDrillDowns(waterfall: MarginWaterfall, basis: DocumentBasis) {
  if (waterfall.kind !== 'decomposition') return null;
  const at = new Date('2026-10-21T08:00:00Z');
  return waterfallProvenance(drillSubject(basis), waterfall, { groupSize: waterfall.n, outside: outsideCommonSet([], 2025), readDates: { from: at, to: at } });
}

function render(
  benchmark: ApiBenchmark,
  smaaForetak: boolean | null = true,
  documentBenchmark: DocumentBenchmark = OUTSIDE,
  turnoverBenchmark: TurnoverBenchmark = TURNOVER,
  waterfall: MarginWaterfall = OUTSIDE_WATERFALL,
  basis: DocumentBasis = NOT_IN_DATASET,
): string {
  return renderToString(
    withUrl(
      createElement(KeyFigureTable, {
        benchmark,
        turnoverBenchmark,
        documentBenchmark,
        waterfall,
        companyName: 'FJORDKODE AS',
        smaaForetak,
        filingYear: 2025,
        provenance: drillDowns(benchmark, documentBenchmark, basis),
        waterfallProvenance: waterfallDrillDowns(waterfall, basis),
      }),
      { ...defaultState('813235552'), fane: 'nokkeltall', band: 1 },
    ),
  );
}

const showNonSmallNotice = (benchmark: ApiBenchmark, smaaForetak: boolean | null) =>
  keyFigureTableView({ api: benchmark, turnover: TURNOVER, document: OUTSIDE, waterfall: OUTSIDE_WATERFALL, filingYear: 2025, smaaForetak })
    .nonSmall;

const standard = () => benchmarkApiFigures(SUBJECT, TEN, 'NOK');

/** The desktop table, or the phone table. */
function table(html: string, layout: 'desktop' | 'phone'): string {
  const start = html.search(new RegExp(`<table[^>]*data-layout="${layout}"`));
  if (start < 0) throw new Error(`no ${layout} table`);
  // The waterfall's "Vis tallene" table sits inside a fold-out cell (Story 3.3): match nested tables.
  const tags = /<table\b|<\/table>/g;
  tags.lastIndex = start;
  let depth = 0;
  for (let tag = tags.exec(html); tag !== null; tag = tags.exec(html)) {
    depth += tag[0] === '</table>' ? -1 : 1;
    if (depth === 0) return html.slice(start, tag.index + tag[0].length);
  }
  throw new Error(`the ${layout} table is not closed`);
}

/** One desktop row by its figure. */
function row(html: string, figure: string): string {
  const match = new RegExp(`<tr[^>]*data-figure="${figure}"[^>]*>[\\s\\S]*?</tr>`).exec(table(html, 'desktop'));
  if (match === null) throw new Error(`no row for ${figure}`);
  return match[0];
}

/** A desktop cell's text content, tags stripped; a gap cell's "Hvordan er dette regnet?" (Story 3.7) is not its text. */
function cellText(rowHtml: string, name: string): string {
  const match = new RegExp(`<td[^>]*data-cell="${name}"[^>]*>([\\s\\S]*?)</td>`).exec(rowHtml);
  if (match === null) throw new Error(`no ${name} cell`);
  return text((match[1] ?? '').replace(/<button[^>]*data-provenance-trigger[^>]*>[\s\S]*?<\/button>/g, ''));
}

const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    // Not \s: it would turn the formatter's U+00A0 into a space.
    .replace(/[ \t\r\n]+/g, ' ')
    .trim();

/** The phone row (button row + expansion row) for a figure. */
function phoneRows(html: string, figure: string): { readonly row: string; readonly expansion: string } {
  const phone = table(html, 'phone');
  const expansion = new RegExp(`<tr id="kf-p-exp-${figure}"[^>]*>[\\s\\S]*?</tr>`).exec(phone)?.[0];
  const button = new RegExp(`<tr[^>]*>(?:(?!<tr).)*?aria-controls="kf-p-exp-${figure}"[\\s\\S]*?</tr>`, 's').exec(phone)?.[0];
  if (expansion === undefined || button === undefined) throw new Error(`no phone rows for ${figure}`);
  return { row: button, expansion };
}

describe('the driftsmargin kroner cell', () => {
  it('shows "1 170 000 kr" per år from the exact revenue, on desktop and in the phone row and expansion', () => {
    const html = render(standard());
    const amount = `1${NBSP}170${NBSP}000${NBSP}kr`;
    expect(cellText(row(html, 'driftsmargin'), 'gap')).toBe(`${amount} ${nb['keyFigures.perYear']}`);
    const phone = phoneRows(html, 'driftsmargin');
    expect(text(phone.row)).toContain(amount);
    expect(text(phone.expansion)).toContain(amount);
    // The amount from a revenue rounded to 16,7 mill. kr is not shown.
    expect(html).not.toContain(`1${NBSP}169${NBSP}000`);
  });

  it('shows "▲ Styrke" and no amount at beste fjerdedel exactly', () => {
    const atTarget: ApiInputs = { ...SUBJECT, sumDriftsinntekter: 100_000_000n, driftsresultat: 9_100_000n };
    const html = render(benchmarkApiFigures(atTarget, TEN, 'NOK'));
    expect(cellText(row(html, 'driftsmargin'), 'gap')).toBe(nb['keyFigures.strength']);
    expect(html).not.toMatch(/\d kr/);
  });

  it('above beste fjerdedel too', () => {
    const above: ApiInputs = { ...SUBJECT, sumDriftsinntekter: 100_000_000n, driftsresultat: 30_000_000n };
    expect(cellText(row(render(benchmarkApiFigures(above, TEN, 'NOK')), 'driftsmargin'), 'gap')).toBe(
      nb['keyFigures.strength'],
    );
  });

  it('reads "Beløpet er ikke i kroner" for a subject not in NOK, desktop and phone expansion, with no amount', () => {
    const html = render(benchmarkApiFigures(SUBJECT, TEN, 'USD'));
    expect(cellText(row(html, 'driftsmargin'), 'gap')).toBe(nb['keyFigures.notInKroner']);
    expect(text(phoneRows(html, 'driftsmargin').expansion)).toContain(nb['keyFigures.notInKroner']);
    expect(html).not.toMatch(/\d kr/);
  });
});

describe('the rows', () => {
  it('show own, median, beste fjerdedel, Plassering in whole percent and the subline', () => {
    const r = row(render(standard()), 'driftsmargin');
    expect(cellText(r, 'own')).toBe(`2,1${NBSP}%`);
    // Median of the ten margins: (0,05 + 0,06) / 2.
    expect(cellText(r, 'median')).toBe(`5,5${NBSP}%`);
    expect(cellText(r, 'best')).toBe(`9,1${NBSP}%`);
    // Worse: 0,01 and 0,02 → 2 of 10 = 20 %.
    expect(cellText(r, 'placement')).toBe(`bedre enn 20${NBSP}%`);
    expect(text(r)).toContain(`${nb['keyFigures.dir.higher']} · 10 sammenlignbare brukt · 0 utelatt`);
    expect(cellText(r, 'distribution')).toBe(`midtre halvdel 3,3–9,1${NBSP}%`);
  });

  it('totalkapitalrentabilitet reads "Ingen kronebeløp", on desktop and in the phone expansion', () => {
    const html = render(standard());
    expect(cellText(row(html, 'totalkapitalrentabilitet'), 'gap')).toBe(nb['keyFigures.noKroner']);
    expect(text(phoneRows(html, 'totalkapitalrentabilitet').expansion)).toContain(nb['keyFigures.noKroner']);
    expect(text(phoneRows(html, 'totalkapitalrentabilitet').row)).toContain(nb['keyFigures.noKroner']);
  });

  it('egenkapitalandel: own, median, "Midtre halvdel: …", "Ingen retning", sr-only "ikke relevant – ingen retning" in the three inapplicable cells', () => {
    const r = row(render(standard()), 'egenkapitalandel');
    expect(cellText(r, 'own')).toBe(`40,0${NBSP}%`);
    expect(cellText(r, 'median')).toBe(`42,5${NBSP}%`);
    expect(text(r)).toMatch(new RegExp(`^${nb['fig.ek']} ${nb['keyFigures.dir.none']} · `));
    expect(cellText(r, 'distribution')).toMatch(/^Midtre halvdel: \d/);
    const sr = `<span class="sr-only">${nb['keyFigures.notApplicableNoDirection']}</span>`;
    for (const name of ['best', 'placement', 'gap']) {
      const cell = new RegExp(`<td[^>]*data-cell="${name}"[^>]*>([\\s\\S]*?)</td>`).exec(r)?.[1] ?? '';
      expect(cell, name).toContain(sr);
      expect(cell, name).toContain('<span aria-hidden="true">–</span>');
    }
    // Unmirrored with no "Bedre" label; no beste fjerdedel triangle.
    expect(r).not.toContain(nb['keyFigures.betterRight']);
    expect(r).not.toContain('data-mark="best"');
    expect(r).not.toMatch(/bedre enn/);
  });

  it('below the floor: the own value stays, one merged italic cell "For få sammenlignbare (9 av 10)" whose headers name the five columns', () => {
    const html = render(benchmarkApiFigures(SUBJECT, TEN.slice(0, 9), 'NOK'));
    const r = row(html, 'driftsmargin');
    expect(cellText(r, 'own')).toBe(`2,1${NBSP}%`);
    const merged = /<td([^>]*)data-cell="merged"[^>]*>([\s\S]*?)<\/td>/.exec(r);
    expect(merged).not.toBeNull();
    const attributes = merged?.[1] ?? '';
    expect(attributes).toContain('colSpan="5"');
    const headers = /headers="([^"]*)"/.exec(attributes)?.[1]?.split(' ') ?? [];
    for (const id of ['kf-d-col-median', 'kf-d-col-best', 'kf-d-col-placement', 'kf-d-col-distribution', 'kf-d-col-gap']) {
      expect(headers).toContain(id);
      expect(html).toContain(`id="${id}"`);
    }
    expect(r).toMatch(/class="[^"]*italic[^"]*" data-cell="merged"/);
    expect(text(merged?.[2] ?? '')).toBe('For få sammenlignbare (9 av 10)');
    expect(text(r)).toContain('9 sammenlignbare brukt · 0 utelatt');
    expect(r).not.toMatch(/\d kr/);
    const phone = phoneRows(html, 'driftsmargin');
    expect(text(phone.row)).toContain('For få (9 av 10)');
  });

  it('below the floor keeps "{k} utelatt" in the subline', () => {
    const noAssets = { ...peer('0.05', '0.4'), sumEiendeler: null };
    const html = render(benchmarkApiFigures(SUBJECT, [...TEN.slice(0, 9), noAssets], 'NOK'));
    expect(text(row(html, 'totalkapitalrentabilitet'))).toContain('9 sammenlignbare brukt · 1 utelatt');
    expect(cellText(row(html, 'totalkapitalrentabilitet'), 'merged')).toBe('For få sammenlignbare (9 av 10)');
  });

  it('an undefined own value reads "Kan ikke beregnes: omsetningen er null eller negativ", keeps the count, merges the comparison cells empty', () => {
    const html = render(benchmarkApiFigures({ ...SUBJECT, sumDriftsinntekter: 0n }, TEN, 'NOK'));
    const r = row(html, 'driftsmargin');
    expect(cellText(r, 'own')).toBe('Kan ikke beregnes: omsetningen er null eller negativ');
    expect(text(r)).toContain('10 sammenlignbare brukt · 0 utelatt');
    const merged = /<td[^>]*data-cell="merged"[^>]*>([\s\S]*?)<\/td>/.exec(r)?.[1] ?? '';
    // A visible dash for sighted users, as on the phone, and the words for a screen reader.
    expect(merged).toBe(`<span aria-hidden="true">–</span><span class="sr-only">${nb['keyFigures.notApplicable']}</span>`);
    expect(text(phoneRows(html, 'driftsmargin').row)).toContain('Kan ikke beregnes');
  });

  it('a missing component reads "Kan ikke beregnes: en regnskapslinje mangler"', () => {
    const html = render(benchmarkApiFigures({ ...SUBJECT, driftsresultat: null }, TEN, 'NOK'));
    expect(cellText(row(html, 'driftsmargin'), 'own')).toBe('Kan ikke beregnes: en regnskapslinje mangler');
  });
});

describe('the midtre halvdel text', () => {
  it('reads "midtre halvdel 18,4–49,0 %", and "−6,3 til 9,1 %" when a bound is negative', () => {
    expect(middleHalfText('0.184', '0.49', false)).toBe(`midtre halvdel 18,4–49,0${NBSP}%`);
    expect(middleHalfText('-0.063', '0.091', false)).toBe(`midtre halvdel ${MINUS}6,3 til 9,1${NBSP}%`);
    expect(middleHalfText('-0.2', '-0.063', false)).toBe(`midtre halvdel ${MINUS}20,0 til ${MINUS}6,3${NBSP}%`);
  });

  it('is prefixed "Midtre halvdel:" for a figure with no direction', () => {
    expect(middleHalfText('0.184', '0.49', true)).toBe(`Midtre halvdel: 18,4–49,0${NBSP}%`);
    expect(middleHalfText('-0.063', '0.091', true)).toBe(`Midtre halvdel: ${MINUS}6,3 til 9,1${NBSP}%`);
  });

  // Story 3.1b: days and turnover have their own words, plain and labelled, with and without a negative bound.
  it('has its own words for days and turnover, and "til" when a bound is negative', () => {
    expect(middleHalfText('32.5', '77.5', false, 'days')).toBe(`midtre halvdel 33–78${NBSP}dager`);
    expect(middleHalfText('-2.5', '7', false, 'days')).toBe(`midtre halvdel ${MINUS}3 til 7${NBSP}dager`);
    expect(middleHalfText('32.5', '77.5', true, 'days')).toBe(`Midtre halvdel: 33–78${NBSP}dager`);
    expect(middleHalfText('-2.5', '7', true, 'days')).toBe(`Midtre halvdel: ${MINUS}3 til 7${NBSP}dager`);
    expect(middleHalfText('0.5', '2.5', false, 'turnover')).toBe('midtre halvdel 0,50–2,50');
    expect(middleHalfText('-0.5', '2.5', false, 'turnover')).toBe(`midtre halvdel ${MINUS}0,50 til 2,50`);
    expect(middleHalfText('0.5', '2.5', true, 'turnover')).toBe('Midtre halvdel: 0,50–2,50');
    expect(middleHalfText('-0.5', '2.5', true, 'turnover')).toBe(`Midtre halvdel: ${MINUS}0,50 til 2,50`);
  });
});

describe('the non-small notice', () => {
  const belowFloor = () => benchmarkApiFigures(SUBJECT, TEN.slice(0, 9), 'NOK');
  const count = (html: string) => html.split(nb['keyFigures.nonSmall']).length - 1;

  it('is shown once for a non-small subject with a figure below the floor', () => {
    expect(showNonSmallNotice(belowFloor(), false)).toBe(true);
    const html = render(belowFloor(), false);
    expect(count(html)).toBe(1);
    expect(html).toMatch(/data-testid="non-small-notice"[^>]*><div data-testid="state-block"[^>]*><p[^>]*>Peerless sammenligner foreløpig bare små foretak/);
  });

  it('is not shown for a small subject below the floor', () => {
    expect(count(render(belowFloor(), true))).toBe(0);
  });

  it('is not shown for a non-small subject whose comparisons all clear the floor', () => {
    expect(count(render(standard(), false))).toBe(0);
  });

  // Story 3.1b: a document row below the floor shows it too, with every API row compared.
  it('is shown once for a non-small subject whose document rows are below the floor', () => {
    const documents = benchmarkDocumentFigures(daysBasis(50n, 5n), TEN_PEERS.slice(0, 9), 'NOK');
    const html = render(standard(), false, documents);
    expect(cellText(row(html, 'driftsmargin'), 'median')).toBe(`5,5${NBSP}%`);
    expect(cellText(row(html, 'kfd'), 'merged')).toBe('For få sammenlignbare (9 av 10)');
    expect(count(html)).toBe(1);
    expect(html).toContain('data-testid="non-small-notice"');
    expect(count(render(standard(), true, documents))).toBe(0);
  });
});

describe('the distribution strip', () => {
  const strips = (html: string) => [...html.matchAll(/<div aria-hidden="true"[^>]*data-testid="distribution-strip"[^>]*>[\s\S]*?<\/svg>/g)].map((m) => m[0]);

  it('is aria-hidden, holds nothing focusable and no hex colour (no red, no green)', () => {
    const html = render(standard());
    // One per API row; since Story 3.2 the fold-outs' factors draw their own too, checked the same way.
    const rows = ['driftsmargin', 'totalkapitalrentabilitet', 'egenkapitalandel'].map((key) => row(html, key)).join('');
    expect(strips(rows)).toHaveLength(3);
    const found = strips(html);
    expect(found.length).toBeGreaterThan(3);
    for (const strip of found) {
      expect(strip).toContain('focusable="false"');
      expect(strip).not.toMatch(/tabindex|<a |<button|role=/i);
      expect(strip).not.toMatch(/#[0-9a-f]{3,8}\b/i);
      expect(strip).not.toMatch(/red|green/i);
    }
  });

  it('draws the company dot in signature with a 2px navy-900 outline, a median tick, a hollow triangle and the band', () => {
    const strip = strips(render(standard()))[0] ?? '';
    expect(strip).toMatch(/data-mark="own"[^>]*fill="var\(--color-signature\)" stroke="var\(--color-navy-900\)" stroke-width="2"/);
    expect(strip).toMatch(/data-mark="median"[^>]*stroke="var\(--color-median\)" stroke-width="2"/);
    expect(strip).toMatch(/data-mark="best"[^>]*fill="var\(--color-background\)" stroke="var\(--color-slate\)"/);
    expect(strip).toContain('fill="var(--color-band)"');
    expect(strip).toContain('fill="var(--color-divider)"');
  });

  it('mirrors a lower-is-better fixture: better to the right, with "Bedre →"', () => {
    const fig = (v: string): FigureResult => ({ kind: 'value', value: new Decimal(v), source: 'api', denominatorDerived: false, inputs: [] });
    const values = Array.from({ length: 10 }, (_, i) => fig(new Decimal(i + 1).div(100).toString()));
    const lowest = compareFigure(fig('0.001'), values, 'lower_is_better') as Extract<Comparison, { kind: 'compared' }>;
    const marks = stripMarks(lowest, 'lower_is_better');
    // The lowest value is the best, drawn at the right edge (and clipped below P5).
    expect(marks.own).toEqual({ at: 1, clipped: true });
    expect(marks.mirrored).toBe(true);
    // Beste fjerdedel (the lower quartile) is right of the median.
    expect(marks.best ?? 0).toBeGreaterThan(marks.median);
    const html = renderToString(createElement(DistributionStrip, { marks }));
    expect(html).toContain(nb['keyFigures.betterRight']);
    expect(html).toMatch(/data-mark="own" cx="146"/);

    const higher = compareFigure(fig('0.001'), values, 'higher_is_better') as Extract<Comparison, { kind: 'compared' }>;
    const unmirrored = stripMarks(higher, 'higher_is_better');
    expect(unmirrored.own.at).toBe(0);
    // Higher is better: beste fjerdedel (the upper quartile) is also right of the median, unmirrored.
    expect(unmirrored.best ?? 0).toBeGreaterThan(unmirrored.median);
    expect(unmirrored.mirrored).toBe(false);
    expect(renderToString(createElement(DistributionStrip, { marks: unmirrored }))).not.toContain(
      nb['keyFigures.betterRight'],
    );
  });

  it('draws an own value outside [P5, P95] at the edge with the out-of-range chevron', () => {
    const extreme: ApiInputs = { ...SUBJECT, sumDriftsinntekter: 100_000_000n, driftsresultat: 400_000_000n };
    const r = row(render(benchmarkApiFigures(extreme, TEN, 'NOK')), 'driftsmargin');
    expect(r).toContain('data-mark="clipped"');
    expect(r).toMatch(/data-mark="own" cx="146"/);
    expect(row(render(standard()), 'driftsmargin')).not.toContain('data-mark="clipped"');
  });

  it('points the chevron outwards: right of the dot at the right edge, left of it at the left edge', () => {
    const chevron = (html: string) => {
      const d = /data-mark="clipped" d="M([\d.]+) [\d.]+l(-?[\d.]+) /.exec(html);
      if (d === null) throw new Error('no chevron');
      return { start: Number(d[1]), step: Number(d[2]) };
    };
    const cx = (html: string) => Number(/data-mark="own" cx="([\d.]+)"/.exec(html)?.[1]);
    const strip = (at: number) =>
      renderToString(
        createElement(DistributionStrip, {
          marks: { own: { at, clipped: true }, median: 0.5, bandFrom: 0.4, bandTo: 0.6, best: 0.6, mirrored: false },
        }),
      );
    const right = strip(1);
    expect(chevron(right).start).toBeGreaterThan(cx(right));
    expect(chevron(right).step).toBeGreaterThan(0);
    const left = strip(0);
    expect(chevron(left).start).toBeLessThan(cx(left));
    expect(chevron(left).step).toBeLessThan(0);
  });
});

describe('the scroll region and the phone table', () => {
  it('puts the desktop table in a focusable, labelled region with the edge-fade class, shown from md', () => {
    const html = render(standard());
    expect(html).toMatch(
      new RegExp(`<div role="region" tabindex="0" aria-label="${nb['keyFigures.regionLabel']}" class="scroll-region[^"]*hidden md:block`),
    );
    expect(html).toContain(`<caption class="sr-only">${nb['keyFigures.caption']}</caption>`);
    expect(html).toContain(nb['keyFigures.topNote']);
    expect(html).toContain(`>${nb['keyFigures.col.distribution']}<`);
  });

  it('defines .scroll-region with overflow-x: auto, a focus style and a CSS-only edge fade', () => {
    const css = readFileSync(path.resolve(import.meta.dirname, '../../src/app/globals.css'), 'utf8');
    const rule = /\.scroll-region \{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(rule).toContain('overflow-x: auto');
    expect(rule).toMatch(/no-repeat local/);
    expect(rule).toMatch(/no-repeat scroll/);
    expect(css).toMatch(/\.scroll-region:focus-visible \{[^}]*outline: 2px solid/);
  });

  it('has a phone table, hidden from md, whose row names are buttons controlling hidden expansion rows', () => {
    const html = render(standard());
    const phone = table(html, 'phone');
    expect(phone).toMatch(/^<table class="[^"]*md:hidden/);
    const heads = [...phone.matchAll(/<th scope="col"[^>]*>([^<]*)<\/th>/g)].map((m) => m[1]);
    expect(heads).toEqual([nb['keyFigures.col.figure'], 'FJORDKODE AS', nb['keyFigures.col.gap']]);
    for (const figure of ['driftsmargin', 'totalkapitalrentabilitet', 'egenkapitalandel']) {
      expect(phone).toMatch(new RegExp(`<button type="button" aria-expanded="false" aria-controls="kf-p-exp-${figure}"`));
      expect(phone).toMatch(new RegExp(`<tr id="kf-p-exp-${figure}" hidden=""`));
      const { expansion } = phoneRows(html, figure);
      expect(text(expansion)).toContain(nb['keyFigures.col.direction']);
      expect(text(expansion)).toContain('10 sammenlignbare brukt');
    }
    const dm = text(phoneRows(html, 'driftsmargin').expansion);
    for (const part of [nb['keyFigures.col.median'], nb['keyFigures.col.best'], nb['keyFigures.col.placement'], 'midtre halvdel']) {
      expect(dm).toContain(part);
    }
  });

  it('writes every id once', () => {
    const ids = [...render(standard()).matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

// Story 3.1b: every key figure, its row group and each state of a document row.
describe('the full key-figure table (Story 3.1b)', () => {
  // Receivable and payable days 50 and turnover 5 against the fixture's ten
  // peers: worse than beste fjerdedel on 9 (T 32,5), 10 (T 77,5) and 11 (T 19).
  const SUBJECT_DOC = daysBasis(50n, 5n);
  const documents = (subject: DocumentBasis = SUBJECT_DOC, peers: readonly DocumentBasis[] = TEN_PEERS, valuta = 'NOK') =>
    benchmarkDocumentFigures(subject, peers, valuta);
  const full = (subject: DocumentBasis = SUBJECT_DOC, peers: readonly DocumentBasis[] = TEN_PEERS, valuta = 'NOK') =>
    render(
      benchmarkApiFigures(SUBJECT, TEN, valuta),
      true,
      documents(subject, peers, valuta),
      TURNOVER,
      marginWaterfall(subject, peers, 2025, valuta),
      subject,
    );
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
  const LABELS = [
    'fig.driftsmargin',
    'fig.ebitda',
    'fig.vare',
    'fig.lonn',
    'fig.andre',
    'fig.total',
    'fig.omsArsverk',
    'fig.lonnArsverk',
    'fig.kfd',
    'fig.lgd',
    'fig.oml',
    'fig.tkr',
    'fig.ek',
    'fig.kontant',
    'fig.vekst',
  ] as const;
  const API_ROWS = ['driftsmargin', 'totalkapitalrentabilitet', 'egenkapitalandel'];
  // The document rows that take the basis's reason: 7 and 8 are not read in v1 on every basis.
  const BASIS_ROWS = ORDER.filter((key) => !API_ROWS.includes(key) && key !== 'omsArsverk' && key !== 'lonnArsverk');
  const rawCell = (rowHtml: string, name: string) =>
    new RegExp(`<td[^>]*data-cell="${name}"[^>]*>([\\s\\S]*?)</td>`).exec(rowHtml)?.[1] ?? '';
  const NOT_APPLICABLE = `<span aria-hidden="true">–</span><span class="sr-only">${nb['keyFigures.notApplicable']}</span>`;
  const NO_DIRECTION = `<span aria-hidden="true">–</span><span class="sr-only">${nb['keyFigures.notApplicableNoDirection']}</span>`;

  it('every key figure has a row, in key-figures order', () => {
    const html = full();
    const desktop = [...table(html, 'desktop').matchAll(/<tr[^>]*data-figure="([^"]+)"/g)].map((m) => m[1]);
    expect(desktop).toEqual(ORDER);
    const phone = [...table(html, 'phone').matchAll(/aria-controls="kf-p-exp-([^"]+)"/g)].map((m) => m[1]);
    expect(phone).toEqual(ORDER);
    const labels = [...table(html, 'desktop').matchAll(/<th scope="row"[^>]*><span class="block font-semibold">([^<]*)</g)].map(
      (m) => m[1],
    );
    expect(labels).toEqual(LABELS.map((id) => nb[id]));
    // One tbody per group of docs/key-figures.md, separated by a rule.
    for (const layout of ['desktop', 'phone'] as const) {
      const groups = [...table(html, layout).matchAll(/<tbody data-group="([^"]+)"( class="[^"]*")?/g)];
      expect(groups.map((m) => m[1])).toEqual(['margin', 'cost', 'productivity', 'workingCapital', 'capital', 'context']);
      expect(groups.slice(1).every((m) => (m[2] ?? '').includes('border-t-2'))).toBe(true);
    }
    // Decision 8: no sort control and no aria-sort.
    expect(html).not.toContain('aria-sort');
    expect(/<thead>[\s\S]*?<\/thead>/.exec(table(html, 'desktop'))?.[0]).not.toContain('<button');
  });

  it('cost shares sit in their own row group and point to the margin explanation', () => {
    const html = full();
    for (const layout of ['desktop', 'phone'] as const) {
      const group = /<tbody data-group="cost"[^>]*>([\s\S]*?)<\/tbody>/.exec(table(html, layout))?.[1] ?? '';
      // The group's first row is its rowgroup heading, the only one in the table.
      expect(group).toMatch(new RegExp(`^<tr[^>]*><th scope="rowgroup"[^>]*>${nb['keyFigures.costShare.group']}</th></tr>`));
      expect(table(html, layout).match(/scope="rowgroup"/g)).toHaveLength(1);
      for (const key of ['vare', 'lonn', 'andre', 'total']) {
        expect(group, `${layout} ${key}`).toMatch(new RegExp(`(data-figure="${key}"|aria-controls="kf-p-exp-${key}")`));
      }
    }
    for (const key of ['vare', 'lonn', 'andre']) {
      const r = row(html, key);
      // Indented: 30 px on the desktop, 16 px (pl-4) on the phone (decision 7).
      expect(r).toMatch(/<th scope="row"[^>]*class="[^"]*pl-\[30px\]/);
      expect(phoneRows(html, key).row).toMatch(/<th scope="row"[^>]*class="[^"]*pl-4/);
      expect(cellText(r, 'gap')).toBe(nb['keyFigures.costShare.kroner']);
      expect(text(phoneRows(html, key).row)).toContain(nb['keyFigures.costShare.kroner']);
      // Story 3.3: a link to the waterfall fold-out's heading, in the same layout.
      expect(rawCell(r, 'gap')).toMatch(/<a href="#kf-d-fold-waterfall-heading" data-opens="kf-d-fold-waterfall"/);
      expect(phoneRows(html, key).row).toContain('<a href="#kf-p-fold-waterfall-heading" data-opens="kf-p-fold-waterfall"');
      expect(text(r)).not.toMatch(/\d kr/);
    }
    // A merged cell in the group names the group's heading among its headers too.
    const below = full(SUBJECT_DOC, TEN_PEERS.slice(0, 9));
    const headersOf = (key: string) => /<td[^>]*headers="([^"]*)"[^>]*data-cell="merged"/.exec(row(below, key))?.[1]?.split(' ') ?? [];
    for (const key of ['vare', 'lonn', 'andre', 'total']) {
      expect(headersOf(key), key).toEqual([
        'kf-d-col-median',
        'kf-d-col-best',
        'kf-d-col-placement',
        'kf-d-col-distribution',
        'kf-d-col-gap',
        `kf-d-row-${key}`,
        'kf-d-group-cost',
      ]);
    }
    expect(below).toContain('id="kf-d-group-cost"');
    expect(headersOf('ebitda')).not.toContain('kf-d-group-cost');
    // The rows outside the group are not indented.
    expect(row(html, 'driftsmargin')).not.toContain('pl-[30px]');
    expect(phoneRows(html, 'ebitda').row).not.toMatch(/<th scope="row" class="[^"]*pl-4/);
  });

  it('total cost share is a check row', () => {
    const html = full();
    const r = row(html, 'total');
    // (16 500 000 + 600 000 000 + 20 000 000) / 1 000 000 000 = 63,65 %, for every company.
    expect(cellText(r, 'own')).toBe(`63,7${NBSP}%`);
    expect(cellText(r, 'median')).toBe(`63,7${NBSP}%`);
    expect(cellText(r, 'distribution')).toBe(`Midtre halvdel: 63,7–63,7${NBSP}%`);
    // Its subline names the check, not a direction.
    expect(text(r)).toContain(`${nb['keyFigures.checkRow']} · 10 sammenlignbare brukt · 0 utelatt`);
    expect(text(r)).not.toContain(nb['keyFigures.dir.none']);
    for (const name of ['best', 'placement', 'gap']) expect(rawCell(r, name), name).toBe(NOT_APPLICABLE);
    // Unmirrored, no beste fjerdedel triangle, no "Bedre".
    expect(r).toContain('data-mark="own"');
    expect(r).not.toContain('data-mark="best"');
    expect(r).not.toContain(nb['keyFigures.betterRight']);
    expect(text(phoneRows(html, 'total').expansion)).toContain(nb['keyFigures.checkRow']);
  });

  it('no-direction rows: median and midtre halvdel only', () => {
    const html = full();
    for (const key of ['egenkapitalandel', 'kontant']) {
      const r = row(html, key);
      expect(cellText(r, 'median'), key).toMatch(new RegExp(`${NBSP}%$`));
      expect(cellText(r, 'distribution'), key).toMatch(/^Midtre halvdel: /);
      expect(text(r), key).toContain(`${nb['keyFigures.dir.none']} · `);
      for (const name of ['best', 'placement', 'gap']) expect(rawCell(r, name), `${key} ${name}`).toBe(NO_DIRECTION);
      expect(r, key).not.toMatch(/bedre enn|\d kr/);
      expect(r, key).not.toContain('data-mark="best"');
    }
    // Growth (14) from a reconciled prior column: 1 000 000 000 / 800 000 000 − 1 = 25,0 %.
    const growth = readBasis({}, { sumDriftsinntekter: '800000000' });
    const peers = TEN_PEERS.map((_, i) => readBasis({}, { sumDriftsinntekter: String(800_000_000 + i * 10_000_000) }));
    const g = row(full(growth, peers), 'vekst');
    expect(cellText(g, 'own')).toBe(`25,0${NBSP}%`);
    expect(cellText(g, 'distribution')).toMatch(/^Midtre halvdel: /);
    expect(text(g)).toContain(`${nb['keyFigures.dir.none']} · 10 sammenlignbare brukt`);
    for (const name of ['best', 'placement', 'gap']) expect(rawCell(g, name), name).toBe(NO_DIRECTION);
    // Personnel cost per årsverk (8) has no direction either; it is not read in v1.
    expect(cellText(row(html, 'lonnArsverk'), 'own')).toContain(nb['analysis.figures.notReadInV1']);
  });

  it('kontantandel is a diagnostic row', () => {
    const html = full();
    const r = row(html, 'kontant');
    // Bank 1 000 000 kr of 3 000 000 kr in assets.
    expect(cellText(r, 'own')).toBe(`33,3${NBSP}%`);
    expect(r).not.toMatch(/bedre enn|aria-sort|<button/);
    // No kroner text of any kind: its kroner cell is the no-direction dash.
    expect(rawCell(r, 'gap')).toBe(NO_DIRECTION);
    expect(text(r)).not.toMatch(/kr/);
    const phone = phoneRows(html, 'kontant');
    expect(text(phone.row)).not.toMatch(/kr/);
    // The expansion names its "Gap i kroner" item, which holds the same dash.
    expect(text(phone.expansion)).toContain(`${nb['keyFigures.col.gap']} – ${nb['keyFigures.notApplicableNoDirection']}`);
    expect(text(phone.expansion)).not.toMatch(/bedre enn|kronebeløp|\skr(?!\p{L})/u);
  });

  it('capital kroner: one rounding, engangsbeløp', () => {
    // 9: kundefordringer 4 250 050 øre against T × salgsinntekt / 365 =
    // 3 250 000 øre: 1 000 050 øre = 10 000,50 kr, rounded once to 10 001 kr.
    // Rounding the days first (42,5005 → 43) would give 10 500 kr.
    const subject = daysBasis(50n, 5n, { kundefordringer: '4250050' });
    const b = documents(subject);
    const html = full(subject);
    const amount = (key: 'kfd' | 'lgd' | 'oml') => {
      const gap = b[key].gap;
      if (gap.kind !== 'amount') throw new Error(`${key} has no amount`);
      return formatKronerExact(gap.ore.toString());
    };
    expect(amount('kfd')).toBe(`10${NBSP}001${NBSP}kr`);
    // 10: T × 365 000 kr / 365 − leverandorgjeld = 77 500 − 50 000 kr.
    expect(amount('lgd')).toBe(`27${NBSP}500${NBSP}kr`);
    // 11: 2 000 000 kr − 10 000 000 kr / 19 = 1 473 684,21… kr.
    expect(amount('oml')).toBe(`1${NBSP}473${NBSP}684${NBSP}kr`);
    for (const key of ['kfd', 'lgd', 'oml'] as const) {
      expect(cellText(row(html, key), 'gap'), key).toBe(`${amount(key)} ${nb['keyFigures.oneOff']}`);
      expect(text(phoneRows(html, key).row), key).toContain(amount(key));
      expect(text(phoneRows(html, key).expansion), key).toContain(`${amount(key)} ${nb['keyFigures.oneOff']}`);
      expect(cellText(row(html, key), 'gap'), key).not.toContain(nb['keyFigures.perYear']);
    }
    // Days whole, turnover two decimals, each rounded once.
    expect(cellText(row(html, 'kfd'), 'own')).toBe(`43${NBSP}dager`);
    expect(cellText(row(html, 'kfd'), 'best')).toBe(`33${NBSP}dager`);
    expect(cellText(row(html, 'kfd'), 'distribution')).toBe(`${nb['keyFigures.betterRight']} midtre halvdel 33–78${NBSP}dager`);
    expect(cellText(row(html, 'oml'), 'own')).toBe('5,00');
    expect(cellText(row(html, 'oml'), 'distribution')).toBe('midtre halvdel 4,25–19,00');
  });

  it('at or beyond beste fjerdedel: strength, no amount', () => {
    // 100 days and turnover 40: 9 is worse, 10 and 11 at or beyond T.
    const html = full(daysBasis(100n, 40n));
    expect(cellText(row(html, 'lgd'), 'gap')).toBe(nb['keyFigures.strength']);
    expect(cellText(row(html, 'oml'), 'gap')).toBe(nb['keyFigures.strength']);
    expect(cellText(row(html, 'kfd'), 'gap')).toMatch(new RegExp(`\\d${NBSP}kr ${nb['keyFigures.oneOff']}$`));
    // Exactly at T: receivable days 32,5.
    const at = full(daysBasis(50n, 5n, { kundefordringer: '3250000' }));
    expect(cellText(row(at, 'kfd'), 'gap')).toBe(nb['keyFigures.strength']);
    expect(rawCell(row(at, 'kfd'), 'gap')).not.toMatch(/\dkr/);
  });

  it('capital kroner absent with its reason', () => {
    const usd = full(SUBJECT_DOC, TEN_PEERS, 'USD');
    for (const key of ['kfd', 'lgd', 'oml']) expect(cellText(row(usd, key), 'gap'), key).toBe(nb['keyFigures.notInKroner']);
    expect(table(usd, 'desktop')).not.toMatch(new RegExp(`\\d${NBSP}kr`));
    // T = 0 on 11: ten peers with no revenue (turnover 0), and a subject whose negative revenue is worse.
    const zero = TEN_PEERS.map(() => readBasis({ sumDriftsinntekter: '0', driftsresultat: '-656500000' }));
    const subject = readBasis({ sumDriftsinntekter: '-100000000', driftsresultat: '-756500000' });
    expect(documents(subject, zero).oml.gap).toEqual({ kind: 'none', reason: 'target_not_positive' });
    expect(cellText(row(full(subject, zero), 'oml'), 'gap')).toBe(nb['keyFigures.targetNotPositive']);
  });

  it('no kroner translation: Ingen kronebeløp', () => {
    const html = full();
    for (const key of ['ebitda', 'totalkapitalrentabilitet']) {
      expect(cellText(row(html, key), 'gap'), key).toBe(nb['keyFigures.noKroner']);
      expect(text(phoneRows(html, key).row), key).toContain(nb['keyFigures.noKroner']);
    }
  });

  it('below the floor: no comparison, counts kept', () => {
    const html = full(SUBJECT_DOC, TEN_PEERS.slice(0, 9));
    for (const key of ['ebitda', 'vare', 'total', 'kfd', 'lgd', 'oml', 'kontant']) {
      const r = row(html, key);
      expect(cellText(r, 'merged'), key).toBe('For få sammenlignbare (9 av 10)');
      expect(text(r), key).toContain('9 sammenlignbare brukt · 0 utelatt');
      expect(r, key).not.toMatch(new RegExp(`\\d${NBSP}kr`));
      expect(text(phoneRows(html, key).row), key).toContain('For få (9 av 10)');
    }
    // The own value stays.
    expect(cellText(row(html, 'kfd'), 'own')).toBe(`50${NBSP}dager`);
  });

  it('each undefined reason has its words', () => {
    const because = (id: Parameters<typeof t>[0]) => t('analysis.figures.undefined', { grunn: t(id) });
    const own = (subject: DocumentBasis, key: string) => cellText(row(full(subject), key), 'own');
    // A zero or negative denominator, in each figure's own words.
    expect(own(readBasis({ salgsinntekt: '0' }), 'kfd')).toBe(because('analysis.figures.reason.salesNotPositive'));
    expect(
      own(readBasis({ varekostnad: '0', annenDriftskostnad: '0', sumDriftskostnad: '620000000', driftsresultat: '380000000' }), 'lgd'),
    ).toBe(because('analysis.figures.reason.costsNotPositive'));
    expect(own(readBasis({ sumEiendeler: '100000000' }), 'oml')).toBe(because('analysis.figures.reason.operatingAssetsNotPositive'));
    expect(own(readBasis({}, { sumDriftsinntekter: '0' }), 'vekst')).toBe(because('analysis.figures.reason.priorRevenueNotPositive'));
    expect(own(readBasis({ sumDriftsinntekter: '0', driftsresultat: '-656500000' }), 'ebitda')).toBe(
      because('analysis.figures.reason.revenueNotPositive'),
    );
    expect(own(readBasis({ sumEiendeler: '0', bankinnskudd: '0' }), 'kontant')).toBe(because('analysis.figures.reason.assetsNotPositive'));
    // A missing component, and a line not read safely (above the API subtotal, R3).
    expect(own(readBasis({ kundefordringer: null }), 'kfd')).toBe(because('analysis.figures.reason.componentMissing'));
    expect(own(readBasis({ kundefordringer: '900000000' }), 'kfd')).toBe(because('analysis.figures.reason.lineNotReadSafely'));
    // Every other document reason, from the subject's basis, on every row that takes it.
    const failed = t('analysis.documentFailed', { aar: '2025' });
    const bases: [DocumentBasis, string][] = [
      [{ kind: 'failed_reconciliation', filingYear: 2025 }, failed],
      [{ kind: 'not_reconciled', filingYear: 2025 }, failed],
      [{ kind: 'refused', filingYear: 2025 }, failed],
      [{ kind: 'document_missing', filingYear: 2025 }, t('analysis.figures.documentMissing', { aar: '2025' })],
      [
        { kind: 'not_read_in_v1', scope: 'paper', filingYear: 2025 },
        `${nb['analysis.figures.notReadInV1']} ${t('analysis.figures.notReadInV1.paper', { aar: '2025' })}`,
      ],
      [
        { kind: 'not_read_in_v1', scope: 'filing_year', filingYear: 2019 },
        `${nb['analysis.figures.notReadInV1']} ${t('analysis.figures.notReadInV1.filingYear', { fra: '2021', til: '2025', aar: '2025' })}`,
      ],
      [
        { kind: 'not_in_dataset' },
        `${nb['analysis.figures.notInDataset']} ⓘ ${nb['keyFigures.moreAbout']} ${nb['keyFigures.notInDataset.popover']} ${nb['keyFigures.notInDataset.popoverLink']}`,
      ],
    ];
    for (const [basis, words] of bases) {
      const html = full(basis);
      for (const key of BASIS_ROWS) {
        const r = row(html, key);
        expect(cellText(r, 'own'), `${basis.kind} ${key}`).toBe(words);
        expect(rawCell(r, 'merged'), `${basis.kind} ${key}`).toBe(NOT_APPLICABLE);
      }
      // The API rows keep their comparison (FR-71).
      expect(cellText(row(html, 'driftsmargin'), 'median'), basis.kind).toBe(`5,5${NBSP}%`);
    }
  });

  it('figures 7 and 8 are not read in v1', () => {
    for (const basis of [SUBJECT_DOC, NOT_IN_DATASET, FAILED]) {
      const html = full(basis);
      for (const key of ['omsArsverk', 'lonnArsverk']) {
        const r = row(html, key);
        expect(cellText(r, 'own'), key).toBe(`${nb['analysis.figures.notReadInV1']} ${nb['analysis.figures.notReadInV1.notes']}`);
        expect(rawCell(r, 'merged'), key).toBe(NOT_APPLICABLE);
        expect(r, key).not.toContain('aria-describedby');
        const phone = phoneRows(html, key);
        expect(text(phone.row), key).toContain(nb['analysis.figures.notReadInV1']);
        expect(text(phone.expansion), key).toContain(nb['analysis.figures.notReadInV1.notes']);
      }
    }
  });

  it('outside the demo data: one State block, cells point to it', () => {
    const html = full(NOT_IN_DATASET);
    // One State block, with the approved sentence, whose paragraph every such cell names.
    expect(html.split(nb['keyFigures.notInDataset.state']).length - 1).toBe(1);
    const id = /<p class="m-0" id="([^"]+)">Regnskapstallene for dette selskapet/.exec(html)?.[1];
    expect(id).toBe('kf-not-in-dataset');
    for (const key of BASIS_ROWS) {
      const own = /<td([^>]*)data-cell="own"([^>]*)>([\s\S]*?)<\/td>/.exec(row(html, key));
      expect(`${own?.[1]}${own?.[2]}`, key).toContain(`aria-describedby="${id}"`);
      const content = own?.[3] ?? '';
      // A real button with a visible ⓘ, closed, controlling the popover text.
      expect(content, key).toMatch(
        new RegExp(
          `<button type="button" aria-expanded="false" aria-controls="kf-d-pop-${key}"[^>]*><span aria-hidden="true">ⓘ</span><span class="sr-only">${nb['keyFigures.moreAbout']}</span></button>`,
        ),
      );
      // Story 5.4: the text, then the link to "Kilder og lisens"'s paragraph on the documents.
      expect(content, key).toMatch(
        new RegExp(
          `<span id="kf-d-pop-${key}" hidden=""[^>]*><span data-popover-text="">${nb['keyFigures.notInDataset.popover']}</span> <a class="text-link" href="/slik-fungerer-peerless#arsregnskap">${nb['keyFigures.notInDataset.popoverLink']}</a></span>`,
        ),
      );
      const phoneOwn = /<td[^>]*data-cell="own"[^>]*>[\s\S]*?<\/td>/.exec(phoneRows(html, key).row)?.[0] ?? '';
      expect(phoneOwn, key).toContain(`aria-describedby="${id}"`);
      expect(phoneOwn, key).toContain(`aria-controls="kf-p-pop-${key}"`);
    }
    // The API rows are compared and point nowhere.
    for (const key of API_ROWS) expect(row(html, key), key).not.toContain('aria-describedby');
    // A subject in the demo data has no such block.
    expect(full()).not.toContain(nb['keyFigures.notInDataset.state']);
  });
});

// Story 3.2: the two decomposition fold-outs.
describe('the decomposition fold-outs (Story 3.2)', () => {
  /** The desktop fold-out row, or the phone fold-out tbody. */
  const desktopFold = (html: string, which: string) =>
    new RegExp(`<tr[^>]*data-foldout="${which}"[^>]*>[\\s\\S]*?</td></tr>`).exec(table(html, 'desktop'))?.[0] ?? '';
  const phoneFold = (html: string, which: string) =>
    new RegExp(`<tbody[^>]*data-foldout="${which}"[^>]*>[\\s\\S]*?</tbody>`).exec(table(html, 'phone'))?.[0] ?? '';

  it('fold-outs sit under their row, and on phone below their group', () => {
    const html = render(standard(), true, benchmarkDocumentFigures(daysBasis(50n, 5n), TEN_PEERS, 'NOK'), TURNOVER, OUTSIDE_WATERFALL, daysBasis(50n, 5n));
    const desktop = table(html, 'desktop');
    // Desktop: each its own row, right after the figure it explains, spanning the table.
    const sequence = [...desktop.matchAll(/<tr[^>]*data-(figure|foldout)="([^"]+)"/g)].map((m) => `${m[1]}:${m[2]}`);
    expect(sequence.indexOf('foldout:margin')).toBe(sequence.indexOf('figure:totalkapitalrentabilitet') + 1);
    expect(sequence.indexOf('foldout:pay')).toBe(sequence.indexOf('figure:lonn') + 1);
    expect(sequence.indexOf('foldout:waterfall')).toBe(sequence.indexOf('figure:driftsmargin') + 1);
    expect(sequence.filter((s) => s.startsWith('foldout:'))).toEqual(['foldout:waterfall', 'foldout:pay', 'foldout:margin']);
    expect(desktopFold(html, 'margin')).toMatch(/^<tr[^>]*><td colSpan="7"/);
    // Phone: each its own tbody, right after its row group, full width.
    const phone = table(html, 'phone');
    const bodies = [...phone.matchAll(/<tbody data-(group|foldout)="([^"]+)"/g)].map((m) => `${m[1]}:${m[2]}`);
    expect(bodies).toEqual([
      'group:margin',
      'foldout:waterfall',
      'group:cost',
      'foldout:pay',
      'group:productivity',
      'group:workingCapital',
      'group:capital',
      'foldout:margin',
      'group:context',
    ]);
    expect(phoneFold(html, 'margin')).toMatch(/^<tbody[^>]*><tr><td colSpan="3"/);
    // Never inside a figure row: no figure row holds a fold-out heading, on either layout.
    for (const key of ['totalkapitalrentabilitet', 'lonn']) {
      expect(row(html, key)).not.toContain('<h3');
      const phoneRow = phoneRows(html, key);
      expect(phoneRow.row + phoneRow.expansion).not.toContain('<h3');
    }
    // Each is an h3 > button controlling its own body; ids are not kf-p-exp-.
    for (const [which, heading] of [
      ['margin', nb['keyFigures.foldout.margin']],
      ['pay', nb['keyFigures.foldout.pay']],
    ] as const) {
      expect(desktopFold(html, which)).toContain(`aria-controls="kf-d-fold-${which}"`);
      expect(phoneFold(html, which)).toContain(`aria-controls="kf-p-fold-${which}"`);
      expect(text(desktopFold(html, which))).toContain(heading);
      expect(text(phoneFold(html, which))).toContain(heading);
    }
  });

  it('shows the factors with the company name, their medians and counts, and the pay factors not read in v1', () => {
    const html = render(standard());
    for (const fold of [desktopFold(html, 'margin'), phoneFold(html, 'margin')]) {
      const words = text(fold);
      expect(words).toContain(`${nb['fig.driftsmargin']} FJORDKODE AS 2,1${NBSP}% ${nb['keyFigures.col.median']} 5,5${NBSP}%`);
      expect(words).toContain(`${nb['fig.tkOml']} FJORDKODE AS 1,67 ${nb['keyFigures.col.median']} 0,50`);
      expect(words).toContain(`${nb['keyFigures.dir.none']} · 10 sammenlignbare brukt · 0 utelatt`);
      // No beste fjerdedel, Plassering or kroner in a factor.
      expect(words).not.toMatch(/bedre enn|kronebeløp|\d kr/);
      expect(fold).not.toContain('data-mark="best"');
    }
    for (const fold of [desktopFold(html, 'pay'), phoneFold(html, 'pay')]) {
      const words = text(fold);
      expect(words).toContain(`${nb['fig.lonnArsverk']} FJORDKODE AS ${nb['analysis.figures.notReadInV1']}`);
      expect(words).toContain(`${nb['fig.omsArsverk']} FJORDKODE AS ${nb['analysis.figures.notReadInV1']}`);
      expect(words).toContain(nb['analysis.figures.notReadInV1.notes']);
      expect(words).not.toContain(nb['keyFigures.col.median']);
      expect(fold).not.toContain('distribution-strip');
    }
  });

  it('the fold-out shows no product of factors', () => {
    const html = render(standard());
    const api = standard();
    const margin = api.driftsmargin.comparison;
    const turnover = TURNOVER.comparison;
    if (margin.kind !== 'compared' || turnover.kind !== 'compared') throw new Error('both factors are compared');
    // The subject's product is its totalkapitalrentabilitet; the medians' product is no figure at all.
    const products = [margin.subject.mul(turnover.subject), margin.median.mul(turnover.median)];
    for (const fold of [desktopFold(html, 'margin'), phoneFold(html, 'margin')]) {
      const words = text(fold);
      // The factors themselves are there …
      expect(words).toContain(`2,1${NBSP}%`);
      expect(words).toContain('1,67');
      // … but neither product, written as a percent or as a ratio.
      for (const product of products) {
        expect(words).not.toContain(formatPercent(product.toString()));
        expect(words).not.toContain(formatTurnover(product.toString()));
      }
    }
    // The subject's product is the totalkapitalrentabilitet row's own value, outside the fold-out.
    expect(cellText(row(html, 'totalkapitalrentabilitet'), 'own')).toBe(formatPercent(products[0]!.toString()));
  });
});

// Story 3.3: the margin waterfall fold-out under Driftsmargin.
describe('the margin waterfall (Story 3.3)', () => {
  /** A read company: revenue and its parts in whole kroner, driftsresultat revenue less them. */
  const company = (revenueKr: bigint, vareKr: bigint, lonnKr: bigint, annenKr: bigint, avskrKr: bigint): DocumentBasis => {
    const kr = (amount: bigint) => (amount * 100n).toString();
    const costs = vareKr + lonnKr + annenKr + avskrKr;
    return readBasis({
      sumDriftsinntekter: kr(revenueKr),
      salgsinntekt: kr(revenueKr),
      varekostnad: kr(vareKr),
      lonnskostnad: kr(lonnKr),
      annenDriftskostnad: kr(annenKr),
      avskrivninger: kr(avskrKr),
      nedskrivninger: '0',
      sumDriftskostnad: kr(costs),
      driftsresultat: kr(revenueKr - costs),
    });
  };
  const PEERS = [
    ...Array.from({ length: 9 }, () => company(10_000_000n, 3_000_000n, 5_000_000n, 1_000_000n, 500_000n)),
    company(100_000_000n, 5_000_000n, 50_000_000n, 10_000_000n, 5_000_000n),
  ];
  const DOC = company(20_000_000n, 4_000_000n, 8_000_000n, 3_000_000n, 1_200_000n);
  const html = () =>
    render(
      benchmarkApiFigures(SUBJECT, TEN, 'NOK'),
      true,
      benchmarkDocumentFigures(DOC, PEERS, 'NOK'),
      TURNOVER,
      marginWaterfall(DOC, PEERS, 2025, 'NOK'),
      DOC,
    );
  /** From the fold-out's opening tag to the next figure row or row group: it holds a table of its own. */
  const between = (html: string, start: RegExp, next: RegExp) => {
    const from = html.search(start);
    if (from < 0) return '';
    const rest = html.slice(from + 1);
    const to = rest.search(next);
    return html.slice(from, to < 0 ? undefined : from + 1 + to);
  };
  const desktopFold = (h: string) => between(table(h, 'desktop'), /<tr[^>]*data-foldout="waterfall"/, /<tr[^>]*data-figure=/);
  const phoneFold = (h: string) => between(table(h, 'phone'), /<tbody[^>]*data-foldout="waterfall"/, /<tbody[^>]*data-group=/);

  it('the waterfall fold-out', () => {
    const h = html();
    const desktop = desktopFold(h);
    const phone = phoneFold(h);
    // An h3 > button with its own body, open by default since Story 5.8 at both widths, and a heading id the cost-share links point to.
    expect(desktop).toContain('<h3 id="kf-d-fold-waterfall-heading"');
    expect(desktop).toMatch(/<button[^>]*aria-expanded="true"[^>]*aria-controls="kf-d-fold-waterfall"/);
    expect(desktop).toMatch(/<div id="kf-d-fold-waterfall" class=/);
    expect(phone).toContain('<h3 id="kf-p-fold-waterfall-heading"');
    expect(phone).toMatch(/<button[^>]*aria-expanded="true"[^>]*aria-controls="kf-p-fold-waterfall"/);
    expect(phone).toMatch(/<div id="kf-p-fold-waterfall" class=/);
    expect(text(desktop)).toContain(nb['keyFigures.foldout.waterfall']);
    for (const [fold, chart] of [
      [desktop, 'data-testid="waterfall-chart"'],
      [phone, 'data-testid="waterfall-rows"'],
    ] as const) {
      // The tag first, then the never-added sentence directly above the bars.
      const tag = fold.indexOf('data-testid="waterfall-tag"');
      const sentence = fold.indexOf('data-testid="waterfall-sentence"');
      const bars = fold.indexOf(chart);
      expect(tag).toBeGreaterThan(-1);
      expect(sentence).toBeGreaterThan(tag);
      expect(bars).toBeGreaterThan(sentence);
      const words = text(fold);
      expect(words).toContain(`Mot peer-gruppen samlet: 18,2${NBSP}%, ikke beste fjerdedel`);
      expect(words).toContain(nb['waterfall.neverAdded']);
      // Start, four steps, end; each step with sign, ▲/▼ (aria-hidden) and a word, and own mot samlet.
      for (const label of ['Peer-gruppen samlet', 'Varekostnad', 'Lønn', 'Andre driftskostnader', 'Avskrivninger og øvrige poster', 'FJORDKODE AS']) {
        expect(words, label).toContain(label);
      }
      expect(fold).toContain('<span aria-hidden="true">▼ </span>høyere enn samlet');
      expect(fold).toContain('<span aria-hidden="true">▲ </span>lavere enn samlet');
      expect(words).toContain(`20,0${NBSP}% mot 16,8${NBSP}%`);
      // Varekostnad: a strength in its row, unfavourable against samlet.
      expect(words).toContain(nb['waterfall.notMedian']);
      expect(words).toContain(`margin 18,2${NBSP}%`);
      // The legend names all three kinds, the residual included.
      for (const kind of ['favourable', 'unfavourable', 'residual']) expect(fold).toContain(`data-legend="${kind}"`);
      expect(words).toContain(nb['waterfall.legend.residual']);
    }
    // Desktop: six columns, the residual slate whatever its sign, start median, end navy-700.
    expect([...desktop.matchAll(/<path[^>]*class="wf-bar" data-kind="([^"]+)"/g)].map((m) => m[1])).toEqual([
      'start',
      'unfavourable',
      'favourable',
      'unfavourable',
      'residual',
      'end',
    ]);
    expect(desktop).toMatch(/data-kind="residual" data-bar="residual" d="[^"]+" fill="var\(--color-slate\)"/);
    expect(desktop).toMatch(/data-kind="start" data-bar="start" d="[^"]+" fill="var\(--color-median\)"/);
    expect(desktop).toMatch(/data-kind="end" data-bar="end" d="[^"]+" fill="var\(--color-navy-700\)"/);
    // Phone: one row per step, each with a 10 px floating bar.
    expect(phone.match(/data-wf-row=/g)).toHaveLength(6);
    expect(phone.match(/class="wf-bar absolute top-0 h-2\.5/g)).toHaveLength(6);
  });

  it('the chart is an image with a summary and a table', () => {
    const h = html();
    const desktop = desktopFold(h);
    const svg = /<svg[^>]*data-testid="waterfall-svg"[^>]*>([\s\S]*?)<\/svg>/.exec(desktop);
    expect(svg).not.toBeNull();
    const open = /<svg[^>]*>/.exec(svg?.[0] ?? '')?.[0] ?? '';
    expect(open).toContain('role="img"');
    expect(open).toContain('focusable="false"');
    expect(open).toMatch(/aria-label="Fra [^"]+ \(peer-gruppen samlet\) til [^"]+, fire poster, sum [+−][^"]+ kr"/);
    // Every mark inside is aria-hidden; nothing in it is focusable.
    const marks = (svg?.[1] ?? '').match(/<(path|line)[^>]*>/g) ?? [];
    // The bars, connectors and axis: how many follows the drawing, but a chart without marks fails.
    expect(marks).not.toHaveLength(0);
    for (const element of marks) expect(element).toContain('aria-hidden="true"');
    expect(svg?.[0]).not.toMatch(/tabindex/i);
    for (const [fold, id] of [
      [desktop, 'kf-d-wf-numbers'],
      [phoneFold(h), 'kf-p-wf-numbers'],
    ] as const) {
      // "Vis tallene" controls a hidden table.
      expect(fold).toMatch(new RegExp(`<button[^>]*aria-expanded="false"[^>]*aria-controls="${id}"[^>]*>${nb['chart.showNumbers']}</button>`));
      expect(fold).toContain(`<div id="${id}" hidden=""`);
      const numbers = /<table[^>]*data-testid="waterfall-table"[^>]*>[\s\S]*?<\/table>/.exec(fold)?.[0] ?? '';
      expect(text(/<caption[^>]*>[\s\S]*?<\/caption>/.exec(numbers)?.[0] ?? '')).toBe(nb['waterfall.table.caption']);
      expect([...numbers.matchAll(/<th scope="col"[^>]*>([^<]*)<\/th>/g)].map((m) => m[1])).toEqual(['Post', 'FJORDKODE AS', 'Samlet', 'Kroner']);
      // Start, the four parts with sign and word, the sum (Story 3.8), the end, and the reference.
      expect([...numbers.matchAll(/<th scope="row"[^>]*>([^<]*)<\/th>/g)].map((m) => m[1])).toEqual([
        'Peer-gruppen samlet',
        'Varekostnad',
        'Lønn',
        'Andre driftskostnader',
        'Avskrivninger og øvrige poster',
        nb['waterfall.table.sum'],
        'FJORDKODE AS',
        'Referanse',
      ]);
      expect(text(numbers)).toMatch(/[+−][\d ]+ kr ▼ høyere enn samlet/);
      // The glyph is aria-hidden: screen readers hear the word (EXPERIENCE.md "Accessibility Floor").
      expect(numbers).toContain('<span aria-hidden="true"> ▼</span>');
      expect(numbers.replace(/<span aria-hidden="true">[^<]*<\/span>/g, '')).not.toMatch(/[▲▼]/);
    }
  });

  it('each row of "Vis tallene" has its drill-down; the chart and the phone rows none (Story 3.8)', () => {
    const h = html();
    const columns = ['start', 'vare', 'lonn', 'andre', 'residual', 'sum', 'end'];
    for (const [fold, layout] of [
      [desktopFold(h), 'd'],
      [phoneFold(h), 'p'],
    ] as const) {
      const numbers = /<table[^>]*data-testid="waterfall-table"[^>]*>[\s\S]*?<\/table>/.exec(fold)?.[0] ?? '';
      // One trigger per row, in the row's kroner cell, each controlling its own full-width row.
      expect([...numbers.matchAll(/data-provenance-trigger="([^"]+)"/g)].map((m) => m[1])).toEqual(columns.map((key) => `kf-${layout}-wf-prov-${key}`));
      for (const key of columns) {
        const id = `kf-${layout}-wf-prov-${key}`;
        expect(numbers).toMatch(new RegExp(`<tr hidden=""[^>]*data-provenance-row="${id}"><td colSpan="4"`, 'i'));
        expect(numbers).toContain(`data-provenance-body="${id}"`);
      }
      // Nothing outside the table: not the chart, not the phone rows.
      expect(fold.replace(numbers, '')).not.toContain('data-provenance-trigger');
    }
    // The sum row's drill-down says it is not the Driftsmargin row's gap.
    expect(text(desktopFold(h))).toContain(nb['waterfall.prov.sumNotGap']);
  });

  it('shows one sentence when there is no waterfall: outside the demo data', () => {
    const h = render(standard());
    expect(text(desktopFold(h))).toContain(nb['analysis.figures.notInDataset']);
    expect(desktopFold(h)).toContain('data-testid="waterfall-absent"');
    expect(desktopFold(h)).not.toContain('<svg');
  });
});
