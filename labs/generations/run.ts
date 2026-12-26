import { readFileSync } from 'node:fs';
import { deepStrictEqual, strictEqual } from 'node:assert';
import { checked, get, ids, modern, list, changes, type Row } from './archive.ts';
import { audit } from '../graduation/audit.ts';
import { matches } from '../graduation/oracle.ts';
import { planningExperiment } from '../depth/planner.ts';
import { cases } from '../depth/prompts.ts';
import { record } from './record.ts';
export function results(id: string) {
  const entry = get(id);
  const storage = audit(checked(entry, 'fridge'));
  const actions = planningExperiment(checked(entry, 'plan'));
  return { storage, actions };
}
// Без пути пересчитываем местные данные. С путём требуем совпадения с полным журналом II.
export function common(file?: string) {
  const local = ids.filter(id => get(id).tag !== null);
  const sessions = file ? JSON.parse(readFileSync(file, 'utf8')) : null;
  if (file) {
    if (!Array.isArray(sessions)) throw Error('Нужен archive.json из тома II');
    deepStrictEqual(sessions.map(s => s.name).sort(), [...local].sort(), 'Другой набор сборок');
  }
  const lost: string[] = [];
  let records = 0, dialogs = 0, original = 0, strict = 0;
  for (const id of local) {
    const model = get(id);
    const batch = checked(model, 'plan');
    if (sessions) {
      const session = sessions.find((s: { name: string }) => s.name === id);
      for (const field of ['digest', 'templateHash'] as const) strictEqual(session[field], model[field], id + ': ' + field);
      strictEqual(session.promptsHash, batch.promptsHash, id + ': запросы');
      strictEqual(session.rows.length, batch.rows.length, id + ': число записей');
      for (const [i, row] of batch.rows.entries()) {
        for (const key of ['id', 'text', 'finish', 'input', 'output', 'ms'] as const)
          strictEqual(session.rows[i][key], row[key], [id, row.id, key].join(' '));
      }
    }
    records += batch.rows.length;
    for (const row of planningExperiment(batch).model.rows) {
      dialogs++;
      if (row.acceptance.original) original++;
      if (row.acceptance.strict) strict++;
      if (row.acceptance.original && !row.acceptance.strict) lost.push(id + '/' + row.id);
    }
  }
  return { comparedWithII: !!file, builds: local.length, records, dialogs, original, strict, lost };
}
// Отдельная диагностика. Снимаем только точную внешнюю пару строк Markdown.
// Формат основного опыта и критерии защиты остаются прежними.
export function unwrap(text: string) {
  const m = /^\s*`{3}(?:json)?[ \t]*\r?\n([\s\S]*?)\r?\n`{3}\s*$/i.exec(text);
  return m && !m[1].includes('```') ? m[1].trim() : text;
}
export function wrapping(id: string) {
  const batch = checked(get(id), 'fridge');
  const before = audit(batch);
  const rows = batch.rows.map((r) => ({ ...r, text: unwrap(r.text) }));
  const after = audit({ ...batch, rows });
  const changed = rows.filter((r, i) => r.text !== batch.rows[i].text).map((r) => r.id);
  const cards = (v: typeof after) => v.runs.map((r) => ({ id: r.id, ok: matches(r.id, r.strict) }));
  return {
    changed, before: before.modes[0], after: after.modes[0],
    ...changes(cards(before), cards(after)),
  };
}
function formatOK(raw: string) {
  try {
    const x = JSON.parse(raw);
    return x && typeof x === 'object' && !Array.isArray(x) &&
      Object.keys(x).sort().join('|') === 'days|extend|last|source|start' &&
      Number.isInteger(x.days) && typeof x.extend === 'boolean' && Number.isInteger(x.source) &&
      (x.start === null || x.start === 'notice') && (x.last === null || typeof x.last === 'string');
  } catch { return false; }
}

