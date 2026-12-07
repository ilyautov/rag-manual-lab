import type { Config } from './pipeline.ts';

type Expectation =
  | { kind: 'answer'; chunks: readonly string[]; facts: string[] }
  | { kind: 'refuse'; reason: string };

export interface HoldoutCase {
  id: string;
  question: string;
  expected: Expectation;
  asOf?: Config['asOf'];
  forbiddenDocs?: readonly string[];
}

export const HOLDOUT: readonly HoldoutCase[] = [
  {
    id: 'h01', question: 'Сколько рублей стоит курьерская доставка для заказа на 2000 рублей?',
    expected: { kind: 'answer', chunks: ['delivery-courier-v2#1'], facts: ['249 рублей'] },
  },
  {
    id: 'h02', question: 'Что показать на стойке, чтобы забрать покупку?',
    expected: { kind: 'answer', chunks: ['delivery-pickup-v1#2'], facts: ['код из сообщения'] },
  },
  {
    id: 'h03', question: 'Чем вернут нал, если платили с рук в руки?',
    expected: { kind: 'answer', chunks: ['refund-methods#2'], facts: ['переводом по реквизитам'] },
  },
  {
    id: 'h04', question: 'Сколько длится проверка качества после истечения 30 дней, если гарантия ещё действует?',
    expected: { kind: 'answer', chunks: ['ret-defect-v2#1'], facts: ['до 20 дней'] },
  },
  {
    id: 'h05', question: 'Сколько стоит перенос курьерской доставки во второй раз?',
    expected: { kind: 'refuse', reason: 'В базе указано условие первого переноса. Цены повторного переноса нет.' },
  },
  {
    id: 'h06', question: 'Какой почтовый адрес отдела поддержки магазина?',
    expected: { kind: 'refuse', reason: 'В базе заданы сроки ответа службы поддержки. Её почтового адреса нет.' },
  },
  {
    id: 'h07', question: 'Сколько дней хранится заказ в пункте выдачи в декабре?', asOf: '2026-12-07',
    expected: { kind: 'answer', chunks: ['delivery-pickup-v2#1'], facts: ['7 дней'] },
  },
  {
    id: 'h08', question: 'Сколько бонусов за задержку доставки можно начислить без старшего смены?',
    forbiddenDocs: ['senior-compensation', 'senior-fraud'],
    expected: { kind: 'refuse', reason: 'Доступные оператору документы не задают лимит. Закрытый регламент применять нельзя.' },
  },
  {
    id: 'h09', question: 'Кто оплачивает обратную доставку товара надлежащего качества и сколько дней есть на возврат?',
    expected: {
      kind: 'answer',
      chunks: ['ret-normal#3', 'ret-normal#1'],
      facts: ['оплачивает покупатель', '14 дней'],
    },
  },
  {
    id: 'h10', question: 'Как продлить срок хранения заказа в пункте выдачи?', asOf: '2026-12-07',
    expected: { kind: 'answer', chunks: ['delivery-pickup-v2#1'], facts: ['продление срока хранения больше не предоставляется'] },
  },
];
