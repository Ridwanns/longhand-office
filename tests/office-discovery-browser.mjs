import assert from 'node:assert/strict';

export async function run(original,base='http://127.0.0.1:4175/office/'){
 const checks=[],errors=[];
 const check=(name,value)=>{assert.ok(value,name);checks.push(name)};
 for(const width of [1440,390]){
  const page=await original.context().browser().newPage({
   viewport:{width,height:900},colorScheme:width===390?'light':'dark',reducedMotion:'reduce'
  });
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(7500);
  const q=selector=>page.locator(selector).first();
  const fits=()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1);
  try{
   await page.goto(base+'#overview');
   await q('.cc-tiles').waitFor();
   await page.goto(base+'#market/positioning');
   await q('.dx-trace').waitFor();
   check('Positioning fits '+width,await fits());
   check('No panel outline',await q('.dx-detail').evaluate(el=>getComputedStyle(el).borderTopWidth==='0px'));
   check('Chart before watchlist on mobile',width>960||(await q('.dx-chart').boundingBox()).y<(await q('.dx-list').boundingBox()).y);
   check('19 contracts',await page.locator('[data-contract]').count()===19);
   await q('[data-display=heat]').click();
   check('Heatmap uses 26 reports',await q('[data-contract]').locator('rect').count()===26);
   await q('.dx-current').selectOption('HG=F');
   await q('[data-metric=net]').click();
   await q('[data-span="26"]').click();
   check('Period changes',await q('.dx-chart input').getAttribute('max')==='25');
   const file=page.waitForEvent('download');
   await q('[data-export]').click();
   check('Snapshot download',(await file).suggestedFilename().endsWith('.csv'));
   await q('[data-connect]').click();
   await q('dialog.dx-drawer').waitFor();
   check('Connections follows contract',(await q('.dx-drawer h2').innerText()).includes('Copper'));
   await q('[data-tab=research]').click();
   check('Research links to library',await q('.dx-content a[href="#library"]').isVisible());
   await page.keyboard.press('Escape');
   await q('dialog.dx-drawer').waitFor({state:'detached'});
   check('Focus returns',await q('[data-connect]:focus').count()===1);
   await page.keyboard.press('c');
   await q('.dx-content [data-compare]').click();
   await q('.dx-trace').waitFor();
   check('Compare follows selected symbol',(await q('.dx-picks button').innerText()).includes('HG=F'));
   await q('[data-mode=Ranked]').click();
   await q('.dx-rank').waitFor();
   check('Ranked comparison',await page.locator('.dx-rank').count()===3);
   await q('[data-months="12"]').click();
   await q('[data-mode=Indexed]').click();
   await q('.dx-trace').waitFor();
   check('Term change',Number(await q('.dx-comparison input').getAttribute('max'))>200);
   check('Compare fits '+width,await fits());
   await q('input[aria-label="Filter instruments"]').fill('corn');
   await page.keyboard.press('c');
   check('Typing does not open connections',await page.locator('dialog.dx-drawer').count()===0);
   await q('.dx-ranking input').fill('corn');
   await q('[data-item]').click();
   await page.locator('.dx-trace').nth(3).waitFor();
   check('Four instruments',await page.locator('.dx-trace').count()===4);
   await q('.dx-actions [data-connect]').click();
   await q('[data-tab=markets]').click();
   await q('a[data-peer]').click();
   await page.locator('.dx-trace').nth(1).waitFor();
   check('Linked pair',await page.locator('.dx-picks button').count()===2);
   await q('.dx-actions [data-connect]').click();
   await q('.dx-content [data-position="Copper"]').click();
   await q('[data-series="Copper"]').waitFor();
   check('Attention detail',await q('[data-series="Copper"]').getAttribute('aria-pressed')==='true');
   await q('[data-series="Ports"]').click();
   check('Annual context',(await q('.dx-section').innerText()).includes('TEU'));
   await q('[data-section=sources]').click();
   check('External attribution',await page.locator('.dx-cards a').count()>=5);
   await page.goto(base+'#markets');
   await q('#deep .dx-sample').waitFor();
   check('Dated real price previews',await page.locator('#deep .dx-sample svg').count()===4);
   await q('#mtabs [data-view=commodities]').click();
   await q('#commodities [data-s="GC=F"]').click();
   await q('#commodities [data-connect]').click();
   check('Market desk connects',await q('.dx-content [data-position="GC=F"]').isVisible());
   await q('.dx-content [data-position="GC=F"]').click();
   await q('.dx-current').waitFor();
   check('CFTC follows market',await q('.dx-current').inputValue()==='GC=F');
   await page.goto(base+'#library');
   await q('.dx-galaxy').waitFor();
   await q('.publication-points a').focus();
   await page.keyboard.press('ArrowRight');
   check('Galaxy keyboard',await page.locator('.publication-points a').nth(1).getAttribute('aria-current')==='true');
   await q('#report-search').fill('ADRO');
   check('Filtered preview',await q('.dx-preview a').getAttribute('href')===await q('.report-list h2 a').getAttribute('href'));
   check('Galaxy fits '+width,await fits());
   await q('.dx-preview [data-connect]').click();
   await q('[data-tab=research]').click();
   check('ADRO matches the published report',await q('.dx-content .dx-card a').getAttribute('href')===await q('.report-list h2 a').getAttribute('href'));
   await page.keyboard.press('Escape');
   check('Motion preference',await q('.dx-stars').evaluate(el=>getComputedStyle(el).animationName==='none'));
   check('No script errors '+errors.join(', '),errors.length===0);
  }finally{await page.close()}
 }
 return {checks};
}
