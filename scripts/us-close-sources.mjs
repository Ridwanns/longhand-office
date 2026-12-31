import {createHash} from 'node:crypto';
import {usAlternateListing,priceSourceLabel,validatePublicQuote} from '../public-quote-contract.js';
import {dailyChange,yahooHistory} from './quote-history.mjs';

const session=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
const day=stamp=>session.format(new Date(stamp));
const check=(ok,message)=>{if(!ok)throw Error(message);};
const positive=x=>Number.isFinite(x)&&x>0;
const MAX_HTML=1_000_000;

// Read only JSON data. Never execute a script from a source page.
function warrantBars(html,{ticker,exchange,url}){
 const ld=html.match(/<script type="application\/ld\+json">([^<]+)<\/script>/);
 const graph=ld&&JSON.parse(ld[1])['@graph'];
 const get=type=>graph?.find(row=>row['@type']===type);
 const company=get('Corporation'),answers=get('FAQPage')?.mainEntity;
 check(company?.tickerSymbol===ticker&&get('WebPage')?.url===url&&/\bwarrants?\b/i.test(company.name)&&
  answers?.some(a=>['.',','].some(mark=>a.acceptedAnswer?.text?.includes('('+ticker+') trades on '+exchange+' in USD'+mark))),
  'Massive warrant, listing or currency mismatch.');
 const text=html.replace(/\\"/g,'"'),start='"ticker":"'+ticker+'","series":';
 const parts=text.split(start);
 check(parts.length===2&&parts[1].includes(',"intraday":'),'Missing or ambiguous Massive daily series.');
 const data=JSON.parse(parts[1].split(',"intraday":',1)[0]);
 check(Array.isArray(data)&&data.length&&data.length<=1000,'Invalid Massive daily series.');
 let prior='';
 const bars=data.map(({t,o,h,l,c})=>{
  // The series uses a UTC day label, including 02:00 UTC in December.
  // Converting that bucket to a New York trade timestamp shifts Mondays to Sundays.
  const label=new Date(t),date=label.toISOString().slice(0,10);
  check(label.getUTCDay()!==0&&label.getUTCDay()!==6,'Unexpected weekend bar.');
  check(Number.isSafeInteger(t)&&t>0&&date>prior&&[o,h,l,c].every(positive)&&
   l<=Math.min(o,c)&&h>=Math.max(o,c),'Invalid Massive session or OHLC.');
  prior=date;
  return {date,close:c,stamp:t,open:o,high:h,low:l};
 });
 return {bars,name:company.name,volume:null};
}

// Chart-only OHLC. Keep the native quote window bounded to its 20-close contract.
export function warrantHistory(html,symbol,retrievedAt){
 const listing=usAlternateListing(symbol);
 check(listing?.provider==='massive'&&typeof html==='string'&&html.length<=MAX_HTML,'Unexpected warrant history.');
 const {bars}=warrantBars(html,listing);
 check(bars.at(-1).date<day(Date.parse(retrievedAt)),'Daily session is still open.');
 return bars.map(b=>[b.date,b.close,b.open,b.high,b.low,null]);
}

function stockClose(html,{ticker,exchange,warrant,url}){
 const venue=exchange.replaceAll(' ','').toUpperCase(),path=new URL(url).pathname.replace(/history\/$/,'');
 const instrument=warrant?' · Warrants':ticker.endsWith('.RT')?' · Rights':ticker.endsWith('.PRI')?' · Preferred Stock':'';
 const label=venue+': '+ticker+' · Real-Time Price · USD'+instrument;
 check(html.includes('>'+label+'</div>'),'Stock Analysis listing, currency or class mismatch.');
 const prefix='exchange:"'+venue+'",bu:"'+path+'",quote:{',parts=html.split(prefix);
 check(parts.length===2&&parts[1].includes('},state:"normal",archived:false'),'Stock Analysis listing unavailable.');
 const raw=parts[1].split('},state:"normal",archived:false',1)[0];
 check(raw.length<1000&&!/[{}]/.test(raw),'Invalid quote structure.');
 const field=(key,pattern)=>{
  const matches=[...raw.matchAll(new RegExp('(?:^|,)'+key+':('+pattern+')(?=,|$)','g'))];
  check(matches.length===1,'Unexpected Stock Analysis quote field.');
  return matches[0][1];
 };
 const stamp=Number(field('ts','[0-9]{13}')),date=JSON.parse(field('td','"[0-9-]{10}"'));
 const close=Number(field('p','[0-9.]+')),volume=/(?:^|,)v:/.test(raw)?Number(field('v','[0-9]+')):null;
 check(field('ms','"[a-z]+"')==='"closed"'&&field('uid','"[A-Z.0-9]+"')==='"'+ticker+'"'&&
  field('e','true|false')==='false'&&day(stamp)===date&&positive(close)&&(volume===null||Number.isSafeInteger(volume)),
  'Stock Analysis session is not a confirmed close.');
 return {bars:[{date,close,stamp}],volume,name:ticker+instrument};
}

export function parseAlternateClose(html,symbol,retrievedAt){
 const listing=usAlternateListing(symbol);
 check(listing&&typeof html==='string'&&html.length<=MAX_HTML,'Unknown listing or oversized quote page.');
 const {bars,volume,name}=(listing.provider==='massive'?warrantBars:stockClose)(html,listing);
 const last=bars.at(-1),received=Date.parse(retrievedAt);
 check(last.date<day(received)&&last.stamp<received,'Incomplete or future daily close.');
 const history=bars.slice(-20).map(({date,close})=>({date,close}));
 const quote={symbol,market:'US',currency:'USD',provider:listing.provider,exchange:listing.exchange,
  priceKind:'daily-bar-close',sourceSymbol:listing.ticker,sourceUrl:listing.url,price:last.close,
  date:last.date,marketDate:last.date,timestamp:new Date(last.stamp).toISOString(),name,volume,history,
  change:dailyChange(history,last.close,last.date),retrievedAt,ageSeconds:Math.floor((received-last.stamp)/1000),
  historyNote:priceSourceLabel(listing.provider)+' · '+listing.ticker+' · published daily close.'+
   (volume===0?' Reported volume is zero. This price does not establish a new trade.':
    volume===null?' Session volume unavailable.':''),
  realtimeVerified:false,delayMinutes:null};
 validatePublicQuote(quote,'us',symbol,retrievedAt);
 return {quote,sourceHash:createHash('sha256').update(html).digest('hex')};
}

// When the regular-session snapshot regresses, a later completed daily bar
// can still be present in the same response. Keep its actual session label.
export function completedUsBar(raw,quote){
 const m=raw.chart.result[0].meta;
 // The NYSE LVWR quote is marked delisted by Massive on 2026-12-22.
 // A subsequent bar could belong to a different market.
 if(m.exchangeTimezoneName!=='America/New_York'||quote.symbol==='LVWR')return null;
 const bars=yahooHistory(raw,quote.retrievedAt,{withStamp:true}),last=bars.at(-1);
 if(!last||last.date<=quote.marketDate||last.date>=day(quote.retrievedAt))return null;
 const {timestamp,price}=quote;
 return {...quote,price:last.close,marketDate:last.date,date:last.date,priceKind:'daily-bar-close',
  timestamp:new Date(last.stamp*1000).toISOString(),ageSeconds:Math.floor(Date.parse(quote.retrievedAt)/1000)-last.stamp,
  sourceSnapshot:{timestamp,price},volume:null,change:dailyChange(quote.history,last.close,last.date),
  historyNote:'Yahoo Finance daily close. A later bar may carry an earlier price and does not establish a new trade.'};
}

export async function fetchClosePage(url){
 const response=await fetch(url,{redirect:'error',headers:{accept:'text/html'},signal:AbortSignal.timeout(15000)});
 if(!response.ok)throw Object.assign(Error('Quote page unavailable.'),{status:response.status});
 check(response.headers.get('content-type')?.startsWith('text/html'),'Invalid quote page type.');
 let n=0;const chunks=[];
 for await(const chunk of response.body){
  n+=chunk.length;check(n<=MAX_HTML,'Quote page too large.');chunks.push(chunk);
 }
 return Buffer.concat(chunks).toString('utf8');
}
