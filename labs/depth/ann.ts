/** Одна и та же выборка для SQL и независимого полного перебора. */
import { readFileSync } from 'node:fs';
import { mulberry32 } from '../../src/bootstrap.ts';

const rows = 20_000,
  queries = 100,
  warm = 6,
  dim = 32;
const arms = [50, 2].flatMap((share) => ['exact', 'hnsw', 'more'].map((mode) => ({ share, mode })));
function dataset() {
  const random = mulberry32(235);
  const vector = () => Int16Array.from({ length: dim }, () => Math.floor(random() * 601) - 300);
  return {
    points: Array.from({ length: rows }, vector),
    requests: Array.from({ length: queries + warm }, vector),
  };
}

// Строго меньше 2^24 даже для самой далёкой пары. Нет потери целых при суммировании.
function gold(points: Int16Array[], q: Int16Array, share: number) {
  const best: { id: number; d: number }[] = [];
  for (let id = 0; id < points.length; id++) {
    if (id % 100 >= share) continue;
    let d = 0;
    for (let j = 0; j < dim; j++) d += (q[j] - points[id][j]) ** 2;
    if (best.length === 4 && d >= best[3].d) continue;
    best.push({ id, d });
    best.sort((a, b) => a.d - b.d);
    best.length = Math.min(best.length, 4);
  }
  if (best[2].d === best[3].d) throw new Error('Ничья на границе тройки');
  return best
    .slice(0, 3)
    .map((x) => x.id)
    .sort((a, b) => a - b);
}

/** Генератор печатает транзакцию. Соединение с отдельным стендом открывает читатель. */
export function sql() {
  const { points, requests } = dataset();
  const copy = (table: string, data: Int16Array[]) =>
    ['COPY ' + table + ' FROM STDIN;', ...data.map((v, i) => i + '\t[' + v.join(',') + ']'), '\\.'].join(
      '\n',
    );
  return `BEGIN;
SET LOCAL max_parallel_maintenance_workers = 0;
SET LOCAL max_parallel_workers_per_gather = 0;
SET LOCAL maintenance_work_mem = '96MB';
SET LOCAL jit = off;
CREATE TEMP TABLE catalog (id int, v vector(${dim}));
CREATE TEMP TABLE questions (id int, v vector(${dim}));
CREATE TEMP TABLE seen (id int);
CREATE TEMP TABLE runs (q int, share int, mode text, ids int[], detail jsonb);
${copy('catalog', points)}
${copy('questions', requests)}
CREATE INDEX near ON catalog USING hnsw (v vector_l2_ops) WITH (m=16, ef_construction=64);
ANALYZE catalog;
SET LOCAL hnsw.ef_search = 40;
SET LOCAL hnsw.max_scan_tuples = 20000;
DO $$
DECLARE
  question record;
  arm record;
  explained jsonb;
BEGIN
  FOR question IN SELECT * FROM questions ORDER BY id LOOP
    FOR arm IN SELECT * FROM (VALUES
      ${arms.map(({ share, mode }, i) => `(${i},${share},'${mode}')`).join(',\n      ')}
    ) AS a(pos, pct, kind) ORDER BY (a.pos + question.id) % ${arms.length} LOOP
      PERFORM set_config('enable_seqscan', (arm.kind = 'exact')::text, true);
      PERFORM set_config('enable_indexscan', (arm.kind <> 'exact')::text, true);
      PERFORM set_config('hnsw.iterative_scan',
        CASE WHEN arm.kind = 'more' THEN 'strict_order' ELSE 'off' END, true);
      DELETE FROM seen;
      EXECUTE 'EXPLAIN (ANALYZE, TIMING OFF, BUFFERS, FORMAT JSON)
        INSERT INTO seen SELECT id FROM catalog
        WHERE id % 100 < $1 ORDER BY v <-> $2 LIMIT 3'
        INTO explained USING arm.pct, question.v;
      IF question.id >= ${warm} THEN
        INSERT INTO runs VALUES (question.id - ${warm}, arm.pct, arm.kind,
          ARRAY(SELECT id FROM seen ORDER BY id), explained->0);
      END IF;
    END LOOP;
  END LOOP;
END $$;
SELECT json_build_object(
  'date', current_date, 'server', current_setting('server_version'),
  'vector', (SELECT extversion FROM pg_extension WHERE extname='vector'),
  'runs', (SELECT json_agg(r ORDER BY q,share,mode) FROM runs r)
);
ROLLBACK;`;
}

