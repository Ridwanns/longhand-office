import assert from 'node:assert/strict';
import test from 'node:test';
import {screenDefaults,screenError,screenFromView,screenRows,screenStore} from '../smart-screener.js';

const rows=[
 {ticker:'A',sector:'Energy',pe:20,finance:{yield:5},profitRank:70,activity:{volume:1000000},
  windows:[{momentum:70,risk:40,expanded:65},{momentum:30,risk:50,expanded:50},null]},
 {ticker:'B',sector:'Technology',pe:null,finance:{yield:-2},profitRank:0,activity:{volume:3000},
  windows:[{momentum:100,risk:0,expanded:30},null,null]},
 {ticker:'C',sector:null,pe:null,profitRank:null,windows:[null,null,null]}
];
const state={
 sectorMap:new Map([['Energy',{spread:1,delta:-1}],['Technology',{spread:-2,delta:null}]]),
 changes:new Map([['A',{day:1,delta:2,high:true,rank:92,entered:true}],['B',{day:-1,rank:20,delta:null}],['C',{day:null}]]),
 byTicker:new Map([['A',{alerts:['New high'],unread:true}],['C',{alerts:[],unread:false}]])
};
const matches=(values,i=0)=>screenRows(rows,state,{...screenDefaults(),...values},i).map(r=>r.ticker);
test('All ranges are inclusive, use the selected window and preserve published scores',()=>{
 const before=structuredClone(rows);
 const all={yieldMin:'5',yieldMax:'5',momentumMin:'70',profitRankMin:'70',riskMax:'40',volumeMin:'1000000',expandedMin:'65'};
 assert.deepEqual(matches(all),['A']);
 assert.deepEqual(matches(all,1),[]);
 assert.deepEqual(matches({...all,volumeMin:'1000001'}),[]);
 assert.deepEqual(matches({...all,valuation:'pe',yieldMin:'100',peMax:'20'}),['A']);
 assert.deepEqual(matches({...all,valuation:'pe',peMax:'19.99'}),[]);
 assert.deepEqual(rows,before);
});
test('Zero, losses and missing data are distinct',()=>{
 assert.deepEqual(matches({},2),['A','B','C']);
 assert.deepEqual(matches({yieldMax:'0'}),['B']);
 assert.deepEqual(matches({riskMax:'0',profitRankMax:'0'}),['B']);
 assert.deepEqual(matches({valuation:'pe',peMin:'0'}),['A']);
 assert.deepEqual(matches({volumeMin:'0'}),['A','B']);
 assert.deepEqual(matches({momentumMin:'0'},2),[]);
 assert.deepEqual(matches({sector:'missing'}),['C']);
});
test('Invalid numeric inputs produce an explanation and no matches',()=>{
 for(const invalid of [{momentumMin:'101'},{riskMax:'-1'},{volumeMin:'-1'},{valuation:'pe',peMin:'-1'},
  {yieldMin:'5.5',yieldMax:'5'},{profitRankMin:'1e2'},{riskMax:'NaN'},{volumeMin:'1,000'},{expandedMin:' '}]){
  assert.ok(screenError({...screenDefaults(),...invalid}));
  assert.deepEqual(matches(invalid),[]);
 }
 assert.equal(screenError({...screenDefaults(),yieldMin:'-2.5',riskMax:'.5'}),'');
});
test('Daily, sector and watchlist conditions intersect with factors',()=>{
 for(const daily of ['gain','high','better','leaders','entered']){
  assert.deepEqual(matches({daily,rotation:'falling',sector:'Energy',watch:'unread',yieldMin:'5'}),['A']);
 }
 assert.deepEqual(matches({daily:'loss',rotation:'negative',watch:'outside'}),['B']);
 assert.deepEqual(matches({daily:'loss',rotation:'falling'}),[]);
 assert.deepEqual(matches({rotation:'rising'}),[]);
 assert.deepEqual(matches({daily:'worse'}),[]);
 assert.deepEqual(matches({watch:'watched'}),['A','C']);
 assert.deepEqual(matches({watch:'alerts'}),['A']);
});
test('Presets are independent starting points',()=>{
 for(const name of ['value','breakout','alerts'])assert.deepEqual(matches(screenDefaults(name)),['A']);
 assert.deepEqual(matches(screenDefaults('steady')),['A','B']);
 assert.deepEqual(matches(screenDefaults('leaders')),[]);
 const rules=screenDefaults('value');rules.yieldMin='12';
 assert.equal(screenDefaults('value').yieldMin,'5');
});
test('Screen these stocks transfers the monitor selection, including all-market watchlist search',()=>{
 for(const [view,filter,key,expected] of [['changes','high','daily','high'],['sectors','Energy','sector','Energy'],
  ['watchlist','unread','watch','unread'],['watchlist','all','watch','watched']]){
  assert.deepEqual(screenFromView(view,filter,''),{...screenDefaults(),[key]:expected});
 }
 assert.deepEqual(screenFromView('watchlist','all','A'),screenDefaults());
});
test('Saved screens are scoped by path, workspace and exchange and tolerate unavailable storage',t=>{
 const values=new Map(),store=screenStore();
 const original=['location','localStorage'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]);
 t.after(()=>{for(const [k,d] of original)if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];});
 Object.defineProperty(globalThis,'location',{configurable:true,value:new URL('https://example.org/office/')});
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
  setItem:(k,v)=>values.set(k,v),getItem:k=>values.get(k),removeItem:k=>values.delete(k)
 }});
 const rules=screenDefaults('steady');
 assert.equal(store.save('IDX',rules,2),true);
 assert.equal(store.load('US'),null);
 location.search='?test-workspace=12345678-1234-1234-1234-123456789abc';
 assert.equal(store.load('IDX'),null);
 location.search='';location.pathname='/other/';
 assert.equal(store.load('IDX'),null);
 location.pathname='/office/';
 assert.deepEqual(store.load('IDX'),{rules,i:2});
 const key=[...values.keys()][0];
 for(const invalid of ['bad',JSON.stringify({rules,i:7}),JSON.stringify({rules:{...rules,daily:'toString'},i:0}),
  JSON.stringify({rules:{...rules,sector:'<script>'},i:1})]){
  values.set(key,invalid);assert.equal(store.load('IDX'),null);
 }
 assert.equal(store.remove('IDX'),true);
 assert.equal(values.size,0);
 delete globalThis.localStorage;
 assert.equal(store.save('IDX',rules,0),false);
 assert.equal(store.load('IDX'),null);
});
