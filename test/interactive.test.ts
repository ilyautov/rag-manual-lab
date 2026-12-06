import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createContext, runInContext } from 'node:vm';
import { bm25Search, buildIndex } from '../src/bm25.ts';
import { rrf } from '../src/hybrid.ts';

function openInteractive(query: string) {
  const html = readFileSync(new URL('../interactive/index.html', import.meta.url), 'utf8');
  const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
  assert.ok(script);
  let onInput: (() => void) | undefined;
  const input = { value: query, addEventListener(event: string, handler: () => void) {
    assert.equal(event, 'input');
    onInput = handler;
  } };
  const status = { textContent: '' };
  const terms = { textContent: '' };
  const table = { hidden: false };
  const body = { innerHTML: '' };
  const elements = new Map<string, unknown>([['q', input], ['results-status', status], ['terms', terms], ['tbl', table]]);
  const document = {
    getElementById(id: string) { assert.ok(elements.has(id)); return elements.get(id); },
    querySelector(selector: string) { assert.equal(selector, '#tbl tbody'); return body; },
  };
  const context = createContext({ document, input });
  runInContext(script, context);
  const evaluate = (code: string) => runInContext(code, context);
  function type(value: string) {
    input.value = value;
    assert.ok(onInput);
    onInput();
  }
  return { evaluate, input, status, table, body, type };
}

test('браузерный опыт учитывает повторы термов и сводит только ранги из списков', () => {
  const { evaluate, input, body } = openInteractive('доставка');
  const { docs, lists } = evaluate('({ docs: DOCS, lists: score(input.value) })');
  const corpus = (docs as [string, string][]).map(([id, text]) => ({ id, text }));
  const expected = bm25Search(buildIndex(corpus), input.value, corpus.length);
  assert.equal(expected.length, 1);
  assert.equal(lists.lex.length, expected.length);
  assert.equal(lists.lex[0].id, expected[0].id);
  assert.ok(Math.abs(lists.lex[0].s - expected[0].score) < 1e-9);
  const fused = rrf([lists.lex, lists.vec]);
  assert.equal(JSON.stringify(lists.fused), JSON.stringify(fused.map(({ id, score }) => ({ id, s: score }))));
  assert.match(body.innerHTML, /<tr class="top">.*delivery-courier-v2#1/);
});

test('без совпадений браузер не присваивает оценки RRF и убирает старые результаты', () => {
  const { evaluate, status, table, body, type } = openInteractive('доставка');
  assert.equal(status.textContent, '');
  assert.equal(table.hidden, false);
  for (const value of ['', '   ', 'жжжжжж']) {
    type(value);
    const { lex, vec, fused } = evaluate('score(input.value)');
    assert.equal(lex.length, 0);
    assert.equal(vec.length, 0);
    assert.equal(fused.length, 0);
    assert.equal(table.hidden, true);
    assert.equal(body.innerHTML, '');
    assert.match(status.textContent, value.trim() ? /Совпадений нет/ : /Введите запрос/);
  }
  type('возврат уцененного товара');
  assert.equal(status.textContent, '');
  assert.equal(table.hidden, false);
  assert.match(body.innerHTML, /<tr class="top">.*ret-markdown#2/);
});

test('браузер показывает кандидата, даже если его нашёл только один поиск', () => {
  const { evaluate, body } = openInteractive('уце');
  const { lex, vec, fused } = evaluate('score(input.value)');
  assert.equal(lex.length, 0);
  assert.ok(vec.length > 0);
  assert.ok(vec.every(({ s }: { s: number }) => s > 0));
  assert.equal(fused.length, vec.length);
  assert.match(body.innerHTML, /<td class="num">0\.00<\/td>/);

  // Отдельно проверяем отрисовку при пустом списке 3-грамм.
  evaluate(`score = () => ({
    qt: ['доставка'], lex: [{ id: 'delivery-courier-v2#1', s: 2 }],
    vec: [], fused: [{ id: 'delivery-courier-v2#1', s: 1 / 61 }],
  }); render();`);
  assert.match(body.innerHTML, /<tr class="top">.*delivery-courier-v2#1/);
  assert.match(body.innerHTML, /<td class="num">0\.000<\/td>/);
});
