// Run all eligible histories in real browser workers. Bound each isolated
// archive so that the job queue does not rescan thousands of earlier results.
export async function run(original){
 const browser=original.context().browser(),errors=[],root='http://127.0.0.1:4175/office/';
 const c=await browser.newContext(),p=await c.newPage();
 p.on('pageerror',e=>errors.push(e.message));
 try{
 await p.goto(root+'#quant');
 const verification=await p.evaluate(async()=>{
  const {publicManifest,browserMarketFetch}=await import('./browser-api.js'),manifest=await publicManifest();
  const eligible=manifest.histories.filter(h=>h.modelCutoff).map(({market,ticker,modelCutoff})=>({market,ticker,cutoff:modelCutoff}));
  const priceOnly=manifest.histories.filter(h=>!h.modelCutoff).map(({market,ticker})=>({market,ticker}));
  const market=await fetch('./data/market.json').then(r=>r.json()),quotes=[];
  for(const instrument of Object.keys(market.quotes)){const [category,symbol]=instrument.split(':'),path=category==='idx'?'flowless/price':category==='us'?'us/price':'category/price',response=await browserMarketFetch('/api/market/'+path+'?'+new URLSearchParams({category,symbol})),q=await response.json(),withheld=!market.quotes[instrument].quote;quotes.push({instrument,withheld,passed:withheld?!response.ok&&!q.price&&q.kind==='source-unavailable':response.ok&&q.symbol===symbol&&Number.isFinite(q.price)&&q.price>0,error:q.error});}
  return {publication:manifest.publishedAt,eligible,quotes,priceOnly};
 });
 const {eligible,publication}=verification;
 if(!eligible.length||!verification.quotes.length)throw Error('Public universe is empty');
 verification.cases=[];
 const batchSize=160;
 for(let start=0;start<eligible.length;start+=batchSize){
  const batch=await browser.newContext();
  try{
   const page=await batch.newPage();
   page.on('pageerror',e=>errors.push(e.message));
   await page.goto(root+'#quant');
   const rows=await page.evaluate(async ({histories,publication})=>{
    const {api,publicManifest}=await import('./browser-api.js');
    if((await publicManifest()).publishedAt!==publication)throw Error('Publication changed during verification');
    const cases=[];
    for(let i=0;i<histories.length;i+=2){
     await Promise.all(histories.slice(i,i+2).map(async h=>{
      const id=crypto.randomUUID();
      await api('runs',{id,...h,horizon:5,basis:'adjusted',seed:20261013});
      let j;
      const deadline=Date.now()+60000;
      do{
       await new Promise(r=>setTimeout(r,60));
       j=await api('run/'+id);
      }while(['queued','running'].includes(j.status)&&Date.now()<deadline);
      cases.push({market:h.market,ticker:h.ticker,status:j.status,observations:j.dataset?.observations.length,error:j.error});
     }));
    }
    return cases;
   },{histories:eligible.slice(start,start+batchSize),publication});
   verification.cases.push(...rows);
   console.log('Public histories checked',verification.cases.length,'of',eligible.length);
  }finally{await batch.close()}
 }
 if(verification.cases.length!==eligible.length)throw Error('Incomplete browser coverage');
 delete verification.eligible;
 const failures=verification.cases.filter(r=>r.status!=='completed'||r.observations<350),quoteFailures=verification.quotes.filter(r=>!r.passed);if(failures.length||quoteFailures.length||errors.length)throw Error(JSON.stringify({failures,quoteFailures,errors}));
 const layouts=[];for(const category of ['us','idx','bonds','commodities','macro']){await p.goto('http://127.0.0.1:4175/office/#market/'+category);if(category==='macro'){
   await p.locator('.macro-monitor #macro-country').waitFor();
   await p.locator('#macro-atlas[data-ready=true]').waitFor({state:'attached'});
  }else{
   await p.locator('#watchlist-rows .watch-price').first().waitFor();
   await p.waitForFunction(()=>!document.querySelector('#watchlist-rows .quote-loading'));
  }
  if(errors.length)throw Error(errors.join(' / '));
  for(const width of [1440,390,320]){await p.setViewportSize({width,height:900});const passed=await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);if(!passed)throw Error('Market overflow '+category+' '+width);layouts.push({category,width,passed});}}
 return {...verification,layouts,errors};
 }finally{await c.close();}
}
