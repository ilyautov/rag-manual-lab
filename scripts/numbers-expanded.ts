import { audit } from '../labs/library/withdraw.ts';
import { denseSummary } from '../labs/library/dense.ts';
import { pairedBootstrap } from '../src/bootstrap.ts';
import { readFileSync } from 'node:fs';
import { contrast, items, decodeVectors } from '../labs/search/bench.ts';
import { summarize } from '../labs/platform/probe.ts';
import { shift } from '../labs/platform/decision.ts';
import { saved as scan } from '../labs/pages/read.ts';
import { stats } from '../labs/library/postings.ts';
import { report, archive } from '../labs/library/project.ts';
import type { observe } from '../labs/library/read.ts';
const file = (name: string) =>
  JSON.parse(readFileSync(new URL('../labs/' + name + '.json', import.meta.url), 'utf8'));
function fmt(v: number, d = 2) {
  return v.toFixed(d).replace('.', ',').replace('-', '−');
}
function format(o: unknown): any {
  if (typeof o === 'number')
    return Math.abs(Math.round(o) - o) < 1e-7
      ? Math.round(o).toLocaleString('ru-RU').replace(/\s/g, '\u00a0').replace('-', '−')
      : fmt(o);
  if (o && typeof o === 'object')
    return Object.fromEntries(Object.entries(o).map(([key, x]) => [key, format(x)]));
  return o;
}
export function expanded() {
  const { modes, image } = scan();
  const bench = contrast().map((run, i) => {
    const dim = i ? decodeVectors(file('search/nomic'), true)[0].length : decodeVectors()[0].length;
    return {
      dim,
      bytes: dim * items.length * 4,
      mb: dim * 4,
      first: run.ranks.filter((r) => r.rank === 1).length,
      top: run.ranks.filter((r) => r.rank <= 3 && r.rank > 0).length,
      mrr: fmt(run.mrr, 3),
      ...Object.fromEntries(run.ranks.map((r) => [r.id, r.rank])),
    };
  });
  const ir = stats();
  const saved = archive();
  const pub = report(saved);
  const repeat = archive('repeat'),
    second = report(repeat);
  function pair(a: number[], b: number[]) {
    const r = pairedBootstrap(a, b);
    return { diff: fmt(100 * r.diff), lo: fmt(100 * r.lo), hi: fmt(100 * r.hi) };
  }
  const bm = repeat.rows.map((x) => Number(x.bm === 1));
  const cases = file('library/cases');
  const packet = (r: ReturnType<typeof archive>) => ({
    add: r.rows.filter((x) => !x.bmSupport && x.hard === 1 && x.hasAnswer).length,
    drop: r.rows.filter((x) => x.bmSupport && !(x.hard === 1 && x.hasAnswer)).length,
    bs: r.rows.filter((x) => x.bmSupport).length,
    agree: r.rows.filter((x) => x.hard === 1 && x.bm === 1).length,
    neither: r.rows.filter((x) => x.hard !== 1 && x.bm !== 1).length,
    randomDiff: r.rows.filter((x) => x.hard === 1 && x.random !== 1).length,
    gap: r.rows.filter((x) => !x.full).length,
    notSent: r.rows.filter((x) => !x.oracle).length,
    delta: pair(
      r.rows.map((x) => Number(x.bmSupport)),
      r.rows.map((x) => Number(x.hard === 1 && x.hasAnswer)),
    ),
  });

  const model: Awaited<ReturnType<typeof observe>> = file('library/reader');
  const paired = { both: 0, extractOnly: 0, quoteOnly: 0, neither: 0 };
  for (const [i, row] of model.rows.entries()) {
    const hit = saved.rows[i];
    if (hit.id !== row.id || row.right !== (hit.hard === 1)) throw Error('Разные вопросы или абзацы');
    const a = row.right && hit.hasAnswer;
    const b = row.right && row.found.includes;
    paired[a ? (b ? 'both' : 'extractOnly') : (b ? 'quoteOnly' : 'neither')]++;
  }
  const off = audit();
  const withdrawals = file('library/withdraw').slice(off.train);
  function risk(threshold: number) {
    const shown = repeat.rows.filter((row, i) => {
      const r = withdrawals[i];
      if (r.id !== row.id || r.visible.right !== (row.bm === 1)) throw Error('Разный порядок записей');
      return r.visible.gap > threshold;
    });
    const support = shown.filter((x) => x.bmSupport).length;
    return {
      support, missing: shown.filter((x) => x.bm === 1).length - support,
      conditional: fmt(100 * support / shown.length), total: fmt(100 * support / repeat.rows.length),
      cost: (repeat.rows.length - shown.length) * 5 * 12,
    };
  }
  const strictRisk = risk(off.gap.threshold), softRisk = risk(off.relax.threshold);
  const savings = strictRisk.cost - softRisk.cost;
  const extra = savings / (5 * 12);
  const supported = softRisk.support - strictRisk.support;
  const uncertain = extra - supported;
  function metrics(key: 'found' | 'empty' | 'oracle') {
    const rows = model.rows.map((r) => r[key]);
    return {
      refuse: rows.filter((r) => r.refusal).length,
      other: rows.filter((r) => !r.refusal).length,
      tokens: rows.filter((x) => x.tokens).length,
      quote: rows.filter((r) => r.verbatim).length,
      includes: rows.filter((r) => r.includes).length,
      exact: rows.filter((r) => r.exact).length,
      input: rows.reduce((s, r) => s + r.input, 0),
      output: rows.reduce((s, r) => s + r.output, 0),
    };
  }
  const weights = (w: number[]) => Object.fromEntries(w.map((x, i) => ['w' + i, fmt(x, 3)]));
  const score = shift();
  const rates = (x: typeof score.base) =>
    Object.fromEntries(Object.entries(x).map(([key, p]) => [key, fmt(p * 100, 1) + '%']));
  const stores = summarize();
  return format({
    ocr: {
      ...Object.fromEntries(modes.map((x) => ['m' + x.mode, x.exact])),
      pages: image.rows.filter((x) => !x.h).length,
      visible: image.rows.filter((r) => r.status === 'relevant' && !r.h).length,
      full: image.rows[1].evidence,
      partial: image.rows[3].evidence,
    },
    bge: bench[0],
    nom: bench[1],
    ir,
    s: stores,
    load: stores.es.load.concat(stores.qd.load).reduce((s, r) => s + r.n, 0),
    shift: { ...score, base: rates(score.base), next: rates(score.next) },
    lib: {
      ...pub,
      ...packet(saved),
      notUsed: pub.training - pub.pairs,
      noCandidate: pub.n - pub.bm.twenty,
      without: pub.hard.top - pub.support,
      miss: pub.n - pub.hard.top,
      gate: pub.hard.top - pub.support + pub.n - pub.hard.top,
      same: pub.n - pub.gains - pub.losses,
      bmr: fmt(pub.bm.mrr, 4),
      hr: fmt(pub.hard.mrr, 4),
      rr: fmt(pub.random.mrr, 4),
      bp: fmt(pub.ci.diff * 100, 1),
      lo: fmt(pub.ci.lo * 100, 2),
      hi: fmt(pub.ci.hi * 100, 2),
      ...weights(saved.w),
      randomW: weights(saved.wr),
    },
    profile: file('library/profile'),
    off, paired,
    risk: { gap: strictRisk, relax: softRisk,
      change: { extra, supported, uncertain, savings, limit: uncertain > 0 ? fmt(savings / uncertain) : 'нет оценки' } },
    db: denseSummary(file('library/dense')),
    dn: denseSummary(file('library/nomic')),
    whole: denseSummary(file('library/whole')),
    ex: cases,
    rep: {
      ...second,
      ...packet(repeat),
      hardPos: pair(
        bm,
        repeat.rows.map((x) => Number(x.hard === 1)),
      ),
      randomPos: pair(
        bm,
        repeat.rows.map((x) => Number(x.random === 1)),
      ),
      bmr: fmt(second.bm.mrr, 4),
      rr: fmt(second.random.mrr, 4),
      hr: fmt(second.hard.mrr, 4),
    },
    llm: {
      n: model.rows.length,
      right: model.rows.filter((x) => x.right).length,
      extra: model.rows.filter((x) => !x.right).length,
      calls: model.rows.length * 2 + model.rows.filter((x) => !x.right).length,
      strict: model.rows.filter((x) => x.right && x.found.verbatim && x.found.includes).length,
      found: metrics('found'),
      oracle: metrics('oracle'),
      empty: metrics('empty'),
    },
  });
}
if (import.meta.main) console.dir(expanded(), { depth: 3 });
