// No local accounts or persisted studies. Every run gets a fresh, disposable context.
export async function run(original,base='http://127.0.0.1:4175/office/'){
 const checks=[];
 for(const width of [1440,390,320]){
  const still=width!==1440;
  const p=await original.context().browser().newPage({viewport:{width,height:900},reducedMotion:still?'reduce':'no-preference'});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(10500);
  const test=(label,value)=>{if(!value)throw Error(width+' '+label+' '+p.url());checks.push(width+' '+label);};
  const q=s=>p.locator(s).first();
  const tab=label=>q('.obs [data-option="'+label+'"]').click();
  const fit=async key=>test('width '+key,await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  const go=async(key,selector)=>{
   await p.goto(base+'#market/'+key);
   await q('.obs[data-desk="'+key+'"] '+selector).waitFor();
   await fit(key);
  };
  const topic=key=>q('#office-portal button[data-section="'+key+'"]').click();
  const open=()=>q('#office-explore').click();
  const panel=async(key,label)=>{
   await open();await topic(key);
   await q('#office-portal a[data-panel="'+label+'"]').click();
   await q('.obs [data-option="'+label+'"][aria-pressed=true]').waitFor();
   test('deep link '+label,!await q('#office-portal').isVisible());
  };
  try{
   await p.addInitScript(()=>document.addEventListener('securitypolicyviolation',e=>{(window.blocked||=[]).push(e.violatedDirective);}));
   await p.goto(base+'#overview');await open();
   const modal=q('#office-portal');
   test('directory visible',await modal.isVisible());
   const anim=await modal.evaluate(el=>{
    const items=el.getAnimations({subtree:true});for(const a of items)a.playbackRate=.1;return items.length;
   });
   test('animation preference',still?anim===0:anim>0);
   await p.keyboard.press('ArrowRight');
   test('keyboard changes chapter',await modal.getAttribute('data-section')==='Research');
   await modal.evaluate(el=>{
    const change=section=>el.querySelector('button[data-section="'+section+'"]').click();
    change('Tools');for(const a of el.getAnimations({subtree:true}))a.playbackRate=.1;
    change('Research');
   });
   test('fast reversal',await q('#portal-title').textContent()==='Research'&&await p.locator('#office-portal .portal-layout').count()===1);
   for(const section of ['Signals','Markets','Crypto','Practice','Workspace','Research','Tools']){
    await topic(section);
    test('fits '+section,await modal.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.querySelectorAll('.portal-links a').length>=8));
   }
   await p.keyboard.press('Escape');
   test('returns focus',await q('#office-explore').evaluate(el=>el===document.activeElement));
   await panel('Crypto','Compare');
   await panel('Crypto','Bitcoin network');
   await panel('Tools','Position size');
   const value=q('.study-result strong');
   test('default size',await value.innerText()==='33');
   await q('[data-field=stop]').fill('60');
   test('bad stop clears answer',!await value.count()&&await q('.study-result [role=alert]').isVisible());
   await q('.study-form [type=reset]').click();await value.waitFor();
   for(const name of ['Growth','Frontier','Bonds','Yield','Payoff','Black–Scholes']){
    await tab(name);
    test(name+' result',await value.isVisible()&&!!await q('.study-curve output').innerText());
    await fit(name);
   }
   await q('[data-field=spot]').fill('110');const call=await value.innerText();
   await q('[data-field=type]').selectOption('Put');
   test('put reprices',call!==await value.innerText());
   await panel('Practice','Guess the Fed');
   for(const mode of ['Guess the Fed','Recession call','Guess the year','Higher or lower']){
    await tab(mode);
    test(mode+' choices',await p.locator('[data-answer]').count()===(mode==='Guess the year'?3:2));
    await q('[data-answer]').click();
    test('disables duplicate answers '+mode,!await p.locator('[data-answer]').count()&&await q('.quiz [data-next]').isVisible());
    await q('.quiz [data-next]').click();
    test(mode+' advances',(await q('.quiz .obs-caption').innerText()).includes('Round 2'));
   }
   if(!still){
    for(let i=1;i<10;i++){await q('[data-answer]').click();await q('.quiz [data-next]').click();}
    test('ten rounds',await p.locator('.quiz-log>div').count()===10);
    await q('.quiz [data-next]').click();
    test('restart',await q('[data-answer]').isVisible());
   }
   await go('cycle','.cycle-track input');
   await q('.cycle-track input').press('Home');
   test('aligned cursor',await q('.cycle-timeline output').textContent()==='2015-01');
   test('recession bands',await p.locator('.cycle-slice rect').count()>=6);
   await go('dashboards','.board-preview');
   test('Global dashboard first',(await q('.board-preview').textContent()).includes('ACWI'));
   await q('[data-boards]').click();
   test('nine dashboards in a list',await p.locator('.board-item:visible').count()===9&&await q('.gallery-stage').isHidden());
   test('transparent dashboard rows',await q('.board-item').evaluate(el=>getComputedStyle(el).backgroundColor==='rgba(0, 0, 0, 0)'&&getComputedStyle(el).boxShadow==='none'));
   await q('[data-boards]').click();
   test('chart view replaces list',await p.locator('.board-preview:visible').count()===9&&await q('.board-grid').isHidden());
   await q('[data-boards]').click();
   await tab('Rates');test('rate dashboards',await p.locator('.board-item').count()===2);
   await go('calendar','[data-day]');
   await tab('Fed');
   await q('[aria-label="Calendar month"]').selectOption('2027-03');
   await q('[data-day="2027-03-17"]').click();
   test('day detail',(await q('.time-feature h2').innerText()).includes('projections'));
   await q('[aria-label="Search releases"]').fill('unmatchedXXXX');
   test('no results',await p.locator('.cal-agenda [data-event]').count()===0);
   await go('chart','[data-fx]');
   await tab('5 sessions');await q('[aria-label="Ranking base"]').selectOption('IDR');
   await q('[data-fx=USD]').click();
   test('cross and history',(await q('.daily-story .obs-chart').innerText()).includes('IDR/USD'));
   await go('map','.map-list button');
   await tab('Policy rates');
   await q('[aria-label="Find economy or index"]').fill('Indonesia');
   test('policy and index',/IHSG/.test(await q('.map-read').innerText())&&await p.locator('.map-list button').count()===1);
   await q('[data-zoom="1"]').click();
   test('zoom',(await q('.map-frame svg').getAttribute('viewBox'))!=='0 0 1000 500');
   await go('fed','.orb-opening [data-skip]');
   await p.waitForFunction(()=>{
    const el=document.querySelector('.orb-opening canvas');
    return el?.width>300&&el.getContext('2d').getImageData(el.width/2,el.height/2,1,1).data[3]>0;
   });
   const fingerprint=()=>q('.orb-opening canvas').evaluate(el=>{
    const data=el.getContext('2d').getImageData(el.width/4,el.height/4,el.width/2,8).data;
    return data.reduce((total,n)=>((total*31+n)>>>0),0);
   });
   const first=await fingerprint();
   await p.waitForTimeout(580);
   test('rotation follows reduced motion',still===(await fingerprint()===first));
   await p.emulateMedia({reducedMotion:'reduce'});
   await p.waitForTimeout(90);
   const previous=await fingerprint();
   await q('.orb-opening canvas').press('ArrowRight');
   test('manual rotation available when still',await fingerprint()!==previous);
   await p.emulateMedia({reducedMotion:still?'reduce':'no-preference'});
   await q('[data-skip]').click();await tab('Treasury curve');
   test('treasury tenors',await p.locator('.obs-series .obs-simple').count()>=4);
   await q('[data-fed]').click();
   await q('[data-option="Fed meetings"][aria-pressed="true"]').waitFor();
   test('Fed contracts',await q('.obs[data-desk=predictions]').isVisible());
   test('no CSP violations',await p.evaluate(()=>!window.blocked?.length));
   test('no page errors '+errors.join(', '),!errors.length);
  }finally{await p.close();}
 }
 return {checks};
}
