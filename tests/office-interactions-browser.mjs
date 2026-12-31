import assert from 'node:assert/strict';
import {commonReturns,fundBars} from '../global-markets.js';

export async function run(original,base='http://127.0.0.1:4175/office/'){
 const checks=[],errors=[];
 const check=(name,value)=>{assert.ok(value,name);checks.push(name)};
 for(const width of [1440,390]){
  const page=await original.context().browser().newPage({viewport:{width,height:900},reducedMotion:'reduce',hasTouch:width===390});
  page.setDefaultTimeout(15000);
  page.on('pageerror',e=>errors.push(e.message));
  const q=s=>page.locator(s),fits=()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1);
  const centered=loc=>loc.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
  try{
   await page.goto(base);
   await q('#office-explore').waitFor();
   await centered(q('.candle-view'));
   const candle=q('.candle-view input');
   await candle.press('Home');
   const first=await q('.candle-view output').textContent();
   await candle.press('End');
   check('Home candle details '+width,first.includes(' H ')&&first!==await q('.candle-view output').textContent());
   await centered(q('.study-figure'));
   await q('.study-figure input').first().press('Home');
   await q('.study-figure input').last().press('Home');
   check('Annual compounding '+width,await q('.study-figure output').textContent()==='$950.00'&&await fits());
   await page.goto(base+'#markets');
   const tile=q('.fund-strip [data-fund=ACWI]:enabled');
   await tile.press('Home');
   check('ETF price cursor '+width,await tile.locator('g').getAttribute('visibility')==='visible');
   await q('[data-scope=Index]').click();
   const indices=await (await page.request.get(base+'data/world-indices.json')).json();
   const spy=fundBars(await (await page.request.get(base+'data/history/US-SPY.json')).json(),'SPY');
   await q('.stock-list button').first().waitFor();
   check('All mapped indices are available '+width,await q('.stock-list button').count()===indices.length);
   const slider=q('.candle-price input'),output=q('.ticker-chart output');
   const picker=q('[data-benchmark]');
   for(const row of indices.filter(r=>r.historySource)){
    const id=row.symbol+' '+width;
    await q('.stock-list button[data-ticker="'+row.symbol+'"]').click();
    await slider.press('Home');
    check('First published date '+id,(await output.textContent()).startsWith(row.history[0][0]));
    await slider.press('End');
    check('Full series '+id,Number(await slider.getAttribute('max'))===row.history.length-1&&(await output.textContent()).startsWith(row.history.at(-1)[0]));
    check('Provenance '+id,(await q('[data-chart-source]').textContent()).includes(row.historySource.name));
    await picker.selectOption('SPY');
    const matches=commonReturns(row.history.map(([date,rawClose])=>({date,rawClose})),spy,row.history.length);
    await q('.market-paired').waitFor();
    await slider.press('Home');
    check('Common origin '+id,await output.locator('time').textContent()===matches[0].date&&
     (await output.locator('b').allTextContents()).every(s=>s.endsWith(' 0.00%')));
    await slider.press('End');
    check('Last matched close '+id,await output.locator('time').textContent()===matches.at(-1).date&&
      Number(await slider.getAttribute('max'))===matches.length-1&&await fits());
   }
   await tile.click();
   check('Clearing benchmark restores candles '+width,await picker.inputValue()===''&&await q('.candle-price rect').count()>0);
   await q('#office-explore').click();
   await q('button[data-section=Markets]').click();
   const path=q('.light-trace[tabindex]');
   await path.press('Home');
   await page.waitForFunction(()=>document.querySelector('.light-trace').getAttribute('aria-valuenow')==='0');
   await path.press('ArrowRight');
   await page.waitForFunction(()=>document.querySelector('.light-trace')?.getAttribute('aria-valuenow')==='1');
   check('Portal keyboard stays on ACWI '+width,(await q('.trace-dot').textContent()).startsWith('ACWI · '));
   for(const topic of ['Tools','Research','Practice','Workspace']){
    await q('button[data-section='+topic+']').click();
    await q('.portal-links a').first().focus();
    await q('.trace-dot.active').waitFor();
    check('Reactive path '+topic+' '+width,await fits());
   }
   for(const topic of ['Crypto','Signals']){
    await q('button[data-section='+topic+']').click();
    if(topic==='Crypto'){
     const canvas=q('.chapter-art canvas');
     await page.waitForFunction(()=>{
      const c=document.querySelector('.chapter-art canvas');
      return c.getContext('2d').getImageData(c.width/2,c.height/2,1,1).data[3]===255;
     });
     const pixels=()=>canvas.evaluate(c=>Array.from(c.getContext('2d').getImageData(c.width*.4,c.height*.43,28,24).data).join(','));
     const before=await pixels(),r=await canvas.boundingBox(),x=r.x+.38*r.width,y=r.y+.44*r.height;
     await page.mouse.move(x,y);
     await page.mouse.down();await page.mouse.move(x+r.width*.25,y,{steps:5});await page.mouse.up();
     check('Drag rotates the rendered Earth '+width,before!==await pixels());
    }
    await q('.chapter-art button').click();
    await q('.chapter-art canvas').press('ArrowLeft');
    check('City lights and globe rotation '+topic+' '+width,await q('#office-portal').getAttribute('data-section')===topic&&
     await q('.chapter-art button').getAttribute('aria-pressed')==='true');
   }
   await page.keyboard.press('Escape');
   await page.goto(base+'#library');
   const control=id=>q('.disc-controls [data-action='+id+']');
   await control('expand').click();
   await control('in').click();
   await control('rotate').click();
   check('Zoom and rotation '+width,await control('reset').textContent()==='125%'&&await fits());
   const point=q('.galaxy-field .publication-points a').first();
   await point.focus();
   check('Label follows report '+width,await q('.disc-caption').textContent()===await point.getAttribute('title'));
   await page.keyboard.press('Escape');
   check('Restore compact galaxy '+width,await control('expand').getAttribute('aria-pressed')==='false'&&await control('reset').textContent()==='100%');
  }finally{await page.close()}
 }
 assert.deepEqual(errors,[]);
 return {checks};
}
