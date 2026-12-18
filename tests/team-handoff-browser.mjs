import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
export async function run(page,base){
 const checks=[];
 await page.goto(base+'#records');
 await page.locator('#mtabs [data-view=publications]').click();
 const ruler=page.locator('#publications .ruler2');
 await ruler.waitFor();
 assert.ok(await ruler.locator('.axis i').count()<=13);
 const dates=await page.evaluate(()=>[...window.RECORDS.publications.map(p=>p.publishedAt),window.RECORDS.generatedAt]);
 assert.deepEqual((await ruler.locator('time').evaluateAll(nodes=>nodes.map(n=>n.dateTime))).sort(),dates.sort());
 for(const width of [320,768,1440]){
  await page.setViewportSize({width,height:900});
  assert.ok(await ruler.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
 }
 checks.push('Bounded publication timeline retains each UTC date and time');
 const tab=page.locator('#mtabs [data-view=handoff]');
 await tab.click();
 const host=page.locator('#handoff');
 const copy=host.locator('[data-copy]');
 assert.ok(await copy.isDisabled());
 await host.locator('[name=task]').fill('Review <b>OBS</b>');
 await host.locator('[name=action]').fill('Verify sources');
 await host.locator('[name=next]').selectOption({label:'Claude'});
 const text=await host.locator('pre').textContent();
 assert.match(text,/ASTRA 01 → Claude/);
 assert.equal(await host.locator('pre b').count(),0);
 checks.push('Literal text preview');
 const pending=page.waitForEvent('download');
 await host.locator('[data-download]').click();
 const file=await pending;
 assert.equal(await readFile(await file.path(),'utf8'),text);
 checks.push('Plain text export matches preview');
 await page.goto(base+'#overview');
 await page.locator('main[data-room=overview]').waitFor();
 await page.goto(base+'#records');
 await tab.click();
 assert.equal(await host.locator('pre').textContent(),text);
 checks.push('Draft survives room changes');
 for(const width of [1440,1024,768,730,390,320]){
  await page.setViewportSize({width,height:900});
  assert.ok(await host.evaluate(el=>document.documentElement.scrollWidth<=innerWidth&&el.scrollWidth<=el.clientWidth+1));
  checks.push('Handoff '+width);
 }
 await page.reload();await tab.click();
 assert.equal(await host.locator('[name=task]').inputValue(),'');
 checks.push('Draft cleared on reload');
 return {checks};
}
