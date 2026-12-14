import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kettleTrial, deliveryTrial, deliveryDrafts, windowTrial, revisionTrial, accessTrial } from '../src/controls.ts';
import { abbreviationTrial } from '../src/abbreviations.ts';
import { RAW_DOCS } from '../src/corpus.ts';
import { prepare, DOCS } from '../src/prepare.ts';
import { currentDocs } from '../src/freshness.ts';
import { PDF_QUESTION } from '../src/pdf-retrieval.ts';
import { answerQuestion, buildEngine, DEFAULT } from '../src/pipeline.ts';
import { ENGINE, isCorrect, factsIn, pipelineRun } from '../src/experiments.ts';
import { QUESTIONS } from '../src/questions.ts';
import { liveQuestion } from '../src/live.ts';

test('родственные редакции сохраняют одно изменившееся число при обратном порядке загрузки', () => {
  const r = revisionTrial();
  assert.deepEqual(r, revisionTrial(true));
  assert.equal(r.pair.jaccard.toFixed(4), '0.9178');
  assert.equal(r.duplicates.length, 1);
  assert.equal(r.duplicates[0].kept, 'ret-normal');
  assert.match(r.items[0].answer, /до 20 дней/);
  assert.match(r.items[1].answer, /до 60 дней/);
  assert.deepEqual(r.items.map((x) => x.id), ['ret-defect-v2#1', 'ret-defect-v3#1']);
});

test('смена прав или даты сохраняет запись, конфликт версий закрывает группу, повтор не стирает правило', () => {
  const v2 = RAW_DOCS[1];
  for (const delta of [
    { access: 'senior' as const }, { validFrom: '2026-01-01' }, { validUntil: '2027-01-01' },
    { version: 3 }, { group: 'separate' },
  ]) {
    const r = prepare([...RAW_DOCS, { ...v2, id: 'duplicate', ...delta }]);
    assert.ok(r.docs.some((d) => d.id === 'duplicate'));
  }
  const conflict = { ...v2, id: 'third', raw: v2.raw.replace('до 20 дней', 'до 21 дня') };
  const docs = prepare([...RAW_DOCS, conflict, { ...v2, id: 'fourth', version: 4, validFrom: '2026-12-01' }]).docs;
  for (const order of [docs, docs.toReversed()]) {
    assert.equal(currentDocs(order, '2026-11-10').some((d) => d.group === v2.group), false);
    const selected = currentDocs(order, '2026-12-01').find((d) => d.group === v2.group);
    assert.equal(selected?.id, 'fourth');
    assert.match(selected!.text, /30 дней с момента получения без проверки качества/);
  }
  assert.throws(() => prepare([v2, v2]), /идентификатора/);
  const expired = DOCS.map((d) => d.id === v2.id ? { ...d, validUntil: '2026-11-10' } :
    d.id === 'ret-defect-v1' ? { ...d, validUntil: undefined } : d);
  assert.equal(currentDocs(expired, '2026-11-10').some((d) => d.group === v2.group), false);
});

test('дата и права до отбора, закрытая новая версия исключает и замещённый документ, и чужую категорию', async () => {
  const rows = accessTrial();
  assert.deepEqual(rows, accessTrial(true));
  assert.deepEqual(rows.map((r) => r.source), [
    'ret-defect-v1#1', 'ret-defect-v1#1', null, 'ret-defect-v2#1', null, 'ret-defect-v2#1',
  ]);
  assert.match(rows[0].answer, /14 дней/);
  for (const row of [rows[2], rows[4]]) {
    assert.equal(row.refused, true);
    assert.doesNotMatch(row.answer, /\d|ret-defect/);
  }
  assert.match(rows[5].answer, /30 дней/);
  const engine = buildEngine(DOCS.map((d) => d.id === 'ret-defect-v2' ? { ...d, access: 'senior' } : d));
  const t = await liveQuestion(engine, QUESTIONS[0].q, 'all', async () => assert.fail('запрещённый вызов'));
  assert.equal(t.live.status, 'empty-context');
  assert.deepEqual(t.sources, []);
  assert.deepEqual(answerQuestion(engine, 'сколько дней?', { ...DEFAULT, requiredGroup: 'ret-defect' }).hits, []);
});

