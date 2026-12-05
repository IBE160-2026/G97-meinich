// A subject whose document rows are all compared (Story 3.1b, decision 4;
// FR-21, FR-22, FR-24, FR-29), against the production build: the synthetic
// subject and its ten synthetic peers of e2e/synthetic.ts, each with a
// reconciled 2025 document, committed for this spec only and removed before
// and after it. It runs in the `synthetic` project, after every other spec
// (playwright.config.ts), so no other spec sees them.
//
// Every document row is checked against the engine run on the fixture's own
// figures here (an oracle independent of the page's view builder), one
// exclusion takes every document row below the floor, and the page carries
// no document field and no document line in øre.
//
// Story 4.4: the subject also has a hand-written stored explanation
// (SYNTHETIC_EXPLANATION), checked here by the figure test and the phrase
// test before it is committed, so Oversikt shows the explanation card's
// text: its links, its clamp, its marks, its adjusted state and the reset
// from it.
import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';
import {
  allFilings,
  companyByOrgnr,
  comparability,
  keyFigureRow,
  keyFigures,
  noSidewaysScroll,
  ore,
  orNull,
  rendered,
  type SeedCandidate,
} from './seed.ts';
import { assemblePeerGroup, V1_FUNNEL, type FunnelSubject } from '../src/engine/peers.ts';
import { expectNoDocumentFields, expectWireSet } from './payload.ts';
import {
  SYNTHETIC_DOCUMENTS,
  SYNTHETIC_EXPLANATION,
  SYNTHETIC_WATERFALL,
  insertSyntheticDocuments,
  insertSyntheticExplanation,
  removeSyntheticDocuments,
  syntheticDocumentCompanies,
  syntheticDocumentsAnalysis,
  syntheticExplanationRow,
  type SyntheticAnalysis,
  type SyntheticDocumentCompany,
} from './synthetic.ts';
import { EXPLANATION_HEADING_ID, PANEL_HEADING_ID } from '../src/analysis/view.ts';
import { figureTest } from '../src/explanation/figure-test.ts';
import { phraseTest } from '../src/explanation/phrase-test.ts';
import { fillTemplate } from '../src/explanation/template.ts';
import { fromWire } from '../src/engine/wire.ts';
import { benchmarkApiFigures, benchmarkDocumentFigures, largestCapitalGap, workingCapitalReleased } from '../src/engine/benchmark.ts';
import { medianStep, shareLineIsApproximate } from '../src/engine/closable.ts';
import { Decimal } from '../src/engine/decimal.ts';
import { apiInputsFromRow } from '../src/engine/inputs.ts';
import {
  DOCUMENT_FIGURE_COLUMNS,
  documentBasis,
  type DocumentBasis,
  type DocumentColumnRow,
  type DocumentField,
} from '../src/engine/document-inputs.ts';
import {
  formatCount,
  formatDays,
  formatKroner,
  formatKronerExact,
  formatPercent,
  formatSignedKroner,
  formatTurnover,
  formatWholePercent,
} from '../src/engine/format.ts';
import { BAR_FIGURE, marginWaterfall } from '../src/engine/waterfall.ts';
import { MAX_EKSKL } from '../src/url/analysis-state.ts';
import { narrow } from '../test/narrow.ts';
import nb from '../src/messages/nb.json' with { type: 'json' };

const { subject, peers, filingYear } = SYNTHETIC_DOCUMENTS;
const base = `/analyse/${subject.orgnr}`;

test.describe.configure({ mode: 'serial' });

let explained: SyntheticAnalysis | null = null;

test.beforeAll(async () => {
  await insertSyntheticDocuments();
  // Story 4.4 (decision 7): the hand-written explanation passes both tests against the subject's default analysis first.
  explained = await syntheticDocumentsAnalysis();
  const row = syntheticExplanationRow(explained);
  expect(figureTest(row, explained.analysis, explained.dataset)).toEqual({ kind: 'pass' });
  expect(phraseTest(row, explained.analysis)).toEqual({ kind: 'pass' });
  await insertSyntheticExplanation(row);
});

test.afterAll(async () => {
  await removeSyntheticDocuments();
});

/** A column as the read returns it: every figure column, null where the fixture leaves it empty. */
function column(lines: SyntheticDocumentCompany['current']): DocumentColumnRow {
  const fields = Object.keys(DOCUMENT_FIGURE_COLUMNS) as DocumentField[];
  return {
    status: 'reconciled',
    ...Object.fromEntries(fields.map((field) => [DOCUMENT_FIGURE_COLUMNS[field], lines[field] ?? null])),
  } as DocumentColumnRow;
}

/** The fixture company's document basis, as the server decides it from the committed rows. */
function basisOf(company: SyntheticDocumentCompany): DocumentBasis {
  return documentBasis({
    inManifest: true,
    filingYear,
    document: { status: 'reconciled', current: column(company.current), prior: column(company.prior), priorApiFailFields: [] },
    sumOmloepsmidler: BigInt(company.keyFigures.sum_omloepsmidler_ore),
  });
}

const expected = benchmarkDocumentFigures(basisOf(subject), peers.map(basisOf), 'NOK');

/** The margin waterfall over the fixture (Story 3.3): the seed's companies in the band have no document, so P is the ten. */
const expectedWaterfall = marginWaterfall(basisOf(subject), peers.map(basisOf), filingYear, 'NOK');

/** The document rows with a comparison, each with how its values are written. 7 and 8 are not read in v1. */
const ROWS = [
  ['ebitda', formatPercent],
  ['vare', formatPercent],
  ['lonn', formatPercent],
  ['andre', formatPercent],
  ['total', formatPercent],
  ['kfd', formatDays],
  ['lgd', formatDays],
  ['oml', formatTurnover],
  ['kontant', formatPercent],
  ['vekst', formatPercent],
] as const;

const region = (page: Page) => page.getByRole('region', { name: nb['keyFigures.regionLabel'] });
const desktopRow = (page: Page, figure: string) => region(page).locator(`tr[data-figure="${figure}"]`);
const cell = (page: Page, figure: string, name: string) => desktopRow(page, figure).locator(`td[data-cell="${name}"]`);

/** The header shows the oracle's group: the synthetic peers and the seed's companies in the band. */
async function expectGroupSize(page: Page): Promise<void> {
  await expect(page.getByTestId('header-peer-count')).toHaveText(`${formatCount(syntheticGroup.length)} sammenlignbare`);
}

// The document figures with a direction have a beste fjerdedel and a Plassering; 5, 14 and kontantandel have none.
const WITH_BEST = ['ebitda', 'vare', 'lonn', 'andre', 'kfd', 'lgd', 'oml'] as const;
const WITHOUT_BEST = ['total', 'kontant', 'vekst'] as const;

test('every document row is compared against the engine', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${base}/nokkeltall`);
  await expect(rendered(page)).toBeVisible();
  // The seed's companies in the band have no document figures: left out of every document row.
  await expectGroupSize(page);
  const leftOut = syntheticGroup.length - peers.length;
  expect(leftOut).toBeGreaterThanOrEqual(0);
  await expect(page.getByText(nb['keyFigures.notInDataset.state'])).toHaveCount(0);
  expect([...WITH_BEST, ...WITHOUT_BEST].sort()).toEqual(ROWS.map(([key]) => key).sort());
  const formatOf = Object.fromEntries(ROWS) as Record<(typeof ROWS)[number][0], (value: string) => string>;
  for (const [key, format] of ROWS) {
    const c = narrow(expected[key].comparison, 'compared', key);
    expect(c.count, key).toBe(peers.length);
    await expect(cell(page, key, 'own'), key).toHaveText(format(c.subject.toString()));
    await expect(cell(page, key, 'median'), key).toHaveText(format(c.median.toString()));
    await expect(desktopRow(page, key).locator('th'), key).toContainText(`${formatCount(c.count)} sammenlignbare brukt · ${formatCount(leftOut)} utelatt`);
  }
  for (const key of WITH_BEST) {
    const best = narrow(expected[key].comparison, 'compared', key).best;
    if (best === null) throw new Error(`the fixture's ${key} has no beste fjerdedel`);
    await expect(cell(page, key, 'best'), key).toHaveText(formatOf[key](best.quartile.toString()));
    await expect(cell(page, key, 'placement'), key).toHaveText(`bedre enn ${formatWholePercent(best.percentile.toString())}`);
  }
  for (const key of WITHOUT_BEST) {
    expect(narrow(expected[key].comparison, 'compared', key).best, key).toBeNull();
    await expect(cell(page, key, 'best'), key).not.toContainText(/\d/);
    await expect(cell(page, key, 'placement'), key).not.toContainText(/bedre enn/);
  }
  // The kroner: a capital amount for 9, 10 and 11, each rounded once from the engine's exact øre.
  for (const key of ['kfd', 'lgd', 'oml'] as const) {
    const gap = expected[key].gap;
    if (gap.kind !== 'amount') throw new Error(`the fixture's ${key} has no capital amount`);
    // Story 3.7: followed by its "Hvordan er dette regnet?".
    await expect(cell(page, key, 'gap'), key).toHaveText(`${formatKronerExact(gap.ore.toString())}${nb['keyFigures.oneOff']}${nb['provenance.trigger']}`);
  }
  for (const key of ['vare', 'lonn', 'andre']) {
    await expect(cell(page, key, 'gap'), key).toHaveText(nb['keyFigures.costShare.kroner']);
  }
  await expect(cell(page, 'ebitda', 'gap')).toHaveText(nb['keyFigures.noKroner']);
  // 7 and 8 are not read in v1, whatever the document.
  for (const key of ['omsArsverk', 'lonnArsverk']) {
    await expect(cell(page, key, 'own'), key).toContainText(nb['analysis.figures.notReadInV1']);
  }
  // Story 3.2: a subject in the demo data. The pay fold-out is not read in v1
  // either, with no median; the margin fold-out compares both factors.
  const pay = region(page).locator('tr[data-foldout="pay"]');
  await pay.getByRole('button', { name: nb['keyFigures.foldout.pay'] }).click();
  const payFactors = pay.locator('[data-factor]');
  await expect(payFactors).toHaveCount(2);
  for (const i of [0, 1]) await expect(payFactors.nth(i)).toContainText(nb['analysis.figures.notReadInV1']);
  await expect(pay).not.toContainText(nb['keyFigures.col.median']);
  const margin = region(page).locator('tr[data-foldout="margin"]');
  await margin.getByRole('button', { name: nb['keyFigures.foldout.margin'] }).click();
  const marginFactors = margin.locator('[data-factor]');
  await expect(marginFactors).toHaveCount(2);
  for (const i of [0, 1]) {
    await expect(marginFactors.nth(i)).toContainText(nb['keyFigures.col.median']);
    await expect(marginFactors.nth(i).getByTestId('distribution-strip')).toHaveCount(1);
  }
});

