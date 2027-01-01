import assert from 'node:assert/strict';
import {chooseLab} from './choose-lab.mjs';

export async function run(page,base){
 const checks=[],errors=[];
 const check=(ok,why)=>{assert.ok(ok,why);checks.push(why);};
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base+'#quant/view/intelligence');
 const pane=page.locator('.market-scan'),input=pane.getByRole('searchbox');
 await pane.locator('.scan-list').waitFor({timeout:90000});
 const scan=await page.evaluate(async()=>await (await fetch('./data/market-scan.json',{cache:'no-store'})).json());
 check(scan.groups.length===2&&scan.groups[0].rows.length===5798&&scan.groups[1].rows.length>0,'Public scan covers the US group and IDX');
 check(!/"(?:registeredAt|logReturn|sourceHash|basePrice|forecasts|portfolio|watchlist)"\s*:/.test(JSON.stringify(scan)),'Only market information is published');
 check(await page.locator('#lab-intelligence:visible .market-scan').count()===1,'Scan opens directly');
 check((await pane.locator('.scan-identity h3').innerText())==='AAPL','AAPL is the initial chart');
 const detail=pane.locator('.scan-detail');
 const initialTheme=await page.evaluate(()=>document.documentElement.dataset.theme);
 for(const theme of ['light','dark']){
  await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);
  check(await detail.evaluate(el=>{
   const s=getComputedStyle(el);
   return s.backgroundColor==='rgba(0, 0, 0, 0)'&&s.backgroundImage==='none'&&s.opacity==='1';
  }),'Transparent stock card with opaque readings in '+theme);
 }
 await page.evaluate(t=>{if(t)document.documentElement.dataset.theme=t;else delete document.documentElement.dataset.theme;},initialTheme);
 for(const [g,ticker] of [[0,'AACG'],[1,'BBCA']]){
  const market=scan.groups[g],r=market.rows.find(x=>x.ticker===ticker);
  await pane.locator('[data-scan-market="'+g+'"]').click();
  await input.fill(g?'BBCA.JK':'US:AACG');
  check(await detail.locator('h3').innerText()===ticker,ticker+' appears even outside the default chart catalogue');
  check(await pane.locator('tbody tr').first().locator('b').innerText()===ticker,'Exact match first for '+ticker);
  check(await detail.locator('.mi-fact').count()===4,'Breadth, valuation, GDP and CPI for '+ticker);
  for(const [j,h] of [5,20,60].entries()){
   await pane.locator('[data-scan-window="'+j+'"]').click();
   check((await pane.locator('[data-coverage]').innerText()).includes(market.coverage[j].toLocaleString('en-US')+' of '+market.rows.length.toLocaleString('en-US')),ticker+' coverage at '+h);
   if(r.returns[j]){
    const chart=detail.getByRole('slider');
    check(await chart.getAttribute('aria-valuemax')===String(h),ticker+' chart window '+h);
    check((await detail.locator('[data-stock]').innerText()).replace('+','')===r.returns[j][0].toFixed(2)+'%',ticker+' return agrees with the cloud table at '+h);
    await chart.press('Home');
    check(await chart.getAttribute('aria-valuenow')==='0',ticker+' keyboard inspection at '+h);
   }else check((await detail.innerText()).includes('Comparison unavailable'),ticker+' missing window stays unavailable');
  }
 }
 await input.fill('IDX:NOTA-STOCK');
 check(!(await pane.locator('table').isVisible())&&(await detail.innerText()).includes('No matching stocks'),'No retained chart after a search miss');
 await input.fill('US:APPLE INC');
 check((await pane.locator('.scan-identity h3').innerText())==='AAPL','Company and explicit exchange search');
 await input.fill('');
 const tickerSort=pane.locator('button[data-sort=ticker]');
 await tickerSort.click();
 check(await pane.locator('tbody b').first().innerText()==='A','Ascending ticker sort');
 await tickerSort.click();
 const top=await pane.locator('tbody b').first().innerText();
 check(top!=='A','Descending ticker sort');
 await pane.locator('[data-page="1"]').click();
 check(!(await pane.locator('tbody b').first().innerText()===top)&&await pane.locator('[data-page="-1"]').isEnabled(),'Page forward');
 const selected=pane.locator('tbody tr').nth(3);
 const code=await selected.locator('b').innerText();
 await selected.locator('button').click();
 check(await detail.locator('h3').innerText()===code,'Selecting a row redraws the comparison');
 await pane.locator('[data-page="-1"]').click();
 check(await pane.locator('tbody b').first().innerText()===top,'Page backward');
 await input.fill('BBCA.JK');
 check(await detail.locator('h3').innerText()==='BBCA','Suffix selects IDX automatically');
 await pane.locator('.scan-notes summary').click();
 check((await pane.locator('.scan-notes').innerText()).includes('Yahoo Finance'),'Data source and definitions');
 for(const width of [1440,850,768,390,320]){
  await page.setViewportSize({width,height:920});
  check(await pane.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1),'Market view fits '+width);
 }
 await page.setViewportSize({width:1440,height:950});
 await chooseLab(page,'validation');
 check(await page.locator('.local-wave a.mi-browse').getAttribute('href')==='#quant/view/intelligence','Forward review links to Market Intelligence');
 await chooseLab(page,'intelligence');
 check(await detail.locator('h3').innerText()==='BBCA','Research Lab navigation preserves the selected stock');
 assert.deepEqual(errors,[]);
 return {checks,errors};
}
