import {serveEnsembleReview} from './ensemble-forward.mjs';
import {serveObservations} from './observation-assets.mjs';
// Local Pages preview. Only published instruments may reach the existing public price adapter.
// Keep updates in memory, separate from published histories, research runs and private storage.
import http from 'node:http';
import {refreshIndices} from './world-indices.mjs';
import {readFile,realpath} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {collectNativePrices} from './native-prices-data.mjs';
import {nativePriceBucket,validateNativePriceFeed,selectNativePrice} from '../native-prices.js';

const root=await realpath(fileURLToPath(new URL('../dist/office/',import.meta.url)));
const load=async file=>JSON.parse(await readFile(path.join(root,'data',file),'utf8'));
const catalogue=await load('market.json');
const previous=validateNativePriceFeed(await load('native-prices.json'));
let indices=await load('world-indices.json'),indexCheck=0,refresh;
const pending=new Map(),recent=new Map();
let timer,blockedUntil=0,running=false;
async function flush(){
 timer=null;
 if(running)return;
 running=true;
 try{
  while(pending.size){
   const jobs=[...pending].slice(0,20);
   try{
    if(Date.now()<blockedUntil)throw Error('Source backoff');
    const quotes=Object.fromEntries(jobs.map(([key])=>[key,catalogue.quotes[key]]));
    const prior={format:previous.format,version:previous.version,generatedAt:new Date().toISOString(),quotes:Object.fromEntries(jobs.filter(([k])=>previous.quotes[k]).map(([k])=>[k,previous.quotes[k]]))};
    const feed=await collectNativePrices({publishedAt:catalogue.publishedAt,quotes},prior);
    if(feed.summary.rateLimited)blockedUntil=Date.now()+300000;
    for(const [key] of jobs){
     const [category,symbol]=key.split(':');
     const selected=selectNativePrice(previous.quotes[key],feed,category,symbol);
     if(selected.item?.quote)previous.quotes[key]=selected.item;
     const item=feed.quotes[key];
     recent.set(key,{at:Date.now(),item:item?.error?{...previous.quotes[key],error:item.error}:selected.item||item});
    }
   }catch(error){
    console.warn('Price check failed:',error.message);
    for(const [key] of jobs)recent.set(key,{at:Date.now(),item:{...previous.quotes[key],error:'Source refresh unavailable.'}});
   }finally{
    for(const [key,job] of jobs){pending.delete(key);job.resolve(recent.get(key).item);}
   }
  }
 }finally{running=false;}
}
function snapshot(key){
 const last=recent.get(key);
 if(last&&Date.now()-last.at<55000)return last.item;
 if(!pending.has(key)){
  pending.set(key,Promise.withResolvers());
  if(!timer&&!running)timer=setTimeout(flush,60);
 }
 return pending.get(key).promise;
}
const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript','.json':'application/json','.woff2':'font/woff2','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.txt':'text/plain','.csv':'text/csv'};
http.createServer(async(req,res)=>{
 const fail=code=>res.writeHead(code).end();
 if(!['127.0.0.1:4175','localhost:4175'].includes(req.headers.host)||req.headers['sec-fetch-site']==='cross-site')return fail(403);
 if(!['GET','HEAD'].includes(req.method))return fail(405);
 res.setHeader('Cache-Control','no-store');
 res.setHeader('X-Content-Type-Options','nosniff');
 try{
  const url=new URL(req.url,'http://127.0.0.1:4175');
  if(url.pathname==='/'||url.pathname==='/office')return res.writeHead(302,{Location:'/office/'}).end();
  if(!url.pathname.startsWith('/office/'))return fail(404);
  const name=decodeURIComponent(url.pathname.slice(8))||'index.html';
  if(name==='data/ensemble-review.json')return serveEnsembleReview(req,res);
  if(await serveObservations(req,res,url,name))return;
  const key=url.searchParams.get('instrument');
  if(name==='data/world-indices.json'){
   if(Date.now()-indexCheck>55000&&!refresh){
    refresh=refreshIndices(indices).then(rows=>{indices=rows;indexCheck=Date.now();}).finally(()=>{refresh=null;});
   }
   await refresh;
   return res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(indices));
  }
  if(key){
   const [category,symbol]=key.split(':');
   if(!Object.hasOwn(catalogue.quotes,key)||name!=='data/native-prices/'+nativePriceBucket(category,symbol)+'.json')return fail(404);
   const item=await snapshot(key);
   const feed={format:'longhand-native-prices',version:1,bucket:nativePriceBucket(category,symbol),generatedAt:new Date().toISOString(),quotes:{[key]:item}};
   validateNativePriceFeed(feed);
   return res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(feed));
  }
  if(!/^[a-zA-Z0-9_./=^+-]+$/.test(name)||name.includes('..'))return fail(404);
  const file=await realpath(path.resolve(root,name)),type=mime[path.extname(file)];
  if(!file.startsWith(root+path.sep)||!type)return fail(404);
  let body=await readFile(file);
  if(name==='index.html')body=body.toString().replace('<head>','<head><meta name="office-source-preview" content="enabled">');
  res.writeHead(200,{'Content-Type':type}).end(body);
 }catch{fail(404);}
}).listen(4175,'127.0.0.1',()=>console.log('Office preview · http://127.0.0.1:4175/office/'));
