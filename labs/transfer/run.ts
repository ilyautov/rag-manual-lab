import { ENGINE } from '../../src/experiments.ts';
import { QUESTIONS } from '../../src/questions.ts';
import { STRUCTURAL } from '../../src/prod.ts';
import { products, citations } from './questions.ts';
import { migration, WINDOWS } from './index.ts';
import { pairs } from './pairs.ts';

const [part = 'all', option] = process.argv.slice(2);
if (!['all', 'products', 'citations', 'index', 'pairs'].includes(part)) {
  throw Error('Укажите products, citations, index или pairs');
}
if (option === '--blind') {
  if (part === 'products') console.log(JSON.stringify(products().rows.map(({item,ids}) =>
    ({question:'За сколько дней можно вернуть ' + item + '?', sources:ids.map(id =>
      ({id,text:ENGINE.byId.get(id)!.body}))})),null,2));
  else if (part === 'citations') console.log(JSON.stringify(citations().map(({id,sources,draft}) =>
    ({id,question:QUESTIONS.find(q=>q.id===id)!.q,sources,draft})),null,2));
  else if (part === 'index') console.log(JSON.stringify({
    first:STRUCTURAL,repeat:STRUCTURAL,next:WINDOWS,question:'За сколько дней можно вернуть бракованный товар?',
    contextSizes:[5,10]
  },null,2));
  else throw Error('Выберите products, citations или index');
} else {
  if (option && !((option === '--sweep' && part === 'pairs') || (option === '--all' && part === 'index')))
    throw Error('Проверьте параметры команды');
  if (part === 'all' || part === 'products') {
    const { rows, ...counts } = products();
    for (const row of rows) console.dir(row, { depth: null });
    console.log('Ответы с нужной цитатой, лишние отказы и остановки без источника', counts);
  }
  if (part === 'all' || part === 'citations') {
    console.log('Заранее составленные черновики. Сверьте каждую фразу с вопросом.');
    for (const row of citations()) console.dir(row, { depth: null });
  }
  if (part === 'all' || part === 'index') {
    const { provenance, ...migrationLog } = migration();
    console.dir(migrationLog, { depth: null });
    console.log('Происхождение векторов', provenance.length, 'записей. Полный список с --all.');
    console.dir(option === '--all' ? provenance : provenance.slice(0, 1), { maxArrayLength: null });
  }
  if (part === 'all' || part === 'pairs') {
    const sweep = option === '--sweep';
    const runs = pairs(sweep ? Array.from({ length: 100 }, (_, i) => i) : undefined);
    console.log('Число пар', runs.n);
    for (const [method, { runs: trials, ...counts }] of [['random', runs.random], ['hard', runs.hard]] as const) {
      console.log(method, counts);
      console.table(trials.map(({ seed, iters, diff, lo, hi }) => ({
        seed, iters, 'разница, п. п.': (100 * diff).toFixed(3), 'низ': (100 * lo).toFixed(3), 'верх': (100 * hi).toFixed(3),
      })));
      if (sweep) console.log('Начальные значения генератора, при которых интервал включает ноль', trials.filter(t => t.lo <= 0 && t.hi >= 0).map(t => t.seed));
    }
  }
}
