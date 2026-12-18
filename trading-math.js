// Completed daily sessions only. The plot uses raw bars, the strategy uses
// a separate adjusted series. Never substitute a missing adjustment.
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
const sd=(a,m=mean(a))=>Math.sqrt(mean(a.map(x=>(x-m)**2)));
const positive=x=>Number.isFinite(x)&&x>0;
export function sessions(data,entry){
 const {metadata:m,rows}=data;
 if(m.ticker!==entry.ticker||m.market!==entry.market||m.currency!==entry.currency)throw Error('History identity mismatch.');
 if(!Array.isArray(rows)||!['US','IDX'].includes(m.market)||m.currency!==(m.market==='US'?'USD':'IDR'))throw Error('Unexpected history format or currency.');
 const bars=rows.filter(r=>r.complete===true&&r.date<=entry.modelCutoff);
 if(!bars.length||bars.at(-1).date!==entry.modelCutoff)throw Error('No completed bar at the published cutoff.');
 return bars.map((r,i)=>{
  if(!/^\d{4}-\d\d-\d\d$/.test(r.date)||!Number.isFinite(Date.parse(r.date))||new Date(r.date).toISOString().slice(0,10)!==r.date||i&&r.date<=bars[i-1].date||!positive(r.rawClose))throw Error('Invalid closing price or session order.');
  const valid=[r.open,r.high,r.low].every(positive)&&r.low<=Math.min(r.open,r.rawClose)&&r.high>=Math.max(r.open,r.rawClose);
  return {date:r.date,close:r.rawClose,adjusted:r.adjustedClose,open:valid?r.open:null,high:valid?r.high:null,low:valid?r.low:null,volume:Number.isFinite(r.volume)&&r.volume>=0?r.volume:null};
 });
}
export function weekly(bars){
 const groups=[];
 for(const r of bars){
  const day=new Date(r.date+'T00:00:00Z'),key=day.getTime()-(day.getUTCDay()+6)%7*86400000;
  if(groups.at(-1)?.key!==key)groups.push({key,...r});
  else{
   const g=groups.at(-1);
   if(g.open===null||r.open===null)g.open=g.low=g.high=null;
   else{g.low=Math.min(g.low,r.low);g.high=Math.max(g.high,r.high)}
   g.close=r.close;g.date=r.date;g.adjusted=r.adjusted;
   g.volume=g.volume===null||r.volume===null?null:g.volume+r.volume;
  }
 }
 return groups;
}
function ema(values,n,alpha=2/(n+1)){
 let value=null,seed=[];
 return values.map(x=>{
  if(!Number.isFinite(x)){value=null;seed=[];return null}
  if(value!==null)return value+=alpha*(x-value);
  seed.push(x);
  if(seed.length===n)value=mean(seed);
  return value;
 });
}
export function indicators(bars){
 const px=bars.map(x=>x.close),diff=px.map((x,i)=>i?x-px[i-1]:null);
 const gains=ema(diff.map(x=>x===null?null:Math.max(0,x)),14,1/14);
 const losses=ema(diff.map(x=>x===null?null:Math.max(0,-x)),14,1/14);
 const fast=ema(px,12),slow=ema(px,26),macd=slow.map((x,i)=>x===null?null:fast[i]-x),signal=ema(macd,9);
 const atr=ema(bars.map((r,i)=>r.high===null?null:Math.max(r.high,px[i-1]??r.high)-Math.min(r.low,px[i-1]??r.low)),14,1/14);
 const short=ema(px,20),long=ema(px,50);
 return px.map((_,i)=>{
  const window=px.slice(Math.max(0,i-19),i+1),mid=i>=19?mean(window):null,spread=2*sd(window);
  return {short:short[i],long:long[i],mid,upper:mid===null?null:mid+spread,lower:mid===null?null:mid-spread,
   rsi:gains[i]===null?null:gains[i]+losses[i]===0?50:100*gains[i]/(gains[i]+losses[i]),
   atr:atr[i],macd:macd[i],signal:signal[i],hist:signal[i]===null?null:macd[i]-signal[i]};
 });
}

