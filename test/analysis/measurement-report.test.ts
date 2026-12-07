// The measurement figures on "Slik fungerer Peerless" (Story 5.6; FR-72):
// every figure in MEASUREMENT stands, as format.ts writes it, as a number of
// its own in one whole line of its committed report, and that line occurs
// exactly once there; a table row's figure stands in the cell of its own
// column (Story 5.6 review). The report tables write U+00A0 before "%" and "pp",
// as format.ts does; the one prose line, the rule's, writes a plain space,
// and the space before a unit matches either (standsIn).
//
// The page's measurement copy holds no digit: with every MEASUREMENT value
// taken out, the rendered sections that show figures hold no \p{N}, and no
// about.measure.* or about.ai.* key holds one. A figure typed into nb.json,
// or a figure whose line is not in the report, fails here.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  formatMeasurement,
  MEASUREMENT,
  MEASUREMENT_IDS,
  OCR_REPORT,
  reportSaysNoMisreadReachedEngine,
  type MeasurementFigure,
  type MeasurementReport,
} from '../../src/analysis/measurement.ts';
import { AboutBody, type AboutBodyProps } from '../../src/components/about-body.tsx';
import nb from '../../src/messages/nb.json' with { type: 'json' };

const root = path.resolve(import.meta.dirname, '../..');
const read = (report: MeasurementReport) => readFileSync(path.join(root, report), 'utf8');

/**
 * The value as a number of its own: no digit, or digit and decimal comma, on
 * either side. The space before a unit matches U+00A0, as format.ts and the
 * report tables write it, or a plain space, as the rule's sentence
 * (`Stage 5 is kept if and only if …`) writes it.
 */
function standsIn(value: string, line: string): boolean {
  const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '[\\u00a0 ]');
  return new RegExp(`(?<![\\p{N}+\\u2212]|\\p{N},)${escaped}(?!\\p{N}|,\\p{N})`, 'u').test(line);
}

const cells = (row: string): string[] => row.split('|').slice(1, -1).map((cell) => cell.trim());

/**
 * The cell of a table row under the named column: the row's table header is
 * the nearest line above it that is followed by the `|---` separator, and
 * the column's name occurs there exactly once. Null when the line is not a
 * table row, or the header or the column is not found.
 */
function cellUnder(lines: readonly string[], index: number, column: string): string | null {
  let header = index - 1;
  while (header > 0 && !(lines[header]?.startsWith('|') && lines[header + 1]?.startsWith('|---'))) header -= 1;
  const names = cells(lines[header] ?? '');
  if (names.filter((name) => name === column).length !== 1) return null;
  return cells(lines[index] ?? '')[names.indexOf(column)] ?? null;
}

/**
 * Every figure is on its line, and the line is once, whole, in its report. A
 * table row's figure stands in the cell of its own column; a figure on a
 * table row without a column is refused, so no figure is held to a row alone.
 */
function backed(figure: MeasurementFigure, shown: string, report: string): boolean {
  const lines = report.split(/\r?\n/);
  const at = lines.flatMap((line, index) => (line === figure.line ? [index] : []));
  if (at.length !== 1 || !standsIn(shown, figure.line)) return false;
  const isRow = figure.line.startsWith('|');
  if (figure.column === undefined) return !isRow;
  const cell = isRow ? cellUnder(lines, at[0] ?? -1, figure.column) : null;
  return cell !== null && standsIn(shown, cell);
}

const props: AboutBodyProps = {
  dataAge: { kind: 'read', filings: null, documents: null, dataset: null },
  coverage: { kind: 'read', industries: [{ code: '00.000', beskrivelse: 'Prøvebransje' }] },
};

/** The rendered text of the sections that show measurement figures, tags removed. */
function figureSectionsText(html: string): string {
  const sections = ['ki', 'maling'].map((id) => {
    const match = html.match(new RegExp(`<section aria-labelledby="${id}"[\\s\\S]*?</section>`));
    if (match === null) throw new Error(`no section ${id}`);
    return match[0];
  });
  return sections.join('').replace(/<[^>]*>/g, ' ');
}

/** The text with every shown measurement value removed, longest first. */
function withoutFigures(text: string): string {
  const values = MEASUREMENT_IDS.map(formatMeasurement).sort((a, b) => b.length - a.length);
  return values.reduce((rest, value) => rest.split(value).join(' '), text);
}