type Plan = {
  'Node Type': string;
  'Index Name'?: string;
  'Actual Loops': number;
  'Rows Removed by Filter'?: number;
  Plans?: Plan[];
};
type Raw = {
  date: string;
  server: string;
  vector: string;
  runs: {
    q: number;
    share: number;
    mode: string;
    ids: number[];
    detail: { Plan: Plan; 'Execution Time': number };
  }[];
};
function nodes(plan: Plan): Plan[] {
  return [plan, ...(plan.Plans ?? []).flatMap(nodes)];
}

export function compact(raw: Raw) {
  const { date, server, vector } = raw;
  if (!vector || raw.runs.length !== arms.length * queries) throw Error('Неполная запись');
  return {
    date,
    server,
    vector,
    arms: arms.map(({ share, mode }) => {
      const trials = raw.runs.filter((r) => r.share === share && r.mode === mode).sort((a, b) => a.q - b.q);
      if (trials.length !== queries) throw Error('Неполная серия');
      const obs = trials.map(({ q, ids, detail }, i) => {
        const plan = nodes(detail.Plan);
        const scan = mode === 'exact' ? 'Seq Scan' : 'Index Scan';
        if (
          q !== i ||
          !plan.some(
            (n) =>
              n['Node Type'] === scan &&
              n['Actual Loops'] === 1 &&
              (mode === 'exact' || n['Index Name'] === 'near'),
          )
        )
          throw Error('Неожиданный план');
        return { q, ids, ms: detail['Execution Time'], scan };
      });
      return { share, mode, plan: trials[0].detail, obs };
    }),
  };
}

export function recording(file = 'ann.json'): ReturnType<typeof compact> {
  return JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8'));
}

export function annExperiment(saved = recording()) {
  const { points, requests } = dataset();
  const ref = new Map<number, number[][]>();
  const series = arms.map(({ mode, share }) => {
    if (!ref.has(share))
      ref.set(
        share,
        requests.slice(warm).map((q) => gold(points, q, share)),
      );
    const golds = ref.get(share)!;
    const run = saved.arms.find((a) => a.mode === mode && a.share === share);
    const scan = mode === 'exact' ? 'Seq Scan' : 'Index Scan';
    if (!run || run.obs.length !== queries || !nodes(run.plan.Plan).some((n) => n['Node Type'] === scan))
      throw Error('Неполный снимок плана');
    let hits = 0,
      empty = 0,
      short = 0,
      fullMiss = 0;
    const trials = run.obs.map(({ q, ids, ms, scan: seen }, i) => {
      if (
        seen !== scan ||
        q !== i ||
        !Number.isFinite(ms) ||
        ms < 0 ||
        ids.length > 3 ||
        new Set(ids).size !== ids.length ||
        ids.some((x) => !Number.isInteger(x) || x < 0 || x >= rows || x % 100 >= share)
      )
        throw Error('Ошибка прогона или нарушение фильтра');
      const count = ids.filter((id) => golds[q].includes(id)).length;
      if (mode === 'exact' && count !== 3) throw Error('Расхождение с точным эталоном');
      hits += count;
      empty += 3 - ids.length;
      short += Number(ids.length < 3);
      fullMiss += Number(ids.length === 3 && count < 3);
      return { q, ids, gold: golds[q] };
    });
    const times = run.obs.map((r) => r.ms).sort((a, b) => a - b);
    const filter = nodes(run.plan.Plan).find((n) => n['Node Type'] === scan)!['Rows Removed by Filter'];
    return {
      mode,
      share,
      hits,
      empty,
      short,
      fullMiss,
      filter,
      sample: trials[0],
      p95: times[Math.ceil(0.95 * queries) - 1],
      first: trials.find((x) => x.ids.length < 3),
      wrong: trials.find((x) => x.ids.length === 3 && x.ids.some((id) => !x.gold.includes(id))),
    };
  });
  return { rows, queries, warm, dim, slots: 3 * queries, series };
}
if (import.meta.main) {
  if (process.argv[2] === '--sql') console.log(sql());
  else if (process.argv[2] === '--compact')
    console.log(JSON.stringify(compact(JSON.parse(readFileSync(0, 'utf8')))));
  else console.log(JSON.stringify(annExperiment(recording(process.argv[2])), null, 2));
}
