import {test} from 'node:test';
import assert from 'node:assert/strict';
import {collectStatements,readStatement,ecbRates,validStatement,fetchStatement} from '../scripts/scorecard-statements.mjs';
import {originalReason,addFinancialScores,reviewTargets} from '../scripts/scorecard-finance.mjs';
import {addMetrics} from '../scripts/stock-metrics.mjs';
import {checkMetrics} from '../stock-tools.js';

const date='2026-12-31',end='2026-09-30',at='2026-12-31T22:00:00Z',now=Date.parse(at);
function entry(field,value,currencyCode='USD',symbol='ABC'){
 return {meta:{type:[field],symbol:[symbol]},[field]:[{periodType:field.startsWith('trailing')?'TTM':'3M',
  currencyCode,asOfDate:end,reportedValue:{raw:value}}]};
}
function payload(){
 return {timeseries:{result:[entry('trailingNetIncomeCommonStockholders',-500),
  entry('quarterlyCommonStockEquity',600),entry('quarterlyTotalAssets',1200)]}};
}
const parse=d=>readStatement(d,'US','ABC',date,at);
test('Trailing income requires a matching issuer, currency, balance sheet period and verified date',()=>{
 const s=parse(payload());
 assert.equal(s.income,-500);
 assert.equal(s.end,end);
 assert.ok(validStatement(s,'US','ABC',date,now));
 for(const [key,value] of [['currencyCode','EUR'],['asOfDate','2026-06-30'],['periodType','12M'],['asOfDate','2027-01-02'],['reportedValue',{raw:'3'}]]){
  const d=payload();
  d.timeseries.result[1].quarterlyCommonStockEquity[0][key]=value;
  assert.equal(parse(d),null);
 }
 const d=payload();
 d.timeseries.result[1].meta.symbol=['ABC.JK'];
 assert.throws(()=>parse(d));
 assert.throws(()=>readStatement(payload(),'IDX','ABCD',date,at));
 assert.equal(validStatement(s,'US','ABC',date,now-2000),false);
 assert.equal(validStatement(s,'US','ABC',date,now+31*86400000),false);
 assert.equal(validStatement(s,'US','ABC','2028-01-01',now),false);
});
test('Statement collection stops on a source restriction and never requests an invalid ticker',async()=>{
 let calls=0;
 const get=async()=>{calls++;throw Object.assign(Error('limited'),{status:429});};
 const groups=[{market:'US',breadth:{date},rows:[{ticker:'A'},{ticker:'B'},{ticker:'C'}]}];
 const status=await collectStatements(groups,[],{get,clock:()=>now,interval:0});
 assert.equal(calls,1);
 assert.equal(status.get('US:A').status,'failed');
 await assert.rejects(fetchStatement('US','OTHER?ABC',date,get));
 assert.equal(calls,1);
});
test('Retained statements keep their acquisition date. Missing periods are retried and usable screener records need no request',async()=>{
 const s=parse(payload()),groups=[{market:'US',breadth:{date},rows:[{ticker:'ABC'},{ticker:'NEW'},{ticker:'OK',profit:{}}]}];
 const previous=[{market:'US',rows:[{ticker:'ABC',finance:{statement:s}},{ticker:'NEW',finance:{status:'empty',checked:at}}]}];
 const calls=[];
 const get=async(m,t)=>{calls.push(t);return null;};
 const fresh=await collectStatements(groups,previous,{get,interval:0,clock:()=>now+4000});
 assert.equal(fresh.get('US:ABC').status,'retained');
 assert.equal(fresh.get('US:ABC').statement.at,at);
 assert.equal(calls.length,0);
 const expired=await collectStatements(groups,previous,{get,interval:0,clock:()=>now+8*86400000});
 assert.deepEqual(calls.sort(),['ABC','NEW']);
 assert.equal(expired.get('US:ABC').statement.at,at);
});
const fx='<xml xmlns="http://www.ecb.int/vocabulary/2002-08-01/eurofxref">European Central Bank<Cube time="2026-12-31"><Cube currency="USD" rate="1.2"/><Cube currency="CAD" rate="1.5"/></Cube></xml>';
test('ECB reference rates stay anchored to their exact dates',()=>{
 const m=ecbRates(fx);
 assert.equal(m.get(date).get('EUR'),1);
 assert.equal(m.get(date).get('CAD'),1.5);
 assert.equal(m.get('2026-12-30'),undefined);
 assert.throws(()=>ecbRates(fx.replace('USD','CAD')));
 assert.throws(()=>ecbRates(fx.replace('1.2','0')));
});
function report(rates=ecbRates(fx),setup){
 const rows=[],facts=[],quotes={},statements=new Map();
 for(const [ticker,epsTtm,bookValue,financialCurrency] of [['POS',5,10,'USD'],['LOSS',-2,10,'USD'],['ZERO',0,2,'USD'],['RATE',1,2,'CAD'],['RED',1,-2,'USD'],['DEBT',-1,-1,'USD'],['MISS',null,1,'USD']]){
  const pe=epsTtm>0&&financialCurrency==='USD'?20/epsTtm:null;
  const row={ticker,pe,path:[19,21,22,20,18,20],returns:[[4,6],null,null]};
  rows.push(row);
  const f={ticker,market:'US',instrumentType:'EQUITY',currency:'USD',financialCurrency,provider:'yahoo',retrievedAt:at,
   marketCap:10000,capitalizationRetrievedAt:at,epsTtm,bookValue};
  facts.push(f);
  quotes['us:'+ticker]={quote:{...f,symbol:ticker,marketDate:date,price:20,history:[],change:null,realtimeVerified:false,timestamp:at}};
  if(['RATE','DEBT','RED'].includes(ticker)){
   const statement={...parse(payload()),symbol:ticker,currency:financialCurrency,equity:ticker==='RATE'?1000:-20,income:ticker==='RED'?500:-500};
   statements.set('US:'+ticker,{statement,status:'collected'});
  }
 }
 setup?.({rows,facts,quotes,statements});
 const g=addMetrics({rows,market:'US',currency:'USD',breadth:{date}},facts,at);
 return addFinancialScores(g,facts,quotes,at,new Map(),statements,rates,now);
}
test('Signed earnings yield retains genuine losses and zero, with no imputation or edits to the original model',()=>{
 const g=report(),[pos,loss,zero,foreign,red,debt,miss]=g.rows;
 checkMetrics(g,at);
 assert.equal(loss.finance.yield,-10);
 assert.equal(zero.finance.yield,0);
 assert.equal(loss.windows[0].score,null);
 assert.ok(loss.yieldRank<zero.yieldRank&&zero.yieldRank<pos.yieldRank);
 assert.equal(miss.windows[0].expanded,null);
 assert.ok(Number.isFinite(miss.windows[0].price));
 assert.equal(g.metrics.scans[0].full,1);
 assert.deepEqual(g.financials.full,[6,0,0]);
 assert.equal(foreign.finance.yield,-4);
 assert.equal(foreign.finance.quality,-50);
 assert.equal(red.finance.basis,'assets');
 assert.equal(red.profitRank,100);
 assert.equal(debt.profitRank,0);
 assert.equal(g.financials.assets,2);
 assert.equal(g.financials.equity,4);
 assert.equal(originalReason({epsTtm:3,financialCurrency:'USD',bookValue:2},'USD',null),'close');
});
test('A missing reference rate preserves profitability but withholds yield and the full score',()=>{
 const g=report(new Map()),r=g.rows[3];
 checkMetrics(g,at);
 assert.equal(r.finance.gap,'fx');
 assert.equal(r.finance.quality,-50);
 assert.equal(r.finance.yield,null);
 assert.equal(r.windows[0].expanded,null);
});
test('An altered period, yield, coverage count or aggregate is rejected',()=>{
 for(const mutate of [g=>g.financials.full[0]++,g=>g.rows[3].finance.statement.end='2027-05-01',
  g=>g.rows[3].finance.fx.from=3,g=>g.rows[1].finance.yield=0,g=>g.rows[1].windows[0].expanded=91]){
  const g=report();
  mutate(g);
  assert.throws(()=>checkMetrics(g,at));
 }
});
test('Extreme signed EPS requires matching totals even when per-share data appears complete',async()=>{
 const suspect=({facts,rows,quotes})=>{
  facts[0].epsTtm=200;
  rows[0].pe=.1;
  facts[1].epsTtm=-201;
  assert.deepEqual([...reviewTargets([{market:'US',currency:'USD',breadth:{date},rows:[
   {ticker:'POS',profit:{eps:200}},{ticker:'LOSS',profit:{eps:-201}},{ticker:'ZERO',profit:{eps:0}}
  ]}],quotes,at,new Map())],['US:POS','US:LOSS']);
 };
 const g=report(undefined,suspect);
 checkMetrics(g,at);
 const [first,second]=g.rows;
 assert.equal(g.financials.reviewed,2);
 assert.ok(Number.isFinite(first.windows[0].score));
 for(const r of [first,second]){
  assert.equal(r.finance.review,true);
  assert.equal(r.windows[0].expanded,null);
  assert.equal(r.yieldRank,null);
  assert.equal(r.profitRank,null);
 }
 const answers=await collectStatements([{market:'US',breadth:{date},rows:[first,second]}],[],{
  get:async()=>({...parse(payload()),symbol:'POS'}),clock:()=>now,interval:0,review:new Set(['US:POS'])
 });
 assert.deepEqual([...answers.keys()],['US:POS']);
 const checked=report(undefined,inputs=>{
  suspect(inputs);
  inputs.statements.set('US:POS',answers.get('US:POS'));
 });
 checkMetrics(checked,at);
 const pos=checked.rows[0];
 assert.equal(pos.finance.signConflict,true);
 assert.equal(pos.finance.yield,-5);
 assert.equal(pos.finance.quality,-83.333333);
 assert.ok(Number.isFinite(pos.windows[0].expanded));
});
