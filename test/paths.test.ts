import test from 'node:test';
import assert from 'node:assert/strict';
import { encode, lateExperiment } from '../labs/paths/late.ts';
import { facts, hopsExperiment, verify, walk } from '../labs/paths/hops.ts';
import { buildGraph, graphExperiment, tickets } from '../labs/paths/graph.ts';
import { agentExperiment, runAgent } from '../labs/paths/agent.ts';
import { auditChange, conflictExperiment, decide, records } from '../labs/paths/conflict.ts';
import { createStore, lifecycleExperiment } from '../labs/paths/lifecycle.ts';
import { pathNumbers } from '../labs/paths/numbers.ts';

test('глава 22: сигнал заголовка пропадает при смешивании тарифов и при нулевом весе', () => {
  const [a, b] = lateExperiment().rows;
  assert.equal(a.early.score, b.early.score);
  assert.ok(b.late.score > a.late.score);
  assert.ok(Math.abs(a.mixed.score - b.mixed.score) < 1e-12);
  assert.ok(b.heading.score - a.heading.score > b.late.score - a.late.score);
  for (const r of lateExperiment(0).rows) assert.equal(r.late.score, r.early.score);
  const { control } = pathNumbers();
  assert.deepEqual([control.lateA, control.lateB, control.mixedA], ['0,522', '0,696', '0,656']);
  assert.deepEqual(pathNumbers().late, {
    a: { early: '0,577', late: '0,556', heading: '0,471', mixed: '0,642' },
    b: { early: '0,577', late: '0,667', heading: '0,707', mixed: '0,642' },
    dim: '8', tokens: '4', light: '0,192', term: '0,481', diff: '0,111', headerDiff: '0,236',
  });
});

test('глава 22: диапазон не разрезает слово и содержит токены', () => {
  assert.throws(() => encode('Луч', { start: 1, end: 3 }, ['луч']), /внутри/);
  assert.throws(() => encode('Луч ', { start: 3, end: 4 }, ['луч']), /Пустой/);
  assert.throws(() => lateExperiment(-1), RangeError);
});

test('глава 23: источник не заменяет проверку связи, пробел и развилка останавливают поиск', () => {
  const { full, broken, fork, valid } = hopsExperiment();
  assert.equal(full.hours, '36');
  assert.equal(walk('Клён').hours, '12');
  assert.equal(valid, false);
  assert.ok(verify('Ива', full.proof, facts));
  assert.ok(!verify('Ива', full.proof, facts.slice(1)));
  assert.ok(!verify('Ива', [...full.proof.slice(0, 2), { ...full.proof[2], value: '12' }], facts));
  assert.deepEqual([broken.status, broken.hours, fork.status, fork.hours], ['gap', null, 'ambiguous', null]);
  assert.deepEqual(pathNumbers().hops, { hours: '36', calls: '3', chain: 'D1, M1, B',
    partial: '1', stopped: '2', matches: '2' });
});

test('глава 24: общий симптом соединяет стойки, новый мост меняет сводку', () => {
  const g = graphExperiment();
  assert.deepEqual(g.local, [{ desk: 'Ива', issue: 'код', target: 'Липа', via: ['C1', 'C2'], to: ['C3'] }]);
  assert.deepEqual(g.compact.summary.map(r => r.issue), ['код', 'пломба']);
  assert.deepEqual(g.bridge.summary.map(r => r.issue), ['код']);
  assert.deepEqual(g.equal.summary.map(r => r.issue), ['код', 'пломба']);
  assert.equal(pathNumbers().control.equal, '6');
  assert.equal(pathNumbers().control.equalTopics, 'код, пломба');
  assert.deepEqual(pathNumbers().graph, { input: '8', total: '7', target: 'Липа', via: 'C1, C2',
    end: 'C3', compact: '5', groups: '2', full: '7', topics: '4', top: '3', second: '2',
    bridge: '4', joined: '1', extended: '8' });
});

test('глава 24: конфликтующие дубликаты и совпадение названий разных типов', () => {
  assert.throws(() => buildGraph([...tickets, { ...tickets[0], desk: 'Дуб' }]), /номером/);
  const graph = buildGraph([{ id: 'X', desk: 'код', issue: 'экран' }, tickets[0]]);
  assert.equal(graph.global(1).reports.length, 2);
  assert.deepEqual(graph.local('Ива'), []);
  assert.equal(graph.global(0).covered, 0);
});

