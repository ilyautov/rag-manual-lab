/** Лексический контроль на том же декабрьском снимке, что и кодировщики. */
import { buildIndex, bm25Search } from './bm25.ts';
import { items, queries, contrast } from '../labs/search/bench.ts';

export function abbreviationTrial() {
  const ix = buildIndex(items);
  const cases: { query: string; target: string | null }[] = [
    queries[3],
    { query: 'Какой код нужен в ПВЗ?', target: 'delivery-pickup-v2#2' },
    { query: 'Сколько действует ПС с даты покупки?', target: 'gift-cards#1' },
    { query: 'Можно обменять ПС на деньги?', target: 'gift-cards#2' },
    // В учебном словаре ПС также может означать платёжную систему.
    { query: 'Что у меня за ПС?', target: null },
  ];
  const rows = cases.map(({ query, target }) => {
    const expand = query.replace('в ПВЗ', 'в пункте выдачи').replace(/(?<!\p{L})ПВЗ(?!\p{L})/gu, 'пункта выдачи')
      .replace(/(?<!\p{L})ПС(?!\p{L})/gu, 'подарочный сертификат');
    const inspect = (q: string) => {
      const hits = bm25Search(ix, q, items.length);
      const rank = hits.findIndex((h) => h.id === target) + 1 || null;
      return { count: hits.length, top: hits[0]?.id ?? null, rank, inThree: rank !== null && rank <= 3 };
    };
    return { query, target, expand, before: inspect(query), after: inspect(expand) };
  });
  const [bge, nomic] = contrast().map((r) => r.ranks[3].rank);
  return { n: items.length, bge, nomic, rows };
}
