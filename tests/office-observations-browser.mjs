// Fresh contexts only. No account, portfolio, local storage or trading connections.
export async function run(original,base='http://127.0.0.1:4175/office/'){
 const checks=[];
 for(const width of [1440,390,320]){
  const p=await original.context().browser().newPage({viewport:{width,height:900},reducedMotion:'reduce'});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(7000);
  const q=s=>p.locator('.obs '+s).first();
  const test=(name,value)=>{if(!value)throw Error(width+' '+name);checks.push(width+' '+name);};
  const fit=async name=>test(name+' fits',await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  const go=async key=>{
   await p.goto(base+'#market/'+key);
   await p.locator('.obs[data-desk="'+key+'"]').waitFor();
   if(key!=='signals')await p.waitForFunction(()=>document.querySelector('.obs header [role=status]')?.textContent.includes('Snapshot'));
   await fit(key);
  };
  const tab=async x=>q('[data-option="'+x+'"]').click();
  try{
   await p.addInitScript(()=>document.addEventListener('securitypolicyviolation',e=>{(window.blocked||=[]).push(e.violatedDirective);}));
   await go('signals');
   await q('.obs-decks b').waitFor();
   test('desk count',await p.locator('.obs-decks a').count()>=14);
   test('one full-width row per desk',await q('.obs-decks').evaluate(nav=>{
    const links=[...nav.querySelectorAll('a')];
    return links.every((a,i)=>a.clientWidth>=nav.clientWidth-2&&(!i||a.getBoundingClientRect().top>=links[i-1].getBoundingClientRect().bottom-1));
   }));
   await q('.obs-decks [href="#market/ships"]').click();
   await q('[data-zone="0"]').waitFor();
   test('worldwide by default',await q('[data-zone="0"]').getAttribute('aria-pressed')==='true');
   await q('[data-zone="1"]').click();
   test('Indonesia region',await q('[data-zone="1"]').getAttribute('aria-pressed')==='true');
   await q('[data-lanes]').click();
   test('historical density toggle',await q('[data-lanes]').getAttribute('aria-pressed')==='false');
   await fit('marine controls');
   await tab('Baltic archive');
   await q('.geo-results button').waitFor();
   test('dated ship details',/UTC/.test(await q('.geo-detail').innerText()));
   await q('[data-kind=Tanker]').click();
   test('type filter',await p.locator('.geo-results button').evaluateAll(items=>items.length>0&&items.every(x=>x.innerText.includes('Tanker'))));
   const name=await q('.geo-results button>span').evaluate(el=>el.firstChild.textContent);
   await q('input').fill(name);test('vessel search', (await q('.geo-detail strong').innerText())===name);
   await q('input').fill('not-a-real-vessel');
   test('empty filter',await q('.geo-detail').isHidden());
   await q('input').fill('');
   await q('[data-layer=night]').click();
   test('night atlas',await q('[data-layer=night]').getAttribute('aria-pressed')==='true');
   await q('[data-move="1"]').click();await p.waitForTimeout(120);
   const pos=await q('.geo-coord').textContent();
   await q('canvas').press('ArrowRight');await p.waitForTimeout(120);
   test('map pan',pos!==await q('.geo-coord').textContent());
   await tab('Chokepoints');await q('.geo-results .obs-line').waitFor();
   test('28 monitored passages',await p.locator('.geo-results button').count()===28);
   await q('input').fill('Lombok');test('Lombok detail',(await q('.geo-detail').innerText()).includes('Lombok'));
   await go('predictions');
   await tab('Crypto');
   test('contracts',await p.locator('.obs-orders button').count()>2);
   await q('.obs-heat button:nth-child(2)').click();
   test('map opens correct contract',await q('.obs-contract h2').textContent()===await q('.obs-heat button:nth-child(2)').getAttribute('title'));
   await q('input').fill('empty-no-match-xxx');
   test('clear stale detail',await q('.obs-contract h2').count()===0);
   await q('input').fill('');await tab('All');await q('.obs-surface select').selectOption('change');
   test('source attribution',(await q('.obs-contract a').getAttribute('href')).startsWith('https://pdata.world/events/'));
   await tab('Fed meetings');
   for(const venue of ['Polymarket','Kalshi']){
    await tab(venue);
    test(venue+' source and event',await q('.obs-contract [data-source="'+venue+'"]').isVisible()&&
     (await q('.obs-contract a').getAttribute('href')).startsWith('https://pdata.world/events/'+venue.toLowerCase()+'/'));
    test(venue+' grouped decisions',await p.locator('.obs-related button').count()>=2);
    await fit(venue);
   }
   await tab('Manifold');
   test('official contract link',(await q('.obs-contract a').getAttribute('href')).startsWith('https://manifold.markets/'));
   await go('orbit');await q('[data-kind]').click();
   test('night filter',(await q('[data-kind]').getAttribute('aria-pressed'))==='true');
   await go('jets');test('jet markers',await p.locator('.geo-results button').count()>0);
   await go('insiders');await tab('Buys');
   test('role flow',await q('.obs-money svg').isVisible()&&await p.locator('.obs-money g.neg').count()===0);
   test('purchase ledger',await q('.obs-transactions .pos').isVisible());
   await go('attention');await tab('Indonesia');await q('input[type=range]').press('Home');
   test('topics',await p.locator('.obs-traces a').count()>=4);
   await go('history');await q('[data-period]').click();test('selected drawdown',await q('.obs-episode .neg').isVisible());
   await go('cycle');await tab('Fed & rates');await tab('5Y');
   test('yield curve history',await q('.obs-chart input').isVisible());
   await go('banks');
   test('BIS defaults to the United States',await q('.bank-focus h2').innerText()==='United States');
   test('policy rates',await p.locator('.bank-links button').count()>=20);
   await q('[data-bank="IDN"]').click();
   test('Indonesia remains available',await q('.bank-focus h2').innerText()==='Indonesia');
   await q('[data-bank="USA"]').click();
   test('inspect US policy rate',await q('.bank-focus h2').innerText()==='United States'&&await q('.obs-chart input').isVisible());
   await tab('Lower');
   test('policy rate filter',await p.locator('.bank-links button .pos').count()===0);
   await tab('All');await q('.obs-filter select').selectOption('Highest rate');await fit('ranked policy rates');
   await go('brief');await q('.obs-surface select').selectOption({index:2});test('daily note',await q('.obs-note h2').isVisible());
   await q('.obs-nav select').selectOption('power');await q('.obs-chart input').waitFor();await fit('power');await q('.obs-chart input').press('Home');
   test('Research navigation',await p.locator('.obs-nav').evaluate(n=>n.scrollWidth<=n.clientWidth+1));
   await go('currencies');const before=await q('.obs-totals b').textContent();
   await q('[data-flip]').click();test('invert FX pair',before!==await q('.obs-totals b').textContent());
   await go('filings');await tab('MSFT');test('10-K link',(await q('.obs-panel a').getAttribute('href')).startsWith('https://www.sec.gov/Archives/'));
   await go('companies');await tab('Indonesia');await q('input').fill('BBCA');
   test('IDX search',(await q('.obs-totals').textContent()).includes('BBCA'));await fit('IDX result');
   await go('crypto');await tab('Compare');test('paired lines',await p.locator('.obs-pair svg').count()===2);
   await tab('Where it trades');await q('[data-country]').click();
   await p.waitForFunction(()=>document.querySelector('.exchange-earth')?.getContext('2d').getImageData(380,300,1,1).data[3]===255);
   test('exchange globe',await q('.obs-venue h2').isVisible());
   await tab('DeFi');await q('.obs-table td').waitFor();
   for(const k of ['Derivatives','Stablecoins','Bitcoin network','Fear & Greed']){await tab(k);await fit(k);}
   test('no CSP violations',!await p.evaluate(()=>window.blocked?.length));
   test('no uncaught exceptions '+errors.join(','),!errors.length);
  }finally{await p.close();}
 }
 return {checks};
}
