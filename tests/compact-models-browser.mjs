import {chooseLab} from './choose-lab.mjs';
import assert from 'node:assert/strict';

export async function run(page,base){
 const checks=[];
 await page.goto(base+'#quant/view/overview');
 const input=page.locator('#automatic-ticker');
 await input.fill('BBCA');
 await page.locator('#automatic-tickers option[value="IDX:BBCA"]').waitFor({state:'attached'});
 assert.ok(await page.locator('#automatic-tickers option').count()<=40);
 checks.push('Search includes IDX without mounting the whole directory');
 await input.fill('AAPL');
 await page.locator('#ticker-form').evaluate(form=>form.requestSubmit());
 await page.locator('[data-model-view=scenarios]').waitFor({state:'attached',timeout:90000});
 await chooseLab(page,'models');
 const out=page.locator('#advanced-output');
 const id=await out.evaluate(el=>el._study.id);
 for(const width of [1440,1024,768,390,320]){
  await page.setViewportSize({width,height:900});
  for(const value of ['returns','volatility','regimes','risk','exposures','scenarios']){
   if(width>=800)await page.locator('[data-model-view="'+value+'"]').click();
   else await page.locator('#advanced-view').selectOption(value);
   await page.locator('#advanced-view-output[data-chart-view="'+value+'"]').waitFor();
   assert.equal(await out.evaluate(el=>el._study.id),id);
   assert.equal(await page.locator('[data-model-view][aria-pressed=true]').count(),1);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,width+' '+value);
   checks.push(width+' '+value);
  }
 }
 return {checks};
}
