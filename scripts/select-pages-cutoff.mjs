import {normalizeHistory} from './quant-data.mjs';
// Compare exchange bounds only to the unadjusted price. A split-adjusted
// close may legitimately fall outside the range of the original session.
export function usableClose(row){
 const {rawClose,adjustedClose,low,high}=row;
 return Number.isFinite(rawClose)&&rawClose>0&&Number.isFinite(adjustedClose)&&adjustedClose>0&&
  (!Number.isFinite(low)||rawClose>=low)&&(!Number.isFinite(high)||rawClose<=high);
}
// A choice displayed to the user, never a silent replacement of their cutoff.
export function selectModelCutoff(input,config){
 const candidates=input.rows.filter(r=>r.complete&&usableClose(r)&&r.date<=config.cutoff).slice(-60).reverse();
 for(const row of candidates){const d=normalizeHistory(input.rows,{...config,cutoff:row.date},input.metadata);if(d.observations.length>=350)return {modelCutoff:row.date,modelObservations:d.observations.length};}
 return {modelCutoff:null,modelObservations:0};
}
