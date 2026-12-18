import {riskStats} from './trading-math.js';

// Long-only hypothetical levels. Solve net profit / net loss including two fills.
export function paperPlan(row,bar,capital,risk){
 if(!row?.votes||row.date!==bar?.date||Math.abs(row.price-bar.close)>.000051)return {message:'Awaiting matching daily signal'};
 if(!(bar.volume>0&&row.volume>0))return {message:'Blocked · no reported volume'};
 if(row.label!=='Buy')return {message:({Hold:'Hold · no new entry',Mixed:'Mixed · wait for agreement',Sell:'Sell · review existing exposure'})[row.label]||'No entry'};
 const entry=bar.close,distance=2*row.atr,stop=entry-distance,cost=.001;
 if(!(entry>0&&stop>0&&distance>0&&Number.isFinite(distance)))return {message:'No valid ATR stop'};
 if(![capital,risk].every(Number.isFinite)||capital<=0||risk<=0||risk>100)return {message:'Enter capital and a risk from 0 to 100%'};
 const loss=distance+cost*(entry+stop),target=(entry*(1+cost)+2*loss)/(1-cost);
 const unit=row.market==='IDX'?100:1;
 const shares=unit*Math.floor(Math.min(capital/(entry*(1+cost)),capital*risk/100/loss)/unit);
 if(!Number.isSafeInteger(shares)||shares<=0)return {message:'Budget below one trading unit'};
 return {entry,stop,target,shares,loss:loss*shares};
}

const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
function correlation(a,b){
 const x=mean(a),y=mean(b);
 let xx=0,yy=0,xy=0;
 for(let i=0;i<a.length;i++){
  const u=a[i]-x,v=b[i]-y;
  xx+=u*u;yy+=v*v;xy+=u*v;
 }
 return xx>1e-18&&yy>1e-18?xy/Math.sqrt(xx*yy):null;
}

// Current position weights, excluding cash. Never report a partial basket as complete.
export function basketRisk(assets,count){
 if(!assets.length||assets.length!==count||new Set(assets.map(a=>a.date)).size!==1||
    assets.some(a=>!(Number.isFinite(a.value)&&a.value>0)))return null;
 const total=assets.reduce((s,a)=>s+a.value,0);
 const weights=assets.map(a=>a.value/total);
 const top=weights.indexOf(Math.max(...weights));
 const out={date:assets[0].date,top:assets[top].symbol,share:weights[top],total,
  equalGap:assets[top].value-total/assets.length,
  effective:1/weights.reduce((s,w)=>s+w*w,0)};
 const series=assets.map(a=>a.bars.filter(b=>b.complete&&b.date<=a.date).slice(-64));
 const dates=series[0].map(b=>b.date);
 if(dates.length<64||dates.at(-1)!==out.date||series.some(bars=>bars.length!==64||
    bars.some((b,i)=>dates[i]!==b.date||!Number.isFinite(b.adjustedClose)||b.adjustedClose<=0)))return out;
 const returns=series.map(bars=>bars.slice(1).map((b,i)=>b.adjustedClose/bars[i].adjustedClose-1));
 let equity=1;
 const path=dates.map((date,i)=>{
  if(i)equity*=1+returns.reduce((s,r,j)=>s+weights[j]*r[i-1],0);
  return {date,equity};
 });
 const {volatility,drawdown}=riskStats(path);
 let pair=null;
 for(let i=0;i<count;i++)for(let j=0;j<i;j++){
  const r=correlation(returns[i],returns[j]);
  if(r!==null&&(!pair||r>pair.r))pair={r,a:assets[j].symbol,b:assets[i].symbol};
 }
 return {...out,volatility,drawdown,pair};
}

export function rankModels(models,key){
 return Object.entries(models).sort(([a,x],[b,y])=>
  (Number.isFinite(y[key])?y[key]:-Infinity)-(Number.isFinite(x[key])?x[key]:-Infinity)||a.localeCompare(b));
}
// Session-local samples only. Leave gaps empty and discard out-of-order quotes.
export function quoteBars(samples,minutes){
 const step=minutes*60000;
 if(![1,5,15,60,240].includes(minutes))return [];
 const bars=[];
 let previous=0;
 for(const {time,price} of samples){
  if(!Number.isSafeInteger(time)||time<previous||!Number.isFinite(price)||price<=0)continue;
  previous=time;
  const start=Math.floor(time/step)*step,last=bars.at(-1);
  if(!last||last.start!==start)bars.push({start,open:price,high:price,low:price,close:price});
  else{
   last.high=Math.max(last.high,price);last.low=Math.min(last.low,price);last.close=price;
  }
 }
 return bars;
}
