import assert from 'node:assert/strict';

export async function run(original,base='http://127.0.0.1:4175/office/'){
 const p=await original.context().browser().newPage({viewport:{width:1440,height:900},reducedMotion:'no-preference'});
 const checks=[],errors=[];
 const check=(label,ok)=>{assert.ok(ok,label);checks.push(label)};
 const focused=selector=>p.evaluate(s=>document.activeElement.matches(s),selector);
 const key=value=>p.keyboard.press(value);
 p.on('pageerror',e=>errors.push(e.message));
 p.setDefaultTimeout(12000);
 try{
  await p.goto(base+'#overview');
  await p.emulateMedia({reducedMotion:'reduce'});
  await p.locator(".office-primary [data-workspace=markets]").waitFor({state:"attached"});
  assert.deepEqual(await p.locator('.office-primary a').allTextContents(),['Markets','Research','Hedge Fund Data','Tools','Crypto','Macro','Portfolio']);
  check('Records remains accessible',await p.locator('.office-secondary [href="#records"]').count()===1);
  await key('Control+k');
  const search=p.locator('#page-finder-input');
  await search.fill('market');
  await key('ArrowDown');await key('ArrowDown');
  check('Second result focused',await p.locator('#page-finder-results a').nth(1).evaluate(e=>e===document.activeElement));
  await key('ArrowUp');await key('ArrowUp');
  check('Arrow up restores search',await focused('#page-finder-input'));
  await search.fill('zzz-no-matches');
  await key('ArrowDown');await key('Enter');
  check('Empty search stays open',await focused('#page-finder-input'));
  await key('Escape');
  for(const room of ['markets','portfolios','records']){
   await p.goto(base+'#'+room);
   const tab=p.locator('#mtabs [role=tab][data-view=overview]');
   await tab.focus();await key('ArrowRight');
   check(room+' selected tab receives focus',await focused('#mtabs [role=tab][aria-selected=true]:not([data-view=overview])'));
   check(room+' hidden views not tabbable',await p.locator('.lh-sheet-body > section.view-off').evaluateAll(els=>els.length>0&&els.every(el=>el.inert)));
   await key('Home');
   check(room+' Home returns to overview',await focused('#mtabs [data-view=overview][aria-selected=true]'));
  }
  const row=p.locator('#coverage .crow[data-g]').first(),area=await row.getAttribute('data-g');
  await row.focus();await key('Space');
  check('Coverage opens filtered ledger',await focused('#lq')&&await p.locator('#la').inputValue()===area&&await p.locator('#ledger').evaluate(el=>!el.inert));
  const q=p.locator('#lq');
  await q.fill('Test Search');
  await q.evaluate(el=>el.setSelectionRange(2,2));
  await p.waitForTimeout(320);
  check('Search preserves caret and casing',await q.evaluate(el=>el.selectionStart===2&&el.value==='Test Search'));
  await q.fill('');await key('Tab');await p.waitForTimeout(330);
  check('Search leaves focus alone',await focused('#ls'));
  await p.locator('#la').selectOption({label:'All areas'});
  await p.locator('#ls').selectOption('all');
  for(const width of [1920,1440,1280,1024,768,390,320]){
   await p.setViewportSize({width,height:900});
   check('Ledger fits '+width,await p.locator('#ledger .pager').evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.getBoundingClientRect().right<=innerWidth));
  }
  await p.locator('#lnext').click();
  check('Pagination retains focus',await focused('#lnext,#lprev')&&(await p.locator('.pager .src').innerText()).startsWith('Page 2 '));
  await q.fill('Pending');
  await p.evaluate(()=>location.hash='quant');
  await p.locator('#automatic-ticker').waitFor();
  await p.waitForTimeout(320);
  check('No stale search after navigation',await q.count()===0);
  assert.deepEqual(errors,[]);
  return {checks};
 }finally{await p.close()}
}
