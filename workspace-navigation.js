import {desks} from './observation-model.js';
// Presentation metadata only. Routes, record identifiers and financial engines are unchanged.
export const WORKSPACES=[
 {id:'overview',label:'Overview',route:'#overview',icon:'office'},
 {id:'macro',label:'Macro',route:'#macro',icon:'macro'},
 {id:'markets',label:'Markets',route:'#markets',icon:'market'},
 {id:'research',label:'Research Lab',route:'#quant',icon:'quant'},
 {id:'portfolio',label:'Portfolio',route:'#portfolios',icon:'portfolio'}
];
export const WORKSPACE_PAGES=[
 {id:'overview',group:'Overview',label:'Market overview',route:'#overview',icon:'office',aliases:'overview command center dashboard summary recent research completeness courtyard office'},
 {id:'macro-sheet',group:'Macro',label:'Macro atlas',route:'#macro',icon:'macro',aliases:'macro sheet world map economies countries GDP growth inflation policy rate 10-year yield dossier release calendar cycle quad'},
 {id:'markets-sheet',group:'Markets',label:'All markets',route:'#markets',icon:'market',aliases:'markets all markets indices index sheet overview S&P IHSG treasury curve bonds commodities'},
 {id:'hedge',group:'Markets',label:'Hedge Fund Data',route:'#market/managers',icon:'market',aliases:'hedge funds SEC 13F portfolio manager holdings shares Berkshire Pershing Bridgewater Citadel'},
 ...desks.map(([id,label,aliases])=>({id:'desk-'+id,group:'Markets',label,aliases,route:'#market/'+id,icon:'market',finderOnly:!['signals','ships','predictions','crypto'].includes(id)})),
 {id:'positioning',group:'Markets',label:'Futures positioning',finderOnly:true,route:'#market/positioning',icon:'market',aliases:'hedge funds CFTC positioning managed money open interest attention power connections'},
 {id:'compare-markets',group:'Markets',label:'Deep Analysis',route:'#market/compare',icon:'market',aliases:'compare prices ranked performance connections'},
 {id:'us',group:'Markets',label:'US stocks & ETFs',route:'#market/us',icon:'market',aliases:'US stocks America prices watchlist markets'},
 {id:'idx',group:'Markets',label:'Indonesia',route:'#market/idx',icon:'market',aliases:'IDX Indonesian stocks saham MSN Flowless'},
 {id:'macro',group:'Markets',label:'Macro monitor',route:'#market/macro',icon:'macro',aliases:'macro GDP CPI inflation economy indices index'},
 {id:'bonds',group:'Markets',label:'Bonds',route:'#market/bonds',icon:'bonds',aliases:'treasury yields fixed income ETF'},
 {id:'commodities',group:'Markets',label:'Commodities',route:'#market/commodities',icon:'commodity',aliases:'gold silver oil futures'},
 {id:'instrument',group:'Research Lab',label:'Instrument research',route:'#quant/section/ticker',icon:'quant',section:'ticker',aliases:'ticker analyse analyze company research'},
 {id:'quant',group:'Research Lab',label:'Quant Lab',route:'#quant',icon:'quant',aliases:'quant models quantitative simulation Monte Carlo risk'},
 {id:'valuation',group:'Research Lab',label:'Valuation sensitivity',route:'#quant/section/valuation',icon:'thesis',section:'valuation',aliases:'company valuation auto valuation intrinsic earnings DCF FCFE assumptions'},
 {id:'theses',group:'Research Lab',label:'Investment theses',route:'#theses',icon:'thesis',aliases:'thesis theses argument evidence research'},
 {id:'library',group:'Research Lab',label:'Longhand Research',route:'#library',icon:'library',aliases:'reports published library research galaxy tree yggdrasil catalogue'},
 {id:'saved',group:'Research Lab',label:'Saved studies',route:'#quant/section/models',icon:'records',section:'models',aliases:'saved studies archive analyses core history'},
 {id:'stock-signals',group:'Research Lab',label:'Stock Signals',route:'#quant/view/signals',icon:'quant',finderOnly:true,aliases:'Multi-Factor Consensus Stock Opportunity Radar Relative Strength Ranking signals screener US IDX'},
 {id:'intelligence',group:'Research Lab',label:'Market Intelligence',route:'#quant/view/intelligence',icon:'quant',finderOnly:true,aliases:'market heatmap stock intelligence report market regime detector model presets smart stock screener alerts saved screens stock comparison compare stocks strategy performance tracker valuation momentum profitability volume filters stock scorecard breakout scanner risk monitor daily changes sector rotation watchlist alerts scan stocks US IDX relative momentum breadth P/E CPI GDP'},
 {id:'comparison',group:'Research Lab',label:'Model comparison',route:'#quant/view/comparison',icon:'quant',finderOnly:true,aliases:'backtest models IDX US forecast accuracy RMSE Brier shrinkage'},
 {id:'trading',group:'Research Lab',label:'Trading Lab',route:'#quant/view/trading',icon:'quant',finderOnly:true,aliases:'charts candlestick backtest RSI MACD trading lab'},
 {id:'simulators',group:'Research Lab',label:'Simulators',route:'#quant/section/simulators',icon:'quant',finderOnly:true,aliases:'market replay trading stress test portfolio'},
 {id:'tools',group:'Research Lab',label:'Advanced tools',route:'#quant/section/research',icon:'quant',section:'research',aliases:'advanced tools options Greeks implied volatility bond calculator portfolio risk'},
 {id:'paper',group:'Portfolio',label:'Paper portfolios',route:'#portfolios',icon:'portfolio',aliases:'paper portfolio portfolios simulation holdings positions transactions performance TWR MWR FX daily closing valuation'},
 {id:'real',group:'Portfolio',label:'Real portfolios',route:'#portfolios/real',icon:'real',aliases:'real actual investment portfolio holdings positions transactions performance TWR MWR FX daily closing valuation'},
 {id:'decisions',group:'Portfolio',label:'Decision journal',route:'#decisions',icon:'journal',aliases:'decision journal reasoning'},
 {id:'reviews',group:'Portfolio',label:'Investment reviews',route:'#decisions',icon:'journal',target:'.review-queue',finderOnly:true,aliases:'review reviews outcome due monitor'},
 {id:'records',group:'Workspace',label:'Records',route:'#records',icon:'records',aliases:'records backup backups export import restore encrypted storage vault'},
 {id:'data-sources',group:'Workspace',label:'Data Sources',route:'#data-sources',icon:'library',aliases:'data sources provider providers Pluang Yahoo Flowless SEC import CSV quality provenance coverage freshness missing unavailable report'},
 {id:'sources',group:'Workspace',label:'Source information',route:'#market/macro/id/sources',icon:'library',finderOnly:true,aliases:'source sources provenance data freshness'},
 {id:'forecasts',group:'Research Lab',label:'Model accountability & forecasts',route:'#quant/section/predictions',icon:'quant',section:'predictions',finderOnly:true,aliases:'model validation accountability forecast forecasts prediction predictions outcomes'},
 {id:'manual',group:'Research Lab',label:'Saved manual studies',route:'#quant/section/manual',icon:'records',section:'manual',finderOnly:true,aliases:'saved manual calculator toolkit archive'},
 {id:'advanced',group:'Research Lab',label:'Advanced model archive',route:'#quant/section/advanced',icon:'records',section:'advanced',finderOnly:true,aliases:'advanced saved model archive'},
 {id:'valuations',group:'Research Lab',label:'Saved company valuations',route:'#quant/section/valuations',icon:'records',section:'valuations',finderOnly:true,aliases:'saved valuation valuations archive'},
 {id:'tickers',group:'Research Lab',label:'Saved ticker studies',route:'#quant/section/tickers',icon:'records',section:'tickers',finderOnly:true,aliases:'saved ticker studies archive'},
 {id:'calculators',group:'Research Lab',label:'Decision calculators',route:'#quant/section/calculator',icon:'quant',section:'calculator',finderOnly:true,aliases:'calculator manual stress budget fees'},
 {id:'reference',group:'Research Lab',label:'Atlas reference studies',route:'#quant/section/reference',icon:'library',section:'reference',finderOnly:true,aliases:'Atlas historical reference studies'},
 {id:'appearance',group:'Preferences',label:'Appearance',route:null,action:'appearance',icon:'office',aliases:'preferences theme dark light appearance'},
 {id:'detail',group:'Preferences',label:'Study view',route:'#quant/section/ticker',section:'ticker',target:'.desk-mode',icon:'quant',aliases:'preferences simple advanced detail study view'},
 {id:'watchlists',group:'Preferences',label:'US watchlist preferences',route:'#market/us',target:'#watchlist-form',icon:'market',aliases:'preferences watchlist stocks list'}
];
export const sectionDestination=route=>WORKSPACE_PAGES.find(p=>p.section&&p.route==='#'+route);
export function navigationState(route='overview',portfolioMode=null){
 const exact=WORKSPACE_PAGES.find(p=>p.route==='#'+(route.startsWith('market/managers/')?'market/managers':route))||WORKSPACE_PAGES.find(p=>p.id==='data-sources'&&route.startsWith('data-sources/'));
 const page=exact||WORKSPACE_PAGES.find(p=>p.id===(route.startsWith('portfolio/')?(portfolioMode==='real'?'real':'paper'):route.startsWith('theses/')?'theses':route.startsWith('decisions/')?'decisions':route.startsWith('quant')?'quant':route.startsWith('market/')?route.split('/')[1]==='macro'?'macro':route.split('/')[1]:route==='market'?'us':'overview'))||WORKSPACE_PAGES[0];
 const workspace=WORKSPACES.find(w=>w.label===page.group)||(route.startsWith('market/')?WORKSPACES.find(w=>w.id==='markets'):null);
 return {page,workspace};
}
export function findDestinations(query=''){
 const words=query.trim().toLowerCase().split(/\s+/).filter(Boolean);
 return WORKSPACE_PAGES.filter(p=>words.every(w=>(p.label+' '+p.aliases).toLowerCase().includes(w)));
}

// Routes the page renderer handles. Anything else used to render the Overview
// markup without mounting it (endless "Reading published prices…" under an
// "Investment Lab" title); it is now normalized before rendering.
const ROUTE_ALIASES=Object.freeze({portfolio:'portfolios',research:'quant',journal:'decisions'});
const KNOWN_ROUTE=/^(?:overview|macro|markets|about|library|records|theses|decisions|portfolios(?:\/real)?|portfolio\/[^/]+|(?:theses|decisions)\/[^/]+(?:\/reviews)?|market(?:\/.*)?|quant(?:\/.*)?|data-sources(?:\/.*)?)$/;
export function canonicalRoute(route=''){const value=String(route||'overview');if(KNOWN_ROUTE.test(value))return value;return Object.hasOwn(ROUTE_ALIASES,value)?ROUTE_ALIASES[value]:'overview';}
