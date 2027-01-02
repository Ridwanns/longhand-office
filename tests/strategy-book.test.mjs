import test from 'node:test';
import assert from 'node:assert/strict';
import {changesFor,observeScreen,createBook,startRun,advanceRun} from '../strategy-book.js';
import {screenDefaults,screenStore} from '../smart-screener.js';

const day=i=>new Date(Date.UTC(2026,0,1+i)).toISOString().slice(0,10);
const symbols={US:['AAPL','MSFT','AMD','LLY','V','F'],IDX:['BBCA','TLKM','ADRO','ASII','BMRI','BBRI']};
const monitor={state:()=>({changes:new Map(),sectorMap:new Map(),byTicker:new Map()})};
function group(market,end,scale=1){
 const start=Math.max(0,end-60),days=Array.from({length:end-start+1},(_,j)=>j+start);
 return {market,breadth:{date:day(end)},history:days.map(d=>({date:day(d),close:200+d})),
  rows:symbols[market].map((ticker,i)=>({ticker,path:days.map(d=>scale*(100+(i===0?2:i===1?-1:0)*d)),profitRank:i===0?80:10}))};
}
function storage(t){
 const values=new Map();
 for(const [k,value] of Object.entries({location:new URL('https://example.net/office/'),localStorage:{
  setItem:(k,v)=>values.set(k,v),getItem:k=>values.get(k)??null,removeItem:k=>values.delete(k)
 }})){
  const before=Object.getOwnPropertyDescriptor(globalThis,k);
  Object.defineProperty(globalThis,k,{configurable:true,value});
  t.after(()=>{if(before)Object.defineProperty(globalThis,k,before);else delete globalThis[k];});
 }
 return values;
}
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} differs from ${b}`);
for(const market of ['US','IDX']){
 const [one,two,three]=symbols[market];
 test(market+' named rules include the legacy screen, with separate picks, workspaces and exchanges',t=>{
  storage(t);
  const g=group(market,0),other=market==='US'?'IDX':'US';
  screenStore().save(market,screenDefaults('value'),2);
  const b=createBook(market);b.observe(g,monitor);
  assert.equal(b.data.screens[0].i,2);
  assert.equal(b.save('Quality',{...screenDefaults(),profitRankMin:'60'},1,g,monitor.state()),'');
  assert.match(b.save('QUALITY',screenDefaults(),1,g,monitor.state()),/in use/);
  for(const ticker of symbols[market].slice(0,5))assert.equal(b.toggle(ticker),'');
  assert.match(b.toggle(symbols[market][5]),/five/);
  assert.deepEqual(createBook(market).data,b.data);
  assert.equal(createBook(other).data.screens.length,0);
  assert.equal(createBook(other).data.picks.length,0);
  location.search='?test-workspace=01234567-1234-1234-1234-123456789abc';
  assert.equal(createBook(market).data.picks.length,0);
  assert.equal(createBook(market).data.screens.length,0);
  location.search='';
  for(const s of [...b.data.screens])b.remove(s);
  const c=createBook(market);c.observe(g,monitor);
  assert.equal(c.data.screens.length,0);
 });
 test(market+' alert comparisons handle revised, skipped and stale closes, read and mute',t=>{
  storage(t);
  const b=createBook(market);
  const g=group(market,0);
  b.save('High rank',{...screenDefaults(),profitRankMin:'70'},1,g,monitor.state());
  const s=b.data.screens[0];
  assert.equal(changesFor(s).unread,false);
  const next=group(market,3);
  next.rows[0].profitRank=0;next.rows[1].profitRank=70;
  b.observe(next,monitor);
  assert.deepEqual(changesFor(s),{entered:[two],left:[one],unread:true});
  b.mark(s);b.observe(next,monitor);
  assert.equal(changesFor(s).unread,false);
  assert.equal(changesFor(createBook(market).data.screens[0]).unread,false);
  b.observe(g,monitor);
  assert.equal(s.last.date,day(3));
  next.rows[2].profitRank=75;b.observe(next,monitor);
  assert.deepEqual(changesFor(s),{entered:[two,three].sort(),left:[one],unread:true});
  b.mute(s);assert.equal(changesFor(s).unread,false);
  assert.equal(b.save('High rank',screenDefaults(),1,next,monitor.state(),'High rank'),'');
  assert.equal(b.data.screens[0].prior,null);
 });
 test(market+' all horizons use fixed starting names and exact closes even across rolling adjusted histories',t=>{
  storage(t);
  const b=createBook(market),g=group(market,0),names=[one,two];
  assert.equal(b.track('Initial','Quality',g,names),'');
  names.pop();
  const run=b.data.runs[0];
  assert.deepEqual(run.tickers,[one,two]);
  assert.deepEqual(run.points,[null,null,null]);
  assert.equal(advanceRun(run,g),false);
  b.observe(group(market,8,2),monitor);
  close(run.points[0].mean,2.5);
  close(run.points[0].index,2.5);
  assert.equal(run.points[0].beat,1);
  assert.equal(run.points[0].date,day(5));
  assert.equal(run.points[1],null);
  b.observe(group(market,27,3),monitor);
  close(run.points[1].mean,10);close(run.points[1].index,10);
  const restored=createBook(market);
  restored.observe(group(market,69,0.4),monitor);
  const final=restored.data.runs[0];
  close(final.points[2].mean,30);
  close(final.points[2].index,30);
  assert.equal(final.points[2].date,day(60));
  assert.equal(final.anchor.sessions,60);
  assert.equal(advanceRun(final,group(market,89)),false);
  assert.deepEqual(createBook(market).data.runs[0],final);
 });
 test(market+' missing or short histories stay out of coverage and gaps never invent returns',()=>{
  const run=startRun('Fresh','',day(0),[one,two,three]);
  const g=group(market,5);
  g.rows.splice(1,1);g.rows[1].path=g.rows[1].path.slice(1);
  advanceRun(run,g);
  assert.equal(run.points[0].n,1);
  close(run.points[0].mean,10);
  assert.equal(advanceRun(run,group(market,70)),false);
  assert.equal(run.points[2],null);
  const blank=startRun('Missing','',day(0),[two]);
  advanceRun(blank,g);
  assert.equal(blank.points[0].mean,null);
  assert.equal(blank.points[0].n,0);
 });
}
test('watchlist membership and local alert status are screen criteria',()=>{
 const s={i:1,rules:{...screenDefaults(),watch:'unread'}};
 const state={byTicker:new Map([['AAPL',{alerts:['New high'],unread:true}]])};
 observeScreen(s,group('US',0),state);
 state.byTicker.get('AAPL').unread=false;
 observeScreen(s,group('US',1),state);
 assert.deepEqual(changesFor(s).left,['AAPL']);
});
test('missing comparison data pauses alerts and resumes from the last usable close',t=>{
 storage(t);
 const b=createBook('US'),g=group('US',0);
 const state={...monitor.state(),changes:new Map(g.rows.map(r=>[r.ticker,{delta:1}]))};
 b.save('Improving',{...screenDefaults(),daily:'better'},1,g,state);
 const s=b.data.screens[0];
 assert.ok(s.pending);
 assert.equal(createBook('US').data.screens.length,1);
 state.prior=day(0);observeScreen(s,group('US',1),state);
 assert.equal(s.last.tickers.length,g.rows.length);
 state.prior=null;observeScreen(s,group('US',2),state);
 assert.equal(s.last.date,day(1));
 assert.equal(changesFor(s).left.length,0);
 state.prior=day(2);state.changes.get('AAPL').delta=-1;
 observeScreen(s,group('US',3),state);
 assert.deepEqual(changesFor(s).left,['AAPL']);
 assert.equal(s.prior.date,day(1));
});
test('malformed data and competing tabs cannot overwrite stored research',t=>{
 const values=storage(t),a=createBook('US'),b=createBook('US');
 a.toggle('AAPL');b.toggle('MSFT');
 assert.match(b.warning,/Another tab/);
 assert.deepEqual(createBook('US').data.picks,['AAPL']);
 const key=[...values.keys()][0];
 values.set(key,'{"bad":true}');
 const c=createBook('US');
 assert.match(c.warning,/could not/);
 c.toggle('AMD');
 assert.equal(values.get(key),'{"bad":true}');
});
