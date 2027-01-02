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
   const response=await page.request.get(base+'data/screener.json');
   const report=response.ok()?await response.json():null;
   if(report){
    await q('[data-screen-toggle]').click();
    await q('.tl-screen tbody button').first().waitFor();
    check('Rankings replace chart within viewport',!await canvas.isVisible()&&await q('.tl-screen').evaluate(n=>n.getBoundingClientRect().right<=innerWidth+1));
    for(const id of ['trend63','surge55','rebound']){
     await q('[data-setup='+id+']').click();
     const expected=report.rows.filter(r=>Number.isFinite(r[id])&&r.volume>0).sort((a,b)=>b[id]-a[id]||b.strength-a.strength||a.key.localeCompare(b.key));
     const keys=await q('tbody [data-symbol]').evaluateAll(nodes=>nodes.map(b=>b.dataset.symbol));
     assert.deepEqual(keys,expected.slice(0,15).map(r=>r.key));
     if(report.schema===5&&await q('[data-evidence]').isVisible()){
      await q('[data-evidence] summary').click();
      check('Setup sample and benchmark '+id,(await q('[data-evidence]').innerText()).includes('beat hold'));
      await q('[data-evidence] summary').click();
     }
     check('Setup ranking '+id,await q('[data-rule]').isVisible()&&await q('[data-rating=Buy]').isHidden());
    }
    await q('[data-setup=""]').click();
    await q('[data-universe=IDX]').click();
    await q('[data-rating=Buy]').click();
    await q('.tl-screen select').selectOption('rsi');
    const sampleFor=label=>report.rows.filter(r=>r.market==='IDX'&&r.label===label)
     .sort((a,b)=>(b.rsi??-Infinity)-(a.rsi??-Infinity)||b.strength-a.strength||a.key.localeCompare(b.key));
    const buy=sampleFor('Buy');
    if(!buy.length){
     check('No Buy majority in published universe',await q('.tl-screen tbody tr').count()===0&&await q('.tl-screen [data-info]').textContent()==='No matching stocks.');
     await q('[data-rating=Hold]').click();
    }
    const expected=(buy.length?buy:sampleFor('Hold')).slice(0,15);
    const rows=await q('.tl-screen tbody tr').evaluateAll(nodes=>nodes.map(n=>Array.from(n.cells,c=>c.querySelector('[data-symbol]')?.dataset.symbol||c.textContent)));
    check('IDX votes and RSI order',rows.length>0&&rows.length===expected.length&&rows.every(([key,v,,r],i)=>
     key===expected[i].key&&v===expected[i].label&&r===(Number.isFinite(expected[i].rsi)?expected[i].rsi.toLocaleString('en-US',{maximumFractionDigits:2}):'—')));
    await q('[data-clear-filters]').click();
    await q('.tl-screen input').fill('US:NVDA');
    await q('.tl-screen [data-star]').click();
    await q('[data-watch]').click();
    check('Watchlist retains selected listing',await q('.tl-screen [data-symbol]').count()===1);
    await q('.tl-screen tbody [data-symbol]').click();
    await q('.tl-stats strong').first().waitFor();
    check('Row returns to selected chart',await canvas.isVisible()&&await input.inputValue()==='US:NVDA');
   }
   await q('.tl-tape summary').click();
   await q('[data-bucket="15"]').click();
   check('Intraday interval remains separate from daily chart',await q('[data-bucket="15"]').getAttribute('aria-pressed')==='true'&&await q('[data-period=day]').getAttribute('aria-pressed')==='true');
   await q('.tl-tape summary').click();
   const snapshot=await stats(),last=await bar();
   if((await page.request.get(base+'data/forward.json')).ok()){
    await q('.tl-forward tbody tr').first().waitFor();
    const locked=await q('.tl-forward tbody').innerText();
    const file=page.waitForEvent('download');
    await q('[data-export]').click();
    check('Download all signals',(await file).suggestedFilename().startsWith('Longhand-signals-'));
    check('Seven timestamped allocations',await q('.tl-forward tbody tr').count()===7&&/Buy|Hold|Sell/.test(locked));
    await q('[data-forward=IDX]').click();
    check('Forward benchmark and coverage',await q('.tl-forward tbody tr').count()===8&&(await q('[data-forward-status]').innerText()).includes('IDX'));
    await q('[data-forward=signal]').click();
    await q('[name=fee]').fill('100');
    check('Historical costs leave the forward plan untouched',locked===await q('.tl-forward tbody').innerText());
    await q('[name=fee]').fill('5');
   }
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
   const tool=id=>q('[data-tool='+id+']');
   for(const id of ['ray','rect','level','vertical','fib','ruler','avwap']){
    await tool(id).click();
    await canvas.press('Enter');
    if(!['level','vertical','avwap'].includes(id)){
     await canvas.press('ArrowLeft');await canvas.press('Enter');
    }
    check('Finish '+id,await tool(id).getAttribute('aria-pressed')==='false'&&await tool('clear').isEnabled());
   }
   await tool('hide').click();check('Hide drawings',await tool('hide').getAttribute('aria-pressed')==='true');
   await tool('hide').click();
   await tool('snap').click();await tool('clear').click();await tool('undo').click();
   check('Recover annotations',await tool('clear').isEnabled()&&await tool('redo').isEnabled());
   await q('[data-period=month]').click();
   check('Independent monthly sheet',(await q('[data-note]').innerText()).includes('monthly')&&await tool('clear').isDisabled()&&await stats()===snapshot);
   await q('[data-period=day]').click();
   check('Daily annotations restored',await tool('clear').isEnabled());
   await tool('redo').click();
   check('Redo clears recovered drawings',await tool('clear').isDisabled());
   await q('[data-settings]').click();
   await q('[name=fast]').fill('9');await q('[name=fast]').press('Tab');
   await page.waitForFunction(()=>document.querySelector('.tl-readout').innerText.includes('EMA 9 '));
   for(const flag of ['log','volume','fills'])await q('[data-flag='+flag+']').click();
   await q('[data-settings]').click();
   for(const [name,options] of Object.entries({style:['bars','area'],overlay:['sma','channel','keltner','vwma'],lower:['adx','stoch','mfi','obv','roc','cci','rv','dd63','rvol','zscore','none']})){
    for(const opt of options){
     await q('[name='+name+']').selectOption(opt);
     await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    }
   }
   check('Study changes preserve daily backtest',await stats()===snapshot);
   const equity=()=>q('.tl-performance .equity').getAttribute('points');
   const before=await equity();
   await q('[data-curve=dd]').click();
   check('Drawdown comparison changes the plotted path',before!==await equity());
   await q('[data-curve=return]').click();
   check('Switching metrics restores returns',before===await equity());
   await q('.tl-risk summary').click();
   check('Risk table includes sizing control',await q('.tl-risk tbody tr').count()===8&&await q('.tl-risk tr').first().locator('th').count()===4);
   check('Area gradient colours resolve',await canvas.evaluate(el=>['gold','bg'].every(key=>
    CSS.supports('color',getComputedStyle(el).getPropertyValue('--trade-'+key)))));
   const download=page.waitForEvent('download');await q('[data-png]').click();
   check('Export chart', (await download).suggestedFilename()==='US-NVDA day.png');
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
   for(const model of ['core','managed','consensus','breakout','trend63','surge55','rebound']){
    await q('[name=model]').selectOption(model);
    check('Recompute '+model,await stats()!==snapshot&&await q('.tl-results').isVisible());
   }
   await q('[name=model]').selectOption('trend');
   await q('[name=fee]').fill('220');
   check('Invalid fees withhold results',await q('.tl-results').isHidden()&&await q('[data-test-status]').isVisible());
   await q('[name=fee]').fill('10');
   await q('.tl-results').waitFor();
   check('Cost edits recalculate',snapshot!==await stats());
   // Suspensions change with each market publication. Pick an actual zero-volume
   // session in the available strategy universe for the liquidation check.
   const cutoff=report?.rows.find(r=>r.market==='IDX'&&r.volume===0&&r.votes&&!r.replay);
   if(report)check('Published zero-volume case available',!!cutoff);
   await input.fill(cutoff?.key??'IDX:SMMA');await input.press('Enter');
   await page.waitForFunction(()=>document.querySelector('#lab-trading [data-price]').textContent.includes('IDR'));
   await q('[name=model]').selectOption('core');
   check('No phantom liquidation on a zero-volume cutoff',(await q('[data-volume-warning]').innerText()).includes('Marked open · strategy, hold'));
   const boardResponse=await page.request.get(base+'data/leaderboard.json'),hasBoard=boardResponse.ok();
   const modelCount=hasBoard?Object.keys((await boardResponse.json()).markets.IDX.periods[1].models).length:7;
   if(hasBoard){
    await q('[name=ranking]').waitFor();
    await q('[name=ranking]').selectOption('sharpe');
    if(mobile)check('Active ranking column follows the chosen ratio',await q('.tl-study th:nth-child(6)').isVisible());
    const values=await q('.tl-study tbody tr:not(:last-child) td:nth-child(6)').allTextContents();
    const numeric=values.map(Number).filter(Number.isFinite);
    check('Ranked by Sharpe without the benchmark',numeric.length>1&&numeric.every((v,i)=>!i||numeric[i-1]>=v));
    await q('[name=ranking]').selectOption('excess');
   }
   await q('[name=window]').selectOption('2');
   check('Earlier period displays its own sample', /^[1-9]\d* stocks/.test(await q('[data-sample]').innerText()));
   await q('[name=window]').selectOption('1');
   await input.fill('BBCA');await input.press('Enter');
   await page.waitForFunction(()=>document.querySelector('#lab-trading .tl-test h3').textContent.includes('BBCA'));
   await page.waitForFunction(()=>document.querySelector('#lab-trading [data-price]').textContent.includes('IDR'));
   check('IDX source identity',await input.inputValue()==='IDX:BBCA');
   const sample=()=>q('[data-sample]').innerText();
   check('Market study follows IDX', /^[1-9]\d* stocks/.test(await sample())&&await q('[data-market=IDX]').getAttribute('aria-pressed')==='true'&&await q('.tl-study .tl-table tbody tr').count()===modelCount+1);
   await q('[data-market=US]').click();
   const latest=await q('.tl-study .tl-table tbody').textContent();
   await q('[name=window]').selectOption('0');
   check('Compare US windows',/^[1-9]\d* stocks/.test(await sample())&&await q('[data-market=US]').getAttribute('aria-pressed')==='true'&&latest!==await q('.tl-study .tl-table tbody').textContent());
   if(mobile){
    await q('[data-column="5"]').click();
    check('Mobile metric selection',await q('.tl-study .tl-table th:nth-child(5)').isVisible()&&!await q('.tl-study .tl-table th:nth-child(2)').isVisible());
   }
   await q('[data-strategy=consensus]').click();
   check('Apply a study row to the current symbol',await q('[name=model]').inputValue()==='consensus'&&(await q('.tl-test h3').innerText()).includes('BBCA'));
   await input.fill('BAD-TICKER-TEST');await input.press('Enter');
   check('Unavailable instrument is explicit',await q('.tl-matches').innerText()==='No matching history');
   await input.press('Escape');
   check('Cancel restores the loaded symbol',await input.inputValue()==='IDX:BBCA');
   for(const width of (mobile?[390,320]:[1440,1024,768])){
    await page.setViewportSize({width,height:860});
    await page.waitForTimeout(180);
    check('Chart and controls fit '+width,await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&
     Array.from(document.querySelectorAll('#lab-trading canvas,#lab-trading .tl-risk table,#lab-trading .tl-toolbar button,#lab-trading .tl-rail button,#lab-trading .tl-data select')).filter(el=>!el.closest('[hidden]')).every(el=>{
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
