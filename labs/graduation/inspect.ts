import { saved } from '../pages/read.ts';
import { history, large, ordinary, lastDay, select, validDay, type Revision } from './policy.ts';
import { prompt, type Reading } from './prompts.ts';

export type Request = {
  id: string;
  question: string;
  route: 'pickup' | 'other'; // оператор выбирает сценарий до запроса
  date: string;
  card: { category: string | null; notice: string | null; state: 'ready' | 'closed' };
  rights: { card: boolean; rule: boolean; send: boolean };
  damage: 'none' | 'note' | 'row' | 'scan';
  waitMs: number; // заданная задержка учебного сервиса
};

export type Fields = {
  days: number;
  extend: boolean;
  start: 'notice' | null;
  last: string | null;
  source: number;
};
type Claim = { key: keyof Omit<Fields, 'source'>; text: string; basis: string[] };
export type Decision = {
  status: 'eligible' | 'partial' | 'handoff' | 'clarify' | 'refresh' | 'blocked' | 'preview';
  reason: string;
  canSend: boolean;
  text: string;
  claims: Claim[];
  evidence?: Reading;
  expected?: Fields;
  mismatches?: string[];
};
export const limitMs = 800;
const page = 'data/pdf/pickup-regulation-scan.pdf#page=2';

export function stop(status: Decision['status'], reason: string): Decision {
  return { status, reason, canSend: false, text: '', claims: [] };
}

function readSheet(damage: Request['damage']) {
  if (damage === 'scan') return null;
  const original = saved().modes.find((m) => m.mode === 3);
  // Выделяем утверждённое чтение известного бланка. Потери имитируем после него.
  if (!original?.approved) return null;
  return {
    rows: damage === 'row' ? [] : original.cells.slice(1),
    note: damage === 'note' ? null : original.note,
  };
}
type Sheet = ReturnType<typeof readSheet>;
export type Sources = { revisions: Revision[]; read: (damage: Request['damage']) => Sheet };
export const local: Sources = { revisions: history, read: readSheet };

export function inspect(req: Request, sources: Sources = local): Decision {
  if (req.route !== 'pickup') return stop('handoff', 'Вопрос вне сценария хранения');
  if (!Number.isFinite(req.waitMs) || req.waitMs < 0)
    return stop('handoff', 'Некорректная задержка waitMs');
  if (req.waitMs > limitMs)
    return stop('handoff', 'Истёк бюджет ожидания');
  if (!req.rights.card) return stop('handoff', 'Нужен уполномоченный сотрудник');
  const { category, notice, state } = req.card;
  if (state !== 'ready') return stop('handoff', 'Сверьте состояние заказа');
  if (!category) return stop('clarify', 'Уточните категорию в карточке');
  if (!validDay(req.date) || (notice !== null && (!validDay(notice) || notice > req.date)))
    return stop('handoff', 'Сверьте запись о событии');
  // Метаданные доступны только внутри доверенного приложения. При отказе наружу
  // не передаём даже название, номер или факт существования особого правила.
  const rule = select(sources.revisions, category, req.date);
  if (!rule || !req.rights.rule) return stop('handoff', 'Нужен уполномоченный сотрудник');
  let sheet: Sheet;
  try { sheet = sources.read(req.damage); }
  catch { return stop('handoff', 'Не удалось проверить лист'); }
  const rows = sheet?.rows.filter(([name]) => name === category) ?? [];
  if (!sheet || rows.length !== 1) return stop('handoff', 'Проверьте исходный лист');
  const [, original, extension] = rows[0];
  const period = rule.replacement ?? original;
  const cell = /^(\d+) (?:день|дня|дней)(?: \[(\d+)\])?$/.exec(period);
  if (!cell || +cell[1] < 1 || +cell[1] > 365 || !['Нет', 'Один раз'].includes(extension) ||
      (category === large && cell[2] !== '1') || (category === ordinary && cell[2]))
    return stop('handoff', 'Проверьте связь ячеек');
  const days = +cell[1], extend = extension === 'Один раз';
  const note = cell[2] && sheet.note === '[' + cell[2] + '] Со дня уведомления о готовности заказа.' ? sheet.note : null;
  const start = note ? 'notice' : null;
  const last = start && notice ? lastDay(notice, days) : null;
  if (last && req.date > last) return stop('handoff', 'Срок истёк, перепроверьте статус');
  const evidence = { question: req.question, category, notice, period, extension, note, version: rule.version };
  const expected: Fields = { days, extend, start, last, source: 2 };
  const row = [page, category, 'карточка.category'];
  const term = [...row, 'Срок хранения', 'policy.ts v' + rule.version + ' с ' + rule.effective];
  const claims: Claim[] = [
    { key: 'days', text: 'Срок хранения составляет ' + period.split(' [')[0] + '.', basis: term },
    { key: 'extend', text: extend ? 'Продлить его можно один раз.' : 'Продлить его нельзя.', basis: [...row, 'Продление'] },
  ];
  if (note) {
    claims.push({ key: 'start', text: 'Срок считают со дня уведомления о готовности заказа.', basis: [...row, note] });
    if (last) claims.push({
      key: 'last', text: 'Последний день хранения ' + last + '.',
      basis: [...term, note, 'карточка.notice = ' + notice, 'policy.ts lastDay, день уведомления включён'],
    });
  }
  const reason = !note ? (cell[2] ? 'Восстановите сноску' : 'Для этой строки начало срока не задано') :
    !notice ? 'Нет события уведомления' : !req.rights.send ? 'Нужен сотрудник с правом отправки' : 'Все поля подтверждены';
  const status = !last ? 'partial' : !req.rights.send ? 'preview' : 'eligible';
  return { status, reason, evidence, expected, claims, text: claims.map((c) => c.text).join(' '), canSend: false };
}

export function inputFor(req: Request) {
  const { evidence } = inspect(req);
  return evidence ? prompt(req.id, evidence) : null;
}

