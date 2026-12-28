import {readFile} from 'node:fs/promises';
import {nativePriceBucket,olderObservation,validateNativePriceFeed} from '../native-prices.js';
import {normalizeUsSymbol,readUsSnapshot} from './us-market-adapter.mjs';

async function readBucket(bucket){
 const bytes=await readFile('.pages-data/native-prices/'+bucket+'.json');
 if(bytes.length>2000000)throw Error('Local price bucket exceeds size limit.');
 return JSON.parse(bytes);
}

export async function localUsPrice(input,{live=readUsSnapshot,load=readBucket}={}){
 const symbol=normalizeUsSymbol(input),bucket=nativePriceBucket('us',symbol);
 let stored;
 try{
  const feed=validateNativePriceFeed(await load(bucket));
  if(feed.bucket===bucket)stored=feed.quotes['us:'+symbol]?.quote;
 }catch{ /* A local snapshot is optional. Never use a partial or invalid one. */ }
 let current;
 try{current=await live(symbol);}
 catch(error){if(!stored)throw error;}
 if(current&&(!stored||!olderObservation(current,stored)))return current;
 return {...stored,priceRefreshNote:current?
  'The direct quote was older. Showing the newer dated local observation.':
  'Direct lookup unavailable. Showing the verified local observation from '+stored.retrievedAt+'.'};
}
