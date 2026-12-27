import test from 'node:test';
import assert from 'node:assert/strict';
import {projectNativePrice} from '../scripts/native-prices-data.mjs';
import {validatePublicQuote} from '../public-quote-contract.js';
import {retainCoreQuotes} from '../scripts/pages-data.mjs';

// Yahoo chart CT=F, observation 2026-12-14 14:57:38 UTC. Test fixture only.
const timestamp='2026-12-14T14:57:38.000Z';
function quote(fields={}){
 const meta={symbol:'CT=F',instrumentType:'FUTURE',exchangeName:'NYB',currency:'USX',
  regularMarketTime:Date.parse(timestamp)/1000,regularMarketPrice:91.8,
  exchangeTimezoneName:'America/New_York',...fields};
 return projectNativePrice({chart:{result:[{meta,timestamp:[],indicators:{quote:[{close:[]}]}}]}},'commodities','CT=F',timestamp);
}
test('ICE cotton preserves the original US cents per pound and observation time',()=>{
 const q=quote();
 assert.deepEqual([q.instrumentType,q.price,q.currency,q.unit,q.timestamp],['FUTURE',91.8,'USX','US cents / pound',timestamp]);
});
test('a failed cotton refresh can only retain a verified prior ICE observation at its original vintage',()=>{
 const key='commodities:CT=F',missing={[key]:{error:'listing mismatch'}};
 const prior={publishedAt:timestamp,quotes:{[key]:{quote:quote()}}};
 const current=structuredClone(missing);
 retainCoreQuotes(current,prior,'2026-12-15T00:00:00.000Z');
 assert.deepEqual(current[key],{...missing[key],retained:true,quote:prior.quotes[key].quote});
 for(const bad of [{sourceExchange:'NYM'},{sourceInstrumentType:'ALTSYMBOL'},{currency:'USD'},{symbol:'SB=F'}]){
  const failed=structuredClone(missing),baseline=structuredClone(prior);
  Object.assign(baseline.quotes[key].quote,bad);
  retainCoreQuotes(failed,baseline,'2026-12-15T00:00:00.000Z');
  assert.deepEqual(failed,missing);
 }
 const fresh=structuredClone(prior.quotes);
 retainCoreQuotes(fresh,prior,'2026-12-15T00:00:00.000Z');
 assert.deepEqual(fresh,prior.quotes);
});
test('Reject unverified cotton listings at ingestion and publication',()=>{
 for(const fields of [{symbol:'SB=F'},{exchangeName:'NYM'},{exchangeName:undefined},{currency:'USD'},{instrumentType:'ALTSYMBOL'}])
  assert.throws(()=>quote(fields),/classification/);
 for(const fields of [{sourceExchange:'NYM'},{sourceInstrumentType:undefined},{sourceInstrumentType:'ALTSYMBOL'},{currency:'USD'}])
  assert.throws(()=>validatePublicQuote({...quote(),...fields},'commodities','CT=F',timestamp));
});
