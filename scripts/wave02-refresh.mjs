// Ignore this dispatch coordinator only. Actual publications still block duplicates.
// Dry run by default. No credentials or market data are written locally.
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
const repo='Ridwanns/longhand-office';
const branch='codex/wave02-pages';
const revision='84b6cfaa7f622a082c10badcb41eca652de5966a';
const originalMain='5d8e28f425fac83bfbb911a4983acfeacbcbe94b';
const gh=(...args)=>execFileSync('gh',args,{encoding:'utf8',windowsHide:true}).trim();
const api=path=>JSON.parse(gh('api','repos/'+repo+'/'+path));
const runs=workflow=>api('actions/workflows/'+workflow+'/runs?per_page=30').workflow_runs;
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
 const result=nextRefresh({pages:runs('pages.yml'),prices:runs('prices.yml').filter(r=>String(r.id)!==process.env.GITHUB_RUN_ID),available:artifactAvailable,now:Date.now()});
 console.log(result);
 if(result==='hold')throw Error('No verified artifact. Investigate the previous release failure.');
 if(process.argv.includes('--dispatch')&&['pages.yml','prices.yml'].includes(result)){
  console.log(gh('workflow','run',result,'--repo',repo,'--ref',branch));
 }
}
