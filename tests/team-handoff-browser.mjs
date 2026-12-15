import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
export async function run(page,base){
 const checks=[];
 await page.goto(base+'#records');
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
