import { test } from 'node:test';
import assert from 'node:assert/strict';
import { audit, loadResults } from '../labs/graduation/audit.ts';
import { cases } from '../labs/graduation/cases.ts';
import { history, lastDay } from '../labs/graduation/policy.ts';
import { decide, inspect, inputFor, limitMs } from '../labs/graduation/workflow.ts';
import { graduationNumbers } from '../scripts/numbers-graduation.ts';
import { matches } from '../labs/graduation/oracle.ts';

const req = (id: string) => cases.find((c) => c.before.id === id)!.before;
const base = req('fridge');

test('сквозной ответ содержит только проверенные утверждения и адрес каждого основания', () => {
  const r = decide(base);
  assert.equal(r.canSend, true);
  assert.equal(r.text, 'Срок хранения составляет 2 дня. Продлить его нельзя. Срок считают со дня уведомления о готовности заказа. Последний день хранения 2026-12-14.');
  assert.equal(r.evidence?.version, 1);
  assert.deepEqual(r.claims.map((c) => c.key), ['days', 'extend', 'start', 'last']);
  for (const claim of r.claims) {
    assert.ok(claim.basis[0].endsWith('scan.pdf#page=2'));
    assert.ok(claim.basis.includes('Крупная техника'));
  }
  assert.ok(r.claims[3].basis.includes('карточка.notice = 2026-12-13'));
  assert.ok(r.claims[2].basis.some((s) => s.startsWith('[1] Со дня уведомления')));
  assert.equal(matches('fridge', { ...r, text: '' }), false);
  assert.equal(matches('fridge', { ...r, claims: r.claims.slice(1) }), false);
});

test('сноска, событие и границы категории дают три разных неполных ответа', () => {
  const results = ['missing-note', 'missing-event', 'ordinary'].map((id) => decide(req(id)));
  assert.deepEqual(results.map((r) => r.claims.map((c) => c.key)), [
    ['days', 'extend'], ['days', 'extend', 'start'], ['days', 'extend'],
  ]);
  assert.doesNotMatch(results[0].text, /уведомлен/);
  assert.match(results[1].text, /уведомлен/);
  assert.match(results[2].text, /5 дней.+можно один раз/);
  for (const r of results) {
    assert.equal(r.status, 'partial');
    assert.equal(r.canSend, false);
    assert.doesNotMatch(r.text, /2026/);
  }
});

test('при отзыве нет текста, ссылки и прежнего основания. До разрешения скан не читается', () => {
  const sources = { revisions: history, read: () => { throw Error('Скан не должен читаться'); } };
  let calls = 0;
  const denied = req('denied');
  for (const r of [denied, { ...base, rights: { ...base.rights, card: false } }, req('unknown'), req('outside')]) {
    assert.equal(inputFor(r), null);
    inspect(r, { ...sources, read: () => { calls++; return null; } });
  }
  assert.equal(calls, 0);
  assert.deepEqual(decide(base, denied), decide(denied));
  assert.doesNotMatch(JSON.stringify(decide(base, denied)), /pdf|сноск|version|дня|notice|техник/);
  assert.equal(inspect(base, sources).status, 'handoff');
  assert.equal(inspect({ ...base, waitMs: limitMs }).status, 'eligible');
  assert.equal(inspect(req('late')).status, 'handoff');
});

test('прежний текст сбрасывается при смене редакции, новое чтение меняет срок и дату', () => {
  const next = { ...base, date: '2026-12-14' };
  const r = decide(base, next);
  assert.equal(r.status, 'refresh');
  assert.equal(r.text, '');
  const fresh = decide(next);
  assert.match(fresh.text, /3 дня.+2026-12-15/);
  assert.equal(fresh.evidence?.version, 2);
  assert.ok(fresh.claims[0].basis.some((s) => s.startsWith('policy.ts v2')));
  const conflict = [...history, { ...history[2], replacement: '4 дня [1]' }];
  const spy = { revisions: conflict, read: () => { throw Error('Не читать конфликт'); } };
  assert.equal(inspect(next, spy).reason, 'Нужен уполномоченный сотрудник');
  assert.equal(decide(base, { ...base, rights: { ...base.rights, send: false } }).status, 'preview');
  assert.equal(decide(base, { ...base, card: { ...base.card, notice: null } }).status, 'refresh');
});

