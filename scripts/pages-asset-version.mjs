import {createHash} from 'node:crypto';
// Version the changed workspace and macro UI graph, without rewriting the core forecasting mathematics,
// worker mathematics, JSON acquisition URLs, page paths or personal-storage keys.
const macroModules=/(['"])(\.{1,2}\/(?:market-directory|equity-map|constellations|office-stories|global-markets|office-planet|office-portal|office-scenes|office-inspect|office-range|office-desks|office-trace|office-live|office-sources|desk-math|office-practice|office-observations|office-geography|marine-data|office-coasts|office-baltic|observation-model|office-globe|office-horizon|office-orbit|office-vistas|office-managers|office-13f|manager-model|office-discovery|discovery-math|office-positioning|office-signals|office-transport|office-sky|office-textures|three-camera|office-swarm|quill-points|overview-ui|overview-chart|overview-data|overview-contract|overview-desk|overview-model|overview-console|simulator-ui|simulator-math|simulator-evidence|lab-workbench|lab-scenarios|research-math|research-ui|sheet-host|sheet-macro-page|sheet-macro-map|sheet-macro-sections|sheet-macro-calendar|sheet-markets-page|sheet-markets-desks|sheet-markets-lead|sheet-views|sheet-skin|sheet-records-page|sheet-portfolio-page|sheet-records-sections|macro-map-data|app|browser-controls|advanced-storage|ticker-storage|continuity-store|secure-bootstrap|secure-workspace|secure-workspace-crypto|source-integrity|source-integrity-ui|idx-msn-contract|idx-primary-ui|valuation-analysis|valuation-analysis-ui|idr-valuation|idx-quant-context|drafts|ticker-summary|market-intelligence|market-scan|stock-tools|daily-changes|sector-rotation|market-watchlist|market-monitor|smart-screener|strategy-book|research-tools|market-models|market-insights|signal-math|stock-signals|signal-performance|signal-evidence|workspace-scope|official-fundamentals|reading-details|ticker-ui|native-prices|market-stream|chart-typography|macro-forecast|macro-forecast-ui|macro-indicators-contract|macro-indicators-ui|portfolio-events|portfolio-reconciliation|portfolio-signals|portfolio-csv|portfolio-tools-ui|prediction-review|data-coverage|data-coverage-ui|portfolio-close-prices|portfolio-prices-ui|model-accountability|portfolio-performance|performance-ui|quarterly-regime|private-vault-client|private-vault-ui|model|rise-probability|forecast-panel|adaptive-forecast|shrinkage-forecast|ensemble-(?:results|schedule|shift|forecast)|model-comparison|equity-benchmark|prediction-math|prediction-ui|complete-backup|market-data-storage|research-layout|auto-valuation-ui|quant-ui|atlas-ui|office-extensions|office-storage|office-workflows|browser-api|stock-comparison|workspace-health|advanced-ui|data-status|macro-visuals|quant-charts|market-terminal|official-rates|official-rates-contract|public-quote-contract|macro-cycle|market-catalogue|market-history-contract|workspace-navigation|workspace-shell|research-lab|trading-insights|quant-setups|screener-model|trading-screener|linked-prices|trading-(?:lab|math|study|chart|drawings|forward)|market-data-ui|macro-chart|macro-ui|macro-contract|macro-atlas|macro-context-contract|macro-context-math|macro-context-ui|macro-releases-contract|macro-releases-ui|source-freshness|macro-extended-contract|macro-extended-ui|macro-navigation|macro-briefing|macro-winds|market-view|fx-history-contract)\.js)\1/g;
// The Pages build copies every sheet to the same directory. Combining those
// sheets in document order preserves both the cascade and relative url()s.
// Leave entries with inline, conditional or imported styles untouched.
function pageStyles(input){
 const html=input['index.html']||'';
 const links=[...html.matchAll(/<link rel="stylesheet" href="([\w-]+\.css)">/g)];
 if(links.length<2||links.length!==(html.match(/<link\b[^>]*\bstylesheet\b/gi)||[]).length||
    /<style\b/i.test(html)||'office-entry.css' in input)return input;
 const sheets=links.map(([,name])=>input[name]);
 if(sheets.some(css=>typeof css!=='string'||/@(?:import|charset|namespace)\b/i.test(css)))return input;
 let index=html;
 for(const [i,[tag]] of links.entries()){
  index=index.replace(tag,i===0?'<link rel="stylesheet" href="office-entry.css">':'');
 }
 return {...input,'index.html':index,'office-entry.css':sheets.join('\n')};
}

// The stylesheet rewrite covers every local CSS link, including office-console.css.
export function versionMacroAssets(input){
 input=pageStyles(input);
 // The import-rewrite policy is part of the identity, so a cache fix also
 // invalidates an otherwise unchanged entrypoint and its cached imports.
 const entries=Object.entries(input).sort(([a],[b])=>a.localeCompare(b)),version=createHash('sha256').update(JSON.stringify({importPolicy:macroModules.source,entries})).digest('hex').slice(0,16),assets={};
 for(const [file,source]of entries){let text=source;if(file.endsWith('.js'))text=text.replace(macroModules,(_,quote,url)=>quote+url+'?office='+version+quote);
  if(file==='index.html'){if(!text.includes('src="app.js"')&&!text.includes('src="secure-bootstrap.js"'))throw Error('Pages entrypoint changed before macro asset versioning.');text=text.replace('src="secure-bootstrap.js"','src="secure-bootstrap.js?office='+version+'"').replace('src="app.js"','src="app.js?office='+version+'"').replace('src="browser-controls.js"','src="browser-controls.js?office='+version+'"').replace('src="theme.js"','src="theme.js?office='+version+'"').replace(/href="([^"?]+\.css)"/g,(_,url)=>'href="'+url+'?office='+version+'"').replace(/href="((?:rise-probability|forecast-panel|adaptive-forecast|shrinkage-forecast|ensemble-(?:results|schedule|shift|forecast)|model-comparison|equity-benchmark|office-horizon|office-orbit|office-vistas|office-managers|office-13f|manager-model|office-discovery|discovery-math|office-positioning|office-signals|office-transport|office-sky|office-textures|three-camera|office-swarm|quill-points|lab-(?:workbench|scenarios)|simulator-(?:ui|math|evidence))\.js)"/g,(_,url)=>'href="'+url+'?office='+version+'"').replace('</head>','<meta name="office-macro-assets" content="'+version+'"></head>');}
  if(file==='office-console.css'||file==='office-entry.css')text=text.replaceAll('office-sky.svg','office-sky.svg?office='+version);
  assets[file]=text;
 }
 return {version,assets};
}
