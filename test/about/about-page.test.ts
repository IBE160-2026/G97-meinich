// "Slik fungerer Peerless" (Story 5.6; FR-72), rendered from AboutBody with
// the data age and the coverage passed in: the contents and the sections
// come from one list, "Kilder og lisens" is byte for byte what Story 5.4
// left, the funnel uses the Sammenlignbare tab's own words, the two test
// sentences stand verbatim, the limitations name the covered industry from
// the register, and the data age says what was read, or that it could not be.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LAYER_REPORT, reportSaysBothOff } from '../../src/analysis/measurement.ts';
import { ABOUT_SECTIONS } from '../../src/components/about-anchors.ts';
import { AboutBody, type AboutBodyProps, type DataAgeState } from '../../src/components/about-body.tsx';
import { V1_FUNNEL, type FunnelOptions } from '../../src/engine/peers.ts';
import nb from '../../src/messages/nb.json' with { type: 'json' };

const root = path.resolve(import.meta.dirname, '../..');
const KILDER = readFileSync(path.join(root, 'test/fixtures/about/kilder.html'), 'utf8');
const REPORT = readFileSync(path.join(root, LAYER_REPORT), 'utf8');
const KEY_FIGURES = readFileSync(path.join(root, 'docs/key-figures.md'), 'utf8');

const AGE: DataAgeState = {
  kind: 'read',
  filings: { from: new Date('2026-10-02T10:00:00Z'), to: new Date('2026-11-14T10:00:00Z') },
  documents: { from: new Date('2026-10-20T10:00:00Z'), to: new Date('2026-10-20T18:00:00Z') },
  dataset: 'demo',
};

const READ: AboutBodyProps = {
  dataAge: AGE,
  // An invented industry: the page writes whatever the register holds.
  coverage: { kind: 'read', industries: [{ code: '99.999', beskrivelse: 'Prøvebransje for testen' }] },
};

const render = (props: AboutBodyProps = READ) => renderToStaticMarkup(createElement(AboutBody, props));

/** The section with this id, as rendered. */
function section(html: string, id: string): string {
  const match = html.match(new RegExp(`<section aria-labelledby="${id}"[\\s\\S]*?</section>`));
  if (match === null) throw new Error(`no section ${id}`);
  return match[0];
}

const text = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const all = (html: string, pattern: RegExp) => [...html.matchAll(pattern)].map((match) => match[1]);

