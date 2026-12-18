import {strategies} from './trading-math.js';
import {portfolioListing} from './portfolio-close-prices.js';
import {ledger} from './model.js';

export const names=Object.keys(strategies);
const side={Enter:'Buy',Add:'Buy',Exit:'Sell',Trim:'Sell',Hold:'Hold'};
export function consensus(orders){
 if(orders?.length!==names.length||orders.some(o=>!Object.hasOwn(side,o)))return null;
 const votes=orders.map(o=>side[o]);
 const counts={Buy:0,Sell:0,Hold:0};
 for(const vote of votes)counts[vote]++;
 const strength=Math.max(...Object.values(counts));
 return {votes,counts,strength,label:strength>names.length/2?Object.keys(counts).find(k=>counts[k]===strength):'Mixed'};
}
export function changes(before,after){
 if(!before||before.date>=after.date||!before.votes||!after.votes)return null;
 const diff=[];
 for(const [i,name] of names.entries()){
  if(before.votes[i]!==after.votes[i])diff.push([name,before.votes[i],after.votes[i]]);
 }
 return diff.length?{key:after.key,date:after.date,from:before.label,to:after.label,diff}:null;
}
export function heldSymbols(portfolios){
 const result=new Map();
 for(const p of portfolios){
  const opened=new Map();
  const {holdings}=ledger(p,{onPositionOpened:(symbol,date)=>opened.set(symbol,date)});
  for(const h of holdings){
   if(h.quantity<=0)continue;
   let key;
   try{key=portfolioListing(h.symbol,p.currency).key}catch{continue}
   const first=opened.get(h.symbol);
   if(first&&(!result.has(key)||result.get(key)>first))result.set(key,first);
  }
 }
 return result;
}
export function relevant(events,positions){
 return events.filter(e=>positions.has(e.key)&&positions.get(e.key)<=e.date);
}
export function ranked(rows,{market='',signal='',term='',liquid=false,metric='strength',holdings=null}={}){
 const query=term.trim().toUpperCase();
 const read=r=>r[metric]??-Infinity;
 return rows.filter(r=>(!market||r.market===market)&&(!signal||signal===r.label)&&
  (!holdings||holdings.has(r.key))&&(!liquid||r.volume>0)&&
  (!query||(r.key+' '+r.name).toUpperCase().includes(query)))
  .sort((a,b)=>Number(!!b.votes)-Number(!!a.votes)||read(b)-read(a)||b.strength-a.strength||a.key.localeCompare(b.key));
}
