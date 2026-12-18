import {reviewBar} from './simulator-evidence.js';

// Paper account. Every step consumes exactly one new completed daily bar.
const positive=x=>Number.isFinite(x)&&x>0;
function requireValue(ok,message){if(!ok)throw Error(message);}
function validDay(date){
 return /^\d{4}-\d\d-\d\d$/.test(date)&&Number.isFinite(Date.parse(date))&&new Date(date).toISOString().startsWith(date);
}
export function barIssue(b,previous){
 if(!validDay(b.date))return 'Invalid session date';
 if(previous&&previous.date>=b.date)return 'Duplicate or unordered session';
 if(b.complete!==true)return 'Incomplete session';
 if(![b.open,b.high,b.low,b.rawClose].every(positive))return 'Missing or nonpositive price';
 if(b.low>b.high)return 'Low exceeds high';
 if(b.open<b.low||b.open>b.high)return 'Open outside high/low';
 if(b.rawClose<b.low||b.rawClose>b.high)return 'Close outside high/low';
 return null;
}
const validBar=b=>barIssue(b)===null;
export function historyBars(entry,source){
 return checkedBars(entry,source,entry.modelCutoff);
}
function checkedBars(entry,{metadata,rows},cutoff){
 const {market,ticker,currency}=entry;
 requireValue(validDay(cutoff),'Unavailable · '+ticker+' has no published model cutoff. '+rows.filter(b=>b.complete===true).length+' completed sessions. The model requires at least 350 usable observations.');
 requireValue(metadata.market===market&&metadata.ticker===ticker&&
  metadata.currency===currency&&currency===({US:'USD',IDX:'IDR'})[market]&&metadata.provider==='yahoo','Unavailable · source mismatch');
 const bars=rows.filter(b=>b.complete===true&&b.date<=cutoff);
 requireValue(bars.length>1&&bars.at(-1).date===cutoff,'Unavailable · incomplete history at cutoff for '+ticker);
 for(const [i,b] of bars.entries()){
  const issue=barIssue(b,bars[i-1]);
  if(issue)throw Error('Unavailable · '+ticker+' · '+b.date+' · '+issue);
 }
 return bars;
}
// Replay needs two observed sessions. Forecast eligibility remains a separate contract.
export function simulationHistory(entry,source,replayStart=null){
 const {metadata,rows}=source;
 requireValue((!entry.retrievedAt||entry.retrievedAt===metadata.retrievedAt)&&
  (entry.rows==null||entry.rows===rows.length),'Unavailable · snapshot mismatch');
 // A short series can be replayable even when forecasting is disallowed.
 // A missing final close must not silently move its replay date backwards.
 let datedThrough=null;
 if(entry.modelCutoff===null&&entry.latestCompletedUsable===false){
  const last=rows.findLast(r=>r.complete===true);
  if(last&&last.date===entry.latestCompleted&&validDay(last.date)&&!positive(last.rawClose)){
   // A specifically dated replay may finish before one missing terminal
   // close. Never fall back for an undated request, a model or a basket.
   const completed=rows.filter(r=>r.complete===true),prior=completed.at(-2);
   if(last.rawClose===null&&entry.modelObservations===0&&entry.rows===rows.length&&rows.length<350&&
      validDay(replayStart)&&validDay(prior?.date)&&prior.date===entry.lastUsableClose&&
      replayStart<prior.date&&prior.date<last.date&&completed.some(r=>r.date===replayStart)&&
      completed.slice(0,-2).every(r=>r.date<prior.date))datedThrough=prior.date;
   else throw Error('Unavailable · '+entry.ticker+' · '+last.date+' · Missing or nonpositive closing price.');
  }
 }
 const short=datedThrough!==null||entry.modelCutoff===null&&entry.modelObservations===0&&entry.rows===rows.length&&
  rows.length>=2&&rows.length<350&&entry.latestCompletedUsable===true&&entry.latestCompleted===entry.lastUsableClose&&
  rows.filter(b=>b.complete===true).at(-1)?.date===entry.latestCompleted;
 const cutoff=datedThrough??(short?entry.latestCompleted:entry.modelCutoff);
 const reviewed=rows.map(b=>{
  const checked=reviewBar(metadata,b);
  // The simulator is price-only. A corrected close must not inherit a stale adjusted series.
  if(checked.review?.changes.rawClose!=null)return {...checked,adjustedClose:null};
  return checked;
 });
 // Never bridge a gap. Only a single terminal session can be quarantined,
 // and the entire preceding history must still pass the normal checks.
 const completed=reviewed.filter(b=>b.complete===true);
 const last=completed.at(-1),previous=completed.at(-2);
 let through=cutoff,excluded=null;
 if(validDay(cutoff)&&last?.date===entry.latestCompleted&&validDay(last?.date)&&previous?.date<last.date){
  if(last.date>cutoff&&entry.latestCompletedUsable===false){
   excluded={date:last.date,through,reason:!positive(last.rawClose)?'Closing price unavailable':'Outside published cutoff'};
  }else if(last.date===cutoff&&!short&&completed.length>=3&&
   ['Open outside high/low','Close outside high/low'].includes(barIssue(last,previous))&&
   completed.slice(0,-2).every(b=>b.date<previous.date)){
   through=previous.date;
   const both=(last.open<last.low||last.open>last.high)&&(last.rawClose<last.low||last.rawClose>last.high);
   excluded={date:last.date,through,reason:both?'Open and close outside high/low':barIssue(last,previous)};
  }
 }
 const bars=checkedBars(entry,{metadata,rows:reviewed},through);
 return {bars,short,excluded,reviews:bars.filter(b=>b.review).map(b=>b.review)};
}
export function paperAccount(capital,bps,market='US',frictionBps=0){
 requireValue(market==='US'||market==='IDX','Unavailable · unsupported paper market');
 requireValue(positive(capital)&&capital<=1e15&&Number.isFinite(bps)&&bps>=0&&Number.isFinite(frictionBps)&&frictionBps>=0&&bps+frictionBps<10000,'Check starting cash, fee and execution cost.');
 return {capital,bps,frictionBps,friction:0,lotSize:market==='IDX'?100:1,cash:capital,shares:0,fees:0,peak:capital,equity:capital,drawdown:0};
}
// Size from the last visible close only. The next open may still exceed available cash.
export function orderShares(account,side,close,fraction=1){
 const {cash,bps,frictionBps,shares,lotSize}=account;
 requireValue(positive(close)&&['Buy','Sell'].includes(side)&&[0.5,1].includes(fraction),'Check order sizing.');
 if(side==='Sell')return Math.floor(shares*fraction/lotSize)*lotSize;
 const budget=cash*fraction;
 const cost=qty=>qty*close+(qty*close)*bps/10000+(qty*close)*frictionBps/10000;
 let qty=Math.floor(budget/cost(lotSize))*lotSize;
 requireValue(Number.isSafeInteger(qty),'Unavailable · quantity outside safe range');
 // Use the fill arithmetic at the boundary, not a rounded cost per share.
 if(cost(qty)>budget)qty-=lotSize;
 else if(Number.isSafeInteger(qty+lotSize)&&cost(qty+lotSize)<=budget)qty+=lotSize;
 return qty;
}
export function investedStart(account,bar){
 requireValue(validBar(bar),'Unavailable · starting close');
 const shares=orderShares({...account,cash:account.capital,bps:0,frictionBps:0},'Buy',bar.rawClose);
 requireValue(shares>0,'Increase paper cash to cover '+account.lotSize+' share(s).');
 return {...account,shares,cash:account.capital-shares*bar.rawClose};
}
export function advance(account,previous,bar,order){
 requireValue(validBar(previous)&&validBar(bar)&&bar.date>previous.date,'Unavailable · invalid session');
 let {cash,shares,fees,friction,peak,drawdown}=account;
 let event=null;
 if(order){
  const {side,type,qty,price}=order,buy=side==='Buy',market=type==='Market';
  requireValue((buy||side==='Sell')&&Number.isSafeInteger(qty)&&qty>0&&
   (market||(['Limit','Stop'].includes(type)&&positive(price))),'Check order type, shares and trigger.');
  requireValue(qty%account.lotSize===0,'Enter a multiple of '+account.lotSize+' shares.');
  // Limit buy or stop sell crosses down. Give the open on gaps.
  const down=(type==='Limit')===buy;
  const fill=market?bar.open:down?(bar.low<=price?Math.min(bar.open,price):null):
   (bar.high>=price?Math.max(bar.open,price):null);
  const amount=qty*fill,fee=amount*account.bps/10000;
  // Scenario costs are separate cash debits. Never move a fill outside the published bar.
  const drag=amount*account.frictionBps/10000;
  const status=!positive(bar.volume)?'Unavailable · no reported volume':qty>bar.volume?'Exceeds session volume':fill===null?'Expired':buy&&amount+fee+drag>cash?'Insufficient cash':!buy&&qty>shares?'Insufficient shares':'Filled';
  event={...order,placed:previous.date,date:bar.date,status};
  if(status==='Filled'){
   cash+=buy?-(amount+fee+drag):amount-fee-drag;
   friction+=drag;
   shares+=buy?qty:-qty;
   fees+=fee;
   Object.assign(event,{fill,fee,drag});
  }
 }
 const equity=cash+shares*bar.rawClose;
 peak=Math.max(peak,equity);
 drawdown=Math.min(drawdown,equity/peak-1);
 return {account:{...account,cash,shares,fees,friction,equity,peak,drawdown},event};
}

