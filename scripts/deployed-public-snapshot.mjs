// Last resort when the short-lived Pages artifact has expired. Use the
// deployed, public JSON only. The normal snapshot validator and build still
// check every history, issuer identity and source date before publication.
import {mkdir,writeFile,mkdtemp} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const base='https://ridwanns.github.io/longhand-office/data/';
const inputs=['market','fundamentals','market-history','official-rates','fx-history','macro','macro-context',
 'macro-releases','macro-extended','macro-indicators','sec-fundamentals','source-integrity','idx-primary','native-prices'];

export function sourcePaths(manifest){
 if(manifest.format!=='longhand-public-market-data'||manifest.version!==1||!Number.isFinite(Date.parse(manifest.publishedAt))
   ||!Array.isArray(manifest.histories)||!manifest.histories.length||manifest.histories.length>10000)throw Error('Invalid public directory');
 const files=new Set(inputs.map(s=>s+'.json'));
 for(const {file,market,ticker} of manifest.histories){
  if(typeof file!=='string'||!/^history\/(US|IDX)-[A-Z]{1,6}(?:-(?:[A-Z]|P[A-Z]|WT|WTA|UN|RI))?\.json$/.test(file)
   ||file!=='history/'+market+'-'+ticker+'.json'||files.has(file))throw Error('Invalid public history path');
  files.add(file);
 }
 return [...files];
}
async function get(file){
 let failure;
 for(let i=0;i<4;i++){
  try{
   const r=await fetch(base+file,{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(30000)});
   if(!r.ok){await r.body?.cancel();throw Error(file+' HTTP '+r.status)}
   const bytes=Buffer.from(await r.arrayBuffer());
   if(!bytes.length||bytes.length>16_000_000)throw Error('Invalid public file size');
   JSON.parse(bytes);
   return bytes;
  }catch(e){failure=e;await new Promise(done=>setTimeout(done,500*2**i))}
 }
 throw failure;
}
async function restore(archive){
 const dir=await mkdtemp(path.join(tmpdir(),'office-public-'));
 await mkdir(path.join(dir,'data','history'),{recursive:true});
 const head=await get('manifest.json'),manifest=JSON.parse(head),paths=sourcePaths(manifest);
 let total=head.length,done=0;
 await writeFile(path.join(dir,'data','manifest.json'),head);
 async function worker(){
  while(paths.length){
   const file=paths.shift(),bytes=await get(file);
   total+=bytes.length;
   if(total>500_000_000)throw Error('Public snapshot exceeds archive budget');
   await writeFile(path.join(dir,'data',file),bytes);
   if(++done%200===0)console.log('Read',done,'public files');
  }
 }
 await Promise.all(Array.from({length:8},worker));
 if(!head.equals(await get('manifest.json')))throw Error('Deployment changed while reading the public snapshot');
 await mkdir(path.dirname(archive),{recursive:true});
 execFileSync('tar',['-cf',path.resolve(archive),'-C',dir,'data']);
 console.log('Public snapshot',manifest.publishedAt,done+1,total);
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))await restore(process.argv[2]);
