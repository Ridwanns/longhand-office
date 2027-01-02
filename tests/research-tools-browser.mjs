import assert from 'node:assert/strict';

// Fresh browser profile only. The simulated prior visit at the end is stored
// exclusively in that profile, without modifying the public scan.
export async function run(page,base){
 const checks=[],errors=[],check=(value,label)=>{assert.ok(value,label);checks.push(label);};
 page.on('pageerror',error=>errors.push(error.message));
 const url=new URL(base);
 url.searchParams.set('scan','screener');url.hash='quant/view/intelligence';
 const pane=page.locator('.market-scan'),q=s=>pane.locator(s),click=s=>q(s).click();
 const read=s=>q(s).innerText(),tool=k=>click('[data-research="'+k+'"]');
 const desk=k=>click('button[data-desk="'+k+'"]'),switchTo=j=>click('[data-scan-market="'+j+'"]');
 const name=q('[data-screen-name]'),search=q('.scan-search input');
 const request=page.waitForResponse(r=>r.url().includes('/data/market-scan.json'),{timeout:90000});
 await page.goto(url.href);
 await q('[data-screen-save]').waitFor({timeout:90000});
 const {groups}=await (await request).json();
 const saved=[];
 for(const [j,g] of groups.entries()){
  const market=g.market,ticker=j?'BBCA':'AAPL';
  const scoped=(yes,msg)=>check(yes,market+' '+msg);
  await switchTo(j);await desk('screener');await click('[data-screen-reset]');
  scoped((await read('[data-research=compare]')).includes('0 / 5'),'empty comparison on first visit');
  await click('[data-preset=steady]');await name.fill('Momentum '+market);await click('[data-screen-save]');
  await click('[data-preset=value]');await name.fill('Yield & quality');await click('[data-screen-save]');
  await tool('alerts');
  scoped(await q('[data-saved]').count()===2,'two named screens');
  scoped((await read('[data-saved="0"] h4')).includes('Yield & quality'),'screen name escaped');
  scoped(await q('[data-entered]').count()===0,'no first-visit alerts');
  await click('[data-mute-screen="0"]');
  scoped((await read('[data-mute-screen="0"]')).includes('Resume'),'mute setting');
  await click('[data-mute-screen="0"]');
  await click('[data-load-saved="1"]');
  scoped(await q('[data-rule=riskMax]').inputValue()==='40'&&await name.inputValue()==='Momentum '+market,'load named filters');
  await q('[data-rule=riskMax]').fill('35');await click('[data-screen-save]');
  await tool('alerts');
  scoped(await q('[data-saved]').count()===2&&(await read('[data-saved="0"]')).includes('35'),'update one set of rules');
  await click('[data-compare-saved="0"]');
  const expected=g.rows.filter(r=>r.windows[1]?.momentum>=70&&Number.isFinite(r.windows[1].risk)&&r.windows[1].risk<=35)
   .sort((a,b)=>(b.windows[1].expanded??-Infinity)-(a.windows[1].expanded??-Infinity)||a.ticker.localeCompare(b.ticker)).slice(0,5);
  saved.push(expected.map(r=>r.ticker));
  assert.deepEqual(await q('.compare-column [data-inspect]').allTextContents(),saved[j]);checks.push(market+' top five by published rank');
  scoped(await q('.compare-plot polyline').count()===6,'five stocks and index plotted');
  const plot=q('.compare-plot svg');
  await plot.press('Home');
  scoped((await q('.compare-legend strong').allTextContents()).every(n=>n==='0.00%'),'zero-based start of chart');
  await plot.press('ArrowRight');
  scoped(await plot.getAttribute('aria-valuenow')==='1','keyboard inspection');
  await plot.press('End');
  scoped((await q('.compare-legend strong').first().innerText()).replace('+','')===expected[0].returns[1][0].toFixed(2)+'%','chart agrees with returns');
  const metric=k=>q('.compare-matrix [role=row]').filter({has:page.getByRole('rowheader',{name:k,exact:true})}).locator('[role=cell]').first();
  for(const [label,n] of [['Momentum rank',expected[0].windows[1].momentum],['Risk rank',expected[0].windows[1].risk],
   ['Profitability rank',expected[0].profitRank],['Average rank',expected[0].windows[1].expanded]]){
   scoped(await metric(label).innerText()===n.toFixed(2),label+' agrees with the scan');
  }
  await click('[data-scan-window="0"]');
  scoped((await metric('5 sessions').innerText()).replace('+','')===expected[0].returns[0][0].toFixed(2)+'%','window change');
  await click('[data-scan-window="1"]');
  const first=expected[0].ticker;
  await click('[data-compare-watch="'+first+'"]');
  scoped((await read('[data-compare-watch="'+first+'"]')).includes('Watching'),'watch from matrix');
  await click('[data-track-picks]');
  await q('[data-run-name]').fill('Five '+market);await click('[data-start-run]');
  scoped((await read('[data-run="0"]')).includes('5 stocks')&&await q('.strategy-point').count()===3,'fixed selection at three checkpoints');
  scoped((await read('[data-run="0"]')).includes(j?'IDX Composite':'S&P 500'),'local benchmark');
  scoped(await q('.strategy-point dl').count()===0,'no backfilled returns');
  await click('[data-show-run="0"]');
  scoped(await q('tbody tr').count()===5&&(await read('.research-scope')).includes('Five '+market),'show original cohort');
  await click('[data-clear-scope]');
  await search.fill(ticker);
  await click('[data-pick="'+ticker+'"]');
  scoped(!(await q('[data-pick="'+ticker+'"]').isChecked())&&(await read('.watch-message')).includes('five'),'sixth selection blocked');
  await click('[data-view-compare]');
  await click('[data-drop="'+first+'"]');
  await click('[data-pick="'+ticker+'"]');
  scoped(await q('[data-inspect="'+ticker+'"]').count()===1,'replace a selection');
  await click('[data-inspect="'+ticker+'"]');
  scoped(await read('.scan-identity h3')===ticker,'open stock from comparison');
  await click('[data-screen-open=changes]');
  await click('[data-view-filter=high]');
  await click('[data-track-results]');
  await q('[data-run-name]').fill('New highs');await click('[data-start-run]');
  scoped((await read('[data-run="0"]')).includes(g.rows.filter(r=>r.windows[1]?.signal===1).length+' stocks'),'track Daily Changes');
  await click('[data-close-research]');
  await desk('sectors');
  await click('button[data-view-filter="Technology"]');
  await click('[data-to-screen]');
  await name.fill('Technology');await click('[data-screen-save]');
  await tool('alerts');await click('[data-track-saved="0"]');await click('[data-start-run]');
  scoped((await read('[data-run="0"]')).includes(g.rows.filter(r=>r.sector==='Technology').length+' stocks'),'track sector screen');
  await click('[data-close-research]');await desk('watchlist');
  await click('[data-to-screen]');await name.fill('Watching');await click('[data-screen-save]');
  await tool('alerts');
  scoped((await read('[data-saved="0"]')).includes(first),'watchlist membership saved');
  await click('[data-compare-saved="0"]');
  scoped(await q('[data-inspect]').count()===1&&await read('[data-inspect]')===first,'compare watchlist');
  await page.reload();await q('[data-inspect]').waitFor({timeout:90000});
  scoped(await read('[data-inspect]')===first,'stored comparison and tool URL');
  await tool('performance');
  scoped(await q('[data-run]').count()===3,'records survive reload');
  await tool('alerts');
  scoped(await q('[data-saved]').count()===4,'separate screen lists survive reload');
  await click('[data-close-research]');
 }
 // Seed a previous visit at the beginning of the verified 60-session paths.
 // The selected stocks include one that now passes and another that no longer does.
 for(const [j,g] of groups.entries()){
  const was=saved[j][1],now=saved[j][0];
  const prior=g.history.at(-61).date;
  await page.evaluate(({market,was,now,prior})=>{
   const key='longhand-office.screen-research.v1.'+new URL('.',location.href).pathname+'.'+market;
   const library=JSON.parse(localStorage.getItem(key));
   library.screens[0].last={date:prior,tickers:[was]};
   library.screens[0].prior=null;
   const run=library.runs[0];run.date=prior;run.anchor={sessions:0,date:prior};run.tickers=[now,was];
   localStorage.setItem(key,JSON.stringify(library));
  },{market:g.market,was,now,prior});
 }
 await page.reload();
 await q('[data-screen-save]').waitFor({timeout:90000});
 await tool('alerts');
 for(const [j,g] of groups.entries()){
  await switchTo(j);
  const now=saved[j][0],was=saved[j][1];
  check((await read('[data-saved="0"]')).includes('New'),g.market+' unread screen');
  await click('[data-left="0"]');
  check(await read('tbody b')===was,g.market+' left list');
  await tool('alerts');await click('[data-entered="0"]');
  check(await read('tbody b')===now,g.market+' new matches list');
  await tool('alerts');await click('[data-read-screen="0"]');
  check(await q('[data-read-screen="0"]').count()===0,g.market+' mark a screen read');
  await tool('performance');
  const first=q('[data-run="0"]');
  for(const [k,h] of [5,20,60].entries()){
   const point=first.locator('.strategy-point').nth(k);
   const returns=[now,was].map(t=>g.rows.find(r=>r.ticker===t).path).map(p=>100*(p.at(h-61)/p.at(-61)-1));
   const mean=(returns[0]+returns[1])/2,benchmark=100*(g.history.at(h-61).close/g.history.at(-61).close-1);
   const cells=await point.locator('dd').allTextContents();
   for(const [m,v] of [mean,benchmark,mean-benchmark].entries())check(Math.abs(parseFloat(cells[m])-v)<0.0051,g.market+' '+h+' sessions metric '+m);
  }
  await click('[data-compare-run="0"]');
  check(await q('[data-inspect]').count()===2,g.market+' compare original starting names');
  await click('[data-add-results]');
  await tool('alerts');
 }
 for(const view of ['alerts','compare','performance']){
  if(await q('[data-research="'+view+'"]').getAttribute('aria-expanded')!=='true')await tool(view);
  for(const [width,theme] of [[1440,'light'],[830,'dark'],[625,'light'],[390,'dark'],[320,'light']]){
   await page.setViewportSize({width,height:940});
   await page.evaluate(v=>document.documentElement.dataset.theme=v,theme);
   check(await pane.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1),view+' fits '+width);
  }
 }
 assert.deepEqual(errors,[]);
 return {checks,errors};
}
