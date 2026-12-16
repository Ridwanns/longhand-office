import assert from 'node:assert/strict';

// Reload deliberately returns to Overview. Exercise that contract before
// reopening the instrument or report whose persisted state is being tested.
export async function reloadAndReopen(page){
 const url=page.url();
 await page.reload();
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
