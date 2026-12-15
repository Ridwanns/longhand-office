import assert from 'node:assert/strict';

export async function run(original,base='http://127.0.0.1:4175/office/'){
 const context=await original.context().browser().newContext({reducedMotion:'reduce'});
 const page=await context.newPage(),errors=[],checks=[];
 page.on('pageerror',error=>errors.push(error.message));
 const check=(name,value)=>{assert.ok(value,name);checks.push(name)};
 const views={overview:'.cc-matrix-grid',macro:'#countries .ctry',markets:'.mk-row',quant:'#automatic-ticker',portfolios:'.pgroups',records:'#coverage .tally'};
 try{
  for(const [route,ready] of Object.entries(views)){
   await page.setViewportSize({width:1440,height:920});
   await page.goto(base+'#'+route);
   await page.locator(ready).first().waitFor();
   await page.evaluate(()=>document.fonts.ready);
   if(route==='overview'){
    check('No model renders',await page.locator('[data-desk-viewer],[data-desk-crop]').count()===0);
    check('No currency or city overlays',await page.locator('.cc-node-tag,.cc-arc-tag,.cc-mobile-fx').count()===0);
    const country=page.locator('[data-global-country]'),indices=page.locator('[data-global-value]');
    check('Map opens without quotes',await indices.isHidden()&&await country.inputValue()==='');
    await page.locator('[data-global-dots] [data-country="USA"]').click();
    await indices.locator('strong').first().waitFor();
    check('US indices',await indices.innerText().then(s=>['S&P 500','Nasdaq Composite','Dow Jones','Russell 2000'].every(label=>s.includes(label))));
    await country.selectOption('IDN');
    check('Indonesia indices',await indices.innerText().then(s=>s.includes('IHSG')&&s.includes('LQ45')&&!s.includes('Nasdaq')));
    await country.selectOption('SGP');
    check('Singapore index',await indices.innerText().then(s=>s.includes('Straits Times')));
    await page.locator('[data-map-close]').click();
    check('World restored',await indices.isHidden()&&await country.inputValue()==='');
    await country.selectOption('USA');
    const buttons=page.locator('.cc-switch [data-desk-feature-key]');
    assert.equal(await buttons.count(),4);
    await buttons.first().focus();
    await page.keyboard.press('ArrowRight');
    check('Keyboard switches market',await buttons.nth(1).getAttribute('aria-pressed')==='true');
    for(const button of await buttons.all()){
     await button.click();
     const label=await button.textContent();
     check('Synchronized market focus · '+label,
      await page.locator('[data-desk-feature-name]').textContent()===label&&
      (await page.locator('[data-desk-dek]').textContent()).includes(label)&&
      await page.locator('#cc-matrix-title').textContent()===label+' sessions'&&
      await page.locator('.cc-switch [aria-pressed=true]').count()===1);
    }
   }
   if(route==='macro'){
    for(const key of ['cpi','policy','yield','gdp']){
     const button=page.locator('#indseg [data-i="'+key+'"]');
     await button.click();
     check('Atlas · '+key,await button.getAttribute('aria-pressed')==='true'&&
      await page.locator('#dek b').count()===3&&await page.locator('#countries .ctry:not(.none)').count()>0);
    }
    await page.locator('#find').fill('Japan');
    await page.locator('#rows [data-iso=JPN]').click();
    check('Country dossier',await page.locator('#dossier h2').textContent()==='Japan');
   }
   for(const theme of ['light','dark']){
    if(await page.locator('html').getAttribute('data-theme')!==theme)await page.locator('#theme-toggle').click();
    for(const width of [1440,1024,768,730,390,320]){
     await page.setViewportSize({width,height:900});
     await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
     if(width===730&&(route==='macro'||route==='markets')){
      const controls=page.locator(route==='macro'?'#indseg button':'#mtabs [role=tab]');
      check(route+' controls fit one row · '+theme,await controls.evaluateAll(items=>{
       const boxes=items.map(item=>item.getBoundingClientRect());
       return boxes.length>1&&boxes.every(b=>Math.abs(b.top-boxes[0].top)<1&&b.width>0&&b.right<=innerWidth);
      }));
     }
     check(`${route} · ${theme} · ${width}px`,await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }
   }
  }
  for(const route of ['macro','markets','portfolios','records']){
   await page.setViewportSize({width:320,height:760});
   await page.goto(base+'#'+route);
   const tabs=page.locator('#mtabs [role=tab][data-view]');
   const current=page.locator('#mtabs [role=tab][aria-selected=true]');
   const first=tabs.first(),last=tabs.last();
   await first.waitFor();
   await first.press('End');
   check(route+' End opens the last view',await last.getAttribute('aria-selected')==='true');
   await last.press('ArrowRight');
   check(route+' arrow wraps to overview',await first.getAttribute('aria-selected')==='true');
   if(route!=='markets'){
    const jump=page.locator('#mtabs select[aria-label="All sections"]');
    await jump.selectOption(await last.getAttribute('data-view'));
    check(route+' picker brings active tab into view',await current.evaluate(tab=>{
     const box=tab.getBoundingClientRect(),rail=tab.parentElement.getBoundingClientRect();
     return box.left>=rail.left-1&&box.right<=rail.right+1&&tab.tabIndex===0;
    }));
    await last.press('Home');
    check(route+' picker reflects keyboard selection',await jump.inputValue()==='overview');
   }
   check(route+' one keyboard tab stop',await page.locator('#mtabs [role=tab][tabindex="0"]').count()===1);
   await page.setViewportSize({width:1440,height:660});
   await page.evaluate(()=>window.scrollTo(0,440));
   await page.waitForFunction(()=>document.querySelector('#mtabs').getBoundingClientRect().top>=document.querySelector('.office-topbar').getBoundingClientRect().bottom-1,null,{timeout:3000});
   check(route+' active tab remains clickable after scrolling',await current.evaluate(tab=>{
    const r=tab.getBoundingClientRect();
    return tab.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
   }));
  }
  await page.setViewportSize({width:1440,height:900});
  await page.goto(base+'#markets');
  await page.locator('#mtabs [role=tab][data-view=bonds]').click();
  await page.locator('#yh .last').waitFor();
  const yieldReadout=await page.locator('#yh').evaluate(svg=>{
   svg.dispatchEvent(new PointerEvent('pointermove',{clientX:svg.getBoundingClientRect().right}));
   return document.querySelector('#yhro').textContent;
  });
  const tenYear=await page.evaluate(()=>window.MARKETS.ust.latest.find(([name])=>name==='10 Yr')[2]);
  check('Treasury yields use basis points',yieldReadout.includes('Yield '+tenYear.toFixed(2)+'%')&&yieldReadout.includes(' bp'));
  await page.locator('#bonds [data-r] [data-v="5Y"]').click();
  check('Actual frequency for long range',/weekly observations/.test(await page.locator('#yhn').innerText()));
  await page.locator('#bonds [data-r] [data-v="1M"]').click();
  const labels=await page.locator('#yh text[text-anchor]').allTextContents();
  check('Distinct short range dates',labels.length>1&&new Set(labels).size===labels.length);
  for(const [route,ready] of Object.entries({'market/us':'.plot-series','market/idx':'.plot-series','market/bonds':'.treasury-curve','market/macro':'.atlas-country'})){
   await page.goto(base+'#'+route);
   await page.locator('.market-console '+ready).first().waitFor({state:'attached'});
   if(route==='market/bonds'){
    const data=await page.evaluate(async()=>await (await fetch('./data/official-rates.json')).json());
    const row=data.observations.at(-1);
    const yields=await page.locator('.treasury-tenors div').evaluateAll(items=>items.map(item=>[item.querySelector('dt').textContent,item.querySelector('dd').textContent]));
    check('Every tenor matches the latest published Treasury row',yields.length===Object.keys(row.rates).length&&yields.every(([name,value])=>row.rates[name]==null?value.includes('Unavailable'):value===row.rates[name].toFixed(2)+'%'));
   }
   for(const theme of ['light','dark']){
    if(await page.locator('html').getAttribute('data-theme')!==theme)await page.locator('#theme-toggle').click();
    for(const width of [1440,1024,768,390,320]){
     await page.setViewportSize({width,height:900});
     await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
     check(`${route} · ${theme} · ${width}px`,await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }
   }
  }
  assert.deepEqual(errors,[]);
  return {checks};
 }finally{await context.close()}
}
