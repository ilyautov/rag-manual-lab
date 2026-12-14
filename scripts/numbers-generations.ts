import { ids, options } from '../labs/generations/archive.ts';
import { common, limits, overview, pair, results, wrapping } from '../labs/generations/run.ts';
import { grade, trials } from '../labs/generations/grade.ts';
import { decide } from '../labs/graduation/workflow.ts';

export function modelNumbers() {
  const { storage, actions } = results('q35_4');
  const rule = storage.runs.find((r) => r.id === 'rules')!;
  const small = results('q3i_4').storage.runs.find((r) => r.id === 'rules')!;
  const tasks = grade(decide);
  if (tasks.some((t) => !t.passed)) throw Error('Проверьте эталон главы 39');
  const checks = trials();
  const pairs = new Set(checks.map(({ before, now }) => JSON.stringify([before, now])));
  const unique = new Set(checks.map(({ before, now, raw, calculate }) => JSON.stringify([before, now, raw, calculate])));
  const journal = ids.map(limits);
  const texts = journal.reduce((n, x) => n + x.cards.text + x.states.text, 0);
  return {
    common: common(),
    budget: options.num_predict, texts, pairs: pairs.size, unique: unique.size,
    blocks: tasks.filter(x => x.actual === 'blocked').length,
    thinking: limits('q3_4'), instruct: limits('q3i_4'), server: limits('q4'),
    ...Object.fromEntries(ids.map((id) => [id, overview(id)])),
    n: ids.length, cards: storage.runs.length, states: actions.distinct, paths: actions.runs,
    old: JSON.parse(small.raw).last, next: JSON.parse(rule.raw).last,
    lost: pair('q3i_4', 'q35_4').strict.lost.join(', '),
    onlyDate: storage.runs.filter((r) => r.strict.mismatches?.join() === 'last').length,
    unwrapped: wrapping('q4').after.eligible,
    tasks: tasks.length, replies: ids.length * (storage.runs.length + actions.distinct),
  };
}
