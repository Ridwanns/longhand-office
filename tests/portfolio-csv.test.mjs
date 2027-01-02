import test from 'node:test';
import assert from 'node:assert/strict';
import {
 parseCsvRows,csvCell,validateTransactionCsv,exportPortfolioTransactionsCsv,
 exportScanCsv,exportSignalsCsv,TRANSACTION_CSV_TEMPLATE
} from '../portfolio-csv.js';
import {prepareSignals} from '../signal-math.js';

const basePortfolio=()=>({
 id:'p-csv',name:'Core Paper',mode:'paper',currency:'USD',openingCash:10000,
 transactions:[
  {id:'ex-1',sequence:1,date:'2026-12-01',side:'Buy',symbol:'AAPL',quantity:5,price:200,fee:1,note:'Initial lot'}
 ]
});

test('parseCsvRows handles BOM, RFC 4180 quotes, multiline notes and rejects malformed quoting',()=>{
 const raw='\uFEFFdate,side,symbol,note\r\n2026-12-10,Buy,AAPL,"First ""lot""\nline two"\r\n';
 assert.deepEqual(parseCsvRows(raw),[
  ['date','side','symbol','note'],
  ['2026-12-10','Buy','AAPL','First "lot"\nline two']
 ]);
 for(const bad of ['"unterminated','a,"b"c,d','a,b"c,d']){
  assert.throws(()=>parseCsvRows(bad));
 }
});

test('csvCell neutralizes spreadsheet formula prefixes on strings while preserving plain numbers',()=>{
 assert.equal(csvCell('=SUM(A1:A2)'),"'=SUM(A1:A2)");
 assert.equal(csvCell('+cmd|a'),"'+cmd|a");
 assert.equal(csvCell('-2+3'),"'-2+3");
 assert.equal(csvCell('@HYPERLINK("x")'),'"\'@HYPERLINK(""x"")"');
 assert.equal(csvCell(-12.5),'-12.5');
 assert.equal(csvCell(null),'');
 assert.equal(csvCell(NaN),'');
});

test('validateTransactionCsv validates sequentially through ledger rules, flags duplicates and never mutates input',()=>{
 const p=basePortfolio(),before=JSON.stringify(p);
 const csv=[
  'Trade Date,Action,Ticker,Qty,Unit Price,Commission,Memo',
  '2026-12-01,Buy,aapl,5,200,1,Duplicate check',
  '2026-12-05,sell,AAPL,4,220,2,Trim position'
 ].join('\n');
 const res=validateTransactionCsv(csv,p);
 assert.equal(res.ok,true);
 assert.equal(res.errors.length,0);
 assert.equal(res.validTransactions.length,2);
 assert.equal(res.duplicateCount,1);
 assert.equal(res.summary.buys,1);
 assert.equal(res.summary.sells,1);
 assert.equal(res.summary.openPositions,1);
 assert.equal(res.summary.resultingCash,8876);
 assert.equal(JSON.stringify(p),before);
});

test('validateTransactionCsv rejects short sales, insufficient cash, invalid dates and malformed decimals',()=>{
 const p=basePortfolio();
 const oversell='date,side,symbol,quantity,price,fee\n2026-12-02,Sell,AAPL,99,210,0\n';
 const r1=validateTransactionCsv(oversell,p);
 assert.equal(r1.ok,false);
 assert.match(r1.errors[0].message,/exceeds recorded holdings/i);

 const noCash='date,side,symbol,quantity,price,fee\n2026-12-02,Buy,MSFT,100,200,0\n';
 const r2=validateTransactionCsv(noCash,p);
 assert.equal(r2.ok,false);
 assert.match(r2.errors[0].message,/Insufficient recorded cash/i);

 const badFormat='date,side,symbol,quantity,price,fee\n2026-02-30,Hold,AAPL,"1,000",10.1234567,-1\n';
 const r3=validateTransactionCsv(badFormat,p);
 assert.equal(r3.ok,false);
 assert.match(r3.errors[0].message,/YYYY-MM-DD/);
 assert.match(r3.errors[0].message,/Buy or Sell/);
 assert.match(r3.errors[0].message,/plain decimal/);
 assert.match(r3.errors[0].message,/six decimal/);
 assert.match(r3.errors[0].message,/negative/);

 const tmpl=validateTransactionCsv(TRANSACTION_CSV_TEMPLATE,p);
 assert.equal(tmpl.ok,true);
});

test('exportPortfolioTransactionsCsv exports accurate ledger columns and formula-safe notes',()=>{
 const p=basePortfolio();
 p.transactions.push({id:'ex-2',sequence:2,date:'2026-12-10',side:'Sell',symbol:'AAPL',quantity:2,price:250,fee:2,note:'=trim'});
 const csv=exportPortfolioTransactionsCsv(p);
 const rows=parseCsvRows(csv);
 assert.equal(rows.length,3);
 assert.equal(rows[0][0],'date');
 assert.equal(rows[0][10],'portfolio_mode');
 assert.equal(rows[2][1],'Sell');
 assert.equal(rows[2][6],'498');
 assert.equal(rows[2][11],"'=trim");
});

test('exportScanCsv and exportSignalsCsv include provenance dates, blank missing values and formula safety',()=>{
 const rows=[
  {ticker:'AAPL',name:'=Apple, Inc.',sector:'Technology',day:1.5,pe:25,
   returns:[[2,1],[5,2],[10,4]],path:[100,99,98,96,97,99,103],
   windows:[null,{momentum:80,stability:70,risk:30,expanded:75,score:72,signal:1},null],
   activity:{points:60,volume:1500000},finance:{yield:4},yieldRank:70,profitRank:80,rvol:1.6},
  {ticker:'MISSING',name:'Sparse Corp',sector:null,day:null,pe:null,
   returns:[null,null,null],path:[100],windows:[null,null,null],
   activity:null,finance:{yield:null},yieldRank:null,profitRank:null}
 ];
 const g={market:'US',currency:'USD',breadth:{date:'2026-12-31'},history:[100,100,100,100,100,100,101].map(close=>({close})),rows};
 prepareSignals(g,1);
 const scanCsv=exportScanCsv(g,rows,{desk:'screener',windowIndex:1,description:'My US holdings',scanAt:'2027-01-02T07:06:01Z'});
 const parsedScan=parseCsvRows(scanCsv);
 assert.equal(parsedScan.length,3);
 assert.equal(parsedScan[1][1],'2026-12-31');
 assert.equal(parsedScan[1][7],"'=Apple, Inc.");
 assert.match(parsedScan[1].at(-1),/not a return prediction/i);
 assert.equal(parsedScan[2][8],'Unclassified');
 assert.equal(parsedScan[2][9],'');
 assert.doesNotMatch(scanCsv,/NaN|undefined/);

 const sigCsv=exportSignalsCsv(g,rows,{mode:'consensus',windowIndex:1,description:'My holdings',scanAt:'2027-01-02T07:06:01Z'});
 const parsedSig=parseCsvRows(sigCsv);
 assert.equal(parsedSig.length,3);
 assert.equal(parsedSig[1][4],'consensus');
 assert.equal(parsedSig[1][9],'72');
 assert.equal(parsedSig[2][9],'');
});
