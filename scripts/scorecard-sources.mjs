// Additional publication inputs, never a personal record or a trading signal.
import {setTimeout as pause} from 'node:timers/promises';
import {validDate} from '../quant-contract.js';
import {declaredAgent} from './sec-fundamentals.mjs';
import {request,validStatement} from './scorecard-statements.mjs';

const day=86400000,finite=Number.isFinite;
const positive=x=>finite(x)&&x>0;
const elapsed=(a,b)=>(Date.parse(a)-Date.parse(b))/day;
const stamp=()=>new Date().toISOString();
const unique=items=>new Set(items).size===1?items[0]:null;

// Use closing-date rates only. Frankfurter quotes are currency units per USD.
export function secondaryRates(rows,date,currencies){
 const wanted=new Set(currencies),out=new Map([['USD',1]]);
 if(!Array.isArray(rows)||rows.length>wanted.size)throw Error('Invalid FX response.');
 for(const x of rows){
  if(!wanted.has(x.quote)||x.base!=='USD'||x.date!==date||!positive(x.rate)||out.has(x.quote))throw Error('Mismatched FX record.');
  out.set(x.quote,x.rate);
 }
 return out;
}
export async function otherRates(date,currencies,fetcher=fetch){
 const quotes=[...new Set(currencies)].filter(x=>x!=='USD'&&/^[A-Z]{3}$/.test(x)).sort();
 if(!validDate(date)||!quotes.length)return new Map();
 const url='https://api.frankfurter.dev/v2/rates?date='+date+'&base=USD&quotes='+quotes.join(',');
 return secondaryRates(JSON.parse(await request(url,60000,fetcher)),date,quotes);
}

function candidate(input,ticker,market,date,at){
 const s={market,symbol:ticker+(market==='IDX'?'.JK':''),at,...input};
 return validStatement(s,market,ticker,date,Date.parse(at))?s:null;
}

// The latest filing determines the balance-sheet date. Annual + current YTD
// minus the same period last year avoids summing overlapping quarters.
export function usFiling(data,cik,ticker,date,at){
 if(!/^\d{10}$/.test(cik)||Number(cik)!==data?.cik||!data?.facts?.['us-gaap'])return null;
 const facts=data.facts['us-gaap'];
 const rows=k=>(facts[k]?.units?.USD||[]).filter(x=>/^(10-K|10-Q)(\/A)?$/.test(x.form)&&
  finite(x.val)&&validDate(x.end)&&validDate(x.filed)&&x.end<=date&&x.end<=x.filed&&x.filed<=at.slice(0,10)&&
  /^\d{10}-\d{2}-\d{6}$/.test(x.accn));
 const last=rows('Assets').filter(x=>!x.start).sort((a,b)=>b.end.localeCompare(a.end)||b.filed.localeCompare(a.filed))[0];
 if(!last)return null;
 const {end,accn,filed}=last;
 const spot=k=>unique(rows(k).filter(x=>!x.start&&x.end===end&&x.accn===accn).map(x=>x.val));
 const assets=spot('Assets'),equity=spot('StockholdersEquity');
 if(!positive(assets)||!finite(equity)||['PreferredStockValue','PreferredStockCarryingValue','PreferredStockRedemptionValue'].some(k=>positive(spot(k))))return null;
 const annual=x=>elapsed(x.end,x.start)>=350&&elapsed(x.end,x.start)<=377;
 for(const tag of ['NetIncomeLossAvailableToCommonStockholdersBasic','NetIncomeLoss']){
  const all=rows(tag).filter(x=>validDate(x.start)&&x.start<x.end);
  const current=all.filter(x=>x.end===end&&x.accn===accn).sort((a,b)=>a.start.localeCompare(b.start));
  const latest=current[0];
  if(!latest||!finite(unique(current.filter(x=>x.start===latest.start).map(x=>x.val))))continue;
  let income=latest.val,annualAccession=null;
  if(!annual(latest)){
   if(!last.form.startsWith('10-Q')||elapsed(end,latest.start)<75||elapsed(end,latest.start)>290)continue;
   const year=all.filter(x=>x.form.startsWith('10-K')&&annual(x)&&elapsed(latest.start,x.end)===1).sort((a,b)=>b.filed.localeCompare(a.filed))[0];
   if(!year||!finite(unique(all.filter(x=>x.accn===year.accn&&x.start===year.start&&x.end===year.end).map(x=>x.val))))continue;
   const prior=unique(all.filter(x=>x.accn===accn&&x.start===year.start&&Math.abs(elapsed(x.end,x.start)-elapsed(end,latest.start))<=8&&elapsed(end,x.end)>=350&&elapsed(end,x.end)<=378).map(x=>x.val));
   if(prior===null)continue;
   income+=year.val-prior;annualAccession=year.accn;
  }else if(!last.form.startsWith('10-K'))continue;
  return candidate({origin:'sec',currency:'USD',end,income,equity,assets,cik,accn,filed,tag,annualAccession},ticker,'US',date,at);
 }
 return null;
}

