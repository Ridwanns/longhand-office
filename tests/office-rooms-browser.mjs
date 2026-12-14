import assert from 'node:assert/strict';

export async function run(original,base='http://127.0.0.1:4175/office/'){
 const p=await original.context().browser().newPage({viewport:{width:390,height:920},reducedMotion:'reduce'});
 const checks=[],errors=[];
 const check=(label,ok)=>{assert.ok(ok,label);checks.push(label)};
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 p.setDefaultTimeout(15000);
 try{
  for(const room of ['overview','macro','markets','portfolios','records','quant']){
   await p.goto(base+'#'+room);
   if(room==='overview'){
    await p.locator('.cc-tile-bars').first().waitFor();
    check('Overview quote strip',await p.locator('.cc-tile').count()===4);
   }else if(room==='quant'){
    await p.locator('#automatic-ticker').waitFor();
    check('Empty comparison is disabled',await p.locator('#comparison-form button[type=submit]').isDisabled());
    check('Ticker entry touch area',await p.locator('#automatic-ticker').evaluate(e=>e.offsetHeight>=44));
   }else{
    const tabs=p.locator('#mtabs [role=tab][data-view]');
    await tabs.first().waitFor();
    if(room==='records')check('Mobile coverage exceptions remain visible',await p.locator('.census .crow:not(.head)>.num:last-child').first().isVisible());
    if(room==='markets'){
     await p.locator('#mtabs [role=tab][data-view=idx]').click();
     const list=p.locator('#idx .wl-rows').first();
     await list.waitFor();
     check('Short IDX watchlist fits all four rows',await list.evaluate(e=>e.children.length===4&&e.scrollHeight<=e.clientHeight+1));
    }
    if(room==='portfolios'){
     await tabs.nth(1).click();
     await p.locator('#holdings .lh-sheet-empty button[data-view]').click();
     check('Empty holdings returns to overview',await tabs.first().getAttribute('aria-selected')==='true');
    }
    if(room==='records'){
     await p.locator('[data-artwork=Workspace] canvas').first().waitFor();
     check('Coverage totals are announced',/need attention/.test(await p.locator('.census [data-g]').first().getAttribute('aria-label')));
    }
    await tabs.first().press('End');
    check(room+' End selects last tab',await tabs.last().getAttribute('aria-selected')==='true');
    const selected=p.locator('#mtabs [role=tab][aria-selected=true]');
    for(const width of [390,1024,320]){
     await p.setViewportSize({width,height:920});
     await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
     check(room+' selected tab visible at '+width,await selected.evaluate(e=>{
      const r=e.getBoundingClientRect(),s=e.closest('.seg').getBoundingClientRect();
      return r.left>=Math.max(s.left,0)-1&&r.right<=Math.min(s.right,innerWidth)+1;
     }));
    }
    await p.setViewportSize({width:390,height:920});
    await tabs.last().press('Home');
    check(room+' Home returns to first tab',await tabs.first().getAttribute('aria-selected')==='true');
   }
   check(room+' fits mobile',await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  // Keep saved studies inside this isolated context. Use the published snapshot.
  for(const ticker of ['AAPL','NVDA']){
   await p.locator('#automatic-ticker').fill(ticker);
   await p.locator('#ticker-form').evaluate(form=>form.requestSubmit());
   await p.waitForFunction(t=>document.querySelector('[data-summary-body]')?._brief?.instrument.ticker===t,ticker,{timeout:60000});
  }
  await p.locator('[data-comparison-refresh]').click();
  const studies=p.locator('#comparison-form [name=study]'),compare=p.locator('#comparison-form [type=submit]');
  await studies.nth(1).waitFor();
  await studies.first().check();
  check('One study cannot run a comparison',await compare.isDisabled());
  await studies.nth(1).check();
  await compare.click();
  const results=p.locator('[data-comparison-output] table').first();
  await results.waitFor();
  const prices=()=>results.locator('.comparison-value').allTextContents();
  const originalValues=await prices();
  check('Both studies have four dated or labelled metrics',originalValues.length===8);
  for(const width of [1440,390,320]){
   await p.setViewportSize({width,height:850});
   check('Values survive layout change '+width,JSON.stringify(await prices())===JSON.stringify(originalValues));
   if(width<760)check('Metric and value fit '+width,await results.locator('td').evaluateAll(cells=>cells.every(cell=>{
    const label=cell.querySelector('.comparison-mobile-label'),value=cell.querySelector('.comparison-value');
    return label.getBoundingClientRect().right<=value.getBoundingClientRect().left&&cell.scrollWidth<=cell.clientWidth+1;
   })));
  }
  assert.deepEqual(errors,[]);
  return {checks};
 }finally{await p.close()}
}