// Fractional buy-and-hold, initial weights drift. Price returns exclude dividends.
export function stressStudy(assets,length,horizon,selectedEnd=null){
 requireValue(assets.length>=1&&assets.length<=6&&new Set(assets.map(a=>a.ticker)).size===assets.length&&
  assets.every(a=>positive(a.weight)&&a.market===assets[0].market)&&
  Math.abs(assets.reduce((s,a)=>s+a.weight,0)-100)<1e-8,'Choose distinct shares in one market. Weights must total 100%.');
 requireValue(Number.isInteger(length)&&Number.isInteger(horizon)&&length>=horizon&&horizon>0,'Check study length.');
 const spans=assets.map(a=>a.bars.slice(-length-1));
 requireValue(spans.every(rows=>rows.length===length+1&&rows.every((b,i)=>validBar(b)&&b.date===spans[0][i].date&&(!i||b.date>rows[i-1].date))),
  'Unavailable · need matching sessions. Try a shorter history or another share.');
 const path=spans[0].map(({date},i)=>{
  const legs=spans.map((rows,j)=>assets[j].weight*rows[i].rawClose/rows[0].rawClose);
  const equal=spans.reduce((total,rows)=>total+rows[i].rawClose/rows[0].rawClose,0)*100/spans.length;
  return {date,legs,value:legs.reduce((a,b)=>a+b,0),equal};
 });
 const windows=[];
 let peak=0,from=0,to=0,drop=0,end=horizon,worst=Infinity;
 for(let i=1;i<path.length;i++){
  if(path[i].value>path[peak].value)peak=i;
  const d=path[i].value/path[peak].value-1;
  if(d<drop){drop=d;from=peak;to=i;}
  if(i<horizon)continue;
  const change=path[i].value/path[i-horizon].value-1;
  windows.push({start:i-horizon,end:i,change});
  if(change<worst){worst=change;end=i;}
 }
 // Rank by realised return, breaking ties chronologically. Windows can share
 // a boundary close but never the same daily return. Do not imply independence.
 windows.sort((a,b)=>a.change-b.change||a.end-b.end);
 const episodes=[];
 for(const window of windows){
  if(window.change>=0||episodes.length===3)break;
  if(episodes.every(other=>other.end<=window.start||other.start>=window.end))episodes.push(window);
 }
 const count=windows.length,mid=Math.floor(count/2);
 // Average only observed returns. Use the smallest whole count covering 5%.
 const tailCount=Math.ceil(count/20);
 const distribution={
  tailCount,tailMean:windows.slice(0,tailCount).reduce((sum,w)=>sum+w.change,0)/tailCount,
  count,losses:windows.filter(w=>w.change<0).length,
  median:(windows[mid].change+windows[Math.floor((count-1)/2)].change)/2,
  episodes
 };
 const worstEnd=end;
 if(selectedEnd!==null){
  requireValue(Number.isInteger(selectedEnd)&&selectedEnd>=horizon&&selectedEnd<=length,'Unavailable · window outside history');
  end=selectedEnd;
 }
 const start=end-horizon;
 const change=path[end].value/path[start].value-1;
 const contributions=assets.map(({ticker},j)=>({ticker,impact:(path[end].legs[j]-path[start].legs[j])/path[start].value}));
 const recovery=drop<0?path.find((p,i)=>i>to&&p.value>=path[from].value)?.date:null;
 const equalChange=path[end].equal/path[start].equal-1;
 return {path,start,end,worstEnd,worst,change,equalChange,from,to,drop,recovery,contributions,distribution};
}

