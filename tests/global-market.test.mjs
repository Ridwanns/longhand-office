import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fundBars,funds,commonReturns} from '../global-markets.js';
import {quadGroups} from '../office-stories.js';
import {chapters} from '../office-portal.js';

test('The world ETF is first, with no duplicates or invalid ticker paths',()=>{
 assert.equal(funds[0][0],'ACWI');
 assert.equal(new Set(funds.map(([id])=>id)).size,funds.length);
 assert.ok(funds.every(([id])=>/^[A-Z]{1,5}$/.test(id)));
});
test('Regional candles require the matching instrument and complete, ordered raw bars',()=>{
 const bar={open:2,rawClose:3,low:1,high:4,complete:true};
 const rows=[{...bar,date:'2026-01-05'},{...bar,date:'2026-01-06'}];
 const metadata={ticker:'ACWI',currency:'USD',market:'US'};
 const input={metadata,rows};
 assert.deepEqual(fundBars(input,'ACWI'),rows);
 assert.deepEqual(fundBars(input,'INDA'),[]);
 assert.deepEqual(fundBars({...input,metadata:{...metadata,currency:'EUR'}},'ACWI'),[]);
 assert.deepEqual(fundBars({...input,rows:rows.toReversed()},'ACWI'),[]);
 for(const patch of [{complete:false},{high:2},{low:4},{rawClose:null}]){
  assert.deepEqual(fundBars({...input,rows:[...rows,{...bar,date:'2026-01-07',...patch}]},'ACWI'),rows);
 }
});
test('Quad groups follow the reviewed cycle data, retain observations on the axes and respect each year',()=>{
 const latest={quad:1,gdp:{ch:.18},cpi:{ch:-.05},note:'Distinct periods'};
 const cycles={IDN:{name:'Indonesia',latest:{...latest,quad:4}},USA:{name:'United States',latest:{missing:'CPI'}},AAA:{name:'Example',latest:{...latest,quad:null}}};
 const macro={cycle:{latest,annual:[[2024,-1,1,3]]}};
 const report=quadGroups(cycles,macro);
 assert.deepEqual(report.map(a=>a.length),[2,1,0,0,0]);
 assert.equal(report[1][0].period,latest.note);
 assert.deepEqual(quadGroups(cycles,macro,2024).map(a=>a.length),[2,0,0,1,0]);
 assert.equal(quadGroups(cycles,macro,2023)[0].length,3);
});
test('Chapter links include the global desk, library, portfolio and local data terminals',()=>{
 const routes=Object.values(chapters).flat().map(([,url])=>url);
 for(const route of ['markets','market/map','market/signals','market/managers','market/ships','market/predictions','library','macro','quant','portfolios','records'])assert.ok(routes.includes(route),route);
 assert.ok(routes.every(url=>/^[a-z0-9/-]+$/.test(url)));
});

import {equitySession,treemap} from '../equity-map.js';
test('Heatmap uses one date, USD listings, and one share class per issuer name',()=>{
 const stock={market:'US',currency:'USD',marketDate:'2026-12-28',symbol:'A',name:'Example',price:2,marketCap:10,change:{percent:-1}};
 const quotes=[{}, {marketDate:'2026-12-25',name:'Stale'}, {market:'IDX',currency:'IDR',name:'Not USD'},
  {name:'No close',change:null},{marketCap:0,name:'Missing'},{symbol:'B',name:'Example ',marketCap:11}].map(row=>({quote:{...stock,...row}}));
 assert.deepEqual(equitySession({quotes}),{date:stock.marketDate,leaders:[{name:'Example ',symbol:'B',marketCap:11,price:2,move:-1}]});
 assert.deepEqual(equitySession(null).leaders,[]);
});
test('Reflow keeps heatmap tiles in bounds, disjoint and proportional to capitalization',()=>{
 const sizes=[96,41,28,28,11,10,8,5,4,4,3,2,1];
 for(const [width,height] of [[320,630],[1436,750]]){
  const tiles=treemap(sizes,width,height);
  assert.equal(tiles.length,sizes.length);
  tiles.forEach(({x,y,w,h},i)=>{
   assert.ok(x>=0&&y>=0&&x+w<=width+1e-6&&y+h<=height+1e-6);
   assert.ok(Math.abs(w*h/(width*height)-sizes[i]/sizes.reduce((a,b)=>a+b,0))<1e-9);
   for(const t of tiles.slice(0,i))assert.ok(x+w<=t.x+1e-6||y+h<=t.y+1e-6||x>=t.x+t.w-1e-6||y>=t.y+t.h-1e-6);
  });
 }
 assert.deepEqual(treemap([0,5],320,520),[]);
});

import {directory,completeBars} from '../market-directory.js';
import {readdir,readFile} from 'node:fs/promises';

test('Market directory keeps quoted instruments distinct by venue and enforces the ticker and currency',()=>{
 const q={market:'IDX',symbol:'BBCA',currency:'IDR',price:3210,marketDate:'2026-08-03'};
 const usd={...q,market:'US',currency:'USD'};
 assert.deepEqual(directory({quotes:{
  'idx:BBCA':{quote:q},'us:BBCA':{quote:usd},'idx:BAD':{quote:q},
  'us:AAA':{quote:{...q,market:'US',symbol:'AAA'}},'us:MISSING':{error:'no data'},
  'us:../A':{quote:{...usd,symbol:'../A'}},'us:AB':{quote:{...usd,symbol:'AB',price:null}}
 }}),[q,usd]);
});
test('IDX bars validate identity and never pad a short history',()=>{
 const metadata={market:'IDX',currency:'IDR',ticker:'BBCA'};
 const rows=[{date:'2026-08-03',open:2030,high:2200,low:2000,rawClose:2090,complete:true}];
 assert.deepEqual(completeBars({metadata,rows},'BBCA','IDX'),rows);
 assert.deepEqual(completeBars({metadata,rows},'BBCA','US'),[]);
 assert.deepEqual(completeBars({metadata,rows},'BBRI','IDX'),[]);
});
test('Office labels and generated link decorations omit the diagonal arrow',async()=>{
 const root=new URL('../',import.meta.url);
 for(const path of [...await readdir(root),'pages/index.html','pages/preview.js','design/preview/records.js','design/preview/research.js']){
  if(/\.(?:css|html|js)$/.test(path))assert.doesNotMatch(await readFile(new URL(path,root),'utf8'),/↗|&#8599;|&#x2197;|\\(?:u)?2197|&nearr;/i,path);
 }
});

test('Return comparisons start at the first common close within the chosen window',()=>{
 const rows=prices=>prices.map((rawClose,i)=>({rawClose,date:String(i)}));
 const stock=rows([8,11,20,30,10]),benchmark=rows([5,0,10,null,25]);
 assert.deepEqual(commonReturns(stock,benchmark,4),[
  {date:'2',left:0,right:0},{date:'4',left:-50,right:150}
 ]);
 assert.deepEqual(commonReturns(stock,[],2),[]);
 assert.deepEqual(commonReturns(stock,benchmark,2),[{date:'4',left:0,right:0}]);
});
