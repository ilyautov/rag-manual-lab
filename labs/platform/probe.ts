/** Только изолированные учебные серверы на loopback и unix-сокет. */
import { createHash, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { items, queries, decodeVectors } from '../search/bench.ts';

const rows = decodeVectors().map((v) => Array.from(v, Math.fround));
const dim = rows[0].length,
  k = 3,
  vectors = rows.slice(items.length);
const dataset = rows.slice(0, items.length).map((v, id) => ({ v, id, public: true }));
vectors.forEach((v, i) => dataset.push({ id: i + items.length, v, public: false }));
const signature = createHash('sha256').update(JSON.stringify(dataset)).digest('hex');
const cosine = (a: number[], b: number[]) => {
  const dot = (x: number[], y: number[]) => x.reduce((s, v, i) => s + v * y[i], 0);
  return dot(a, b) / Math.sqrt(dot(a, a) * dot(b, b));
};
export const gold = vectors.map((q) =>
  dataset
    .filter((d) => d.public)
    .map((d) => ({ id: d.id, s: cosine(d.v, q) }))
    .sort((a, b) => b.s - a.s || a.id - b.id)
    .slice(0, k)
    .map((x) => x.id),
);

export function pgEnv({ PGHOST, PGPORT, PGUSER, PGDATABASE, PATH }: NodeJS.ProcessEnv) {
  if (
    !PGHOST?.startsWith('/') ||
    PGHOST.includes(',') ||
    PGPORT !== '18235' ||
    !/^[a-zA-Z0-9_]+$/.test(PGUSER ?? '') ||
    !/^[a-zA-Z0-9_]+$/.test(PGDATABASE ?? '')
  )
    throw Error(
      'Укажите PGHOST (путь к Unix-сокету) без запятой, PGPORT=18235, PGUSER и PGDATABASE учебного кластера',
    );
  return { PGHOST, PGPORT, PGUSER, PGDATABASE, PATH };
}
function sql() {
  const env = pgEnv(process.env);
  const input = [
    'BEGIN;',
    "SELECT current_setting('server_version'),extversion FROM pg_extension WHERE extname='vector';",
    'CREATE TEMP TABLE lab(id int PRIMARY KEY, visible boolean, v vector(' + dim + '));',
    'COPY lab(id,visible,v) FROM STDIN;',
    ...dataset.map((d) => [d.id, d.public, JSON.stringify(d.v)].join('\t')),
    '\\.',
    'ANALYZE lab;',
    ...vectors.map(
      (q) =>
        "SELECT id FROM lab WHERE visible ORDER BY v <=> '" +
        JSON.stringify(q) +
        "'::vector,id LIMIT " +
        k +
        ';',
    ),
    'ROLLBACK;',
    '',
  ].join('\n');
  const start = performance.now();
  const lines = execFileSync('psql', ['-XqAtw', '-v', 'ON_ERROR_STOP=1'], {
    env,
    input,
    encoding: 'utf8',
    timeout: 30000,
  })
    .trim()
    .split('\n');
  const ms = performance.now() - start;
  const version = lines.shift();
  if (lines.length !== k * vectors.length) throw Error('Неполный ответ PostgreSQL');
  return { version, ms, hits: vectors.map((_, i) => lines.slice(i * k, i * k + k).map(Number)) };
}
async function request(port: number, path: string, method = 'GET', data?: unknown) {
  const res = await fetch('http://127.0.0.1:' + port + '/' + path, {
    method,
    body: typeof data === 'string' ? data : JSON.stringify(data),
    headers: { 'Content-Type': typeof data === 'string' ? 'application/x-ndjson' : 'application/json' },
    redirect: 'error',
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) throw Error(res.status + ' ' + (await res.text()).slice(0, 600));
  return res.json();
}
async function remote(es: boolean) {
  const name = 'lab-' + randomUUID();
  const call = (path: string, m?: string, d?: unknown) => request(es ? 18231 : 18233, path, m, d);
  const path = es ? name : 'collections/' + name;
  const version = es
    ? Object.values<any>((await call('_nodes?filter_path=nodes.*.version')).nodes)[0].version
    : (await call('')).version;
  const start = performance.now();
  const created = await call(
    es ? path + '?timeout=8s' : path,
    'PUT',
    es
      ? {
          settings: { number_of_shards: 1, number_of_replicas: 0 },
          mappings: {
            properties: {
              v: {
                type: 'dense_vector',
                dims: dim,
                similarity: 'cosine',
                index: true,
                index_options: { type: 'hnsw', m: 16, ef_construction: 100 },
              },
              visible: { type: 'boolean' },
            },
          },
        }
      : { vectors: { size: dim, distance: 'Cosine' } },
  );
  if (es ? !created.acknowledged : !created.result) throw Error('Создание не подтверждено');
  try {
    if (es && !created.shards_acknowledged)
      throw Error('Не назначен шард, проверьте _cluster/allocation/explain');
    if (es) {
      const ndjson =
        dataset
          .flatMap((d) => [
            JSON.stringify({ create: { _id: String(d.id) } }),
            JSON.stringify({ visible: d.public, v: d.v }),
          ])
          .join('\n') + '\n';
      const r = await call(path + '/_bulk?refresh=true', 'POST', ndjson);
      if (r.errors || r.items.length !== dataset.length) throw Error('Неполная загрузка ES');
    } else {
      const r = await call(path + '/points?wait=true', 'PUT', {
        points: dataset.map((d) => ({ id: d.id, vector: d.v, payload: { visible: d.public } })),
      });
      if (r.result.status !== 'completed') throw Error('Неполная загрузка Qdrant');
    }
    const writeMs = performance.now() - start;
    const query = async (q: number[], filter: boolean) => {
      if (es) {
        const r = await call(path + '/_search', 'POST', {
          size: k,
          _source: false,
          knn: {
            field: 'v',
            query_vector: q,
            k,
            num_candidates: dataset.length,
            ...(filter ? { filter: { term: { visible: true } } } : {}),
          },
        });
        if (r.timed_out || r._shards.failed) throw Error('Ответ неполный');
        return r.hits.hits.map((h: { _id: string }) => Number(h._id)) as number[];
      }
      const r = await call(path + '/points/query', 'POST', {
        query: q,
        limit: k,
        params: { exact: true },
        ...(filter ? { filter: { must: [{ key: 'visible', match: { value: true } }] } } : {}),
      });
      return r.result.points.map((h: { id: number }) => h.id) as number[];
    };
    const hits = [],
      raw = [];
    for (const q of vectors) {
      hits.push(await query(q, true));
      raw.push(await query(q, false));
    }
    const load = [];
    for (const concurrency of [1, 8, 1, 8]) {
      const times: number[] = [];
      let mismatches = 0,
        at = 0;
      const t = performance.now();
      async function worker() {
        while (at < 120) {
          const i = at++ % vectors.length;
          const tick = performance.now();
          const got = await query(vectors[i], true);
          times.push(performance.now() - tick);
          if (got.join() !== gold[i].join()) mismatches++;
        }
      }
      await Promise.all(Array.from({ length: concurrency }, worker));
      load.push({ concurrency, ms: performance.now() - t, times, mismatches });
    }
    return { version, hits, raw, writeMs, load };
  } finally {
    await call(path, 'DELETE');
  }
}
async function live() {
  const pg = sql();
  const qd = await remote(false);
  const es = await remote(true);
  return { date: new Date().toISOString(), node: process.version, signature, pg, qd, es };
}
type Recordings = Awaited<ReturnType<typeof live>>;
export function quantile(a: number[], p: number) {
  if (!a.length || !(p > 0 && p <= 1)) throw Error('Проверьте квантиль');
  return a.slice().sort((x, y) => x - y)[Math.ceil(p * a.length) - 1];
}
export function summarize(
  r: Recordings = JSON.parse(readFileSync(new URL('run.json', import.meta.url), 'utf8')),
) {
  if (r.signature !== signature) throw Error('Обновите измерения');
  const checks = (hits: number[][]) => ({
    match: hits.filter((v, i) => v.join() === gold[i].join()).length,
    leaks: hits.flat().filter((x) => !dataset[x]?.public).length,
    recall: hits.reduce((s, v, i) => s + new Set(v.filter((x) => gold[i].includes(x))).size, 0),
    useful: hits.filter((v, i) => v.includes(items.findIndex((d) => d.id === queries[i].target))).length,
  });
  function report(db: Recordings['qd']) {
    const load = db.load.map(({ times, ms, mismatches, concurrency }) => ({
      c: concurrency,
      errors: mismatches,
      median: quantile(times, 0.5),
      tail: quantile(times, 0.95),
      rps: (1000 * times.length) / ms,
      n: times.length,
    }));
    return {
      ...checks(db.hits),
      leaked: db.raw.filter((h) => h[0] >= items.length).length,
      ...Object.fromEntries(load.map((row, i) => ['run' + i, row])),
      load,
    };
  }
  return {
    dim,
    allowed: items.length,
    n: queries.length,
    k,
    all: dataset.length,
    slots: k * queries.length,
    pg: checks(r.pg.hits),
    es: report(r.es),
    qd: report(r.qd),
  };
}
if (import.meta.main) {
  if (process.argv.includes('--live')) {
    const r = await live();
    summarize(r);
    console.log(JSON.stringify(r, null, 2));
  } else console.dir(summarize(), { depth: null });
}
