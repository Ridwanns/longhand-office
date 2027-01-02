import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {checkRecords,freezeSelection,measureRecord,horizons} from '../signal-performance.js';
import {validateMarketHistories} from '../market-history-contract.js';
import {validDate} from '../quant-contract.js';
import {verifyScan} from '../market-scan.js';

const seed=new URL('../sources/signal-replays.json',import.meta.url);
const reference=async()=>JSON.parse(await readFile(seed,'utf8'));
const id=r=>r.market+r.date;
export async function priorHistory(){
 const response=await fetch('https://ridwanns.github.io/longhand-office/data/signal-history.json',{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(60000)});
 if(response.status===404)return [];
 if(!response.ok)throw Error('Unable to retain the earlier signal archive');
 const buffers=[];
 let size=0;
 for await(const part of response.body){
  size+=part.length;
  if(size>90000000)throw Error('Oversized signal archive');
  buffers.push(part);
 }
 const data=JSON.parse(Buffer.concat(buffers));
 if(data.version!==1||!(Date.parse(data.at)<=Date.now()))throw Error('Unknown or future archive');
 return checkRecords(data.records,data.at);
}
export async function updateLedger(scan,previous,loadPrices,calendars={}){
 const {version,records:base}=await reference();
 if(version!==1)throw Error('Unsupported replay protocol');
 checkRecords(base,scan.at);
 checkRecords(previous,scan.at);
 const records=new Map(base.map(r=>[id(r),r]));
 for(const r of previous){
  if(r.kind==='forward'){
   if(records.has(id(r)))throw Error('Forward record conflicts with replay');
   records.set(id(r),structuredClone(r));
  }
  else{
   const original=records.get(id(r));
   if(!original||JSON.stringify({...original,points:{}})!==JSON.stringify({...r,points:{}}))throw Error('Replay inputs changed');
   for(const [h,p] of Object.entries(original.points)){
    if(JSON.stringify(p)!==JSON.stringify(r.points[h]))throw Error('Replay outcome changed');
   }
   original.points={...r.points};
  }
 }
 const out=[];
 for(const g of scan.groups){
  const rows=[...records.values()].filter(r=>r.market===g.market).sort((a,b)=>a.date.localeCompare(b.date));
  if(rows.at(-1)?.date>g.breadth.date)throw Error('Signal date regression');
  // First publication wins. A correction to an old close must never
  // silently rewrite its selection, even when the company list changes.
  if(!records.has(g.market+g.breadth.date))rows.push(freezeSelection(g,scan.at,'forward'));
  const retained=[...rows.filter(r=>r.kind==='replay'),...rows.filter(r=>r.kind==='forward').slice(-100)];
  const history=calendars[g.market]||g.history;
  const due=retained.filter(r=>{
   if(r.day>=g.breadth.date||history[0].date>(r.entry||r.day))return false;
   const first=history.findIndex(p=>p.date>r.day);
   if(first<0||r.entry&&r.entry!==history[first].date)throw Error('Conflicting entry dates');
   r.entry=history[first].date;
   for(const [h,p] of Object.entries(r.points)){
    if(history[first+Number(h)]?.date!==p.exit)throw Error('Conflicting exit dates');
   }
   return horizons.some(h=>!r.points[h]&&history[first+h]);
  });
  if(due.length){
   const names=new Set(due.flatMap(r=>r.members.map(a=>g.market+'-'+a[0])));
   const prices=await loadPrices(names,g);
   if(prices)for(const record of due)measureRecord(record,history,prices,scan.at);
  }
  out.push(...retained);
 }
 return {version:1,at:scan.at,records:checkRecords(out,scan.at)};
}
export async function publishLedger(dir,scan,previous){
 verifyScan(scan);
 const screen=JSON.parse(await readFile(join(dir,'screener.json'),'utf8'));
 const series=JSON.parse(await readFile(join(dir,'market-history.json'),'utf8'));
 validateMarketHistories(series);
 const calendars={};
 for(const g of scan.groups){
  const quote=series.entries.find(e=>e.category==='macro'&&e.symbol===g.index)?.quote;
  if(!(Date.parse(quote?.retrievedAt)<=Date.parse(scan.at)))throw Error('Missing dated index history');
  const history=quote.history.filter(p=>p.date<=g.breadth.date).slice(-150);
  if(!g.history.every((p,i)=>p.date===history.at(i-g.history.length)?.date&&p.close===history.at(i-g.history.length).close))throw Error('Mismatched signal calendar');
  calendars[g.market]=history;
 }
 const ledger=await updateLedger(scan,previous,async(names,g)=>{
  const prices=new Map();
  // Wait for a matching end-of-day feed. Stale snapshots do not record exits.
  if(screen.dates?.[g.market]!==g.breadth.date||!(Date.parse(screen.published)<=Date.parse(scan.at)))return null;
  for(const name of names){
   const bytes=await readFile(join(dir,'trading-bars',name+'.bin')).catch(err=>{
    if(err.code!=='ENOENT')throw err;
   });
   if(!bytes)continue;
   const tuples=JSON.parse(gunzipSync(bytes,{maxOutputLength:2000000})).slice(-150);
   if(!tuples.every((t,i)=>Array.isArray(t)&&t.length===7&&validDate(t[0])&&(!i||t[0]>tuples[i-1][0])))throw Error('Invalid trading bar dates');
   if(tuples.at(-1)?.[0]>g.breadth.date)throw Error('Future trading observation');
   prices.set(name,new Map(tuples.map(t=>[t[0],t])));
  }
  return prices;
 },calendars);
 await writeFile(join(dir,'signal-history.json'),JSON.stringify(ledger));
 console.log('Signal archive',ledger.records.length,'dated cohorts');
}