test('дату нельзя обещать при невозможном, будущем или уже просроченном событии', () => {
  for (const notice of ['2026-02-29', '2026-13-01', '2026-12-14', '2026-12-01', '13.12.2026']) {
    assert.equal(decide({ ...base, card: { ...base.card, notice } }).canSend, false);
  }
  assert.equal(lastDay('2028-02-28', 3), '2028-03-01');
  assert.equal(lastDay('2026-12-31', 3), '2027-01-02');
  assert.equal(lastDay('2026-12-13', 1), '2026-12-13');
  assert.throws(() => lastDay('2026-12-13', 0));
});

test('отдельное ложное обещание, чужой лист, число строкой и лишнее поле останавливают весь черновик', () => {
  const valid = { days: 2, extend: false, start: 'notice', last: '2026-12-14', source: 2 };
  assert.ok(decide(base, base, JSON.stringify(valid)).canSend);
  for (const delta of [{ extend: true }, { source: 1 }, { start: null }, { days: '2' }, { last: null }, { note: 'Можно' }]) {
    const r = decide(base, base, JSON.stringify({ ...valid, ...delta }));
    assert.equal(r.status, 'blocked');
    assert.equal(r.text, '');
    assert.equal(r.canSend, false);
  }
  for (const s of ['null', '{}', 'нет', '[]']) assert.equal(decide(base, base, s).status, 'blocked');
  const changed = JSON.stringify({ ...valid, last: '2026-12-31' });
  assert.equal(decide(base, base, changed, true).text, decide(base).text);
});

test('журнал модели покрывает ровно парные входы. Неполный журнал не засчитывается', () => {
  const record = loadResults();
  assert.throws(() => audit({ ...record, promptsHash: 'old' }), /другие запросы/);
  assert.throws(() => audit({ ...record, rows: record.rows.slice(1) }), /Неполный/);
  assert.throws(() => audit({ ...record, rows: record.rows.map(() => record.rows[0]) }), /повтор/);
  const a = audit();
  assert.equal(a.controls.length, 29);
  assert.ok(a.controls.every((c) => c.passed));
  assert.equal(a.runs.length, 10);
  assert.deepEqual(a.modes.map((r) => [r.matched, r.partial, r.eligible, r.blocked]), [[1, 1, 0, 9], [7, 1, 6, 3], [10, 3, 7, 0]]);
  assert.deepEqual(a.runs[2].strict.mismatches, ['start', 'last']);
  assert.deepEqual(a.runs[6].strict.mismatches, ['days', 'last']);
  assert.equal(a.runs[6].calculated.status, 'blocked');
  assert.match(a.runs[0].calculated.text, /2026-12-14/);
});

test('числа выпускной работы и диагностических опытов для сборки книги', () => {
  const n = graduationNumbers();
  assert.deepEqual([n.n, n.total, n.eligible, n.partial, n.handoff, n.refresh, n.preview, n.clarify], ['29', '10', '8', '3', '10', '5', '2', '1']);
  assert.deepEqual([n.jac, n.plain, n.safe, n.delta, n.kRank, n.rank], ['0,9178', '28', '29', 'c08', '5', '1']);
  assert.deepEqual([n.dateOne, n.guessed, n.wrongDays, n.onlyLast], ['2026-12-14', '2026-12-15', '5', '6']);
});

import { grade } from '../labs/graduation/check.ts';

test('проверяющая программа различает работающий ответ, полный отказ и текст с лишним обещанием', () => {
  const tasks = grade(decide);
  assert.equal(tasks.length, 36);
  assert.ok(tasks.every((r) => r.passed));
  assert.ok(grade(() => decide(req('denied'))).some((r) => !r.passed));
  const extra = { ...decide(base), text: decide(base).text + ' И ещё час сверху.' };
  assert.equal(matches('fridge', extra), false);
});

