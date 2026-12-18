import assert from 'node:assert/strict';
import {chooseLab} from './choose-lab.mjs';
export async function run(original,base){
 const checks=[],errors=[],writes=[];
 const check=(name,ok)=>{assert.ok(ok,name);checks.push(name)};
 for(const mobile of [false,true]){
  const page=await original.context().browser().newPage({
   viewport:mobile?{width:390,height:844}:{width:1440,height:950},hasTouch:mobile,isMobile:mobile,
   reducedMotion:mobile?'reduce':'no-preference',colorScheme:mobile?'light':'dark'
  });
  const q=s=>page.locator('#lab-trading '+s);
  page.setDefaultTimeout(15000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(r.method()!=='GET')writes.push(r.url())});
  try{
   await page.goto(base+'#quant');
   await page.locator('#automatic-ticker').waitFor();
   await chooseLab(page,'trading');
   await q('.tl-stats strong').first().waitFor();
   const input=q('[type=search]'),canvas=q('canvas');
   await q('.tl-readout span').first().waitFor();
   const bar=()=>q('.tl-readout').innerText(),stats=()=>q('.tl-stats').innerText();
   check('Native chart, no external frame',await canvas.isVisible()&&await q('iframe').count()===0);
   const snapshot=await stats(),last=await bar();
   check('Published date, price and ticker',last.includes('Vol')&&await input.inputValue()==='US:NVDA');
   await canvas.press('ArrowLeft');await page.waitForFunction(old=>document.querySelector('.tl-readout').innerText!==old,last);
   check('Keyboard steps through completed bars',last!==await bar());
   await canvas.press('End');
   await q('[data-period=week]').click();
   check('Chart aggregation independent of daily trades',(await stats())===snapshot&&(await q('[data-note]').innerText()).includes('weekly'));
   await q('[data-period=day]').click();
   await q('[name=overlay]').selectOption('bands');
   await q('[name=lower]').selectOption('macd');
   await q('[data-count="30"]').click();
   await q('[data-zoom=".75"]').click();
   check('Manual zoom releases selected range',!await q('[data-count][aria-pressed=true]').count());
   await q('[data-line]').click();await canvas.press('Enter');await canvas.press('ArrowLeft');await canvas.press('Enter');
   check('Two anchors complete trend line',await q('[data-line]').getAttribute('aria-pressed')==='false');
   await q('[data-clear]').click();
   if(mobile){
    await canvas.tap({position:{x:60,y:70}});
   }else{
    await q('[data-expand]').click();
    await page.waitForFunction(()=>!!document.fullscreenElement);
    await q('[data-expand]').click();
    await page.waitForFunction(()=>!document.fullscreenElement);
    check('Full screen returns to document',!await page.evaluate(()=>!!document.fullscreenElement));
   }
   await q('[name=style]').selectOption('line');
   await q('[name=lower]').selectOption('atr');
   await q('[name=model]').selectOption('trend');
   await q('[name=fee]').fill('220');
   check('Invalid fees withhold results',await q('.tl-results').isHidden()&&await q('[data-test-status]').isVisible());
   await q('[name=fee]').fill('10');
   await q('.tl-results').waitFor();
   check('Cost edits recalculate',snapshot!==await stats());
   await input.fill('BBCA');await input.press('Enter');
   await page.waitForFunction(()=>document.querySelector('#lab-trading [data-price]').textContent.includes('IDR'));
   check('IDX source identity',await input.inputValue()==='IDX:BBCA');
   await input.fill('BAD-TICKER-TEST');await input.press('Enter');
   check('Unavailable instrument is explicit',await q('.tl-matches').innerText()==='No matching history');
   await input.press('Escape');
   check('Cancel restores the loaded symbol',await input.inputValue()==='IDX:BBCA');
   for(const width of (mobile?[390,320]:[1440,1024,768])){
    await page.setViewportSize({width,height:860});
    await page.waitForTimeout(180);
    check('Chart and controls fit '+width,await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&
     Array.from(document.querySelectorAll('#lab-trading canvas,#lab-trading .tl-toolbar button,#lab-trading select')).every(el=>{
      const r=el.getBoundingClientRect();return r.width>0&&r.left>=0&&r.right<=innerWidth+1
     })));
   }
   await chooseLab(page,'saved');
   await page.goBack();await canvas.waitFor();
   check('Back retains selected history',await input.inputValue()==='IDX:BBCA');
  }finally{await page.close()}
 }
 assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
 return {checks,errors};
}
