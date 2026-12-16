// Import from a Playwright runner with an isolated Chromium browser.
// This measures callback cadence, not a physical panel's refresh rate.
export async function profileMotion(browser,base,{width=390,height=844,dpr=2,cpu=1,ms=1250}={}){
 const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:dpr,
  isMobile:width<800,hasTouch:width<800,reducedMotion:'no-preference',colorScheme:'dark'});
 try{
  if(cpu!==1){
   const session=await page.context().newCDPSession(page);
   await session.send('Emulation.setCPUThrottlingRate',{rate:cpu});
  }
  await page.addInitScript(()=>{
   const clear=CanvasRenderingContext2D.prototype.clearRect;
   window.skyDraws=0;
   CanvasRenderingContext2D.prototype.clearRect=function(...args){
    if(this.canvas.id==='office-sky')window.skyDraws++;
    return clear.apply(this,args);
   };
  });
  const rooms={macro:'#countries .ctry',markets:'.mk-row',quant:'#automatic-ticker',portfolios:'.pgroups',records:'#coverage .tally',overview:'.cc-matrix-grid'};
  await page.goto(base+'#overview');
  await page.waitForSelector(rooms.overview);
  await page.waitForTimeout(800);
  const samples=[];
  for(const [route,selector] of Object.entries(rooms)){
   for(const phase of ['switch','scroll']){
    const result=await page.evaluate(({route,phase,ms})=>new Promise(resolve=>{
     let start,last,travel=0,reached=0;
     const gaps=[],initial=window.skyDraws;
     const tasks=PerformanceObserver.supportedEntryTypes.includes('longtask')?[]:null;
     const observer=tasks&&new PerformanceObserver(list=>tasks.push(...list.getEntries()));
     function sample(now){
      if(start===undefined){
       start=now;
       observer?.observe({type:'longtask'});
       if(phase==='switch')location.hash=route;
       else travel=Math.min(900,document.documentElement.scrollHeight-innerHeight);
      }else gaps.push(now-last);
      last=now;
      const t=Math.min(1,(now-start)/ms);
      if(phase==='scroll'){
       reached=Math.max(reached,scrollY);
       scrollTo({top:Math.round(travel*(1-Math.cos(2*Math.PI*t))/2),behavior:'instant'});
      }
      if(t<1)return requestAnimationFrame(sample);
      if(observer){
       tasks.push(...observer.takeRecords());
       observer.disconnect();
      }
      resolve({route,phase,travel,reached,gaps,draws:window.skyDraws-initial,
       longTasksMs:tasks?.map(task=>task.duration)??null});
     }
     requestAnimationFrame(sample);
    }),{route,phase,ms});
    if(phase==='scroll'&&result.travel<=0)continue;
    if(result.travel&&result.reached<.8*result.travel)throw Error('Scroll incomplete in '+route);
    samples.push(result);
    if(phase==='switch'){
     await page.waitForSelector(selector);
     await page.waitForTimeout(350);
    }
   }
  }
  const stats=rows=>{
   const gaps=rows.flatMap(r=>r.gaps).sort((a,b)=>a-b);
   return {skyHz:+(1000*rows.reduce((s,r)=>s+r.draws,0)/gaps.reduce((a,b)=>a+b,0)).toFixed(1),fps:+(1000*gaps.length/gaps.reduce((a,b)=>a+b,0)).toFixed(1),
    p95:+gaps[Math.ceil(gaps.length*.95)-1].toFixed(1),max:+gaps.at(-1).toFixed(1),
    over50:gaps.filter(t=>t>50.5).length};
  };
  return {width,height,dpr,cpu,ms,scroll:stats(samples.filter(s=>s.phase==='scroll')),
   switch:stats(samples.filter(s=>s.phase==='switch')),
   rooms:samples.map(({route,phase,travel,reached,gaps,draws,longTasksMs})=>({route,phase,travel,reached,longTasksMs,...stats([{gaps,draws}])}))};
 }finally{await page.close()}
}
