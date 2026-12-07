import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ENGINE, factsIn } from '../src/experiments.ts';
import { HOLDOUT } from '../src/holdout-cases.ts';
import { gradeHoldout, runHoldout } from '../src/holdout.ts';
import { allowedChunks, DEFAULT } from '../src/pipeline.ts';
import { QUESTIONS } from '../src/questions.ts';

test('отложенные вопросы отделены от настройки, у эталонов есть доступные источники', () => {
  const ids = new Set(QUESTIONS.map(({ id }) => id));
  const questions = new Set(QUESTIONS.map(({ q }) => q));
  for (const item of HOLDOUT) {
    assert.ok(!ids.has(item.id), item.id);
    assert.ok(!questions.has(item.question), item.id);
    ids.add(item.id);
    questions.add(item.question);
    if (item.expected.kind === 'refuse') continue;

    const cfg = { ...DEFAULT, asOf: item.asOf ?? DEFAULT.asOf };
    const available = allowedChunks(ENGINE, cfg);
    const chunks = item.expected.chunks.map((id) => {
      assert.ok(available.has(id), id);
      return ENGINE.byId.get(id)!.body;
    });
    assert.ok(factsIn(chunks.join(' '), item.expected.facts), item.id);
  }
});

test('оценка различает поиск, контекст, отказ, ошибку ответа и неверную ссылку', () => {
  const { item, trace, result } = runHoldout().rows.find(({ item }) => item.id === 'h01')!;
  assert.equal(result, 'ok');
  assert.equal(gradeHoldout(item, { ...trace, hits: [] }), 'search');
  assert.equal(gradeHoldout(item, { ...trace, context: [] }), 'context');
  assert.equal(gradeHoldout(item, { ...trace, refused: true }), 'false-refusal');
  assert.equal(gradeHoldout(item, { ...trace, answer: 'Курьерская доставка бесплатная [1].' }), 'answer');
  assert.equal(gradeHoldout(item, { ...trace, answer: trace.answer.replace('[1]', '[2]') }), 'answer');
});

test('проверка учитывает дату, отказ и попадание закрытого источника в выдачу', () => {
  const { rows } = runHoldout();
  const dated = rows.find(({ item }) => item.id === 'h07')!;
  assert.equal(dated.result, 'ok');
  assert.ok(dated.trace.context.some(({ docId }) => docId === 'delivery-pickup-v2'));
  assert.ok(!dated.trace.hits.some(({ id }) => id.startsWith('delivery-pickup-v1#')));

  const refusal = rows.find(({ item }) => item.id === 'h06')!;
  assert.equal(refusal.result, 'ok');
  assert.equal(gradeHoldout(refusal.item, dated.trace), 'false-answer');

  const restricted = rows.find(({ item }) => item.id === 'h08')!;
  assert.equal(restricted.result, 'ok');
  const leaked = { id: 'senior-compensation#1', score: 1 };
  assert.equal(gradeHoldout(restricted.item, { ...restricted.trace, hits: [leaked] }), 'access');
});
