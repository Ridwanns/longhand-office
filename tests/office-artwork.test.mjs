import test from 'node:test';
import assert from 'node:assert/strict';
import {publicationAtlas} from '../sheet-skin.js';
import {WORKSPACE_PAGES} from '../workspace-navigation.js';
import {chapters} from '../office-portal.js';
import {reportPositions} from '../constellations.js';

test('Every chapter entry has a workspace destination including ships and predictions',()=>{
 const found=new Set();
 for(const entries of Object.values(chapters)){
  const labels=new Set();
  for(const [name,path] of entries){
   assert.ok(!labels.has(name),name);
   labels.add(name);
   const page=WORKSPACE_PAGES.find(p=>p.route==='#'+path);
   assert.ok(page,path);
   found.add(page.id);
  }
 }
 assert.ok(found.size>=26);
 assert.ok(found.has('desk-ships')&&found.has('desk-predictions'));
});

test('Report stars stay separated and stable when another report is added',()=>{
 const positions=reportPositions(30);
 assert.deepEqual(positions.slice(0,29),reportPositions(29));
 positions.forEach(([x,y],i)=>{
  assert.ok(Math.hypot(x,y)<44);
  for(const [u,v] of positions.slice(0,i))assert.ok(Math.hypot(u-x,v-y)>9);
 });
});

test('Publication points match only the supplied reports, with dates and escaped text',()=>{
 const url=r=>'https://example.org/'+r.id;
 const date=x=>x;
 assert.equal(publicationAtlas([],url,date),'');
 const result=publicationAtlas([{id:'a',title:'<img> "test"',category:'A & B',date:'2024-11-24'},{id:'b',category:'A & B',title:'Update'}],url,date);
 assert.equal((result.match(/<a href=/g)||[]).length,2);
 assert.equal((result.match(/<strong>A &amp; B/g)||[]).length,1);
 assert.match(result,/&lt;img&gt; &quot;test&quot; · 2024-11-24/);
 assert.match(result,/Update · Unavailable/);
 assert.doesNotMatch(result,/<img>|style=/);
});

test('All six particle sculptures share the same finite point topology',async()=>{
 const {particleShapes}=await import('../office-swarm.js');
 const shapes=particleShapes();
 assert.deepEqual(Object.keys(shapes),['Research','Markets','Tools','Workspace','Macro','Portfolio']);
 for(const p of Object.values(shapes)){
  assert.equal(p.length,6322*3);
  assert.ok(p.every(v=>Number.isFinite(v)&&Math.abs(v)<=1.1));
  for(let axis=0;axis<3;axis++){
   const values=p.filter((_,i)=>i%3===axis);
   assert.ok(Math.max(...values)-Math.min(...values)>.12);
  }
 }
 assert.notDeepEqual(shapes.Research,shapes.Tools);
});

test('The sky camera projects a ten-unit plane and keeps near stars in front',async()=>{
 const {skyCamera}=await import('../office-sky.js');
 const {Vector3}=await import('../three-camera.js');
 for(const aspect of [16/9,1,390/844]){
  const camera=skyCamera(aspect);
  assert.ok(camera.isPerspectiveCamera);
  const edge=new Vector3(5*aspect,5,0).project(camera);
  assert.ok(Math.abs(edge.x-1)<1e-9&&Math.abs(edge.y-1)<1e-9);
  assert.ok(new Vector3(1,0,1).project(camera).x>new Vector3(1,0,-1).project(camera).x);
 }
});

test('Sky bearing stays stable within a room and resets on Overview',async()=>{
 const {skyBearing}=await import('../office-sky.js');
 assert.equal(skyBearing('#overview'),0);
 assert.equal(skyBearing('#markets'),skyBearing('#market/bonds'));
 assert.equal(skyBearing('#quant/view/tools'),skyBearing('#quant'));
 assert.equal(skyBearing('#portfolio/paper'),skyBearing('#portfolios'));
 const angles=['macro','markets','quant','portfolios','records','overview'].map(skyBearing);
 assert.equal(new Set(angles).size,6);
 assert.ok(angles.every(a=>Number.isFinite(a)&&Math.abs(a)<.13));
});

test('Ambient tracking settles without overshoot at different refresh rates',async()=>{
 const {trackSky}=await import('../office-sky.js');
 for(const rate of [30,60,120]){
  let x=-1;
  for(let i=0;i<rate;i++)x=trackSky(x,1,1/rate);
  assert.ok(x<1&&x>.98);
  assert.ok(Math.abs(x-trackSky(-1,1,1))<1e-12);
  assert.equal(trackSky(x,1,0),x);
 }
});
