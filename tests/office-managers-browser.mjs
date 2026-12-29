// Browser checks on the published Office bundle, with isolated storage and downloads.
export async function run(original,base='http://127.0.0.1:4175/office/'){
 const checks=[];
 for(const width of [1440,390]){
  const errors=[];
  const p=await original.context().browser().newPage({viewport:{width,height:920},
   colorScheme:width===390?'light':'dark',reducedMotion:'no-preference'});
  p.setDefaultTimeout(10000);
  p.on('pageerror',e=>errors.push(e.message));
  const q=s=>p.locator(s).first();
  const check=(name,ok)=>{if(!ok)throw Error(width+' '+name);checks.push(width+' '+name)};
  const close=async()=>{await p.keyboard.press('Escape');await q('.mf-dialog').waitFor({state:'detached'})};
  try{
   await p.goto(base+'#market/managers');
   await q('.mf-entry').waitFor();
   if(width===390){
    check('First eight holdings',await p.locator('.mf-entry').count()===8);
    await q('[data-more]').click();
    await p.evaluate(()=>scrollTo(0,0));
   }
   check('Pershing holdings',await p.locator('.mf-entry').count()===16);
   check('Table first',await q('.mf-visual').isHidden()&&await q('[data-visual]').getAttribute('aria-expanded')==='false');
   check('Full width ledger',await q('.mf-ledger').evaluate(el=>el.clientWidth===el.parentElement.clientWidth));
   await q('[data-visual]').click();
   check('Concentration map',await p.locator('.mf-node').count()===(width===390?8:12));
   check('No source labels',await p.locator('.mf a[href^="https:"]:visible').count()===0);
   check('No decorative orbit',await p.locator('.mf .lh-orbit').count()===0);
   check('Transparent map',await q('.mf-orb').getAttribute('fill')==='transparent');
   await p.emulateMedia({reducedMotion:'reduce'});
   check('Reduced motion',await q('.mf-orb').evaluate(el=>getComputedStyle(el).animationName==='none'));
   check('Fits viewport',await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await q('.mf-node').press('Enter');await q('.mf-dialog').waitFor();
   check('Filing links collapsed',!await q('.mf-dialog details a').isVisible());
   await close();
   await q('[data-visual]').click();
   check('Holdings preserved',await q('.mf-visual').isHidden()&&await p.locator('.mf-entry').count()===16);
   const search=q('input[aria-label="Search holdings"]');
   await search.fill('unknown___');
   check('No matches',await q('.mf-empty').isVisible()&&await q('[data-csv]').isDisabled());
   await search.fill('MSFT');
   check('Ticker search',await p.locator('.mf-entry').count()===1);
   const [file]=await Promise.all([p.waitForEvent('download'),q('[data-csv]').click()]);
   check('CSV export',file.suggestedFilename().endsWith('2026-09-30.csv')&&!await file.failure());
   await q('.mf-entry').click();
   check('Other managers',await p.locator('.mf-dialog .mf-option').count()>1);
   await close();await search.fill('');
   await q('[data-filings]').click();
   check('SEC links',await p.locator('.mf-dialog a[href*="sec.gov/Archives/"]').count()>=2);
   await close();await q('[data-compare-managers]').click();
   await q('#mf-peer').selectOption('0001350694');
   check('Shared holdings',await p.locator('.mf-twin').count()>0);
   await close();
   await q('[data-browse]').click();
   check('Coverage',await p.locator('.mf-dialog .mf-option').count()===22);
   const find=q('input[aria-label="Search managers"]');
   await find.fill('Bridgewater');await find.press('Enter');
   await p.locator('.mf h1').filter({hasText:'Bridgewater'}).waitFor();
   await q('[data-filter=New]').click();
   check('New positions',await q('.mf-change').innerText()==='New');
   await q('.mf-period a').click();
   await q('.mf-period a:first-child[aria-current=page]').waitFor();
   check('Base quarter has no change filters',!await q('.mf-filters').count());
   if(width===1440){
    await p.goto(base+'#markets');
    await q('#deep .dx-sample').waitFor();
    await q('#mtabs [data-view=us]').click();
    await q('#us [data-connect]').click();
    await q('.dx-drawer [data-tab=owners]').click();
    await q('.dx-drawer a[href="#market/managers"]').waitFor();
    check('US instrument links to managers',await q('.dx-drawer .dx-related[href^="#market/managers/"]').isVisible());
   }
   check('Clean runtime '+errors.join(', '),!errors.length);
  }finally{await p.close()}
 }
 return {checks};
}
