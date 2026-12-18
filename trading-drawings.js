// Annotations are stored in bar and price coordinates, independent of zoom.
const tools={
 cursor:['Crosshair','M12 2v6m0 8v6M2 12h6m8 0h6M8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0'],
 line:['Trend line','M6 17 18 7M2 19a2 2 0 1 0 4 0 2 2 0 1 0-4 0M18 5a2 2 0 1 0 4 0 2 2 0 1 0-4 0'],
 ray:['Ray','M6 17 22 3M2 19a2 2 0 1 0 4 0 2 2 0 1 0-4 0M16 3h6v6'],
 level:['Horizontal level','M2 12h8m4 0h8M10 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0'],
 vertical:['Vertical line','M12 2v8m0 4v8M10 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0'],
 rect:['Price zone','M4 5h16v14H4z'],
 fib:['Fibonacci retracement','M3 4h18M3 10h15M3 14h12M3 20h18M4 19 20 5'],
 ruler:['Measure price and bars','m2 16 14-14 6 6-14 14zM6 12l3 3m1-7 2 2m2-6 3 3'],
 avwap:['Anchored VWAP','M4 3v18m0-10c5-7 8 8 17-6M4 12c4 6 11 2 17 6'],
 hide:['Hide drawings','M2 12Q12-3 22 12 12 27 2 12zM9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0'],
 snap:['Snap to nearest OHLC','M4 5v9a8 8 0 0 0 16 0V5h-5v9a3 3 0 0 1-6 0V5zM4 9h5m6 0h5'],
 undo:['Undo','M9 4 3 10l6 6M3 10h12a6 6 0 0 1 0 12'],
 redo:['Redo','m15 4 6 6-6 6m6-6H9a6 6 0 0 0 0 12'],
 clear:['Clear drawings','M3 6h18M9 6V3h6v3m4 0-1 15H6L5 6m5 4v7m4-7v7']
};
export const rail=Object.entries(tools).map(([id,[title,d]])=>`<button type="button" data-tool="${id}" ${id==='line'?'data-line':id==='clear'?'data-clear':''} title="${title}" aria-label="${title}"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg></button>`).join('');

