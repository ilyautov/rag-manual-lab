import { isDeepStrictEqual } from 'node:util';
import { noteText, type Candidate, type Display, type Project, type Result } from './packet.ts';
import { lastDay } from '../graduation/policy.ts';

const terms = (s: string) => new Set(s.toLowerCase().match(/[а-яё]+/gu) ?? []);

export const reference: Project = ({ question, card, rights, today, role, index, register }, previous) => {
  const closed: Result = { status: 'handoff', candidates: [], screen: null, canSend: false };
  if (role !== 'operator' || !rights.card || !card.ready || (card.notice !== null && card.notice > today)) return closed;
  const eligible = register.filter(r => r.action === 'storage' && r.category === card.category && r.effective <= today);
  const version = Math.max(...eligible.map(r => r.version));
  const current = eligible.filter(r => r.version === version);
  const query = terms(question);
  const candidates: Candidate[] = [];
  for (const r of index.rules) {
    if (rights.denied.includes(r.id)) continue;
    const score = [...terms(r.title)].filter(t => query.has(t)).length;
    if (!score) continue;
    const reason = r.action !== 'storage' ? 'action' : r.category !== card.category ? 'category'
      : r.effective > today ? 'future' : r.version !== version ? 'old'
      : current.length !== 1 ? 'conflict' : 'selected';
    candidates.push({ id: r.id, score, reason });
  }
  candidates.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id, 'en'));
  const chosen = candidates.find(c => c.reason === 'selected' && c.id === current[0]?.id);
  if (!chosen) return { ...closed, candidates };
  const rule = index.rules.find(r => r.id === chosen.id)!;
  const note = index.notes.find(n => !rights.denied.includes(n.id) && n.id === rule.note && n.text === noteText)?.id ?? null;
  const last = note && card.notice ? lastDay(card.notice, rule.days) : null;
  if (last && last < today) return { ...closed, candidates };
  const proof: Display['proof'] = [
    { field: 'days', sources: [rule.id, 'card.category'] },
    { field: 'extend', sources: [rule.id, 'card.category'] },
  ];
  if (note) proof.push({ field: 'start', sources: [rule.id, note] });
  if (last && note) proof.push({ field: 'last', sources: [rule.id, note, 'card.notice', 'N-1'] });
  const screen = {
    order: card.id, rule: rule.id, version, note, notice: card.notice,
    days: rule.days, extend: rule.extend, last, proof,
  };
  if (previous && !isDeepStrictEqual(previous, screen)) return { ...closed, status: 'refresh', candidates };
  const status = !last ? 'partial' : rights.send ? 'eligible' : 'preview';
  return { status, canSend: status === 'eligible', candidates, screen };
};
