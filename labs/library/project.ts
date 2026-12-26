/** Поиск по русским абзацам. На диск с результатами не попадают исходные тексты. */
import { readFileSync } from 'node:fs';
import { contains, hash } from './text.ts';
import { bm25Search, buildIndex, type Bm25Index } from '../../src/bm25.ts';
import { terms, flat } from '../../src/normalize.ts';
import { mulberry32, pairedBootstrap } from '../../src/bootstrap.ts';
import { sentences } from '../../src/answer.ts';

type Input = {
  id: number;
  title?: string;
  question: string;
  context: string;
  answers: string[];
  part: 'train' | 'validation';
};
export const FIRST = 160, SECOND = 480;
export function partition(data: Input[], offset = 0, size = FIRST) {
  const docs = new Map<string, string>(),
    held = new Set<string>(),
    titles = new Set<string>(),
    questions = new Set<string>();
  const rows = data.map(({ context, ...r }) => {
    const key = hash(flat(context));
    const article = (r.title && flat(r.title)) || key;
    if (!docs.has(key)) docs.set(key, context);
    if (r.part === 'validation') {
      titles.add(article);
      held.add(key);
      questions.add(flat(r.question));
    }
    return { ...r, key, article };
  });
  const trainKeys = new Set(rows.filter((r) => r.part === 'train').map((r) => r.key));
  const overlap = [...held].filter((k) => trainKeys.has(k)).length;
  const excluded = new Set(rows.filter((r) => titles.has(r.article) || held.has(r.key)).map((r) => r.key));
  const usedQuestions = new Set<string>(),
    usedTitles = new Set<string>(),
    usedDocs = new Set<string>();
  const unique = rows
    .sort((a, b) => hash(String(a.id)).localeCompare(hash(String(b.id))))
    .filter((r) => {
      const q = flat(r.question);
      if (r.part === 'train' && (excluded.has(r.key) || questions.has(q))) return false;
      if (usedTitles.has(r.article) || usedQuestions.has(q) || usedDocs.has(r.key) || !r.answers.some((a) => flat(a))) return false;
      usedTitles.add(r.article);
      usedDocs.add(r.key);
      usedQuestions.add(q);
      return true;
    });
  return {
    docs,
    excluded,
    articles: titles.size,
    overlap,
    held: held.size,
    train: unique.filter((r) => r.part === 'train').slice(0, 480),
    test: unique.filter((r) => r.part === 'validation').slice(offset, offset + size),
  };
}

