// The explanation payload (Story 4.1; FR-52; AD-7, AD-13): the slot table
// and payload built from a company's default analysis, and the digest of
// its wire encoding. The default analyses are computed from the committed
// demo seed (test/explain/seed-analysis.ts), so no database is needed.
// Expected values are written by hand from the built app (spec, "Sources
// for the matrix"), never read from the module under test.
import { describe, expect, it } from 'vitest';
import {
  analysisDigest,
  defaultAnalysis,
  explanationAnalysis,
  type AnalysisWire,
  type DefaultAnalysis,
  type DefaultCandidate,
  type ExplanationAnalysis,
  type PayloadItem,
  MAX_STRENGTHS,
  MISSING_DOCUMENT_SLOT,
  strengthOrder,
  SLOT_FIELDS,
  COUNT_SLOT,
  YEAR_SLOT,
} from '../../src/analysis/explanation-payload.ts';
import { DEMO_COMPANIES } from '../../src/demo-companies.ts';
import { Decimal } from '../../src/engine/decimal.ts';
import { DOCUMENT_KEY_FIGURE_KEYS } from '../../src/engine/document-absence.ts';
import type { DocumentBasis } from '../../src/engine/document-inputs.ts';
import { TEXT_MATCHERS } from '../../src/explanation/phrase-test.ts';
import type { Fingerprint } from '../../src/engine/fingerprint.ts';
import { fromWire, toWire } from '../../src/engine/wire.ts';
import { narrow } from '../narrow.ts';
import { KEY_FIGURE_ROWS } from '../../src/analysis/key-figure-rows.ts';
import { t } from '../../src/messages/index.ts';
import { apiOnlySubject, companyName, companyTexts, firstCoveredAs, seedInput, type SeedInput } from './seed-analysis.ts';

const [A, B] = DEMO_COMPANIES;
const NBSP = ' ';

function analysisOf(input: SeedInput): DefaultAnalysis<DefaultCandidate> {
  return defaultAnalysis(input.funnel, input.filing, input.candidates);
}

function explained(orgnr: string): ExplanationAnalysis {
  return narrow(analysisOf(seedInput(orgnr)), 'analysis').analysis;
}

const names = (items: readonly PayloadItem[]) => items.map((item) => item.name);
const slot = (analysis: ExplanationAnalysis, id: string) => analysis.slots.find((entry) => entry.id === id);

// The first covered AS outside the document list with a peer group (a fixed rule; its orgnr is printed nowhere).
const API_ONLY = apiOnlySubject((orgnr) => analysisOf(seedInput(orgnr)).kind === 'analysis');

