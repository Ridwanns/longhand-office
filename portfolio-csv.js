// Pure RFC 4180 CSV import validation and formula-safe CSV export for Portfolios, Screener and Stock Signals.
import {checkTransaction,ledger,nextSequence} from './model.js';
import {signalFor} from './signal-math.js';

const MAX_CSV_BYTES=5*1024*1024;
const MAX_IMPORT_ROWS=5000;
const WINDOWS=[5,20,60];
const ISO_DATE=/^\d{4}-\d{2}-\d{2}$/;
const FORMULA_PREFIX=/^[=+\-@\t\r]/;
const HEADER_MAP={
 date:'date',trade_date:'date',tradedate:'date',transaction_date:'date',
 side:'side',action:'side',type:'side',buy_sell:'side',
 symbol:'symbol',ticker:'symbol',instrument:'symbol',stock:'symbol',code:'symbol',
 quantity:'quantity',qty:'quantity',shares:'quantity',units:'quantity',
 price:'price',unit_price:'price',unitprice:'price',fill_price:'price',
 fee:'fee',fees:'fee',commission:'fee',broker_fee:'fee',
 note:'note',notes:'note',memo:'note',description:'note'
};

export const TRANSACTION_CSV_TEMPLATE='date,side,symbol,quantity,price,fee,note\r\n2026-12-15,Buy,AAPL,10,250.00,1.50,Example purchase — replace with your records\r\n';

export function parseCsvRows(text){
 if(typeof text!=='string')throw Error('CSV input must be text.');
 if(text.length>MAX_CSV_BYTES)throw Error('CSV file exceeds the 5 MB limit.');
 const clean=text.startsWith('\uFEFF')?text.slice(1):text;
 const rows=[];
 let row=[],field='',quoted=false,fieldStart=true,afterQuote=false;
 for(let i=0;i<clean.length;i++){
  const ch=clean[i];
  if(quoted){
   if(ch==='"'){
    if(clean[i+1]==='"'){field+='"';i++;}
    else{quoted=false;afterQuote=true;}
   }else field+=ch;
   continue;
  }
  if(afterQuote){
   if(ch===','){row.push(field);field='';fieldStart=true;afterQuote=false;}
   else if(ch==='\r'||ch==='\n'){
    if(ch==='\r'&&clean[i+1]==='\n')i++;
    row.push(field);rows.push(row);row=[];field='';fieldStart=true;afterQuote=false;
   }else throw Error('Malformed CSV: unexpected character after closing quote.');
   continue;
  }
  if(ch==='"'&&fieldStart){quoted=true;fieldStart=false;continue;}
  if(ch==='"')throw Error('Malformed CSV: unquoted quote character inside field.');
  if(ch===','){row.push(field);field='';fieldStart=true;continue;}
  if(ch==='\r'||ch==='\n'){
   if(ch==='\r'&&clean[i+1]==='\n')i++;
   row.push(field);rows.push(row);row=[];field='';fieldStart=true;continue;
  }
  field+=ch;fieldStart=false;
 }
 if(quoted)throw Error('Malformed CSV: unterminated quoted field.');
 if(!fieldStart||row.length){row.push(field);rows.push(row);}
 return rows.filter(r=>r.some(cell=>cell.trim()!==''));
}

