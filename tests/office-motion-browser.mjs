import assert from 'node:assert/strict';

export async function run(original,base='http://127.0.0.1:4175/office/'){
 const page=await original.context().browser().newPage(),checks=[];
 const motion=async(selector,name)=>{
  const target=page.locator(selector).first();
  await target.waitFor({state:'attached'});
  // A chart can replace its SVG while the newly opened desk is sizing.
  const sample=await page.waitForFunction(({selector,name})=>{
   const el=document.querySelector(selector);
   if(!el)return false;
   const names=getComputedStyle(el).animationName.split(', ');
   return names.includes(name)&&names;
  },{selector,name},{timeout:3000});
  const names=await sample.jsonValue();
  await sample.dispose();
  assert.ok(names.includes(name),selector+' expected '+name+' got '+names);
  checks.push(selector+' '+name);
 };
 try{
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto(base+'#overview');
  const sky=page.locator('#office-sky');
  await sky.waitFor({state:'visible'});
  const skyFrame=()=>sky.evaluate(c=>c.toDataURL());
  const skyNode=await sky.elementHandle();
  assert.ok(await sky.evaluate(c=>{
   const box=c.getBoundingClientRect();
   return box.top===0&&box.left===0&&box.width===document.documentElement.clientWidth&&
    box.height===innerHeight&&getComputedStyle(c).pointerEvents==='none'&&c.getAttribute('aria-hidden')==='true';
  }));
  const initialSky=await skyFrame();
  await page.mouse.move(90,115);
  await page.waitForTimeout(240);
  assert.notEqual(await skyFrame(),initialSky);
  checks.push('Full-screen sky moves behind interactive content');
  await page.locator('.lh-explore').click();
  const canvas=page.locator('.lh-sculpture canvas');
  const capture=()=>canvas.evaluate(c=>c.toDataURL());
  const changes=async previous=>page.waitForFunction(value=>document.querySelector('.lh-sculpture canvas')?.toDataURL()!==value,previous,{timeout:4000});
  await canvas.waitFor({state:'visible'});
  await page.waitForFunction(()=>document.querySelector('.lh-sculpture canvas')?.width>300);
  await changes(await capture());
  checks.push('Explore reveals a live swarm');
  await motion('.lh-office-wire','lh-spin');
  await motion('.lh-satellite','lh-track');
  for(const layer of ['.lh-office-wire','.lh-dial']){
   const drift=await page.locator(layer).first().evaluate(el=>{
    const animation=el.getAnimations()[0];
    animation.currentTime=animation.effect.getTiming().duration/4;
    const center=el.ownerSVGElement.getCTM(),pivot=el.getCTM();
    return Math.hypot(center.e-pivot.e,center.f-pivot.f);
   });
   assert.ok(drift<.1,layer+' should turn around the pen');
   checks.push(layer+' fixed pivot at quarter turn');
  }
  const art=page.locator('.lh-art-toggle').first();
  const satellite=page.locator('.lh-satellite').first();
  const offset=()=>satellite.evaluate(el=>getComputedStyle(el).strokeDashoffset);
  await satellite.scrollIntoViewIfNeeded();
  await page.waitForFunction(initial=>getComputedStyle(document.querySelector('.lh-satellite')).strokeDashoffset!==initial,await offset(),{timeout:4000});
  await art.click();
  await page.waitForTimeout(100);
  const frozen=await offset(),frozenCanvas=await capture();
  await page.waitForTimeout(180);
  assert.equal(await offset(),frozen);
  assert.equal(await capture(),frozenCanvas);
  checks.push('Pause freezes the swarm');
  await page.locator('.lh-topics button').filter({hasText:'Markets'}).click();
  await changes(frozenCanvas);
  const stationary=await capture();
  await page.waitForTimeout(120);
  assert.equal(await capture(),stationary);
  checks.push('Topic switch shows a static sculpture while paused');
  assert.equal(await page.locator('.lh-runners path').first().evaluate(el=>getComputedStyle(el).animationPlayState),'paused');
  await art.click();
  await motion('.lh-runners path','lh-track');
  await changes(stationary);
  checks.push('Satellite travels, pause survives a topic change');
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
  await motion('.lh-markets-wire','none');
  await canvas.scrollIntoViewIfNeeded();
  await page.waitForTimeout(230);
  const stillSky=await skyFrame();
  await page.mouse.move(420,310);
  const reduced=await capture();
  await page.waitForTimeout(160);
  assert.equal(await capture(),reduced);
  assert.equal(await skyFrame(),stillSky);
  checks.push('Reduced motion keeps the entire sky still');
  checks.push('Reduced motion keeps artwork still');
  assert.equal(await art.isVisible(),false);
  await motion('[data-country="IDN"].active','none');
  await page.emulateMedia({reducedMotion:'no-preference'});
  async function roomMotion(name){
   const scene=page.locator('.lh-room-art canvas');
   await scene.waitFor({state:'visible'});
   await scene.scrollIntoViewIfNeeded();
   assert.equal(await scene.count(),1);
   const capture=()=>scene.evaluate(c=>c.toDataURL());
   await page.waitForFunction(v=>document.querySelector('.lh-room-art canvas')?.toDataURL()!==v,await capture(),{timeout:4200});
   await art.click();
   await page.waitForTimeout(100);
   const paused=await capture();
   const frozen=await skyFrame();
   await page.mouse.move(200,120);
   await page.waitForTimeout(180);
   assert.equal(await capture(),paused,name+' pause');
   assert.equal(await skyFrame(),frozen,name+' sky pause');
   await art.click();
   checks.push(name+' has one animated, pausable scene');
  }
  await page.goto(base+'#macro');
  await roomMotion('Macro');
  assert.ok(await skyNode.evaluate(el=>el===document.querySelector('#office-sky')));
  assert.equal(await sky.count(),1);
  checks.push('Room navigation retains one shared sky');
  await motion('#countries','office-arrive');
  await page.locator('#indseg [data-i="cpi"]').click();
  await motion('#dek>div','office-read');
  await page.locator('#rows [data-iso="USA"]').click();
  await motion('#countries .sel[data-iso="USA"]','office-locate');
  await motion('#dossier .ind','office-read');
  assert.equal(await page.locator('#cycle .cyc,#rates .sec-head,#tools .sec-head').count(),0);
  checks.push('Selecting an economy defers hidden Macro charts');
  await motion('.lh-contour path','lh-track');
  assert.equal(await page.locator('.lh-contour path').getAttribute('d'),await page.locator('#countries .sel').getAttribute('d'));
  await art.click();
  assert.equal(await page.locator('.lh-contour path').evaluate(el=>getComputedStyle(el).animationPlayState),'paused');
  await art.click();
  checks.push('Contour follows selected country and can pause');
  await page.emulateMedia({reducedMotion:'reduce'});
  await motion('#countries .sel','none');
  await motion('.lh-contour path','none');
  await motion('#dossier .ind','none');
  for(const [index,view] of ['rates','tools'].entries()){
   await page.locator('#mtabs [role=tab][data-view='+view+']').click();
   await page.setViewportSize({width:index?390:1024,height:850});
   await page.waitForTimeout(350);
   const fixed=page.locator('#'+view+' .lh-room-art canvas');
   await fixed.waitFor({state:'visible',timeout:3000});
   const before=await fixed.evaluate(c=>c.toDataURL());
   await page.waitForTimeout(140);
   assert.equal(await fixed.evaluate(c=>c.toDataURL()),before);
   checks.push(view+' retains static artwork on resize');
  }
  await page.setViewportSize({width:1280,height:800});
  for(const [route,selector] of Object.entries({markets:'.lh-sheet-markets .tiles>.tile',quant:'.quant-head',portfolios:'.pgroups>.pg',records:'.tally>div','market/us':'#market-board'})){
   await page.emulateMedia({reducedMotion:'no-preference'});
   await page.goto(base+'#'+route);
   await motion(selector,'office-arrive');
   await roomMotion(route);
   const engraving={markets:'lh-tide',quant:'lh-spin',portfolios:'lh-spin',records:'lh-lift'}[route];
   if(engraving)await motion('.lh-wire',engraving);
   if(route==='markets'){
    assert.equal(await page.locator('#bonds .pc').count(),0);
    await page.locator('#mtabs [role=tab][data-view=bonds]').click();
    await motion('#bonds .pc .cv','office-read');
    await roomMotion('Bonds');
    const chart=await page.locator('#bonds .pc .cv').first().elementHandle();
    await page.locator('#mtabs [role=tab][data-view=overview]').click();
    await page.locator('#mtabs [role=tab][data-view=bonds]').click();
    assert.ok(await chart.evaluate(el=>el===document.querySelector('#bonds .pc .cv')));
    checks.push('Bonds builds once and retains its chart when reopened');
   }
   await page.emulateMedia({reducedMotion:'reduce'});
   if(engraving)await motion('.lh-wire','none');
   if(route==='markets')await motion('#bonds .pc .cv','none');
   await motion(selector,'none');
  }
  return {checks};
 }finally{await page.close()}
}
