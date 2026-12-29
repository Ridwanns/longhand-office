// Intersect trading dates first. Never substitute missing closes or align by index.
export function compare(series, months){
 if(!series.length||!Number.isInteger(months)||months<1)return [];
 const maps=series.map(rows=>new Map(rows.filter(([d,v])=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(v)&&v>0)));
 const common=[...maps[0].keys()].filter(d=>maps.every(m=>m.has(d))).sort();
 if(common.length<2)return [];
 const start=new Date(common.at(-1)+'T00:00:00Z'),day=start.getUTCDate();
 start.setUTCMonth(start.getUTCMonth()-months,1);
 start.setUTCDate(Math.min(day,new Date(Date.UTC(start.getUTCFullYear(),start.getUTCMonth()+1,0)).getUTCDate()));
 const from=start.toISOString().slice(0,10);
 const dates=common.filter(d=>d>=from);
 if(dates.length<2)return [];
 return dates.map(d=>[d,...maps.map(m=>100*m.get(d)/m.get(dates[0]))]);
}
export function positioning(rows){
 return rows.map(([date,oi,long,short],i)=>{
  const net=long-short;
  const change=i?net-(rows[i-1][2]-rows[i-1][3]):null;
  return {date,oi,long,short,net,share:100*net/oi,change};
 });
}
// Keep publication order within each set. A ticker match takes precedence over a passing mention.
export function tickerPriority(query){
 const ticker=s=>String(s||'').trim().toUpperCase().replace(/\.JK$/,'');
 const key=ticker(query);
 const exact=row=>Boolean(key)&&ticker(row.ticker)===key;
 return (a,b)=>Number(exact(b))-Number(exact(a));
}
export function relatedReports(reports,symbol,name){
 const terms=[symbol.replace(/\.JK$|=F$/,''),name.split(' · ')[0]];
 if(symbol==='CL=F')terms.push('crude oil','WTI');
 if(symbol==='NG=F')terms.push('natural gas');
 const words=s=>String(s).toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 return reports.filter(r=>{
  const text=' '+words([r.title,r.blurb,r.ticker].join(' '))+' ';
  return terms.some(t=>words(t).length>=3&&text.includes(' '+words(t)+' '));
 }).sort(tickerPriority(symbol));
}