test('excluding one peer puts the document rows below the floor', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${base}/peers`);
  const peer = peers[0];
  if (peer === undefined) throw new Error('the fixture has no peers');
  const action = page.locator(`[data-peer-action="${peer.orgnr}"]:visible`);
  await expect(action).toHaveText(nb['peers.action.exclude']);
  await action.click();
  await expect.poll(() => new URL(page.url()).search).toBe(`?ekskl=${peer.orgnr}`);
  await page.getByRole('link', { name: nb['tabs.nokkeltall'] }).click();
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(nb['analysis.question.nokkeltall']);
  for (const [key] of ROWS) {
    await expect(cell(page, key, 'merged'), key).toHaveText('For få sammenlignbare (9 av 10)');
    await expect(desktopRow(page, key).locator('th'), key).toContainText('9 sammenlignbare brukt');
  }
  await expect(region(page).locator('tr[data-figure="kfd"]')).not.toContainText(/\d\skr/);
  // The subject is not a small enterprise (smaa_foretak false), so a document row below the floor shows the notice.
  await expect(page.getByTestId('non-small-notice')).toHaveText(nb['keyFigures.nonSmall']);
});

/** Every document line in øre of the fixture, and the waterfall's aggregate, exact total and bars in øre (Story 3.3). */
function documentOre(): string[] {
  if (expectedWaterfall.kind !== 'decomposition') throw new Error('the fixture has a waterfall');
  const sum = (field: 'sumDriftsinntekter' | 'driftsresultat' | 'varekostnad' | 'lonnskostnad' | 'annenDriftskostnad') =>
    String(peers.reduce((total, peer) => total + BigInt(peer.current[field] ?? '0'), 0n));
  const aggregate = [
    sum('sumDriftsinntekter'),
    sum('driftsresultat'),
    sum('varekostnad'),
    sum('lonnskostnad'),
    sum('annenDriftskostnad'),
    expectedWaterfall.totalOre.numerator.toString(),
    ...expectedWaterfall.steps.map((step) => step.ore.numerator.toString()),
  ];
  return [
    ...syntheticDocumentCompanies().flatMap((company) => [...Object.values(company.current), ...Object.values(company.prior)]),
    ...aggregate,
  ];
}

// Story 3.8: the waterfall's drill-downs read the subject's revenue, driftsresultat and three cost lines.
const WATERFALL_FIELDS = ['sumDriftsinntekter', 'driftsresultat', 'varekostnad', 'lonnskostnad', 'annenDriftskostnad'];

// Story 3.7, decision 6: the field names each drill-down shows, written out from
// docs/key-figures.md's formulas (the subject's inputs; the fixture states every line,
// so nothing is derived), and every company's document lines, which no peer's may
// reach the page even as kroner.
const PROFIT_FIELDS = ['driftsresultat', 'sumDriftsinntekter'];
const KFD_FIELDS = ['kundefordringer', 'salgsinntekt'];
const LGD_FIELDS = ['leverandorgjeld', 'varekostnad', 'annenDriftskostnad'];
const OML_FIELDS = ['sumDriftsinntekter', 'sumEiendeler', 'bankinnskudd'];
const linesOf = (company: SyntheticDocumentCompany) => [...Object.values(company.current), ...Object.values(company.prior)];
const LINES = { peerOre: peers.flatMap(linesOf), subjectOre: linesOf(subject) };

test('no document øre reaches the page', async ({ request }) => {
  // The fixture's state: 9, 10 and 11 each have an amount, so each gap cell has its drill-down,
  // and the waterfall is shown, so each of its columns has one (Story 3.8).
  expect([expected.kfd.gap.kind, expected.lgd.gap.kind, expected.oml.gap.kind]).toEqual(['amount', 'amount', 'amount']);
  expect(expectedWaterfall.kind).toBe('decomposition');
  // Story 3.8: the drill-downs show Aₓ × R. Two of them equal a line of peer 5 by the fixture's
  // construction, not by a leak: peer 5's revenue is the subject's (1 500 000 000 kr), and its
  // andre (20 %) and avskrivninger (3 %) shares are every peer's, so the pool's. The page may show them.
  const peer5 = peers[4];
  if (peer5 === undefined) throw new Error('the fixture has ten peers');
  expect(peer5.current.sumDriftsinntekter).toBe(subject.current.sumDriftsinntekter);
  expect(peer5.current.annenDriftskostnad).toBe(String(SYNTHETIC_WATERFALL.pooledKr.andre * 100n));
  expect(peer5.current.avskrivninger).toBe(String(SYNTHETIC_WATERFALL.pooledKr.residual * 100n));
  const pooledShown = [SYNTHETIC_WATERFALL.pooledKr.andre, SYNTHETIC_WATERFALL.pooledKr.residual].map((kroner) => String(kroner * 100n));
  // The exception is exactly those two amounts (Meinich, 2026-11-22, review B6): the other nine
  // peers' annenDriftskostnad and avskrivninger stay in peerOre and are not excepted, so a leak
  // of peer lines is still caught by them.
  expect(pooledShown).toHaveLength(2);
  const others = peers.filter((peer) => peer !== peer5);
  expect(others).toHaveLength(9);
  for (const peer of others) {
    for (const line of [peer.current.annenDriftskostnad, peer.current.avskrivninger]) {
      if (line === undefined) throw new Error('every fixture peer states annenDriftskostnad and avskrivninger');
      expect(LINES.peerOre).toContain(line);
      expect(pooledShown).not.toContain(line);
      expect(LINES.subjectOre).not.toContain(line);
    }
  }
  const sums = Object.values(SYNTHETIC_WATERFALL.groupSumsKr).map((kroner) => String(kroner * 100n));
  const shares = Object.values(SYNTHETIC_WATERFALL.shares).map(([numerator, denominator]) =>
    new Decimal(numerator.toString()).div(denominator.toString()).toString(),
  );
  await expectNoDocumentFields(request, `${base}/nokkeltall`, {
    ore: documentOre(),
    marker: nb['keyFigures.regionLabel'],
    fields: [...PROFIT_FIELDS, ...KFD_FIELDS, ...LGD_FIELDS, ...OML_FIELDS, ...WATERFALL_FIELDS],
    peerOre: LINES.peerOre,
    subjectOre: [...LINES.subjectOre, ...pooledShown],
    groupSums: sums,
    exactShares: shares,
  });
});

// Story 3.7 (decision 4): the fixture's current column reconciled and its API comparison passed
// (e2e/synthetic.ts), so the profit, whose two inputs both sources hold, is "Avstemt"; a capital
// amount reads lines no check covers, so it never is, and names them. Each amount is the engine's.
test('the drill-downs: the profit Avstemt, each capital amount not checked, with its lines', async ({ page }) => {
  const { kfd, lgd, oml } = expected;
  if (kfd.gap.kind !== 'amount' || lgd.gap.kind !== 'amount' || oml.gap.kind !== 'amount') {
    throw new Error('the fixture has an amount on 9, 10 and 11');
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${base}/nokkeltall`);
  await expect(region(page)).toBeVisible();
  const opened = async (key: string) => {
    await region(page).locator(`[data-provenance-trigger="kf-d-prov-${key}"]`).click();
    const body = region(page).locator(`[data-provenance-body="kf-d-prov-${key}"]`);
    await expect(body).toBeVisible();
    return body;
  };
  await expect((await opened('driftsmargin')).locator('[data-provenance-quality]')).toHaveText(nb['provenance.quality.reconciled']);
  const notCompared = (felt: string) => nb['provenance.quality.notCompared'].replace('{felt}', felt);
  for (const [key, gap, felt] of [
    ['kfd', kfd.gap, 'kundefordringer, salgsinntekt'],
    ['lgd', lgd.gap, 'leverandorgjeld, varekostnad, annenDriftskostnad'],
    ['oml', oml.gap, 'bankinnskudd'],
  ] as const) {
    const body = await opened(key);
    await expect(body.locator('[data-provenance-quality]'), key).toHaveText(notCompared(felt));
    await expect(body, key).toContainText(`${formatKronerExact(gap.ore.toString())} ${nb['keyFigures.oneOff']}`);
    await expect(body, key).toContainText(nb['provenance.fromDocument']);
    await expect(body, key).toContainText(nb['provenance.source.document']);
  }
  // Verdi's working-capital card: one drill-down, both parts.
  await page.goto(`${base}/verdi`);
  const card = rendered(page).getByTestId('verdi-working-capital');
  await card.locator('[data-provenance-trigger="verdi-prov-working-capital"]').click();
  const wc = card.locator('[data-provenance-body="verdi-prov-working-capital"]');
  await expect(wc).toBeVisible();
  await expect(wc).toContainText(nb['fig.kfd']);
  await expect(wc).toContainText(nb['fig.lgd']);
  await expect(wc).toContainText(`${formatKronerExact(kfd.gap.ore.plus(lgd.gap.ore).toString())} ${nb['keyFigures.oneOff']}`);
  await noSidewaysScroll(page);
});

