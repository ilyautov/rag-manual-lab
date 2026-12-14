/** npm run prepare:demo : очистка выгрузки, дубликаты, метаданные. */
import { corpusStats } from './experiments.ts';
import { prepare } from './prepare.ts';
import { RAW_DOCS } from './corpus.ts';

const c = corpusStats();
const r = prepare();
console.log(`Сырых документов: ${c.rawDocs}, после подготовки: ${c.docs}`);
console.log('Колонтитулы, найденные по частоте:', r.boiler);
console.log('Дубликаты:', r.duplicates);
console.log(`Выгрузка PDF: ${c.sampleRawChars} → ${c.sampleCleanChars} символов\n${c.sampleClean}`);
console.log('Метаданные первого документа:', { ...r.docs[1], text: '…', sections: r.docs[1].sections.length });
import { revisionTrial } from './controls.ts';
console.dir(revisionTrial(), { depth: null });
const broken = JSON.parse(JSON.stringify(RAW_DOCS[0]));
delete broken.source;
try {
  prepare([broken]);
} catch (error) {
  console.log('Проба документа без источника:', (error as Error).message);
}
