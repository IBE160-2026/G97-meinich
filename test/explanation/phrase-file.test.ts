// Every phrase is in one file (Story 4.3a; FR-54, Boundaries):
// src/explanation/phrase-test.ts holds no phrase. Read with the TypeScript
// compiler, every string literal in it (import and export paths aside),
// every template literal part and every regex literal holds no letter; in a
// regex, the escapes \p{…}, \P{…} and a backslash with one letter (\s, \u)
// and its flags are not read, since they name a character class, never a
// word.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const PHRASE_TEST = path.join(import.meta.dirname, '../../src/explanation/phrase-test.ts');
const LETTER = /\p{L}/u;
const CLASS_ESCAPE = /\\[pP]\{[^}]*\}|\\[A-Za-z]/gu;

type Literal = { readonly kind: string; readonly text: string };

/** Every literal of `source` that could hold a phrase, and what it holds. */
function literalsOf(source: string): Literal[] {
  const file = ts.createSourceFile('phrase-test.ts', source, ts.ScriptTarget.Latest, true);
  const found: Literal[] = [];
  const visit = (node: ts.Node) => {
    const parent = node.parent;
    const isPath = ts.isStringLiteral(node) && parent !== undefined && (ts.isImportDeclaration(parent) || ts.isExportDeclaration(parent));
    if (ts.isStringLiteral(node) && !isPath) found.push({ kind: 'string', text: node.text });
    if (ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) {
      found.push({ kind: 'template', text: node.text });
    }
    if (ts.isRegularExpressionLiteral(node)) {
      const body = node.text.slice(1, node.text.lastIndexOf('/'));
      found.push({ kind: 'regex', text: body.replace(CLASS_ESCAPE, '') });
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

describe('phrase-test.ts holds no phrase', () => {
  it('no string, template or regex literal in phrase-test.ts holds a letter, import paths aside', () => {
    const literals = literalsOf(readFileSync(PHRASE_TEST, 'utf8'));
    expect(literals.length).toBeGreaterThan(20);
    expect(literals.filter((literal) => LETTER.test(literal.text))).toEqual([]);
  });

  it('the reader sees a phrase in each kind of literal, and passes import paths and class escapes', () => {
    const probe = [
      "import { x } from './phrases.ts';",
      "export { y } from './phrases.ts';",
      "const a = 'bør';",
      'const b = `må ${a}`;',
      'const c = /derfor/iu;',
      'const d = /(?<![\\p{L}\\p{N}])\\s+/u;',
      "const e = '';",
    ].join('\n');
    const withLetter = literalsOf(probe).filter((literal) => LETTER.test(literal.text));
    expect(withLetter).toEqual([
      { kind: 'string', text: 'bør' },
      { kind: 'template', text: 'må ' },
      { kind: 'regex', text: 'derfor' },
    ]);
  });
});
