// Synthetic inputs only for the isolated browser. Preserve the rest of the
// publication and test the real withholding paths separately.
export async function annualCashflow(page,ticker){
 await page.route('**/data/fundamentals.json',async route=>{
  const response=await route.fetch();
  const json=await response.json();
  const row=json.records.find(r=>r.market==='US'&&r.ticker===ticker);
  const year=new Date(json.publishedAt).getUTCFullYear()-1;
  row.cashflow={frequency:'annual',periodEnd:year+'-12-31',currency:'USD',sector:'Technology',
   cfo:120000000000,capex:-15000000000,netBorrowing:-5000000000,dilutedAverageShares:15000000000};
  row.cashflowError=null;
  row.fiscalPeriodEnd=row.cashflow.periodEnd;
  row.epsTtm=ticker==='NVDA'?null:row.epsTtm;
  await route.fulfill({response,json});
 });
}
