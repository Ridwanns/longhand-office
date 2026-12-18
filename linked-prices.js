import {basketRisk} from './trading-insights.js';
import {readTrade} from './market-stream.js';
import {forwardData} from './trading-forward.js';
import {loadClosingHistories,closingPriceRecord,portfolioListing} from './portfolio-close-prices.js';
import {ledger} from './model.js';

const fmt=x=>x.toLocaleString('en-US',{maximumFractionDigits:4});
const stamp=t=>new Date(t).toLocaleTimeString('en-GB',{hour12:false});
let link;
export function takeChartLink(){const value=link;link=null;return value}

// Only public symbols leave this tab, never account identifiers, quantities or costs.
export function subscribePrices(list,onTrade,status){
 const symbols=new Map(list.map(l=>[l.ticker+(l.market==='IDX'?'.JK':''),l]));
 let socket,timer,stopped=false,attempt=0,received=0;
 const last=new Map();
 function stop(){
  clearTimeout(timer);
  const old=socket;socket=null;old?.close();
 }
 function retry(){
  stop();status('Quotes unavailable · retrying');
  if(!stopped)timer=setTimeout(start,Math.min(120000,5000*2**Math.min(5,attempt++)));
 }
 function start(){
  if(stopped||document.hidden)return;
  status('Waiting for quotes · Yahoo may be delayed');
  let ws;
  try{ws=socket=new WebSocket('wss://streamer.finance.yahoo.com/?version=2')}catch{retry();return}
  timer=setTimeout(retry,15000);
  function subscribe(){
   if(socket!==ws)return;
   clearTimeout(timer);
   try{ws.send(JSON.stringify({subscribe:[...symbols.keys()]}))}catch{retry();return}
   if(Date.now()-received>60000)status('Waiting for recent trades · Yahoo');
   timer=setTimeout(subscribe,20000);
  }
  ws.onopen=subscribe;
  ws.onerror=ws.onclose=()=>{if(socket===ws)retry()};
  ws.onmessage=e=>{
   if(socket!==ws)return;
   const now=Date.now();
   for(const [key,l] of symbols){
    const q=readTrade(e.data,l.market.toLowerCase(),l.ticker,now);
    if(!q||now-q.time>1800000||q.time<(last.get(key)||0))continue;
    last.set(key,q.time);attempt=0;received=now;status('Yahoo · quotes may be delayed');
    onTrade(l,q);break;
   }
  };
 }
 function sync(){stop();if(document.hidden)status('Quotes paused');else start()}
 document.addEventListener('visibilitychange',sync);start();
 return ()=>{stopped=true;stop();document.removeEventListener('visibilitychange',sync)};
}

export function chartQuote(el,l,sample=()=>{}){
 let tick,caption='';
 function render(){
  const age=tick?Date.now()-tick.time:0;
  el.textContent=tick&&age<1800000?'Yahoo · '+fmt(tick.price)+' '+l.currency+' · '+stamp(tick.time)+(age>=60000?' · delayed':' · indicative'):caption;
 }
 const close=subscribePrices([l],(_,q)=>{tick=q;sample(q);render()},s=>{caption=s;render()});
 const timer=setInterval(render,15000);
 return ()=>{clearInterval(timer);close();el.textContent=''};
}

export function tradePreview(form,p){
 const value=document.createElement('output');
 value.className='quiet-note';form.querySelector('.form-grid').after(value);
 const recalc=()=>{
  const {quantity,price,side,fee}=form.elements;
  const buy=side.value==='Buy',total=quantity.valueAsNumber*price.valueAsNumber+(buy?1:-1)*fee.valueAsNumber;
  value.textContent=Number.isFinite(total)&&quantity.valueAsNumber>0&&price.valueAsNumber>0?
   (buy?'Total cost':'Net proceeds')+' · '+fmt(total)+' '+p.currency:'';
 };
 form.addEventListener('input',recalc);recalc();
}