// Seoultra publishes the filing URLs and page references alongside each fact.
export function idxFiling(data,ticker,date,at){
 if(data?.schema!==1||data.exchange!=='IDX'||data.code!==ticker||!['IDR','USD'].includes(data.currency))return null;
 const x=data.interim,end=x?.period_end,year=x?.year;
 if(!validDate(end)||!Number.isInteger(year)||!['03-31','06-30','09-30'].includes(end.slice(5))||Number(end.slice(0,4))!==year)return null;
 const read=(v,when)=>v?.source_type==='filing'&&v.basis==='consolidated'&&v.as_of_date===when&&
  typeof v.source_url==='string'&&v.source_url.startsWith('https://')&&v.loc&&finite(v.v)?v.v:null;
 const prev=year-1,start=prev+'-12-31',f=x.fields,fy=data.fy?.[prev]?.net_profit_attr;
 const amounts=[read(fy,start),read(f?.profit_ytd,end),read(f?.profit_ytd_prior,prev+end.slice(4)),read(f?.equity_attr,end),read(f?.total_assets,end)];
 if(!amounts.every(finite)||f.profit_ytd.source_url!==f.profit_ytd_prior.source_url)return null;
 const [annual,ytd,prior,equity,assets]=amounts.map(n=>Math.round(n*(data.currency==='USD'?1e6:1e9)));
 return candidate({origin:'idx',currency:data.currency,end,income:annual+ytd-prior,equity,assets},ticker,'IDX',date,at);
}

const annualFields=['annualNetIncomeCommonStockholders','annualCommonStockEquity','annualTotalAssets'];
export function annualFiling(payload,market,ticker,date,at){
 const symbol=ticker+(market==='IDX'?'.JK':''),values=new Map(),feed=payload?.timeseries;
 if(feed?.error||!Array.isArray(feed?.result))return null;
 for(const row of feed.result){
  const k=row.meta?.type?.[0];
  if(row.meta?.symbol?.length!==1||row.meta.symbol[0]!==symbol||!annualFields.includes(k)||values.has(k))return null;
  const latest=(row[k]||[]).filter(v=>validDate(v.asOfDate)&&v.asOfDate<=date).sort((a,b)=>b.asOfDate.localeCompare(a.asOfDate));
  if(!latest[0]||latest[0].asOfDate===latest[1]?.asOfDate)return null;
  values.set(k,latest[0]);
 }
 const a=annualFields.map(k=>values.get(k));
 if(!a[0]||!a.every(x=>x?.asOfDate===a[0].asOfDate&&x.currencyCode===a[0].currencyCode&&x.periodType==='12M'))return null;
 const [income,equity,assets]=a.map(x=>x.reportedValue?.raw);
 return candidate({origin:'annual',currency:a[0].currencyCode,end:a[0].asOfDate,income,equity,assets},ticker,market,date,at);
}

const base='https://raw.githubusercontent.com/seoultra/stocks-idx-data/main/';
const origins=['sec','idx','annual'];
function retained(s,market,ticker,date,now){
 if(!validStatement(s,market,ticker,date,now)||!origins.includes(s.origin))return null;
 const {symbol,at,currency,end,income,equity,assets,origin}=s;
 const out={market,symbol,at,currency,end,income,equity,assets,origin};
 if(origin==='idx'&&market!=='IDX')return null;
 if(origin==='sec'){
  if(market!=='US'||!/^\d{10}$/.test(s.cik)||!validDate(s.filed)||s.filed>s.at.slice(0,10)||
    ![s.accn,...(s.annualAccession?[s.annualAccession]:[])].every(v=>/^\d{10}-\d{2}-\d{6}$/.test(v))||
    !['NetIncomeLossAvailableToCommonStockholdersBasic','NetIncomeLoss'].includes(s.tag))return null;
  Object.assign(out,{cik:s.cik,accn:s.accn,filed:s.filed,annualAccession:s.annualAccession,tag:s.tag});
 }
 return out;
}