const figureKeys = (messages: Record<string, string>) =>
  Object.entries(messages).filter(([key]) => key.startsWith('about.measure.') || key.startsWith('about.ai.'));

describe('the sentence that no misread reached the calculations', () => {
  const report = read(OCR_REPORT);
  const HEADLINE_ALL = '| All | 20 | 7 | 0 |';

  it('stands on the page only while the OCR report says 0', () => {
    const html = renderToStaticMarkup(createElement(AboutBody, props));
    expect(figureSectionsText(html)).toContain(nb['about.measure.ocr.engine']);
    expect(reportSaysNoMisreadReachedEngine(report)).toBe(true);
  });

  it('the probes: a misread in a reconciled column, a moved header or no headline, is refused', () => {
    expect(report.split(HEADLINE_ALL)).toHaveLength(2);
    expect(reportSaysNoMisreadReachedEngine(report.replace(HEADLINE_ALL, '| All | 20 | 7 | 1 |'))).toBe(false);
    expect(reportSaysNoMisreadReachedEngine(report.replace('| Group | Filings | Before corrections | After corrections |', '| Group | Filings | After corrections | Before corrections |'))).toBe(false);
    expect(reportSaysNoMisreadReachedEngine(report.replace('## Headline: misread figures that reach the engine', '## Headline'))).toBe(false);
    expect(reportSaysNoMisreadReachedEngine('')).toBe(false);
  });
});

describe('the measurement figures', () => {
  it('every figure is on its line of the committed report', () => {
    expect(MEASUREMENT_IDS).toHaveLength(14);
    for (const id of MEASUREMENT_IDS) {
      const figure: MeasurementFigure = MEASUREMENT[id];
      expect(backed(figure, formatMeasurement(id), read(figure.report)), id).toBe(true);
    }
  });

  it('a figure whose line is absent, or not on its line, is refused', () => {
    const figure: MeasurementFigure = MEASUREMENT.ocrExact;
    const report = read(figure.report);
    expect(backed(figure, formatMeasurement('ocrExact'), report.replace(figure.line, ''))).toBe(false);
    expect(backed(figure, '90,0 %', report)).toBe(false);
    // A value from another cell of the same row: 32 passing filings, not 17 reconciled; 0 phantoms, not 2 misreads.
    expect(backed(MEASUREMENT.ocrReconciled, '32', read(OCR_REPORT))).toBe(false);
    expect(backed(MEASUREMENT.ocrMisread, '0', read(OCR_REPORT))).toBe(false);
    expect(backed({ ...MEASUREMENT.fingerprintRecall, column: 'Precision' }, formatMeasurement('fingerprintRecall'), read(MEASUREMENT.fingerprintRecall.report))).toBe(false);
    // A table row's figure with no column, or a column the header does not hold, is refused.
    expect(backed({ ...MEASUREMENT.ocrMisread, column: undefined }, '2', read(OCR_REPORT))).toBe(false);
    expect(backed({ ...MEASUREMENT.ocrMisread, column: 'Misread' }, '2', read(OCR_REPORT))).toBe(false);
    // "2" is on its line as a number; "3" is only inside "35", "33" and "723".
    expect(standsIn('2', MEASUREMENT.ocrMisread.line)).toBe(true);
    expect(standsIn('3', MEASUREMENT.ocrMisread.line)).toBe(false);
  });

  it('the section shows no number without a report behind it', () => {
    const html = renderToStaticMarkup(createElement(AboutBody, props));
    const text = figureSectionsText(html);
    // Every figure is shown, and nothing numeric is left once they are taken out.
    for (const id of MEASUREMENT_IDS) expect(text, id).toContain(formatMeasurement(id));
    expect(withoutFigures(text)).not.toMatch(/\p{N}/u);
    const keys = figureKeys(nb);
    expect(keys.length).toBeGreaterThan(10);
    expect(keys.filter(([, text]) => /\p{N}/u.test(text))).toEqual([]);
  });

  it('the probes: a key with a figure of its own, or a rendered figure with no report, fails', () => {
    expect(figureKeys({ ...nb, 'about.measure.probe': 'Presisjonen var 40 %.' }).filter(([, text]) => /\p{N}/u.test(text))).toHaveLength(1);
    expect(withoutFigures('Presisjonen var 40 %.')).toMatch(/\p{N}/u);
  });
});
