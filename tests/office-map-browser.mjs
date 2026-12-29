import assert from 'node:assert/strict';

export async function run(original,base='http://127.0.0.1:4175/office/'){
 const page=await original.context().browser().newPage({colorScheme:'dark',reducedMotion:'no-preference'});
 const checks=[],errors=[];
 const check=(name,value)=>{assert.ok(value,name);checks.push(name)};
 page.on('pageerror',error=>errors.push(error.message));
 page.setDefaultTimeout(12000);
 const map=page.locator('#page-finder');
 const jump=page.locator('#office-jump');
 const open=async()=>{await page.keyboard.press('Control+k');await jump.waitFor()};
 try{
  await page.goto(base+'#overview');
  await page.locator('.lh-overview-jumps').waitFor();
  await open();
  await page.locator('#office-motion').click();
  const sky=page.locator('#office-sky');
  const frame=()=>sky.evaluate(el=>el.toDataURL());
  const paused=await frame();
  await page.mouse.move(60,70);
  await page.waitForTimeout(150);
  check('Pause freezes the projected sky',paused===await frame());
  await page.locator('#office-motion').click();
  await page.waitForTimeout(220);
  check('Resume restarts the sky',paused!==await frame());
  await page.emulateMedia({reducedMotion:'reduce'});
  check('Respects OS setting',await page.locator('#office-motion').isHidden());
  check('Map has real destinations',await map.locator('[data-office-destination=simulators]').count()===1);
  check('Map identifies current room',await map.locator('[aria-current=page]').getAttribute('href')==='#overview');
  await jump.selectOption({label:'Growth and inflation'});
  check('Local jump closes finder and focuses section',await map.isHidden()&&await page.locator('.cycle-feature:focus').count()===1);
  for(const theme of ['dark','light']){
   if(theme==='light')await page.locator('#theme-toggle').click();
   for(const width of [1440,1024,768,390,320]){
    await page.setViewportSize({width,height:820});
    await open();
    check(theme+' map fits '+width,await map.evaluate(dialog=>[dialog,...dialog.querySelectorAll('.office-map-key,#page-finder-results')].every(el=>el.scrollWidth<=el.clientWidth+1)));
    await jump.selectOption({label:'Back to top'});
    await page.locator('.lh-overview-jumps button').first().click();
    check(theme+' quotes stay below masthead '+width,await page.locator('.cc-tiles').evaluate(el=>{
     const r=el.getBoundingClientRect();
     return r.top>=document.querySelector('.office-topbar').getBoundingClientRect().bottom-1&&r.top<innerHeight;
    }));
   }
  }
  await page.locator('.lh-explore').click();
  await page.locator('#office-portal .portal-tabs button').getByText('Tools',{exact:true}).click();
  await page.locator('#office-portal .portal-links a[href="#quant/section/simulators"]').click();
  await page.locator('.sim [data-sim=risk]').waitFor();
  check('Explore opens the simulator',page.url().endsWith('#quant/section/simulators'));
  await open();
  check('No stale overview shortcuts',await jump.locator('option[value="Growth and inflation"]').count()===0);
  await page.keyboard.press('Escape');
  check('Finder returns focus',await page.locator('#office-search:focus').count()===1);
  assert.deepEqual(errors,[]);
  return {checks};
 }finally{await page.close()}
}
