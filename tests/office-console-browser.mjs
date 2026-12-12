import assert from 'node:assert/strict';

export async function run(original,base='http://127.0.0.1:4175/office/'){
 const context=await original.context().browser().newContext({reducedMotion:'reduce'});
 const page=await context.newPage(),errors=[],checks=[];
 page.on('pageerror',error=>errors.push(error.message));
 const check=(name,value)=>{assert.ok(value,name);checks.push(name)};
 const views={overview:'.cc-matrix-grid',macro:'#countries .ctry',markets:'.mk-row',quant:'#automatic-ticker',portfolios:'.pgroups',records:'#coverage .tally'};
 try{
  for(const [route,ready] of Object.entries(views)){
   await page.setViewportSize({width:1440,height:920});
   await page.goto(base+'#'+route);
   await page.locator(ready).first().waitFor();
   await page.evaluate(()=>document.fonts.ready);
   if(route==='overview'){
    const buttons=page.locator('.cc-switch [data-desk-feature-key]');
    assert.equal(await buttons.count(),4);
    await buttons.first().focus();
    await page.keyboard.press('ArrowRight');
    check('Keyboard switches market',await buttons.nth(1).getAttribute('aria-pressed')==='true');
    for(const button of await buttons.all()){
     await button.click();
     const label=await button.textContent();
     check('Synchronized market focus · '+label,
      await page.locator('[data-desk-feature-name]').textContent()===label&&
      (await page.locator('[data-desk-dek]').textContent()).includes(label)&&
      await page.locator('#cc-matrix-title').textContent()===label+' sessions'&&
      await page.locator('.cc-switch [aria-pressed=true]').count()===1);
    }
   }
   if(route==='macro'){
    for(const key of ['cpi','policy','yield','gdp']){
     const button=page.locator('#indseg [data-i="'+key+'"]');
     await button.click();
     check('Atlas · '+key,await button.getAttribute('aria-pressed')==='true'&&
      await page.locator('#dek b').count()===3&&await page.locator('#countries .ctry:not(.none)').count()>0);
    }
    await page.locator('#find').fill('Japan');
    await page.locator('#rows [data-iso=JPN]').click();
    check('Country dossier',await page.locator('#dossier h2').textContent()==='Japan');
   }
   for(const theme of ['light','dark']){
    if(await page.locator('html').getAttribute('data-theme')!==theme)await page.locator('#theme-toggle').click();
    for(const width of [1440,1024,768,390,320]){
     await page.setViewportSize({width,height:900});
     await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
     check(`${route} · ${theme} · ${width}px`,await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }
   }
  }
  assert.deepEqual(errors,[]);
  return {checks};
 }finally{await context.close()}
}
