import assert from 'node:assert/strict';

export async function run(original,base='http://127.0.0.1:4175/office/'){
 const ctx=await original.context().browser().newContext({reducedMotion:'reduce',viewport:{width:1440,height:920}});
 const page=await ctx.newPage(),checks=[],errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.setDefaultTimeout(10000);
 const check=(name,value)=>{assert.ok(value,name);checks.push(name)};
 try{
  await page.goto(base+'#overview');
  await page.locator('.lh-latest a[target="_blank"]').waitFor();
  check('Research in the primary navigation',await page.locator('.office-primary a[href="#library"]').isVisible());
  await page.locator('#office-sky').waitFor({state:'visible'});
  check('One sky behind market data',await page.locator('#office-sky').isVisible()&&
   await page.locator('.cc-grid .cc-panel,.desk-quad>div,.command-market-card').evaluateAll(nodes=>nodes.length>4&&
    nodes.every(el=>getComputedStyle(el).backgroundColor==='rgba(0, 0, 0, 0)'&&getComputedStyle(el).backgroundImage==='none')));
  await page.locator('#office-explore').click();
  for(const group of ['Tools','Markets','Workspace','Research']){
   await page.locator('#office-portal button[data-section="'+group+'"]').click();
   check(group,await page.locator('.portal-links a').count()>=(group==='Markets'?14:8));
  }
  await page.keyboard.press('Escape');
  const featured=page.locator('.lh-latest a[target="_blank"]');
  const featuredReport=await featured.getAttribute('href');
  await page.locator('.library-feature a[href="#library"]').click();
  await page.locator('.publication-points a').first().waitFor();
  const reports=await page.locator('.report-list h2 a').evaluateAll(els=>els.map(a=>a.href).sort());
  assert.deepEqual(await page.locator('.publication-points a').evaluateAll(els=>els.map(a=>a.href).sort()),reports);
  check('Latest report is selected',featuredReport===await page.locator('.dx-preview a').first().getAttribute('href'));
  const dot=page.locator('.publication-points a').last();
  await dot.focus();
  check('Keyboard previews a dated report',await page.locator('.publication-atlas output').innerText()===await dot.getAttribute('title'));
  await page.locator('#report-search').fill('non-matching-query-zzz');
  check('No phantom reports',await page.locator('.publication-points').count()===0);
  await page.locator('#report-search').fill('');
  await page.keyboard.press('Control+k');
  await page.locator('#page-finder-results [data-office-destination=tools]').click();
  const form=page.locator('#research-form');
  for(const key of ['bond','yield','risk','iv','option']){
   await page.locator('[data-study-method='+key+']').click();
   await form.waitFor();
   check('Calculator '+key,await form.locator('[name=method]').inputValue()===key);
  }
  await page.goto(base+'#macro');
  const map=page.locator('#map');
  await page.locator('#countries .sel').waitFor();
  check('Map shares the first view with the selected economy',await map.evaluate(e=>{
   const lead=e.closest('.atlas-lead'),focus=lead.querySelector('.atlas-focus'),r=e.getBoundingClientRect(),f=focus.getBoundingClientRect();
   return r.width>=.68*lead.clientWidth&&r.width<=lead.clientWidth&&f.width>0&&r.left>=f.right&&f.bottom<innerHeight;
  }));
  await page.locator('#indseg [data-i=policy]').click();
  check('Desktop indicator follows selection',await page.locator('.atlas-focus').getAttribute('aria-label').then(t=>t.includes('Policy rate')&&t.includes('United States')));
  await page.locator('.atlas-focus').click();
  check('Desktop opens country profile',await page.locator('#dossier:focus .ind').count()===4);
  await map.scrollIntoViewIfNeeded();
  if(await page.locator('#zfull').isVisible()){
   await page.locator('#zfull').click();
   await page.waitForFunction(()=>!!document.fullscreenElement);
   await page.locator('#zfull').click();
   await page.waitForFunction(()=>!document.fullscreenElement);
   checks.push('Full screen round trip');
  }
  await page.setViewportSize({width:390,height:844});
  await page.waitForFunction(()=>document.querySelector('#world').style.transform.startsWith('matrix(1.'));
  check('Mobile restores full map width',await map.evaluate(e=>e.clientWidth>=.97*e.closest('#top').clientWidth));
  check('Tall map',await map.evaluate(e=>e.clientHeight>300));
  await page.locator('#zreset').click();
  check('Whole world reset',await page.locator('#world').evaluate(e=>new DOMMatrix(getComputedStyle(e).transform).a===1));
  await page.locator('#indseg [data-i=cpi]').click();
  check('Reading follows indicator',(await page.locator('.atlas-reading').innerText()).includes('Inflation'));
  await page.locator('.atlas-reading').click();
  check('Open country charts',await page.locator('#dossier:focus .ind').count()===4);
  assert.deepEqual(errors,[]);
  return {checks};
 }finally{await ctx.close()}
}
