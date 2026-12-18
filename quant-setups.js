// Fixed research rules. All inputs at t are observable by the close of t.
// Allocation changes are executable no earlier than the next liquid close.
export const setups={
 trend63:{name:'Trend strength',rule:'Above rising SMA 200, SMA 50 above 200 and positive 63-day return. Exit below SMA 200.'},
 surge55:{name:'Volume breakout',rule:'Above the prior 55 closes on 1.5× average volume. Exit below the prior 20 closes.'},
 rebound:{name:'Pullback recovery',rule:'Above SMA 200 as RSI 14 crosses back over 40. Exit at RSI 60 or below SMA 200.'}
};
export const setupIds=Object.keys(setups);
export function setupSeries(bars){
 const prices=bars.map(b=>b.adjusted);
 if(prices.some(x=>!Number.isFinite(x)||x<=0))return null;
 const sum=(a,b)=>prices.slice(a,b).reduce((s,x)=>s+x,0);
 const state=Object.fromEntries(setupIds.map(k=>[k,false]));
 let gain=0,loss=0,oldRsi=null;
 return bars.map((b,i)=>{
  const p=prices[i],delta=i?p-prices[i-1]:0;
  gain=(i<=14?gain:gain*13/14)+Math.max(0,delta)/14;
  loss=(i<=14?loss:loss*13/14)+Math.max(0,-delta)/14;
  const rsi=gain+loss>0?100*gain/(gain+loss):50,prev=oldRsi;
  oldRsi=rsi;
  if(i<220)return null;
  const slow=sum(i-199,i+1)/200,fast=sum(i-49,i+1)/50,prior=sum(i-219,i-19)/200;
  const vols=bars.slice(i-20,i).map(r=>r.volume);
  const avg=vols.every(x=>Number.isFinite(x)&&x>=0)?vols.reduce((s,v)=>s+v,0)/20:0;
  const liquid=Number.isFinite(b.volume)&&b.volume>0&&avg>0;
  const relative=liquid?b.volume/avg:0,ret=p/prices[i-63]-1;
  const high=Math.max(...prices.slice(i-55,i)),low=Math.min(...prices.slice(i-20,i));
  const entry={trend63:p>slow&&slow>prior&&fast>slow&&ret>0,surge55:p>high&&relative>=1.5,rebound:p>slow&&prev<=40&&rsi>40&&rsi<60};
  const exit={trend63:p<slow,surge55:p<low,rebound:rsi>=60||p<slow};
  const score={trend63:ret*100,surge55:relative,rebound:rsi-prev};
  const result={};
  for(const id of setupIds){
   const fresh=liquid&&entry[id]&&!state[id];
   if(exit[id])state[id]=false;
   else if(fresh)state[id]=true;
   result[id]={active:state[id],fresh,score:score[id]};
  }
  return result;
 });
}
