import assert from 'node:assert/strict';
export async function run(page,base){
 const checks=[],errors=[],check=(ok,msg)=>{assert.ok(ok,msg);checks.push(msg);};
 page.on('pageerror',e=>errors.push(e.message));
 const q=s=>page.locator('.stock-signals '+s),click=s=>q(s).click();
 const m=s=>page.locator('.market-scan '+s),go=s=>m(s).click();
 const load=page.waitForResponse(r=>r.url().includes('/data/market-scan.json'),{timeout:90000});
 await page.goto(base+'#quant/view/signals');
 await q('[data-ticker]').first().waitFor({timeout:90000});
 const {groups}=await (await load).json();
 const back=async()=>{await page.goBack();await q('[data-mode=consensus]').waitFor();};
 for(const [j,g] of groups.entries()){
  const t=j?'BBCA':'AAPL',r=g.rows.find(a=>a.ticker===t);
  const test=(ok,label)=>check(ok,g.market+' '+label);
  await click('[data-market='+g.market+']');
  test(await page.locator('[data-lab-pane]:visible').count()===1&&await page.locator('#lab-intelligence').isHidden(),'dedicated pane');
  await click('[data-scope=all]');await click('[data-mode=consensus]');
  const leader=await q('[data-ticker]').first().getAttribute('data-ticker');
  await click('[data-page="1"]');test(await q('[data-ticker]').first().getAttribute('data-ticker')!==leader,'pagination');
  await click('[data-high]');test(await q('[data-high]').getAttribute('aria-pressed')==='true','threshold');
  await click('[data-high]');
  await q('input').fill(t);
  for(const i of [0,2,1]){
   await click('[data-window="'+i+'"]');
   const w=r.windows[i],f=[r.yieldRank,r.profitRank,w.momentum,w.stability,r.activity.points];
   const score=(f.reduce((a,b)=>a+b,0)/5).toFixed(2);
   test((await q('aside .ss-line strong').last().innerText())===score,'five factors '+i);
   await click('[data-mode=strength]');
   const v=r.returns[i][0],peers=g.rows.filter(a=>a!==r&&a.sector===r.sector&&a.returns[i]).map(a=>a.returns[i][0]);
   const rank=100*(peers.filter(x=>x<v).length+peers.filter(x=>x===v).length/2)/peers.length;
   test(await q('aside dd').last().innerText()===rank.toFixed(2),'undistorted sector rank '+i);
   test((await q('aside dd').nth(4).innerText()).includes((v-peers.reduce((a,b)=>a+b,0)/peers.length).toFixed(2)),'peer gap '+i);
   await click('[data-mode=radar]');
   const a=100*(r.path.at(-4)/r.path.at(-7)-1),b=100*(r.path.at(-1)/r.path.at(-4)-1);
   const c=a-100*(g.history.at(-4).close/g.history.at(-7).close-1),d=b-100*(g.history.at(-1).close/g.history.at(-4).close-1);
   const hits=[b>0&&b>a,d>0&&d>c,w.signal===1,r.rvol>=1.5].filter(Boolean).length;
   test((await q('aside .ss-line strong').last().innerText())===(Number.isFinite(r.rvol)?hits+' / 4':'—'),'radar count '+i);
   await click('[data-mode=consensus]');
  }
  for(const width of [320,390,820,1440]){
   await page.setViewportSize({width,height:960});
   test(await page.locator('.stock-signals').evaluate(el=>el.scrollWidth<=el.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1),'width '+width);
  }
  await click('[data-action=watch]');await click('[data-scope=watch]');
  test(await q('[data-ticker]').count()===1,'watchlist');
  await click('[data-scope=all]');
  for(const [action,selector] of [['daily','[data-view-filter=high]'],['sector','[data-view-filter="'+r.sector+'"]'],['regime','.regime-head'],['report','.model-checks'],['add','.compare-matrix']]){
   await click('[data-action='+action+']');
   test(await m(selector).first().isVisible(),action);
   if(action==='add')test((await m('.compare-matrix').innerText()).includes('Consensus'),'comparison factors');
   await back();
  }
  await q('input').fill('');await click('[data-mode=strength]');await click('[data-high]');
  const n=(await q('[role=status]').innerText()).split(' ')[0];
  await click('[data-action=screen]');test((await m('.screen-feedback strong').innerText()).startsWith(n+' '),'transfer list');
  await go('[data-signals]');test((await q('[role=status]').innerText()).startsWith(n+' '),'return to signals');
  await click('[data-action=heatmap]');test(await m('[data-map-key=peer]').getAttribute('aria-pressed')==='true','sector heatmap');
  await back();await click('[data-action=compare]');test(await m('[data-inspect]').count()===5,'compare five');
  await back();await click('[data-action=track]');await go('[data-start-run]');
  test((await m('[data-run="0"]').innerText()).includes(n+' stocks'),'track group');
  await back();await click('[data-action=presets]');
  for(const k of ['allround','early','qualitybreak','recovery','outperform','resilient']){
   const button='[data-model-screen='+k+']';
   await go(button);
   const expected=await m(button+' span').innerText();
   test((await m('.screen-feedback strong').innerText()).startsWith(expected+' '),k+' matches');
   await m('[data-screen-name]').fill(k);await go('[data-screen-save]');
  }
  await go('[data-manage-screens]');test(await m('[data-saved]').count()===6,'saved alert rules');
  await go('[data-load-saved="0"]');await go('[data-signals]');
  test(await q('[data-scope=scan]').getAttribute('aria-pressed')==='true','saved screen source');
 }
 await page.reload();await q('[data-mode=strength]').waitFor({timeout:90000});
 check(await q('[data-market=IDX]').getAttribute('aria-pressed')==='true','exchange after reload');
 check(await q('[data-mode=strength]').getAttribute('aria-pressed')==='true','signal tab after reload');
 await click('[data-action=home]');await go('[data-manage-screens]');
 check(await m('[data-saved]').count()===6,'saved rules after reload');
 return {checks,errors};
}
