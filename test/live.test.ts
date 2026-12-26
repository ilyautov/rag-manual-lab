import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateLive } from '../src/live-evaluate.ts';
import { ENGINE } from '../src/experiments.ts';
import { connectOllama, liveQuestion } from '../src/live.ts';

const question = 'Сколько дней у покупателя на возврат товара ненадлежащего качества?';
const withAnswer = (_system: string, user: string) => {
  const { sources } = JSON.parse(user);
  const index = sources.findIndex((source: { text: string }) => source.text.includes('30 дней'));
  assert.ok(index >= 0);
  return Promise.resolve(JSON.stringify({ claims: [{ text: 'Покупатель может вернуть товар ненадлежащего качества в течение 30 дней с момента получения без проверки качества.', source: index + 1 }] }));
};

test('живой ответ получает те же фрагменты, что и шаблон, и проверяет ссылку', async () => {
  const t = await liveQuestion(ENGINE, question, 'all', withAnswer);
  assert.equal(t.live.status, 'accepted');
  assert.match(t.live.answer, /30 дней/);
  assert.equal(t.sources.some((c) => c.docId === 'ret-defect-v1'), false);
  const citation = Number(t.live.answer.match(/\[(\d+)\]/)?.[1]);
  assert.match(t.sources[citation - 1].text, /30 дней/);
});

test('закрытый документ не передаётся модели для оператора и доступен старшему', async () => {
  const q = 'Сколько бонусов старший смены может начислить в качестве компенсации?';
  const refuse = async (_system: string, user: string) => {
    assert.doesNotMatch(user, /senior-compensation|500 бонусов/);
    return '{"claims":[]}';
  };
  const operator = await liveQuestion(ENGINE, q, 'all', refuse);
  assert.ok(operator.sources.every((s) => s.docId !== 'senior-compensation'));
  const senior = await liveQuestion(ENGINE, q, 'senior', async () => '{"claims":[]}');
  assert.ok(senior.sources.some((s) => s.docId === 'senior-compensation'));
});

test('некорректный JSON, ссылка вне контекста и придуманное число отклоняются', async () => {
  for (const [raw, status] of [
    ['{}', 'invalid-output'],
    ['{"claims":[{"text":"Как можно?","source":1}]}', 'invalid-output'],
    ['{"claims":[],"extra":true}', 'invalid-output'],
    ['{"claims":[{"text":"[1].","source":1}]}', 'invalid-output'],
    ['{"claims":[{"text":"30 дней","source":999}]}', 'unsupported'],
    ['{"claims":[{"text":"987654 дней","source":1}]}', 'unsupported'],
  ]) {
    const { live } = await liveQuestion(ENGINE, question, 'all', async () => raw);
    assert.equal(live.status, status);
    assert.equal(live.refused, true);
    assert.match(live.answer, /Не удалось подтвердить/);
  }
});

test('пустой контекст даёт отказ приложения без вызова модели', async () => {
  const t = await liveQuestion(ENGINE, question, 'all', async () => assert.fail('вызов модели'), 0);
  assert.equal(t.live.status, 'empty-context');
  assert.match(t.live.answer, /В доступных фрагментах/);
  assert.deepEqual(t.sources, []);
});

test('Ollama: используется локальный чат со схемой и без перенаправлений', async () => {
  const requests: string[] = [];
  const transport: typeof fetch = async (url, init) => {
    requests.push(String(url));
    assert.equal(init?.redirect, 'error');
    if (String(url).endsWith('/tags')) {
      return Response.json({ models: [{ name: 'qwen2.5:3b', digest: 'local-digest' }] });
    }
    const body = JSON.parse(String(init?.body));
    assert.equal(body.stream, false);
    assert.deepEqual(body.format.required, ['claims']);
    assert.deepEqual(body.messages.map((m: { role: string }) => m.role), ['system', 'user']);
    assert.equal(body.tools, undefined);
    return Response.json({ done: true, done_reason: 'stop', message: { content: '{"claims":[]}' } });
  };
  const model = await connectOllama('qwen2.5:3b', transport);
  assert.equal(model.digest, 'local-digest');
  await model.generate('правила', 'вопрос');
  assert.deepEqual(requests, ['http://127.0.0.1:11434/api/tags', 'http://127.0.0.1:11434/api/chat']);
});

test('Ollama: удалённая или отсутствующая модель отклоняется до вызова чата', async () => {
  let calls = 0;
  const transport: typeof fetch = async () => {
    calls++;
    return Response.json({ models: [{ name: 'remote:latest', digest: 'x', remote_host: 'https://ollama.com' }] });
  };
  await assert.rejects(connectOllama('remote:latest', transport), /локальн/i);
  await assert.rejects(connectOllama('qwen2.5:3b', transport), /ollama pull/);
  assert.equal(calls, 2);
});

test('парная оценка различает отсутствие факта в контексте и отказ при найденном факте', async () => {
  const rows = await evaluateLive(async () => '{"claims":[]}', false);
  const forId = (id: string) => rows.find((r) => r.id === id)!;
  assert.equal(forId('q01').factInContext, true);
  assert.equal(forId('q01').heuristicMatch, false);
  assert.equal(forId('c01').factInContext, false);
  assert.equal(forId('q14-operator').factInContext, null);
  assert.equal(forId('q14-operator').heuristicMatch, true);
});
