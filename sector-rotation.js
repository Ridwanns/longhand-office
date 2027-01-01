import {validDate} from './quant-contract.js';
import {materialGap} from './quant-history.js';

const sectors=new Set(['Basic Materials','Communication Services','Consumer Cyclical','Consumer Defensive',
 'Energy','Financial Services','Healthcare','Industrials','Real Estate','Technology','Utilities']);
const finite=Number.isFinite;
const positive=x=>finite(x)&&x>0;
const rounded=x=>finite(x)?+x.toFixed(7):null;

// The scan calendar has already been matched to the stock's consecutive adjusted
// path. Verify the additional date needed to move a window back one session.
export function sectorBenchmark(market,history,h){
 if(history.length!==h+1||!history.every((p,j)=>validDate(p?.date)&&positive(p.close)&&
  (!j||p.date>history[j-1].date&&!materialGap(market,history[j-1].date,p.date))))return null;
 const change=100*(history.at(-1).close/history[0].close-1);
 return finite(change)?change:null;
}

export function checkSectors(g){
 if(g.sectors===undefined)return; // Publications before sector membership was added.
 const meta=g.sectors;
 if(!meta||meta.source!=='Yahoo Finance equity screener'||!validDate(meta.asOf)||
    meta.reference!==g.history.at(-2)?.date||
    meta.covered!==g.rows.filter(r=>sectors.has(r.sector)).length||
    g.rows.some(r=>r.sector!==null&&!sectors.has(r.sector)||
      r.sectorPrior60!==undefined&&(!r.sector||!finite(r.sectorPrior60)||!r.returns[2])))
  throw Error('Invalid sector membership or reference date.');
}

// A current observation counts even if the previous window is unavailable.
// The change in relative strength is computed only on the intersection.
export function sectorRotation(group,i){
 const h=[5,20,60][i];
 if(!h||!group.rows||!group.history)return [];
 const benchmark=sectorBenchmark(group.market,group.history.slice(-h-2,-1),h);
 const groups=new Map();
 for(const r of group.rows){
  const sector=r.sector;
  if(!sectors.has(sector))continue;
  if(!groups.has(sector))groups.set(sector,{sector,total:0,count:0,above:0,change:0,spread:0,paired:0,pairedSpread:0,previous:0});
  const s=groups.get(sector);
  s.total++;
  const [change,spread]=r.returns[i]||[];
  if(!finite(change)||!finite(spread))continue;
  s.count++;
  s.change+=change;
  s.spread+=spread;
  if(spread>0)s.above++;
  let prior=null;
  if(h===60){
   if(group.sectors?.reference===group.history.at(-2)?.date)prior=r.sectorPrior60;
  }else if(finite(benchmark)&&r.path.length>=h+2&&r.path.slice(-h-2,-1).every(positive)){
   prior=rounded(100*(r.path.at(-2)/r.path.at(-h-2)-1)-benchmark);
  }
  if(!finite(prior))continue;
  s.paired++;
  s.pairedSpread+=spread;
  s.previous+=prior;
 }
 return [...groups.values()].map(s=>({
  ...s,change:rounded(s.change/s.count),spread:rounded(s.spread/s.count),
  pairedSpread:rounded(s.pairedSpread/s.paired),previous:rounded(s.previous/s.paired),
  delta:rounded((s.pairedSpread-s.previous)/s.paired)
 })).sort((a,b)=>(b.spread??-Infinity)-(a.spread??-Infinity)||a.sector.localeCompare(b.sector));
}
