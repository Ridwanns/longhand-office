import assert from 'node:assert/strict';

export async function run(original,base='http://127.0.0.1:4175/office/'){
 const p=await original.context().browser().newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
 const errors=[],checks=[];
 const check=(name,ok)=>{assert.ok(ok,name);checks.push(name)};
 const q=s=>p.locator(s);
 p.setDefaultTimeout(12000);
 p.on('pageerror',error=>errors.push(error.message));
 await p.addInitScript(()=>document.addEventListener('securitypolicyviolation',e=>{
  (window.blocked||=[]).push(e.violatedDirective);
 }));
 try{
  await p.goto(base+'#overview');
  await q('.lh-quotes button:enabled').first().waitFor();
  check('One screen to the quote strip',await q('.lh-tape').evaluate(el=>Math.abs(el.getBoundingClientRect().bottom-innerHeight)<2));
  for(const width of [1024,1280,1366,1440]){
   await p.setViewportSize({width,height:900});
   check('No clipped desktop quotes at '+width,await q('.lh-quotes').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  }
  await q('.lh-sections button').nth(6).click();
  check('Desk visible below header',await q('.cc-bar').evaluate(el=>el.getBoundingClientRect().top>=document.querySelector('.office-topbar').getBoundingClientRect().bottom-1));
  const symbol=await q('.lh-quotes button').first().getAttribute('data-fund');
  await q('.lh-quotes button').first().click();
  await q('.candle-price svg rect').first().waitFor();
  check('Tape opens matching global chart',await q('.ticker-chart h2').innerText().then(t=>t.includes(symbol)));
  await p.goto(base+'#overview');
  await q('.lh-discover').click();
  await q('.world-feature [data-open-globe]').click();
  await q('.lh-world[open]').waitFor();
  check('Globe does not change the page',p.url().endsWith('#overview'));
  check('Globe opens on US indices',await q('.lh-world select').inputValue()==='USA');
  await q('.lh-world select').selectOption('JPN');
  await q('.lh-world select').selectOption('USA');
  await q('.world-detail small').first().waitFor();
  check('Index dates present',await q('.world-detail small').first().innerText().then(text=>/\d{4}/.test(text)));
  const globe=q('.lh-world canvas');
  await p.waitForFunction(()=>document.querySelector('.lh-world canvas')?.width>320);
  const before=await globe.evaluate(c=>c.toDataURL());
  await globe.press('ArrowRight');
  await p.waitForFunction(previous=>document.querySelector('.lh-world canvas')?.toDataURL()!==previous,before);
  checks.push('Keyboard rotates the globe');
  const bounds=await globe.boundingBox();
  const x=bounds.x+bounds.width/2,y=bounds.y+bounds.height/2;
  const rotated=await globe.evaluate(c=>c.toDataURL());
  await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+85,y-36,{steps:5});await p.mouse.up();
  await p.waitForFunction(previous=>document.querySelector('.lh-world canvas')?.toDataURL()!==previous,rotated);
  check('Dragging rotates without changing the selection',await q('.lh-world select').inputValue()==='USA');
  await q('.world-return').click();
  check('Map keeps US selection',await q('[data-global-country]').inputValue()==='USA');
  await q('.world-feature [data-open-globe]').click();
  check('Globe keeps US selection',await q('.lh-world select').inputValue()==='USA');
  await p.keyboard.press('Escape');
  await q('.lh-world').waitFor({state:'detached'});
  await p.goto(base+'#markets');
  await q('[data-pulse="^GSPC"]').click();
  await q('.ix-controls select').selectOption('^JKSE');
  await q('#ixc .ix-peer').waitFor();
  const readout=q('#ixro');
  await q('.ix-scrub').press('Home');
  check('Both series share a zero point',await readout.locator('b').allTextContents().then(labels=>labels.length===2&&labels.every(x=>x.endsWith('+0.00%'))));
  await q('.ix-scrub').press('End');
  check('Comparison gives a gap',await readout.innerText().then(value=>value.includes(' pp')));
  await q('[data-pulse="^JKSE"]').click();
  check('Switching to the peer reverses the pair',await q('.ix-controls select').inputValue()==='^GSPC');
  await q('.ix-controls select').selectOption('');
  await q('#ixc .ix-peer').waitFor({state:'detached'});
  check('Exiting comparison restores levels',await q('[data-ix-close] b').isVisible()&&await q('.ix-scrub').isHidden());
  await p.evaluate(()=>window.scrollTo({top:215,behavior:'instant'}));
  await q('body[data-office-scrolled]').waitFor();
  check('Sticky tabs hide the rows underneath',await q('#mtabs').evaluate(el=>
   getComputedStyle(el).backgroundColor===getComputedStyle(document.body).backgroundColor));
  await p.goto(base+'#library');
  await q('.dx-browse button').last().click();
  check('Next report keeps focus',await q('.dx-browse button').last().evaluate(el=>el===document.activeElement));
  await q('[data-library-view=list]').click();
  await q('#report-search').fill('ADRO');
  check('List mode survives a query',await q('.report-list article').first().isVisible()&&await q('.research-galaxy').isHidden());
  const url=await q('.report-list h2 a').first().getAttribute('href');
  await q('[data-library-view=galaxy]').click();
  check('Galaxy retains filter',await q('.dx-preview a').first().getAttribute('href')===url&&await q('#report-search').inputValue()==='ADRO');
  for(const width of [320,390,768,1024,1440]){
   await p.setViewportSize({width,height:844});
   for(const route of ['overview','markets','library']){
    await p.goto(base+'#'+route);
    if(route==='overview')await q('.world-feature [data-open-globe]').click();
    await q({overview:'.lh-world',markets:'.ix-pulse',library:'#report-search'}[route]).waitFor();
    check(route+' fits '+width,await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&[...document.querySelectorAll('dialog[open]')].every(el=>el.scrollWidth<=el.clientWidth+1)));
    if(route==='overview')await p.keyboard.press('Escape');
   }
  }
  assert.deepEqual(await p.evaluate(()=>window.blocked||[]),[]);
  assert.deepEqual(errors,[]);
  return {checks};
 }finally{await p.close()}
}
