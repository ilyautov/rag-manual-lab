import { parseArgs } from 'node:util';
import { firstDifference } from '../graduation/difference.ts';
import { changes, packet, scenario, type Change, type Display, type Project } from './packet.ts';
import { reference } from './reference.ts';

export function trace(project: Project, seed: number, change: Change) {
  const frames = scenario(seed, change);
  let previous: Display | null = null;
  let expected: Display | null = null;
  return frames.map((packet, i) => {
    const key = reference(packet, expected);
    expected = key.screen;
    const step = i + 1;
    try {
      const result = structuredClone(project(structuredClone(packet), structuredClone(previous)));
      previous = result.screen;
      const diff = firstDifference(key, result);
      return { step, result, firstDifference: diff, passed: !diff };
    } catch (error) {
      previous = null;
      return { step, result: null, firstDifference: String(error), passed: false };
    }
  });
}

export const seeds = [42, 73, 14, 22];
export function grade(project: Project, variants = seeds) {
  return variants.flatMap(seed => changes.map(change => {
    const steps = trace(project, seed, change);
    const failure = steps.find(row => !row.passed);
    return { seed, change, passed: !failure, step: failure?.step, firstDifference: failure?.firstDifference };
  }));
}

if (import.meta.main) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { reference: { type: 'boolean' }, student: { type: 'boolean' }, change: { type: 'string' } },
  });
  const [action, rawSeed] = positionals;
  if ((values.reference && values.student) || positionals.length > 2 || (action !== 'run' && values.change))
    throw Error('Укажите один режим и один номер. --change используется с run');
  const seed = Number(rawSeed);
  if (action === 'show') console.log(JSON.stringify(packet(seed), null, 2));
  else if (action === 'run' || action === 'check') {
    const project = values.reference ? reference : (await import('./student.ts')).project;
    const mode = values.reference ? 'Эталон · reference' : 'Студент · project';
    if (action === 'run') {
      const change = (values.change ?? ['card', 'source', 'event'][seed % 3]) as Change;
      const steps = trace(project, seed, change);
      console.log(JSON.stringify({ mode, seed, change, steps }, null, 2));
    } else {
      const tasks = grade(project, rawSeed === undefined ? seeds : [seed]);
      const failures = tasks.filter(r => !r.passed);
      console.log(mode);
      if (failures.length) console.table(failures);
      console.log('Пройдено', tasks.length - failures.length, 'из', tasks.length);
      if (failures.length) process.exitCode = 1;
    }
  } else throw Error('Команды: show 42, run 42, check. См. labs/defence/README.md');
}
