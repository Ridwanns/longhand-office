import {chooseLab} from './choose-lab.mjs';
export async function run(original,base='http://127.0.0.1:4175/office/'){
 const browser=original.context().browser(),c=await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:'reduce'}),p=await c.newPage(),checks=[],errors=[];p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message));const check=(name,ok)=>{if(!ok)throw Error(name);checks.push({name,passed:true});};
 const view=async name=>{await chooseLab(p,name);};
 try{await p.goto(base+'#quant');await p.locator('#automatic-ticker').fill('AAPL');await p.locator('#ticker-form').evaluate(f=>f.requestSubmit());await p.waitForFunction(()=>document.querySelector('#advanced-status')?.textContent.includes('saved on this browser'),null,{timeout:120000});
 const before=await p.locator('#quant-run').evaluate(e=>JSON.stringify(e._run)),source=await p.locator('#ticker-output').evaluate(e=>e._study);
 check('Overview has one visible instrument price/risk surface in both detail modes',!await p.locator('#ticker-output').isVisible()&&await p.locator('#ticker-summary').isVisible());
 await p.locator('[data-desk-mode=advanced]').click();check('Advanced detail mode does not duplicate the instrument card',!await p.locator('#ticker-output').isVisible()&&await p.locator('#ticker-summary').isVisible());
 await p.waitForFunction(()=>!document.querySelector('[data-official-summary]')?.textContent.includes('Reading annual'));
 const annual=await p.locator('[data-summary-body]').evaluate(e=>e._brief.officialFacts?.annual);
 if(annual){
  check('Four important annual financial metrics are visible without a disclosure',await p.locator('[data-official-summary]').isVisible()&&await p.locator('.annual-facts-grid>div:visible').count()===4);
  check('Annual period is explicit and underlying original values are preserved',await p.locator('.annual-facts-period').innerText().then(t=>t.includes(annual.start)&&t.includes(annual.end))&&await p.locator('[data-official-facts]').textContent().then(t=>annual.facts.filter(x=>x.value!==null).every(x=>t.includes(new Intl.NumberFormat('en-GB',{maximumFractionDigits:4}).format(x.value)))));
 }else check('Missing official annual evidence is visible without opening a panel and is never fabricated',await p.locator('[data-official-summary]').isVisible()&&await p.locator('[data-official-summary]').innerText().then(t=>t.includes('unavailable'))&&await p.locator('.annual-facts-grid').count()===0);
 check('Visible price change uses the provider percent unit without multiplying it again',!source.quote?.change||await p.locator('#ticker-summary .summary-values').first().innerText().then(t=>t.includes(new Intl.NumberFormat('en-GB',{maximumFractionDigits:3}).format(source.quote.change.percent)+'%')));
 check('One thesis action is shown in the overview',!await p.locator('[data-lab-use-current]').isVisible()&&await p.locator('[data-start-investment-flow]').isVisible());
 await view('models');check('Successful model status is not repeated as a ready banner and launch paragraph',!await p.locator('#quant-run-notice').isVisible()&&await p.locator('#quant-launch-status').textContent()==='');
 check('Both forecast horizons and the two simulation plots are visible without opening an archive',await p.locator('.core-forecast-grid article:visible').count()===2&&await p.locator('#advanced-view-output svg[role=img]:visible').count()===2&&!await p.locator('.advanced-core-audit').evaluate(e=>e.open));
 await p.waitForTimeout(250);
 check('Both simulation canvases use compact matching heights when their hidden tab opens',await p.locator('#advanced-view-output .scientific-plot>svg').evaluateAll(es=>es.length===2&&es.every(e=>e.getBoundingClientRect().height<340)&&Math.abs(es[0].getBoundingClientRect().height-es[1].getBoundingClientRect().height)<12));
 check('Core forecasts sit immediately after the assessment and before the scenario controls',await p.locator('.core-forecast-summary').evaluate(e=>e.previousElementSibling?.classList.contains('advanced-brief')&&e.nextElementSibling?.getAttribute('for')==='advanced-view'));
 check('Model identity does not inherit a large page header',await p.locator('.advanced-study-asset').evaluate(e=>e.getBoundingClientRect().height<50));
 const forecasts=await p.locator('#quant-run').evaluate(e=>e._run.results.forecasts);
 check('Forecast display preserves the saved model arrays and mathematically consistent implied returns',forecasts.every(f=>f.models.every(m=>Math.abs(Math.expm1(m.prediction)-m.priceReturn)<1e-10))&&await p.locator('.core-forecast-grid tbody tr').count()===forecasts.reduce((n,f)=>n+f.models.length,0));
 check('Core study retains its own ticker and cutoff identity',await p.locator('.core-forecast-summary').innerText().then(t=>t.includes(source.instrument.ticker)&&t.includes('History through')));
 const forecastPanel=p.locator('#forecast-panel'),surface=forecastPanel.locator('.fp-surface');
 const readout=forecastPanel.locator('.fp-readout');
 for(const h of [5,20]){
  const toggle=forecastPanel.locator('[data-fp-h="'+h+'"]');
  await toggle.click();
  check('Horizon switch keeps the next '+h+' sessions unscored',await toggle.getAttribute('aria-pressed')==='true'&&await readout.innerText().then(t=>t.includes('Next '+h)&&t.includes('Pending')));
  await surface.press('Home');
  check('First '+h+'-session result is inspectable with a keyboard',await surface.getAttribute('aria-valuenow')==='1'&&!await readout.innerText().then(t=>t.includes('Pending')));
  await surface.press('ArrowRight');
  check('One window per cursor step for '+h+' sessions',await surface.getAttribute('aria-valuenow')==='2');
  const selected=await readout.innerText();
  await forecastPanel.locator('[data-fp-range]').check();
  await forecastPanel.locator('[data-fp-view=probability]').click();
  check('Probability preserves the '+h+'-session date and hides the return range control',await readout.innerText()===selected&&!await forecastPanel.locator('[data-fp-range]').count());
  await forecastPanel.locator('[data-fp-view=return]').click();
  check('Returning to returns preserves the interval and window for '+h+' sessions',await readout.innerText()===selected&&await forecastPanel.locator('[data-fp-range]').isChecked());
  await forecastPanel.locator('[data-fp-range]').uncheck();
  await surface.press('End');
  check('Return and probability comparisons share the same '+h+'-session selection',await readout.innerText().then(t=>t.includes('Pending')&&t.includes('P(rise)'))&&await forecastPanel.locator('.fp-score').count()===3);
  await surface.click({position:{x:15,y:30}});
  check('Selecting a historical column shows an actual '+h+'-session outcome',!await readout.innerText().then(t=>t.includes('Pending')));
 }
 const [report]=await Promise.all([p.waitForEvent('download'),forecastPanel.locator('[data-fp-export]').click()]);
 check('Export identifies instrument, basis, horizon and actual source date',report.suggestedFilename().includes('US-AAPL-')&&report.suggestedFilename().endsWith('-20-'+JSON.parse(before).dataset.observations.at(-1).date+'.csv'));
 const candidates=p.locator('.core-forecast-grid [data-adaptive]');
 check('The experimental estimate, range and historical comparison appear for both horizons',await candidates.evaluateAll(es=>es.length===2&&es.every(el=>el.innerText.includes('Adaptive v1')&&el.innerText.includes('90% range')&&el.innerText.includes('RMSE'))));
 for(const h of [5,20]){
  const shrinkage=p.locator('[data-shrinkage="'+h+'"]');
  check('Shrinkage is separate from saved core forecasts at '+h+' sessions',await shrinkage.isVisible()&&await shrinkage.innerText().then(s=>s.includes('Shrinkage v1')&&s.includes('RMSE')&&!/NaN|Infinity/.test(s)));
  const candidate=p.locator('[data-adaptive="'+h+'"]');
  await candidate.locator('summary').click();
  check('Weight details for '+h+' sessions show every component and both baselines',await candidate.locator('dt:visible').count()===5&&await candidate.innerText().then(s=>s.includes('vs Zero')&&s.includes('vs Mean')));
 }
 await view('tools');check('One tool navigation remains and essential inputs open directly',!await p.locator('.atlas-tabs').isVisible()&&!await p.locator('.lab-precision').evaluate(el=>el.open)&&await p.locator('[data-wb-id]').isVisible()&&await p.locator('#atlas-form').isVisible());
 await p.locator('[data-lab-jump=research]').click();check('Choosing options and bonds reveals their inputs without another disclosure click',await p.locator('#research-form').isVisible());
 await p.locator('[data-lab-jump=calculator]').click();check('Returning to the calculator closes the secondary toolkit',await p.locator('#atlas-form').isVisible()&&!await p.locator('#research-form').isVisible());
 await view('saved');await p.locator('.saved-study-group').waitFor();const count=await p.locator('.saved-study-group').count();
 check('Retained records are grouped once per instrument while all original versions remain selectable',count===1&&await p.locator('[data-lab-artifact] option').count()>=3&&await p.locator('.saved-study-group [data-lab-open-kind]').count()===1&&await p.locator('.saved-study-group [data-lab-use-kind]').count()===1);
 const options=await p.locator('[data-lab-artifact] option').evaluateAll(es=>es.map(e=>e.value)),core=options.find(x=>x.startsWith('core|'));await p.locator('[data-lab-artifact]').selectOption(core);
 check('Changing a saved version points actions to that exact archive record',await p.locator('.saved-study-group [data-lab-open-kind]').getAttribute('data-lab-open-kind')==='core'&&await p.locator('.saved-study-group [data-lab-open-id]').getAttribute('data-lab-open-id')===core.split('|')[1]);
 await p.locator('.saved-study-group [data-lab-open-kind]').click();await p.locator('.core-forecast-summary').waitFor();check('Opening a retained core version restores it without altering the run',await p.locator('#quant-run').evaluate(e=>JSON.stringify(e._run))===before);
 for(const width of [1440,768,390,320]){await p.setViewportSize({width,height:1000});await p.waitForTimeout(150);check('Important model results remain visible and contained at '+width+'px',await p.locator('.core-forecast-summary').isVisible()&&await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
 await p.setViewportSize({width:1440,height:1000});await p.waitForTimeout(300);await p.screenshot({path:'validation/important-models-desktop.png',fullPage:true});
 await p.goto(base+'#market/macro/id/economy');await p.locator('.monitor-source-histories').waitFor();check('GDP and CPI histories are immediately visible without an accordion',await p.locator('.monitor-source-histories').evaluate(e=>e.tagName==='SECTION')&&await p.locator('.monitor-source-histories svg[data-macro-surface]:visible').count()===2);
 await p.goto(base+'#market/macro/id/outlook');await p.locator('.macro-outlook').waitFor();check('The forecast pair has one shared legend',await p.locator('.outlook-legend:visible').count()===1&&await p.locator('.outlook-chart:visible').count()===2);
 check('No browser errors',errors.length===0);return {checks,errors};
 }finally{await c.close();}
}
