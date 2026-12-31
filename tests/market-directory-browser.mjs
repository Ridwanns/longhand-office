import assert from 'node:assert/strict';
export async function run(original,base='http://127.0.0.1:4175/office/'){
 const p=await original.context().browser().newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
 const checks=[],errors=[];
 const check=(label,ok)=>{assert.ok(ok,label);checks.push(label);};
 const q=s=>p.locator(s);
 p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(15000);
 try{
  await p.goto(base);
  await q('.lh-tape a').click();
  await q('.ticker-chart h2 b').waitFor();
  const input=q('.global-market input[type=search]');
  for(const [region,id,ccy] of [['US','AAPL','USD'],['IDX','BBCA','IDR']]){
   await q('[data-scope="'+region+'"]').click();
   const more=q('[data-more-stocks]');await more.waitFor();
   await more.click();
   check('Pagination '+region,await q('.stock-list button').count()===80);
   await input.fill(id);
   await q('.stock-list button').first().click();
   await q('.ticker-chart h2 b').waitFor();
   check('Matching symbol '+id,(await q('.ticker-chart h2 b').textContent()).includes(id));
   check('Currency '+ccy,(await q('[data-chart-source]').textContent()).includes(ccy));
   const h=await (await p.request.get(base+'data/history/'+region+'-'+id+'.json')).json();
   const bar=h.rows.filter(r=>r.complete&&r.open&&r.high&&r.low&&r.rawClose).at(-1);
   check('Local daily bar '+id,(await q('.ticker-chart output').textContent()).includes(bar.date));
   for(const width of [1440,1024,768,390,320]){
    await p.setViewportSize({width,height:850});
    check('Fits '+region+' '+width,await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   }
  }
  await p.setViewportSize({width:1440,height:900});
  await q('[data-scope=funds]').click();
  await q('.fund-list [data-fund=EWG]').click();
  check('Back to funds',(await q('.ticker-chart h2 b').textContent()).includes('EWG'));
  await q('.equity-map').scrollIntoViewIfNeeded();
  const tile=q('.heat-grid button').nth(1);await tile.click();
  const picked=(await tile.getAttribute('title')).split(' · ')[1];
  await q('[data-heat-chart]').click();
  await q('.ticker-chart h2 b').waitFor();
  check('Heatmap to chart',(await q('.ticker-chart h2 b').textContent()).includes(picked));
  await p.goto(base+'#records');
  await q('#mtabs [data-view=ledger]').click();
  await q('#ls').selectOption('all');
  const total=await p.evaluate(()=>window.RECORDS.summary.series);
  check('Full count',(await q('[data-ledger-results] [role=status]').textContent()).includes(total.toLocaleString('en-US')));
  await q('#lq').fill('quote:us:MSFT');
  await p.waitForFunction(()=>document.querySelectorAll('.source-ledger tbody tr').length===1);
  check('Unsampled quote with value',await q('.source-ledger .ledger-value').isVisible());
  await q('#lq').fill('macro-releases:gem-AUS-inflation');
  await q('.ledger-related').first().waitFor();
  await q('.ledger-related summary').first().click();
  check('Independent observation dates',/\d{4}-\d\d-\d\d/.test(await q('.ledger-related small').first().textContent()));
  for(const page of ['dashboards','challenge','cycle']){
   await p.goto(base+'#market/'+page);
   await q('.obs-surface button').first().waitFor();
   check('Readable labels '+page,!(await q('main').innerText()).includes('↗'));
   if(page==='cycle')check('Consistent month',!(await q('.cycle-timeline').innerText()).includes('No observation'));
   if(page==='dashboards'){
    for(const width of [1440,1024,768,390,320]){
     await p.setViewportSize({width,height:800});
     check('Chart dates above footer '+width,await p.evaluate(()=>[...document.querySelectorAll('.board-preview time')].every(t=>t.getBoundingClientRect().bottom<document.querySelector('.obs footer').getBoundingClientRect().top)));
    }
   }
  }
  assert.deepEqual(errors,[]);
  return {checks};
 }finally{await p.close();}
}
