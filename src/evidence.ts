/** Три способа собрать доказательства для одного составного вопроса «Полки». */
import type { Chunk } from './chunk.ts';
import { packContext } from './context.ts';
import { ENGINE, factsIn } from './experiments.ts';
import { DEFAULT, retrieve } from './pipeline.ts';

const QUESTION = 'Можно ли вернуть уценённый чайник и куда вернут бонусы, которыми его оплатили?';
const BUDGET = 180;
const MAX_CHUNKS = 2;

const REQUIREMENTS = [
  {
    id: 'return', label: 'Условие возврата',
    query: 'Можно ли вернуть уценённый товар?',
    // Признаки темы для контроллера. Он не знает номера правильного фрагмента.
    hint: (c: Chunk) => /уцен/iu.test(c.body) && /недостат|дефект/iu.test(c.body) && /вернуть|возврат/iu.test(c.body),
    grade: (c: Chunk) => c.docId === 'ret-markdown' && factsIn(c.body, ['не был указан']),
  },
  {
    id: 'refund', label: 'Куда вернут бонусы',
    query: 'Куда возвращаются бонусы, которыми оплатили товар, при возврате?',
    hint: (c: Chunk) => /бонус/iu.test(c.body) && /возвраща/iu.test(c.body),
    grade: (c: Chunk) => c.docId === 'bonus' && factsIn(c.body, ['бонусный счёт']),
  },
];

type Step = { query: string; requested: string[]; candidates: string[] };

export function evidenceExperiment(budget = BUDGET, query = QUESTION) {
  const config = { ...DEFAULT, budget, maxChunks: MAX_CHUNKS };
  function search(steps: Step[], input: string, requested: string[] = []) {
    const chunks = retrieve(ENGINE, input, config).map((hit) => ENGINE.byId.get(hit.id)!);
    steps.push({ query: input, requested, candidates: chunks.map(({ id }) => id) });
    return chunks;
  }

  function finish(steps: Step[], order: Chunk[]) {
    const unique = [...new Map(order.map((c) => [c.id, c])).values()];
    const { chunks, tokens } = packContext(unique, budget, MAX_CHUNKS);
    const evidence = REQUIREMENTS.map(({ id, label, grade }) => ({
      id, label, source: chunks.find(grade)?.id ?? null,
    }));
    const missing = evidence.filter(({ source }) => !source).map(({ id }) => id);
    return { steps, context: chunks, tokens, evidence, missing };
  }

  const initialSteps: Step[] = [];
  const initial = search(initialSteps, query);
  const single = finish(initialSteps, initial);

  const splitSteps: Step[] = [];
  const splitOrder = REQUIREMENTS.flatMap(({ query, id }) => search(splitSteps, query, [id]).slice(0, 1));
  const split = finish(splitSteps, splitOrder);

  // Разрешён один повтор. В повторном запросе собраны все ещё не покрытые темы.
  const missingThemes = REQUIREMENTS.filter(({ hint }) => !single.context.some(hint));
  const adaptiveSteps = [...initialSteps];
  const kept = single.context.filter((c) => REQUIREMENTS.some(({ hint }) => hint(c)));
  const followUp = missingThemes.length
    ? search(adaptiveSteps, missingThemes.map(({ query }) => query).join(' '), missingThemes.map(({ id }) => id))
    : [];
  const adaptive = missingThemes.length ? finish(adaptiveSteps, [...kept, ...followUp, ...initial]) : single;
  return { query, budget, maxChunks: MAX_CHUNKS, single, split, adaptive };
}
