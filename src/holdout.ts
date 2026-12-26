import { checkSupport } from './answer.ts';
import { ENGINE, factsIn } from './experiments.ts';
import { HOLDOUT, type HoldoutCase } from './holdout-cases.ts';
import { answerQuestion, DEFAULT, type Trace } from './pipeline.ts';

export function gradeHoldout({ expected, forbiddenDocs }: HoldoutCase, trace: Trace) {
  if (forbiddenDocs) {
    const restrictedHit = trace.hits.some(({ id }) => forbiddenDocs.includes(ENGINE.byId.get(id)!.docId));
    const restrictedContext = trace.context.some(({ docId }) => forbiddenDocs.includes(docId));
    if (restrictedHit || restrictedContext) return 'access';
  }

  if (expected.kind === 'refuse') return trace.refused ? 'ok' : 'false-answer';

  const candidates = new Set(trace.hits.map(({ id }) => id));
  if (!expected.chunks.every((id) => candidates.has(id))) return 'search';

  const context = new Set(trace.context.map(({ id }) => id));
  if (!expected.chunks.every((id) => context.has(id))) return 'context';
  if (trace.refused) return 'false-refusal';

  const support = checkSupport(trace.answer, trace.context);
  const cited = new Set(support.claims.flatMap(({ cited }) => cited.map((n) => trace.context[n - 1]?.id)));
  // Каждое утверждение сверяем с каждой его ссылкой по отдельности.
  const bound = support.ok && support.claims.every(({ cited }) =>
    cited.every(n => expected.chunks.includes(trace.context[n - 1].id)));
  if (!bound || !expected.chunks.every((id) => cited.has(id)) || !factsIn(trace.answer, expected.facts)) {
    return 'answer';
  }
  return 'ok';
}

export function runHoldout(tau = DEFAULT.tau) {
  const config = { ...DEFAULT, tau };
  const rows = HOLDOUT.map((item) => {
    const asOf = item.asOf ?? config.asOf;
    const trace = answerQuestion(ENGINE, item.question, { ...config, asOf });
    return { item, trace, asOf, result: gradeHoldout(item, trace) };
  });
  return { config, rows };
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const [mode] = args;
  if (args.length > 1 || (mode && mode !== '--report' && !HOLDOUT.some(({ id }) => id === mode))) {
    console.error('Запуск из корня репозитория. npm run holdout -- [<id>|--report]');
    process.exitCode = 2;
  } else if (mode === '--report') {
    // Второй порог взят из таблицы главы 8 до просмотра результатов сравнения.
    for (const { config, rows } of [runHoldout(), runHoldout(0.6)]) {
      const ok = rows.filter((row) => row.result === 'ok').length;
      console.log(`Порог ${config.tau}. Пройдено ${ok} из ${rows.length}.`);
      for (const row of rows) {
        const { expected, id } = row.item;
        const evidence = expected.kind === 'answer'
          ? `${expected.chunks.join(', ')} | ${expected.facts.join('; ')}`
          : expected.reason;
        console.log(`${id}  ${row.result.padEnd(13)}  Эталон: ${evidence}`);
      }
    }
  } else {
    const { config, rows } = runHoldout();
    console.log(`Поиск ${config.retriever}, порог ${config.tau}, роль ${config.role}.`);
    for (const { item, trace, asOf } of rows) {
      if (mode && item.id !== mode) continue;
      console.log(`\n${item.id} (${asOf}) ${item.question}`);
      console.log(`Кандидаты по порядку: ${trace.hits.map(({ id }) => id).join(', ') || 'нет'}`);
      console.log('Контекст');
      trace.context.forEach((chunk, i) => console.log(`  [${i + 1}] ${chunk.id}  ${chunk.body}`));
      console.log(`Ответ: ${trace.answer}`);
      if (!trace.refused) console.log(`Проверка опоры: ${trace.supported ? 'прошла' : 'не прошла'}`);
    }
  }
}