// Story 3.4: Oversikt's "Største kapitalgap" over the fixture.
const CAPITAL_LABEL = { working_capital: nb['oversikt.capital.workingCapital'], kfd: nb['fig.kfd'], lgd: nb['fig.lgd'], oml: nb['fig.oml'] };

test('the capital card shows the engine’s largest amount', async ({ page }) => {
  // Fixture (e2e/synthetic.ts, in its own words): the subject is worse than beste fjerdedel on
  // receivable days (9), payable days (10) and operating asset turnover (11), so each has a
  // capital amount, and 9 and 10 make a working-capital total.
  const { kfd, lgd, oml } = expected;
  if (kfd.gap.kind !== 'amount' || lgd.gap.kind !== 'amount' || oml.gap.kind !== 'amount') {
    throw new Error('the fixture has an amount on 9, 10 and 11');
  }
  // The fixture's state, written out here rather than taken from the engine's choice: (11) is
  // larger than the working-capital total (9 + 10), and its amount shows as 864 967 742 kr.
  const total = kfd.gap.ore.plus(lgd.gap.ore);
  expect(oml.gap.ore.gt(total)).toBe(true);
  expect(formatKronerExact(oml.gap.ore.toString())).toBe('864 967 742 kr'.replaceAll(' ', String.fromCharCode(0xa0)));
  expect(largestCapitalGap(kfd.gap, lgd.gap, oml.gap)).toMatchObject({ kind: 'amount', figure: 'oml' });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${base}/oversikt`);
  const capital = rendered(page).getByTestId('card-capital');
  await expect(capital.locator('[data-card="name"]')).toHaveText(CAPITAL_LABEL.oml);
  await expect(capital.locator('[data-card="value"]')).toHaveText(
    nb['oversikt.capital.amount'].replace('{belop}', '864 967 742 kr'.replaceAll(' ', String.fromCharCode(0xa0))),
  );
  // Story 3.5: the top note, with "· Endre i Verdi", then the separation line.
  const note = capital.getByTestId('top-note');
  await expect(note).toHaveText(`${nb['keyFigures.topNote']} · ${nb['keyFigures.editInVerdi']}`);
  await expect(note.getByRole('link', { name: nb['keyFigures.editInVerdi'] })).toHaveAttribute('href', `${base}/verdi`);
  await expect(capital.locator('[data-card="line"]')).toHaveText([nb['oversikt.capital.notPerYear']]);
  // One amount: never a second figure's, never a sum with 11.
  await expect(capital).toContainText(/\d\skr/);
  await expect.poll(async () => (await capital.innerText()).match(/\d\skr/g)).toHaveLength(1);
});

test('no document øre reaches Oversikt', async ({ request }) => {
  // Fixture: the synthetic subject and its ten peers; the exact øre of (9), (10), (11) and the
  // working-capital total added to the scan, each as its whole part and as its digits without the point.
  const { kfd, lgd, oml } = expected;
  if (kfd.gap.kind !== 'amount' || lgd.gap.kind !== 'amount' || oml.gap.kind !== 'amount') {
    throw new Error('the fixture has an amount on 9, 10 and 11');
  }
  const capital = [kfd.gap.ore, lgd.gap.ore, oml.gap.ore, kfd.gap.ore.plus(lgd.gap.ore)].flatMap((ore) => [
    ore.floor().toString(),
    ore.toString().replace('.', ''),
  ]);
  // The fixture's state: (11)'s amount is larger than working capital's, so the capital card shows (11).
  expect(largestCapitalGap(kfd.gap, lgd.gap, oml.gap)).toMatchObject({ kind: 'amount', figure: 'oml' });
  await expectNoDocumentFields(request, `${base}/oversikt`, {
    ore: [...documentOre(), ...capital],
    marker: nb['oversikt.capital.kicker'],
    // Story 3.7: the hero's drill-down and the capital card's, of (11).
    fields: [...PROFIT_FIELDS, ...OML_FIELDS],
    ...LINES,
  });
});

// Story 3.5: Verdi on the synthetic subject, whose 9, 10 and 11 each have an amount.
// The profit oracle is the engine's benchmark over the group the funnel gives the
// subject here: the ten synthetic peers and the seed's companies in its band, rebuilt
// from the seed's files and the fixture (the server reads the same rows), and the
// group's size is asserted against the page's first.
const SYNTHETIC_FILING = {
  regnskapstype: 'SELSKAP',
  periodeFra: '2025-01-01',
  periodeTil: '2025-12-31',
  valuta: 'NOK',
  regnskapsregler: 'regnskapslovenAlminneligRegler',
  smaaForetak: false,
  avviklingsregnskap: false,
} as const;

function syntheticCandidate(company: SyntheticDocumentCompany): SeedCandidate {
  return {
    orgnr: company.orgnr,
    navn: company.navn,
    organisasjonsform: 'AS',
    naeringskode1: '62.100',
    brregId: BigInt(company.brregId),
    filingYear,
    sumDriftsinntekter: BigInt(company.keyFigures.sum_driftsinntekter_ore),
    fingerprint: null,
    classification: null,
    ...SYNTHETIC_FILING,
  };
}

const syntheticGroup = (() => {
  const seedCandidates: SeedCandidate[] = allFilings
    .filter((f) => f.filing_year === String(filingYear) && companyByOrgnr.get(f.orgnr ?? '')?.naeringskode1 === '62.100')
    .map((f) => {
      const c = companyByOrgnr.get(f.orgnr ?? '');
      return {
        orgnr: f.orgnr ?? '',
        navn: c?.navn ?? '',
        organisasjonsform: orNull(c?.organisasjonsform),
        naeringskode1: orNull(c?.naeringskode1),
        brregId: BigInt(f.brreg_id ?? '0'),
        filingYear,
        sumDriftsinntekter: ore(keyFigures.get(f.brreg_id ?? '')?.sum_driftsinntekter_ore),
        fingerprint: null,
        classification: null,
        ...comparability(f),
      };
    });
  const funnel: FunnelSubject = {
    orgnr: subject.orgnr,
    naeringskode1: '62.100',
    filingYear,
    sumDriftsinntekter: BigInt(subject.keyFigures.sum_driftsinntekter_ore),
    fingerprint: null,
    classification: null,
    ...SYNTHETIC_FILING,
  };
  return assemblePeerGroup(funnel, [...seedCandidates, ...peers.map(syntheticCandidate)], 0, V1_FUNNEL).group;
})();

const syntheticByOrgnr = new Map(peers.map((peer) => [peer.orgnr, peer]));
const apiExpected = benchmarkApiFigures(
  apiInputsFromRow(subject.keyFigures),
  syntheticGroup.map((member) => {
    const synthetic = syntheticByOrgnr.get(member.orgnr);
    return apiInputsFromRow(synthetic !== undefined ? synthetic.keyFigures : keyFigureRow(String(member.brregId)));
  }),
  'NOK',
);

function verdiOracle() {
  const c = apiExpected.driftsmargin.comparison;
  const gap = apiExpected.driftsmargin.gap;
  if (c.kind !== 'compared' || gap.kind !== 'amount') throw new Error('the fixture has a driftsmargin amount');
  const { kfd, lgd, oml } = expected;
  if (kfd.gap.kind !== 'amount' || lgd.gap.kind !== 'amount' || oml.gap.kind !== 'amount') {
    throw new Error('the fixture has an amount on 9, 10 and 11');
  }
  const total = workingCapitalReleased(kfd.gap, lgd.gap);
  if (total.kind !== 'amount') throw new Error('the fixture has a working-capital total');
  return { step: medianStep(c), profitFull: gap.ore, kfd: kfd.gap.ore, lgd: lgd.gap.ore, total: total.ore, oml: oml.gap.ore };
}

const kroner = (ore: Decimal) => formatKronerExact(ore.toString());
const capitalText = (ore: Decimal, factor: Decimal) => `${kroner(ore.mul(factor))} av ${kroner(ore)}`;

test('Verdi: the three cards against the engine, the median step disabled with its reason', async ({ page }) => {
  const o = verdiOracle();
  // The fixture's state: the subject's driftsmargin (22 %) is above the group's median, so there is no
  // median step, while every card has an amount.
  expect(o.step).toEqual({ kind: 'none', reason: 'above_median' });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${base}/verdi`);
  await expect(rendered(page).getByTestId('verdi')).toBeVisible();
  // And the page's group is the oracle's, the ten synthetic peers among it.
  await expectGroupSize(page);
  expect(syntheticGroup.filter((member) => syntheticByOrgnr.has(member.orgnr))).toHaveLength(peers.length);
  const card = (id: string) => rendered(page).getByTestId(id);
  const check = async (factor: Decimal, share: string) => {
    await expect(card('verdi-profit').locator('[data-card="amount"]')).toHaveText(`${kroner(o.profitFull.mul(factor))} av ${kroner(o.profitFull)} per år`);
    const parts = card('verdi-working-capital').locator('[data-card="parts"] li');
    await expect(parts).toHaveCount(2);
    await expect(parts.first()).toContainText(`${nb['fig.kfd']}: ${capitalText(o.kfd, factor)}`);
    await expect(parts.nth(1)).toContainText(`${nb['fig.lgd']}: ${capitalText(o.lgd, factor)}`);
    await expect(card('verdi-working-capital').locator('[data-card="amount"]')).toHaveText(capitalText(o.total, factor));
    await expect(card('verdi-oml').locator('[data-card="amount"]')).toHaveText(capitalText(o.oml, factor));
    for (const id of ['verdi-working-capital', 'verdi-oml']) {
      await expect(card(id).locator('[data-card="share"]')).toHaveText(nb['verdi.capital.share'].replace('{andel}', formatWholePercent(share)));
    }
    // No displayed total adds two cards: the page shows no sum of any two or three of them.
    for (const sum of [o.profitFull.plus(o.total), o.profitFull.plus(o.oml), o.total.plus(o.oml), o.profitFull.plus(o.total).plus(o.oml)]) {
      await expect(rendered(page).getByTestId('verdi-cards')).not.toContainText(kroner(sum.mul(factor)), { useInnerText: true });
    }
  };
  await check(new Decimal('0.5'), '50');
  // The median step: last, aria-disabled, focusable, described by its reason; choosing it changes nothing.
  const median = page.locator('[data-share-step="median"]');
  await expect(median).toHaveText(nb['verdi.step.medianNone']);
  await expect(median).toHaveAttribute('aria-disabled', 'true');
  const reason = nb['verdi.median.above'].replace('{selskap}', subject.navn);
  await expect(median).toHaveAccessibleDescription(reason);
  await page.locator('[data-share-step="100"]').click();
  // replaceState writes the URL before React renders the cards again (PR #78, CI): read them only once
  // the step is checked and the profit card is at 100 %.
  await expect(page.locator('[data-share-step="100"]')).toHaveAttribute('aria-checked', 'true');
  await expect(card('verdi-profit').locator('[data-card="share"]')).toHaveText(nb['verdi.profit.share'].replace('{andel}', formatWholePercent('100')));
  // The arrow keys reach the disabled step: focus on it, nothing chosen, the URL and the cards unchanged.
  // Read once they are the 100 % step's, retried until they are.
  let cardsBefore = '';
  await expect(async () => {
    cardsBefore = await rendered(page).getByTestId('verdi-cards').innerText();
    expect(cardsBefore).toContain(nb['verdi.profit.share'].replace('{andel}', formatWholePercent('100')));
  }).toPass();
  await page.keyboard.press('ArrowRight');
  await expect(median).toBeFocused();
  await expect(median).toHaveAttribute('aria-checked', 'false');
  await expect(page.locator('[data-share-step="100"]')).toHaveAttribute('aria-checked', 'true');
  await expect.poll(() => new URL(page.url()).search).toBe('?andel=100');
  await expect.poll(() => rendered(page).getByTestId('verdi-cards').innerText()).toBe(cardsBefore);
  // From the first step, ArrowLeft wraps to it too.
  await page.locator('[data-share-step="0"]').click();
  await page.keyboard.press('ArrowLeft');
  await expect(median).toBeFocused();
  await expect.poll(() => new URL(page.url()).search).toBe('?andel=0');
  // Clicking the step the control still shows as checked does nothing: wait for 0 to be rendered first.
  await expect(page.locator('[data-share-step="0"]')).toHaveAttribute('aria-checked', 'true');
  await page.locator('[data-share-step="100"]').click();
  await page.keyboard.press('ArrowRight');
  await expect(median).toBeFocused();
  // Space on it: Playwright counts aria-disabled as disabled and would not click it.
  await page.keyboard.press('Space');
  await expect.poll(() => new URL(page.url()).search).toBe('?andel=100');
  await check(new Decimal(1), '100');
  // Each card's median line is its own figure's: the profit card "allerede over".
  await expect(card('verdi-profit').locator('[data-card="median"]')).toHaveText(nb['verdi.cardMedian.above']);
  await page.locator('[data-share-step="75"]').click();
  await expect.poll(() => new URL(page.url()).search).toBe('?andel=75');
  await check(new Decimal('0.75'), '75');
});

