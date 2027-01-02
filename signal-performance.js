// Protocol v1. All selection inputs precede entry. No later observation
// can change membership, signal date or an already recorded outcome.
import {models,qualifies,sessions} from './market-models.js';
import {prepareSignals,signalFor} from './signal-math.js';
import {validDate} from './quant-contract.js';

export const horizons=[1,3,5,20,60];
export const rules={
 ...Object.fromEntries(Object.entries(models).map(([id,m])=>[id,m.label])),
 consensus:'Consensus ≥ 70',radar:'Radar ≥ 2',strength:'Sector rank ≥ 80'
};
export const keys=['balanced','agreement','defensive','confirmed','allround','early','qualitybreak','recovery',
 'outperform','resilient','consensus','radar','strength'];
const finite=Number.isFinite;
const has=(k,r,i)=>{
 const w=r.windows[i],s=signalFor(r,i);
 if(!w)return false;
 switch(k){
  case 'consensus':case 'allround':case 'resilient':return finite(s.score);
  case 'strength':case 'outperform':return finite(s.peer);
  case 'radar':return finite(s.radar);
  case 'early':return finite(s.relative);
  case 'qualitybreak':return finite(r.finance?.yield)&&finite(r.profitRank);
  case 'recovery':return finite(s.relative)&&finite(r.yieldRank);
  case 'confirmed':return finite(w.price)&&finite(r.activity?.points);
  case 'agreement':return finite(w.expanded)&&finite(w.score);
  default:return finite(w.expanded);
 }
};
export function matches(k,r,i){
 const s=signalFor(r,i);
 if(k==='consensus')return s.score>=70;
 if(k==='strength')return s.peer>=80;
 if(k==='radar')return s.radar>=2;
 return qualifies(k,r,i);
}
export function localDay(market,stamp){
 return new Intl.DateTimeFormat('sv-SE',{timeZone:market==='IDX'?'Asia/Jakarta':'America/New_York'}).format(new Date(stamp));
}
export function freezeSelection(g,stamp,kind){
 if(!iso(stamp)||!['US','IDX'].includes(g.market)||!['replay','forward'].includes(kind))throw Error('Invalid selection timestamp or group');
 const day=localDay(g.market,stamp),date=g.breadth.date;
 for(const r of g.rows){
  const timestamps=[r.retrievedAt,r.earningsAt,r.profit?.at,r.activity?.at,r.finance?.statement?.at];
  if(timestamps.some(t=>t!=null&&!(Date.parse(t)<=Date.parse(stamp))))throw Error('Signal source postdates decision');
 }
 if(!validDate(date)||day<date||g.history.at(-1).date!==date||g.sectors?.asOf>day||
  !g.history.every((p,j)=>validDate(p.date)&&finite(p.close)&&p.close>0&&(!j||p.date>g.history[j-1].date)))throw Error('Signal inputs postdate decision.');
 const coverage=sessions.map((_,i)=>{
  prepareSignals(g,i);
  return keys.map(k=>g.rows.filter(r=>has(k,r,i)).length);
 });
 // Each bit indexes a fixed rule in the versioned protocol, one mask per lookback.
 const members=[];
 for(const r of g.rows){
  const masks=sessions.map((_,i)=>keys.reduce((n,k,j)=>matches(k,r,i)?n|(1<<j):n,0));
  if(masks.some(Boolean))members.push([r.ticker,...masks]);
 }
 return {market:g.market,kind,date,stamp,day,total:g.rows.length,coverage,members,entry:null,points:{}};
}
export function chosen(record,i,key){
 const bit=keys.indexOf(key);
 if(bit<0||!sessions[i])throw Error('Unknown strategy or lookback');
 const indices=[];
 record.members.forEach((r,j)=>{if(r[i+1]&(1<<bit))indices.push(j);});
 return indices;
}
const validBar=b=>b&&finite(b[4])&&b[4]>0&&finite(b[5])&&b[5]>0&&finite(b[6])&&b[6]>0;
export function measureRecord(record,history,bars,stamp){
 if(!iso(stamp)||stamp<record.stamp)throw Error('Invalid outcome timestamp');
 if(!history.length||history[0].date>(record.entry||record.day)||record.day>=history.at(-1).date)return;
 if(!history.every((p,i)=>validDate(p.date)&&p.close>0&&finite(p.close)&&(!i||p.date>history[i-1].date)))throw Error('Invalid calendar');
 const start=history.findIndex(p=>p.date>record.day);
 const entry=history[start];
 if(!entry||localDay(record.market,stamp)<history.at(-1).date)return;
 if(record.entry&&record.entry!==entry.date)throw Error('Entry calendar changed');
 record.entry=entry.date;
 for(const h of horizons){
  if(record.points[h]||!history[start+h])continue;
  const end=history[start+h];
  const returns=record.members.map(([t])=>{
   const series=bars.get(record.market+'-'+t);
   const a=series?.get(entry.date),b=series?.get(end.date);
   if(!validBar(a)||!validBar(b)||a[0]!==entry.date||b[0]!==end.date)return null;
   return 100*(b[5]/a[5]-1);
  });
  record.points[h]={exit:end.date,index:100*(end.close/entry.close-1),returns,stamp};
 }
}
export function net(gross,bps){
 if(!finite(gross)||!finite(bps)||bps<0||bps>1000)return null;
 const rate=bps/10000;
 return bps===0?gross:100*((1+gross/100)*(1-rate)/(1+rate)-1);
}
export function outcome(record,i,key,h,bps){
 const indices=chosen(record,i,key),point=record.points[h],n=indices.length;
 const eligible=record.coverage[i][keys.indexOf(key)];
 const values=indices.map(j=>net(point?.returns[j],bps)).filter(finite);
 const measured=values.length;
 const status=!eligible?'No inputs':!n?'No matches':!point?'Pending':measured!==n?'Incomplete':'Complete';
 const observed=status==='Complete'?values.reduce((a,b)=>a+b,0)/n:null;
 const result={record,indices,n,eligible,measured,status,point,observed};
 if(status!=='Complete')return result;
 const value=observed;
 return {...result,value,excess:value-point.index,beat:values.filter(v=>v>point.index).length,
  win:values.filter(v=>v>0).length};
}
// One common set of non-overlapping entry dates for every row. Never pick
// a date because a model performed well or a security later survived.
export function evaluate(records,i,h,bps){
 if(records.some(r=>r.market!==records[0].market||r.kind!==records[0].kind)||new Set(records.map(r=>r.date)).size!==records.length)throw Error('Use distinct dates from one exchange and dataset');
 if(!horizons.includes(h)||!sessions[i]||net(0,bps)===null)throw Error('Invalid evaluation parameters');
 const ordered=records.slice().sort((a,b)=>a.stamp.localeCompare(b.stamp));
 const dates=new Set();
 let end='';
 for(const r of ordered){
  if(!r.points[h]||r.entry<end)continue;
  dates.add(r);end=r.points[h].exit;
 }
 const rows=keys.map(key=>{
  const runs=ordered.map(r=>outcome(r,i,key,h,bps));
  const used=runs.filter(v=>dates.has(v.record));
  const complete=used.filter(v=>v.status==='Complete');
  const row={key,runs,used,complete:complete.length};
  if(!used.length||complete.length!==used.length)return row;
  const avg=fn=>used.reduce((n,v)=>n+fn(v),0)/used.length;
  return {...row,value:avg(v=>v.value),excess:avg(v=>v.excess),benchmark:avg(v=>v.point.index),
   wins:used.filter(v=>v.excess>0).length};
 }).sort((a,b)=>(b.excess??-Infinity)-(a.excess??-Infinity)||a.key.localeCompare(b.key));
 return {rows,dates};
}