// Equal cash instalments at the first close and then every stride observations.
export function entryStudy(path,stride){
 requireValue(Number.isInteger(stride)&&stride>0&&path.length>=2&&path.every(p=>positive(p.value)),'Unavailable');
 const count=Math.ceil((path.length-1)/stride);
 let units=0,paid=0;
 return path.map(({date,value},i)=>{
  if(i<path.length-1&&i%stride===0){units+=1/(count*value);paid++;}
  return {date,invested:paid/count,gradual:units*value+(count-paid)/count-1,immediate:value/path[0].value-1};
 });
}

// Observed price path only. A tie resets the peak clock, not the low clock.
export function drawdownHistory(path){
 requireValue(Array.isArray(path)&&path.length>=2&&path.every((p,i)=>p&&validDay(p.date)&&positive(p.value)&&(!i||path[i-1].date<p.date)),
  'Unavailable · need ordered, positive portfolio closes.');
 const depths=[],events=[];
 let peak=0,active=null;
 for(const [i,p] of path.entries()){
  if(p.value>=path[peak].value){
   if(active)active.recovery=i;
   active=null;
   peak=i;
  }
  const depth=p.value/path[peak].value-1;
  depths.push(depth);
  if(depth<0&&!active){
   active={peak,trough:i,recovery:null};
   events.push(active);
  }
  if(active&&p.value<path[active.trough].value)active.trough=i;
 }
 return {depths,events:events.map(({peak,trough,recovery})=>({
  peak,trough,recovery,depth:depths[trough],duration:(recovery??path.length-1)-peak,
  rebound:path[peak].value/path[trough].value-1
 }))};
}

