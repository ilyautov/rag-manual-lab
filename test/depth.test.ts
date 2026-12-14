import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pairsExperiment } from '../labs/depth/pairs.ts';
import { annExperiment, recording, sql } from '../labs/depth/ann.ts';
import { lateExperiment } from '../labs/depth/late.ts';
import { claimsExperiment, parse } from '../labs/depth/claims.ts';
import { planningExperiment, stored } from '../labs/depth/planner.ts';
import { depthNumbers } from '../scripts/numbers-depth.ts';

test('18. Вторая достаточная карточка побеждает в BM25. Критерий обучения меняет знак', () => {
  const x = pairsExperiment();
  assert.deepEqual(
    x.hits.map((h) => h.id),
    ['B', 'A', 'C'],
  );
  assert.deepEqual([x.ab.gradient[2], x.ac.gradient[2]], [0.25, -0.25]);
  assert.deepEqual([x.ab.update[2], x.ac.update[2], x.bc.update[2]], [-0.75, 0.75, 1.5]);
  assert.deepEqual([x.ab.update[5], x.ac.update[5], x.reviewed.first[5]], [0, 1.5, 1.5]);
  assert.equal(x.reviewed.first[2], 1.125);
  assert.equal(x.ab.fitted[2].toFixed(3), '-3.249');
  assert.equal(x.reviewed.fitted[2].toFixed(3), '1.542');
});

test('19. SQL загружает изолированные таблицы, план каждого поиска входит в измерение', () => {
  const s = sql();
  assert.match(s, /^BEGIN;/);
  assert.match(s, /CREATE TEMP TABLE catalog/);
  assert.match(s, /EXPLAIN \(ANALYZE, TIMING OFF, BUFFERS, FORMAT JSON\)/);
  assert.match(s, /ROLLBACK;$/);
  assert.equal(s.split('\n').filter((x) => /^\d+\t/.test(x)).length, 20106);
});

test('19. Точный эталон и фильтры перепроверены для всех 600 запросов снимка', () => {
  const { series } = annExperiment();
  assert.deepEqual(
    series.map((x) => [x.hits, x.empty, x.short, x.fullMiss]),
    [
      [300, 0, 0, 0],
      [282, 0, 0, 17],
      [282, 0, 0, 17],
      [300, 0, 0, 0],
      [78, 222, 95, 0],
      [271, 0, 0, 27],
    ],
  );
  assert.deepEqual(
    series.map((x) => x.p95),
    [13.624, 5.892, 1.552, 5.948, 4.156, 13.352],
  );
  assert.deepEqual(series[4].sample, { q: 0, ids: [1400, 10300], gold: [1400, 5800, 10300] });
  assert.deepEqual(series[5].sample.ids, [1400, 10300, 13901]);
  assert.deepEqual([series[4].filter, series[5].filter], [38, 175]);
});

test('19. Пересборка меняет состав троек при одном наборе векторов', () => {
  const { series, slots } = annExperiment(recording('ann-repeat.json'));
  assert.deepEqual(
    series.map((r) => r.hits),
    [300, 286, 286, 300, 76, 270],
  );
  assert.deepEqual(
    series.slice(3).map((r) => r.p95),
    [2.035, 1.304, 2.945],
  );
  assert.equal(slots - series[4].hits - series[4].empty, 1);
  assert.equal(series[4].wrong!.ids.length, 3);
});

test('19. Закрытый номер останавливает сверку. Неверная точная тройка тоже', () => {
  const raw = JSON.parse(readFileSync(new URL('../labs/depth/ann.json', import.meta.url), 'utf8'));
  raw.arms[0].obs[0].ids = [50];
  assert.throws(() => annExperiment(raw), /нарушение фильтра/);
  raw.arms[0].obs[0].ids = [1];
  assert.throws(() => annExperiment(raw), /Расхождение/);
});

test('22. Равное число попаданий у страницы и пары скрывает разные ошибки', () => {
  const rows = lateExperiment();
  assert.deepEqual(
    rows.map((x) => x.wins),
    [3, 6, 5, 4, 4, 3],
  );
  assert.deepEqual(
    rows.map((x) =>
      x.trials
        .filter((t) => t.rank !== 1)
        .map((t) => t.id)
        .join(''),
    ),
    ['ACF', '', 'B', 'AC', 'BF', 'ACE'],
  );
  assert.deepEqual(
    rows.slice(3).map((x) => x.trials[1].top),
    ['B', 'A', 'B'],
  );
  assert.deepEqual(
    rows.slice(3, 5).map((x) => x.trials[1].score.toFixed(4)),
    ['0.6232', '0.5958'],
  );
});

