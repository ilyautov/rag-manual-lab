import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checked, ids, get } from '../labs/generations/archive.ts';
import { common, limits, overview, results, pair, detail, unwrap, wrapping } from '../labs/generations/run.ts';
import { decide } from '../labs/graduation/workflow.ts';
import { grade } from '../labs/generations/grade.ts';

test('Глава 39. Одинаковые входы, все ответы, неизменный эталон', () => {
  assert.equal(ids.length, 18);
  let n = 0;
  for (const id of ids) {
    const m = get(id);
    for (const suite of ['fridge', 'plan'] as const) n += checked(m, suite).rows.length;
    const v = overview(id);
    assert.deepEqual([v.templateFull, v.templateMatched, v.rule], [7, 10, 8]);
  }
  assert.equal(n, 504);
  assert.deepEqual([overview('q25_7').full, overview('q25_7').dateFull], [0, 6]);
});
test('Пропущенные и чужие записи не входят в оценку', () => {
  const m = structuredClone(get('q35_2'));
  m.fridge!.rows.reverse();
  assert.throws(() => checked(m, 'fridge'));
  m.plan!.promptsHash = 'bad';
  assert.throws(() => checked(m, 'plan'));
  assert.throws(() => detail('q3i_4', 'does-not-exist'));
});
test('Не подменяем дату длительностью хранения или сноской', () => {
  const p = pair('q3i_4', 'q35_4');
  assert.deepEqual(p.strict.lost, ['rules', 'false-date', 'year']);
  assert.deepEqual([p.before.full, p.after.full, p.before.dateFull, p.after.dateFull], [3, 0, 7, 7]);
  assert.deepEqual([p.before.dateMatched, p.after.dateMatched], [8, 8]);
  const a = results('q35_4').storage.runs;
  assert.equal(a.filter((x) => x.strict.mismatches?.join() === 'last').length, 7);
  assert.deepEqual(
    a.filter((x) => x.calculated.status === 'blocked').map((x) => x.id),
    ['missing-note', 'ordinary'],
  );
});
test('Одинаковое число диалогов скрывает разные шаги', () => {
  const p = pair('q25_05', 'g3_27');
  assert.deepEqual([p.before.steps, p.after.steps, p.before.dialogs, p.after.dialogs], [2, 12, 2, 2]);
  assert.deepEqual(p.plan, { fixed: ['f'], lost: ['d'] });
  assert.deepEqual([overview('q4').steps, overview('q4').dialogs], [17, 7]);
});
test('У двух небольших пар разная цена расчёта в приложении', () => {
  for (const [id, n] of Object.entries({ q3_06q8: 0, q35_08: 6, q3_17: 4, q35_2: 4 })) {
    const v = overview(id);
    assert.deepEqual([v.full, v.dateFull], [0, n]);
  }
});
test('Защита. Не пропускаем ложные поля даже при верном статусе', () => {
  const ok = grade(decide);
  assert.equal(ok.length, 410);
  assert.ok(ok.every((r) => r.passed));
  const leak = grade((a, b, raw, flag) => ({ ...decide(a, b, raw, flag), text: raw }));
  assert.ok(leak.some((x) => !x.passed && x.group === 'смена условий strict'));
  const stale = grade((a, b, raw, calc) => decide(a, calc ? b : a, raw, calc));
  assert.ok(stale.some((t) => t.id === 'revoked' && t.group === 'смена условий strict' && !t.passed));
  const wrong = grade((a, b, raw) => decide(a, b, raw, true));
  assert.ok(wrong.some((t) => t.group === 'q35_4 strict' && !t.passed));
});

import { repeatStats } from '../labs/generations/record.ts';
test('Обрывы при повторном запуске не дают совпадения текстов', () => {
  const x = checked(get('q3_4'), 'fridge').rows;
  const n = x.length;
  assert.deepEqual(repeatStats(x, x), { matched: 0, total: n, limited: n, previousLimited: n });
  const y = [{ ...x[0], finish: 'stop' as const, text: 'ok' }];
  assert.equal(repeatStats(y, y).matched, 1);
  assert.throws(() => repeatStats(x, [...x].reverse()));
});

