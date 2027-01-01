// Local only. The caller owns the same snapshot lease as the price refresh.
import {createHash,randomUUID} from 'node:crypto';
import {readFile,writeFile,readdir,mkdir,rename} from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {withSnapshotLock} from './pages-snapshot.mjs';
import {assertPatchedNode} from './node-security.mjs';
import {prepareHistory} from '../quant-history.js';
import {configFor,validDate} from '../quant-contract.js';
import {MIN_OBSERVATIONS} from '../quant-math.js';
import {validateClosingHistory} from '../portfolio-close-prices.js';
import {FORWARD_START,FORWARD_MODELS,forwardPoints,registrationEligibility,predictionOutcome} from '../prediction-math.js';

const horizons=[5,20],now=()=>new Date().toISOString();
const sha=data=>createHash('sha256').update(data).digest('hex');
const dirName='validation/ensemble-forward';
const format='longhand-ensemble-wave-1';
const fkey=(ticker,h)=>ticker+':'+h;
const average=xs=>xs.reduce((a,x)=>a+x,0)/xs.length;
const reason=(market,cutoff,at)=>registrationEligibility({status:'completed',config:{market},
 dataset:{observations:[{date:cutoff}],metadata:{lastCompletedSession:cutoff}}},at);

function verifySource(raw,entry,publishedAt,at){
 const history=validateClosingHistory(JSON.parse(raw),entry,Date.parse(at));
 if(Date.parse(history.metadata.retrievedAt)>Date.parse(publishedAt)+300000)throw Error('Source postdates publication.');
 return history;
}

export async function freezeWave(market,entries,source,read,clock=now){
 const cutoff=entries.reduce((d,e)=>validDate(e.latestCompleted)&&e.latestCompleted>d?e.latestCompleted:d,'');
 if(!cutoff||cutoff<FORWARD_START)return {waiting:'No eligible completed publication yet.',cutoff};
 const started=clock(),blocked=reason(market,cutoff,started);
 if(blocked)return {waiting:blocked,cutoff};
 const members=[],exclusions={};
 const exclude=label=>{exclusions[label]=(exclusions[label]||0)+1;};
 for(const entry of entries){
  if(entry.modelCutoff!==cutoff||entry.latestCompleted!==cutoff||!entry.latestCompletedUsable||entry.modelObservations<MIN_OBSERVATIONS){
   exclude('Older, unusable or insufficient history');continue;
  }
  const config=configFor({market,ticker:entry.ticker,basis:'adjusted',cutoff,horizon:20});
  const raw=await read(entry);
  const {metadata,rows}=verifySource(raw,entry,source.publishedAt,started);
  if(metadata.instrumentType!=='EQUITY'){exclude('Non-equity');continue;}
  const {observations}=prepareHistory(rows,config,metadata);
  if(observations.at(-1).date!==cutoff||observations.length!==entry.modelObservations||
     rows.findLast(r=>r.complete)?.date!==cutoff)throw Error('Inconsistent history for '+entry.ticker);
  const prices=observations.map(r=>r.price);
  members.push({ticker:entry.ticker,basePrice:prices.at(-1),sourceHash:metadata.sourceHash,
   historyHash:sha(raw),retrievedAt:metadata.retrievedAt,observations:prices.length,
   points:horizons.map(h=>forwardPoints(prices,market,h))});
 }
 const registeredAt=clock(),late=reason(market,cutoff,registeredAt);
 if(late||!members.length)return {waiting:late||'No eligible equities.',cutoff};
 return {format,market,cutoff,registeredAt,source,exclusions,members};
}

export function reviewMember(wave,member,h,history,publishedAt,checkedAt,previous){
 const {market,cutoff,registeredAt}=wave,{ticker,basePrice}=member;
 const {values}=member.points[horizons.indexOf(h)];
 const p={market,ticker,cutoff,registeredAt,basePrice,horizon:h,basis:'adjusted',
  currency:market==='US'?'USD':'IDR',forecasts:FORWARD_MODELS.map(name=>({name,logReturn:values[name],interval:null}))};
 if(!history||history.metadata.instrumentType!=='EQUITY')return {state:'withheld',reason:'History unavailable'};
 const m=history.metadata;
 const outcomeEvidence={provider:'Yahoo Finance',sourceUrl:m.sourceUrl,sourceHash:m.sourceHash,retrievedAt:m.retrievedAt,publishedAt};
 try{
  const candidate=predictionOutcome(p,{metadata:{...m,outcomeEvidence},rows:history.rows},checkedAt);
  if(!candidate)return previous?{state:'withheld',reason:'Window missing'}:{state:'pending'};
  if(previous&&previous.rows.some((r,i)=>r.date!==candidate.rows[i].date||Math.abs(r.price-candidate.rows[i].price)>r.price*1e-8))
   return {state:'withheld',reason:'Window revised'};
  return {state:'scored',outcome:previous||candidate};
 }catch(e){return {state:'withheld',reason:e.message};}
}

