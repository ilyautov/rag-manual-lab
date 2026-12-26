import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { saved, table, words } from '../labs/pages/read.ts';
import { contrast, decodeVectors } from '../labs/search/bench.ts';
import { pgEnv, summarize, quantile } from '../labs/platform/probe.ts';
import { shift, costs, queue } from '../labs/platform/decision.ts';
import { partition, fit, archive, run, features, extract, report } from '../labs/library/project.ts';
import { hash, contains } from '../labs/library/text.ts';
import { assess } from '../labs/library/read.ts';
import { invert, stats } from '../labs/library/postings.ts';
import { buildIndex, bm25Search } from '../src/bm25.ts';
import { expanded } from '../scripts/numbers-expanded.ts';
const load = (name: string) =>
  JSON.parse(readFileSync(new URL('../labs/' + name + '.json', import.meta.url), 'utf8'));
const numbers = expanded();
test('Скан, повторный разбор ячеек и потеря сноски', () => {
  const { modes, image } = saved();
  assert.deepEqual(
    modes.map((m) => [m.exact, m.approved]),
    [
      [9, true],
      [3, false],
      [9, true],
    ],
  );
  const row = words(load('pages/ocr').tsv[0].tsv);
  assert.deepEqual(table(row.reverse()).cells, modes[0].cells);
  assert.equal(table(row.filter((x) => x.y < 890)).approved, false);
  assert.equal(table(row.filter((x) => x.text !== '2')).approved, false);
  assert.deepEqual(
    image.rows.map((x) => x.status),
    ['irrelevant', 'relevant', 'irrelevant', 'relevant', 'irrelevant'],
  );
  assert.match(image.rows[1].evidence, /со дня уведомления/);
  assert.doesNotMatch(image.rows[3].evidence, /уведомления/);
});
test('Реальные плотные векторы, ранги каждой карточки и условия запроса', () => {
  const d = load('search/nomic');
  assert.deepEqual([d.docPrefix, d.queryPrefix], ['search_document: ', 'search_query: ']);
  assert.deepEqual(
    contrast().map((v) => v.ranks.map((r) => r.rank)),
    [
      [1, 1, 1, 4, 1, 3, 1, 1, 1, 1, 1, 1],
      [1, 1, 2, 47, 22, 32, 1, 1, 1, 2, 1, 1],
    ],
  );
  assert.throws(() => decodeVectors({ ...d, fingerprint: 'old' }, true));
  assert.throws(() => decodeVectors({ ...d, data: d.data.slice(4) }, true));
  assert.deepEqual([numbers.bge.mrr, numbers.nom.mrr], ['0,882', '0,675']);
});
test('Три сервера, точные соседи, закрытые копии и предметная разметка', () => {
  const s = summarize();
  assert.deepEqual([s.all, s.allowed, s.dim, s.n, s.k], [70, 58, 1024, 12, 3]);
  for (const r of [s.pg, s.qd, s.es])
    assert.deepEqual([r.match, r.leaks, r.recall, r.useful], [12, 0, 36, 11]);
  for (const r of [s.qd, s.es]) {
    assert.equal(r.leaked, 12);
    assert.deepEqual(
      r.load.map((x) => [x.c, x.n, x.errors]),
      [1, 8, 1, 8].map((c) => [c, 120, 0]),
    );
    assert.ok(r.load.every((x) => x.tail >= x.median && x.median > 0));
  }
  assert.throws(() => summarize({ ...load('platform/run'), signature: 'old' }));
});
test('Ближайший ранг, ожидание, отказ без занятия места', () => {
  assert.equal(quantile([80, 10, 1, 90], 0.5), 10);
  assert.throws(() => quantile([], 1));
  const { peak, slow } = shift();
  assert.deepEqual(peak, { served: 76, dropped: 24, worst: 100 });
  assert.deepEqual(slow, { served: 100, dropped: 0, worst: 80 });
  assert.equal(queue(30).rows[4].accepted, false);
  assert.equal(queue(30).rows[5].accepted, true);
});
test('Структура обращений и безубыточность', () => {
  const { base, next, stress, small, tight } = shift();
  assert.ok(
    base.rate < next.rate &&
      base.direct > next.direct &&
      base.free > next.free &&
      base.balanced > next.balanced,
  );
  assert.deepEqual([tight.saving, small.saving, stress.saving, tight.minimum], [304720, -20440, 45520, 1692]);
  assert.ok(Math.abs(costs().unit - 29.56) < 1e-8);
  assert.ok(costs(1691).saving <= 0 && costs(1692).saving > 0);
  assert.equal(costs(12345, 0.6, 0.1, 0.02, 12, 300, 29560).minimum, 1001);
  assert.equal(costs(1000, 0).perClosed, null);
  assert.throws(() => costs(150, 1.2));
  assert.ok(costs(1691).saving <= 0 && costs(1692).saving > 0);
  const slower = (n: number, auditPrice = 24) => costs(n, 0.6, 0.1, 0.02, 12, 300, 50000, 1.4, 7, auditPrice);
  assert.equal(slower(12000).after, 530480);
  assert.equal(slower(12000).minimum, 2506);
  assert.ok(slower(2505).saving < 0 && slower(2506).saving > 0);
  assert.ok(Math.abs(slower(100, 35).review - slower(100).review - 66) < 1e-9);
  assert.throws(() => slower(10, -1));
  assert.equal(costs(2000, 0.1, 0.1, 0.5).minimum, null);
});
test('Инвертирование не меняет полный результат и разрешение равных баллов', () => {
  const ix = buildIndex([
    { id: 'b', text: 'возврат заказа' },
    { id: 'a', text: 'возврат заказа' },
    { id: 'z', text: 'возврат покупки' },
  ]);
  const other = invert(ix);
  for (const q of ['возврат возврат', 'покупки', 'заказ и возврат', 'где', 'xyz', '']) {
    assert.deepEqual(other.search(q).hits, bm25Search(ix, q));
  }
  assert.deepEqual(
    other.search('возврат заказа').hits.map((x) => x.id),
    ['a', 'b', 'z'],
  );
  const s = stats();
  assert.deepEqual(
    [s.exact, s.terms, s.entries, s.lookups, s.seen, s.hits],
    [160, 54139, 340065, 32560, 552, 531],
  );
});
const example = (id: number, context: string, question: string, part: 'train' | 'validation' = 'train') => ({
  id,
  context,
  question,
  part,
  answers: ['чайник'],
});
test('Разбиение исключает совпавшие тексты, вопросы и повторные абзацы', () => {
  const a = partition([
    example(1, 'Ёж  живёт', 'текст'),
    example(2, 'еж живет', 'повтор', 'validation'),
    example(3, 'дом', 'ПОВТОР'),
    example(4, 'сад', 'цветы'),
    example(5, 'сад', 'яблоки'),
  ]);
  assert.equal(a.overlap, 1);
  assert.equal(a.train.length, 1);
  assert.ok(a.excluded.has(hash('еж живет')));
  assert.equal(a.train[0].key, hash('сад'));
});
test('Парная функция, направление градиента, число и выбор предложения', () => {
  assert.deepEqual(
    fit([
      [1, 0],
      [-1, 0],
    ]),
    [0, 0],
  );
  assert.ok(fit([[1, 0]])[0] > 0);
  assert.throws(() => fit([]));
  assert.equal(features('Какой заказ 405', 'Заказ 40', 1)[5], 0);
  assert.equal(features('Заказ 405', 'Заказ 405', 1)[5], 1);
  assert.equal(extract('чайник', 'Срок завтра. Чайник готов.'), 'Чайник готов.');
});
test('Сквозной расчёт на отдельном мини-корпусе и пустая выдача', () => {
  const data = [
    example(1, 'Чайник холодный', 'холодный чайник'),
    example(2, 'Чайник горячий', 'горячий чайник'),
    example(3, 'Чайник стеклянный', 'стеклянный', 'validation'),
  ];
  const task = run(data);
  assert.equal(task.result.pairs, 2);
  assert.equal(task.result.rows[0].hard, 1);
  assert.equal(task.ask('стеклянный').context, 'Чайник стеклянный');
  assert.equal(task.ask('неизвестное').decision, 'no-match');
});
test('Два набора TyDiQA-GoldP, разные абзацы и одни и те же параметры', () => {
  const a = archive(),
    b = archive('repeat');
  assert.deepEqual([a.w, a.wr], [b.w, b.wr]);
  const all = [...a.rows, ...b.rows];
  assert.equal(new Set(all.map((r) => r.doc)).size, 640);
  assert.equal(new Set(all.map((r) => r.id)).size, 640);
  assert.equal(new Set(all.map((r) => r.titleHash)).size, 640);
  for (const r of [a, b]) {
    assert.deepEqual([r.documents, r.held, r.overlap, r.train, r.pairs], [6512, 778, 9, 480, 350]);
    for (const t of r.rows) assert.deepEqual([!!t.hard, !!t.random], [!!t.bm, !!t.bm]);
    const s = report(r);
    assert.ok(s.ci.lo < s.ci.hi && s.ci.hi < 0);
  }
  assert.deepEqual(
    [a, b].map((r) => {
      let v = report(r);
      return [
        v.bm.top,
        v.random.top,
        v.hard.top,
        v.gains,
        v.losses,
        v.support,
        v.oracle,
        v.incidental,
        v.full,
        r.rows.filter((x) => x.bmSupport).length,
      ];
    }),
    [
      [89, 87, 74, 3, 18, 44, 100, 0, 159, 52],
      [270, 259, 219, 11, 62, 134, 301, 2, 476, 163],
    ],
  );
  assert.deepEqual(
    load('library/speed').rows.map((r: { id: number }) => r.id),
    a.rows.map((x) => x.id),
  );
});
test('Суммы вкладов двух смен лидера подтверждаются отдельным протоколом', () => {
  const first = archive();
  for (const [id, rows] of Object.entries<any[]>(load('library/cases'))) {
    const hit = first.rows.find((x) => x.id === +id)!;
    for (const row of rows) {
      assert.equal(row.right, hit.doc === row.d);
      assert.equal(
        row.c.reduce((a: number, b: number) => a + b, 0),
        row.total,
      );
      if (row.right) assert.deepEqual([row.rank, row.after], [hit.bm, hit.hard]);
    }
  }
});
test('Границы слов, отказы, совпадение с источником и эталоном независимы', () => {
  for (const [a, b] of [
    ['10,5 дней', '10'],
    ['10.5 кг', '5 кг'],
    ['−10', '10'],
    ['10', '−10'],
    ['315', '15'],
  ])
    assert.equal(assess(b, a, [a]).verbatim, false);
  assert.equal(contains('115 дней', '15'), false);
  assert.equal(contains('Уже 15, дней', '15 дней'), true);
  assert.deepEqual(assess('НЕТ', 'НЕТ', ['НЕТ']), {
    refusal: true,
    tokens: false,
    verbatim: false,
    exact: false,
    includes: false,
  });
  assert.deepEqual(assess('Да', 'Срок истёк', ['Да']), {
    refusal: false,
    tokens: false,
    verbatim: false,
    exact: true,
    includes: true,
  });
  assert.equal(assess('срок', 'Вышел срок.', ['да']).verbatim, true);
});
test('Протокол Qwen использует начало первой выборки и повторно использует одинаковый текст', () => {
  const q = load('library/reader'),
    first = archive().rows;
  q.rows.forEach((r: any, i: number) => {
    assert.equal(r.id, first[i].id);
    assert.equal(r.right, first[i].hard === 1);
    if (r.right) assert.deepEqual(r.found, r.oracle);
  });
  const m = numbers.llm;
  assert.deepEqual([m.calls, m.n, m.right, m.strict], ['101', '40', '19', '6']);
  assert.deepEqual(
    [m.found, m.oracle, m.empty].map((x) => [x.refuse, x.tokens, x.quote, x.exact, x.includes]),
    [
      ['20', '12', '11', '4', '9'],
      ['8', '18', '17', '7', '15'],
      ['30', '0', '0', '1', '1'],
    ],
  );
});
test('psql получает единственный сокет и только настройки отдельного стенда', () => {
  const env = { PGHOST: '/tmp/db', PGPORT: '18235', PGUSER: 'book', PGDATABASE: 'postgres', PATH: '/bin' };
  assert.deepEqual(pgEnv({ ...env, PGSERVICE: 'another', PGHOSTADDR: '192.0.2.1' }), env);
  assert.throws(() => pgEnv({ ...env, PGHOST: '/tmp/db,remote' }));
  assert.throws(() => pgEnv({ ...env, PGDATABASE: 'service=another' }));
});
test('Размеры до разбиения и общие документы первой проверки', () => {
  const p = load('library/profile');
  assert.deepEqual(
    [p.train.rows, p.validation.rows, p.train.raw, p.held, p.pool, p.shared],
    [6490, 812, 5743, 778, 5712, 0],
  );
  assert.equal(p.total, archive().documents);
});

