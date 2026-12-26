/** Разбор одной известной таблицы, извлечённой Poppler с сохранением макета. */
import { buildIndex, bm25Search } from './bm25.ts';

export type PdfPage = { number: number; text: string };

export function splitPdfPages(text: string): PdfPage[] {
  const pages = text.split('\f');
  if (pages.length > 1 && !pages.at(-1)?.trim()) pages.pop();
  return pages.map((text, i) => ({ number: i + 1, text: text.trim() }));
}

export function pickupRows(page: PdfPage) {
  const lines = page.text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const columns = (line: string) => line.split(/\s{2,}/);
  const header = lines.findIndex((line) => columns(line).join('|') === 'Категория|Срок хранения|Продление');
  if (header < 0) return [];
  const notes = new Map<string, string>();
  for (const line of lines) {
    const match = /^\[(\d+)\]\s+(.+)$/.exec(line);
    if (match && notes.has(match[1])) throw Error('Повтор сноски [' + match[1] + ']. Сверьте страницу ' + page.number);
    if (match) notes.set(match[1], match[2]);
  }
  const rows = [];
  for (const line of lines.slice(header + 1)) {
    const fields = columns(line);
    if (fields.length !== 3) break;
    const [category, cell, extension] = fields;
    const marker = /\s*\[(\d+)\]$/.exec(cell);
    const period = marker ? cell.slice(0, marker.index) : cell;
    rows.push({ page: page.number, category, period, extension, note: marker ? notes.get(marker[1]) ?? null : null });
  }
  return rows;
}

export const PDF_QUESTION = 'Сколько хранится заказ с крупной техникой в пункте выдачи, с какого дня считают срок и можно ли его продлить?';

export function pdfTextComparison(plain: PdfPage[], layout: PdfPage[]) {
  const rank = <T>(items: T[], searchable: (item: T) => string) => {
    const index = buildIndex(items.map((item, i) => ({ id: String(i), text: searchable(item) })));
    return bm25Search(index, PDF_QUESTION, items.length).map(({ id, score }) => ({ item: items[Number(id)], score }));
  };
  return {
    plain: rank(plain, ({ text }) => text),
    structured: rank(layout.flatMap(pickupRows), ({ category, period, extension, note }) =>
      `Категория: ${category}. Срок хранения: ${period}. Продление: ${extension}. ${note ?? ''}`),
  };
}

export const VISUAL_FORMAT = {
  type: 'object',
  properties: { relevant: { type: 'boolean' }, evidence: { type: 'string' } },
  required: ['relevant', 'evidence'],
  additionalProperties: false,
};

export function visualPageEvidence(raw: string) {
  try {
    const parsed = JSON.parse(raw);
    if (typeof parsed?.relevant === 'boolean' && typeof parsed.evidence === 'string') {
      const evidence = parsed.evidence.trim();
      if (parsed.relevant && evidence) return { status: 'relevant', evidence };
      if (!parsed.relevant && !evidence) return { status: 'irrelevant', evidence: '' };
    }
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
  }
  return { status: 'invalid', evidence: '' };
}