// Use the aligned, validated spans from stressStudy. The initial close is
// context only. Keep both the pattern and its outcome inside one partition.
export function sessionStudy(spans){
 const [first,second]=spans;
 requireValue(first?.length>=3&&spans.every(rows=>rows.length===first.length&&rows.every((b,i)=>
  validBar(b)&&b.date===first[i].date&&(!i||b.date>rows[i-1].date))),'Unavailable · need matching sessions.');
 const split=1+Math.floor((first.length-1)*0.7);
 const partition=(start,end)=>{
  let mx=0,my=0,xx=0,yy=0,xy=0;
  const buckets=Array.from({length:8},()=>[]);
  for(let i=start;i<end;i++){
   const bar=first[i],day=new Date(bar.date).getUTCDay();
   if(day<1||day>5)continue;
   const change=bar.rawClose/bar.open-1;
   buckets[0].push(change);
   buckets[day].push(change);
   if(second){
    // Online covariance of the two same-session returns.
    const y=second[i].rawClose/second[i].open-1,n=buckets[0].length;
    const dx=change-mx,dy=y-my;
    mx+=dx/n;my+=dy/n;
    xx+=dx*(change-mx);yy+=dy*(y-my);xy+=dx*(y-my);
   }
   if(!second||i<start+2)continue;
   const j=i-1,previous=first[j-1],event=first[j];
   const weekday=new Date(event.date).getUTCDay();
   if(weekday<2||weekday>4||Date.parse(event.date)-Date.parse(previous.date)!==86400000)continue;
   const diverges=(key,sign)=>spans.slice(0,2).filter(rows=>
    sign*(rows[j][key]-rows[j-1][key])>0).length===1;
   if(diverges('high',1))buckets[6].push(change);
   if(diverges('low',-1))buckets[7].push(change);
  }
  const correlation=xx>0&&yy>0?Math.max(-1,Math.min(1,xy/Math.sqrt(xx*yy))):null;
  return {from:first[start]?.date,to:first[end-1]?.date,correlation,rows:buckets.map(values=>({
   count:values.length,mean:values.length?values.reduce((a,b)=>a+b,0)/values.length:null,
   up:values.filter(x=>x>0).length
  }))};
 };
 return {early:partition(1,split),late:partition(split,first.length)};
}
