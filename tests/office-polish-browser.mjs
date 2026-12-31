import assert from 'node:assert/strict';

export async function run(original,base='http://127.0.0.1:4175/office/'){
 const checks=[],errors=[];
 for(const width of [1360,390,320]){
  const p=await original.context().browser().newPage({
   viewport:{width,height:870},reducedMotion:width===1360?'no-preference':'reduce',hasTouch:width!==1360
  });
  const q=s=>p.locator(s),go=route=>p.goto(base+'#'+route);
  const check=(name,ok)=>{assert.ok(ok,width+' '+name);checks.push(name)};
  const fit=async name=>check(name,await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  const drag=async(el,from,to)=>{
   await el.scrollIntoViewIfNeeded();
   const {x,y,width:w,height:h}=await el.boundingBox();
   await p.mouse.move(x+from*w,y+h/2);await p.mouse.down();
   await p.mouse.move(x+to*w,y+h/2,{steps:8});await p.mouse.up();
   await p.evaluate(()=>new Promise(requestAnimationFrame));
  };
  p.setDefaultTimeout(10000);
  p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>document.addEventListener('securitypolicyviolation',e=>(window.blocked||=[]).push(e.violatedDirective)));
  try{
   await p.goto(base);await q('#office-explore').waitFor();
   if(width===390)await q('#theme-toggle').click();
   await go('macro');
   await q('#mtabs [data-view=compare][role=tab]').click();
   const bars=q('.rank-strips');
   for(const metric of ['gdp','cpi','policy','yield']){
    await q('.cmp-picker select').selectOption(metric);
    const values=await p.evaluate(metric=>Object.values(window.COUNTRIES).map(c=>c[metric]?.v).filter(Number.isFinite).sort((a,b)=>a-b),metric);
    check(metric+' coverage',await bars.locator('i').count()===values.length);
    await bars.press('Home');
    check(metric+' minimum',(await bars.getAttribute('aria-valuetext')).includes(values[0].toFixed(2)+'%'));
    await bars.press('End');
    check(metric+' maximum',(await bars.getAttribute('aria-valuetext')).includes(values.at(-1).toFixed(2)+'%'));
    await q('.rank-controls select').selectOption({index:1});
    check(metric+' reference',await bars.locator('.base-economy').count()===1);
    await fit('Comparisons '+metric);
   }
   await go('market/power');
   const track=q('.range-track'),summary=q('.range-summary span'),input=q('.plot-window input');
   const initial=await summary.textContent(),total=+await input.getAttribute('max');
   await drag(track,.21,.65);
   check('Draw interval',(await summary.textContent())!==initial&&+await input.getAttribute('max')<total);
   const first=await summary.textContent(),span=await input.getAttribute('max');
   await q('.range-band').press('ArrowRight');
   await p.waitForFunction(old=>document.querySelector('.range-summary span').textContent!==old,first);
   check('The entire series stays visible while panning',await q('.plot-window .obs-line').evaluate(el=>getComputedStyle(el).animationName==='none'&&getComputedStyle(el).clipPath==='none'));
   check('Pan without resizing',span===await input.getAttribute('max'));
   await q('.range-grip').last().press('End');
   await q('.range-grip').first().press('Home');
   await p.waitForFunction(old=>document.querySelector('.plot-window input').max===old,String(total));
   check('Restore full interval',(await summary.textContent())===initial);
   await input.press('Home');
   check('Reading date matches',(await input.getAttribute('aria-valuetext')).includes(await q('.plot-probe span').first().textContent()));
   await q('[data-anchor]').click();await q('[data-range]').first().click();
   check('Retain reference beyond interval',(await q('.obs-chart output').textContent()).includes(' vs ')&&await q('.obs-anchor').isHidden());
   await fit('Date slider');
   await go('market/dashboards');
   await q('[data-focus-board]').click();
   const forward=q('[aria-label="Next dashboard"]'),active=q('.board-preview[data-side=current]');
   const old=await active.getAttribute('data-board');
   await forward.click();
   check('Next chart',await active.getAttribute('data-board')!==old);
   await forward.press('ArrowLeft');
   check('Previous chart',await active.getAttribute('data-board')===old);
   await fit('Chart focus');
   await q('[data-option=Commodities]').click();
   check('Single chart',await forward.isDisabled()&&await active.isVisible());
   await q('[data-option=Commodities]').press('Escape');
   check('Leave focus',await q('.board-controls').isHidden());
   await go('market/attention');
   const date=q('.attention-date'),before=await date.textContent();
   await drag(q('.obs-traces svg').first(),.9,.42);
   check('Shared date',await date.textContent()!==before&&await date.textContent()===await q('[aria-label="Reading date"]').getAttribute('aria-valuetext'));
   check('Dragging does not open article',p.context().pages().length===1);
   await go('market/crypto');
   await q('[data-option=Compare]').click();await q('.obs-pair input').press('Home');
   const dots=q('.obs-pair .obs-dot');
   check('Both start at zero',await dots.evaluateAll(els=>els.length===2&&els.every(el=>el.style.top===els[0].style.top)));
   await q('.obs-pair input').press('End');
   check('Two selected points',await dots.evaluateAll(els=>els.every(el=>el.style.left==='100%')));
   await fit('Crypto gap');
   await go('market/banks');
   const history=q('.bank-focus .office-trace');
   await history.press('Home');
   check('Historical date',await q('.bank-date').textContent()===await history.getAttribute('aria-valuetext').then(label=>label.split(' · ')[0]));
   await history.press('End');
   check('Latest change restored',(await q('.bank-focus p').textContent()).includes('1Y'));
   await fit('Bank history');
   for(const [id,label,field] of [['risk','Portfolio stress','scrub'],['trade','Market replay','cash'],['timing','Lump sum or drip','stride']]){
    await go('records');
    await q('.lh-sheet-records').waitFor();
    await q('#office-explore').click();
    await q('.portal-tabs [data-section=Practice]').click();
    await q('.portal-links a').getByText(label,{exact:true}).click();
    await q('[data-sim="'+id+'"][aria-pressed=true]').waitFor();
    check('Selected simulator '+label,await q('[data-tabs] [data-sim][aria-pressed=true]').count()===1);
    await q('[data-setup] [name="'+field+'"],[data-desk] [name="'+field+'"]').first().waitFor();
    await fit(label);
   }
   await go('portfolios');
   const streams=q('.scene-streams path');
   await streams.first().waitFor({state:'attached'});
   check('Orbit follows motion setting',await streams.first().evaluate(el=>getComputedStyle(el).animationName)===(width===1360?'flow-stream':'none'));
   check('No CSP errors',!(await p.evaluate(()=>window.blocked?.length)));
  }finally{await p.close()}
 }
 assert.deepEqual(errors,[]);
 return {checks};
}