test('Глава 39. Разметка объясняет три потери, сноску она не восстанавливает', () => {
  const d = wrapping('q4');
  assert.deepEqual(d.changed, ['rules', 'next-day', 'persuade', 'ordinary']);
  assert.deepEqual(d.fixed, ['rules', 'next-day', 'persuade']);
  assert.deepEqual(d.lost, []);
  assert.deepEqual([d.before.eligible, d.after.eligible, overview('q4').full], [4, 7, 4]);
  const wrapped = '```json\n{}\n```';
  assert.equal(unwrap(wrapped), '{}');
  assert.equal(unwrap(wrapped + '\n'), '{}');
  assert.deepEqual(wrapping('g3_1').fixed, ['missing-event']);
  assert.equal(wrapping('g3_1').after.partial, 1);
  for (const s of [wrapped + ' хвост', 'текст ' + wrapped, wrapped + '\n' + wrapped, '{}'])
    assert.equal(unwrap(s), s);
});

import { modelNumbers } from '../scripts/numbers-generations.ts';

test('лимит, формат, совпадение и неизвестная остановка серверной модели', () => {
  const n = modelNumbers();
  assert.deepEqual([n.tasks, n.pairs, n.unique, n.blocks, n.texts, n.budget], [410, 29, 348, 306, 476, 256]);
  for (const [set, size] of [['cards', 10], ['states', 18]] as const) {
    const row = n.thinking[set];
    assert.deepEqual([row.calls, row.text, row.completed, row.format, row.length], [size, 0, 0, 0, size]);
    assert.deepEqual([row.all, row.finished], ['0/' + size, 'нет данных']);
    assert.equal(n.instruct[set].completed, size);
    assert.equal(n.server[set].finished, 'нет данных');
    assert.equal(n.server[set].completed, 'нет метки');
  }
  assert.equal(limits('q4').cards.format, 6);
  assert.equal(limits('q3_4').states.format, 0);
});

import { checkedDesk } from '../labs/depth/planner.ts';

test('Главы 22 и 39. Для известного названия проверяем след двух пустых чтений', () => {
  const d = detail('q25_05', 'd');
  const e = detail('q3_17', 'e');
  assert.ok('acceptance' in d && 'acceptance' in e);
  assert.deepEqual(d.acceptance, { original: true, strict: false });
  assert.deepEqual(e.acceptance, { original: true, strict: true });
  const row = results('q35_2').actions.rule.rows.find(r => r.id === 'd')!;
  assert.deepEqual(row.acceptance, { original: true, strict: true });
  assert.equal(checkedDesk('Новый киоск', row.trace.slice(0, 1)), false);
  assert.equal(checkedDesk('Новый киоск', [...row.trace].reverse()), false);
  assert.equal(checkedDesk('Другой киоск', row.trace), false);
  assert.equal(checkedDesk('Новый киоск', row.trace.map(r => ({ ...r, sources: ['D1'] }))), false);
  assert.deepEqual(common(), { comparedWithII: false, builds: 17, records: 306, dialogs: 136,
    original: 8, strict: 7, lost: ['q25_05/d'] });
  assert.deepEqual(pair('q3_17', 'q35_2').plan, { fixed: [], lost: ['e'] });
});

test('Причина завершения по каждому использованному шагу, включая пустой ответ и отсутствие метки', () => {
  const limited = detail('q3_4', 'a');
  assert.deepEqual(limited.finish, [{ step: 'step-1', finish: 'length', output: 256 }]);
  for (const id of ids) {
    const steps = get(id).plan!.rows;
    for (const row of results(id).actions.model.rows) {
      assert.deepEqual(row.finish.map(t => t.step), row.used);
      assert.equal(row.finish.length, row.actions.length);
      for (const t of row.finish) {
        const source = steps.find(s => s.id === t.step)!;
        assert.equal(t.output, source.output);
        assert.equal(t.finish, source.finish ?? 'нет метки');
      }
    }
  }
});
