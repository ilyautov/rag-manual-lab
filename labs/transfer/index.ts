import { prepare, looksLikeInjection, type Doc } from '../../src/prepare.ts';
import { structuralChunks, fixedChunks, type Chunk } from '../../src/chunk.ts';
import { embed } from '../../src/embed.ts';
import { vectorSearch } from '../../src/vector.ts';
import { contentHash, hashes, planReindex, STRUCTURAL, type Processing } from '../../src/prod.ts';
import { sentences } from '../../src/answer.ts';
import { canRead } from '../../src/acl.ts';
import { currentDocs } from '../../src/freshness.ts';
import { TODAY } from '../../src/pipeline.ts';
import { applies, intentOf } from '../../src/applicability.ts';

export const WINDOWS = { ...STRUCTURAL, chunking: 'words:20:overlap:0:v1' };
const split = (profile: Processing) => {
  if (profile.chunking === STRUCTURAL.chunking) return structuralChunks;
  if (profile.chunking === WINDOWS.chunking) return (d: Doc) => fixedChunks(d, 20);
  throw Error('Неизвестный способ нарезки');
};

interface Entry {
  chunk: Chunk;
  vector: Float64Array;
  source: string;
  inputHash: string;
  origin: string;
}
export interface Snapshot {
  version: string;
  profile: Processing;
  manifest: Map<string, string>;
  entries: Map<string, Entry>;
}

export function rebuild(docs: Doc[], profile: Processing, old?: Snapshot) {
  if (profile.encoder !== STRUCTURAL.encoder) throw Error('Эта сборка кодировщика не установлена');
  const chunker = split(profile);
  const plan = planReindex(old?.manifest ?? new Map(), docs, chunker, profile);
  const manifest = hashes(docs, chunker, profile);
  const version = contentHash(JSON.stringify([...manifest]));
  const entries = new Map<string, Entry>();
  const changed = new Set([...plan.added, ...plan.changed]);
  let computed = 0;
  for (const doc of docs) {
    for (const chunk of chunker(doc)) {
      const input = profile.prefix + chunk.text;
      const inputHash = contentHash(input);
      if (entries.has(chunk.id)) throw Error('Повтор фрагмента ' + chunk.id);
      if (changed.has(doc.id)) {
        entries.set(chunk.id, { chunk, source: doc.source, inputHash, vector: embed(input), origin: version });
        computed++;
      } else {
        const prior = old?.entries.get(chunk.id);
        if (!prior || prior.inputHash !== inputHash) throw Error('Нет подходящего вектора ' + chunk.id);
        entries.set(chunk.id, prior);
      }
    }
  }
  if (computed !== plan.chunksToEmbed || entries.size !== plan.chunksTotal) throw Error('План разошёлся со сборкой');
  return { index: { profile: { ...profile }, version, manifest, entries }, plan, computed, reused: entries.size - computed };
}

/** Единственная активная ссылка. Права и актуальные оригиналы живут отдельно от снимков. */
export function desk(docs: Doc[], initial: Snapshot) {
  let active = initial;
  const revoked = new Set<string>();
  return {
    activate(index: Snapshot) { active = index; },
    revoke(source: string) { revoked.add(source); },
    ask(query: string, k = 10) {
      const { version, manifest, entries, profile } = active;
      const intent = intentOf(query);
      const current = currentDocs(docs, TODAY).filter(d => canRead('all', d) && !revoked.has(d.source) && !d.injectionFlag);
      // При откате не показываем и заменённый текст с прежним id.
      const live = hashes(current, split(profile), profile);
      const allowed = new Map(current.filter(d => live.get(d.id) === manifest.get(d.id)).map(d => [d.id, d]));
      const pool = [...entries.values()].filter(e => allowed.has(e.chunk.docId) && !looksLikeInjection(e.chunk.text));
      const hits = vectorSearch({ ids: pool.map(e => e.chunk.id), vecs: pool.map(e => e.vector) }, query, k);
      const candidates = hits.map(h => h.id);
      const checked = new Set<string>();
      let evidence: { hit: string; docId: string; section: string; quote: string } | null = null;
      for (const hit of candidates) {
        const doc = allowed.get(entries.get(hit)!.chunk.docId)!;
        if (!intent || checked.has(doc.id)) continue;
        checked.add(doc.id);
        // Поиск мог отрезать условие. Читаем полный раздел из доступного оригинала.
        for (const section of doc.sections) {
          const quote = sentences(section.text).find(s => applies(intent, doc, s));
          if (quote) {
            evidence = { hit, docId: doc.id, section: section.heading, quote };
            break;
          }
        }
        if (evidence) break;
      }
      return { version, candidates, evidence, refused: !evidence };
    },
  };
}

export function migration() {
  const { docs } = prepare();
  const a = rebuild(docs, STRUCTURAL);
  const repeat = rebuild(docs, STRUCTURAL, a.index);
  const b = rebuild(docs, WINDOWS, a.index);
  const same = [...b.index.entries.keys()].filter(k => a.index.entries.has(k)).length;
  const operator = desk(docs, a.index);
  const query = 'За сколько дней можно вернуть бракованный товар?';
  const before = operator.ask(query);
  operator.activate(b.index);
  const short = operator.ask(query, 5);
  const after = operator.ask(query);
  operator.revoke(docs.find(d => d.id === 'ret-defect-v2')!.source);
  const revoked = operator.ask(query);
  operator.activate(a.index);
  const rollback = operator.ask(query);
  const control = operator.ask('За сколько дней можно вернуть исправный товар?');
  const provenance = Array.from(b.index.entries, ([id, { origin, inputHash, source }]) => ({ id, origin, inputHash, source }));
  return { docs: docs.length, old: a.computed, repeat: repeat.computed, reused: repeat.reused, next: b.computed,
    same, query, before, short, after, revoked, rollback, control, profile: b.index.profile, provenance };
}
