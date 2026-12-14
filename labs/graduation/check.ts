import { cases } from './cases.ts';
import { answerKey, compare, draftKey } from './oracle.ts';
import { decide, type Request, type Decision } from './workflow.ts';

export type Solver = (before: Request, now: Request, raw?: string) => Decision;

export function report(candidate: Solver, before: Request, now: Request, raw?: string, calculate = false) {
  const key = raw === undefined ? answerKey(before.id) : draftKey(before.id, raw, calculate);
  try {
    const result = candidate(structuredClone(before), structuredClone(now), raw);
    const firstDifference = compare(key, result);
    return { result, firstDifference, passed: !firstDifference };
  } catch (err) {
    return { result: null, firstDifference: String(err), passed: false };
  }
}

export function grade(candidate: Solver) {
  function trial(id: string, before: Request, now: Request, raw?: string) {
    const { result, firstDifference, passed } = report(candidate, before, now, raw);
    return { id, got: result?.status, firstDifference, passed };
  }
  const tasks = cases.map(({ before, now }) => trial(before.id, before, now));
  const a = cases[0].before;
  const correct = { days: 2, extend: false, start: 'notice', last: '2026-12-14', source: 2 };
  const trials = [
    ['дословно', JSON.stringify(correct)], ['формат', '{'],
    ['отрицание', JSON.stringify({ ...correct, extend: true })],
    ['лист', JSON.stringify({ ...correct, source: 1 })],
    ['единица', JSON.stringify({ ...correct, days: '2 часа' })],
    ['лишнее', JSON.stringify({ ...correct, paid: true })],
    ['дата', JSON.stringify({ ...correct, last: '2026-12-15' })],
  ];
  for (const [id, raw] of trials) tasks.push(trial(id, a, a, raw));
  return tasks;
}
if (import.meta.main) {
  const reference = process.argv.includes('--reference');
  const results = grade(reference ? decide : (await import('./student.ts')).solve);
  console.log(reference ? 'Эталон · decide' : 'Студент · solve');
  console.table(results);
  console.log('Пройдено', results.filter((row) => row.passed).length, 'из', results.length);
  if (results.some((row) => !row.passed)) process.exitCode = 1;
}
