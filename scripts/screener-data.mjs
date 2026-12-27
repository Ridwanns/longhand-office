import {readFile,writeFile,rename,access,unlink} from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {models,nextOrder,rules,settle} from './forward-engine.mjs';
import {setupSeries,setupIds} from '../quant-setups.js';
import {sessions,indicators,forecasts,target} from '../trading-math.js';
import {names,consensus,changes} from '../screener-model.js';
const json=async path=>JSON.parse(await readFile(path,'utf8'));
const round=v=>Number.isFinite(v)?+v.toFixed(4):null;

// A Windows sync client may briefly hold the destination open. Never remove
// the last good report to make room, even when retries are exhausted.
export async function writeScreener(file,content,replace=rename,wait=delay){
 const temp=file+'.'+randomUUID()+'.tmp';
 try{
  await writeFile(temp,content);
  for(let attempt=0;;attempt++){
   try{await replace(temp,file);return}
   catch(error){
    if(attempt>=6||!['EPERM','EBUSY','EACCES'].includes(error.code))throw error;
    await wait(100*2**attempt);
   }
  }
 }finally{
  await unlink(temp).catch(error=>{if(error.code!=='ENOENT')throw error});
 }
}

// Listings outside the locked cohort use a separate historical simulation.
// Rebuild from observed bars only, without a forced final liquidation.
export function replayOrders(bars){
 if(bars.length<382||bars.some(b=>!Number.isFinite(b.adjusted)||b.adjusted<=0))return null;
 const signals=forecasts(bars),start=Math.max(381,bars.length-253);
 const cost=(rules.feeBp+rules.slippageBp)/10000;
 const paper={date:bars[start].date,steps:[],targets:{hold:1},accounts:{}};
 for(const k of [...models,'hold'])paper.accounts[k]={weight:0,value:1,blocked:0,fills:0};
 for(let i=start;i<bars.length;i++){
  if(i>start)settle(paper,bars[i],bars[i].adjusted/bars[i-1].adjusted,true,0);
  for(const k of models)paper.targets[k]=target(signals[i],k,cost);
 }
 return models.map(k=>nextOrder(paper.accounts[k].weight,paper.targets[k]));
}

export function updateSignals(old,rows,stamp){
 const latest=new Map((old?.latest||[]).map(r=>[r.key,r])),events=[];
 for(const row of rows){
  if(!row.votes)continue;
  const previous=latest.get(row.key);
  if(previous&&previous.date>=row.date)continue;
  const event=changes(previous,row);
  if(event)events.push({...event,stamp});
  latest.set(row.key,{key:row.key,date:row.date,votes:row.votes,label:row.label});
 }
 const history=events.concat(old?.events||[]);
 const dates=new Set([...new Set(history.map(e=>e.date))].sort().reverse().slice(0,30));
 return {latest:[...latest.values()],events:history.filter(e=>dates.has(e.date))};
}
export async function publishScreener(root,base,m){
 const path=join(root,'.forward-test','screener.json');
 const f=await json(join(root,'.pages-data','forward.json'));
 if(JSON.stringify(f.models)!==JSON.stringify(names))throw Error('Signal protocol mismatch');
 let old;
 try{old=await json(path)}catch(e){if(e.code!=='ENOENT')throw e}
 if(old&&old.protocol!==f.protocol)throw Error('Screen requires a different signal baseline');
 if(old&&old.saved>f.saved)throw Error('Forward checkpoint moved backwards');
 let screen=old;
 if(!old||old.schema!==5||old.checkpoint!==f.checkpoint||old.published!==(m.historyRevision||m.publishedAt)){
  const frozen=JSON.parse(gunzipSync(await readFile(join(root,'.forward-test','seed.gz'))));
  const equities=new Map(m.instruments.filter(i=>i.instrumentType==='EQUITY').map(i=>[i.market+':'+i.ticker,i]));
  const rows=[];
  for(const e of m.histories){
   const key=e.market+':'+e.ticker;
   if(!equities.has(key))continue;
   const market=f.markets[e.market],date=market.date,stock=market.symbols[e.ticker];
   const row={key,market:e.market,ticker:e.ticker,name:e.name||e.ticker,date,label:'Unrated',strength:0};
   rows.push(row);
   if(!e.modelCutoff||e.modelCutoff<date||(!stock&&Object.hasOwn(frozen[e.market],e.ticker))){
    row.reason=!e.modelCutoff?'Insufficient history':e.modelCutoff<date?'Stale close':'Missing chain';continue;
   }
   let bars;
   try{bars=sessions(await json(join(base,e.file)),e).filter(b=>b.date<=date)}
   catch(error){
    if(error.message!=='Invalid closing price or session order.')throw error;
    row.reason='Invalid closing history';continue;
   }
   const last=bars.at(-1);
   if(last?.date!==date)continue;
   const orders=stock?stock.orders:replayOrders(bars);
   if(!orders){row.reason=bars.length<382?'Under 382 sessions':'Adjusted data gap';continue}
   const today=setupSeries(bars)?.at(-1);
   if(today&&last.volume>0){
    for(const id of setupIds)if(today[id].fresh)row[id]=round(today[id].score);
   }
   if(!stock)row.replay=true;
   const values=indicators(bars).at(-1),score=consensus(orders);
   if(!score)throw Error('Unrecognized model vote');
   Object.assign(row,score,{atr:round(values.atr),volume:last.volume,price:round(last.close),rsi:round(values.rsi),z:round(values.zscore),
    vol:round(values.rv),rvol:round(values.rvol),dd:round(values.dd63),adx:round(values.adx),
    momentum:bars.length>63?round(100*(last.adjusted/bars.at(-64).adjusted-1)):null});
  }
  const covered=new Set(rows.map(r=>r.key));
  for(const [key,i] of equities){
   if(!covered.has(key))rows.push({key,market:i.market,ticker:i.ticker,name:i.name||i.ticker,label:'Unrated',strength:0,reason:i.historyIssue||'No history'});
  }
  screen={schema:5,protocol:f.protocol,checkpoint:f.checkpoint,saved:f.saved,published:m.historyRevision||m.publishedAt,rows,
   dates:{US:f.markets.US.date,IDX:f.markets.IDX.date},...updateSignals(old,rows,f.saved)};
 }
 const {latest,...report}=screen;
 for(const file of [path,join(root,'dist','office','data','screener.json')]){
  try{await access(join(file,'..'))}catch{continue}
  await writeScreener(file,JSON.stringify(file===path?screen:report));
 }
 console.log('Signal screener',screen.rows.length,'equities',screen.rows.filter(r=>r.votes).length,'rated');
}
