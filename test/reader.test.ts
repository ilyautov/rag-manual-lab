import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {ENGINE} from '../src/experiments.ts';
import {answerQuestion,DEFAULT} from '../src/pipeline.ts';
import {compose,checkSupport} from '../src/answer.ts';
import {audit,variants} from '../labs/polka/checks.ts';
import {gradeHoldout,runHoldout} from '../src/holdout.ts';
import {limits, outcome,results} from '../labs/generations/run.ts';
import {ids} from '../labs/generations/archive.ts';
import {cacheKey} from '../src/prod.ts';
import {connectOllama,liveQuestion,assessForQuestion} from '../src/live.ts';
import {pickupRows} from '../src/pdf-retrieval.ts';
import {fixedChunks} from '../src/chunk.ts';
import {DOCS} from '../src/prepare.ts';
test('Деньги после решения, товар с момента получения',()=>{
  for (const a of ['денег за товар','денежных средств за товар','оплаты за товар','товара']) {
    const t=answerQuestion(ENGINE,'Какой срок возврата '+a+' ненадлежащего качества?',DEFAULT);
    assert.equal(t.supported,true);
    assert.match(t.answer,a==='товара'?/30 дней с момента получения/:/7 дней после решения/);
  }
});
test('Ключ различает предлоги и направление маршрута',()=>{
  const key=(q:string)=>cacheKey(q,'all','2026-11-10','v1');
  for (const [x,y] of [['с браком','без брака'],['Москва Казань','Казань Москва']]) assert.notEqual(key(x),key(y));
});
test('Пустой поиск не доходит до модели, незнакомый вопрос требует проверки',async()=>{
  let calls=0;
  const t=await liveQuestion(ENGINE,'Можно ли?','all',async()=>{calls++;return ''});
  assert.deepEqual([t.hits.length,t.sources.length,calls,t.live.status],[0,0,0,'empty-context']);
  const x=assessForQuestion(ENGINE,'Что с доставкой?',JSON.stringify({claims:[{text:'Один бонус равен одному рублю.',source:1}]}),[ENGINE.byId.get('bonus#1')!]);
  assert.equal(x.live.status,'review');
  const quote=JSON.stringify({claims:[{text:'Магазин доставляет заказы в Беларусь и Казахстан.',source:1}]});
  for(const [country,status] of [['Беларусь','accepted'],['Казахстан','accepted'],['Канаду','review']]) {
    const r=assessForQuestion(ENGINE,'Есть доставка в '+country+'?',quote,[ENGINE.byId.get('international#1')!]);
    assert.equal(r.live.status,status);
  }
});
test('Ни отказ, ни цитату при обрыве нельзя засчитывать',async()=>{
  for(const claims of [[],[{text:'Один бонус равен одному рублю.', source:1}]]) {
    const client=await connectOllama('mock',async(_,init)=>Response.json(init?.body?
      {message:{content:JSON.stringify({claims})},done:true,done_reason:'length'}:{models:[{name:'mock:latest',digest:'x'}]}));
    const t=await liveQuestion(ENGINE,'За какой срок можно вернуть товар ненадлежащего качества?', 'all',client.generate);
    assert.equal(t.live.status,'incomplete');
  }
});
test('Каждая ссылка связывает фразу с её источником, включая h09',()=>{
  const rows=runHoldout().rows;
  const {item,trace}=rows.find(r=>r.item.id==='h01')!;
  for (const n of ['0','01','999','2','-1','x']) {
    const answer=trace.answer.replace('[1]','[1] ['+n+']');
    assert.equal(checkSupport(answer,trace.context).ok,false,n);
    assert.equal(gradeHoldout(item,{...trace,answer}),'answer',n);
    assert.equal(audit(variants[0].text.replace('[1]','[1] ['+n+']')).ok,false);
  }
  const both=rows.find(r=>r.item.id==='h09')!;
  const context=['ret-normal#3','ret-normal#1'].map(id=>ENGINE.byId.get(id)!);
  const answer=context.map((c,i)=>c.body.split('.')[0]+' ['+(i+1)+'].').join(' ');
  assert.equal(gradeHoldout(both.item,{...both.trace,context,refused:false,answer}),'ok',answer);
});
test('Восклицательный знак остаётся при утверждении',()=>{
  const c={...ENGINE.chunks[0],body:'Сохраните чек!',text:'Сохраните чек!'};
  const a=compose(ENGINE.bm25,'чек',[c],0).answer;
  assert.equal(a,'Сохраните чек [1]!');
  assert.equal(checkSupport(a,[c]).ok,true);
});
test('Знаменатель stop и числитель относятся к одним вызовам',()=>{
  const pair=[{id:'a',text:'ok',finish:'stop'},{id:'b',text:'ok',finish:'length'}];
  assert.equal(outcome(pair,['a','b'],()=>true).finished,'1/1');
  assert.equal(outcome(pair,['b'],()=>true).finished,'0/1');
  for(const id of ids){
    const {storage,actions}=results(id);
    const {cards,states}=limits(id);
    assert.equal(cards.all,storage.modes[0].matched+'/'+cards.calls);
    assert.equal(states.all,actions.same+'/'+states.calls);
  }
});
test('Две сноски под одним номером требуют сверки страницы',()=>{
  assert.throws(()=>pickupRows({number:2,text:'Категория  Срок хранения  Продление\nТехника  2 дня [1]  Нет\n[1] Со дня уведомления\n[1] Со дня покупки'}),/Повтор сноски/);
});
test('Пустой путь не подменяется архивом',()=>{
  for(const args of [[],[''],[' ']]) {
    const result=spawnSync(process.execPath,['labs/library/dense.ts','--live',...args]);
    assert.equal(result.status,2);
    assert.match(result.stderr.toString(),/Укажите путь/);
  }
});
test('Окно и перекрытие задаются целыми словами',()=>{
  for(const [size,overlap] of [[0,0],[2.1,1],[3,3],[3,-1],[2,0.5]])assert.throws(()=>fixedChunks(DOCS[0],size,overlap),RangeError);
});
