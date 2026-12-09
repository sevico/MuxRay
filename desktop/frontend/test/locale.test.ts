import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { englishMessages } from '../src/messages.en.ts';

function literalMessages(expression: ts.Expression | undefined): string[] {
  if (!expression) return [];
  if (ts.isStringLiteralLike(expression)) return [expression.text];
  if (ts.isConditionalExpression(expression)) {
    return [...literalMessages(expression.whenTrue), ...literalMessages(expression.whenFalse)];
  }
  return [];
}

test('literal Chinese interface messages have English translations', () => {
  const src = fileURLToPath(new URL('../src/', import.meta.url));
  const missing: string[] = [];
  let checked = 0;
  for (const relative of readdirSync(src, { encoding: 'utf8', recursive: true }).sort()) {
    if (!/\.tsx?$/.test(relative)) continue;
    const file = path.join(src, relative);
    const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
    function visit(node: ts.Node): void {
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 't') {
        for (const message of literalMessages(node.arguments[0])) {
          if (!/\p{Script=Han}/u.test(message)) continue;
          checked++;
          if (!Object.hasOwn(englishMessages, message) || !englishMessages[message].trim()) {
            const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
            missing.push(`${relative}:${line} ${JSON.stringify(message)}`);
          }
        }
      }
      ts.forEachChild(node, visit);
    }
    visit(source);
  }
  assert.ok(checked > 0, 'no literal interface messages were checked');
  assert.deepEqual(missing, [], 'missing English translations');
});

test('English translations use the same placeholder names as their source', () => {
  const placeholders = (message: string) => [...new Set([...message.matchAll(/\{(\w+)\}/g)].map(match => match[1]))].sort();
  for (const [source, english] of Object.entries(englishMessages)) {
    assert.deepEqual(placeholders(english), placeholders(source), `placeholder mismatch for ${JSON.stringify(source)}`);
  }
});
