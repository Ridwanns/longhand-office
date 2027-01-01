import {workspaceScope,preferenceKey} from './workspace-scope.js';
import {validDate} from './quant-contract.js';

const markets=['US','IDX'];
const validTicker=(market,ticker)=>typeof ticker==='string'&&(
 market==='US'?/^[A-Z]{1,6}(?:-[A-Z]{1,3})?$/.test(ticker):market==='IDX'&&/^[A-Z]{4}$/.test(ticker)
);
const threshold=n=>Number.isFinite(n)&&n>=0.1&&n<=100;
const validRules=r=>threshold(r?.move)&&threshold(r?.score);
const signed=n=>(n>0?'+':'−')+Math.abs(n).toFixed(2);

// Only explicitly saved Markets tickers are eligible for a one-way copy.
// Never import example symbols or write back to the Markets terminal.
export function savedMarketTickers(market,changes,watch){
 try{
  const saved=JSON.parse(globalThis.localStorage.getItem(preferenceKey('longhand-office.watchlists.v1')));
  const tickers=saved?.[market.toLowerCase()];
  if(Array.isArray(tickers))return [...new Set(tickers.slice(0,12))].filter(t=>
   validTicker(market,t)&&changes.has(t)&&!watch.has(market,t));
 }catch{ /* Unavailable preferences don't affect the current list. */ }
 return [];
}

// Each bit is a reason, including the direction of a move. Repeated scans
// of one close may add a new reason without replaying acknowledged ones.
function signals(change,rules){
 const alerts=[];
 let mask=0;
 function add(bit,label){mask|=bit;alerts.push(label);}
 if(change?.high)add(1,'New high');
 if(change?.low)add(2,'New low');
 if(change?.entered)add(4,'Entered top 10%');
 if(change?.exited)add(8,'Left top 10%');
 const {day,delta}=change||{};
 if(Number.isFinite(day)&&Math.abs(day)>=rules.move)add(day>0?16:32,'Moved '+signed(day)+'%');
 if(Number.isFinite(delta)&&Math.abs(delta)>=rules.score)add(delta>0?64:128,'Score '+signed(delta));
 return {alerts,mask};
}

const validScore=n=>Number.isFinite(n)&&n>=0&&n<=100;
const validVisit=v=>v===null||(Array.isArray(v)&&v.length===4&&validDate(v[0])&&v.slice(1).every(s=>s===null||validScore(s)));
function validEntry(entry){
 if(!entry||!validVisit(entry.last)||!validVisit(entry.before)||(entry.before&&!(entry.last&&entry.before[0]<entry.last[0])))return false;
 const value=entry.read;
 return Array.isArray(value)&&value.length===3&&value.every(slot=>slot===null||
  (Array.isArray(slot)&&slot.length===2&&validDate(slot[0])&&Number.isInteger(slot[1])&&slot[1]>0&&slot[1]<=255));
}

function parseList(raw){
 const data=JSON.parse(raw);
 if(!validRules(data?.rules)||!markets.every(m=>data[m]&&typeof data[m]==='object'&&!Array.isArray(data[m])&&
  Object.entries(data[m]).every(([t,v])=>validTicker(m,t)&&validEntry(v))))throw Error('Invalid watchlist.');
 return data;
}

// The Office storage facade keeps these preferences inside the current
// workspace. Never write to the public scan, Markets lists or portfolio.
export function createWatchlist(){
 let state={rules:{move:3,score:5},US:{},IDX:{}},storage,key,raw;
 try{
  key='longhand-office.market-watchlist.v1.'+new URL('.',location.href).pathname+workspaceScope();
  storage=globalThis.localStorage;
  raw=storage.getItem(key);
  if(raw!==null)state=parseList(raw);
 }catch{storage=null;}
 function save(){
  if(!storage)return;
  try{
   // Preserve a newer tab's preferences and keep this tab usable in memory.
   if(storage.getItem(key)!==raw){storage=null;return;}
   const next=JSON.stringify(state);
   storage.setItem(key,next);
   raw=next;
  }catch{storage=null;}
 }
 const tickers=market=>markets.includes(market)?Object.keys(state[market]):[];
 function inspect(group,i,changes,acknowledge,only){
  const {market,breadth:{date}}=group;
  if(![0,1,2].includes(i)||!validDate(date))throw Error('Invalid watchlist session.');
  let dirty=false;
  const entries=tickers(market).map(ticker=>{
   const {read,last,before}=state[market][ticker],slot=read[i],change=changes.get(ticker);
   const prior=last?.[0]===date?before:last&&last[0]<date?last:null;
   const sinceDate=prior?.[0]??null;
   const sinceDelta=validScore(prior?.[i+1])&&validScore(change?.score)?+(change.score-prior[i+1]).toFixed(2):null;
   const {alerts,mask}=signals(change,state.rules);
   const seen=slot?.[0]===date?slot[1]:0;
   const unread=Boolean(mask&~seen)&&(!slot||slot[0]<=date)&&(!last||last[0]<=date);
   if(acknowledge&&unread&&(only===undefined||only===ticker)){
    read[i]=[date,seen|mask];
    dirty=true;
   }
   return {ticker,available:!!change,alerts,unread,sinceDate,sinceDelta};
  });
  if(dirty)save();
  return entries;
 }
 return {
  get persistent(){return !!storage;},
  get rules(){return {...state.rules};},
  tickers,
  has:(market,ticker)=>validTicker(market,ticker)&&Object.hasOwn(state[market],ticker),
  toggle(market,ticker){
   if(!validTicker(market,ticker))return false;
   const list=state[market],add=!Object.hasOwn(list,ticker);
   if(add)list[ticker]={read:[null,null,null],last:null,before:null};
   else delete list[ticker];
   save();
   return add;
  },
  configure({move=state.rules.move,score=state.rules.score}={}){
   if(!validRules({move,score}))return false;
   state.rules={move,score};
   save();
   return true;
  },
  // A revisit during the same market session keeps the previous distinct
  // close as the reference. Only watched symbols' score snapshots are kept.
  visit({market,breadth:{date},rows}){
   if(!validDate(date)||!tickers(market).length)return;
   let dirty=false;
   for(const row of rows){
    if(!Object.hasOwn(state[market],row.ticker))continue;
    const entry=state[market][row.ticker],last=entry.last;
    if(last&&last[0]>date)continue;
    const scores=[0,1,2].map(i=>row.windows?.[i]?.expanded??null);
    const next=[date,...scores];
    if(!validVisit(next)||next.every((v,i)=>v===last?.[i]))continue;
    if(last&&last[0]!==date)entry.before=last;
    entry.last=next;
    dirty=true;
   }
   if(dirty)save();
  },
  review:(group,i,changes)=>inspect(group,i,changes,false),
  markRead(group,i,changes,ticker){inspect(group,i,changes,true,ticker);}
 };
}
