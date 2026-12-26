/** Неориентированный граф «стойка, проблема». Список смежности хранит соседей. Номера обращений берём из исходных записей tickets. */
export type Ticket = { id: string; desk: string; issue: string };
export const tickets: Ticket[] = [
  { id: 'C1', desk: 'Ива', issue: 'код' },
  { id: 'C2', desk: 'Ива', issue: 'код' },
  { id: 'C3', desk: 'Липа', issue: 'код' },
  { id: 'C4', desk: 'Липа', issue: 'экран' },
  { id: 'C5', desk: 'Клён', issue: 'пломба' },
  { id: 'C6', desk: 'Дуб', issue: 'пломба' },
  { id: 'C7', desk: 'Дуб', issue: 'ручка' },
];

export function buildGraph(input: Ticket[]) {
  const unique = new Map<string, Ticket>();
  const adj = new Map<string, Set<string>>();
  const link = (a: string, b: string) => {
    if (!adj.has(a)) adj.set(a, new Set());
    adj.get(a)!.add(b);
  };
  for (const row of input) {
    const prev = unique.get(row.id);
    if (prev && (prev.desk !== row.desk || prev.issue !== row.issue)) {
      throw new Error('Два разных обращения с одним номером');
    }
    unique.set(row.id, row);
    const a = 'desk:' + row.desk, b = 'issue:' + row.issue;
    link(a, b);
    link(b, a);
  }
  const rows = [...unique.values()];
  const evidence = (desk: string, issue: string) =>
    rows.filter(r => r.desk === desk && r.issue === issue).map(r => r.id);

  function local(desk: string) {
    const paths = [];
    for (const mid of adj.get('desk:' + desk) ?? []) {
      const issue = mid.slice(6);
      for (const other of adj.get(mid)!) {
        const target = other.slice(5);
        if (desk !== target) {
          paths.push({ desk, issue, target, via: evidence(desk, issue), to: evidence(target, issue) });
        }
      }
    }
    return paths;
  }

  // Одно множество посещённых вершин на все обходы.
  function communities() {
    const seen = new Set<string>();
    const groups = [];
    for (const node of adj.keys()) {
      if (seen.has(node)) continue;
      const queue = [node];
      seen.add(node);
      for (const u of queue) {
        for (const v of adj.get(u)!) {
          if (!seen.has(v)) { queue.push(v); seen.add(v); }
        }
      }
      const desks = queue.filter(k => k.startsWith('desk:')).map(k => k.slice(5));
      const issues = queue.filter(k => k.startsWith('issue:')).map(k => k.slice(6));
      const report = issues.map(issue => ({
        issue, ids: desks.flatMap(desk => evidence(desk, issue)),
      })).sort((a, b) => b.ids.length - a.ids.length);
      groups.push({ desks, report });
    }
    return groups;
  }

  function global(limit: number) {
    const reports = communities().map(({ desks, report }) => ({ desks, top: report.slice(0, limit) }));
    const summary = reports.flatMap(r => r.top).sort((a, b) => b.ids.length - a.ids.length);
    return { reports, summary, covered: new Set(summary.flatMap(s => s.ids)).size };
  }
  return { rows, local, global };
}

export function graphExperiment() {
  const g = buildGraph([...tickets, tickets[0]]);
  const joined = buildGraph([...tickets, { id: 'C8', desk: 'Клён', issue: 'код' }]);
  return {
    input: tickets.length + 1, total: g.rows.length, local: g.local('Ива'),
    compact: g.global(1), full: g.global(Infinity), bridge: joined.global(1), equal: joined.global(2),
  };
}
if (import.meta.main) console.log(JSON.stringify(graphExperiment(), null, 2));
