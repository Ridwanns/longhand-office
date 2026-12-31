import assert from 'node:assert/strict';
import {fundBars} from '../global-markets.js';

export async function run(original,base='http://127.0.0.1:4175/office/'){
 const p=await original.context().browser().newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
 const checks=[],errors=[];
 const verify=(label,value)=>{assert.ok(value,label);checks.push(label);};
 p.setDefaultTimeout(12000);
 p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>document.addEventListener('securitypolicyviolation',e=>(window.blocked||=[]).push(e.violatedDirective)));
 const q=s=>p.locator(s);
 const chapter=name=>q('.office-primary [data-chapter="'+name+'"]');
 try{
  await p.goto(base+'#overview');
  await q('.lh-quotes [data-fund=EWJ]:enabled').waitFor();
  await chapter('Markets').click();
  await q('#office-portal[open][data-section=Markets]').waitFor();
  await p.keyboard.press('ArrowRight');
  verify('Keyboard changes chapter',await q('#office-portal').getAttribute('data-section')==='Research');
  await p.keyboard.press('Escape');
  verify('Escape restores the initiating link',await chapter('Markets').evaluate(b=>b===document.activeElement));
  await chapter('Markets').click();
  await q('.portal-links a[href="#markets"]').click();
  await q('.ticker-chart h2 b').waitFor();
  verify('World ETF is the initial view',(await q('.ticker-chart h2 b').textContent()).includes('ACWI'));
  await p.goto(base+'#overview');
  await q('.lh-quotes [data-fund=EWJ]').click();
  await q('.ticker-chart h2 b').waitFor();
  verify('Selected ETF from tape is preserved',(await q('.ticker-chart h2 b').textContent()).includes('EWJ'));
  const search=q('.global-market input[type=search]');
  await search.fill('gold');
  verify('Watchlist filters by region or asset',await q('.fund-list button:visible').count()===1);
  await q('.fund-list [data-fund=GLD]').click();
  await search.fill('unknown symbol');
  verify('Search empty state',await q('.global-market aside [role=status]').textContent()==='No matching ETFs');
  await search.fill('');
  const bars=fundBars(await (await p.request.get(base+'data/history/US-GLD.json')).json(),'GLD');
  const slider=q('.candle-price input'),output=q('.ticker-chart output');
  for(const count of [21,63,126,252]){
   await q('.bar-tools [data-window="'+count+'"]').click();
   verify('Trading sessions '+count,Number(await slider.getAttribute('max'))===Math.min(bars.length,count)-1);
  }
  await slider.press('Home');
  verify('First day in range',(await output.innerText()).includes(bars.at(-252).date));
  await slider.press('End');
  verify('Last date and close match history',
    (await output.innerText()).includes(bars.at(-1).date)&&(await output.innerText()).includes('C '+bars.at(-1).rawClose.toFixed(2)));
  await q('[data-mode=Area]').click();
  await q('[data-study=Volume]').click();
  await q('[data-study="SMA 50"]').click();
  verify('Volume off and area has no candles',await q('.candle-price rect').count()===0&&!(await output.innerText()).includes('Vol'));
  verify('Both moving averages',await q('.candle-price path[stroke-width="1.25"]').count()===2);
  await q('[data-mode=Line]').click();
  verify('No invalid coordinates',!/(NaN|Infinity)/.test(await q('.candle-price svg').innerHTML()));
  await q('.equity-map').scrollIntoViewIfNeeded();
  const tiles=q('.heat-grid button');
  await tiles.first().waitFor();
  for(const n of [100,50,25]){
   await q('.heat-tools [data-size="'+n+'"]').click();
   verify('Heatmap size '+n,await tiles.count()===n);
  }
  await tiles.nth(5).click();
  verify('Company details follow selection',(await q('.heat-read').textContent()).includes((await tiles.nth(5).getAttribute('title')).split(' · ')[0]));
  for(const width of [1280,1024,1001,768,390,320]){
   await p.setViewportSize({width,height:860});
   await p.waitForFunction(()=>document.querySelector('.candle-price svg').viewBox.baseVal.width===document.querySelector('.candle-price').clientWidth);
   verify('Market page fits '+width,await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  }
  await p.goto(base+'#overview');
  await q('#office-menu').click();
  await chapter('Markets').click();
  await q('.portal-links a[href="#markets"]').waitFor();
  await p.keyboard.press('Escape');
  verify('Phone drawer closed',await q('#office-menu').getAttribute('aria-expanded')==='false');
  await q('.cycle-feature').scrollIntoViewIfNeeded();
  await q('.cycle-feature select').waitFor();
  for(const period of ['','2024']){
   await q('.cycle-feature select').selectOption(period);
   for(let n=1;n<=4;n++){
    const button=q('[data-quadrant="'+n+'"]');
    await button.click();
    const count=parseInt(await button.locator('span').textContent(),10);
    verify((period||'Latest')+' quad '+n,await q('.quad-members button').count()===count&&await button.getAttribute('aria-pressed')==='true');
    if(count){
     await q('.quad-members button').last().click();
     verify('GDP and CPI changes '+period+' '+n,/GDP .*pp.*CPI .*pp/.test(await q('.quad-focus output').textContent()));
    }
   }
  }
  assert.deepEqual(await p.evaluate(()=>window.blocked||[]),[]);
  assert.deepEqual(errors,[]);
  return {checks};
 }finally{await p.close();}
}
