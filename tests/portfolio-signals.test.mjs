import test from 'node:test';
import assert from 'node:assert/strict';
import {
 setPortfolioReader,readPortfolios,portfolioHoldingsIndex,holdingFor,holdingSummaryText,holdingTagText,
 portfolioSignalSnapshot,signalThesisSeed,paperSizingMath,latestAtrFromHistory
} from '../portfolio-signals.js';
import {versionMacroAssets} from '../scripts/pages-asset-version.mjs';

const makeRow=(ticker,change,sector='Technology',extra={})=>({
 ticker,name:ticker+' Corp',sector,day:1.25,pe:22.5,
 returns:[[change,change-1],[change*2,change*2-1.5],[change*3,change*3-2]],
 path:[100,99,98,96,97,99,103],
 windows:[
  {signal:1,turn:1,momentum:78,stability:72,risk:28,expanded:74,score:71,vol:1.4,downside:0.9,maxDD:4.2,dd:0,flat:false},
  {signal:1,turn:1,momentum:80,stability:70,risk:30,expanded:76,score:72,vol:1.5,downside:1.0,maxDD:6.5,dd:1.0,flat:false},
  {signal:0,turn:0,momentum:65,stability:60,risk:40,expanded:68,score:65,vol:1.6,downside:1.1,maxDD:9.0,dd:2.0,flat:false}
 ],
 activity:{points:65,volume:2500000},
 finance:{yield:4.5,quality:18.2,basis:'equity',statement:{end:'2026-09-30'}},
 yieldRank:75,profitRank:80,rvol:1.8,
 ...extra
});

const scanGroup=(market,currency,rows)=>({
 market,currency,index:market==='IDX'?'^JKSE':'^GSPC',
 breadth:{date:'2026-12-31',reference:'2026-12-30',up:rows.length,flat:0,down:0,universe:rows.length},
 history:[100,100,100,100,100,100,101].map((close,i)=>({date:`2026-12-${String(25+i).padStart(2,'0')}`,close})),
 rows
});

test('portfolioHoldingsIndex separates markets, normalizes symbols, ignores closed positions and preserves Real/Paper labels',()=>{
 const portfolios=[
  {id:'p1',name:'US Paper',mode:'paper',currency:'USD',openingCash:10000,transactions:[
   {id:'t1',date:'2026-12-01',side:'Buy',symbol:'AAPL',quantity:10,price:200,fee:1,note:''},
   {id:'t2',date:'2026-12-02',side:'Buy',symbol:'BRK.B',quantity:2,price:400,fee:0,note:''},
   {id:'t3',date:'2026-12-03',side:'Buy',symbol:'MSFT',quantity:5,price:300,fee:0,note:''},
   {id:'t4',date:'2026-12-04',side:'Sell',symbol:'MSFT',quantity:5,price:310,fee:0,note:''}
  ]},
  {id:'p2',name:'US Real',mode:'real',currency:'USD',openingCash:null,transactions:[
   {id:'t5',date:'2026-12-01',side:'Buy',symbol:'AAPL',quantity:4,price:195,fee:0,note:''}
  ]},
  {id:'p3',name:'IDX Real',mode:'real',currency:'IDR',openingCash:null,transactions:[
   {id:'t6',date:'2026-12-01',side:'Buy',symbol:'BBCA.JK',quantity:500,price:9500,fee:0,note:''}
  ]},
  {id:'p4',name:'EUR Other',mode:'paper',currency:'EUR',openingCash:1000,transactions:[
   {id:'t7',date:'2026-12-01',side:'Buy',symbol:'SAP',quantity:2,price:200,fee:0,note:''}
  ]}
 ];
 const before=JSON.stringify(portfolios);
 setPortfolioReader(()=>portfolios);
 assert.equal(readPortfolios().length,4);
 const idx=portfolioHoldingsIndex();
 assert.deepEqual([...idx.US.keys()].sort(),['AAPL','BRK-B']);
 assert.deepEqual([...idx.IDX.keys()],['BBCA']);
 const aapl=holdingFor('US','AAPL');
 assert.equal(aapl.totalQuantity,14);
 assert.equal(aapl.realCount,1);
 assert.equal(aapl.paperCount,1);
 assert.equal(holdingTagText(aapl),'Real + Paper');
 assert.match(holdingSummaryText(aapl),/Paper: US Paper \(10\) · Real: US Real \(4\)/);
 assert.equal(holdingTagText(holdingFor('IDX','BBCA')),'Real');
 assert.equal(JSON.stringify(portfolios),before);
 setPortfolioReader(()=>[]);
});

