import assert from 'node:assert/strict';

// Exercise the sheet itself. The older market suites primarily use #market/<desk>.
export async function run(original,base='http://127.0.0.1:4175/office/'){
 const context=await original.context().browser().newContext({reducedMotion:'reduce'});
 const page=await context.newPage(),errors=[],checks=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.addInitScript(()=>{
  window.styleViolations=[];
  document.addEventListener('securitypolicyviolation',event=>{
   if(event.violatedDirective.startsWith('style-src'))window.styleViolations.push(event.blockedURI);
  });
 });
 try{
  await page.goto(base+'#overview');
  await page.locator('main[data-room=overview]').waitFor();
  await page.goto(base+'#markets');
  await page.locator('#ixc path.l').waitFor();
  await page.evaluate(()=>document.fonts.ready);
  const sheet=page.locator('[data-sheet="markets"]');
  assert.equal(await sheet.locator('.mk-row:not(.mk-key)').count(),4);
  assert.equal(await sheet.locator('.mk-row svg').first().evaluate(el=>getComputedStyle(el).borderRadius),'0px');
  assert.equal(await sheet.locator('#indices .ixr.sel').evaluate(el=>getComputedStyle(el).backgroundImage),'none');
  assert.equal(await sheet.locator('[data-ixr] button.on').evaluate(el=>getComputedStyle(el).borderRadius),'0px');
  checks.push('First Markets paint avoids clipping breadth bars and shading the index with a gradient');
  const panel=sheet.locator('.ixchart');
  const before=await sheet.locator('#ixc').evaluate(el=>el.clientWidth);
  await panel.evaluate(el=>el.style.width='80%');
  await page.waitForFunction(width=>{
   const chart=document.querySelector('#ixc');
   return chart.clientWidth>0&&chart.clientWidth<width&&chart.viewBox.baseVal.width===chart.clientWidth;
  },before);
  await panel.evaluate(el=>el.style.removeProperty('width'));
  await page.waitForFunction(width=>document.querySelector('#ixc').viewBox.baseVal.width===width,before);
  checks.push('The index follows a panel-only resize without a window event');
  await sheet.locator('.ixr[data-s="^GSPC"]').click();
  await page.waitForFunction(()=>document.querySelector('[data-ixk]').textContent.includes('^GSPC'));
  assert.equal(await sheet.locator('[data-ix-close] b').textContent(),await sheet.locator('.ixr.sel>b').textContent());
  await sheet.locator('[data-ixr] [data-v="1M"]').click();
  await page.waitForFunction(()=>document.querySelectorAll('#ixc path.l')[0]?.getAttribute('d').split('L').length<32);
  for(const width of [1440,1024,768,390,320]){
   await page.setViewportSize({width,height:900});
   for(const theme of ['light','dark']){
    if(await page.locator('html').getAttribute('data-theme')!==theme)await page.locator('#theme-toggle').click();
    assert.equal(await page.locator('html').getAttribute('data-theme'),theme);
    for(const view of ['overview','us','idx','bonds','commodities','msources']){
     await sheet.locator(`[role=tab][data-view="${view}"]`).click();
     await sheet.locator(view==='overview'?'.lead-sec':'#'+view).waitFor();
     const name=`${view} · ${theme} · ${width}px`;
     assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,name);
     assert.equal(await sheet.evaluate(el=>el.getAnimations({subtree:true}).length),0,name);
     assert.equal(await sheet.locator('#mtabs .seg').evaluate(el=>el.scrollWidth<=el.clientWidth),true,name);
     // On switching from desktop to mobile, chart coordinates must follow the new panel width.
     await page.waitForFunction(()=>[...document.querySelectorAll('.msec:not(.view-off) svg.pc')]
      .every(svg=>svg.clientWidth>0&&svg.viewBox.baseVal.width===svg.clientWidth));
     checks.push(name);
    }
   }
  }
  assert.deepEqual(await page.evaluate(()=>window.styleViolations),[]);
  assert.deepEqual(errors,[]);
  return {checks};
 }finally{await context.close()}
}
