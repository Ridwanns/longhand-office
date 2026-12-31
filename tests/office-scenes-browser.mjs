import assert from 'node:assert/strict';

export async function run(original,base='http://127.0.0.1:4175/office/'){
 const checks=[],errors=[];
 for(const width of [1440,390]){
  const p=await original.context().browser().newPage({viewport:{width,height:900},reducedMotion:'reduce',colorScheme:width===390?'light':'dark'});
  p.setDefaultTimeout(12500);
  const q=s=>p.locator(s),go=path=>p.goto(base+'#'+path),tab=id=>q('#mtabs [role=tab][data-view="'+id+'"]').click();
  const check=(label,test)=>{assert.ok(test,width+' '+label);checks.push(width+' '+label)};
  const fit=async label=>check(label+' fits',await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>document.addEventListener('securitypolicyviolation',e=>(window.blocked||=[]).push(e.violatedDirective)));
  try{
   await p.goto(base);await q('#office-explore').waitFor();
   if(width===390)await q('#theme-toggle').click();
   check('Expected active theme',await q('html').getAttribute('data-theme')===(width===390?'light':'dark'));
   await go('portfolios');
   await q('.lead-sec .scene-sky button').first().click();
   for(const id of ['holdings','journal','income','pricing','performance','reconcile']){
    if(id!=='holdings')await tab(id);
    const fig=q('#'+id+' .ledger-example');
    await fig.waitFor();
    const slider=fig.locator('input');
    const start=await fig.locator('output').textContent();
    await slider.press('End');
    check(id+' responds',start!==await fig.locator('output').textContent());
    await fig.locator('button').click();
    check(id+' resets',start===await fig.locator('output').textContent());
    await fit(id);
   }
   await q('#reconcile .scene-create').click();
   await q('#record-form').waitFor();
   check('Create button opens existing form',await q('#editor').isVisible());
   await p.keyboard.press('Escape');
   await go('records');
   await q('.scene-sky button').first().click();
   const pub=q('.publication-inspector input');
   await pub.press('Home');
   const first=await pub.getAttribute('aria-valuetext');
   await pub.press('End');
   check('Time selection',first!==await pub.getAttribute('aria-valuetext'));
   await q('.pubrow').first().click();
   check('Timeline selects row',first===await pub.getAttribute('aria-valuetext'));
   await go('macro');
   for(const id of ['pulse','winds','region']){
    await tab(id);
    const thumb=q('#'+id+' .read-series').first();
    await thumb.click();
    const detail=q('.detail-history'),chart=detail.locator('[role=slider]');
    await chart.press('Home');
    const text=await chart.getAttribute('aria-valuetext');
    await chart.press('End');
    check(id+' keyboard crosshair',text!==await chart.getAttribute('aria-valuetext'));
    await detail.locator('summary').click();
    check(id+' exact values',await detail.locator('tr').count()===Number(await chart.getAttribute('aria-valuemax')));
    await fit(id);
    await p.keyboard.press('Escape');
    await detail.waitFor({state:'detached'});
   }
   await tab('rates');
   const chart=q('#rates svg[role=slider]').first();
   await chart.press('Home');
   check('Macro chart keys',await chart.getAttribute('aria-valuenow')==='1');
   await go('markets');await tab('commodities');
   const asset=q('#commodities svg[role=slider]').first();
   await asset.press('Home');
   check('Commodity chart keys',await asset.getAttribute('aria-valuenow')==='1');
   await go('market/power');
   const plot=q('.obs-chart').first();
   await plot.locator('[data-range]').first().click();
   await plot.locator('[data-anchor]').click();
   await plot.locator('input').press('Home');
   check('Price reference',(await plot.locator('output').textContent()).includes('vs '));
   await plot.locator('[data-enlarge]').click();await fit('Expanded plot');
   await plot.locator('[data-enlarge]').press('Escape');
   check('Escape compacts',await plot.locator('[data-enlarge]').getAttribute('aria-pressed')==='false');
   await go('market/crypto');
   for(const name of ['Derivatives','Stablecoins','DeFi']){
    await q('[data-option="'+name+'"]').click();
    const bars=q('.rank-track button');
    await bars.first().waitFor();
    await q('.rank-legend select').selectOption({index:1});
    check(name+' sort',await bars.count()>=2);
    await bars.nth(1).click();
    check(name+' selected',await bars.nth(1).getAttribute('aria-pressed')==='true');
    await q('.rank-legend input').fill('NoResultsExpected');
    check(name+' filter',await q('.obs-table tbody tr:visible').count()===0);
    await fit(name);
   }
   await q('[data-option="Bitcoin network"]').click();
   const fee=q('.chain-study input');
   const old=await q('.chain-study output').textContent();
   await fee.press('End');
   check('Network fee size',old!==await q('.chain-study output').textContent());
   await q('[data-option=Compare]').click();
   const pair=q('.obs-pair input');
   await pair.press('Home');
   check('Comparison cursor',(await q('.pair-read').textContent()).startsWith('Sample 1 · '));
   await go('market/filings');
   await q('.rank-track button').first().waitFor();await fit('Statements');
   await go('quant');await q('#lab-overview .scene-sky button').first().click();
   await q('#lab-models').waitFor();check('Research scene opens models',await q('#lab-models').isVisible());
   await q('#lab-models .office-trace[aria-label^="ACWI"]').waitFor();
   await go('quant/view/trading');
   await q('#lab-trading canvas').first().waitFor();
   await go('quant/view/models');
   const sample=q('#lab-models .model-sample');
   await sample.locator('.office-trace[aria-label^="ACWI"]').waitFor();
   check('Trading to Models keeps chart visible',await sample.locator('output').isVisible());
   await sample.locator('select').selectOption('GLD');
   const history=sample.locator('.office-trace[aria-label^="GLD"]');
   await history.press('Home');
   check('Gold history cursor',(await history.getAttribute('aria-valuenow'))==='1');
   await fit('Model history');
   for(const desk of ['us','idx','bonds','commodities']){
    await go('market/'+desk);
    const leaders=q('.desk-leaders');
    const yearly=leaders.getByRole('button',{name:'1Y',exact:true});
    await yearly.click();
    const entries=leaders.locator('.leader-group button');
    check(desk+' year',await yearly.getAttribute('aria-pressed')==='true'&&await entries.count()>=2);
    const initial=await leaders.locator('output').textContent();
    await entries.last().click();
    check(desk+' selected',initial!==await leaders.locator('output').textContent());
    await fit(desk+' ranking');
   }
   await go('market/macro/us/sources');
   const filter=q('.ledger-search input');
   await filter.fill('NoResultsExpected');
   check('Filter sources',await q('details.context-source:visible').count()===0);
   await q('.ledger-search button').click();
   check('Restore sources',await q('details.context-source:visible').count()>0);
   await fit('Macro ledger');
   assert.deepEqual(await p.evaluate(()=>window.blocked||[]),[]);
  }finally{await p.close()}
 }
 assert.deepEqual(errors,[]);
 return {checks};
}
