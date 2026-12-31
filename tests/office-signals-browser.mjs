import assert from 'node:assert/strict';
import {attentionOn} from '../observation-model.js';

export async function run(original,base='http://127.0.0.1:4175/office/'){
 const checks=[],browser=original.context().browser();
 for(const width of [1360,390,320]){
  const p=await browser.newPage({viewport:{width,height:880},hasTouch:width<600,reducedMotion:width===320?'reduce':'no-preference'});
  p.setDefaultTimeout(15000);
  const q=s=>p.locator(s),check=(label,ok)=>{assert.ok(ok,width+' '+label);checks.push(label)};
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(light=>{
   if(light)localStorage.setItem('longhand-office.theme','light');
   window.violations=[];
   document.addEventListener('securitypolicyviolation',e=>window.violations.push(e.violatedDirective));
  },width===390);
  try{
   await p.goto(base);
   await q('#office-sky.sky-lit').waitFor();
   check('One shared light asset',await p.evaluate(()=>{
    const resources=performance.getEntriesByType('resource').filter(x=>x.name.includes('office-sunrise.webp'));
    return resources.length===1&&resources[0].encodedBodySize>0&&getComputedStyle(document.querySelector('.lh-horizon .lh-sunrise')).backgroundImage.includes('office-sunrise.webp');
   }));
   check('Chart geometry after reveal',await q('[data-desk-curve] svg').evaluate(async el=>{
    el.scrollIntoView({block:'center',behavior:'instant'});
    const box=el.parentElement;
    for(let i=0;i<50;i++){
     await new Promise(requestAnimationFrame);
     if(Math.abs(box.firstElementChild.viewBox.baseVal.width-Math.max(260,box.clientWidth))<4)return true;
    }
    return false;
   }));
   await p.goto(base+'#market/attention');
   await q('.topic-plot input').waitFor();
   const data=await (await p.request.get(base+'observations-attention.json')).json();
   const read=q('.topic-plot input'),date=q('.attention-date'),picker=q('.topic-feature select');
   const btc=data.rows.find(r=>r.name==='Bitcoin');
   await picker.selectOption('Bitcoin');
   await read.press('Home');
   check('No invented mean for first day',await date.textContent()===btc.series[0][0]&&await q('.topic-rank .obs-caption span').textContent()==='Most viewed');
   await read.press('End');
   const latest=btc.series.at(-1),info=attentionOn(btc.series,latest[0]);
   check('Reported count',await q('.topic-reading b').textContent()===latest[1].toLocaleString('en-US')+' views');
   check('Prior 28 days',Number.parseFloat(await q('.topic-reading span').textContent())===Number(((info.ratio-1)*100).toFixed(1)));
   check('Mean begins after first 28 days',await q('.topic-mean').evaluate(el=>Number(el.getAttribute('d').match(/^M([.0-9]+)/)[1]))===Number((28000/(btc.series.length-1)).toFixed(1)));
   const rank=q('.obs-leaders button:visible').first();
   const topic=await rank.locator('span').textContent();
   await rank.click();
   check('Select a ranked topic',await picker.inputValue()===topic);
   await q('[data-peak]').click();
   const series=data.rows.find(r=>r.name===topic).series;
   check('Peak matches daily observation',await date.textContent()===series.find(v=>v[1]===Math.max(...series.map(r=>r[1])))[0]);
   await q('[data-last]').click();
   const choose=q('.topic-row [data-topic]').nth(1);
   if(width<600)await choose.tap();else await choose.click();
   check('Select from sparklines',await picker.inputValue()===data.rows[1].name);
   await q('.obs-filter input[type=search]').fill('not a real topic');
   check('No result does not leave stale chart',await q('.topic-feature').isHidden()&&await q('.topic-row').count()===0);
   await q('.obs-filter input[type=search]').fill('');
   check('All series return',await q('.topic-row').count()===data.rows.length);
   check('No overflow in attention',await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await p.goto(base+'#market/insiders');
   const sales=q('g[data-role="Officer"][data-side="Sales"]');
   await sales.waitFor();
   const transactions=(await (await p.request.get(base+'observations-insiders.json')).json()).rows.flatMap(r=>r.trades.map(t=>({...t,sym:r.sym})));
   const count=async()=>Number(await q('.obs-totals b').nth(3).textContent());
   check('All reported trades',await count()===transactions.length);
   await sales.press('Enter');
   const subset=transactions.filter(t=>t.role==='Officer'&&t.flow<0);
   check('Flow filters issuer rows',await count()===subset.length&&await q('[data-sym]').count()===new Set(subset.map(t=>t.sym)).size);
   const first=q('[data-sym]').first(),sym=await first.getAttribute('data-sym');
   await first.click();
   const days=q('.trade-days button'),ledger=q('.obs-transactions .obs-simple');
   const issuer=subset.filter(t=>t.sym===sym);
   check('Date bars match active issuer',await days.count()===new Set(issuer.map(t=>t.day)).size);
   const day=await days.last().getAttribute('data-trade-day');
   await days.last().press('Enter');
   check('Trade date filters ledger',await ledger.count()===issuer.filter(t=>t.day===day).length&&await ledger.evaluateAll((rows,d)=>rows.every(r=>r.textContent.includes(d)),day));
   await days.last().press('Home');
   check('Bar navigation',await days.first().evaluate(el=>el===document.activeElement));
   await days.first().press('Escape');
   check('Ledger reset',await ledger.count()===issuer.length);
   await q('[data-clear-flow]').click();
   check('Flow reset',await count()===transactions.length);
   const roles=q('[aria-label="Insider flow"]');
   const lastFlow=await roles.locator('option').last().getAttribute('value');
   await roles.selectOption(lastFlow);
   check('Smallest flows can be selected without hitting the line',await q('.obs-money g[aria-pressed=true]').getAttribute('data-flow')===lastFlow);
   await roles.selectOption('');
   check('All roles restores the sample',await count()===transactions.length);
   await q('.obs-filter input').fill('zzzzzz');
   check('Empty ledger',await count()===0&&await q('.trade-days').count()===0);
   await q('.obs-filter input').fill('AAPL');
   check('Filter recovers',await q('[data-sym]').count()===1);
   check('No overflow in insiders',await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   for(const desk of ['power','currencies','history']){
    await p.goto(base+'#market/'+desk);
    const svg=q('.plot-window svg.obs-line').first();
    await svg.waitFor();
    const node=await svg.elementHandle(),path=await svg.locator('path').last().getAttribute('d');
    await q('.obs-chart [data-range]').first().click();
    await q('.range-grip').first().press('ArrowLeft');
    await p.waitForFunction(prev=>document.querySelector('.plot-window svg.obs-line path:last-child')?.getAttribute('d')!==prev,path);
    check('Persistent chart while panning '+desk,await node.evaluate(el=>el.isConnected&&getComputedStyle(el).clipPath==='none'));
   }
   check('No CSP or script errors '+errors.join(' '),!errors.length&&!(await p.evaluate(()=>window.violations)).length);
  }finally{await p.close()}
 }
 return {checks};
}
