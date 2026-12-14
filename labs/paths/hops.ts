/** Стойка -> зона -> тариф -> срок. Учебные поля размечены вручную. */
export type Relation = 'zone' | 'tariff' | 'hours';
export type Fact = { source: string; rel: Relation; key: string; value: string };
export const facts: Fact[] = [
  { source: 'D1', rel: 'zone', key: 'Ива', value: 'Озеро' },
  { source: 'D2', rel: 'zone', key: 'Клён', value: 'Сад' },
  { source: 'M1', rel: 'tariff', key: 'Озеро', value: 'Луч' },
  { source: 'M2', rel: 'tariff', key: 'Сад', value: 'Круг' },
  { source: 'A', rel: 'hours', key: 'Круг', value: '12' },
  { source: 'B', rel: 'hours', key: 'Луч', value: '36' },
];
export const plan: Relation[] = ['zone', 'tariff', 'hours'];
export const lookup = (rows: Fact[], rel: Relation, key: string) =>
  rows.filter(r => r.rel === rel && r.key === key);

export function verify(start: string, proof: Fact[], rows: Fact[]) {
  if (proof.length !== plan.length) return false;
  return plan.every((rel, i) => {
    const key = i === 0 ? start : proof[i - 1].value;
    const hits = lookup(rows, rel, key);
    return hits.length === 1 && proof[i].rel === rel && proof[i].key === key &&
      hits[0].source === proof[i].source && hits[0].value === proof[i].value;
  });
}

export function walk(start: string, rows = facts) {
  let key = start;
  const proof: Fact[] = [];
  const trace: { rel: Relation; key: string; sources: string[] }[] = [];
  for (const rel of plan) {
    const found = lookup(rows, rel, key);
    trace.push({ rel, key, sources: found.map(r => r.source) });
    if (found.length !== 1) {
      return { status: found.length ? 'ambiguous' : 'gap', trace, proof, hours: null };
    }
    proof.push(found[0]);
    key = found[0].value;
  }
  if (!verify(start, proof, rows)) throw new Error('Неверная цепочка');
  return { status: 'answer', trace, proof, hours: key };
}

export function hopsExperiment() {
  const start = 'Ива';
  const full = walk(start);
  const broken = walk(start, facts.filter(r => r.source !== 'M1'));
  const fork = walk(start, facts.concat({ source: 'M3', rel: 'tariff', key: 'Озеро', value: 'Круг' }));
  const wrong = [facts[0], facts[3], facts[4]];
  return { full, broken, fork, wrong, valid: verify(start, wrong, facts) };
}
if (import.meta.main) console.log(JSON.stringify(hopsExperiment(), null, 2));
