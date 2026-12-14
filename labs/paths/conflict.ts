/** Срез по двум датам в доверенном коде. Наружу передаём только разрешённый путь. */
import { facts, plan, type Fact } from './hops.ts';

export type Role = 'operator' | 'lead';
export type RecordRow = Fact & {
  valid: [number, number]; known: [number, number];
  owner: 'registry' | 'guide'; access: Role;
};
// Дни одного месяца. 32 означает границу сразу после 31 мая.
function row(source: string, attrs: Partial<RecordRow> = {}): RecordRow {
  const base = facts.find(f => f.source === source);
  if (!base) throw new Error('Неизвестный исходный документ');
  return { ...base, valid: [1, 32], known: [1, 32], owner: 'registry', access: 'operator', ...attrs };
}

export const records = [
  row('D1'), row('M1'),
  row('B', { known: [1, 14] }),
  row('B', { source: 'B1', valid: [1, 10], known: [14, 32] }),
  row('B', { source: 'B2', value: '48', valid: [10, 32], known: [14, 32], access: 'lead' }),
  row('B', { owner: 'guide', source: 'F1' }),
];

const within = (day: number, [start, end]: [number, number]) => start <= day && day < end;
const read = (r: RecordRow, role: Role) => role === 'lead' || (role === 'operator' && r.access === 'operator');
const unavailable = () => ({ status: 'unavailable', hours: null, sources: [] as string[] });

export function decide(validDay: number, knownDay: number, role: Role, rows = records) {
  let key = 'Ива';
  const sources: string[] = [];
  for (const rel of plan) {
    const primary = rows.filter(r => r.key === key && r.rel === rel && r.owner === 'registry'
      && within(validDay, r.valid) && within(knownDay, r.known));
    if (!primary.length || !primary.every(r => read(r, role))) return unavailable();
    if (new Set(primary.map(r => r.value)).size !== 1) {
      return { status: 'conflict', hours: null, sources: primary.map(r => r.source) };
    }
    sources.push(...primary.map(r => r.source));
    key = primary[0].value;
  }
  return { status: 'answer', hours: key, sources };
}

// Старший проверяет выдачи, обсуждавшиеся до и после исправления.
// Проверяем вывод по реестру, текст реальных разговоров неизвестен.
export function auditChange() {
  const cases = [
    { id: 'P1', issued: 9, asked: 12 },
    { id: 'P2', issued: 10, asked: 12 },
    { id: 'P3', issued: 12, asked: 13 },
    { id: 'P4', issued: 12, asked: 15 },
  ];
  return cases.map(({ id, issued, asked }) => {
    const then = decide(issued, asked, 'lead');
    const now = decide(issued, 15, 'lead');
    const change = then.status !== 'answer' || now.status !== 'answer' ? 'review'
      : then.hours !== now.hours ? 'hours'
      : then.sources.at(-1) !== now.sources.at(-1) ? 'source' : 'same';
    return { id, issued, asked, then, now, change };
  });
}

export function conflictExperiment() {
  const disputed = [...records, row('B', { source: 'B3', valid: [10, 32], known: [14, 32] })];
  const restricted = records.map(r => r.source === 'M1' ? { ...r, access: 'lead' as const } : r);
  return {
    audit: auditChange(),
    original: decide(12, 12, 'lead'), corrected: decide(12, 14, 'lead'), past: decide(9, 14, 'lead'),
    denied: decide(12, 14, 'operator'), blocked: decide(9, 14, 'operator', restricted),
    conflict: decide(12, 14, 'lead', disputed),
    // Специально ошибочная политика, игнорирует авторитет источника.
    fallback: records.filter(r => r.key === 'Луч' && within(12, r.valid) && within(14, r.known)
      && read(r, 'operator')).map(r => ({ source: r.source, hours: r.value })),
  };
}
if (import.meta.main) console.log(JSON.stringify(conflictExperiment(), null, 2));
