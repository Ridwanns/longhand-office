export const desks=[
 ['signals','Alternative data','satellite sea tracking prediction markets signals data'],
 ['ships','Ship tracking','vessels global shipping ports Indonesia Batam Jakarta Surabaya Malacca AIS chokepoints kapal'],
 ['predictions','Prediction markets','events forecast probability Kalshi Polymarket Manifold Fed meetings'],
 ['orbit','From orbit','NASA night lights thermal heat satellite'],
 ['jets','Business jets','aircraft flight tracker aviation'],
 ['insiders','Insider transactions','filing analyzer Nasdaq SEC sales purchases'],
 ['attention','Attention','Wikipedia public readership'],
 ['power','Power demand','electricity consumption EIA'],
 ['crypto','Crypto','Bitcoin sentiment fear greed exchanges derivatives stablecoins network DeFi'],
 ['cycle','Recession watch','real yields Fed rates credit labor inflation jobs'],
 ['banks','Central banks','policy rates BIS Bank Indonesia BI Rate Fed interest ECB bank sentral'],
 ['history','Market history','drawdown episodes S&P 500'],
 ['brief','Daily note','chart of the day markets prices'],
 ['currencies','FX','foreign exchange currencies IDR USD rupiah ECB chart of the day'],
 ['filings','Filing analyzer','SEC EDGAR financial accounts company 10-K'],
 ['companies','Companies','market map heatmap stocks US IDX companies'],
 ['dashboards','Dashboards','rates credit equities dashboard gallery cross asset'],
 ['fed','Fed & rates','Federal Reserve meetings US policy curve yields inflation'],
 ['calendar','Economic calendar','FOMC BLS economic releases payrolls prices'],
 ['chart','Chart of the day','daily movers ranking currencies commodities'],
 ['map','Market map','global trading centers equity index map sessions markets'],
 ['lab','Pricing & risk','Black Scholes option payoff Greeks position size bond yield frontier correlation compound growth'],
 ['challenge','Market challenge','practice paper historical prices guess Fed recession call return higher lower replay']
];
export const title=key=>desks.find(d=>d[0]===key)?.[1];
export const change=m=>Number.isFinite(m.baseline)?+(100*(m.p-m.baseline)).toFixed(2):null;
export function policySeries(feed,countries){
 const banks=[];
 for(const record of feed.series){
  const id=/^bis-([A-Z]{3})-policy-D$/.exec(record.id)?.[1];
  if(!id||!countries[id])continue;
  const series=record.observations.filter(p=>p.status==='reported'&&Number.isFinite(p.value)&&Number.isFinite(Date.parse(p.date)))
   .map(p=>[p.date,p.value]).sort((a,b)=>a[0].localeCompare(b[0]));
  if(series.length<2)continue;
  const [date,rate]=series.at(-1),events=[];
  for(let i=1;i<series.length;i++){
   const bp=Math.round(10000*(series[i][1]-series[i-1][1]))/100;
   if(bp)events.push({date:series[i][0],rate:series[i][1],bp});
  }
  const ref=series.findLast(p=>Date.parse(p[0])<=Date.parse(date)-365*86400000);
  const move=ref?Math.round((rate-ref[1])*10000)/100:null;
  banks.push({id,name:countries[id],series,date,rate,events,move,url:record.sourceUrl});
 }
 return banks;
}
export const delta=a=>a.length<2||!a[0]?null:100*(a.at(-1)/a[0]-1);
export function gateChange(series){
 const [day,n]=series.at(-1);
 const ref=series.find(x=>Date.parse(day)-Date.parse(x[0])===7*86400000);
 return ref?delta([ref[1],n]):null;
}
export function episodes(series){
 let peak=null,low=null;
 const periods=[],line=[];
 for(const row of series){
  if(!peak||row[1]>=peak[1]){
   if(low&&low[1]<peak[1])periods.push({peak,low,end:row});
   peak=low=row;
  }else if(row[1]<low[1])low=row;
  line.push([row[0],100*(row[1]/peak[1]-1)]);
 }
 if(low&&low[1]<peak[1])periods.push({peak,low,end:null});
 return {line,periods:periods.map(p=>({...p,depth:delta([p.peak[1],p.low[1]])})).sort((a,b)=>a.depth-b.depth)};
}
export function attentionOn(series,date){
 const index=series.findIndex(x=>x[0]===date);
 if(index<0)return {views:null,ratio:null};
 const views=series[index][1],ref=series.slice(Math.max(0,index-28),index);
 const base=ref.reduce((sum,p)=>sum+p[1],0)/ref.length;
 return {views,ratio:base>0&&ref.length===28?views/base:null};
}
export function matches(rows,q,category){
 const needle=q.trim().toLowerCase();
 return rows.filter(m=>(!category||m.type===category)&&(!needle||
  [m.name,m.id,m.destination,m.imo,m.type,m.venue,m.event,m.flag].join(' ').toLowerCase().includes(needle)));
}
export const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const num=(n,d=1)=>Number.isFinite(n)?n.toLocaleString('en-US',{maximumFractionDigits:d}):'—';
export const compact=n=>Number.isFinite(n)?n.toLocaleString('en-US',{notation:'compact',maximumFractionDigits:1}):'—';
export const utc=t=>new Date(t).toISOString().slice(0,16).replace('T',' ')+' UTC';
export const tone=x=>x>0?'pos':x<0?'neg':'';
export const diff=(x,suffix='%')=>Number.isFinite(x)?`<span class="${tone(x)}">${x>0?'+':''}${num(x,2)}${suffix}</span>`:'—';
export const stat=(label,value)=>`<div><small>${esc(label)}</small><b>${value}</b></div>`;
export const ext=(url,text)=>`<a target="_blank" rel="noopener noreferrer" href="${esc(url)}">${esc(text)}</a>`;
export function sparkPath(values,range){
 const [lo,hi]=range||[Math.min(...values),Math.max(...values)];
 return values.map((v,i)=>(i?'L':'M')+(1000*i/(values.length-1)).toFixed(1)+' '+(hi===lo?50:96-92*(v-lo)/(hi-lo)).toFixed(2)).join('');
}
export function spark(values,cls='',fill=false,range){
 if(values.length<2)return '';
 const d=sparkPath(values,range);
 return `<svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true" class="obs-line ${cls}">
 ${fill?'<path fill="currentColor" opacity=".11" d="'+d+'V100H0Z"/>':''}<path stroke-width="1.6" stroke="currentColor" vector-effect="non-scaling-stroke" fill="none" d="${d}"/></svg>`;
}
