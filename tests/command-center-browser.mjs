export async function run(original,base='http://127.0.0.1:4175/office/'){
 const browser=original.context().browser(),context=await browser.newContext({viewport:{width:1440,height:1100},reducedMotion:'reduce'}),p=await context.newPage(),checks=[],errors=[];p.on('pageerror',e=>errors.push(e.message));
 const check=(name,ok)=>{if(!ok)throw Error(name+' '+JSON.stringify(errors));checks.push({name,passed:true});};
 const ready=async()=>{
  await p.locator('.command-center').waitFor();
  const chart=p.locator('[data-command-comparison] svg'),toggle=p.locator('[data-archive-toggle]');
  await p.locator('[data-command-comparison] svg:visible, [data-archive-toggle]:visible, [data-command-comparison] .command-empty:visible').first().waitFor();
  if(await toggle.isVisible()){
   check('Archive starts closed and dated',await chart.count()===0&&await p.locator('.comparison-archive').innerText().then(t=>/Unavailable.*through \d{1,2}\s[A-Za-z]+\s\d{4}/.test(t)));
   await toggle.click();
   await chart.waitFor();
   await toggle.click();
   check('Hiding history clears prices',await chart.count()===0);
   await toggle.focus();await p.keyboard.press('Enter');
   check('Keyboard opens historical comparison',await toggle.getAttribute('aria-expanded')==='true');
  }
  await chart.waitFor();
  await p.locator('[data-command-regime] .command-regime-reading').waitFor();
 };
 async function portfolio(name,currency,cash,real=true){await p.goto(base+(real?'#portfolios/real':'#portfolios'));await p.getByRole('button',{name:real?'＋ Create real portfolio':'＋ Create paper portfolio',exact:true}).click();await p.locator('#record-form [name=name]').fill(name);await p.locator('#record-form [name=currency]').selectOption(currency);await p.locator('#record-form [name=openingCash]').fill(cash);await p.locator('#record-form [type=submit]').click();await p.locator('#editor').waitFor({state:'hidden'});}
 try{
  // Below the cover, panels are laid out as they approach the viewport.
  const visit=async selector=>{
   await p.locator(selector).first().scrollIntoViewIfNeeded();
   await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
  };
  await p.goto(base+'#overview');await ready();await visit('.cc-hero');
  check('Overview and its desk open without a password gate',await p.locator('.lh-horizon').isVisible()&&await p.locator('#secure-gate').count()===0&&await p.locator('[data-desk-headline]').innerText().then(t=>t==='Global macro'));
  check('New workspace starts in dark mode',await p.locator('html').getAttribute('data-theme')==='dark');
  await p.locator('#theme-toggle').click();
  check('Light mode is still available',await p.locator('html').getAttribute('data-theme')==='light');
  await visit('.desk-feature');
  check('Market schedule shows four rows with a sparkline per available market and a dated market focus',await p.locator('.desk-table tbody tr').count()===4&&await p.locator('.desk-spark').count()>=1&&await p.locator('[data-desk-dek]').innerText().then(t=>/\d{1,2} [A-Za-z]+ \d{4}/.test(t)&&t.includes('1D')));
  check('Featured chart plots published closes with a high and a low mark',await p.locator('.desk-feature-plot .desk-line').count()===1&&await p.locator('.desk-feature-plot .desk-mark').count()===2);
  const before2=await p.locator('[data-desk-feature-name]').innerText();await p.locator('.desk-spark').last().click();check('Choosing a market in the schedule features it',await p.locator('[data-desk-feature-name]').innerText()!==before2);
  check('Overview shortcuts link to all four workspaces',await p.locator('.desk-callout').count()===4&&await p.locator('.desk-callout[href="#records"]').count()===1);
  check('Four actual market instruments and dated source context load',await p.locator('.command-market-card').count()===4&&await p.locator('.command-market-card time').count()===4&&await p.locator('.command-context-row time').count()===1);
  await visit('.command-portfolio');
  check('No empty account invents NAV or risk',await p.locator('[data-command-summary]').innerText().then(t=>t.includes('No Real records')&&!t.includes('Not calculated')&&!t.includes('NAV')));
  await visit('.command-markets');
  check('Comparison uses actual matching source dates and price-return labels',await p.locator('[data-command-comparison]').innerText().then(t=>t.includes('no currency conversion')&&t.includes('excludes income')));
  check('Price paths use compact percent axes and directly labelled endpoints',await p.locator('.command-price-line').count()===4&&await p.locator('.command-end-label').count()===4&&await p.locator('.command-price-chart').evaluate(e=>e.querySelector('svg').getBoundingClientRect().height<=310&&[...e.querySelectorAll('.command-end-label')].every(t=>t.textContent.endsWith('%')&&parseFloat(getComputedStyle(t).fontSize)<=11)));
  await visit('.cc-rates');
  check('Treasury card shows five actual tenors, a dated observation and basis-point spread',await p.locator('.desk-curve circle').count()===5&&await p.locator('.desk-curve .desk-tenor').count()===5&&await p.locator('[data-desk-spread]').innerText().then(t=>/bp$/.test(t))&&await p.locator('[data-desk-ust-date]').innerText().then(t=>/\d{4}$/.test(t)));
  await visit('.command-markets');
  check('Chart legend colours work under the published CSP without inline styles',await p.locator('.command-period-returns').evaluate(e=>[...e.querySelectorAll('i')].every(i=>getComputedStyle(i).backgroundColor!=='rgba(0, 0, 0, 0)')&&!e.querySelector('[style]')));
  check('Chart inspection is immediately available without opening a disclosure',await p.locator('[data-command-scrub]').isVisible());
  await p.locator('[data-command-scrub]').evaluate(e=>{e.value=e.max;e.dispatchEvent(new Event('input',{bubbles:true}));});
  check('Date scrubber reads actual aligned numerical series with a visible crosshair',await p.locator('[data-command-readout]').innerText().then(t=>t.includes('IHSG:')&&t.includes('Gold futures:'))&&await p.locator('.plot-crosshair').getAttribute('visibility')==='visible');
  await p.locator('[data-command-scrub]').evaluate(e=>{e.value='0';e.dispatchEvent(new Event('input',{bubbles:true}));});
  check('Every series starts at exactly zero percent on its shared base date',await p.locator('[data-command-readout] b').allTextContents().then(values=>values.length===4&&values.every(v=>v==='0.00%')));
  check('The inspected date labels both the slider and the visible legend',await p.locator('[data-inspected-date]').evaluate(t=>!!t.dateTime&&t.textContent===document.querySelector('[data-command-scrub]').getAttribute('aria-valuetext')));
  check('The Treasury 10Y quote is not repeated below the market comparison',await p.locator('.command-context-row').innerText().then(t=>!t.includes('Treasury')));
  const before=await p.locator('.command-period-returns').innerText();await p.locator('[data-command-range="30"]').click();check('Time-range control recomputes the plotted source comparison',await p.locator('.command-period-returns').innerText()!==before);
  await visit('.cc-regime');
  const usa=p.locator('[data-command-economy="USA"]'),regime=p.locator('[data-command-regime]');
  check('Global overview starts with the US regime',await usa.getAttribute('aria-pressed')==='true');
  const initial=await regime.innerText();
  await p.locator('[data-command-economy="IDN"]').click();
  const idn=await regime.innerText();await usa.click();
  check('Economy selector changes the computed matched regime',initial!==idn&&await regime.innerText()===initial&&await usa.getAttribute('aria-pressed')==='true');
  await portfolio('TEST ONLY REAL USD','USD','1000');await portfolio('TEST ONLY PAPER USD','USD','500',false);await portfolio('TEST ONLY REAL IDR','IDR','200000');await p.goto(base+'#overview');await ready();
  await visit('.command-portfolio');
  await p.locator('[data-command-currency]').selectOption('USD');check('Real NAV excludes Paper cash and other currencies',await p.locator('.command-kpis article').first().innerText().then(t=>t.includes('1,000.00')&&!t.includes('1,500')));
  await p.locator('[data-command-mode="paper"]').click();check('Paper view uses its separate recorded NAV',await p.locator('.command-kpis article').first().innerText().then(t=>t.includes('500.00')&&!t.includes('1,000')));
  await p.locator('[data-command-mode="real"]').click();await p.locator('[data-command-currency]').selectOption('IDR');check('Currency selector keeps IDR nominal amounts separate',await p.locator('.command-kpis article').first().innerText().then(t=>t.includes('200,000.00')&&t.includes('IDR')));
  for(const width of [1440,1024,768,390,320]){await p.setViewportSize({width,height:1100});await p.locator('[data-command-range="90"]').click();check('Command Center fits '+width+'px without page overflow',await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
  await p.setViewportSize({width:1440,height:1100});await p.locator('[data-command-range="90"]').click();await p.screenshot({path:'validation/command-center-desktop.png',fullPage:true});
  await p.locator('#theme-toggle').click();check('Command Center supports existing dark theme',await p.locator('html').getAttribute('data-theme')==='dark');await p.screenshot({path:'validation/command-center-dark.png',fullPage:true});await p.locator('#theme-toggle').click();await p.setViewportSize({width:390,height:900});await p.screenshot({path:'validation/command-center-mobile.png',fullPage:true});
  await p.goto(base+'#about');await p.locator('.command-about .about-constellation svg').waitFor();check('About keeps its heading and shows a constellation instead of the courtyard',await p.locator('.command-about h1').innerText()==='A place to think. A space to compound.'&&await p.locator('.command-about .about-constellation svg').count()===1&&await p.locator('.command-about .architecture, .command-about .office-room, .command-about .room-label').count()===0);await p.getByRole('link',{name:'Return to Command Center'}).click();await ready();check('Leaving and returning to overview remounts without duplicate dashboards',await p.locator('.command-center').count()===1);
  check('No unexpected browser errors',errors.length===0);return {checks,errors};
 }finally{await context.close();}
}

