export const MARKET_CATEGORIES={
 us:{label:'US',title:'US stocks & ETFs',description:'Look up US stocks and ETFs by ticker.',source:'Yahoo Finance · regular-session snapshots · real-time unverified.',examples:['AAPL','MSFT','NVDA','BRK-B']},
 idx:{label:'Indonesia',title:'Indonesian stocks',description:'IDX stocks from your local Flowless data.',source:'Local Flowless · daily closing prices (EOD).',examples:['BBCA','BBRI','TLKM','ASII']},
 bonds:{label:'Bonds',title:'Bond ETFs · separate from Treasury yields',description:'Exchange-traded funds holding bonds. These are fund share prices, not individual bonds or government yields.',source:'ETF prices per share in USD. Official US Treasury par yields appear above. Individual bond prices and Indonesian government bond yields are not connected.',instruments:[
  {symbol:'TLT',name:'iShares 20+ Year Treasury Bond ETF',type:'ETF',currency:'USD',unit:'USD / ETF share'},
  {symbol:'IEF',name:'iShares 7–10 Year Treasury Bond ETF',type:'ETF',currency:'USD',unit:'USD / ETF share'},
  {symbol:'LQD',name:'iShares iBoxx $ Investment Grade Corporate Bond ETF',type:'ETF',currency:'USD',unit:'USD / ETF share'},
  ...[['SHY', 'iShares 1–3 Year Treasury Bond ETF'], ['IEI', 'iShares 3–7 Year Treasury Bond ETF'], ['TLH', 'iShares 10–20 Year Treasury Bond ETF'], ['SGOV', 'iShares 0–3 Month Treasury Bond ETF'], ['BIL', 'SPDR 1–3 Month T-Bill ETF'], ['TIP', 'iShares TIPS Bond ETF'], ['STIP', 'iShares 0–5 Year TIPS Bond ETF'], ['VCIT', 'Vanguard Intermediate-Term Corporate Bond ETF'], ['VCSH', 'Vanguard Short-Term Corporate Bond ETF'], ['HYG', 'iShares iBoxx $ High Yield Corporate Bond ETF'], ['JNK', 'SPDR Bloomberg High Yield Bond ETF'], ['BND', 'Vanguard Total Bond Market ETF'], ['AGG', 'iShares Core US Aggregate Bond ETF'], ['EMB', 'iShares J.P. Morgan USD Emerging Markets Bond ETF'], ['EMLC', 'VanEck J.P. Morgan EM Local Currency Bond ETF'], ['BNDX', 'Vanguard Total International Bond ETF']].map(([symbol,name])=>({symbol,name,type:'ETF',currency:'USD',unit:'USD / ETF share'}))]},
 commodities:{label:'Commodities',title:'Commodities',description:'Futures and provider series, with source quotation units and observation dates.',source:'Futures quotes, not spot prices. Contract series may roll; real-time is unverified.',instruments:[
  {symbol:'GC=F',name:'Gold · futures',group:'Metals',type:'FUTURE',currency:'USD',unit:'USD / troy ounce'},
  {symbol:'SI=F',name:'Silver · futures',group:'Metals',type:'FUTURE',currency:'USD',unit:'USD / troy ounce'},
  {symbol:'CL=F',name:'WTI crude oil · futures',group:'Energy',type:'FUTURE',currency:'USD',unit:'USD / barrel'},
  ...[['BZ=F', 'Brent crude oil', 'Energy', 'USD', 'USD / barrel'], ['NG=F', 'Henry Hub natural gas', 'Energy', 'USD', 'USD / MMBtu'], ['RB=F', 'RBOB gasoline', 'Energy', 'USD', 'USD / US gallon'], ['HO=F', 'NY Harbor ULSD / heating oil', 'Energy', 'USD', 'USD / US gallon'], ['TTF=F', 'Dutch TTF natural gas', 'Energy', 'EUR', 'EUR / MWh'], ['HG=F', 'Copper', 'Metals', 'USD', 'USD / pound'], ['PL=F', 'Platinum', 'Metals', 'USD', 'USD / troy ounce'], ['PA=F', 'Palladium', 'Metals', 'USD', 'USD / troy ounce'], ['ZC=F', 'Corn', 'Agriculture', 'USX', 'US cents / bushel'], ['ZW=F', 'Chicago SRW wheat', 'Agriculture', 'USX', 'US cents / bushel'], ['ZS=F', 'Soybeans', 'Agriculture', 'USX', 'US cents / bushel'], ['ZM=F', 'Soybean meal', 'Agriculture', 'USD', 'USD / short ton'], ['ZL=F', 'Soybean oil', 'Agriculture', 'USX', 'US cents / pound'], ['ZO=F', 'Oats', 'Agriculture', 'USX', 'US cents / bushel'], ['ZR=F', 'Rough rice', 'Agriculture', 'USD', 'USD / hundredweight'], ['KC=F', 'Coffee C', 'Agriculture', 'USX', 'US cents / pound'], ['SB=F', 'Sugar No. 11', 'Agriculture', 'USX', 'US cents / pound'], ['CC=F', 'Cocoa', 'Agriculture', 'USD', 'USD / metric tonne'], ['CT=F', 'Cotton No. 2', 'Agriculture', 'USX', 'US cents / pound'], ['OJ=F', 'Frozen concentrated orange juice', 'Agriculture', 'USX', 'US cents / pound'], ['LE=F', 'Live cattle', 'Livestock', 'USX', 'US cents / pound'], ['GF=F', 'Feeder cattle', 'Livestock', 'USX', 'US cents / pound'], ['HE=F', 'Lean hogs', 'Livestock', 'USX', 'US cents / pound']].map(([symbol,name,group,currency,unit])=>({symbol,name:name+' · futures',group,type:'FUTURE',currency,unit})),
  {symbol:'MTF=F',name:'API2 coal · provider series',group:'Energy',type:'ALTSYMBOL',currency:'USD',unit:'USD / metric tonne'}]},
 macro:{label:'Macro and indices',title:'Global index context',description:'Major index levels from separate market snapshots.',source:'Index levels in points, not macroeconomic growth rates. Each quote has its own timestamp. These global instruments do not represent a complete regional market or capital-flow feed.',instruments:[
  {symbol:'^GSPC',name:'S&P 500',type:'INDEX',currency:'USD',unit:'index points'},
  {symbol:'^IXIC',name:'Nasdaq Composite',type:'INDEX',currency:'USD',unit:'index points'},
  {symbol:'^DJI',name:'Dow Jones Industrial Average',type:'INDEX',currency:'USD',unit:'index points'},
  {symbol:'^JKSE',name:'IHSG / IDX Composite',type:'INDEX',currency:'IDR',unit:'index points'},
  {symbol:'^VIX',name:'CBOE VIX',type:'INDEX',currency:'USD',unit:'index points'}]}
};
// Yahoo relabels some front-month futures series as ALTSYMBOL when a contract
// rolls (NYMEX TTF=F in Oct 2026, ICE US Sugar No. 11 SB=F in Nov 2026). Each
// alias is pinned to its verified listing exchange; the contract class stays
// FUTURE and no currency or unit conversion is applied.
const PROVIDER_ALIAS_EXCHANGES=Object.freeze({'TTF=F':'NYM','SB=F':'NYB','OJ=F':'NYB'});
// Cotton No. 2 is quoted in cents/lb on ICE Futures US. Do not mix in the
// old NYM provider alias. https://www.ice.com/products/254/cotton-no-2-futures/specs
export const marketProviderTypeMatches=(instrument,type,exchange)=>instrument.symbol==='CT=F'
 ? type==='FUTURE'&&exchange==='NYB'
 : type===instrument.type||instrument.type==='FUTURE'&&type==='ALTSYMBOL'&&Object.hasOwn(PROVIDER_ALIAS_EXCHANGES,instrument.symbol)&&exchange===PROVIDER_ALIAS_EXCHANGES[instrument.symbol];
