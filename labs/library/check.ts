/** Сравниваем ответы, а не часы. Прогон может лежать рядом с архивом. */
import { readFileSync } from 'node:fs';
import { deepStrictEqual } from 'node:assert';
import { archive, type Result } from './project.ts';
export function verify(actual: Result, expected: Result) {
  function stable({ ms, rows, ...other }: Result) {
    return { ...other, rows: rows.map(({ elapsed, ...rest }) => rest) };
  }
  deepStrictEqual(stable(actual), stable(expected));
  return actual.rows.length;
}
if (import.meta.main) {
  const [first, second] = process.argv.slice(2);
  if (!first || !second) throw Error('Передайте пути к первому и повторному прогонам. Пример команды node labs/library/check.ts labs/library/result.json labs/library/repeat.json');
  const read = (file: string) => JSON.parse(readFileSync(file, 'utf8'));
  console.log(
    'Совпали вопросы, ранги, метки и параметры',
    verify(read(first), archive()),
    verify(read(second), archive('repeat')),
  );
}
