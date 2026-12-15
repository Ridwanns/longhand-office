// Two recorded NVDA messages. Test the view without depending on exchange hours.
import assert from 'node:assert/strict';
export async function run(page,base){
 const checks=[],subscriptions=[];
 const packets=['CgROVkRBFbie90IYsNyEls9oKgNOTVMwCDgARZlhHT5lAI5CPtgBBPUCAI5CPv0CmWEdPg==','CgROVkRBFY6V90IY0PiFls9oKgNOTVMwCDgARRiODj5lADowPtgBBPUCADowPv0CGI4OPg=='];
 await page.clock.setFixedTime(new Date('2026-12-15T11:06:00Z'));
 await page.routeWebSocket('wss://streamer.finance.yahoo.com/**',ws=>ws.onMessage(raw=>{
  const [symbol]=JSON.parse(raw).subscribe;
  subscriptions.push(symbol);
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
 await page.goto(base+'#market/idx');
 await tape.locator('b').filter({hasText:/.JK/}).waitFor();
 await tape.locator('[role=status]').filter({hasText:/Waiting/}).waitFor();
 assert.match(subscriptions.at(-1),/\.JK$/);
 assert.equal(await tape.locator('strong').textContent(),'');
 assert.ok(await tape.locator('figure').isHidden());
 checks.push('No US quote leaks into IDX');
 return {checks};
}
