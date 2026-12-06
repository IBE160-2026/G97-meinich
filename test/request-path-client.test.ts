// The request path reads only through readerSql() (Story 4.2, decision 8):
// loadSubject, loadCandidates, (Story 4.4) loadExplanation and (Story 5.6)
// loadDataAge take an optional client so the seed loader or a database test
// can pass its transaction, and nothing under src/app or src/components
// passes one. Found with the TypeScript parser, so a call split over lines
// or reached through a namespace import is still seen.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const root = process.cwd();

/** The parameters each function takes before its optional client. */
const BEFORE_CLIENT: Readonly<Record<string, number>> = { loadSubject: 1, loadCandidates: 3, loadExplanation: 1, loadDataAge: 0 };

function sources(dir: string): string[] {
  return readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const relative = path.join(dir, entry.name);
    if (entry.isDirectory()) return sources(relative);
    return /\.tsx?$/.test(entry.name) ? [relative] : [];
  });
}

type Call = { readonly name: string; readonly args: number };

/** Every call of loadSubject, loadCandidates or loadExplanation in `text`, by name (plain or through a property), with its argument count. */
function calls(file: string, text: string): Call[] {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const found: Call[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node)) {
      const callee = node.expression;
      const name = ts.isIdentifier(callee) ? callee.text : ts.isPropertyAccessExpression(callee) ? callee.name.text : null;
      if (name !== null && name in BEFORE_CLIENT) found.push({ name, args: node.arguments.length });
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

/** The calls that pass a client: more arguments than the function takes before it. */
const passingAClient = (found: readonly Call[]) => found.filter((call) => call.args > (BEFORE_CLIENT[call.name] ?? Infinity));

describe('the request path passes no client to loadSubject, loadCandidates, loadExplanation or loadDataAge', () => {
  it('the probe sees a client passed, plainly, through a namespace and over lines', () => {
    const probe = [
      'loadSubject(orgnr, tx);',
      'server.loadCandidates(orgnr, code, year, tx);',
      'loadCandidates(\n  orgnr,\n  code,\n  year,\n  sql,\n);',
      'loadSubject(orgnr);',
      'loadCandidates(orgnr, code, year);',
      'loadExplanation(orgnr, tx);',
      'loadExplanation(orgnr);',
      'loadDataAge(tx);',
      'loadDataAge();',
    ].join('\n');
    expect(passingAClient(calls('probe.ts', probe))).toEqual([
      { name: 'loadSubject', args: 2 },
      { name: 'loadCandidates', args: 4 },
      { name: 'loadCandidates', args: 4 },
      { name: 'loadExplanation', args: 2 },
      { name: 'loadDataAge', args: 1 },
    ]);
  });

  it('no file under src/app or src/components passes one', () => {
    const files = [...sources(path.join('src', 'app')), ...sources(path.join('src', 'components'))];
    expect(files.length).toBeGreaterThan(20);
    const found = files.flatMap((file) => passingAClient(calls(file, readFileSync(path.join(root, file), 'utf8'))).map((call) => `${file}: ${call.name}`));
    expect(found).toEqual([]);
  });

  it('the request path’s own reads call each without a client', () => {
    // src/server/analysis.ts's lookups are what src/app reaches: they must not pass one either.
    const file = path.join('src', 'server', 'analysis.ts');
    const found = calls(file, readFileSync(path.join(root, file), 'utf8'));
    expect(found.map((call) => call.name).sort()).toEqual(['loadCandidates', 'loadExplanation', 'loadSubject']);
    expect(passingAClient(found)).toEqual([]);
  });
});
