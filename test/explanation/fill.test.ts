// Filling a stored template for the card (Story 4.4): a slot that opens a
// sentence starts with a capital letter, a slot mid-sentence keeps its text,
// and the slot's own text (what the digest reads) never changes.
import { describe, expect, it } from 'vitest';
import { fillParts, fillTemplate, templateParts } from '../../src/explanation/template.ts';

// «bedre enn 68 %» is how a placement slot read before run 195 (deferred-work.md, the sentence-start entry).
const SLOTS = [
  { id: 'driftsmargin.plassering', text: 'bedre enn 68 %' },
  { id: 'driftsmargin.retning', text: 'under medianen' },
  { id: 'aar', text: '2025' },
  { id: 'mangler.dokument', text: 'Regnskapstallene er ikke lastet inn.' },
];

describe('fillParts', () => {
  it('upper-cases «bedre enn» at a sentence start, not mid-sentence', () => {
    expect(fillTemplate('{{driftsmargin.plassering}} i driftsmargin.', SLOTS)).toBe('Bedre enn 68 % i driftsmargin.');
    expect(fillTemplate('Selskapet gjør det {{driftsmargin.plassering}}.', SLOTS)).toBe('Selskapet gjør det bedre enn 68 %.');
  });

  it('upper-cases a slot after «.», «!» or «?» and opening marks, never after «,» or «:»', () => {
    expect(fillTemplate('I {{aar}}. {{driftsmargin.retning}} ligger den.', SLOTS)).toBe('I 2025. Under medianen ligger den.');
    expect(fillTemplate('Hva nå? «{{driftsmargin.retning}}»!', SLOTS)).toBe('Hva nå? «Under medianen»!');
    expect(fillTemplate('Se!\n({{driftsmargin.retning}})', SLOTS)).toBe('Se!\n(Under medianen)');
    expect(fillTemplate('Driftsmarginen, {{driftsmargin.retning}}.', SLOTS)).toBe('Driftsmarginen, under medianen.');
    expect(fillTemplate('Driftsmarginen: {{driftsmargin.retning}}.', SLOTS)).toBe('Driftsmarginen: under medianen.');
  });

  it('keeps every part in order, each slot with its id, and joins back to the filled text', () => {
    const template = '{{driftsmargin.retning}} i {{aar}}. {{mangler.dokument}}';
    const parts = fillParts(template, SLOTS);
    expect(parts).toEqual([
      { kind: 'slot', id: 'driftsmargin.retning', text: 'Under medianen' },
      { kind: 'text', text: ' i ' },
      { kind: 'slot', id: 'aar', text: '2025' },
      { kind: 'text', text: '. ' },
      { kind: 'slot', id: 'mangler.dokument', text: 'Regnskapstallene er ikke lastet inn.' },
    ]);
    expect(parts.map((part) => part.text).join('')).toBe(fillTemplate(template, SLOTS));
    expect(parts.filter((part) => part.kind === 'slot')).toHaveLength(templateParts(template).filter((part) => part.kind === 'slot').length);
  });

  it('never changes the slot table it reads', () => {
    fillParts('{{driftsmargin.retning}}.', SLOTS);
    expect(SLOTS[1]).toEqual({ id: 'driftsmargin.retning', text: 'under medianen' });
  });

  it('throws on a reference to no slot', () => {
    expect(() => fillParts('{{ukjent}}', SLOTS)).toThrow('no slot ukjent');
  });
});