export function summarize(results){
 const scored=results.filter(r=>r.state==='scored'),count=state=>results.filter(r=>r.state===state).length;
 return {scored:scored.length,pending:count('pending'),withheld:count('withheld'),models:!scored.length?[]:FORWARD_MODELS.map(name=>{
  const scores=scored.map(r=>r.outcome.scores.find(s=>s.name===name));
  return {name,rmse:Math.sqrt(average(scores.map(s=>s.error**2))),mae:average(scores.map(s=>s.absoluteError)),
   direction:average(scores.map(s=>Number(s.directionMatched)))};
 })};
}

// Write each registration and each first settlement exactly once. Never amend
// the original window when the provider rewrites adjusted history.
async function append(dir,prefix,value){
 const raw=JSON.stringify(value),digest=sha(raw),temp=path.join(dir,randomUUID()+'.tmp');
 await writeFile(temp,raw,{flag:'wx'});
 await rename(temp,path.join(dir,prefix+'-'+digest+'.json'));
 return digest;
}
async function retained(dir,name){
 const raw=await readFile(path.join(dir,name),'utf8');
 if(!name.endsWith('-'+sha(raw)+'.json'))throw Error('Changed forward record: '+name);
 return JSON.parse(raw);
}
function report(groups,source,at){
 const lines=['# Ensemble forward test','', 'Reviewed '+at+' against the Yahoo adjusted-close publication of '+source.publishedAt+'.',
  '', 'The December 2026 weights are fixed. Each market has one registration wave. These records stay separate from individual browser forecasts.',''];
 for(const group of groups){
  const {market,cutoff,waiting,registeredAt,exclusions,summary,digest}=group;
  lines.push('## '+market+(cutoff?' · close of '+cutoff:''),'');
  if(waiting){lines.push('Awaiting registration. '+waiting,'');continue;}
  lines.push('Registered '+registeredAt+'. [Frozen inputs and forecasts](./'+market+'-wave-'+digest+'.json).','',
   ...Object.entries(exclusions).map(([label,n])=>'- '+label+' · '+n.toLocaleString('en-US')),'');
  for(const [h,s] of Object.entries(summary)){
   lines.push('### '+h+' sessions','',s.scored+' scored · '+s.pending+' pending · '+s.withheld+' withheld','');
   if(!s.scored)continue;
   lines.push('| Model | RMSE (log pp) | MAE (log pp) | Direction |','| --- | ---: | ---: | ---: |');
   for(const m of s.models)lines.push('| '+m.name+' | '+(100*m.rmse).toFixed(4)+' | '+(100*m.mae).toFixed(4)+' | '+(100*m.direction).toFixed(1)+'% |');
   lines.push('');
  }
 }
 return lines.concat(['Lower error is better. The four models share each scored window. Revisions and invalid data are withheld. A single wave cannot establish lasting accuracy or profitability.','']).join('\n');
}

