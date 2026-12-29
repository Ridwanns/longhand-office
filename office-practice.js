import {europeanOption,fixedCouponBond,bondYield} from './research-math.js';
import {growth,riskSize,roundResult,frontier,payoff} from './desk-math.js';
import {num,esc,diff} from './observation-model.js';

const studies={
 'Black–Scholes':[
  ['type','European option',['Call','Put']],['spot','Underlying',100],['strike','Strike',100],
  ['years','Years to expiry',1],['volatility','Volatility (%)',20],['rate','Risk-free rate (%)',5],['dividend','Dividend yield (%)',2]
 ],
 Payoff:[['type','Option',['Call','Put']],['side','Position',['Long','Short']],['strike','Strike',100],['premium','Premium',8],['spot','Price at expiry',115]],
 Bonds:[['face','Face value',1000],['coupon','Coupon (%)',5],['yield','Nominal yield (%)',6],['years','Years to maturity',5],['frequency','Payments per year',[2,1,4,12]]],
 Yield:[['face','Face value',1000],['price','Price',965],['coupon','Coupon (%)',5],['years','Years to maturity',5],['frequency','Payments per year',[2,1,4,12]]],
 Frontier:[['returnA','Return A (%)',10],['volA','Volatility A (%)',18],['returnB','Return B (%)',5],['volB','Volatility B (%)',9],['rho','Correlation',.2]],
 'Position size':[['capital','Available capital',10000],['risk','Risk budget (%)',1],['entry','Entry price',50],['stop','Stop price',47]],
 Growth:[['initial','Initial investment',10000],['monthly','Monthly addition',250],['annual','Annual return (%)',6],['years','Years',20]]
};
const curve=fn=>Array.from({length:61},(_,i)=>fn(i/60));
function calculate(mode,x){
 if(mode==='Payoff'){
  const value=payoff(x,x.spot),breakEven=x.strike+(x.type==='Call'?1:-1)*x.premium;
  const high=Math.max(x.strike*1.6,x.spot*1.2,breakEven*1.25);
  return ['Net at expiry',num(value,4),[['Break-even',breakEven>=0?num(breakEven,4):'None'],['Premium',num(x.premium,4)]],
   curve(t=>['Spot '+num(t*high,3),payoff(x,t*high)]),'Net at expiry by price',
   'Per underlying unit after premium. The displayed range is illustrative. A short call can incur unlimited losses.'];
 }
 if(mode==='Frontier'){
  const {low,high,points}=frontier(x);
  return ['Minimum volatility',num(low.vol,3)+'%',[['Weight A',num(100*low.a,2)+'%'],['Weight B',num(100*low.b,2)+'%'],['Expected return',num(low.mean,2)+'%'],['Max return',num(high.mean,2)+'%']],
   points.map(p=>['A '+num(p.a*100,1)+'% · risk '+num(p.vol,2)+'%',p.mean]),'Efficient returns (%)',
   'From minimum variance to maximum expected return, sampled at equal weight intervals. Inspect each mix for annual volatility. Long only, with fixed annual assumptions.'];
 }
 if(mode==='Growth'){
  const g=growth(x.initial,x.monthly,x.annual,x.years);
  return ['Future value',num(g.value,2),[['Contributed',num(g.invested,2)],['Net growth',num(g.value-g.invested,2)]],
   g.rows.map(([i,v])=>['Year '+i,v]),'Account value','Constant effective annual return with deposits at the end of each month. Excludes tax, fees and inflation.'];
 }
 if(mode==='Position size'){
  const s=riskSize(x.capital,x.risk,x.entry,x.stop);
  return ['Whole shares',num(s.shares,0),[['Risk budget',num(s.budget,2)],['Capital used',num(s.cost,2)],['Loss at stop',num(s.loss,2)],['Remaining',num(x.capital-s.cost,2)]],
   curve(t=>{const price=x.entry+(2*t-1)*s.per;return ['Exit '+num(price,4),s.shares*(price-x.entry)];}),
   'Profit or loss at exit','Unlevered long position. Rounded down to whole shares within both limits. Assumes exact fills. Gaps, fees and lot sizes may change the outcome.'];
 }
 if(mode==='Bonds'||mode==='Yield'){
  const inputs={...x,coupon:x.coupon/100};
  inputs.yield=mode==='Yield'?bondYield(inputs).yield:x.yield/100;
  const b=fixedCouponBond(inputs);
  const span=Math.min(.03,(x.frequency+inputs.yield)*.5);
  return [mode==='Bonds'?'Bond price':'Yield to maturity',mode==='Bonds'?num(b.price,3):num(inputs.yield*100,4)+'%',[['Macaulay (yr)',num(b.macaulayYears,3)],['Modified duration',num(b.modifiedDuration,3)],['DV01',num(b.dv01,4)],['Convexity',num(b.convexity,2)]],
   curve(t=>{const y=inputs.yield+(2*t-1)*span;return [num(y*100,4)+'%',fixedCouponBond({...inputs,yield:y}).price];}),
   'Price by yield',b.note];
 }
 const inputs={...x,rate:x.rate/100,volatility:x.volatility/100,dividend:x.dividend/100,type:x.type.toLowerCase()},o=europeanOption(inputs);
 return [x.type+' premium',num(o.price,4),[['Delta',num(o.delta,4)],['Gamma',num(o.gamma,4)],['Vega / pp',num(o.vegaPerVolPoint,4)],['Theta / day',num(o.thetaPerCalendarDay,4)],['Rho / pp',num(o.rhoPerRatePoint,4)]],
  curve(t=>{const spot=x.spot*(.5+t);return ['Spot '+num(spot,4),europeanOption({...inputs,spot}).price];}),
  x.type+' value by underlying price',o.note];
}
function lab(root,api){
 root.innerHTML='<div class="obs-filter"><div class="obs-pills"></div><a href="#quant/section/research">Research Lab</a></div><div class="study-layout"></div>';
 const host=root.lastChild;
 api.tabs(root.querySelector('.obs-pills'),Object.keys(studies),mode=>{
  host.innerHTML=`<form class="study-form"><div class="obs-caption">Assumptions <button type="reset">Reset</button></div>
   ${studies[mode].map(([key,label,value])=>`<label>${label}${Array.isArray(value)?`<select data-field="${key}">${value.map(v=>`<option>${v}</option>`).join('')}</select>`:`<input type="number" required data-field="${key}" value="${value}" step="any">`}</label>`).join('')}</form>
   <section class="study-result"></section>`;
  const form=host.firstChild,result=host.lastChild;
  function draw(){
   try{
    const x={};
    for(const el of form.querySelectorAll('[data-field]')){
     const name=el.dataset.field;
     if(!el.value)throw Error('Complete all assumptions to view the result.');
     if(['type','side'].includes(name)){x[name]=el.value;continue;}
     x[name]=Number(el.value);
     if(!Number.isFinite(x[name])||Math.abs(x[name])>1e14)throw Error('Enter values up to 100 trillion.');
    }
    const [title,value,metrics,series,label,note]=calculate(mode,x);
    result.innerHTML=`<div aria-live="polite"><small>${esc(title)}</small><strong>${value}</strong></div><div class="study-curve"></div>${api.stats(metrics)}<p>${esc(note)}</p>`;
    api.plot(result.querySelector('.study-curve'),series,label);
    const slider=result.querySelector('input');
    if(slider&&mode!=='Growth'){slider.value=mode==='Frontier'?0:30;slider.oninput();}
   }catch(err){
    result.innerHTML=`<p role="alert">${esc(err.message)}</p>`;
   }
  }
  form.oninput=draw;
  form.onreset=e=>{
   e.preventDefault();
   for(const el of form.querySelectorAll('[data-field]')){
    if(el.tagName==='SELECT')el.selectedIndex=0;
    else el.value=el.defaultValue;
   }
   draw();
  };
  form.onsubmit=e=>e.preventDefault();draw();
 });
}

