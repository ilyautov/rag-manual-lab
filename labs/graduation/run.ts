import { parseArgs } from 'node:util';
import { audit, drafts, loadResults } from './audit.ts';
import { cases } from './cases.ts';
import { report } from './check.ts';
import { decide } from './workflow.ts';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    json: { type: 'boolean' }, results: { type: 'string' },
    reference: { type: 'boolean' }, student: { type: 'boolean' },
  },
});
if (values.reference && values.student) throw Error('Выберите один режим');
const mode = values.reference ? 'Эталон · decide' : 'Студент · solve';
const record = loadResults(values.results);
const solve = values.reference ? decide : (await import('./student.ts')).solve;

if (positionals.length) {
  const row = cases.find((c) => c.before.id === positionals[0]);
  if (!row || positionals.length !== 1) throw Error('Укажите одно имя опыта из npm run graduation');
  const { before, now } = row;
  const { model, date } = record;
  const entry = drafts(record).find(r => r.id === before.id);
  const draft = entry && (values.reference ? audit(record).runs.find(r => r.id === before.id) : {
    raw: entry.text, strict: report(solve, before, now, entry.text),
  });
  console.log(JSON.stringify({ mode, id: before.id, ...report(solve, before, now),
    ...(draft ? { model, date, comparison: draft } : {}) }, null, 2));
} else if (values.reference) {
  const summary = audit(record);
  const { controls, modes, runs, model, date } = summary;
  if (controls.some((c) => !c.passed)) throw Error('Проверьте разметку');
  if (values.json) console.log(JSON.stringify({ mode, ...summary }, null, 2));
  else {
    console.log(mode, '· Сообщения не отправляются.');
    console.table(controls.map(({ id, expected, result, passed }) => ({
      id, expected, status: result.status, canSend: result.canSend, passed, reason: result.reason,
    })));
    console.log('Снимок', model, date, 'и те же карточки без модели');
    console.table(runs.map(({ id, strict, calculated, template }) => ({
      id, last: template.expected?.last, mismatches: strict.mismatches?.join(', ') || '',
      strict: strict.status, calculated: calculated.status, template: template.status,
    })));
    console.table(modes);
  }
} else {
  const rows = cases.map(({ before, now }) => ({ id: before.id, ...report(solve, before, now) }));
  if (values.json) console.log(JSON.stringify({ mode, rows }, null, 2));
  else {
    console.log(mode, '· Без модели. Для разбора сохранённого черновика укажите имя карточки.');
    console.table(rows.map(({ id, result, firstDifference, passed }) => ({
      id, status: result?.status, canSend: result?.canSend, firstDifference, passed,
    })));
  }
}
