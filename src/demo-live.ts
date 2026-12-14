import { parseArgs } from 'node:util';
import { ENGINE } from './experiments.ts';
import { connectOllama, liveQuestion } from './live.ts';
import { evaluateLive } from './live-evaluate.ts';

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      evaluate: { type: 'boolean' },
      senior: { type: 'boolean' },
      all: { type: 'boolean' },
      json: { type: 'boolean' },
      budget: { type: 'string' },
    },
  });
  const budget = values.budget === undefined ? undefined : Number(values.budget);
  if (budget !== undefined && (!/^\d+$/.test(values.budget!) || !Number.isSafeInteger(budget))) {
    throw new Error('--budget требует целое неотрицательное число.');
  }
  if (values.evaluate && (values.senior || values.budget !== undefined || positionals.length)) {
    throw new Error('Для live:evaluate доступны параметры --all и --json.');
  }
  if (values.all && !values.evaluate) throw new Error('--all доступен только для live:evaluate.');

  const { name, digest, generate } = await connectOllama(process.env.OLLAMA_MODEL || 'qwen2.5:3b');
  const model = { name, digest };
  if (values.evaluate) {
    const rows = await evaluateLive(generate, Boolean(values.all));
    if (values.json) console.log(JSON.stringify({ model, rows }, null, 2));
    else {
      console.log(`Модель: ${name} (${digest.slice(0, 12)})`);
      console.table(rows.map((r) => ({
        'случай': r.id,
        'факт в кандидатах': r.factInCandidates,
        'факт в контексте': r.factInContext,
        'шаблон по ключу': r.templateMatch,
        'совпал ключ черновика': r.keyMatch,
        'прошёл проверку': r.heuristicMatch,
        'решение по смыслу': r.manualDecision,
        'решение приложения': r.live.status,
      })));
      console.log('Проверьте роль, действие, условие, срок и источник по трассам --json. Впишите решение в manualDecision своей копии.');
    }
    return;
  }

  const query = positionals.join(' ').trim() || 'Сколько дней у покупателя на возврат товара ненадлежащего качества?';
  const trace = await liveQuestion(ENGINE, query, values.senior ? 'senior' : 'all', generate, budget);
  if (values.json) {
    console.log(JSON.stringify({ model, ...trace }, null, 2));
    return;
  }
  console.log(`Вопрос: ${trace.query}\nРоль: ${trace.role}\nМодель: ${name} (${digest.slice(0, 12)})`);
  console.log(`Контекст (${trace.contextTokens} оценочных токенов):`);
  for (const source of trace.sources) console.log(`  [${source.number}] ${source.id}: ${source.text}`);
  console.log(`Шаблон: ${trace.template.answer}`);
  console.log(`Живой ответ: ${trace.live.answer}`);
  console.log(`Решение приложения: ${trace.live.status}`);
}

main().catch((error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
});
