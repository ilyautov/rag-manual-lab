/** Однопроцессная модель. Метаданные остаются после удаления содержимого. */
import type { Role } from './conflict.ts';

type Revision = { source: string; generation: number; access: Role | 'deleted' };
type Stamp = Pick<Revision, 'source' | 'generation'>;
type Item = { id: string; sources: Stamp[] };

export function createStore() {
  const ledger = new Map<string, Revision>();
  const items = new Map<string, Stamp[]>();

  function apply(event: Revision) {
    if (!Number.isSafeInteger(event.generation) || event.generation < 1) throw new RangeError('Поколение');
    if (items.has(event.source)) throw new Error('Совпали имена объекта и источника');
    const old = ledger.get(event.source);
    if (old && event.generation === old.generation && event.access !== old.access) {
      throw new Error('Разные события одного поколения');
    }
    if (old && event.generation <= old.generation) return false;
    ledger.set(event.source, { ...event });
    return true;
  }

  function stamp(source: string): Stamp {
    const current = ledger.get(source);
    if (!current || current.access === 'deleted') throw new Error('Нет источника');
    return { source, generation: current.generation };
  }

  function current(s: Stamp) {
    const rev = ledger.get(s.source);
    return rev && rev.access !== 'deleted' && rev.generation === s.generation;
  }

  // Задание получает отпечаток входов в момент подготовки, до долгого расчёта.
  function prepare(id: string, parents: string[]): Item {
    const inputs = parents.flatMap(name => items.get(name) ?? [stamp(name)]);
    return { id, sources: structuredClone(inputs) };
  }

  function publish({ id, sources }: Item) {
    if (ledger.has(id)) throw new Error('Совпали имена объекта и источника');
    if (!sources.length || !sources.every(current)) return false;
    items.set(id, structuredClone(sources));
    return true;
  }

  function read(id: string, role: Role) {
    const sources = items.get(id);
    return !!sources && sources.every(s => current(s) &&
      (role === 'lead' || (role === 'operator' && ledger.get(s.source)?.access === 'operator')));
  }

  function sweep() {
    const removed = [];
    for (const [id, sources] of items) {
      if (sources.every(current)) continue;
      items.delete(id);
      removed.push(id);
    }
    return removed;
  }

  return { apply, prepare, publish, read, sweep, list: () => [...items.keys()] };
}

export function lifecycleExperiment() {
  const s = createStore();
  const initial = { source: 'M1', generation: 1, access: 'operator' } as const;
  s.apply(initial);
  s.apply({ source: 'B1', generation: 1, access: 'operator' });
  const put = (id: string, ...parents: string[]) => {
    if (!s.publish(s.prepare(id, parents))) throw new Error('Не удалось записать');
  };
  put('chunk', 'M1');
  put('vector', 'chunk');
  put('edge', 'chunk');
  put('tariff', 'B1');
  put('report', 'edge', 'tariff');
  put('cache', 'report');
  const delayed = s.prepare('cache', ['report']);
  const before = s.read('cache', 'operator');
  s.apply({ ...initial, generation: 2, access: 'lead' });
  const retained = s.list();
  const during = s.read('cache', 'operator');
  const removed = s.sweep();
  put('edge', 'M1');
  put('report', 'edge', 'tariff');
  put('cache', 'report');
  const rebuilt = { operator: s.read('cache', 'operator'), lead: s.read('cache', 'lead') };
  const late = s.publish(delayed);
  const replay = s.apply(initial);
  const deletion = { ...initial, generation: 3, access: 'deleted' } as const;
  s.apply(deletion);
  const deleted = s.read('cache', 'lead');
  const purged = s.sweep();
  const duplicate = s.apply(deletion);
  const repeated = s.sweep();
  return { before, retained, during, removed, rebuilt, late, replay, deleted,
    purged, duplicate, repeated, remaining: s.list() };
}

if (import.meta.main) console.log(JSON.stringify(lifecycleExperiment(), null, 2));
