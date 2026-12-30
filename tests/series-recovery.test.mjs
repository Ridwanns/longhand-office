import {test} from 'node:test';
import assert from 'node:assert/strict';
import {imfSeries,yearlyGrowth} from '../scripts/alternate-macro.mjs';
import {nasdaqHistory,stockAnalysisHistory,publicSymbol,indexPrices} from '../scripts/alternate-prices.mjs';
import {verifySeries} from '../scripts/refresh-series.mjs';
import {directory,priceBars} from '../market-directory.js';
import {usAlternateListing} from '../public-quote-contract.js';

test('Compare only like quarters in constant prices',()=>{
 assert.deepEqual(yearlyGrowth([['2020-01-01',2],['2020-04-01',6],['2021-01-01',3],['2022-04-01',40]]),[['2021-01-01',50]]);
});
test('IMF rows preserve the native frequency, subject and reporting country',()=>{
 const csv='DATAFLOW,COUNTRY,INDICATOR,FREQUENCY,TIME_PERIOD,OBS_VALUE,SCALE\nIMF.STA:QNEA(7.0.0),BRN,B1GQ,Q,2024-Q2,11,0\nIMF.STA:QNEA(7.0.0),BRN,P3,Q,2024-Q2,80,0\nIMF.STA:QNEA(7.0.0),LAO,B1GQ,Q,2024-Q2,27,0';
 const spec={COUNTRY:'BRN',INDICATOR:'B1GQ',FREQUENCY:'Q'};
 assert.deepEqual(imfSeries(csv,'QNEA',spec),[['2024-04-01',11]]);
 assert.throws(()=>imfSeries(csv.replace('11,0','11,3'),'QNEA',spec),/units/);
 assert.throws(()=>imfSeries(csv,'CPI',spec),/dataflow/);
});
test('New warrant listings preserve exact share class and exchange identity',()=>{
 assert.equal(usAlternateListing('LUCYW').ticker,'LUCYW');
 assert.equal(usAlternateListing('MZYX-WT').ticker,'MZYX.WS');
 assert.equal(usAlternateListing('NE-WTA').ticker,'NE.WS.A');
 assert.equal(publicSymbol('NE-WTA'),'NE.WSA');
 assert.equal(usAlternateListing('NE'),undefined);
 const other='<title>Company (NE) Stock Price History</title>';
 assert.deepEqual(stockAnalysisHistory(other,'NE-WTA'),[]);
});
test('US history requires a symbol match, positive USD prices and sensible candles',()=>{
 const rows=[{date:'01/02/2026',close:'$1.25',open:'$1.10',high:'$1.50',low:'$1',volume:'1,002'},
  {date:'01/01/2026',close:'$1.20',open:'$0',high:'$1.50',low:'$1',volume:'N/A'}];
 const raw=JSON.stringify({status:{rCode:200},data:{symbol:'ACAAW',tradesTable:{headers:{close:'Close/Last'},rows}}});
 assert.deepEqual(nasdaqHistory(raw,'ACAA'),[]);
 const points=nasdaqHistory(raw,'ACAAW');
 assert.deepEqual(points,[['2026-01-01',1.2],['2026-01-02',1.25,1.1,1.5,1,1002]]);
 assert.equal(priceBars({points})[0].high,undefined);
});
test('Supplement publication rejects duplicate dates, future prices, reversed bars and untrusted URLs',()=>{
 const id='quote:us:ACAAW',s={label:'ACAAW',source:'Nasdaq',sourceUrl:'https://www.nasdaq.com/market-activity/stocks/acaaw/historical',note:'Daily',unit:'USD',frequency:'D',retrievedAt:'2024-01-04T10:00:00Z',points:[['2024-01-02',1]]};
 assert.equal(verifySeries(id,s),s);
 for(const extra of [{points:[...s.points,...s.points]},{points:[['2024-01-08',1]]},{points:[['2024-01-02',2,3,1,1,0]]},{sourceUrl:'https://www.nasdaq.com.invalid/'}])assert.throws(()=>verifySeries(id,{...s,...extra}));
 assert.equal(indexPrices([{quotes:{'us:ACAAW':{quote:{symbol:'ACAA'}}}}]).size,0);
});
test('Directory includes archived alternate prices and when-issued instruments with their exact symbol',()=>{
 const q={market:'US',currency:'USD',marketDate:'2026-01-02',price:2};
 const feed={quotes:{'us:KBR-WI':{quote:{...q,symbol:'KBR-WI'}}},supplement:{prices:{'us:ACAAW':{quote:{...q,symbol:'ACAAW'},archived:true}},charts:{'us:ACAAW':'D'}}};
 const data=directory(feed);
 assert.deepEqual(data.map(q=>q.symbol),['ACAAW','KBR-WI']);
 assert.equal(data[0].archived,true);
});
