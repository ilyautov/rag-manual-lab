import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RAW_DOCS } from '../src/corpus.ts';
import { DOCS, prepare } from '../src/prepare.ts';
import { buildEngine, answerQuestion, DEFAULT } from '../src/pipeline.ts';
import { ENGINE, isCorrect } from '../src/experiments.ts';
import { QUESTIONS } from '../src/questions.ts';
import { evaluateLive } from '../src/live-evaluate.ts';
import { hashes, planReindex, STRUCTURAL } from '../src/prod.ts';
import { structuralChunks, fixedChunks } from '../src/chunk.ts';
import { embed } from '../src/embed.ts';
import { products, citations } from '../labs/transfer/questions.ts';
import { migration, desk, rebuild, WINDOWS } from '../labs/transfer/index.ts';
import { pairs } from '../labs/transfer/pairs.ts';
import { transferNumbers } from '../scripts/numbers-transfer.ts';

test('вход из JSON и прямая сборка отсекают неполные сведения до нарезки', () => {
  for (const field of ['source', 'access', 'validFrom', 'version', 'id', 'title', 'group']) {
    const raw = JSON.parse(JSON.stringify(RAW_DOCS[1]));
    const doc = JSON.parse(JSON.stringify(DOCS[1]));
    delete raw[field];
    delete doc[field];
    assert.throws(() => prepare([RAW_DOCS[0], raw]), new RegExp('Запись 2: .*' + field));
    assert.throws(() => buildEngine([doc], () => assert.fail('ранняя нарезка')), new RegExp(field));
  }
  for (const [field, value] of Object.entries({ source: ' ', access: 'admin', version: 0,
    validFrom: '2026-02-29', validUntil: RAW_DOCS[1].validFrom })) {
    assert.throws(() => prepare([{ ...RAW_DOCS[1], [field]: value }]), new RegExp(field));
  }
});

test('позиция и применимость правила, лишние отказы и удаление источника', () => {
  const { rows, ...summary } = products();
  assert.deepEqual(summary, { n: 4, before: 2, after: 4, extra: 0, stopped: 4 });
  assert.deepEqual(rows.map(r => r.rank), [1, 1, 2, 3]);
  assert.deepEqual(rows.map(r => r.before.term), [14, 30, 30, 14]);
  assert.deepEqual(rows.map(r => r.after.term), [14, 30, 14, 30]);
  assert.ok(rows.every(r => r.before.lexical && r.after.lexical && r.after.source === r.target && r.stopped));
});

test('обязательная группа ограничивает цитирование, противоречие и потеря условия закрывают ответ', () => {
  const q = 'За сколько дней можно вернуть бракованный товар?';
  const cfg = { ...DEFAULT, requiredGroup: 'ret-defect' };
  assert.match(answerQuestion(ENGINE, q, cfg).answer, /без проверки качества \[3\]/);
  for (const changes of [{ maxChunks: 2 }, { requiredGroup: 'ret-normal' }])
    assert.equal(answerQuestion(ENGINE, q, { ...cfg, ...changes }).refused, true);
  assert.equal(answerQuestion(ENGINE, q.replace('бракованный', 'исправный или бракованный')).refused, true);
  const edit = (value: string) => buildEngine(prepare(RAW_DOCS.map(d => d.id === 'ret-defect-v2' ?
    { ...d, raw: d.raw.replace('30 дней с момента получения без проверки качества', value) } : d)).docs);
  assert.equal(answerQuestion(edit('30 дней с момента получения'), q).refused, true);
  assert.match(answerQuestion(edit('33 дней с момента получения без проверки качества'), q).answer, /33 дней/);
});

test('дословные цитаты не дают зачёта за соседнее действие, условие и лишнее обещание', () => {
  const rows = citations();
  assert.ok(rows.every(r => r.key && r.quoted && r.pass === r.expected && r.applicable === r.expected));
  assert.deepEqual(rows.map(r => r.status), ['review', 'accepted', 'review', 'review', 'accepted']);
  for (const r of rows) assert.equal(isCorrect(QUESTIONS.find(q => q.id === r.id)!, r.draft, false), r.expected);
});

test('оцениваем контрпримеры по настоящему пути live без сети, ручная колонка остаётся пустой', async () => {
  const rows = await evaluateLive(async (_, user) => {
    const { question, sources } = JSON.parse(user);
    const key = question.includes('на почту') ? 'delivery-damaged#2' :
      question === QUESTIONS[0].q ? 'ret-defect-v2#1' : null;
    if (!key) return '{"claims":[]}';
    const source = sources.find((s: { id: string }) => s.id === key).number;
    const text = ENGINE.byId.get(key)!.body.split('. ').at(-1);
    return JSON.stringify({ claims: [{ source, text }] });
  }, true);
  for (const id of ['q01', 'c08']) {
    const r = rows.find(r => r.id === id)!;
    assert.deepEqual([r.keyMatch, r.support?.quoted, r.sourcesMatch, r.heuristicMatch,
      r.live.status, r.manualDecision], [true, true, id === 'q01', false, 'review', null]);
  }
});

test('отпечаток замечает нарезку, источник, префикс и точную сборку кодировщика', () => {
  const old = hashes(DOCS);
  const change = planReindex(old, DOCS, d => fixedChunks(d, 20));
  assert.deepEqual([change.unchanged, change.changed.length, change.chunksToEmbed], [0, 31, 72]);
  for (const delta of [{ prefix: 'passage: ' }, { encoder: 'иная сборка' }, { chunking: 'sections-v2' }]) {
    assert.equal(planReindex(old, DOCS, structuralChunks, { ...STRUCTURAL, ...delta }).chunksToEmbed, 67);
  }
  const updated = DOCS.map(d => d.id === 'ret-normal' ? { ...d, source: 'new' } : d);
  assert.deepEqual(planReindex(old, updated, structuralChunks).changed, ['ret-normal']);
});

