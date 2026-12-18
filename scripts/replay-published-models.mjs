// Reproducible historical replay. Writes validation artifacts only, never saved studies.
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {acquirePublishedHistory,configFor} from './quant-data.mjs';
import {analyze,historical} from '../quant-math.js';
import {advancedFeatures,fitAdvancedForecast,analyzeAdvanced} from '../advanced-math.js';
const load=async name=>JSON.parse(await readFile('.pages-data/'+name,'utf8'));
const out='validation/market-replay';
await mkdir(out,{recursive:true});
const manifest=await load('manifest.json');
const sample=new Set(['US:AAPL','US:MSFT','US:NVDA','US:SPY','IDX:BBCA','IDX:BBRI','IDX:TLKM','IDX:ASII']);
const summary=[];
let replayed=0;
for(const entry of manifest.histories){
 const {market,ticker,modelCutoff:cutoff}=entry,id=market+':'+ticker;
 if(!sample.has(id))continue;
 const config=configFor({ticker,market,cutoff,horizon:20,basis:'adjusted',historySource:'published-yahoo',seed:42});
 const dataset=await acquirePublishedHistory(config);
 const {observations:rows,metadata:m}=dataset;
 const source={ticker,market,currency:m.currency,cutoff,basis:config.basis,provider:m.source,retrievedAt:m.retrievedAt,rows};
 const prices=rows.map(r=>r.price),features=advancedFeatures(prices);
 const core=analyze(dataset,config),advanced=analyzeAdvanced(source,{horizon:20,seed:42});
 const result={source,hash:m.sourceHash,features,fit:fitAdvancedForecast(prices,features,600,20,252),core,advanced};
 await writeFile(out+'/'+market+'-'+ticker+'.json',JSON.stringify(result));
 replayed++;
 console.log(id,rows.length,advanced.forecasts.map(f=>f.rows.length));
}
for(const entry of manifest.histories){
 const {market,ticker,modelCutoff:cutoff}=entry;
 if(!cutoff)continue;
 const config=configFor({market,ticker,cutoff,horizon:20,basis:'adjusted',historySource:'published-yahoo'});
 const dataset=await acquirePublishedHistory(config,async name=>name==='manifest.json'?JSON.stringify({format:manifest.format,version:manifest.version,publishedAt:manifest.publishedAt,histories:[entry]}):readFile('.pages-data/'+name,'utf8'));
 const prices=dataset.observations.map(r=>r.price);
 const {risk,annualizedVolatility,maxDrawdown}=historical(prices,20);
 summary.push({market,ticker,cutoff,start:dataset.observations[0].date,n:prices.length,risk,annualizedVolatility,maxDrawdown});
}
if(replayed!==sample.size)throw Error('Incomplete model sample');
await writeFile(out+'/risk.json',JSON.stringify(summary));
console.log('Risk samples',summary.length);
