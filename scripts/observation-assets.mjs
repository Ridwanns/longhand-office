export const datasets=['ships','traffic','orbit','jets','predictions','venues','attention','cycle','crypto','currencies','protocols','insiders'];
export const observationAssets=['office-dust.webp','office-live.js','office-sources.js','global-markets.js','market-directory.js','equity-map.js','nightfall.css','constellations.js','office-stories.js','office-showcase.css','office-planet.js','office-portal.js','office-scenes.js','office-inspect.js','office-range.js','office-desks.js','office-practice.js','desk-math.js','office-observations.js','office-observations.css','office-geography.js','marine-data.js','office-coasts.js','observation-model.js','office-baltic.js','office-lanes.webp','office-earth.webp','office-night.webp',...datasets.map(key=>'observations-'+key+'.json')];

export async function serveObservations(req,res,url,name){
 if(url.searchParams.get('refresh')!=='1'||!datasets.some(key=>'observations-'+key+'.json'===name))return false;
 if(req.headers['sec-fetch-site']!=='same-origin'||req.method!=='GET'){
  res.writeHead(403).end();return true;
 }
 res.setHeader('Cache-Control','no-store');
 res.setHeader('Content-Type','application/json');
 try{
  const {current}=await import('./market-observations.mjs');
  const next=await current(name.slice('observations-'.length,-5));
  res.writeHead(200).end(JSON.stringify(next));
 }catch{res.writeHead(503).end('{"error":"Public update unavailable"}');}
 return true;
}