describe('Slik fungerer Peerless', () => {
  it('the contents list every section in order, each to its own h2', () => {
    const html = render();
    const nav = html.match(/<nav[\s\S]*?<\/nav>/)?.[0] ?? '';
    const ids = ABOUT_SECTIONS.map((entry) => entry.id);
    expect(ids).toEqual(['utvalg', 'ki', 'maling', 'begrensninger', 'kilder', 'dataalder']);
    expect(all(nav, /<a href="#([^"]+)"/g)).toEqual(ids);
    expect(all(nav, /<a href="#[^"]+"[^>]*>([^<]*)<\/a>/g)).toEqual(ABOUT_SECTIONS.map((entry) => nb[entry.title]));
    // Each section's h2 carries the id and the title its link names, in the same order.
    expect(all(html, /<section aria-labelledby="([^"]+)"/g)).toEqual(ids);
    expect(all(html, /<h2 id="([^"]+)" tabindex="-1"/g)).toEqual(ids);
    for (const entry of ABOUT_SECTIONS) {
      expect(section(html, entry.id), entry.id).toContain(
        `<h2 id="${entry.id}" tabindex="-1" class="m-0 mb-3 text-xl md:text-[22px]">${nb[entry.title]}</h2>`,
      );
    }
  });

  it('Kilder og lisens is as Story 5.4 left it', () => {
    expect(section(render(), 'kilder')).toBe(KILDER);
    expect(KILDER).toContain('<h2 id="kilder"');
    expect(KILDER).toContain('<p id="arsregnskap"');
  });

  it('the funnel says what the Sammenlignbare tab says', () => {
    const funnel = section(render(), 'utvalg');
    expect(all(funnel, /<h3[^>]*>([^<]*)<\/h3>/g)).toEqual([
      nb['peers.funnel.stage1'],
      nb['peers.funnel.stage2'],
      nb['peers.funnel.stage3'],
      nb['peers.funnel.stage4'],
      nb['peers.funnel.stage5'],
    ]);
    expect(funnel).toContain(nb['peers.funnel.segment.note']);
    // The tab's note and whole-band sentence, verbatim, while the committed report says both signals are off.
    expect(reportSaysBothOff(REPORT, V1_FUNNEL)).toBe(true);
    expect(funnel).toContain(`>${nb['peers.funnel.notApplied']}</p>`);
    expect(funnel).toContain(`>${nb['peers.funnel.wholeBand']}</p>`);
  });

  it.each([
    ['the text signal on', { textSignal: true, fingerprintSignal: false }],
    ['the fingerprint signal on', { textSignal: false, fingerprintSignal: true }],
  ] as const)('the funnel has neither sentence with %s', (_label, options: FunnelOptions) => {
    const on = section(render({ ...READ, funnel: options }), 'utvalg');
    expect(on).not.toContain(nb['peers.funnel.notApplied']);
    expect(on).not.toContain(nb['peers.funnel.wholeBand']);
    expect(reportSaysBothOff(REPORT, options)).toBe(false);
  });

  it('each measurement sentence has each figure in its own place', () => {
    // The values are written here by hand, with U+00A0 before "%" and "pp" as format.ts writes it,
    // so a swap of two placeholders in about-body.tsx fails although every figure is still on the page.
    const NB = ' ';
    const fill = (id: keyof typeof nb, vars: Readonly<Record<string, string>>) =>
      Object.entries(vars).reduce((sentence, [name, value]) => sentence.split(`{${name}}`).join(value), nb[id]);
    const expected: readonly (readonly [string, string])[] = [
      ['ki', fill('about.ai.rule', { grense: `3,0${NB}pp` })],
      ['ki', fill('about.ai.result', { presisjon: `+2,967${NB}pp`, dekning: `+1,422${NB}pp` })],
      ['maling', fill('about.measure.peers.set', { par: '900', selskaper: '30' })],
      ['maling', fill('about.measure.peers.industry', { presisjon: `36,6${NB}%` })],
      ['maling', fill('about.measure.peers.fingerprint', { presisjon: `36,6${NB}%`, dekning: `73,0${NB}%` })],
      ['maling', fill('about.measure.ocr.sample', { innleveringer: '20' })],
      ['maling', fill('about.measure.ocr.figures', { tall: '804', andel: `89,9${NB}%`, feil: '2' })],
      ['maling', fill('about.measure.ocr.reconciled', { avstemt: '17', innleveringer: '20' })],
      // Story 5.9, decision 1 as changed in its Spec Change Log (Meinich, 2026-12-11; FR-70, #115): the labeller sentence, character for character.
      [
        'maling',
        'Et utvalg av parene er merket av én person, bare ut fra selskapenes beskrivelse og nettside. For resten av parene følger merkingen av hvert selskaps viktigste inntektsmodell, som en språkmodell fylte ut og den samme personen gikk gjennom og godtok. For disse parene er klassifiseringen altså målt mot en annen språkmodells vurdering. Ingen annen person har merket settet, så merkingen er ikke kontrollert mot en annen persons vurdering.',
      ],
    ];
    expect(expected).toHaveLength(9);
    const html = render();
    for (const [id, sentence] of expected) {
      expect(sentence, sentence).not.toMatch(/{/);
      expect(section(html, id), sentence).toContain(`>${sentence}</p>`);
    }
  });

  it('the two test sentences stand verbatim', () => {
    const ai = section(render(), 'ki');
    // epics.md, Story 5.6, character for character.
    expect(ai).toContain(
      '>En automatisk test sjekker hver lagrede forklaring mot tallene Peerless har regnet ut. En tekst med et tall som ikke finnes i beregningen, kommer ikke gjennom testen og tas ikke med.</p>',
    );
    expect(ai).toContain(
      '>En annen automatisk test stopper en tekst som gir råd eller påstår årsaker, og den tas heller ikke med.</p>',
    );
    // FR-72: the rule is enforced by the test, not by instruction (Meinich, 2026-12-07), right after the figure test's sentence.
    expect(ai).toContain(
      'tas ikke med.</p><p class="m-0 mb-3" data-testid="about-not-instruction">Regelen håndheves av testen, ikke ved å be språkmodellen om å følge den.</p>',
    );
    // The classification is stored and chooses no peer; the model never calculates.
    expect(text(ai)).toContain(
      'Klassifiseringen er regnet ut og lagret for aksjeselskapene i bransjen, men i denne versjonen velger den ingen sammenlignbare selskaper.',
    );
    expect(text(ai)).toContain('Språkmodellen regner aldri ut noe.');
  });

  it('the limitations name the covered industry from the register', () => {
    const limits = section(render(), 'begrensninger');
    expect(all(limits, /<li[^>]*>([^<]*)<\/li>/g)).toEqual([
      nb['about.limits.vat'],
      nb['about.limits.costLines'],
      nb['about.limits.fte'],
      nb['about.limits.small'],
      'Peerless dekker foreløpig bare prøvebransje for testen (99.999).',
      nb['about.limits.calendar'],
    ]);
    const two = section(
      render({
        ...READ,
        coverage: {
          kind: 'read',
          industries: [
            { code: '11.111', beskrivelse: 'En' },
            { code: '22.222', beskrivelse: null },
          ],
        },
      }),
      'begrensninger',
    );
    expect(two).toContain('Peerless dekker foreløpig bare en (11.111) og 22.222.');
    expect(nb['about.limits.coverage']).toBe('Peerless dekker foreløpig bare {bransje}.');
  });

  it('the VAT limitation rests on docs/key-figures.md', () => {
    const known = KEY_FIGURES.split('## Known limitations')[1]?.split('\n## ')[0] ?? '';
    const bullets = known.split(/\r?\n/).filter((line) => line.startsWith('- **Receivable days are overstated by VAT.**'));
    expect(bullets).toHaveLength(1);
    // The bullet says "up to 25 %"; the page says a quarter, with no digit, and names the document by what it is, not its path.
    expect(bullets[0]).toContain('up to 25 %');
    expect(nb['about.limits.vat']).toContain('opptil en fjerdedel');
    expect(nb['about.limits.vat']).toContain('merverdiavgift');
    expect(nb['about.limits.vat']).toContain('dokumentasjonen av nøkkeltallene');
    expect(nb['about.limits.vat']).not.toMatch(/\p{N}/u);
    expect(section(render(), 'begrensninger')).toContain(`data-testid="about-limit-vat">${nb['about.limits.vat']}</li>`);
  });

  it('the front page promises no match basis', () => {
    expect(nb['front.steps.2.body']).toBe(
      'Sammenlignbare selskaper velges ut fra bransje, størrelse og hvordan regnskapet er ført. Du kan ta ut selskaper som ikke passer.',
    );
    expect(nb['front.steps.2.body']).not.toMatch(/begrunnelse|grunnlag/i);
  });
});

describe('the data age', () => {
  it('says when the filings and the documents were read, and which dataset is loaded', () => {
    const age = text(section(render(), 'dataalder'));
    expect(age).toContain(
      'Nøkkeltallene ble lest fra Brønnøysundregistrene mellom 2. okt. 2026 og 14. nov. 2026.',
    );
    // Both ends on the same day: one date.
    expect(age).toContain('Tallene fra årsregnskapene ble lest 20. okt. 2026.');
    expect(age).toContain(nb['about.age.dataset.demo']);
    expect(age).toContain(nb['about.age.notUpdated']);
    const full = text(section(render({ ...READ, dataAge: { ...AGE, dataset: 'full' } }), 'dataalder'));
    expect(full).toContain(nb['about.age.dataset.full']);
  });

  it('says that no data is loaded when no dataset is', () => {
    const age = text(
      section(render({ ...READ, dataAge: { kind: 'read', filings: null, documents: null, dataset: null } }), 'dataalder'),
    );
    expect(age).toBe(`${nb['about.age.title']} ${nb['about.age.none']}`);
  });

  it('shows the read dates it has when no dataset tag is loaded, and no dataset sentence', () => {
    // Rows loaded without the seed's register.dataset row (Story 5.6 review): the dates stand, «Ingen data er lastet.» does not.
    const age = text(section(render({ ...READ, dataAge: { ...AGE, documents: null, dataset: null } }), 'dataalder'));
    expect(age).toBe(
      `${nb['about.age.title']} Nøkkeltallene ble lest fra Brønnøysundregistrene mellom 2. okt. 2026 og 14. nov. 2026. ${nb['about.age.notUpdated']}`,
    );
  });

  it('says the figures could not be read when the read failed, in the data age and the coverage sentence', () => {
    const html = render({ dataAge: { kind: 'failed' }, coverage: { kind: 'failed' } });
    expect(text(section(html, 'dataalder'))).toBe(`${nb['about.age.title']} ${nb['about.age.failed']}`);
    expect(section(html, 'begrensninger')).toContain(`data-testid="about-limit-coverage">${nb['about.age.failed']}</li>`);
    expect(section(html, 'kilder')).toBe(KILDER);
  });
});