// Review: the share line the browser writes into Verdi's (11) and working-capital drill-downs,
// each its own card's, at 50 % and after a share change.
test('Verdi: the capital drill-downs’ share lines are their own cards’, and follow the share', async ({ page }) => {
  const { kfd, lgd, oml } = expected;
  if (kfd.gap.kind !== 'amount' || lgd.gap.kind !== 'amount' || oml.gap.kind !== 'amount') {
    throw new Error('the fixture has an amount on 9, 10 and 11');
  }
  const NBSP = String.fromCharCode(0xa0);
  const plain = (text: string) => text.replaceAll(NBSP, ' ');
  const line = (full: Decimal, percent: number) => {
    const factor = new Decimal(percent).div(100);
    const amount = full.mul(factor);
    const sign = shareLineIsApproximate(full, factor, amount) ? '≈' : '=';
    return { sign, text: plain(`${formatKronerExact(full.toString())} × ${percent} % ${sign} ${formatKronerExact(amount.toString())}`) };
  };
  const total = kfd.gap.ore.plus(lgd.gap.ore);
  // Narrowed here: the retried blocks below are closures, where the narrowing above does not reach.
  const omlOre = oml.gap.ore;
  // The fixture's state: each line's sign by the displayed-operand rule, written out.
  expect([line(oml.gap.ore, 50).sign, line(total, 50).sign, line(oml.gap.ore, 75).sign, line(total, 75).sign]).toEqual(['=', '≈', '≈', '≈']);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${base}/verdi`);
  const chipsOf = (id: string) => rendered(page).locator(`[data-provenance-body="${id}"] [data-provenance-chip]`);
  for (const id of ['verdi-prov-oml', 'verdi-prov-working-capital']) {
    await rendered(page).locator(`[data-provenance-trigger="${id}"]`).click();
    await expect(rendered(page).locator(`[data-provenance-body="${id}"]`)).toBeVisible();
  }
  await expect(async () => {
    const omlLines = (await chipsOf('verdi-prov-oml').allInnerTexts()).map(plain);
    const workingCapital = (await chipsOf('verdi-prov-working-capital').allInnerTexts()).map(plain);
    expect(omlLines).toContain(line(omlOre, 50).text);
    expect(omlLines).not.toContain(line(total, 50).text);
    expect(workingCapital).toContain(line(total, 50).text);
    expect(workingCapital).not.toContain(line(omlOre, 50).text);
  }).toPass();
  await rendered(page).locator('[data-share-step="75"]').click();
  // Wait for the share to render before reading the drill-downs (PR #78).
  await expect(rendered(page).locator('[data-share-step="75"]')).toHaveAttribute('aria-checked', 'true');
  for (const id of ['verdi-prov-oml', 'verdi-prov-working-capital']) {
    await expect(rendered(page).locator(`[data-provenance-body="${id}"] [data-provenance-chip]`, { hasText: ' × 75' })).toHaveCount(1);
  }
  await expect(async () => {
    const omlLines = (await chipsOf('verdi-prov-oml').allInnerTexts()).map(plain);
    expect(omlLines).toContain(line(omlOre, 75).text);
    expect((await chipsOf('verdi-prov-working-capital').allInnerTexts()).map(plain)).toContain(line(total, 75).text);
    expect(omlLines).not.toContain(line(omlOre, 50).text);
  }).toPass();
});

test('Verdi carries exactly the wire set and no document øre', async ({ request }) => {
  const o = verdiOracle();
  // The fixture's state: no median step, so no s_med and no profit at the median cross.
  expect(o.step.kind).toBe('none');
  const wire = [o.profitFull, o.kfd, o.lgd, o.total, o.oml].map((value) => value.toString()).sort();
  await expectWireSet(request, `${base}/verdi`, subject.orgnr, wire);
  await expectNoDocumentFields(request, `${base}/verdi`, {
    ore: documentOre(),
    marker: 'VerdiPanel',
    // Story 3.7: the three cards' drill-downs (no multiple, so no EV).
    fields: [...PROFIT_FIELDS, ...KFD_FIELDS, ...LGD_FIELDS, ...OML_FIELDS],
    ...LINES,
  });
});

for (const width of [375, 320]) {
  test(`at ${width} px: every row on the phone, the capital amounts fit, no sideways scroll`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`${base}/nokkeltall`);
    const phone = page.locator('table[data-layout="phone"]');
    await expect(phone).toBeVisible();
    await expect(phone.locator('button[aria-controls^="kf-p-exp-"]')).toHaveCount(15);
    await noSidewaysScroll(page);
    for (const key of ['kfd', 'lgd', 'oml']) {
      const gap = phone.locator(`tr:has(button[aria-controls="kf-p-exp-${key}"]) td[data-cell="gap"]`);
      await expect(gap, key).toContainText(nb['keyFigures.oneOff']);
      // The amount and its subline stay inside the screen, each on one line.
      await expect(async () => {
        const boxes = await gap.locator('span').evaluateAll((spans) => spans.map((span) => span.getBoundingClientRect().toJSON() as DOMRect));
        expect(boxes.length, key).toBeGreaterThan(0);
        for (const box of boxes) {
          expect(box.x + box.width, key).toBeLessThanOrEqual(width);
          expect(box.height, key).toBeLessThan(30);
        }
      }).toPass();
      await phone.locator(`button[aria-controls="kf-p-exp-${key}"]`).click();
      await expect(page.locator(`[id="kf-p-exp-${key}"]`), key).toBeVisible();
      await noSidewaysScroll(page);
    }
  });
}

// Story 3.3: the margin waterfall fold-out under Driftsmargin.
const waterfallButton = (page: Page, layout: 'desktop' | 'phone') =>
  (layout === 'desktop' ? region(page) : page.locator('table[data-layout="phone"]')).getByRole('button', {
    name: nb['keyFigures.foldout.waterfall'],
  });
/** The fold-out's body, `kf-d-fold-waterfall` or `kf-p-fold-waterfall`, once its button names it. */
const waterfallBody = async (page: Page, layout: 'desktop' | 'phone') => {
  const id = `kf-${layout === 'desktop' ? 'd' : 'p'}-fold-waterfall`;
  await expect(waterfallButton(page, layout)).toHaveAttribute('aria-controls', id);
  return page.locator(`[id="${id}"]`);
};
/** Whole kroner as the formatter takes them: øre as a whole-number string. */
const kr = (kroner: bigint) => (kroner * 100n).toString();

test('Se forklaring av marginen opens the waterfall', async ({ page }) => {
  for (const [width, layout] of [
    [1280, 'desktop'],
    [375, 'phone'],
  ] as const) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`${base}/nokkeltall`);
    await expect(rendered(page)).toBeVisible();
    const button = waterfallButton(page, layout);
    // Open on load since Story 5.8: closed first, so the link has something to open.
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    await button.click();
    await expect(button).toHaveAttribute('aria-expanded', 'false');
    const before = page.url();
    const link =
      layout === 'desktop'
        ? cell(page, 'lonn', 'gap').getByRole('link', { name: nb['keyFigures.costShare.kroner'] })
        : page
            .locator('table[data-layout="phone"] tr:has(button[aria-controls="kf-p-exp-lonn"]) td[data-cell="gap"]')
            .getByRole('link', { name: nb['keyFigures.costShare.kroner'] });
    await link.click();
    // Opened, focus on its heading's button, and no route or URL state.
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    await expect(button).toBeFocused();
    await expect(await waterfallBody(page, layout)).toBeVisible();
    expect(page.url()).toBe(before);
  }
});

test('the waterfall against the engine', async ({ page }) => {
  if (expectedWaterfall.kind !== 'decomposition') throw new Error(`the fixture has no waterfall: ${expectedWaterfall.kind}`);
  expect(expectedWaterfall.n).toBe(peers.length);
  const { display, steps } = expectedWaterfall;
  // Start + the four displayed bars = the end, in whole kroner.
  expect(display.startKroner + steps.reduce((total, step) => total + step.kroner, 0n)).toBe(display.endKroner);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${base}/nokkeltall`);
  await expect(waterfallButton(page, 'desktop')).toHaveAttribute('aria-expanded', 'true');
  const body = await waterfallBody(page, 'desktop');
  await expect(body.getByTestId('waterfall-tag')).toHaveText(
    `Mot peer-gruppen samlet: ${formatPercent(expectedWaterfall.aggregateMargin.toString())}, ikke beste fjerdedel`,
  );
  await expect(body.getByTestId('waterfall-sentence')).toHaveText(nb['waterfall.neverAdded']);
  await expect(body.locator('[data-wf-value="start"]')).toHaveText(formatKroner(kr(display.startKroner)));
  await expect(body.locator('[data-wf-value="end"]')).toHaveText(formatKroner(kr(display.endKroner)));
  expect(steps).toHaveLength(4);
  for (const step of steps) {
    // The page names a bar by its cost share's key, never by an engine field name.
    const id = BAR_FIGURE[step.bar] ?? 'residual';
    await expect(body.locator(`[data-wf-value="${id}"]`), step.bar).toHaveText(formatSignedKroner(kr(step.kroner)));
  }
  await expect(body.locator('[data-wf-label="end"]')).toContainText(`margin ${formatPercent(expectedWaterfall.subjectMargin.toString())}`);
  // The chart: a non-focusable image whose name is the summary.
  const chart = body.getByRole('img');
  await expect(chart).toHaveAttribute('focusable', 'false');
  await expect(chart).toHaveAccessibleName(
    `Fra ${formatKroner(kr(display.startKroner))} (peer-gruppen samlet) til ${formatKroner(kr(display.endKroner))}, fire poster, sum ${formatSignedKroner(kr(display.totalKroner))}`,
  );
  // "Vis tallene" opens the table, "Skjul tallene" closes it.
  await body.getByRole('button', { name: nb['chart.showNumbers'] }).click();
  const numbers = body.getByRole('table', { name: nb['waterfall.table.caption'] });
  await expect(numbers).toBeVisible();
  await expect(numbers.getByRole('rowheader')).toHaveText([
    nb['waterfall.start'],
    nb['waterfall.bar.varekostnad'],
    nb['waterfall.bar.lonnskostnad'],
    nb['waterfall.bar.annenDriftskostnad'],
    nb['waterfall.bar.residual'],
    nb['waterfall.table.sum'],
    subject.navn,
    nb['waterfall.table.reference'],
  ]);
  await body.getByRole('button', { name: nb['chart.hideNumbers'] }).click();
  await expect(numbers).toBeHidden();
});

