// Only market fields cross this boundary. Never serialize local objects or free text.
import {readFileSync,writeFileSync,mkdirSync,lstatSync} from 'node:fs';
import {join} from 'node:path';
import {gzipSync} from 'node:zlib';
import {pathToFileURL} from 'node:url';
import {models,rules} from './forward-engine.mjs';
import {setups,setupIds} from '../quant-setups.js';
import {sessions} from '../trading-math.js';

function check(ok){if(!ok)throw Error('Invalid or inconsistent public trading data')}
const str=(s,re)=>{check(typeof s==='string'&&re.test(s));return s};
const ticker=s=>str(s,/^[A-Z0-9][A-Z0-9.-]{0,13}$/);
const date=s=>str(s,/^\d{4}-\d\d-\d\d$/);
const time=s=>str(s,/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);
const hash=s=>str(s,/^[a-f0-9]{64}$/);
const number=n=>{check(n===null||Number.isFinite(n));return n};
const select=(s,list)=>{check(list.includes(s));return s};
const map=(keys,fn)=>Object.fromEntries(keys.map(k=>[k,fn(k)]));
const stats=(o,keys)=>map(keys.split(' ').filter(k=>Object.hasOwn(o,k)),k=>number(o[k]));
const sides=['Buy','Sell','Hold'];
const labels=[...sides,'Mixed'];
const orders=['Enter','Add','Hold','Trim','Exit'];
const markets=['US','IDX'];
const reasons=['Insufficient history','Stale close','Missing chain','Invalid closing history','Under 382 sessions','Adjusted data gap','Quote only · no usable bar','Currency unverified','Venue mismatch · OTC','No history'];
const omitted=['Not a confirmed equity','Missing or stale cutoff','Under 826 sessions','Missing adjusted price','Invalid closing history','Different session calendar'];
const seven=(a,list)=>{check(Array.isArray(a)&&a.length===models.length);return a.map(v=>list?select(v,list):number(v))};
const all=[...models,...setupIds];
function period(p){
 return {start:date(p.start),end:date(p.end),...stats(p,'count blocked open thin'),
  benchmark:stats(p.benchmark,'mean median sharpe sortino exposure drawdown stress'),
  models:map(all,id=>stats(p.models[id],'excess sortino mean median beat positive drawdown sharpe active stress exposure')),
  sensitivity:map([...all,'hold'],id=>number(p.sensitivity[id]))};
}
export function project(s,f,l){
 check(s.schema===5&&s.published===l.published&&s.checkpoint===f.checkpoint&&s.saved===f.saved&&s.protocol===f.protocol);
 check(JSON.stringify(f.models)===JSON.stringify(models)&&JSON.stringify(f.rules)===JSON.stringify(rules));
 const shared={checkpoint:hash(f.checkpoint),saved:time(f.saved),protocol:hash(f.protocol)};
 const keys=new Set();
 const rows=s.rows.map(r=>{
  const market=select(r.market,markets),symbol=ticker(r.ticker),key=market+':'+symbol;
  check(r.key===key&&!keys.has(key));keys.add(key);
  const row={key,market,ticker:symbol,label:select(r.label,[...labels,'Unrated']),
    ...stats(r,'strength atr volume price rsi z vol rvol dd adx momentum trend63 surge55 rebound')};
  if(r.date)row.date=date(r.date);
  if(r.reason)row.reason=select(r.reason,reasons);
  if(r.replay===true)row.replay=true;
  if(r.votes){
   row.votes=seven(r.votes,sides);row.counts=stats(r.counts,'Buy Sell Hold');
   check(r.date===s.dates[market]&&(r.replay===true||Object.hasOwn(f.markets[market].symbols,symbol)));
  }
  return row;
 });
 const events=s.events.map(e=>({key:str(e.key,/^(US|IDX):[A-Z0-9.-]{1,14}$/),date:date(e.date),stamp:time(e.stamp),
  from:select(e.from,labels),to:select(e.to,labels),diff:e.diff.map(([id,a,b])=>[select(id,models),select(a,labels),select(b,labels)])}));
 const screener={schema:5,...shared,published:time(s.published),rows,events,dates:map(markets,k=>date(s.dates[k]))};
 const forward={...shared,started:time(f.started),baseline:date(f.baseline),models,rules,markets:map(markets,k=>{
  const m=f.markets[k];
  check(m.date===s.dates[k]&&m.covered===Object.keys(m.symbols).length&&m.covered<=m.total);
  return {date:date(m.date),...stats(m,'total covered days late skipped'),
   models:map([...models,'hold'],id=>stats(m.models[id],'net excess beat wins blocked')),
   symbols:map(Object.keys(m.symbols).map(ticker),id=>{
    const a=m.symbols[id];
    return {stamp:time(a.stamp),targets:seven(a.targets),orders:seven(a.orders,orders),
     last:seven(a.last,[...orders,'No order','Blocked','Pending']),late:a.late===true};
   })};
 })};
 const leaderboard={published:screener.published,cutoff:date(l.cutoff),...stats(l,'fee slip'),setups,
  markets:map(markets,k=>{
   const m=l.markets[k];
   return {cutoff:date(m.cutoff),...stats(m,'available count'),periods:m.periods.map(period),
    omit:map(omitted.filter(id=>Object.hasOwn(m.omit,id)),id=>number(m.omit[id]))};
  })};
 return {screener,forward,leaderboard};
}
const read=file=>{check(lstatSync(file).isFile());return JSON.parse(readFileSync(file,'utf8'))};
const reports=dir=>project(...['screener','forward','leaderboard'].map(k=>read(join(dir,k+'.json'))));
const save=(dir,obj)=>{for(const [k,v] of Object.entries(obj))writeFileSync(join(dir,k+'.json'),JSON.stringify(v))};
export function exportMarket(source,out){
 const data=reports(source),m=read(join(source,'manifest.json'));
 check(data.screener.published===(m.historyRevision||m.publishedAt));
 const equities=new Set(m.instruments.filter(i=>i.instrumentType==='EQUITY').map(i=>i.market+':'+i.ticker));
 const histories=new Map(m.histories.map(h=>[h.market+':'+h.ticker,h]));
 check(equities.size===data.screener.rows.length);
 mkdirSync(join(out,'bars'),{recursive:true});
 const index={};
 for(const r of data.screener.rows){
  check(equities.has(r.key));
  const h=histories.get(r.key),cutoff=h?.modelCutoff||h?.lastUsableClose;
  if(!cutoff){check(!r.votes);continue}
  const id=r.market+'-'+r.ticker;
  check(h.file==='history/'+id+'.json');
  let bars;
  try{bars=sessions(read(join(source,h.file)),{...h,modelCutoff:date(cutoff)})}
  catch(e){if(!r.votes&&e.message==='Invalid closing price or session order.')continue;throw e}
  index[id]=cutoff;
  writeFileSync(join(out,'bars',id+'.json'),bars.map(b=>JSON.stringify([date(b.date),...[
   b.open,b.high,b.low,b.close,b.adjusted??null,b.volume].map(number)])).join('\n')+'\n');
 }
 save(out,{...data,index});
 console.log('Market-only export',data.screener.rows.length,Object.keys(index).length);
}
// Pages consumes only the fixed three reports and typed numeric session tuples.
export function installMarket(source,dest){
 const data=reports(source),index=read(join(source,'index.json'));
 const manifest=read(join(dest,'manifest.json'));
 const names=new Map(manifest.instruments.map(i=>[i.market+':'+i.ticker,i.name]));
 const dir=join(dest,'trading-bars');
 mkdirSync(dir,{recursive:true});
 manifest.tradingHistories=[];
 for(const r of data.screener.rows){
  r.name=names.get(r.key)||r.ticker;
  const id=r.market+'-'+r.ticker;
  if(!Object.hasOwn(index,id)){check(!r.votes);continue}
  const modelCutoff=date(index[id]);
  const file=join(source,'bars',id+'.json'),info=lstatSync(file);
  check(info.isFile()&&info.size<2000000);
  const rows=readFileSync(file,'utf8').trim().split('\n').map(line=>{
   const a=JSON.parse(line);
   check(Array.isArray(a)&&a.length===7);date(a[0]);a.slice(1).forEach(number);
   return a;
  });
  check(rows.at(-1)[0]===modelCutoff&&(!r.votes||modelCutoff>=r.date));
  writeFileSync(join(dir,id+'.bin'),gzipSync(JSON.stringify(rows),{level:3}));
  manifest.tradingHistories.push({ticker:r.ticker,market:r.market,name:r.name,currency:r.market==='US'?'USD':'IDR',
   modelCutoff,chartOnly:r.reason==='Insufficient history',file:'trading-bars/'+id+'.bin'});
 }
 check(data.screener.rows.length>=7000&&manifest.tradingHistories.length>=6500);
 save(dest,{...data,manifest});
 console.log('Validated trading release',data.screener.dates,manifest.tradingHistories.length);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 installMarket('.tools/trading-feed','dist/office/data');
}
