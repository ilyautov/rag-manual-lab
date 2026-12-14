import { readFileSync } from 'node:fs';
import { bm25Search, buildIndex, bm25Term, idf, type Bm25Index } from '../../src/bm25.ts';
import { terms } from '../../src/normalize.ts';
import { partition } from './project.ts';
import { quantile } from '../platform/probe.ts';

export function invert(ix: Bm25Index) {
  const postings = new Map<string, { id: string; points: number }[]>();
  for (const d of ix.docs)
    for (const [term, n] of d.tf) {
      if (!postings.has(term)) postings.set(term, []);
      postings.get(term)!.push({ id: d.id, points: bm25Term(n, d.len, ix.avgdl, idf(ix, term)) });
    }
  function search(q: string, k = 20) {
    const totals = new Map<string, number>();
    let entries = 0;
    for (const term of new Set(terms(q))) {
      for (const { id, points } of postings.get(term) ?? []) {
        totals.set(id, (totals.get(id) ?? 0) + points);
        entries++;
      }
    }
    const hits = [...totals]
      .map(([id, score]) => ({ id, score }))
      .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
      .slice(0, k);
    return { entries, candidates: totals.size, hits };
  }
  return { postings, search };
}
export function verify(source: Parameters<typeof partition>[0]) {
  const { docs, test } = partition(source);
  const ix = buildIndex([...docs].map(([id, text]) => ({ id, text })));
  const t = performance.now();
  const { postings, search } = invert(ix);
  const build = performance.now() - t;
  const rows = test.map(({ id, question }, i) => {
    const full = () => bm25Search(ix, question, 20);
    const fast = () => search(question);
    function measure<T>(fn: () => T) {
      const a = performance.now();
      const out = fn();
      return { out, ms: performance.now() - a };
    }
    const first = i % 2 ? measure(fast) : null;
    const slow = measure(full);
    const other = first ?? measure(fast);
    const { entries, candidates, hits } = other.out;
    return {
      id,
      exact: JSON.stringify(slow.out) === JSON.stringify(hits),
      entries,
      candidates,
      lookups: new Set(terms(question)).size * ix.N,
      scan: slow.ms,
      inverted: other.ms,
    };
  });
  return {
    build,
    terms: postings.size,
    entries: [...postings.values()].reduce((s, p) => s + p.length, 0),
    rows,
  };
}
export function stats(
  r: ReturnType<typeof verify> = JSON.parse(readFileSync(new URL('speed.json', import.meta.url), 'utf8')),
) {
  const mid = (k: 'entries' | 'candidates' | 'lookups' | 'scan' | 'inverted') =>
    quantile(
      r.rows.map((x) => x[k]),
      0.5,
    );
  return {
    terms: r.terms,
    entries: r.entries,
    exact: r.rows.filter((x) => x.exact).length,
    seen: mid('entries'),
    lookups: mid('lookups'),
    hits: mid('candidates'),
    scan: mid('scan'),
    fast: mid('inverted'),
    ms: r.build,
  };
}
if (import.meta.main) {
  const f = process.argv[2];
  if (f)
    console.log(
      JSON.stringify(
        verify(
          readFileSync(f, 'utf8')
            .trim()
            .split('\n')
            .map((s) => JSON.parse(s)),
        ),
        null,
        2,
      ),
    );
  else console.log(stats());
}
