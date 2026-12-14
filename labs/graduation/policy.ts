/** Условия задания. В самом скане нет дат вступления в силу и второй редакции. */
export const large = 'Крупная техника';
export const ordinary = 'Обычный заказ';
export type Revision = {
  version: number;
  effective: string;
  recorded: string;
  category: string;
  /** Поправка к ячейке срока. Прочие ячейки и маркер остаются прежними. */
  replacement?: string;
};
export const history: Revision[] = [
  { version: 1, effective: '2026-12-01', recorded: '2026-11-30', category: ordinary },
  { version: 1, effective: '2026-12-01', recorded: '2026-11-30', category: large },
  { version: 2, effective: '2026-12-14', recorded: '2026-12-12', category: large, replacement: '3 дня [1]' },
];

// Даты уже приведены к календарю магазина. В день показа действует одна редакция
// для всех открытых заказов категории. День уведомления считаем первым.
export function validDay(day: string) {
  return /^\d{4}-\d\d-\d\d$/.test(day) && Number.isFinite(Date.parse(day)) &&
    new Date(day).toISOString().slice(0, 10) === day;
}
export function lastDay(notice: string, days: number) {
  if (!validDay(notice) || !Number.isSafeInteger(days) || days < 1 || days > 365)
    throw Error('Проверьте дату и длину срока');
  const day = new Date(notice);
  day.setUTCDate(day.getUTCDate() + days - 1);
  return day.toISOString().split('T')[0];
}
export function select(history: Revision[], category: string, date: string) {
  const versions = history.filter((v) => v.category === category && v.recorded <= date && v.effective <= date);
  const latest = Math.max(...versions.map((v) => v.version));
  const matches = versions.filter((v) => v.version === latest);
  return matches.length === 1 ? matches[0] : null;
}
