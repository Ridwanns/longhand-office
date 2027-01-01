import assert from 'node:assert/strict';

export async function run(page,base){
 const checks=[],errors=[];
 const check=(ok,label)=>{assert.ok(ok,label);checks.push(label);};
 const point=v=>Number.isFinite(v)?v.toFixed(1):'—';
 const number=n=>n.toLocaleString('en-US');
 const pane=page.locator('.market-scan'),detail=pane.locator('.scan-detail'),input=pane.getByRole('searchbox');
 const switchTo=key=>pane.locator('button[data-desk="'+key+'"]').click();
 const focus=key=>pane.locator('button[data-focus="'+key+'"]');
 const lookback=i=>pane.locator('[data-scan-window="'+i+'"]').click();
 const url=new URL(base);
 url.searchParams.set('scan','scorecard');
 url.hash='quant/view/intelligence';
 page.on('pageerror',e=>errors.push(e.message));
 const request=page.waitForResponse(r=>new URL(r.url()).pathname.endsWith('/data/market-scan.json'),{timeout:90000});
 await page.goto(url.href);
 await pane.locator('.stock-desks').waitFor({timeout:90000});
 const {groups}=await (await request).json();
 const basis=key=>pane.locator('.score-options [data-basis="'+key+'"]');
 check(await basis('yield').getAttribute('aria-pressed')==='true','Earnings yield is the default model');
 for(const c of groups){
  const r=c.rows.find(x=>x.finance.yield<0&&x.windows[1]?.expanded!=null&&x.windows[1].score==null);
  await input.fill(c.market+':'+r.ticker);
  check((await detail.locator('.rating strong').allTextContents())[0]===point(r.windows[1].expanded),c.market+' signed earnings with a valid score');
  check((await detail.locator('.factor small').allTextContents()).join('/')===[r.windows[1].momentum,r.windows[1].stability,r.yieldRank,r.profitRank].map(v=>'Peer rank '+point(v)+' / 100').join('/'),c.market+' expanded ranks');
  const cover=pane.locator('.financial-coverage');
  if(!await cover.evaluate(el=>el.open))await cover.locator('summary').click();
  check((await cover.innerText()).includes(number(c.financials.full[1])+' of '+number(c.rows.length)),c.market+' market coverage and reasons');
  const added=c.rows.filter(x=>x.windows[1]?.expanded!=null&&x.windows[1].score==null);
  await focus('added').click();
  check((await pane.locator('[data-matches]').innerText()).endsWith(number(added.length)+' stocks'),c.market+' additional full scores');
  await focus('statements').click();
  check((await pane.locator('[data-matches]').innerText()).endsWith(number(c.financials.statements)+' stocks'),c.market+' matched statements');
  const foreign=c.rows.find(x=>x.finance.fx&&!x.finance.fx.source&&x.windows[1]?.expanded!=null);
  if(foreign){
   await input.fill(c.market+':'+foreign.ticker);
   await detail.locator('.tool-method summary').click();
   const text=await detail.locator('.tool-method').innerText();
   check(text.includes('ECB reference rates')&&text.includes(foreign.finance.statement.end),c.market+' statement and currency provenance');
  }
  const sources=c.rows.filter(x=>x.finance.statement?.origin||x.finance.fx?.source);
  await focus('secondary').click();
  check((await pane.locator('[data-matches]').innerText()).endsWith(number(sources.length)+' stocks'),c.market+' additional data filter');
  for(const [key,label] of [['idx','Seoultra'],['sec','SEC EDGAR'],['annual','Yahoo fiscal year'],['frankfurter','Frankfurter']]){
   const stock=sources.find(x=>x.finance.statement?.origin===key||x.finance.fx?.source===key);
   if(!stock)continue;
   await input.fill(c.market+':'+stock.ticker);
   await detail.locator('.tool-method summary').click();
   check((await detail.locator('.tool-method').innerText()).includes(label),c.market+' evidence '+key);
  }
  const missing=c.rows.find(x=>x.windows[1]?.expanded==null&&x.activity?.points!=null);
  if(missing){
   await input.fill(c.market+':'+missing.ticker);
   await detail.locator('.activity-link').click();
   check(await detail.locator('h3').innerText()===missing.ticker,c.market+' activity link keeps listing');
   check(await detail.locator('.rating strong').innerText()===point(missing.activity.points),c.market+' independent market reading');
   check((await detail.locator('.factor small').allTextContents()).join('/')===missing.activity.ranks.map(v=>'Peer rank '+point(v)+' / 100').join('/'),c.market+' activity components');
   check(await detail.getByRole('slider').getAttribute('aria-valuemax')==='3',c.market+' four closing prices');
   check(!await pane.locator('[data-scan-window="1"]').isVisible(),c.market+' fixed market activity horizon');
   check((await pane.locator('[data-coverage]').innerText()).includes(number(c.activity.complete)+' of '+number(c.rows.length)),c.market+' activity coverage');
   await focus('active').click();
   check((await pane.locator('[data-matches]').innerText()).endsWith(number(c.rows.filter(x=>x.activity?.points>=75).length)+' stocks'),c.market+' activity selection');
   for(const width of [320,390,800,1440]){
    await page.setViewportSize({width,height:940});
    check(await pane.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1),c.market+' activity fits '+width);
   }
   await basis('yield').click();
  }
  const flagged=c.rows.find(x=>x.finance.review&&!x.finance.statement);
  if(flagged){
   await input.fill(c.market+':'+flagged.ticker);
   check((await detail.innerText()).includes('10 times')&&(await detail.locator('.rating strong').allTextContents())[0]==='—',c.market+' unresolved extreme EPS withheld');
  }
  const conflict=c.rows.find(x=>x.finance.signConflict);
  if(conflict){
   await input.fill(c.market+':'+conflict.ticker);
   check((await detail.innerText()).includes('different signs'),c.market+' conflicting signs disclosed');
  }
  const absent=c.rows.find(x=>x.finance.status==='empty'&&x.windows[1]?.price!=null);
  if(absent){
   await input.fill(c.market+':'+absent.ticker);
   check((await detail.locator('.financial-note').innerText()).includes('No matching income'),c.market+' missing statement reason');
  }
  await input.fill(c.market+':'+r.ticker);
  await basis('pe').click();
  check((await detail.locator('.rating strong').allTextContents())[0]==='—'&&new URL(page.url()).searchParams.get('basis')==='pe',c.market+' original model still withholds a loss');
  await basis('yield').click();
  check(await detail.locator('h3').innerText()===r.ticker,c.market+' formula preserves selection');
  if(await cover.evaluate(el=>el.open))await cover.locator('summary').click();
 }
 await input.fill('US:AAPL');
 for(const width of [320,390,800,1440]){
  await page.setViewportSize({width,height:940});
  check(await pane.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1),'Expanded card fits '+width);
 }
 await basis('pe').click();
 check(await pane.getAttribute('data-desk')==='scorecard','Direct scorecard URL');
 for(const theme of ['light','dark']){
  await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);
  check(await detail.evaluate(el=>[el,el.querySelector('.score-grid')].every(node=>{
   const s=getComputedStyle(node);
   return s.backgroundColor==='rgba(0, 0, 0, 0)'&&s.backgroundImage==='none'&&s.opacity==='1';
  })),'Transparent scorecard in '+theme);
 }
 for(const [g,ticker] of [[0,'AAPL'],[1,'BBCA']]){
  const c=groups[g],r=c.rows.find(row=>row.ticker===ticker);
  await input.fill(g?'BBCA.JK':'US:AAPL');
  for(const i of [0,2,1]){
   const w=r.windows[i],label=ticker+' '+[5,20,60][i]+' sessions';
   await lookback(i);
   await switchTo('scorecard');
   check(await detail.locator('h3').innerText()===ticker,label+' chosen stock');
   check((await detail.locator('.rating strong').innerText())===point(w.score),label+' average peer rank');
   check((await detail.locator('.factor small').allTextContents()).join('/')===[w.momentum,w.stability,r.value,r.quality].map(v=>'Peer rank '+point(v)+' / 100').join('/'),label+' four inputs');
   await detail.locator('.tool-method summary').click();
   check((await detail.locator('.tool-method').innerText()).includes('25%'),label+' score weights');
   await switchTo('breakouts');
   check((await detail.locator('.range-panel strong').innerText())===['New low','In range','New high'][w.signal+1],label+' breakout');
   check((await detail.locator('.range-panel').innerText()).includes(['Turned down','No turn','Turned up'][w.turn+1]),label+' turn');
   await switchTo('risk');
   check(await detail.locator('.rating strong').innerText()===point(w.risk),label+' risk score');
   check((await detail.locator('.risk-bars strong').allTextContents()).join('/')===[w.vol,w.downside,w.maxDD].map(x=>x.toFixed(2)+'%').join('/'),label+' observed risk');
  }
  for(const [desk,filters] of Object.entries({
   scorecard:{full:w=>w?.score!=null,partial:w=>w?.score==null},
   breakouts:{high:w=>w?.signal===1,low:w=>w?.signal===-1,up:w=>w?.turn===1,down:w=>w?.turn===-1},
   risk:{elevated:w=>w?.risk>=75,drawdown:w=>w?.dd>=10,quiet:w=>w?.risk!=null&&w.risk<=25,missing:w=>w?.risk==null}
  })){
   await switchTo(desk);
   check(new URL(page.url()).searchParams.get('scan')===desk,desk+' share link');
   for(const [filter,accept] of Object.entries(filters)){
    const expected=new Set(c.rows.filter(row=>accept(row.windows[1])).map(x=>x.ticker));
    await focus(filter).click();
    const matches=await pane.locator('[data-matches]').innerText(),visible=await pane.locator('tbody b').allTextContents();
    check(matches.endsWith(number(expected.size)+' stocks')&&visible.length===Math.min(15,expected.size)&&visible.every(t=>expected.has(t)),c.market+' '+filter+' results');
    check(expected.size?await detail.locator('h3').innerText()===visible[0]:await detail.locator('h3').count()===0,c.market+' '+filter+' selection');
   }
   await focus('all').click();
  }
 }
 const short=groups[1].rows.find(r=>!r.windows[1]);
 if(short){
  await input.fill(short.ticker+'.JK');
  check((await detail.locator('.tool-warning').innerText()).includes('of 21 matched')&&!await detail.locator('.risk-bars').count(),'Short history has no risk rating');
  await switchTo('scorecard');
  check((await detail.locator('.rating strong').allTextContents()).every(x=>x==='—'),'Short history is never scored as zero');
 }
 await input.fill('US:AAPL');
 await input.fill('');
 await switchTo('scorecard');
 await basis('pe').click();
 const ranked=groups[0].rows.filter(r=>Number.isFinite(r.windows[1]?.score));
 for(const [step,direction] of ['descending','ascending','descending'].entries()){
  if(step)await pane.locator('[data-sort=score]').click();
  const sign=direction==='ascending'?1:-1;
  const expected=ranked.sort((a,b)=>sign*(a.windows[1].score-b.windows[1].score)||a.ticker.localeCompare(b.ticker)).slice(0,15).map(r=>r.ticker);
  check(await pane.locator('[aria-sort='+direction+'] [data-sort=score]').count()===1&&
   (await pane.locator('tbody b').allTextContents()).join()===expected.join(),'Average rank order '+direction+' at step '+step);
 }
 const second=pane.locator('tbody tr').nth(1);
 await second.locator('button').click();
 check(await detail.locator('h3').innerText()===await second.locator('b').innerText(),'Select another ranked stock');
 for(const desk of ['scorecard','breakouts','risk']){
  await switchTo(desk);
  for(const width of [1440,800,390,320]){
   await page.setViewportSize({width,height:940});
   check(await pane.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1),desk+' fits '+width);
  }
 }
 await page.reload();
 await pane.locator('.risk-grid').waitFor({timeout:90000});
 check(await pane.getAttribute('data-desk')==='risk','Reload keeps selected tool');
 await switchTo('overview');
 check(!new URL(page.url()).searchParams.has('scan')&&await pane.locator('.scan-spark').count()>0,'Return to overview');
 assert.deepEqual(errors,[]);
 return {checks,errors};
}
