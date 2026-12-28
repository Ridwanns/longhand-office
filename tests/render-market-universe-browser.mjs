// Exercise each published symbol via the same preference, quote and rendering
// paths used by the application. Never reload a market route into Overview.
export async function run(original){
 const root='http://127.0.0.1:4175/office/';
 const c=await original.context().browser().newContext({reducedMotion:'reduce',viewport:{width:1440,height:1000}});
 const p=await c.newPage(),cases=[],errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 try{
  await p.goto(root+'#market/us');
  await p.locator('#market-board').waitFor();
  const {publishedAt,count}=await p.evaluate(async()=>{
   const load=async file=>await (await fetch('./data/'+file+'.json')).json();
   const [data,manifest]=await Promise.all([load('market'),load('manifest')]);
   if(data.publishedAt!==manifest.publishedAt)throw Error('Mixed snapshot dates');
   const version=document.querySelector('meta[name=office-macro-assets]').content;
   const asset=name=>import('./'+name+'.js?office='+version);
   const {restorePreferences}=await asset('workspace-preferences');
   const {mountMarket}=await asset('market-terminal');
   const {selectNativePrice,readNativePrices}=await asset('native-prices');
   const histories=new Map(manifest.histories.map(h=>[h.market+':'+h.ticker,h]));
   window.checkMarketRows=async category=>{
    const board=document.querySelector('#market-board');
    if(board.dataset.category!==category)throw Error('Unexpected market route '+category);
    const symbols=Object.keys(data.quotes).filter(k=>k.startsWith(category+':')).map(k=>k.split(':')[1]);
    const stock=['us','idx'].includes(category),results=[];
    for(let i=0;i<symbols.length;i+=12){
     const batch=symbols.slice(i,i+12);
     if(stock){
      restorePreferences({theme:null,watchlists:{[category]:batch}});
      await mountMarket();
     }
     for(const symbol of batch){
      const key=category+':'+symbol,row=board.querySelector('tr[data-symbol="'+symbol+'"]');
      if(!row)throw Error('Missing row '+key);
      const feed=await readNativePrices(category,symbol);
      const q=selectNativePrice(data.quotes[key],feed,category,symbol).item?.quote;
      row.querySelector('[data-inspect]').click();
      const detail=board.querySelector('#market-detail'),cell=row.querySelector('.watch-price');
      if(!q){
       if(cell||!detail.querySelector('.form-error')||detail.querySelector('[data-market-models],[data-market-valuation]'))throw Error('Unavailable quote rendered as priced '+key);
       results.push({category,symbol,withheld:true,passed:true});
       continue;
      }
      const expected=new Intl.NumberFormat('en-GB',q.currency==='IDR'?{maximumFractionDigits:0}:{minimumFractionDigits:2,maximumFractionDigits:Math.abs(q.price)<1?4:2}).format(q.price);
      if(cell?.firstChild?.textContent!==expected)throw Error('Unexpected render '+key+' expected '+expected+' saw '+cell?.firstChild?.textContent);
      const unit=stock?q.currency+' per share':q.unit;
      if(!detail.textContent.includes(symbol)||!detail.textContent.includes(unit)||!document.querySelector('.market-quote-details .market-provenance')?.textContent.includes('Source time'))throw Error('Missing unit or provenance '+key);
      const button=detail.querySelector('[data-market-models]');
      if(stock||category==='bonds'){
       const cutoff=histories.get((category==='idx'?'IDX':'US')+':'+symbol)?.modelCutoff;
       if(!button||button.disabled===!!cutoff||cutoff&&button.dataset.cutoff!==cutoff)throw Error('Model availability mismatch '+key);
      }else if(button)throw Error('Unexpected model action '+key);
      results.push({category,symbol,priceMatches:true,unit,modelButton:button?(button.disabled?'disabled':'enabled'):'not offered',passed:true});
     }
    }
    return results;
   };
   return {publishedAt:data.publishedAt,count:Object.keys(data.quotes).length};
  });
  for(const category of ['bonds','commodities','macro','idx','us']){
   await p.goto(root+'#market/'+(category==='macro'?'macro/id/markets':category));
   await p.waitForFunction(k=>document.querySelector('#market-board')?.dataset.category===k&&document.querySelector('#refresh-market')?.disabled===false,category);
   cases.push(...await p.evaluate(category=>window.checkMarketRows(category),category));
  }
  if(cases.length!==count||!count||errors.length)throw Error(JSON.stringify({count,rendered:cases.length,errors}));
  return {publishedAt,cases,errors};
 }finally{await c.close();}
}
