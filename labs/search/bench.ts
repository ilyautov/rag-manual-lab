/** Три индекса на одинаковых доступных фрагментах. Для записи нужны Ollama и --record (BGE-M3) или --nomic (Nomic). Без них читаем снимки. */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { allowedChunks, buildEngine, DEFAULT } from '../../src/pipeline.ts';
import { buildIndex, bm25Search, type Hit } from '../../src/bm25.ts';
import { buildVectorIndex, vectorSearch } from '../../src/vector.ts';
import { dot, normalize } from '../../src/embed.ts';

const cfg = { ...DEFAULT, asOf: '2026-12-03' };
const e = buildEngine();
const allowed = allowedChunks(e, cfg);
export const items = e.chunks.filter((c) => allowed.has(c.id)).map(({ id, text }) => ({ id, text }));
// Отдельные учебные карточки отсутствуют в основном корпусе.
for (const [code, color] of [
  ['KX-410', 'белая'],
  ['KX-401', 'чёрная'],
  ['KX-411', 'серая'],
]) {
  items.push({ id: code, text: 'Кружка. Артикул ' + code + '. Эмаль ' + color + '.' });
}

export const queries = [
  ['буквально', 'Сколько дней хранится заказ в пункте выдачи?', 'delivery-pickup-v2#1'],
  ['буквально', 'Какой срок у подарочного сертификата с даты покупки?', 'gift-cards#1'],
  ['буквально', 'Что входит в список крупной техники?', 'large-appliances#1'],
  ['разговор', 'Сколько у меня есть, чтобы забрать посылку из ПВЗ?', 'delivery-pickup-v2#1'],
  ['разговор', 'Когда сгорят баллы за покупки?', 'bonus#2'],
  ['разговор', 'Чем подтвердить, что посылка моя, когда приду забирать?', 'delivery-pickup-v2#2'],
  ['код', 'Цвет эмали KX-401?', 'KX-401'],
  ['код', 'Как выглядит кружка KX-411?', 'KX-411'],
  ['код', 'KX-410 какого цвета?', 'KX-410'],
  ['отрицание', 'Когда уже нельзя отменить заказ?', 'order-cancel#2'],
  ['отрицание', 'Какие данные карты нельзя сообщать оператору?', 'personal-data#1'],
  ['отрицание', 'Что делать, если нет чека для возврата?', 'faq-return#1'],
].map(([group, query, target], i) => ({ id: 'q' + (i + 1), group, query, target }));
const second = 'nomic-embed-text:latest';
const model = 'bge-m3:latest';
const alt = new URL('./nomic.json', import.meta.url);
const file = new URL('./vectors.json', import.meta.url);
const fingerprint = createHash('sha256')
  .update(JSON.stringify([cfg.asOf, cfg.role, items, queries]))
  .digest('hex');
type Saved = {
  fingerprint: string;
  model: string;
  digest: string;
  date: string;
  dim: number;
  data: string;
  ms: Record<string, number[]>;
};

function measure<T>(times: number[], f: () => T) {
  const start = performance.now();
  const result = f();
  times.push(performance.now() - start);
  return result;
}
function lexical(ms: number[]) {
  const ix = measure(ms, () => buildIndex(items));
  return (q: string) => bm25Search(ix, q, items.length);
}
function toy(ms: number[]) {
  const ix = measure(ms, () => buildVectorIndex(items));
  return (q: string) => vectorSearch(ix, q, items.length);
}
const dense = (docs: Float64Array[], q: Float64Array) =>
  docs
    .map((d, i) => ({ id: items[i].id, score: dot(q, d) }))
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));

