import test from 'node:test';
import assert from 'node:assert/strict';
import {consensus,heldSymbols,ranked,relevant,names} from '../screener-model.js';
import {gzipSync} from 'node:zlib';
import {mkdir,mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {updateSignals,replayOrders,publishScreener} from '../scripts/screener-data.mjs';

const buy=['Enter','Add','Enter','Enter','Hold','Hold','Hold'];
const row=(date,orders=buy)=>({date,key:'US:AAPL',market:'US',...consensus(orders)});
test('Agreement requires four valid votes and separates mixed signals from hold',()=>{
 assert.equal(consensus(buy).label,'Buy');
 assert.equal(consensus(['Exit','Trim','Exit','Exit','Hold','Add','Enter']).label,'Sell');
 assert.equal(consensus(['Exit','Trim','Exit','Hold','Hold','Add','Enter']).label,'Mixed');
 assert.equal(consensus(Array(7).fill('Hold')).strength,7);
 assert.equal(consensus(buy.slice(1)),null);
 assert.equal(consensus([...buy.slice(1),'Unknown']),null);
});
test('Screen ranks agreement and numeric metrics with nulls last, filtering by exchange and positive volume',()=>{
 const a={...row('1'),rsi:91,volume:10};
 const b={...row('1',Array(7).fill('Add')),key:'IDX:BBCA',market:'IDX',volume:0,rsi:null};
 assert.deepEqual(ranked([a,b]),[b,a]);
 assert.deepEqual(ranked([a,b],{metric:'rsi'}),[a,b]);
 assert.deepEqual(ranked([a,b],{liquid:true,signal:'Buy'}),[a]);
 assert.deepEqual(ranked([a,b],{market:'IDX',term:'bbca'}),[b]);
 assert.deepEqual(ranked([a,b],{signal:'Sell'}),[]);
});
test('Only new closes generate changes, including a single dissenting model',()=>{
 const initial=updateSignals(null,[row('01')],'a');
 assert.deepEqual(initial.events,[]);
 const orders=[...buy.slice(0,6),'Trim'];
 const next=updateSignals(initial,[row('02',orders)],'b');
 assert.deepEqual(next.events,[{key:'US:AAPL',date:'02',from:'Buy',to:'Buy',diff:[[names[6],'Hold','Sell']],stamp:'b'}]);
 assert.deepEqual(updateSignals(next,[row('02'),row('01')],'c'),next);
 assert.deepEqual(updateSignals(next,[row('03',orders)],'c').events,next.events);
});
test('Only current holding periods qualify, including after closing and reopening',()=>{
 const trade=(id,side,symbol='AAPL')=>({id:String(id),date:'2026-01-0'+id,side,symbol,quantity:1,price:10,fee:0,note:''});
 const positions=heldSymbols([{currency:'USD',transactions:[trade(1,'Buy'),trade(2,'Sell'),trade(3,'Buy'),trade(4,'Buy'),trade(5,'Sell')]},
  {currency:'IDR',transactions:[trade(1,'Buy','BBCA.JK')]},
  {currency:'USD',transactions:[trade(1,'Buy','MSFT'),trade(2,'Sell','MSFT')]}]);
 assert.deepEqual([...positions],[['US:AAPL','2026-01-03'],['IDX:BBCA','2026-01-01']]);
 assert.deepEqual(relevant([row('2026-01-02'),row('2026-01-03')],positions),[row('2026-01-03')]);
});
test('Replay requires adjusted history and never assumes a fill on zero volume',()=>{
 const bars=Array.from({length:410},(_,i)=>({date:String(1000+i),adjusted:100+i,volume:0}));
 assert.equal(replayOrders(bars.slice(0,381)),null);
 assert.equal(replayOrders([...bars,{adjusted:null}]),null);
 assert.equal(replayOrders(bars)[0],'Enter');
 bars.at(-1).volume=100;
 assert.equal(replayOrders(bars)[0],'Hold');
});
test('Signal publication keeps raw directory intact and finds tickers without bars',async t=>{
 const root=await mkdtemp(join(tmpdir(),'office-screen-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 for(const dir of ['.forward-test','.pages-data','dist/office/data'])await mkdir(join(root,dir),{recursive:true});
 const directory=join(root,'.pages-data','screener.json');
 await writeFile(directory,'raw directory');
 await writeFile(join(root,'.forward-test','seed.gz'),gzipSync('{"US":{},"IDX":{}}'));
 await writeFile(join(root,'.pages-data','forward.json'),JSON.stringify({models:names,markets:{US:{},IDX:{}}}));
 await publishScreener(root,root,{histories:[],instruments:[{market:'US',ticker:'AAA',instrumentType:'EQUITY'}]});
 assert.equal(await readFile(directory,'utf8'),'raw directory');
 const report=JSON.parse(await readFile(join(root,'dist','office','data','screener.json'),'utf8'));
 assert.equal(report.rows[0].label,'Unrated');
 assert.equal(report.rows[0].key,'US:AAA');
});
