import {extendedCsv} from './macro-extended-data.mjs';

const sdmx='https://api.imf.org/external/sdmx/2.1/data/IMF.STA,';
export const macroUrls={
 current:'https://www.imf.org/external/datamapper/api/v1/BCA_NGDPD/WEOWORLD/EURO',
 reserve:sdmx+'IL/G001.TRGMV_REVS.USD.A?startPeriod=1990',
 inflation:sdmx+'CPI/AUS+ARG.CPI._T.YOY_PCH_PA_PT.M?startPeriod=2000',
 nz:sdmx+'CPI/NZL.CPI._T.YOY_PCH_PA_PT.Q?startPeriod=2000',
 brunei:sdmx+'QNEA/BRN.B1GQ.Q.NSA.XDC.Q?startPeriod=1999',
 retail:'https://www.bi.go.id/id/publikasi/ruang-media/news-release/Pages/sp_2826826.aspx'
};
const byDate=(a,b)=>a[0].localeCompare(b[0]);
const month=n=>String(n).padStart(2,'0');
export function imfSeries(csv,flow,identity){
 const points=[];
 for(const row of extendedCsv(csv)){
  if(!row.COUNTRY||!row.OBS_VALUE)continue;
  if(!row.DATAFLOW.startsWith('IMF.STA:'+flow+'('))throw Error('Wrong IMF dataflow');
  if(Object.entries(identity).some(([k,v])=>row[k]!==v))continue;
  const p=row.TIME_PERIOD, n=Number(row.OBS_VALUE);
  const date=({A:/^\d{4}$/.test(p)&&p+'-12-31',M:/^\d{4}-M(0[1-9]|1[0-2])$/.test(p)&&p.slice(0,5)+p.slice(6)+'-01',
   Q:/^\d{4}-Q[1-4]$/.test(p)&&p.slice(0,5)+month(3*Number(p.at(-1))-2)+'-01'})[identity.FREQUENCY];
  if(!date||!Number.isFinite(n)||row.SCALE!==(flow==='IL'?'6':'0'))throw Error('Unexpected IMF units or period');
  points.push([date,n]);
 }
 return points.sort(byDate);
}
export function yearlyGrowth(points){
 const raw=new Map(points);
 return points.flatMap(([date,value])=>{
  const prior=raw.get((Number(date.slice(0,4))-1)+date.slice(4));
  return prior>0&&value>0?[[date,100*(value/prior-1)]]:[];
 });
}
export async function macroAlternatives(load,context,indicators){
 const out={},bi=indicators.series.find(r=>r.id==='id-retail'&&r.unit==='% YoY'&&r.frequency==='M');
 const retail=new Map(bi?.observations.filter(o=>o.status==='reported'&&Number.isFinite(o.value)).map(o=>[o.date,o.value]));
 let release;
 function add(id,label,frequency,unit,source,sourceUrl,retrievedAt,note,points){
  if(points.length>=2)out[id]={label,frequency,unit,source,sourceUrl,retrievedAt,note,points};
 }
 async function get(key,apply){
  try{const url=macroUrls[key],{text,retrievedAt}=await load(url);apply(text,url,retrievedAt);}
  catch(e){console.warn(key+' alternate unavailable: '+e.message);}
 }
 await Promise.all([
  get('current',(text,url,at)=>{
   const data=JSON.parse(text).values.BCA_NGDPD;
   for(const [id,area] of [['EMU','EURO'],['WLD','WEOWORLD']]){
    const points=Object.entries(data[area]).filter(([year,n])=>/^\d{4}$/.test(year)&&year<at.slice(0,4)&&Number.isFinite(n))
      .map(([year,n])=>[year+'-12-31',n]).sort(byDate);
    add('macro-context:wdi-'+id+'-currentAccount','Current account balance','A','% of GDP','IMF · World Economic Outlook',url,at,
     'WEO BCA_NGDPD · completed years only. Historical estimates may be revised.'+(id==='WLD'?' The global balance reflects statistical discrepancies.':''),points);
   }
  }),
  get('reserve',(text,url,at)=>{
   const points=imfSeries(text,'IL',{COUNTRY:'G001',INDICATOR:'TRGMV_REVS',UNIT:'USD',FREQUENCY:'A'});
   add('macro-context:wdi-WLD-reserves','Total reserves including gold','A','USD bn','IMF · International Liquidity',url,at,
    'World · gold at market value. Annual USD amounts divided by one billion.',points.map(([d,v])=>[d,v/1e9]));
  }),
  ...[['inflation','M',['AUS','ARG']],['nz','Q',['NZL']]].map(([key,f,areas])=>get(key,(text,url,at)=>{
   for(const area of areas){
    const points=imfSeries(text,'CPI',{COUNTRY:area,INDEX_TYPE:'CPI',COICOP_1999:'_T',TYPE_OF_TRANSFORMATION:'YOY_PCH_PA_PT',FREQUENCY:f});
    add('macro-releases:gem-'+area+'-inflation','Consumer price inflation · all items',f,'% YoY','IMF · Consumer Price Index',url,at,
     f==='Q'?'Quarterly CPI. The original monthly series has no observations.':'All items, monthly change from the same month a year earlier.',points);
   }
  })),
  get('brunei',(text,url,at)=>{
   const points=imfSeries(text,'QNEA',{COUNTRY:'BRN',INDICATOR:'B1GQ',PRICE_TYPE:'Q',S_ADJUSTMENT:'NSA',TYPE_OF_TRANSFORMATION:'XDC',FREQUENCY:'Q'});
   add('macro-releases:gem-BRN-gdp','Real GDP growth · unadjusted','Q','% YoY','IMF · Quarterly National Accounts',url,at,
    'Constant prices in national currency. Compared with the same quarter a year earlier, without seasonal adjustment.',yearlyGrowth(points));
  }),
  get('retail',(text,url,at)=>{
   const match=text.match(/Oktober 2026, secara tahunan IPR tumbuh sebesar ([\d,]+)% \(yoy\)/i);
   if(match)retail.set('2026-10-01',Number(match[1].replace(',','.')));
   if(match)release={url,at};
  })
 ]);
 for(const id of ['KHM','LAO','MMR','TLS']){
  const row=context.series.find(r=>r.id==='wdi-'+id+'-gdp');
  if(!row||row.frequency!=='A'||row.unit!=='% YoY')continue;
  add('macro-releases:gem-'+id+'-gdp','Real GDP growth · annual','A',row.unit,'World Bank · World Development Indicators',row.sourceUrl,row.retrievedAt,
   'Annual real GDP growth. Quarterly GEM values remain unavailable. Also listed in annual context.',
   row.observations.filter(o=>Number.isFinite(o.value)).map(o=>[o.date,o.value]));
 }
 if(bi)add('macro-indicators:id-retail-gem','Real retail sales growth','M','% YoY','Bank Indonesia · Retail Sales Survey',release?.url||bi.sourceUrl,release?.at||bi.retrievedAt,
  'Reported real sales index growth only. Survey forecasts excluded.',[...retail].sort(byDate));
 return out;
}
