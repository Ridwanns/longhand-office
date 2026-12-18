import test from 'node:test';
import assert from 'node:assert/strict';
import {subscribePrices,tradePreview} from '../linked-prices.js';

test('Streaming accepts a validated tick, ignores stale trades and sends only symbols',t=>{
 const save={WebSocket:globalThis.WebSocket,document:globalThis.document};
 const packet=JSON.stringify({type:'pricing',message:'CgROVkRBFR8F90IY4OLTlc9oKgNOTVMwCDgARaU8tr1lAEjhvdgBBPUCAEjhvf0CpTy2vQ=='});
 let socket,now=1797332302000;
 t.mock.method(Date,'now',()=>now);
 globalThis.document=new EventTarget();
 globalThis.WebSocket=class {
  constructor(){socket=this}
  send(payload){this.sent=JSON.parse(payload)}
  close(){this.closed=true}
 };
 const received=[];
 const stop=subscribePrices([{market:'US',ticker:'NVDA',quantity:4,cost:500},{market:'IDX',ticker:'BBCA'}],(l,q)=>received.push([l.ticker,q.price]),()=>{});
 try{
  socket.onopen();
  assert.deepEqual(socket.sent,{subscribe:['NVDA','BBCA.JK']});
  socket.onmessage({data:packet});socket.onmessage({data:'malformed'});
  assert.equal(received.length,1);assert.equal(received[0][0],'NVDA');
  now+=1800001;socket.onmessage({data:packet});
  assert.equal(received.length,1);
  document.hidden=true;document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(socket.closed,true);
 }finally{stop();Object.assign(globalThis,save)}
});
test('Preview nets fees on a sell and adds them for a buy without placing an order',()=>{
 let output,refresh;
 const form={elements:{side:{value:'Buy'},quantity:{valueAsNumber:5},price:{valueAsNumber:100},fee:{valueAsNumber:5}},
  addEventListener(_,fn){refresh=fn},querySelector(){return {after(el){output=el}}}};
 const previous=globalThis.document;
 globalThis.document={createElement:()=>({})};
 try{
  tradePreview(form,{currency:'USD'});
  assert.match(output.textContent,/505 USD/);
  form.elements.side.value='Sell';refresh();assert.match(output.textContent,/495 USD/);
  form.elements.price.valueAsNumber=NaN;refresh();assert.equal(output.textContent,'');
 }finally{globalThis.document=previous}
});