function sample(rows,count){
 const pool=rows.slice(),result=[];
 while(result.length<count&&pool.length)result.push(pool.splice(Math.floor(Math.random()*pool.length),1)[0]);
 return result;
}
function scenarios(rows,mode){
 const series=id=>rows.find(m=>m.id===id)?.series||[];
 if(mode==='Guess the Fed'){
  const rates=series('DFF');
  // The exercise samples large changes in the effective rate, not FOMC votes.
  return rates.flatMap(([date,price],i)=>{
   if(i<90||Math.abs(price-rates[i-1][1])<.15)return [];
   const bp=Math.round((price-rates[i-1][1])*100);
   return [{title:'Which way did the effective rate move?',label:'Effective Fed funds (%) · shifts of at least 15 bp',
    points:rates.slice(i-90,i),reveal:rates.slice(i-90,i+1),choices:['Up','Down'],date,
    actual:bp>0?'Up':'Down',detail:date+' · '+num(price,2)+'% '+diff(bp,' bp')}];
  });
 }
 if(mode==='Recession call'){
  const recession=new Map(series('USREC')),jobs=series('UNRATE');
  const items=jobs.flatMap(([date,value],i)=>{
   if(i<11||!recession.has(date))return [];
   return [{title:'Was this month classified as a recession?',label:'US unemployment (%) · 12 months ending in the hidden month',
    points:jobs.slice(i-11,i+1).map(([,n],j)=>['Month '+(j+1),n]),reveal:jobs.slice(i-11,i+1),choices:['Yes','No'],date,
    actual:recession.get(date)?'Yes':'No',detail:date.slice(0,7)+' · USREC · unemployment '+num(value,1)+'%'}];
  });
  const yes=items.filter(r=>r.actual==='Yes'),no=items.filter(r=>r.actual==='No');
  return [...sample(yes,5),...sample(no,Math.min(5,yes.length+2))];
 }
 return null;
}
function challenge(root,{rows},api){
 const series=rows.find(x=>x.id==='SP500')?.series.filter(([,n])=>n>0)||[];
 const byYear=new Map();
 for(const [day,price] of series){
  const key=day.slice(0,4);
  if(!byYear.has(key))byYear.set(key,[]);
  byYear.get(key).push([day.slice(5),price]);
 }
 const years=[...byYear.keys()].filter(k=>byYear.get(k).length>=240&&byYear.get(k)[0][0].startsWith('01')&&byYear.get(k).at(-1)[0].startsWith('12'));
 root.innerHTML='<div class="obs-filter"><div class="obs-pills"></div><button data-new>New session</button></div><section class="quiz"></section>';
 const host=root.lastChild;
 api.tabs(root.querySelector('.obs-pills'),['Higher or lower','Guess the year','Guess the Fed','Recession call'],mode=>{
  const year=mode==='Guess the year';
  function start(){
   const custom=scenarios(rows,mode);
   const queue=sample(custom??(year?years:Array.from({length:Math.max(0,series.length-40)},(_,i)=>i+39)),10);
   if(!queue.length||year&&years.length<3){host.textContent='Insufficient history to start this challenge.';return;}
   const record=[];
   const score=()=>record.filter(r=>r.point===1).length+' / '+record.filter(r=>r.point!==null).length;
   function draw(){
    const n=record.length,key=queue[n];
    if(n===queue.length){
     host.innerHTML=`<small>Final score</small><strong>${score()}</strong>
      <div class="quiz-columns"><span>Period</span><span>Your call</span><span>Actual</span><span>Result</span></div>
      <div class="quiz-log">${record.map(r=>`<div><span>${esc(r.date)}</span><span>${r.answer}</span><span>${r.actual}</span><b class="${r.point?'pos':'neg'}">${r.point===null?'Flat':r.point?'Correct':'Missed'}</b></div>`).join('')}</div>
      <button data-next>Play again</button>`;
     host.querySelector('button').onclick=start;return;
    }
    const actualRows=custom?key.points:year?byYear.get(key):series.slice(key-39,key+1);
    const points=year?actualRows.map(([day,v])=>[day,100*v/actualRows[0][1]]):actualRows;
    const choices=custom?key.choices:year?sample([key,...sample(years.filter(y=>y!==key),2)],3):['Higher','Lower'];
    host.innerHTML=`<div class="obs-caption">${custom?mode:'S&P 500'} · Round ${n+1} of ${queue.length}<span>Score ${score()}</span></div>
     <h2>${custom?key.title:year?'Which year was this?':'Where did the next session close?'}</h2>
     <div class="quiz-chart"></div><div class="quiz-answer" aria-live="polite">${choices.map(s=>`<button data-answer="${s}">${s}</button>`).join('')}</div>`;
    const chart=host.querySelector('.quiz-chart'),box=host.lastChild;
    api.plot(chart,points,custom?key.label:year?'First close = 100':'Last 40 closes');
    box.onclick=e=>{
     const answer=e.target.dataset.answer;if(!answer||record.length!==n)return;
     const r=custom?{date:key.date,answer,actual:key.actual,point:Number(answer===key.actual)}:year?{date:'Year '+key,answer,actual:key,point:Number(key===answer)}:roundResult(series,key,answer);
     record.push(r);
     host.querySelector('.obs-caption span').textContent='Score '+score();
     if(custom)api.plot(chart,key.reveal,mode==='Guess the Fed'?'Effective Fed funds (%)':'US unemployment (%)');
     else if(!year)api.plot(chart,[...points,series[key+1]],'Next close revealed');
     box.innerHTML=`<div><b>${r.point===null?'Flat · no score':r.point?'Correct':'Missed'} · ${r.actual}</b> ${custom?key.detail:year?diff(points.at(-1)[1]-100):r.date+' · '+num(r.price,2)+' '+diff(r.change)}</div><button data-next>${record.length===queue.length?'View results':'Next round'}</button>`;
     box.querySelector('button').onclick=draw;box.querySelector('button').focus({preventScroll:true});
    };
   }
   draw();
  }
  root.querySelector('[data-new]').onclick=start;
  start();
 });
}
export function practice(root,key,data,api){
 if(key==='lab')lab(root,api);
 else challenge(root,data,api);
}