test('24. Исправление имени изменяет связи, не удаляя основание жалобы', () => {
  const { before, after, created, retired } = claimsExperiment();
  assert.equal(before.rows.length, 8);
  assert.deepEqual(
    before.local.map((x) => x.target),
    ['Липа', 'Клён'],
  );
  assert.deepEqual(
    after.local.map((x) => x.target),
    ['Липа'],
  );
  assert.deepEqual(after.local[0].via, ['C1', 'C2', 'C8']);
  assert.deepEqual(before.one.lost, ['экран', 'пломба', 'ручка']);
  assert.deepEqual(before.two.lost, after.one.lost);
  assert.deepEqual(before.table.wrong, before.two.wrong);
  assert.deepEqual(before.one.wrong, [{ id: 'C8', desk: 'Клён', issue: 'код' }]);
  assert.deepEqual([before.one.valid, before.two.valid, after.one.valid], [3, 5, 6]);
  assert.deepEqual([retired, created], [1, 2]);
});

test('24. Две стойки или две темы требуют ручной проверки', () => {
  assert.equal(parse('Стойка «Ива» и стойка «Клён» отклонили код.', true), null);
  assert.equal(parse('Стойка «Ива». Не работают экран и код.', true), null);
  assert.equal(parse('Код не принят.', true), null);
});

test('25. Результаты решений сверяются только по достигнутым состояниям', () => {
  const { fixed, rule, model, same, distinct, input, output } = planningExperiment();
  const states = [fixed, rule, model];
  assert.deepEqual([same, distinct, input, output], [8, 18, 4435, 42]);
  assert.deepEqual(
    states.map((x) => x.correct),
    [7, 8, 1],
  );
  assert.deepEqual(
    states.map((x) => [x.calls, x.spent]),
    [
      [12, 18],
      [17, 25],
      [0, 0],
    ],
  );
  assert.deepEqual(
    states.map((x) => x.answers),
    [2, 3, 0],
  );
  assert.deepEqual([model.transfers, model.blocked, model.unique, model.choices], [5, 3, 6, 8]);
  assert.deepEqual(model.rows[1].used, ['step-5']);
  assert.deepEqual(
    rule.rows[2].trace.flatMap((t) => t.sources),
    ['S1', 'D1', 'M1', 'B'],
  );
  for (const x of states) {
    assert.equal(x.wrong, 0);
    assert.equal(x.exhausted, 0);
    assert.ok(x.rows.every((r) => r.trace.length <= 5 && r.spent <= 7));
  }
});

test('25. Исправление только первого шага не спасает маршрут по Клёну', () => {
  const data = stored();
  data.rows.find((r) => r.id === 'step-5')!.text = 'zone';
  const one = planningExperiment(data).model.rows[1];
  assert.equal(one.reason, 'invalid');
  assert.deepEqual(one.used, ['step-5', 'step-6']);
  data.rows.find((r) => r.id === 'step-6')!.text = 'tariff';
  const both = planningExperiment(data).model.rows[1];
  assert.deepEqual(both.used, ['step-5', 'step-6', 'step-7', 'step-8']);
  assert.equal(both.hours, '12');
  assert.equal(both.ok, true);
});

test('25. Пропуск записи и дублирование состояния обнаруживаются до запуска', () => {
  const data = stored();
  assert.throws(() => planningExperiment({ ...data, promptsHash: 'old' }), /другие запросы/);
  data.rows[1].id = data.rows[0].id;
  assert.throws(() => planningExperiment(data), /Неполные ответы/);
});

test('Новые подстановки глав пересчитываются из опыта', () => {
  const out = depthNumbers();
  assert.equal(out.pairs.ab.gradient, '0,25');
  assert.equal(out.pairs.ab.delta, '−0,75');
  assert.equal(out.ann.more2.recall, '90,3%');
  assert.equal(out.late.pair.a, '0,6144');
  assert.equal(out.graph.one.lost, 'экран, пломба, ручка');
  assert.deepEqual([out.planner.extraUnits, out.planner.extraCalls], [7, 5]);
});
