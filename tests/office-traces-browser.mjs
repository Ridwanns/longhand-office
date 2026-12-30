import assert from 'node:assert/strict';

export async function run(original,base='http://127.0.0.1:4175/office/'){
 const page=await original.context().browser().newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
 const checks=[],errors=[],q=selector=>page.locator(selector);
 page.on('pageerror',e=>errors.push(e.message));
 page.setDefaultTimeout(12500);
 const check=(name,ok)=>{assert.ok(ok,name);checks.push(name)};
 try{
  await page.goto(base);await q('#office-explore').waitFor();
  await page.goto(base+'#macro');
  const plot=q('.atlas-inspector .office-trace');
  await plot.waitFor();
  for(const key of ['gdp','cpi','policy','yield']){
   await q('#indseg [data-i='+key+']').click();
   const all=await page.evaluate(key=>{
    const picker=document.querySelector('.atlas-inspector select'),out=[];
    const opts=[...picker.options].map(o=>o.value);
    for(const iso of opts){
     const source=window.COUNTRIES[iso]?.[key];
     if(!Number.isFinite(source?.v))continue;
     picker.value=iso;
     picker.dispatchEvent(new Event('change'));
     const area=document.querySelector('.atlas-inspector .office-trace');
     const d=area.querySelector('.trace-area svg path:last-child')?.getAttribute('d')||'';
     out.push([iso,source.hist.length,area.getAttribute('aria-valuetext'),source.hist.at(-1)?.[1]?.toFixed(2),d.startsWith('M')&&!/NaN|Infinity/.test(d)]);
    }
    return out;
   },key);
   check(key+' has economies',all.length>0);
   for(const [iso,n,latest,value,path] of all)check(iso+' '+key+' trace',n>1&&path&&latest?.endsWith(value+'%'));
   await q('.atlas-inspector select').selectOption('USA');
  }
  await q('.atlas-inspector select').selectOption('SGP');
  check('Singapore yield history credited',await q('.atlas-history').innerText().then(t=>t.includes('ADB')));
  await plot.press('Home');
  check('Accessible first date',await plot.getAttribute('aria-valuenow')==='1');
  await plot.press('ArrowRight');
  check('Accessible next date',await plot.getAttribute('aria-valuenow')==='2');
  await q('.atlas-inspector select').selectOption('USA');
  await q('#mtabs [role=tab][data-view=cycle]').click();
  await q('.cycle-focus h3').waitFor();
  check('Four separate colours',await q('.cycle-counts i').evaluateAll(nodes=>new Set(nodes.slice(0,4).map(n=>getComputedStyle(n).backgroundColor)).size===4));
  await q('[data-pick-q="2"]').click();
  check('Focus quadrant',await q('.cycle-stage .muted').count()>0);
  await page.goto(base+'#market/map');
  await q('.map-read .trace-area').waitFor();
  const marker=q('.map-stations [data-place="JPN"]');
  await marker.hover();
  check('Only one comparison line',await q('.map-routes path').count()===1&&await q('.map-hover').isVisible());
  await marker.press('Enter');
  check('Enter selects Japan',(await q('.map-read h2').innerText()).includes('Japan'));
  const results=await page.evaluate(()=>{
   const all=[];
   for(const b of document.querySelectorAll('.map-list button')){
    b.click();
    for(const index of document.querySelectorAll('.map-read button[data-index]')){
     index.click();
     const plot=document.querySelector('.map-read .office-trace'),name=plot.getAttribute('aria-label');
     const path=plot.querySelector('svg path:last-child')?.getAttribute('d');
     all.push([name,path?.startsWith('M')&&!/NaN|Infinity/.test(path)&&+plot.getAttribute('aria-valuemax')>1]);
    }
   }
   return all;
  });
  for(const [name,valid] of results)check(name,valid);
  await q('[aria-label="Find economy or index"]').fill('Nasdaq');
  check('Index search opens matching instrument',(await q('.map-instrument').innerText()).includes('Nasdaq'));
  await page.goto(base+'#market/dashboards');
  await q('.board-preview .trace-area').first().waitFor();
  check('Nine charts',await q('.board-preview .trace-area').count()===9);
  const curve=q('.board-preview').filter({hasText:'Treasury curve'});
  const chart=curve.locator('.trace-area');
  await page.evaluate(()=>document.fonts.ready);
  await chart.scrollIntoViewIfNeeded();
  const bounds=await chart.boundingBox();
  await page.mouse.move(bounds.x+10,bounds.y+10);
  await page.mouse.down();
  await page.mouse.move(bounds.x+bounds.width-5,bounds.y+10,{steps:5});
  await page.mouse.up();
  check('Scrubbing stays in dashboard',page.url().endsWith('#market/dashboards')&&await curve.locator('time').innerText()==='30Y');
  await page.mouse.move(1,1);
  await curve.press('Home');
  check('First maturity',await curve.locator('time').innerText()==='2Y');
  await curve.press('End');
  check('Last maturity',await curve.locator('time').innerText()==='30Y');
  await chart.click();
  await page.waitForURL('**/#market/fed');
  check('Simple click opens the Treasury dashboard',page.url().endsWith('#market/fed'));
  for(const width of [320,390,820]){
   await page.setViewportSize({width,height:844});
   for(const [path,el] of [['macro','.atlas-inspector'],['market/map','.map-read'],['market/dashboards','.board-preview']]){
    await page.goto(base+'#'+path);await q(el+' .trace-area').first().waitFor();
    check(path+' fits '+width,await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   }
  }
  assert.deepEqual(errors,[]);
  return {checks};
 }finally{await page.close()}
}
