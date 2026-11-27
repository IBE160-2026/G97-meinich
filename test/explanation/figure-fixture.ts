// The figure test's hand-made analysis and stored rows (Story 4.2, decision
// 10): test/fixtures/figure-test/analysis.json built into an
// `ExplanationAnalysis`, with its digest taken by the payload's own
// `analysisDigest`, and a stored row for a template. No orgnr, no figure
// from a sample company.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  analysisDigest,
  COUNT_SLOT,
  SLOT_FIELD_MEANINGS,
  YEAR_SLOT,
  type ExplanationAnalysis,
  type Slot,
} from '../../src/analysis/explanation-payload.ts';
import { Decimal } from '../../src/engine/decimal.ts';
import type { SizeBand } from '../../src/engine/peers.ts';
import { toWire } from '../../src/engine/wire.ts';
import type { FigureTestOptions, FigureTestReason, StoredTemplate } from '../../src/explanation/figure-test.ts';
import { parseTemplate, templateParts } from '../../src/explanation/template.ts';

const FIXTURES = path.join(import.meta.dirname, '../fixtures/figure-test');

export type FixtureSlot = { readonly id: string; readonly text: string; readonly value: string | null };
export type FixtureAnalysis = {
  readonly subject: string;
  readonly filing_year: number;
  readonly band: SizeBand;
  readonly peers: readonly string[];
  readonly slots: readonly FixtureSlot[];
};
export type SlotPatch = Readonly<Record<string, { readonly text?: string; readonly value?: string | null }>>;

export function readFixture<T>(name: string): T {
  return JSON.parse(readFileSync(path.join(FIXTURES, name), 'utf8')) as T;
}

export const BASE: FixtureAnalysis = readFixture<FixtureAnalysis>('analysis.json');

const compareBytes = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** The fixture as an `ExplanationAnalysis`: slots patched, sorted by id, values on the wire, the digest taken over them. */
export function buildAnalysis(patch: SlotPatch = {}, subject = BASE.subject): ExplanationAnalysis {
  const unknown = Object.keys(patch).filter((id) => !BASE.slots.some((slot) => slot.id === id));
  if (unknown.length > 0) throw new Error(`patch names no fixture slot: ${unknown.join(', ')}`);
  const slots: Slot[] = BASE.slots
    .map((slot) => ({ ...slot, ...patch[slot.id] }))
    .map((slot) => ({ id: slot.id, text: slot.text, value: slot.value === null ? null : toWire(new Decimal(slot.value)) }))
    .sort((a, b) => compareBytes(a.id, b.id));
  const slotOf = (id: string) => {
    const found = slots.find((slot) => slot.id === id);
    if (found === undefined) throw new Error(`the fixture has no ${id}`);
    return { id: found.id, text: found.text };
  };
  return {
    // The figure test reads only the slots, the digest and the year; the payload is kept minimal.
    payload: {
      slot_fields: SLOT_FIELD_MEANINGS,
      year: slotOf(YEAR_SLOT),
      peer_count: slotOf(COUNT_SLOT),
      profit_gaps_per_year: [],
      capital_gaps_one_off: [],
      strengths: [],
      notes: [],
    },
    slots,
    digest: analysisDigest({ subject, filing_year: BASE.filing_year, band: BASE.band, peers: BASE.peers, slots }),
    filingYear: BASE.filing_year,
  };
}

/** The distinct slot ids a template references, in the order they first appear. */
export function referencesOf(template: string): string[] {
  const ids: string[] = [];
  for (const part of templateParts(template)) if (part.kind === 'slot' && !ids.includes(part.id)) ids.push(part.id);
  return ids;
}

/** A stored row for `template`, as `pnpm explain` writes an explained one for `analysis`, with `overrides` applied. */
export function storedRow(template: string | null, analysis: ExplanationAnalysis, overrides: Partial<StoredTemplate> = {}): StoredTemplate {
  return {
    status: 'explained',
    template,
    slot_ids: template === null ? null : referencesOf(template),
    filing_year: analysis.filingYear,
    analysis_digest: analysis.digest,
    dataset: 'demo',
    ...overrides,
  };
}

/**
 * `parseTemplate` with its digit check switched off: a refusal for a digit
 * outside a slot is let through. Only for tests showing that the figure
 * test's later checks refuse what a weakened template check would accept.
 */
export const WITHOUT_DIGIT_CHECK: FigureTestOptions = {
  parseTemplate: (text, slots) => {
    const parsed = parseTemplate(text, slots);
    return parsed.kind === 'refused' && parsed.reason === 'digit_outside_slot'
      ? { kind: 'template', template: text.trim(), slotIds: referencesOf(text) }
      : parsed;
  },
};

/** One case of known-bad.json. */
export type KnownBad = {
  readonly name: string;
  readonly reason: FigureTestReason;
  readonly template: string | null;
  readonly row?: Partial<StoredTemplate>;
  readonly slots?: SlotPatch;
  readonly analysis?: null;
  readonly templateCheck?: 'without_digit_check';
};

/** One case of known-good.json. */
export type KnownGood = { readonly name: string; readonly template: string };
