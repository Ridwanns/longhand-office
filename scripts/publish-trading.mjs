// Explicit opt-in on one publishing machine. The data ref has no application
// ancestors, user identity, user index, or access to the main checkout's files.
import {execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync,readFileSync,existsSync,mkdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {exportMarket} from './trading-public.mjs';

const target='https://github.com/Ridwanns/longhand-office.git';
const ref='refs/heads/codex/trading-data';
export function publish(dir){
 dir=resolve(dir);
 const repo=resolve('.tools/market-publisher.git');
 mkdirSync(repo,{recursive:true});
 const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!/^GIT_/i.test(k)));
 env.GIT_TERMINAL_PROMPT='0';
 const git=(...args)=>execFileSync('git',args,{cwd:dir,env,encoding:'utf8',timeout:900000}).trim();
 git('init','--bare','-q',repo);
 const run=(...args)=>git('--git-dir='+repo,'--work-tree='+dir,'-c','core.autocrlf=false','-c','core.hooksPath='+join(repo,'disabled'),...args);
 const head=run('ls-remote',target,ref).split(/\s/)[0];
 const feed=JSON.parse(readFileSync(join(dir,'screener.json')));
 const index=JSON.parse(readFileSync(join(dir,'index.json')));
 if(feed.rows.length<7000||Object.keys(index).length<6500)throw Error('Incomplete market release');
 if(head){
  if(!/^[a-f0-9]{40}$/.test(head))throw Error('Invalid market revision');
  run('fetch','--no-tags','--depth=1',target,ref);
  const old=JSON.parse(execFileSync('git',['--git-dir='+repo,'show',head+':screener.json'],{cwd:dir,env,encoding:'utf8',maxBuffer:64000000}));
  if(old.protocol!==feed.protocol||old.saved>feed.saved||old.published>feed.published||
   ['US','IDX'].some(k=>old.dates[k]>feed.dates[k]))throw Error('Market feed regression');
 }
 run('read-tree','--empty');
 const files=['index.json','screener.json','forward.json','leaderboard.json'];
 for(const id of Object.keys(index)){
  if(!/^(US|IDX)-[A-Z0-9][A-Z0-9.-]{0,13}$/.test(id))throw Error('Invalid session key');
  files.push('bars/'+id+'.json');
 }
 for(let i=0;i<files.length;i+=300)run('add','-f','--',...files.slice(i,i+300));
 const tree=run('write-tree');
 if(head&&run('rev-parse',head+'^{tree}')===tree)return;
 const commit=run('-c','user.name=Market publisher','-c','user.email=market@users.noreply.github.com',
  'commit-tree',tree,...(head?['-p',head]:[]),'-m','Refresh completed market observations');
 run('update-ref','refs/heads/snapshot',commit);
 run('push',target,commit+':'+ref);
 if(!run('ls-remote',target,ref).startsWith(commit))throw Error('Unverified market revision');
 console.log('Market release',commit);
 return commit;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 if(!existsSync('.tools/enable-market-publication'))throw Error('Local market publisher disabled');
 const dir=mkdtempSync(join(tmpdir(),'longhand-market-'));
 try{
  exportMarket('dist/office/data',dir);
  if(publish(dir)){
   try{
    execFileSync('gh',['workflow','run','pages.yml','--repo','Ridwanns/longhand-office','--ref','main','-f','interface_only=true'],{timeout:30000});
   }catch{console.warn('Immediate deployment unavailable. Scheduled Pages build will pick up the market release.')}
  }
 }
 finally{rmSync(dir,{recursive:true,force:true})}
}
