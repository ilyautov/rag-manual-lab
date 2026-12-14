import { answerQuestion, buildEngine, DEFAULT } from '../../src/pipeline.ts';
import { DOCS } from '../../src/prepare.ts';
import { compose, checkSupport, sentences } from '../../src/answer.ts';
import { ENGINE, factsIn, isCorrect } from '../../src/experiments.ts';
import { assessDraft, assessForQuestion } from '../../src/live.ts';
import { QUESTIONS } from '../../src/questions.ts';

// Сначала задайте ожидаемый источник. Код выбора фразы этих меток не получает.
const tasks = [
  ['товар надлежащего качества', 'ret-normal#1', 14],
  ['товар ненадлежащего качества', 'ret-defect-v2#1', 30],
  ['исправный товар', 'ret-normal#1', 14],
  ['бракованный товар', 'ret-defect-v2#1', 30],
] as const;

export function products() {
  const rows = tasks.map(([item, target, days]) => {
    const query = 'За сколько дней можно вернуть ' + item + '?';
    const trace = answerQuestion(ENGINE, query);
    const ids = trace.context.map(c => c.id);
    const old = compose(ENGINE.bm25, query, trace.context, DEFAULT.tau);
    const expected = sentences(ENGINE.byId.get(target)!.body)[0];
    const check = (answer: string) => {
      const citation = Number(answer.match(/\[(\d+)]/)?.[1]);
      const source = ids[citation - 1];
      const term = Number(answer.match(/(\d+) дней/)?.[1]) || null;
      const ok = source === target && term === days && answer.replace(/ \[\d+]/, '') === expected;
      return { answer, source, term, ok, lexical: checkSupport(answer, trace.context).ok };
    };
    // Удаляем только действующий документ. Другие редакции и соседнее правило остаются.
    const missing = buildEngine(DOCS.filter(d => d.id !== ENGINE.byId.get(target)!.docId));
    const absent = answerQuestion(missing, query);
    return { item, target, candidates: trace.hits.map(h => h.id), rank: ids.indexOf(target) + 1 || null, ids, before: check(old.answer),
      after: check(trace.answer), overRefusal: trace.refused, stopped: absent.refused, absent: absent.answer };
  });
  return { rows, n: rows.length, before: rows.filter(r => r.before.ok).length, after: rows.filter(r => r.after.ok).length,
    extra: rows.filter(r => r.overRefusal).length, stopped: rows.filter(r => r.stopped).length };
}

type Selection = [chunk: string, sentence: number];
export function citations() {
  function trial(id: string, expected: boolean, ...selections: Selection[]) {
    const q = QUESTIONS.find(q => q.id === id)!;
    const { context } = answerQuestion(ENGINE, q.q);
    const claims = selections.map(([key, n]) => {
      const source = context.findIndex(c => c.id === key) + 1;
      const text = source && sentences(context[source - 1].body)[n - 1];
      if (!text) throw Error('Не найдена цитата ' + key);
      return { text, source };
    });
    const raw = JSON.stringify({ claims });
    const old = assessDraft(raw, context);
    const now = assessForQuestion(ENGINE, q.q, raw, context);
    return { id, sources: selections.map(([k]) => k), draft: old.live.answer,
      key: factsIn(old.live.answer, q.facts), quoted: old.support?.quoted,
      applicable: now.support?.applicable, status: now.live.status,
      pass: isCorrect(q, now.live.answer, now.live.refused), expected };
  }
  return [
    trial('c08', false, ['delivery-damaged#2', 1]),
    trial('c08', true, ['escalation#1', 2]),
    trial('q01', false, ['ret-defect-v2#1', 2]),
    trial('q01', false, ['ret-defect-v2#1', 1], ['ret-defect-v2#2', 1]),
    trial('q01', true, ['ret-defect-v2#1', 1]),
  ];
}
