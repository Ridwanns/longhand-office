// Local research stays in the current workspace. The scan is always read-only.
import {workspaceScope} from './workspace-scope.js';
import {validDate} from './quant-contract.js';
import {cleanScreen,screenRows,screenStore,screenUnavailable} from './smart-screener.js';

export const horizons=[5,20,60];
const finite=Number.isFinite;
const positive=v=>finite(v)&&v>0;
const nameOK=n=>typeof n==='string'&&n.trim()===n&&n.length>0&&n.length<=48;
const validList=(xs,market)=>Array.isArray(xs)&&xs.length<=15000&&new Set(xs).size===xs.length&&xs.every(t=>
 typeof t==='string'&&(market==='IDX'?/^[A-Z]{4}$/:/^[A-Z]{1,6}(?:-[A-Z]{1,3})?$/).test(t));
const validClose=(x,m)=>x&&validDate(x.date)&&validList(x.tickers,m);
const validPoint=(p,total)=>p&&validDate(p.date)&&Number.isInteger(p.n)&&p.n>=0&&p.n<=total&&
 finite(p.index)&&(p.n?finite(p.mean):p.mean===null)&&Number.isInteger(p.beat)&&p.beat>=0&&p.beat<=p.n;
function validRun(r,m){
 const a=r?.anchor;
 return r&&nameOK(r.name)&&typeof r.description==='string'&&validClose(r,m)&&r.tickers.length&&
  a&&validDate(a.date)&&a.date>=r.date&&Number.isInteger(a.sessions)&&a.sessions>=0&&a.sessions<=60&&
  (a.sessions===0?a.date===r.date:validPoint(a,r.tickers.length))&&
  (!a.sessions||a.sessions===60||Array.isArray(a.ratios)&&a.ratios.length===r.tickers.length&&a.ratios.every(x=>x===null||positive(x)))&&
  Array.isArray(r.points)&&r.points.length===3&&r.points.every((p,i)=>p===null||horizons[i]<=a.sessions&&validPoint(p,r.tickers.length));
}
function validBook(x,m){
 return x?.market===m&&validList(x.picks,m)&&x.picks.length<=5&&
  Array.isArray(x.screens)&&x.screens.every(s=>s&&nameOK(s.name)&&cleanScreen(s.rules,s.i)&&
   (validClose(s.last,m)||!s.last&&!!s.pending)&&(!s.prior||validClose(s.prior,m)&&s.prior.date<s.last?.date))&&
  new Set(x.screens.map(s=>s.name.toLowerCase())).size===x.screens.length&&
  Array.isArray(x.runs)&&x.runs.every(r=>validRun(r,m));
}

export function changesFor(screen){
 const {last,prior}=screen;
 if(!prior||screen.pending)return {entered:[],left:[],unread:false};
 const before=new Set(prior.tickers),after=new Set(last.tickers);
 const entered=last.tickers.filter(t=>!before.has(t)),left=prior.tickers.filter(t=>!after.has(t));
 return {entered,left,unread:!screen.read&&!screen.muted&&!!(entered.length+left.length)};
}

// A second publication for the same close corrects the latest observation.
// A repeated check never moves the baseline or replays a read alert.
export function observeScreen(s,group,state){
 const date=group.breadth.date;
 if(s.last&&date<s.last.date)return false;
 const pending=screenUnavailable(state,s.rules);
 if(pending){
  if(s.pending===pending)return false;
  s.pending=pending;
  return true;
 }
 const resumed=!!s.pending;
 delete s.pending;
 const tickers=screenRows(group.rows,state,s.rules,s.i).map(r=>r.ticker).sort();
 if(date===s.last?.date&&tickers.length===s.last.tickers.length&&tickers.every((t,j)=>t===s.last.tickers[j]))return resumed;
 if(date!==s.last?.date)s.prior=s.last||null;
 s.last={date,tickers};
 s.read=false;
 return true;
}

export function startRun(name,description,date,tickers){
 return {name,description,date,tickers:[...tickers],anchor:{date,sessions:0},points:[null,null,null]};
}