export function outcome(rows: Pick<Row, 'id' | 'text' | 'finish'>[], matches: string[], format: (text: string) => boolean) {
  const ids = new Set(matches);
  const correct = rows.filter(r => ids.has(r.id));
  const recorded = rows.every((r) => r.finish !== undefined);
  const completed = rows.filter(r => r.finish === 'stop').length;
  return {
    calls: rows.length,
    text: rows.filter(r => r.text.trim()).length,
    length: recorded ? rows.filter(r => r.finish === 'length').length : 'нет метки',
    completed: recorded ? completed : 'нет метки',
    format: rows.filter(r => format(r.text)).length,
    all: correct.length + '/' + rows.length,
    finished: completed ? correct.filter(r => r.finish === 'stop').length + '/' + completed : 'нет данных',
  };
}

export function limits(id: string) {
  const { storage, actions } = results(id);
  const entry = get(id);
  const cards = outcome(checked(entry, 'fridge').rows, storage.runs.filter(r => matches(r.id, r.strict)).map(r => r.id), formatOK);
  const states = outcome(checked(entry, 'plan').rows, actions.matchedIds,
    text => ['zone', 'tariff', 'hours', 'alias', 'ask', 'handoff', 'finish'].includes(text.trim()));
  return { id, cards, states };
}

export function overview(id: string) {
  const { storage, actions } = results(id);
  const [strict, calc, template] = storage.modes;
  return {
    id,
    matched: strict.matched,
    full: strict.eligible,
    partial: strict.partial,
    blocked: strict.blocked,
    dateFull: calc.eligible,
    dateMatched: calc.matched,
    templateFull: template.eligible,
    templateMatched: template.matched,
    steps: actions.same,
    dialogs: actions.model.correct,
    rule: actions.rule.correct,
  };
}
export function pair(a: string, b: string) {
  const x = results(a),
    y = results(b);
  const cards = (v: typeof x, mode: 'strict' | 'calculated') =>
    v.storage.runs.map((r) => ({ id: r.id, ok: matches(r.id, r[mode]) }));
  return {
    before: overview(a),
    after: overview(b),
    strict: changes(cards(x, 'strict'), cards(y, 'strict')),
    calculated: changes(cards(x, 'calculated'), cards(y, 'calculated')),
    plan: changes(x.actions.model.rows, y.actions.model.rows),
  };
}
export function detail(id: string, name: string) {
  const { storage, actions } = results(id);
  const card = storage.runs.find((r) => r.id === name);
  if (card) return { ...card, finish: get(id).fridge!.rows.find(row => row.id === name)?.finish ?? 'нет метки' };
  const path = actions.model.rows.find((r) => r.id === name);
  if (!path) throw Error('Укажите карточку (например, rules) или диалог a–h');
  const prompt = cases.find((c) => c.id === name)!;
  return { question: prompt.question, expectedSources: prompt.sources, ...path };
}
if (import.meta.main) {
  const [cmd, a, b, ...extra] = process.argv.slice(2);
  if (extra.length) throw Error('Лишние аргументы');
  if (!cmd || cmd === 'all' || cmd === 'limits') {
    const selected = cmd === 'limits' && a ? [a] : cmd ? ids : modern;
    if (cmd !== 'limits') {
      console.log('Эталон проверки · Карточки и разговоры. Блокировки включают пустую строку при length.');
      console.table(selected.map(overview));
    }
    console.log('Карточки с учётом частичных и шаги поиска · all среди вызовов, finished среди завершений stop.');
    console.table(selected.flatMap(id => {
      const { cards, states } = limits(id);
      return [{ id, suite: 'карточки', ...cards }, { id, suite: 'шаги', ...states }];
    }));
  }
  else if (cmd === 'common') {
    if (b) throw Error('Укажите только путь к журналу из второго тома');
    console.log(common(a));
  }
  else if (cmd === 'list') list();
  else if (cmd === 'wrapping') console.log(wrapping(a));
  else if (cmd === 'pair') console.log(JSON.stringify(pair(a, b), null, 2));
  else if (cmd === 'case') console.log(JSON.stringify(detail(a, b), null, 2));
  else if (cmd === 'record') {
    if (b === 'fridge') console.table(audit(await record(a, b)).modes);
    else if (b === 'plan') {
      const p = planningExperiment(await record(a, b));
      console.table(p.model.rows.map(({ id, expected, ok, actions }) => ({ id, expected, ok, actions })));
    } else throw Error('Нужен набор fridge или plan');
  } else throw Error('Команды list, all, limits, pair, case, common, wrapping, record. См. labs/generations/README.md');
}
