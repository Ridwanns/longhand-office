import assert from 'node:assert/strict';
import {fundBars} from '../global-markets.js';
import signals from '../office-signals.js';

export async function run(original,base='http://127.0.0.1:4175/office/'){
 const checks=[],browser=original.context().browser();
 for(const width of [1360,390,320]){
  const p=await browser.newPage({viewport:{width,height:844},hasTouch:width<600,reducedMotion:width===320?'reduce':'no-preference'});
  const q=s=>p.locator(s),check=(label,ok)=>{assert.ok(ok,width+' '+label);checks.push(label)};
  p.setDefaultTimeout(11500);
  const errors=[],loaded=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('request',r=>loaded.push(new URL(r.url()).pathname));
  await p.addInitScript(light=>{
   if(light)localStorage.setItem('longhand-office.theme','light');
   window.violations=[];
   document.addEventListener('securitypolicyviolation',e=>window.violations.push(e.violatedDirective));
  },width===320);
  // Pause the public module request after the normal session decision.
  // A fast local network should not make the first visible frame untestable.
  let resume;
  const release=new Promise(done=>{resume=done});
  await p.route(/\/app\.js(\?|$)/,async r=>{await release;await r.continue()},{times:1});
  try{
   const requested=p.waitForRequest(/\/app\.js(\?|$)/);
   await p.goto(base,{waitUntil:'commit'});
   await requested;
   await q('#office-dawn .lh-headline').waitFor();
   await p.evaluate(()=>document.fonts.ready);
   const intro=await q('#office-dawn .lh-headline').boundingBox();
   check('Public cover without an old toolbar or empty main',await q('#office-dawn[inert]').isVisible()&&!await q('main').isVisible()&&!await q('header.office-topbar').isVisible());
   resume();
   await q('.lh-quotes button:enabled').first().waitFor();
   const ready=await q('#lh-intro').boundingBox();
   check('Headline stays in place '+JSON.stringify([intro,ready]),Math.abs(ready.y-intro.y)<2&&Math.abs(ready.x-intro.x)<2);
   check('One heading after handoff',!await q('#office-dawn').isVisible()&&await q('#lh-intro').isVisible());
   check('Full histories and terminal deferred',!loaded.some(x=>x.includes('/history/US-')||x.endsWith('/market-terminal.js')));
   const quotes=await q('.lh-quotes button:enabled').evaluateAll(list=>list.map(b=>[b.dataset.fund,b.querySelector('strong').textContent,b.querySelector('time').dateTime,b.querySelector('b').textContent]));
   check('Six published instruments',quotes.length===6);
   for(const [id,price,date,change] of quotes){
    const bars=fundBars(await (await p.request.get(base+'data/history/US-'+id+'.json')).json(),id);
    const last=bars.at(-1),pct=100*(last.rawClose/bars.at(-2).rawClose-1);
    check(id+' uses published closes',date===last.date&&price===last.rawClose.toFixed(2)&&change===(pct>0?'+':'')+pct.toFixed(2)+'%');
   }
   await p.goto(base+'#market/currencies');
   const cross=q('[data-cross="EUR/JPY"]');
   await cross.waitFor();
   check('Seven currencies, no self pairs',await q('[data-cross]').count()===42&&await q('.fx-all button').count()===29);
   const {rows}=await (await p.request.get(base+'observations-currencies.json')).json();
   for(const n of [1,5,20]){
    await q('[data-period="'+n+'"]').click();
    const values=await q('[data-cross]').evaluateAll(items=>items.map(b=>[b.dataset.cross,b.textContent]));
    check('Every cross matches the same ECB dates '+n,values.every(([key,value])=>{
     const [x,y]=key.split('/'),rate=row=>row[1][y]/row[1][x];
     return Number(value)===Number(((rate(rows.at(-1))/rate(rows.at(-n-1))-1)*100).toFixed(2));
    }));
   }
   check('Heatmap colors applied',await q('.fx-grid button').evaluateAll(list=>{
    const colors=new Set(list.map(b=>getComputedStyle(b).backgroundColor));
    return colors.size>2&&!colors.has('rgba(0, 0, 0, 0)');
   }));
   if(width<600)await cross.tap();else await cross.click();
   check('Cross selects both currencies',await q('.fx-preview b').innerText()==='EUR/JPY'&&await q('[aria-label="Base currency"]').inputValue()==='EUR');
   await cross.press('ArrowRight');
   check('Keyboard preview',await q('.fx-preview b').innerText()==='EUR/GBP');
   await p.keyboard.press('Enter');
   check('Keyboard selection',await q('[aria-label="Quote currency"]').inputValue()==='GBP');
   await q('[aria-label="Quote currency"]').selectOption('IDR');
   await q('[data-flip]').click();
   check('Additional currencies enter matrix',await q('[data-cross="IDR/EUR"][aria-pressed=true]').count()===1);
   check('FX fits',await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await p.goto(base+'#market/power');
   const days=q('.energy-grid button'),power=signals.series.Power.rows;
   await days.first().waitFor();
   check('Calendar contains all readings',await days.count()===power.length);
   const input=q('.obs-chart input'),output=q('.obs-chart output');
   await q('[data-range]').first().click();
   if(width<600)await days.nth(8).tap();else await days.nth(8).click();
   check('Day outside window restores full chart',(await output.textContent()).includes(power[8][0])&&await input.inputValue()==='8');
   await days.nth(8).press('ArrowRight');
   check('Next week',await input.inputValue()==='15'&&await q('.energy-detail time').getAttribute('datetime')===power[15][0]);
   if(width===390){
    const client=await p.context().newCDPSession(p);
    const swipe=async(type,i)=>{
     const rect=await days.nth(i).boundingBox();
     await client.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:rect.x+rect.width/2,y:rect.y+rect.height/2}]});
    };
    await days.nth(15).scrollIntoViewIfNeeded();
    await swipe('touchStart',15);await swipe('touchMove',22);await swipe('touchMove',29);await swipe('touchEnd',29);
    await client.detach();
    check('Horizontal touch scrub across weeks',await input.inputValue()==='29');
   }
   await input.press('End');
   check('Cursor updates calendar',await q('.energy-grid [aria-current]').getAttribute('data-day')===power.at(-1)[0]);
   await q('.energy-extremes button').nth(1).click();
   check('Peak uses measured daily maximum',power[Number(await input.inputValue())][1]===Math.max(...power.map(row=>row[1])));
   check('Power fits',await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await p.goto(base+'#market/macro/us/outlook');
   await q('.outlook-charts').waitFor();
   check('Loads terminal when needed',loaded.some(x=>x.endsWith('/market-terminal.js')));
   check('No blocked assets or script errors '+errors.join(', '),!errors.length&&!(await p.evaluate(()=>window.violations)).length);
  }finally{resume();await p.close()}
 }
 return {checks};
}