export function createDrawings(update){
 const sheets=new Map();
 let list=[],undo=[],redo=[],mode='cursor',first=null,hidden=false,snap=false,edit=null;
 const single=()=>['level','vertical','avwap'].includes(mode);
 function publish(){
  const guide=mode==='cursor'?'':tools[mode][0]+' · '+(mode==='avwap'?'Choose the first bar':single()?'Pick a point':first?'Pick the end':'Pick the start')+' · Esc to cancel';
  update({mode,snap,hidden,guide,undo:!!(first||undo.length),redo:!!redo.length,clear:!!(first||list.length)});
 }
 function save(next){
  undo.push(list.slice());if(undo.length>60)undo.shift();
  list.splice(0,list.length,...next);redo.length=0;
 }
 function tool(id){
  edit=null;
  if(id==='snap')snap=!snap;
  else if(id==='hide'){hidden=!hidden;mode='cursor';first=null}
  else{
   hidden=false;
   if(id==='clear'&&list.length)save([]);
   if(id==='undo'&&!first&&undo.length){redo.push(list.slice());list.splice(0,list.length,...undo.pop())}
   if(id==='redo'&&redo.length){undo.push(list.slice());list.splice(0,list.length,...redo.pop())}
   mode=['undo','redo','clear',mode].includes(id)?'cursor':id;first=null;
  }
  publish();
 }
 function point(i,value,bar){
  const options=[bar.open,bar.high,bar.low,bar.close].filter(Number.isFinite);
  if(mode==='avwap'||edit?.item.mode==='avwap')value=bar.close;
  else if(snap)value=options.reduce((a,b)=>Math.abs(a-value)<=Math.abs(b-value)?a:b);
  return {i,value};
 }
 function pick(p){
  if(mode==='cursor')return;
  if(!first&&!single()){first=p;publish();return}
  save([...list,{mode,a:first||p,b:p}]);tool('cursor');
 }
 function grab(x,y,project){
  if(hidden||mode!=='cursor')return false;
  for(let j=list.length-1;j>=0;j--)for(const side of ['b','a']){
   const [u,v]=project(list[j][side]);
   if(Math.hypot(x-u,y-v)<=8){edit={j,side,item:list[j]};return true}
  }
  return false;
 }
 function adjust(p,finish=false){
  if(!edit)return;
  const {item,side,j}=edit;
  edit.next=['level','vertical','avwap'].includes(item.mode)?{...item,a:p,b:p}:{...item,[side]:p};
  if(finish){save(list.map((d,i)=>i===j?edit.next:d));edit=null;publish()}
 }
 function paint({ctx,top,right,bottom,project,preview,line,label,fmt,gold,blue,ink,bg,bars,end}){
  if(hidden)return;
  ctx.save();ctx.beginPath();ctx.rect(0,top-8,right,bottom-top+18);ctx.clip();
  const shapes=list.slice();
  if(edit?.next)shapes[edit.j]=edit.next;
  if(first||preview&&mode!=='cursor')shapes.push({mode,a:first||preview,b:preview||first});
  for(const {mode:m,a,b} of shapes){
   const [x,y]=project(a),[u,v]=project(b);
   if(![x,y,u,v].every(Number.isFinite))continue;
   const dx=u-x,dy=v-y;
   if(m==='avwap'){
    let volume=0,notional=0,last=null;
    for(let j=a.i;j<end;j++){
     const bar=bars[j];
     if(bar.high===null||bar.volume===null)break;
     volume+=bar.volume;notional+=bar.volume*(bar.high+bar.low+bar.close)/3;
     if(!volume)continue;
     const p=project({i:j,value:notional/volume});
     if(last&&p[0]>=0)line(...last,...p,blue,1.9);
     last=p;
    }
    if(last&&last[0]>0){
     const t='AVWAP '+fmt(notional/volume),w=ctx.measureText(t).width+10;
     const l=Math.max(w,last[0]),h=Math.max(top,last[1]-13);
     ctx.fillStyle=bg;ctx.fillRect(l-w,h-8,w,16);label(t,l-5,h,blue,'right');
    }
   }
   if(m==='level'){line(0,y,right,y,blue,1.4);label(fmt(a.value),right-5,y-9,blue,'right')}
   if(m==='vertical')line(x,top,x,bottom,blue,1.4);
   if(m==='line'||m==='ray'){
    const k=m==='line'?1:1+Math.hypot(right,bottom)/Math.max(1,Math.hypot(dx,dy));
    line(x,y,x+dx*k,y+dy*k,blue,1.7);
   }
   if(m==='rect'||m==='ruler'){
    ctx.fillStyle=blue;ctx.globalAlpha=.12;ctx.fillRect(x,y,dx,dy);ctx.globalAlpha=1;
    ctx.strokeStyle=blue;ctx.lineWidth=1;ctx.strokeRect(x,y,dx,dy);
    if(m==='ruler'){
     const t=fmt((b.value/a.value-1)*100)+'%   '+Math.abs(b.i-a.i)+' bars';
     const w=Math.min(right,ctx.measureText(t).width+18),l=Math.min(right-w,Math.max(0,(x+u-w)/2)),h=Math.max(top+4,Math.min(y,v)-13);
     ctx.fillStyle=ink;ctx.fillRect(l,h-10,w,20);label(t,l+w/2,h,bg,'center',w-8);
    }
   }
   if(m==='fib'){
    let last=-Infinity;
    const levels=[0,.236,.382,.5,.618,.786,1].map(t=>{
     const price=b.value+(a.value-b.value)*t;
     return {price,t,h:project({i:a.i,value:price})[1]};
    }).sort((a,b)=>a.h-b.h);
    for(const {price,t,h} of levels){
     const c=t===.618?gold:blue;
     line(Math.min(x,u),h,right,h,c,1);
     if(h-last>15){
      const text=fmt(t*100)+'%  '+fmt(price),w=ctx.measureText(text).width;
      ctx.fillStyle=bg;ctx.fillRect(right-w-10,h-7,w+10,14);
      label(text,right-4,h,c,'right');last=h;
     }
    }
   }
   for(const [l,h] of [[x,y],[u,v]]){
    ctx.beginPath();ctx.arc(l,h,3.5,0,Math.PI*2);ctx.fillStyle=bg;ctx.fill();ctx.strokeStyle=blue;ctx.lineWidth=1.6;ctx.stroke();
   }
  }
  ctx.restore();
 }
 return {tool,point,pick,paint,grab,adjust,cancelEdit(){edit=null},get active(){return mode!=='cursor'},
  select(key){
   if(!sheets.has(key))sheets.set(key,{list:[],undo:[],redo:[]});
   ({list,undo,redo}=sheets.get(key));tool('cursor');
  }};
}
