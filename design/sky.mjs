// Offline plate for the Office. Rebuild from repo root with Three.js 0.183.2:
// node design/sky.mjs path/to/node_modules/three/build/three.module.js
import {writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const {Vector3,PerspectiveCamera,MathUtils}=await import(pathToFileURL(process.argv[2]));
const camera=new PerspectiveCamera(40,3,.1,100);
camera.position.z=6;
camera.updateMatrixWorld();
const project=p=>{
 const v=p.project(camera);
 return [Math.round((1+v.x)*900),Math.round((1-v.y)*300)];
};
const parts=['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1800 600" fill="none" stroke="black">'];
// A family of elliptical orbits crosses the upper right. The near arcs carry
// registration marks, like longitude divisions on an engraved globe.
for(let j=0;j<15;j++){
 const point=t=>project(new Vector3(6.3*Math.cos(t),3.12*Math.sin(t),0)
  .applyAxisAngle(new Vector3(1,0,0),.69+j*.032)
  .applyAxisAngle(new Vector3(0,0,1),.32-j*.037)
  .add(new Vector3(3.65,-.86+j*.08,-.25+j*.014)));
 const arc=Array.from({length:85},(_,i)=>point(i*Math.PI/84));
 parts.push(`<path opacity="${j%7===0 ? .55 : .16}" stroke-width="1" d="M${arc.join(' ')}"/>`);
 if(j%7===0)for(let i=1;i<84;i+=3){
  const [x,y]=arc[i];
  parts.push(`<circle cx="${x}" cy="${y}" r="${i%4?1.6:3.5}"/>`);
 }
}
MathUtils.seededRandom(142);
for(let i=0;i<230;i++){
 const [x,y]=project(new Vector3((MathUtils.seededRandom()-.5)*16,(MathUtils.seededRandom()-.5)*5,MathUtils.seededRandom()*3-2));
 if(x<0||x>1800||y<0||y>600)continue;
 parts.push(`<circle cx="${x}" cy="${y}" r="${i%11 ? .52 : 1.6}" opacity="${i%3 ? .48 : .88}"/>`);
}
parts.push('</svg>');
writeFileSync('office-sky.svg',parts.join('\n')+'\n');
