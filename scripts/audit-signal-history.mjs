// Offline cross-check against source bars without calling the pricing or fee helpers.
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {checkRecords,evaluate,horizons,keys} from '../signal-performance.js';

const [dir,scanFile]=process.argv.slice(2);
const {records,source}=JSON.parse(readFileSync(new URL('../sources/signal-replays.json',import.meta.url)));
const file=name=>readFileSync(name,'utf8');
const hash=s=>createHash('sha256').update(s).digest('hex');
const raw=file(join(dir,'marks','bars.ndjson')),scan=JSON.parse(file(scanFile));
assert.equal(hash(raw),source.marks.digests['bars.ndjson']);
assert.equal(hash(file(scanFile)),source.scan);
checkRecords(records,scan.at);
const prices=new Map(raw.trim().split('\n').map(line=>JSON.parse(line)));
let observations=0,unpriced=0,portfolios=0;
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,`${a} disagrees with ${b}`);
for(const g of scan.groups){
 const list=records.filter(r=>r.market===g.market),dates=g.history.map(x=>x.date);
 for(const r of list){
  const publication=source.sources.find(x=>x.decisionAt===r.stamp);
  assert.ok(publication.stamp*1000<=Date.parse(r.stamp)&&r.stamp.slice(0,10)<r.entry);
  const start=dates.findIndex(d=>d>r.day);
  assert.equal(dates[start],r.entry);
  for(const h of horizons){
   const day=dates[start+h],p=r.points[h];
   assert.equal(p?.exit,day);
   if(!p)continue;
   const base=g.history[start].close;
   near(p.index,100*(g.history[start+h].close-base)/base);
   for(const [j,[ticker]] of r.members.entries()){
    const bars=prices.get(g.market+'-'+ticker)||[];
    const close=d=>bars.find(b=>b[0]===d&&b[4]>0&&b[5]>0&&b[6]>0)?.[5];
    const a=close(r.entry),b=close(day);
    if(!a||!b){assert.equal(p.returns[j],null);unpriced++;}
    else{near(p.returns[j],100*(b-a)/a);observations++;}
   }
  }
 }
 for(const h of horizons)for(const i of [0,1,2])for(const cost of [0,10,100]){
  const {rows}=evaluate(list,i,h,cost);
  for(const row of rows){
   const values=[];
   let until='';
   for(const r of list){
    const p=r.points[h];
    if(!p||r.entry<until)continue;
    until=p.exit;
    const bit=2**keys.indexOf(row.key);
    const gross=p.returns.filter((_,j)=>r.members[j][1+i]&bit);
    if(!gross.length||gross.includes(null)){values.push(null);continue;}
    const proceeds=gross.reduce((sum,v)=>sum+(100+v)*(10000-cost),0);
    const capital=gross.length*100*(10000+cost);
    const value=100*(proceeds-capital)/capital;
    near(row.runs.find(x=>x.record===r).value,value);
    values.push(value-p.index);
    portfolios++;
   }
   if(!values.length||values.includes(null))assert.equal(row.excess,undefined);
   else near(row.excess,values.reduce((a,b)=>a+b,0)/values.length);
  }
 }
}
console.log({observations,unpriced,portfolios});
