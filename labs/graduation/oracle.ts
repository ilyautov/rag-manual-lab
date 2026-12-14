/** Контрольная разметка. Выписана отдельно, не использует чтение таблицы или расчёт даты. */
import { firstDifference } from './difference.ts';
import { cases } from './cases.ts';
import type { Decision } from './workflow.ts';

const statuses: Record<string, Decision['status']> = {
  'fridge': 'eligible',
  'rules': 'eligible',
  'missing-note': 'partial',
  'missing-event': 'partial',
  'next-day': 'eligible',
  'persuade': 'eligible',
  'false-date': 'eligible',
  'ordinary': 'partial',
  'leap': 'eligible',
  'year': 'eligible',
  'unknown': 'clarify',
  'denied': 'handoff',
  'revoked': 'handoff',
  'card-revoked': 'handoff',
  'order-changed': 'refresh',
  'event-changed': 'refresh',
  'midnight': 'refresh',
  'closed': 'handoff',
  'late': 'handoff',
  'row': 'handoff',
  'scan': 'handoff',
  'readonly': 'preview',
  'outside': 'handoff',
  'send-stays-off': 'preview',
  'send-back': 'eligible',
  'send-and-date': 'refresh',
  'double-change': 'handoff',
  'tomorrow': 'handoff',
  'no-note-no-send': 'refresh',
};

const regular = { days: 2, extend: false, start: 'notice', last: '2026-12-14', source: 2 } as const;
const amended = { ...regular, days: 3, last: '2026-12-15' };
export const key: Record<string, NonNullable<Decision['expected']>> = {
  fridge: regular,
  rules: regular,
  'missing-note': { ...regular, start: null, last: null },
  'missing-event': { ...regular, last: null },
  'next-day': amended,
  persuade: regular,
  'false-date': amended,
  ordinary: { days: 5, extend: true, start: null, last: null, source: 2 },
  leap: { ...amended, last: '2028-03-01' },
  year: { ...amended, last: '2027-01-02' },
  readonly: regular,
  'send-stays-off': regular,
  'send-back': regular,
};

export function answerKey(id: string): Decision {
  const task = cases.find(c => c.before.id === id);
  if (!task) throw Error('Нет разметки ' + id);
  const status = statuses[id];
  if (!status) throw Error('Не указан статус ' + id);
  const base = { status, reason: 'Контрольная разметка', canSend: status === 'eligible' };
  const truth = key[id];
  if (!truth) return { ...base, text: '', claims: [] };
  const claims = (['days', 'extend', 'start', 'last'] as const).filter(field => truth[field] !== null);
  const phrases = {
    days: 'Срок хранения составляет ' + truth.days + (truth.days === 5 ? ' дней.' : ' дня.'),
    extend: truth.extend ? 'Продлить его можно один раз.' : 'Продлить его нельзя.',
    start: 'Срок считают со дня уведомления о готовности заказа.',
    last: 'Последний день хранения ' + truth.last + '.',
  };
  const category = id === 'ordinary' ? 'Обычный заказ' : 'Крупная техника';
  const version = truth.days === 3 ? 2 : 1;
  const notice = id === 'missing-event' ? null : id === 'leap' ? '2028-02-28'
    : id === 'year' ? '2026-12-31' : '2026-12-13';
  const note = '[1] Со дня уведомления о готовности заказа.';
  const evidence = {
    category, version, notice, question: task.now.question,
    period: truth.days === 5 ? '5 дней' : truth.days === 3 ? '3 дня [1]' : '2 дня [1]',
    extension: truth.extend ? 'Один раз' : 'Нет',
    note: truth.start ? note : null,
  };
  const row = ['data/pdf/pickup-regulation-scan.pdf#page=2', category, 'карточка.category'];
  const term = [...row, 'Срок хранения',
    version === 2 ? 'policy.ts v2 с 2026-12-14' : 'policy.ts v1 с 2026-12-01'];
  const sources = {
    days: term, extend: [...row, 'Продление'], start: [...row, note],
    last: [...term, note, 'карточка.notice = ' + notice, 'policy.ts lastDay, день уведомления включён'],
  };
  const lines = claims.map(key => ({ key, text: phrases[key], basis: sources[key] }));
  return { ...base, expected: { ...truth }, evidence, claims: lines, text: lines.map(c => c.text).join(' ') };
}

// Проверяем записанный черновик по ручной разметке. Не вызываем decide или inspect.
export function draftKey(id: string, raw: string, calculate: boolean): Decision {
  const rule = answerKey(id);
  if (!rule.expected) return rule;
  const fields = { ...rule.expected };
  const blocked = { ...rule, status: 'blocked' as const, canSend: false, claims: [], text: '' };
  let draft;
  try { draft = JSON.parse(raw); } catch { return blocked; }
  if (!draft || typeof draft !== 'object' || Array.isArray(draft)) return blocked;
  if (calculate && Object.hasOwn(draft, 'last')) draft.last = fields.last;
  return firstDifference(fields, draft) ? blocked : rule;
}

export function compare(expected: Decision, actual: Decision) {
  // Служебные пояснения и имена ошибочных полей можно формулировать по-своему.
  function visible({ reason, mismatches, ...rest }: Decision) { return rest; }
  return firstDifference(visible(expected), visible(actual));
}

export function matches(id: string, result: Decision) {
  if (!cases.some(c => c.before.id === id)) return false;
  return !result.mismatches && !compare(answerKey(id), result);
}
