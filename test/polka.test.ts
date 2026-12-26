import { test } from 'node:test';
import assert from 'node:assert/strict';
import { audit, variants, cacheTrial } from '../labs/polka/checks.ts';
import { replay } from '../labs/polka/dialogues.ts';
import { compare, items, queries } from '../labs/search/bench.ts';
import { buildEngine } from '../src/pipeline.ts';
import { runHoldout } from '../src/holdout.ts';

test('Одинаковая реплика, три режима и одна проблема на диалог', () => {
  const a = replay('last'),
    b = replay('manual'),
    c = replay('clarify');
  assert.deepEqual(
    [a, b, c].map((x) => [x.total, x.ok, x.direct, x.wrong, x.needed, x.extra, x.missed, x.validRefusals]),
    [
      [8, 3, 1, 5, 0, 0, 0, 1],
      [8, 6, 5, 2, 0, 0, 0, 0],
      [8, 7, 5, 1, 1, 0, 0, 0],
    ],
  );
  assert.equal(c.rows[3].second, 'answer');
  assert.equal(c.rows[5].first, 'handoff');
  assert.equal(c.rows[7].loss, 'лишнее обещание');
  assert.match(c.rows[7].answer, /249 рублей/);
});
test('Сроки хранения зависят от даты, деньги требуют своего основания', () => {
  const { rows } = replay('clarify');
  assert.deepEqual(
    [0, 4, 6].map((i) => rows[i].cited),
    ['delivery-pickup-v2#1', 'delivery-pickup-v1#1', 'ret-defect-v2#2'],
  );
  assert.ok(!rows[4].candidates?.includes('delivery-pickup-v2#1'));
});
test('Слова пропускают потерю условия, проверка диапазона задерживает лишнюю ссылку', () => {
  assert.deepEqual(
    variants.map((x) => x.base),
    [true, true, true, false, false],
  );
  assert.deepEqual(
    variants.map((x) => x.strict.ok),
    [true, false, false, false, false],
  );
  assert.deepEqual(
    variants.map((x) => +x.share.toFixed(2)),
    [1, 1, 0.93, 1, 0.93],
  );
  assert.ok(variants[1].strict.claims[0].missing.includes('пломбы'));
});
test('Каждое предложение и каждая ссылка должны пройти проверку', () => {
  const c = buildEngine().byId,
    context = [c.get('ret-normal#1')!, c.get('ret-normal#2')!];
  const s = variants[0].text;
  for (const x of [
    '',
    '[1].',
    s + ' Лишнее.',
    s.replace('[1]', '[1] [2]'),
    s.replace('[1]', '[x]'),
    s.replace('пломбы', ''),
  ])
    assert.equal(audit(x, context).ok, false);
});
test('Обратный маршрут и отзыв прав исключают повторную выдачу', () => {
  const t = cacheTrial();
  assert.deepEqual(t.base, { hits: 4, falseHits: 3, missed: 1 });
  assert.deepEqual(t.checked, { hits: 1, falseHits: 0, missed: 1 });
  assert.deepEqual(
    t.rows.filter((x) => x.checked).map((x) => x.name),
    ['регистр'],
  );
});
test('Снимок BGE-M3, контрольные ранги и средние', () => {
  assert.equal(items.length, 58);
  assert.equal(queries.length, 12);
  const runs = compare();
  assert.deepEqual(
    runs.map((r) => [r.recall * 12, +r.mrr.toFixed(3)]),
    [
      [9, 0.75],
      [9, 0.715],
      [11, 0.882],
    ],
  );
  assert.deepEqual(
    runs.map((r) => r.ranks.slice(3, 6).map((x) => x.rank)),
    [
      [0, 0, 0],
      [50, 30, 31],
      [4, 1, 3],
    ],
  );
  assert.ok(runs.every((r) => r.medianMs > 0 && r.indexMs > 0));
});
test('Пороги дают одинаковый итог при разных потерях', () => {
  const results = [0.4, 0.6].map((t) => runHoldout(t).rows.map((r) => r.result));
  assert.deepEqual(
    results.map((r) => [r.length, r.filter((x) => x === 'ok').length, r[3], r[4]]),
    [
      [10, 5, 'ok', 'false-answer'],
      [10, 5, 'false-refusal', 'ok'],
    ],
  );
});
