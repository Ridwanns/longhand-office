import {mountEquityMap} from './equity-map.js';
import {mountGlobalMarket} from './global-markets.js';
// Sheet 03 shares the Overview console surfaces and the Office sheet switcher.
import {loadSheetData,hostSheet} from './sheet-host.js';
import {mountMarketsDesks} from './sheet-markets-desks.js';
import {mountMarketsLead} from './sheet-markets-lead.js';
import {mountSheetViews} from './sheet-views.js';
let host=null;
export function marketsSheetPage(){return `<div class="lh-sheet lh-sheet-markets cc" data-sheet="markets">
<nav class="mtabs" id="mtabs" aria-label="Markets desk sections"></nav>
<div class="lh-sheet-body cc-grid">
<section class="msec lead-sec cc-panel"><h1 id="mk-head">Markets</h1><p class="dek" id="mk-dek" role="status">Loading published closes…</p><div class="global-market"></div><div class="equity-map" role="region" aria-label="US market heatmap">Loading market heatmap…</div></section>
<section class="msec" id="indices"><div class="panel glass"></div></section>
<section class="msec cc-panel mk-breadth" data-breadth aria-label="Session breadth"></section>
<section class="msec" id="us"><div class="panel glass mk-desk"></div></section>
<section class="msec" id="idx"><div class="panel glass mk-desk"></div></section>
<section class="msec" id="bonds"><div class="panel glass ust cc-panel"></div></section>
<section class="msec" id="bondetf"><div class="panel glass mk-desk"></div></section>
<section class="msec" id="commodities"><div class="panel glass mk-desk"></div></section>
<section class="msec" id="msources"><div class="panel glass cc-panel"></div></section></div>
<details class="lh-about"><summary>About the data</summary><div class="lh-sheet-foot"><span>Prices use completed sessions from Yahoo Finance. The US Treasury publishes the yield curve.</span><span>For research only. Longhand does not place orders.</span></div></details></div>`;}
export async function mountMarketsSheet(){
 const root=document.querySelector('.lh-sheet[data-sheet="markets"]');if(!root)return;host?.stop();host=hostSheet(root);const own=host;
 try{await loadSheetData(['markets-sheet']);}
 catch{if(root.isConnected)root.querySelector('#mk-dek').textContent='Unavailable · The published Markets sheet could not be read.';return;}
 if(!root.isConnected||own!==host)return;
 const openChart=mountGlobalMarket(root.querySelector('.global-market'),host.onStop);
 mountEquityMap(root.querySelector('.equity-map'),host.onStop,openChart);
 const ensureDesk=mountMarketsDesks(new URL('./sheet-data/',import.meta.url),host.listen,host.onStop);
 mountMarketsLead();mountSheetViews(host.listen,'markets',ensureDesk);
}
