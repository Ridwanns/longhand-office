// Read-only smoke check. No trading, storage or publication side effects.
import {pathToFileURL} from 'node:url';
import {assertPatchedNode} from './node-security.mjs';
import {readTrade} from '../market-stream.js';

const jakartaDay=time=>new Date(time+7*3600000).toISOString().slice(0,10);
export function openingTrade(message,previous,now=Date.now()){
 const q=readTrade(message,'idx','BBCA',now);
 if(!q||q.session!==1||q.time>now||now-q.time>1800000||q.time<=previous)return null;
 const day=jakartaDay(now);
 const open=Date.parse(day+'T09:00:00+07:00');
 const weekday=new Date(open).getUTCDay();
 if(weekday===0||weekday===6||q.time<open||q.time>=open+(weekday===5?150:180)*60000)return null;
 return {symbol:q.symbol,exchange:q.exchange,currency:q.currency,price:q.price,
  observedAt:new Date(q.time).toISOString(),receivedAt:new Date(now).toISOString()};
}
export async function verifyIdxStream({timeout=120000}={}){
 assertPatchedNode();
 return new Promise((resolve,reject)=>{
  const ws=new WebSocket('wss://streamer.finance.yahoo.com/?version=2');
  const observations=[];
  const send=()=>{if(ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify({subscribe:['BBCA.JK']}))};
  const renew=setInterval(send,15000);
  let done=false;
  function finish(error){
   if(done)return;
   done=true;clearInterval(renew);clearTimeout(limit);
   ws.close();
   if(error)reject(error);else resolve(observations);
  }
  const limit=setTimeout(()=>finish(Error('No confirmed pair of morning BBCA.JK observations. Accepted '+observations.length+'.')),timeout);
  ws.onopen=send;
  ws.onerror=()=>finish(Error('Yahoo Finance WebSocket unavailable.'));
  ws.onclose=()=>finish(Error('Yahoo Finance closed the stream before verification.'));
  ws.onmessage=({data})=>{
   const q=openingTrade(data,observations.length?Date.parse(observations.at(-1).observedAt):0);
   if(!q)return;
   observations.push(q);
   if(observations.length===2)finish();
  };
 });
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{console.log(JSON.stringify(await verifyIdxStream()))}
 catch(error){console.error(error.message);process.exitCode=1}
}
