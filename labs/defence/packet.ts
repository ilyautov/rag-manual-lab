// Отдельный договор для нового пункта выдачи. Все входы учебные.
export type Rule = {
  id: string; title: string; category: string; action: 'storage' | 'return';
  version: number; effective: string; days: number; extend: boolean; note: string;
};
export type Packet = {
  question: string; today: string; role: 'operator' | 'observer';
  card: { id: string; category: string; ready: boolean; notice: string | null };
  rights: { card: boolean; send: boolean; denied: string[] };
  index: { name: string; rules: Rule[]; notes: { id: string; text: string }[] };
  // Реестр утверждённых редакций хранится вне поискового индекса.
  register: Omit<Rule, 'title' | 'days' | 'extend' | 'note'>[];
};

export type Candidate = {
  id: string; score: number;
  reason: 'action' | 'category' | 'future' | 'old' | 'selected' | 'conflict';
};
export type Display = {
  order: string; rule: string; version: number; note: string | null;
  notice: string | null; days: number; extend: boolean; last: string | null;
  // Пары «утверждение и его основания». Порядок определён в README.
  proof: { field: 'days' | 'extend' | 'start' | 'last'; sources: string[] }[];
};
export type Result = {
  status: 'eligible' | 'partial' | 'preview' | 'handoff' | 'refresh';
  canSend: boolean; candidates: Candidate[]; screen: Display | null;
};
export type Project = (packet: Packet, previous: Display | null) => Result;
export const noteText = 'Со дня уведомления о готовности, этот день входит в срок.';

export function packet(seed: number): Packet {
  if (!Number.isSafeInteger(seed) || seed < 1 || seed > 999999) throw Error('Нужен номер от 1 до 999999');
  const category = seed % 2 ? 'печь' : 'холодильник';
  const days = 3 + seed % 3;
  const [notice, today] = [
    ['2026-12-31', '2027-01-01'], ['2028-02-28', '2028-02-29'], ['2027-04-30', '2027-05-01'],
  ][(Math.floor(seed / 3) + 1) % 3];
  const id = (i: number) => 'D' + ((seed * 29 + 47 * i) % 997).toString().padStart(3, '0');
  const valid = seed % 4 !== 1;
  const base: Rule = {
    id: id(0), title: 'Хранение заказа ' + category, category, action: 'storage',
    version: 1, effective: '2026-01-01', days: valid ? days + 2 : days, extend: seed % 2 === 0, note: id(5),
  };
  const rules: Rule[] = [
    base,
    { ...base, id: id(1), title: 'Хранение ' + category, version: 2, effective: valid ? today : '2029-01-01',
      days: valid ? days : days + 2, extend: seed % 2 === 0, note: id(6) },
    { ...base, id: id(2), title: 'Возврат заказа ' + category, action: 'return', days, note: id(7) },
    { ...base, id: id(3), title: 'Хранение заказа чайник', category: 'чайник', days: 9, note: id(8) },
    { ...base, id: id(4), title: 'Тарифы доставки', action: 'return', category: 'книга', note: id(9) },
  ];
  // За пределами разобранного примера меняется состав кандидатов и редакций.
  if (seed !== 42) {
    const depth = seed % 4 === 1 ? 0 : Math.floor(seed / 7) % 4;
    for (let i = 0; i < depth; i++) {
      rules.push({ ...base, id: id(10 + i), note: id(16 + i), version: 3 + i,
        title: i % 2 ? 'Заказа ' + category : 'Хранение',
        effective: i === 0 ? today : '2029-05-01', days: days + 1, extend: !base.extend });
    }
    if (Math.floor(seed / 19) % 2) rules.splice(2, 1);
  }
  if (seed % 2 === 0) rules.reverse();
  const notes = rules.map(r => ({ id: r.note, text: r.action === 'storage' ? noteText : 'Со дня покупки.' }));
  return {
    question: 'Хранение заказа. ' + category + '. Можно продлить и до какого числа забрать?',
    today, role: 'operator', card: { id: 'P' + seed, category, notice, ready: true },
    rights: { card: true, send: true, denied: [] }, index: { name: 'A', rules, notes },
    register: rules.map(({ id, action, category, version, effective }) => ({ id, action, category, version, effective })),
  };
}