describe('the payload', () => {
  it("demo A's payload", () => {
    const analysis = explained(A.orgnr);
    const { payload } = analysis;
    // /analyse/922425620, Oversikt: "(13,3 % − 3,4 %) × 21 473 080 kr ≈ 2 125 096 kr per år".
    expect(names(payload.profit_gaps_per_year)).toEqual(['Driftsmargin']);
    expect(slot(analysis, 'driftsmargin.gap')?.text).toBe(`2${NBSP}125${NBSP}096${NBSP}kr`);
    expect(slot(analysis, 'driftsmargin.egen')?.text).toBe(`3,4${NBSP}%`);
    expect(slot(analysis, 'driftsmargin.beste')?.text).toBe(`13,3${NBSP}%`);
    // Største kapitalgap "Arbeidskapital", then its two parts.
    expect(names(payload.capital_gaps_one_off)).toEqual([
      'Arbeidskapital (kundefordringsdager og leverandørgjeldsdager)',
      'Kundefordringsdager',
      'Leverandørgjeldsdager',
    ]);
    expect(['arbeidskapital.rang', 'kfd.rang', 'lgd.rang'].map((id) => slot(analysis, id)?.text)).toEqual([
      'det største kapitalgapet',
      'det nest største kapitalgapet',
      'det tredje største kapitalgapet',
    ]);
    // Største styrke "Omløpshastighet driftseiendeler", then the next. Varekostnadsandel, at or beyond beste
    // fjerdedel, is never a strength (Story 5.5a, decision 2): it has no slot.
    expect(names(payload.strengths)).toEqual(['Omløpshastighet driftseiendeler', 'Andel andre driftskostnader']);
    expect(analysis.slots.filter((entry) => entry.id.startsWith('vare.'))).toEqual([]);
    expect(slot(analysis, 'driftsmargin.retning')?.text).toBe('over medianen');
    expect(slot(analysis, 'andre.retning')?.text).toBe('under medianen');
    // Demo A's document was read: no note.
    expect(analysis.note).toBeNull();
    expect(payload.year).toEqual({ id: 'aar', text: '2025' });
  });

  it('every slot the payload names is in the slot table, and the table holds no other', () => {
    const analysis = explained(A.orgnr);
    const { payload } = analysis;
    const named = [
      payload.year,
      payload.peer_count,
      ...[...payload.profit_gaps_per_year, ...payload.capital_gaps_one_off, ...payload.strengths].flatMap((item) => item.slots),
    ];
    expect(named.map((entry) => entry.id).sort()).toEqual(analysis.slots.map((entry) => entry.id).sort());
    expect(named).not.toHaveLength(0);
    expect(analysis.slots).toHaveLength(named.length);
    for (const entry of named) expect(slot(analysis, entry.id)?.text, entry.id).toBe(entry.text);
  });

  it("a non-allow-listed company's payload contains no document figure", () => {
    const input = seedInput(API_ONLY);
    expect(input.filing.documentBasis.kind).toBe('not_in_dataset');
    const analysis = narrow(analysisOf(input), 'analysis').analysis;
    const documentIds = new Set<string>([...DOCUMENT_KEY_FIGURE_KEYS, 'arbeidskapital']);
    expect(analysis.slots.filter((entry) => documentIds.has(entry.id.split('.')[0] ?? ''))).toEqual([]);
    expect(analysis.payload.capital_gaps_one_off).toEqual([]);
    expect(analysis.note).toBe('Regnskapstallene for dette selskapet er ikke lastet inn i demoversjonen.');
  });

  // Story 5.5a, decision 1: the note is the card's own, outside the payload and the digest.
  it('the note is not in what the model is sent', () => {
    const { shown } = narrow(analysisOf(seedInput(A.orgnr)), 'analysis');
    const read = explanationAnalysis(A.orgnr, shown, 'read');
    const bases = ['not_in_dataset', 'failed_reconciliation', 'not_reconciled', 'refused', 'document_missing', 'not_read_in_v1'] as const;
    expect(bases).toHaveLength(6);
    for (const basis of bases) {
      const analysis = explanationAnalysis(A.orgnr, shown, basis);
      expect(analysis.note, basis).not.toBeNull();
      // No notes in the payload, no mangler.dokument in the legend or the slot table, and nothing of the note's text.
      expect(Object.keys(analysis.payload), basis).not.toContain('notes');
      expect(analysis.payload.slot_fields.map((entry) => entry.field), basis).not.toContain(MISSING_DOCUMENT_SLOT);
      expect(slot(analysis, MISSING_DOCUMENT_SLOT), basis).toBeUndefined();
      expect(JSON.stringify(analysis.payload), basis).not.toContain(analysis.note ?? '');
      // The payload and the digest are those of a read document: the note changes neither.
      expect(analysis.payload, basis).toEqual(read.payload);
      expect(analysis.digest, basis).toBe(read.digest);
    }
  });

  // Story 4.3a, P1: each rank word reads as a whole noun phrase, so the model never supplies «det».
  it('the rank words each begin with «det»', () => {
    const analysis = explained(A.orgnr);
    expect(analysis.payload.capital_gaps_one_off).toHaveLength(3);
    const ranks = analysis.payload.capital_gaps_one_off.map((item) => item.slots.find((entry) => entry.id.endsWith('.rang'))?.text);
    expect(ranks).toEqual(['det største kapitalgapet', 'det nest største kapitalgapet', 'det tredje største kapitalgapet']);
  });

  // Story 4.3a, R15: every basis but read names the absent document figures, in its state's words, with no digit and
  // no year. A Record over every basis kind: a new kind without an expected note fails to compile here. Since Story
  // 5.5a the note is the analysis's own, for the card, and no slot.
  it('every document state but read has its note', () => {
    const FAILED = 'Selskapets årsregnskap kunne ikke leses sikkert, og nøkkeltallene fra årsregnskapet er ikke med i analysen.';
    const EXPECTED: Readonly<Record<DocumentBasis['kind'], string | null>> = {
      read: null,
      not_in_dataset: 'Regnskapstallene for dette selskapet er ikke lastet inn i demoversjonen.',
      failed_reconciliation: FAILED,
      not_reconciled: FAILED,
      refused: FAILED,
      document_missing: 'Selskapets årsregnskap er ikke lest inn, og nøkkeltallene fra årsregnskapet er ikke med i analysen.',
      not_read_in_v1: 'Selskapets årsregnskap er ikke lest i denne versjonen, og nøkkeltallene fra årsregnskapet er ikke med i analysen.',
    };
    const { shown } = narrow(analysisOf(seedInput(A.orgnr)), 'analysis');
    const notes = (Object.keys(EXPECTED) as DocumentBasis['kind'][]).map((kind) => [kind, explanationAnalysis(A.orgnr, shown, kind).note] as const);
    expect(notes).toEqual(Object.entries(EXPECTED));
    // No digit and no year in any note.
    const texts = notes.flatMap(([, note]) => (note === null ? [] : [note]));
    expect(texts).toHaveLength(6);
    expect(texts.filter((text) => /\p{N}/u.test(text))).toEqual([]);
  });

  describe('holds no identity, fingerprint or classification', () => {
    const STRUCTURAL = new Set([
      'slot_fields',
      'field',
      'meaning',
      'year',
      'peer_count',
      'profit_gaps_per_year',
      'capital_gaps_one_off',
      'strengths',
      'name',
      'better',
      'slots',
      'id',
      'text',
    ]);
    const FINGERPRINT: Fingerprint = {
      costOfGoods: { lo: 'high', hi: 'high' },
      personnelCost: { lo: 'low', hi: 'low' },
      assetIntensity: { lo: 'high', hi: 'high' },
      inventory: true,
      capitalisedIntangibles: true,
    };
    const keysOf = (value: unknown): string[] =>
      Array.isArray(value)
        ? value.flatMap(keysOf)
        : typeof value === 'object' && value !== null
          ? Object.entries(value).flatMap(([key, inner]) => [key, ...keysOf(inner)])
          : [];

    it.each([
      ['demo A', A.orgnr],
      ['demo B', B.orgnr],
      ['the API-only subject', API_ONLY],
    ])('%s', (_label, orgnr) => {
      const input = seedInput(orgnr);
      const analysis = narrow(analysisOf(input), 'analysis').analysis;
      const json = JSON.stringify(analysis.payload);
      expect(new Set(keysOf(analysis.payload))).toEqual(STRUCTURAL);
      // No orgnr: neither the subject's nor any candidate's, and no nine digits in a row.
      expect(json).not.toMatch(/\d{9}/);
      expect(input.candidates.length).toBeGreaterThan(0);
      expect(input.candidates.filter((candidate) => json.includes(candidate.orgnr))).toEqual([]);
      const name = companyName(orgnr);
      expect(name).not.toBeNull();
      expect(json).not.toContain(name);
      // No register text: neither aktivitet nor vedtektsfestet_formaal, whole or as its first words.
      const texts = Object.values(companyTexts(orgnr)).filter((value): value is string => value !== null);
      expect(texts).not.toHaveLength(0);
      for (const text of texts) {
        expect(json).not.toContain(text);
        expect(json).not.toContain(text.split(' ').slice(0, 4).join(' '));
      }
      // A fingerprint and a classification on every company change nothing the model sees.
      const signalled = analysisOf({
        funnel: { ...input.funnel, fingerprint: FINGERPRINT, classification: 'produkt' },
        filing: input.filing,
        candidates: input.candidates.map((candidate) => ({ ...candidate, fingerprint: FINGERPRINT, classification: 'konsulent' })),
      });
      expect(narrow(signalled, 'analysis').analysis).toEqual(analysis);
      expect(json).not.toMatch(/produkt|konsulent|forhandler|fingerprint|classification/i);
    });
  });
});

