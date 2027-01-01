import assert from 'node:assert/strict';

export async function run(page,base){
 const checks=[],errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const check=(value,why)=>{assert.ok(value,why);checks.push(why);};
 await page.goto(base+'#quant/view/validation');
 const wave=page.locator('.local-wave');
 await wave.getByText('Market-wide forward test',{exact:true}).waitFor();
 const data=await page.evaluate(async()=>await (await fetch('./data/ensemble-review.json',{cache:'no-store'})).json());
 check(data.version===1&&data.groups.length===2,'Public forward review loaded');
 const sections=wave.locator('.wave-groups > section');
 check(await sections.count()===2,'Both markets visible');
 const us=data.groups[0];
 for(const w of us.windows)check(w.pending+w.scored+w.withheld===5798,'All US registrations accounted for at '+w.h);
 const text=await wave.innerText();
 check(text.includes('5,798 stocks')&&text.includes('Cloud review'),'Original cohort and dated cloud status');
 check(!JSON.stringify(data).includes('ticker')&&!JSON.stringify(data).includes('sourceHash'),'No identifiers or raw source evidence');
 for(const [i,g] of data.groups.entries()){
  const section=sections.nth(i);
  check((await section.innerText()).includes(g.market),g.market+' appears');
  check(await section.locator('progress').count()===g.windows.length,g.market+' progress per registered window');
  check(await section.locator('table').count()===g.windows.filter(w=>w.scored>0).length,g.market+' only completed results receive tables');
 }
 await wave.locator('summary').click();
 check((await wave.innerText()).includes('GitHub Actions'),'Describes automatic checks');
 for(const width of [1440,768,390,320]){
  await page.setViewportSize({width,height:940});
  check(await wave.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1),'Fits '+width);
 }
 // Exercise settled UI states only in an isolated local test page.
 if(new URL(base).hostname==='127.0.0.1'){
  const w=data.groups[0].windows[0];
  w.scored=5790;w.pending=6;w.withheld=2;
  w.scores=['Ensemble','Damped AR','Adaptive','Shrinkage'].map(name=>({name,rmse:.025,mae:.02,direction:.52}));
  data.groups[0].sessions=5;
  await page.route('**/data/ensemble-review.json',route=>route.fulfill({json:data}));
  await page.reload();
  await wave.locator('table').waitFor();
  check(await wave.locator('table tbody tr').count()===4,'All four models scored together');
  check((await wave.innerText()).includes('2 withheld'),'Revisions remain visible');
  check((await wave.innerText()).includes('52.000%'),'Direction rate formatting');
  check(await wave.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Settled table fits mobile');
 }
 assert.deepEqual(errors,[]);
 return {checks,errors};
}
