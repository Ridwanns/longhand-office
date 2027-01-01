import {readFileSync} from 'node:fs';
import {checkSectors,sectorBenchmark} from '../sector-rotation.js';

const directory=JSON.parse(readFileSync(new URL('../sources/market-sectors.json',import.meta.url),'utf8'));

// Keep every letter and digit of the name, including company suffixes.
// A different spelling or alias stays unclassified, even with the same ticker.
const nameKey=x=>typeof x==='string'?x.normalize('NFC').toUpperCase().replace(/[\p{P}\s]/gu,''):'';

// The publication has room for 61 closes. Recover the preceding 60-session
// spread only from an immediately preceding publication, or its dated copy.
function previousWindow(group,prior){
 const {history,market}=group,old=prior?.history;
 if(prior?.market!==market||group.currency!==prior.currency||group.index!==prior.index||
    history.length!==61||!Array.isArray(old)||!Array.isArray(prior.rows))return;
 const benchmark=sectorBenchmark(market,old,60);
 if(!Number.isFinite(benchmark))return;
 const repeat=old.at(-1).date===history.at(-1).date;
 if(repeat&&prior.sectors?.reference!==history.at(-2).date)return;
 const overlap=repeat?old:old.slice(1);
 if(!overlap.every((p,j)=>p.date===history[j].date))return;
 const map=new Map(prior.rows.map(r=>[r?.ticker,r]));
 if(map.size!==prior.rows.length)return;
 return row=>{
  const prev=map.get(row.ticker);
  if(nameKey(prev?.name)!==nameKey(row.name)||prev.sector!==undefined&&prev.sector!==row.sector)return;
  if(repeat)return prev.sectorPrior60;
  const path=prev.path;
  if(!Array.isArray(path)||path.length!==61||!path.every(v=>Number.isFinite(v)&&v>0)||path.at(-1)!==100)return;
  return +(100*(path.at(-1)/path[0]-1)-benchmark).toFixed(7);
 };
}

export function addSectors(group,instruments,prior){
 const {market,currency,history}=group;
 const listings=instruments&&new Map(instruments.filter(x=>x.market===market&&x.instrumentType==='EQUITY'&&
  x.currency===currency).map(x=>[x.ticker,x]));
 const previous=previousWindow(group,prior);
 const meta={source:directory.source,asOf:directory.asOf,reference:history.at(-2).date,covered:0};
 for(const r of group.rows){
  r.sector=null;
  delete r.sectorPrior60;
  const listing=listings?.get(r.ticker),symbol=listings?listing?.sourceSymbol:market==='IDX'?r.ticker+'.JK':r.ticker;
  if(typeof symbol!=='string'||
    (market==='IDX'?symbol!==r.ticker+'.JK':symbol.replaceAll('.','-')!==r.ticker))continue;
  const entry=directory[market][symbol],name=nameKey(r.name);
  if(!name||!entry||nameKey(entry[1])!==name||listing&&nameKey(listing.name)!==name)continue;
  r.sector=entry[0];
  meta.covered++;
  const spread=r.returns[2]&&previous?.(r);
  if(Number.isFinite(spread))r.sectorPrior60=spread;
 }
 group.sectors=meta;
 checkSectors(group);
 return group;
}
