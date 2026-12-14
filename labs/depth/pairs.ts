import { buildIndex, bm25Search } from '../../src/bm25.ts';
import { terms } from '../../src/normalize.ts';
import { features, fit } from '../library/project.ts';

export function pairsExperiment() {
  const question = 'Где забрать заказ 405?';
  const docs = [
    { id: 'A', text: 'Заказ 405 ждёт на стойке «Ива».' },
    { id: 'B', text: 'Забрать заказ 405 можно на стойке «Ива».' },
    { id: 'C', text: 'Заказ 406 ждёт на стойке «Клён».' },
  ];
  const hits = bm25Search(buildIndex(docs), question);
  const [a, b, c] = docs.map((doc) => features(question, doc.text, hits.find((h) => h.id === doc.id)!.score));
  function step(pos: number[], neg: number[]) {
    const diff = pos.map((x, i) => x - neg[i]);
    const gradient = diff.map((x) => -x / 2);
    return { diff, gradient, update: gradient.map((x) => -3 * x), fitted: fit([diff]) };
  }
  const ab = step(a, b),
    ac = step(a, c),
    bc = step(b, c);
  return {
    question,
    terms: terms(question),
    docs,
    hits,
    features: { a, b, c },
    ab,
    ac,
    bc,
    reviewed: { first: ac.update.map((x, i) => (x + bc.update[i]) / 2), fitted: fit([ac.diff, bc.diff]) },
  };
}
if (import.meta.main) console.log(JSON.stringify(pairsExperiment(), null, 2));
