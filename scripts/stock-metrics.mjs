// Descriptive cross-sectional statistics. Each exchange and lookback is ranked
// independently. Missing observations neither earn points nor enter denominators.
const finite=Number.isFinite;
const round=(x,places=6)=>finite(x)?+x.toFixed(places):null;
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
const averageScore=(...a)=>a.every(finite)?round(mean(a),2):null;
export const horizons=[5,20,60];

export function percentiles(items,read,descending=false){
 const result=new Array(items.length).fill(null),sorted=[];
 items.forEach((item,i)=>{
  const v=read(item);
  if(finite(v))sorted.push({v,i});
 });
 const n=sorted.length;
 if(n<2)return result;
 sorted.sort((a,b)=>a.v-b.v);
 for(let j=0;j<n;){
  let k=j+1;
  while(k<n&&sorted[k].v===sorted[j].v)k++;
  const p=50*(j+k-1)/(n-1),points=round(descending?100-p:p,2);
  while(j<k)result[sorted[j++].i]=points;
 }
 return result;
}

export function priceWindow(path,h){
 if(!horizons.includes(h)||!Array.isArray(path)||path.length<=h)return null;
 const p=path.slice(-h-1);
 if(!p.every(v=>finite(v)&&v>0))return null;
 const prior=p.slice(0,h),high=Math.max(...prior),low=Math.min(...prior),last=p[h];
 const split=Math.floor(h/2);
 const turn=p[split]>p[0]&&last<p[split]?-1:p[split]<p[0]&&last>p[split]?1:0;
 const moves=prior.map((v,j)=>100*(p[j+1]/v-1)),avg=mean(moves);
 const vol=Math.sqrt(moves.reduce((s,x)=>s+(x-avg)**2,0)/(h-1));
 const downside=Math.sqrt(mean(moves.map(x=>Math.min(x,0)**2)));
 let peak=p[0],maxDD=0;
 for(const close of p){
  peak=Math.max(peak,close);
  maxDD=Math.max(maxDD,100*(1-close/peak));
 }
 const dd=100*(1-last/peak),toHigh=100*(last/high-1),toLow=100*(last/low-1);
 if(![vol,downside,maxDD,dd,toHigh,toLow].every(finite))throw Error('Nonfinite market statistics.');
 return {signal:last>high?1:last<low?-1:0,turn,toHigh:round(toHigh),toLow:round(toLow),
  vol:round(vol),downside:round(downside),maxDD:round(maxDD),dd:round(dd),worst:round(Math.min(...moves)),
  flat:moves.every(x=>x===0)};
}

function profitability(f,market,currency,stamp){
 if(f?.provider!=='yahoo'||f.market!==market||f.instrumentType!=='EQUITY'||f.currency!==currency||
    f.financialCurrency!==currency||!finite(f.epsTtm)||!finite(f.bookValue)||f.bookValue<=0||
    !(Date.parse(f.retrievedAt)<=Date.parse(stamp)+300000))return null;
 const ratio=round(100*f.epsTtm/f.bookValue);
 return ratio===null?null:{ratio,eps:f.epsTtm,book:f.bookValue,at:f.retrievedAt};
}

export function addMetrics(group,records,publishedAt){
 const {market,currency,rows}=group;
 const facts=new Map(records.filter(r=>r.market===market).map(r=>[r.ticker,r]));
 for(const row of rows){
  row.profit=profitability(facts.get(row.ticker),market,currency,publishedAt);
  row.windows=horizons.map((h,i)=>{
   if(!row.returns[i])return null;
   const w=priceWindow(row.path,h);
   if(!w)throw Error('Inconsistent comparison window.');
   return w;
  });
 }
 const value=percentiles(rows,r=>r.pe,true),quality=percentiles(rows,r=>r.profit?.ratio);
 rows.forEach((r,j)=>{r.value=value[j];r.quality=quality[j];});
 const scans=horizons.map((h,i)=>{
  const windows=rows.map(r=>r.windows[i]);
  const momentum=percentiles(rows,r=>r.returns[i]?.[1]);
  const riskFactors=['vol','downside','maxDD'].map(key=>percentiles(windows,w=>w&&!w.flat?w[key]:null));
  const frequency={high:0,low:0,up:0,down:0,risk:0,full:0,flat:0};
  windows.forEach((w,j)=>{
   if(!w)return;
   const r=rows[j];
   w.momentum=momentum[j];
   w.ranks=riskFactors.map(a=>a[j]);
   w.risk=averageScore(...w.ranks);
   w.stability=finite(w.risk)?round(100-w.risk,2):null;
   w.price=averageScore(w.momentum,w.stability);
   w.score=averageScore(w.momentum,w.stability,r.value,r.quality);
   if(w.signal===1)frequency.high++;
   if(w.signal===-1)frequency.low++;
   if(w.turn===1)frequency.up++;
   if(w.turn===-1)frequency.down++;
   if(w.flat)frequency.flat++;
   if(w.risk!==null)frequency.risk++;
   if(w.score!==null)frequency.full++;
  });
  return {h,...frequency};
 });
 group.metrics={version:1,quality:quality.filter(finite).length,value:value.filter(finite).length,scans};
 return group;
}

// An independent short-window market view. No income, equity or capital inputs
// and no replacement of the financial model's missing values.
export function addActivity(group,records,publishedAt){
 const {rows,history,currency,market}=group;
 const facts=new Map(records.filter(f=>f.market===market&&f.instrumentType==='EQUITY'&&f.provider==='yahoo'&&
  f.currency===currency&&Date.parse(f.retrievedAt)<=Date.parse(publishedAt)+300000).map(f=>[f.ticker,f]));
 const benchmark=history.length>=4?100*(history.at(-1).close/history.at(-4).close-1):null;
 for(const r of rows){
  const f=facts.get(r.ticker),v=f?.averageDailyVolume3Month,p=r.path.slice(-4);
  r.activity=null;
  if(!finite(benchmark)||p.length!==4||!p.every(x=>finite(x)&&x>0)||!finite(v)||v<0)continue;
  const moves=p.slice(1).map((x,i)=>100*(x/p[i]-1));
  const change=100*(p[3]/p[0]-1);
  r.activity={relative:round(change-benchmark),up:moves.filter(x=>x>0).length,
   motion:round(mean(moves.map(Math.abs))),volume:v,at:f.retrievedAt};
 }
 const factors=['relative','up','motion','volume'].map(k=>percentiles(rows,r=>r.activity?.[k]));
 let complete=0;
 rows.forEach((r,i)=>{
  if(!r.activity)return;
  r.activity.ranks=factors.map(a=>a[i]);
  r.activity.points=averageScore(...r.activity.ranks);
  if(finite(r.activity.points))complete++;
 });
 group.activity={version:1,complete,benchmark:round(benchmark)};
}
