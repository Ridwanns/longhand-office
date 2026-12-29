import test from 'node:test';
import assert from 'node:assert/strict';
import {globeLocation,projection} from '../office-globe.js';
import {project} from '../overview-console.js';

test('Globe brings a selected country to the centre on both sides of the map seam',()=>{
 for(const [longitude,latitude] of [[106.85,-6.21],[-74,40.71],[179,0],[-179,3],[0,0]]){
  const {lat,lon}=globeLocation(project(longitude,latitude));
  const x=longitude*Math.PI/180,y=latitude*Math.PI/180;
  const [u,v,depth]=projection(lon,lat)([Math.sin(x)*Math.cos(y),Math.sin(y),Math.cos(x)*Math.cos(y)]);
  assert.ok(Math.hypot(u,v)<.001&&depth>.999);
 }
});
test('Only the hemisphere facing the reader is visible and north projects up',()=>{
 const front=projection(0,0);
 assert.deepEqual(front([0,0,1]),[0,0,1]);
 assert.equal(front([0,0,-1])[2],-1);
 assert.equal(front([0,1,0])[1],-1);
});
