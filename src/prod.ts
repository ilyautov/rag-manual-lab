/** Продакшен в миниатюре: инкрементальная индексация, кеш, журнал запросов, внедрённые инструкции. */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { validateMetadata, type Doc } from './prepare.ts';
import { structuralChunks, type Chunk } from './chunk.ts';
import { mulberry32 } from './bootstrap.ts';

export function contentHash(text: string): string {
  return createHash('sha256').update(text).digest('hex');
}

export interface Processing { chunking: string; prefix: string; encoder: string }
// У игрушечного кодировщика нет отдельного файла весов. Сборку определяют эти два исходника.
export const STRUCTURAL: Processing = {
  chunking: 'sections-v1', prefix: '',
  encoder: contentHash(['embed.ts', 'normalize.ts'].map(name =>
    readFileSync(new URL(name, import.meta.url), 'utf8')).join('\0')),
};

function processedHash(d: Doc, chunks: Chunk[], profile: Processing) {
  // Учитываем и формат обработки, и фактический выход переданной функции нарезки.
  return contentHash(JSON.stringify([docHash(d), profile.chunking, profile.prefix, profile.encoder,
    chunks.map(c => [c.id, c.text, c.body])]));
}

export interface ReindexPlan { added: string[]; changed: string[]; removed: string[]; unchanged: number; chunksToEmbed: number; chunksTotal: number }

/** Пересчёт при смене содержимого, метаданных, способа обработки или самих фрагментов. */
export function planReindex(old: Map<string, string>, docs: Doc[], chunker: (d: Doc) => Chunk[],
  profile: Processing = STRUCTURAL): ReindexPlan {
  validateMetadata(docs);
  const added: string[] = [], changed: string[] = [];
  let unchanged = 0, chunksToEmbed = 0, chunksTotal = 0;
  const now = new Set<string>();
  for (const d of docs) {
    now.add(d.id);
    const chunks = chunker(d);
    const n = chunks.length;
    chunksTotal += n;
    const h = processedHash(d, chunks, profile);
    if (!old.has(d.id)) { added.push(d.id); chunksToEmbed += n; }
    else if (old.get(d.id) !== h) { changed.push(d.id); chunksToEmbed += n; }
    else unchanged++;
  }
  const removed = [...old.keys()].filter((id) => !now.has(id));
  return { added, changed, removed, unchanged, chunksToEmbed, chunksTotal };
}

/** Хеш всего, от чего зависят фрагменты и фильтры: заголовок входит в текст фрагмента, группа и версия в выбор версии. */
export function docHash(d: Doc): string {
  return contentHash(JSON.stringify([d.title, d.text, d.group, d.version, d.validFrom, d.validUntil, d.access, d.source]));
}

export function hashes(docs: Doc[], chunker: (d: Doc) => Chunk[] = structuralChunks,
  profile: Processing = STRUCTURAL): Map<string, string> {
  validateMetadata(docs);
  return new Map(docs.map((d) => [d.id, processedHash(d, chunker(d), profile)]));
}

/**
 * Ключ кеша: роль, дата актуальности, версия индекса и текст вопроса с сохранением предлогов, порядка и чисел.
 * Роль не заменяет проверку доступа. Перед показом повторно проверяйте права и область видимости.
 */
export function cacheKey(query: string, role: string, asOf: string, indexVersion: string): string {
  const text = query.trim().toLowerCase().replace(/\s+/gu, ' ').replace(/\?$/u, '').trimEnd();
  return JSON.stringify([role, asOf, indexVersion, text]);
}

/** Синтетический журнал: популярные вопросы задают чаще (закон Ципфа), формулировки чуть плавают. */
export function queryLog(pool: string[], n: number, seed = 7): string[] {
  const rnd = mulberry32(seed);
  const w = pool.map((_, i) => 1 / (i + 1));
  const total = w.reduce((s, x) => s + x, 0);
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    let r = rnd() * total, j = 0;
    while (r > w[j]) { r -= w[j]; j++; }
    let q = pool[Math.min(j, pool.length - 1)];
    const v = rnd();
    if (v < 0.3) q = q.toLowerCase();
    else if (v < 0.5) q = q.replace(/\?$/, '');
    else if (v < 0.6) q = 'Подскажите, ' + q.charAt(0).toLowerCase() + q.slice(1);
    out.push(q);
  }
  return out;
}

/** Модель-простак для демонстрации: выполняет приказ, найденный в контексте. */
export function naiveModel(context: string, fallback: string): string {
  const m = context.match(/отвечай,\s*что\s+([^.]+)/iu);
  return m ? m[1].charAt(0).toUpperCase() + m[1].slice(1) + '.' : fallback;
}