async function record(nomic = false) {
  const name = nomic ? second : model;
  const docPrefix = nomic ? 'search_document: ' : '';
  const queryPrefix = nomic ? 'search_query: ' : '';
  const host = 'http://127.0.0.1:11434/api/';
  const tags = await (
    await fetch(host + 'tags', { redirect: 'error', signal: AbortSignal.timeout(5000) })
  ).json();
  const local = tags.models.find((m: { name: string }) => m.name === name);
  const digest = local && !local.remote_model && !local.remote_host ? local.digest : null;
  if (!digest) throw Error('Нет локальной ' + name);
  async function embed(input: string[]) {
    const res = await fetch(host + 'embed', {
      method: 'POST',
      redirect: 'error',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: name, input, truncate: false }),
      signal: AbortSignal.timeout(120000),
    });
    if (!res.ok) throw Error(await res.text());
    const rows: number[][] = (await res.json()).embeddings;
    if (rows.length !== input.length) throw Error('Неполный ответ');
    return rows.map((v) => normalize(Float64Array.from(v)));
  }
  await embed(['прогрев']);
  const ms: Saved['ms'] = { bm25: [], toy: [], bge: [] };
  for (const [factory, times] of [
    [lexical, ms.bm25],
    [toy, ms.toy],
  ] as const) {
    factory([])(queries[0].query);
    const search = factory(times);
    for (const { query } of queries) measure(times, () => search(query));
  }
  const start = performance.now();
  const docs = await embed(items.map((c) => docPrefix + c.text));
  ms.bge.push(performance.now() - start);
  const vectors = docs.slice();
  for (const { query } of queries) {
    const t = performance.now();
    const [v] = await embed([queryPrefix + query]);
    dense(docs, v);
    ms.bge.push(performance.now() - t);
    vectors.push(v);
  }
  const dim = docs[0].length;
  const bytes = Buffer.alloc(vectors.length * dim * 4);
  vectors.forEach((v, i) => {
    if (v.length !== dim) throw Error('Разные размерности');
    v.forEach((x, j) => bytes.writeFloatLE(x, (i * dim + j) * 4));
  });
  const saved = {
    model: name,
    docPrefix,
    queryPrefix,
    digest,
    date: new Date().toISOString(),
    fingerprint,
    dim,
    ms,
    data: bytes.toString('base64'),
  };
  decodeVectors(saved, nomic);
  writeFileSync(nomic ? alt : file, JSON.stringify(saved, null, 2) + '\n');
}

export function decodeVectors(saved: Saved = JSON.parse(readFileSync(file, 'utf8')), nomic = false) {
  const { dim } = saved;
  const bytes = Buffer.from(saved.data, 'base64');
  if (
    saved.model !== (nomic ? second : model) ||
    saved.fingerprint !== fingerprint ||
    !dim ||
    bytes.length !== (items.length + queries.length) * dim * 4
  )
    throw Error('Снимок устарел или повреждён');
  const rows = Array.from({ length: items.length + queries.length }, (_, i) => {
    const v = Float64Array.from({ length: dim }, (_, j) => bytes.readFloatLE(4 * (i * dim + j)));
    if (!(Math.abs(dot(v, v) - 1) < 1e-4)) throw Error('Проверьте норму вектора');
    return v;
  });
  return rows;
}
export function compare(saved: Saved = JSON.parse(readFileSync(file, 'utf8')), nomic = false) {
  const rows = decodeVectors(saved, nomic);
  const { ms } = saved;
  const docs = rows.slice(0, items.length);
  const bm = lexical([]),
    tr = toy([]);
  const systems = { bm25: bm, toy: tr, bge: (_: string, i: number) => dense(docs, rows[items.length + i]) };
  return Object.entries(systems).map(([name, search]) => {
    const ranks = queries.map(({ id, group, query, target }, i) => {
      const hits: Hit[] = search(query, i);
      const rank = hits.findIndex((h) => h.id === target) + 1;
      return { id, group, rank, top: hits[0]?.id, target };
    });
    const [index, ...times] = ms[name];
    if (times.length !== queries.length || !times.length) throw Error('Неполный журнал замеров');
    times.sort((a, b) => a - b);
    const middle = Math.floor(times.length / 2);
    return {
      name,
      indexMs: index,
      medianMs: times.length % 2 ? times[middle] : (times[middle - 1] + times[middle]) / 2,
      recall: ranks.filter((r) => r.rank > 0 && r.rank <= 3).length / ranks.length,
      mrr: ranks.reduce((s, r) => s + (r.rank ? 1 / r.rank : 0), 0) / ranks.length,
      ranks,
    };
  });
}
export function contrast() {
  const altRun = compare(JSON.parse(readFileSync(alt, 'utf8')), true)[2];
  return [compare()[2], { ...altRun, name: 'nomic' }];
}
if (import.meta.main) {
  if (process.argv.includes('--nomic')) await record(true);
  if (process.argv.includes('--record')) await record();
  const runs = process.argv.includes('--both') ? contrast() : compare();
  console.table(runs.map(({ ranks, ...row }) => row));
  console.table(
    queries.map((q, i) => ({ ...q, ...Object.fromEntries(runs.map((r) => [r.name, r.ranks[i].rank])) })),
  );
  for (const a of runs)
    for (const b of runs)
      if (a.name !== b.name)
        console.log(
          a.name,
          'выше',
          b.name,
          a.ranks.filter((r, i) => r.rank && (!b.ranks[i].rank || r.rank < b.ranks[i].rank)).map((r) => r.id),
        );
}
