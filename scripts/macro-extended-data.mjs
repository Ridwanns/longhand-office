import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile,rename} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {existsSync} from 'node:fs';
import {BIS_POLICY_DAILY,EXTENDED_SERIES,validateMacroExtended} from '../macro-extended-contract.js';
const hash=s=>createHash('sha256').update(s).digest('hex');
// Strict bounded SDMX CSV parser; quoted metadata can contain commas and line breaks.
export function extendedCsv(text){if(typeof text!=='string'||text.length>15000000)throw Error('SDMX CSV exceeds limit.');const rows=[];let row=[],cell='',quoted=false;for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){cell+='"';i++;}else if(!quoted&&cell.length)throw Error('Malformed SDMX quoting.');else quoted=!quoted;}else if(!quoted&&(c===','||c==='\n')){row.push(cell.replace(/\r$/,''));cell='';if(c==='\n'){if(row.some(v=>v!==''))rows.push(row);row=[];}}else cell+=c;}if(quoted)throw Error('Unclosed SDMX CSV.');if(cell||row.length){row.push(cell.replace(/\r$/,''));if(row.some(v=>v!==''))rows.push(row);}const header=rows.shift();if(!header||rows.length>150000||new Set(header).size!==header.length||rows.some(r=>r.length!==header.length))throw Error('SDMX CSV columns changed.');return rows.map(r=>Object.fromEntries(header.map((key,i)=>[key,r[i]])));}
const numeric=v=>{if(v==null||['','NaN','.'].includes(v))return null;if(typeof v==='number'&&Number.isFinite(v))return v;if(typeof v==='string'&&/^-?\d+(?:\.\d+)?$/.test(v)&&Number.isFinite(Number(v)))return Number(v);throw Error('Unexpected source numeric value.');};
export function projectExtendedBis(rows,id){const s=EXTENDED_SERIES[id],cpi=s?.provider==='bisCpi',flow=cpi?'BIS:WS_LONG_CPI(1.0)':'BIS:WS_CBPOL(1.0)';if(!s||!['bisCpi','bisPolicy'].includes(s.provider))throw Error('Unknown BIS source.');const selected=rows.filter(r=>r.REF_AREA===s.area&&r.FREQ===s.frequency);if(!selected.length)throw Error('Country/frequency not supplied by BIS.');
 const observations=selected.map(r=>{if(r.DATAFLOW&&r.DATAFLOW!==flow||r.UNIT_MEASURE!==(cpi?'771':'368')||r.UNIT_MULT!=='0'||!['A','M','E','P'].includes(r.OBS_STATUS)||r.OBS_CONF!=='F')throw Error('BIS identity, units or confidentiality changed.');if(s.frequency==='M'&&!/^\d{4}-\d\d$/.test(r.TIME_PERIOD)||s.frequency==='D'&&!/^\d{4}-\d\d-\d\d$/.test(r.TIME_PERIOD))throw Error('BIS period changed.');const value=numeric(r.OBS_VALUE);if(r.OBS_STATUS==='M'&&value!==null)throw Error('BIS missing status has a value.');return {date:r.TIME_PERIOD+(s.frequency==='M'?'-01':''),value,status:value===null?'missing':r.OBS_STATUS==='E'?'estimate':r.OBS_STATUS==='P'?'provisional':'reported',sourceFlag:r.OBS_STATUS};}).sort((a,b)=>a.date.localeCompare(b.date));
 const notes=[...new Set(selected.flatMap(r=>cpi?[r.BREAKS,r.COVERAGE]:[r.TITLE,r.COMPILATION,r.SOURCE_REF,r.SUPP_INFO_BREAKS]).filter(Boolean))].join(' | ').slice(0,16000);return {observations,...(notes?{sourceNotes:notes}:{})};
}
export function projectExtendedEuro(data,id){const s=EXTENDED_SERIES[id],other=s?.provider==='euroOtherYield',dims=other?['freq','maturity','geo','time']:['freq','int_rt','geo','time'];if(!s||!['euroYield','euroOtherYield'].includes(s.provider)||data.source!=='ESTAT'||JSON.stringify(data.id)!==JSON.stringify(dims)||data.size?.length!==4)throw Error('Eurostat yield dimensions changed.');const index=d=>data.dimension?.[d]?.category?.index;for(let i=0;i<dims.length;i++){const entries=Object.values(index(dims[i])||{});if(entries.length!==data.size[i]||new Set(entries).size!==entries.length||entries.some(n=>!Number.isInteger(n)||n<0||n>=data.size[i]))throw Error('Eurostat yield positions changed.');}if(Object.keys(index('freq')).join()!=='M'||Object.keys(index(other?'maturity':'int_rt')).join()!==(other?'Y10':'MCBY'))throw Error('Eurostat yield tenor or unit changed.');const area=index('geo')[s.area];if(!Number.isInteger(area))throw Error('Country yield unavailable.');const observations=Object.entries(index('time')).map(([period,pos])=>{if(!/^\d{4}-\d\d$/.test(period))throw Error('Invalid yield month.');const i=area*data.size.at(-1)+pos,flag=data.status?.[i]||'';if(flag&&!/^[bep ]+$/.test(flag))throw Error('Unexpected Eurostat yield flag.');const value=numeric(data.value?.[i]);return {date:period+'-01',value,status:value===null?'missing':flag.includes('e')?'estimate':flag.includes('p')?'provisional':'reported',...(flag?{sourceFlag:flag}:{})};});return {observations,sourceUpdated:data.updated?.slice(0,10)};
}
export function projectExtendedFred(rows,id){const s=EXTENDED_SERIES[id];if(s?.provider!=='fredYield'||!rows.length||Object.keys(rows[0]).join(',')!=='observation_date,'+s.code)throw Error('OECD/FRED yield identity changed.');return {observations:rows.map(r=>{const value=numeric(r[s.code]);return {date:r.observation_date,value,status:value===null?'missing':'reported'};})};}
async function fetchSource(url){const response=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(35000),headers:{Accept:url.includes('stats.bis.org')?'application/vnd.sdmx.data+csv;version=1.0.0':'application/json,text/csv','User-Agent':'LonghandOffice-public-macro-coverage/1.0'}});if(!response.ok)throw Error('Official source HTTP '+response.status);const parts=[];let size=0;for await(const part of response.body){size+=part.length;if(size>15000000)throw Error('Source exceeds 15 MB limit.');parts.push(Buffer.from(part));}return Buffer.concat(parts).toString('utf8');}
const bulkFiles={bisPolicy:'WS_CBPOL',bisCpi:'WS_LONG_CPI'};
const dailyStart=new URL(BIS_POLICY_DAILY).searchParams.get('startPeriod');
async function readBisArchive(provider){
 const groups={};
 for(const spec of Object.values(EXTENDED_SERIES))if(spec.provider===provider)(groups[spec.frequency]??=[]).push(spec.area);
 const local=fileURLToPath(new URL('../.tools/yfinance/Scripts/python.exe',import.meta.url));
 const {stdout}=await promisify(execFile)(existsSync(local)?local:'python',
  ['-I',fileURLToPath(new URL('./bis_bulk.py',import.meta.url)),bulkFiles[provider],JSON.stringify(groups),dailyStart],
  {timeout:90000,maxBuffer:8000000,windowsHide:true});
 return JSON.parse(stdout);
}

