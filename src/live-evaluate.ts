import { ENGINE, factsIn, isCorrect } from './experiments.ts';
import { liveQuestion, type connectOllama } from './live.ts';
import { QUESTIONS, type TestQuestion } from './questions.ts';

const DEMO_IDS = ['q01', 'q02', 'q14', 'q25', 'c01', 'c02', 'q27'];
const OPERATOR: TestQuestion = {
  id: 'q14-operator',
  q: QUESTIONS.find(({ id }) => id === 'q14')!.q,
  role: 'all',
  relevant: {},
  facts: [],
};

export async function evaluateLive(generate: Awaited<ReturnType<typeof connectOllama>>['generate'], all: boolean) {
  const selected = all ? QUESTIONS : DEMO_IDS.map((id) => QUESTIONS.find((q) => q.id === id)!);
  const rows = [];
  for (const q of [...selected, OPERATOR]) {
    const trace = await liveQuestion(ENGINE, q.q, q.role ?? 'all', generate);
    const hasFact = (c: { docId: string; text: string }) => q.relevant[c.docId] === 2 && factsIn(c.text, q.facts);
    const factInCandidates = q.facts.length ? trace.hits.some((h) => hasFact(ENGINE.byId.get(h.id)!)) : null;
    const factInContext = q.facts.length ? trace.sources.some(hasFact) : null;
    const templateMatch = isCorrect(q, trace.template.answer, trace.template.refused);
    const liveMatch = isCorrect(q, trace.live.answer, trace.live.refused);
    const expectedRefusal = !q.facts.length && ['model-refusal', 'empty-context'].includes(trace.live.status);
    const claims = trace.support?.claims ?? [];
    const keyMatch = q.facts.length ? factsIn(claims.map((c) => c.claim).join(' '), q.facts) : expectedRefusal;
    const sourcesMatch = claims.length > 0 && claims.every(({ cited }) => cited.length === 1 &&
      q.relevant[trace.sources[cited[0] - 1]?.docId] === 2);
    const heuristicMatch = liveMatch && (q.facts.length ? sourcesMatch : expectedRefusal);
    rows.push({ id: q.id, expectedFacts: q.facts, relevant: q.relevant, factInCandidates, factInContext,
      templateMatch, keyMatch, sourcesMatch, heuristicMatch, manualDecision: null, ...trace });
  }
  return rows;
}
