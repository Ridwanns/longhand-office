import {projectFlowless} from '../scripts/flowless-adapter.mjs';
export async function run(original){
 await original.goto('http://127.0.0.1:4173/');const before=await original.evaluate(()=>localStorage.getItem('longhand-office.v1'));
 const context=await original.context().browser().newContext({viewport:{width:1440,height:1000},reducedMotion:'reduce',hasTouch:true}),page=await context.newPage(),checks=[],observations=[],errors=[];
 const root='http://127.0.0.1:4174/?preview=flowless',out='C:/Users/user/OneDrive/Documents/Longhand Office/validation';
 const check=(name,ok)=>{if(!ok)throw Error('Assertion: '+name);checks.push(name);};page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.goto(root+'#portfolio/flowless-demo-portfolio');
  await page.locator('#mtabs [data-view=journal]').waitFor();
  const publication=await page.evaluate(async()=>await (await fetch('./data/market.json')).json());
  await page.route('**/api/market/flowless/price?**',r=>{
   const params=new URL(r.request().url()).searchParams,ticker=params.get('symbol');
   const series=[{trade_date:'2026-10-09',close:6050},{trade_date:'2026-10-12',close:5950}];
   return r.fulfill({json:projectFlowless({ticker,name:'TEST ONLY '+ticker,series},ticker,params.get('asOf'),'2026-10-12T16:00:00Z')});
  });
  await page.route(/\/api\/market\/(us|idx|category)\/price\?/,r=>{
   const url=new URL(r.request().url()),category=url.searchParams.get('category')||url.pathname.split('/')[3],symbol=url.searchParams.get('symbol'),q=publication.quotes[category+':'+symbol]?.quote;
   return r.fulfill({status:q?200:503,json:q||{error:'TEST ONLY source unavailable'}});
  });
  await page.goto(root+'#market/us');await page.locator('#market-board').waitFor();
  const fixtureBefore=await page.evaluate(()=>localStorage.getItem('longhand-office.v1.flowless-preview'));
  check('Five category tabs',await page.locator('.market-tabs a').count()===5);
  for(const [category,symbol,unit] of [['us','AAPL','USD per share'],['idx','BBRI','IDR per share'],['bonds','TLT','USD / ETF share'],['commodities','GC=F','USD / troy ounce'],['macro','^JKSE','index points']]){
   await page.goto(root+'#market/'+(category==='macro'?'macro/id/markets':category));await page.locator('#market-board').waitFor();await page.waitForFunction(()=>!document.querySelector('#refresh-market').disabled);
   await page.locator('[data-inspect="'+symbol+'"]').click();const text=await page.locator('#market-detail').textContent();
   check(category+' source adapter with correct units',text.includes(symbol)&&text.includes(unit));check(category+' source time visible',await page.locator('.market-quote-details .market-provenance').textContent().then(t=>t.includes(category==='idx'?'Source session':'Source time')));observations.push({category,text});
   for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:900});check(category+' fits '+width,await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
   if(category==='commodities')await page.screenshot({path:out+'/market-commodities-desktop.png',fullPage:true});
   if(category==='macro'){await page.locator('#macro-context[data-ready=true]').waitFor({state:'attached'});check('Cross-market observations load in the selected country context',await page.locator('#macro-country').inputValue()==='IDN'&&await page.locator('[data-macro-instruments]').isVisible());await page.setViewportSize({width:390,height:844});await page.screenshot({path:out+'/market-mobile.png',fullPage:true});}
  }
  check('Browsing markets preserves records',fixtureBefore===await page.evaluate(()=>localStorage.getItem('longhand-office.v1.flowless-preview')));
  await page.goto(root+'#portfolios');await page.locator('a[href=\"#portfolio/flowless-demo-portfolio\"]').first().waitFor();check('Paper portfolio is separate from market search',await page.locator('a[href=\"#portfolio/flowless-demo-portfolio\"]').first().isVisible()&&await page.locator('#market-board').count()===0);await page.screenshot({path:out+'/paper-simple-list.png',fullPage:true});
  await page.goto(root+'#portfolio/flowless-demo-portfolio');await page.locator('#mtabs [data-view=journal]').click();await page.locator('#ledger-details').waitFor();await page.locator('#ledger-details summary').click();check('Detailed ledger collapses on request',await page.locator('#ledger-details').evaluate(e=>!e.open));
  await page.locator('#ledger-details summary').focus();await page.keyboard.press('Enter');check('Ledger detail keyboard accessible',await page.locator('#ledger-details').evaluate(e=>e.open));
  await page.locator('#ledger-details [data-value=fees]').waitFor();check('Cash and fees retained',(await page.locator('[data-value=cash]').textContent()).trim()==='444,500'&&(await page.locator('#ledger-details [data-value=fees]').textContent()).trim()==='5,500');
  await page.locator('#ledger-details summary').click();await page.screenshot({path:out+'/paper-simple-detail.png',fullPage:true});await page.reload();await page.locator('#mtabs [data-view=journal]').click();await page.locator('#ledger-details').waitFor();check('Paper records persist unchanged',fixtureBefore===await page.evaluate(()=>localStorage.getItem('longhand-office.v1.flowless-preview')));
  check('Original records unchanged',before===await original.evaluate(()=>localStorage.getItem('longhand-office.v1')));check('No uncaught errors',errors.length===0);
  return {publishedAt:publication.publishedAt,idx:'TEST ONLY Flowless fixture',checks,observations,errors,originalRecordsUnchanged:true};
 }finally{await context.close();}
}
