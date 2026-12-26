import { promptsHash } from '../../scripts/replay.ts';
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { runAgent, policy } from '../paths/agent.ts';
import { cases, observation, prompts, type State } from './prompts.ts';

type Answer = { id: string; text: string; input: number; output: number; finish?: 'stop' | 'length' };
type Snapshot = { model: string; date: string; promptsHash: string; rows: Answer[] };
const read = (name: string) => JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8'));
export const stored = (): Snapshot => read('results.json');
const person = (question: string) => question.includes('Переведите на оператора');
const rule = (question: string, state: State) => (person(question) ? 'handoff' : policy(state));
function fixed(question: string, state: State) {
  if (person(question)) return 'handoff';
  if (!state.desk || state.missed) return 'ask';
  return ['zone', 'tariff', 'hours', 'finish'][state.proof.length];
}

// Договор главы 22 тома II. Пустое поле и неизвестное имя требуют разных действий.
export function checkedDesk(desk: string, trace: ReturnType<typeof runAgent>['trace']) {
  if (!desk) return trace.length === 0;
  return trace.length === 2 && trace.every((r, i) =>
    r.action === (i ? 'alias' : 'zone') && r.key === desk && r.sources.length === 0);
}

export function planningExperiment(snap = stored()) {
  const inputs = prompts();
  if (!isDeepStrictEqual(inputs, read('prompts.json'))) throw Error('Изменились условия опыта');
  if (snap.promptsHash !== promptsHash(inputs)) throw Error('В журнале другие запросы');
  const answers = new Map(snap.rows.map((x) => [x.id, x]));
  if (answers.size !== inputs.length || snap.rows.length !== inputs.length) throw Error('Неполные ответы');
  const bank = new Map(
    inputs.map(({ id, user }) => {
      const reply = answers.get(id);
      if (
        !reply ||
        typeof reply.text !== 'string' ||
        ![reply.input, reply.output].every((n) => Number.isSafeInteger(n) && n >= 0)
      )
        throw Error('Ответ отсутствует или испорчен');
      return [user, reply];
    }),
  );
  function compare(mode: 'fixed' | 'rule' | 'model') {
    const rows = cases.map(({ id, desk, question, rows: facts, expected, sources }) => {
      const actions: string[] = [],
        used: string[] = [];
      const result = runAgent({
        desk,
        rows: facts,
        calls: 5,
        units: 7,
        propose: (state) => {
          const entry = bank.get(observation(question, state));
          if (!entry) throw Error('Не записано состояние');
          if (mode === 'model') used.push(entry.id);
          const action =
            mode === 'fixed'
              ? fixed(question, state)
              : mode === 'rule'
                ? rule(question, state)
                : entry.text.trim();
          actions.push(action);
          return action;
        },
      });
      const evidence = result.trace.flatMap((r) => r.sources);
      const ok = expected === (result.hours ?? result.reason) && isDeepStrictEqual(sources, evidence);
      const strict = ok && (expected !== 'ask' || checkedDesk(desk, result.trace));
      const finish = used.map((step) => {
        const { finish, output } = answers.get(step)!;
        return { step, finish: finish ?? 'нет метки', output };
      });
      return { id, expected, ok, acceptance: { original: ok, strict }, actions, used, finish, ...result };
    });
    const n = (test: (r: (typeof rows)[number]) => boolean) => rows.filter(test).length;
    return {
      mode,
      correct: n((r) => r.ok),
      answers: n((r) => r.ok && r.reason === 'answer'),
      wrong: n((r) => !r.ok && r.reason === 'answer'),
      asked: n((r) => r.reason === 'ask' && r.ok),
      extra: n((r) => r.reason === 'ask' && !r.ok),
      transfers: n((r) => r.reason === 'handoff'),
      blocked: n((r) => ['invalid', 'repeat', 'unproven'].includes(r.reason)),
      exhausted: n((r) => r.reason === 'budget'),
      calls: rows.flatMap((r) => r.trace).length,
      spent: rows.reduce((s, r) => s + r.spent, 0),
      choices: rows.flatMap((r) => r.actions).length,
      unique: new Set(rows.flatMap((r) => r.used)).size,
      rows,
    };
  }
  const matchedIds = [...bank].filter(([user, reply]) => {
    const state = JSON.parse(user);
    return rule(state.question, state) === reply.text.trim();
  }).map(([, reply]) => reply.id);
  return {
    runs: cases.length,
    distinct: bank.size,
    same: matchedIds.length, matchedIds,
    input: snap.rows.reduce((s, r) => s + r.input, 0),
    output: snap.rows.reduce((s, r) => s + r.output, 0),
    fixed: compare('fixed'),
    rule: compare('rule'),
    model: compare('model'),
  };
}
if (import.meta.main) console.log(JSON.stringify(planningExperiment(), null, 2));