export async function runWave(root){
 const dir=path.join(root,dirName),base=path.join(root,'.pages-data');
 const raw=await readFile(path.join(base,'manifest.json'),'utf8'),manifest=JSON.parse(raw);
 const {publishedAt,histories}=manifest,source={publishedAt,manifestHash:sha(raw)};
 if(manifest.format!=='longhand-public-market-data'||manifest.version!==1||!Array.isArray(histories)||!histories.length||
    !Number.isFinite(Date.parse(publishedAt))||Date.parse(publishedAt)>Date.now()||
    new Set(histories.map(e=>e.file)).size!==histories.length)throw Error('Invalid forward publication.');
 for(const e of histories)if(!['US','IDX'].includes(e.market)||!/^([A-Z]{1,6})(?:-[A-Z]{1,3})?$/.test(e.ticker)||
    e.file!=='history/'+e.market+'-'+e.ticker+'.json')throw Error('Invalid history path.');
 const read=e=>readFile(path.join(base,e.file),'utf8');
 await mkdir(dir,{recursive:true});
 const files=await readdir(dir),groups=[];
 for(const market of ['US','IDX']){
  const entries=histories.filter(e=>e.market===market),index=new Map(entries.map(e=>[e.ticker,e]));
  const prefix=market+'-wave',saved=files.filter(f=>f.startsWith(prefix+'-'));
  const reviews=files.filter(f=>f.startsWith(market+'-settled-'));
  if(saved.length>1||(!saved.length&&reviews.length))throw Error('Ambiguous or missing original wave.');
  const wave=saved.length?await retained(dir,saved[0]):await freezeWave(market,entries,source,read);
  if(wave.waiting){groups.push({market,...wave});continue;}
  if(wave.format!==format||wave.market!==market||!wave.members.length||reason(market,wave.cutoff,wave.registeredAt))throw Error('Invalid wave.');
  const digest=saved.length?saved[0].slice(-69,-5):await append(dir,prefix,wave);
  const prior=new Map(),added=[],results={5:[],20:[]},issues=[];
  for(const file of reviews){
   const part=await retained(dir,file);
   if(part.digest!==digest)throw Error('Settlement from another wave.');
   for(const [key,value] of part.added){
    if(prior.has(key))throw Error('Duplicate settlement.');
    prior.set(key,value);
   }
  }
  const checkedAt=now();
  for(const member of wave.members){
   const entry=index.get(member.ticker);
   const same=wave.source.manifestHash===source.manifestHash&&!prior.size;
   let history=null,issue;
   if(!same&&entry){
    try{history=verifySource(await read(entry),entry,publishedAt,checkedAt);}
    catch(e){issue=e.message;}
   }
   for(const h of horizons){
    const key=fkey(member.ticker,h),old=prior.get(key);
    const r=same?{state:'pending'}:reviewMember(wave,member,h,history,publishedAt,checkedAt,old);
    if(r.state==='scored'&&!old)added.push([key,r.outcome]);
    if(r.state==='withheld')issues.push({key,reason:issue||r.reason});
    results[h].push(r);
   }
  }
  if(added.length)await append(dir,market+'-settled',{digest,added});
  groups.push({market,cutoff:wave.cutoff,registeredAt:wave.registeredAt,digest,exclusions:wave.exclusions,
   summary:{5:summarize(results[5]),20:summarize(results[20])},issues});
 }
 const at=now();
 await writeFile(path.join(dir,'review.json'),JSON.stringify({at,source,groups},null,2));
 await writeFile(path.join(dir,'report.md'),report(groups,source,at));
 console.log(report(groups,source,at));
 return groups;
}
// The loopback UI gets counts and summary statistics only. Never include the
// private registry, paths, source hashes, exclusion log or individual stocks.
export function aggregateReview({at,groups}){
 if(!Number.isFinite(Date.parse(at))||!Array.isArray(groups)||groups.length!==2)throw Error('Invalid local review.');
 return {at:new Date(at).toISOString(),groups:['US','IDX'].map(market=>{
  const g=groups.find(x=>x.market===market);
  const cutoff=validDate(g.cutoff)?g.cutoff:null;
  if(g.waiting)return {market,cutoff,windows:[]};
  if(!cutoff||!Number.isFinite(Date.parse(g.registeredAt)))throw Error('Incomplete wave.');
  const windows=horizons.map(h=>{
   const {scored,pending,withheld,models}=g.summary[h];
   if(![scored,pending,withheld].every(n=>Number.isSafeInteger(n)&&n>=0))throw Error('Invalid sample counts.');
   const scores=scored?FORWARD_MODELS.map(name=>{
    const {rmse,mae,direction}=models.find(m=>m.name===name);
    if(![rmse,mae,direction].every(v=>Number.isFinite(v)&&v>=0)||direction>1)throw Error('Invalid review metrics.');
    return {name,rmse,mae,direction};
   }):[];
   return {h,scored,pending,withheld,scores};
  });
  return {market,cutoff,registeredAt:new Date(g.registeredAt).toISOString(),windows};
 })};
}
export async function serveEnsembleReview(req,res){
 if(req.headers['sec-fetch-site']==='cross-site'||req.headers.origin&&req.headers.origin!=='http://'+req.headers.host)
  return res.writeHead(403).end();
 res.setHeader('Cache-Control','no-store');
 res.setHeader('X-Content-Type-Options','nosniff');
 try{
  const raw=await readFile(new URL('../validation/ensemble-forward/review.json',import.meta.url),'utf8');
  const body=JSON.stringify(aggregateReview(JSON.parse(raw)));
  return res.writeHead(200,{'Content-Type':'application/json'}).end(body);
 }catch(e){return res.writeHead(e.code==='ENOENT'?204:503).end();}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 assertPatchedNode();
 await withSnapshotLock(process.cwd(),()=>runWave(process.cwd()));
}
