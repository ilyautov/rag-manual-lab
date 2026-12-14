import { promptsHash } from '../../scripts/replay.ts';
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { answerKey, matches } from './oracle.ts';
import { cases, paired } from './cases.ts';
import { decide, inputFor } from './workflow.ts';

export type RecordSet = { model: string; date: string; promptsHash: string; rows: { id: string; text: string; input: number; output: number }[] };
export function loadResults(file: string | URL = new URL('results.json', import.meta.url)): RecordSet {
  return JSON.parse(readFileSync(file, 'utf8'));
}

export function drafts(record: RecordSet) {
  const prompts = JSON.parse(readFileSync(new URL('prompts.json', import.meta.url), 'utf8'));
  if (!isDeepStrictEqual(paired.map(({ before }) => inputFor(before)), prompts))
    throw Error('Входы не совпадают с протоколом. Не переносите оценки на изменённые обращения.');
  if (record.promptsHash !== promptsHash(prompts)) throw Error('В журнале другие запросы');
  const byId = new Map(record.rows.map((r) => [r.id, r]));
  if (record.rows.length !== paired.length || byId.size !== paired.length)
    throw Error('Неполный протокол или повтор обращения');
  return paired.map(({ before }) => {
    const row = byId.get(before.id);
    if (!row || typeof row.text !== 'string') throw Error('Нет текста ответа для ' + before.id);
    return row;
  });
}

export function audit(record = loadResults()) {
  const rows = drafts(record);
  const runs = paired.map(({ before, now }, i) => {
    const row = rows[i];
    const strict = decide(before, now, row.text);
    const calculated = decide(before, now, row.text, true);
    const template = decide(before, now);
    return { id: before.id, raw: row.text, strict, calculated, template };
  });
  const controls = cases.map(({ before, now }) => {
    const expected = answerKey(before.id).status;
    const result = decide(before, now);
    return { id: before.id, expected, result, passed: matches(before.id, result) && result.status === expected && result.canSend === (expected === 'eligible') };
  });
  const modes = (['strict', 'calculated', 'template'] as const).map((mode) => ({
    mode,
    matched: runs.filter((r) => matches(r.id, r[mode])).length,
    partial: runs.filter((r) => r[mode].status === 'partial').length,
    eligible: runs.filter((r) => r[mode].canSend).length,
    blocked: runs.filter((r) => r[mode].status === 'blocked').length,
  }));
  return { model: record.model, date: record.date, runs, controls, modes };
}