test('portfolioSignalSnapshot computes matched overlay without imputing missing ranks or unsupported currencies',()=>{
 const aapl=makeRow('AAPL',4,'Technology');
 const nvda=makeRow('NVDA',6,'Technology',{yieldRank:null,rvol:null,windows:[
  {signal:0,turn:0,momentum:90,stability:20,risk:80,expanded:null,score:null,vol:3.1,downside:2.2,maxDD:15,dd:5,flat:false},
  {signal:0,turn:0,momentum:90,stability:20,risk:80,expanded:null,score:null,vol:3.1,downside:2.2,maxDD:15,dd:5,flat:false},
  null
 ]});
 const g=scanGroup('US','USD',[aapl,nvda]);
 const p={id:'p1',name:'Core',mode:'paper',currency:'USD',openingCash:10000,transactions:[
  {id:'1',date:'2026-12-01',side:'Buy',symbol:'AAPL',quantity:5,price:200,fee:0,note:''},
  {id:'2',date:'2026-12-01',side:'Buy',symbol:'NVDA',quantity:3,price:120,fee:0,note:''},
  {id:'3',date:'2026-12-01',side:'Buy',symbol:'UNLISTED',quantity:1,price:50,fee:0,note:''}
 ]};
 const snap=portfolioSignalSnapshot(p,g,1);
 assert.equal(snap.supported,true);
 assert.equal(snap.asOf,'2026-12-31');
 assert.equal(snap.sessions,20);
 assert.equal(snap.summary.totalHoldings,3);
 assert.equal(snap.summary.matchedCount,2);
 assert.equal(snap.summary.consensusCount,1);
 assert.equal(snap.summary.avgConsensus,74);
 assert.equal(snap.summary.radarMeasured,1);
 assert.equal(snap.summary.radarActive,1);
 assert.equal(snap.summary.elevatedRisk,1);
 assert.equal(snap.rows[0].consensus,74);
 assert.equal(snap.rows[0].radar,4);
 assert.equal(snap.rows[1].consensus,null);
 assert.equal(snap.rows[1].radar,null);
 assert.equal(snap.rows[1].risk,80);
 assert.equal(snap.rows[2].matched,false);

 const eurSnap=portfolioSignalSnapshot({...p,currency:'EUR',transactions:[{id:'4',date:'2026-12-01',side:'Buy',symbol:'SAP',quantity:1,price:100,fee:0,note:''}]},g,1);
 assert.equal(eurSnap.supported,false);
 assert.match(eurSnap.reason,/USD \(US\) and IDR \(IDX\)/);
});

test('signalThesisSeed produces dated observed evidence and risks with IDX suffix and no undefined/NaN text',()=>{
 const bbca=makeRow('BBCA',3,'Financial Services');
 const bbri=makeRow('BBRI',1,'Financial Services');
 const g=scanGroup('IDX','IDR',[bbca,bbri]);
 const seed=signalThesisSeed(g,bbca,1);
 assert.equal(seed.fields.symbol,'BBCA.JK');
 assert.match(seed.fields.title,/BBCA — IDX signal review \(2026-12-31\)/);
 assert.match(seed.fields.evidence,/not a return forecast/i);
 assert.match(seed.fields.evidence,/Consensus 74\.00/);
 assert.match(seed.fields.risks,/Risk rank 30\.00/);
 assert.doesNotMatch(seed.fields.evidence+seed.fields.risks,/undefined|NaN/);
 assert.ok(seed.fields.evidence.length<20000);
});