test('по двум запросам о хранении крупной техники общий текст не подменяет отсутствующую таблицу', async () => {
  for (const q of [PDF_QUESTION, 'Покупатель просит продлить хранение холодильника']) {
    const t = answerQuestion(ENGINE, q);
    assert.equal(t.refused, true);
    assert.equal(t.supported, null);
    assert.deepEqual(t.context, []);
    assert.equal((await liveQuestion(ENGINE, q, 'all', async () => assert.fail('нет источника'))).support, null);
  }
  assert.match(answerQuestion(ENGINE, 'Сколько дней заказ хранится в пункте выдачи?').answer, /5 дней/);
});

test('перекрытие, карантин и состав выигранных вопросов проверяются отдельно', () => {
  const { cut, rows } = windowTrial();
  assert.equal(cut[0], 'ненадлежащего качества в течение 30 дней с момента получения без');
  assert.match(cut[1], /^проверки качества/);
  assert.deepEqual(rows, [
    { quarantine: false, plain: 28, overlap: 29, gain: ['q17', 'c08', 'c10'], loss: ['q16', 'c07'] },
    { quarantine: true, plain: 29, overlap: 29, gain: ['q17', 'c10'], loss: ['q16', 'c07'] },
  ]);
});

test('чайник различает потерю источника, потерю нужного раздела, отказ шаблона и неверное действие', () => {
  const rows = kettleTrial();
  assert.deepEqual(rows.map((x) => [x.first, x.rerank, x.document, x.evidence, x.supported]), [
    [2, 1, true, true, true], [10, 5, true, false, null], [null, null, false, false, null],
    [10, 5, true, true, null], [10, 5, true, true, true],
  ]);
  assert.match(rows[4].answer, /Деньги.+7 дней/);
  assert.equal(isCorrect(QUESTIONS[0], rows[4].answer, false), false);
  assert.equal(pipelineRun().filter((r) => r.factInCtx).length, 35);
});

test('различаем контрольные числа, знак, единицы, ссылки и слова', () => {
  for (const text of ['130 дней', '1,30 дней', '−30 дней', '1 030 дней', '30 днейки', '30 часов', '30 рабочих дней'])
    assert.equal(isCorrect(QUESTIONS[0], text, false), false, text);
  assert.equal(factsIn('30 дней [1].', QUESTIONS[0].facts), true);
  assert.equal(isCorrect(QUESTIONS[0], '30 дней [1].', false), false);
  assert.equal(factsIn('130%', ['30%']), false);
  assert.equal(factsIn('3000,50 рублей', ['3000']), false);
  assert.equal(factsIn('3000%', ['3000']), false);
  assert.equal(isCorrect(QUESTIONS[4], 'Доставка [3000].', false), false);
  assert.equal(factsIn('Всё возвращается бонусами.', ['бонусный счёт|возвращается бонусами']), true);
});

test('q22, отрицание и полезный пересказ проходят через настоящий обработчик живого ответа без сети', async () => {
  const r = deliveryTrial();
  assert.deepEqual(r.lexical, { falseAccept: 1, falseBlock: 1 });
  assert.deepEqual(r.strict, { falseAccept: 0, falseBlock: 1 });
  assert.deepEqual(r.rows.map((x) => [x.key, +x.share.toFixed(2), x.status]), [
    [true, 1, 'accepted'], [false, 1, 'review'], [true, 0.67, 'unsupported'], [true, 0.2, 'unsupported'],
  ]);
  for (const [i, { text, source }] of deliveryDrafts.entries()) {
    const t = await liveQuestion(ENGINE, QUESTIONS[21].q, 'all', async () => JSON.stringify({ claims: [{ text, source }] }));
    assert.equal(t.live.status, r.rows[i].status);
    assert.equal(t.live.refused, i !== 0);
    if (i !== 0) assert.ok(!t.live.answer.includes('Казахстан'));
  }
});

test('словарь меняет первый результат ПВЗ и создаёт ответы на двусмысленный запрос', () => {
  const { n, bge, nomic, rows } = abbreviationTrial();
  assert.deepEqual([n, bge, nomic], [58, 4, 47]);
  assert.deepEqual(rows.map((r) => [r.before.rank, r.after.rank]), [[null, 1], [1, 1], [1, 1], [1, 1], [null, null]]);
  assert.equal(rows[0].before.count, 0);
  assert.equal(rows[0].after.top, 'delivery-pickup-v2#1');
  assert.equal(rows[4].before.count, 0);
  assert.equal(rows[4].after.count, 2);
  assert.equal(rows[4].after.top, 'gift-cards#2');
});
