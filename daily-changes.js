import {validDate} from './quant-contract.js';

const finite=Number.isFinite;
const points=x=>finite(x)&&x>=0&&x<=100;
const bounded=rows=>Array.isArray(rows)&&rows.length>0&&rows.length<=15000;
const sameMarket=(group,other)=>other?.market===group.market&&other.index===group.index&&other.currency===group.currency&&
 (group.market==='US'?group.index==='^GSPC'&&group.currency==='USD':
  group.market==='IDX'&&group.index==='^JKSE'&&group.currency==='IDR');

function validSession(group){
 const {history,breadth}=group;
 return Array.isArray(history)&&history.length>=2&&history.length<=61&&
  history.at(-1)?.date===breadth?.date&&history.at(-2)?.date===breadth?.reference&&
  history.every((p,i)=>validDate(p?.date)&&finite(p.close)&&p.close>0&&(!i||p.date>history[i-1].date));
}

// Only the published Earnings yield model can supply a baseline. Do not infer
// yesterday's factors from today's prices, company reports or peer group.
function snapshot(group){
 const {market,index,currency,breadth,financials,rows}=group;
 if(financials?.version!==1||!bounded(rows)||rows.length!==breadth.universe||
    rows.length!==financials.checked)return null;
 const scores=[];
 for(const r of rows){
  if(!Array.isArray(r?.windows)||r.windows.length!==3)return null;
  const row=[r.ticker];
  for(const w of r.windows){
   if(w===null){row.push(null);continue;}
   const factors=[w?.momentum,w?.stability,r.yieldRank,r.profitRank];
   const expected=factors.every(points)?+(factors.reduce((a,b)=>a+b,0)/4).toFixed(2):null;
   if(w?.expanded!==expected)return null;
   row.push(w.expanded);
  }
  scores.push(row);
 }
 return {version:1,market,index,currency,date:breadth.date,universe:rows.length,full:financials.full,rows:scores};
}

// Validate both freshly collected scores and a compact baseline from a repeat
// publication. Retain delisted IDX peers for their original percentile ranks.
function baseline(group,prior){
 if(prior?.version!==1||!sameMarket(group,prior)||!validSession(group)||prior.date!==group.breadth.reference||
    !bounded(prior.rows)||prior.universe!==prior.rows.length||!Array.isArray(prior.full)||prior.full.length!==3)return null;
 const us=group.market==='US',pattern=us?/^[A-Z]{1,6}(?:-[A-Z]{1,3})?$/:/^[A-Z]{4}$/;
 const seen=new Set(),full=[0,0,0];
 for(const row of prior.rows){
  if(!Array.isArray(row)||row.length!==4||typeof row[0]!=='string'||!pattern.test(row[0])||seen.has(row[0]))return null;
  seen.add(row[0]);
  for(let i=0;i<3;i++){
   const value=row[i+1];
   if(value===null)continue;
   if(!points(value))return null;
   full[i]++;
  }
 }
 if(full.some((n,i)=>n!==prior.full[i]))return null;
 if(us&&(seen.size!==group.rows.length||group.rows.some(r=>!seen.has(r.ticker))))return null;
 return prior;
}

export function attachPrevious(group,priorGroup){
 let previous=null;
 if(sameMarket(group,priorGroup)&&validSession(priorGroup)){
  const date=priorGroup.breadth.date;
  const source=date===group.breadth.date?priorGroup.previous:
   date===group.breadth.reference?snapshot(priorGroup):null;
  const ok=baseline(group,source);
  if(ok){
   const {version,market,index,currency,date,universe,full,rows}=ok;
   previous={version,market,index,currency,date,universe,full:[...full],rows:rows.map(row=>[...row])};
  }
 }
 group.previous=previous;
 return group;
}

export function previousDate(group){
 return baseline(group,group.previous)?.date??null;
}

// Match the scorecard's average tied positions over each full exchange.
function percentiles(scores){
 const sorted=[...scores.values()].filter(points).sort((a,b)=>a-b),ranks=new Map();
 if(sorted.length<2)return ranks;
 for(let j=0;j<sorted.length;){
  let k=j+1;
  while(k<sorted.length&&sorted[k]===sorted[j])k++;
  ranks.set(sorted[j],+(50*(j+k-1)/(sorted.length-1)).toFixed(2));
  j=k;
 }
 return ranks;
}

export function dailyChanges(group,i){
 if(!Number.isInteger(i)||i<0||i>2)throw RangeError('Invalid comparison window.');
 const prior=baseline(group,group.previous);
 const before=new Map(prior?.rows.map(r=>[r[0],r[i+1]]));
 const now=new Map(group.rows.map(r=>[r.ticker,r.windows?.[i]?.expanded]));
 const oldRanks=percentiles(before),ranks=percentiles(now);
 const changes=new Map();
 for(const r of group.rows){
  const w=r.windows?.[i],score=points(now.get(r.ticker))?now.get(r.ticker):null;
  const previous=before.get(r.ticker)??null;
  const rank=ranks.get(score)??null,previousRank=oldRanks.get(previous)??null;
  const comparable=rank!==null&&previousRank!==null;
  changes.set(r.ticker,{
   score,previous,delta:score!==null&&previous!==null?+(score-previous).toFixed(2):null,
   rank,previousRank,entered:comparable&&rank>=90&&previousRank<90,exited:comparable&&rank<90&&previousRank>=90,
   high:w?.signal===1,low:w?.signal===-1,turnedUp:w?.turn===1,turnedDown:w?.turn===-1,
   day:finite(r.day)?r.day:null,risk:points(w?.risk)?w.risk:null
  });
 }
 return changes;
}
