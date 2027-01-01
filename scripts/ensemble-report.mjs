// Strict public projection, shared by the cloud job and the Pages consumers.
// Never forward a branch response, arbitrary strings or per-stock data to Pages.
import {execFileSync} from 'node:child_process';
import {setTimeout as pause} from 'node:timers/promises';
import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {validDate} from '../quant-contract.js';
import {FORWARD_MODELS} from '../prediction-math.js';
import {requireState,US_DATE,US_TIME} from './ensemble-state.mjs';

function time(value){
 requireState(typeof value==='string'&&Number.isFinite(Date.parse(value))&&Date.parse(value)<=Date.now()+300000);
 return new Date(value).toISOString();
}
const count=n=>Number.isSafeInteger(n)&&n>=0&&n<=15000;
export function publicReview(data){
 const at=time(data.at),publishedAt=time(data.publishedAt);
 requireState(data.version===1&&publishedAt<=at&&Array.isArray(data.groups)&&data.groups.length===2);
 const groups=['US','IDX'].map(market=>{
  const g=data.groups.find(g=>g.market===market);
  requireState(g&&Array.isArray(g.windows)&&(g.cutoff===null||validDate(g.cutoff)));
  const cutoff=g.cutoff;
  if(!g.windows.length){
   requireState(market==='IDX');
   return {market,cutoff,windows:[]};
  }
  const registeredAt=time(g.registeredAt),checkedAt=time(g.checkedAt);
  const {asOf,sessions}=g;
  requireState(registeredAt<=checkedAt&&checkedAt<=at&&validDate(cutoff)&&cutoff>=US_DATE&&
   validDate(asOf)&&asOf>=cutoff&&asOf<=at.slice(0,10)&&count(sessions)&&g.windows.length===2);
  let total;
  const windows=[5,20].map(h=>{
   const w=g.windows.find(w=>w.h===h);
   const {scored,pending,withheld}=w;
   requireState([scored,pending,withheld].every(count));
   total??=scored+pending+withheld;
   requireState(total===scored+pending+withheld&&count(total)&&total>0&&
    Array.isArray(w.scores)&&w.scores.length===(scored?4:0)&&(!scored||sessions>=h));
   const scores=scored?FORWARD_MODELS.map(name=>{
    const m=w.scores.find(m=>m.name===name);
    requireState(m&&[m.rmse,m.mae,m.direction].every(n=>Number.isFinite(n)&&n>=0)&&m.direction<=1&&m.mae<=m.rmse+1e-10);
    return {name,rmse:m.rmse,mae:m.mae,direction:m.direction};
   }):[];
   return {h,scored,pending,withheld,scores};
  });
  if(market==='US')requireState(cutoff===US_DATE&&registeredAt===US_TIME&&total===5798);
  return {market,cutoff,registeredAt,asOf,sessions,checkedAt,windows};
 });
 return {version:1,at,publishedAt,groups};
}

export async function installReview(file,readLatest){
 let existing;
 try{existing=publicReview(JSON.parse(await readFile(file,'utf8')));}
 catch(e){if(e.code!=='ENOENT')throw e;}
 let raw;
 for(let attempt=0;attempt<3;attempt++){
  try{raw=await readLatest();break;}
  catch(error){
   if(attempt===2){
    if(!existing)throw error;
    console.warn('Cloud summary unavailable. Retaining verified review from '+existing.at);
    return;
   }
   await pause((attempt+1)*2000);
  }
 }
 const newest=publicReview(raw);
 if(existing&&existing.at>newest.at)throw Error('Rejecting an older cloud review.');
 if(existing)for(const g of existing.groups){
  const next=newest.groups.find(x=>x.market===g.market);
  if(g.registeredAt)requireState(g.registeredAt===next.registeredAt&&g.cutoff===next.cutoff&&next.asOf>=g.asOf,'Cohort changed or missing.');
 }
 await writeFile(file,JSON.stringify(newest)+'\n');
 console.log('Public forward scores verified',newest.at);
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 await installReview('dist/office/data/ensemble-review.json',()=>JSON.parse(execFileSync('gh',[
  'api','repos/Ridwanns/longhand-office/contents/ensemble-review.json?ref=codex%2Fensemble-data',
  '-H','Accept: application/vnd.github.raw+json'
 ],{encoding:'utf8',maxBuffer:64000,timeout:45000})));
}
