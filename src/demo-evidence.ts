import { parseArgs } from 'node:util';
import { evidenceExperiment } from './evidence.ts';

const { values } = parseArgs({ options: { json: { type: 'boolean' } } });
const run = evidenceExperiment();

if (values.json) console.log(JSON.stringify(run, null, 2));
else {
  console.log(`Вопрос: ${run.query}\nБюджет: ${run.budget} оценочных токенов, до ${run.maxChunks} фрагментов.\n`);
  for (const [label, result] of [
    ['Один поиск', run.single],
    ['Два заранее заданных подвопроса', run.split],
    ['Повтор при нехватке доказательства', run.adaptive],
  ] as const) {
    console.log(label);
    for (const step of result.steps) {
      console.log(`  Запрос: ${step.query}`);
      console.log(`  Первые кандидаты: ${step.candidates.slice(0, 3).join(', ')}`);
    }
    console.log(`  Контекст (${result.tokens} ток.): ${result.context.map(({ id }) => id).join(', ')}`);
    for (const { label, source } of result.evidence) console.log(`  ${label}: ${source ?? 'доказательство не найдено'}`);
    console.log();
  }
}
