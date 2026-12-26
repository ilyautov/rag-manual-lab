/** Условная смена «Полки». Цены, время и состав очереди задаёт читатель. */
export function queue(period: number, workers = 2, limit = 20, service = 80, n = 100) {
  if (
    ![period, workers, service, n].every((x) => Number.isSafeInteger(x) && x > 0) ||
    !Number.isSafeInteger(limit) ||
    limit < 0
  )
    throw Error('Проверьте параметры');
  const free = Array<number>(workers).fill(0);
  const rows = [];
  for (let i = 0; i < n; i++) {
    const start = period * i;
    const slot = free.indexOf(Math.min(...free));
    const wait = Math.max(0, free[slot] - start);
    const accepted = wait <= limit;
    if (accepted) free[slot] = start + wait + service;
    rows.push({ start, slot, wait, accepted, done: accepted ? start + wait + service : null });
  }
  const served = rows.filter((x) => x.accepted);
  return {
    served: served.length,
    dropped: n - served.length,
    worst: Math.max(...served.map((x) => x.wait)) + service,
    rows,
  };
}
type Mix = { direct: number; free: number; a: number; b: number };
export function mix({ direct, free, a, b }: Mix) {
  if (![a, b, direct, free].every((x) => Number.isSafeInteger(x) && x >= 0) || a > direct || b > free)
    throw Error('Проверьте объёмы смены');
  if (!direct || !free) throw Error('Для выравнивания нужны оба канала');
  return {
    rate: (a + b) / (direct + free),
    balanced: (a / direct + b / free) / 2,
    direct: a / direct,
    free: b / free,
  };
}
export function costs(
  n = 12000,
  accepted = 0.6,
  audit = 0.1,
  error = 0.02,
  minute = 12,
  damage = 300,
  fixed = 50000,
  variable = 1.4,
  handoffMinutes = 5,
  auditPrice = 2 * minute,
) {
  if (
    !Number.isSafeInteger(n) ||
    n < 0 ||
    ![accepted, audit, error].every((x) => x >= 0 && x <= 1) ||
    ![minute, damage, fixed, variable, handoffMinutes, auditPrice].every((x) => Number.isFinite(x) && x >= 0)
  )
    throw Error('Проверьте ставки и доли');
  const before = n * 5 * minute;
  const service = fixed + n * variable;
  // Время ручной обработки до внедрения остаётся равным пяти минутам.
  const reviewPerCase = (1 - accepted) * handoffMinutes * minute + accepted * audit * auditPrice;
  const review = n * reviewPerCase;
  const risk = n * accepted * error * damage;
  const after = service + review + risk;
  const unit = 5 * minute - variable - reviewPerCase - accepted * error * damage;
  const ratio = fixed / unit;
  const tolerance = Number.EPSILON * 16 * Math.max(1, Math.abs(ratio));
  const closed = n * accepted * (1 - error);
  return {
    before,
    service,
    review,
    risk,
    after,
    saving: before - after,
    unit,
    minimum: unit > 0 && ratio < Number.MAX_SAFE_INTEGER ? Math.floor(ratio + tolerance) + 1 : null,
    perClosed: closed ? after / closed : null,
  };
}
export function shift() {
  const base = mix({ direct: 500, free: 500, a: 480, b: 400 });
  const next = mix({ direct: 900, free: 100, a: 846, b: 70 });
  const row = (p: number) => {
    const { rows, ...r } = queue(p);
    return r;
  };
  return {
    base,
    next,
    slow: row(50),
    peak: row(30),
    tight: costs(),
    stress: costs(12000, 0.6, 0.1, 0.14),
    small: costs(1000),
  };
}
if (import.meta.main) console.dir(shift(), { depth: null });
