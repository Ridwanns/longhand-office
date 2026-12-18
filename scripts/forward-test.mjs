import {readFile,writeFile,rename,readdir,mkdir,access} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
import {join} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {sessions} from '../trading-math.js';
import {enroll,signal,settle,summarize,models,rules,nextOrder} from './forward-engine.mjs';
import {withSnapshotLock,withVerifiedHistories} from './pages-snapshot.mjs';

const root=fileURLToPath(new URL('../',import.meta.url)),dir=join(root,'.forward-test');
const hash=data=>createHash('sha256').update(data).digest('hex');
const protocol=hash((await Promise.all(['trading-math.js','scripts/forward-engine.mjs','scripts/forward-test.mjs']
 .map(async f=>(await readFile(join(root,f),'utf8')).replaceAll('\r\n','\n')))).join('\n'));
const exists=async path=>access(path).then(()=>true,e=>{if(e.code==='ENOENT')return false;throw e});
const read=async file=>JSON.parse(await readFile(file,'utf8'));
async function atomic(file,data){
 const temp=file+'.'+randomUUID()+'.tmp';
 await writeFile(temp,data,{flag:'wx'});await rename(temp,file);
}
export function beforeOpen(market,date,when){
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:market==='US'?'America/New_York':'Asia/Jakarta',
  year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(when)).map(p=>[p.type,p.value]));
 return parts.year+'-'+parts.month+'-'+parts.day+' '+parts.hour+':'+parts.minute<date+(market==='US'?' 09:30':' 09:00');
}
const valid=b=>Number.isFinite(b.adjusted)&&b.adjusted>0;
const load=async (base,e)=>sessions(await read(join(base,e.file)),e);
async function initialize(base,m){
 const equity=new Set(m.instruments.filter(e=>e.instrumentType==='EQUITY').map(e=>e.market+':'+e.ticker));
 const markets={},seeds={};
 for(const market of ['US','IDX']){
  const stocks={};
  seeds[market]={};
  for(const e of m.histories){
   if(e.market!==market||!equity.has(market+':'+e.ticker)||e.modelCutoff!==m.cutoff)continue;
   const bars=await load(base,e);
   if(bars.length<382||!bars.every(valid))continue;
   seeds[market][e.ticker]=bars.map(b=>b.adjusted);
   stocks[e.ticker]=enroll(bars);
  }
  if(!Object.keys(stocks).length)throw Error('No starters for '+market);
  markets[market]={date:m.cutoff,stocks,calendar:[],skipped:0};
 }
 const archive=gzipSync(JSON.stringify(seeds)),seed=hash(archive);
 await atomic(join(dir,'seed.gz'),archive);
 const started=new Date().toISOString();
 for(const market of Object.values(markets)){
  market.stamp=started;
  for(const s of Object.values(market.stocks))s.stamp=started;
 }
 return {protocol,seed,started,baseline:m.cutoff,markets};
}
export function advanceMarket(market,state,series,seeds,stamp){
 // A majority calendar prevents a lone bad timestamp advancing the market.
 const stocks=state.stocks,dates=new Map();
 for(const ticker of Object.keys(stocks)){
  for(const b of series[ticker]||[])if(b.date>state.date)dates.set(b.date,(dates.get(b.date)||0)+1);
 }
 const fresh=[...dates].filter(([,n])=>n>Object.keys(stocks).length/2).map(([d])=>d).sort();
 const was=state.date;
 for(const date of fresh){
  if(date>stamp.slice(0,10))throw Error('Future bar');
  const eligible=beforeOpen(market,date,state.stamp);
  const execute=date===fresh[0]&&eligible;
  if(!execute)state.skipped++;
  state.calendar.push({date,execute,scored:eligible||state.calendar.at(-1)?.scored||false});
  state.date=date;
 }
 let changed=!!fresh.length;
 for(const [ticker,stock] of Object.entries(stocks)){
  const bars=series[ticker];
  if(!bars||stock.date===state.date)continue;
  const i=bars.findIndex(b=>b.date===stock.date);
  const pending=state.calendar.slice(stock.steps.length);
  // Quarantine broken chains. A late series catches up using only the first
  // precommitted order. It does not inherit targets for missed sessions.
  if(i<0||!valid(bars[i])||!pending.every((s,j)=>bars[i+j+1]?.date===s.date&&valid(bars[i+j+1])))continue;
  const isLate=stock.date!==was;
  let scored=state.calendar.slice(0,stock.steps.length).filter(d=>d.scored).length;
  for(const [j,day] of pending.entries()){
   if(day.scored)scored++;
   const bar=bars[i+j+1];
   settle(stock,bar,bar.adjusted/bars[i+j].adjusted,day.execute&&j===0&&beforeOpen(market,day.date,stock.stamp||state.stamp),scored);
  }
  const history=seeds[ticker].map(adjusted=>({adjusted}));
  for(const [date,ratio] of stock.steps)history.push({date,adjusted:history.at(-1).adjusted*ratio});
  stock.targets=signal(history);stock.stamp=stamp;
  if(isLate)stock.late=true;
  changed=true;
 }
 if(fresh.length)state.stamp=stamp;
 return changed;
}
export function report(state,checkpoint){
 const markets={};
 for(const [name,m] of Object.entries(state.markets)){
  const symbols={};
  for(const [ticker,s] of Object.entries(m.stocks)){
   if(s.date!==m.date)continue;
   symbols[ticker]={stamp:s.stamp,targets:models.map(k=>s.targets[k]),orders:models.map(k=>nextOrder(s.accounts[k].weight,s.targets[k])),
    last:models.map(k=>s.accounts[k].last||'Pending'),late:!!s.late};
  }
  markets[name]={date:m.date,total:Object.keys(m.stocks).length,covered:Object.keys(symbols).length,
   days:m.calendar.filter(d=>d.scored).length,late:Object.values(symbols).filter(s=>s.late).length,skipped:m.skipped,models:summarize(m.stocks,m.date),symbols};
 }
 return {saved:state.saved,started:state.started,baseline:state.baseline,protocol,checkpoint,rules,models,markets};
}
export async function publishForward(base,m,{init=false}={}){
 if(!await exists(dir)&&!init)return;
 await mkdir(dir,{recursive:true});
 const logs=(await readdir(dir)).filter(f=>/^\d{8}-[a-f0-9]{64}\.gz$/.test(f)).sort();
 const last=logs.at(-1);
 let state,changed=false,checkpoint;
 if(!last){
  if(!init||await exists(join(dir,'seed.gz')))throw Error('Forward ledger missing. Refusing to reset.');
  state=await initialize(base,m);changed=true;
 }else{
  const bytes=await readFile(join(dir,last));
  checkpoint=hash(bytes);
  if(!last.endsWith(checkpoint+'.gz')||Number(last.slice(0,8))!==logs.length)throw Error('Invalid forward ledger');
  state=JSON.parse(gunzipSync(bytes));
  if(state.parent!==(logs.length>1?logs.at(-2).slice(9,-3):null))throw Error('Checkpoint chain mismatch');
  if(state.protocol!==protocol)throw Error('Forward rules changed. Start a separate experiment.');
  const archive=await readFile(join(dir,'seed.gz'));
  if(hash(archive)!==state.seed)throw Error('Seed changed');
  const seeds=JSON.parse(gunzipSync(archive));
  for(const [name,market] of Object.entries(state.markets)){
   const series={};
   for(const e of m.histories){
    if(e.market!==name||!Object.hasOwn(market.stocks,e.ticker)||!e.modelCutoff||e.modelCutoff<=market.stocks[e.ticker].date||e.modelCutoff>m.cutoff)continue;
    series[e.ticker]=await load(base,e);
   }
   const stamp=new Date().toISOString();
   if(advanceMarket(name,market,series,seeds[name],stamp))changed=true;
  }
 }
 if(changed){
  // A target cannot take effect before the full batch was computed.
  const finished=new Date().toISOString();
  for(const market of Object.values(state.markets)){
   for(const s of Object.values(market.stocks))if(!state.saved||s.stamp>state.saved)s.stamp=finished;
   if(!state.saved||market.stamp>state.saved)market.stamp=finished;
  }
  state.saved=finished;
  state.parent=checkpoint||null;state.published=m.publishedAt;
  const bytes=gzipSync(JSON.stringify(state));checkpoint=hash(bytes);
  await atomic(join(dir,String(logs.length+1).padStart(8,'0')+'-'+checkpoint+'.gz'),bytes);
 }
 const payload=JSON.stringify(report(state,checkpoint));
 for(const path of [join(root,'.pages-data'),join(root,'dist','office','data')]){
  if(await exists(path))await atomic(join(path,'forward.json'),payload);
 }
 console.log('Forward test',changed?'saved':'unchanged',checkpoint.slice(0,12),Object.entries(state.markets).map(([k,v])=>[k,v.date,Object.keys(v.stocks).length]));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const input=join(root,'.pages-data');
 await withSnapshotLock(root,async()=>{
  const manifest=await read(join(input,'manifest.json'));
  await withVerifiedHistories(input,manifest,base=>publishForward(base,manifest,{init:process.argv.includes('--init')}));
 });
}