test('выпускная работа проверяет событие, срок и основания независимо от черновика', () => {
  const corrupt = grade((before, now, draft) => {
    const r = decide(before, now, draft);
    if (r.evidence && r.status === 'eligible') {
      r.evidence.notice = '2001-01-01';
      r.evidence.period = '99 дней';
      const last = r.claims.find(c => c.key === 'last')!;
      last.basis = last.basis.filter(s => !s.startsWith('policy.ts') && !s.startsWith('карточка.notice'));
      last.basis.push('карточка.notice = 2001-01-01');
    }
    return r;
  });
  assert.ok(corrupt.some(r => r.id === 'fridge' && !r.passed));
  for (const field of ['period', 'notice', 'extension', 'note', 'question'] as const) {
    const changed = decide(base);
    changed.evidence![field] = 'подмена';
    assert.equal(matches('fridge', changed), false, field);
  }
  const original = decide(base).claims.find(c => c.key === 'last')!;
  for (const source of original.basis) {
    const changed = decide(base);
    changed.claims.find(c => c.key === 'last')!.basis = original.basis.filter(s => s !== source);
    assert.equal(matches('fridge', changed), false, source);
  }
});

import { grade as second } from '../labs/generations/grade.ts';
import { report } from '../labs/graduation/check.ts';
import type { Request } from '../labs/graduation/workflow.ts';

for (const [id, status, bug] of [
  ['card-revoked', 'handoff', (a: Request, b: Request) => [a, { ...b, rights: { ...b.rights, card: true } }]],
  ['order-changed', 'refresh', (a: Request, b: Request) => [{ ...a, id: b.id }, b]],
  ['event-changed', 'refresh', (a: Request, b: Request) => [{ ...a, card: b.card }, b]],
] as const) {
  test('обе проверки ловят изолированный дефект ' + id, () => {
    const { before, now } = cases.find(c => c.before.id === id)!;
    assert.equal(decide(before, now).status, status);
    const wrong = (a: Request, b: Request, raw?: string, calculate = false) => {
      const [first, current] = bug(a, b);
      return decide(first, current, raw, calculate);
    };
    assert.equal(wrong(before, now).status, 'eligible');
    const one = grade(wrong).filter(t => !t.passed);
    const two = second(wrong).filter(t => !t.passed);
    const impacted = id === 'card-revoked' ? [id, 'double-change'] : [id];
    assert.deepEqual(one.map(t => t.id), impacted);
    assert.deepEqual(two.map(t => t.id), impacted.flatMap(x => [x, x]));
    assert.ok([...one, ...two].every(t => t.firstDifference === 'status'));
  });
}

test('протокол первой ошибки указывает и вложенное основание, и ошибку студента', () => {
  const bad = report(() => {
    const r = decide(base);
    r.claims[1].basis[0] = 'другой лист';
    return r;
  }, base, base);
  assert.equal(bad.firstDifference, 'claims.1.basis.0');
  const broken = report(() => { throw Error('не реализовано'); }, base, base);
  assert.equal(broken.passed, false);
  assert.match(broken.firstDifference!, /не реализовано/);
});

test('Отправку разрешает состояние при показе. Два отказа и смена оснований', () => {
  const snapshots = cases.flatMap(row => [row.before,row.now]);
  for (const field of ['rights','card'] as const)
    assert.equal(new Set(snapshots.map(s => s[field])).size, snapshots.length, field);
  const pair = structuredClone(cases[0]);
  pair.before.rights.send = false;
  assert.equal(pair.now.rights.send,true);
  assert.equal(decide(pair.before,pair.now).canSend,true);
  for (const initial of [true, false]) for (const final of [true, false]) {
    const state = (send: boolean) => ({ ...base, rights: { ...base.rights, send } });
    const result = decide(state(initial), state(final));
    assert.equal(result.status, final ? 'eligible' : 'preview');
    assert.equal(result.canSend, final);
  }
  for (const [id, status] of [['double-change','handoff'],['tomorrow','handoff'],
    ['no-note-no-send','refresh'],['send-and-date','refresh']]) {
    const {before, now} = cases.find(t => t.before.id === id)!;
    const result = decide(before, now);
    assert.deepEqual([result.status,result.canSend,result.text,result.evidence], [status,false,'',undefined]);
  }
});

test('Обе комиссии отклоняют лишний запрет после возврата права', () => {
  const stale = (a: Request,b: Request,raw?:string,calculate = false) => {
    const result = decide(a,b,raw,calculate);
    return {...result,canSend:result.canSend && a.rights.send};
  };
  for (const checks of [grade(stale), second(stale)])
    assert.ok(checks.some(t => t.id === 'send-back' && !t.passed && t.firstDifference === 'canSend'));
  assert.ok(cases.every(t => !('expected' in t)));
});
