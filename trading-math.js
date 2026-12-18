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
export const weekly=bars=>aggregate(bars,false);
export const monthly=bars=>aggregate(bars,true);
function aggregate(bars,month){
 const groups=[];
 for(const r of bars){
  const day=new Date(r.date+'T00:00:00Z'),key=month?r.date.slice(0,7):day.getTime()-(day.getUTCDay()+6)%7*86400000;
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
export function indicators(bars,fastPeriod=20,slowPeriod=50,period='day'){
 const annual={day:252,week:52,month:12}[period];
 if(!annual)throw Error('Unknown interval.');
 if(![fastPeriod,slowPeriod].every(n=>Number.isInteger(n)&&n>=2&&n<=500))throw Error('EMA periods must be 2–500.');
 const px=bars.map(x=>x.close),diff=px.map((x,i)=>i?x-px[i-1]:null);
 const gains=ema(diff.map(x=>x===null?null:Math.max(0,x)),14,1/14);
 const losses=ema(diff.map(x=>x===null?null:Math.max(0,-x)),14,1/14);
 const fast=ema(px,12),slow=ema(px,26),macd=slow.map((x,i)=>x===null?null:fast[i]-x),signal=ema(macd,9);
 const atr=ema(bars.map((r,i)=>r.high===null?null:Math.max(r.high,px[i-1]??r.high)-Math.min(r.low,px[i-1]??r.low)),14,1/14);
 const short=ema(px,fastPeriod),long=ema(px,slowPeriod),basis=ema(px,20);
 // Suppress range and volume studies on incomplete windows.
 const typical=bars.map(b=>b.high===null?null:(b.high+b.low+b.close)/3);
 const flow=bars.map((b,i)=>!i||typical[i]===null||typical[i-1]===null||b.volume===null?null:
  Math.sign(typical[i]-typical[i-1])*b.volume*typical[i]);
 const directional=bars.map((r,i)=>{
  const prev=bars[i-1];
  if(!prev||prev.high===null||r.high===null)return null;
  const up=r.high-prev.high,down=prev.low-r.low;
  return [up>down&&up>0?up:0,down>up&&down>0?down:0];
 });
 const dm=k=>ema(directional.map(pair=>pair?.[k]),14,1/14);
 const plus=dm(0),minus=dm(1);
 const adx=ema(plus.map((v,i)=>v===null?null:100*Math.abs(v-minus[i])/(v+minus[i]||1)),14,1/14);
 const stochastic=bars.map((b,i)=>{
  if(i<13)return null;
  const a=bars.slice(i-13,i+1);
  if(a.some(x=>x.high===null))return null;
  const lo=Math.min(...a.map(x=>x.low)),hi=Math.max(...a.map(x=>x.high));
  return hi===lo?50:100*(b.close-lo)/(hi-lo);
 });
 const logReturn=px.map((v,i)=>i?Math.log(v/px[i-1]):null);
 let obv=0;
 return px.map((_,i)=>{
  const window=px.slice(Math.max(0,i-19),i+1),mid=i>=19?mean(window):null,spread=2*sd(window);
  const sample=bars.slice(Math.max(0,i-19),i+1);
  const valid=mid!==null&&sample.every(x=>x.high!==null);
  const volume=mid!==null&&sample.every(x=>x.volume!==null)?sample.reduce((s,b)=>s+b.volume,0):0;
  const tp=typical.slice(Math.max(0,i-19),i+1),avg=valid?mean(tp):null;
  const dev=valid?mean(tp.map(x=>Math.abs(x-avg))):null;
  const money=flow.slice(Math.max(0,i-13),i+1);
  const inflow=money.reduce((s,x)=>s+Math.max(x,0),0),total=money.reduce((s,x)=>s+Math.abs(x),0);
  const k=stochastic.slice(Math.max(0,i-2),i+1);
  const band=atr[i]===null||basis[i]===null?null:2*atr[i];
  const size=bars[i].volume;
  obv=size===null||obv===null?null:obv+(i?Math.sign(diff[i])*size:0);
  const returns=i>=20?logReturn.slice(i-19,i+1):null;
  const rv=returns?100*sd(returns)*Math.sqrt(annual*20/19):null;
  const zscore=mid!==null&&spread>1e-12?2*(px[i]-mid)/spread:null;
  const peak63=i>=62?Math.max(...px.slice(i-62,i+1)):null;
  const dd63=peak63?100*(px[i]/peak63-1):null;
  const priorVolume=i>=20?bars.slice(i-20,i).map(b=>b.volume):[];
  const normal=priorVolume.length&&priorVolume.every(Number.isFinite)?mean(priorVolume):0;
  const rvol=normal&&Number.isFinite(size)?size/normal:null;
  return {rv,zscore,dd63,rvol,obv,adx:adx[i],stoch:stochastic[i],d:k.length===3&&k.every(Number.isFinite)?mean(k):null,
   mfi:money.length===14&&money.every(Number.isFinite)&&total?100*inflow/total:null,
   cci:!valid?null:dev?(typical[i]-avg)/(.015*dev):0,roc:i>=12?100*(px[i]/px[i-12]-1):null,
   sma50:i<49?null:mean(px.slice(i-49,i+1)),sma200:i<199?null:mean(px.slice(i-199,i+1)),
   vwma:volume?sample.reduce((s,b)=>s+b.close*b.volume,0)/volume:null,
   channelHigh:valid?Math.max(...sample.map(x=>x.high)):null,channelLow:valid?Math.min(...sample.map(x=>x.low)):null,
   basis:basis[i],kcHigh:band===null?null:basis[i]+band,kcLow:band===null?null:basis[i]-band,
   short:short[i],long:long[i],mid,upper:mid===null?null:mid+spread,lower:mid===null?null:mid-spread,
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
 // The new estimators learn returns *after* next-close execution.
 // Fit only matured 5/20-session labels, through the signal date only.
 let predict,predict5,predict20,trainedThrough,breakout=false;
 const vol=log.map((_,i)=>i<63?null:Math.max(.01,sd(d.slice(i-19,i+1)),sd(d.slice(i-62,i+1))));
 const robust=features.map((row,i)=>row?.map((v,k)=>k===3?v:Math.max(-4,Math.min(4,v/(vol[i]*Math.sqrt([5,21,63,1,50][k]))))));
 function train(i,h){
  // 232 labels keep an identical sample count at both horizons.
  const first=i-h-232;
  const y=Array.from({length:232},(_,k)=>{
   const j=first+k,unit=vol[j]*Math.sqrt(h);
   return Math.max(-3,Math.min(3,(log[j+1+h]-log[j+1])/unit));
  });
  return fit(robust.slice(first,first+232),y);
 }
 return p.map((price,i)=>{
  if(i<320)return null;
  // At close i the last known 5-session outcome is for i-5.
  if((i-320)%20===0){
   const start=i-256;
   predict=fit(features.slice(start,i-4),Array.from({length:252},(_,k)=>log[start+k+5]-log[start+k]));
   predict5=train(i,5);predict20=train(i,20);
   trainedThrough=bars[i].date;
  }
  if(price>Math.max(...p.slice(i-55,i)))breakout=true;
  if(price<Math.min(...p.slice(i-20,i)))breakout=false;
  const votes=[63,126,252].filter(n=>price>p[i-n]).length;
  const riskWeight=Math.min(1,.15/(vol[i]*Math.sqrt(252)));
  return {ridge:predict(features[i]),trend:fast[i]>trend[i],trainedThrough,breakout,
   momentum:votes/3,riskWeight,
   five:predict5(robust[i])*vol[i]*Math.sqrt(5),
   twenty:predict20(robust[i])*vol[i]*Math.sqrt(20)};

 });
}
export const strategies={
 core:'Core momentum',managed:'Risk-managed momentum',consensus:'Dual-horizon ridge',breakout:'Channel breakout',
 blend:'Ridge + trend',ridge:'Rolling ridge',trend:'EMA trend'
};
export function target(s,model,cost){
 switch(model){
  case 'core':return s.momentum>=2/3?1:.5;
  case 'managed':return s.momentum*s.riskWeight;
  case 'consensus':return s.five>2*cost&&s.twenty>2*cost?s.riskWeight:0;
  case 'breakout':return s.breakout?s.riskWeight:0;
  case 'trend':return Number(s.trend);
  case 'ridge':return Number(s.ridge>2*cost);
  case 'blend':return Number(s.ridge>2*cost&&s.trend);
 }
}
export function backtest(bars,signals,model,fee,slip){
 if(!Object.hasOwn(strategies,model))throw Error('Unknown strategy.');
 if(![fee,slip].every(x=>Number.isFinite(x)&&x>=0&&x<=200))throw Error('Each cost must be between 0 and 200 basis points.');
 const cost=(fee+slip)/10000;
 const start=Math.max(321,bars.length-253);
 let equity=1,position=0,trades=0,exposure=0,stress=1,turnover=0;
 const path=[],events=[];
 let blocked=0,holdEntry=null,holdExposure=0,holdStress=1;
 const final=bars.length-1;
 // Buy on the first eligible close before the last session. Never
 // backdate liquidation if the final close has no observable volume.
 const benchmark=(price,c,sell)=>holdEntry===null?1:price/bars[holdEntry].adjusted/(1+c)*(sell?1-c:1);
 for(let i=start;i<bars.length;i++){
  const price=bars[i].adjusted,move=i===start?0:price/bars[i-1].adjusted-1;
  // Hold shares through today's close. Rebalance only on a material
  // change to avoid trading small day-to-day volatility fluctuations.
  const gross=1+position*move,drift=position*(1+move)/gross;
  const desired=i===bars.length-1?0:target(signals[i-1],model,cost);
  if(!Number.isFinite(desired)||desired<0||desired>1)throw Error('Invalid allocation.');
  const tradable=positive(bars[i].volume);
  // Treat a mathematically exact 10 pp gap as a rebalance even if the
  // share/cash representation rounded it down by a few ulps.
  const planned=desired>0&&position>0&&Math.abs(desired-drift)<.10-1e-12?drift:desired;
  // Blocked orders expire. Re-evaluate yesterday's signal at each close.
  if(!tradable&&Math.abs(planned-drift)>1e-12)blocked++;
  const next=tradable?planned:drift;
  const turn=Math.abs(next-drift);
  if(holdEntry!==null)holdExposure++;
  if(holdEntry===null&&tradable&&i<final)holdEntry=i;
  const sell=tradable&&i===final;
  holdStress=benchmark(price,2*cost,sell);
  // Solve costs on actual traded notional. After costs the risky share
  // of remaining equity equals the chosen weight, including a full exit.
  const factor=c=>1-c*turn/(1+Math.sign(next-drift)*c*next);
  const r=gross*factor(cost)-1;
  equity*=1+r;stress*=gross*factor(2*cost);

  if(turn>1e-12){
   turnover+=turn/(1+Math.sign(next-drift)*cost*next);
   const side=!next?(i===bars.length-1?'End of test':'Exit'):!position?'Entry':next>drift?'Add':'Trim';
   events.push({index:i,date:bars[i].date,side,weight:next});
   if(side==='Entry')trades++;
  }
  exposure+=position;position=next;
  path.push({date:bars[i].date,equity,hold:benchmark(price,cost,sell),tradable});

 }
 const stats=riskStats(path);
 return {start,path,events,trades,turnover,blocked,openWeight:position,holdEntry,holdStress:holdStress-1,
  holdOpen:holdEntry!==null&&!path.at(-1).tradable,holdExposure:holdExposure/(final-start),exposure:exposure/(bars.length-start-1),drawdown:stats.drawdown,net:equity-1,hold:path.at(-1).hold-1,stress:stress-1,
  stats,sharpe:stats.sharpe,latest:target(signals.at(-1),model,cost)};
}

// Path starts at the execution close, after entry fees. Fold entry costs
// into the first return and retain initial capital as the first peak.
export function riskStats(path,key='equity'){
 if(path.length<3||path.some(p=>!positive(p[key])))throw Error('Invalid equity path.');
 let peak=1;
 const underwater=path.map(row=>{
  peak=Math.max(peak,row[key]);
  return row[key]/peak-1;
 });
 const daily=path.slice(1).map((row,i)=>row[key]/(i?path[i][key]:1)-1);
 const n=daily.length,avg=mean(daily),vol=sd(daily,avg);
 const downside=Math.sqrt(mean(daily.map(x=>Math.min(x,0)**2)));
 // Historical expected shortfall uses the exact worst 5% probability mass.
 const sorted=daily.slice().sort((a,b)=>a-b),mass=n/20,whole=Math.floor(mass);
 const tail=(sorted.slice(0,whole).reduce((a,x)=>a+x,0)+sorted[whole]*(mass-whole))/mass;
 return {net:path.at(-1)[key]-1,underwater,drawdown:Math.min(...underwater),
  volatility:vol*Math.sqrt(252),sharpe:vol>1e-12?avg*Math.sqrt(252)/vol:null,
  sortino:downside>1e-12?avg*Math.sqrt(252)/downside:null,tail,worst:sorted[0]};
}

// Remove the directional gate while retaining the same allocation policy.
// This is a separate investable simulation, never scaled on future volatility.
export function riskControl(bars,signals,fee,slip){
 return backtest(bars,signals.map(s=>s&&{...s,momentum:1}),'managed',fee,slip);
}
