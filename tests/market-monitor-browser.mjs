import assert from 'node:assert/strict';

// Run only in a fresh browser context. Test data never leaves the browser.
export async function run(page,base){
 const checks=[],errors=[],check=(ok,msg)=>{assert.ok(ok,msg);checks.push(msg);};
 page.on('pageerror',error=>errors.push(error.message));
 const url=new URL(base);
 url.searchParams.set('scan','changes');
 url.hash='quant/view/intelligence';
 const pane=page.locator('.market-scan'),q=s=>pane.locator(s);
 const desk=k=>q('button[data-desk="'+k+'"]').click();
 const input=q('.scan-search input');
 const filter=k=>q('[data-view-filter="'+k+'"]');
 const read=async s=>(await q(s).innerText()).trim();
 const number=x=>x.toLocaleString('en-US');
 const request=page.waitForResponse(r=>r.url().includes('/data/market-scan.json'),{timeout:90000});
 await page.goto(url.href);
 await q('.balance').waitFor({timeout:90000});
 const scan=await (await request).json();
 const picks=[];
 for(const [j,c] of scan.groups.entries()){
  const {market}=c;
  await desk('changes');
  await q('[data-scan-market="'+j+'"]').click();
  const context=await read('.monitor-title');
  check(context.includes('Daily market changes')&&new Date(c.breadth.date).getUTCDate()>0,market+' summary');
  for(const [i,h] of [5,20,60].entries()){
   await q('[data-scan-window="'+i+'"]').click();
   const matches=c.rows.filter(r=>r.windows[i]?.signal===1);
   check((await filter('high').innerText()).includes(number(matches.length)),market+' high count '+h);
   await filter('high').click();
   const rows=await q('tbody b').allTextContents();
   check(rows.length===Math.min(matches.length,15)&&rows.every(t=>matches.some(r=>r.ticker===t)),market+' filtered highs '+h);
   await filter('all').click();
   await filter('leaders').click();
   const values=c.rows.map(r=>r.windows[i]?.expanded).filter(Number.isFinite);
   const top=new Set(c.rows.filter(r=>{
    const v=r.windows[i]?.expanded;
    if(!Number.isFinite(v))return false;
    const rank=50*(values.filter(x=>x<v).length+values.filter(x=>x<=v).length-1)/(values.length-1);
    return +rank.toFixed(2)>=90;
   }).map(r=>r.ticker));
   const leaders=await q('tbody b').allTextContents();
   check(leaders.length===Math.min(15,top.size)&&leaders.every(t=>top.has(t)),market+' full-universe percentiles '+h);
   await filter('all').click();
  }
  await q('[data-scan-window="1"]').click();
  await desk('sectors');
  const sectors=[...new Set(c.rows.map(r=>r.sector).filter(Boolean))];
  check(sectors.length>0&&await q('button.sector-row').count()===sectors.length,market+' sector coverage');
  for(const name of sectors){
   const values=c.rows.filter(r=>r.sector===name&&r.returns[1]).map(r=>r.returns[1][1]);
   if(!values.length)continue;
   const mean=values.reduce((a,b)=>a+b,0)/values.length;
   check(Math.abs(Number(await filter(name).locator('b').innerText())-mean)<.00501,market+' mean spread '+name);
  }
  await q('[data-sector-order=delta]').click();
  const moves=(await q('button.sector-row span:last-child').allTextContents()).map(Number).filter(Number.isFinite);
  check(moves.length>0&&moves.every((x,k)=>!k||moves[k-1]>=x),market+' order by strength change');
  const pick=c.rows.find(r=>r.sector&&r.windows[1]?.signal===1&&Number.isFinite(r.windows[1].expanded));
  picks.push(pick.ticker);
  await filter(pick.sector).click();
  const shown=await q('tbody b').allTextContents();
  check(shown.length>0&&shown.every(t=>c.rows.some(r=>r.ticker===t&&r.sector===pick.sector)),market+' sector constituents');
  await input.fill(market+':'+pick.ticker);
  check((await read('.monitor-readings')).includes(pick.sector),market+' selection and sector comparison');
  await q('.scan-detail [data-scan-watch]').click();
  check(await q('.scan-detail [data-scan-watch]').getAttribute('aria-pressed')==='true',market+' added');
  await desk('watchlist');
  check(await read('tbody b')===pick.ticker&&await q('[data-watch-open]').count()===1,market+' alert on inclusion');
  await q('[data-watch-open]').first().click();
  check((await read('.watch-status')).includes('New high'),market+' open alert');
  await q('[data-mark=one]').click();
  check(await q('[data-mark]').count()===0,market+' acknowledge');
  await filter('all').click();
  await q('[data-scan-window="0"]').click();
  await q('[data-scan-window="1"]').click();
  check(await q('[data-mark]').count()===0,market+' acknowledged after window switch');
  await page.reload();await q('.watch-settings').waitFor({timeout:90000});
  check(await read('tbody b')===pick.ticker&&await q('[data-mark]').count()===0,market+' acknowledgement and selection survive reload');
 }
 await q('.watch-settings summary').click();
 await q('[name=move]').fill('0.1');await q('[name=score]').fill('1.2');
 await q('[data-watch-settings] button').click();
 check((await read('.watch-settings summary')).includes('±0.1%')&&(await read('.watch-settings summary')).includes('±1.2'), 'Adjust both thresholds');
 await q('[data-scan-market="0"]').click();
 check(await read('tbody b')===picks[0],'Switching markets isolates list');
 for(const view of ['watchlist','changes','sectors']){
  await desk(view);
  for(const [width,theme] of [[1440,'light'],[830,'dark'],[640,'light'],[390,'dark'],[320,'light']]){
   await page.setViewportSize({width,height:980});
   await page.evaluate(value=>document.documentElement.dataset.theme=value,theme);
   check(await pane.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1),view+' fits '+width);
  }
 }
 await page.setViewportSize({width:1440,height:940});
 await desk('watchlist');
 const path='**/data/market-scan.json';
 await page.route(path,route=>route.fulfill({status:503,body:'Unavailable'}),{times:1});
 await q('[data-recheck]').click();
 await q('.watch-message').filter({hasText:'previous scan'}).waitFor();
 check(await read('tbody b')===picks[0],'Failed refresh preserves the list');
 // Deliver a new publication at the same close with a deterministic
 // previous session. The original published rows and score inputs stay intact.
 const next=structuredClone(scan);
 next.at=new Date(Date.parse(scan.at)+1000).toISOString();
 for(const [j,g] of next.groups.entries()){
  const {market,index,currency}=g;
  const rows=g.rows.map(r=>[r.ticker,...[0,1,2].map(()=>r.ticker===picks[j]?0:50)]);
  g.previous={version:1,market,index,currency,date:g.breadth.reference,universe:rows.length,full:[rows.length,rows.length,rows.length],rows};
 }
 await page.route(path,route=>route.fulfill({json:next}),{times:1});
 await q('[data-recheck]').click();
 await q('.watch-message').filter({hasText:'Scan updated'}).waitFor();
 for(const [j,g] of next.groups.entries()){
  await q('[data-scan-market="'+j+'"]').click();
  check((await read('tbody')).includes('Score +'),g.market+' updated alert from prior score');
  await q('[data-mark=all]').click();
  await desk('changes');
  await filter('better').click();
  check(await q('tbody tr').count()>0&&await q('.balance-row').count()===4,g.market+' consecutive score comparison');
  await input.fill(picks[j]);
  const score=g.rows.find(r=>r.ticker===picks[j]).windows[1].expanded;
  check((await read('.monitor-readings')).includes('+'+score.toFixed(2)+' pts'),g.market+' correct delta from zero');
  await desk('watchlist');
  await q('tbody button').click();
  await q('.scan-detail [data-scan-watch]').click();
  check(await q('tbody tr').count()===0&&await q('.scan-detail').isHidden(),g.market+' remove without stale selection');
 }
 assert.deepEqual(errors,[]);
 return {checks,errors};
}