test('forced colours keep the bars apart', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${base}/nokkeltall`);
  await expect(waterfallButton(page, 'desktop')).toHaveAttribute('aria-expanded', 'true');
  const bars = (await waterfallBody(page, 'desktop')).locator('path.wf-bar');
  await expect(bars).toHaveCount(6);
  await expect(async () => {
    const styles = await bars.evaluateAll((paths) =>
      paths.map((path) => {
        const style = getComputedStyle(path);
        return {
          kind: path.getAttribute('data-kind') ?? '',
          stroke: style.stroke,
          look: `${style.fill}|${style.stroke}|${style.strokeDasharray}`,
        };
      }),
    );
    // Every bar has an outline in the system's colours (globals.css, `.wf-bar`): not the author's fill alone.
    for (const { kind, stroke } of styles) expect(stroke, kind).not.toBe('none');
    // Each kind drawn one way, and no two kinds alike.
    const byKind = new Map<string, Set<string>>();
    for (const { kind, look } of styles) byKind.set(kind, (byKind.get(kind) ?? new Set<string>()).add(look));
    for (const [kind, looks] of byKind) expect(looks.size, kind).toBe(1);
    const looks = [...byKind.values()].map((set) => [...set][0]);
    expect(new Set(looks).size).toBe(byKind.size);
    expect(byKind.size).toBeGreaterThanOrEqual(4);
  }).toPass();
});

test('excluding one peer leaves no waterfall', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const peer = peers[0];
  if (peer === undefined) throw new Error('the fixture has no peers');
  // The group's other members: the seed's companies in the band, outside the demo data.
  await page.goto(`${base}/peers`);
  await expect(rendered(page)).toBeVisible();
  const synthetic = new Set(syntheticDocumentCompanies().map((company) => company.orgnr));
  // The page's group is the oracle's (each member's action, in both layouts).
  await expect
    .poll(async () =>
      [...new Set(await page.locator('[data-peer-action]').evaluateAll((actions) => actions.map((action) => action.getAttribute('data-peer-action') ?? '')))].sort(),
    )
    .toEqual(syntheticGroup.map((member) => member.orgnr).sort());
  const outside = syntheticGroup.map((member) => member.orgnr).filter((orgnr) => !synthetic.has(orgnr));
  // The fixture's band holds seed companies outside the demo data, and all of
  // them plus the one peer fit under the exclusion cap, so neither step below
  // is a case the URL would refuse.
  expect(outside.length).toBeGreaterThan(0);
  expect(outside.length + 1).toBeLessThanOrEqual(MAX_EKSKL);
  // One synthetic peer excluded: P is 9. With peers outside the demo data making up the 10, N1 (decision 3).
  await page.goto(`${base}/nokkeltall?ekskl=${peer.orgnr}`);
  await expect(waterfallButton(page, 'desktop')).toHaveAttribute('aria-expanded', 'true');
  const body = await waterfallBody(page, 'desktop');
  const tooFew = 'Ingen forklaring av marginen: bare 9 sammenlignbare har et avstemt årsregnskap for 2025 med alle kostnadslinjene (av 10 som trengs).';
  await expect(body.getByTestId('waterfall-absent')).toHaveText(nb['waterfall.notLoaded']);
  await expect(body.getByRole('img')).toHaveCount(0);
  // Story 3.8: no waterfall, no drill-down of one.
  await expect(page.locator('[data-provenance-trigger^="kf-d-wf-prov-"], [data-provenance-trigger^="kf-p-wf-prov-"]')).toHaveCount(0);
  // Those excluded too: 9 with all their lines, none outside the demo data, the too-few words with n.
  const ekskl = [peer.orgnr, ...outside].sort().join(',');
  await page.goto(`${base}/nokkeltall?ekskl=${ekskl}`);
  await expect(waterfallButton(page, 'desktop')).toHaveAttribute('aria-expanded', 'true');
  await expect((await waterfallBody(page, 'desktop')).getByTestId('waterfall-absent')).toHaveText(tooFew);
  await expect(page.locator('[data-provenance-trigger^="kf-d-wf-prov-"], [data-provenance-trigger^="kf-p-wf-prov-"]')).toHaveCount(0);
});

for (const width of [375, 320]) {
  test(`phone: the waterfall as rows (${width} px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`${base}/nokkeltall`);
    await expect(waterfallButton(page, 'phone')).toHaveAttribute('aria-expanded', 'true');
    const body = await waterfallBody(page, 'phone');
    const rows = body.locator('[data-wf-row]');
    await expect(rows).toHaveCount(6);
    // The tag, then the sentence, then the rows.
    await expect(async () => {
      const tag = await body.getByTestId('waterfall-tag').boundingBox();
      const sentence = await body.getByTestId('waterfall-sentence').boundingBox();
      const first = await rows.first().boundingBox();
      if (tag === null || sentence === null || first === null) throw new Error('the waterfall is not rendered');
      expect(sentence.y).toBeGreaterThan(tag.y);
      expect(first.y).toBeGreaterThan(sentence.y);
      // A 10 px bar per row, each on a track of the same width: one kroner scale.
      const tracks = await rows
        .locator('.wf-bar')
        .evaluateAll((bars) =>
          bars.map((bar) => ({ height: bar.getBoundingClientRect().height, track: bar.parentElement?.getBoundingClientRect().width ?? 0 })),
        );
      expect(tracks).toHaveLength(6);
      for (const { height, track } of tracks) {
        expect(height).toBe(10);
        expect(track).toBe(tracks[0]?.track);
      }
    }).toPass();
    await noSidewaysScroll(page);
    await body.getByRole('button', { name: nb['chart.showNumbers'] }).click();
    await expect(body.getByRole('table', { name: nb['waterfall.table.caption'] })).toBeVisible();
    await noSidewaysScroll(page);
  });
}

