import { products, citations } from '../labs/transfer/questions.ts';
import { migration } from '../labs/transfer/index.ts';
import { pairs } from '../labs/transfer/pairs.ts';

export function transferNumbers() {
  const { rows, ...p } = products();
  const c = citations();
  const { old, repeat, reused, next, same, before, after } = migration();
  const rank = (r: typeof before) => r.candidates.indexOf(r.evidence!.hit) + 1;
  const { n, random, hard } = pairs();
  const pp = (v: number) => (v * 100).toFixed(3).replace('.', ',').replace('-', '−');
  return {
    p: { ...p, items: Object.fromEntries(rows.map((r, i) => [i, { rank: r.rank, old: r.before.term, now: r.after.term }])) },
    c: { n: c.length, key: c.filter(r => r.key && r.quoted).length, kept: c.filter(r => r.pass).length },
    index: { old, repeat, reused, next, same, rankA: rank(before), rankB: rank(after) },
    table: {
      random: { both: random.both, neither: random.neither, same: random.same,
        lossId: random.lossId, gainId: random.gainId },
      hard: { both: hard.both, neither: hard.neither, same: hard.same, losses: hard.losses, gains: hard.gains },
    },
    pairs: { n, gains: random.gains, losses: random.losses, different: random.different,
      hard: hard.different, hi42: pp(random.runs[0].hi), hi99: pp(random.runs[1].hi),
      hard99: pp(hard.runs[1].hi) },
  };
}
