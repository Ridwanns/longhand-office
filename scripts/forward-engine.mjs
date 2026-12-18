import {strategies,target,forecasts} from '../trading-math.js';

export const models=Object.freeze(Object.keys(strategies));
const keys=[...models,'hold'];
export const rules=Object.freeze({version:1,feeBp:5,slippageBp:5,band:.1,block:21,epsilon:1e-12});
const cost=(rules.feeBp+rules.slippageBp)/10000;
const median=a=>{
 const sorted=a.slice().sort((x,y)=>x-y);
 return a.length?(sorted[(a.length-1)>>1]+sorted[a.length>>1])/2:null;
};
export function nextOrder(weight,desired){
 if(![weight,desired].every(n=>Number.isFinite(n)&&n>=0&&n<=1))throw Error('Invalid forward allocation');
 const gap=desired-weight;
 if(Math.abs(gap)<=rules.epsilon||weight&&desired&&Math.abs(gap)<rules.band-rules.epsilon)return 'Hold';
 return gap>0?(weight?'Add':'Enter'):(desired?'Trim':'Exit');
}
export function signal(series){
 const s=forecasts(series).at(-1);
 return Object.fromEntries(keys.map(k=>[k,k==='hold'?1:target(s,k,cost)]));
}
export function enroll(series){
 return {date:series.at(-1).date,targets:signal(series),steps:[],accounts:Object.fromEntries(keys.map(k=>[k,{
  value:1,weight:0,blocked:0,fills:0,base:1,wins:0,blocks:0
 }]))};
}
// The first observed close executes an already-recorded target. Mark through
// missing publication days but never manufacture intervening decisions.
export function settle(stock,bar,ratio,eligible,scored){
 if(!(bar.date>stock.date&&Number.isFinite(ratio)&&ratio>0))throw Error('Invalid forward step');
 const liquid=Number.isFinite(bar.volume)&&bar.volume>0;
 stock.steps.push([bar.date,ratio,eligible,liquid]);
 stock.date=bar.date;
 for(const id of keys){
  const a=stock.accounts[id],desired=stock.targets[id];
  const gross=(1-a.weight)+a.weight*ratio;
  a.value*=gross;
  a.weight=a.weight*ratio/gross;
  a.last='No order';
  if(!eligible)continue;
  const order=nextOrder(a.weight,desired);
  if(order==='Hold'){a.last=order;continue}
  if(!liquid){a.blocked++;a.last='Blocked';continue}
  const delta=desired-a.weight;
  a.value*=1-cost*Math.abs(delta)/(1+Math.sign(delta)*cost*desired);
  a.weight=desired;a.fills++;a.last=order;
 }
 if(scored&&scored%rules.block===0){
  const hold=stock.accounts.hold,benchmark=hold.value/hold.base;
  for(const a of Object.values(stock.accounts)){
   if(a.value/a.base-benchmark>rules.epsilon)a.wins++;
   a.blocks++;a.base=a.value;
  }
 }
}
export function summarize(stocks,date){
 const current=Object.values(stocks).filter(s=>s.date===date);
 return Object.fromEntries(keys.map(id=>{
  const rows=current.map(s=>s.accounts[id]);
  const excess=current.map(s=>s.accounts[id].value-s.accounts.hold.value);
  const blocks=rows.reduce((v,r)=>v+r.blocks,0);
  return [id,{net:median(rows.map(r=>r.value-1)),excess:median(excess),
   beat:rows.length?excess.filter(x=>x>rules.epsilon).length/rows.length:null,
   wins:blocks?rows.reduce((v,r)=>v+r.wins,0)/blocks:null,
   blocked:rows.reduce((v,r)=>v+r.blocked,0)}];
 }));
}

