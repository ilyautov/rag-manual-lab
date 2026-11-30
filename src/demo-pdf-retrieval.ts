import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { connectOllama } from './live.ts';
import { PDF_QUESTION, pdfTextComparison, splitPdfPages, VISUAL_FORMAT, visualPageEvidence } from './pdf-retrieval.ts';

const TEXT_PDF = new URL('../data/pdf/pickup-regulation.pdf', import.meta.url);
const SCAN_PDF = new URL('../data/pdf/pickup-regulation-scan.pdf', import.meta.url);

function poppler(command: string, args: string[], timeout = 15_000) {
  try {
    return execFileSync(command, args, { encoding: 'utf8', timeout, env: { ...process.env, LC_ALL: 'C' } });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') throw new Error(`Установите Poppler. Не найдена команда ${command}.`);
    if ((error as NodeJS.ErrnoException).code === 'ETIMEDOUT') throw new Error(`Команда ${command} не успела обработать PDF за ${timeout / 1000} сек.`);
    throw error;
  }
}

async function main() {
  const { values } = parseArgs({ options: { scan: { type: 'boolean' }, vision: { type: 'boolean' }, json: { type: 'boolean' } } });
  const pdf = fileURLToPath(values.scan ? SCAN_PDF : TEXT_PDF);
  const plain = splitPdfPages(poppler('pdftotext', [pdf, '-']));
  const layout = splitPdfPages(poppler('pdftotext', ['-layout', pdf, '-']));
  const comparison = pdfTextComparison(plain, layout);
  if (!values.scan && !comparison.structured.length) throw new Error('Poppler не сохранил ожидаемую таблицу в макете.');
  const visual = values.vision ? await inspectPages(pdf) : null;
  if (values.json) return console.log(JSON.stringify({
    question: PDF_QUESTION, input: values.scan ? 'scan' : 'text', ...comparison, visual,
  }, null, 2));

  console.log(`Вопрос: ${PDF_QUESTION}`);
  console.log(`Плоский текст, ранги страниц: ${comparison.plain.map(({ item }) => item.number).join(', ') || 'нет текстовых совпадений'}.`);
  const first = comparison.plain[0]?.item;
  if (first) console.log(`\nТекст страницы ${first.number} без связи ячеек:\n${first.text}`);
  console.log(comparison.structured.length
    ? '\nТаблица после восстановления строк:'
    : '\nСтроки таблицы не извлечены из текстового слоя.');
  for (const { item } of comparison.structured) {
    console.log(`  Стр. ${item.page}, ${item.category}: хранение ${item.period}, продление — ${item.extension}. ${item.note ?? ''}`);
  }
  if (visual) {
    console.log(`\nЧтение изображений страниц: ${visual.model.name} (${visual.model.digest.slice(0, 12)})`);
    for (const page of visual.pages) console.log(`  Стр. ${page.number}: ${page.status}. ${page.evidence}`);
  }
}

async function inspectPages(pdf: string) {
  const pageCount = Number(/^Pages:\s+(\d+)$/m.exec(poppler('pdfinfo', [pdf]))?.[1]);
  if (!Number.isSafeInteger(pageCount) || pageCount < 1) throw new Error('Не удалось определить число страниц PDF.');
  const folder = mkdtempSync(join(tmpdir(), 'polka-pdf-'));
  try {
    const prefix = join(folder, 'page');
    poppler('pdftoppm', ['-png', '-r', '108', pdf, prefix], 60_000);
    const pageDigits = String(pageCount).length;
    const { name, digest, generate } = await connectOllama(process.env.OLLAMA_VISION_MODEL || 'qwen3-vl:4b');
    const pages = [];
    for (let number = 1; number <= pageCount; number++) {
      const suffix = String(number).padStart(pageDigits, '0');
      const image = readFileSync(`${prefix}-${suffix}.png`).toString('base64');
      const raw = await generate(
        'Читай только эту страницу. Верни JSON: relevant (есть срок для нужной категории) и evidence (перепиши срок, продление и сноску). Если ответа нет, оставь evidence пустым.',
        PDF_QUESTION, { format: VISUAL_FORMAT, images: [image], think: false, maxTokens: 768 },
      );
      pages.push({ number, ...visualPageEvidence(raw), raw });
    }
    return { model: { name, digest }, pages };
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

main().catch((error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
});
