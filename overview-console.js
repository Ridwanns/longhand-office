// Overview console: the world map, the headline market tiles and the IHSG session matrix.
// Every figure comes from completed daily closes in the published Overview feed (see overviewSession) or from the
// dated USD/IDR context reading; nothing is filled, interpolated or invented. Markup carries no style attributes,
// because the Pages CSP (style-src 'self') blocks inline styles; colours and motion come from overview-console.css.
import {MAP_COUNTRIES} from './macro-map-data.js';
import {closes} from './overview-desk.js';

const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// macro-map-data.js is an equirectangular 1000 x 500 projection centred on Greenwich. The console centres the
// Pacific instead (Jakarta left, New York right) by drawing the land twice, shifted half a world either way.
// The land's dotted fill is a presentation attribute: document CSS does not reach the copies inside <use>.
export const MAP_VIEW={x:-95,y:32,w:1000,h:382};
export function project(lon,lat){
 const x=(lon+180)/0.36,y=(90-lat)/0.36;
 return {x:Number(((x+500)%1000).toFixed(1)),y:Number(y.toFixed(1))};
}
// Node positions: the cities whose exchanges set the headline closes.
export const MAP_NODES={
 IDN:{city:'Jakarta',economy:'Indonesia',...project(106.85,-6.21)},
 USA:{city:'New York',economy:'United States',...project(-74.01,40.71)}};
// A raised quadratic curve between the two nodes; the control point lifts the arc over the Pacific.
export function arcPath(a,b,lift=150){
 const mx=(a.x+b.x)/2,my=Math.min(a.y,b.y)-lift;
 return `M${a.x} ${a.y} Q${mx.toFixed(1)} ${my.toFixed(1)} ${b.x} ${b.y}`;
}

// The curve's highest point (t = 0.5), where the exchange-rate chip sits.
export function arcPeak(a,b,lift=150){
 const cx=(a.x+b.x)/2,cy=Math.min(a.y,b.y)-lift;
 return {x:Number(((a.x+2*cx+b.x)/4).toFixed(1)),y:Number(((a.y+2*cy+b.y)/4).toFixed(1))};
}

let landCache='';
function land(){
 if(landCache)return landCache;
 const focus=new Set(Object.keys(MAP_NODES));
 landCache=MAP_COUNTRIES.map(c=>`<path class="cc-land${focus.has(c.id)?' is-focus':''}" fill="url(#${focus.has(c.id)?'cc-dot-hi':'cc-dot'})" d="${c.d}"><title>${esc(c.name)}</title></path>`).join('');
 return landCache;
}

export function consoleMapMarkup(){
 const a=MAP_NODES.IDN,b=MAP_NODES.USA,arc=arcPath(a,b),peak=arcPeak(a,b),{x,y,w,h}=MAP_VIEW;
 const node=(key,n,side)=>`<g class="cc-node cc-node-${key.toLowerCase()}" transform="translate(${n.x} ${n.y})"><circle class="cc-node-halo" r="14"/><circle class="cc-node-ring" r="6"/><circle class="cc-node-core" r="2.6"/><g class="cc-node-tag" transform="translate(${side==='l'?14:-95} ${side==='l'?38:39})"><rect class="cc-label-bg" x="${side==='l'?-9:-187}" y="-16" width="196" height="60" rx="7"/><text class="cc-node-city" text-anchor="${side==='l'?'start':'end'}">${esc(n.city.toUpperCase())}</text><text class="cc-node-value" y="15" text-anchor="${side==='l'?'start':'end'}" data-cc-node="${key}">Unavailable</text><text class="cc-node-date" y="33" text-anchor="${side==='l'?'start':'end'}" data-node-date="${key}"></text></g></g>`;
 return `<svg class="cc-map-plot" viewBox="${x} ${y} ${w} ${h}" preserveAspectRatio="xMidYMid meet" role="group" aria-labelledby="cc-map-title"><title id="cc-map-title">Global coverage, with Jakarta and New York marked</title>
<defs><pattern id="cc-dot" width="4.4" height="4.4" patternUnits="userSpaceOnUse"><circle cx="2.2" cy="2.2" r="1.25" class="cc-dot"/></pattern><pattern id="cc-dot-hi" width="4.4" height="4.4" patternUnits="userSpaceOnUse"><circle cx="2.2" cy="2.2" r="1.45" class="cc-dot-hi"/></pattern>
<linearGradient id="cc-arc-ink" x1="${a.x}" y1="0" x2="${b.x}" y2="0" gradientUnits="userSpaceOnUse"><stop offset="0" class="cc-arc-stop-a"/><stop offset=".5" class="cc-arc-stop-b"/><stop offset="1" class="cc-arc-stop-a"/></linearGradient>
<radialGradient id="cc-glow"><stop offset="0" class="cc-glow-in"/><stop offset="1" class="cc-glow-out"/></radialGradient>
<g id="cc-world">${land()}</g></defs>
<ellipse class="cc-map-glow" cx="${((a.x+b.x)/2).toFixed(1)}" cy="${(peak.y+60).toFixed(1)}" rx="330" ry="150" fill="url(#cc-glow)"/>
<g class="cc-world"><use href="#cc-world" transform="translate(-500 0)"/><use href="#cc-world" transform="translate(500 0)"/></g>
<g class="cc-graticule">${Array.from({length:11},(_,i)=>`<line x1="${(i+1)*1000/12-95}" x2="${(i+1)*1000/12-95}" y1="32" y2="414"/>`).join('')}${[0,23.44,-23.44].map(lat=>`<line x1="-95" x2="905" y1="${project(0,lat).y}" y2="${project(0,lat).y}"/>`).join('')}</g>
<g data-global-dots></g>
<path class="cc-arc-shadow" d="${arc}"/><path class="cc-arc" id="cc-arc" d="${arc}" pathLength="1"/>
<circle class="cc-pulse" r="3"><animateMotion dur="5.5s" repeatCount="indefinite" begin="1.8s" rotate="auto"><mpath href="#cc-arc"/></animateMotion></circle>
${node('IDN',a,'l')}${node('USA',b,'r')}
<g class="cc-arc-tag" transform="translate(${peak.x} ${(peak.y+44).toFixed(1)})"><rect class="cc-arc-chip" x="-74" y="-18" width="148" height="38" rx="7"/><text class="cc-arc-label" y="-1" text-anchor="middle" data-cc-fx>USD/IDR</text><text class="cc-arc-date" y="13" text-anchor="middle" data-cc-fx-date> </text></g>
</svg>`;
}

