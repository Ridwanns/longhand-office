import {chooseLab} from './choose-lab.mjs';
import assert from 'node:assert/strict';

// Deliberately use an isolated profile. No real workspace or vault is touched.
export async function run(original,base='http://127.0.0.1:4175/office/'){
 const p=await original.context().browser().newPage({viewport:{width:1280,height:900},colorScheme:'dark',reducedMotion:'reduce'});
 p.setDefaultTimeout(12000);
 const checks=[],errors=[];
 const check=(name,ok)=>{assert.ok(ok,name);checks.push(name)};
 const q=s=>p.locator(s);
 const go=id=>p.goto(base+'#'+id);
 const tab=id=>q('#mtabs [role=tab][data-view='+id+']').click();
 const lab=id=>chooseLab(p,id);
 const size=width=>p.setViewportSize({width,height:810});
 const fit=async name=>check(name,await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 p.on('pageerror',e=>errors.push(e.message));
 try{
  await go('overview');await q('.cc-tiles').waitFor();
  await go('records');await tab('ledger');
  await q('.source-ledger tbody tr').first().waitFor();
  check('Dataset headers',await q('.source-ledger th[scope=col]').count()===4);
  await q('#lq').fill('unknown dataset 92137');
  await q('.ledger-empty').waitFor();
  await q('#ledger-clear').click();
  check('Reset returns focus and restores data',await q('#lq').evaluate(el=>el===document.activeElement&&!el.value)&&await q('.source-ledger tbody tr').count()>0);
  await q('#la').selectOption({label:'Macro'});
  check('Filter narrows rows',await q('.source-ledger th[scope=row] small').evaluateAll(rows=>rows.length>0&&rows.every(row=>row.innerText.includes('Macro'))));
  await size(320);await fit('Narrow ledger');
  await tab('handoff');
  await q('#handoff input[name=task]').fill('TEST ONLY');
  await q('#handoff [name=action]').fill('Review dates');
  check('Preview keeps entered text', (await q('#handoff pre').innerText()).includes('Review dates'));
  await fit('Handoff fits 320');
  await tab('backup');await q('.backup-contents summary').click();
  check('Backup description is available',await q('.backup-contents p').isVisible());
  await go('theses');
  await p.getByRole('button',{name:'＋ Write a thesis',exact:true}).click();
  const reports=q('#editor .report-picker [name=reports]'),filter=q('#editor .report-picker [type=search]');
  await reports.first().check();
  await filter.fill('unmatched title 41871');
  check('No matching results',await reports.first().isHidden());
  check('Filtered reports stay attached',await q('#record-form').evaluate(form=>new FormData(form).getAll('reports').length===1));
  await filter.press('Enter');
  check('Filter Enter does not submit',await q('#editor').isVisible()&&!await q('.form-error:visible').count());
  await filter.clear();
  check('Selection survives clearing filter',await reports.first().isChecked());
  check('Actions visible despite long form',await q('#editor .dialog-footer').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight));
  await p.keyboard.press('Escape');await q('#editor').waitFor({state:'hidden'});
  await go('portfolios');await q('.pgroups button').click();
  const currency=q('#record-form select[name=currency]');
  await currency.focus();
  await currency.press('ArrowDown');
  if(await currency.evaluate(el=>el.matches(':open')))await currency.press('Escape');
  await currency.selectOption('USD');
  await q('#record-form [name=name]').fill('TEST ONLY Atlantic');
  await q('#record-form [name=openingCash]').fill('1000');
  await q('#record-form [type=submit]').click();
  await tab('journal');
  await q('.journal-action').click();
  check('Journal opens trade editor',await q('#record-form[data-editor-kind=transaction]').isVisible());
  for(const [name,value] of Object.entries({symbol:'AAPL',quantity:'3',price:'12',fee:'2',date:'2026-01-02'}))await q('#record-form [name='+name+']').fill(value);
  await q('#record-form [type=submit]').click();
  await q('#editor').waitFor({state:'hidden'});
  await tab('journal');
  await q('#ledger-details .table-wrap').last().waitFor();
  check('Pinned date after scrolling',await q('#ledger-details .table-wrap').last().evaluate(el=>{
   el.scrollLeft=250;
   return el.scrollLeft>0&&Math.abs(el.getBoundingClientRect().left-el.querySelector('tbody td').getBoundingClientRect().left)<2;
  }));
  await q('#journal .portfolio-context').click();
  check('Account shortcut returns to the correct balance',await q('[data-value=cash]').innerText()==='962');
  for(const [section,summary] of [['performance','.performance-editor'],['reconcile','.statement-reconciliation details']]){
   await tab(section);await q('#'+section+' '+summary+'>summary').first().click();
   await fit('Expanded '+section);
  }
  await size(1280);await go('quant');await q('#automatic-ticker').fill('NVDA');
  await q('#ticker-form').evaluate(el=>el.requestSubmit());
  await p.waitForFunction(()=>document.querySelector('[data-summary-body]')?._brief?.instrument.ticker==='NVDA',null,{timeout:60000});
  await lab('valuation');await q('#auto-value-ticker').fill('AAPL');
  await q('#auto-value-form').evaluate(el=>el.requestSubmit());
  await p.waitForFunction(()=>document.querySelector('#auto-value-status').textContent.includes('saved automatically'));
  await p.waitForFunction(()=>document.querySelector('[data-lab-instrument]').textContent.startsWith('AAPL'));
  check('Valuation heading matches the active issuer',!(await q('[data-lab-instrument]').innerText()).includes('NVDA'));
  await lab('overview');
  check('Original brief keeps its own issuer',(await q('[data-lab-instrument]').innerText()).startsWith('NVDA'));
  await lab('saved');
  await q('.saved-study-group').first().waitFor();
  for(const w of [1280,900,390,320]){await size(w);await fit('Saved studies '+w)}
  check('Reduced motion keeps ledger and editor still',await p.evaluate(()=>!document.getAnimations().some(a=>a.animationName?.startsWith('lh-editor')||a.animationName==='lh-pane-reveal')));
  assert.deepEqual(errors,[]);
  return {checks};
 }finally{await p.close()}
}
