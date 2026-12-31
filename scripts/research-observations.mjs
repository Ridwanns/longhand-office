// All indicators retain their reporting dates. Join by date only in the view.
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function read(url,asText=false){
 const r=await fetch(url,{headers:{'User-Agent':'LonghandOffice/1.0 (public market research)'},signal:AbortSignal.timeout(8500)});
 if(!r.ok)throw Error(new URL(url).hostname+' '+r.status);
 return asText?r.text():r.json();
}
const iso=t=>new Date(t).toISOString().slice(0,10);
const numeric=x=>Number(String(x).replace(/[$,]/g,''));
function pack(rows,extra={}){
 if(!rows.length)throw Error('Empty series');
 return {at:new Date().toISOString(),rows,...extra};
}
export async function insiders(){
 const rows=[],missing=[];
 for(const sym of 'AAPL MSFT NVDA AMZN GOOGL META TSLA JPM V MA UNH NFLX CRM ADBE AMD INTC PLTR PANW AVGO COIN HOOD MSTR WMT TGT COST NKE DIS HD T PFE BAC XOM CVX OXY BRK.B C F GM DELL UBER BA SOFI GME'.split(' ')){
  try{
   const data=(await read('https://api.nasdaq.com/api/company/'+sym+'/insider-trades?limit=30&type=all')).data;
   const trades=[];
   for(const t of data.transactionTable.table.rows){
    if(!/^(?:Automatic Sell|Sell|Buy|Purchase|Sale)$/i.test(t.transactionType))continue;
    const shares=numeric(t.sharesTraded),price=numeric(t.lastPrice),day=iso(t.lastDate+' UTC');
    if(!(shares>0&&price>0)||Date.now()-Date.parse(day)>90*86400000||day>iso(Date.now()))continue;
    trades.push({day,role:t.relation,action:t.transactionType,shares,price,flow:Math.round(shares*price)*(/buy|purchase/i.test(t.transactionType)?1:-1)});
   }
   rows.push({sym,trades});
  }catch{missing.push(sym);}
  await wait(450);
 }
 if(rows.length<10)throw Error('Incomplete Nasdaq response');
 return pack(rows,{missing});
}
export async function attention(){
 const start=iso(Date.now()-122*86400000).replaceAll('-',''),end=iso(Date.now()-3*86400000).replaceAll('-','');
 const rows=[];
 const categories={Markets:'Gold Copper Petroleum Natural_gas Bitcoin Ethereum Silver',Economy:'Federal_Reserve Inflation Recession Tariff Unemployment Strait_of_Hormuz Strait_of_Malacca',Technology:'Nvidia Apple_Inc. Tesla,_Inc. Microsoft Netflix OpenAI Alphabet_Inc. TSMC',Indonesia:'Indonesia Jakarta Bank_Indonesia Indonesian_rupiah Economy_of_Indonesia'};
 for(const [type,list] of Object.entries(categories)){
  for(const article of list.split(' ')){
   const url='https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/user/'+article+'/daily/'+start+'/'+end;
   const {items}=await read(url);
   const series=items.filter(a=>a.article===article&&a.agent==='user'&&Number.isFinite(a.views)).map(a=>[a.timestamp.replace(/^(\d{4})(\d{2})(\d{2}).*/,'$1-$2-$3'),a.views]);
   if(series.length>30)rows.push({name:article.replaceAll('_',' '),type,series});
   await wait(400);
  }
 }
 return pack(rows);
}
export async function cycle(){
 const rows=[];
 const metrics={ICSA:['Initial claims','claims'],BAA10Y:['Baa credit spread','pp'],T10Y3M:['10Y minus 3M','pp'],SAHMREALTIME:['Sahm indicator','pp'],UNRATE:['US unemployment','%'],DFF:['Effective Fed funds','%'],DGS2:['2-year Treasury','%'],DGS10:['10-year Treasury','%'],DFII10:['10-year real yield','%'],CPIAUCSL:['Consumer prices','index'],PAYEMS:['Nonfarm payrolls','thousand'],SP500:['S&P 500','points'],USREC:['NBER recession','flag']};
 for(const [id,[name,unit]] of Object.entries(metrics)){
  const csv=await read('https://fred.stlouisfed.org/graph/fredgraph.csv?id='+id+'&cosd=2015-01-01',true);
  const lines=csv.trim().split(/\r?\n/);
  if(lines.shift().split(',')[1]!==id)throw Error('Unexpected FRED series '+id);
  const series=lines.map(l=>l.split(',')).filter(([d,x])=>x&&Number.isFinite(+x)&&Number.isFinite(Date.parse(d))).map(([d,x])=>[d,+x]);
  if(!series.length)throw Error('Empty FRED series '+id);
  rows.push({id,name,unit,series});await wait(400);
 }
 return pack(rows);
}
export async function crypto(){
 const base='https://api.coingecko.com/api/v3/';
 const coins=await read(base+'coins/markets?vs_currency=usd&per_page=60&sparkline=true');
 const rows=coins.filter(c=>c.sparkline_in_7d?.price.length&&Number.isFinite(c.current_price)).map(c=>({sym:c.symbol.toUpperCase(),name:c.name,price:c.current_price,change:c.price_change_percentage_24h,cap:c.market_cap,volume:c.total_volume,t:c.last_updated,series:c.sparkline_in_7d.price.filter((_,i)=>i%3===0||i===c.sparkline_in_7d.price.length-1)}));
 const sentiment=(await read('https://api.alternative.me/fng/?limit=90')).data.map(x=>[iso(+x.timestamp*1000),+x.value,x.value_classification]).reverse();
 const btc=await read('https://api.blockcypher.com/v1/btc/main');
 const chain={height:btc.height,t:btc.time,pending:btc.unconfirmed_count,fee:btc.medium_fee_per_kb};
 const stable=(await read('https://stablecoins.llama.fi/stablecoins?includePrices=true')).peggedAssets.filter(x=>x.pegType==='peggedUSD'&&x.circulating?.peggedUSD>0).map(x=>({name:x.name,sym:x.symbol,price:x.price,amount:x.circulating.peggedUSD,week:x.circulatingPrevWeek?.peggedUSD})).sort((a,b)=>b.amount-a.amount).slice(0,40);
 const exchanges=(await read(base+'exchanges?per_page=80')).map(x=>({name:x.name,country:x.country,volume:x.trade_volume_24h_btc,score:x.trust_score}));
 const deriv=(await read(base+'derivatives')).filter(x=>x.contract_type==='perpetual'&&Number.isFinite(x.open_interest)).map(x=>({market:x.market,sym:x.symbol,oi:x.open_interest,rate:x.funding_rate,vol:x.volume_24h})).sort((a,b)=>b.oi-a.oi).slice(0,70);
 return pack(rows,{sentiment,chain,stable,exchanges,deriv});
}

export async function currencies(){
 const xml=await read('https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist-90d.xml',true);
 const rows=[];
 for(const [,day,table] of xml.matchAll(/<Cube time=["']([\d-]+)["']>(.*?)<\/Cube>/gs)){
  const rates={EUR:1};
  for(const [,k,x] of table.matchAll(/currency=["']([A-Z]{3})["'] rate=["']([\d.]+)["']/g))if(+x>0)rates[k]=+x;
  if(rates.IDR&&rates.USD&&Number.isFinite(Date.parse(day)))rows.push([day,rates]);
 }
 if(rows.length<30)throw Error('Incomplete ECB release');
 return pack(rows.sort((a,b)=>a[0].localeCompare(b[0])));
}
export async function protocols(){
 const all=await read('https://api.llama.fi/protocols');
 return pack(all.filter(p=>!['CEX','Chain'].includes(p.category)&&p.tvl>0).sort((a,b)=>b.tvl-a.tvl).slice(0,80).map(p=>({name:p.name,type:p.category,tvl:p.tvl,change:p.change_1d,chains:p.chains.length})));
}
