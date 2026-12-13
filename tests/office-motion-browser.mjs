import assert from 'node:assert/strict';

export async function run(original,base='http://127.0.0.1:4175/office/'){
 const page=await original.context().browser().newPage(),checks=[];
 const motion=async(selector,name)=>{
  const target=page.locator(selector).first();
  await target.waitFor({state:'attached'});
  // A chart can replace its SVG while the newly opened desk is sizing.
  await page.waitForFunction(({selector,name})=>{
   const el=document.querySelector(selector);
   return el&&getComputedStyle(el).animationName.split(', ').includes(name);
  },{selector,name},{timeout:3000});
  const names=await target.evaluate(el=>getComputedStyle(el).animationName.split(', '));
  assert.ok(names.includes(name),selector+' expected '+name+' got '+names);
  checks.push(selector+' '+name);
 };
 try{
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto(base+'#overview');
  await motion('[data-global-dots] .cc-trace','office-route');
  const trace=page.locator('.cc-trace').first();
  assert.equal(await trace.evaluate(e=>getComputedStyle(e).animationIterationCount),'infinite');
  await page.locator('[data-map-pause]').click();
  assert.equal(await trace.evaluate(e=>getComputedStyle(e).animationPlayState),'paused');
  await page.locator('[data-map-pause]').click();
  assert.equal(await trace.evaluate(e=>getComputedStyle(e).animationPlayState),'running');
  await page.locator('[data-global-country]').selectOption('IDN');
  await motion('[data-country="IDN"].active','office-locate');
  await motion('.cc-index-tape>div','office-read');
  await page.emulateMedia({reducedMotion:'reduce'});
  await motion('.cc-trace','none');
  await motion('[data-country="IDN"].active','none');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto(base+'#macro');
  await motion('#countries','office-arrive');
  await page.locator('#indseg [data-i="cpi"]').click();
  await motion('#dek>div','office-read');
  await page.locator('#rows [data-iso="USA"]').click();
  await motion('#countries .sel[data-iso="USA"]','office-locate');
  await motion('#dossier .ind','office-read');
  await page.emulateMedia({reducedMotion:'reduce'});
  await motion('#countries .sel','none');
  await motion('#dossier .ind','none');
  for(const [route,selector] of Object.entries({markets:'.lh-sheet-markets .tiles>.tile',quant:'.quant-head',portfolios:'.pgroups>.pg',records:'.tally>div','market/us':'#market-board'})){
   await page.emulateMedia({reducedMotion:'no-preference'});
   await page.goto(base+'#'+route);
   await motion(selector,'office-arrive');
   if(route==='markets'){
    await page.locator('#mtabs [role=tab][data-view=bonds]').click();
    await motion('#bonds .pc .cv','office-read');
   }
   await page.emulateMedia({reducedMotion:'reduce'});
   if(route==='markets')await motion('#bonds .pc .cv','none');
   await motion(selector,'none');
  }
  return {checks};
 }finally{await page.close()}
}
