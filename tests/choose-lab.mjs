export async function chooseLab(page,view){
 const chapter=page.locator('.research-views .lab-chapter').filter({has:page.locator('a[data-lab-view="'+view+'"]')});
 const link=chapter.locator('a[data-lab-view="'+view+'"]');
 if(!await link.isVisible())await chapter.locator('summary').click();
 await link.click();
 await page.locator('#lab-'+view).waitFor({state:'visible'});
}
