import assert from 'node:assert/strict';
import {chooseLab} from './choose-lab.mjs';

export async function run(page,base){
 const checks=[],errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 for(const [market,ticker] of [['IDX','BBCA'],['US','AAPL']]){
  await page.goto(base+'#quant/view/overview');
  const input=page.locator('#automatic-ticker');
  await input.fill(market+':'+ticker);
  await page.locator('#ticker-form').evaluate(f=>f.requestSubmit());
  await page.locator('[data-model-view=scenarios]').waitFor({state:'attached',timeout:90000});
  await chooseLab(page,'models');
  for(const h of [5,20]){
   const model=page.locator('[data-ensemble="'+h+'"]');
   await model.locator('summary').click();
   assert.equal(await model.locator('dt').count(),3);
   assert.match(await model.innerText(),/completed market windows/);
   await model.locator('button').click();
   await page.locator('#lab-comparison .mc-track').waitFor();
   assert.equal(await page.locator('[data-mc-duel][aria-pressed=true]').getAttribute('data-mc-duel'),market+'-'+h);
   assert.equal(await page.locator('.mc-detail h3').innerText(),'Ensemble');
   checks.push(market+' '+ticker+' '+h+' opens its own ensemble comparison');
   await chooseLab(page,'models');
  }
  await page.goto('about:blank');
 }
 assert.deepEqual(errors,[]);
 return {checks,errors};
}