// One headline tile: the last close, the session change and the last 32 closes as bars.
export function tileBars(history,count=32){
 const c=closes(history).slice(-count);if(c.length<2)return null;
 const values=c.map(r=>r.close),min=Math.min(...values),max=Math.max(...values),span=max-min||1;
 return {bars:c.map((r,i)=>({date:r.date,close:r.close,h:Number((0.18+0.82*(r.close-min)/span).toFixed(3)),up:i===0?null:r.close>=c[i-1].close})),first:c[0],last:c.at(-1),min,max};
}
export function tileBarsSvg(series,{width=128,height=30}={}){
 if(!series)return '';
 const n=series.bars.length,gap=1.4,w=(width-gap*(n-1))/n;
 return `<svg class="cc-bars" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-hidden="true">${series.bars.map((b,i)=>{const bh=Math.max(1.5,b.h*height);return `<rect class="${b.up===null?'flat':b.up?'up':'dn'}" x="${(i*(w+gap)).toFixed(2)}" y="${(height-bh).toFixed(2)}" width="${w.toFixed(2)}" height="${bh.toFixed(2)}"/>`;}).join('')}</svg>`;
}

// Session matrix: one cell per completed IHSG session, rising or falling against the session before.
export function sessionMatrix(history,count=64){
 const c=closes(history);if(c.length<2)return null;
 const take=c.slice(-(count+1)),cells=take.slice(1).map((r,i)=>({date:r.date,close:r.close,move:(r.close/take[i].close-1)*100}));
 const up=cells.filter(x=>x.move>0).length,down=cells.filter(x=>x.move<0).length;
 const best=cells.reduce((a,b)=>b.move>a.move?b:a),worst=cells.reduce((a,b)=>b.move<a.move?b:a);
 return {cells,up,down,flat:cells.length-up-down,first:cells[0],last:cells.at(-1),best,worst,complete:cells.length===count};
}

// Label points use the widest interior interval across the largest Natural Earth polygon.
// They indicate country coverage, never a city, trade route or capital flow.
export function coverageNodes(countries){
 const result=[];
 for(const {id,d} of MAP_COUNTRIES){
  const country=countries?.[id],gdp=country?.gdp;
  if(!country?.name||!Number.isFinite(gdp?.v)||!gdp.per||!gdp.src)continue;
  const rings=d.split('M').filter(Boolean).map(r=>r.trim().replace(/Z$/,'').split('L').map(pair=>pair.split(',').map(Number)));
  let largest=0,ring;
  for(const points of rings){
   const area=Math.abs(points.reduce((sum,[x,y],i)=>{
    const [a,b]=points[(i+1)%points.length];return sum+x*b-y*a;
   },0));
   if(area>largest){largest=area;ring=points;}
  }
  if(!ring)continue;
  const ys=ring.map(p=>p[1]),min=Math.min(...ys),max=Math.max(...ys);
  let width=0,point;
  for(const fraction of [.5,.4,.6,.3,.7]){
   const y=min+(max-min)*fraction,xs=[];
   ring.forEach(([x1,y1],i)=>{
    const [x2,y2]=ring[(i+1)%ring.length];
    if((y1>y)!==(y2>y))xs.push(x1+(y-y1)*(x2-x1)/(y2-y1));
   });
   xs.sort((a,b)=>a-b);
   for(let i=1;i<xs.length;i+=2)if(xs[i]-xs[i-1]>width){
    width=xs[i]-xs[i-1];
    const x=(xs[i]+xs[i-1])/2-500;
    point={x:x<MAP_VIEW.x?x+1000:x,y};
   }
  }
  if(point)result.push({id,name:country.name,...point,gdp});
 }
 return result.sort((a,b)=>a.name.localeCompare(b.name,'en'));
}