// Date offsets come from the market calendar, never elapsed wall time.
// Recompute from the start whenever possible. Once it rolls out of the
// 61-close file, chain through a previously observed overlapping close.
// Ratios on each leg use adjusted prices within ONE publication.
export function advanceRun(run,group,rows=new Map(group.rows.map(r=>[r.ticker,r]))){
 const history=group.history,last=history.length-1;
 if(run.anchor.sessions===60||history[last].date<=run.anchor.date)return false;
 const start=history.findIndex(p=>p.date===run.date);
 const base=start<0?run.anchor:{sessions:0,index:0};
 const j=start<0?history.findIndex(p=>p.date===base.date):start;
 if(j<0)return false;
 const elapsed=Math.min(60,base.sessions+last-j);
 const point=sessions=>{
  const end=j+sessions-base.sessions;
  const index=100*((1+base.index/100)*history[end].close/history[j].close-1);
  let n=0,sum=0,beat=0;
  const ratios=run.tickers.map((ticker,k)=>{
   const path=rows.get(ticker)?.path,prior=base.sessions?base.ratios[k]:1;
   if(!path||!positive(prior))return null;
   const offset=history.length-path.length;
   if(!positive(path[j-offset])||!positive(path[end-offset]))return null;
   const ratio=prior*path[end-offset]/path[j-offset];
   if(!positive(ratio))return null;
   const ret=100*(ratio-1);
   n++;sum+=ret;
   if(ret-index>1e-8)beat++;
   return ratio;
  });
  return {date:history[end].date,index,n,beat,mean:n?sum/n:null,ratios};
 };
 for(const [k,h] of horizons.entries()){
  if(!run.points[k]&&h<=elapsed&&h>base.sessions){
   const {ratios,...result}=point(h);
   run.points[k]=result;
  }
 }
 run.anchor={...point(elapsed),sessions:elapsed};
 if(elapsed===60)delete run.anchor.ratios;
 return true;
}

export function createBook(market){
 let data={market,picks:[],screens:[],runs:[]},storage,key,raw,warning='';
 try{
  key='longhand-office.screen-research.v1.'+new URL('.',location.href).pathname+workspaceScope()+'.'+market;
  storage=globalThis.localStorage;
  raw=storage.getItem(key);
  if(raw!==null){
   const saved=JSON.parse(raw);
   if(!validBook(saved,market))throw Error();
   for(const s of saved.screens)s.rules=cleanScreen(s.rules,s.i).rules;
   data=saved;
  }
 }catch{
  storage=null;warning='Local research could not be opened. Changes stay in this tab.';
 }
 function persist(){
  if(!storage)return;
  try{
   if(storage.getItem(key)!==raw){
    storage=null;warning='Another tab changed this research. Reload to see it. Current edits stay in this tab.';return;
   }
   const next=JSON.stringify(data);
   storage.setItem(key,next);
   raw=next;warning='';
  }catch{warning='Browser storage is unavailable or full. Changes stay in this tab.';}
 }
 function save(name,rules,i,group,state,replace){
  const checked=cleanScreen(rules,i);
  if(!checked||!nameOK(name)||group.market!==market)return 'Check the screen name and filters.';
  const old=data.screens.find(s=>s.name.toLowerCase()===name.toLowerCase());
  if(old&&old.name!==replace)return 'That name is in use. Load the screen to update it or choose a different name.';
  const same=old&&old.i===i&&Object.keys(checked.rules).every(k=>old.rules[k]===rules[k]);
  const screen=same?old:{name,...checked,muted:old?.muted||false};
  observeScreen(screen,group,state);
  if(old)data.screens.splice(data.screens.indexOf(old),1);
  data.screens.unshift(screen);
  persist();
  return '';
 }
 let legacy=storage&&raw===null?screenStore().load(market):null;
 function observe(group,monitor){
  if(group.market!==market)return;
  const states=new Map();
  function state(i){
   if(!states.has(i))states.set(i,monitor.state(group,i));
   return states.get(i);
  }
  if(legacy){
   const problem=save('Saved screen',legacy.rules,legacy.i,group,state(legacy.i));
   if(!problem&&storage&&raw&&!warning)screenStore().remove(market);
   legacy=null;
  }
  let dirty=false;
  for(const s of data.screens)if(observeScreen(s,group,state(s.i)))dirty=true;
  if(data.runs.length){
   const rows=new Map(group.rows.map(r=>[r.ticker,r]));
   for(const run of data.runs)if(advanceRun(run,group,rows))dirty=true;
  }
  if(dirty)persist();
 }
 return {
  get data(){return data;},
  get warning(){return warning;},
  observe,save,
  toggle(ticker){
   if(!validList([ticker],market))return;
   if(data.picks.includes(ticker))data.picks=data.picks.filter(t=>t!==ticker);
   else if(data.picks.length<5)data.picks.push(ticker);
   else return 'Compare up to five stocks. Remove one before adding another.';
   persist();
   return '';
  },
  clear(){data.picks=[];persist();},
  mark(s){if(data.screens.includes(s)){s.read=true;persist();}},
  mute(s){if(data.screens.includes(s)){s.muted=!s.muted;persist();}},
  track(name,description,group,tickers){
   if(group.market!==market||!validList(tickers,market)||!tickers.length||!nameOK(name))return 'Choose a name and at least one matching stock.';
   const date=group.breadth.date;
   if(data.runs.some(r=>r.date===date&&r.name.toLowerCase()===name.toLowerCase()))return 'This name is already tracked for this close. Choose another name.';
   data.runs.unshift(startRun(name,description,date,tickers));
   persist();
   return '';
  },
  remove(item){
   for(const list of [data.screens,data.runs])if(list.includes(item)){list.splice(list.indexOf(item),1);persist();return;}
  }
 };
}
