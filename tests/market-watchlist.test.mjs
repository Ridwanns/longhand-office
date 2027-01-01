import test from 'node:test';
import assert from 'node:assert/strict';
import {createWatchlist,savedMarketTickers} from '../market-watchlist.js';

const us={market:'US',breadth:{date:'2026-12-31'}},idx={market:'IDX',breadth:{date:'2026-12-30'}};
const rows=(ticker,scores)=>[{ticker,windows:scores.map(expanded=>expanded===null?null:{expanded})}];
function setup(){
 globalThis.location=new URL('https://example.org/office/?scan=watchlist#quant/view/intelligence');
 const db=new Map([['longhand-office.watchlists.v1','existing preference']]);
 globalThis.localStorage={getItem:key=>db.get(key)??null,setItem:(key,value)=>db.set(key,value)};
 return db;
}

test('US and IDX watchlists isolate matching symbols, workspace and application path',()=>{
 const db=setup(),watch=createWatchlist();
 assert.equal(db.size,1);
 assert.equal(watch.toggle('US','NICK'),true);
 assert.equal(watch.toggle('IDX','NICK'),true);
 assert.equal(watch.toggle('US','WFC-PC'),true);
 assert.equal(watch.toggle('IDX','WFC-PC'),false);
 assert.equal(watch.toggle('US','<script>'),false);
 assert.equal(watch.toggle('FX','USD'),false);
 assert.deepEqual(watch.tickers('US'),['NICK','WFC-PC']);
 assert.equal(watch.toggle('US','NICK'),false);
 const restored=createWatchlist();
 assert.equal(restored.has('US','NICK'),false);
 assert.equal(restored.has('IDX','NICK'),true);
 assert.deepEqual(restored.tickers('US'),['WFC-PC']);
 assert.equal(db.size,2);
 assert.equal(db.get('longhand-office.watchlists.v1'),'existing preference');
 location.search='?restored-workspace=00000000-0000-4000-8000-000000000001';
 assert.deepEqual(createWatchlist().tickers('US'),[]);
 location.href='https://example.org/different/';
 assert.deepEqual(createWatchlist().tickers('IDX'),[]);
});

test('Markets import only proposes matching unsaved tickers and leaves original preferences intact',()=>{
 const db=setup(),watch=createWatchlist(),key='longhand-office.watchlists.v1';
 const changes=new Map([['AAPL',{}],['NVDA',{}],['BBCA',{}]]);
 assert.deepEqual(savedMarketTickers('US',changes,watch),[]);
 const raw=JSON.stringify({us:['AAPL','AAPL','NVDA','DELISTED','<bad>'],idx:['BBCA']});
 db.set(key,raw);
 watch.toggle('US','NVDA');
 assert.deepEqual(savedMarketTickers('US',changes,watch),['AAPL']);
 assert.deepEqual(savedMarketTickers('IDX',changes,watch),['BBCA']);
 assert.equal(db.get(key),raw);
});

test('Automatic alerts include thresholds and distinguish unavailable data from zero',()=>{
 setup();
 const watch=createWatchlist();
 for(const ticker of ['BBCA','ADRO','AMMN','BMRI','TLKM'])watch.toggle('IDX',ticker);
 const changes=new Map([
  ['BBCA',{high:true,entered:true,day:3,delta:5}],
  ['ADRO',{low:true,exited:true,day:-3,delta:-5}],
  ['AMMN',{day:null,delta:NaN}],
  ['BMRI',{day:0,delta:-4.99}]
 ]);
 const review=()=>watch.review(idx,1,changes);
 const [up,down,missing,quiet,absent]=review();
 assert.deepEqual(up.alerts,['New high','Entered top 10%','Moved +3.00%','Score +5.00']);
 assert.deepEqual(down.alerts,['New low','Left top 10%','Moved −3.00%','Score −5.00']);
 assert.ok(up.unread&&down.unread&&missing.available&&quiet.available&&!absent.available);
 for(const item of [missing,quiet,absent]){
  assert.equal(item.unread,false);
  assert.deepEqual(item.alerts,[]);
 }
 assert.equal(watch.configure({move:0,score:10}),false);
 assert.equal(watch.configure({score:Infinity}),false);
 assert.deepEqual(watch.rules,{move:3,score:5});
 assert.equal(watch.configure({move:3.1,score:4.99}),true);
 assert.deepEqual(review()[0].alerts,['New high','Entered top 10%','Score +5.00']);
 assert.deepEqual(review()[3].alerts,['Score −4.99']);
 assert.deepEqual(createWatchlist().rules,{move:3.1,score:4.99});
 assert.equal(watch.toggle('IDX','TLKM'),false);
 assert.equal(review().length,4);
});

