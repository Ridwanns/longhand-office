import assert from 'node:assert/strict';

export async function run(original,base='http://127.0.0.1:4175/office/'){
 const checks=[],errors=[];
 for(const width of [1360,390,320]){
  const touch=width<600;
  const p=await original.context().browser().newPage({viewport:{width,height:900},hasTouch:touch,
   reducedMotion:touch?'reduce':'no-preference',colorScheme:width===320?'light':'dark'});
  p.setDefaultTimeout(12000);
  p.on('pageerror',e=>errors.push(e.message));
  const q=s=>p.locator(s),go=async(key,sel)=>{await p.goto(base+'#market/'+key);await q(sel).first().waitFor()};
  const check=(name,condition)=>{assert.ok(condition,width+' '+name);checks.push(name)};
  const fit=async name=>check(name,await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  const tabsFit=async name=>check(name,await q('.obs-surface>.obs-pills').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  const activate=el=>touch?el.tap():el.click();
  try{
   await p.goto(base);await q('#office-explore').waitFor();
   await go('brief','.brief-list button');
   const session=q('.session-nav select'),buttons=q('.brief-list button'),plot=q('.brief-layout .obs-canvas input');
   const latest=await session.inputValue();
   check('Next session boundary',await q('[data-next-day]').isDisabled());
   check('No future session',await q('.brief-list svg').count()===6);
   for(let i=0;i<6;i++){
    await activate(buttons.nth(i));
    const label=await buttons.nth(i).locator('span').first().textContent();
    check('Indicator '+i,(await q('.brief-layout .obs-chart .obs-caption').first().innerText()).includes(label));
    check('One indicator',await q('.brief-list button[aria-pressed=true]').count()===1);
   }
   if(touch)await q('.brief-picker select').selectOption('3');else await buttons.nth(3).click();
   await activate(q('[data-prev-day]'));
   check('Previous session',await session.inputValue()<latest);
   check('Retain indicator',await buttons.nth(3).getAttribute('aria-pressed')==='true');
   await plot.press('Home');
   const day=(await plot.getAttribute('aria-valuetext')).slice(0,10);
   check('Date alignment',(await q('.brief-caption').innerText()).includes(day));
   check('Row marker',await q('.brief-list .located').count()>0);
   await plot.press('End');
   check('Change restored',!(await q('.brief-list .located').count()));
   await activate(q('[data-next-day]'));check('Back to latest',await session.inputValue()===latest);
   await session.selectOption({index:await session.locator('option').count()-1});
   check('Previous session boundary',await q('[data-prev-day]').isDisabled());
   await fit('Daily note fits');
   await go('cycle','.cycle-track input');await tabsFit('Cycle tabs fit');
   const slider=q('.cycle-track input'),pin=q('[data-cycle-pin]'),latestShared=q('[data-cycle-latest]');
   const initial=await slider.inputValue();
   await slider.press('Home');
   await activate(pin);check('Reference set',await pin.getAttribute('aria-pressed')==='true');
   await activate(latestShared);
   check('Latest shared',await slider.inputValue()===initial);
   check('Visible reference points',await q('.cycle-base:visible').count()>=5);
   check('All series aligned',await q('.cycle-point:visible').count()===6);
   check('Percentage point unit',(await q('.cycle-slice>div span').first().textContent()).includes('pp'));
   await q('[data-option="3Y"]').click();
   check('Reference outside range',await q('.cycle-base:visible').count()===0&&await pin.getAttribute('aria-pressed')==='true');
   await activate(pin);check('Clear reference',await q('.cycle-slice>div span:visible').count()===0);
   await fit('Cycle fits');
   await go('filings','.filing-compare select');await tabsFit('Filing tabs fit');
   const rows=await p.evaluate(async()=> (await (await fetch('data/sec-fundamentals.json')).json()).records.filter(r=>r.annual?.facts?.length));
   const picker=q('.filing-compare select'),bars=q('.filing-bars button');
   for(const row of rows){
    await activate(q('[data-option="'+row.ticker+'"]'));
    const peers=await picker.locator('option').allTextContents();
    check('No self-comparison '+row.ticker,!peers.includes(row.ticker)&&peers.length===rows.length-1);
    for(const peer of rows.filter(r=>r!==row)){
     await picker.selectOption(peer.ticker);
     const facts=r=>r.annual.facts.filter(f=>f.unit==='USD'&&Number.isFinite(f.value));
     const matches=facts(row).filter(f=>facts(peer).some(g=>g.key===f.key));
     const keys=await bars.evaluateAll(items=>items.map(e=>e.dataset.fact));
     check(row.ticker+' vs '+peer.ticker,JSON.stringify(keys)===JSON.stringify(matches.map(f=>f.key)));
    }
   }
   await activate(bars.first());
   check('Read difference',(await q('.filing-compare output').innerText()).includes('minus'));
   check('SEC link',(await q('.filing-view a').first().getAttribute('href')).startsWith('https://www.sec.gov/Archives/'));
   await fit('Filings fit');
   await go('crypto','.obs-surface [data-option="Compare"]');
   await q('[data-option="Compare"]').click();
   await tabsFit('Crypto tabs fit');
   await fit('Crypto fits');
   for(const name of ['Derivatives','Stablecoins','DeFi']){
    await activate(q('[data-option="'+name+'"]'));
    const table=q('.obs-table');
    await table.locator('td').first().waitFor();
    check('All columns visible '+name,await table.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    check('Field labels '+name,await table.locator('tbody tr').first().evaluate(el=>[...el.cells].every(cell=>!!cell.dataset.fieldName)));
    if(name==='Derivatives'){
     const rates=await p.evaluate(async()=> (await (await fetch('observations-crypto.json')).json()).deriv.map(x=>x.rate));
     const shown=await table.locator('[data-field-name="Funding"]').allTextContents();
     check('Funding precision',rates.length===shown.length&&rates.every((rate,i)=>{
      if(!Number.isFinite(rate))return shown[i]==='—';
      const value=Number(shown[i].replaceAll(',','').replace('%',''));
      return Math.abs(value-rate)<=Math.abs(rate)*.000501;
     }));
     await q('.rank-legend select').selectOption({label:'Funding'});
     const highest=rates.indexOf(Math.max(...rates.filter(Number.isFinite)));
     const top=shown[highest].replace(/^\+/,'');
     check('Ranking matches table',await q('.rank-track button strong').first().textContent()===top);
     check('Funding detail matches table',(await q('.rank-figure output').textContent()).includes('Funding  '+top));
     await fit('Funding fits');
    }
   }
   await activate(q('[data-option="Bitcoin network"]'));
   const bytes=q('.chain-study input');
   const first=await q('.chain-study svg g').first().elementHandle();
   await bytes.press('End');
   check('Blocks retained',await q('.chain-study svg').evaluate((el,n)=>el.firstElementChild===n&&el.lastElementChild.getAttribute('opacity')==='1',first));
   await bytes.press('Home');
   check('Blocks fade',await q('.chain-study svg g').last().getAttribute('opacity')==='0.1');
  }finally{await p.close()}
 }
 assert.deepEqual(errors,[]);
 return {checks};
}
