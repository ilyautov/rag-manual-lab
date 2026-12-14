import { lateExperiment } from './late.ts';
import { hopsExperiment } from './hops.ts';
import { graphExperiment } from './graph.ts';
import { agentExperiment } from './agent.ts';
import { conflictExperiment } from './conflict.ts';
import { lifecycleExperiment } from './lifecycle.ts';

const fmt = (x: number) => x.toFixed(3).replace('.', ',');
const count = (xs: unknown[]) => String(xs.length);
const scores = (r: ReturnType<typeof lateExperiment>['rows'][number]) => ({
  early: fmt(r.early.score), late: fmt(r.late.score), heading: fmt(r.heading.score),
  mixed: fmt(r.mixed.score),
});
const cost = (r: ReturnType<typeof agentExperiment>['direct']) => ({
  calls: count(r.trace), spent: String(r.spent), reason: r.reason,
});

export function pathNumbers() {
  const { vocabulary, rows: [a, b] } = lateExperiment();
  const { rows: [strongA, strongB] } = lateExperiment(3);
  const { full, broken, fork } = hopsExperiment();
  const g = graphExperiment();
  const run = agentExperiment();
  const c = conflictExperiment();
  const life = lifecycleExperiment();
  return {
    late: {
      a: scores(a), b: scores(b), dim: count(vocabulary), tokens: String(b.late.count),
      light: fmt(b.late.vector[vocabulary.indexOf('луч')]),
      term: fmt(b.late.vector[vocabulary.indexOf('срок')]),
      diff: fmt(b.late.score - a.late.score), headerDiff: fmt(b.heading.score - a.heading.score),
    },
    control: {
      lateA: fmt(strongA.late.score), lateB: fmt(strongB.late.score), mixedA: fmt(strongA.mixed.score),
      equal: String(g.equal.covered), equalTopics: g.equal.summary.map(x => x.issue).join(', '),
    },
    hops: {
      hours: full.hours!, calls: count(full.trace), chain: full.proof.map(p => p.source).join(', '),
      partial: count(broken.proof), stopped: count(broken.trace), matches: count(fork.trace.at(-1)!.sources),
    },
    graph: {
      input: String(g.input), total: String(g.total), target: g.local[0].target,
      via: g.local[0].via.join(', '), end: g.local[0].to.join(', '),
      compact: String(g.compact.covered), groups: count(g.compact.reports), full: String(g.full.covered),
      topics: count(g.full.summary), top: count(g.compact.summary[0].ids), second: count(g.compact.summary[1].ids),
      bridge: String(g.bridge.covered), joined: count(g.bridge.reports), extended: String(g.total + 1),
    },
    agent: {
      direct: cost(run.direct), alias: cost(run.alias), short: cost(run.short), repeat: cost(run.repeat),
      premature: cost(run.premature), ask: cost(run.ask), gap: cost(run.gap),
    },
    rules: {
      initial: c.original.hours!, corrected: c.corrected.hours!, past: c.past.hours!,
      fallback: c.fallback[0].hours, dispute: c.conflict.sources.join(', '),
    },
    audit: Object.fromEntries(c.audit.map(r => [r.id, {
      then: r.then.sources.at(-1), now: r.now.sources.at(-1),
      oldHours: r.then.hours, newHours: r.now.hours,
    }])),
    life: {
      retained: count(life.retained), removed: count(life.removed),
      purged: count(life.purged), repeated: count(life.repeated), left: count(life.remaining),
    },
  };
}
if (import.meta.main) console.log(JSON.stringify(pathNumbers(), null, 2));
