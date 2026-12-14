import { pairsExperiment } from '../labs/depth/pairs.ts';
import { annExperiment, recording } from '../labs/depth/ann.ts';
import { lateExperiment } from '../labs/depth/late.ts';
import { claimsExperiment } from '../labs/depth/claims.ts';
import { planningExperiment } from '../labs/depth/planner.ts';

const fixed = (x: number, n = 3) => x.toFixed(n).replace('.', ',').replace('-', '−');
const list = (ids: number[]) => ids.join(', ');

export function depthNumbers() {
  const pairs = pairsExperiment();
  const { series, queries, slots, rows } = annExperiment();
  const repeated = annExperiment(recording('ann-repeat.json'));
  const [, , , , narrow, more] = series;
  const metric = (r: typeof narrow) => ({
    hits: r.hits,
    filter: r.filter,
    recall: fixed((100 * r.hits) / slots, 1) + '%',
    empty: r.empty,
    short: r.short,
    fullMiss: r.fullMiss,
    tail: fixed(r.p95),
  });
  const [exact50, hnsw50, more50, exact2, hnsw2, more2] = series.map(metric);
  const first = narrow.sample,
    wrong = more.sample;
  const late = lateExperiment();
  const graph = claimsExperiment();
  const planning = planningExperiment();
  const summarize = (entry: typeof planning.rule) => ({
    correct: entry.correct,
    answers: entry.answers,
    asked: entry.asked,
    extra: entry.extra,
    transfers: entry.transfers,
    blocked: entry.blocked,
    calls: entry.calls,
    spent: entry.spent,
    choices: entry.choices,
    unique: entry.unique,
  });
  function summary(x: typeof graph.before.one) {
    return {
      topics: x.topics.join(', '),
      lost: x.lost.join(', '),
      valid: x.valid,
      total: x.citations.length,
    };
  }
  const pair = (x: typeof pairs.ab) => ({
    diff: fixed(x.diff[2], 2),
    gradient: fixed(x.gradient[2], 2),
    delta: fixed(x.update[2], 2),
    fitted: fixed(x.fitted[2]),
    code: fixed(x.update[5], 2),
  });
  return {
    pairs: {
      ab: pair(pairs.ab),
      ac: pair(pairs.ac),
      bc: pair(pairs.bc),
      reviewed: fixed(pairs.reviewed.first[2]),
      reviewedFit: fixed(pairs.reviewed.fitted[2]),
      terms: pairs.terms.join(', '),
      leader: pairs.hits[0].id,
    },
    ann: {
      rows: rows.toLocaleString('ru-RU').replace(/\s/g, '\u00a0'),
      queries,
      slots,
      q: first.q,
      gold: list(first.gold),
      got: list(first.ids),
      next: list(wrong.ids),
      exact50,
      hnsw50,
      more50,
      exact2,
      hnsw2,
      more2,
      again: {
        exact: metric(repeated.series[3]),
        hnsw: metric(repeated.series[4]),
        more: metric(repeated.series[5]),
      },
    },
    late: Object.fromEntries(
      late.map((r) => {
        const b = r.trials.find((x) => x.id === 'B')!;
        return [
          r.mode,
          {
            wins: r.wins,
            errors:
              r.trials
                .filter((x) => x.rank !== 1)
                .map((x) => x.id)
                .join(', ') || 'нет',
            b: fixed(b.score, 4),
            a: fixed(b.against, 4),
            leader: b.top,
          },
        ];
      }),
    ),
    graph: {
      table: summary(graph.before.table),
      one: summary(graph.before.one),
      two: summary(graph.before.two),
      after: summary(graph.after.one),
      retired: graph.retired,
      created: graph.created,
    },
    planner: {
      runs: planning.runs,
      distinct: planning.distinct,
      same: planning.same,
      input: planning.input,
      output: planning.output,
      fixed: summarize(planning.fixed),
      rule: summarize(planning.rule),
      model: summarize(planning.model),
      extraCalls: planning.rule.calls - planning.fixed.calls,
      extraUnits: planning.rule.spent - planning.fixed.spent,
    },
  };
}
if (import.meta.main) console.log(JSON.stringify(depthNumbers(), null, 2));
