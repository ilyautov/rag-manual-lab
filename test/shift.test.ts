/** Ручные решения из главы 40 сверяем с порядком и событиями пункта выдачи. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { type Rule, type Packet, type Display, noteText } from '../labs/defence/packet.ts';
import { reference } from '../labs/defence/reference.ts';

function desk(): Packet {
  const rule: Rule = { id: 'Р1', title: 'Хранение заказа холодильник', action: 'storage',
    category: 'холодильник', version: 1, effective: '2028-01-01', days: 5, extend: false, note: 'С1' };
  const rules: Rule[] = [
    rule, { ...rule, id: 'Р2', title: 'Хранение холодильник', version: 2,
      effective: '2028-02-28', days: 3, extend: true, note: 'С2' },
    { ...rule, id: 'Р3', title: 'Возврат заказа холодильник', action: 'return', days: 6, note: 'С3' },
    { ...rule, id: 'Р4', title: 'Хранение заказа холодильник', version: 3,
      effective: '2028-03-01', days: 7, note: 'С4' },
  ];
  return {
    question: 'Хранение заказа. Холодильник. Когда забрать? Можно продлить?',
    role: 'operator', today: '2028-02-29',
    card: { id: 'М17', ready: true, notice: '2028-02-28', category: 'холодильник' },
    rights: { card: true, send: true, denied: [] },
    register: rules.map(({ id, action, category, version, effective }) => ({ id, action, category, version, effective })),
    index: { name: 'А', rules, notes: rules.map(r => ({ id: r.note, text: r.action === 'storage' ? noteText : 'Со дня покупки.' })) },
  };
}

test('Защита руководителя. Високосный год, конкуренты, новое событие и очистка', () => {
  const p = desk();
  const initial = reference(p, null);
  assert.deepEqual(initial.candidates.map(c => [c.id, c.score, c.reason]),
    [['Р1', 3, 'old'], ['Р4', 3, 'future'], ['Р2', 2, 'selected'], ['Р3', 2, 'action']]);
  assert.deepEqual([initial.status, initial.screen?.last, initial.screen?.extend, initial.screen?.note],
    ['eligible', '2028-03-01', true, 'С2']);
  p.card.notice = '2028-02-29';
  const clear = reference(p, initial.screen);
  assert.deepEqual([clear.status, clear.screen, clear.canSend], ['refresh', null, false]);
  assert.equal(reference(p, clear.screen).screen?.last, '2028-03-02');
  p.index.rules = p.index.rules.filter(r => r.id !== 'Р2');
  assert.equal(reference(p, null).status, 'handoff');
});

test('Защита руководителя. Две независимые ветки возврата прав и откат', () => {
  for (const sendFirst of [true, false]) {
    const p = desk();
    let prev: Display | null = null;
    const show = () => {
      const r = reference(p, prev);
      prev = r.screen;
      return [r.status, r.screen?.note, r.screen?.last, r.canSend];
    };
    const reset = ['refresh', undefined, undefined, false];
    const partial = ['partial', null, null, false];
    const full = ['eligible', 'С2', '2028-03-01', true];
    assert.deepEqual(show(), full);
    p.rights = { card: true, send: false, denied: ['С2'] };
    assert.deepEqual(show(), reset);
    assert.deepEqual(show(), partial);
    if (sendFirst) {
      p.rights.send = true;
      assert.deepEqual(show(), partial);
      p.rights.denied = [];
      assert.deepEqual(show(), reset);
      assert.deepEqual(show(), full);
    } else {
      p.rights.denied = [];
      assert.deepEqual(show(), reset);
      assert.deepEqual(show(), ['preview', 'С2', '2028-03-01', false]);
      p.rights.send = true;
      assert.deepEqual(show(), full);
    }
    p.index.name = 'Б';
    p.index.rules.reverse();
    assert.deepEqual(show(), full);
    p.rights.denied = ['Р2'];
    assert.deepEqual(show(), ['handoff', undefined, undefined, false]);
    p.index.rules.reverse();
    p.index.name = 'А';
    assert.deepEqual(show(), ['handoff', undefined, undefined, false]);
  }
});
