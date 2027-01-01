// Compact context for the instrument brief. No portfolio, watchlist or model inputs.
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {validatePublicQuote} from '../public-quote-contract.js';
import {validateMarketHistories} from '../market-history-contract.js';
import {validateMacroFeed} from '../macro-contract.js';

const positive=x=>Number.isFinite(x)&&x>0;
const specs={US:['USD','^GSPC','us'],IDX:['IDR','^JKSE','id']};
function unique(items,market){
 const map=new Map();
 for(const row of items){
  if(row.market!==market)continue;
  if(map.has(row.ticker))throw Error('Duplicate intelligence listing.');
  map.set(row.ticker,row);
 }
 return map;
}

export function marketContext(market,{manifest,quotes,fundamentals,history,macro}){
 const [currency,index,prefix]=specs[market],category=market.toLowerCase();
 const {publishedAt}=manifest;
 if(!Number.isFinite(Date.parse(publishedAt))||Date.parse(publishedAt)>Date.now()+300000||
    quotes.publishedAt!==publishedAt||fundamentals.publishedAt!==publishedAt)throw Error('Mismatched intelligence publication.');
 const quote=(category,ticker)=>{
  try{return validatePublicQuote(quotes.quotes[category+':'+ticker]?.quote,category,ticker,publishedAt);}
  catch{return null;}
 };
 const benchmark=quote('macro',index),date=benchmark?.marketDate,reference=benchmark?.change?.referenceDate;
 const breadth={up:0,flat:0,down:0,universe:0,date,reference};
 const facts=unique(fundamentals.records,market),multiples=Object.create(null);
 for(const [ticker,item] of unique(manifest.instruments,market)){
  if(item.instrumentType!=='EQUITY'||item.currency!==currency)continue;
  breadth.universe++;
  const q=quote(category,ticker);
  if(!q||q.market!==market||q.marketDate!==date)continue;
  if(reference&&q.change?.referenceDate===reference){
   const diff=q.price-q.change.referenceClose;
   breadth[Math.abs(diff)<=Math.max(1e-8,q.change.referenceClose*1e-7)?'flat':diff>0?'up':'down']++;
  }
  const f=facts.get(ticker);
  if(f?.provider!=='yahoo'||f.instrumentType!=='EQUITY'||f.currency!==currency||f.financialCurrency!==currency||
     !Number.isFinite(Date.parse(f.retrievedAt))||Date.parse(f.retrievedAt)>Date.parse(publishedAt)+300000||
     !positive(f.epsTtm)||!positive(q.price/f.epsTtm))continue;
  multiples[ticker]={pe:q.price/f.epsTtm,eps:f.epsTtm,retrievedAt:f.retrievedAt,price:q.price};
 }
 const ordered=Object.values(multiples).map(x=>x.pe).sort((a,b)=>a-b),n=ordered.length;
 const median=n?(ordered[Math.floor((n-1)/2)]+ordered[Math.floor(n/2)])/2:null;
 const series=history.entries.find(e=>e.category==='macro'&&e.symbol===index);
 const indicators=['gdp','cpi'].map(key=>{
  const s=macro.series.find(s=>s.id===prefix+'-'+key);
  const observations=s?.observations.filter(o=>['reported','derived'].includes(o.status)&&Number.isFinite(o.value))||[];
  return {key,retrievedAt:s?.retrievedAt,retained:!!s?.refreshError,latest:observations.at(-1),prior:observations.at(-2)};
 });
 return {market,currency,index,breadth,multiples,median,count:n,indicators,
  history:series?.quote?.history?.slice(-80)||[],indexRetrievedAt:series?.quote?.retrievedAt,retained:!!series?.refreshError};
}

export async function intelligenceSnapshot(dir){
 const read=async name=>JSON.parse(await readFile(join(dir,name+'.json'),'utf8'));
 const [manifest,quotes,fundamentals,history,macro]=await Promise.all(
  ['manifest','market','fundamentals','market-history','macro'].map(read));
 if(manifest.format!=='longhand-public-market-data'||manifest.version!==1||
    fundamentals.format!=='longhand-public-fundamentals'||fundamentals.version!==1)throw Error('Invalid intelligence feeds.');
 validateMarketHistories(history);
 validateMacroFeed(macro);
 const inputs={manifest,quotes,fundamentals,history,macro};
 return {version:1,publishedAt:manifest.publishedAt,US:marketContext('US',inputs),IDX:marketContext('IDX',inputs)};
}
