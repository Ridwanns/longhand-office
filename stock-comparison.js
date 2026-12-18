import {listTickerStudies} from './ticker-storage.js';
import {savedAutoValuations} from './auto-valuation-ui.js';
import {compareTickerStudies} from './investment-brief.js';
import {dataBadge} from './data-status.js';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=n=>Number.isFinite(n)?new Intl.NumberFormat('en-GB',{maximumFractionDigits:3}).format(n):'Unavailable',pct=n=>Number.isFinite(n)?num(n*100)+'%':'Unavailable';
let rows=[],valuations=[],ticket=0;
export function comparisonSection(){return '<section id="stock-comparison" class="brief-section"><p class="eyebrow">SAVED STUDIES</p><h2>Compare stocks</h2><p>Compare 2–4 studies on shared dates within each market and currency. Missing values stay blank.</p><button type="button" class="secondary" data-comparison-refresh>Load studies</button><form id="comparison-form"><fieldset><legend>Stocks</legend><div data-comparison-choices>Reading saved studies…</div></fieldset><button type="submit" class="primary" disabled>Compare</button><p role="status" data-comparison-status></p></form><div data-comparison-output></div></section>';}
function updateComparison(form){
 const count=form.querySelectorAll('[name=study]:checked').length;
 form.querySelector('[type=submit]').disabled=count<2||count>4;
 form.querySelector('[data-comparison-status]').textContent=count>4?'Select at most four studies.':count===1?'Select at least one more study.':'';
}
document.addEventListener('change',e=>{
 if(e.target.matches('#comparison-form [name=study]'))updateComparison(e.target.form);
});
export async function mountComparison(){const el=document.querySelector('[data-comparison-choices]');if(!el)return;const own=++ticket;try{const [studies,vs]=await Promise.all([listTickerStudies(),savedAutoValuations()]);if(!el.isConnected||ticket!==own)return;const unique=new Map();for(const s of [...studies].sort((a,b)=>b.savedAt.localeCompare(a.savedAt))){const key=s.instrument.market+':'+s.instrument.ticker;if(!unique.has(key))unique.set(key,s);}rows=[...unique.values()];valuations=vs;el.innerHTML=rows.length?rows.map(s=>'<label class="check-label"><input type="checkbox" name="study" value="'+s.id+'"><span>'+esc(s.instrument.market+' · '+s.instrument.ticker)+'<small> '+esc(s.instrument.currency)+' · retained '+esc(s.savedAt.slice(0,10))+'</small></span></label>').join(''):'<p>No saved studies yet. Analyse two instruments to compare them.</p>';}catch(e){if(el.isConnected)el.textContent='Saved studies unavailable: '+e.message;}finally{if(el.isConnected&&own===ticket)updateComparison(el.closest('form'));}}
document.addEventListener('click',e=>{if(e.target.closest('[data-comparison-refresh]'))mountComparison();});
document.addEventListener('submit',e=>{if(e.target.id!=='comparison-form')return;e.preventDefault();const out=document.querySelector('[data-comparison-output]'),status=document.querySelector('[data-comparison-status]');out.replaceChildren();try{const ids=new FormData(e.target).getAll('study'),selected=ids.map(id=>rows.find(s=>s.id===id));if(selected.some(s=>!s))throw Error('Load studies again.');const groups=compareTickerStudies(selected);out.innerHTML=groups.map(g=>'<h3>'+esc(g.group)+'</h3><p class="quiet-note">'+(g.reason?'Common risk comparison unavailable: '+esc(g.reason):g.observations+' common source prices · '+g.firstDate+' → '+g.lastDate+'. Annualization assumes daily observed returns (252).')+'</p><div class="table-wrap" tabindex="0" role="region" aria-label="Retained stock comparison"><table><thead><tr><th scope="col">Instrument</th><th scope="col">Source price / date</th><th scope="col">Common-window volatility</th><th scope="col">Common-window drawdown</th><th scope="col">Recorded earnings yield / price date</th></tr></thead><tbody>'+g.rows.map(({study:s,risk:r})=>{const i=s.instrument,v=valuations.filter(v=>v.fundamental.market===i.market&&v.fundamental.ticker===i.ticker).sort((a,b)=>b.createdAt.localeCompare(a.createdAt))[0];return '<tr><th scope="row">'+esc(i.ticker)+'</th><td>'+num(s.quote?.price)+' '+esc(i.currency)+'<small>'+esc(s.quote?.marketDate||s.quote?.date||'No price')+'</small>'+dataBadge({available:!!s.quote,observedAt:s.quote?.timestamp||s.quote?.date})+'</td><td>'+pct(r?.annualizedVolatility)+'</td><td>'+pct(r?.hypotheticalMaxDrawdown)+'</td><td>'+pct(v?.result.earningsYield)+'<small>'+esc(v?.quote.marketDate||'No compatible valuation')+'</small></td></tr>';}).join('')+'</tbody></table></div>').join('')+'<p class="quiet-note">Markets/currencies remain separate. Source prices and earnings yields can have different observation dates. No cheapest-stock ranking is inferred. Risk is historical, with no supplied risk-free rate. Clearing the selection does not delete studies.</p>';// Carry the actual column titles into the narrow layout, keeping one set of values.
for(const table of out.querySelectorAll('table')){
 const headings=table.tHead.rows[0].cells;
 for(const row of table.tBodies[0].rows){
  for(const cell of row.querySelectorAll('td')){
   const title=document.createElement('span');
   title.className='comparison-mobile-label';
   title.setAttribute('aria-hidden','true');
   title.textContent=headings[cell.cellIndex].textContent;
   const value=document.createElement('div');
   value.className='comparison-value';
   value.append(...cell.childNodes);
   cell.append(title,value);
  }
 }
}
status.textContent='Compared '+selected.length+' retained instruments without fetching prices or running models.';}catch(err){status.textContent=err.message;}});
