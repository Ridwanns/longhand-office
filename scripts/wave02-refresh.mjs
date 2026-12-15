// Ignore this dispatch coordinator only. Actual publications still block duplicates.
// Dry run by default. No credentials or market data are written locally.
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
const repo='Ridwanns/longhand-office';
const branch='codex/wave02-pages';
const revision='bdd76d96756a1ba7bf3dcf3705bb2f23f3473721';
const originalMain='5d8e28f425fac83bfbb911a4983acfeacbcbe94b';
const gh=(...args)=>execFileSync('gh',args,{encoding:'utf8',windowsHide:true}).trim();
const api=path=>JSON.parse(gh('api','repos/'+repo+'/'+path));
const clock='codex/wave02-clock';
const runs=workflow=>api('actions/workflows/'+workflow+'/runs?per_page=60').workflow_runs
 .filter(r=>r.head_branch!==clock);
// Require independent evidence of elapsed time even if the environment timer is removed.
export function assertCycle(run,sha,now){
 if(run.head_branch!==clock||run.head_sha!==sha||run.event!=='workflow_dispatch'||run.run_attempt!==1)
  throw Error('Unexpected clock revision, trigger or rerun.');
 if(run.actor?.login==='Ridwanns')return;
 const elapsed=now-Date.parse(run.created_at);
 if(run.actor?.login!=='github-actions[bot]'||!Number.isFinite(elapsed)||elapsed<29*60000)
  throw Error('Clock stopped: check the 30-minute GitHub environment timer.');
}
const artifactAvailable=id=>api('actions/runs/'+id+'/artifacts').artifacts.some(a=>a.name==='github-pages'&&!a.expired);

export function nextRefresh({pages,prices,available,now}){
 if([...pages,...prices].some(r=>r.status!=='completed'))return 'busy';
 const ours=r=>r.head_branch===branch&&r.head_sha===revision;
 const verified=r=>ours(r)&&r.conclusion==='success';
 const newest=pages.find(verified);
 const age=r=>(now-Date.parse(r.updated_at))/60000;
 // Avoid a tight retry loop when the provider or a validation step fails.
 const attempted=pages.find(ours);
 const blocked=attempted&&attempted.conclusion!=='success'&&age(attempted)<180;
 if(!blocked&&(!newest||age(newest)>=360))return 'pages.yml';
 const site=[...pages,...prices].filter(verified).sort((a,b)=>b.id-a.id).find(r=>available(r.id));
 if(!site)return blocked?'hold':'pages.yml';
 return age(site)>=25?'prices.yml':'current';
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const current=ref=>api('commits/'+encodeURIComponent(ref)).sha;
 if(current(branch)!==revision||current('main')!==originalMain)throw Error('Release changed. Stop and review the new publication owner.');
 if(process.argv.includes('--next')){
  const id=process.env.GITHUB_RUN_ID;
  if(!/^\d+$/.test(id)||process.env.GITHUB_REPOSITORY!==repo||process.env.GITHUB_SHA!==current(clock))
   throw Error('Only the current cloud coordinator may continue.');
  assertCycle(api('actions/runs/'+id),process.env.GITHUB_SHA,Date.now());
  // One successor only, serialized by GitHub. Never retry a possibly accepted POST.
  console.log(gh('workflow','run','prices.yml','--repo',repo,'--ref',clock));
  process.exit(0);
 }
 const result=nextRefresh({pages:runs('pages.yml'),prices:runs('prices.yml'),available:artifactAvailable,now:Date.now()});
 console.log(result);
 if(result==='hold')throw Error('No verified artifact. Investigate the previous release failure.');
 if(process.argv.includes('--dispatch')&&['pages.yml','prices.yml'].includes(result)){
  console.log(gh('workflow','run',result,'--repo',repo,'--ref',branch));
 }
}
