/** Свежесть: какая версия документа действует на дату. */
import type { Doc } from './prepare.ts';

export function validOn(doc: Doc, date: string): boolean {
  return doc.validFrom <= date && (!doc.validUntil || date < doc.validUntil);
}

/** Редакция замещает предыдущую для всей группы. При истечении срока
 * замены не возобновляем старые правила. Самостоятельные акции имеют свою группу. */
export function currentDocs(docs: Doc[], date: string): Doc[] {
  const latest = new Map<string, number>();
  for (const d of docs) {
    if (d.validFrom <= date) latest.set(d.group, Math.max(latest.get(d.group) ?? -Infinity, d.version));
  }
  const active = docs.filter((d) => latest.get(d.group) === d.version && validOn(d, date));
  const count = new Map<string, number>();
  for (const d of active) count.set(d.group, (count.get(d.group) ?? 0) + 1);
  // Две одновременно действующие записи с одним номером требуют разбора.
  return active.filter((d) => count.get(d.group) === 1);
}