// Story 3.8: every column of "Vis tallene" can be recomputed by hand from its drill-down.
// The oracle is SYNTHETIC_WATERFALL (e2e/synthetic.ts), written out from the Design Notes.
const W = SYNTHETIC_WATERFALL;
const NBSP_CHAR = String.fromCharCode(0xa0);
const plainText = (text: string) => text.replaceAll(NBSP_CHAR, ' ');
const COLUMNS = ['start', 'vare', 'lonn', 'andre', 'residual', 'sum', 'end'] as const;
const wfTrigger = (scope: Locator, layout: 'd' | 'p', key: string) => scope.locator(`[data-provenance-trigger="kf-${layout}-wf-prov-${key}"]`);
const wfDrill = (scope: Locator, layout: 'd' | 'p', key: string) => scope.locator(`[data-provenance-body="kf-${layout}-wf-prov-${key}"]`);

/** Opens the waterfall fold-out and its "Vis tallene" in one layout, and waits for the table. */
async function openNumbers(page: Page, layout: 'desktop' | 'phone'): Promise<Locator> {
  await expect(waterfallButton(page, layout)).toHaveAttribute('aria-expanded', 'true');
  const body = await waterfallBody(page, layout);
  await expect(body).toBeVisible();
  await body.getByRole('button', { name: nb['chart.showNumbers'] }).click();
  await expect(body.getByRole('table', { name: nb['waterfall.table.caption'] })).toBeVisible();
  return body;
}

/** Opens one column's drill-down and waits for it. */
async function openColumn(body: Locator, layout: 'd' | 'p', key: string): Promise<Locator> {
  await wfTrigger(body, layout, key).click();
  const drill = wfDrill(body, layout, key);
  await expect(drill).toBeVisible();
  return drill;
}

test('each bar recomputes from its drill-down', async ({ page }) => {
  // The oracle recomputes by hand: Aₓ × R − the own line = the bar; the shown bars sum to the
  // sum; end − sum = start. Written out, not taken from the engine.
  expect(W.pooledKr.vare - W.ownKr.vare).toBe(W.barsKr.vare);
  expect(W.pooledKr.lonn - W.ownKr.lonn).toBe(W.barsKr.lonn);
  expect(W.pooledKr.andre - W.ownKr.andre).toBe(W.barsKr.andre);
  expect(W.pooledKr.residual - W.ownKr.residual).toBe(W.barsKr.residual);
  expect(W.barsKr.vare + W.barsKr.lonn + W.barsKr.andre + W.barsKr.residual).toBe(W.sumKr);
  expect(W.endKr - W.sumKr).toBe(W.startKr);
  // And the engine over the fixture agrees with the oracle (the fixture's state, asserted first).
  if (expectedWaterfall.kind !== 'decomposition') throw new Error('the fixture has a waterfall');
  expect(expectedWaterfall.n).toBe(W.n);
  expect(expectedWaterfall.display.totalKroner).toBe(W.sumKr);
  expect(expectedWaterfall.display.startKroner).toBe(W.startKr);
  expect(expectedWaterfall.display.barKroner).toEqual([W.barsKr.vare, W.barsKr.lonn, W.barsKr.andre, W.barsKr.residual]);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${base}/nokkeltall`);
  await expect(rendered(page)).toBeVisible();
  await expectGroupSize(page);
  const outside = syntheticGroup.length - peers.length;
  expect(outside).toBeGreaterThan(0);
  const body = await openNumbers(page, 'desktop');
  for (const key of COLUMNS) {
    const drill = await openColumn(body, 'd', key);
    await expect(async () => {
      const chips = (await drill.locator('[data-provenance-chip]').allInnerTexts()).map(plainText);
      for (const expectedLine of W.lines[key]) expect(chips, key).toContain(expectedLine);
      // No exact share and no sum over P in what it shows.
      expect(plainText(await drill.innerText()), key).not.toMatch(/\d,\d{3,} %/);
    }).toPass();
  }
  // The sentences about P: how samlet is pooled, who is outside, and samlet's one read date.
  const vare = wfDrill(body, 'd', 'vare');
  await expect(vare).toContainText(nb['waterfall.prov.pooled'].replace('{n}', '10').replace('{aar}', '2025'));
  await expect(vare).toContainText(
    `10 av ${formatCount(peers.length + outside)} sammenlignbare er med. Ikke med: ${formatCount(outside)} ikke i demodataene.`,
  );
  const date = vare.locator('[data-provenance-pooled] p', { hasText: 'Peer-gruppen samlet: Regnskapsår 2025' });
  await expect(date).toHaveText(/^Peer-gruppen samlet: Regnskapsår 2025 · årsregnskapene hentet \d{1,2}\. \S+ \d{4}$/);
  await expect(date).not.toContainText('–');
  // Data quality: start, end and sum checked against the register; a bar never.
  const checked = (felt: string) => nb['provenance.quality.checked'].replace('{felt}', felt);
  const notCompared = (felt: string) => nb['provenance.quality.notCompared'].replace('{felt}', felt);
  await expect(wfDrill(body, 'd', 'start').locator('[data-provenance-quality]')).toHaveText(checked('sumDriftsinntekter, driftsresultat'));
  for (const key of ['sum', 'end']) {
    await expect(wfDrill(body, 'd', key).locator('[data-provenance-quality]'), key).toHaveText(checked('sumDriftsinntekter, driftsresultat'));
  }
  for (const [key, felt] of [
    ['vare', 'varekostnad'],
    ['lonn', 'lonnskostnad'],
    ['andre', 'annenDriftskostnad'],
    ['residual', 'varekostnad, lonnskostnad, annenDriftskostnad'],
  ] as const) {
    await expect(wfDrill(body, 'd', key).locator('[data-provenance-quality]'), key).toHaveText(notCompared(felt));
  }
  await expect(body.locator('[data-provenance-quality]', { hasText: nb['provenance.quality.reconciled'] })).toHaveCount(0);
  // The subject's own lines with their register names, under "Fra årsregnskapet".
  const residual = wfDrill(body, 'd', 'residual');
  await expect(residual).toContainText(nb['provenance.fromDocument']);
  for (const name of ['sumDriftsinntekter', 'driftsresultat', 'varekostnad', 'lonnskostnad', 'annenDriftskostnad']) {
    await expect(residual.locator('code[data-provenance-field]', { hasText: new RegExp(`^${name}$`) }).first(), name).toBeVisible();
  }
});

test('the sum row', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${base}/nokkeltall`);
  const body = await openNumbers(page, 'desktop');
  const row = body.locator('tr[data-wf-table-row="sum"]');
  await expect(row.getByRole('rowheader')).toHaveText(nb['waterfall.table.sum']);
  await expect(row.locator('td').last()).toHaveText(`${formatSignedKroner(kr(W.sumKr))}${nb['provenance.trigger']}`);
  const drill = await openColumn(body, 'd', 'sum');
  // Against samlet, not beste fjerdedel: not the Driftsmargin row's gap.
  await expect(drill).toContainText(nb['waterfall.prov.sumNotGap']);
  await expect
    .poll(async () => (await drill.locator('[data-provenance-chip]').allInnerTexts()).map(plainText))
    .toContain('15 241 935 kr + (−14 516 129 kr) + (−30 000 000 kr) + 15 000 000 kr = −14 274 194 kr');
  // The Driftsmargin row's own gap is another amount.
  await expect(cell(page, 'driftsmargin', 'gap')).not.toContainText(formatSignedKroner(kr(W.sumKr)));
});

