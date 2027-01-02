// Interactive local modals for validated CSV transaction import and Paper trade sizing preview.
import {checkTransaction,ledger,nextSequence} from './model.js';
import {TRANSACTION_CSV_TEMPLATE,validateTransactionCsv} from './portfolio-csv.js';
import {latestAtrFromHistory,paperSizingMath} from './portfolio-signals.js';

const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=(x,d=6)=>Number.isFinite(x)?x.toLocaleString('en-US',{maximumFractionDigits:d}):'—';

export function downloadCsvFile(csvText,filename){
 const url=URL.createObjectURL(new Blob([csvText],{type:'text/csv;charset=utf-8'}));
 const a=document.createElement('a');
 a.href=url;a.download=filename;a.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}

export function openCsvImportDialog({dialog,portfolio,save,render,toast,storage}){
 const real=(portfolio.mode||'paper')==='real';
 dialog.innerHTML=`<form id="csv-import-form" class="csv-import-dialog">
  <div class="dialog-heading">
   <p class="eyebrow">${real?'REAL / MANUAL RECORDS':'PAPER / SIMULATION'} · ${esc(portfolio.currency)}</p>
   <button type="button" class="close" data-action="close" aria-label="Close CSV import">×</button>
   <h2 id="dialog-title">Import transactions from CSV</h2>
  </div>
  <div class="form-body">
   <p class="form-intro">Every row is validated sequentially through the portfolio ledger before saving. Required headers: <code>date, side, symbol, quantity, price</code> (optional: <code>fee, note</code>). No partial imports are written if any row fails.</p>
   <div class="csv-import-controls">
    <label>CSV file<input type="file" name="csvFile" accept=".csv,text/csv"></label>
    <button type="button" class="secondary" data-csv-template>Download sample CSV</button>
   </div>
   <label>Or paste CSV rows<textarea name="csvText" rows="6" maxlength="5242880" placeholder="date,side,symbol,quantity,price,fee,note&#10;2026-12-15,Buy,AAPL,10,250.00,1.50,Broker statement"></textarea></label>
   <div id="csv-preview" role="status"></div>
   <label class="check-label"><input type="checkbox" name="confirm" required> I reviewed these rows and dates. ${real?'Real records remain manual bookkeeping.':'Paper records remain simulated.'}</label>
   <p class="form-error" role="alert"></p>
  </div>
  <div class="dialog-footer">
   <button type="button" class="secondary" data-action="close">Cancel</button>
   <button type="submit" class="primary" disabled>Import transactions</button>
  </div>
 </form>`;
 const form=dialog.querySelector('#csv-import-form');
 const preview=form.querySelector('#csv-preview');
 const submit=form.querySelector('[type=submit]');
 const errorBox=form.querySelector('.form-error');
 const openedRevision=storage?.revision;
 let current=null;

 function syncButton(){
  submit.disabled=!(current?.ok&&current.validTransactions.length>0&&form.elements.confirm.checked);
  submit.textContent=current?.ok?'Import '+current.validTransactions.length+' transaction'+(current.validTransactions.length===1?'':'s'):'Import transactions';
 }
 function inspect(text){
  errorBox.textContent='';
  if(!text.trim()){
   current=null;preview.innerHTML='';syncButton();return;
  }
  current=validateTransactionCsv(text,portfolio);
  const s=current.summary;
  const dupNote=current.duplicateCount?`<p class="csv-warn">${current.duplicateCount} row${current.duplicateCount===1?'':'s'} match an existing transaction (same date, side, symbol, quantity, price and fee). Verify you are not double-importing.</p>`:'';
  const errMarkup=current.errors.length?`<div class="csv-errors"><strong>${current.errors.length} validation error${current.errors.length===1?'':'s'} — fix before importing:</strong><ul>${current.errors.slice(0,12).map(e=>`<li>Line ${e.line}: ${esc(e.message)}</li>`).join('')}${current.errors.length>12?`<li>…and ${current.errors.length-12} more errors</li>`:''}</ul></div>`:'';
  const summaryMarkup=s?`<p class="csv-ok"><strong>Validated ${s.count} transaction${s.count===1?'':'s'}</strong> (${s.buys} Buy · ${s.sells} Sell) · Projected open positions: ${s.openPositions}${s.resultingCash!==null?' · Projected cash: '+fmt(s.resultingCash)+' '+esc(portfolio.currency):''}</p>`:'';
  const tableRows=current.rows.slice(0,25).map(r=>`<tr class="${r.status==='error'?'csv-row-error':r.duplicate?'csv-row-dup':''}">
   <td>${r.line}</td><td>${esc(r.date)}</td><td>${esc(r.side)}</td><td>${esc(r.symbol)}</td>
   <td class="num">${esc(r.quantity)}</td><td class="num">${esc(r.price)}</td><td class="num">${esc(r.fee)}</td>
   <td>${r.status==='error'?esc(r.message):r.duplicate?'Duplicate match':'Ready'}</td>
  </tr>`).join('');
  preview.innerHTML=summaryMarkup+dupNote+errMarkup+(tableRows?`<div class="table-wrap" tabindex="0"><table><thead><tr><th>Line</th><th>Date</th><th>Side</th><th>Symbol</th><th>Qty</th><th>Price</th><th>Fee</th><th>Status</th></tr></thead><tbody>${tableRows}</tbody></table></div>${current.rows.length>25?`<p class="quiet-note">Showing first 25 of ${current.rows.length} rows.</p>`:''}`:'');
  syncButton();
 }

 form.querySelector('[data-csv-template]').onclick=()=>downloadCsvFile(TRANSACTION_CSV_TEMPLATE,'longhand-transactions-template.csv');
 form.elements.csvFile.onchange=async()=>{
  const file=form.elements.csvFile.files?.[0];
  if(!file)return;
  if(file.size>5*1024*1024){errorBox.textContent='CSV file exceeds the 5 MB limit.';return;}
  try{
   const text=await file.text();
   form.elements.csvText.value=text;
   inspect(text);
  }catch(e){errorBox.textContent=e.message;}
 };
 form.elements.csvText.oninput=()=>inspect(form.elements.csvText.value);
 form.elements.confirm.onchange=syncButton;
 form.onsubmit=async e=>{
  e.preventDefault();
  if(submit.disabled||!current?.ok)return;
  submit.disabled=true;
  form.setAttribute('aria-busy','true');
  errorBox.textContent='';
  try{
   if(storage?.marker&&storage.revision!==openedRevision)throw Error('Records changed while this dialog was open. Reopen CSV import before saving.');
   const toAdd=current.validTransactions;
   await save(next=>{
    const target=next.portfolios.find(p=>p.id===portfolio.id);
    if(!target)throw Error('Portfolio no longer exists.');
    let seq=nextSequence(target);
    for(const tx of toAdd){
     const record={id:crypto.randomUUID(),sequence:seq++,...tx};
     checkTransaction(target,record);
     target.transactions.push(record);
    }
   });
   dialog.close();
   render();
   toast(`Imported ${toAdd.length} transaction${toAdd.length===1?'':'s'} into ${portfolio.name}.`);
  }catch(err){
   errorBox.textContent=err.message;
  }finally{
   form.removeAttribute('aria-busy');
   syncButton();
  }
 };
 dialog.showModal();
}

