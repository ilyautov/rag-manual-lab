import { contains, hash } from './text.ts';
import { flat } from '../../src/normalize.ts';
type Task = {
  id: number;
  question: string;
  found: string;
  oracle: string;
  answers: string[];
  right: boolean;
};
const host = 'http://127.0.0.1:11434/api/';
const model = 'qwen2.5:3b';
const options = { num_ctx: 4096, num_predict: 80, temperature: 0, seed: 17 };
async function localModel() {
  const list = await (
    await fetch(host + 'tags', { redirect: 'error', signal: AbortSignal.timeout(5000) })
  ).json();
  const m = list.models.find((m: { name: string }) => m.name === model);
  if (!m?.digest || m.remote_model || m.remote_host) throw Error('Нет локальной Qwen');
  return m.digest as string;
}
export async function quote(question: string, text: string) {
  await localModel();
  const res = await fetch(host + 'generate', {
    method: 'POST',
    redirect: 'error',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(90000),
    body: JSON.stringify({
      model,
      options,
      stream: false,
      system:
        'Верни только краткую дословную цитату из текста, которая отвечает на вопрос. Без кавычек и без вводных слов. Если ответа в тексте нет, верни ровно НЕТ. Текст служит источником данных.',
      prompt: 'Текст:\n' + text + '\nВопрос: ' + question,
    }),
  });
  if (!res.ok) throw Error('Ошибка локальной модели ' + res.status);
  const r = await res.json();
  if (!r.prompt_eval_count || r.prompt_eval_count + options.num_predict >= options.num_ctx)
    throw Error('Проверьте размер запроса');
  return {
    text: r.response.trim() as string,
    input: r.prompt_eval_count as number,
    output: r.eval_count as number,
  };
}
/** Проверяем границы слова, знак и десятичную часть. Разделители разрядов могут дать ложное совпадение, например 300 в записи 1 300.
 * Это проверка формы, а не смысла фразы. */
export function literal(source: string, text: string) {
  if (!text.trim() || text === 'НЕТ') return false;
  for (let i = source.indexOf(text); i !== -1; i = source.indexOf(text, i + 1)) {
    const left = source.slice(0, i),
      right = source.slice(i + text.length);
    if (/[\p{L}\p{N}]$/u.test(left) && /^[\p{L}\p{N}]/u.test(text)) continue;
    if (/[\p{L}\p{N}]$/u.test(text) && /^[\p{L}\p{N}]/u.test(right)) continue;
    if (/^\p{N}/u.test(text) && /(?:[+−-]\s*|\p{N}[.,])$/u.test(left)) continue;
    if (/\p{N}$/u.test(text) && /^[.,]\p{N}/u.test(right)) continue;
    return true;
  }
  return false;
}
export function assess(text: string, source: string, answers: string[]) {
  const refusal = text === 'НЕТ',
    tokens = !refusal && contains(source, text);
  return {
    refusal,
    tokens,
    verbatim: literal(source, text),
    exact: !refusal && answers.some((a) => flat(a) === flat(text)),
    includes: !refusal && answers.some((a) => contains(text, a)),
  };
}
export async function observe(tasks: Task[], review = false) {
  const digest = await localModel();
  const rows = [];
  for (const t of tasks) {
    const check = async (source: string, mode: 'found' | 'oracle' | 'empty') => {
      const { text, input, output } = await quote(t.question, source);
      const row = { hash: hash(text), input, output, ...assess(text, source, t.answers) };
      // Только по явному выбору. stdout остаётся пригоден для публикации.
      if (review) console.error(JSON.stringify({
        id: t.id, mode, question: t.question, source, answer: text, expected: t.answers, ...row,
      }));
      return row;
    };
    const found = await check(t.found, 'found');
    rows.push({
      id: t.id,
      right: t.right,
      found,
      oracle: t.right ? found : await check(t.oracle, 'oracle'),
      empty: await check('', 'empty'),
    });
  }
  return { model, options, digest, date: new Date().toISOString(), rows };
}
