// Two recorded NVDA messages. Test the view without depending on exchange hours.
import assert from 'node:assert/strict';
export async function run(page,base){
 const checks=[],subscriptions=[];
 let idxSocket;
 const packets=['CgROVkRBFbie90IYsNyEls9oKgNOTVMwCDgARZlhHT5lAI5CPtgBBPUCAI5CPv0CmWEdPg==','CgROVkRBFY6V90IY0PiFls9oKgNOTVMwCDgARRiODj5lADowPtgBBPUCADowPv0CGI4OPg=='];
 await page.clock.install({time:new Date('2026-12-15T11:06:00Z')});
 await page.routeWebSocket('wss://streamer.finance.yahoo.com/**',ws=>ws.onMessage(raw=>{
  const [symbol]=JSON.parse(raw).subscribe;
  subscriptions.push(symbol);
  if(symbol==='BBCA.JK')idxSocket=ws;
  for(const message of [...packets,packets[0]])ws.send(JSON.stringify({type:'pricing',message}));
 }));
 await page.goto(base+'#market/us');
 await page.locator('[data-inspect=NVDA]').first().click();
 const tape=page.locator('.trade-tape:visible');
 await tape.locator('canvas[aria-label*="2 observations"]').waitFor();
 assert.match(await tape.innerText(),/USD/);
 assert.equal(await tape.getAttribute('data-receiving'),'true');
 const time=await tape.locator('time').getAttribute('datetime');
 assert.ok(Number.isFinite(Date.parse(time)));
 checks.push('NVDA chart rejects the older observation');
 await tape.getByText('Pause stream').click();
 await tape.getByText('Paused',{exact:true}).waitFor();
 assert.equal(await tape.getAttribute('data-receiving'),null);
 assert.match(await tape.locator('b').innerText(),/Last stream quote/);
 assert.equal(await tape.locator('time').getAttribute('datetime'),time);
 checks.push('Paused stream retains its observation time without hiding the fallback');
 await tape.getByText('Start stream').click();
 await tape.locator('[role=status]').filter({hasText:/Waiting/}).waitFor();
 assert.equal(subscriptions.filter(s=>s==='NVDA').length,2);
 checks.push('Resumes the selected instrument');
 const renewals=subscriptions.length;
 await page.clock.fastForward(16000);
 await page.waitForFunction(()=>document.querySelector('.trade-tape canvas')?.getAttribute('aria-label')?.includes('2 observations'));
 assert.ok(subscriptions.length>renewals);
 assert.equal(subscriptions.at(-1),'NVDA');
 assert.equal(await tape.locator('time').getAttribute('datetime'),time);
 checks.push('Heartbeat renews the selected subscription without fabricating a quote');
 await page.context().setOffline(true);
 try{
  await tape.getByText(/Offline · waiting/).waitFor({timeout:4000});
  assert.equal(await tape.getAttribute('data-receiving'),null);
  assert.equal(await tape.locator('time').getAttribute('datetime'),time);
 }finally{await page.context().setOffline(false)}
 await tape.locator('[role=status]').filter({hasText:/Waiting/}).waitFor({timeout:5000});
 assert.equal(subscriptions.at(-1),'NVDA');
 checks.push('Network recovery preserves the last timestamp and resumes only the selected symbol');
 await page.goto(base+'#market/idx');
 await tape.locator('b').filter({hasText:/.JK/}).waitFor();
 await tape.locator('[role=status]').filter({hasText:/Waiting/}).waitFor();
 assert.match(subscriptions.at(-1),/\.JK$/);
 assert.equal(await tape.locator('strong').textContent(),'');
 assert.ok(await tape.locator('figure').isHidden());
 checks.push('No US quote leaks into IDX');
 const start=subscriptions.length;
 await page.clock.fastForward(65000);
 await tape.getByText(/No recent trades/).waitFor({timeout:4000});
 assert.ok(subscriptions.length>start);
 assert.match(subscriptions.at(-1),/\.JK$/);
 assert.equal(await tape.locator('time').getAttribute('datetime'),null);
 assert.equal(await tape.getAttribute('data-receiving'),null);
 checks.push('Quiet IDX sessions stay subscribed with no invented time or price');
 // Re-encoded from the 16 Dec BBCA.JK observation documented in ASTRA-HANDOFF.
 await page.locator('[data-inspect=BBCA]').first().click();
 await tape.locator('b').filter({hasText:/BBCA\.JK/}).waitFor();
 await tape.locator('[role=status]').filter({hasText:/Waiting|No recent/}).waitFor();
 await page.clock.setFixedTime(new Date('2026-12-16T02:09:59.800Z'));
 idxSocket.send(JSON.stringify({type:'pricing',message:'CgdCQkNBLkpLFQBYsUUYoOOfyc9oIgNJRFIqA0pLVDAIOAE='}));
 await tape.getByText('5,675 IDR').waitFor();
 assert.equal(await tape.locator('time').getAttribute('datetime'),'2026-12-16T02:00:02.000Z');
 assert.match(await tape.locator('time').innerText(),/09:00:02 WIB/);
 assert.match(await tape.locator('[role=status]').innerText(),/Delayed.*Regular session/);
 await tape.getByText('Pause stream').click();
 await tape.getByText('Paused',{exact:true}).waitFor();
 assert.match(await tape.innerText(),/9m 57s behind at receipt/);
 checks.push('Delayed JKT quotes retain the source time and measured lag after pausing');
 return {checks};
}
