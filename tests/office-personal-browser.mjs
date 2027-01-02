import {chooseLab} from './choose-lab.mjs';
import assert from 'node:assert/strict';

export async function run(original,base='http://127.0.0.1:4175/office/'){
 const p=await original.context().browser().newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
 const checks=[],errors=[],check=(label,ok)=>{assert.ok(ok,label);checks.push(label)};
 const q=selector=>p.locator(selector);
 p.setDefaultTimeout(12000);
 p.on('pageerror',error=>errors.push(error.message));
 async function fits(label,selector){
  check(label,await q(selector).evaluate(el=>{
   const r=el.getBoundingClientRect();
   return el.offsetHeight>0&&r.x>=-1&&r.right<=innerWidth+1&&document.documentElement.scrollWidth<=innerWidth+1;
  }));
 }
 async function fill(fields){
  for(const [key,value] of Object.entries(fields)){
   const el=q('#record-form [name="'+key+'"]');
   if(await el.evaluate(n=>n.tagName==='SELECT'))await el.selectOption(value);
   else await el.fill(String(value));
  }
  await q('#record-form [type=submit]').click();
  await q('#editor').waitFor({state:'hidden'});
 }
 async function tabs(label){
  for(const tab of await q('#mtabs [role=tab]').all()){
   const id=await tab.getAttribute('data-view');
   await tab.click();
   await fits(label+' '+id,id==='overview'?'.lead-sec':'#'+id);
   check(label+' selected '+id,await tab.getAttribute('aria-selected')==='true');
  }
  await q('#mtabs [role=tab][data-view=overview]').click();
 }
 try{
  await p.addInitScript(()=>{
   window.testNotices=[];
   Object.defineProperty(window,'Notification',{configurable:true,value:class {
    static permission='default';
    static async requestPermission(){return this.permission='granted'}
    constructor(title,options){window.testNotices.push([title,options.body])}
   }});
  });
  const stamp='2026-02-02T00:00:00Z';
  await p.route('**/data/screener.json',route=>route.fulfill({json:{
   saved:stamp,checkpoint:'fixture',dates:{US:'2026-02-01'},rows:[],
   events:['US:AAPL','US:NVDA'].map(key=>({key,stamp,date:'2026-02-01',from:'Buy',to:'Sell',diff:[['core','Buy','Sell']]}))
  }}));
  await p.goto(base+'#overview');
  await q('.cc-tiles').waitFor();
  await p.goto(base+'#quant');
  const chapters=q('nav.research-views .lab-chapter');
  await chapters.first().waitFor();
  check('Lab has exactly three chapters',await chapters.count()===3);
  assert.deepEqual(await chapters.evaluateAll(nodes=>nodes.map(el=>Array.from(el.querySelectorAll('a'),a=>a.dataset.labView))),
   [['overview','intelligence','signals','valuation'],['models','comparison','trading','validation','tools'],['thesis','saved']]);
  const models=chapters.nth(1).locator('summary');
  await models.press('ArrowDown');
  check('Chapter keyboard entry focuses first destination',await q('a[data-lab-view=models]').evaluate(el=>el===document.activeElement));
  await p.keyboard.press('Escape');
  check('Escape closes the chapter and returns focus',await models.evaluate(el=>el===document.activeElement&&!el.parentElement.open));
  for(const tab of await q('nav.research-views a').all()){
   const id=await tab.getAttribute('data-lab-view');
   await chooseLab(p,id);
   check('Chapter closes on '+id,await chapters.locator('summary').count()===3&&await q('.lab-chapter[open]').count()===0&&await q('.lab-chapter[data-current] a[aria-current]').getAttribute('data-lab-view')===id);
   await fits('Lab '+id,'#lab-'+id);
  }
  await chooseLab(p,'valuation');
  await q('#auto-value-ticker').fill('AAPL');
  await q('#auto-value-form').evaluate(form=>form.requestSubmit());
  await p.waitForFunction(()=>document.querySelector('#auto-value-status').textContent.includes('saved automatically'));
  const valuation=await q('#auto-value-output').evaluate(el=>el._study);
  await q('[data-lab-saved-kind=valuations]').click();
  await q('[data-lab-open-kind=valuations]').first().click();
  await q('#auto-value-ticker').waitFor();
  await p.waitForFunction(()=>document.querySelector('#auto-value-status').textContent.includes('Saved valuation opened'));
  check('Reopened valuation preserves the original study',await q('#auto-value-output').evaluate((el,study)=>JSON.stringify(el._study)===JSON.stringify(study),valuation));
  await chooseLab(p,'tools');
  await chooseLab(p,'overview');
  await q('.lh-symbols button').first().click();
  check('First click after leaving tools fills ticker',await q('#automatic-ticker').inputValue()==='AAPL');
  // Wait past the 1.1 second auto-analysis delay for normal typing.
  await p.waitForTimeout(1600);
  check('Example does not run analysis',await q('#ticker-output').evaluate(n=>!n.hasChildNodes()));
  await q('.lh-symbols button').nth(1).click();
  await q('#automatic-ticker').press('Enter');
  await p.waitForFunction(()=>document.querySelector('[data-summary-body]')?._brief?.instrument.ticker==='NVDA',null,{timeout:60000});
  check('Explicit analysis uses second example',await q('#automatic-ticker').inputValue().then(v=>v.includes('NVDA')));
  await q('.lab-source-audit>summary').click();
  check('Study details reveal market and dates',await q('.lab-source-audit .lab-fact:visible').count()===3);
  for(const width of [1440,914,810]){
   await p.setViewportSize({width,height:900});
   check('Study details fit '+width,await q('.lab-context').evaluate(el=>{
    return !document.querySelector('.quant-head .lh-room-art')&&[...el.children].every(item=>item.getBoundingClientRect().right<=innerWidth+1);
   }));
  }
  await p.goto(base+'#portfolios');
  await q('.pgroups a[data-group=real]').click();
  await q('[data-kind=real] .pgroups').waitFor();
  check('Real group offers its own form',/real portfolio/i.test(await q('.pgroups button').innerText()));
  await q('.pgroups a[data-group=paper]').click();
  await q('[data-kind=paper] .pgroups button').waitFor();
  for(const width of [320,390,768,1024,1440]){
   await p.setViewportSize({width,height:850});
   check('Portfolio title fits '+width,await q('.lead-sec').evaluate(el=>
    !el.querySelector('.lh-room-art')&&el.querySelector('h1').getBoundingClientRect().right<=innerWidth+1
   ));
  }
  await q('[data-kind=paper] .pgroups button').click();
  await fill({name:'TEST ONLY North Atlantic',currency:'USD',openingCash:10000});
  await q('[data-action=transaction]').first().click();
  await fill({side:'Buy',symbol:'AAPL',quantity:5,price:100,fee:5,date:'2026-01-02'});
  await p.waitForFunction(()=>document.querySelector('[data-value=cash]')?.innerText.replaceAll(',','')==='9495');
  check('Trade reduces cash including fee',(await q('[data-value=cash]').innerText()).replaceAll(',','')==='9495');
  await q('[data-position-preview] tbody tr').first().waitFor();
  check('Linked positions retain weighted purchase cost',(await q('[data-position-preview] td').nth(2).innerText())==='101');
  check('Position preview calculates P/L from the dated close',(await q('[data-position-preview] td').nth(5).innerText())!=='—');
  check('Real ledger preview shows single position concentration', (await q('.basket-risk summary').innerText()).includes('AAPL 100.0%'));
  await q('[data-position-preview] td button').first().click();
  await p.waitForFunction(()=>document.querySelector('#lab-trading [type=search]')?.value==='US:AAPL');
  await q('#lab-trading canvas').waitFor();
  check('Portfolio opens the same ticker in Trading Lab',await q('#lab-trading canvas').isVisible());
  await q('[data-screen-toggle]').click();
  await q('[data-alerts]').click();
  await q('.tl-screen tbody button').first().waitFor();
  check('Only held signal changes appear',await q('.tl-screen tbody button').count()===1&&(await q('.tl-screen tbody').textContent()).includes('US:AAPL'));
  await q('[data-screen-toggle]').click();
  await p.goBack();
  await q('[data-position-preview] tbody tr').first().waitFor();
  await q('.signal-notice').click();
  await q('.tl-screen tbody button').first().waitFor();
  check('Banner opens alert history from Portfolio',await q('[data-alerts]').getAttribute('aria-pressed')==='true');
  await q('[data-notify]').click();
  check('One opt-in desktop alert without ticker or position details',await p.evaluate(()=>window.testNotices.length===1&&!JSON.stringify(window.testNotices).includes('AAPL')));
  await q('[data-notify]').click();
  await q('[data-clear-filters]').click();
  check('Portfolio alert acknowledged locally',await q('[data-alerts]').innerText()==='Alerts');
  await p.goBack();
  await q('[data-position-preview] tbody tr').first().waitFor();
  await tabs('Portfolio');
  await p.goto(base+'#records');
  await q('.lh-record-links [data-view=backup]').click();
  await fits('Backup shortcut','#backup .complete-backup');
  await q('#mtabs [role=tab][data-view=overview]').click();
  await q('.lh-record-links [data-view=ledger]').click();
  await fits('Ledger shortcut','#lq');
  for(const width of [1440,390,320]){
   await p.setViewportSize({width,height:850});
   await tabs('Records '+width);
   check('Coverage columns '+width,await q('#coverage .tally').evaluate(n=>getComputedStyle(n).gridTemplateColumns.split(' ').length===(innerWidth>800?4:2)));
  }
  await p.goto(base+'#portfolios');
  await q('.record-title').first().click();
  await q('[data-kind=detail] .paper-balance').waitFor();
  await tabs('Mobile portfolio');
  await p.goto(base+'#quant');
  await q('nav.research-views').waitFor();
  for(const value of await q('nav.research-views a').evaluateAll(list=>list.map(x=>x.dataset.labView))){
   await chooseLab(p,value);
   await fits('Mobile Lab '+value,'#lab-'+value);
  }
  assert.deepEqual(errors,[]);
  return {checks};
 }finally{await p.close()}
}
