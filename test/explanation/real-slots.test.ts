// Every slot of a real analysis meets the figure test (review R5): demo A's
// and B's default analyses, computed from the committed seed
// (test/explain/seed-analysis.ts), each slot in a template of its own. A
// slot whose text is not what decision 12's table reads for its value would
// refuse here, so a change to what the page writes for a unit is caught
// before a stored explanation is withheld for it.
import { describe, expect, it } from 'vitest';
import { defaultAnalysis } from '../../src/analysis/explanation-payload.ts';
import { DEMO_COMPANIES } from '../../src/demo-companies.ts';
import { figureTest } from '../../src/explanation/figure-test.ts';
import { seedInput } from '../explain/seed-analysis.ts';
import { narrow } from '../narrow.ts';
import { storedRow } from './figure-fixture.ts';

const [A, B] = DEMO_COMPANIES;

function analysisOf(orgnr: string) {
  const input = seedInput(orgnr);
  return narrow(defaultAnalysis(input.funnel, input.filing, input.candidates), 'analysis', orgnr).analysis;
}

/** A template holding one slot: «bedre enn» before a placement slot, as parseTemplate requires. */
const templateFor = (id: string) => (id.endsWith('.plassering') ? `Selskapet gjør det bedre enn {{${id}}}.` : `Se {{${id}}}.`);

describe('every slot of a real analysis passes the figure test', () => {
  it.each([
    // 34 since Story 4.3b: its third strength, andre, is past the payload's cap of two, with its five slots.
    ['demo A', A.orgnr, 34],
    ['demo B', B.orgnr, 24],
  ])('%s: each of its slots in a template of its own', (_label, orgnr, count) => {
    const analysis = analysisOf(orgnr);
    expect(analysis.slots).toHaveLength(count);
    const refused = analysis.slots
      .map((slot) => ({ id: slot.id, result: figureTest(storedRow(templateFor(slot.id), analysis), analysis, 'demo') }))
      .filter((entry) => entry.result.kind !== 'pass');
    expect(refused).toEqual([]);
  });
});