describe('the meaning of the slot fields', () => {
  // Meinich, 2026-11-27, after sample run 181: what each field means is in
  // the payload, once, and holds no digit.
  // Not mangler.dokument since Story 5.5a: the note is no slot.
  const FIELDS = [...SLOT_FIELDS, YEAR_SLOT, COUNT_SLOT];

  it.each([
    ['demo A', A.orgnr],
    ['demo B', B.orgnr],
    ['the API-only subject', API_ONLY],
  ])('%s: every field is explained once, with no digit', (_label, orgnr) => {
    const { payload } = explained(orgnr);
    expect(payload.slot_fields.map((entry) => entry.field).sort()).toEqual([...FIELDS].sort());
    expect(payload.slot_fields.filter((entry) => /\p{Nd}/u.test(entry.meaning))).toEqual([]);
    // Once for the payload, never per slot or per item.
    expect(JSON.stringify(payload).split('"slot_fields"')).toHaveLength(2);
  });

  // Story 4.3a, decision 3: the legend is sent with every payload, so it holds nothing the phrase test refuses as advice.
  it('the legend holds no recommending phrase', () => {
    const { payload } = explained(A.orgnr);
    expect(payload.slot_fields).toHaveLength(FIELDS.length);
    const hits = payload.slot_fields.flatMap((entry) =>
      TEXT_MATCHERS.recommending_phrase(entry.meaning.normalize().toLowerCase()).map((match) => [entry.field, match]),
    );
    expect(hits).toEqual([]);
  });

  it("says, in the page's own words, beste is the boundary of beste fjerdedel, gap is to it, and the slot words are not repeated", () => {
    const { payload } = explained(A.orgnr);
    const meaning = (field: string) => payload.slot_fields.find((entry) => entry.field === field)?.meaning;
    expect(meaning('beste')).toMatch(/Grensen for beste fjerdedel/);
    expect(meaning('beste')).toMatch(/aldri ett selskap/);
    expect(meaning('beste')).toMatch(/kostnadsandel, er lavere bedre\. Sammenlign aldri selskapets egen verdi med grensen i egne ord\./);
    expect(meaning('gap')).toMatch(/aldri mot medianen/);
    expect(meaning('retning')).toMatch(/skriv aldri «medianen» rett etter sloten/);
    expect(meaning('plassering')).toMatch(/Skriv alltid «bedre enn» rett foran sloten, i samme setning/);
    // Meinich, 2026-11-28, after sample run 250: the rank ranks the capital gaps, never the company, right after its own gap.
    expect(meaning('rang')).toMatch(/^Kapitalgapets plass blant engangsgapene i kapital, aldri selskapets plass blant de sammenlignbare selskapene\./);
    expect(meaning('rang')).toMatch(/rett etter dets «gap» i samme setning/);
    // «kvartil» only where the legend forbids it.
    expect(payload.slot_fields.filter((entry) => /kvartil/i.test(entry.meaning.replace('aldri «kvartil»', '')))).toEqual([]);
  });

  it('writes the placement slot as only the percent, so the template supplies «bedre enn»', () => {
    const analysis = explained(A.orgnr);
    const placements = analysis.slots.filter((entry) => entry.id.endsWith('.plassering'));
    expect(placements).not.toHaveLength(0);
    for (const entry of placements) expect(entry.text, entry.id).toMatch(new RegExp(`^[0-9]+${NBSP}%$`));
  });

  // Story 4.3a, P2: antall carries its noun, so the model never writes or inflects «selskap» itself.
  it('writes antall with its noun: 1 peer, «1 sammenlignbart selskap»', () => {
    // A hand-made group of one: demo A against only the first peer of its default group, in byte order.
    const input = seedInput(A.orgnr);
    const shown = narrow(analysisOf(input), 'analysis').shown;
    const first = shown.peers.map((peer) => peer.orgnr).sort()[0];
    const one = input.candidates.filter((candidate) => candidate.orgnr === first);
    expect(one).toHaveLength(1);
    const analysis = narrow(analysisOf({ ...input, candidates: one }), 'analysis').analysis;
    expect(slot(analysis, 'antall')?.text).toBe('1 sammenlignbart selskap');
    expect(analysis.payload.peer_count.text).toBe('1 sammenlignbart selskap');
  });

  it('writes antall with its noun: 1 036 peers, its thousands grouped by U+00A0 (Story 4.2, decision 1)', () => {
    // A hand-made group of 1 036: one peer of demo A's default group, copied under invented ids made here.
    const input = seedInput(A.orgnr);
    const shown = narrow(analysisOf(input), 'analysis').shown;
    const first = input.candidates.find((candidate) => candidate.orgnr === shown.peers.map((peer) => peer.orgnr).sort()[0]);
    if (first === undefined) throw new Error('demo A has no peer');
    const copies = Array.from({ length: 1036 }, (_, i) => ({ ...first, orgnr: `8${String(i).padStart(8, '0')}` }));
    const many = narrow(analysisOf({ ...input, candidates: copies }), 'analysis');
    expect(many.shown.analysisCount).toBe(1036);
    expect(slot(many.analysis, 'antall')?.text).toBe(`1${NBSP}036 sammenlignbare selskaper`);
    expect(slot(many.analysis, 'antall')?.text).not.toBe('1036 sammenlignbare selskaper');
  });

  it('writes antall with its noun', () => {
    const analysis = explained(A.orgnr);
    const shown = narrow(analysisOf(seedInput(A.orgnr)), 'analysis').shown;
    expect(shown.analysisCount).toBeGreaterThan(1);
    expect(slot(analysis, 'antall')?.text).toBe(`${String(shown.analysisCount)} sammenlignbare selskaper`);
  });

  it("names each figure's better direction, and none for the working-capital total", () => {
    const { payload } = explained(A.orgnr);
    expect(payload.profit_gaps_per_year.map((item) => [item.name, item.better])).toEqual([['Driftsmargin', 'higher']]);
    expect(payload.capital_gaps_one_off.map((item) => [item.name, item.better])).toEqual([
      ['Arbeidskapital (kundefordringsdager og leverandørgjeldsdager)', undefined],
      ['Kundefordringsdager', 'lower'],
      ['Leverandørgjeldsdager', 'higher'],
    ]);
    expect(payload.strengths.map((item) => [item.name, item.better])).toEqual([
      ['Omløpshastighet driftseiendeler', 'higher'],
      ['Andel andre driftskostnader', 'lower'],
    ]);
  });

  // Story 4.3b, decision 1: the length of the text. The subject is the first covered AS in the seed with three
  // strengths or more by Største styrke's rule (five before Story 5.5a took vare out); the expected names are strengthOrder's, read through the page's labels.
  it('the payload holds at most two strengths', () => {
    expect(MAX_STRENGTHS).toBe(2);
    const orderOf = (orgnr: string) => {
      const computed = analysisOf(seedInput(orgnr));
      return computed.kind === 'analysis' ? strengthOrder(computed.shown.benchmark, computed.shown.documentBenchmark) : [];
    };
    const subject = firstCoveredAs((orgnr) => orderOf(orgnr).length >= 3);
    const order = orderOf(subject);
    expect(order.length).toBeGreaterThanOrEqual(3);
    const { payload, slots } = explained(subject);
    expect(names(payload.strengths)).toEqual(order.slice(0, 2).map((key) => t(KEY_FIGURE_ROWS[key].label)));
    // A strength past the cap has no slot: neither in the payload nor in the digest's slot table.
    const left = order.slice(2).filter((key) => !payload.capital_gaps_one_off.some((item) => item.name === t(KEY_FIGURE_ROWS[key].label)));
    expect(left).not.toHaveLength(0);
    for (const key of left) expect(slots.filter((entry) => entry.id.startsWith(`${KEY_FIGURE_ROWS[key].key}.`))).toEqual([]);
  });
});

