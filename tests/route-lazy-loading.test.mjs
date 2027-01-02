import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,statSync,existsSync} from 'node:fs';
import {versionMacroAssets} from '../scripts/pages-asset-version.mjs';

function staticDeps(entry){
 const seen=new Set(),queue=[entry];
 while(queue.length){
  const cur=queue.pop();
  if(seen.has(cur)||!existsSync(cur))continue;
  seen.add(cur);
  const src=readFileSync(cur,'utf8');
  for(const m of src.matchAll(/(?:^|\n)\s*import\s+(?:[\s\S]*?from\s+)?['"]\.\/([^'"]+\.js)['"]/g))queue.push(m[1]);
 }
 return seen;
}

test('app.js keeps heavy room modules out of the static #overview entry graph',()=>{
 const graph=staticDeps('app.js');
 const totalBytes=[...graph].reduce((sum,f)=>sum+statSync(f).size,0);
 assert.ok(graph.size<70,`Expected compact static graph (<70 modules), got ${graph.size}`);
 assert.ok(totalBytes<750*1024,`Expected compact static bytes (<750 KB), got ${(totalBytes/1024).toFixed(1)} KB`);
 const deferred=[
  'sheet-macro-page.js','sheet-macro-map.js','sheet-macro-sections.js','sheet-macro-calendar.js',
  'sheet-markets-page.js','market-terminal.js',
  'quant-ui.js','research-lab.js','trading-lab.js','simulator-ui.js','lab-workbench.js',
  'market-data-ui.js','complete-backup.js','private-vault-ui.js','workspace-health.js',
  'sheet-records-page.js','sheet-portfolio-page.js','portfolio-signals.js','portfolio-csv.js',
  'portfolio-tools-ui.js','linked-prices.js','office-discovery.js',
  'trading-screener.js'
 ];
 for(const mod of deferred){
  assert.ok(!graph.has(mod),`${mod} should be lazy-loaded rather than statically imported from app.js`);
 }
});

test('research-lab.js defers Trading Lab, Simulators, Workbench and Data Sources until opened',()=>{
 const graph=staticDeps('research-lab.js');
 for(const mod of ['trading-lab.js','simulator-ui.js','lab-workbench.js','market-data-ui.js','market-scan.js','model-comparison.js']){
  assert.ok(!graph.has(mod),`${mod} should load dynamically from research-lab.js`);
 }
});

test('Every dynamic room import in app.js, research-lab.js and sheet-skin.js exists and is versioned for Pages',()=>{
 const files=['app.js','research-lab.js','sheet-skin.js'];
 const dynamicTargets=new Set();
 const input={'index.html':'<head></head><script type="module" src="app.js"></script>'};
 for(const f of files){
  const src=readFileSync(f,'utf8');
  input[f]=src;
  for(const m of src.matchAll(/import\(\s*['"]\.\/([^'"]+\.js)['"]\s*\)/g)){
   assert.ok(existsSync(m[1]),`Dynamic import ${m[1]} in ${f} does not exist`);
   dynamicTargets.add(m[1]);
   input[m[1]]=input[m[1]]||'export {};';
  }
 }
 assert.ok(dynamicTargets.size>=20,`Expected >=20 lazy module targets, got ${dynamicTargets.size}`);
 const {version,assets}=versionMacroAssets(input);
 for(const f of files){
  for(const m of readFileSync(f,'utf8').matchAll(/import\(\s*['"]\.\/([^'"]+\.js)['"]\s*\)/g)){
   assert.ok(assets[f].includes(`./${m[1]}?office=${version}`),`Dynamic import ./${m[1]} in ${f} was not versioned for Pages`);
  }
 }
});

test('index.html does not eagerly modulepreload deferred Quant/Simulator modules and keeps Pages build contracts intact',()=>{
 const html=readFileSync('index.html','utf8');
 for(const deferred of ['rise-probability.js','forecast-panel.js','adaptive-forecast.js','shrinkage-forecast.js','lab-workbench.js','simulator-ui.js','market-stream.js','office-discovery.js']){
  assert.ok(!html.includes(`href="${deferred}"`),`index.html should not eagerly preload ${deferred}`);
 }
 assert.ok(html.includes('<title>Longhand Office</title>'));
 assert.ok(html.includes('<script type="module" src="app.js"></script>'));
 const app=readFileSync('app.js','utf8');
 assert.ok(app.includes("let KEY=preview?RECORD_KEY+'.'+previewKind+'-preview':RECORD_KEY;"));
 assert.ok(app.includes("+button('Fetch IDX close','flowless',`data-id=\"${esc(p.id)}\"`,true)"));
 assert.ok(app.includes('<p>Your project folder is inside OneDrive; source files and any backups you save there may sync with your OneDrive account. Browser records are not written to that folder by this app.</p>'));
});
