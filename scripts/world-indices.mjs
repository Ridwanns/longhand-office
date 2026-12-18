import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {sparkResponses} from './native-prices-data.mjs';

// Only public equity indices. Match the vendor listing and quote currency as well as the ticker.
const catalogue=`USA ^GSPC SNP USD S&P 500
USA ^IXIC NIM USD Nasdaq Composite
USA ^DJI DJI USD Dow Jones Industrial Average
USA ^RUT WCB USD Russell 2000
IDN ^JKSE JKT IDR IHSG
IDN ^JKLQ45 JKT IDR LQ45
JPN ^N225 OSA JPY Nikkei 225
GBR ^FTSE FGI GBP FTSE 100
GBR ^FTMC FGI GBP FTSE 250
DEU ^GDAXI GER EUR DAX
DEU ^MDAXI GER EUR MDAX
FRA ^FCHI PAR EUR CAC 40
ITA FTSEMIB.MI MIL EUR FTSE MIB
ESP ^IBEX MCE EUR IBEX 35
CHE ^SSMI EBS CHF SMI
NLD ^AEX AMS EUR AEX
SWE ^OMX STO SEK OMX Stockholm 30
DNK ^OMXC25 NIM DKK OMX Copenhagen 25
POL WIG20.WA WSE PLN WIG20
TUR XU100.IS IST TRY BIST 100
IND ^BSESN BSE INR SENSEX
IND ^NSEI NSI INR NIFTY 50
CHN 000001.SS SHH CNY Shanghai Composite
CHN 399001.SZ SHZ CNY Shenzhen Component
KOR ^KS11 KSC KRW KOSPI
KOR ^KQ11 KOE KRW KOSDAQ
SGP ^STI SES SGD Straits Times Index
MYS ^KLSE KLS MYR FTSE Bursa Malaysia KLCI
THA ^SET.BK SET THB SET Index
PHL PSEI.PS PHS PHP PSEi
AUS ^AXJO ASX AUD S&P/ASX 200
AUS ^AORD ASX AUD All Ordinaries
NZL ^NZ50 NZE NZD S&P/NZX 50 Gross
CAN ^GSPTSE TSI CAD S&P/TSX Composite
BRA ^BVSP SAO BRL Ibovespa
MEX ^MXX MEX MXN S&P/BMV IPC
ZAF ^JN0U.JO JNB USD Top 40 USD Net TRI
SAU ^TASI.SR SAU SAR Tadawul All Share
EGY ^CASE30 CAI EGP EGX 30
ARE DFMGI.AE DFM AED DFM General Index`.split('\n').map(line=>{
 const [country,symbol,exchange,currency,...name]=line.split(' ');
 return {country,symbol,exchange,currency,name:name.join(' ')};
});

export function indexReading(meta,checkedAt){
 const spec=catalogue.find(entry=>entry.symbol===meta?.symbol);
 if(!spec||meta.instrumentType!=='INDEX'||meta.currency!==spec.currency||meta.exchangeName!==spec.exchange||
    !Number.isFinite(meta.regularMarketPrice)||meta.regularMarketPrice<=0||!Number.isSafeInteger(meta.regularMarketTime)||
    meta.regularMarketTime<=0||!Number.isFinite(Date.parse(checkedAt))||meta.regularMarketTime*1000>Date.parse(checkedAt)+300000||
    !meta.exchangeTimezoneName)throw Error('Unverified index observation');
 const observedAt=new Date(meta.regularMarketTime*1000).toISOString();
 const date=new Intl.DateTimeFormat('sv-SE',{timeZone:meta.exchangeTimezoneName}).format(new Date(observedAt));
 return {...spec,price:meta.regularMarketPrice,observedAt,date,checkedAt};
}

export async function refreshIndices(previous=[],fetcher=fetch){
 const rows=new Map(previous.map(row=>[row.symbol,{...row,retained:true}]));
 for(let i=0;i<catalogue.length;i+=15){
  const requested=catalogue.slice(i,i+15).map(entry=>entry.symbol);
  const url=new URL('https://query1.finance.yahoo.com/v7/finance/spark');
  url.search=new URLSearchParams({symbols:requested.join(','),range:'1mo',interval:'1d'});
  try{
   const response=await fetcher(url,{signal:AbortSignal.timeout(8000),redirect:'error',headers:{accept:'application/json'}});
   if([401,403,429].includes(response.status))break;
   if(!response.ok)continue;
   const data=sparkResponses(await response.json(),requested);
   for(const [symbol,body] of data){
    try{
     const reading=indexReading(body.chart.result[0].meta,new Date().toISOString());
     if(!rows.has(symbol)||reading.observedAt>=rows.get(symbol).observedAt)rows.set(symbol,reading);
    }catch{ /* Keep only previously verified, dated values. */ }
   }
  }catch{ /* A failed batch must not replace the last good reading. */ }
 }
 return catalogue.map(({symbol})=>rows.get(symbol)).filter(Boolean);
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const target=process.argv[2]||'sources/world-indices.json';
 const previous=await readFile(target,'utf8').then(JSON.parse,e=>{if(e.code==='ENOENT')return [];throw e;});
 const rows=await refreshIndices(previous);
 if(!rows.length)throw Error('No verified index observations.');
 await writeFile(target,JSON.stringify(rows,null,2)+'\n');
 console.log(rows.length,'indices across',new Set(rows.map(r=>r.country)).size,'markets, retained',rows.filter(r=>r.retained).length);
}