test('повтор использует прежние векторы, у каждого окна есть свой вход и версия', () => {
  const a = rebuild(DOCS, STRUCTURAL);
  const b = rebuild(DOCS, WINDOWS, a.index);
  const c = rebuild(DOCS, WINDOWS, b.index);
  assert.equal(c.computed, 0);
  assert.equal(c.reused, 72);
  for (const [id, entry] of b.index.entries) {
    assert.strictEqual(c.index.entries.get(id)!.vector, entry.vector);
    assert.equal(entry.origin, b.index.version);
    assert.deepEqual(entry.vector, embed(entry.chunk.text));
    assert.ok(!a.index.entries.has(id));
  }
  const prefix = rebuild(DOCS, { ...WINDOWS, prefix: 'passage: ' }, c.index);
  assert.equal(prefix.computed, 72);
  for (const e of prefix.index.entries.values()) assert.deepEqual(e.vector, embed('passage: ' + e.chunk.text));
  assert.throws(() => rebuild(DOCS, { ...WINDOWS, encoder: 'другая сборка' }), /не установлена/);
});

test('после переключения читаем условие в оригинале, после отзыва и отката нет даже кандидатов источника', () => {
  const m = migration();
  assert.deepEqual([m.docs, m.old, m.next, m.same, m.repeat, m.reused], [31, 67, 72, 0, 0, 67]);
  assert.equal(m.before.evidence!.hit, 'ret-defect-v2#1');
  assert.equal(m.short.refused, true);
  assert.equal(m.after.evidence!.hit, 'ret-defect-v2#w1');
  assert.match(m.after.evidence!.quote, /30 дней с момента получения без проверки качества/);
  assert.equal(m.before.version, m.rollback.version);
  assert.notEqual(m.before.version, m.after.version);
  assert.equal(m.provenance.length, 72);
  assert.ok(m.provenance.every(p => p.origin === m.after.version && p.inputHash && p.source));
  for (const r of [m.revoked, m.rollback]) {
    assert.equal(r.refused, true);
    assert.equal(r.evidence, null);
    assert.ok(r.candidates.every(id => !id.startsWith('ret-defect')));
  }
  assert.match(m.control.evidence!.quote, /14 дней/);
  const replaced = prepare(RAW_DOCS.map(d => d.id === 'ret-defect-v2' ?
    { ...d, raw: d.raw.replace('30 дней', '45 дней') } : d)).docs;
  assert.equal(desk(replaced, rebuild(DOCS, STRUCTURAL).index).ask(m.query).refused, true);
});

test('повтор на 480 парах, граница меняется, исходные переходы остаются', () => {
  const { random, hard } = pairs();
  assert.deepEqual([random.gains, random.losses, random.same, hard.gains, hard.losses, hard.same], [8, 19, 453, 11, 62, 407]);
  assert.deepEqual(random.runs.map(r => [r.seed, r.diff, r.hi]), [[42, -11/480, -1/480], [99, -11/480, 0]]);
  const stats = transferNumbers();
  assert.deepEqual(stats.pairs, { n: 480, gains: 8, losses: 19, different: 27, hard: 73,
    hi42: '−0,208', hi99: '0,000', hard99: '−7,083' });
  assert.deepEqual(stats.c, { n: 5, key: 5, kept: 2 });
  assert.equal(stats.index.rankB, 6);
});

test('Вопрос с отрицанием нельзя обслужить как возврат товара с браком', () => {
  const question = (condition: string) =>
    answerQuestion(ENGINE, 'За сколько дней можно вернуть товар ' + condition + '?');
  assert.equal(question('без брака').refused, true);
  assert.equal(question('без дефекта').refused, true);
  assert.match(question('с браком').answer, /30 дней с момента получения/);
});

test('Режим первой попытки выдаёт вопросы и основания, без контрольных меток', async () => {
  const {execFileSync} = await import('node:child_process');
  for (const [mode, count] of [['products',4],['citations',5],['index',0]] as const) {
    const raw = execFileSync(process.execPath,['labs/transfer/run.ts',mode,'--blind'],{encoding:'utf8'});
    assert.doesNotMatch(raw,/"(target|expected|status|pass|rank|before|after|computed|stopped|key|ok)"\s*:/);
    const data = JSON.parse(raw);
    if (count) {
      assert.equal(data.length,count);
      for (const row of data) assert.ok(row.question && row.sources.length);
    } else assert.notEqual(data.first.chunking,data.next.chunking);
  }
});

import { pairedBootstrap } from '../src/bootstrap.ts';
import { expanded } from '../scripts/numbers-expanded.ts';

test('На 480 вопросах ближайший ранг 1950 меняет верхнюю границу при старте 31', () => {
  const { random, hard } = pairs([31]);
  assert.equal(random.runs[0].hi, -2 / 480);
  for (const [m, both, neither] of [[random, 251, 202], [hard, 208, 199]] as const) {
    assert.deepEqual([m.both, m.neither, m.lossId, m.gainId], [both, neither, 6770, 6511]);
    assert.equal(m.both + m.neither + m.gains + m.losses, 480);
  }
  assert.throws(() => pairedBootstrap([], []));
  assert.throws(() => pairedBootstrap([0], [0, 1]));
  assert.throws(() => pairedBootstrap([1], [1], 0));
});

test('Выигрыш на очереди и цена проверки спорной выдержки учитывают только добавленные показы', () => {
  const change = expanded().risk.change;
  assert.deepEqual(change, { extra: '107', supported: '46', uncertain: '61', savings: '6\u00a0420', limit: '105,25' });
});
