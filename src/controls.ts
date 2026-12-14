/** Дополнительные контроли к главам 2, 3, 8, 9 и 11. Не входят в исходные 40 вопросов. */
import { RAW_DOCS } from './corpus.ts';
import { DOCS, prepare } from './prepare.ts';
import { chunkCorpus, fixedChunks } from './chunk.ts';
import { answerQuestion, firstStage, buildEngine, DEFAULT } from './pipeline.ts';
import { ENGINE, factRecall, isCorrect } from './experiments.ts';
import { assessDraft } from './live.ts';
import { QUESTIONS } from './questions.ts';

const question = (id: string) => QUESTIONS.find((q) => q.id === id)!;

export function revisionTrial(reverse = false) {
  const v2 = RAW_DOCS.find((d) => d.id === 'ret-defect-v2')!;
  const v3 = { ...v2, id: 'ret-defect-v3', version: 3, validFrom: '2026-11-01',
    raw: v2.raw.replace('до 20 дней', 'до 60 дней') };
  const all = [...RAW_DOCS, v3];
  const report = prepare(reverse ? all.reverse() : all);
  const engine = buildEngine(report.docs);
  const pair = report.review.find(({ a, b }) => a === v2.id && b === v3.id)!;
  const items = ['2026-10-31', '2026-11-01'].map((asOf) => {
    const query = 'Сколько длится проверка качества после истечения 30 дней, если гарантия ещё действует?';
    const t = answerQuestion(engine, query, { ...DEFAULT, asOf });
    return { asOf, id: t.context[0].id, answer: t.answer };
  });
  return { pair, items, duplicates: report.duplicates };
}

export function accessTrial(reverse = false) {
  // Здесь изолируем именно порядок фильтров. У первой редакции нет своей даты окончания.
  const docs = DOCS.map((d) => d.id === 'ret-defect-v2' ? { ...d, access: 'senior' as const } :
    d.id === 'ret-defect-v1' ? { ...d, validUntil: undefined } : d);
  const engine = buildEngine(reverse ? docs.reverse() : docs);
  return ['2025-08-31', '2025-09-01', DEFAULT.asOf].flatMap((asOf) =>
    (['all', 'senior'] as const).map((role) => {
      const t = answerQuestion(engine, question('q01').q, { ...DEFAULT, asOf, role });
      return { asOf, role, source: t.context[0]?.id ?? null, answer: t.answer, refused: t.refused };
    }));
}

export function windowTrial() {
  const doc = DOCS.find((d) => d.id === 'ret-defect-v2')!;
  const cut = fixedChunks(doc, 10).slice(1, 3).map((c) => c.text);
  const rows = [false, true].map((quarantine) => {
    const [plain, overlap] = [0, 5].map((n) =>
      factRecall(chunkCorpus(DOCS, (d) => fixedChunks(d, 20, n)), 3, 'bm25', quarantine).foundIds);
    const gain = overlap.filter((id) => !plain.includes(id));
    const loss = plain.filter((id) => !overlap.includes(id));
    return { quarantine, plain: plain.length, overlap: overlap.length, gain, loss };
  });
  return { cut, rows };
}

export const kettle = 'Сколько дней у меня на возврат бракованного чайника?';
export function kettleTrial() {
  const target = 'ret-defect-v2#1';
  const run = (id: string, query: string, maxChunks = DEFAULT.maxChunks, tau = DEFAULT.tau) => {
    const cfg = { ...DEFAULT, maxChunks, tau };
    const t = answerQuestion(ENGINE, query, cfg);
    const rank = (hits: { id: string }[]) => hits.findIndex(({ id }) => id === target) + 1 || null;
    return { id, first: rank(firstStage(ENGINE, query, cfg)), rerank: rank(t.hits),
      document: t.context.some((c) => c.docId === 'ret-defect-v2'), evidence: !!rank(t.context),
      supported: t.supported, answer: t.answer, refused: t.refused };
  };
  return [
    run('q01', question('q01').q), run('чайник', kettle), run('c01', question('c01').q),
    run('лимит 5', kettle, 5), run('лимит 5, порог 0', kettle, 5, 0),
  ];
}

export const deliveryDrafts = [
  { text: 'Магазин доставляет заказы в Беларусь и Казахстан', source: 1, correct: true, cited: true },
  { text: 'Магазин не доставляет заказы в Беларусь и Казахстан', source: 1, correct: false, cited: false },
  { text: 'Заказы привозят и в Казахстан', source: 1, correct: true, cited: true },
  { text: 'Магазин доставляет заказы в Беларусь и Казахстан', source: 2, correct: true, cited: false },
];

export function deliveryTrial() {
  const q = question('q22');
  const { context } = answerQuestion(ENGINE, q.q);
  const rows = deliveryDrafts.map(({ text, source, correct, cited }) => {
    const { live, support } = assessDraft(JSON.stringify({ claims: [{ text, source }] }), context);
    return {
      text, source, correct, cited, share: support!.claims[0].share,
      lexical: support!.lexical, status: live.status, key: isCorrect(q, text, false),
    };
  });
  function errors(accept: (r: typeof rows[number]) => boolean) {
    return {
      falseAccept: rows.filter((r) => accept(r) && !(r.correct && r.cited)).length,
      falseBlock: rows.filter((r) => !accept(r) && r.correct && r.cited).length,
    };
  }
  return { rows, lexical: errors((r) => r.lexical), strict: errors((r) => r.status === 'accepted') };
}
