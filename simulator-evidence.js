// Reviewed on 2026-12-14. See docs/simulator-review-2026-12-14.md.
// Corrections are tied to the original bar. A vendor revision invalidates the match.
// IDX: ticker, session, original O/H/L/C, verified fields on the same price basis,
// optional split ratio. FT checked against IDX archive or S&P Global via Stock Analysis.
const idx=[
 ["AMIN","2022-12-30",[106,108,106,105],{"low":105.0}],
 ["BAYU","2023-01-02",[1000,1000,980,1050],{"high":1050.0}],
 ["BAYU","2023-02-15",[970,970,950,980],{"high":980.0}],
 ["BISI","2022-12-30",[1565,1590,1560,1600],{"high":1600.0}],
 ["BLOG","2026-07-17",[368,368,348,354],{"open":370.0,"high":370.0}],
 ["BLOG","2026-09-02",[380,382,378,378],{"open":382.0}],
 ["BRNA","2023-02-15",[930,945,900,955],{"high":955.0}],
 ["BSIM","2022-12-30",[855,870,855,845],{"low":845.0}],
 ["BTON","2022-12-30",[420,420,410,432],{"high":432.0}],
 ["BUAH","2022-12-30",[440,442.5,440,445],{"high":445.0},[2,1]],
 ["BUKK","2022-12-30",[1180,1185,1150,1200],{"high":1200.0}],
 ["CDIA","2026-11-26",[378,414,376,400],{"open":376.0}],
 ["CHEK","2026-07-17",[132,136,130,134],{"open":131.0}],
 ["CHEK","2026-09-02",[134,135,133,135],{"open":133.0}],
 ["CLAY","2022-12-30",[580,625,560,720],{"high":720.0}],
 ["COIN","2026-09-02",[835,835,810,825],{"open":830.0}],
 ["COIN","2026-11-26",[354,370,346,352],{"open":352.0}],
 ["DMND","2023-02-07",[800,800,795,810],{"high":810.0}],
 ["EMAS","2026-07-17",[5700,5825,5600,5725],{"open":5725.0}],
 ["EMMI","2026-07-17",[462,462,434,448],{"open":464.0,"high":464.0}],
 ["EMMI","2026-09-02",[344,350,338,342],{"open":346.0}],
 ["GEMA","2022-12-05",[266,266,262,280],{"high":280.0}],
 ["GOLD","2022-12-30",[318,318,316,320],{"high":320.0}],
 ["INAI","2022-12-30",[258,258,246,264],{"high":264.0}],
 ["INCI","2023-02-07",[628.0555419921875,632.7777709960938,623.3333129882812,637.5],{"high":637.5},[18,17]],
 ["INPC","2022-12-30",[72,74,72,71],{"low":71.0}],
 ["INPP","2022-12-30",[400,428,400,446],{"high":446.0}],
 ["JECC","2022-12-30",[978,980,978,988],{"high":988.0},[5,1]],
 ["JELI","2026-09-02",[600,605,590,600],{"open":595.0}],
 ["JIHD","2022-12-30",[350,350,348,352],{"high":352.0}],
 ["JSPT","2023-02-22",[840,840,830,860],{"high":860.0}],
 ["LFLO","2022-08-29",[69,69,69,70],{"high":70.0}],
 ["MERI","2026-09-02",[122,123,121,123],{"open":123.0}],
 ["PGJO","2022-12-28",[79,79,78,80],{"high":80.0}],
 ["PGJO","2023-02-22",[70,70,70,72],{"high":72.0}],
 ["PGJO","2023-02-24",[70,70,69,71],{"high":71.0}],
 ["PGJO","2023-03-24",[70,70,70,71],{"high":71.0}],
 ["PTSP","2023-01-11",[3380,3380,3380,3310],{"low":3310.0}],
 ["ROCK","2022-08-29",[432,432,432,440],{"high":440.0}],
 ["SAFE","2022-12-05",[200,200,199,202],{"high":202.0}],
 ["TRST","2022-06-29",[720,725,715,735],{"high":735.0}],
 ["UNSP","2023-01-02",[131,134,131,129],{"low":129.0}],
];

// US: include volume in the fingerprint because the SPCX snapshot was partial.
const us=[
 ['SHEL','2023-01-24',[51.2599983215332,58.400001525878906,56.2599983215332,57.9900016784668,3125185],{open:56.26}],
 ['SPCX','2026-06-16',[200.50999450683594,225.63999938964844,199.97999572753906,211.38999938964844,195401600],{low:195.13,rawClose:201.80,volume:322149300}]
];
const index=new Map();
for(const [market,records] of [['IDX',idx],['US',us]]){
 for(const [ticker,date,before,changes,ratio] of records)index.set(market+'-'+ticker+'/'+date,{before,changes,ratio});
}
const fields=['open','high','low','rawClose','volume'];

export function reviewBar(metadata,bar){
 const {market,ticker}=metadata;
 const item=index.get(market+'-'+ticker+'/'+bar.date);
 if(!item||!item.before.every((v,i)=>bar[fields[i]]===v))return bar;
 const {changes,ratio}=item;
 const splits=Object.values(metadata.corporateActions?.splits||{}).filter(s=>s.date>bar.timestamp);
 if(ratio){
  if(splits.length!==1||splits[0].numerator!==ratio[0]||splits[0].denominator!==ratio[1])return bar;
 }else if(splits.length)return bar;
 const source=market==='US'?'Nasdaq':'Financial Times'+(ratio?' · split '+ratio.join(':'):'');
 const url=market==='US'?'https://api.nasdaq.com/api/quote/'+ticker+'/historical?assetclass=stocks&fromdate='+bar.date.slice(0,4)+'-01-01&limit=5000':
  'https://markets.ft.com/data/equities/tearsheet/historical?s='+ticker+':JKT';
 const original=Object.fromEntries(Object.keys(changes).map(k=>[k,bar[k]]));
 return {...bar,...changes,review:{date:bar.date,source,url,original,changes:{...changes}}};
}
