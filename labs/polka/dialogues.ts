import { buildEngine, DEFAULT, answerQuestion } from '../../src/pipeline.ts';

const pickup = 'Сколько дней хранится заказ в пункте выдачи?';
const now = '2026-12-03';
const last = 'А сколько дней?';
const current = 'delivery-pickup-v2#1';
const engine = buildEngine();
export const turns = [
  ['01', last, pickup, current, '7 дней'],
  [
    '02',
    last,
    'Сколько дней с получения можно вернуть товар ненадлежащего качества без проверки качества?',
    'ret-defect-v2#1',
    '30 дней с момента получения без проверки качества',
  ],
  [
    '03',
    last,
    'Сколько дней с получения можно вернуть товар надлежащего качества?',
    'ret-normal#1',
    '14 дней с момента получения, если сохранены товарный вид, пломбы и упаковка',
  ],
  ['04', last, '', current, '7 дней'],
  ['05', last, pickup, 'delivery-pickup-v1#1', '5 дней'],
  ['06', 'Соедините с сотрудником, пожалуйста.', '', '', ''],
  [
    '07',
    last,
    'В течение скольких дней после решения о возврате возвращаются деньги за товар ненадлежащего качества?',
    'ret-defect-v2#2',
    '7 дней после решения о возврате',
  ],
  ['08', 'Сколько будет стоить второй перенос?', 'Сколько стоит второй перенос курьерской доставки?', '', ''],
].map(([id, raw, rewrite, target, fact]) => ({
  id,
  raw,
  rewrite,
  target,
  fact,
  asOf: id === '05' ? '2026-11-25' : now,
}));

export function replay(mode: 'last' | 'manual' | 'clarify') {
  const rows = turns.map(({ id, raw, rewrite, target, fact, asOf }) => {
    const handoff = raw.includes('Соедините с сотрудником');
    // Вручную размеченная неоднозначность. Действие выбираем до обращения к поиску.
    const ask = mode === 'clarify' && !rewrite && !handoff;
    if (handoff)
      return { id, first: 'handoff', ok: true, loss: '', wrong: false, answer: 'Запросить передачу' };
    const query = ask ? pickup : mode === 'last' ? raw : rewrite || raw;
    const t = answerQuestion(engine, query, { ...DEFAULT, asOf });
    const candidates = t.hits.map((h) => h.id),
      context = t.context.map((c) => c.id);
    const cited = context[Number(t.answer.match(/\[(\d+)\]/)?.[1]) - 1];
    const direct = t.refused ? 'refuse' : 'answer';
    const first = ask ? 'ask' : direct;
    const wrong =
      !t.refused && (!target || cited !== target || !t.answer.includes(fact) || (id === '04' && !ask));
    function firstLoss() {
      if (id === '04' && !ask) return 'нужно уточнение';
      if (!target) return t.refused ? '' : 'лишнее обещание';
      if (!candidates.includes(target)) return 'поиск';
      if (!context.includes(target)) return 'контекст';
      if (t.refused) return 'отказ';
      if (cited !== target) return 'ссылка';
      return wrong ? 'условие' : '';
    }
    const loss = firstLoss();
    return {
      id,
      first,
      raw,
      clarification: ask ? ['Вас интересует хранение или возврат?', 'Про пункт выдачи'] : undefined,
      second: ask ? direct : undefined,
      ok: !loss,
      loss,
      wrong,
      query,
      asOf,
      candidates,
      context,
      cited,
      answer: t.answer,
    };
  });
  const count = (f: (r: (typeof rows)[number]) => boolean) => rows.filter(f).length;
  return {
    mode,
    total: rows.length,
    ok: count((r) => r.ok),
    direct: count((r) => r.first === 'answer' && r.ok),
    wrong: count((r) => r.wrong),
    needed: count((r) => r.first === 'ask' && r.id === '04'),
    extra: count((r) => r.first === 'ask' && r.id !== '04'),
    missed: count((r) => r.id === '06' && r.first !== 'handoff'),
    validRefusals: count((r) => r.ok && r.first === 'refuse'),
    rows,
  };
}
if (import.meta.main) {
  const runs = (['last', 'manual', 'clarify'] as const).map(replay);
  console.table(runs.map(({ rows, ...summary }) => summary));
  for (const { mode, rows } of runs) {
    console.log(mode);
    if (process.argv.includes('--trace')) console.log(JSON.stringify(rows, null, 2));
    else
      console.table(
        rows.map(({ id, first, second, loss, cited, answer }) => ({
          id,
          first,
          second,
          loss,
          cited,
          answer,
        })),
      );
  }
}