async function fetchAtrObservation(market,ticker,currency,signal){
 try{
  const manifestRes=await fetch(new URL('./data/manifest.json',import.meta.url),{credentials:'omit',cache:'no-store',signal});
  if(!manifestRes.ok)return null;
  const manifest=await manifestRes.json();
  const entry=manifest?.histories?.find(h=>h.market===market&&h.ticker===ticker&&h.currency===currency);
  if(!entry?.file)return null;
  const histRes=await fetch(new URL('./data/'+entry.file,import.meta.url),{credentials:'omit',cache:'no-store',signal});
  if(!histRes.ok)return null;
  return latestAtrFromHistory(await histRes.json(),entry);
 }catch{return null;}
}

export function openPaperSizingDialog({dialog,detail,getData,openForm,today}){
 const {market,currency,ticker,name,asOf,windowSessions,vol,maxDD,consensus,risk}=detail;
 const symbol=market==='IDX'?ticker+'.JK':ticker;
 const lotDefault=market==='IDX'?100:1;
 const paperPortfolios=getData().portfolios.filter(p=>(p.mode||'paper')==='paper'&&p.currency===currency);
 const controller=new AbortController();
 let atrInfo=null;

 const portfolioOptions=paperPortfolios.map(p=>{
  const res=ledger(p);
  const cashLabel=res.cashBalance===null?'cash unrecorded':fmt(res.cashBalance,2)+' '+p.currency+' cash';
  return `<option value="${esc(p.id)}">${esc(p.name)} · ${cashLabel}</option>`;
 }).join('');

 dialog.innerHTML=`<form id="paper-sizing-form" class="paper-sizing-dialog">
  <div class="dialog-heading">
   <p class="eyebrow">PAPER SIMULATION SIZING · ${esc(market)} · ${esc(currency)}</p>
   <button type="button" class="close" data-action="close" aria-label="Close paper sizing">×</button>
   <h2 id="dialog-title">${esc(ticker)} · ${esc(name||'Paper trade sizing')}</h2>
  </div>
  <div class="form-body">
   <p class="form-intro"><strong>Paper simulation preview only.</strong> No order is placed. Real portfolios are excluded. Review and save in the transaction editor.</p>
   <p class="quiet-note" data-sizing-context>Scan date ${esc(asOf||'unavailable')} (${windowSessions} sessions) · Consensus ${Number.isFinite(consensus)?consensus.toFixed(2):'—'} · Risk rank ${Number.isFinite(risk)?risk.toFixed(2):'—'} · Daily vol ${Number.isFinite(vol)?vol.toFixed(2)+'%':'—'} · Max DD ${Number.isFinite(maxDD)?maxDD.toFixed(2)+'%':'—'}</p>
   <p class="quiet-note" data-atr-status>Checking published OHLC history for 14-session ATR…</p>
   ${paperPortfolios.length
    ?`<label>Paper portfolio (${esc(currency)})<select name="portfolioId" required>${portfolioOptions}</select></label>`
    :`<div class="csv-warn">No ${esc(currency)} Paper portfolio yet. <button type="button" class="secondary" data-create-paper>Create ${esc(currency)} Paper portfolio</button></div>`}
   <div class="form-grid">
    <label>Sizing method<select name="mode"><option value="risk">Risk budget (stop distance)</option><option value="budget">Fixed position budget</option></select></label>
    <label><span data-amount-label>Risk budget (${esc(currency)})</span><input name="amount" type="number" min="0.000001" step="any" required value="${currency==='IDR'?1000000:250}"></label>
    <label>Simulated entry price (${esc(currency)})<input name="price" type="number" min="0.000001" step="0.000001" required placeholder="Enter price"></label>
    <label>Stop distance basis<select name="stopBasis"><option value="vol2">2 × daily volatility</option><option value="customPct">Custom stop %</option><option value="customPrice">Custom stop price</option></select></label>
    <label><span data-stop-label>Stop price (${esc(currency)})</span><input name="stopValue" type="number" min="0" step="0.000001"></label>
    <label>Lot size (shares)<input name="lotSize" type="number" min="1" step="1" required value="${lotDefault}"></label>
    <label>Estimated fee (${esc(currency)})<input name="fee" type="number" min="0" step="any" required value="0"></label>
   </div>
   <div id="sizing-output" class="sizing-output" role="status"></div>
   <p class="form-error" role="alert"></p>
  </div>
  <div class="dialog-footer">
   <button type="button" class="secondary" data-action="close">Cancel</button>
   <button type="submit" class="primary" ${paperPortfolios.length?'':'disabled'}>Open in Paper transaction</button>
  </div>
 </form>`;

 const form=dialog.querySelector('#paper-sizing-form');
 const output=form.querySelector('#sizing-output');
 const atrStatus=form.querySelector('[data-atr-status]');
 const submit=form.querySelector('[type=submit]');
 dialog.addEventListener('close',()=>controller.abort(),{once:true});

 const createBtn=form.querySelector('[data-create-paper]');
 if(createBtn)createBtn.onclick=()=>{
  dialog.close();
  openForm('portfolio','','','',{portfolioMode:'paper',paper:true,fields:{name:`${market} paper study`,currency}});
 };

 function currentCash(){
  if(!paperPortfolios.length)return null;
  const p=paperPortfolios.find(x=>x.id===form.elements.portfolioId.value);
  return p?ledger(p).cashBalance:null;
 }

 function deriveStopPrice(price){
  const basis=form.elements.stopBasis.value;
  if(basis==='atr2'&&atrInfo?.atr14&&price>0)return +(price-2*atrInfo.atr14).toFixed(6);
  if(basis==='vol2'&&Number.isFinite(vol)&&vol>0&&price>0)return +(price*(1-(2*vol)/100)).toFixed(6);
  if(basis==='customPct'){
   const pct=form.elements.stopValue.valueAsNumber;
   return Number.isFinite(pct)&&pct>0&&pct<100&&price>0?+(price*(1-pct/100)).toFixed(6):NaN;
  }
  return form.elements.stopValue.valueAsNumber;
 }

 function syncInputs(){
  const riskMode=form.elements.mode.value==='risk';
  form.querySelector('[data-amount-label]').textContent=(riskMode?'Risk budget':'Position budget')+' ('+currency+')';
  const basis=form.elements.stopBasis.value;
  const stopLabel=form.querySelector('[data-stop-label]');
  const stopInput=form.elements.stopValue;
  if(basis==='customPct'){
   stopLabel.textContent='Stop distance (%)';
   stopInput.readOnly=false;
   if(!stopInput.value)stopInput.value='5';
  }else if(basis==='customPrice'){
   stopLabel.textContent='Stop price ('+currency+')';
   stopInput.readOnly=false;
  }else{
   stopLabel.textContent=(basis==='atr2'?'2 × ATR(14) stop':'2 × daily vol stop')+' ('+currency+')';
   stopInput.readOnly=true;
   const derived=deriveStopPrice(form.elements.price.valueAsNumber);
   stopInput.value=Number.isFinite(derived)&&derived>0?String(derived):'';
  }
  recalc();
 }

 let lastCalc=null;
 function recalc(){
  const price=form.elements.price.valueAsNumber;
  const amount=form.elements.amount.valueAsNumber;
  const fee=form.elements.fee.valueAsNumber;
  const lotSize=Math.trunc(form.elements.lotSize.valueAsNumber);
  const mode=form.elements.mode.value;
  const stopPrice=deriveStopPrice(price);
  if(form.elements.stopValue.readOnly){
   form.elements.stopValue.value=Number.isFinite(stopPrice)&&stopPrice>0?String(stopPrice):'';
  }
  const cash=currentCash();
  const calc=paperSizingMath({
   mode,
   budget:mode==='budget'?amount:0,
   riskBudget:mode==='risk'?amount:0,
   price,stopPrice,fee,lotSize,cashBalance:cash
  });
  lastCalc={calc,price,fee,stopPrice};
  if(!calc.valid){
   output.innerHTML=`<p class="quiet-note">${esc(calc.reason)}</p>`;
   submit.disabled=true;
   return;
  }
  const cashWarn=calc.exceedsCash?`<p class="csv-warn">Estimated total (${fmt(calc.totalCost,2)} ${esc(currency)}) exceeds recorded simulated cash (${fmt(cash,2)} ${esc(currency)}).</p>`:'';
  output.innerHTML=`<dl class="sizing-grid">
   <div><dt>Suggested quantity</dt><dd class="num">${fmt(calc.shares,0)} shares${calc.lots!==null?' ('+fmt(calc.lots,0)+' lots)':''}</dd></div>
   <div><dt>Notional value</dt><dd class="num">${fmt(calc.notional,2)} ${esc(currency)}</dd></div>
   <div><dt>Total with fee</dt><dd class="num">${fmt(calc.totalCost,2)} ${esc(currency)}</dd></div>
   <div><dt>Risk at stop</dt><dd class="num">${calc.riskAtStop!==null?fmt(calc.riskAtStop,2)+' '+esc(currency)+' ('+calc.stopPct.toFixed(2)+'%)':'No stop set'}</dd></div>
  </dl>${cashWarn}`;
  submit.disabled=!paperPortfolios.length||calc.exceedsCash;
 }

 form.oninput=e=>{
  if(['mode','stopBasis'].includes(e.target.name))syncInputs();
  else recalc();
 };
 form.onchange=e=>{
  if(['mode','stopBasis','portfolioId'].includes(e.target.name))syncInputs();
  else recalc();
 };
 form.onsubmit=e=>{
  e.preventDefault();
  if(submit.disabled||!lastCalc?.calc?.valid||!paperPortfolios.length)return;
  const pid=form.elements.portfolioId.value;
  const {calc,price,fee,stopPrice}=lastCalc;
  const basisLabel=form.elements.stopBasis.options[form.elements.stopBasis.selectedIndex]?.textContent||'';
  const noteParts=[
   `Paper sizing preview (${market} ${ticker}, scan ${asOf||'n/a'})`,
   Number.isFinite(stopPrice)&&stopPrice>0?`ref stop ${stopPrice} ${currency} (${basisLabel})`:'',
   calc.riskAtStop!==null?`est risk ${calc.riskAtStop} ${currency}`:''
  ].filter(Boolean).join(' · ');
  dialog.close();
  openForm('transaction',pid,'','',{
   fields:{
    date:today(),
    side:'Buy',
    symbol,
    quantity:String(calc.shares),
    price:String(price),
    fee:String(Number.isFinite(fee)&&fee>=0?fee:0),
    note:noteParts
   }
  });
 };

 dialog.showModal();
 syncInputs();

 fetchAtrObservation(market,ticker,currency,controller.signal).then(info=>{
  if(!dialog.open||!form.isConnected)return;
  atrInfo=info;
  if(info){
   if(!form.elements.price.value)form.elements.price.value=String(Number(info.close.toFixed(6)));
   if(info.atr14){
    const opt=document.createElement('option');
    opt.value='atr2';opt.textContent='2 × ATR(14) · '+info.atr14.toFixed(2)+' '+currency;
    form.elements.stopBasis.prepend(opt);
    form.elements.stopBasis.value='atr2';
    atrStatus.textContent=`Published raw close ${fmt(info.close,4)} ${currency} (${info.date}) · 14-session ATR ${fmt(info.atr14,4)} (${info.atrPct.toFixed(2)}%).`;
   }else{
    atrStatus.textContent=`Published raw close ${fmt(info.close,4)} ${currency} (${info.date}) · 14-session ATR unavailable (insufficient OHLC bars).`;
   }
   syncInputs();
  }else{
   atrStatus.textContent='No published OHLC history file for this ticker — enter a simulated price manually. Daily volatility from the scan remains available.';
   if(!Number.isFinite(vol)||!(vol>0)){
    form.elements.stopBasis.value='customPct';
    syncInputs();
   }
  }
 });
}
