import { isDeepStrictEqual } from 'node:util';
import { inspect, local, stop, type Fields, type Decision, type Request, type Sources } from './inspect.ts';
export * from './inspect.ts';

function differences(raw: string, fields: Fields, calculate: boolean) {
  let draft;
  try { draft = JSON.parse(raw); } catch { return ['json']; }
  if (!draft || typeof draft !== 'object' || Array.isArray(draft)) return ['json'];
  const keys = Object.keys(fields) as (keyof Fields)[];
  if (!isDeepStrictEqual(Object.keys(draft).sort(), [...keys].sort())) return ['schema'];
  // В этом варианте last из черновика всегда отбрасываем. В текст идёт только расчёт приложения.
  return keys.filter((k) => !(calculate && k === 'last') && fields[k] !== draft[k]);
}

/** Вход before находится внутри приложения, клиент его не получает. При смене
 * основания сбрасываем старую подсказку. Только повторный вызов выдаст новую. */
export function decide(before: Request, now = before, raw?: string, calculate = false, sources: Sources = local): Decision {
  const first = inspect(before, sources);
  if (!first.expected) return first;
  const current = inspect(now, sources);
  if (!current.expected) return current;
  if (before.id !== now.id || !isDeepStrictEqual(first.evidence, current.evidence))
    return stop('refresh', 'Закройте прежнюю подсказку и перечитайте карточку');
  if (raw !== undefined) {
    const mismatches = differences(raw, current.expected, calculate);
    if (mismatches.length) return {
      ...stop('blocked', 'Черновик требует проверки'), evidence: current.evidence,
      expected: current.expected, mismatches,
    };
  }
  // Даже после проверки никогда не отправляем текст из модели. Предложения
  // собираются только из заново проверенных полей, без сторонних обещаний.
  return { ...current, canSend: current.status === 'eligible' };
}
