import {readNativePrices} from './native-prices.js';

// Reviewed CoinGecko identifiers, not a symbol search. Tokens can share symbols.
export const coinIds=new Map(Object.entries({
 BTC:'bitcoin',ETH:'ethereum',USDT:'tether',USDC:'usd-coin',BNB:'binancecoin',XRP:'ripple',SOL:'solana',FIGR_HELOC:'figure-heloc',
 TRX:'tron',ZEC:'zcash',HYPE:'hyperliquid',LEO:'leo-token',USDS:'usds',DOGE:'dogecoin',XMR:'monero',WBT:'whitebit',LINK:'chainlink',
 ADA:'cardano',USDE:'ethena-usde',DAI:'dai',CC:'canton-network',XLM:'stellar',BCH:'bitcoin-cash',NEAR:'near',LTC:'litecoin',
 RLUSD:'ripple-usd',UNI:'uniswap',XAUT:'tether-gold',BUIDL:'blackrock-usd-institutional-digital-liquidity-fund',AVAX:'avalanche-2',
 USDG:'global-dollar',USYC:'hashnote-usyc',PYUSD:'paypal-usd',EURSAFO:'spiko-amundi-overnight-swap-fund-eur',USDY:'ondo-us-dollar-yield',
 SUI:'sui',GRAM:'the-open-network',HBAR:'hedera-hashgraph',USD1:'usd1-wlfi',OKB:'okb',U:'united-stables',TAO:'bittensor',
 SHIB:'shiba-inu',VVV:'venice-token',ENA:'ethena',QNT:'quant-network',CRO:'crypto-com-chain',PEPE:'pepe',USDF:'falcon-finance',
 OUSD:'open-usd',PAXG:'pax-gold',AAVE:'aave',USDD:'usdd',BFUSD:'bfusd',PUMP:'pump-fun',USDGO:'usdgo',RAIN:'rain',
 PIEVERSE:'pieverse',JST:'just',HTX:'htx-dao'
}));
const cache=new Map();
function load(path){
 const cached=cache.get(path);
 if(cached&&Date.now()-cached.at<55000)return cached.promise;
 const promise=fetch(new URL(path,import.meta.url),{credentials:'omit',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(11000)})
 .then(async r=>{
  if(!r.ok)throw Error('Quote source unavailable');
  const text=await r.text();
  if(text.length>3000000)throw Error('Unexpected feed size');
  return JSON.parse(text);
 });
 cache.set(path,{promise,at:Date.now()});
 return promise;
}

export function observations(symbol,source,points,now=Date.now()){
 if(!Array.isArray(points)||points.length>2000)return [];
 let prior=0;
 const rows=[];
 for(const pair of points){
  if(!Array.isArray(pair))return [];
  const [time,price]=pair;
  if(!Number.isSafeInteger(time)||time<=prior||time>now+30000||!Number.isFinite(price)||price<=0)return [];
  rows.push({symbol,source,time,price});
  prior=time;
 }
 return rows.slice(-480);
}
export function etfQuotes(feed,symbol,now=Date.now()){
 const row=feed?.items?.[symbol];
 if(feed?.version!==1||row?.symbol!==symbol||row.source!=='Nasdaq'||row.currency!=='USD')return [];
 const checked=Date.parse(feed.checkedAt);
 if(!Number.isFinite(checked)||checked>now+30000)return [];
 return observations(symbol,'Nasdaq',row.points,checked);
}
const coinsUrl='https://api.coingecko.com/api/v3/simple/price?ids='+[...coinIds.values()].join(',')+'&vs_currencies=usd&include_last_updated_at=true';
const trails=new Map();
export async function coinQuotes(){
 const feed=await load(coinsUrl);
 const available=new Map();
 for(const [ticker,id] of coinIds){
  const spot=feed[id],symbol=ticker+'-USD';
  const tick=observations(symbol,'CoinGecko',[[spot?.last_updated_at*1000,spot?.usd]])[0];
  if(!tick)continue;
  const rows=trails.get(id)||[],last=rows.at(-1);
  if(last&&last.time>tick.time)continue;
  if(last&&tick.time-last.time>600000)rows.length=0;
  if(last?.time===tick.time)rows.pop();
  rows.push(tick);
  if(rows.length>120)rows.shift();
  trails.set(id,rows);
  available.set(ticker,rows.slice());
 }
 return available;
}

export async function latestSales(spec){
 const {market,symbol,currency}=spec;
 if(market==='crypto')return (await coinQuotes()).get(spec.code)||[];
 if(market==='index'){
  const all=await load('./data/world-indices.json');
  const row=all.find(x=>x.symbol===symbol&&x.exchange===spec.exchange&&x.currency===currency);
  return observations(symbol,'Yahoo Finance',[[Date.parse(row?.observedAt),row?.price]]);
 }
 if(market==='fx')return [];
 const key=market==='idx'?symbol.slice(0,-3):symbol;
 const category=market==='future'?'commodities':spec.category||market;
 const nasdaq=market==='us'?load('./data/quote-sessions.json').then(data=>etfQuotes(data,symbol)).catch(()=>[]):Promise.resolve([]);
 const native=readNativePrices(category,key).then(feed=>{
  const quote=feed?.quotes?.[category+':'+key]?.quote;
  if(!quote||quote.symbol!==key||quote.currency!==currency||quote.provider!=='yahoo'||quote.priceKind==='daily-bar-close')return [];
  return observations(symbol,'Yahoo Finance',[[Date.parse(quote.timestamp),quote.price]]);
 }).catch(()=>[]);
 const [session,snapshot]=await Promise.all([nasdaq,native]);
 return (snapshot.at(-1)?.time||0)>(session.at(-1)?.time||0)?snapshot:session;
}
