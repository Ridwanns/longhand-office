import assert from 'node:assert/strict';
import {chooseLab} from './choose-lab.mjs';
import {benchmark as original} from '../equity-benchmark.js';
import {ranking,comparisonData as benchmark,matchup} from '../model-comparison.js';

export async function run(page,base){
 const checks=[],errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 page.on('console',msg=>{
  if(msg.type()==='error'&&msg.text().includes('Content Security Policy'))errors.push(msg.text());
 });
 await page.goto(base+'#quant/view/comparison');
 const panel=page.locator('#lab-comparison'),track=panel.locator('.mc-track');
 await track.waitFor({timeout:30000});
 assert.equal(await page.locator('[data-lab-pane]:visible').count(),1);
 checks.push('Direct URL opens only model comparison without creating a ticker run');
 const detail=panel.locator('.mc-detail');
 assert.equal(await detail.locator('h3').innerText(),'Ensemble');
 assert.equal(await detail.locator('[data-mc-reference]').inputValue(),'Adaptive');
 assert.equal(await detail.locator('.mc-weight-keys span').count(),3);
 assert.equal(await detail.locator('.mc-ribbon rect').count(),3);
 const expand=panel.locator('[data-mc-expand]');
 assert.equal(await expand.getAttribute('aria-expanded'),'false');
 assert.deepEqual(await panel.locator('[data-mc-model]:visible').evaluateAll(bs=>bs.map(b=>b.dataset.mcModel)),
  ranking(benchmark.cohorts['IDX-20-2026'],'rmse').filter(r=>r.rank<=4||r.name==='Ensemble'||r.name==='Shrinkage').map(r=>r.name));
 assert.equal(await panel.locator('[data-heat=best]:visible').count(),4);
 await track.press('Home');
 assert.match(await panel.locator('.mc-readout').innerText(),/No matched windows/);
 assert.equal(await panel.locator('.mc-months>span').count(),12);
 await track.press('End');
 assert.equal(await detail.locator('.mc-stress').isVisible(),false);
 await detail.locator('.mc-analysis>summary').click();
 await panel.locator('.mc-comparisons>summary').click();
 checks.push('Compact ranking and correct gaps on the twelve-month axis');
 assert.ok(await panel.locator('.mc-scale path:last-child').evaluateAll(paths=>paths.length===4&&paths.every(p=>p.getTotalLength()>0)));
 assert.ok((await detail.locator('.mc-stress').innerText()).includes('Different start dates'));
 await detail.locator('.mc-stress summary').click();
 assert.match(await detail.locator('.mc-stress').innerText(),/7,927 shifted windows/);
 checks.push('Default ensemble weights, original benchmark and separate start-date check');
 for(const mode of ['prior','EqualMix','Stack','Zero','field']){
  await panel.locator('[data-mc-mode]').selectOption(mode);
  for(const group of ['US-5','US-20','IDX-5','IDX-20']){
   const duel=panel.locator('[data-mc-duel="'+group+'"]');
   await duel.click();
   const pair=matchup(group,'2026','rmse',mode);
   assert.equal(await duel.getAttribute('aria-pressed'),'true');
   assert.equal(await detail.locator('[data-mc-reference]').inputValue(),pair.base);
   assert.equal(await detail.locator('.mc-score strong').innerText(),(100*pair.score).toFixed(4));
   assert.equal(await detail.locator('h3').innerText(),'Ensemble');
   checks.push('Matched reference '+mode+' '+group);
  }
 }
 await panel.locator('.mc-method summary').click();
 const [weights]=await Promise.all([page.waitForEvent('download'),panel.locator('[data-mc-weights]').click()]);
 assert.equal(weights.suggestedFilename(),'Longhand-weights-2025-2026.csv');
 await panel.locator('.mc-method summary').click();
 checks.push('Export fitted weights and training cutoffs');
 for(const year of ['2025','2026']){
  await panel.locator('[data-mc-year="'+year+'"]').click();
  for(const key of ['rmse','mae','direction','brier','loss']){
   await panel.locator('[data-mc-metric="'+key+'"]').click();
   assert.equal(await panel.locator('[data-mc-duel]').count(),['brier','loss'].includes(key)?0:4);
   for(const id of ['IDX-5','IDX-20','US-5','US-20']){
    await panel.locator('[data-mc-sort="'+id+'"]').click();
    const scores=ranking(benchmark.cohorts[id+'-'+year],key);
    const sorted=await panel.locator('[data-mc-model]').evaluateAll(bs=>bs.map(b=>b.dataset.mcModel));
    assert.deepEqual(sorted,scores.map(r=>r.name));
    assert.equal(await panel.locator('[data-chosen=true] [data-mc-model]').getAttribute('data-mc-model'),scores[0].name);
    checks.push(year+' '+key+' '+id+' rankings');
   }
  }
 }
 await panel.locator('[data-mc-metric=rmse]').click();
 await expand.click();
 assert.equal(await panel.locator('[data-mc-model]:visible').count(),16);
 await panel.locator('[data-column=IDX-5][data-mc-cell=Shrinkage]').click();
 assert.equal(await panel.locator('.mc-detail h3').innerText(),'Shrinkage');
 assert.ok((await panel.locator('.mc-split').innerText()).includes('IDX · 5 sessions'));
 await track.press('Home');
 assert.equal(await track.getAttribute('aria-valuenow'),'1');
 await track.press('ArrowRight');
 assert.equal(await track.getAttribute('aria-valuenow'),'2');
 await track.press('End');
 assert.equal(await track.getAttribute('aria-valuenow'),await track.getAttribute('aria-valuemax'));
 const box=await track.boundingBox();
 await page.mouse.move(box.x+box.width*.02,box.y+10);
 assert.equal(await track.getAttribute('aria-valuenow'),'1');
 checks.push('Cell cross-selection and keyboard and pointer chart inspection');
 await panel.locator('[data-mc-reference]').selectOption('Adaptive');
 assert.match(await panel.locator('.mc-score').innerText(),/Adaptive/);
 await panel.locator('[data-mc-year="2025"]').click();
 await panel.locator('[data-column=US-20][data-mc-cell=AR1]').click();
 assert.match(await panel.locator('.mc-warning').innerText(),/BULL/);
 await panel.locator('[data-mc-sort=IDX-5]').click();
 checks.push('Reference selection and explicit warning for an explosive AR fit');
 const best=ranking(original.cohorts['IDX-5-2025'],'rmse')[0];
 await panel.locator('[data-mc-pick]').click();
 assert.equal(await panel.locator('[data-chosen=true] [data-mc-model]').getAttribute('data-mc-model'),best.name);
 const [file]=await Promise.all([page.waitForEvent('download'),panel.locator('[data-mc-download]').click()]);
 assert.equal(file.suggestedFilename(),'Longhand-equities-2025-2026.csv');
 checks.push('Frozen winner and CSV download');
 for(const theme of ['light','dark']){
  if(await page.locator('html').getAttribute('data-theme')!==theme)await page.locator('#theme-toggle').click();
  for(const width of [1440,1241,1024,975,768,661,390,320]){
   await page.setViewportSize({width,height:930});
   if(width<660)await panel.locator('[data-mc-group=US-20]').click();
   for(const metric of ['rmse','direction','brier']){
    await panel.locator('[data-mc-metric="'+metric+'"]').click();
    const result=await panel.evaluate(el=>({
     root:document.documentElement.scrollWidth<=innerWidth,
     clipped:[...el.querySelectorAll('button,.mc-plot,.mc-panel,.mc-score,.mc-columns,.mc-row,.mc-pairs,.mc-weights,.mc-duel,.mc-ribbon')].filter(e=>e.clientWidth&&e.scrollWidth>e.clientWidth+2).map(e=>e.outerHTML.slice(0,95))
    }));
    assert.deepEqual(result,{root:true,clipped:[]},theme+' '+width+' '+metric+' '+JSON.stringify(result));
    checks.push(theme+' '+width+' '+metric+' fits');
   }
  }
 }
 await panel.locator('[data-mc-cell=Logistic][data-column=US-20]').click();
 assert.equal(await page.evaluate(()=>document.activeElement.matches('[data-mc-reference]')),true);
 await page.waitForFunction(()=>Math.abs(document.querySelector('.research-views').getBoundingClientRect().top)<1,null,{timeout:3500});
 checks.push('Mobile Research tabs sit at the top after the masthead scrolls away');
 await panel.locator('.mc-back').click();
 assert.equal(await page.evaluate(()=>document.activeElement.matches('[data-mc-model=Logistic]')),true);
 checks.push('Mobile scores move to the chart and return to the selected model');
 await chooseLab(page,'overview');
 await chooseLab(page,'comparison');
 await track.waitFor();
 assert.equal(await panel.locator('[data-mc-metric=brier]').getAttribute('aria-pressed'),'true');
 assert.deepEqual(errors,[]);
 checks.push('Research navigation retains comparison state');
 return {checks,errors};
}
