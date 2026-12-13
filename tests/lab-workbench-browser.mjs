import assert from 'node:assert/strict';
export async function run(original,base='http://127.0.0.1:4175/office/'){
 const page=await original.context().browser().newPage({reducedMotion:'reduce',viewport:{width:1440,height:960}});
 const checks=[],errors=[],check=(n,b)=>{assert.ok(b,n);checks.push(n)};
 page.on('pageerror',e=>errors.push(e.message));
 page.setDefaultTimeout(9000);
 const wb=page.locator('.wb'),facts=wb.locator('dl'),pick=wb.locator('[data-wb-id]');
 const fixture={spot:100,strike:100,upper:110,rate:5,expiry:365,volatility:20,premium:10,dividend:0,
  face:100,coupon:5,yield:5,price:100,years:5,annual:6,initial:1000,monthly:50,inflation:2,capital:10000,budget:1,entry:100,stop:95,days:10,
  fcff:100,early:7,late:4,terminal:2,discount:9,debt:30,shares:100,hurdle:3};
 async function fit(tag){
  for(const width of [1440,1024,768,390,320]){
   await page.setViewportSize({width,height:920});
   check(tag+' '+width,await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  await page.setViewportSize({width:1440,height:920});
 }
 try{
  await page.goto(base+'#quant/view/tools');
  await facts.waitFor();
  check('US close',/AAPL/.test(await wb.innerText()));
  await wb.locator('[name=market]').selectOption('IDX');
  await facts.waitFor();
  check('IDX close',/BBCA/.test(await wb.innerText()));
  await wb.locator('[name=mode]').selectOption('weight');
  const amounts=wb.locator('[data-amount]');
  await amounts.nth(0).fill('60');await amounts.nth(1).fill('30');
  await wb.getByText(/sum to 100/).waitFor();
  await amounts.nth(1).fill('40');await facts.waitFor();
  await fit('Portfolio');
  await wb.locator('[data-pin]').click();
  await wb.locator('.wb-compare details').waitFor();
  await wb.locator('[name=limit]').selectOption('126');
  await wb.locator('.wb-compare details').waitFor();
  check('Pinned portfolio kept',await wb.locator('.wb-compare td').count()>0);
  await wb.locator('[data-pair]').first().click();
  await wb.locator('[data-unpair]').waitFor();
  check('Pair history',await wb.locator('.wb-line').count()===2&&await wb.locator('.wb-marker circle').count()===2);
  await wb.locator('[data-unpair]').click();
  await facts.waitFor();
  for(const id of ['risk','frontier','size','payoff','price','iv','bond','yield','dcf','compound','real']){
   await pick.selectOption(id);
   if(id==='frontier'){
    await wb.locator('[data-apply]').click();
    await page.waitForFunction(()=>document.querySelector('.wb [name=meanA]').value!=='');
   }
   for(const el of await wb.locator('form input:visible').all()){
    const name=await el.getAttribute('name');
    if(name in fixture)await el.fill(String(fixture[name]));
   }
   await facts.waitFor();
   check(id,await wb.locator('.wb-line').count()>0&&!/NaN|Infinity/.test(await facts.innerText()));
   if(id==='price'){
    for(let i=0;i<6;i++){
     await wb.locator('[data-metric]').nth(i).click();
     check('Greek '+i,await wb.locator('.wb-line').count()===1);
    }
   }
   if(id==='payoff'){
    for(const key of ['bull','bear','covered','protected','straddle','strangle','shortCall','shortPut','put','call']){
     await wb.locator('[name=strategy]').selectOption(key);
     const upper=wb.locator('[name=upper]');
     if(await upper.isVisible())await upper.fill('110');
     await facts.waitFor();check(key,await wb.locator('.wb-line').count()===2);
    }
   }
   if(id==='dcf'){
    await fit('DCF');
    const before=await facts.innerText();
    await wb.locator('[data-sweep] select').selectOption('discount');
    await wb.locator('[data-sweep] input').press('ArrowRight');
    check('Scenario reacts',await facts.innerText()!==before);
    await wb.locator('[name=terminal]').fill('99');
    check('Reject terminal rate',await facts.count()===0);
   }
  }
  const download=page.waitForEvent('download');
  await wb.locator('[data-wb-export]').click();
  check('Export',(await download).suggestedFilename().endsWith('.json'));
  await page.goto(base+'#library');
  await page.locator('.wb-evidence dl').waitFor();
  for(const key of ['curve','policy','indonesia','euro','jobs','output','equity']){
   await wb.locator('[aria-label="Research series"]').selectOption(key);
   await facts.waitFor();
   check(key,await wb.locator('.wb-plot output').innerText().then(t=>/\d{4}-\d\d-\d\d/.test(t)));
  }
  await page.locator('.wb-topics [data-topic=Macro]').click();
  check('Only matching publications',await page.locator('.report-list article').count()>0&&(await page.locator('.record-meta span:first-child').allTextContents()).every(s=>s==='Macro'));
  await fit('Library');
  await page.goto(base+'#macro');
  await page.locator('#mtabs [data-view=cycle]').click();
  const world=page.locator('.cycle-world');
  await world.locator('[data-year-cycle]').click();
  const selected=await world.locator('output').innerText();
  await world.locator('input').press('ArrowLeft');
  check('WDI archive moves back',Number(await world.locator('output').innerText())<Number(selected));
  await world.locator('[data-pick-q="2"]').click();
  check('Quad filter',await world.locator('.muted').count()>0);
  await world.locator('[data-play-cycle]').click();
  check('Replay starts',await world.locator('[data-play-cycle]').innerText()==='Pause');
  await world.locator('[data-play-cycle]').click();
  await world.locator('[data-latest-cycle]').click();
  check('Latest periods restored',await world.locator('output').innerText()==='Mixed periods');
  await fit('Cycle');
  assert.deepEqual(errors,[]);return {checks};
 }catch(e){console.log('Last check',checks.at(-1),errors,(await wb.innerText().catch(()=>'' )).slice(0,420));throw e}
 finally{await page.close()}
}
