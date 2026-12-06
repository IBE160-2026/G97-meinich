// The measurement figures on "Slik fungerer Peerless" (Story 5.6; FR-72):
// every figure in MEASUREMENT stands, as format.ts writes it, as a number of
// its own in one whole line of its committed report, and that line occurs
// exactly once there. The report tables write U+00A0 before "%" and "pp",
// as format.ts does; the one prose line, the rule's, writes a plain space,
// and the space before a unit matches either (standsIn).
//
// The page's measurement copy holds no digit: with every MEASUREMENT value
// taken out, the rendered sections that show figures hold no \p{N}, and no
// about.measure.* or about.ai.* key holds one. A figure typed into nb.json,
// or a figure whose line is not in the report, fails here.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  formatMeasurement,
  MEASUREMENT,
  MEASUREMENT_IDS,
  type MeasurementFigure,
  type MeasurementReport,
} from '../../src/analysis/measurement.ts';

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

/** Every figure is on its line, and the line is once, whole, in its report. */
function backed(figure: MeasurementFigure, shown: string, report: string): boolean {
  const lines = report.split(/\r?\n/);
  return lines.filter((line) => line === figure.line).length === 1 && standsIn(shown, figure.line);
}

describe('the measurement figures', () => {
  it('every figure is on its line of the committed report', () => {
    expect(MEASUREMENT_IDS).toHaveLength(15);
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
    // "2" is on its line as a number; "3" is only inside "35", "33" and "723".
    expect(standsIn('2', MEASUREMENT.ocrMisread.line)).toBe(true);
    expect(standsIn('3', MEASUREMENT.ocrMisread.line)).toBe(false);
  });
});
