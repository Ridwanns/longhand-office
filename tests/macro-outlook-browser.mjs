import {readFile} from 'node:fs/promises';
export async function run(original,base='http://127.0.0.1:4175/office/'){
 const browser=original.context().browser(),c=await browser.newContext({viewport:{width:1440,height:1050},reducedMotion:'reduce'}),p=await c.newPage(),checks=[],errors=[],requests=[];p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>requests.push({url:r.url(),method:r.method()}));const check=(name,ok)=>{if(!ok)throw Error(name);checks.push(name);};
 const sourceState=()=>p.evaluate(()=>{const e=document.querySelector('#macro-content');return JSON.stringify([e._macroContext,e._macroReleases,e._macroExtended,e._macroFeed,e._macroIndicators]);});
 try{
  await p.goto(base+'#market/macro/id/outlook');await p.locator('.macro-outlook').waitFor();await p.waitForTimeout(180);
  const before=await sourceState(),out=await p.locator('[data-macro-outlook]').getAttribute('data-macro-outlook').then(JSON.parse),fmt=v=>new Intl.NumberFormat('en-GB',{minimumFractionDigits:2,maximumFractionDigits:2}).format(v);
  check('A visible Outlook destination opens a dedicated future-estimate workspace',await p.locator('[data-macro-destination=outlook]').getAttribute('aria-current')==='page'&&out.country==='IDN');
  check('Current and three future quarters have two independently sourced numeric projections',out.quarters.length===4&&out.quarters.every(q=>Number.isFinite(q.gdp)&&Number.isFinite(q.inflation))&&await p.locator('.outlook-table tbody tr').count()===4);
  check('Source identifiers, raw history, model policy and fixed cutoff are retained',out.metrics.gdp.source.id==='gem-IDN-gdp'&&out.metrics.inflation.source.id.includes('IDN')&&Object.values(out.metrics).every(m=>m.available&&m.source.hash.length===64&&m.history.length>=24)&&out.policy.minimum===24&&out.policy.calibration===12);
  const survey=await p.locator('#macro-content').evaluate(el=>{
   const now=new Date(Date.now()+7*3600000);
   const start=Date.UTC(now.getUTCFullYear(),Math.floor(now.getUTCMonth()/3)*3,1);
   const {expectations=[],series}=el._macroIndicators;
   const rows=expectations.filter(row=>row.id.startsWith('id-')&&Date.parse(row.date)>=start);
   const clean=rows.every(row=>series.find(s=>s.id===row.id)?.observations.every(o=>o.date!==row.date));
   return {rows,clean};
  });
  const articles=p.locator('.macro-survey-outlook article');
  check('Survey expectations expire after their target quarter',await articles.count()===survey.rows.length);
  for(const [index,row] of survey.rows.entries()){
   const article=articles.nth(index);
   check(row.id+' survey is separately labelled and sourced',await article.locator('a').getAttribute('href')===row.sourceUrl&&
    await article.innerText().then(t=>t.includes(new Intl.NumberFormat('en-GB',{minimumFractionDigits:1,maximumFractionDigits:2}).format(row.value))&&t.includes('survey expectation'))&&
    await p.locator('.macro-survey-outlook').innerText().then(t=>t.includes('neither realised outcomes')));
  }
  check('Forecast periods are absent from reported PMI and business activity histories',survey.clean);
  for(let i=0;i<4;i++){
   const q=out.quarters[i],text=await p.locator('.outlook-table tbody tr').nth(i).innerText();
   check(q.period+' table exactly formats underlying unrounded GDP and CPI forecasts',text.includes(fmt(q.gdp)+'%')&&text.includes(fmt(q.inflation)+'%'));
   const expected=q.growthChange===0||q.inflationChange===0?null:q.growthChange>0?(q.inflationChange<0?1:2):(q.inflationChange>0?3:4);
   check(q.period+' quad agrees with the signs of the projected rate changes',q.quad===expected);
  }
  check('History, projections and non-probabilistic bands have distinct visual marks',await p.locator('.outlook-observed').count()===2&&await p.locator('.outlook-projected').count()===2&&await p.locator('.outlook-band').count()===2&&await p.locator('.outlook-boundary').innerText().then(t=>t.includes('no assigned probability')&&t.includes('not a high-frequency activity nowcast')));
  await p.locator('.outlook-sensitivity>summary').focus();await p.keyboard.press('Enter');check('Sensitivity is keyboard operable and retains all 25 shock combinations',await p.locator('.outlook-sensitivity').evaluate(e=>e.open)&&await p.locator('.outlook-sensitivity tbody td').count()===25);await p.locator('.outlook-sensitivity>summary').click();
  await p.locator('.outlook-validation>summary').click();check('Benchmarks, counts, dependent windows and vintage limitations remain explicit',await p.locator('.outlook-validation').innerText().then(t=>t.toLowerCase().includes('naive rmse')&&t.toLowerCase().includes('seasonal naive rmse')&&t.includes('currently acquired vintage')&&t.includes('Overlapping target windows')));await p.locator('.outlook-validation>summary').click();
  const download=p.waitForEvent('download');await p.locator('[data-outlook-download]').click();const d=await download;const frozen=JSON.parse(await readFile(await d.path(),'utf8'));check('Evidence download freezes the exact displayed inputs, parameters and results',JSON.stringify(frozen)===JSON.stringify(out)&&d.suggestedFilename().includes('IDN'));
  for(const width of [1660,1440,1280,1024,768,390,320]){
   await p.setViewportSize({width,height:1050});
   await p.waitForFunction(()=>[...document.querySelectorAll('.outlook-chart svg text')].every(e=>{
    const size=parseFloat(getComputedStyle(e).fontSize)*e.getScreenCTM().a;
    return size>=10&&size<=16;
   }),null,{timeout:3000});
   check('Outlook fits '+width+'px with tables inside their scroll regions',await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   check('Forecast chart labels remain readable at '+width+'px',await p.locator('.outlook-chart svg text').evaluateAll(nodes=>nodes.every(e=>{const size=parseFloat(getComputedStyle(e).fontSize)*e.getScreenCTM().a;return size>=10&&size<=16;})));
   check('Resizing preserves forecast cutoff and numeric values at '+width+'px',await p.locator('[data-macro-outlook]').getAttribute('data-macro-outlook').then(JSON.parse).then(x=>x.asOf===out.asOf&&JSON.stringify(x.quarters)===JSON.stringify(out.quarters)));
  }
  await p.locator('#theme-toggle').click();await p.screenshot({path:'validation/macro-outlook-mobile-dark.png',fullPage:true});check('Dark mode retains two visible projection charts',await p.locator('.outlook-chart:visible').count()===2);await p.locator('#theme-toggle').click();
  await p.setViewportSize({width:1440,height:1050});
  for(const country of ['USA','EMU','CHN','MYS','WLD','IDN']){await p.locator('#macro-country').selectOption(country);const x=await p.locator('[data-macro-outlook]').getAttribute('data-macro-outlook').then(JSON.parse);check(country+' keeps its own country and four dated targets',x.country===country&&x.quarters.length===4&&p.url().includes('/outlook'));if(country==='WLD')check('Annual-only World data cannot acquire an invented quarterly forecast',x.quarters.every(q=>q.gdp===null&&q.inflation===null&&q.quad===null)&&await p.locator('.outlook-observed').count()===0);}
  check('Projection controls preserve all acquired source snapshots',await sourceState()===before);
  await p.locator('[data-macro-destination=economy]').click();await p.locator('.macro-scorecard').waitFor();
  check('Scorecard uses accessible indicator cards instead of a table',await p.locator('.pulse-card').count()===32&&await p.locator('.macro-scorecard table').count()===0);
  const expected=await p.locator('#macro-content').evaluate(async parent=>{
   const {macroIndicatorEntries}=await import('./macro-context-ui.js');
   const {supplementaryIndicatorEntries}=await import('./macro-indicators-ui.js');
   const items=[...macroIndicatorEntries({feed:parent._macroContext,releases:parent._macroReleases,legacy:JSON.parse(parent._macroFeed||'null'),extended:parent._macroExtended,country:'IDN'}),...supplementaryIndicatorEntries(parent._macroIndicators,'IDN')];
   return Object.fromEntries(items.map(e=>[e.id,{value:e.latest?.value??null,date:e.latest?.date,frequency:e.frequency,source:e.sourceId,
    history:e.id==='inflation'?(e.sourceId===e.historyId?e.observations:e.readingObservations):undefined,
    previous:e.readingObservations?.filter(x=>Number.isFinite(x.value)&&x.date<e.latest?.date).at(-1)}]));
  });
  const available=Object.values(expected).filter(row=>row.value!==null).length;
  const number=value=>new Intl.NumberFormat('en-GB',{minimumFractionDigits:1,maximumFractionDigits:2}).format(value);
  const month=date=>new Intl.DateTimeFormat('en-GB',{timeZone:'UTC',month:'short',year:'numeric'}).format(new Date(date));
  const cards=await p.locator('[data-scorecard-row]').evaluateAll(rows=>rows.map(row=>({
   id:row.querySelector('[data-scorecard-indicator]').dataset.scorecardIndicator,
   reading:row.querySelector('.pulse-reading strong').textContent,period:row.querySelector('.pulse-period').textContent
  })));
  check('All 32 records include official trade and distinguish missing readings',cards.length===32&&new Set(cards.map(c=>c.id)).size===32&&
   cards.some(c=>c.id==='id-trade-official')&&cards.every(({id,reading,period})=>{
    const row=expected[id];
    if(!row||row.value===null)return !!row&&reading==='Not reported'&&period.startsWith('Not reported');
    const {date,frequency}=row;
    const label=frequency==='Q'?'Q'+Math.ceil(Number(date.slice(5,7))/3)+' '+date.slice(0,4):frequency==='M'?month(date):frequency==='A'?date.slice(0,4):new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(date));
    return reading===number(row.value)&&period.startsWith(label);
   })&&await p.locator('.macro-scorecard>header').innerText().then(t=>t.includes(available+' of 32')));
  check('Growth, prices and policy are the three priority readings',await p.locator('.pulse-card:visible [data-scorecard-indicator]').evaluateAll(nodes=>nodes.map(e=>e.dataset.scorecardIndicator).join(',')==='gdp,inflation,policy')&&!await p.locator('.scorecard-more').evaluate(e=>e.open));
  await p.locator('.scorecard-more>summary').press('Enter');
  check('Keyboard reveals every indicator',await p.locator('.pulse-card:visible').count()===32);
  await p.locator('.reading-details-button').click();await p.locator('[data-reading-indicator=id-cci]').evaluate(e=>e.open=true);
  await p.locator('[data-reading-indicator=inflation]').evaluate(e=>e.open=true);
  check('Short reviewed histories have no fabricated ten-year range',await p.locator('[data-scorecard-indicator=id-cci]').locator('xpath=ancestor::article[1]').innerText().then(t=>t.includes(number(expected['id-cci'].value))&&t.includes(month(expected['id-cci'].date)))&&await p.locator('[data-reading-indicator=id-cci]').innerText().then(t=>t.includes('Short / unavailable history')));
  const cpi=expected.inflation,delta=cpi.value-cpi.previous.value;
  const change=(delta===0?'Unchanged':(delta>0?'Up ':'Down ')+number(Math.abs(delta))+' percentage points')+' vs '+month(cpi.previous.date);
  const start=(Number(cpi.date.slice(0,4))-10)+cpi.date.slice(4);
  const history=cpi.history.filter(o=>Number.isFinite(o.value)&&o.date>=start&&o.date<=cpi.date);
  const hasRange=history.length>=8&&Number(cpi.date.slice(0,4))-Number(history[0].date.slice(0,4))>=8;
  const low=Math.min(...history.map(o=>o.value)),high=Math.max(...history.map(o=>o.value));
  const range=!hasRange?'Short / unavailable history':low===high?'Constant history':number(low)+' – '+number(high)+' · n='+history.length;
  const card=p.locator('[data-scorecard-indicator=inflation]').locator('xpath=ancestor::article[1]');
  check('CPI compares consecutive releases and range from the selected source',await p.locator('[data-reading-indicator=inflation] [data-reading-source]').getAttribute('data-reading-source')===cpi.source&&
   (await card.innerText()).includes(change)&&(await p.locator('[data-reading-indicator=inflation]').innerText()).includes(range));
  await p.keyboard.press('Escape');
  check('PMI-BI is quarterly and cannot be labelled S&P monthly PMI',await p.locator('[data-scorecard-indicator=id-pmi-bi]').locator('xpath=ancestor::article[1]').innerText().then(t=>t.includes('Quarterly')&&!t.includes('Monthly')&&t.includes(number(expected['id-pmi-bi'].value))));
  const input=p.locator('[data-scorecard-search]');await input.fill('volatile food');check('Indicator search filters rows without changing source values',await p.locator('[data-scorecard-row]:visible').count()===1&&await p.locator('[data-scorecard-status]').innerText().then(t=>t.includes('1 matching')));await input.fill('TEST ONLY no such indicator');check('No-match search is explicit and contains no synthetic data row',await p.locator('[data-scorecard-row]:visible').count()===0&&await p.locator('.scorecard-gaps').isHidden()&&await p.locator('[data-scorecard-status]').innerText().then(t=>t.includes('No indicators found')));
  await p.getByRole('button',{name:'Clear search'}).click();
  check('Clear restores the expanded list and search focus',await input.evaluate(e=>!e.value&&e===document.activeElement)&&await p.locator('.pulse-card:visible').count()===32);
  check('Unavailable GEM retail history remains explicit beside real BI retail observations',await p.locator('[data-scorecard-indicator=id-retail-gem]').locator('xpath=ancestor::article[1]').innerText().then(t=>t.includes('No numeric history')&&t.includes('Not reported'))&&await p.locator('[data-scorecard-indicator=id-retail]').locator('xpath=ancestor::article[1]').innerText().then(t=>t.includes(number(expected['id-retail'].value))&&t.includes(month(expected['id-retail'].date))));
  for(const width of [1440,1024,768,390,320]){await p.setViewportSize({width,height:1050});await p.waitForTimeout(210);check('Complete scorecard remains contained at '+width+'px',await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
  await p.locator('[data-scorecard-indicator=id-credit]').click();check('Opening a scorecard indicator reaches its exact source history',await p.locator('[data-context-data-series=id-credit]').getAttribute('aria-pressed')==='true'&&await p.locator('.indicator-investigation').innerText().then(t=>t.includes('Credit growth')&&t.includes(number(expected['id-credit'].value))));
  await p.locator('.indicator-method>summary').click();check('New source disclosures retain fixed review dates and original units',await p.locator('.indicator-method').innerText().then(t=>t.includes('Manually reviewed official release')&&t.includes('not renewed'))&&await p.locator('.indicator-investigation [data-macro-chart]').getAttribute('data-macro-unit')==='% YoY');
  await p.setViewportSize({width:1440,height:1050});await p.locator('[data-macro-destination=outlook]').click();await p.locator('.macro-outlook').waitFor();await p.evaluate(()=>scrollTo(0,0));await p.screenshot({path:'validation/macro-outlook-desktop.png',fullPage:true});
  check('New features make read-only requests without orders or private uploads',requests.every(r=>r.method==='GET')&&!requests.some(r=>/place_order|wallet|pluang/.test(r.url)));
  check('No uncaught browser errors',errors.length===0);
  const fail=await browser.newContext({viewport:{width:390,height:1050}}),q=await fail.newPage();try{await q.route('**/data/macro-indicators.json',r=>r.fulfill({status:503,body:'TEST ONLY supplementary outage'}));await q.goto(base+'#market/macro/id/economy');await q.locator('.macro-scorecard').waitFor();check('A supplementary source outage retains the independent monitor and names the failure',await q.locator('.macro-direct-monitor').isVisible()&&await q.locator('.macro-scorecard').innerText().then(t=>t.includes('Supplementary macro snapshot unavailable')));await q.locator('[data-macro-destination=outlook]').click();await q.locator('.macro-outlook').waitFor();check('Outlook remains independent of the supplementary scorecard feed',await q.locator('.outlook-projected').count()===2);}finally{await fail.close();}
  return {checks,errors};
 }catch(e){throw Error(e.message+'; last passed '+checks.at(-1)+'; page errors '+JSON.stringify(errors));}finally{await c.close();}
}