/** Chromium's layout unit: boxes are placed in 1/64 px. */
const LAYOUT_UNIT_PX = 1 / 64;

test('waterfall drill-downs: focus, several open, phone', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${base}/nokkeltall`);
  const body = await openNumbers(page, 'desktop');
  const button = wfTrigger(body, 'd', 'vare');
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  await expect(button).toHaveAttribute('aria-controls', 'kf-d-wf-prov-vare-body');
  const vare = await openColumn(body, 'd', 'vare');
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  await expect(vare.getByRole('heading', { name: nb['provenance.trigger'] })).toBeFocused();
  // Esc with focus inside closes it and returns focus to the trigger.
  await page.keyboard.press('Escape');
  await expect(vare).toBeHidden();
  await expect(button).toBeFocused();
  // Several open at once.
  await openColumn(body, 'd', 'vare');
  const sum = await openColumn(body, 'd', 'sum');
  await expect(vare).toBeVisible();
  await expect(sum).toBeVisible();
  // Lukk closes one and returns focus to its trigger; the other stays open.
  await vare.getByRole('button', { name: nb['provenance.close'] }).click();
  await expect(vare).toBeHidden();
  await expect(button).toBeFocused();
  await expect(sum).toBeVisible();
  // The chart has no trigger.
  await expect(body.getByRole('img').locator('[data-provenance-trigger]')).toHaveCount(0);
  for (const width of [375, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`${base}/nokkeltall`);
    const phone = await openNumbers(page, 'phone');
    // The phone rows have no trigger; the table's rows do.
    await expect(phone.locator('[data-testid="waterfall-rows"] [data-provenance-trigger]')).toHaveCount(0);
    for (const key of ['residual', 'start']) {
      const drill = await openColumn(phone, 'p', key);
      await expect(drill.getByRole('heading', { name: nb['provenance.trigger'] }), `${width} ${key}`).toBeFocused();
      // The table scrolls in its region; the steps stay inside the region's visible box at either
      // end of the scroll, so they read without scrolling (review on PR #84).
      const steps = drill.locator('[data-wf-prov-steps]');
      const region = drill.locator('xpath=ancestor::div[contains(concat(" ", normalize-space(@class), " "), " scroll-region ")][1]');
      // The state the check is about: the table is wider than its region at this width; read once it is.
      let size = { scrollWidth: 0, clientWidth: 0 };
      await expect(async () => {
        size = await region.evaluate((el) => ({ scrollWidth: el.scrollWidth, clientWidth: el.clientWidth }));
        expect(size.scrollWidth, `${width} ${key}`).toBeGreaterThan(size.clientWidth);
      }).toPass();
      for (const [edge, target] of [
        ['left', 0],
        ['right', size.scrollWidth - size.clientWidth],
      ] as const) {
        const label = `${width} ${key} scrolled ${edge}`;
        await region.evaluate((el, left) => {
          el.scrollLeft = left;
        }, target);
        await expect.poll(() => region.evaluate((el) => Math.round(el.scrollLeft)), { message: label }).toBe(target);
        await expect(async () => {
          const r = await region.boundingBox();
          const box = await steps.boundingBox();
          if (r === null || box === null) throw new Error(`${label}: no region or no steps`);
          // Scrolled fully right the steps sit exactly on the region's left edge, which Chromium
          // places in layout units of 1/64 px: one unit is the only tolerance.
          expect(box.x, label).toBeGreaterThanOrEqual(r.x - LAYOUT_UNIT_PX);
          expect(box.x + box.width, label).toBeLessThanOrEqual(r.x + r.width + LAYOUT_UNIT_PX);
        }).toPass();
      }
    }
    await noSidewaysScroll(page);
  }
});

test.describe('the explanation card (Story 4.4)', () => {
  const GLYPH = '✦';
  const card = (page: Page) => rendered(page).getByTestId('card-explanation');
  const text = (page: Page) => card(page).getByTestId('explanation-text');
  const more = (page: Page) => card(page).getByTestId('explanation-more');
  const links = (page: Page) => text(page).getByRole('link');
  const oversikt = `${base}/oversikt`;
  /** The first synthetic peer, which an adjusted URL excludes. */
  const firstPeer = (): string => {
    const orgnr = peers[0]?.orgnr;
    if (orgnr === undefined) throw new Error('SYNTHETIC_DOCUMENTS has no peers');
    return orgnr;
  };

  /** The subject's default analysis, computed in beforeAll. */
  function analysis(): SyntheticAnalysis['analysis'] {
    if (explained === null) throw new Error('beforeAll computed no analysis');
    return explained.analysis;
  }
  const slotText = (id: string): string => {
    const slot = analysis().slots.find((candidate) => candidate.id === id);
    if (slot === undefined) throw new Error(`the analysis has no slot ${id}`);
    return slot.text;
  };

  /**
   * Decision 5's table for this text, written by hand in the text's order: each number's slot, the URL its
   * link opens and the element it focuses there. The working-capital total (rank 2) and every word slot are
   * not links.
   */
  const row = (figure: string) => (page: Page) => rendered(page).locator(`[data-fragment="kf-${figure}"]:visible`);
  const LINKS: readonly (readonly [string, RegExp, (page: Page) => Locator])[] = [
    ['driftsmargin.egen', /\/nokkeltall#kf-driftsmargin$/, row('driftsmargin')],
    ['driftsmargin.median', /\/nokkeltall#kf-driftsmargin$/, row('driftsmargin')],
    ['driftsmargin.plassering', /\/nokkeltall#kf-driftsmargin$/, row('driftsmargin')],
    ['antall', /\/peers$/, (page) => page.locator(`#${PANEL_HEADING_ID}`)],
    ['driftsmargin.beste', /\/nokkeltall#kf-driftsmargin$/, row('driftsmargin')],
    ['driftsmargin.gap', /\/oversikt#hero-prov-trigger$/, (page) => page.locator('#hero-prov-trigger')],
    ['oml.egen', /\/nokkeltall#kf-oml$/, row('oml')],
    ['oml.gap', /\/oversikt#card-capital-prov-trigger$/, (page) => page.locator('#card-capital-prov-trigger')],
    ['kfd.gap', /\/nokkeltall#kf-kfd$/, row('kfd')],
  ];

  test('the explanation card shows the stored text', async ({ page }) => {
    await page.setViewportSize({ width: 1200, height: 900 });
    await page.goto(oversikt);
    await expect(card(page)).toHaveAttribute('data-state', 'shown');
    await expect(card(page).getByRole('heading', { level: 3 })).toHaveText(`${GLYPH}${nb['explanation.card.kicker']}`);
    // The text the template and the engine's slots give; clamped to two lines.
    await expect(text(page)).toHaveText(fillTemplate(SYNTHETIC_EXPLANATION.template, analysis().slots));
    await expect(text(page)).toHaveCSS('-webkit-line-clamp', '2');
    await expect(more(page)).toHaveText(nb['explanation.card.more']);
    await expect(more(page)).toHaveAttribute('aria-expanded', 'false');
    await expect(card(page).locator('[data-card="source"]')).toHaveText(`${GLYPH}${nb['explanation.card.aiKey']} ${nb['explanation.card.source']}`);
  });

  test('✦ is hidden and KI-generert is read once', async ({ page }) => {
    await page.goto(oversikt);
    const marks = card(page).getByTestId('ai-mark');
    await expect(marks).toHaveCount(2);
    await expect(marks.nth(0)).toHaveAttribute('aria-hidden', 'true');
    await expect(marks.nth(1)).toHaveAttribute('aria-hidden', 'true');
    // No ✦ on a number or inside a link.
    await expect(links(page)).toHaveCount(LINKS.length);
    await expect(text(page).getByTestId('ai-mark')).toHaveCount(0);
    await expect(links(page).filter({ hasText: GLYPH })).toHaveCount(0);
    // What a screen reader is given: the accessibility tree, which leaves out aria-hidden.
    await expect.poll(async () => (await card(page).ariaSnapshot()).split(nb['explanation.card.aiKey']).length - 1).toBe(1);
    await expect.poll(async () => (await card(page).ariaSnapshot()).includes(GLYPH)).toBe(false);
  });

  test('Les mer expands in place', async ({ page }) => {
    await page.goto(oversikt);
    await expect(more(page)).toHaveAttribute('aria-controls', /.+/);
    await expect.poll(async () => {
      const box = await more(page).boundingBox();
      return box !== null && box.width >= 24 && box.height >= 24;
    }).toBe(true);
    await more(page).click();
    await expect(more(page)).toHaveAttribute('aria-expanded', 'true');
    await expect(text(page)).toHaveCSS('-webkit-line-clamp', 'none');
    await expect(more(page)).toBeFocused();
    await expect(more(page)).toHaveText(nb['explanation.card.less']);
    // A second click collapses it back.
    await more(page).click();
    await expect(more(page)).toHaveAttribute('aria-expanded', 'false');
    await expect(text(page)).toHaveCSS('-webkit-line-clamp', '2');
    await expect(more(page)).toHaveText(nb['explanation.card.more']);
  });

  test('focus in the text expands it', async ({ page }) => {
    await page.goto(oversikt);
    await expect(more(page)).toHaveAttribute('aria-expanded', 'false');
    await links(page).last().focus();
    await expect(more(page)).toHaveAttribute('aria-expanded', 'true');
    await expect(text(page)).toHaveCSS('-webkit-line-clamp', 'none');
    await expect(links(page).last()).toBeInViewport();
  });

  for (const width of [1200, 320]) {
    test(`tabbing through the clamped card never focuses a hidden link (${width} px)`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(oversikt);
      await expect(more(page)).toHaveAttribute('aria-expanded', 'false');
      await card(page).getByRole('heading', { level: 3 }).focus();
      await expect(links(page)).toHaveCount(LINKS.length);
      for (let i = 0; i < LINKS.length; i += 1) {
        await page.keyboard.press('Tab');
        const link = links(page).nth(i);
        await expect(link).toBeFocused();
        // Expanded before the link is painted: never focused while the clamp hides it.
        await expect(more(page)).toHaveAttribute('aria-expanded', 'true');
        await expect(text(page)).toHaveCSS('-webkit-line-clamp', 'none');
        await expect(link).toBeInViewport();
      }
      await page.keyboard.press('Tab');
      await expect(more(page)).toBeFocused();
      await expect(more(page)).toBeInViewport();
      await noSidewaysScroll(page);
    });

    test(`each figure link reaches its target (${width} px)`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(oversikt);
      await expect(links(page)).toHaveCount(LINKS.length);
      // The working-capital total (rank 2) is no link: no row shows it at full convergence.
      await expect(text(page)).toContainText(slotText('arbeidskapital.gap'));
      await expect(links(page).filter({ hasText: slotText('arbeidskapital.gap') })).toHaveCount(0);
      for (const [index, [id, url, target]] of LINKS.entries()) {
        await page.goto(oversikt);
        const link = links(page).nth(index);
        await expect(link, id).toHaveText(slotText(id));
        await link.focus();
        await page.keyboard.press('Enter');
        await expect(page, id).toHaveURL(url);
        await expect(target(page), id).toBeFocused();
        await expect(target(page), id).toBeInViewport();
        await expect(target(page), id).toHaveCSS('outline-style', 'solid');
        // Focus only: no drill-down is opened.
        await expect(page.locator('[data-provenance-trigger][aria-expanded="true"]'), id).toHaveCount(0);
      }
    });
  }

  test('a click on a same-tab figure link focuses its trigger and opens nothing', async ({ page }) => {
    const sameTab = LINKS.filter(([id]) => id === 'driftsmargin.gap' || id === 'oml.gap');
    expect(sameTab).toHaveLength(2);
    for (const [id, url, target] of sameTab) {
      await page.goto(oversikt);
      const index = LINKS.findIndex(([candidate]) => candidate === id);
      // A pointer reaches a link below the clamp after "Les mer", as a reader would.
      await more(page).click();
      await expect(more(page)).toHaveAttribute('aria-expanded', 'true');
      await links(page).nth(index).click();
      await expect(page, id).toHaveURL(url);
      await expect(target(page), id).toBeFocused();
      await expect(target(page), id).toBeInViewport();
      await expect(page.locator('[data-provenance-trigger][aria-expanded="true"]'), id).toHaveCount(0);
    }
  });

  test('an adjusted group hides the text', async ({ page }) => {
    const peer = firstPeer();
    await page.goto(`${oversikt}?ekskl=${peer}`);
    await expect(card(page)).toHaveAttribute('data-state', 'adjusted');
    await expect(card(page).locator('[data-card="empty"]')).toHaveText(
      nb['explanation.card.adjusted'].replace('{tilbakestill}', nb['explanation.card.reset']),
    );
    await expect(card(page).getByRole('link', { name: nb['explanation.card.reset'] })).toBeVisible();
    await expect(card(page).getByTestId('explanation-text')).toHaveCount(0);
    await expect(card(page).getByTestId('ai-mark')).toHaveCount(0);
  });

  test('Tilbakestill keeps share and multiple and focuses the heading', async ({ page }) => {
    const peer = firstPeer();
    await page.goto(`${oversikt}?ekskl=${peer}&band=1&andel=75&multippel=6.5`);
    const reset = card(page).getByRole('link', { name: nb['explanation.card.reset'] });
    await reset.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(new RegExp(`${oversikt}\\?andel=75&multippel=6\\.5$`));
    await expect(card(page)).toHaveAttribute('data-state', 'shown');
    await expect(page.locator(`#${EXPLANATION_HEADING_ID}`)).toBeFocused();
    const count = analysis().slots.find((slot) => slot.id === 'antall')?.value ?? null;
    if (count === null) throw new Error('the analysis has no count');
    await expect(page.getByTestId('peer-change-status')).toHaveText(
      nb['peers.announce.reset'].replace('{n}', formatCount(fromWire(count).toNumber())),
    );
  });

  test('the card at 375 and 320 px', async ({ page }) => {
    for (const width of [375, 320]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(oversikt);
      await expect(card(page)).toHaveAttribute('data-state', 'shown');
      // Full width: the same width as the hero, in one column.
      await expect(async () => {
        const box = await card(page).boundingBox();
        const hero = await rendered(page).getByTestId('hero').boundingBox();
        if (box === null || hero === null) throw new Error('the card or the hero is not rendered');
        expect(Math.abs(box.width - hero.width), `${width}`).toBeLessThan(1);
        expect(box.x + box.width, `${width}`).toBeLessThanOrEqual(width);
      }).toPass();
      await noSidewaysScroll(page);
      await more(page).click();
      await expect(more(page)).toHaveAttribute('aria-expanded', 'true');
      await noSidewaysScroll(page);
    }
  });

  test('no template or slot id reaches the client', async ({ request }) => {
    const ids = analysis()
      .slots.map((slot) => slot.id)
      .filter((id) => id.includes('.'));
    expect(ids).not.toHaveLength(0);
    const html = await (await request.get(oversikt)).text();
    const payload = await (await request.get(oversikt, { headers: { RSC: '1' } })).text();
    for (const [label, body] of [
      ['html', html],
      ['rsc', payload],
    ] as const) {
      // The page carries the text: the scan reads a page that shows it.
      expect(body, label).toContain(nb['explanation.card.source']);
      expect(body.includes('{{'), label).toBe(false);
      expect(body.includes(analysis().digest), label).toBe(false);
      expect(ids.filter((id) => body.includes(id)), label).toEqual([]);
    }
  });
});
