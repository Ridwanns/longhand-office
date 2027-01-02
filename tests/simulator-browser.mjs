export async function run(original,base='http://127.0.0.1:4175/office/'){
 const p=await original.context().browser().newPage({viewport:{width:1440,height:970},colorScheme:'dark',reducedMotion:'reduce'});
 const checks=[],errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 const check=(name,pass)=>{if(!pass)throw Error(name);checks.push(name);};
 const sim=p.locator('.sim'),click=id=>sim.locator('[data-sim="'+id+'"]').click();
 const field=name=>sim.locator('[name="'+name+'"]');
 const ready=()=>sim.locator('[data-plot] svg').waitFor({timeout:9000});
 const clock=()=>sim.locator('[data-clock]').textContent();
 async function widths(section){
  for(const width of [1440,1024,768,390,320]){
   await p.setViewportSize({width,height:950});
   await p.waitForTimeout(130);
   check(section+' width '+width,await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.querySelector('.sim').getBoundingClientRect().right<=innerWidth+1));
  }
  await p.setViewportSize({width:1440,height:970});
 }
 try{
  await p.goto(base+'#quant/view/tools');
  await p.locator('.wb-header a[href="#quant/section/simulators"]').click();
  await p.waitForFunction(()=>document.activeElement===document.querySelector('.sim h2'));
  check('Lazy simulator receives keyboard focus',!errors.length);
  await ready();await widths('Replay');
  const date=await clock();
  const data=await p.evaluate(async()=>await (await fetch('./data/history/US-AAPL.json')).json());
  const next=data.rows[data.rows.findIndex(b=>b.date===date)+1];
  await click('queue');
  check('No future close on ticket',!(await sim.innerText()).includes(next.date));
  await click('cancel');await click('queue');await click('step');
  check('Next open',await clock()===next.date&&(await sim.locator('[data-log]').innerText()).includes(next.open.toLocaleString('en-US',{maximumFractionDigits:2})));
  await field('chart').selectOption('Paper vs hold');
  check('Account and hold chart',await sim.locator('[data-plot] polyline').count()===2&&(await sim.locator('output').innerText()).includes('Paper'));
  await field('chart').selectOption('Close');
  await click('restart');check('Restart',await clock()===date);
  await click('position');check('Invested',await field('side').inputValue()==='Sell');
  await click('max');await click('queue');await click('up');
  check('Exit and call',/Sell .*Filled/.test(await sim.locator('[data-log]').innerText()));
  await field('speed').selectOption('8');await click('play');
  await p.waitForFunction(d=>document.querySelector('[data-clock]').textContent!==d,next.date);
  await click('play');
  const stopped=await clock();await p.waitForTimeout(340);check('Pause',await clock()===stopped);
  await sim.locator('[data-exchange]').selectOption('IDX');await ready();
  check('IDX local', (await sim.innerText()).includes('IDR'));
  check('IDX ticket in shares',await field('qty').getAttribute('step')==='100'&&await field('qty').inputValue()==='100');
  await field('qty').fill('101');await click('queue');
  check('Reject odd lots',/multiples of 100/.test(await sim.locator('[data-order-note]').innerText())&&await sim.locator('[data-sim=queue]').isEnabled());
  for(const id of ['half','max']){
   await click(id);
   const qty=Number(await field('qty').inputValue());
   check('IDX buy '+id,qty>0&&qty%100===0);
  }
  await click('position');await click('max');
  const held=Number(await field('qty').inputValue());
  check('IDX initial position',held>0&&held%100===0);
  await click('half');
  check('Half position rounds down',Number(await field('qty').inputValue())===Math.floor(held/200)*100);
  await click('max');await click('queue');await click('step');
  check('Sell full IDX position',(await sim.locator('[data-log]').innerText()).includes('Sell '+held+' · Market · Filled'));
  await click('risk');await ready();
  await sim.locator('.sim-days summary').click();
  await widths('Stress');
  check('Daily study and pair correlation',await sim.locator('.sim-days tbody tr').count()===9);
  const report=p.waitForEvent('download');await click('export');
  const chunks=[];
  for await(const chunk of await (await report).createReadStream())chunks.push(chunk);
  const {early,late}=JSON.parse(Buffer.concat(chunks).toString()).sessions;
  check('Separate samples in stress export',early.to<late.from&&
   early.rows[0].count+late.rows[0].count===Number(await field('length').inputValue()));
  check('IDX pair',await sim.locator('[data-sim=replay-BBRI]').isVisible());
  await field('weights').fill('60,30');await click('load');
  await sim.getByText(/Weights must total/).waitFor({timeout:5000});
  check('Invalid weights clear old study',await sim.locator('svg').count()===0);
  await field('weights').fill('70,30');await click('load');await ready();
  await field('stride').selectOption('5');
  const worst=(await sim.locator('[data-impact] p').first().textContent()).split(' → ');
  await field('scrub').focus();
  await field('scrub').press(worst[0]===await sim.locator('svg text').nth(5).textContent()?'End':'Home');
  check('Window drag recalculates dates',!(await sim.locator('[data-impact] p').first().textContent()).startsWith(worst[0]));
  await click('worst');
  await click('replay-BBRI');check('Linked replay starts on worst window',await clock()===worst[0]);
  for(let i=0;i<5;i++)await click('step');
  check('Stops on window end',(await clock()).includes(worst[1])&&await sim.locator('[data-sim=step]').isDisabled());
  await click('risk');await ready();await click('equal');await ready();
  await click('timing');await ready();await widths('Timing');
  check('Allocation retained',await field('weights').inputValue()==='50, 50');
  const download=p.waitForEvent('download');await click('export');
  check('Export', (await download).suggestedFilename()==='longhand-IDX-timing.json');
  await sim.locator('[data-case]').selectOption('US/SPCX/2026-06-15');
  await ready();
  check('Case selects market and ticker',await field('ticker').inputValue()==='SPCX'&&await sim.locator('[data-exchange]').inputValue()==='US');
  check('Case starts before review',await clock()==='2026-06-15'&&await sim.locator('[data-audit]').isHidden());
  await click('step');
  check('Next observed price', (await clock()).startsWith('2026-06-16'));
  await sim.locator('a[href="#quant/view/tools"]').click();await p.locator('.wb-header a[href="#quant/section/simulators"]').first().click();
  await ready();check('Tools round trip',await sim.isVisible());
  check('No inline style',await sim.locator('[style]').count()===0);
  check('No errors '+errors.join(', '),!errors.length);
  return {checks};
 }catch(e){throw Error(e.message+' after '+checks.at(-1)+' '+errors.join(' '));}finally{await p.close();}
}
