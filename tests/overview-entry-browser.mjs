import assert from 'node:assert/strict';
export async function run(original,base){
 const checks=[];
 const context=await original.context().browser().newContext({viewport:{width:390,height:844}});
 try{
  for(const hash of ['#market','#markets','#macro']){
   const page=await context.newPage();
   await page.goto(base+hash);
   await page.locator('main[data-room="overview"] .cc-map-plot').waitFor();
   assert.equal(new URL(page.url()).hash,'#overview');
   assert.equal(await page.evaluate(()=>scrollY),0);
   assert.equal(await page.locator('[data-map-pause],.lh-art-toggle').count(),0);
   assert.equal(await page.locator('.cc-matrix-grid i').first().evaluate(el=>getComputedStyle(el).borderRadius),'0px');
   checks.push('Startup '+hash);
   await page.goto(base+hash);
   await page.locator('main:not([data-room="overview"])').waitFor();
   await page.evaluate(()=>scrollTo({top:500,behavior:'instant'}));
   await page.reload();
   await page.locator('main[data-room="overview"] .cc-map-plot').waitFor();
   assert.equal(await page.evaluate(()=>scrollY),0);
   checks.push('Reload '+hash);
   await page.close();
  }
  const page=await context.newPage();
  await page.goto(base+'#market/us');
  await page.locator('.trade-tape').first().waitFor();
  checks.push('Explicit instrument link');
  await page.reload();
  await page.locator('main[data-room=overview]').waitFor();
  checks.push('Instrument reload returns to Overview');
  return {checks};
 }finally{await context.close()}
}
