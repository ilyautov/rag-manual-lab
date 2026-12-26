/** Узкий разбор вопросов «Полки». Правила относятся к учебным текстам. */
import { flat } from './normalize.ts';
import type { Doc } from './prepare.ts';

export type Intent = 'ret-defect' | 'ret-normal' | 'escalation' | 'refund-defect' | 'clarify';
export const groupOf = (intent: Intent) => intent === 'refund-defect' ? 'ret-defect' : intent;

export function intentOf(query: string): Intent | null {
  const q = flat(query);
  if (/ответ|отвеч/.test(q) && /почт|письм/.test(q) && /скольк|врем|срок/.test(q)) return 'escalation';
  // Сроки акции разбираются отдельно в опыте с фильтром по дате.
  if (/акци/.test(q) || !/товар/.test(q) || !/вернут|возврат/.test(q) || !/скольк|срок|дней/.test(q)) return null;
  if (/(^| )не |без (?:признаков )?брак|без дефект/.test(q)) return 'clarify';
  const defective = /ненадлежащ|бракован|неисправн|с браком/.test(q);
  const normal = /(^|[^\p{L}])(надлежащ|исправн)/u.test(q);
  if (!normal && !defective) return null;
  if (normal === defective || /уцен|гаранти/.test(q)) return 'clarify';
  if (/деньг|денег|денежн\p{L}*\s+средств|оплат|плат[её]ж|сумм[уы]?\s+за/u.test(q)) return defective ? 'refund-defect' : 'clarify';
  return defective ? 'ret-defect' : 'ret-normal';
}

/** Срок читается из источника. Полностью проверяем форму утверждения, включая оговорки. */
export function applies(intent: Intent, doc: Doc, sentence: string): boolean {
  if (groupOf(intent) !== doc.group) return false;
  const s = flat(sentence).trim().replace(/\.$/, '');
  switch (intent) {
    case 'refund-defect':
      return /^деньги за товар ненадлежащего качества возвращаются в течение \d+ дней после решения о возврате$/.test(s);
    case 'ret-normal':
      return /^товар надлежащего качества можно вернуть в течение \d+ дней с момента получения, если сохранены товарный вид, пломбы и упаковка$/.test(s);
    case 'ret-defect': {
      const match = /^покупатель может вернуть товар ненадлежащего качества в течение \d+ дней с момента получения( без проверки качества)?$/.exec(s);
      return !!match && !!match[1] === (doc.version > 1);
    }
    case 'escalation':
      return /^на письмо покупателя отвечают в течение \d+ часов$/.test(s);
    case 'clarify':
      return false;
  }
}