import { windows, combine, denseSummary } from '../labs/library/dense.ts';
import { audit, signals } from '../labs/library/withdraw.ts';
import { verify } from '../labs/library/check.ts';
test('Общий размер окна и слияние двух ранжирований', () => {
  for (const raw of [
    'Русский текст 🚲 с переносом\nна вторую строку',
    'длинноесловобезпробела',
    'a\nb',
    '🚲🚲🚲',
  ]) {
    const pieces = windows(raw, 4);
    assert.equal(pieces.join(''), raw);
    assert.ok(pieces.every((s) => Array.from(s).length <= 4));
  }
  assert.throws(() => windows('x', 0));
  assert.equal(combine(['a', 'c'], ['b', 'c'])[0], 'c');
});
test('TyDiQA-GoldP с уменьшенной полкой, сравнение на тех же идентификаторах', () => {
  const labels = archive('repeat').rows;
  const runs = ['dense', 'nomic', 'whole'].map((name) => load('library/' + name));
  const [b, n, w] = runs.map((x) => denseSummary(x));
  for (const v of runs) {
    assert.deepEqual(
      v.rows.map((r: any) => [r.id, r.doc]),
      labels.map((r) => [r.id, r.doc]),
    );
    assert.deepEqual(
      v.rows.map((r: any) => r.bm),
      runs[0].rows.map((r: any) => r.bm),
    );
    assert.equal(v.digest, load(v === runs[1] ? 'search/nomic' : 'search/vectors').digest);
  }
  assert.deepEqual(
    [b, n, w].map((t) => [t.segments, t.split, t.bm.top, t.dense.top, t.hybrid.top]),
    [
      [496, 13, 347, 444, 402],
      [496, 13, 347, 199, 301],
      [480, 0, 347, 443, 402],
    ],
  );
  assert.deepEqual([b.both, b.bmOnly, b.denseOnly, b.neither, b.lost, b.found], [340, 7, 104, 29, 53, 4]);
  assert.ok(b.hybrid.lo > 0 && n.hybrid.hi < 0);
});
test('Скрытый абзац, перенос порога и консервативная обработка пустой выдачи', () => {
  const d = load('library/withdraw'),
    r = audit(d),
    ids = [...archive().rows, ...archive('repeat').rows];
  assert.deepEqual(
    d.map((x: any) => x.id),
    ids.map((r) => r.id),
  );
  assert.deepEqual(
    d.map((x: any) => x.visible.right),
    ids.map((r) => r.bm === 1),
  );
  assert.ok(d.every((x: any) => !x.hidden.right && x.visible.best >= x.hidden.best));
  assert.deepEqual([r.unchanged, r.same, r.train, r.n], [210, 178, 160, 480]);
  assert.deepEqual(
    [r.score, r.gap, r.relax].map((x) => [x.open, x.right, x.hidden]),
    [
      [91, 79, 14],
      [133, 123, 16],
      [240, 198, 84],
    ],
  );
  assert.deepEqual(signals([], 'a'), { right: false, best: 0, gap: 0 });
});
test('При сверке игнорируем часы, сохраняем все остальные поля', () => {
  const original = archive(),
    r = archive();
  r.ms += 2;
  r.rows[0].elapsed += 1;
  assert.equal(verify(r, original), 160);
  r.rows[0].bm = -1;
  assert.throws(() => verify(r, original));
});
test('У статьи из проверки нельзя взять для обучения другой абзац под тем же заголовком', () => {
  const a = partition([
    { ...example(1, 'Новый абзац', 'Один'), title: 'Ёж' },
    { ...example(2, 'Старый абзац', 'Два', 'validation'), title: 'еж' },
    { ...example(3, 'Подробнее', 'Три', 'validation'), title: 'Еж' },
    { ...example(4, 'Другой текст', 'Четыре'), title: 'Сад' },
  ]);
  assert.equal(a.train.length, 1);
  assert.equal(a.test.length, 1);
  assert.ok(a.docs.has(hash('новый абзац')) && a.excluded.has(hash('новый абзац')));
  assert.equal(a.train[0].id, 4);
});
test('Оба читателя получают одни и те же абзацы, цена фильтра считается по очереди', () => {
  assert.deepEqual(numbers.paired, { both: '5', extractOnly: '7', quoteOnly: '3', neither: '25' });
  assert.deepEqual([numbers.rep.add, numbers.rep.drop], ['8', '37']);
  for (const key of ['gap', 'relax']) {
    const { support, missing, cost } = numbers.risk[key];
    assert.equal(Number(support) + Number(missing), Number(numbers.off[key].right));
    assert.equal(Number(cost.replace(/\s/g, '')), Number(numbers.off[key].withheld) * 60);
  }
  assert.deepEqual([numbers.risk.gap.support, numbers.risk.relax.support], ['77', '123']);
});
import { replay, questions } from '../scripts/replay.ts';
test('Для повтора разрешены два учебных набора и закреплённая локальная модель', async () => {
  assert.throws(() => questions('../outside'));
  for (const suite of ['graduation', 'depth']) {
    const file = 'labs/' + suite;
    assert.deepEqual(questions(file).map(x => x.id), load(suite + '/results').rows.map((x: { id: string }) => x.id));
    await assert.rejects(replay(file, async () => ({ models: [] })), /локальная сборка/);
  }
});
