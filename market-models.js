// Descriptive, point-in-time signals. Scores and peers come from the published
// models. A preset is an intersection of tests, never a new weighted forecast.
import {signalModels,signalFor,prepareSignals} from './signal-math.js';
const finite=Number.isFinite;
export const sessions=[5,20,60];
export const models={
 balanced:{label:'Balanced quality',rule:'Earnings yield score ≥ 70, positive yield, profitability rank ≥ 60, risk rank ≤ 50',
  test:(r,w)=>w?.expanded>=70&&r.finance?.yield>0&&r.profitRank>=60&&finite(w.risk)&&w.risk<=50},
 agreement:{label:'Dual scorecard',rule:'Earnings yield and original P/E scores both ≥ 65, positive earnings yield and P/E, risk rank ≤ 50',
  test:(r,w)=>w?.expanded>=65&&w.score>=65&&r.finance?.yield>0&&r.pe>0&&finite(w.risk)&&w.risk<=50},
 defensive:{label:'Defensive quality',rule:'Stability ≥ 75, profitability rank ≥ 65, positive yield and earnings yield score ≥ 60',
  test:(r,w)=>w?.stability>=75&&r.profitRank>=65&&r.finance?.yield>0&&w.expanded>=60},
 confirmed:{label:'Confirmed momentum',rule:'Momentum ≥ 75, price score ≥ 65, activity ≥ 60, positive window return and positive three-session relative return',
  test:(r,w,i)=>w?.momentum>=75&&w.price>=65&&r.activity?.points>=60&&r.returns[i]?.[0]>0&&r.activity.relative>0},
 ...signalModels
};
export const qualifies=(key,r,i)=>!!models[key].test(r,r.windows[i],i,signalFor(r,i));
const totals=new WeakMap();
export function modelCounts(group,i){
 prepareSignals(group,i);
 if(!totals.has(group))totals.set(group,[]);
 const counts=totals.get(group);
 return counts[i]??=Object.fromEntries(Object.keys(models).map(k=>[k,group.rows.filter(r=>qualifies(k,r,i)).length]));
}
export const mean=xs=>xs.length?xs.reduce((n,x)=>n+x,0)/xs.length:null;
export function volatility(prices){
 if(prices.length<3||prices.some(p=>!finite(p)||p<=0))return null;
 const moves=prices.slice(1).map((p,k)=>100*(p/prices[k]-1)),avg=mean(moves);
 return Math.sqrt(moves.reduce((sum,x)=>sum+(x-avg)**2,0)/(moves.length-1));
}
export function classify(change,vol,h,up,down,n,total){
 if(!finite(change)||!finite(vol)||!n||n<total*.8)return 'Insufficient data';
 const band=0.5*vol*Math.sqrt(h);
 if(Math.abs(change)<=band)return 'Sideways';
 if(change>0&&up/n>=.55)return 'Bullish';
 if(change<0&&down/n>=.55)return 'Bearish';
 return 'Mixed';
}
export function marketRegime(g){
 const prices=g.history.map(p=>p.close);
 const recent=prices.length>=6?volatility(prices.slice(-6)):null;
 const previous=prices.length>=26?volatility(prices.slice(-26,-5)):null;
 const ratio=previous>0&&finite(recent)?recent/previous:null;
 const periods=sessions.map((h,i)=>{
  const path=prices.slice(-h-1),vol=path.length===h+1?volatility(path):null;
  const change=finite(vol)?100*(path.at(-1)/path[0]-1):null;
  const values=g.rows.map(r=>r.returns[i]?.[0]).filter(finite);
  const n=values.length,up=values.filter(v=>v>0).length,down=values.filter(v=>v<0).length;
  const trend=classify(change,vol,h,up,down,n,g.rows.length);
  return {h,change,vol,n,up,down,flat:n-up-down,trend,band:finite(vol)?0.5*vol*Math.sqrt(h):null,
   breadth:n?100*up/n:null,falling:n?100*down/n:null,average:mean(values)};
 });
 return {periods,recent,previous,ratio,stress:ratio===null?'Volatility unavailable':ratio>=1.5?'High volatility':'Below stress threshold'};
}

export const mapMetrics={
 change:{label:'Return',unit:'%',read:(r,i)=>r.returns[i]?.[0]},
 day:{label:'1 day',unit:'%',read:r=>r.day},
 spread:{label:'vs index',unit:' pp',read:(r,i)=>r.returns[i]?.[1]},
 yield:{label:'Earnings yield',unit:'%',read:r=>r.finance?.yield,median:true},
 pe:{label:'Trailing P/E',unit:'×',read:r=>r.pe,median:true},
 momentum:{label:'Momentum',read:(r,i)=>r.windows[i]?.momentum,rank:true},
 risk:{label:'Risk',read:(r,i)=>r.windows[i]?.risk,rank:true},
 score:{label:'Avg rank',read:(r,i)=>r.windows[i]?.expanded,rank:true},
 activity:{label:'Activity',read:r=>r.activity?.points,rank:true},
 consensus:{label:'Consensus',read:(r,i)=>signalFor(r,i).score,rank:true},
 peer:{label:'Sector rank',read:(r,i)=>signalFor(r,i).peer,rank:true},
 radar:{label:'Radar',read:(r,i)=>signalFor(r,i).radar,unit:'/4',centre:2}
};
function median(values){
 if(!values.length)return null;
 values.sort((a,b)=>a-b);
 const k=Math.floor(values.length/2);
 return values.length%2?values[k]:(values[k-1]+values[k])/2;
}
export function heatGroups(rows,i,key){
 const metric=mapMetrics[key],map=new Map();
 for(const r of rows){
  const name=r.sector||'missing';
  if(!map.has(name))map.set(name,{name,rows:[],values:[],up:0,down:0});
  const g=map.get(name),v=metric.read(r,i);
  g.rows.push(r);
  if(!finite(v))continue;
  g.values.push(v);
  if(v>0)g.up++;
  if(v<0)g.down++;
 }
 return [...map.values()].map(({values,...g})=>({...g,n:values.length,value:metric.median?median(values):mean(values)}))
  .sort((a,b)=>(b.value??-Infinity)-(a.value??-Infinity)||a.name.localeCompare(b.name));
}

// Use one scale per display. Saturate at the 90th percentile of absolute
// distances so an extreme multiple cannot wash out the rest of the map.
export function colourScale(values,key){
 const xs=values.filter(finite),metric=mapMetrics[key];
 const centre=metric.rank?50:key==='pe'?median([...xs])??0:metric.centre??0;
 const magnitude=xs.map(x=>Math.abs(x-centre)).sort((a,b)=>a-b);
 const limit=magnitude[Math.ceil(.9*xs.length)-1]||magnitude.at(-1)||1;
 return {centre,limit,bucket:v=>{
  if(!finite(v))return 'none';
  const side=(key==='risk'||key==='pe'?-1:1)*Math.sign(v-centre);
  return side?side*Math.min(4,Math.ceil(Math.abs(v-centre)*4/limit)):0;
 }};
}