const iso=s=>typeof s==='string'&&finite(Date.parse(s))&&new Date(s).toISOString()===s;
const only=(o,allowed)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>allowed.includes(k));
const size=(n,max)=>Number.isInteger(n)&&n>=0&&n<=max;
// Validate every public field before rendering or carrying a previous ledger
// into a release. No account information, arbitrary metadata or free text.
export function checkRecords(records,asOf){
 if(!Array.isArray(records)||records.length>260||!iso(asOf))throw Error('Invalid signal archive');
 const seen=new Set();
 for(const r of records){
  if(!only(r,['market','kind','date','stamp','day','total','coverage','members','entry','points'])||
   !['US','IDX'].includes(r.market)||!['replay','forward'].includes(r.kind)||!validDate(r.date)||
   !iso(r.stamp)||r.stamp>asOf||r.day!==localDay(r.market,r.stamp)||r.date>r.day||
   !(r.entry===null||validDate(r.entry)&&r.entry>r.day&&r.entry<=localDay(r.market,asOf))||
   !size(r.total,15000)||!r.total||!Array.isArray(r.coverage)||r.coverage.length!==3||
   !r.coverage.every(a=>Array.isArray(a)&&a.length===keys.length&&a.every(n=>size(n,r.total)))||
   !Array.isArray(r.members)||r.members.length>r.total||!only(r.points,horizons.map(String)))throw Error('Invalid signal record');
  const id=r.market+r.date;
  if(seen.has(id))throw Error('Duplicate signal date');
  seen.add(id);
  const names=new Set();
  for(const a of r.members){
   if(!Array.isArray(a)||a.length!==4||typeof a[0]!=='string'||!(r.market==='US'?/^[A-Z]{1,6}(?:-[A-Z]{1,3})?$/:/^[A-Z]{4}$/).test(a[0])||
     names.has(a[0])||!a.slice(1).every(n=>size(n,2**keys.length-1)))throw Error('Invalid signal membership');
   names.add(a[0]);
  }
  for(const i of sessions.keys())for(const [j,k] of keys.entries()){
   if(chosen(r,i,k).length>r.coverage[i][j])throw Error('Invalid model coverage');
  }
  let last=r.entry;
  for(const p of Object.values(r.points)){
   if(!last||!only(p,['exit','stamp','returns','index'])||!validDate(p.exit)||p.exit<=last||!iso(p.stamp)||
    p.stamp>asOf||localDay(r.market,p.stamp)<p.exit||!finite(p.index)||p.index<=-100||
    !Array.isArray(p.returns)||p.returns.length!==r.members.length||
    !p.returns.every(x=>x===null||finite(x)&&x> -100))throw Error('Invalid signal observation');
   last=p.exit;
  }
 }
 return records;
}
