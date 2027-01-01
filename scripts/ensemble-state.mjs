// The data branch holds only authenticated ciphertext and a public aggregate.
// No checkout of the data branch may supply code, dependencies or credentials.
import {createHash,createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
import {readFile,writeFile,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {FORWARD_MODELS,registrationEligibility} from '../prediction-math.js';
import {validDate} from '../quant-contract.js';

export const US_ORIGINAL='4dea10b83b52320951f3470dbf472d208c370a1825945fd509f81b3c96e6dfc2';
export const US_POINTS='613556db0f7128d21c838f49254b94ffebb757caa251d6e4b51dc043182c0d3d';
export const US_TIME='2027-01-01T06:10:10.506Z';
export const US_DATE='2026-12-31';
export const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
export function requireState(ok,reason='Invalid cloud research record.'){
 if(!ok)throw Error(reason);
}
export function compactWave(wave,digest){
 const {market,cutoff,registeredAt}=wave;
 const rows=wave.members.map(m=>[m.ticker,m.basePrice,...m.points.map(p=>FORWARD_MODELS.map(name=>p.values[name]))]);
 const record={market,cutoff,registeredAt,digest,rows};
 restoreWave(record,market);
 return record;
}
export function restoreWave(record,market){
 const {cutoff,registeredAt,digest,rows}=record;
 requireState(record.market===market&&['US','IDX'].includes(market)&&validDate(cutoff)&&cutoff>=US_DATE&&
  /^[a-f0-9]{64}$/.test(digest)&&Number.isFinite(Date.parse(registeredAt))&&Date.parse(registeredAt)<=Date.now()+300000&&
  Array.isArray(rows)&&rows.length>0&&rows.length<=15000&&new Set(rows.map(row=>row[0])).size===rows.length);
 const reason=registrationEligibility({status:'completed',config:{market},dataset:{
  observations:[{date:cutoff}],metadata:{lastCompletedSession:cutoff}}},registeredAt);
 requireState(!reason,'Late or invalid registration.');
 if(market==='US')requireState(digest===US_ORIGINAL&&registeredAt===US_TIME&&cutoff===US_DATE&&
   rows.length===5798&&sha(JSON.stringify(rows))===US_POINTS,'The US registration must match the original frozen cohort.');
 const members=rows.map(row=>{
  const [ticker,basePrice,...points]=row;
  requireState((market==='IDX'?/^[A-Z]{4}$/:/^[A-Z]{1,6}(?:-[A-Z]{1,3})?$/).test(ticker)&&
   Number.isFinite(basePrice)&&basePrice>0&&points.length===2&&
   points.every(p=>Array.isArray(p)&&p.length===4&&p.every(Number.isFinite)));
  return {ticker,basePrice,points:points.map(p=>({values:Object.fromEntries(FORWARD_MODELS.map((name,i)=>[name,p[i]]))}))};
 });
 return {market,cutoff,registeredAt,digest,members};
}

const allowed=/^(US|IDX)-(wave|scan|proof-[0-9]{6})\.sealed$/;
function aad(name){
 requireState(allowed.test(name));
 return Buffer.from('longhand-office/ensemble/v1/'+name);
}
export function seal(name,value,key){
 requireState(Buffer.isBuffer(key)&&key.length===32);
 const nonce=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,nonce);
 cipher.setAAD(aad(name));
 const content=gzipSync(JSON.stringify(value));
 return Buffer.concat([nonce,cipher.update(content),cipher.final(),cipher.getAuthTag()]);
}
export function unseal(name,bytes,key){
 requireState(bytes.length>28&&bytes.length<48000000&&Buffer.isBuffer(key)&&key.length===32);
 const decipher=createDecipheriv('aes-256-gcm',key,bytes.subarray(0,12));
 decipher.setAAD(aad(name));
 decipher.setAuthTag(bytes.subarray(-16));
 const content=Buffer.concat([decipher.update(bytes.subarray(12,-16)),decipher.final()]);
 return JSON.parse(gunzipSync(content,{maxOutputLength:96000000}));
}
export async function openState(dir,key){
 const files=await readdir(dir,{withFileTypes:true});
 for(const f of files)requireState(f.name==='.git'&&!f.isSymbolicLink()||f.isFile()&&(allowed.test(f.name)||f.name==='ensemble-review.json'),'Unexpected data branch file.');
 const names=new Set(files.map(f=>f.name));
 const read=async name=>unseal(name,await readFile(join(dir,name)),key);
 const put=async(name,value)=>{
  const replace=name.endsWith('-scan.sealed');
  await writeFile(join(dir,name),seal(name,value,key),{flag:replace?'w':'wx'});
  names.add(name);
 };
 const proofName=(market,i)=>market+'-proof-'+String(i).padStart(6,'0')+'.sealed';
 return {
  async register(wave,digest){await put(wave.market+'-wave.sealed',compactWave(wave,digest));},
  async load(market){
   const prefix=market+'-',name=prefix+'wave.sealed',scan=prefix+'scan.sealed';
   if(!names.has(name)){
    requireState(market==='IDX'&&![...names].some(n=>n.startsWith(prefix)),'Missing frozen cohort.');
    return null;
   }
   const wave=restoreWave(await read(name),market);
   const previous=names.has(scan)?await read(scan):null;
   const prior=new Map(),proofs=[...names].filter(n=>n.startsWith(prefix+'proof-')).sort();
   requireState((previous?.proofs??0)===proofs.length&&(!previous||previous.digest===wave.digest),'Incomplete settlement chain.');
   let last=wave.digest;
   for(const [i,file] of proofs.entries()){
    const part=await read(file);
    requireState(file===proofName(market,i)&&part.parent===last&&part.digest===wave.digest);
    for(const [id,outcome] of part.added){
     requireState(!prior.has(id),'Duplicate first settlement.');
     prior.set(id,outcome);
    }
    last=sha(JSON.stringify(part));
   }
   requireState(!previous||previous.last===last,'Unexpected settlement head.');
   return {wave,prior,previous,async save(added,scanState){
    if(added.length){
     const part={digest:wave.digest,parent:last,added};
     await put(proofName(market,proofs.length),part);
     last=sha(JSON.stringify(part));
    }
    await put(scan,{...scanState,digest:wave.digest,proofs:proofs.length+Number(added.length>0),last});
   }};
  }
 };
}