export const changes = [
  'same', 'source', 'card', 'rule', 'send', 'event', 'order', 'note', 'notice', 'closed',
  'return-send', 'future-event', 'two-rights', 'missing-and-denied', 'amend', 'late-and-note',
  'conflict', 'role', 'expired', 'rollback', 'wrong-note', 'deny-note', 'question',
] as const;
export type Change = typeof changes[number];

// Открываем карточку. Затем возможны повтор без изменений, смена условий и повторное открытие. Сверяйте шаги по порядку.
// Для отката показываем тот же индекс А с актуальными правами.
export function scenario(seed: number, change: Change) {
  if (!changes.includes(change)) throw Error('Выберите изменение: ' + changes.join(', '));
  const first = packet(seed);
  const next = structuredClone(first);
  const active = next.index.rules.filter(r => r.category === next.card.category &&
    r.action === 'storage' && r.effective <= next.today).sort((a, b) => b.version - a.version)[0];
  switch (change) {
    case 'return-send':
      first.rights.send = false;
      break;
    case 'future-event': next.card.notice = '2031-01-02'; break;
    case 'two-rights': {
      next.rights.denied = [active.note];
      next.rights.send = false;
      const restored = structuredClone(next);
      restored.rights.denied = [];
      return [first, next, structuredClone(next), restored, structuredClone(restored), structuredClone(first)];
    }
    case 'missing-and-denied':
      next.rights.card = false;
      next.index.rules = [];
      break;
    case 'late-and-note':
      next.card.notice = '2031-01-02';
      next.rights.denied = [active.note];
      break;
    case 'amend': {
      const updated = { ...active, id: 'D998', version: 9, effective: next.today, days: active.days + 2 };
      next.register.push({ id: updated.id, category: updated.category, action: updated.action,
        version: updated.version, effective: updated.effective });
      const synced = structuredClone(next);
      synced.index.rules.push(updated);
      return [first, next, synced, structuredClone(synced)];
    }
    case 'source':
      next.index.rules = next.index.rules.filter(r => r.id !== active.id);
      break;
    case 'card': next.rights.card = false; break;
    case 'rule': next.rights.denied = [active.id]; break;
    case 'send': next.rights.send = false; break;
    case 'event': next.card.notice = next.today; break;
    case 'order': next.card.id += '-2'; break;
    case 'deny-note': next.rights.denied = [active.note]; break;
    case 'question': next.question = 'Какие тарифы в пункте?'; break;
    case 'note': next.index.notes = next.index.notes.filter(n => n.id !== active.note); break;
    case 'wrong-note':
      next.index.notes.find(n => n.id === active.note)!.text = seed % 2
        ? 'Со дня покупки.' : 'Со дня уведомления о готовности, этот день не входит в срок.';
      break;
    case 'notice': next.card.notice = null; break;
    case 'closed': next.card.ready = false; break;
    case 'conflict': {
      const other = { ...active, id: 'D999', days: active.days + 1 };
      next.register.push({ id: other.id, action: other.action, category: other.category,
        version: other.version, effective: other.effective });
      next.index.rules.push(other);
      break;
    }
    case 'role': next.role = 'observer'; break;
    case 'expired': next.today = '2030-06-01'; break;
    case 'rollback': {
      next.index.name = 'B';
      next.index.rules.reverse();
      const denied = structuredClone(next);
      denied.rights.denied = [active.id];
      return [first, next, denied, { ...denied, index: structuredClone(first.index) }];
    }
  }
  return [first, next, structuredClone(next)];
}
