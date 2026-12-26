import assert from 'node:assert/strict';
import test from 'node:test';
import { rrf } from '../src/hybrid.ts';

test('взвешенный RRF меняет вклад канала, прежний режим сохраняет равные веса', () => {
  const hits = (ids: string[]) => ids.map((id) => ({ id, score: 1 }));
  const lists = [hits(['description']), hits(['rule', 'faq', 'other', 'description'])];
  assert.equal(rrf(lists)[0].id, 'description');
  assert.equal(rrf(lists, 60, [0.04, 1])[0].id, 'rule');
  assert.deepEqual(rrf(lists, 60, [1, 1]), rrf(lists));
  assert.throws(() => rrf(lists, 60, [1]), RangeError);
});

test('дополнительный поиск находит именно недостающее доказательство', async () => {
  const { evidenceExperiment } = await import('../src/evidence.ts');
  const result = evidenceExperiment();
  assert.equal(result.single.steps.length, 1);
  assert.deepEqual(result.single.missing, ['refund']);
  assert.equal(result.single.steps[0].candidates.indexOf('bonus#3') + 1, 10);
  assert.equal(result.split.steps.length, 2);
  assert.deepEqual(result.split.missing, []);
  assert.equal(result.adaptive.steps.length, 2);
  assert.deepEqual(result.adaptive.steps[1].requested, ['refund']);
  assert.deepEqual(result.adaptive.missing, []);
  assert.deepEqual(result.adaptive.context.map((c) => c.id), ['ret-markdown#2', 'bonus#3']);
  assert.ok(result.adaptive.tokens <= result.budget);
});

test('повторный поиск ограничен, контекст без нужных фрагментов остаётся неполным', async () => {
  const { evidenceExperiment } = await import('../src/evidence.ts');
  const { adaptive } = evidenceExperiment(0);
  assert.equal(adaptive.steps.length, 2);
  assert.deepEqual(adaptive.context, []);
  assert.deepEqual(adaptive.missing, ['return', 'refund']);
});

test('повторный поиск пропускается, если начальный контекст содержит оба доказательства', async () => {
  const { evidenceExperiment } = await import('../src/evidence.ts');
  const { adaptive } = evidenceExperiment(undefined, 'Можно ли вернуть уценённый товар? Бонусный счёт: куда возвращаются бонусы при возврате?');
  assert.equal(adaptive.steps.length, 1);
  assert.deepEqual(adaptive.missing, []);
});

test('таблица из PDF сохраняет связь заголовка столбца, срока и сноски', async () => {
  const { pickupRows, splitPdfPages } = await import('../src/pdf-retrieval.ts');
  const pages = splitPdfPages('Обложка\f\nКатегория       Срок хранения     Продление\nОбычный заказ   5 дней            Один раз\nКрупная техника  2 дня [1]         Нет\n\n[1] Со дня уведомления.\n\f\f');
  assert.deepEqual(pages.map(({ number }) => number), [1, 2, 3]);
  assert.deepEqual(pickupRows(pages[1]), [
    { page: 2, category: 'Обычный заказ', period: '5 дней', extension: 'Один раз', note: null },
    { page: 2, category: 'Крупная техника', period: '2 дня', extension: 'Нет', note: 'Со дня уведомления.' },
  ]);
  assert.deepEqual(pickupRows({ number: 1, text: 'Категория Срок хранения Продление\nКрупная техника 2 дня Нет' }), []);
});

test('обработка результата визуального поиска различает отказ и некорректный ответ', async () => {
  const { visualPageEvidence } = await import('../src/pdf-retrieval.ts');
  assert.equal(visualPageEvidence('{"relevant":false,"evidence":""}').status, 'irrelevant');
  assert.equal(visualPageEvidence('{"relevant":true,"evidence":" 2 дня, без продления " }').evidence, '2 дня, без продления');
  assert.equal(visualPageEvidence('{"relevant":true,"evidence":""}').status, 'invalid');
});

test('визуальный запрос передаёт изображение и свои настройки в локальную Ollama', async () => {
  const { connectOllama } = await import('../src/live.ts');
  const { VISUAL_FORMAT } = await import('../src/pdf-retrieval.ts');
  const mockFetch: typeof fetch = async (url, init) => {
    if (String(url).endsWith('/tags')) return Response.json({ models: [{ name: 'qwen3-vl:4b', digest: 'visual' }] });
    const body = JSON.parse(String(init?.body));
    assert.equal(body.think, false);
    assert.equal(body.options.num_predict, 768);
    assert.deepEqual(body.format, VISUAL_FORMAT);
    assert.deepEqual(body.messages[1].images, ['aW1hZ2U=']);
    return Response.json({ done: true, done_reason: 'stop', message: { content: '{"relevant":false,"evidence":""}' } });
  };
  const { generate } = await connectOllama('qwen3-vl:4b', mockFetch);
  await generate('Правила', 'Вопрос', { images: ['aW1hZ2U='], format: VISUAL_FORMAT, think: false, maxTokens: 768 });
});
