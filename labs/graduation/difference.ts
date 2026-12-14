import { isDeepStrictEqual } from 'node:util';

// Выводим только имя первого поля. Сам ключ доступен отдельным запуском.
export function firstDifference(expected: unknown, actual: unknown, path = ''): string | null {
  if (isDeepStrictEqual(expected, actual)) return null;
  if (expected && actual && typeof expected === 'object' && typeof actual === 'object'
      && Array.isArray(expected) === Array.isArray(actual)) {
    for (const key of new Set([...Object.keys(expected), ...Object.keys(actual)])) {
      const child = path ? path + '.' + key : key;
      if (!Object.hasOwn(actual, key) || !Object.hasOwn(expected, key)) return child;
      const diff = firstDifference(Reflect.get(expected, key), Reflect.get(actual, key), child);
      if (diff) return diff;
    }
  }
  return path || 'result';
}