describe('the digest (AD-13)', () => {
  const analysis = explained(A.orgnr);
  const input = seedInput(A.orgnr);
  const shown = narrow(analysisOf(input), 'analysis').shown;
  const base: AnalysisWire = {
    subject: A.orgnr,
    filing_year: analysis.filingYear,
    band: 0,
    peers: shown.peers.map((peer) => peer.orgnr).sort(),
    slots: analysis.slots,
  };

  it('the same analysis gives the same digest', () => {
    expect(explained(A.orgnr).digest).toBe(analysis.digest);
    expect(analysisDigest(base)).toBe(analysis.digest);
    expect(analysis.digest).toMatch(/^[0-9a-f]{64}$/);
  });

  it('a changed peer changes the digest', () => {
    expect(base.peers.length).toBeGreaterThan(1);
    const changed = { ...base, peers: [...base.peers.slice(1), '000000108'] };
    expect(analysisDigest(changed)).not.toBe(analysis.digest);
  });

  it('a changed slot value changes the digest', () => {
    const at = base.slots.findIndex((entry) => entry.id === 'driftsmargin.gap');
    const gap = base.slots[at];
    if (gap?.value === null || gap === undefined) throw new Error("demo A has no driftsmargin gap value");
    // One øre in the 40th digit would not change the shown text: only the exact value moves.
    const value = toWire(fromWire(gap.value).plus(new Decimal('0.0000001')));
    const slots = base.slots.map((entry, i) => (i === at ? { ...entry, value } : entry));
    expect(slots[at]?.text).toBe(gap.text);
    expect(analysisDigest({ ...base, slots })).not.toBe(analysis.digest);
  });

  it('a changed slot text changes the digest', () => {
    const at = base.slots.findIndex((entry) => entry.id === 'driftsmargin.retning');
    expect(at).toBeGreaterThanOrEqual(0);
    const slots = base.slots.map((entry, i) => (i === at ? { ...entry, text: 'under medianen' } : entry));
    expect(analysisDigest({ ...base, slots })).not.toBe(analysis.digest);
  });

  it('a changed subject changes the digest', () => {
    expect(analysisDigest({ ...base, subject: DEMO_COMPANIES[1].orgnr })).not.toBe(analysis.digest);
  });

  it('a changed filing year changes the digest', () => {
    expect(analysisDigest({ ...base, filing_year: base.filing_year - 1 })).not.toBe(analysis.digest);
  });

  it('a changed band changes the digest', () => {
    expect(analysisDigest({ ...base, band: 1 })).not.toBe(analysis.digest);
  });
});
