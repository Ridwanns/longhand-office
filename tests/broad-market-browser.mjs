import {reloadAndReopen} from './room-navigation.mjs';
// Fresh contexts only: never reads or replaces the owner's workspace.
export async function run(original){
 const root='http://127.0.0.1:4175/office/',c=await original.context().browser().newContext({viewport:{width:1440,height:1000},reducedMotion:'reduce'}),p=await c.newPage(),checks=[],errors=[],requests=[];
 const check=(name,ok)=>{if(!ok)throw Error(name);checks.push({name,passed:true});};p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(r.url().includes('/data/market.json'))requests.push(r.url());});
 const settled=()=>p.waitForFunction(()=>document.querySelector('#refresh-market')&&!document.querySelector('#refresh-market').disabled);
 async function add(ticker){await p.locator('#watchlist-symbol').fill(ticker);await p.locator('#watchlist-form [type=submit]').click();await settled();await p.locator('[data-inspect="'+ticker+'"]').click();}
 try{
  await p.goto(root+'#market/us');await p.locator('#market-coverage-status').filter({hasText:/[0-9]+ stocks & ETFs available/}).waitFor();await settled();
  const data=await p.evaluate(async()=>({manifest:await fetch('./data/manifest.json').then(r=>r.json()),market:await fetch('./data/market.json').then(r=>r.json())}));
  const {manifest,market}=data;check('All paginated source records remain searchable',manifest.coverage.US.retrievedUnique>7000&&manifest.coverage.IDX.retrievedUnique>800&&manifest.instruments.length===manifest.coverage.US.published+manifest.coverage.IDX.published);
  await p.locator('#market-coverage summary').focus();await p.keyboard.press('Enter');check('Large directory renders at most sixty buttons',await p.locator('[data-market-ticker]').count()===60);
  const before=requests.length,manifestRequests=[];p.on('request',r=>{if(new URL(r.url()).pathname.endsWith('/data/manifest.json'))manifestRequests.push(r.url())});
  for(const ticker of ['PLTR','COIN','UBER','ABNB','CBOE']){await p.locator('#market-stock-search').fill(ticker);check(ticker+' is searchable beyond the original watchlist',await p.locator('[data-market-ticker="'+ticker+'"]').isVisible());await add(ticker);const shown=await p.locator('tr[data-symbol="'+ticker+'"] .watch-price').evaluate(e=>e.firstChild.textContent);check(ticker+' displays its genuine published observation',shown===await p.evaluate(q=>new Intl.NumberFormat('en-GB',{maximumFractionDigits:4}).format(q.price),market.quotes['us:'+ticker].quote));}
  check('Ticker changes share one bounded market snapshot fetch',requests.length===before);
  check('Switching five stocks requires at most one additional history directory',manifestRequests.length<=1);
  const preferred=manifest.histories.find(h=>h.market==='US'&&/-P[A-Z]$/.test(h.ticker)&&market.quotes['us:'+h.ticker]?.quote);
  if(!preferred)throw Error('Missing preferred stock for chart coverage');
  await add(preferred.ticker);
  await p.waitForFunction(t=>document.querySelector('.market-chart-desk')?._nativeHistory?.quote.symbol===t,preferred.ticker);
  check('Preferred issue uses its own selected native series without guessing a third-party symbol',await p.locator('[data-chart-instrument]').inputValue()==='OFFICE:'+preferred.ticker&&await p.locator('.market-chart-desk iframe').count()===0);
  const outageBefore=requests.length;await p.locator('#refresh-market').click();await settled();
  check('Refreshing before an outage requests a single new market snapshot',requests.length===outageBefore+1);
  await p.route('**/data/manifest.json',r=>r.fulfill({status:503,body:'TEST ONLY history directory outage'}),{times:1});
  await p.locator('[data-inspect=PLTR]').click();
  await p.locator('[data-chart-retry]').waitFor();
  check('A forced refresh drops cached histories on a directory outage',await p.locator('.native-chart-empty').innerText().then(t=>t.includes('503'))&&!await p.locator('.market-chart-desk').evaluate(e=>!!e._nativeHistory));
  await p.locator('[data-inspect=COIN]').click();
  await p.waitForFunction(()=>document.querySelector('.market-chart-desk')?._nativeHistory?.quote.symbol==='COIN');
  check('A rejected directory does not block the next selection',await p.locator('.native-chart-empty').count()===0);
  const priceOnly=manifest.instruments.find(i=>i.market==='US'&&i.priceAvailable&&!i.historyPublished&&i.ticker.length<=6);await add(priceOnly.ticker);check('Price-only stock has an honest disabled model action',await p.locator('[data-market-models]').isDisabled()&&(await p.locator('#market-detail').textContent()).includes('No published eligible model history'));
  const q=market.quotes['us:'+priceOnly.ticker].quote;check('Undated source previous close is explicitly distinguished',!q.change||(await p.locator('#market-detail').textContent()).includes('no supplied date'));
  const missing=manifest.instruments.find(i=>i.market==='US'&&!i.priceAvailable);await add(missing.ticker);await p.locator('#market-detail .form-error').waitFor({state:'attached'});check('Missing source currency/price never becomes zero USD',await p.locator('tr[data-symbol="'+missing.ticker+'"] .watch-price').count()===0&&await p.locator('#market-detail [data-market-valuation]').count()===0&&(await p.locator('#market-detail').textContent()).match(/compatible currency|unavailable|source price|not available|no zero or substitute price/i));
  const stored=await p.evaluate(()=>JSON.parse(localStorage.getItem('longhand-office.watchlists.v1')));await reloadAndReopen(p);await settled();check('New and unavailable symbols both survive reload',await p.locator('tr[data-symbol="'+priceOnly.ticker+'"]').count()===1&&await p.locator('tr[data-symbol="'+missing.ticker+'"]').count()===1&&stored.us.includes('PLTR'));
  const refreshBefore=requests.length;await p.locator('#refresh-market').click();await settled();check('Explicit Refresh fetches a new shared snapshot',requests.length===refreshBefore+1);
  await p.goto(root+'#market/idx');await settled();await p.locator('#market-coverage summary').click();
  for(const ticker of ['DCII','DSSA','WIFI','EMTK','ADRO','BBCA']){await p.locator('#market-stock-search').fill(ticker);check(ticker+' exists in the broad IDX directory',await p.locator('[data-market-ticker="'+ticker+'"]').isVisible());await add(ticker);check(ticker+' keeps IDR and a source timestamp',await p.locator('tr[data-symbol="'+ticker+'"] .watch-price').count()===1&&(await p.locator('#market-detail').textContent()).includes('IDR per share'));}
  const short=manifest.histories.find(h=>h.market==='IDX'&&!h.modelCutoff);await add(short.ticker);check('Short or suspended IDX history keeps its price without pretending the model can run',await p.locator('tr[data-symbol="'+short.ticker+'"] .watch-price').count()===1&&await p.locator('[data-market-models]').isDisabled()&&(await p.locator('.market-quote-details').textContent()).includes('350'));
  await p.locator('#market-stock-search').fill('EMTK');await add('EMTK');
  for(const width of [1440,768,390,320]){await p.setViewportSize({width,height:900});check('Broad search and price details fit '+width+' px',await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
  await p.screenshot({path:'C:/Users/user/OneDrive/Documents/Longhand Office/validation/broad-market-mobile.png',fullPage:true});await p.setViewportSize({width:1440,height:1000});
  for(const [marketCode,ticker] of [['US','PLTR'],['IDX','EMTK']]){await p.goto(root+'#quant/view/models');await p.locator('[data-desk-mode=advanced]').click();await p.locator('.quant-custom>summary').click();await p.locator('#published-history').waitFor();await p.locator('#quant-form [name=market]').selectOption(marketCode);await p.locator('#published-history .stock-coverage summary').click();await p.locator('#coverage-search').fill(ticker);await p.locator('[data-history-ticker="'+ticker+'"]').first().click();const prior=p.url();await p.getByRole('button',{name:'Run models',exact:true}).click();await p.waitForFunction(url=>location.href!==url,prior);await p.locator('.quant-values').first().waitFor({timeout:120000});const run=await p.evaluate(()=>document.querySelector('#quant-run')._run);check(ticker+' fits on the same page using its own complete source history',run.config.ticker===ticker&&run.config.market===marketCode&&run.dataset.observations.length>=350&&run.status==='completed');await reloadAndReopen(p);await p.locator('.quant-values').first().waitFor();check(ticker+' completed analysis survives reload',await p.evaluate(id=>document.querySelector('#quant-run')._run.id===id,run.id));}
  check('No JavaScript exceptions',errors.length===0);return {publication:manifest.publishedAt,coverage:manifest.coverage,checks,errors};
 }finally{await c.close();}
}
