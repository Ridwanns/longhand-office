import assert from 'node:assert/strict';

export async function run(original,base='http://127.0.0.1:4175/office/'){
 const browser=original.context().browser(),checks=[];
 for(const width of [1360,390,320]){
  const page=await browser.newPage({viewport:{width,height:844},hasTouch:width<600,reducedMotion:width===320?'reduce':'no-preference'});
  const q=s=>page.locator(s),errors=[];
  const check=(name,value)=>{assert.ok(value,width+' '+name);checks.push(name)};
  const fit=async label=>check(label,await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(15000);
  await page.addInitScript(light=>{
   if(light)localStorage.setItem('longhand-office.theme','light');
   window.violations=[];
   document.addEventListener('securitypolicyviolation',e=>window.violations.push(e.violatedDirective));
  },width===320);
  const drag=async (area,from,to)=>{
   await area.scrollIntoViewIfNeeded();
   const r=await area.boundingBox(),x=r.x+from*r.width,y=r.y+r.height/2;
   if(width>=600){
    await page.mouse.move(x,y);await page.mouse.down();
    await page.mouse.move(r.x+to*r.width,y,{steps:9});await page.mouse.up();
   }else{
    const cdp=await page.context().newCDPSession(page);
    const touch=(type,x)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]});
    await touch('touchStart',x);
    for(let i=1;i<=7;i++)await touch('touchMove',x+(to-from)*r.width*i/7);
    await touch('touchEnd',x);
    await cdp.detach();
   }
  };
  try{
   await page.goto(base);
   const country=q('[data-global-country]');
   await q('[data-global-dots] [data-country=USA]').waitFor({state:'attached'});
   await q('.cc-map-plot').scrollIntoViewIfNeeded();
   check('Atlas has visible paths after entry',await q('.cc-map-plot').evaluate(el=>el.getBoundingClientRect().width>100&&el.querySelectorAll('.cc-land').length>100));
   await country.selectOption('USA');
   const tape=q('[data-global-value]');
   await tape.locator('strong').first().waitFor();
   await tape.scrollIntoViewIfNeeded();
   await page.waitForFunction(()=>document.querySelector('[data-global-value]').innerText.includes('S&P 500'));
   check('Country tape opens',await tape.isVisible()&&await tape.locator('strong').count()>=4);
   await q('[data-desk-curve]').scrollIntoViewIfNeeded();
   await q('[data-desk-curve] svg').first().waitFor();
   await page.goto(base+'#market/dashboards');
   await q('[data-focus-board]').click();
   const card=q('.board-preview[data-side=current]'),rail=q('.board-rail');
   const pick=i=>q('[data-chart-pick="'+i+'"]'),read=k=>q('[data-reading="'+k+'"]');
   const current=()=>card.getAttribute('data-board');
   check('Nine shortcuts use the full chart paths',await page.evaluate(()=>[...document.querySelectorAll('[data-chart-pick]')].filter(b=>
    b.querySelector('path')?.getAttribute('d')===document.querySelector('.board-preview[data-board="'+b.dataset.chartPick+'"] svg>path:last-child')?.getAttribute('d')).length===9));
   await fit('Focused charts fit');
   await pick(8).click();
   check('Last dashboard',await current()==='8');
   await pick(8).press('ArrowRight');
   check('Wrapped keyboard focus',await current()==='0'&&await pick(0).evaluate(el=>el===document.activeElement));
   await pick(4).click();
   const curve=(await (await page.request.get(base+'data/overview.json')).json()).yieldCurve.points;
   const sorted=curve.slice().sort((a,b)=>a.value-b.value);
   const checkReading=async (key,entry)=>{
    await read(key).click();
    check(key+' uses the actual yield',await card.locator('strong span').first().textContent()===entry.value.toLocaleString('en-US',{maximumFractionDigits:2})+'%');
    check(key+' uses the actual tenor',await card.locator('time').textContent()===entry.years+'Y');
   };
   await checkReading('High',sorted.at(-1));
   await checkReading('Low',sorted[0]);
   await card.press('End');
   check('Keyboard inspection',await card.locator('time').textContent()===curve.at(-1).years+'Y');
   await card.blur();
   check('Pinned reading restored',await card.locator('time').textContent()===sorted[0].years+'Y');
   await read('Latest').click();
   check('10Y reset',await read('Latest').locator('span').innerText()==='10Y'&&await card.locator('strong span').first().textContent()===curve.find(x=>x.years===10).value.toLocaleString('en-US',{maximumFractionDigits:2})+'%');
   await drag(card.locator('.trace-area'),.1,.95);
   check('Plot drag never opens a room or changes cards',page.url().endsWith('#market/dashboards')&&await current()==='4');
   await drag(card.locator('strong'),.82,.19);
   check('Swipe switches one instrument',page.url().endsWith('#market/dashboards')&&await current()==='5');
   await q('[data-option=Rates]').click();
   check('Filtered shortcuts',await rail.locator('button:visible').count()===2);
   await q('[data-option=Commodities]').click();
   check('One instrument',await rail.isHidden()&&await q('[aria-label="Next dashboard"]').isDisabled());
   await read('High').press('Escape');
   check('Escape returns to grid',await q('.board-readings').isHidden()&&await q('[data-focus-board]').evaluate(b=>b===document.activeElement));
   await q('[data-boards]').click();
   check('List retains filter',await q('.board-item').count()===1);
   await page.goto(base+'#market/fed');
   const skip=q('[data-skip]');
   await q('[data-desk=fed]').first().waitFor();
   if(await skip.isVisible())await skip.click();
   await q('[data-option="Treasury curve"]').click();
   const out=q('.obs-plot .obs-caption output'),tenors=q('[data-tenor]');
   check('Tenors, spreads and yields share one row',await tenors.evaluateAll(rows=>rows.length>1&&rows.every(row=>{
    const span=row.querySelector('span').getBoundingClientRect(),value=row.querySelector('b').getBoundingClientRect();
    const bar=row.querySelector('em');
    const zero=el=>el.querySelector('i').getBoundingClientRect().left+el.querySelector('i').offsetWidth/2;
    return Math.abs(zero(row)-zero(rows[0]))<1&&Math.abs(span.y+span.height/2-value.y-value.height/2)<2&&bar.offsetHeight>0&&
     (!parseFloat(bar.style.width)||bar.offsetWidth>0);
   })));
   await tenors.first().click();
   await tenors.first().press('ArrowDown');
   check('Tenor keys update curve',await out.innerText().then(s=>s.includes(curve[1].tenor)&&s.includes('bp vs '+curve[0].tenor)));
   await tenors.last().hover();
   check('Tenor preview',await out.innerText().then(s=>s.includes(curve.at(-1).tenor)));
   await page.mouse.move(1,1);
   check('Tenor restore',await out.innerText().then(s=>s.includes(curve[1].tenor)));
   await fit('Fed curve fits');
   await q('[data-option="Policy rate"]').click();
   check('Back to rates',!await tenors.count()&&await q('[data-rate]').count()>1);
   await page.goto(base+'#market/chart');
   const pairs=q('.daily-bars [data-fx]');
   await pairs.first().waitFor();
   const node=await pairs.first().elementHandle();
   await pairs.first().press('ArrowDown');
   check('Retains the ranking and selection',await node.evaluate(el=>el.isConnected&&el.nextElementSibling.getAttribute('aria-pressed')==='true'));
   check('Pair matches chart',await out.innerText().then(async s=>s.includes(await pairs.nth(1).getAttribute('data-fx'))));
   await fit('FX ranking fits');
   check('No exceptions or policy violations '+errors.join(' '),!errors.length&&!await page.evaluate(()=>window.violations.length));
  }finally{await page.close()}
 }
 return {checks};
}
