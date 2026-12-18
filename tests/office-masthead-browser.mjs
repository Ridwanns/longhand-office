import assert from 'node:assert/strict';

export async function run(original, base='http://127.0.0.1:4175/office/') {
 const p=await original.context().browser().newPage({colorScheme:'dark',reducedMotion:'reduce'});
 const checks=[],errors=[];
 const check=(label,ok)=>{assert.ok(ok,label);checks.push(label)};
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 p.setDefaultTimeout(6000);
 try {
  await p.goto(base+'#quant');
  await p.locator('#automatic-ticker').waitFor();
  await p.evaluate(()=>document.fonts.ready);
  for(const theme of ['dark','light']){
   if(theme==='light')await p.click('#theme-toggle');
   check(theme,await p.locator('html').getAttribute('data-theme')===theme);
   for(const width of [1440,1180,1179,1024,1001,768,390,320]){
    await p.setViewportSize({width,height:880});
    const tag=theme+' '+width;
    check(tag+' fits',await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    check(tag+' search name',await p.locator('#office-search').and(p.getByRole('button',{name:/Find a page/i})).isVisible());
    await p.click('#office-search');
    await p.locator('#page-finder-input').waitFor();
    await p.keyboard.press('Escape');
    if(width<=1000)await p.click('#office-menu');
    const links=p.locator('#office-navigation :is(.office-primary,.office-secondary)>a:visible');
    check(tag+' links',await links.count()===(width<=1000?7:6));
    check(tag+' active',await links.and(p.locator('[aria-current]')).textContent()==='Research Lab');
    if(width<=1000)await p.keyboard.press('Escape');
   }
  }
  assert.deepEqual(errors,[]);
  return {checks};
 } finally {await p.close()}
}
