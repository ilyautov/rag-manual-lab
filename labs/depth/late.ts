import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { cosine, normalize } from '../../src/embed.ts';

type Window = { text: string; offsets: [number, number][]; vectors: string };
type Page = { id: string; title: string; lead: string; body: string; question: string };
type Snapshot = {
  model: string;
  dim: number;
  source: string;
  records: Record<string, { question: Window; alone: Window; title: Window; page: Window }>;
  pairs: Window[];
};
const read = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8');

/** Смещения токенизатора в кодовых точках. Служебные позиции имеют пустой диапазон. */
function pooled(window: Window, target: string, dim: number) {
  const index = window.text.indexOf(target);
  if (!target || index < 0 || index !== window.text.lastIndexOf(target)) throw Error('Неоднозначная цитата');
  const start = [...window.text.slice(0, index)].length,
    end = start + [...target].length;
  const bytes = Buffer.from(window.vectors, 'base64');
  if (bytes.length !== dim * 4 * window.offsets.length) throw Error('Размер векторов');
  const sum = new Float64Array(dim);
  let count = 0;
  window.offsets.forEach(([a, b], i) => {
    if (a === b || a >= end || b <= start) return;
    if (a < start || b > end) throw Error('Слово разрезано');
    for (let j = 0; j < dim; j++) sum[j] += bytes.readFloatLE(4 * (i * dim + j));
    count++;
  });
  if (!count) throw Error('Пустой диапазон');
  return normalize(sum.map((v) => v / count));
}

export function lateExperiment() {
  const snap: Snapshot = JSON.parse(read('terms.json'));
  const input = read('contexts.json').replaceAll('\r\n', '\n');
  if (snap.source !== createHash('sha256').update(input).digest('hex'))
    throw Error('Другие исходные страницы');
  const pages: Page[] = JSON.parse(input);
  const section = (p: Page) => [p.title, p.lead, p.body].join('\n');
  const data = pages.map(({ id, body }, i) => {
    const { question, alone, title, page } = snap.records[id];
    const pair = Math.floor(i / 2) * 2;
    const ab = [section(pages[pair]), section(pages[pair + 1])];
    if (
      question.text !== pages[i].question ||
      alone.text !== body ||
      title.text !== [pages[i].title, body].join('\n') ||
      page.text !== section(pages[i]) ||
      snap.pairs[pair].text !== ab.join('\n\n') ||
      snap.pairs[pair + 1].text !== ab.reverse().join('\n\n')
    )
      throw Error('Окно кодировщика не соответствует исходной странице');
    return {
      id,
      query: pooled(question, question.text, snap.dim),
      alone: pooled(alone, body, snap.dim),
      title: pooled(title, title.text, snap.dim),
      page: pooled(page, body, snap.dim),
      pair: pooled(snap.pairs[pair], body, snap.dim),
      reverse: pooled(snap.pairs[pair + 1], body, snap.dim),
      full: pooled(page, page.text, snap.dim),
    };
  });
  const modes = ['alone', 'title', 'full', 'page', 'pair', 'reverse'] as const;
  return modes.map((mode) => {
    const trials = data.map(({ id, query }) => {
      const ranking = data
        .map((x) => ({ id: x.id, score: cosine(query, x[mode]) }))
        .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
      const target = ranking.find((x) => x.id === id)!;
      const other = ranking.find((x) => x.id !== id)!;
      return {
        id,
        top: ranking[0].id,
        rank: ranking.indexOf(target) + 1,
        score: target.score,
        rival: other.id,
        against: other.score,
        gap: target.score - other.score,
      };
    });
    return { mode, wins: trials.filter((r) => r.rank === 1).length, trials };
  });
}
if (import.meta.main)
  for (const { mode, wins, trials } of lateExperiment()) {
    console.log(mode, wins);
    console.table(
      trials.map((t) => ({
        ...t,
        score: t.score.toFixed(4),
        against: t.against.toFixed(4),
        gap: t.gap.toFixed(4),
      })),
    );
  }
