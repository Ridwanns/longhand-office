import {MARKET_CATEGORIES,marketProviderTypeMatches} from './market-catalogue.js';
const positive=x=>typeof x==='number'&&Number.isFinite(x)&&x>0;
const date=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
const close=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=1e-9*Math.max(1,Math.abs(a),Math.abs(b));
// Closed list of reviewed instruments. A warrant or share class must never
// fall through to the common shares of its parent.
const listings=new Map();
for(const [provider,exchange,venue,symbols] of [
 ['massive','Nasdaq','NGM','ACAAW BRRKW CRACW ILLUW LUCYW OIMAW PTACW SORNW'],
 ['massive','NYSE','NYQ','AMPX-WT GCTS-WT KRSP-WT LZM-WT MZYX-WT NE-WTA NPWR-WT OXY-WT SAGU-WT SKYH-WT'],
 ['stockanalysis','NYSE','NYQ','ALUB ALUB-WT BIO-B COPL-WT ETSS-WT EVAC-WT FTRA-WT HYAC IRAB KPET-WT MTAL MTNE-WT SAC SAC-WT SAGU SAMO-WT SBXE-WT VECA VII-WT WENC XFLH YCY-WT'],
 ['stockanalysis','NYSE','NYQ','JENA-RI SAGU-RI WENC-RI WPAC-RI'],
 ['stockanalysis','NYSE American','ASE','PCG-PI QSPC-WT UAC'],
 ['stockanalysis','NYSE Arca','PCX','UWTU']
]){
 for(const symbol of symbols.split(' ')){
  const ticker=symbol.replace(/-WTA$/,'.WS.A').replace(/-WT$/,'.WS').replace(/-RI$/,'.RT').replace(/-PI$/,'.PRI').replace('-','.'),slug=ticker.toLowerCase();
  const url=provider==='massive'?'https://massive.com/quote/'+slug:
   'https://stockanalysis.com/'+(ticker==='UWTU'?'etf':'stocks')+'/'+slug+'/history/';
  listings.set(symbol,Object.freeze({provider,ticker,exchange,venue,url,warrant:provider==='massive'||ticker.endsWith('.WS')}));
 }
}
export const usAlternateListing=symbol=>listings.get(symbol);
export const priceSourceLabel=provider=>provider==='massive'?'Massive':provider==='stockanalysis'?'Stock Analysis':'Yahoo Finance';
function validAlternate(q,category,symbol){
 const spec=usAlternateListing(symbol),last=Array.isArray(q.history)&&q.history.at(-1);
 return category==='us'&&spec&&q.market==='US'&&q.provider===spec.provider&&q.sourceUrl===spec.url&&
  q.exchange===spec.exchange&&q.sourceSymbol===spec.ticker&&q.priceKind==='daily-bar-close'&&
  q.date===q.marketDate&&last&&q.date===last.date&&last.close===q.price&&
  (q.volume===null||Number.isSafeInteger(q.volume)&&q.volume>=0)&&q.delayMinutes===null;
}
export function validatePublicQuote(q,category,symbol,publishedAt){
 const publication=Date.parse(publishedAt),received=Date.parse(q?.retrievedAt),stamp=Date.parse(q?.timestamp),instrument=MARKET_CATEGORIES[category]?.instruments?.find(i=>i.symbol===symbol);
 const validPrice=value=>category==='commodities'&&instrument?.type==='FUTURE'?typeof value==='number'&&Number.isFinite(value):positive(value);
 if(!MARKET_CATEGORIES[category]||q?.symbol!==symbol||(q?.provider!=='yahoo'&&!validAlternate(q,category,symbol))||q?.realtimeVerified!==false||!validPrice(q?.price))throw Error('Published quote has an invalid instrument, source or price.');
 const currency=category==='idx'?'IDR':category==='us'?'USD':instrument?.currency;
 if(!currency||q.currency!==currency||instrument&&(q.instrumentType!==instrument.type||q.unit!==instrument.unit))throw Error('Published quote has an incompatible currency, type or unit.');
 if((q.sourceInstrumentType!==undefined||symbol==='CT=F')&&(!instrument||!marketProviderTypeMatches(instrument,q.sourceInstrumentType,q.sourceExchange)))throw Error('Published provider classification does not match this verified contract/listing.');
 if(!Number.isFinite(publication)||!Number.isFinite(received)||!Number.isFinite(stamp)||stamp<=0||stamp>received+300000||received>publication+300000||!date(q.marketDate))throw Error('Published quote has an invalid source or publication time.');
 const zone=category==='idx'||symbol==='^JKSE'?'Asia/Jakarta':'America/New_York',format=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}),latestDate=format.format(new Date(received));
 const expectedDay=q.provider==='massive'?new Date(stamp).toISOString().slice(0,10):format.format(new Date(stamp));
 if(['us','idx','bonds'].includes(category)&&q.marketDate!==expectedDay)throw Error('Published market date does not match the source timestamp.');
 if(q.provider!=='yahoo'&&q.marketDate>=latestDate)throw Error('Alternate daily close needs a completed session.');
 if(!Array.isArray(q.history)||q.history.length>20)throw Error('Published quote history is invalid.');
 for(let i=0;i<q.history.length;i++){const h=q.history[i];if(!date(h.date)||h.date>latestDate||!validPrice(h.close)||i&&h.date<=q.history[i-1].date)throw Error('Published close history contains invalid, future or duplicate observations.');}
 const prior=q.history.filter(h=>h.date<q.marketDate).at(-1);
 if(prior&&prior.close>0){const change=q.change;if(!change||change.referenceDate!==prior.date||!close(change.referenceClose,prior.close)||!close(change.value,q.price-prior.close)||!close(change.percent,(q.price/prior.close-1)*100))throw Error('Published change does not reconcile to its recorded reference close.');}
 else if(prior){if(q.change!==null)throw Error('Percentage change from a nonpositive futures reference must be unavailable.');}
 else if(q.change!==null){const change=q.change;if(change?.referenceKind!=='provider-previous-close'||change.referenceDate!==null||!positive(change.referenceClose)||!close(change.value,q.price-change.referenceClose)||!close(change.percent,(q.price/change.referenceClose-1)*100))throw Error('Published change has no valid source previous close.');}
 return q;
}
