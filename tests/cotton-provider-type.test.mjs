import test from 'node:test';
import assert from 'node:assert/strict';
import {projectNativePrice} from '../scripts/native-prices-data.mjs';
import {validatePublicQuote} from '../public-quote-contract.js';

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
test('Reject unverified cotton listings at ingestion and publication',()=>{
 for(const fields of [{symbol:'SB=F'},{exchangeName:'NYM'},{exchangeName:undefined},{currency:'USD'},{instrumentType:'ALTSYMBOL'}])
  assert.throws(()=>quote(fields),/classification/);
 for(const fields of [{sourceExchange:'NYM'},{sourceInstrumentType:undefined},{sourceInstrumentType:'ALTSYMBOL'},{currency:'USD'}])
  assert.throws(()=>validatePublicQuote({...quote(),...fields},'commodities','CT=F',timestamp));
});
