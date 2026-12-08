// The model key and the SDK stay in batch step 2 (Story 2.6; AD-7, AD-19). The
// request path cannot call a model when no file it can reach names the SDK.
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = process.cwd();
const CLIENT = path.join('scripts', 'classify', 'model-client.ts');

function sources(dir: string): string[] {
  return readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const relative = path.join(dir, entry.name);
    if (entry.isDirectory()) return sources(relative);
    return /\.tsx?$/.test(entry.name) ? [relative] : [];
  });
}
const read = (file: string) => readFileSync(path.join(root, file), 'utf8');

describe('the model key', () => {
  it('is named only in the model client', () => {
    const naming = [...sources('src'), ...sources('scripts')].filter((file) => read(file).includes('ANTHROPIC_API_KEY'));
    expect(naming).toEqual([CLIENT]);
  });

  it('the SDK is imported only by the model client', () => {
    const importing = [...sources('src'), ...sources('scripts')].filter((file) => read(file).includes('@anthropic-ai/sdk'));
    expect(importing).toEqual([CLIENT]);
  });

  it('nothing in the request path names a model host or batch step 2 (classify, explain)', () => {
    const files = sources('src');
    // The walk reaches the request path: its one database client is among the files read.
    expect(files).toContain(path.join('src', 'server', 'db.ts'));
    for (const file of files) {
      const text = read(file);
      expect(text, file).not.toMatch(/api\.anthropic\.com|scripts\/(classify|explain)/);
    }
  });
});

// Story 5.7 (FR-73): `pnpm seed:full` never calls a model and needs no key. Its import graph, followed through
// relative imports and through the scripts it runs (`path.join(root, 'scripts', '<name>.ts')`), names no model
// client, no SDK, no key and no batch step 2 that calls a model (scripts/classify, scripts/explain).
describe('pnpm seed:full', () => {
  /** Every file reached from `start`: relative static and dynamic imports, and scripts run by path. */
  function graph(start: string): string[] {
    const seen = new Set<string>();
    const queue = [start];
    while (queue.length > 0) {
      const file = queue.shift() ?? '';
      if (seen.has(file)) continue;
      seen.add(file);
      const text = read(file);
      const relative = [...text.matchAll(/(?:from|import)\s*\(?\s*'(\.{1,2}\/[^']+\.tsx?)'/g)].map((m) => path.join(path.dirname(file), m[1] ?? ''));
      const scripts = [...text.matchAll(/'scripts',\s*'([\w-]+\.ts)'/g)].map((m) => path.join('scripts', m[1] ?? ''));
      queue.push(...relative, ...scripts);
    }
    return [...seen].sort();
  }

  it('its import graph names no model client, scripts/classify or scripts/explain', () => {
    const files = graph(path.join('scripts', 'seed-full.ts'));
    // The graph reaches the steps it wraps: step 1's runner, derive, the seed loader and the explanation dump.
    for (const step of ['run-ingest.ts', 'derive.ts', 'seed-load.ts', 'seed-export.ts', 'dump-explanations.ts']) {
      expect(files).toContain(path.join('scripts', step));
    }
    for (const file of files) {
      expect(file, file).not.toMatch(/^scripts[\/](classify|explain)[\/]/);
      expect(read(file), file).not.toMatch(/model-client|@anthropic-ai\/sdk|ANTHROPIC_API_KEY|api\.anthropic\.com|scripts\/(classify|explain)\//);
    }
  });

  it('package.json runs it as scripts/seed-full.ts and nothing else', () => {
    const scripts = (JSON.parse(read('package.json')) as { scripts: Record<string, string> }).scripts;
    expect(scripts['seed:full']).toBe('node scripts/seed-full.ts');
  });
});