test('Read status is isolated by market, ticker, horizon and closing session',()=>{
 setup();
 const watch=createWatchlist();
 watch.toggle('US','NICK');
 watch.toggle('US','AAPL');
 watch.toggle('IDX','NICK');
 const changes=new Map([['NICK',{day:5}],['AAPL',{low:true}]]);
 watch.markRead(us,1,changes,'NICK');
 const next=createWatchlist();
 const unread=(group=us,i=1)=>next.review(group,i,changes).map(item=>item.unread);
 assert.deepEqual(unread(),[false,true]);
 assert.deepEqual(unread(idx),[true]);
 assert.deepEqual(unread(us,0),[true,true]);
 assert.deepEqual(unread(us,2),[true,true]);
 next.markRead(us,1,changes);
 assert.deepEqual(unread(),[false,false]);
 changes.set('NICK',{day:6});
 assert.deepEqual(unread(),[false,false]);
 changes.set('NICK',{day:6,high:true});
 assert.deepEqual(unread(),[true,false]);
 next.markRead(us,1,changes);
 changes.set('NICK',{day:-6});
 assert.deepEqual(unread(),[true,false]);
 next.markRead(us,1,changes);
 changes.set('NICK',{day:6});
 assert.deepEqual(unread(),[false,false]);
 const later={market:'US',breadth:{date:'2027-01-04'}};
 assert.deepEqual(unread(later),[true,true]);
 next.markRead(later,1,changes);
 next.markRead(us,1,changes);
 assert.deepEqual(unread(later),[false,false]);
 next.toggle('US','NICK');
 next.toggle('US','NICK');
 assert.deepEqual(unread(later),[false,true]);
});

test('Visits compare full scores only with the preceding distinct watched close, even after reload',()=>{
 const db=setup(),watch=createWatchlist();
 const first={...us,rows:[...rows('AAPL',[0,61.22,null]),...rows('MSFT',[95,90,85])]};
 const second={market:'US',breadth:{date:'2027-01-08'},rows:rows('AAPL',[22,53.21,78])};
 const third={market:'US',breadth:{date:'2027-01-11'},rows:rows('AAPL',[null,60.07,71])};
 const review=(w,g,i,score)=>w.review(g,i,new Map([['AAPL',{score,day:-5}]]))[0];
 watch.visit(first);
 assert.equal(db.size,1);
 watch.toggle('US','AAPL');
 watch.visit(first);
 assert.equal(review(watch,first,1,61.22).sinceDate,null);
 assert.ok(!Array.from(db.values()).some(value=>value.includes('MSFT')));
 watch.visit(second);
 const restored=createWatchlist();
 restored.visit(second);
 assert.equal(review(restored,second,1,53.21).sinceDate,'2026-12-31');
 assert.equal(review(restored,second,1,53.21).sinceDelta,-8.01);
 assert.equal(review(restored,second,0,22).sinceDelta,22);
 assert.equal(review(restored,second,2,78).sinceDelta,null);
 const revised={...second,rows:rows('AAPL',[24,54.07,75])};
 restored.visit(revised);
 assert.equal(review(restored,revised,1,54.07).sinceDelta,-7.15);
 restored.visit(first);
 assert.equal(review(restored,first,1,61.22).unread,false);
 restored.visit(third);
 assert.equal(review(restored,third,1,60.07).sinceDate,'2027-01-08');
 assert.equal(review(restored,third,0,null).sinceDelta,null);
 assert.equal(review(restored,third,1,60.07).sinceDelta,6);
 assert.equal(review(restored,third,2,71).sinceDelta,-4);
 assert.ok(!Array.from(db.values()).some(value=>value.includes('2026-12-31')));
});

test('Corrupt storage, access failure and simultaneous writes never overwrite existing records',()=>{
 const db=setup(),watch=createWatchlist(),other=createWatchlist();
 watch.toggle('US','AAPL');
 other.toggle('IDX','BBCA');
 assert.equal(other.persistent,false);
 assert.equal(other.has('IDX','BBCA'),true);
 assert.deepEqual(createWatchlist().tickers('US'),['AAPL']);
 const key=[...db.keys()].at(-1);
 for(const raw of ['{',JSON.stringify({US:{AAPL:{read:null}},IDX:{},rules:{move:3,score:5}})]){
  db.set(key,raw);
  const damaged=createWatchlist();
  assert.equal(damaged.persistent,false);
  assert.equal(damaged.toggle('IDX','BBCA'),true);
  assert.equal(db.get(key),raw);
 }
 db.delete(key);
 localStorage.setItem=()=>{throw Error('Quota');};
 const full=createWatchlist();
 assert.equal(full.toggle('IDX','BBCA'),true);
 assert.equal(full.persistent,false);
 assert.equal(db.has(key),false);
 localStorage.getItem=()=>{throw Error('Unavailable');};
 const offline=createWatchlist();
 assert.equal(offline.persistent,false);
 assert.equal(offline.toggle('US','AAPL'),true);
});
