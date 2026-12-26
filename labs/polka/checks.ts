import { buildEngine } from '../../src/pipeline.ts';
import { checkSupport, sentences } from '../../src/answer.ts';
import { terms } from '../../src/normalize.ts';
import type { Chunk } from '../../src/chunk.ts';

const rule = buildEngine().byId.get('ret-normal#1')!;
const full = rule.body.slice(0, -1);
const parts = [
  'Товар надлежащего качества',
  'можно вернуть',
  'в течение 14 дней',
  'с момента получения',
  'если сохранены',
  'товарный вид',
  'пломбы',
  'упаковка',
];

// Узкое правило для дословной цитаты об обычном возврате. Перефразировки отдаём на ручную проверку.
export function audit(text: string, context: Chunk[] = [rule]) {
  const claims = sentences(text).map((sentence) => {
    const claim = sentence.replace(/\s*\[\d+\]/g, '').replace(/\.$/, '');
    const missing = parts.filter((part) => !claim.includes(part));
    const sources = [...sentence.matchAll(/\[(\d+)\]/g)].map((m) => {
      const item = m[1].startsWith('0') ? undefined : context[Number(m[1]) - 1];
      return {
        ref: m[0],
        id: item?.id,
        quote: item?.body,
        ok: item?.id === rule.id && item.body === claim + '.',
      };
    });
    const ok = !missing.length && claim === full && sources.length > 0 && sources.every((s) => s.ok);
    return { claim, missing, sources, ok };
  });
  return { ok: !!claims.length && claims.every((c) => c.ok), claims };
}
export const variants = [
  full + ' [1].',
  full.split(', если')[0] + ' [1].',
  full.replace('можно', 'нельзя') + ' [1].',
  full + ' [1] [2].',
  full.replace('14', '30') + ' [1].',
].map((text) => {
  const base = checkSupport(text, [rule]);
  return { text, share: base.claims[0].share, base: base.ok, strict: audit(text) };
});

const original = {
  question: 'Доставка Москва Казань',
  role: 'all',
  date: '2026-11-20',
  index: 'v1',
  scope: 'shop:A',
  readable: true,
};
export function reuse(r: typeof original) {
  const key = (x: typeof original) =>
    JSON.stringify([x.role, x.date, x.index, x.scope, x.question.trim().toLowerCase().replace(/\s+/g, ' ')]);
  return r.readable && key(original) === key(r);
}
export function cacheTrial() {
  const pairs: [string, Partial<typeof original>, boolean][] = [
    ['регистр', { question: 'доставка МОСКВА КАЗАНЬ' }, true],
    ['обратно', { question: 'Доставка Казань Москва' }, false],
    ['дата', { date: '2026-12-03' }, false],
    ['индекс', { index: 'v2' }, false],
    ['роль', { role: 'senior' }, false],
    ['другая область', { scope: 'shop:B' }, false],
    ['доступ отозван', { readable: false }, false],
    ['та же просьба', { question: 'Подскажите, доставка Москва Казань' }, true],
  ];
  const old = (r: typeof original) => JSON.stringify([
    r.role, r.date, r.index, [...new Set(terms(r.question))].sort(),
  ]); // Намеренно воспроизводим старый ключ с потерей порядка слов.
  const rows = pairs.map(([name, changes, expected]) => {
    const r = { ...original, ...changes };
    return { name, expected, base: old(original) === old(r), checked: reuse(r) };
  });
  const score = (key: 'base' | 'checked') => ({
    hits: rows.filter((r) => r[key]).length,
    falseHits: rows.filter((r) => r[key] && !r.expected).length,
    missed: rows.filter((r) => !r[key] && r.expected).length,
  });
  return { rows, base: score('base'), checked: score('checked') };
}
if (import.meta.main) {
  console.dir(variants, { depth: null });
  const { rows, ...results } = cacheTrial();
  console.table(rows);
  console.table(results);
}
