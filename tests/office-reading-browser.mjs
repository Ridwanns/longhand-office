import assert from 'node:assert/strict';

// A new, isolated context. No imported data or saved screens required.
export async function run(original,base){
 const p=await original.context().browser().newPage({viewport:{width:1366,height:900},reducedMotion:'no-preference'});
 const checks=[],errors=[],check=(condition,label)=>{assert.ok(condition,label);checks.push(label);};
 p.on('pageerror',err=>errors.push(err.message));
 const sig=s=>p.locator('.stock-signals '+s),scan=s=>p.locator('.market-scan '+s);
 const singleLine=scope=>scope.evaluate(row=>{
  const buttons=[...row.querySelectorAll('button')].filter(b=>b.offsetWidth);
  return buttons.length>1&&buttons.every(b=>Math.abs(b.offsetTop-buttons[0].offsetTop)<3);
 });
 const fit=scope=>scope.evaluate(el=>el.clientWidth>0&&el.scrollWidth<=el.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1);
 try{
  await p.goto(base+'?scan=screener#quant/view/signals');
  await sig('[data-ticker]').first().waitFor({timeout:90000});
  const sky=p.locator('#office-sky.sky-lit');
  await sky.waitFor();
  const skyStyle=await sky.evaluate(c=>{const s=getComputedStyle(c);return {opacity:parseFloat(s.opacity),mask:s.maskImage};});
  check(skyStyle.opacity>=0.16&&skyStyle.mask==='none','Canvas sky glow stays visible and unmasked across submenus');
  const bitmap=()=>sky.evaluate(c=>c.toDataURL());
  const frame=await bitmap();
  await p.mouse.move(620,360);
  await p.waitForTimeout(220);
  check(frame!==await bitmap(),'Canvas sky responds to motion across submenus when system motion is enabled');
  const search=sig('input');
  for(const [market,symbol] of [['US','AAPL'],['IDX','BBCA']]){
   await sig('[data-market='+market+']').click();
   await sig('[data-window="2"]').click();
   const first=sig('[data-ticker]').first(),initial=await first.getAttribute('data-ticker');
   await sig('[data-page="1"]').click();
   check(await first.getAttribute('data-ticker')!==initial,market+' second page');
   await sig('[data-page="-1"]').click();
   check(await first.getAttribute('data-ticker')===initial,market+' stable sort');
   await search.fill(symbol);
   check(await first.getAttribute('data-ticker')===symbol,market+' exact match wins');
   await search.fill('ZZZZZZZZZZZZ');
   check(await sig('[data-ticker]').count()===0&&await sig('[data-action=screen]').isDisabled(),market+' empty list');
   await search.fill('');
   check(await first.getAttribute('data-ticker')===initial,market+' clear restores order');
  }
  for(const width of [320,390,640,768,1024,1366]){
   await p.setViewportSize({width,height:850});
   check(await fit(p.locator('.stock-signals')),'Signal controls fit '+width);
   check(await singleLine(sig('.ss-tabs'))&&await singleLine(sig('.ss-scopes')),'Signal navigation stays compact '+width);
   if(width<=640)check(await search.evaluate(e=>parseFloat(getComputedStyle(e).fontSize)>=16),'Readable search '+width);
  }
  await sig('[data-mode=leaderboard]').focus();
  await p.keyboard.press('Enter');
  await sig('.ev-summary').waitFor();
  check(await sig('[data-mode=leaderboard]').evaluate(b=>document.activeElement===b),'Keyboard focus stays with the selected view');
  await sig('[data-mode=consensus]').click();
  await sig('[data-action=home]').click();
  await scan('[data-screen-name]').waitFor();
  check(await scan('[data-scan-market="1"]').getAttribute('aria-pressed')==='true'&&
   await scan('[data-scan-window="2"]').getAttribute('aria-pressed')==='true','Deferred scan restores IDX and 60 sessions');
  check(await scan('.research-tabs [data-signals]').isVisible(),'Stock Signals grouped with the research tools');
  const top=el=>el.evaluate(e=>e.getBoundingClientRect().top);
  check(Math.abs(await top(scan('[data-screen-save]'))-await top(scan('[data-screen-reset]')))<3,'Save and reset align on wide screens');
  for(const width of [320,390,640,768,1024,1366]){
   await p.setViewportSize({width,height:850});
   check(await fit(p.locator('.market-scan')),'Screener fits '+width);
   check(await singleLine(scan('.stock-desks'))&&await singleLine(scan('.research-tabs')),'Tool navigation stays compact '+width);
   if(width<=640)check(await scan('.scan-search input').evaluate(e=>parseFloat(getComputedStyle(e).fontSize)>=16),'Readable screener input '+width);
  }
  await p.setViewportSize({width:320,height:850});
  await scan('button[data-desk=watchlist]').focus();
  await p.keyboard.press('Enter');
  await p.waitForFunction(()=>{
   const button=document.querySelector('.stock-desks button[data-desk=watchlist][aria-pressed=true]');
   if(!button)return false;
   const r=button.getBoundingClientRect(),row=button.parentElement.getBoundingClientRect();
   return r.left>=row.left-1&&r.right<=row.right+1;
  });
  check(await fit(p.locator('.market-scan')),'Last tool reachable by keyboard at 320');
  assert.deepEqual(errors,[]);
  return {checks,errors};
 }finally{await p.close();}
}
