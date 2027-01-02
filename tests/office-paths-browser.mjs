import assert from 'node:assert/strict';

// Synthetic records stay in this ephemeral context.
export async function run(original,base){
 const p=await original.context().browser().newPage({viewport:{width:320,height:850},reducedMotion:'reduce',colorScheme:'light'});
 p.setDefaultTimeout(12000);
 const errors=[],checks=[];
 const check=(label,ok)=>{assert.ok(ok,label);checks.push(label)};
 const q=s=>p.locator(s);
 const goto=key=>p.goto(base+'#'+key);
 const tab=id=>q('#mtabs [role=tab][data-view="'+id+'"]');
 const active=id=>tab(id).evaluate(el=>el.getAttribute('aria-selected')==='true');
 const fits=label=>p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth).then(ok=>check(label,ok));
 p.on('pageerror',e=>errors.push(e.message));
 try{
  await goto('overview');await q('.cc-tiles').waitFor();
  check('All overview shortcuts fit',await q('.lh-overview-jumps button:visible').count()===7);
  await fits('Overview at 320');
  await goto('macro');await tab('compare').click();
  const metric=q('.cmp-picker select');
  for(const id of ['gdp','cpi','policy','yield']){
   await metric.selectOption(id);
   check('Exactly two visible columns for '+id,await q('.cmp th:visible').count()===2&&await q('.cmp th[data-s='+id+']').isVisible());
   check('No sideways scrolling for '+id,await q('.cmpwrap').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  }
  await q('.cmp th[data-s=yield] button').press('Enter');
  check('Keyboard sorting retains focus',await q('.cmp th[data-s=yield]').evaluate(el=>el.getAttribute('aria-sort')==='ascending'&&el.contains(document.activeElement)));
  const yields=await q('.cmp tr[data-iso] td:last-child').allTextContents();
  check('Missing values remain last',yields.at(-1)==='—'&&yields[0]!=='—');
  await q('.cmp tr[data-iso] button').first().press('Enter');
  check('Country opens overview',await active('overview'));
  for(const [route,section,query] of [['macro','sources','id-gdp'],['markets','msources','AAPL']]){
   if(route!=='macro')await goto(route);
   await tab(section).click();
   const search=q('#'+section+' .ledger-search input');
   await search.fill(query);
   const visible=q('#'+section+' .ledger tbody tr:visible');
   check(section+' keeps the matching row',await visible.count()>0&&(await visible.first().textContent()).toLowerCase().includes(query.toLowerCase()));
   await search.fill('TEST-ONLY-NO-RESULT');
   check(section+' shows empty state',!await visible.count()&&await q('#'+section+' [role=status]').innerText().then(s=>s.includes('No matches')));
   await search.clear();
   check(section+' restores sources',await visible.count()>10);
   await fits(section+' on mobile');
  }
  await tab('bonds').click();
  await q('#bondetf .sec-head h2').waitFor();
  check('Bond ETF description sits below its title',await q('#bondetf .sec-head').evaluate(head=>
   head.querySelector('p').getBoundingClientRect().top>=head.querySelector('h2').getBoundingClientRect().bottom-1));
  await goto('market/macro/id/economy');
  await q('.macro-scorecard').waitFor();
  check('Sticky macro navigation covers scrolled text',await q('.macro-section-nav').evaluate(el=>{
   const style=getComputedStyle(el);
   return style.position==='sticky'&&style.backgroundColor.startsWith('rgb(');
  }));
  const rows=q('[data-scorecard-row]'),count=await rows.count(),available=await q('[data-scorecard-row]:not(.pulse-unavailable)').count();
  check('Counts match the actual published series',count>0&&(await q('.macro-scorecard>header').innerText()).includes(available+' of '+count));
  check('Compact indicator list',await q('.pulse-card:visible').count()===3);
  await q('.scorecard-more>summary').click();
  check('All indicators reachable',await q('.pulse-card:visible').count()===count);
  await goto('records');await tab('ledger').click();await q('#lq').waitFor();
  await goto('markets');await tab('idx').click();
  await p.goBack();await q('#lq').waitFor();
  check('Back restores ledger',await active('ledger'));
  await p.goForward();await q('#idx .wl-rows').first().waitFor();
  check('Forward restores IDX',await active('idx'));
  await goto('portfolios');await q('.pgroups button').click();
  await q('#record-form [name=name]').fill('TEST ONLY - Audit');
  await q('#record-form [name=openingCash]').fill('1000');
  await q('#record-form [type=submit]').click();
  await q('[data-kind=detail]').waitFor();
  await goto('portfolios');await q('[data-kind=paper]').waitFor();await tab('journal').click();
  await q('#journal .lh-portfolio-list a').first().click();
  await q('[data-kind=detail]').waitFor();
  check('Choosing an account retains Journal',await active('journal')&&await q('.journal-action').isVisible());
  await goto('decisions');await q('#decisions .empty-state').waitFor();
  check('Standalone journal has no account-only tabs',!await q('#mtabs').isVisible());
  await goto('market/bonds');await q('.market-chart-controls select').first().waitFor();
  await fits('Bond instrument fits at 320');
  check('No page errors',errors.length===0);
  return {checks};
 }finally{await p.close()}
}
