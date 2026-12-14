import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { connectOllama } from '../../src/live.ts';
import { PDF_QUESTION, VISUAL_FORMAT, visualPageEvidence } from '../../src/pdf-retrieval.ts';
const source = fileURLToPath(new URL('../../data/pdf/pickup-regulation-scan.pdf', import.meta.url));
const sha = createHash('sha256').update(readFileSync(source)).digest('hex');
function image(page: number, args: string[]) {
  return execFileSync(
    'pdftoppm',
    ['-f', String(page), '-l', String(page), '-singlefile', '-png', ...args, source],
    { timeout: 15000, maxBuffer: 5000000 },
  );
}
function scan() {
  const png = image(2, ['-scale-to', '2300']);
  const tsv = [3, 6, 11].map((mode) => ({
    mode,
    tsv: execFileSync('tesseract', ['stdin', 'stdout', '-l', 'rus', '--psm', String(mode), 'tsv'], {
      input: png,
      encoding: 'utf8',
      timeout: 30000,
    }),
  }));
  return { sha, date: new Date().toISOString(), tsv };
}
async function see() {
  const { name, digest, generate } = await connectOllama('qwen3-vl:4b');
  const rows = [];
  for (const [page, h] of [
    [1, 0],
    [2, 0],
    [3, 0],
    [2, 480],
    [2, 300],
  ]) {
    const png = image(page, ['-r', '108', ...(h ? ['-H', String(h)] : [])]);
    const raw = await generate(
      'Читай только эту страницу. Верни JSON: relevant (есть срок для нужной категории) и evidence (перепиши срок, продление и сноску). Если ответа нет, оставь evidence пустым.',
      PDF_QUESTION,
      { format: VISUAL_FORMAT, images: [png.toString('base64')], think: false, maxTokens: 768 },
    );
    rows.push({ page, h, raw, ...visualPageEvidence(raw) });
  }
  return { sha, name, digest, date: new Date().toISOString(), rows };
}
export function words(tsv: string) {
  return tsv
    .trim()
    .split('\n')
    .map((s) => s.split('\t'))
    .filter((cols) => cols[0] === '5' && cols[11]?.trim())
    .map((c) => ({ x: +c[6], y: +c[7], w: +c[8], h: +c[9], confidence: +c[10], text: c[11].trim() }));
}
// Якоря для одного конкретного бланка, в пикселях. Порядок записей TSV несущественен.
export function table(tokens: ReturnType<typeof words>) {
  function box(x0: number, x1: number, y0: number, y1: number) {
    const inside = tokens
      .filter(({ x, y, w, h }) => x >= x0 && y >= y0 && x + w <= x1 && y + h <= y1)
      .sort((a, b) => a.x - b.x);
    return inside.map((w) => w.text).join(' ');
  }
  const cells = [570, 675, 780].map((y) =>
    [150, 655, 1068].map((x, i) => box(x, [653, 1066, 1476][i], y, y + 75)),
  );
  const note = box(125, 1480, 890, 960);
  const truth = [
    ['Категория', 'Срок хранения', 'Продление'],
    ['Обычный заказ', '5 дней', 'Один раз'],
    ['Крупная техника', '2 дня [1]', 'Нет'],
  ];
  const exact = cells.flat().filter((c, i) => c === truth.flat()[i]).length;
  return {
    cells,
    note,
    exact,
    approved: exact === truth.flat().length && note === '[1] Со дня уведомления о готовности заказа.',
  };
}
export function saved() {
  const load = (n: string) => JSON.parse(readFileSync(new URL(n + '.json', import.meta.url), 'utf8'));
  const record: ReturnType<typeof scan> = load('ocr');
  const image: Awaited<ReturnType<typeof see>> = load('vision');
  if (record.sha !== sha || image.sha !== sha) throw Error('Сменился исходный скан');
  const modes = record.tsv.map(({ mode, tsv }) => ({ mode, ...table(words(tsv)) }));
  return { modes, image };
}
if (import.meta.main) {
  if (process.argv.includes('--ocr')) console.log(JSON.stringify(scan(), null, 2));
  else if (process.argv.includes('--vision')) console.log(JSON.stringify(await see(), null, 2));
  else console.dir(saved(), { depth: null });
}
