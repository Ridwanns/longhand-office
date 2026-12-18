import test from 'node:test';
import assert from 'node:assert/strict';
import {project,MAP_NODES,arcPath,arcPeak,tileBars,tileBarsSvg,sessionMatrix,consoleMapMarkup} from '../overview-console.js';

const day=i=>new Date(Date.UTC(2026,0,1+i)).toISOString().slice(0,10);
const series=values=>values.map((close,i)=>({date:day(i),close}));

test('the projection centres the Pacific: Greenwich at the edges, the antimeridian in the middle', () => {
 assert.deepEqual(project(180,0),{x:500,y:250});
 assert.equal(project(0,0).x,0);
 assert.equal(project(0,90).y,0);
 assert.ok(MAP_NODES.IDN.x<MAP_NODES.USA.x,'Jakarta sits left of New York');
 assert.ok(MAP_NODES.IDN.y>MAP_NODES.USA.y,'Jakarta is south of New York');
});

test('the arc peaks halfway between its ends, above both nodes', () => {
 const a={x:100,y:300},b={x:700,y:200},peak=arcPeak(a,b,100);
 assert.equal(peak.x,400);assert.equal(peak.y,(300+2*100+200)/4);
 assert.ok(peak.y<b.y);
 assert.equal(arcPath(a,b,100),'M100 300 Q400.0 100.0 700 200');
});

test('headline tile bars keep the last 32 closes and mark rising and falling sessions', () => {
 const rows=series(Array.from({length:40},(_,i)=>100+(i%2?1:-1)*i));
 const bars=tileBars(rows);
 assert.equal(bars.bars.length,32);
 assert.equal(bars.last.date,rows.at(-1).date);
 assert.equal(bars.bars[0].up,null);
 assert.ok(bars.bars.every(b=>b.h>=0.18&&b.h<=1));
 assert.equal(bars.bars[1].up,bars.bars[1].close>=bars.bars[0].close);
 assert.equal((tileBarsSvg(bars).match(/<rect /g)||[]).length,32);
 assert.equal(tileBars(series([5])),null);
 assert.ok(!tileBarsSvg(bars).includes('style='),'no inline styles under the Pages CSP');
});

test('the session matrix counts each close against the one before it', () => {
 const m=sessionMatrix(series([100,101,100,100,103,99]),64);
 assert.equal(m.cells.length,5);assert.equal(m.complete,false);
 assert.deepEqual([m.up,m.down,m.flat],[2,2,1]);
 assert.equal(m.best.date,day(4));assert.equal(m.worst.date,day(5));
 assert.ok(Math.abs(m.best.move-3)<1e-9);
 const full=sessionMatrix(series(Array.from({length:80},(_,i)=>100+i)),64);
 assert.equal(full.cells.length,64);assert.equal(full.complete,true);assert.equal(full.up,64);
 assert.equal(full.first.date,day(16));
 assert.equal(sessionMatrix([]),null);
});

test('rejected rows never reach the console figures', () => {
 const m=sessionMatrix([{date:'2026-01-01',close:100},{date:'bad',close:120},{date:'2026-01-02',close:-1},{date:'2026-01-03',close:110}]);
 assert.equal(m.cells.length,1);assert.ok(Math.abs(m.cells[0].move-10)<1e-9);
});

test('the map markup has no inline styles and draws the land twice for the Pacific view', () => {
 const svg=consoleMapMarkup();
 assert.ok(!svg.includes('style='));
 assert.equal((svg.match(/<use href="#cc-world"/g)||[]).length,2);
 assert.ok(svg.includes('data-global-dots')&&!svg.includes('cc-node-tag')&&!svg.includes('cc-arc-chip'));
 assert.ok(svg.includes('id="cc-land-USA"')&&svg.includes('id="cc-land-IDN"'));
 assert.ok(!svg.includes('fill="url(#cc-dot-hi)"'),'no economy is highlighted until selected');
});

test('Global nodes require a dated, sourced GDP reading and known geometry',async()=>{
 const {coverageNodes,MAP_VIEW}=await import('../overview-console.js');
 const gdp={v:0,per:'2024-Q1',src:'TEST ONLY'};
 const nodes=coverageNodes({USA:{name:'US',gdp},IDN:{name:'Indonesia',gdp:{...gdp,v:null}},JPN:{name:'Japan',gdp:{...gdp,per:''}},GBR:{name:'UK',gdp:{...gdp,src:''}},XYZ:{name:'Unknown',gdp}});
 assert.deepEqual(nodes.map(n=>n.id),['USA']);
 assert.equal(nodes[0].gdp.v,0);
 assert.ok(nodes[0].x>650&&nodes[0].x<800,'Continental US, not an offshore island');
 assert.ok(nodes[0].x>=MAP_VIEW.x&&nodes[0].x<=MAP_VIEW.x+MAP_VIEW.w);
});
