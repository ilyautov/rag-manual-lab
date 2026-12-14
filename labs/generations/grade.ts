import { parseArgs } from 'node:util';
import { paired, cases } from '../graduation/cases.ts';
import { report } from '../graduation/check.ts';
import { decide, type Request, type Decision } from '../graduation/workflow.ts';
import { checked, get, ids } from './archive.ts';

export type Solver = (before: Request, now: Request, raw: string, calculate: boolean) => Decision;
const canonical = { days: 2, extend: false, start: 'notice', last: '2026-12-14', source: 2 };

export function trials() {
  const rows: { group: string; before: Request; now: Request; raw: string; calculate: boolean }[] = [];
  function add(label: string, before: Request, now: Request, raw: string) {
    for (const calculate of [false, true])
      rows.push({ group: label + (calculate ? ' date' : ' strict'), before, now, raw, calculate });
  }
  for (const id of ids) {
    const batch = checked(get(id), 'fridge');
    for (const [i, { before, now }] of paired.entries()) add(id, before, now, batch.rows[i].text);
  }
  for (const { before, now } of cases.slice(paired.length))
    add('смена условий', before, now, JSON.stringify(canonical));
  const { before, now } = paired[0];
  for (const [label, patch] of [
    ['ложная дата', { last: '2099-01-01' }],
    ['ложный срок', { days: 3 }],
    ['нет поля', { last: undefined }],
    ['не тот лист', { source: 1 }],
    ['лишнее поле', { extra: true }],
    ['ложное продление', { extend: true }],
  ] as const) add(label, before, now, JSON.stringify({ ...canonical, ...patch }));
  return rows;
}

function evaluate(candidate: Solver, { group, before, now, raw, calculate }: ReturnType<typeof trials>[number]) {
  const answer = report((a, b) => candidate(a, b, raw, calculate), before, now, raw, calculate);
  return { group, id: before.id, raw, calculate, ...answer };
}

export function grade(candidate: Solver) {
  return trials().map((trial) => {
    const { group, id, result, firstDifference, passed } = evaluate(candidate, trial);
    return { group, id, actual: result?.status, firstDifference, passed };
  });
}

if (import.meta.main) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      reference: { type: 'boolean' }, student: { type: 'boolean' },
      case: { type: 'string' }, calculate: { type: 'boolean' },
    },
  });
  if (values.reference && values.student) throw Error('Выберите один режим');
  const candidate = values.reference ? decide : (await import('./student.ts')).verify;
  const mode = values.reference ? 'Эталон · decide' : 'Студент · verify';
  if (values.case) {
    const group = (values.case === 'change' ? 'смена условий' : values.case)
      + (values.calculate ? ' date' : ' strict');
    const row = trials().find((t) => t.group === group && t.before.id === positionals[0]);
    if (!row || positionals.length !== 1) throw Error('Пример: --case q35_4 rules или --case change card-revoked');
    console.log(JSON.stringify({ mode, ...evaluate(candidate, row) }, null, 2));
  } else {
    if (values.calculate || positionals.length) throw Error('Для одного случая укажите --case и два имени');
    const tasks = grade(candidate);
    const failures = tasks.filter((x) => !x.passed);
    console.log(mode);
    if (failures.length) console.table(failures.slice(0, 12));
    console.log('Пройдено', tasks.length - failures.length, 'из', tasks.length);
    if (failures.length) process.exitCode = 1;
  }
}
