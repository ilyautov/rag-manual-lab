import { facts, lookup, plan, verify, type Fact } from './hops.ts';

type Action = 'alias' | 'zone' | 'tariff' | 'hours' | 'finish' | 'ask' | 'handoff';
type State = { desk: string; missed: boolean; proof: Fact[] };
type Options = {
  desk?: string; rows?: Fact[]; calls?: number; units?: number;
  propose?: (s: State) => unknown;
};
type Event = { action: Action; key: string; cost: number; sources: string[] };
const price = { zone: 1, alias: 1, tariff: 2, hours: 2 };
const aliases = new Map([['У моста', { desk: 'Ива', source: 'S1' }]]);
export function policy({ desk, missed, proof }: State): Action {
  if (!desk) return 'ask';
  if (missed) return 'alias';
  return plan[proof.length] ?? 'finish';
}

export function runAgent(options: Options = {}) {
  const { desk = 'Ива', rows = facts, calls = 5, units = 7, propose = policy } = options;
  if (![calls, units].every(x => Number.isSafeInteger(x) && x >= 0)) throw new RangeError('Бюджет');
  const state: State = { desk, missed: false, proof: [] };
  const trace: Event[] = [];
  let spent = 0;
  const stop = (reason: string, hours: string | null = null) => ({ reason, hours, spent, trace });
  const seen = new Set<string>();
  while (true) {
    const action = propose(structuredClone(state));
    if (action === 'ask' || action === 'handoff') return stop(action);
    if (action === 'finish') {
      if (!verify(state.desk, state.proof, rows)) return stop('unproven');
      return stop('answer', state.proof.at(-1)!.value);
    }
    if (action !== 'zone' && action !== 'tariff' && action !== 'hours' && action !== 'alias') {
      return stop('invalid');
    }
    const key = action === 'zone' || action === 'alias' ? state.desk : state.proof.at(-1)?.value;
    if (!key) return stop('invalid');
    const signature = JSON.stringify([action, key]);
    if (seen.has(signature)) return stop('repeat');
    if (action !== policy(state)) return stop('invalid');
    const cost = price[action];
    if (trace.length >= calls || spent + cost > units) return stop('budget');
    seen.add(signature);
    spent += cost;
    if (action === 'alias') {
      const alias = aliases.get(key);
      trace.push({ action, key, cost, sources: alias ? [alias.source] : [] });
      if (!alias) return stop('ask');
      state.desk = alias.desk;
      state.missed = false;
      continue;
    }
    const found = lookup(rows, action, key);
    trace.push({ action, key, cost, sources: found.map(r => r.source) });
    if (!found.length && action === 'zone') { state.missed = true; continue; }
    if (found.length !== 1) return stop(found.length ? 'conflict' : 'gap');
    state.proof.push(found[0]);
  }
}

export function agentExperiment() {
  const desk = 'У моста';
  return {
    direct: runAgent(), alias: runAgent({ desk }), short: runAgent({ desk, units: 6 }),
    repeat: runAgent({ desk, propose: () => 'zone' }),
    premature: runAgent({ propose: () => 'finish' }),
    ask: runAgent({ desk: 'Новый киоск' }), handoff: runAgent({ propose: () => 'handoff' }),
    gap: runAgent({ rows: facts.filter(r => r.source !== 'M1') }),
  };
}
if (import.meta.main) console.log(JSON.stringify(agentExperiment(), null, 2));
