import { buildGraph, tickets, type Ticket } from '../paths/graph.ts';

export const complaints = [
  'Стойка «Ива». Цифры не подошли.',
  'На стойке «Ива» не принимают код с чека.',
  'На стойке «Липа» после ввода кода отказ.',
  'Стойка «Липа». Погас экран.',
  'Стойка «Клён». Лопнула пломба.',
  'На стойке «Дуб» пломбу не получается закрепить.',
  'На стойке «Дуб» отошла ручка короба.',
  'Короб выдали в магазине «Клён». На стойке «Ива» не принимают код.',
];
const labels = [...tickets, { id: 'C8', desk: 'Ива', issue: 'код' }];
const lexicon = [
  ['код', /цифры|код/iu],
  ['экран', /экран/iu],
  ['пломба', /пломб/iu],
  ['ручка', /ручк/iu],
] as const;
export function parse(text: string, specific: boolean) {
  const pattern = specific ? /стойк[ае]\s+«([^»]+)»/giu : /«([^»]+)»/gu;
  const names = [...text.matchAll(pattern)].map((m) => m[1]);
  const issues = lexicon.filter(([, re]) => re.test(text));
  if (!names.length || (specific && names.length !== 1) || issues.length !== 1) return null;
  return { desk: names[0], issue: issues[0][0] };
}

type Topic = { issue: string; ids: string[] };
function table(rows: Ticket[]): Topic[] {
  const issues = new Set(rows.map((r) => r.issue));
  return [...issues]
    .map((issue) => ({ issue, ids: rows.filter((r) => r.issue === issue).map((r) => r.id) }))
    .sort((a, b) => b.ids.length - a.ids.length)
    .slice(0, 2);
}
function audit(rows: Ticket[], list: Topic[]) {
  const citations = list.flatMap((t) =>
    t.ids.map((id) => ({ id, issue: t.issue, desk: rows.find((r) => r.id === id)!.desk })),
  );
  const wrong = citations.filter(
    (x) => !labels.some((t) => x.id === t.id && x.desk === t.desk && x.issue === t.issue),
  );
  const topics = list.map((t) => t.issue);
  return {
    topics,
    citations,
    wrong,
    valid: citations.length - wrong.length,
    lost: [...new Set(labels.map((t) => t.issue))].filter((t) => !topics.includes(t)),
  };
}

function reports(specific: boolean) {
  const rows = complaints.map((text, i) => {
    const item = parse(text, specific);
    if (!item) throw Error('Нужна ручная проверка');
    return { id: 'C' + (i + 1), ...item };
  });
  const graph = buildGraph(rows);
  const compact = graph.global(1);
  return {
    rows,
    reports: compact.reports,
    local: graph.local('Ива'),
    one: audit(rows, compact.summary),
    two: audit(rows, graph.global(2).summary.slice(0, 2)),
    table: audit(rows, table(rows)),
  };
}
export function claimsExperiment() {
  const before = reports(false),
    after = reports(true);
  const ids = (r: typeof before) => r.reports.map((v) => JSON.stringify(v));
  const old = ids(before),
    current = ids(after);
  return {
    before,
    after,
    retired: old.filter((x) => !current.includes(x)).length,
    created: current.filter((x) => !old.includes(x)).length,
  };
}
if (import.meta.main) console.log(JSON.stringify(claimsExperiment(), null, 2));