test('paperSizingMath handles risk sizing, budget sizing, IDX 100-share lots and cash limits accurately',()=>{
 const usRisk=paperSizingMath({mode:'risk',riskBudget:250,price:100,stopPrice:95,fee:2,lotSize:1,cashBalance:6000});
 assert.equal(usRisk.valid,true);
 assert.equal(usRisk.shares,50);
 assert.equal(usRisk.notional,5000);
 assert.equal(usRisk.totalCost,5002);
 assert.equal(usRisk.riskAtStop,250);
 assert.equal(usRisk.exceedsCash,false);

 const idxLot=paperSizingMath({mode:'risk',riskBudget:1000000,price:9500,stopPrice:9000,fee:10000,lotSize:100,cashBalance:10000000});
 assert.equal(idxLot.valid,true);
 assert.equal(idxLot.shares,2000);
 assert.equal(idxLot.lots,20);
 assert.equal(idxLot.totalCost,19010000);
 assert.equal(idxLot.exceedsCash,true);

 const budget=paperSizingMath({mode:'budget',budget:1000,price:240,stopPrice:220,fee:10,lotSize:1,cashBalance:2000});
 assert.equal(budget.valid,true);
 assert.equal(budget.shares,4);
 assert.equal(budget.totalCost,970);

 assert.equal(paperSizingMath({mode:'risk',riskBudget:100,price:100,stopPrice:105}).valid,false);
 assert.equal(paperSizingMath({mode:'budget',budget:50,price:100,lotSize:1}).valid,false);
});

test('latestAtrFromHistory computes ATR(14) from verified OHLC history and rejects mismatched identity',()=>{
 const rows=Array.from({length:25},(_,i)=>{
  const date=`2026-11-${String(i+1).padStart(2,'0')}`;
  const close=100+i;
  return {date,open:close-0.5,high:close+2,low:close-2,rawClose:close,adjustedClose:close,volume:10000,complete:true};
 });
 const entry={market:'US',ticker:'AAPL',currency:'USD',rows:25,modelCutoff:'2026-11-25',retrievedAt:'2026-12-01T00:00:00Z'};
 const history={
  metadata:{
   provider:'yahoo',market:'US',ticker:'AAPL',currency:'USD',listing:'NMS',instrumentType:'EQUITY',
   timezone:'America/New_York',retrievedAt:entry.retrievedAt,sourceHash:'a'.repeat(64),
   sourceUrl:'https://finance.yahoo.com/quote/AAPL/',corporateActions:{}
  },
  rows
 };
 const res=latestAtrFromHistory(history,entry);
 assert.ok(res);
 assert.equal(res.close,124);
 assert.equal(res.date,'2026-11-25');
 assert.ok(Number.isFinite(res.atr14)&&res.atr14>0);
 assert.equal(latestAtrFromHistory(history,{...entry,ticker:'MSFT'}),null);
});

test('New portfolio integration modules share the Pages asset version identity',()=>{
 const input={
  'index.html':'<head></head><script type="module" src="app.js"></script>',
  'app.js':"import './portfolio-signals.js';import './portfolio-csv.js';import './portfolio-tools-ui.js';",
  'portfolio-signals.js':"import './signal-math.js';",
  'portfolio-csv.js':"import './model.js';",
  'portfolio-tools-ui.js':"import './portfolio-csv.js';import './portfolio-signals.js';"
 };
 const {version,assets}=versionMacroAssets(input);
 for(const mod of ['portfolio-signals.js','portfolio-csv.js','portfolio-tools-ui.js']){
  assert.ok(assets['app.js'].includes(`./${mod}?office=${version}`));
 }
 assert.ok(assets['portfolio-tools-ui.js'].includes(`./portfolio-csv.js?office=${version}`));
 assert.ok(assets['portfolio-tools-ui.js'].includes(`./portfolio-signals.js?office=${version}`));
});
