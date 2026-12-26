/** npm run rerank : MMR и бюджет контекста. */
import { retrieve, DEFAULT } from './pipeline.ts';
import { mmrExample, budgetExperiment, edgesExample, ENGINE } from './experiments.ts';

console.log('В опыте MMR фильтр версий отключён.');
const m = mmrExample();
console.log(`«${m.query}» без MMR: ${m.plain.join(', ')} (${m.plainDocs} док.)`);
console.log(`с MMR: ${m.diverse.join(', ')} (${m.diverseDocs} док.)`);
for (const b of budgetExperiment()) console.log(`бюджет ${b.budget}: ответ в контексте ${(b.inCtx * 100).toFixed(0)}%, в среднем ${b.tokens.toFixed(0)} токенов`);
console.log('Порядок по краям для 1..5:', edgesExample());

const query = 'Сколько дней у меня на возврат бракованного чайника?';
const id = 'ret-defect-v2#1';
console.log(query, id);
for (const rerank of [false, true]) {
  const hits = retrieve(ENGINE, query, { ...DEFAULT, rerank });
  const rank = hits.findIndex((h) => h.id === id) + 1;
  console.log(rerank ? 'После перестановки' : 'До перестановки', rank || 'вне списка', 'из', hits.length);
}
