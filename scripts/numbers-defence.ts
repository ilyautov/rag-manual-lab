import { grade, seeds, trace } from '../labs/defence/run.ts';
import { changes } from '../labs/defence/packet.ts';
import { reference } from '../labs/defence/reference.ts';

export function defenceNumbers() {
  const rows = grade(reference);
  if (!rows.every(r => r.passed)) throw Error('Проверьте эталон проекта');
  const [open, revoked] = trace(reference, 42, 'card');
  const { candidates, screen } = open.result!;
  const [, reset, fresh] = trace(reference, 42, 'event');
  return {
    tasks: rows.length, changes: changes.length, seeds: seeds.length,
    top: candidates[0].id, score: candidates[0].score, chosen: screen!.rule,
    rank: candidates.findIndex(c => c.id === screen!.rule) + 1,
    other: candidates.find(c => c.reason === 'action')!.id,
    category: candidates.find(c => c.reason === 'category')!.id,
    note: screen!.note!, days: screen!.days, last: screen!.last!,
    denied: revoked.result!.status, reset: reset.result!.status, fresh: fresh.result!.screen!.last!,
  };
}
if (import.meta.main) console.log(defenceNumbers());
