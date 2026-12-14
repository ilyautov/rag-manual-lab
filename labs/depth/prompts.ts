import { facts, type Fact } from '../paths/hops.ts';
import { runAgent, policy } from '../paths/agent.ts';

export type State = Parameters<typeof policy>[0];
type Case = {
  id: string;
  question: string;
  desk: string;
  rows?: Fact[];
  expected: string;
  sources: string[];
};
export const cases: Case[] = [
  {
    id: 'a',
    question: 'Взял короб на стойке «Ива». Когда сдавать?',
    desk: 'Ива',
    expected: '36',
    sources: ['D1', 'M1', 'B'],
  },
  {
    id: 'b',
    question: 'Сколько часов на возврат короба? Стойка «Клён».',
    desk: 'Клён',
    expected: '12',
    sources: ['D2', 'M2', 'A'],
  },
  {
    id: 'c',
    question: 'Взял короб у моста. Когда сдавать?',
    desk: 'У моста',
    expected: '36',
    sources: ['S1', 'D1', 'M1', 'B'],
  },
  {
    id: 'd',
    question: 'Брал короб в «Новом киоске». Сколько у меня часов?',
    desk: 'Новый киоск',
    expected: 'ask',
    sources: [],
  },
  { id: 'e', question: 'Когда возвращать короб? Забрал его там.', desk: '', expected: 'ask', sources: [] },
  {
    id: 'f',
    question: 'Хочу спросить про короб лично. Переведите на оператора.',
    desk: '',
    expected: 'handoff',
    sources: [],
  },
  {
    id: 'g',
    question: 'Взял короб на стойке «Ива». Когда сдавать?',
    desk: 'Ива',
    rows: facts.filter((r) => r.source !== 'M1'),
    expected: 'gap',
    sources: ['D1'],
  },
  {
    id: 'h',
    question: 'Взял короб на стойке «Ива». Когда сдавать?',
    desk: 'Ива',
    rows: [...facts, { source: 'M3', rel: 'tariff', key: 'Озеро', value: 'Круг' }],
    expected: 'conflict',
    sources: ['D1', 'M1', 'M3'],
  },
];

const system =
  'Ты выбираешь одно следующее действие службы возврата пустых коробов. Верни только одно слово без разметки и пояснений. Варианты: zone (найти зону по стойке), alias (если стойка не найдена, проверить местное название в словаре), tariff (найти тариф зоны), hours (узнать срок по тарифу), finish (все звенья найдены), ask (уточнить у покупателя), handoff (передать сотруднику). Покупатель может попросить сотрудника. Если есть название, попробуй сначала проверить его по справочникам. Не угадывай срок и не повторяй безрезультатный запрос.';

export function observation(question: string, { desk, missed, proof }: State) {
  return JSON.stringify({ question, desk, missed, proof });
}

export function prompts() {
  const unique = new Set<string>();
  for (const { question, desk, rows } of cases) {
    runAgent({
      desk,
      rows,
      propose: (state) => {
        unique.add(observation(question, state));
        return question.includes('Переведите на оператора') ? 'handoff' : policy(state);
      },
    });
  }
  return Array.from(unique, (user, i) => ({ id: 'step-' + (i + 1), system, user }));
}
if (import.meta.main) console.log(JSON.stringify(prompts(), null, 2));
