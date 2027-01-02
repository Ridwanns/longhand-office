import assert from 'node:assert/strict';

export async function run(page,base){
 const checks=[],errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const pane=page.locator('.market-scan'),q=s=>pane.locator(s),click=s=>q(s).click(),read=s=>q(s).innerText();
 const tool=k=>click('.research-tabs [data-research="'+k+'"]');
 const start=new URL(base);
 start.searchParams.set('scan','screener');start.searchParams.set('tool','heatmap');start.hash='quant/view/intelligence';
 const request=page.waitForResponse(r=>r.url().includes('/data/market-scan.json'),{timeout:90000});
 await page.goto(start.href);await q('.map-tile').first().waitFor({timeout:90000});
 const {groups}=await (await request).json();
 for(const [j,g] of groups.entries()){
  const ticker=j?'BBCA':'AAPL',r=g.rows.find(a=>a.ticker===ticker);
  const check=(ok,label)=>{assert.ok(ok,g.market+' '+label);checks.push(g.market+' '+label);};
  const count=async()=>Number((await read('.screen-feedback strong')).split(' ')[0].replaceAll(',',''));
  const layout=async name=>{
   for(const width of [320,390,830,1440]){
    await page.setViewportSize({width,height:960});
    await page.evaluate(t=>document.documentElement.dataset.theme=t,width===390||width===830?'dark':'light');
    check(await pane.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1),name+' layout '+width);
   }
  };
  if(j){
   await click('[data-scan-market="1"]');await click('button[data-desk=screener]');await tool('heatmap');
  }
  const first=()=>q('.map-tile').first().getAttribute('data-report');
  const top=await first();await click('[data-map-page="1"]');
  check(await first()!==top,'pagination');await click('[data-map-page="-1"]');
  check(await first()===top,'back to leaders');
  const sector=r.sector,rows=g.rows.filter(a=>a.sector===sector),sectorButton='[data-map-sector="'+sector+'"]';
  const metrics={change:a=>a.returns[1]?.[0],day:a=>a.day,spread:a=>a.returns[1]?.[1],pe:a=>a.pe,yield:a=>a.finance.yield,
   momentum:a=>a.windows[1]?.momentum,risk:a=>a.windows[1]?.risk,score:a=>a.windows[1]?.expanded,activity:a=>a.activity?.points};
  for(const [k,readValue] of Object.entries(metrics)){
   await click('[data-map-key="'+k+'"]');
   const vs=rows.map(readValue).filter(Number.isFinite).sort((a,b)=>a-b);
   const n=vs.length,expected=k==='yield'||k==='pe'?(vs[Math.floor(n/2)]+vs[Math.floor((n-1)/2)])/2:vs.reduce((a,b)=>a+b,0)/n;
   check((await read(sectorButton+' strong')).includes(expected.toFixed(2)),k+' sector value');
   check((await read(sectorButton+' small')).replaceAll(',','').startsWith(n+' / '+rows.length),'coverage '+k);
  }
  await layout('map');
  await click('[data-map-key=change]');await click(sectorButton);
  await click('[data-map-order]');
  const sorted=rows.filter(a=>a.returns[1]).sort((a,b)=>a.returns[1][0]-b.returns[1][0]||a.ticker.localeCompare(b.ticker));
  check(await first()===sorted[0].ticker,'sector sorting');
  await click('[data-map-compare]');
  assert.deepEqual(await q('.compare-column [data-inspect]').allTextContents(),sorted.slice(0,5).map(a=>a.ticker));checks.push(g.market+' sector comparison');
  await click('[data-clear-picks]');await tool('heatmap');await click('[data-map-track]');
  await click('[data-start-run]');check((await read('[data-run="0"]')).includes(rows.length+' stocks'),'sector tracking');
  await tool('heatmap');await click('[data-map-screen]');
  check(await count()===rows.length&&await q('[data-rule=sector]').inputValue()===sector,'sector screen');
  await click('[data-screen-reset]');await q('.scan-search input').fill(ticker);
  await tool('heatmap');await click('.map-tile[data-report="'+ticker+'"]');
  check((await read('#scan-research .strategy-head h4')).includes(ticker),'open stock');
  const facts=await q('.insight-facts').first().locator('dd').allTextContents();
  const w=r.windows[1];
  assert.deepEqual(facts.slice(0,5),[w.expanded,w.score,w.price,r.activity?.points,w.risk].map(x=>Number.isFinite(x)?x.toFixed(2):'—'));checks.push(g.market+' published scores');
  check(await q('.model-checks button').count()===10&&await q('.factor-line').count()===4,'report breakdown');
  await layout('report');
  await click('#scan-research [data-compare-watch]');
  check((await read('#scan-research [data-compare-watch]')).includes('Remove'),'watch from report');
  await click('#scan-research [data-add-compare]');check(await q('[data-inspect="'+ticker+'"]').count()===1,'compare from report');
  await tool('report');await click('[data-track-stock]');await click('[data-start-run]');
  check((await read('[data-run="0"]')).includes(ticker),'stock tracking');
  await tool('report');await click('[data-report-sector]');check(await count()===rows.length,'report sector');
  await q('.scan-search input').fill(ticker);await click('.scan-detail [data-report]');await click('[data-report-daily]');
  check(await q('.scan-search input').inputValue()===ticker&&await pane.getAttribute('data-desk')==='changes','daily changes');
  await tool('regime');await layout('regime');
  for(const [i,h] of [[0,5],[2,60],[1,20]]){
   await click('[data-regime-window="'+i+'"]');
   const returns=g.rows.map(a=>a.returns[i]?.[0]).filter(Number.isFinite);
   const breadth=100*returns.filter(x=>x>0).length/returns.length;
   const stats=await q('.insight-facts dd').allTextContents();
   check(stats[2]===breadth.toFixed(2)+'%','unfiltered breadth '+h);
   check(stats[0].replace('+','')===(100*(g.history.at(-1).close/g.history.at(-h-1).close-1)).toFixed(2)+'%','index '+h);
  }
  await click('[data-apply-model=balanced]');
  check(await q('.scan-search input').inputValue()==='','preset resets ticker');
  const modelTests={
   balanced:(a,w)=>w?.expanded>=70&&a.finance.yield>0&&a.profitRank>=60&&Number.isFinite(w.risk)&&w.risk<=50,
   agreement:(a,w)=>w?.expanded>=65&&w.score>=65&&a.finance.yield>0&&a.pe>0&&Number.isFinite(w.risk)&&w.risk<=50,
   defensive:(a,w)=>w?.stability>=75&&a.profitRank>=65&&a.finance.yield>0&&w.expanded>=60,
   confirmed:(a,w,i)=>w?.momentum>=75&&w.price>=65&&a.activity?.points>=60&&a.returns[i][0]>0&&a.activity.relative>0
  };
  for(const i of [0,2,1]){
   await click('[data-scan-window="'+i+'"]');
   for(const [k,test] of Object.entries(modelTests)){
    const button='[data-model-screen="'+k+'"]';
    await click(button);
    const n=g.rows.filter(a=>test(a,a.windows[i],i)).length;
    check(await count()===n&&+(await read(button+' span')).replaceAll(',','')===n,'model '+k+' window '+i);
   }
  }
  await layout('preset');await click('[data-model-screen=agreement]');
  await q('[data-screen-name]').fill('Dual '+g.market);await click('[data-screen-save]');
  await tool('alerts');check((await read('[data-saved="0"]')).includes('Dual scorecard'),'named model alert');
  await click('[data-load-saved="0"]');await tool('heatmap');
  check((await read('#scan-research')).replaceAll(',','').includes((await count())+' current results'),'saved screen on map');
  await q('.map-tile').first().click();
  check((await read('[data-apply-model=agreement]')).includes('Matches')&&(await read('#scan-research')).includes('Dual '+g.market),'report shows saved match');
  await click('[data-apply-model=defensive]');await click('[data-clear-model]');check(await count()===g.rows.length,'clear model');
  await tool('regime');await click('[data-insight-view=sectors]');
  check(await pane.getAttribute('data-desk')==='sectors','rotation link');
  await tool('regime');await click('[data-insight-view=watchlist]');
  check(await pane.getAttribute('data-desk')==='watchlist'&&await q('tbody tr').count()===1,'watchlist link');
 }
 await tool('regime');await page.reload();await q('.regime-head').waitFor({timeout:90000});
 assert.match(await read('.regime-head'),/IDX Composite/);checks.push('IDX deep link');
 await tool('alerts');await click('[data-load-saved="0"]');
 assert.equal(await q('[data-model-screen=agreement]').getAttribute('aria-pressed'),'true');checks.push('model migration and reload');
 return {checks,errors};
}
