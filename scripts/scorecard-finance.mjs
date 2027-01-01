import {validatePublicQuote} from '../public-quote-contract.js';
import {percentiles} from './stock-metrics.mjs';
import {validStatement} from './scorecard-statements.mjs';

const finite=Number.isFinite,positive=x=>finite(x)&&x>0;
const percent=x=>finite(x*100)?+(x*100).toFixed(6):null;
const units=c=>typeof c==='string'&&/^[A-Z]{3}$/.test(c);
const day=86400000;

// Assign one primary reason so the original coverage gap reconciles exactly.
export function originalReason(f,currency,pe){
 if(!f||!finite(f.epsTtm))return 'earnings';
 if(f.financialCurrency!==currency)return 'currency';
 if(f.epsTtm<=0)return 'loss';
 if(!positive(f.bookValue))return 'book';
 if(!positive(pe))return 'close';
 return 'ready';
}

// A screening threshold for extra verification, not a cap on genuine losses.
const extreme=(eps,price)=>positive(price)&&finite(eps)&&Math.abs(eps)>=10*price;
function matchedQuote(group,ticker,quotes,publishedAt){
 const category=group.market.toLowerCase();
 try{
  const q=validatePublicQuote(quotes[category+':'+ticker]?.quote,category,ticker,publishedAt);
  if(q.marketDate===group.breadth.date&&q.market===group.market&&q.currency===group.currency)return q;
 }catch{ /* Only the verified closing history can replace an invalid quote. */ }
}
export function reviewTargets(groups,quotes,publishedAt,closes){
 const review=new Set();
 for(const g of groups)for(const r of g.rows){
  if(!r.profit)continue;
  const key=g.market+':'+r.ticker,q=matchedQuote(g,r.ticker,quotes,publishedAt);
  if(extreme(r.profit.eps,q?.price??closes.get(key)))review.add(key);
 }
 return review;
}

function projection(row,group,f,quote,close,entry,rates,now,extra){
 const {currency,market,breadth:{date}}=group;
 const reason=originalReason(f,currency,row.pe);
 const matched=!!quote,price=matched?quote.price:positive(close)?close:null;
 const q={reason,status:'screen',yield:null,quality:null,basis:null};
 if(entry?.secondaryAt)q.secondaryAt=entry.secondaryAt;
 if(entry?.statement?.origin&&entry.checked)q.checked=entry.checked;
 if(f?.financialCurrency===currency&&extreme(f.epsTtm,price))q.review=true;
 if(row.profit&&!q.review){
  q.basis='book';q.quality=row.profit.ratio;
  if(positive(price)){
   q.price=price;
   q.yield=percent(row.profit.eps/price);
   if(!matched)q.history=true;
  }
  return q;
 }
 // The per-share feed can still supply a yield when book value is unavailable.
 if(!q.review&&positive(price)&&f?.financialCurrency===currency&&finite(f.epsTtm)){
  q.eps=f.epsTtm;q.price=price;q.yield=percent(f.epsTtm/price);
  if(!matched)q.history=true;
 }
 const s=entry?.statement;
 if(!validStatement(s,market,row.ticker,date,now)){
  q.status=entry?.status||'pending';
  if(q.status==='empty')q.checked=entry.checked;
  return q;
 }
 if(!f||(units(f.financialCurrency)&&f.financialCurrency!==s.currency)){
  q.status='conflict';return q;
 }
 q.statement=s;q.status=entry.status;
 if(finite(f.epsTtm)&&Math.sign(f.epsTtm)!==Math.sign(s.income))q.signConflict=true;
 q.basis=s.equity>0?'equity':'assets';
 q.quality=percent(s.income/(s.equity>0?s.equity:s.assets));
 // Use the very same income for both factors, even when screener EPS
 // disagrees with this statement after a split or a change in share class.
 delete q.price;delete q.eps;delete q.history;q.yield=null;
 // Use issuer totals throughout this path. An ADR need not represent one share.
 if(!matched||!positive(f?.marketCap)||quote.marketCap!==f.marketCap||
    quote.capitalizationRetrievedAt!==f.capitalizationRetrievedAt||
    !(Math.abs(Date.parse(f.capitalizationRetrievedAt)-Date.parse(date))<=7*day)){
  q.gap='capitalization';return q;
 }
 q.cap=f.marketCap;
 if(s.currency!==currency){
  const primary=rates.get(date),usePrimary=positive(primary?.get(s.currency))&&positive(primary?.get(currency));
  const fx=usePrimary?primary:extra,from=fx?.get(s.currency),to=fx?.get(currency);
  if(!positive(from)||!positive(to)){q.gap='fx';return q;}
  q.fx={from,to};
  if(!usePrimary)q.fx.source='frankfurter';
 }
 q.yield=percent(s.income*(q.fx?q.fx.to/q.fx.from:1)/q.cap);
 return q;
}

export function addFinancialScores(group,records,quotes,publishedAt,closes,statements,rates,now=Date.now(),extra){
 const {rows,market,currency}=group;
 const facts=new Map(records.filter(f=>f.market===market&&f.provider==='yahoo'&&f.instrumentType==='EQUITY'&&
  f.currency===currency&&Date.parse(f.retrievedAt)<=Date.parse(publishedAt)+300000).map(f=>[f.ticker,f]));
 for(const row of rows){
  const key=market+':'+row.ticker;
  const quote=matchedQuote(group,row.ticker,quotes,publishedAt);
  row.finance=projection(row,group,facts.get(row.ticker),quote,closes.get(key),statements.get(key),rates,now,extra);
 }
 const yields=percentiles(rows,r=>r.finance.yield);
 const equity=percentiles(rows,r=>r.finance.basis!=='assets'?r.finance.quality:null);
 const assets=percentiles(rows,r=>r.finance.basis==='assets'?r.finance.quality:null);
 const totals={version:1,secondary:{sec:0,idx:0,annual:0,fx:0},checked:rows.length,reviewed:0,statements:0,retained:0,empty:0,pending:0,failed:0,conflict:0,
  yields:yields.filter(finite).length,equity:equity.filter(finite).length,assets:assets.filter(finite).length,
  reasons:{earnings:0,currency:0,loss:0,book:0,close:0,ready:0},full:[0,0,0]};
 rows.forEach((r,j)=>{
  const f=r.finance;
  totals.reasons[f.reason]++;
  if(f.review)totals.reviewed++;
  if(f.statement)totals.statements++;
  if(f.statement?.origin)totals.secondary[f.statement.origin]++;
  if(f.fx?.source==='frankfurter')totals.secondary.fx++;
  if(['retained','empty','pending','failed','conflict'].includes(f.status))totals[f.status]++;
  r.yieldRank=yields[j];
  r.profitRank=f.basis==='assets'?assets[j]:equity[j];
  r.windows.forEach((w,i)=>{
   if(!w)return;
   const factors=[w.momentum,w.stability,r.yieldRank,r.profitRank];
   w.expanded=factors.every(finite)?+(factors.reduce((a,b)=>a+b,0)/4).toFixed(2):null;
   if(finite(w.expanded))totals.full[i]++;
  });
 });
 group.financials=totals;
 return group;
}
