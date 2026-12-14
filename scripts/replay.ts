/** Повтор на уже установленной локальной модели. Вывод перенаправьте в новый файл. */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const model = 'qwen2.5:7b';
const digest = '845dbda0ea48ed749caafd9e6037047aa19acfcfd82e704d7ca97d631a0b697e';
const options = { temperature: 0, seed: 17, num_ctx: 4096, num_predict: 256 };
type Prompt = { id: string; system: string; user: string };
export function promptsHash(batch: Prompt[]) {
  return createHash('sha256').update(JSON.stringify(batch)).digest('hex');
}
export function questions(suite: string): Prompt[] {
  if (suite !== 'labs/graduation' && suite !== 'labs/depth')
    throw Error('Укажите labs/graduation или labs/depth');
  const data: Prompt[] = JSON.parse(readFileSync(new URL('../' + suite + '/prompts.json', import.meta.url), 'utf8'));
  if (!data.length || new Set(data.map(x => x.id)).size !== data.length ||
      data.some(x => [x.id, x.system, x.user].some(s => typeof s !== 'string' || !s.trim())))
    throw Error('Проверьте идентификаторы и тексты заданий');
  return data;
}
async function local(path: string, payload?: object) {
  const response = await fetch('http://127.0.0.1:11434/api/' + path, {
    method: payload ? 'POST' : 'GET', redirect: 'error',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    signal: AbortSignal.timeout(120000),
  });
  if (!response.ok) throw Error(path + ' HTTP ' + response.status);
  return response.json();
}
export async function replay(suite: string, call = local) {
  const batch = questions(suite);
  const m = (await call('tags')).models.find((v: { name: string }) => v.name === model);
  if (m?.digest !== digest || m.remote_model || m.remote_host) throw Error('Нужна локальная сборка ' + digest);
  const info = await call('show', { model });
  if (info.remote_model || info.remote_host) throw Error('Требуется локальная модель');
  const version = (await call('version')).version;
  const rows = [];
  for (const { id, system, user } of batch) {
    const messages = [{ role: 'system', content: system }, { role: 'user', content: user }];
    const r = await call('chat', { model, messages, options, stream: false });
    if (r.model !== model || !r.done || r.done_reason !== 'stop' || typeof r.message?.content !== 'string' ||
        !(r.prompt_eval_count > 0 && r.prompt_eval_count < options.num_ctx - options.num_predict && r.eval_count > 0))
      throw Error('Проверьте полноту ответа ' + id);
    rows.push({ id, text: r.message.content, input: r.prompt_eval_count, output: r.eval_count });
  }
  return { model, date: new Date().toISOString().slice(0, 10), version, digest, options, promptsHash: promptsHash(batch), rows };
}
if (import.meta.main) console.log(JSON.stringify(await replay(process.argv[2]), null, 2));
