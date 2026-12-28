import test from 'node:test';
import assert from 'node:assert/strict';
import {validateMarketDataset} from '../market-data-contract.js';
import {marketFixture} from './market-data-fixture.mjs';
import {loadMarketSource} from '../market-data-service.js';
import {configFor} from '../quant-contract.js';

test('US market datasets accept the same listed suffixes as the model directory',async t=>{
 const fetcher=t.mock.method(globalThis,'fetch',async()=>new Response('',{status:503}));
 for(const symbol of ['ABR-PD','NE-WTA','AAC-UN','AAC-WT','AIIA-RI','BRK-B']){
  assert.equal(configFor({ticker:symbol,market:'US',cutoff:'2026-12-24',horizon:5}).ticker,symbol);
  assert.equal(validateMarketDataset(marketFixture({symbol})).instrument.symbol,symbol);
  await assert.rejects(loadMarketSource('yahoo','US',symbol),/HTTP 503/);
 }
 const fetched=fetcher.mock.callCount();
 for(const [market,symbol] of [['IDX','BBCA-UN'],['US','AAC-UNK'],['US','A-B-C'],['US','A/B'],['US','A-XX'],['US','A-1']]){
  assert.throws(()=>validateMarketDataset(marketFixture({market,symbol})),/Unsupported instrument/);
  await assert.rejects(loadMarketSource('yahoo',market,symbol),/valid US or IDX/);
 }
 assert.equal(fetcher.mock.callCount(),fetched);
});
