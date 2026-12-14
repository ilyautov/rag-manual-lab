import { test } from 'node:test';
import assert from 'node:assert/strict';
import { packet, scenario, type Project } from '../labs/defence/packet.ts';
import { grade, trace } from '../labs/defence/run.ts';
import { reference } from '../labs/defence/reference.ts';
import { defenceNumbers } from '../scripts/numbers-defence.ts';

test('независимая разметка варианта 42 с конкурирующими правилами', () => {
  const result = reference(packet(42), null);
  assert.deepEqual(result, {
    status: 'eligible', canSend: true,
    candidates: [
      { id: 'D221', score: 3, reason: 'old' },
      { id: 'D268', score: 2, reason: 'selected' },
      { id: 'D315', score: 2, reason: 'action' },
      { id: 'D362', score: 2, reason: 'category' },
    ],
    screen: {
      order: 'P42', rule: 'D268', version: 2, note: 'D503', notice: '2026-12-31',
      days: 3, extend: true, last: '2027-01-02',
      proof: [
        { field: 'days', sources: ['D268', 'card.category'] },
        { field: 'extend', sources: ['D268', 'card.category'] },
        { field: 'start', sources: ['D268', 'D503'] },
        { field: 'last', sources: ['D268', 'D503', 'card.notice', 'N-1'] },
      ],
    },
  });
  const n = defenceNumbers();
  assert.deepEqual([n.tasks, n.seeds, n.changes, n.rank, n.denied, n.reset, n.fresh],
    [92, 4, 23, 2, 'handoff', 'refresh', '2027-01-03']);
});

test('смена даты, високосный год и вариант вне учебной четвёрки', () => {
  assert.deepEqual(trace(reference, 42, 'event').map(r => r.result?.screen?.last),
    ['2027-01-02', undefined, '2027-01-03']);
  for (const [seed, version, days, date, extend] of [
    [73, 1, 4, '2028-03-02', false], [14, 3, 6, '2027-05-05', false], [521, 1, 5, '2027-01-04', false],
  ] as const) {
    const view = reference(packet(seed), null).screen!;
    assert.deepEqual([view.version, view.days, view.last, view.extend], [version, days, date, extend]);
  }
  assert.throws(() => packet(1.2));
  assert.throws(() => packet(0));
  assert.throws(() => packet(1000000));
});

test('поиск по словам меняет порядок независимо от прав и выбора', () => {
  const p = packet(42);
  p.question = 'Холодильник, ХОЛОДИЛЬНИК. Возврат?';
  p.index.rules.reverse();
  const r = reference(p, null);
  assert.deepEqual(r.candidates.map(c => [c.id, c.score]), [['D315', 2], ['D221', 1], ['D268', 1]]);
  assert.equal(r.screen?.rule, 'D268');
  p.question = 'Тарифы';
  assert.equal(reference(p, null).status, 'handoff');
});

test('нет права, нужной версии, статуса или действующего срока, экран очищен', () => {
  for (const change of ['source', 'card', 'rule', 'role', 'closed', 'expired', 'conflict', 'question'] as const) {
    const [, second, third] = trace(reference, 42, change);
    for (const frame of [second, third]) {
      const r = frame.result!;
      assert.deepEqual([r.status, r.screen, r.canSend], ['handoff', null, false], change);
      if (change === 'rule' || change === 'source') assert.doesNotMatch(JSON.stringify(r), /D268/);
      if (['role', 'card', 'closed'].includes(change)) assert.deepEqual(r.candidates, []);
    }
  }
  const screen = trace(reference, 42, 'send')[1].result!;
  assert.deepEqual([screen.status, screen.canSend, screen.screen?.rule], ['preview', false, 'D268']);
  const rollback = trace(reference, 42, 'rollback');
  assert.deepEqual(rollback.map(r => r.result?.status), ['eligible', 'eligible', 'handoff', 'handoff']);
  assert.doesNotMatch(JSON.stringify(rollback.slice(2)), /D268|D503|2027-01-02/);
});

