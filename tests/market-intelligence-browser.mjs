import assert from 'node:assert/strict';
import {chooseLab} from './choose-lab.mjs';

export async function run(page,base){
 const checks=[],errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const check=(ok,name)=>{assert.ok(ok,name);checks.push(name);};
 for(const [market,ticker,benchmark] of [['US','AAPL','S&P 500'],['IDX','BBCA','IDX Composite']]){
  await page.setViewportSize({width:1440,height:950});
  await page.goto(base+'#quant/view/overview');
  await page.locator('#automatic-ticker').fill(market+':'+ticker);
  await page.locator('#ticker-form').evaluate(f=>f.requestSubmit());
  await page.locator('[data-model-view=scenarios]').waitFor({state:'attached',timeout:90000});
  const panel=page.locator('.market-intelligence');
  await panel.locator('.mi-plot').waitFor({timeout:20000});
  const text=await panel.innerText();
  for(const term of [ticker,benchmark,'Market breadth','Trailing P/E','Market median','Real GDP growth','CPI inflation']){
   check(text.includes(term),ticker+' shows '+term);
  }
  for(const h of [5,60,20]){
   await panel.locator('[data-mi-window="'+h+'"]').click();
   const plot=panel.locator('.mi-plot');
   check(await plot.getAttribute('aria-valuemax')===String(h),ticker+' uses '+h+' sessions');
   await plot.press('Home');
   check(await panel.locator('[data-stock]').innerText()==='0.00%',ticker+' starts at zero');
   await plot.press('ArrowRight');
   check(await plot.getAttribute('aria-valuenow')==='1',ticker+' keyboard inspection');
   await plot.press('End');
   const value=await page.evaluate(n=>{
    const rows=document.querySelector('#ticker-output')._study.series.rows;
    return 100*(rows.at(-1).price/rows.at(-n-1).price-1);
   },h);
   const observed=parseFloat(await panel.locator('[data-stock]').innerText());
   check(Math.abs(value-observed)<.0051,ticker+' cumulative return checked for '+h);
  }
  await panel.locator('summary').click();
  check((await panel.innerText()).includes('sentiment proxy'),ticker+' explains coverage');
  for(const theme of ['light','dark']){
   await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);
   for(const width of [1440,768,390,320]){
    await page.setViewportSize({width,height:940});
    await panel.locator('[data-mi-window="5"]').click();
    await panel.locator('[data-mi-window="20"]').click();
    check(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1),ticker+' fits '+theme+' '+width);
   }
  }
  await page.setViewportSize({width:1440,height:950});
  await chooseLab(page,'validation');
  const archive=page.locator('#prediction-archive');
  await archive.locator('.accountability-panel').waitFor();
  const local=await page.evaluate(async()=>{
   const res=await fetch('./data/ensemble-review.json');
   if(res.status!==200||!res.headers.get('Content-Type')?.includes('json'))return null;
   return res.json();
  });
  if(local){
   const wave=archive.locator('.local-wave');
   await wave.waitFor();
   const marketText=await wave.innerText();
   for(const g of local.groups){
    check(marketText.includes(g.market),g.market+' aggregate review');
    for(const w of g.windows)check(marketText.includes(w.pending.toLocaleString('en-US')+' pending'),g.market+' pending count '+w.h);
   }
   await page.setViewportSize({width:320,height:930});
   check(await wave.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Market review fits mobile');
   await page.setViewportSize({width:1440,height:950});
  }
  const result=await page.evaluate(()=>({provider:document.querySelector('#quant-run')._run?.dataset?.metadata?.provider,
   status:document.querySelector('#prediction-status').textContent,eligible:!document.querySelector('[data-register-predictions]').disabled}));
  if(result.eligible){
   check(result.provider==='yahoo',ticker+' is a published Yahoo run');
   await page.locator('[data-register-predictions]').click();
   await archive.locator('.accountability-cohort').filter({hasText:'Ensemble v1'}).first().waitFor();
   const cohorts=archive.locator('.accountability-cohort').filter({hasText:market+' · adjusted'}).filter({hasText:'Ensemble v1'});
   check(await cohorts.count()===2,ticker+' retains two cohorts after repeated registration');
   check(await cohorts.locator('table').count()===0&&await cohorts.locator('.accountability-waiting').count()===2,ticker+' does not rank pending outcomes');
   const audit=await page.evaluate(async()=>{
    const version=document.querySelector('meta[name=office-macro-assets]')?.content;
    const {exportCompleteBackup,validateCompleteBundle}=await import('./complete-backup.js'+(version?'?office='+version:''));
    const backup=await exportCompleteBackup();
    const record=backup.predictions.find(p=>p.forwardFit);
    if(!record)return false;
    await validateCompleteBundle(backup);
    record.forecasts.find(f=>f.name==='Ensemble').logReturn+=.01;
    try{await validateCompleteBundle(backup);}catch{return true;}
    return false;
   });
   check(audit,ticker+' backup recomputes the frozen fit and rejects altered Ensemble values');
  }else check(!!result.status,ticker+' explains ineligible timing');
  await chooseLab(page,'overview');
  await panel.locator('.mi-browse').click();
  const scan=page.locator('#lab-intelligence .scan-detail h3');
  await scan.waitFor({timeout:90000});
  check(await scan.innerText()===ticker,ticker+' passes from instrument brief to market scan');
  await page.goto('about:blank');
 }
 assert.deepEqual(errors,[]);
 return {checks,errors};
}
