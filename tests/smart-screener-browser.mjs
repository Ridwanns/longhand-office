import assert from 'node:assert/strict';

// Use a fresh workspace so this test cannot change a real watchlist.
export async function run(page,base){
 const checks=[],errors=[],check=(ok,msg)=>{assert.ok(ok,msg);checks.push(msg);};
 page.on('pageerror',err=>errors.push(err.message));
 const url=new URL(base);
 url.searchParams.set('scan','screener');url.hash='quant/view/intelligence';
 const pane=page.locator('.market-scan'),q=s=>pane.locator(s);
 const click=s=>q(s).click(),rule=k=>q('[data-rule="'+k+'"]'),read=s=>q(s).innerText();
 const desk=k=>click('button[data-desk="'+k+'"]'),search=q('.scan-search input');
 const request=page.waitForResponse(r=>r.url().includes('/data/market-scan.json'),{timeout:90000});
 await page.goto(url.href);
 await q('.screen-feedback strong').waitFor({timeout:90000});
 const scan=await (await request).json(),count=n=>n.toLocaleString('en-US');
 for(const [j,c] of scan.groups.entries()){
  const {market,rows}=c;
  const assertCount=async(n,label)=>check(await read('.screen-feedback strong')===count(n)+' of '+count(rows.length)+' stocks',market+' '+label);
  const assertRows=async(list,key,label)=>{
   const expected=[...list].sort((a,b)=>(key(b)??-Infinity)-(key(a)??-Infinity)||a.ticker.localeCompare(b.ticker));
   await assertCount(expected.length,label+' count');
   assert.deepEqual(await q('tbody b').allTextContents(),expected.slice(0,15).map(r=>r.ticker),market+' '+label+' order');
   checks.push(market+' '+label+' order');
  };
  await click('[data-scan-market="'+j+'"]');
  await assertCount(rows.length,'full universe');
  check(await q('[data-screen-load]').count()===0,market+' separate saved screen');
  for(const [i,h] of [5,20,60].entries()){
   await click('[data-scan-window="'+i+'"]');
   await click('[data-preset=steady]');
   await assertRows(rows.filter(r=>r.windows[i]?.momentum>=70&&Number.isFinite(r.windows[i].risk)&&r.windows[i].risk<=40),
    r=>r.windows[i]?.expanded,'momentum and risk '+h);
   await click('[data-preset=breakout]');
   await assertCount(rows.filter(r=>r.windows[i]?.signal===1&&r.activity?.volume>=1000000).length,'breakouts '+h);
   await click('[data-preset=leaders]');
   const totals=new Map();
   for(const r of rows)if(r.sector&&r.returns[i])totals.set(r.sector,(totals.get(r.sector)||0)+r.returns[i][1]);
   await assertCount(rows.filter(r=>totals.get(r.sector)>0&&r.windows[i]?.momentum>=80).length,'sector leaders '+h);
   if(![...totals.values()].some(v=>v>0))check((await read('.screen-feedback')).includes('No sector beat'),market+' explains the empty result');
  }
  await click('[data-scan-window="1"]');
  await click('[data-screen-reset]');
  await click('[data-page="1"]');
  const second=q('tbody tr').first(),ticker=await second.locator('b').innerText();
  await second.locator('[data-quick-watch]').click();
  check(await second.locator('b').innerText()===ticker,market+' watch on page two');
  await second.locator('[data-quick-watch]').click();
  await second.locator('b').click();
  await click('[data-screen-open=changes]');await click('[data-screen-back]');
  check(await second.locator('b').innerText()===ticker&&await read('.scan-identity h3')===ticker,market+' restore page and stock');
  await click('[data-close-stock]');
  for(const [k,v] of Object.entries({yieldMin:'1',momentumMin:'40',profitRankMin:'40',volumeMin:'100000',riskMax:'75',expandedMin:'40'})){
   await rule(k).fill(v);
  }
  const quality=rows.filter(r=>r.windows[1]?.momentum>=40&&r.profitRank>=40&&r.activity?.volume>=100000&&
   Number.isFinite(r.windows[1].risk)&&r.windows[1].risk<=75&&r.windows[1].expanded>=40);
  const subset=quality.filter(r=>r.finance?.yield>=1);
  await assertRows(subset,r=>r.windows[1].expanded,'all six filters');
  await click('[data-sort=volume]');
  await assertRows(subset,r=>r.activity.volume,'volume');
  await click('[data-sort=yield]');
  await assertRows(subset,r=>r.finance.yield,'yield');
  await rule('riskMin').fill('80');
  check(await q('table').isHidden()&&await q('[data-screen-save]').isDisabled()&&(await read('.screen-feedback')).includes('minimum exceeds'),market+' invalid range');
  await rule('riskMin').fill('');
  await rule('valuation').selectOption('pe');
  await rule('peMax').fill('15');
  const cheap=quality.filter(r=>r.pe>0&&r.pe<=15);
  await assertCount(cheap.length,'trailing P/E replaces yield filter');
  await click('[data-screen-save]');
  await click('[data-screen-reset]');
  await click('[data-scan-window="2"]');
  await click('[data-screen-load]');
  await assertRows(cheap,r=>r.windows[1].expanded,'restore saved filters');
  check(await rule('peMax').inputValue()==='15'&&await q('[data-scan-window="1"]').getAttribute('aria-pressed')==='true',market+' restore window');
  await click('[data-screen-reset]');
  const pick=rows.find(r=>r.sector&&r.windows[1]?.signal===1&&r.windows[1].expanded!=null);
  check(!!pick,market+' has a classified new high');
  await desk('changes');
  await click('[data-view-filter=high]');await click('[data-to-screen]');
  check(await rule('daily').inputValue()==='high',market+' from Daily Changes');
  await assertCount(rows.filter(r=>r.windows[1]?.signal===1).length,'all new highs');
  await rule('sector').selectOption(pick.sector);
  await search.fill(pick.ticker);
  const watch='[data-quick-watch="'+pick.ticker+'"]';
  await click(watch);
  await rule('watch').selectOption('unread');
  await assertCount(1,'combined new high, sector, search and unread alert');
  check(await q(watch).getAttribute('aria-pressed')==='true'&&(await read('.screen-feedback')).includes('1 watched · 1 with alerts'),market+' quick watch');
  await click('button[data-screen-view=changes]');
  check((await read('tbody')).includes('New high'),market+' displays watchlist alert');
  for(const view of ['changes','sectors','watchlist']){
   await click('[data-screen-open="'+view+'"]');
   check(await pane.getAttribute('data-desk')===view,market+' open '+view);
   if(view==='changes')check(await search.inputValue()===pick.ticker,market+' daily ticker');
   if(view==='sectors')check(await q('[data-view-filter="'+pick.sector+'"]').getAttribute('aria-pressed')==='true',market+' matching sector');
   if(view==='watchlist')check(await read('tbody b')===pick.ticker,market+' watched ticker');
   await click('[data-screen-back]');
   check(await rule('daily').inputValue()==='high'&&await rule('sector').inputValue()===pick.sector&&
    await search.inputValue()===pick.ticker&&await pane.getAttribute('data-screen-view')==='changes',market+' return from '+view);
  }
  await click('[data-screen-open=sectors]');await click('[data-to-screen]');
  check(await rule('sector').inputValue()===pick.sector,market+' from Sector Rotation');
  await assertCount(rows.filter(r=>r.sector===pick.sector).length,'sector members');
  await desk('watchlist');await click('[data-view-filter=unread]');await click('[data-to-screen]');
  check(await rule('watch').inputValue()==='unread'&&await read('tbody b')===pick.ticker,market+' from Watchlist');
  await click('[data-preset=alerts]');
  await assertCount(1,'watchlist alerts preset');
  await click(watch);
  await assertCount(0,'unwatch removes alert');
  await click('[data-screen-reset]');
 }
 await page.reload();
 await q('[data-screen-load]').waitFor({timeout:90000});
 check(await q('[data-scan-market="1"]').getAttribute('aria-pressed')==='true','IDX deep link');
 for(const j of [1,0]){
  await click('[data-scan-market="'+j+'"]');
  await click('[data-screen-load]');
  check(await rule('peMax').inputValue()==='15','saved screen survives reload '+j);
  await click('[data-screen-forget]');
  check(await q('[data-screen-load]').count()===0,'forget saved screen '+j);
 }
 await click('[data-preset=value]');
 await click('button[data-screen-view=changes]');
 await click('[data-scan-market="1"]');
 check(await q('th[aria-sort=descending] [data-sort=day]').count()===1,'Switch exchange while sorting changes');
 await click('[data-scan-market="0"]');
 check(await rule('yieldMin').inputValue()==='5','US filters restored after switching exchange');
 for(const [width,theme] of [[1440,'light'],[1050,'dark'],[830,'light'],[625,'dark'],[390,'dark'],[320,'light']]){
  await page.setViewportSize({width,height:940});
  await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
  for(const view of ['factors','changes']){
   await click('button[data-screen-view="'+view+'"]');
   check(await pane.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1),view+' fits '+width);
   check(await pane.evaluate(el=>{
    const rect=s=>el.querySelector(s).getBoundingClientRect();
    return rect('[data-quick-watch]').right<=rect('.screen-stock b').left+1&&
     Math.abs(rect('[data-rule=yieldMin]').top-rect('[data-rule=momentumMin]').top)<=1;
   }),view+' bookmark and inputs aligned '+width);
  }
 }
 // A prior scorecard is unavailable on the first publication. Verify the
 // transition to a consecutive close without modifying the published files.
 await page.setViewportSize({width:1440,height:940});
 await click('[data-screen-reset]');
 const next=structuredClone(scan);
 next.at=new Date(Date.parse(scan.at)+1000).toISOString();
 for(const group of next.groups){
  const {market,index,currency}=group;
  const rows=group.rows.map(r=>[r.ticker,50,50,50]);
  group.previous={version:1,market,index,currency,date:group.breadth.reference,universe:rows.length,full:[rows.length,rows.length,rows.length],rows};
 }
 await page.route('**/data/market-scan.json',route=>route.fulfill({json:next}),{times:1});
 await click('[data-recheck]');
 await q('.watch-message').filter({hasText:'Scan updated'}).waitFor();
 for(const [j,g] of next.groups.entries()){
  await click('[data-scan-market="'+j+'"]');
  await click('[data-screen-reset]');
  await rule('daily').selectOption('better');
  const up=g.rows.filter(r=>r.windows[1]?.expanded>50);
  check((await read('.screen-feedback strong')).startsWith(count(up.length)+' of '),g.market+' consecutive score increases');
  await rule('daily').selectOption('entered');
  const leaders=await read('.screen-feedback strong');
  check(!leaders.startsWith('0 of '),g.market+' entries into top 10%');
  await rule('daily').selectOption('leaders');
  check(leaders===await read('.screen-feedback strong'),g.market+' entries agree with current leaders after tied prior scores');
  await rule('daily').selectOption('all');
  await rule('rotation').selectOption('rising');
  await click('[data-scan-window="2"]');
  if(await rule('rotation').locator('[value=rising]').isDisabled()){
   check((await read('.screen-feedback')).includes('matched windows'),g.market+' explains missing sector comparison');
  }
  await click('[data-scan-window="1"]');
 }
 assert.deepEqual(errors,[]);
 return {checks,errors};
}
