import assert from 'node:assert/strict';
import {packet} from './quote-fixture.mjs';

export async function run(original,base='http://127.0.0.1:4175/office/'){
 const checks=[],errors=[],sockets=new Map(),received=[];
 const p=await original.context().browser().newPage({viewport:{width:1360,height:840},colorScheme:'dark'});
 p.setDefaultTimeout(9000);
 const q=s=>p.locator(s).first(),check=(label,value)=>{assert.ok(value,label);checks.push(label)};
 const strip=q('.quote-strip'),range=q('.quote-trail input'),value=q('.quote-strip b');
 const state=name=>q('.quote-strip[data-state="'+name+'"]').waitFor();
 const current=async()=>q('.quote-strip time').getAttribute('datetime');
 p.on('pageerror',e=>errors.push(e.message));
 await p.routeWebSocket('wss://streamer.finance.yahoo.com/**',socket=>socket.onMessage(raw=>{
  const {subscribe}=JSON.parse(raw);
  received.push(subscribe.join(','));
  const t=Date.now()-10000;
  for(const id of subscribe){
   sockets.set(id,socket);
   const [ex,type,ccy]=id.endsWith('-USD')?['CCC',41,'USD']:id.endsWith('=X')?['CCY',14]:['PCX',20,'USD'];
   const send=(time,price)=>socket.send(packet(id,time,price,ex,type,ccy));
   send(t,101);send(t+500,103);send(t+9000,108);
   send(t+9000,109);send(t+500,900);send(t+900000,601);
  }
 }));
 try{
  await p.goto(base);
  await q('.horizon-ticks a').waitFor();
  check('Three equity-independent links',await p.locator('.horizon-ticks a:visible').count()===3);
  check('Published market closes retained',await p.locator('.lh-quotes button').count()===6);
  await p.locator('.horizon-ticks a').nth(1).click();
  await state('streaming');
  check('EUR/USD link keeps its orientation',await q('[aria-label="Base currency"]').inputValue()==='EUR'&&await q('[aria-label="Quote currency"]').inputValue()==='USD');
  await p.waitForFunction(()=>document.querySelector('.quote-strip b').textContent==='109.000');
  check('Corrected price replaces duplicate, older and future packets rejected',await value.innerText()==='109.000'&&await range.getAttribute('max')==='2');
  const baseline=await q('.obs-totals').innerText();
  await range.press('Home');
  check('Keyboard inspects oldest tick',await value.innerText()==='101.000');
  const pinned=await current();
  sockets.get('EURUSD=X').send(packet('EURUSD=X',Date.now(),117));
  await p.waitForFunction(()=>document.querySelector('.quote-trail input').max==='3');
  check('Reading stays pinned while the series grows',pinned===await current());
  await range.press('Escape');
  check('Resume following last quote without rewriting the daily fixing',await value.innerText()==='117.000'&&await q('.obs-totals').innerText()===baseline);
  await q('.quote-strip button').click();await state('paused');
  await q('.quote-strip button').click();await state('streaming');
  check('Explicit resume subscribes again',received.filter(x=>x==='EURUSD=X').length>=2);
  await q('[data-flip]').click();await state('streaming');
  check('Flipping resubscribes',received.at(-1)==='USDEUR=X');
  await p.goto(base+'#market/crypto');await state('streaming');
  await q('[data-coin="0"]').press('ArrowDown');await state('streaming');
  check('Keyboard switches live instrument',received.at(-1)==='ETH-USD'&&await q('[data-coin="1"]').getAttribute('aria-pressed')==='true');
  await q('[data-option="Compare"]').click();
  check('No orphaned prices on Compare',await strip.count()===0);
  await p.goto(base+'#market/dashboards');await q('[data-focus-board]').click();await state('streaming');
  check('ACWI Focus',received.at(-1)==='ACWI');
  await q('[aria-label="Next dashboard"]').click();
  check('Macro release has no unrelated stream',await strip.isHidden());
  await p.goto(base+'#market/chart');await state('streaming');
  check('Chart of the day listens to the selected FX pair',received.at(-1).endsWith('=X'));
  await p.goto(base+'#markets');await state('streaming');
  check('ETF streaming price',await value.innerText()==='109.00'&&received.at(-1)==='ACWI');
  await p.context().setOffline(true);await state('offline');
  check('Offline prices marked explicitly',(await strip.innerText()).includes('Last quote'));
  await p.context().setOffline(false);await state('streaming');
  for(const width of [390,320]){
   await p.setViewportSize({width,height:844});
   await strip.scrollIntoViewIfNeeded();
   check('Fits '+width,await strip.evaluate(e=>e.scrollWidth<=e.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1));
  }
  assert.deepEqual(errors,[]);
  return {checks};
 }finally{await p.close()}
}
