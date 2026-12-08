// What .github/workflows/ci.yml must keep (Story 5.7). The workflow is read
// as text and cut into its steps at the step list's indentation; no YAML
// library is added for it.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.resolve(import.meta.dirname, '..');
const workflow = readFileSync(path.join(root, '.github/workflows/ci.yml'), 'utf8').replaceAll('\r\n', '\n');

type Step = { readonly name: string; readonly text: string };

/** The job's steps, each from its `      - ` line to the next. */
function steps(text: string): Step[] {
  const blocks = text.split(/\n(?= {6}- )/).filter((block) => block.startsWith('      - '));
  return blocks.map((block) => ({ name: /\bname: (.+)/.exec(block)?.[1]?.trim() ?? '', text: block }));
}

const all = steps(workflow);
const seedSteps = all.filter((step) => /\brun: pnpm seed\s*$/m.test(step.text) || /\brun: .*scripts\/no-egress.*pnpm seed\s*$/m.test(step.text));

describe('the CI workflow', () => {
  it('has its steps cut out', () => {
    expect(all.length).toBeGreaterThan(10);
  });

  // Story 5.7, decision 6: a seed load that slows down fails CI (deferred-work.md, the defaultAnalysis entry).
  it('both seed steps carry timeout-minutes 6', () => {
    expect(seedSteps).toHaveLength(2);
    for (const step of seedSteps) expect(step.text).toMatch(/^ {8}timeout-minutes: 6$/m);
  });

  it('compares the seed state after the second load with the first', () => {
    const names = all.map((step) => step.name);
    const first = names.indexOf('Seed state after the first load');
    const second = names.indexOf('Seed state after the second load, compared with the first');
    expect(first).toBeGreaterThan(names.indexOf(seedSteps[0]?.name ?? ''));
    expect(second).toBeGreaterThan(names.indexOf(seedSteps[1]?.name ?? ''));
    expect(all[first]?.text).toContain('node scripts/seed-state.ts "$RUNNER_TEMP/seed-state-1.json"');
    expect(all[second]?.text).toContain(
      'node scripts/seed-state.ts --compare "$RUNNER_TEMP/seed-state-1.json" "$RUNNER_TEMP/seed-state-2.json"',
    );
  });
});
