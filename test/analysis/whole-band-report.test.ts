// The sentence that the peer group is the whole size band (Story 5.8;
// FR-10, FR-11, FR-15): `peers.funnel.wholeBand` is shown under the funnel
// only while both signals of the funnel are off, and it rests on the
// committed layer measurement, which says that stage 5 is not kept and that
// stage 4 is off in v1 (analysis/output/layer-measurement-62100.md, its
// "Verdict" and "The decision"). This test fails when the sentence is shown
// while the report does not say both, or while either signal of V1_FUNNEL is
// on. A figure from the measurement belongs on Story 5.6's page, read from
// the same report, never in this sentence.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PeerFunnel } from '../../src/components/analysis/peer-funnel.tsx';
import { V1_FUNNEL, type FunnelCounts, type FunnelOptions } from '../../src/engine/peers.ts';
import nb from '../../src/messages/nb.json' with { type: 'json' };

const root = path.resolve(import.meta.dirname, '../..');
const REPORT = readFileSync(path.join(root, 'analysis/output/layer-measurement-62100.md'), 'utf8');

/** The report's verdict on stage 5 and the decision on stage 4, each a whole line of the committed report. */
const STAGE_5_NOT_KEPT = '**Verdict: stage 5 is not kept.**';
const STAGE_4_OFF = "2. **Stage 4 off, by Meinich's decision.**";

/**
 * Whether the sentence may be shown: the report says, each as the start of
 * one of its lines, that stage 5 is not kept and that stage 4 is off, and
 * the funnel reads neither signal.
 */
function reportSaysBothOff(report: string, funnel: FunnelOptions): boolean {
  const lines = report.split(/\r?\n/);
  const stage5 = lines.some((line) => line === STAGE_5_NOT_KEPT);
  const stage4 = lines.some((line) => line.startsWith(STAGE_4_OFF));
  return stage5 && stage4 && !funnel.textSignal && !funnel.fingerprintSignal;
}

const counts: FunnelCounts = {
  stage1: 40,
  stage2: 31,
  stage3: { legalForm: 27 },
  stage4: { businessModel: 27 },
  stage5: { classification: 27, flagged: 0 },
};
const SENTENCE = `data-testid="funnel-whole-band">${nb['peers.funnel.wholeBand']}</p>`;
const render = (options: FunnelOptions) => renderToString(createElement(PeerFunnel, { counts, options }));

describe('the whole-band sentence', () => {
  it('is shown with V1_FUNNEL, and the committed report says stage 5 is not kept and stage 4 is off', () => {
    expect(render(V1_FUNNEL)).toContain(SENTENCE);
    expect(V1_FUNNEL).toEqual({ textSignal: false, fingerprintSignal: false });
    expect(reportSaysBothOff(REPORT, V1_FUNNEL)).toBe(true);
  });

  it.each([
    ['the text signal on', { textSignal: true, fingerprintSignal: false }],
    ['the fingerprint signal on', { textSignal: false, fingerprintSignal: true }],
    ['both signals on', { textSignal: true, fingerprintSignal: true }],
  ] as const)('is not shown with %s, and the check refuses that funnel', (_label, options) => {
    expect(render(options)).not.toContain(nb['peers.funnel.wholeBand']);
    expect(reportSaysBothOff(REPORT, options)).toBe(false);
  });

  it('the check refuses a report without either line', () => {
    const lines = REPORT.split(/\r?\n/);
    expect(lines.filter((line) => line === STAGE_5_NOT_KEPT)).toHaveLength(1);
    expect(lines.filter((line) => line.startsWith(STAGE_4_OFF))).toHaveLength(1);
    const without5 = lines.filter((line) => line !== STAGE_5_NOT_KEPT).join('\n');
    const without4 = lines.filter((line) => !line.startsWith(STAGE_4_OFF)).join('\n');
    expect(reportSaysBothOff(without5, V1_FUNNEL)).toBe(false);
    expect(reportSaysBothOff(without4, V1_FUNNEL)).toBe(false);
    expect(reportSaysBothOff('', V1_FUNNEL)).toBe(false);
  });

  it('holds no figure', () => {
    expect(nb['peers.funnel.wholeBand']).not.toMatch(/\p{N}/u);
  });
});
