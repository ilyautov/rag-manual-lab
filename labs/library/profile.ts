import { readFileSync } from 'node:fs';
import { partition } from './project.ts';
import { hash } from './text.ts';
import { flat } from '../../src/normalize.ts';
export function inspect(data: Parameters<typeof partition>[0]) {
  const train = data.filter((x) => x.part === 'train'),
    validation = data.filter((x) => x.part === 'validation');
  const profile = (rows: typeof train) => ({
    rows: rows.length,
    raw: new Set(rows.map((r) => r.context)).size,
    ids: new Set(rows.map((r) => r.id)).size,
    docs: new Set(rows.map((r) => hash(flat(r.context)))).size,
  });
  const { docs, held, excluded, articles, overlap, train: learn, test: all } = partition(data, 0, data.length);
  const keys = new Set(all.map((x) => x.key)),
    questions = new Set(all.map((x) => flat(x.question)));
  const shared = learn.filter((x) => keys.has(x.key) || questions.has(flat(x.question))).length;
  return {
    train: profile(train),
    validation: profile(validation),
    total: docs.size,
    held,
    overlap,
    excluded: excluded.size,
    articles,
    pool: docs.size - excluded.size,
    available: all.length,
    shared,
  };
}
if (import.meta.main) {
  const f = process.argv[2];
  const value = f
    ? inspect(
        readFileSync(f, 'utf8')
          .trim()
          .split('\n')
          .map((s) => JSON.parse(s)),
      )
    : JSON.parse(readFileSync(new URL('profile.json', import.meta.url), 'utf8'));
  console.log(JSON.stringify(value, null, 2));
}
