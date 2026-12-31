// Calendar dates are day-granular. We never infer release hours from contract expiry.
export const fomcSource='https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm';
export const blsSource='https://www.bls.gov/schedule/';
export const meetings=[
 ['2027-01-27','FOMC meeting'],['2027-03-17','FOMC meeting and projections'],
 ['2027-04-28','FOMC meeting'],['2027-06-09','FOMC meeting and projections'],
 ['2027-07-28','FOMC meeting'],['2027-09-15','FOMC meeting and projections'],
 ['2027-10-27','FOMC meeting'],['2027-11-17','Monetary policy strategy meeting and projections']
].map(([date,title])=>({date,title,agency:'Fed',url:fomcSource}));
export const dayKey=t=>new Date(t).toISOString().slice(0,10);
export const dayDistance=(start,end)=>Math.round((Date.parse(end)-Date.parse(start))/86400000);
export function calendarRows(events){
 return [...events.map(({date,title})=>({date,title,agency:'BLS',url:blsSource})),...meetings]
 .filter(e=>e.title&&/^\d{4}-\d\d-\d\d$/.test(e.date)&&Number.isFinite(Date.parse(e.date))&&dayKey(e.date)===e.date)
 .sort((a,b)=>a.date.localeCompare(b.date)||a.title.localeCompare(b.title));
}
export function fxRank(rows,base='USD',gap=1){
 if(!Number.isInteger(gap)||gap<1)throw Error('Invalid fixing window');
 const result=[];
 for(let i=gap;i<rows.length;i++){
  const [day,today]=rows[i],[from,prior]=rows[i-gap];
  if(!(today[base]>0&&prior[base]>0))continue;
  const moves=[];
  for(const code of Object.keys(today)){
   if(code===base||!(today[code]>0&&prior[code]>0))continue;
   const last=today[code]/today[base],first=prior[code]/prior[base];
   moves.push({code,name:base+'/'+code,price:last,change:(last/first-1)*100});
  }
  if(moves.length)result.push({day,from,moves:moves.sort((a,b)=>b.change-a.change)});
 }
 return result;
}
export function equityRank(rows,market){
 const map=new Map();
 for(const row of rows){
  if(row.market!==market||!Number.isFinite(row.change?.percent)||!(row.price>0)||!row.marketDate)continue;
  if(!map.has(row.marketDate))map.set(row.marketDate,[]);
  map.get(row.marketDate).push(row);
 }
 const days=[...map.keys()].sort();
 return days.map(day=>({day,rows:map.get(day).sort((a,b)=>(b.marketCap||0)-(a.marketCap||0))}));
}
export function riskSize(capital,risk,entry,stop){
 if(!(capital>0&&risk>0&&risk<=100&&entry>0&&stop>=0&&stop<entry)||![capital,risk,entry,stop].every(Number.isFinite))throw Error('Use positive capital, 0–100% risk and a stop below entry.');
 const budget=capital*risk/100,per=entry-stop,shares=Math.floor(Math.min(budget/per,capital/entry));
 if(!Number.isSafeInteger(shares))throw Error('Position exceeds whole-share precision.');
 return {budget,per,shares,cost:shares*entry,loss:shares*per};
}
// Long-only portfolios. Inputs and results use annual percentages.
export function frontier({returnA,returnB,volA,volB,rho}){
 if(![returnA,returnB,volA,volB,rho].every(Number.isFinite)||volA<0||volB<0||Math.abs(rho)>1)throw Error('Use nonnegative volatilities and correlation between −1 and 1.');
 const covariance=rho*volA*volB;
 const weight=(w)=>({
  a:w,b:1-w,mean:w*returnA+(1-w)*returnB,
  vol:Math.sqrt(Math.max(0,(w*volA)**2+((1-w)*volB)**2+2*w*(1-w)*covariance))
 });
 const denom=volA**2+volB**2-2*covariance;
 const minimum=denom>0?Math.min(1,Math.max(0,(volB**2-covariance)/denom)):Number(returnA>=returnB);
 const end=returnA===returnB?minimum:Number(returnA>returnB);
 return {low:weight(minimum),high:weight(end),points:Array.from({length:101},(_,i)=>weight(minimum+(end-minimum)*i/100))};
}
export function payoff({type,strike,premium,side},spot){
 if(!['Call','Put'].includes(type)||!['Long','Short'].includes(side)||![spot,strike,premium].every(Number.isFinite)||strike<=0||spot<0||premium<0)throw Error('Use a positive strike and nonnegative premium and price.');
 return (side==='Long'?1:-1)*(Math.max(0,type==='Call'?spot-strike:strike-spot)-premium);
}
export function growth(initial,monthly,annual,years){
 if(![initial,monthly,annual,years].every(Number.isFinite)||initial<0||monthly<0||annual<=-100||annual>100||!Number.isInteger(years)||years<1||years>80)throw Error('Use nonnegative amounts, an annual return above −100% up to 100% and 1–80 whole years.');
 const factor=(1+annual/100)**(1/12);
 const rows=[[0,initial]];
 let value=initial;
 for(let month=1;month<=12*years;month++){
  value=value*factor+monthly;
  if(month%12===0)rows.push([month/12,value]);
 }
 return {value,invested:initial+monthly*12*years,rows};
}
export function roundResult(series,index,answer){
 const last=series[index],next=series[index+1];
 if(!last||!next||!(last[1]>0&&next[1]>0)||!['Higher','Lower'].includes(answer))throw Error('Incomplete round');
 const change=100*(next[1]/last[1]-1);
 const actual=change===0?'Flat':change>0?'Higher':'Lower';
 return {date:next[0],price:next[1],answer,actual,change,point:actual==='Flat'?null:answer===actual?1:0};
}

// Use only observations from the selected calendar month. A missing release stays missing.
export function monthlyGrid(rows){
 const columns=rows.map(({series})=>new Map(series.map(r=>[r[0].slice(0,7),r])));
 const months=[...new Set(columns.flatMap(m=>[...m.keys()]))].sort();
 return months.map(month=>({month,values:columns.map(m=>m.get(month)||null)}));
}
