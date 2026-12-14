/** Задание главы 38. Можно пользоваться inspect и типами из inspect.ts.
 * Ваша часть: собрать сравнение двух состояний и проверить поля черновика.
 * Начальная версия намеренно всё отдаёт человеку. */
import type { Decision, Request } from './inspect.ts';

export function solve(before: Request, now: Request, raw?: string): Decision {
  return { status: 'handoff', reason: 'Решение пока не проверено', canSend: false, text: '', claims: [] };
}
