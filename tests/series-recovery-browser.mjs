import assert from 'node:assert/strict';
export async function run(original,base='http://127.0.0.1:4175/office/'){
 const p=await original.context().browser().newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
 const checks=[],errors=[];
 const check=(label,ok)=>{assert.ok(ok,label);checks.push(label);};
 const q=s=>p.locator(s);
 p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(15000);
 try{
  await p.goto(base);await q('#office-explore').waitFor();
  const feed=await (await p.request.get(base+'data/series-recovery.json')).json();
  const coverage=await (await p.request.get(base+'data/data-coverage.json')).json();
  const index=new Map(coverage.records.map(r=>[r.id,r]));
  const targets=[
   'macro-indicators:id-retail-gem','macro-context:wdi-WLD-reserves','macro-context:wdi-WLD-currentAccount','macro-context:wdi-EMU-currentAccount',
   ...['AUS','NZL','ARG'].map(k=>'macro-releases:gem-'+k+'-inflation'),
   ...['BRN','KHM','LAO','MMR','TLS'].map(k=>'macro-releases:gem-'+k+'-gdp'),
   ...'ACAAW AMPX-WT BRRKW CRACW GCTS-WT ILLUW KRSP-WT LUCYW LZM-WT MZYX-WT NPWR-WT OIMAW OXY-WT PTACW SAGU-WT SKYH-WT SORNW'.split(' ').map(k=>'quote:us:'+k)];
  await p.goto(base+'#records');
  const button=q('.lh-record-links button').filter({hasText:'Alternate sources'});
  await button.click();
  check('Sources filter',await q('#ls').inputValue()==='recovered');
  for(const id of targets){
   const data=feed.series[id],record=index.get(id);
   check(id+' available',record.available&&Number.isFinite(record.latestValue)&&data.points.length>=2);
   check(id+' agrees with published value',record.latestValue===data.points.at(-1)[1]);
   await q('#lq').fill(id);
   await p.waitForFunction(([label,scope])=>document.querySelectorAll('.source-ledger tbody tr').length===1&&document.querySelector('.source-ledger tbody th')?.textContent.includes(label)&&document.querySelector('.source-ledger tbody th small')?.textContent.startsWith(scope+' ·'),[record.label,record.scope]);
   await q('.series-open').first().click();
   await q('.series-dialog output').waitFor();
   const slider=q('.series-dialog input');
   check(id+' history',Number(await slider.getAttribute('max'))===data.points.length-1);
   const latest=await q('.series-dialog output').innerText();
   await slider.press('Home');
   check(id+' inspection',latest!==await q('.series-dialog output').innerText());
   if(id===targets[1]||id===targets.at(-1)){
    for(const width of [390,320,1440]){
     await p.setViewportSize({width,height:820});
     check('Fits '+width,await q('.series-dialog').evaluate(d=>d.scrollWidth<=d.clientWidth+1&&d.getBoundingClientRect().right<=innerWidth));
    }
   }
   await p.keyboard.press('Escape');
  }
  await p.goto(base+'#markets');
  await q('[data-scope=US]').click();
  await q('[data-ticker]').first().waitFor();
  for(const id of [...targets.filter(k=>k.startsWith('quote:')),'quote:us:PULM','quote:us:CBIF','quote:us:KBR-WI','quote:us:LEGO-UN','quote:us:ATEST']){
   const symbol=id.slice(9),series=feed.series[id];if(!series)continue;
   await q('.global-market input[type=search]').fill(symbol);
   await q('[data-ticker="'+symbol+'"]').click();
   await p.waitForFunction(symbol=>document.querySelector('.ticker-chart h2 b')?.textContent.includes(' · '+symbol),symbol);
   check(symbol+' source',(await q('[data-chart-source]').innerText()).includes(series.source));
   check(symbol+' price chart',await q('.candle-price svg').evaluate(s=>!s.innerHTML.includes('NaN')&&s.querySelector('circle')!==null));
   const asOf=series.frequency==='session'?'2026-12-29 20:32 ET':series.points.at(-1)[0].slice(0,10);
   check(symbol+' as of',(await q('.ticker-chart output').innerText()).includes(asOf));
   if(series.frequency==='session'){
    check('CBIF has three distinct timestamps',await q('.candle-price .observed').count()===3);
    const labels=await q('.candle-price .session-label text:last-child').allTextContents();
    check('Labels reflect each reported price',series.points.every((point,i)=>labels[i]==='$'+point[1].toFixed(4)));
   }
  }
  assert.deepEqual(errors,[]);return {checks};
 }finally{await p.close();}
}