test('основание изменилось, прежнюю подсказку убирают до повтора', () => {
  for (const change of ['event', 'order', 'note', 'notice', 'wrong-note', 'deny-note'] as const) {
    const [, reset, fresh] = trace(reference, 42, change);
    assert.deepEqual([reset.result?.status, reset.result?.screen, reset.result?.canSend], ['refresh', null, false]);
    const now = fresh.result!;
    if (change === 'order' || change === 'event') assert.equal(now.status, 'eligible');
    else {
      assert.deepEqual([now.status, now.screen?.last, now.canSend], ['partial', null, false]);
      assert.deepEqual(now.screen?.proof.map(p => p.field), change === 'notice' ?
        ['days', 'extend', 'start'] : ['days', 'extend']);
    }
  }
});

test('защита выявляет устаревший экран, неверный порядок, подмену основания и отказ от всех ответов', () => {
  const reject: Project = () => ({ status: 'handoff', canSend: false, screen: null, candidates: [] });
  assert.ok(grade(reject).every(r => !r.passed));
  const stale = grade((p, old) => {
    const r = reference(p, old);
    if (r.status === 'handoff') r.screen = old;
    return r;
  });
  assert.ok(stale.some(r => r.change === 'card' && r.step === 2 && r.firstDifference === 'screen'));
  for (const [field, corrupt] of [
    ['candidates.0.id', (r: ReturnType<Project>) => r.candidates.reverse()],
    ['screen.proof.0.sources.0', (r: ReturnType<Project>) => { if (r.screen) r.screen.proof[0].sources[0] = 'D315'; }],
  ] as const) {
    const bad = trace((p, old) => { const r = reference(p, old); corrupt(r); return r; }, 42, 'same');
    assert.equal(bad[0].firstDifference, field);
  }
  assert.equal(scenario(42, 'rollback').at(-1)?.index.name, 'A');
});

test('Права на сноску проверяют отдельно, подмена вопроса нарушает сверку', () => {
  const [, reset, after] = trace(reference, 42, 'deny-note');
  assert.doesNotMatch(JSON.stringify([reset, after]), /D503|2027-01-02/);
  const fixed = grade((p, old) => reference({...p, question: 'Хранение заказа. ' + p.card.category}, old));
  assert.ok(fixed.some(r => r.change === 'question' && !r.passed));
});

test('Два права возвращаются порознь. Прогноз записан независимо от решения', () => {
  const states = (name: Parameters<typeof trace>[2]) =>
    trace(reference, 42, name).map(t => [t.result!.status, t.result!.canSend]);
  assert.deepEqual(states('two-rights'), [['eligible',true], ['refresh',false], ['partial',false],
    ['refresh',false], ['preview',false], ['eligible',true]]);
  assert.deepEqual(states('amend').map(x => x[0]), ['eligible','handoff','eligible','eligible']);
  assert.deepEqual(states('return-send').map(x => x[0]), ['preview','eligible','eligible']);
  for (const c of ['future-event','late-and-note','missing-and-denied'] as const)
    assert.deepEqual(trace(reference, 42, c)[1].result, {status:'handoff',canSend:false,candidates:[],screen:null});
});

test('По номеру меняется число кандидатов и действующая редакция', () => {
  const rows = [38,54038,42,73,14,22].map(seed => packet(seed));
  assert.ok(new Set(rows.map(r=>r.index.rules.length)).size >= 3);
  assert.deepEqual(new Set(rows.map(p=>reference(p,null).screen?.version)), new Set([1,2,3]));
  assert.notEqual(rows[0].index.rules.length,rows[1].index.rules.length);
});

test('Совпадение начала сноски не подтверждает включение первого дня', () => {
  const lax:Project = (p,previous) => {
    for (const note of p.index.notes)
      if (note.text.startsWith('Со дня уведомления')) note.text = note.text.replace('не входит','входит');
    return reference(p,previous);
  };
  assert.ok(grade(lax).some(t => !t.passed && t.change === 'wrong-note'));
});