export async function portfolioMarks(p){
 const root=document.querySelector('[data-position-preview]');
 if(!root||root.dataset.mounted)return;
 root.dataset.mounted='true';
 const positions=ledger(p).holdings.filter(h=>h.quantity>0);
 if(!positions.length)return;
 root.hidden=false;
 const status=root.querySelector('small'),quotes=root.querySelector('button'),slot=root.querySelector('tbody');
 const controller=new AbortController(),today=new Date().toISOString().slice(0,10);
 let stop,timer;
 const watch=new MutationObserver(()=>{
  if(root.isConnected)return;
  watch.disconnect();controller.abort();clearInterval(timer);stop?.();
 });
 watch.observe(document.body,{subtree:true,childList:true});
 status.textContent='Loading closing prices…';
 const [data,forward]=await Promise.all([loadClosingHistories(p,[today],{signal:controller.signal}).catch(()=>null),forwardData(controller.signal).catch(()=>null)]);
 if(!root.isConnected)return;
 const linked=new Map(),assets=[],pending=new Map();
 for(const h of positions){
  const tr=slot.insertRow();
  const [name,qty,cost,mark,value,pnl,signal]=Array.from({length:7},()=>tr.insertCell());
  name.textContent=h.symbol;qty.textContent=fmt(h.quantity);cost.textContent=fmt(h.averageCost);
  mark.textContent='Unavailable';value.textContent=pnl.textContent=signal.textContent='—';
  try{
   const l=portfolioListing(h.symbol,p.currency);
   const market=forward?.markets[l.market],row=market?.symbols[l.ticker];
   const btn=document.createElement('button');btn.type='button';btn.textContent=h.symbol+' ↗';
   btn.title='Open Trading Lab';btn.onclick=()=>{link=l;location.hash='quant/view/trading'};
   name.replaceChildren(btn);
   if(row){
    const counts=['Buy','Sell','Hold'].map(id=>row.orders.filter(o=>(['Enter','Add'].includes(o)?'Buy':['Exit','Trim'].includes(o)?'Sell':'Hold')===id).length);
    signal.textContent=counts.join(' / ');signal.title='Buy / Sell / Hold · '+market.date;
   }
   if(!row)pending.set(l.key,signal);
   const pack=data?.histories.get(l.key);
   if(!pack?.history)continue;
   const {history,entry}=pack;
   const date=entry.modelCutoff;
   const first=p.transactions.filter(t=>t.symbol===h.symbol&&t.side==='Buy').map(t=>t.date).sort()[0];
   const record=date&&first<=date?closingPriceRecord(p,h.symbol,date,history,entry):null;
   const changed=p.transactions.some(t=>t.symbol===h.symbol&&t.date>date);
   const latest=p.transactions.filter(t=>t.symbol===h.symbol).map(t=>t.date).sort().at(-1);
   const draw=(price,asof,allow)=>{
    mark.textContent=fmt(price)+' · '+asof;
    value.textContent=allow?fmt(h.quantity*price):'—';
    pnl.textContent=allow?fmt(h.quantity*price-h.cost):'—';
   };
   const restore=()=>{
    if(record)draw(record.price,date,!changed);
    else{mark.textContent='Awaiting close';value.textContent=pnl.textContent='—'}
   };
   restore();
   if(record&&!changed)assets.push({symbol:h.symbol,date,value:record.price*h.quantity,bars:history.rows});
   if(!linked.has(l.key))linked.set(l.key,{l,draws:[]});
   linked.get(l.key).draws.push({draw,restore,latest});
  }catch{mark.title='Check purchase dates, price history and share splits.'}
 }
 if(pending.size){
  fetch(new URL('./data/screener.json',import.meta.url),{signal:controller.signal,credentials:'omit',cache:'no-store'})
   .then(r=>r.ok?r.json():null).then(feed=>{
    if(!root.isConnected||!feed||feed.checkpoint!==forward?.checkpoint)return;
    for(const row of feed.rows){
     const cell=pending.get(row.key);
     if(!cell||!row.replay||!row.votes)continue;
     const {Buy,Sell,Hold}=row.counts;
     cell.textContent=[Buy,Sell,Hold].join(' / ')+' †';cell.title='Historical replay · '+row.date;
    }
   }).catch(()=>{});
 }
 const risk=basketRisk(assets,positions.length);
 const details=document.createElement('details'),caption=document.createElement('summary'),text=document.createElement('p');
 details.className='basket-risk';
 const percent=x=>(100*x).toFixed(1)+'%';
 caption.textContent=risk?'Portfolio risk · '+risk.top+' '+percent(risk.share)+
  (risk.volatility!=null?' · Vol '+percent(risk.volatility)+' · Drawdown '+percent(risk.drawdown):''):'Portfolio risk · Awaiting matching closes';
 text.textContent=risk?[
  'Holdings '+fmt(risk.total)+' '+p.currency+' · '+risk.date,
  positions.length>1?'Effective holdings '+risk.effective.toFixed(1)+' of '+positions.length+' · '+risk.top+' is '+fmt(risk.equalGap)+' '+p.currency+' above an equal split before costs':'',
  risk.pair?'Highest correlation '+risk.pair.a+' / '+risk.pair.b+' '+risk.pair.r.toFixed(2):'',
  risk.volatility!=null?'63-session simulation at current weights, rebalanced daily without cash or costs. Annualized volatility and peak-to-trough drawdown.':'Requires 64 aligned adjusted closes for each holding.'
 ].filter(Boolean).join(' · '):'Every open position needs a verified close on the same day after its latest trade.';
 details.append(caption,text);root.append(details);
 const summary='Dated closes · '+p.currency+' · Preview only';
 status.textContent=summary;
 if(!linked.size)return;
 quotes.hidden=false;
 const restore=()=>{for(const group of linked.values()){delete group.time;for(const d of group.draws)d.restore()}};
 quotes.onclick=()=>{
  if(stop){stop();stop=null;clearInterval(timer);restore();status.textContent=summary;quotes.textContent='Stream prices';return}
  quotes.textContent='Stop stream';
  stop=subscribePrices([...linked.values()].map(g=>g.l),(l,q)=>{
   const group=linked.get(l.key);group.time=q.time;
   const date=new Intl.DateTimeFormat('en-CA',{timeZone:l.market==='IDX'?'Asia/Jakarta':'America/New_York'}).format(q.time);
   for(const d of group.draws)if(d.latest<=date)d.draw(q.price,stamp(q.time)+(Date.now()-q.time>=60000?' delayed':''),true);
  },text=>{status.textContent=text+' · '+p.currency});
  timer=setInterval(()=>{
   for(const g of linked.values())if(g.time&&Date.now()-g.time>=60000){
    for(const d of g.draws)d.restore();delete g.time;
   }
  },15000);
 };
}