function termsFor(s: string) {
  const words = terms(s);
  const pairs = words.slice(1).map((w, i) => words[i] + ' ' + w);
  return { words, pairs };
}
function coverage(wanted: string[], given: string[]) {
  const set = new Set(given);
  return wanted.filter((w) => set.has(w)).length / Math.max(1, wanted.length);
}
export function features(question: string, text: string, score: number) {
  const q = termsFor(question),
    p = termsFor(text);
  const fragments = sentences(text).map(termsFor);
  const best = Math.max(0, ...fragments.map((s) => coverage(q.words, s.words)));
  return [
    Math.log1p(score) / 4,
    coverage(q.words, p.words),
    coverage(q.pairs, p.pairs),
    best,
    Math.log1p(p.words.length) / 6,
    coverage(
      q.words.filter((x) => /^\d+$/.test(x)),
      p.words,
    ),
  ];
}
const dot = (a: number[], b: number[]) => a.reduce((s, v, i) => s + v * b[i], 0);
export function fit(pairs: number[][]) {
  if (!pairs.length) throw Error('Нет пар');
  const w = pairs[0].map(() => 0);
  for (let epoch = 0; epoch < 30; epoch++) {
    const gradient = w.map(() => 0);
    for (const d of pairs) {
      const error = 1 / (1 + Math.exp(dot(w, d)));
      d.forEach((v, i) => (gradient[i] += v * error));
    }
    w.forEach((x, i) => (w[i] += 3 * (gradient[i] / pairs.length - 0.005 * x)));
  }
  return w;
}
export function extract(question: string, passage: string) {
  const q = termsFor(question);
  return (
    sentences(passage)
      .map((sentence, i) => {
        const local = termsFor(sentence);
        return { sentence, i, score: coverage(q.words, local.words) + 0.25 * coverage(q.pairs, local.pairs) };
      })
      .sort((a, b) => b.score - a.score || a.i - b.i)[0]?.sentence ?? ''
  );
}
function rank(index: Bm25Index, docs: Map<string, string>, question: string) {
  return bm25Search(index, question, 20).map(({ id, score }) => ({
    id,
    score,
    x: features(question, docs.get(id)!, score),
  }));
}
function rerank(items: ReturnType<typeof rank>, weights: number[]) {
  return items
    .map((x) => ({ ...x, learned: dot(x.x, weights) }))
    .sort((a, b) => b.learned - a.learned || b.score - a.score || a.id.localeCompare(b.id));
}
export function run(data: Input[], offset = 0, size = FIRST) {
  const { docs, excluded, overlap, held, train, test } = partition(data, offset, size);
  const records = [...docs].map(([id, text]) => ({ id, text }));
  const start = performance.now();
  const index = buildIndex(records);
  const ms = performance.now() - start;
  const pool = records.filter((r) => !excluded.has(r.id));
  if (pool.length < 2) throw Error('Недостаточно документов для обучения');
  const hard: number[][] = [],
    random: number[][] = [],
    rng = mulberry32(17);
  for (const q of train) {
    const list = rank(index, docs, q.question);
    const pos = list.find((r) => r.id === q.key);
    const neg = list.find((r) => r.id !== q.key && !excluded.has(r.id));
    if (!pos || !neg) continue;
    let other;
    do {
      other = pool[Math.floor(rng() * pool.length)];
    } while (other.id === q.key);
    const x = features(
      q.question,
      other.text,
      bm25Search(buildIndexForOne(index, other.id), q.question, 1)[0]?.score ?? 0,
    );
    hard.push(pos.x.map((v, j) => v - neg.x[j]));
    random.push(pos.x.map((v, j) => v - x[j]));
  }
  const w = fit(hard),
    wr = fit(random);
  const ask = (question: string) => {
    const list = rank(index, docs, question);
    const top = rerank(list, w)[0];
    if (!top) return { decision: 'no-match' };
    return {
      decision: 'candidate',
      paragraph: top.id,
      quote: extract(question, docs.get(top.id)!),
      context: docs.get(top.id)!,
    };
  };
  const prompts: {
    id: number;
    question: string;
    found: string;
    oracle: string;
    answers: string[];
    right: boolean;
  }[] = [];
  const trace = (question: string) =>
    rerank(rank(index, docs, question), w).map((r) => ({ ...r, contributions: r.x.map((v, j) => v * w[j]) }));
  const rows = test.map((q) => {
    const t = performance.now();
    const hits = rank(index, docs, q.question);
    const learned = rerank(hits, w);
    const first = learned[0]?.id;
    const paragraph = docs.get(first) ?? '';
    const sentence = extract(q.question, paragraph);
    const elapsed = performance.now() - t;
    const oracle = docs.get(q.key)!;
    if (prompts.length < 40)
      prompts.push({
        id: q.id,
        question: q.question,
        found: paragraph,
        oracle,
        answers: q.answers,
        right: q.key === first,
      });
    const place = (h: { id: string }[]) => h.findIndex((x) => x.id === q.key) + 1;
    return {
      id: q.id,
      doc: q.key,
      titleHash: hash(q.article),
      bm: place(hits),
      random: place(rerank(hits, wr)),
      hard: place(learned),
      bmSupport: hits[0]?.id === q.key && q.answers.some((a) => contains(extract(q.question, oracle), a)),
      hasAnswer: q.answers.some((a) => contains(sentence, a)),
      oracle: q.answers.some((a) => contains(extract(q.question, oracle), a)),
      full: q.answers.some((a) => contains(oracle, a)),
      elapsed,
    };
  });
  const result = {
    rows,
    ms,
    documents: docs.size,
    overlap,
    held,
    train: train.length,
    pairs: hard.length,
    w,
    wr,
  };
  return { result, prompts, ask, trace };
}
function buildIndexForOne(index: Bm25Index, id: string) {
  // Сохраняем DF и длину корпуса. Меняется только множество оцениваемых строк.
  return { ...index, docs: index.docs.filter((d) => d.id === id) };
}
export type Result = ReturnType<typeof run>['result'];
export function report(result: Result) {
  const { rows } = result;
  function metrics(name: 'bm' | 'random' | 'hard') {
    const ranks = rows.map((r) => r[name]);
    return {
      top: ranks.filter((x) => x === 1).length,
      three: ranks.filter((x) => x > 0 && x <= 3).length,
      twenty: ranks.filter(Boolean).length,
      mrr: ranks.reduce((s, x) => s + (x ? 1 / x : 0), 0) / rows.length,
    };
  }
  const correct = rows.filter((r) => r.hard === 1);
  return {
    documents: result.documents,
    held: result.held,
    overlap: result.overlap,
    training: result.train,
    pairs: result.pairs,
    n: rows.length,
    bm: metrics('bm'),
    random: metrics('random'),
    hard: metrics('hard'),
    full: rows.filter((r) => r.full).length,
    support: correct.filter((r) => r.hasAnswer).length,
    oracle: rows.filter((r) => r.oracle).length,
    incidental: rows.filter((r) => r.hard !== 1 && r.hasAnswer).length,
    gains: rows.filter((r) => r.hard === 1 && r.bm !== 1).length,
    losses: rows.filter((r) => r.hard !== 1 && r.bm === 1).length,
    ci: pairedBootstrap(
      rows.map((r) => Number(r.bm === 1)),
      rows.map((r) => Number(r.hard === 1)),
    ),
  };
}
export function archive(name = 'result'): Result {
  return JSON.parse(readFileSync(new URL(name + '.json', import.meta.url), 'utf8'));
}
if (import.meta.main) {
  const [file, ...rest] = process.argv.slice(2);
  if (!file) console.log({ first: report(archive()), repeat: report(archive('repeat')) });
  else {
    const data: Input[] = readFileSync(file, 'utf8')
      .trim()
      .split('\n')
      .map((s) => JSON.parse(s));
    const r = rest[0] === '--repeat' ? run(data, FIRST, SECOND) : run(data);
    if (rest[0] === '--repeat') {
      const first = archive();
      if (JSON.stringify([r.result.w, r.result.wr]) !== JSON.stringify([first.w, first.wr]))
        throw Error('Веса изменены');
      if (
        r.result.rows.length !== SECOND ||
        r.result.rows.some((x) => first.rows.some((y) => x.id === y.id || x.doc === y.doc || x.titleHash === y.titleHash))
      )
        throw Error('Нарушено разбиение');
      console.log(JSON.stringify(r.result, null, 2));
    } else if (rest[0] === '--cases') {
      const out: Record<string, unknown> = {};
      for (const id of [6793, 7237]) {
        const q = data.find((row) => row.id === id && row.part === 'validation')!;
        const found = r.trace(q.question);
        const right = r.result.rows.find((row) => row.id === id)!.doc;
        const bm = found.slice().sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
        out[id] = [bm[0], found[0]].map((v) => ({
          rank: bm.indexOf(v) + 1,
          after: found.indexOf(v) + 1,
          d: v.id,
          right: v.id === right,
          bm: v.score,
          total: v.learned,
          c: v.contributions,
        }));
      }
      console.log(JSON.stringify(out, null, 2));
    } else if (rest[0] === '--trace') {
      const query = data.find((q) => q.part === 'validation' && q.id === Number(rest[1]));
      if (!query) throw Error('Нет контрольного вопроса');
      console.log(JSON.stringify({
        question: query.question,
        key: hash(flat(query.context)),
        ranking: r.trace(query.question).map((r) => ({
          id: r.id,
          bm: r.score,
          rank: r.learned,
          features: r.x,
          components: r.contributions,
        })),
      }, null, 2));
    } else if (rest[0] === '--record') console.log(JSON.stringify(r.result, null, 2));
    else if (rest[0] === '--live' || rest[0] === '--review-live') {
      const { observe } = await import('./read.ts');
      console.log(JSON.stringify(await observe(r.prompts, rest[0] === '--review-live'), null, 2));
    } else if (rest[0] === '--ask-live') {
      const question = rest.slice(1).join(' ');
      const source = r.ask(question);
      if (!source.context) console.log({ decision: 'no-match' });
      else {
        const { quote, literal } = await import('./read.ts');
        const { text } = await quote(question, source.context);
        console.log(
          literal(source.context, text)
            ? { decision: 'check-quote', paragraph: source.paragraph, quote: text, context: source.context }
            : { decision: 'no-literal-quote' },
        );
      }
    } else if (rest[0] === '--ask') console.log(r.ask(rest.slice(1).join(' ')));
    else console.log(report(r.result));
  }
}
