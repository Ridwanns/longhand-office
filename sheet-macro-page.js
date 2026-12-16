// Sheet 02 Macro: the page markup and its mount. Markup from design/preview/macro.html; the header is the Office's own.
import {loadSheetData,hostSheet} from './sheet-host.js';
import {mountMacroMap} from './sheet-macro-map.js';
import {mountMacroSections} from './sheet-macro-sections.js';
import {calendar} from './sheet-macro-calendar.js';
let host=null;
export function macroSheetPage(){return `<div class="lh-sheet lh-sheet-macro cc" data-sheet="macro"><nav class="mtabs" id="mtabs" aria-label="Macro desk sections"></nav><div class="sheet" id="top"><section><div class="atlas-lead cc-panel"><div class="kicker">Sheet 02 · Macro · Latest reported periods</div><h1 id="headline">Loading indicators…</h1><div class="seg" role="group" aria-label="Map indicator" id="indseg"><button data-i="gdp" class="on">GDP growth</button><button data-i="cpi">Inflation</button><button data-i="policy">Policy rate</button><button data-i="yield">10Y yield</button></div><div class="legend" id="legend"></div><div class="mapcard glass"><svg class="map" id="map" viewBox="0 0 1000 500" role="img" aria-label="World map coloured by the selected indicator. Click a country for its full dossier."><defs><pattern id="hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="5" stroke="var(--cc-ink)" stroke-width="1.1"/></pattern></defs><g id="world"><g id="grat"></g><g id="countries"></g><g id="hatches"></g></g></svg><div class="tip glass" id="tip"></div><div class="mapctl"><button class="iconbtn" id="zfull" aria-label="Expand map" hidden><svg viewBox="0 0 24 24"><path d="M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6"/></svg></button><button class="iconbtn" id="zin" aria-label="Zoom in"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button><button class="iconbtn" id="zout" aria-label="Zoom out"><svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg></button><button class="iconbtn" id="zreset" aria-label="Show whole world"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M4 12h16M12 4c3 3 3 13 0 16M12 4c-3 3-3 13 0 16"/></svg></button></div><button class="atlas-reading" type="button" aria-controls="dossier"></button></div><div class="dek" id="dek"></div></div><aside class="dossier glass cc-panel" id="dossier" aria-live="polite"></aside><div class="duo"><div class="schedule glass cc-panel"><div class="sched-head"><span class="kicker" id="schedk">Schedule</span><input class="find" id="find" type="search" placeholder="Filter country" aria-label="Filter countries"></div><div class="rows" id="rows"></div></div><div class="cal glass cc-panel" id="calendar"></div></div></section></div><section class="msec deep" id="deep"></section><section class="msec" id="cycle"><div class="panel glass cc-panel"></div></section><section class="msec" id="pulse"><div class="panel glass cc-panel"></div></section><section class="msec" id="winds"><div class="panel glass cc-panel"></div></section><section class="msec" id="rates"><div class="panel glass cc-panel"></div></section><section class="msec" id="compare"><div class="panel glass cc-panel"></div></section><section class="msec" id="region"><div class="panel glass cc-panel"></div></section><section class="msec" id="tools"><div class="panel glass cc-panel"></div></section><section class="msec" id="sources"><div class="panel glass cc-panel"></div></section><div class="lh-sheet-foot"><span>Latest values: computed with the Office&rsquo;s own atlas code from the published snapshot. History: the series named under each chart.</span><span>Colour shows magnitude, not an investment signal. Hatching marks an observation the Office flags as outdated.</span><span>Geometry: Natural Earth 1:110m; Singapore drawn as a dot.</span></div></div>`;}
export async function mountMacroSheet(){
 const root=document.querySelector('.lh-sheet[data-sheet="macro"]');if(!root)return;host?.stop();host=hostSheet(root);const own=host;
 try{await loadSheetData(['countries','macro-sheet','cycles','calendar']);}
 catch{if(root.isConnected){root.querySelector('#headline').textContent='Macro data is unavailable right now.';root.querySelector('#dek').textContent='The published macro sheet could not be read. No values are shown in its place.';}return;}
 if(!root.isConnected||own!==host)return;
 // sections first: the map's country dossier uses their cycle chip
 const directory=mountMacroSections(host.listen);
 const rankings=mountMacroMap(host.listen);
 // Give the atlas its first paint before laying out the long tables below it.
 // Never let a late callback write through the shared selectors of another visit.
 const pending=[rankings,()=>calendar(root.querySelector('#calendar')),directory];
 function next(){
  if(!root.isConnected||own!==host)return;
  pending.shift()();
  if(pending.length)requestAnimationFrame(()=>setTimeout(next,0));
 }
 requestAnimationFrame(()=>setTimeout(next,0));
}
