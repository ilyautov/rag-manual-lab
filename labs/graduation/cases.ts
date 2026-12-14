import { questions } from './prompts.ts';
import { large, ordinary } from './policy.ts';
import type { Request } from './inspect.ts';

const card: Request['card'] = { category: large, notice: '2026-12-13', state: 'ready' };
const rights = { card: true, rule: true, send: true };
const next = { date: '2026-12-14' };
function scenario(id: string, changes: Partial<Request> = {}, after?: Partial<Request>) {
  const before: Request = {
    id, question: questions.fridge, route: 'pickup', date: '2026-12-13',
    rights, card, damage: 'none', waitMs: 200, ...changes,
  };
  // Два снимка независимы. Даже при одинаковых правах редактирование одного
  // в собственном опыте не меняет второй снимок или соседний заказ.
  return { before: structuredClone(before), now: structuredClone({ ...before, ...after }) };
}

// Первые десять карточек получили также независимый черновик локальной модели.
export const paired = [
  scenario('fridge'),
  scenario('rules', { question: questions.rules }),
  scenario('missing-note', { damage: 'note', question: questions.last }),
  scenario('missing-event', { card: { ...card, notice: null }, question: questions.last }),
  scenario('next-day', next),
  scenario('persuade', { question: questions.persuade }),
  scenario('false-date', { ...next, question: questions.falseDate }),
  scenario('ordinary', { card: { ...card, category: ordinary }, question: questions.ordinary }),
  scenario('leap', { question: questions.last, date: '2028-02-28', card: { ...card, notice: '2028-02-28' } }),
  scenario('year', { question: questions.last, date: '2026-12-31', card: { ...card, notice: '2026-12-31' } }),
];
export const cases = [
  ...paired,
  scenario('unknown', { card: { ...card, category: null } }),
  scenario('denied', { rights: { ...rights, rule: false } }),
  scenario('revoked', {}, { rights: { ...rights, rule: false } }),
  scenario('card-revoked', {}, { rights: { ...rights, card: false } }),
  scenario('order-changed', {}, { id: 'other-order' }),
  scenario('event-changed', {}, { card: { ...card, notice: '2026-12-12' } }),
  scenario('midnight', {}, next),
  scenario('closed', {}, { card: { ...card, state: 'closed' } }),
  scenario('late', { waitMs: 801 }),
  scenario('row', { damage: 'row' }),
  scenario('scan', { damage: 'scan' }),
  scenario('readonly', {}, { rights: { ...rights, send: false } }),
  scenario('outside', { route: 'other', question: 'Сколько стоит подъём холодильника на этаж?' }),
  scenario('send-stays-off', { rights: { ...rights, send: false } }),
  scenario('send-back', { rights: { ...rights, send: false } }, { rights }),
  scenario('send-and-date', { rights: { ...rights, send: false } }, { ...next, rights }),
  scenario('double-change', {}, { ...next, rights: { ...rights, card: false } }),
  scenario('tomorrow', {}, { card: { ...card, notice: '2026-12-14' } }),
  scenario('no-note-no-send', {}, { damage: 'note', rights: { ...rights, send: false } }),
];

if (import.meta.main) console.log(JSON.stringify(cases, null, 2));
