import assert from 'node:assert/strict';
export async function run(original,base='http://127.0.0.1:4175/office/'){
 const p=await original.context().browser().newPage({reducedMotion:'reduce'});
 const checks=[],errors=[];
 p.setDefaultTimeout(15000);
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 const check=(label,ok)=>{assert.ok(ok,label);checks.push(label)};
 try{
  await p.goto(base+'#quant/section/simulators');
  const s=p.locator('.sim'),chart=s.locator('[data-plot]'),output=chart.locator('output');
  await s.locator('[data-sim=risk]').click();
  for(const market of ['US','IDX']){
   if(market==='IDX')await s.locator('[data-exchange]').selectOption('IDX');
   const rows=s.locator('[data-periods] button');
   await rows.nth(1).waitFor();
   const overlay=s.locator('[name=overlay]');
   check(market+' same-window benchmark',await chart.locator('polyline').count()===2&&/Equal weight/.test(await output.innerText()));
   await overlay.uncheck();
   check(market+' comparison can be hidden',await chart.locator('polyline').count()===1);
   await overlay.check();
   check(market+' tail sample',/lowest 12 of 232/.test(await s.locator('.sim-periods').innerText()));
   check(market+' worst selected',await rows.first().getAttribute('aria-pressed')==='true');
   await rows.nth(1).click();
   check(market+' window linked',await rows.nth(1).locator('span').textContent()===await s.locator('[data-impact] p').first().textContent());
   check(market+' selected receives focus',await rows.nth(1).evaluate(e=>e===document.activeElement&&e.getAttribute('aria-pressed')==='true'));
   const panel=s.locator('.sim-depth'),firstLoss=panel.locator('details').first();
   check(market+' full-sample drawdown matches peak-to-trough metric',await firstLoss.locator('strong').innerText()===await s.locator('[data-stats] strong').nth(1).innerText());
   await firstLoss.locator('summary').press('Enter');
   check(market+' keyboard collapse',!await firstLoss.locator('p').isVisible());
   await firstLoss.locator('summary').press('Enter');
   check(market+' recovery disclosure',await firstLoss.locator('p').isVisible()&&/sessions since peak/.test(await firstLoss.innerText()));
   await chart.press('Home');
   const first=await output.textContent();
   await chart.press('ArrowRight');
   check(market+' keyboard chart',first!==await output.textContent());
   await chart.press('ArrowLeft');
   check(market+' previous session',first===await output.textContent());
   await chart.press('End');
   check(market+' last session',first!==await output.textContent());
   await s.locator('[name=stride]').selectOption('5');
   check(market+' rolling sample updates',(await s.locator('.sim-periods p').first().innerText()).includes('of 248 '));
   for(const theme of ['light','dark']){
    if(await p.locator('html').getAttribute('data-theme')!==theme)await p.locator('#theme-toggle').click();
    for(const width of [1440,1024,768,390,320]){
     await p.setViewportSize({width,height:920});
     check(market+' '+theme+' '+width,await rows.first().evaluate(el=>document.documentElement.scrollWidth<=innerWidth&&el.scrollWidth<=el.clientWidth+1));
    }
   }
  }
  assert.deepEqual(errors,[]);
  return {checks};
 }finally{await p.close()}
}
