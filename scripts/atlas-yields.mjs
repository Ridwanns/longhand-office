// Chart-only history. The reviewed sovereign rates remain the atlas inputs.
import {writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

const groups=[['A','CN^HK^KR^SG',{SG:'SGP'}],['B','ID^MY^PH^TH^VN',{ID:'IDN',MY:'MYS'}]];
export function monthlyCloses(rows,economy,now){
 const sources=rows.filter(row=>row.name===economy);
 if(sources.length!==1)throw Error('Ambiguous market '+economy);
 const monthly=new Map();
 let previous=0;
 for(const [stamp,value] of sources[0].data){
  if(!Number.isSafeInteger(stamp)||stamp<=previous||stamp>now||stamp%86400000!==0)throw Error('Invalid yield date');
  previous=stamp;
  if(value==null)continue;
  if(!Number.isFinite(value))throw Error('Invalid yield');
  const date=new Date(stamp).toISOString().slice(0,10);
  monthly.set(date.slice(0,7),[date,value]);
 }
 if(monthly.size<12)throw Error('Insufficient yield history for '+economy);
 return [...monthly.values()];
}
export async function marketWatch(now=new Date()){
 const end=now.getUTCFullYear(),years=[end-2,end-1,end].join('^');
 const archive={source:'AsianBondsOnline · ADB / Bloomberg',url:'https://asianbondsonline.adb.org/market-watch/',
  indicator:'10-Year Local Currency Government Bond Yields',unit:'%',retrievedAt:now.toISOString(),history:{}};
 for(const [group,codes,keys] of groups){
  const url='https://asianbondsonline.adb.org/xml/data-timeseries-json.php?code=Int_rate_spread_10yr'+group+'&economies='+codes+'&years='+years;
  const response=await fetch(url,{signal:AbortSignal.timeout(20000),redirect:'error'});
  if(!response.ok)throw Error('Market Watch HTTP '+response.status);
  const data=await response.json();
  for(const [key,iso] of Object.entries(keys))archive.history[iso]={url,points:monthlyCloses(data,key,+now)};
 }
 return archive;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const archive=await marketWatch();
 await writeFile(new URL('../sources/atlas-yields.json',import.meta.url),JSON.stringify(archive,null,2)+'\n');
}