export async function supplementStatements(groups,records,statements,previous=[],options={}){
 const {fetcher=fetch,interval=350,clock=Date.now,budget=270000}=options;
 const facts=new Map(records.map(f=>[f.market+':'+f.ticker,f])),tasks=[],start=clock();
 const stats={due:0,sec:0,idx:0,annual:0,retained:0,skipped:0,failed:0};
 for(const {market,breadth,rows} of groups){
  const old=previous?.find(g=>g.market===market&&Array.isArray(g.rows));
  const prior=new Map((old?.rows||[]).map(r=>[r?.ticker,r?.finance]));
  for(const {ticker} of rows){
   const key=market+':'+ticker,entry=statements.get(key),f=facts.get(key),date=breadth.date;
   if(!entry||entry.statement||!positive(f?.marketCap)||f.instrumentType!=='EQUITY'||f.currency!==(market==='US'?'USD':'IDR'))continue;
   if(!(market==='US'?/^[A-Z]{1,6}(?:-[A-Z]{1,3})?$/:/^[A-Z]{4}$/).test(ticker))continue;
   const before=prior.get(ticker),s=retained(before?.statement,market,ticker,date,start);
   if(s&&(!f.financialCurrency||s.currency===f.financialCurrency)){
    Object.assign(entry,{statement:s,status:'retained'});stats.retained++;
    if(start-Date.parse(s.at)<7*day)continue;
   }
   const checked=before?.secondaryAt;
   if(typeof checked==='string'&&Date.parse(checked)<=start&&start-Date.parse(checked)<day){entry.secondaryAt=checked;continue;}
   tasks.push({ticker,key,market,date,entry,f});
  }
 }
 stats.due=tasks.length;
 const stopped=new Set(options.stopYahoo?['annual']:[]),failures=new Map();
 async function json(url,source,limit=500000,agent){
  if(stopped.has(source))return;
  try{
   const send=agent?(u,init)=>fetcher(u,{...init,headers:{'User-Agent':agent,Accept:'application/json'}}):fetcher;
   const raw=await request(url,limit,send);
   failures.set(source,0);
   return JSON.parse(raw);
  }catch(e){
   stats.failed++;
   const n=(failures.get(source)||0)+1;failures.set(source,n);
   if([401,403,429].includes(e.status)||n>=4)stopped.add(source);
  }
 }
 async function run(market){
  const list=tasks.filter(t=>t.market===market);
  if(!list.length)return;
  const agent=market==='US'?await declaredAgent().catch(()=>null):null;
  const names=new Map();
  if(agent&&agent.length>=20&&agent.length<=300&&!/[\r\n]/.test(agent)){
   const dir=await json('https://www.sec.gov/files/company_tickers.json','sec',6000000,agent);
   for(const item of Object.values(dir||{})){
    if(!Number.isSafeInteger(item?.cik_str)||item.cik_str<1||item.cik_str>9999999999||typeof item.ticker!=='string')continue;
    const symbol=item.ticker.replaceAll('.','-'),cik=String(item.cik_str).padStart(10,'0');
    names.set(symbol,names.has(symbol)&&names.get(symbol)!==cik?null:cik);
   }
  }else if(market==='IDX'){
   const dir=await json(base+'index.json','idx',1500000);
   if(Array.isArray(dir?.issuers)&&dir.units?.money?.startsWith('IDR billion, or USD million'))for(const i of dir.issuers)names.set(i.code,true);
  }
  for(const {ticker,key,date,entry,f} of list){
   if(clock()-start>=budget){stats.skipped++;continue;}
   const id=names.get(ticker);
   const compatible=s=>s&&(!f.financialCurrency||s.currency===f.financialCurrency);
   let s;
   if(id&&market==='US'&&!stopped.has('sec')){
    await pause(interval?Math.max(520,interval):0);
    const data=await json('https://data.sec.gov/api/xbrl/companyfacts/CIK'+id+'.json','sec',25000000,agent);
    try{s=usFiling(data,id,ticker,date,stamp());}catch{stats.failed++;}
   }else if(id&&market==='IDX'){
    const data=await json(base+'issuers/'+ticker+'.json','idx',1200000);
    try{s=idxFiling(data,ticker,date,stamp());}catch{stats.failed++;}
   }
   if(!compatible(s)&&!stopped.has('annual')){
    await pause(interval);
    const sym=ticker+(market==='IDX'?'.JK':''),until=Date.parse(date)/1000+86400;
    const url='https://query2.finance.yahoo.com/ws/fundamentals-timeseries/v1/finance/timeseries/'+sym+
     '?symbol='+sym+'&type='+annualFields.join(',')+'&period1='+(until-440*86400)+'&period2='+until;
    const data=await json(url,'annual');
    try{s=annualFiling(data,market,ticker,date,stamp());}catch{stats.failed++;}
   }
   if(compatible(s)&&(!entry.statement||entry.statement.end<=s.end)){
    stats[s.origin]++;Object.assign(entry,{statement:s,status:'collected'});
   }
   if(!stopped.has('annual'))entry.secondaryAt=stamp();
   statements.set(key,entry);
  }
 }
 await Promise.all([run('US'),run('IDX')]);
 console.log('Additional financial sources',JSON.stringify(stats));
 return stats;
}

export async function fillExchangeRates(groups,statements,rates,fetcher=fetch){
 const result=new Map();
 for(const {market,currency,breadth,rows} of groups){
  const date=breadth.date,primary=rates.get(date);
  const missing=rows.map(r=>statements.get(market+':'+r.ticker)?.statement?.currency)
    .filter(code=>code&&code!==currency&&(!primary?.has(code)||!primary?.has(currency)));
  if(!missing.length)continue;
  try{
   const extra=await otherRates(date,[...missing,currency],fetcher);
   result.set(market,extra);
   console.log('Secondary currency rates',market,date,extra.size-1);
  }catch{console.warn('Secondary currency rates unavailable for '+market);}
 }
 return result;
}
