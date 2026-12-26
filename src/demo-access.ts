/** npm run access : права до поиска и свежесть версий. */
import { aclExperiment, freshnessExperiment } from './experiments.ts';

import { TODAY } from './pipeline.ts';
const a = aclExperiment();
console.log('Оператор, фильтр до поиска:', a.operatorAnswer);
console.log('Оператор, без фильтра:', a.leakAnswer);
console.log(`Фильтр после поиска: из ${a.postTop} фрагментов осталось ${a.postKept}`);
const f = freshnessExperiment();
console.log('Без фильтра версий:', f.staleAnswer);
console.log('Пункт выдачи', TODAY, f.pickupNow, '| 15 декабря:', f.pickupLater);
console.log(`Совпадений с ключом без фильтра версий ${f.correctOff}, с фильтром ${f.correctOn}`);
import { accessTrial } from './controls.ts';
console.table(accessTrial());