// Standardise inside each rolling training window. Solve the positive definite
// normal equations with a fixed penalty on slopes and an unpenalised intercept.
function fit(x,y){
 const m=x[0].map((_,j)=>mean(x.map(row=>row[j]))),base=mean(y);
 const scale=m.map((v,j)=>sd(x.map(row=>row[j]),v)||1);
 const z=row=>row.map((v,j)=>(v-m[j])/scale[j]);
 const rows=x.map(z),n=m.length;
 const a=m.map((_,j)=>Array.from({length:n+1},(_,k)=>rows.reduce((s,row,i)=>s+row[j]*(k===n?y[i]-base:row[k]),j===k?25:0)));
 for(let j=0;j<n;j++){
  const pivot=a[j][j];
  for(let k=j;k<=n;k++)a[j][k]/=pivot;
  for(let i=0;i<n;i++)if(i!==j){
   const f=a[i][j];
   for(let k=j;k<=n;k++)a[i][k]-=f*a[j][k];
  }
 }
 return row=>z(row).reduce((s,v,i)=>s+v*a[i][n],base);
}
export function forecasts(bars){
 const p=bars.map(r=>r.adjusted);
 if(!p.every(positive))throw Error('Incomplete adjusted history. Backtest unavailable.');
 if(p.length<382)throw Error('At least 382 completed daily sessions required.');
 const log=p.map(Math.log),d=log.map((v,i)=>v-log[i-1]),trend=ema(p,50),fast=ema(p,20);
 const features=log.map((v,i)=>i<63?null:[v-log[i-5],v-log[i-21],v-log[i-63],sd(d.slice(i-19,i+1)),p[i]/trend[i]-1]);
 let predict,trainedThrough;
 return p.map((price,i)=>{
  if(i<320)return null;
  // At close i the last known 5-session outcome is for i-5.
  if((i-320)%20===0){
   const start=i-256;
   predict=fit(features.slice(start,i-4),Array.from({length:252},(_,k)=>log[start+k+5]-log[start+k]));
   trainedThrough=bars[i].date;
  }
  return {ridge:predict(features[i]),trend:fast[i]>trend[i],trainedThrough};
 });
}
export function backtest(bars,signals,model,fee,slip){
 if(!['ridge','trend','blend'].includes(model)||![fee,slip].every(x=>Number.isFinite(x)&&x>=0&&x<=200))throw Error('Each cost must be between 0 and 200 basis points.');
 const cost=(fee+slip)/10000;
 const target=s=>Number(model==='trend'?s.trend:s.ridge>2*cost&&(model==='ridge'||s.trend));
 const start=Math.max(321,bars.length-253);
 let equity=1,peak=1,drawdown=0,position=0,trades=0,exposure=0,stress=1;
 const returns=[],path=[],events=[];
 for(let i=start;i<bars.length;i++){
  const price=bars[i].adjusted,move=i===start?0:price/bars[i-1].adjusted-1;
  // A signal at yesterday's close can trade only at today's close.
  // Liquidate at the end of the sample and include the exit cost.
  const next=i===bars.length-1?0:target(signals[i-1]);
  const turn=Math.abs(next-position);
  const r=(1+position*move)*(1-turn*cost)-1;
  equity*=1+r;stress*=(1+position*move)*(1-2*turn*cost);
  peak=Math.max(peak,equity);drawdown=Math.min(drawdown,equity/peak-1);
  if(turn){events.push({index:i,date:bars[i].date,side:next?'Entry':i===bars.length-1?'End of test':'Exit'});if(next)trades++}
  exposure+=position;position=next;
  path.push({date:bars[i].date,equity,hold:price/bars[start].adjusted*(1-cost)*(i===bars.length-1?1-cost:1)});
  if(i>start)returns.push(i===start+1?equity-1:r);
 }
 const vol=sd(returns);
 return {start,path,events,trades,exposure:exposure/(bars.length-start-1),drawdown,net:equity-1,hold:path.at(-1).hold-1,stress:stress-1,
  sharpe:vol>1e-12?Math.sqrt(252)*mean(returns)/vol:null,latest:target(signals.at(-1))};
}
