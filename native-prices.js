import {priceSourceLabel,validatePublicQuote} from './public-quote-contract.js';
export function validateNativePriceFeed(feed,now=Date.now()){
 const stamp=Date.parse(feed?.generatedAt);
 if(feed?.format!=='longhand-native-prices'||feed.version!==1||!Number.isFinite(stamp)||stamp>now+300000||!feed.quotes||Array.isArray(feed.quotes)||Object.keys(feed.quotes).length>20000)throw Error('Invalid native price publication.');
 for(const [key,item]of Object.entries(feed.quotes)){
  const colon=key.indexOf(':'),category=key.slice(0,colon),symbol=key.slice(colon+1);
  if(colon<1||!symbol||!item||typeof item!=='object'||!item.quote&&!item.error||item.error!==undefined&&(typeof item.error!=='string'||item.error.length>240))throw Error('Invalid native price record.');
  if(item.quote)validatePublicQuote(item.quote,category,symbol,feed.generatedAt);
 }
 return feed;
}
// A later exchange date always wins. On the same date a completed daily-bar close supersedes an
// intraday provider snapshot even though the bar's own timestamp marks the session start.
export function olderObservation(candidate,original){
 const day=/^\d{4}-\d{2}-\d{2}$/;
 if(day.test(candidate?.marketDate||'')&&day.test(original?.marketDate||'')){
  if(candidate.marketDate!==original.marketDate)return candidate.marketDate<original.marketDate;
  const closed=q=>q.priceKind==='daily-bar-close';
  if(closed(candidate)!==closed(original))return !closed(candidate);
 }
 return Date.parse(candidate.timestamp)<Date.parse(original.timestamp);
}
export function selectNativePrice(base,feed,category,symbol){
 const item=feed?.quotes?.[category+':'+symbol],candidate=item?.quote,original=base?.quote;
 // Never choose by check time alone. An older source timestamp cannot displace a newer quote.
 if(!candidate||original&&(olderObservation(candidate,original)||candidate.timestamp===original.timestamp&&Date.parse(candidate.retrievedAt)<Date.parse(original.retrievedAt)))return {item:base,publicationTime:null,note:item?.error?'Price refresh unavailable for this instrument; retaining its dated publication.':'No newer source observation in the price-refresh publication.'};
 return {item,publicationTime:feed.generatedAt,note:feed.availabilityError|| (item.error?'Price refresh failed; retaining the last validated source observation.':'Source snapshots from the latest price refresh. Refreshes are scheduled, but runs can start hours late, so the source time on each price is what counts. Real-time entitlement is unverified.')};
}
export function nativePriceBucket(category,symbol){let hash=2166136261;for(const c of category+':'+symbol){hash^=c.charCodeAt(0);hash=Math.imul(hash,16777619);}return ((hash>>>0)%128).toString(16).padStart(2,'0');}
const cache=new Map();
if(typeof document!=='undefined')document.addEventListener('office:market-loading',e=>{if(e.detail?.force)for(const entry of cache.values())entry.at=0;});
export async function readNativePrices(category,symbol,force=false){
 const bucket=nativePriceBucket(category,symbol);
 const direct=typeof document!=='undefined'&&typeof location!=='undefined'&&['127.0.0.1','localhost'].includes(location.hostname)&&location.port==='4175'&&document.querySelector('meta[name="office-source-preview"]');
 const url=new URL('./data/native-prices/'+bucket+'.json',import.meta.url);
 const key=direct?category+':'+symbol:bucket,entry=cache.get(key);
 if(direct)url.searchParams.set('instrument',key);
 if(entry&&(!force||entry.pending)&&Date.now()-entry.at<60000)return entry.promise;
 const next={at:Date.now(),feed:entry?.feed,pending:true};next.promise=(async()=>{const r=await fetch(url,{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error('Price-refresh publication unavailable.');const text=await r.text();if(text.length>2000000)throw Error('Price-refresh bucket exceeds size limit.');const feed=validateNativePriceFeed(JSON.parse(text));if(feed.bucket!==bucket||Object.keys(feed.quotes).some(key=>{const i=key.indexOf(':');return nativePriceBucket(key.slice(0,i),key.slice(i+1))!==bucket;}))throw Error('Price-refresh bucket identity mismatch.');if(direct&&!Object.hasOwn(feed.quotes,key))throw Error('Missing instrument.');
 if(entry?.feed){
  for(const [id,prior] of Object.entries(entry.feed.quotes)){
   const fresh=feed.quotes[id];
   if(prior.quote&&(!fresh?.quote||olderObservation(fresh.quote,prior.quote)))feed.quotes[id]={...prior,error:'Retained newer source observation.'};
  }
 }
 next.feed=feed;return feed;})().catch(()=>next.feed?{...next.feed,availabilityError:'Price refresh unavailable; retaining the last validated publication with its original source time.'}:null).finally(()=>{next.pending=false;});cache.set(key,next);return next.promise;
}

// Price observations stay separate from the model cutoff and the completed-close chart.
export function watchSourcePrice(element,category,symbol){
 let busy=false,last=null,checked=0;
 element.textContent='Checking source…';
 const tick=async()=>{
  if(!element.isConnected){clearInterval(timer);document.removeEventListener('visibilitychange',tick);window.removeEventListener('resize',tick);return;}
  if(document.hidden||!element.getClientRects().length||busy||Date.now()-checked<55000)return;
  busy=true;
  try{
   const feed=await readNativePrices(category,symbol);
   if(!element.isConnected)return;
   const result=selectNativePrice(last,feed,category,symbol);
   last=result.item;
   const q=last?.quote;
   if(!q){element.textContent='Source price · Unavailable';return;}
   const title=document.createElement('strong'),stamp=document.createElement('time');
   title.textContent=symbol+' · '+new Intl.NumberFormat('en-US',{maximumFractionDigits:6}).format(q.price)+' '+(q.unit||q.currency||'');
   const date=q.marketDate||q.timestamp.slice(0,10);
   const daily=q.priceKind==='daily-bar-close';
   stamp.dateTime=daily?date:q.timestamp;
   const time=daily?date+' · close':new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Jakarta',dateStyle:'medium',timeStyle:'medium',hour12:false}).format(new Date(q.timestamp))+' WIB';
   const retained=feed?.availabilityError||last.error||!result.publicationTime;
   const reason=feed?.summary?.rateLimited?' · provider limit':feed?.availabilityError?' · offline':'';
   stamp.textContent=priceSourceLabel(q.provider)+' · '+time+(retained?' · retained'+reason:daily?'':category==='idx'?' · IDX delayed 10 min':' · may be delayed');
   element.replaceChildren(title,stamp);
  }finally{busy=false;checked=Date.now();}
 };
 const timer=setInterval(tick,60000);
 document.addEventListener('visibilitychange',tick);
 window.addEventListener('resize',tick);
 tick();
}
