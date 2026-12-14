import { archive } from '../library/project.ts';
import { pairedBootstrap } from '../../src/bootstrap.ts';

export function pairs(seeds: number[] = [42, 99], iters = 2000) {
  const { rows } = archive('repeat');
  if (new Set(rows.map(r => r.id)).size !== rows.length) throw Error('Повтор вопроса');
  const bm = rows.map(r => Number(r.bm === 1));
  function compare(method: 'random' | 'hard') {
    const next = rows.map(r => Number(r[method] === 1));
    const gains = next.filter((x, i) => x > bm[i]).length;
    const losses = next.filter((x, i) => x < bm[i]).length;
    const both = next.filter((x, i) => x && bm[i]).length;
    const neither = bm.length - both - gains - losses;
    const gainId = rows[next.findIndex((x, i) => x > bm[i])]?.id;
    const lossId = rows[next.findIndex((x, i) => x < bm[i])]?.id;
    return { gains, losses, both, neither, gainId, lossId, different: gains + losses, same: rows.length - gains - losses,
      runs: seeds.map(seed => ({ seed, ...pairedBootstrap(bm, next, iters, seed) })) };
  }
  return { n: bm.length, random: compare('random'), hard: compare('hard') };
}
