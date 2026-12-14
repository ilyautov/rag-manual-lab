/** Глава 39. Расширьте своё решение из главы 38.
 * Если calculate=true, последнюю дату берёт приложение. Остальные поля и права проверяются всегда. */
import type { Request, Decision } from '../graduation/inspect.ts';
import { solve } from '../graduation/student.ts';
export function verify(before: Request, now: Request, raw: string, calculate: boolean): Decision {
  return solve(before, now, raw);
}
