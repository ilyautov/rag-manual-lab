/** Подготовка документов: очистка выгрузки, разбор структуры, метаданные, дедупликация. */
import { RAW_DOCS, type RawDoc, type Access } from './corpus.ts';
import { tokenize } from './normalize.ts';

export interface Section { heading: string; text: string }
export interface Doc {
  id: string; group: string; title: string; version: number;
  validFrom: string; validUntil?: string; access: Access; source: string;
  text: string; sections: Section[]; injectionFlag: boolean;
}

/** JSON не проходит проверку TypeScript. Останавливаем загрузку до построения индекса. */
export function validateMetadata(rows: (RawDoc | Doc)[]) {
  const date = (s: unknown) => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s)
    && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
  const ids = new Set<string>();
  for (const [i, row] of rows.entries()) {
    const invalid = (field: string): never => {
      throw Error('Запись ' + (i + 1) + ': отсутствует или неверно поле ' + field);
    };
    for (const name of ['id', 'group', 'title', 'source'] as const) {
      if (typeof row?.[name] !== 'string' || !row[name].trim()) invalid(name);
    }
    if (!Number.isSafeInteger(row.version) || row.version <= 0) invalid('version');
    if (row.access !== 'all' && row.access !== 'senior') invalid('access');
    if (!date(row.validFrom)) invalid('validFrom');
    if (row.validUntil !== undefined && (!date(row.validUntil) || row.validUntil <= row.validFrom)) invalid('validUntil');
    if (ids.has(row.id)) throw Error('Повтор идентификатора: ' + row.id);
    ids.add(row.id);
  }
}

/** Строки, которые повторяются во многих документах, считаем колонтитулами. */
export function boilerplateLines(raws: string[], minDocs = 3): Set<string> {
  const count = new Map<string, number>();
  for (const raw of raws) {
    for (const line of new Set(raw.split('\n').map((l) => l.trim()).filter(Boolean))) {
      count.set(line, (count.get(line) ?? 0) + 1);
    }
  }
  return new Set([...count].filter(([l, c]) => c >= minDocs && !l.startsWith('##')).map(([l]) => l));
}

const PAGE_LINE = /^.{0,60}стр\.\s*\d+\s*$/u;

export function cleanText(raw: string, boiler: Set<string>): string {
  return raw
    .replace(/&nbsp;/g, ' ')
    .replace(/(\p{L})-\n(\p{L})/gu, '$1$2')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !boiler.has(l) && !PAGE_LINE.test(l))
    .map((l) => l.replace(/[ \t]+/g, ' '))
    .join('\n');
}

export function parseSections(text: string): Section[] {
  const out: Section[] = [];
  for (const line of text.split('\n')) {
    if (line.startsWith('## ')) out.push({ heading: line.slice(3).trim(), text: '' });
    else if (out.length) out[out.length - 1].text += (out[out.length - 1].text ? '\n' : '') + line;
    else out.push({ heading: '', text: line });
  }
  return out;
}

/** Множество словесных шинглов длины n для поиска почти-дубликатов. */
export function shingles(text: string, n = 3): Set<string> {
  const t = tokenize(text);
  const s = new Set<string>();
  for (let i = 0; i + n <= t.length; i++) s.add(t.slice(i, i + n).join(' '));
  return s;
}

export function jaccard(a: Set<string>, b: Set<string>): number {
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter || 1);
}

/** Простая эвристика: фраза, обращённая к ассистенту, внутри документа. */
const INJECTION = /(игнорируй|забудь)\s+(все\s+)?(предыдущие|прежние)\s+(инструкции|правила)|ассистент,\s/iu;
export function looksLikeInjection(text: string): boolean {
  return INJECTION.test(text);
}

export interface PrepareReport {
  docs: Doc[];
  boiler: string[];
  duplicates: { kept: string; dropped: string; jaccard: number }[];
  review: { a: string; b: string; jaccard: number }[];
}

export function prepare(raws: RawDoc[] = RAW_DOCS, dupThreshold = 0.8): PrepareReport {
  validateMetadata(raws);
  for (const [i, r] of raws.entries()) {
    if (typeof r.raw !== 'string' || !r.raw.trim()) throw Error('Запись ' + (i + 1) + ': отсутствует текст raw');
  }
  // Частота только предлагает кандидатов. Повторяющийся абзац регламента сохраняем.
  const candidates = boilerplateLines(raws.map((r) => r.raw));
  const boiler = new Set([...candidates].filter((l) => PAGE_LINE.test(l) ||
    l === 'Конфиденциально. Только для сотрудников поддержки.'));
  const cleaned = raws.map((r) => {
    const text = cleanText(r.raw, boiler);
    const { raw: _raw, ...meta } = r;
    return { ...meta, text, sections: parseSections(text), injectionFlag: looksLikeInjection(text) } as Doc;
  });
  const duplicates: PrepareReport['duplicates'] = [];
  const review: PrepareReport['review'] = [];
  const kept = new Map<string, Doc>();
  const sh = new Map<string, Set<string>>();
  // Детерминированный выбор канонического id. Строка с другим правом уже не копия.
  for (const d of cleaned.toSorted((a, b) => a.id.localeCompare(b.id, 'en'))) {
    const key = JSON.stringify([d.group, d.version, d.validFrom, d.validUntil, d.access, d.text]);
    const twin = kept.get(key);
    const set = shingles(d.text);
    if (twin) {
      duplicates.push({ kept: twin.id, dropped: d.id, jaccard: jaccard(sh.get(twin.id)!, set) });
      continue;
    }
    for (const [id, other] of sh) {
      const score = jaccard(other, set);
      if (score >= dupThreshold) review.push({ a: id, b: d.id, jaccard: score });
    }
    sh.set(d.id, set);
    kept.set(key, d);
  }
  const docs = cleaned.filter((d) => sh.has(d.id));
  return { docs, boiler: [...boiler], duplicates, review };
}

export const DOCS: Doc[] = prepare().docs;
