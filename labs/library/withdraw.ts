import { readFileSync } from 'node:fs';
import { partition, archive, FIRST, SECOND } from './project.ts';
import { buildIndex } from '../../src/bm25.ts';
import { invert } from './postings.ts';
import { quantile } from '../platform/probe.ts';

type Hit = { id: string; score: number };
export function signals(list: Hit[], key: string) {
  const best = list[0]?.score ?? 0;
  const second = list[1]?.score ?? 0;
  return { right: list[0]?.id === key, best, gap: best - second };
}
export function collect(data: Parameters<typeof partition>[0]) {
  const { docs, test } = partition(data, 0, FIRST + SECOND);
  const ix = buildIndex([...docs].map(([id, text]) => ({ id, text })));
  const { search } = invert(ix);
  const labels = [...archive().rows, ...archive('repeat').rows];
  if (test.length !== FIRST + SECOND || test.some((x, i) => x.id !== labels[i].id || x.key !== labels[i].doc))
    throw Error('Не та выборка');
  return test.map(({ id, key, question }) => {
    const hits = search(question, 3).hits;
    return {
      id,
      visible: signals(hits, key),
      hidden: signals(
        hits.filter((h) => h.id !== key),
        key,
      ),
    };
  });
}
export function audit(
  rows: ReturnType<typeof collect> = JSON.parse(
    readFileSync(new URL('withdraw.json', import.meta.url), 'utf8'),
  ),
) {
  const train = rows.slice(0, FIRST),
    test = rows.slice(FIRST);
  function report(key: 'best' | 'gap', p: number) {
    const threshold = quantile(
      train.map((r) => r.hidden[key]),
      p,
    );
    const accept = (a: ReturnType<typeof signals>) => a[key] > threshold;
    const shown = test.filter((x) => accept(x.visible));
    const right = shown.filter((x) => x.visible.right).length;
    const hidden = test.filter((r) => accept(r.hidden)).length;
    return {
      threshold,
      open: shown.length,
      withheld: test.length - shown.length,
      right,
      wrong: shown.length - right,
      hidden,
      falseRate: (100 * hidden) / test.length,
      precision: shown.length ? (100 * right) / shown.length : null,
    };
  }
  return {
    n: test.length,
    train: train.length,
    unchanged: test.filter((x) => x.visible.best === x.hidden.best).length,
    same: test.filter((x) => x.visible.best === x.hidden.best && x.visible.gap === x.hidden.gap).length,
    score: report('best', 0.95),
    gap: report('gap', 0.95),
    relax: report('gap', 0.8),
  };
}
if (import.meta.main) {
  if (process.argv[2])
    console.log(
      JSON.stringify(
        collect(
          readFileSync(process.argv[2], 'utf8')
            .trim()
            .split('\n')
            .map((s) => JSON.parse(s)),
        ),
        null,
        2,
      ),
    );
  else console.log(audit());
}
