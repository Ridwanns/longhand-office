// Values represent disclosed non-option SH entries only. Compare identical
// securities within a manager, never combine issuers on a ticker alone.
export const total=period=>period.positions.reduce((n,row)=>n+row[5],0);
export function filingLink(cik,accession){
 if(!/^\d{10}$/.test(cik)||!/^\d{10}-\d{2}-\d{6}$/.test(accession))throw Error('Invalid SEC reference');
 return `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${accession.replaceAll('-','')}/${accession}-index.html`;
}
export function matchingOwners(managers,quarter,{id,symbol}){
 const owners=[];
 for(const m of managers){
  const p=m.periods[quarter];
  for(const row of p.positions){
   if(id!=null?row[0]===id:symbol&&row[3]===symbol){
    owners.push({label:m.label,cik:m.cik,id:row[0],shares:row[4],value:row[5],weight:row[5]/total(p)});
   }
  }
 }
 return owners.sort((a,b)=>b.weight-a.weight);
}
export function portfolio(manager,q){
 const current=manager.periods[q],before=manager.periods[q-1];
 const value=total(current);
 const prior=new Map(before?.positions.map(row=>[row[0],row]));
 const results=[];
 for(const [id,issuer,kind,symbol,shares,usd] of current.positions){
  const prev=prior.get(id);
  prior.delete(id);
  const comparable=prev&&(!prev[3]||!symbol||symbol===prev[3]);
  const change=comparable?shares-prev[4]:null;
  const status=!before?'':!prev?'New':!comparable?'Changed ID':change===0?'Unchanged':change>0?'Increased':'Reduced';
  results.push({id,issuer,kind,symbol,shares,usd,weight:usd/value,prior:prev?.[4],change,status});
 }
 const exits=[...prior.values()].map(([id,issuer,kind,symbol,n])=>({
  id,issuer,kind,symbol,prior:n,shares:null,usd:null,weight:null,change:null,status:'Exited'
 }));
 return {value,results,exits,topFive:results.slice(0,5).reduce((n,x)=>n+x.weight,0)};
}

// Place each circle tangent to an existing one. Score candidates against
// a wide viewport. A single scale preserves the area ratios.
export function pack(positions,width,height){
 const nodes=[];
 for(const [i,item] of positions.entries()){
  const r=Math.sqrt(item.usd/positions[0].usd);
  if(!r)continue;
  if(!i){nodes.push({x:0,y:0,r,item});continue}
  let best,score=Infinity;
  for(const base of nodes){
   for(let j=0;j<96;j++){
    const a=j*Math.PI/48-.32,dist=base.r+r+.073;
    const x=base.x+dist*Math.cos(a),y=base.y+dist*Math.sin(a);
    const cost=(Math.abs(x)+r)**2+(width/height*(Math.abs(y)+r))**2+.16*(Math.sin(a*3+i));
    if(cost>=score||nodes.some(n=>(x-n.x)**2+(y-n.y)**2<(n.r+r+.072)**2))continue;
    best={x,y,r,item};score=cost;
   }
  }
  if(best)nodes.push(best);
 }
 if(!nodes.length)return [];
 const extent=axis=>[Math.min(...nodes.map(n=>n[axis]-n.r)),Math.max(...nodes.map(n=>n[axis]+n.r))];
 const [left,right]=extent('x'),[top,bottom]=extent('y');
 const scale=Math.min((width-30)/(right-left),(height-32)/(bottom-top));
 return nodes.map(({x,y,r,item})=>({x:width/2+(x-(left+right)/2)*scale,y:height/2+(y-(top+bottom)/2)*scale,r:r*scale,item}));
}

// Intersection of the two public share distributions, in the same quarter.
export function overlap(first,second){
 const a=total(first),b=total(second);
 const index=new Map(second.positions.map(row=>[row[0],row]));
 const rows=[];
 for(const [id,issuer,kind,symbol,,usd] of first.positions){
  const other=index.get(id);
  if(!other)continue;
  const left=usd/a,right=other[5]/b;
  rows.push({id,issuer,kind,symbol,left,right,common:Math.min(left,right)});
 }
 rows.sort((x,y)=>y.common-x.common);
 return {rows,share:rows.reduce((sum,x)=>sum+x.common,0)};
}
