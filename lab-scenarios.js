// Decimal rates inside this module. Scenario prices never enter the source cache.
import {europeanOption,impliedVolatility,fixedCouponBond,bondYield,portfolioResearch} from './research-math.js';
const requireValue=(ok,message)=>{if(!ok)throw Error(message)};
function check(x,keys){
 for(const k of keys.split(' '))requireValue(Number.isFinite(x[k]),'Supply a finite value for '+k+'.');
}
const steps=(n,fn)=>Array.from({length:n},(_,i)=>fn(i));
export const strategies={
 call:'Long call',put:'Long put',shortCall:'Short call',shortPut:'Short put',
 bull:'Bull call spread',bear:'Bear put spread',straddle:'Straddle',strangle:'Strangle',
 covered:'Covered call',protected:'Protective put'
};
export function optionStudy(x){
 const {spot, strike:k,upper:u,strategy}=x;
 requireValue(Object.hasOwn(strategies,strategy),'Choose an option strategy.');
 if(['bull','bear','strangle'].includes(strategy))requireValue(Number.isFinite(u)&&u>k,'Upper strike must exceed lower strike.');
 const legs={
  call:[['call',k,1]],put:[['put',k,1]],shortCall:[['call',k,-1]],shortPut:[['put',k,-1]],
  bull:[['call',k,1],['call',u,-1]],bear:[['put',u,1],['put',k,-1]],
  straddle:[['put',k,1],['call',k,1]],strangle:[['put',k,1],['call',u,1]],
  covered:[['call',k,-1]],protected:[['put',k,1]]
 }[strategy];
 const shares=Number(['covered','protected'].includes(strategy));
 const value=s=>legs.reduce((sum,[type,strike,w])=>sum+w*europeanOption({...x,type,strike,spot:s}).price,shares*s);
 const cost=value(spot);
 const expiry=s=>legs.reduce((v,[type,strike,w])=>v+w*Math.max(0,type==='call'?s-strike:strike-s),shares*s)-cost;
 const strikes=[...new Set([0,...legs.map(l=>l[1])])].sort((a,b)=>a-b);
 const bounds=strikes.map(expiry),slope=legs.reduce((v,[t,,w])=>v+(t==='call'?w:0),shares);
 const roots=[];
 for(let i=0;i<strikes.length;i++){
  const a=strikes[i],b=strikes[i+1],v=bounds[i];
  const m=b===undefined?slope:(bounds[i+1]-v)/(b-a);
  if(v===0)roots.push(a);
  else if(m&&a-v/m>a&&(b===undefined||a-v/m<b))roots.push(a-v/m);
 }
 const max=Math.max(spot,...strikes,...roots)*1.6;
 const grid=[...new Set([...steps(121,i=>max*i/120),spot,...strikes,...roots])].sort((a,b)=>a-b);
 return {cost,roots,minimum:slope<0?null:Math.min(...bounds),maximum:slope>0?null:Math.max(...bounds),
  rows:grid.map(s=>[s,expiry(s),(s?value(s):legs.reduce((v,[t,k,w])=>v+(t==='put'?k*w*Math.exp(-x.rate*x.years):0),0))-cost])};
}
export function priceStudy(x,solve){
 const volatility=solve?impliedVolatility(x).volatility:x.volatility;
 const model=s=>europeanOption({...x,volatility,spot:s});
 const result=model(x.spot);
 return {...result,volatility,rows:steps(101,i=>{
  const s=x.spot*(.5+i/100),o=model(s);
  return [s,o.price,o.delta,o.gamma,o.vegaPerVolPoint,o.thetaPerCalendarDay,o.rhoPerRatePoint];
 })};
}
export function bondStudy(x,solve){
 const r=solve?bondYield(x):{...fixedCouponBond(x),yield:x.yield};
 const y=r.yield;
 const width=Math.min(.05,(x.frequency+y)*.8);
 return {...r,effective:Math.expm1(x.frequency*Math.log1p(y/x.frequency)),
  currentYield:x.face*x.coupon/r.price,rows:steps(81,i=>{
   const dy=(i-40)*width/40;
   return [(y+dy)*100,fixedCouponBond({...x,yield:y+dy}).price,r.price*(1-r.modifiedDuration*dy)];
  })};
}
export function forecastCash(x){
 check(x,'fcff early late terminal discount debt shares');
 requireValue(x.shares>0&&x.fcff>0&&Math.min(x.early,x.late,x.terminal)>-1&&x.discount>x.terminal,
  'Use positive FCFF and shares, growth above −100%, and WACC above terminal growth.');
 let cash=x.fcff,total=0;
 const rows=steps(10,i=>{
  cash*=1+(i<5?x.early:x.late);
  const pv=cash/(1+x.discount)**(i+1);
  total+=pv;
  return [i+1,cash,pv];
 });
 const terminalPV=cash*(1+x.terminal)/(x.discount-x.terminal)/(1+x.discount)**10;
 const enterprise=total+terminalPV,equity=enterprise-x.debt;
 requireValue(Number.isFinite(enterprise)&&Number.isFinite(equity/x.shares),'Cash flow outside calculation range.');
 return {rows,terminalPV,enterprise,equity,perShare:equity/x.shares,terminalShare:terminalPV/enterprise};
}
export function growthStudy(x){
 check(x,'initial monthly annual inflation years');
 requireValue(x.initial>=0&&x.monthly>=0&&Math.min(x.annual,x.inflation)>-1&&Number.isInteger(x.years)&&x.years>0&&x.years<=100,
  'Use nonnegative contributions, 1–100 whole years and rates above −100%.');
 const factor=(1+x.annual)**(1/12);
 let v=x.initial;
 const rows=[[0,v,v,v]];
 for(let i=1;i<=x.years*12;i++){
  v=v*factor+x.monthly;
  if(i%12===0)rows.push([i/12,v,x.initial+x.monthly*i,v/(1+x.inflation)**(i/12)]);
 }
 const [,nominal,paid,real]=rows.at(-1);
 requireValue(rows.flat().every(Number.isFinite),'Values outside calculation range.');
 return {rows,nominal,paid,real,realRate:(x.annual-x.inflation)/(1+x.inflation)};
}
export function positionStudy(x){
 check(x,'capital budget entry stop volatility days confidence');
 requireValue(x.capital>0&&x.budget>0&&x.budget<=1&&x.stop>=0&&x.entry>x.stop&&x.volatility>=0&&
 Number.isInteger(x.days)&&x.days>0&&x.days<=252&&[95,99].includes(x.confidence),'Set a long stop below entry, a risk budget of 0–100% and a horizon of 1–252 sessions.');
 const units=Math.floor(Math.min(x.capital*x.budget/(x.entry-x.stop),x.capital/x.entry));
 const exposure=units*x.entry,loss=units*(x.entry-x.stop),z=x.confidence===95?1.6448536269514722:2.3263478740408408;
 const es=Math.exp(-z*z/2)/Math.sqrt(2*Math.PI)/(1-x.confidence/100);
 const rows=steps(x.days,i=>{
  const scale=exposure*x.volatility*Math.sqrt((i+1)/252);
  return [i+1,z*scale,es*scale,loss];
 });
 requireValue(Number.isSafeInteger(units)&&rows.at(-1).every(Number.isFinite),'Position outside calculation range.');
 return {units,exposure,loss,quantile:rows.at(-1)[1],shortfall:rows.at(-1)[2],rows};
}
export function frontierStudy(x){
 check(x,'meanA meanB volA volB correlation allocation');
 requireValue(x.volA>=0&&x.volB>=0&&Math.abs(x.correlation)<=1&&x.allocation>=0&&x.allocation<=1,'Use nonnegative volatility, correlation from −1 to 1 and long-only weights.');
 const a=x.volA**2,b=x.volB**2,c=x.correlation*x.volA*x.volB;
 const point=w=>[w*100,Math.sqrt(Math.max(0,w*w*a+(1-w)**2*b+2*w*(1-w)*c))*100,(w*x.meanA+(1-w)*x.meanB)*100];
 const min=a+b-2*c>0?point(Math.max(0,Math.min(1,(b-c)/(a+b-2*c)))):null;
 return {rows:steps(101,i=>point(i/100)),min,chosen:point(x.allocation)};
}
export function portfolioStudy(series,weights){
 const stats=portfolioResearch({series,weights,annualization:252,riskFreeAnnual:null,basis:series[0]?.basis});
 const aligned=series.map(s=>s.rows.filter(r=>r.date>=stats.firstDate&&r.date<=stats.lastDate));
 let balance=1,peak=1;
 const rows=aligned[0].map(({date},i)=>{
  if(i)balance*=aligned.reduce((v,r,j)=>v+weights[j]*r[i].price/r[i-1].price,0);
  peak=Math.max(peak,balance);
  return [date,(balance-1)*100,(balance/peak-1)*100];
 });
 const assets=aligned.map((r,j)=>({
  symbol:series[j].symbol,weight:weights[j],vol:Math.sqrt(stats.covariance[j][j]*252),
  mean:252*r.slice(1).reduce((v,p,i)=>v+p.price/r[i].price-1,0)/(r.length-1),
  contribution:stats.riskContributions?.[j]??null
 }));
 const windows=[1,5,21,63].filter(n=>n<rows.length).map(n=>{
  let worst=null;
  for(let i=n;i<rows.length;i++){
   const change=(100+rows[i][1])/(100+rows[i-n][1])-1;
   if(!worst||change<worst.change)worst={sessions:n,start:rows[i-n][0],end:rows[i][0],change};
  }
  return worst;
 });
 return {...stats,rows,assets,windows};
}
