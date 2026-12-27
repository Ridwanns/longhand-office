import assert from 'node:assert/strict';

// Reload deliberately returns market routes to Overview. Exercise that contract before
// reopening the instrument or report whose persisted state is being tested.
export async function reloadAndReopen(page){
 const url=page.url();
 await page.reload();
 if(!new URL(url).hash.startsWith('#market/')){
  await readyRoom(page);
  assert.equal(new URL(page.url()).hash,new URL(url).hash);
  return;
 }
 await page.locator('main[data-room="overview"] .cc-matrix-grid').waitFor();
 assert.equal(new URL(page.url()).hash,'#overview');
 if(new URL(url).hash!=='#overview')await page.goto(url);
}

// Keep the restore scope in the query string when reopening the backup tab.
export async function openBackup(page){
 if(new URL(page.url()).hash!=='#records')await page.goto(new URL('#records',page.url()).href);
 const tab=page.locator('#mtabs [role=tab][data-view=backup]');
 await tab.waitFor();
 if(await tab.getAttribute('aria-selected')!=='true')await tab.click();
 await page.locator('[data-complete-export]').waitFor();
}

export async function readyRoom(page){
 await page.locator('main[data-room=overview] .cc-matrix-grid, main:not([data-room=overview]) :is(h1,h2):visible').first().waitFor({timeout:25000});
}
