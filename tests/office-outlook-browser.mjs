import assert from 'node:assert/strict';

export async function run(original,base='http://127.0.0.1:4175/office/'){
 const checks=[],errors=[];
 for(const width of [1360,390,320]){
  const touch=width<600;
  const page=await original.context().browser().newPage({viewport:{width,height:900},hasTouch:touch,reducedMotion:touch?'reduce':'no-preference'});
  page.setDefaultTimeout(12000);
  page.on('pageerror',e=>errors.push(e.message));
  const q=s=>page.locator(s),choose=el=>touch?el.tap():el.click();
  const check=(label,ok)=>{assert.ok(ok,width+' '+label);checks.push(label)};
  const fits=async (label,selector)=>check(label,await q(selector).evaluate(el=>
    document.documentElement.scrollWidth<=innerWidth+1&&el.scrollWidth<=el.clientWidth+1));
  try{
   await page.goto(base+'#market/macro/us/outlook');
   await q('.outlook-table').waitFor();
   const data=await q('[data-macro-outlook]').getAttribute('data-macro-outlook').then(JSON.parse);
   const plots=q('.outlook-chart svg'),rows=q('.outlook-table tbody tr');
   for(const [i,row] of data.quarters.entries()){
    await choose(rows.nth(i).locator('button'));
    check('Quarter '+i,await rows.nth(i).locator('button').getAttribute('aria-pressed')==='true');
    for(const [j,k] of ['gdp','inflation'].entries()){
     const plot=plots.nth(j);
     const text=await plot.getAttribute('aria-valuetext');
     check(k+' quarter '+i,text.includes(row.period)&&text.includes('Projection')&&text.includes(row[k].toFixed(2)+'%'));
    }
   }
   await plots.first().press('End');await plots.first().press('ArrowLeft');
   check('Shared keyboard date',await plots.last().getAttribute('aria-valuenow')===String(data.quarters[2].quarter));
   await plots.first().press('Home');
   check('Reported period', (await plots.first().getAttribute('aria-valuetext')).includes('Reported'));
   await fits('Projections fit','.outlook-table');
   const matrix=q('.outlook-sensitivity');
   await choose(matrix.locator('summary'));
   await fits('Scenario grid fits','.outlook-sensitivity .table-wrap');
   const scenarios=matrix.locator('td button');
   check('25 shocks',await scenarios.count()===25);
   const primary=matrix.locator('.outlook-base-cell button');
   check('Base scenario',await primary.getAttribute('aria-pressed')==='true');
   await primary.press('ArrowDown');
   check('Move through rows',await scenarios.nth(17).getAttribute('aria-pressed')==='true');
   for(const index of [0,4,12,20,24]){
    const cell=scenarios.nth(index);
    await choose(cell);
    check('Scenario readout '+index,await matrix.locator('output').textContent()===await cell.getAttribute('aria-label'));
   }
   await choose(q('.outlook-validation summary'));
   await fits('Validation fits','.outlook-validation .table-wrap');
   check('Chart and matrix inspection leave all model data intact',JSON.stringify(data)===await q('[data-macro-outlook]').getAttribute('data-macro-outlook'));
   await page.goto(base+'#quant/view/trading');
   const table=q('.tl-forward .tl-table');
   await table.locator('tbody tr').first().waitFor();
   for(const view of ['signal','US','IDX']){
    await choose(q('.tl-forward [data-forward="'+view+'"]'));
    await fits('Forward '+view, '.tl-forward .tl-table');
    check(view+' fields',await table.locator('tbody tr').first().evaluate(row=>row.cells.length===5&&[...row.cells].every(c=>c.dataset.label&&c.clientWidth>0)));
    if(view==='signal')check('Target widths equal reported percentages',await table.locator('td[data-label="Target"]').evaluateAll(cells=>cells.length>0&&cells.every(c=>c.textContent===c.style.getPropertyValue('--allocation'))));
   }
  }finally{await page.close()}
 }
 assert.deepEqual(errors,[]);
 return {checks};
}