export function csvCell(value){
 if(value===null||value===undefined)return '';
 if(typeof value==='number'){
  return Number.isFinite(value)?String(value):'';
 }
 let text=String(value);
 if(FORMULA_PREFIX.test(text))text="'"+text;
 if(/[",\r\n]/.test(text))return '"'+text.replaceAll('"','""')+'"';
 return text;
}

export function toCsv(headers,rows){
 const lines=[headers.map(csvCell).join(',')];
 for(const row of rows)lines.push(row.map(csvCell).join(','));
 return lines.join('\r\n')+'\r\n';
}

function validIsoDate(value){
 return ISO_DATE.test(value)&&!Number.isNaN(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
}

function parseStrictNumber(raw,label){
 const s=String(raw??'').trim();
 if(!s)return {error:label+' is required.'};
 if(!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(s))return {error:label+' must be a plain decimal number without commas or currency symbols.'};
 const n=Number(s);
 if(!Number.isFinite(n))return {error:label+' is outside the supported numeric range.'};
 const parts=s.split('.');
 if(parts[1]&&parts[1].length>6)return {error:label+' supports at most six decimal places.'};
 return {value:n};
}

function duplicateSignature(t){
 return [t.date,t.side,t.symbol.toUpperCase(),String(t.quantity),String(t.price),String(t.fee)].join('|');
}

export function validateTransactionCsv(text,portfolio){
 if(!portfolio||!Array.isArray(portfolio.transactions))throw Error('Choose a valid portfolio before importing CSV.');
 let matrix;
 try{matrix=parseCsvRows(text);}catch(error){
  return {ok:false,errors:[{line:1,message:error.message}],rows:[],validTransactions:[],duplicateCount:0,summary:null};
 }
 if(matrix.length<2){
  return {ok:false,errors:[{line:1,message:'CSV must include a header row and at least one transaction row.'}],rows:[],validTransactions:[],duplicateCount:0,summary:null};
 }
 if(matrix.length-1>MAX_IMPORT_ROWS){
  return {ok:false,errors:[{line:1,message:'CSV exceeds the '+MAX_IMPORT_ROWS+'-row limit per import.'}],rows:[],validTransactions:[],duplicateCount:0,summary:null};
 }
 const rawHeaders=matrix[0].map(h=>h.trim().toLowerCase().replace(/[\s-]+/g,'_'));
 const indices={};
 rawHeaders.forEach((h,idx)=>{
  const mapped=HEADER_MAP[h];
  if(mapped&&!(mapped in indices))indices[mapped]=idx;
 });
 const missing=['date','side','symbol','quantity','price'].filter(k=>!(k in indices));
 if(missing.length){
  return {ok:false,errors:[{line:1,message:'Missing required column(s): '+missing.join(', ')+'. Expected headers: date, side, symbol, quantity, price, fee, note.'}],rows:[],validTransactions:[],duplicateCount:0,summary:null};
 }
 const existingSigs=new Set(portfolio.transactions.map(duplicateSignature));
 const errors=[];
 const rows=[];
 const parsed=[];

 for(let idx=1;idx<matrix.length;idx++){
  const line=idx+1;
  const cols=matrix[idx];
  const read=k=>k in indices?String(cols[indices[k]]??'').trim():'';
  const date=read('date');
  const rawSide=read('side');
  const side=/^buy$/i.test(rawSide)?'Buy':/^sell$/i.test(rawSide)?'Sell':'';
  const symbol=read('symbol').toUpperCase();
  const qtyRes=parseStrictNumber(read('quantity'),'Quantity');
  const priceRes=parseStrictNumber(read('price'),'Price');
  const rawFee=read('fee');
  const feeRes=rawFee===''?{value:0}:parseStrictNumber(rawFee,'Fee');
  const note=read('note');
  const rowErrors=[];

  if(!validIsoDate(date))rowErrors.push('Date must be YYYY-MM-DD.');
  if(!side)rowErrors.push('Side must be Buy or Sell.');
  if(!symbol||symbol.length>30)rowErrors.push('Symbol is required (max 30 characters).');
  if(qtyRes.error)rowErrors.push(qtyRes.error);
  else if(qtyRes.value<=0)rowErrors.push('Quantity must be greater than zero.');
  if(priceRes.error)rowErrors.push(priceRes.error);
  else if(priceRes.value<=0)rowErrors.push('Price must be greater than zero.');
  if(feeRes.error)rowErrors.push(feeRes.error);
  else if(feeRes.value<0)rowErrors.push('Fee cannot be negative.');
  if(note.length>20000)rowErrors.push('Note exceeds 20,000 characters.');

  if(rowErrors.length){
   const message=rowErrors.join(' ');
   errors.push({line,message});
   rows.push({line,date,side:rawSide,symbol,quantity:read('quantity'),price:read('price'),fee:rawFee||'0',note,status:'error',message,duplicate:false});
   continue;
  }
  const tx={date,side,symbol,quantity:qtyRes.value,price:priceRes.value,fee:feeRes.value,note};
  const duplicate=existingSigs.has(duplicateSignature(tx));
  parsed.push({line,tx,duplicate});
  rows.push({line,...tx,status:'ok',message:'',duplicate});
 }

 // Sequential ledger dry-run through checkTransaction preserves exact cash, short-sale and precision rules.
 const simulated=structuredClone(portfolio);
 let seq=nextSequence(simulated);
 const validTransactions=[];
 let buys=0,sells=0,buyTotal=0,sellTotal=0,duplicateCount=0;
 const sortedParsed=[...parsed].sort((a,b)=>a.tx.date.localeCompare(b.tx.date)||a.line-b.line);

 for(const item of sortedParsed){
  const candidate={id:'csv-preview-'+item.line,sequence:seq++, ...item.tx};
  const rowEntry=rows.find(r=>r.line===item.line);
  try{
   checkTransaction(simulated,candidate);
   simulated.transactions.push(candidate);
   validTransactions.push(item.tx);
   if(item.duplicate)duplicateCount++;
   if(item.tx.side==='Buy'){buys++;buyTotal+=item.tx.quantity*item.tx.price+item.tx.fee;}
   else{sells++;sellTotal+=item.tx.quantity*item.tx.price-item.tx.fee;}
  }catch(error){
   errors.push({line:item.line,message:error.message});
   if(rowEntry){rowEntry.status='error';rowEntry.message=error.message;}
  }
 }

 const ok=errors.length===0&&validTransactions.length>0;
 let summary=null;
 if(ok){
  const projected=ledger(simulated);
  summary={
   count:validTransactions.length,
   buys,sells,
   buyTotal:+buyTotal.toFixed(6),
   sellTotal:+sellTotal.toFixed(6),
   resultingCash:projected.cashBalance,
   openPositions:projected.holdings.filter(h=>h.quantity>0).length
  };
 }
 return {ok,errors,rows,validTransactions,duplicateCount,summary};
}

export function exportPortfolioTransactionsCsv(portfolio){
 const result=ledger(portfolio);
 const byId=new Map(result.entries.map(e=>[e.id,e]));
 const mode=portfolio.mode==='real'?'real':'paper';
 const headers=['date','side','symbol','quantity','price','fee','cash_flow','realized_pl','cash_after','currency','portfolio_mode','note'];
 const sorted=[...portfolio.transactions].sort((a,b)=>a.date.localeCompare(b.date)||(a.sequence??0)-(b.sequence??0));
 const rows=sorted.map(t=>{
  const e=byId.get(t.id);
  return [t.date,t.side,t.symbol,t.quantity,t.price,t.fee,e?.cashFlow??'',e?.realized??'',e?.cashBalance??'',portfolio.currency,mode,t.note||''];
 });
 return toCsv(headers,rows);
}

const finiteOrBlank=v=>Number.isFinite(v)?v:'';

export function exportScanCsv(group,rows,{desk='screener',windowIndex=1,state=null,description='',scanAt=''}={}){
 const i=[0,1,2].includes(windowIndex)?windowIndex:1;
 const asOf=group?.breadth?.date||'';
 const sessions=WINDOWS[i];
 const methodology=`Published ${group?.market||''} scan (${asOf}); ${sessions}-session adjusted returns vs ${group?.market==='IDX'?'IDX Composite':'S&P 500'} price index; 0-100 peer ranks across eligible exchange listings; blank means unavailable; not a return prediction.`;
 const headers=[
  'market','as_of','scan_utc','window_sessions','view','filter_description',
  'ticker','name','sector','day_pct','return_pct','vs_index_pp',
  'earnings_yield_pct','trailing_pe','momentum_rank','profitability_rank','stability_rank','risk_rank',
  'earnings_yield_score','original_pe_score','activity_rank','consensus_score','radar_signals',
  'sector_rank','vs_peers_pp','rel_volume','avg_volume_3m','score_delta_pts','methodology_note'
 ];
 const out=rows.map((r,idx)=>{
  const w=r.windows?.[i],sig=signalFor(r,i),d=state?.changes?.get(r.ticker);
  return [
   group.market,asOf,scanAt,sessions,desk,idx===0?description:'',
   r.ticker,r.name||'',r.sector||'Unclassified',
   finiteOrBlank(r.day),finiteOrBlank(r.returns?.[i]?.[0]),finiteOrBlank(r.returns?.[i]?.[1]),
   finiteOrBlank(r.finance?.yield),finiteOrBlank(r.pe),
   finiteOrBlank(w?.momentum),finiteOrBlank(r.profitRank),finiteOrBlank(w?.stability),finiteOrBlank(w?.risk),
   finiteOrBlank(w?.expanded),finiteOrBlank(w?.score),finiteOrBlank(r.activity?.points),
   finiteOrBlank(sig.score),finiteOrBlank(sig.radar),finiteOrBlank(sig.peer),finiteOrBlank(sig.peerGap),
   finiteOrBlank(sig.rvol),finiteOrBlank(r.activity?.volume),finiteOrBlank(d?.delta),
   idx===0?methodology:''
  ];
 });
 return toCsv(headers,out);
}

export function exportSignalsCsv(group,rows,{mode='consensus',windowIndex=1,state=null,description='',scanAt=''}={}){
 const i=[0,1,2].includes(windowIndex)?windowIndex:1;
 const asOf=group?.breadth?.date||'';
 const sessions=WINDOWS[i];
 const methodology=`Published ${group?.market||''} Stock Signals (${mode}, ${asOf}, ${sessions} sessions); 5-factor Consensus (20% each), 4-condition Radar (3+3 session pulse + breakout + RVOL >= 1.5x), and exchange/sector relative strength; blank means unavailable; descriptive only.`;
 const headers=[
  'market','as_of','scan_utc','window_sessions','signal_view','selection',
  'ticker','name','sector','consensus_score','yield_rank','profit_rank','momentum_rank','stability_rank','activity_rank',
  'radar_signals','recent_3d_pct','earlier_3d_pct','excess_delta_pp','rel_volume',
  'sector_rank','market_rank','return_pct','vs_index_pp','vs_peers_pp','risk_rank','score_delta_pts','methodology_note'
 ];
 const out=rows.map((r,idx)=>{
  const sig=signalFor(r,i),w=r.windows?.[i],d=state?.changes?.get(r.ticker);
  return [
   group.market,asOf,scanAt,sessions,mode,idx===0?description:'',
   r.ticker,r.name||'',r.sector||'Unclassified',
   finiteOrBlank(sig.score),finiteOrBlank(sig.ranks?.[0]),finiteOrBlank(sig.ranks?.[1]),finiteOrBlank(sig.ranks?.[2]),finiteOrBlank(sig.ranks?.[3]),finiteOrBlank(sig.ranks?.[4]),
   finiteOrBlank(sig.radar),finiteOrBlank(sig.recent),finiteOrBlank(sig.earlier),finiteOrBlank(sig.acceleration),finiteOrBlank(sig.rvol),
   finiteOrBlank(sig.peer),finiteOrBlank(sig.market),finiteOrBlank(sig.change),finiteOrBlank(sig.gap),finiteOrBlank(sig.peerGap),
   finiteOrBlank(w?.risk),finiteOrBlank(d?.delta),
   idx===0?methodology:''
  ];
 });
 return toCsv(headers,out);
}
