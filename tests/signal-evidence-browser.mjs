import assert from 'node:assert/strict';
import {keys,chosen,evaluate} from '../signal-performance.js';

export async function run(page,base){
 const checks=[],errors=[],check=(ok,msg)=>{assert.ok(ok,msg);checks.push(msg);};
 page.on('pageerror',err=>errors.push(err.message));
 const q=s=>page.locator('.stock-signals '+s),click=s=>q(s).click();
 const m=s=>page.locator('.market-scan '+s),go=s=>m(s).click();
 const load=page.waitForResponse(r=>r.url().includes('/data/signal-history.json'),{timeout:90000});
 await page.goto(base+'?signal=backtest#quant/view/signals');
 const {records}=await (await load).json();
 await q('select[data-rule]').waitFor({timeout:60000});
 const select=(field,value)=>q('select[data-'+field+']').selectOption(String(value));
 const back=async()=>{await page.goBack();await q('[data-mode=backtest]').waitFor();};
 for(const market of ['US','IDX']){
  const test=(ok,msg)=>check(ok,market+' '+msg);
  const list=records.filter(r=>r.kind==='replay'&&r.market===market);
  await click('[data-market='+market+']');
  await click('[data-window="1"]');
  await select('dataset','replay');await select('hold',1);await select('cost',0);
  test(await q('select[data-rule] option').count()===13,'all rules');
  for(const key of keys){
   await select('rule',key);
   const expected=chosen(list[0],1,key).length;
   test(await q('[data-cohort]').count()===list.length&&await q('.ev-members span').count()===expected,key+' historical membership');
   if(['outperform','strength'].includes(key))test((await q('.ev-panel').innerText()).includes('No verified sector'),'no retroactive classification');
   if(!['strength','consensus','radar'].includes(key)){
    await click('[data-current-rule]');
    test(await m('[data-test-preset='+key+']').isVisible(),key+' current preset');
    await go('[data-test-preset='+key+']');
    test(await q('select[data-rule]').inputValue()===key,key+' return to backtest');
   }
  }
  await select('rule','recovery');await click('[data-current-rule]');
  await m('[data-screen-name]').fill('Recovery');await go('[data-screen-save]');await go('[data-research=alerts]');
  await go('[data-saved="0"] [data-test-preset=recovery]');
  test(await q('select[data-rule]').inputValue()==='recovery','saved screen to base preset');
  for(const mode of ['strength','consensus','radar']){
   await click('[data-mode='+mode+']');await click('[data-action=test]');
   test(await q('select[data-rule]').inputValue()===mode,mode+' test signal');
  }
  await select('rule','recovery');await select('cost',10);
  await click('[data-page-view=leaderboard]');
  const {rows}=evaluate(list,1,1,10);
  test(await q('[data-evidence-rule]').count()===keys.length,'leaderboard coverage');
  for(const [j,r] of rows.entries()){
   const b=q('[data-evidence-rule]').nth(j);
   test(await b.getAttribute('data-evidence-rule')===r.key&&(await b.locator('strong').innerText()).includes(r.excess===undefined?'—':r.excess.toFixed(2)+' pp'),r.key+' net excess and position');
  }
  await click('[data-evidence-rule=recovery]');
  test(await q('select[data-rule]').inputValue()==='recovery'&&await q('select[data-cost]').inputValue()==='10','drill down');
  await q('[data-cohort]').last().click();
  test((await q('.ev-panel').innerText()).includes('Selection on '+list.at(-1).date),'switch date');
  await select('hold',60);
  test((await q('[data-cohort]').first().innerText()).includes('Pending'),'no early return');
  await select('dataset','forward');
  test(await q('[data-cohort]').count()===records.filter(r=>r.market===market&&r.kind==='forward').length,'forward isolated');
  await select('dataset','replay');await select('hold',1);
  await click('.ev-members summary');await q('[data-report-member]').first().click();
  test(await m('[data-report-daily]').isVisible()&&await m('[data-report-sector]').isVisible(),'stock report links');
  await back();
  for(const [action,selector] of [['screen','.screen-feedback'],['heatmap','.map-tile'],['track','[data-start-run]']]){
   await click('[data-cohort-act='+action+']');
   await m(selector).first().waitFor({timeout:5000});
   test(true,'current '+action);
   await back();
  }
  await click('[data-regime-link]');test(await m('[data-regime-window]').count()===3,'benchmark regime');await back();
 }
 for(const width of [320,390,830,1440]){
  await page.setViewportSize({width,height:980});
  for(const mode of ['backtest','leaderboard']){
   await click('[data-mode='+mode+']');
   check(await q('.ev-head').isVisible()&&await q('button.ev-row').evaluateAll(rows=>rows.length>0&&rows.every(row=>row.scrollWidth<=row.clientWidth+1)),mode+' shared headers and aligned rows '+width);
   check(await q('.ev-panel').evaluate(el=>el.clientWidth>0&&el.scrollWidth<=el.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1),mode+' fits '+width);
  }
 }
 await page.reload();await q('.ev-summary').waitFor({timeout:60000});
 check(await q('[data-market=IDX]').getAttribute('aria-pressed')==='true','IDX and leaderboard survive reload');
 const path='**/data/signal-history.json*';
 await page.route(path,route=>route.abort());
 await page.reload();await q('[data-retry-history]').waitFor({timeout:60000});
 check(await q('[data-evidence-rule]').count()===0,'unavailable ledger shows no results');
 await page.unroute(path);await click('[data-retry-history]');
 await q('.ev-summary').waitFor({timeout:60000});
 check(await q('[data-evidence-rule]').count()===13,'retry with original ledger');
 return {checks,errors};
}
