/** Дополнительный опыт. В журнале только идентификаторы и ранги. */
import { readFileSync } from 'node:fs';
import { partition, archive, FIRST, SECOND } from './project.ts';
import { buildIndex, bm25Search } from '../../src/bm25.ts';
import { pairedBootstrap } from '../../src/bootstrap.ts';
import { dot, normalize } from '../../src/embed.ts';
import { rrf } from '../../src/hybrid.ts';
const nomic = process.argv.includes('--nomic');
const whole = process.argv.includes('--whole');
if (import.meta.main && whole && nomic) throw Error('Полные абзацы не помещаются в окно локальной Nomic');
const model = nomic ? 'nomic-embed-text:latest' : 'bge-m3:latest',
  host = 'http://127.0.0.1:11434/api/';
/** Обеим моделям даём одинаковые границы. Сохраняем все символы. */
export function windows(text: string, limit = 1500) {
  if (!Number.isSafeInteger(limit) || limit <= 0) throw Error('Размер окна');
  const chars = Array.from(text),
    parts: string[] = [];
  for (let i = 0; i < chars.length; ) {
    let end = Math.min(i + limit, chars.length);
    if (end < chars.length) {
      for (let j = end; j > i + limit / 2; j--)
        if (/\s/u.test(chars[j - 1])) {
          end = j;
          break;
        }
    }
    parts.push(chars.slice(i, end).join(''));
    i = end;
  }
  return parts;
}
async function encode(texts: string[]) {
  const rows: Float64Array[] = [];
  for (let i = 0; i < texts.length; i += 24) {
    const input = texts.slice(i, i + 24);
    const res = await fetch(host + 'embed', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(120000),
      body: JSON.stringify({ model, input, truncate: false }),
    });
    if (!res.ok) throw Error('Ошибка локальной модели ' + res.status);
    const batch: number[][] = (await res.json()).embeddings;
    if (batch.length !== input.length) throw Error('Пропуски');
    for (const v of batch) {
      const y = normalize(Float64Array.from(v));
      if (y.length !== (nomic ? 768 : 1024) || !(Math.abs(dot(y, y) - 1) < 1e-5))
        throw Error('Вектор вне формата');
      rows.push(y);
    }
    if (i % 240 === 0) console.error('Векторов', rows.length, 'из', texts.length);
  }
  return rows;
}
export function combine(lexical: string[], dense: string[], depth = 20, constant = 60) {
  const lists = [lexical, dense].map((ids) => ids.slice(0, depth).map((id) => ({ id, score: 0 })));
  return rrf(lists, constant)
    .slice(0, depth)
    .map((r) => r.id);
}
async function collect(path: string) {
  const { docs, test } = partition(
    readFileSync(path, 'utf8')
      .trim()
      .split('\n')
      .map((s) => JSON.parse(s)),
    FIRST,
    SECOND,
  );
  const ref = archive('repeat');
  if (test.length !== SECOND || test.some((t, i) => t.key !== ref.rows[i].doc || t.id !== ref.rows[i].id))
    throw Error('Не та выборка');
  const data = test
    .map((t) => ({ id: t.key, text: docs.get(t.key)! }))
    .sort((a, b) => a.id.localeCompare(b.id));
  const ix = buildIndex(data);
  const tags = await (
    await fetch(host + 'tags', { redirect: 'error', signal: AbortSignal.timeout(6000) })
  ).json();
  const local = tags.models.find((m: { name: string }) => m.name === model);
  if (!local?.digest || local.remote_model || local.remote_host) throw Error('Нет локальной модели ' + model);
  const chunks = data.map((r) => (whole ? [r.text] : windows(r.text)));
  const parts = await encode(chunks.flat().map((t) => (nomic ? 'search_document: ' : '') + t));
  let offset = 0;
  const vectors = chunks.map((items) => {
    const values = parts.slice(offset, offset + items.length);
    offset += items.length;
    if (values.length === 1) return values[0];
    const total = new Float64Array(values[0].length);
    for (const row of values) row.forEach((v, i) => (total[i] += v / values.length));
    const result = normalize(total);
    if (!(Math.abs(dot(result, result) - 1) < 1e-5)) throw Error('Пустой вектор');
    return result;
  });
  const q = await encode(test.map((r) => (nomic ? 'search_query: ' : '') + r.question));
  const rows = test.map((item, i) => {
    const bm = bm25Search(ix, item.question, 20).map((x) => x.id);
    const dense = vectors
      .map((x, j) => ({ id: data[j].id, s: dot(q[i], x) }))
      .sort((a, b) => b.s - a.s || a.id.localeCompare(b.id))
      .slice(0, 20)
      .map((x) => x.id);
    const hybrid = combine(bm, dense);
    const place = (list: string[]) => list.indexOf(item.key) + 1;
    return {
      id: item.id,
      doc: item.key,
      bm: place(bm),
      dense: place(dense),
      hybrid: place(hybrid),
      both: bm.filter((id) => dense.includes(id)).length,
    };
  });
  return {
    date: new Date().toISOString(),
    model,
    digest: local.digest,
    segments: parts.length,
    split: chunks.filter((x) => x.length > 1).length,
    rows,
  };
}
export function denseSummary(
  snapshot: Awaited<ReturnType<typeof collect>> = JSON.parse(
    readFileSync(
      new URL(whole ? 'whole.json' : nomic ? 'nomic.json' : 'dense.json', import.meta.url),
      'utf8',
    ),
  ),
) {
  const { rows } = snapshot;
  function metrics(k: 'bm' | 'dense' | 'hybrid') {
    const x = rows.map((r) => r[k]);
    const ci = pairedBootstrap(
      rows.map((r) => Number(r.bm === 1)),
      x.map((v) => Number(v === 1)),
    );
    return {
      top: x.filter((t) => t === 1).length,
      three: x.filter((t) => t && t <= 3).length,
      twenty: x.filter(Boolean).length,
      mrr: (x.reduce((s, v) => s + (v ? 1 / v : 0), 0) / x.length).toFixed(4).replace('.', ','),
      lo: ci.lo * 100,
      hi: ci.hi * 100,
      diff: ci.diff * 100,
    };
  }
  return {
    n: rows.length,
    segments: snapshot.segments,
    split: snapshot.split,
    bm: metrics('bm'),
    dense: metrics('dense'),
    hybrid: metrics('hybrid'),
    bmOnly: rows.filter((x) => x.bm === 1 && x.dense !== 1).length,
    denseOnly: rows.filter((x) => x.bm !== 1 && x.dense === 1).length,
    both: rows.filter((x) => x.bm === 1 && x.dense === 1).length,
    neither: rows.filter((x) => x.bm !== 1 && x.dense !== 1).length,
    union: rows.filter((x) => x.bm || x.dense).length,
    lost: rows.filter((x) => (x.bm === 1 || x.dense === 1) && x.hybrid !== 1).length,
    found: rows.filter((x) => x.bm !== 1 && x.dense !== 1 && x.hybrid === 1).length,
  };
}
if (import.meta.main) {
  const args = process.argv.slice(2);
  if (!args.length) {
    console.log('Сохранённая сводка. Индекс заново не строили.');
    console.log(denseSummary());
  } else if (args.length === 2 && args[0] === '--live' && args[1].trim() && !args[1].startsWith('--')) {
    console.log(JSON.stringify(await collect(args[1]), null, 2));
  } else {
    console.error('Укажите путь после --live или запустите без аргументов для чтения сохранённых данных.');
    process.exitCode = 2;
  }
}
