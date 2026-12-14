/** Учебный кодировщик. Контекст задаёт среднее всех слов окна, без обучения. */
import { cosine, normalize } from '../../src/embed.ts';

type Span = { start: number; end: number };
type Token = Span & { value: string };
const tokens = (s: string): Token[] => [...s.matchAll(/[\p{L}\p{N}]+/gu)]
  .map(m => ({ start: m.index, end: m.index + m[0].length, value: m[0].toLowerCase() }));

function mean(rows: Float64Array[]) {
  if (!rows.length) throw new Error('Пустой диапазон');
  const result = new Float64Array(rows[0].length);
  for (const row of rows) row.forEach((v, i) => { result[i] += v / rows.length; });
  return result;
}

export function encode(text: string, span: Span, vocabulary: string[], weight = 1) {
  if (!Number.isFinite(weight) || weight < 0) throw new RangeError('Вес контекста');
  const words = tokens(text);
  const basic = words.map(({ value }) => {
    const v = new Float64Array(vocabulary.length);
    const index = vocabulary.indexOf(value);
    if (index < 0) throw new Error('Слово вне словаря');
    v[index] = 1;
    return v;
  });
  const window = mean(basic);
  const contextual = basic.map(v => v.map((x, j) => x + weight * window[j]));
  const selected = words.flatMap(({ start, end }, i) => {
    if (start >= span.end || end <= span.start) return [];
    if (start < span.start || end > span.end) throw new Error('Граница внутри слова');
    return [contextual[i]];
  });
  return { count: selected.length, vector: normalize(mean(selected)) };
}

export const pages = [
  { id: 'A', title: 'Тариф Круг', body: 'Срок возврата 12 часов.' },
  { id: 'B', title: 'Тариф Луч', body: 'Срок возврата 36 часов.' },
];
const whole = (text: string) => ({ start: 0, end: text.length });

export function lateExperiment(weight = 1) {
  const query = 'Луч срок возврата';
  const joined = pages.map(({ title, body }) => title + '\n' + body).join('\n');
  const vocabulary = [...new Set(tokens(joined + '\n' + query).map(t => t.value))];
  const q = encode(query, whole(query), vocabulary, 0).vector;
  const rows = pages.map(({ id, title, body }) => {
    const page = title + '\n' + body;
    function score(text: string, start: number, factor: number) {
      const item = encode(text, { start, end: start + body.length }, vocabulary, factor);
      return { score: cosine(q, item.vector), ...item };
    }
    return {
      id, body,
      early: score(body, 0, weight),
      late: score(page, page.indexOf(body), weight),
      mixed: score(joined, joined.indexOf(body), weight),
      heading: { score: cosine(q, encode(page, whole(page), vocabulary, 0).vector) },
    };
  });
  return { query, weight, vocabulary, rows };
}

if (import.meta.main) {
  const { query, weight, vocabulary, rows } = lateExperiment(Number(process.argv[2] ?? 1));
  console.log({ query, weight, vocabulary });
  console.table(rows.map(r => ({ id: r.id, early: r.early.score, late: r.late.score,
    mixed: r.mixed.score, heading: r.heading.score })));
  for (const r of rows) {
    console.log(r.id, r.body, r.late.count);
    console.log('late', [...r.late.vector]);
    console.log('mixed', [...r.mixed.vector]);
  }
}
