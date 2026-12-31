import {completeBars} from '../market-directory.js';
import {verifySeries} from './refresh-series.mjs';
import {validatePublicQuote} from '../public-quote-contract.js';
import {readFile,writeFile} from 'node:fs/promises';
import {buildCoverageReport} from '../data-coverage.js';
import {validateMacroIndicators} from '../macro-indicators-contract.js';
import {validateMacroFeed} from '../macro-contract.js';
import {validateMacroContext} from '../macro-context-contract.js';
import {validateMacroReleases} from '../macro-releases-contract.js';
import {validateMacroExtended} from '../macro-extended-contract.js';
import {validateOfficialRates} from '../official-rates-contract.js';
import {validateFxHistory} from '../fx-history-contract.js';
import {validateMarketHistories} from '../market-history-contract.js';
import {validateSecFeed} from '../sec-fundamentals-contract.js';
const definitions={'macro-indicators':validateMacroIndicators,macro:validateMacroFeed,'macro-context':validateMacroContext,'macro-releases':validateMacroReleases,'macro-extended':validateMacroExtended,'official-rates':validateOfficialRates,'fx-history':validateFxHistory,'market-history':validateMarketHistories,'sec-fundamentals':validateSecFeed,manifest:x=>x,market:x=>x,fundamentals:x=>x};
// Validate a separate publication. The market and model snapshot dates stay fixed.
export async function attachSeries(input,market){
 const data=await readFile(input+'/series-recovery.json','utf8').catch(e=>{if(e.code!=='ENOENT')throw e;});
 const feed=data?JSON.parse(data):{version:1,series:{}};
 if(feed.version!==1||!feed.series||data&&(!Number.isFinite(Date.parse(feed.generatedAt))||Date.parse(feed.generatedAt)>Date.now()+300000))throw Error('Invalid series supplement.');
 // Reviewed opening-day observations are chart-only. Preserve the official
 // close in market.quotes and automatically prefer multi-session history.
 const key='quote:us:CBIF',cbif=market.quotes['us:CBIF']?.quote;
 if(cbif?.marketDate==='2026-12-29'&&cbif.currency==='USD'&&cbif.symbol==='CBIF'&&
    /Callodine BDC Income ETF/i.test(cbif.name)&&cbif.history?.length===1&&!(feed.series[key]?.points?.length>=2)){
  const sessions=JSON.parse(await readFile(new URL('../sources/cbif-sessions.json',import.meta.url),'utf8'));
  if(sessions.points[1][1]===cbif.price){
   feed.series[key]=verifySeries(key,sessions);
   feed.generatedAt=[feed.generatedAt,sessions.retrievedAt].filter(Boolean).sort().at(-1);
  }
 }
 // Source snapshots cover missing quotes on runners that cannot retrieve
 // a complete USD record. Never replace an observed quote or add a listing.
 const reviewed=JSON.parse(await readFile(new URL('../sources/us-reported-sessions.json',import.meta.url),'utf8'));
 for(const [id,s] of Object.entries(reviewed)){
  const row=market.quotes[id.slice(6)],existing=feed.series[id];
  if(!row||row.quote||existing?.quote)continue;
  const item=verifySeries(id,s);
  feed.series[id]=existing?.points?.length>=2?verifySeries(id,{...existing,quote:item.quote}):item;
  feed.generatedAt=[feed.generatedAt,item.retrievedAt,item.quote.retrievedAt].filter(Boolean).sort().at(-1);
 }
 const prices={},charts={};
 for(const [id,item] of Object.entries(feed.series)){
  verifySeries(id,item);
  if(!id.startsWith('quote:'))continue;
  const key=id.slice(6),original=market.quotes[key];
  if(original?.quote?.history?.length>=2){
   const symbol=key.slice(3);
   const bytes=await readFile(input+'/history/US-'+symbol+'.json','utf8').catch(e=>{if(e.code!=='ENOENT')throw e;});
   if(bytes&&completeBars(JSON.parse(bytes),symbol,'US').length>=2)continue;
  }
  if(!original&&!item.archived)continue;
  if(!original?.quote&&item.quote)prices[key]={quote:item.quote,archived:!original};
  if(original||prices[key])charts[key]=item.frequency;
 }
 if(data||feed.generatedAt)market.supplement={publishedAt:feed.generatedAt,prices,charts};
 return feed;
}
export async function installSeries(input,dest){
 const market=JSON.parse(await readFile(dest+'/market.json','utf8'));
 const feed=await attachSeries(input,market);
 // An interface-only build can have zero supplements. Preserve the public
 // source vintage so the same validation also works when rereading the file.
 if(!feed.generatedAt&&!Object.keys(feed.series).length)feed.generatedAt=market.publishedAt;
 await writeFile(dest+'/series-recovery.json',JSON.stringify(feed));
 if(market.supplement)await writeFile(dest+'/market.json',JSON.stringify(market));
}
export async function writeCoverageReport(directory){const s=Object.fromEntries(await Promise.all(Object.entries(definitions).map(async([name,validate])=>[name,validate(JSON.parse(await readFile(directory+'/'+name+'.json','utf8')))])));if(s.manifest.format!=='longhand-public-market-data'||s.manifest.version!==1||!Array.isArray(s.manifest.histories)||!Array.isArray(s.manifest.instruments)||s.fundamentals.format!=='longhand-public-fundamentals'||s.fundamentals.version!==1||!Array.isArray(s.fundamentals.records)||!s.market.quotes||Array.isArray(s.market.quotes)||s.market.publishedAt!==s.manifest.publishedAt||s.fundamentals.publishedAt!==s.manifest.publishedAt)throw Error('Coverage source publications do not match.');for(const [key,item]of Object.entries(s.market.quotes)){if(item.quote){const [category,symbol]=key.split(':');validatePublicQuote(item.quote,category,symbol,s.market.publishedAt);}}
if(!s.market.supplement)s.recovered=(await attachSeries(directory,s.market)).series;
else {
 const extra=JSON.parse(await readFile(directory+'/series-recovery.json','utf8'));
 if(extra.generatedAt!==s.market.supplement.publishedAt)throw Error('Mismatched series supplement.');
 s.recovered=extra.series;
}
const report=buildCoverageReport(s);await writeFile(directory+'/data-coverage.json',JSON.stringify(report));return report;}
if(process.argv[1]?.replaceAll('\\','/').endsWith('/scripts/data-coverage.mjs')||process.argv[1]==='scripts/data-coverage.mjs'){const r=await writeCoverageReport('.pages-data');console.log(JSON.stringify({series:r.summary.series,available:r.summary.available,unavailable:r.summary.unavailable}));}
