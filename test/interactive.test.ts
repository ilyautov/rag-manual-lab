import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { bm25Search, buildIndex } from '../src/bm25.ts';
import { rrf } from '../src/hybrid.ts';

test('браузерный опыт учитывает повторы термов и сводит только ранги из списков', () => {
  const html = readFileSync(new URL('../interactive/index.html', import.meta.url), 'utf8');
  const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
  assert.ok(script);
  const input = { value: 'доставка', addEventListener: () => {} };
  const table = { innerHTML: '' };
  const doc = { getElementById: () => input, querySelector: () => table };
  const { docs, lists } = runInNewContext(script + '\n({ docs: DOCS, lists: score(input.value) })', { document: doc, input });
  const corpus = (docs as [string, string][]).map(([id, text]) => ({ id, text }));
  const expected = bm25Search(buildIndex(corpus), input.value, corpus.length);
  assert.equal(expected.length, 1);
  assert.equal(lists.lex.length, expected.length);
  assert.equal(lists.lex[0].id, expected[0].id);
  assert.ok(Math.abs(lists.lex[0].s - expected[0].score) < 1e-9);
  const fused = rrf([lists.lex, lists.vec]);
  assert.equal(JSON.stringify(lists.fused), JSON.stringify(fused.map(({ id, score }) => ({ id, s: score }))));
  assert.match(table.innerHTML, /delivery-courier-v2#1/);
});