test('глава 25: маршрут меняется после промаха, последний вызов не начинает тратить лишнее', () => {
  const r = agentExperiment();
  assert.equal(r.alias.hours, r.direct.hours);
  assert.deepEqual(r.alias.trace.map(t => t.action), ['zone', 'alias', 'zone', 'tariff', 'hours']);
  assert.equal(r.short.hours, null);
  assert.equal(r.short.trace.at(-1)?.action, 'tariff');
  assert.deepEqual(pathNumbers().agent, {
    direct: { calls: '3', spent: '5', reason: 'answer' }, alias: { calls: '5', spent: '7', reason: 'answer' },
    short: { calls: '4', spent: '5', reason: 'budget' }, repeat: { calls: '1', spent: '1', reason: 'repeat' },
    premature: { calls: '0', spent: '0', reason: 'unproven' }, ask: { calls: '2', spent: '2', reason: 'ask' },
    gap: { calls: '2', spent: '3', reason: 'gap' },
  });
});

test('глава 25: отказ от неподтверждённого ответа и неизвестных действий, предел вызовов', () => {
  assert.equal(runAgent({ calls: 0 }).spent, 0);
  assert.equal(runAgent({ calls: 2 }).reason, 'budget');
  assert.equal(runAgent({ propose: () => 'export' }).reason, 'invalid');
  assert.equal(runAgent({ propose: () => 'alias' }).reason, 'invalid');
  assert.equal(runAgent({ propose: s => { s.proof.push(facts[0], facts[2], facts[5]); return 'finish'; } }).reason, 'unproven');
  assert.equal(runAgent({ rows: facts.concat(facts[0]) }).reason, 'conflict');
  assert.equal(runAgent({ desk: '' }).reason, 'ask');
  assert.equal(agentExperiment().handoff.reason, 'handoff');
  assert.throws(() => runAgent({ calls: NaN }), RangeError);
});

test('глава 26: включаем левую границу обеих дат, конфликт не решает порядок записей', () => {
  assert.equal(decide(10, 13, 'lead').hours, '36');
  assert.equal(decide(10, 14, 'lead').hours, '48');
  assert.equal(decide(9, 14, 'lead').hours, '36');
  assert.equal(decide(12, 14, 'lead', records.toReversed()).hours, '48');
  const c = conflictExperiment();
  assert.equal(c.conflict.status, 'conflict');
  assert.equal(c.conflict.hours, null);
  assert.deepEqual(pathNumbers().rules, { initial: '36', corrected: '48', past: '36', fallback: '36', dispute: 'B2, B3' });
});

test('глава 26: проверка архива различает смену ссылки и изменение срока', () => {
  assert.deepEqual(auditChange().map(c => c.change), ['source', 'hours', 'hours', 'same']);
  assert.deepEqual(pathNumbers().audit, {
    P1: { then: 'B', now: 'B1', oldHours: '36', newHours: '36' },
    P2: { then: 'B', now: 'B2', oldHours: '36', newHours: '48' },
    P3: { then: 'B', now: 'B2', oldHours: '36', newHours: '48' },
    P4: { then: 'B2', now: 'B2', oldHours: '48', newHours: '48' },
  });
});

test('глава 26: закрытый переход, закрытая редакция и пробел снаружи неразличимы', () => {
  const { blocked, denied } = conflictExperiment();
  assert.deepEqual(blocked, denied);
  assert.deepEqual(denied, { status: 'unavailable', hours: null, sources: [] });
  assert.deepEqual(denied, decide(12, 14, 'operator', records.filter(r => r.source !== 'B2')));
});

test('глава 27: отзыв действует до уборки, повтор, старая запись и удаление проверяются порознь', () => {
  const r = lifecycleExperiment();
  assert.equal(r.before, true);
  assert.equal(r.during, false);
  assert.deepEqual(r.rebuilt, { operator: false, lead: true });
  assert.deepEqual([r.late, r.replay, r.deleted, r.duplicate], [false, false, false, false]);
  assert.deepEqual(r.removed, ['chunk', 'vector', 'edge', 'report', 'cache']);
  assert.deepEqual(r.remaining, ['tariff']);
  assert.deepEqual(pathNumbers().life, { retained: '6', removed: '5', purged: '3', repeated: '0', left: '1' });
});

test('глава 27: отложенная уборка сохраняет новую запись, устаревшая задача её не замещает', () => {
  const s = createStore();
  const event = { source: 'X', generation: 1, access: 'operator' } as const;
  s.apply(event);
  const old = s.prepare('cache', ['X']);
  assert.ok(s.publish(old));
  s.apply({ ...event, generation: 2 });
  assert.equal(s.read('cache', 'lead'), false);
  assert.ok(s.publish(s.prepare('cache', ['X'])));
  assert.ok(!s.publish(old));
  assert.deepEqual(s.sweep(), []);
  assert.ok(s.read('cache', 'operator'));
  assert.throws(() => s.apply({ ...event, generation: 2, access: 'deleted' }), /одного поколения/);
  s.apply({ ...event, generation: 3, access: 'deleted' });
  assert.ok(!s.apply(event));
  assert.throws(() => s.prepare('cache', ['X']), /Нет источника/);
  assert.ok(!s.publish(s.prepare('empty', [])));
});
