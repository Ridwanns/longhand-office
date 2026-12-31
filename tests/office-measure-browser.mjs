import assert from 'node:assert/strict';
import {fundBars} from '../global-markets.js';

export async function run(original,base='http://127.0.0.1:4175/office/'){
 const checks=[],browser=original.context().browser();
 for(const width of [1360,390,320]){
  const p=await browser.newPage({viewport:{width,height:860},hasTouch:width<600,reducedMotion:width===320?'reduce':'no-preference'});
  const q=s=>p.locator(s),errors=[];
  const check=(name,ok)=>{assert.ok(ok,width+' '+name);checks.push(name)};
  p.setDefaultTimeout(14000);
  p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(n=>{
   if(n===320){
    localStorage.setItem('longhand-office.theme','light');
    Object.defineProperty(window,'Worker',{value:undefined});
   }
   window.violations=[];
   document.addEventListener('securitypolicyviolation',e=>window.violations.push(e.violatedDirective));
  },width);
  try{
   await p.goto(base+'#overview');
   const sky=q('#office-sky.sky-lit');
   await sky.waitFor();
   const size=()=>p.evaluate(()=>{
    const bar=document.querySelector('.office-topbar'),nav=bar.querySelector('.office-primary');
    return [bar.offsetHeight,nav.offsetLeft,document.querySelector('.lh-horizon').offsetHeight];
   });
   const masthead=await size();
   await p.evaluate(()=>window.scrollTo({top:42,behavior:'instant'}));
   await q('body[data-office-scrolled]').waitFor();
   check('Scrolling keeps header and horizon geometry',String(masthead)===String(await size()));
   check('Sky has pixels',await sky.evaluate(el=>el.width>250&&el.toDataURL().length>3000));
   await q('.lh-quotes [data-fund=ACWI]').click();
   const measure=q('[data-measure]'),slider=q('.candle-price input'),result=q('.measure-result');
   await measure.waitFor();
   const bars=async id=>fundBars(await (await p.request.get(base+'data/history/US-'+id+'.json')).json(),id);
   const acwi=(await bars('ACWI')).slice(-63),spy=await bars('SPY');
   const tile=q('.fund-strip [data-fund=ACWI]');
   await p.waitForFunction(()=>document.querySelectorAll('.fund-strip button:enabled').length===6);
   await tile.press('Home');
   const dates=await q('.fund-strip small').allTextContents();
   check('All six tiles inspect one session',new Set(dates.map(t=>t.split(' · ')[1])).size===1);
   await slider.press('Home');
   check('Leaving the strip restores all quotes',(await q('.fund-strip g[visibility=visible]').count())===0);
   const percent=(rows,a,b)=>{
    const close=day=>rows.find(r=>r.date===day).rawClose;
    const x=(close(b)/close(a)-1)*100;
    return (x>0?'+':'')+x.toFixed(2)+'%';
   };
   const move=async i=>slider.evaluate((el,index)=>{
    el.value=index;el.dispatchEvent(new Event('input',{bubbles:true}));
   },i);
   await move(41);
   await slider.press('Enter');
   await move(15);
   const start=acwi[15].date,finish=acwi[41].date;
   check('Reverse endpoints use the earlier close',await result.locator('b').first().innerText()==='ACWI '+percent(acwi,start,finish));
   check('Two distinct dates',await result.locator('span').innerText()===start+' – '+finish);
   check('Visible interval',await q('.measure-ink path').first().isVisible());
   await q('[data-benchmark]').selectOption('SPY');
   check('Common dates preserved',await result.locator('b').last().innerText()==='SPY '+percent(spy,start,finish));
   check('Comparison tip reflects the chosen interval',(await q('.candle-price .plot-probe b').textContent()).includes('Interval'));
   check('Metrics have space',await result.evaluate(el=>getComputedStyle(el).display==='flex'&&parseFloat(getComputedStyle(el).columnGap)>=8));
   await p.setViewportSize({width:width+13,height:880});
   await p.waitForFunction(()=>document.querySelector('.candle-price svg').viewBox.baseVal.width===document.querySelector('.candle-price').clientWidth);
   check('Selection stays on the same dates after resize',await result.locator('span').innerText()===start+' – '+finish);
   await slider.press('Escape');
   check('Escape restores readout',!await result.isVisible()&&await q('.ticker-chart output').isVisible());
   await q('[data-benchmark]').selectOption('');
   await q('[data-mode=Area]').click();
   await slider.press('End');
   await slider.press('Shift+ArrowLeft');
   check('Shift starts measurement',await measure.getAttribute('aria-pressed')==='true');
   await slider.press('Escape');
   await measure.click();
   const r=await slider.boundingBox(),y=r.y+r.height*.6;
   if(width<600)await p.touchscreen.tap(r.x+r.width*.4,y);
   else{
    await p.mouse.move(r.x+r.width*.2,y);await p.mouse.down();
    await p.mouse.move(r.x+r.width*.8,y,{steps:10});await p.mouse.up();
   }
   check('Touch or drag changes the span',(await result.locator('span').innerText()).includes(' – '));
   await q('.fund-strip [data-fund=SPY]').click();
   check('Changing the instrument resets the range',await measure.getAttribute('aria-pressed')==='false'&&!await result.isVisible());
   check('No overflowing page or errors',!errors.length&&await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&!window.violations.length));
  }finally{await p.close()}
 }
 return {checks};
}
