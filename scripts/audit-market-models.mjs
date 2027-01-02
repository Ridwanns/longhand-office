import {readFileSync} from 'node:fs';
import {verifyScan} from '../market-scan.js';
import {models,marketRegime,qualifies,sessions} from '../market-models.js';
import {prepareSignals,signalFor} from '../signal-math.js';
// Recompute the published scan from the adjusted paths and supplied valuation
// and volume inputs. This checks the math, not the upstream financial filings.
if(!process.argv[2])throw Error('Provide the path to a published market-scan.json');
const {groups,at}=verifyScan(JSON.parse(readFileSync(process.argv[2],'utf8')));
console.log(at);
let checks=0,bad=0,context;
const stats={};
const finite=Number.isFinite;
function equal(a,b,k,tol=0){
 checks++;
 if(a===b||finite(a)&&finite(b)&&Math.abs(a-b)<=tol)return;
 if(!stats[k])console.error(context,k,{published:a,recomputed:b});
 stats[k]=(stats[k]||0)+1;bad++;
}
// Count the frequency of each distinct input before assigning tied midranks.
function rank(rows,fn,reverse=false){
 const counts=new Map();
 for(const r of rows){const v=fn(r);if(finite(v))counts.set(v,(counts.get(v)||0)+1);}
 const n=[...counts.values()].reduce((a,b)=>a+b,0),ranks=new Map();let below=0;
 for(const [value,freq] of [...counts].sort((a,b)=>a[0]-b[0])){
  const p=100*(below+(freq-1)/2)/(n-1);
  ranks.set(value,n<2?null:+(reverse?100-p:p).toFixed(2));below+=freq;
 }
 return r=>ranks.get(fn(r))??null;
}
const avg=(...a)=>a.every(finite)?+(a.reduce((x,y)=>x+y)/a.length).toFixed(2):null;
const move=path=>100*(path.at(-1)-path[0])/path[0];
for(const g of groups){
 if(!g.metrics||!g.activity||!g.financials)throw Error(g.market+' scan is missing scorecard inputs');
 const rows=g.rows,history=g.history.map(a=>a.close);
 const y=rank(rows,r=>r.finance.yield),p=rank(rows,r=>r.pe,true),q=rank(rows,r=>r.profit?.ratio);
 const f=[false,true].map(assets=>rank(rows,r=>(r.finance.basis==='assets')===assets?r.finance.quality:null));
 const act=['relative','up','motion','volume'].map(k=>rank(rows,r=>r.activity?.[k]));
 for(const r of rows){
  context=g.market+' '+r.ticker;
  equal(r.yieldRank,y(r),'yield');equal(r.profitRank,f[+(r.finance.basis==='assets')](r),'profit');equal(r.quality,q(r),'quality');equal(r.value,p(r),'value');
  if(r.activity){
   const path=r.path.slice(-4),moves=path.slice(1).map((a,j)=>100*(a-path[j])/path[j]);
   equal(r.activity.relative,move(path)-move(history.slice(-4)),'act rel',.00000051);equal(r.activity.up,moves.filter(x=>x>0).length,'act up');
   equal(r.activity.motion,moves.reduce((s,x)=>s+Math.abs(x),0)/3,'act motion',.00000051);equal(r.activity.points,avg(...act.map(a=>a(r))),'activity');
  }
 }
 const reg=marketRegime(g);
 console.log(g.market,g.breadth.date,rows.length,reg.stress,reg.ratio);
 for(const [i,h] of sessions.entries()){
  const index=move(history.slice(-h-1)),momentum=rank(rows,r=>r.returns[i]?.[1]);
  context=g.market+' index '+h+' sessions';
  if(history.length<=h){equal(reg.periods[i].change,null,'short index history');continue;}
  equal(reg.periods[i].change,index,'index',1e-9);
  const risk=['vol','downside','maxDD'].map(k=>rank(rows,r=>r.windows[i]?.flat?null:r.windows[i]?.[k]));
  for(const r of rows){
   context=g.market+' '+r.ticker+' '+h+' sessions';
   const path=r.path.slice(-h-1),w=r.windows[i];
   equal(!!w,path.length===h+1,'coverage');
   if(!w)continue;
   equal(r.returns[i][0],move(path),'return',5.1e-8);
   equal(r.returns[i][1],move(path)-index,'spread',5.1e-8);
   const moves=path.slice(1).map((v,j)=>100*(v-path[j])/path[j]);
   // Online variance avoids subtracting nearly equal sums of squares.
   let mean=0,m2=0;
   for(const [j,v] of moves.entries()){
    const d=v-mean;
    mean+=d/(j+1);
    m2+=d*(v-mean);
   }
   equal(w.flat,new Set(path).size===1,'flat');
   equal(w.vol,Math.sqrt(m2/(h-1)),'vol',5.1e-7);
   equal(w.downside,Math.sqrt(moves.filter(v=>v<0).reduce((s,x)=>s+x*x,0)/h),'downside',5.1e-7);
   equal(w.maxDD,Math.max(...path.map((v,j)=>100*(1-v/Math.max(...path.slice(0,j+1))))),'drawdown',5.1e-7);
   equal(w.momentum,momentum(r),'momentum');equal(w.risk,avg(...risk.map(a=>a(r))),'risk');
   equal(w.stability,finite(w.risk)?+(100-w.risk).toFixed(2):null,'stability');
   equal(w.price,avg(w.momentum,w.stability),'price');equal(w.score,avg(w.momentum,w.stability,p(r),q(r)),'original PE');
   equal(w.expanded,avg(w.momentum,w.stability,y(r),r.profitRank),'expanded');
  }
  // Check the independent 5-factor mean, matched 3-session legs and sector
  // midranks from raw window returns, without filtering the peer denominator.
  prepareSignals(g,i);
  const sectors=Map.groupBy(rows.filter(r=>r.sector&&finite(r.returns[i]?.[0])),r=>r.sector);
  const leg=(xs,end)=>+(100*(xs.at(end)/xs.at(end-3)-1)).toFixed(10);
  for(const r of rows){
   context=g.market+' '+r.ticker+' '+h+' sessions';
   const s=signalFor(r,i),w=r.windows[i];
   const factors=[y(r),r.profitRank,momentum(r),w?.stability,r.activity?.points];
   const score=avg(...factors);
   equal(s.score,score,'consensus');
   const ret=r.returns[i]?.[0],spread=r.returns[i]?.[1];
   const peers=finite(ret)?sectors.get(r.sector):null;
   let sectorRank,peerGap;
   if(peers?.length>1){
    let total=0,lower=0,tied=0;
    for(const other of peers){
     if(other===r)continue;
     const v=other.returns[i][0];
     total+=v;lower+=Number(v<ret);tied+=Number(v===ret);
    }
    sectorRank=+(100*(lower+tied/2)/(peers.length-1)).toFixed(2);
    peerGap=ret-total/(peers.length-1);
   }
   equal(s.peer,sectorRank,'sector rank');
   equal(s.peerGap,peerGap,'peer gap',5.1e-8);
   let up=false,better=false,cross=false,rebound=false;
   if(r.path.length>=7){
    const a=leg(r.path,-4),b=leg(r.path,-1);
    const old=a-leg(history,-4),now=b-leg(history,-1);
    equal(s.earlier,a,'earlier',5.1e-8);equal(s.recent,b,'latest',5.1e-8);
    equal(s.relative,now,'excess',5.1e-8);equal(s.before,old,'previous excess',5.1e-8);
    equal(s.acceleration,now-old,'relative acceleration',1.01e-7);
    up=b>0&&b>a;better=now>0&&now>old;cross=now>0&&old<=0;rebound=a<0&&b>0&&now>0;
   }
   const breakout=!!w&&r.path.at(-1)>Math.max(...r.path.slice(-h-1,-1));
   const expected=w&&r.path.length>=7&&finite(r.rvol)?+up+Number(better)+Number(breakout)+Number(r.rvol>=1.5):null;
   equal(s.radar,expected,'radar');
   const positive=r.finance?.yield>0;
   const rules={allround:score>=70&&Math.min(...factors)>=50&&positive,
    early:!!w&&up&&cross,qualitybreak:breakout&&positive&&r.profitRank>=60&&spread>0,
    recovery:positive&&r.yieldRank>=70&&ret<0&&rebound,outperform:sectorRank>=80&&peerGap>0&&spread>0,
    resilient:score>=60&&w?.stability>=75&&r.profitRank>=65&&positive};
   for(const [k,v] of Object.entries(rules))equal(qualifies(k,r,i),v,k);
  }
  const counts=Object.fromEntries(Object.keys(models).map(k=>[k,rows.filter(r=>qualifies(k,r,i)).length]));
  console.log(h,reg.periods[i].trend,reg.periods[i].n,counts);
 }
}
console.log({checks,bad,stats});if(bad)process.exitCode=1;
