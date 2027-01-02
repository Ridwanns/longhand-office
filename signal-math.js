// All comparisons are calculated on a single immutable exchange snapshot.
// The selected window affects the ranks and breakout. The pulse always uses 3 + 3 sessions.
const finite=Number.isFinite;
const round=n=>finite(n)?+n.toFixed(7):null;
const points=n=>finite(n)?+n.toFixed(2):null;
const cached=new WeakMap(),values=new WeakMap();
export const signalFor=(r,i)=>values.get(r)?.[i]||{};
export const factorLabels=['Earnings yield','Profitability','Momentum','Stability','Activity'];
export function consensus(r,i){
 const w=r.windows?.[i],ranks=[r.yieldRank,r.profitRank,w?.momentum,w?.stability,r.activity?.points];
 // Add hundredths as integers so a factor never gains weight through rounding.
 const score=ranks.every(x=>finite(x)&&x>=0&&x<=100)?Math.round(ranks.reduce((n,x)=>n+Math.round(x*100),0)/5)/100:null;
 return {ranks,score};
}
function move(a,b){return finite(a)&&finite(b)&&a>0&&b>0?100*(b/a-1):null;}
export function pulse(path,history){
 if(!path||path.length<7||history.length<7)return {};
 const [prior,now,oldIndex,index]=[move(path.at(-7),path.at(-4)),move(path.at(-4),path.at(-1)),
  move(history.at(-7).close,history.at(-4).close),move(history.at(-4).close,history.at(-1).close)];
 if(![prior,now,oldIndex,index].every(finite))return {};
 const relative=round(now-index),before=round(prior-oldIndex),recent=round(now),earlier=round(prior);
 return {recent,earlier,relative,before,acceleration:round(relative-before),
  pickingUp:recent>0&&recent>earlier,gaining:relative>0&&relative>before};
}
export function prepareSignals(g,i){
 if(!cached.has(g))cached.set(g,[]);
 const done=cached.get(g);
 if(done[i])return done[i];
 const groups=new Map(),coverage={score:0,peer:0,radar:0,pulse:0,volume:0,earnings:0,profit:0,matched:0};
 for(const r of g.rows){
  const w=r.windows?.[i],change=r.returns?.[i]?.[0],gap=r.returns?.[i]?.[1];
  const s={...consensus(r,i),...pulse(r.path,g.history||[]),change,gap,market:w?.momentum,
   breakout:w?.signal===1,rvol:finite(r.rvol)&&r.rvol>=0?r.rvol:null};
  s.surge=finite(s.rvol)?s.rvol>=1.5:null;
  if(finite(r.yieldRank))coverage.earnings++;
  if(finite(r.profitRank))coverage.profit++;
  if(finite(change))coverage.matched++;
  if(finite(s.rvol))coverage.volume++;
  if(finite(s.score))coverage.score++;
  if(finite(s.recent))coverage.pulse++;
  s.radar=null;
  if(w&&finite(change)&&finite(s.recent)&&finite(s.rvol)){
   s.radar=[s.breakout,s.pickingUp,s.gaining,s.surge].filter(Boolean).length;
   coverage.radar++;
  }
  if(!values.has(r))values.set(r,[]);
  values.get(r)[i]=s;
  if(!r.sector||!finite(change))continue;
  if(!groups.has(r.sector))groups.set(r.sector,[]);
  groups.get(r.sector).push(s);
 }
 for(const peers of groups.values()){
  const n=peers.length;
  if(n<2)continue;
  peers.sort((a,b)=>a.change-b.change);
  const total=peers.reduce((sum,s)=>sum+s.change,0);
  for(let lo=0;lo<n;){
   let hi=lo+1;
   while(hi<n&&peers[hi].change===peers[lo].change)hi++;
   for(let j=lo;j<hi;j++){
    const s=peers[j];
    s.peer=points(50*(lo+hi-1)/(n-1));
    s.others=n-1;
    s.peerGap=round(s.change-(total-s.change)/(n-1));
    coverage.peer++;
   }
   lo=hi;
  }
 }
 return done[i]=coverage;
}
export const signalModels={
 allround:{label:'All-Round Leaders',rule:'Consensus ≥ 70, every factor ≥ 50 and positive earnings yield',needs:['score'],
  test:(r,w,i,s)=>s.score>=70&&s.ranks.every(x=>x>=50)&&r.finance?.yield>0},
 early:{label:'Early Momentum',rule:'Positive, rising 3-session return and a move from nonpositive to positive index-relative return over consecutive 3-session periods',needs:['pulse','matched'],
  test:(r,w,i,s)=>!!w&&s.pickingUp&&s.relative>0&&s.before<=0},
 qualitybreak:{label:'Quality Breakout',rule:'New closing high, positive earnings yield, profitability rank ≥ 60 and return above the index',needs:['earnings','profit','matched'],
  test:(r,w,i,s)=>s.breakout&&r.finance?.yield>0&&r.profitRank>=60&&s.gap>0},
 recovery:{label:'Undervalued Recovery',rule:'Positive earnings yield ranked ≥ 70, negative window return and a 3-session rebound from a decline that now beats the index',needs:['pulse','earnings','matched'],
  test:(r,w,i,s)=>r.finance?.yield>0&&r.yieldRank>=70&&s.change<0&&s.earlier<0&&s.recent>0&&s.relative>0},
 outperform:{label:'Sector Outperformers',rule:'Sector rank ≥ 80 and returns above both other sector members’ mean and the index',needs:['peer'],
  test:(r,w,i,s)=>s.peer>=80&&s.peerGap>0&&s.gap>0},
 resilient:{label:'Defensive Leaders',rule:'Consensus ≥ 60, stability ≥ 75, profitability rank ≥ 65 and positive earnings yield',needs:['score'],
  test:(r,w,i,s)=>s.score>=60&&w?.stability>=75&&r.profitRank>=65&&r.finance?.yield>0}
};
