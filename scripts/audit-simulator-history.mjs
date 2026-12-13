// Offline diagnostic. Reuse production eligibility checks, never write to the publication.
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {simulationHistory,historyBars,advance,paperAccount,barIssue} from '../simulator-math.js';

const reviewed=process.argv.includes('--reviewed');
const root=resolve(process.argv.slice(2).find(s=>s!=='--reviewed')||'.pages-data');
const load=async file=>JSON.parse(await readFile(resolve(root,file),'utf8'));
const manifest=await load('manifest.json');
if(manifest.format!=='longhand-public-market-data'||!manifest.histories?.length)throw Error('Missing public histories');
const report={reviewed,short:[],reviews:[],noFillAtLast:[],publishedAt:manifest.publishedAt,total:manifest.histories.length,accepted:{US:0,IDX:0},rejected:[]};
for(const entry of manifest.histories){
 const {ticker,market,file,modelCutoff}=entry;
 if(!/^history\/(US|IDX)-[A-Z]{1,6}(-[A-Z])?\.json$/.test(file)||file!==`history/${market}-${ticker}.json`)throw Error('Invalid manifest history path');
 const source=await load(file);
 let bars;
 try{
  if(reviewed){
   const result=simulationHistory(entry,source);
   bars=result.bars;
   if(result.short)report.short.push({market,ticker,sessions:bars.length});
   if(result.reviews.length)report.reviews.push({market,ticker,events:result.reviews});
  }else bars=historyBars(entry,source);
 }
 catch(error){
  if(!error.message.startsWith('Unavailable'))throw error;
  const rows=source.rows.filter(b=>b.complete===true&&(!modelCutoff||b.date<=modelCutoff));
  const failures=[];
  for(const [i,b] of rows.entries()){
   const {date,open,high,low,rawClose}=b;
   const issue=barIssue(b,rows[i-1]);
   if(issue)failures.push({date,issue,open,high,low,rawClose});
  }
  report.rejected.push({market,ticker,modelCutoff,completed:rows.length,last:rows.at(-1)?.date,reason:error.message,failures});
  continue;
 }
 // A one-share fill is an integration check, with explicit simulated cash and no fees.
 const last=bars.at(-1);
 const result=advance(paperAccount(last.open,0),bars.at(-2),last,{side:'Buy',type:'Market',qty:1});
 if(!(last.volume>0)){
  if(result.event.fill!=null||result.account.shares!==0||result.account.cash!==last.open)throw Error('Invalid zero-volume fill for '+file);
  report.noFillAtLast.push(file);
 }else if(result.event.fill!==last.open||result.account.cash!==0||result.account.equity!==last.rawClose)throw Error('Open or mark mismatch for '+file);
 report.accepted[market]++;
}
console.log(JSON.stringify(report,null,2));
