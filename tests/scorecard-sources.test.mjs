import {test} from 'node:test';
import assert from 'node:assert/strict';
import {secondaryRates,otherRates,usFiling,idxFiling,annualFiling,supplementStatements} from '../scripts/scorecard-sources.mjs';
import {addActivity} from '../scripts/stock-metrics.mjs';
import {collectStatements} from '../scripts/scorecard-statements.mjs';

const date='2026-12-31',end='2026-09-30',at='2027-01-01T10:00:00Z';
test('Secondary rates accept only the same date and base, never an invalid or duplicate row',async()=>{
 const twd={base:'USD',quote:'TWD',rate:32.34,date},quotes=['TWD'];
 const out=secondaryRates([twd],date,quotes);
 assert.equal(out.get('USD'),1);
 assert.equal(out.get('TWD'),32.34);
 for(const item of [{date:end},{base:'EUR'},{quote:'ZZZ'},{rate:0},{rate:'2'}])
  assert.throws(()=>secondaryRates([{...twd,...item}],date,quotes));
 assert.throws(()=>secondaryRates([twd,twd],date,['TWD','ARS']));
 await otherRates(date,['USD','TWD','USD','TWD'],async url=>{
  assert.equal(url,'https://api.frankfurter.dev/v2/rates?date=2026-12-31&base=USD&quotes=TWD');
  return new Response(JSON.stringify([twd]));
 });
});
const cik='0000000100',accn='0000000100-26-000020',fy='0000000100-26-000001';
const spot={form:'10-Q',accn,end,filed:'2026-11-01'};
const units=(...values)=>({units:{USD:values}});
function sec(){
 return {cik:100,facts:{'us-gaap':{
  Assets:units({...spot,val:5000}),StockholdersEquity:units({...spot,val:3900}),
  NetIncomeLoss:units({...spot,val:300,start:'2026-01-01'},
   {...spot,end:'2025-09-30',val:250,start:'2025-01-01'},
   {form:'10-K',accn:fy,filed:'2026-03-25',start:'2025-01-01',end:'2025-12-31',val:200})
 }}};
}
test('SEC matches the entity and filing and derives signed income without overlapping interim periods',()=>{
 const run=data=>usFiling(data,cik,'XYZ',date,at);
 const r=run(sec());
 assert.equal(r.income,250);
 assert.equal(r.cik,cik);
 assert.equal(r.annualAccession,fy);
 assert.equal(r.equity,3900);
 assert.equal(run({...sec(),cik:111}),null);
 for(const change of [
  a=>a.Assets.units.USD[0].filed='2027-02-01',
  a=>a.StockholdersEquity.units.USD[0].accn=fy,
  a=>a.NetIncomeLoss.units.USD[1].start='2025-07-01',
  a=>a.NetIncomeLoss.units.USD.pop(),
  a=>a.NetIncomeLoss.units.USD.push({...a.NetIncomeLoss.units.USD[0],val:301}),
  a=>a.PreferredStockValue=units({...spot,val:200})
 ]){
  const d=sec();change(d.facts['us-gaap']);assert.equal(run(d),null);
 }
});
test('Seoultra checks the ticker, units, consolidated source and prior interim period',()=>{
 const value=(v,day=end)=>({source_type:'filing',source_url:'https://example.org/report.pdf',loc:'p. 18',basis:'consolidated',as_of_date:day,v});
 const data={code:'ABCD',exchange:'IDX',schema:1,currency:'IDR',fy:{2025:{net_profit_attr:value(20,'2025-12-31')}},
  interim:{year:2026,period_end:end,fields:{profit_ytd:value(10),profit_ytd_prior:value(15,'2025-09-30'),equity_attr:value(50),total_assets:value(100)}}};
 const run=()=>idxFiling(data,'ABCD',date,at);
 assert.equal(run().income,15000000000);
 data.currency='USD';
 assert.equal(run().assets,100000000);
 assert.equal(idxFiling(data,'WXYZ',date,at),null);
 data.interim.fields.profit_ytd_prior.as_of_date='2025-06-30';
 assert.equal(run(),null);
});
test('The annual fallback requires a consistent 12-month report with a recent period end',()=>{
 const keys=['annualNetIncomeCommonStockholders','annualCommonStockEquity','annualTotalAssets'];
 const d={timeseries:{result:keys.map((k,i)=>({meta:{symbol:['XYZ'],type:[k]},[k]:[
  {currencyCode:'USD',periodType:'12M',asOfDate:'2025-12-31',reportedValue:{raw:[-5,100,450][i]}}]}))}};
 const run=()=>annualFiling(d,'US','XYZ',date,at);
 assert.equal(run().income,-5);
 assert.equal(run().origin,'annual');
 assert.equal(annualFiling(d,'US','XYZ','2027-03-02',at),null);
 d.timeseries.result[1][keys[1]][0].currencyCode='EUR';
 assert.equal(run(),null);
});
test('Secondary evidence is refreshed separately, stays attached to its issuer and keeps its original timestamp',async()=>{
 const s=usFiling(sec(),cik,'XYZ',date,at);
 const groups=[{market:'US',breadth:{date},rows:[{ticker:'XYZ'},{ticker:'PREF'}]}];
 const old=[{market:'US',rows:[{ticker:'XYZ',finance:{statement:s,checked:at,secondaryAt:at}}]}];
 const records=['XYZ','PREF'].map(ticker=>({market:'US',ticker,currency:'USD',financialCurrency:'USD',instrumentType:'EQUITY',marketCap:ticker==='XYZ'?12:null}));
 const clock=()=>Date.parse(at)+6000;
 const map=await collectStatements(groups,old,{clock,interval:0,get:async()=>null});
 const never=async()=>{throw Error('No requests expected.');};
 const stats=await supplementStatements(groups,records,map,old,{clock,fetcher:never,interval:0});
 assert.equal(stats.due,0);
 assert.equal(stats.retained,1);
 assert.equal(map.get('US:XYZ').statement.at,at);
 assert.equal(map.get('US:XYZ').statement.origin,'sec');
 assert.equal(map.get('US:PREF').statement,undefined);
});
test('Market activity is independent of financial ranks and requires observed volume and four closes',()=>{
 const rows=[[100,101,103,104],[4,4,4,4],[10,9,8],[13,14,14,11],[1,2,3,4]].map((path,i)=>({path,ticker:'ABCD'+i}));
 const facts=rows.map((r,i)=>({...r,market:'US',currency:'USD',instrumentType:'EQUITY',provider:'yahoo',retrievedAt:at,averageDailyVolume3Month:[100,0,30,60,null][i]}));
 const g={market:'US',currency:'USD',rows,history:[100,101,101,102].map(close=>({close}))};
 addActivity(g,facts,at);
 assert.equal(g.activity.complete,3);
 assert.equal(rows[0].activity.relative,2);
 assert.equal(rows[0].activity.up,3);
 assert.equal(rows[1].activity.volume,0);
 assert.equal(rows[1].activity.motion,0);
 assert.equal(rows[2].activity,null);
 assert.equal(rows[4].activity,null);
 assert.equal(rows[0].activity.points,87.5);
 assert.equal(rows[1].windows,undefined);
});