export function bisArchiveRows(archive,id){
 const spec=EXTENDED_SERIES[id],flow=bulkFiles[spec?.provider];
 const group=flow&&archive.series[spec.frequency+'.'+spec.area];
 if(!group||!Array.isArray(group.rows)||group.rows.length>12000||typeof group.notes!=='string')throw Error('BIS archive series missing or too large.');
 if(group.rows.some(row=>!Array.isArray(row)||row.length!==5||row.some(v=>typeof v!=='string')))throw Error('Malformed BIS archive record.');
 const rows=group.rows.map(([TIME_PERIOD,OBS_VALUE,OBS_STATUS,UNIT_MULT,OBS_CONF])=>({
  DATAFLOW:'BIS:'+flow+'(1.0)',UNIT_MEASURE:spec.provider==='bisCpi'?'771':'368',REF_AREA:spec.area,
  FREQ:spec.frequency,TIME_PERIOD,OBS_VALUE,OBS_STATUS,UNIT_MULT,OBS_CONF
 }));
 const projected=projectExtendedBis(rows,id);
 return {...projected,sourceArchive:flow,sourceNotes:('BIS Data Portal bulk download · '+flow+' · '+group.notes).slice(0,16000)};
}

export async function collectMacroExtended({fetchText=fetchSource,now=()=>new Date().toISOString(),
 directory='.pages-data',fetchBulk=fetchText===fetchSource?readBisArchive:null,report=console.log}={}){
 const sources=new Map(),urls=[...new Set(Object.values(EXTENDED_SERIES).filter(s=>s.provider!=='reviewed').map(s=>s.url))];let next=0;await Promise.all(Array.from({length:3},async()=>{while(next<urls.length){const url=urls[next++];try{const text=await fetchText(url);sources.set(url,{text,parsed:url.includes('ec.europa.eu')?JSON.parse(text):extendedCsv(text),sourceHash:hash(text),retrievedAt:now()});}catch(e){sources.set(url,{retrievedAt:now(),error:e.message,
   retryable:e.name==='TimeoutError'||/^Official source HTTP (500|502|503|504)$/.test(e.message)});}}}));
 // Only on a transient BIS failure, download the corresponding official dataset once.
 // Identity, units, status, dates and the archive hash are checked again in the audit.
 if(fetchBulk)for(const provider of Object.keys(bulkFiles)){
  const failed=urls.filter(url=>sources.get(url)?.retryable&&Object.values(EXTENDED_SERIES).some(s=>s.url===url&&s.provider===provider));
  if(!failed.length)continue;
  try{
   const archive=await fetchBulk(provider),retrievedAt=now();
   for(const url of failed)sources.set(url,{archive,retrievedAt,sourceHash:archive.sourceHash});
  }catch{
   for(const url of failed)sources.get(url).error+=' · Official BIS archive unavailable.';
  }
 }
 const generatedAt=now(),empty=(id,error)=>({id,unit:EXTENDED_SERIES[id].unit,frequency:EXTENDED_SERIES[id].frequency,sourceUrl:EXTENDED_SERIES[id].sourceUrl,retrievedAt:generatedAt,observations:[],error:String(error).slice(0,240)});
 const reviewedText=await readFile(new URL('../sources/macro-extended-reviewed.json',import.meta.url),'utf8'),reviewed=JSON.parse(reviewedText);if(reviewed.format!=='longhand-extended-reviewed'||reviewed.version!==1||reviewed.reviewedAt>generatedAt)throw Error('Reviewed coverage header changed.');
 const series=Object.entries(EXTENDED_SERIES).map(([id,s])=>{const r=s.provider==='reviewed'?{retrievedAt:reviewed.reviewedAt}:sources.get(s.url);try{if(s.provider==='reviewed'){const entry=reviewed.series.find(x=>x.id===id);if(!entry||entry.sourceUrl!==s.sourceUrl)throw Error('Reviewed source changed.');const item={...empty(id,''),retrievedAt:entry.reviewedAt||r.retrievedAt,sourceHash:hash(reviewedText),observations:entry.observations,sourceNotes:entry.sourceNotes};delete item.error;validateMacroExtended({format:'longhand-macro-extended',version:1,generatedAt,series:Object.keys(EXTENDED_SERIES).map(key=>key===id?item:empty(key,'Not collected'))});return item;}if(r.error)throw Error(r.error);const projected=r.archive?bisArchiveRows(r.archive,id):s.provider.startsWith('bis')?projectExtendedBis(r.parsed,id):s.provider.startsWith('euro')?projectExtendedEuro(r.parsed,id):projectExtendedFred(r.parsed,id),item={...empty(id,''),sourceHash:r.sourceHash,retrievedAt:r.retrievedAt,...projected};delete item.error;item.observations=item.observations.filter(o=>o.date>='2000-01-01'&&(s.frequency==='M'?new Date(Date.UTC(Number(o.date.slice(0,4)),Number(o.date.slice(5,7)),0)).toISOString().slice(0,10):o.date)<=r.retrievedAt.slice(0,10));validateMacroExtended({format:'longhand-macro-extended',version:1,generatedAt,series:Object.keys(EXTENDED_SERIES).map(key=>key===id?item:empty(key,'Not collected'))});return item;}catch(e){return {...empty(id,e.message),retrievedAt:r.retrievedAt};}});
 const feed=validateMacroExtended({format:'longhand-macro-extended',version:1,generatedAt,series});
 await mkdir(directory,{recursive:true});
 const tmp=path.join(directory,'macro-extended-'+process.pid+'.tmp');
 await writeFile(tmp,JSON.stringify(feed));
 await rename(tmp,path.join(directory,'macro-extended.json'));
 report(JSON.stringify({series:series.length,numeric:series.filter(s=>s.observations.some(o=>Number.isFinite(o.value))).length,observations:series.reduce((n,s)=>n+s.observations.length,0),errors:series.filter(s=>s.error).map(s=>({id:s.id,error:s.error}))}));
 return feed;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))await collectMacroExtended();
