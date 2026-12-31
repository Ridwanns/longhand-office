// Synthetic Yahoo PricingData v2 packets, exclusively for stream validation.
export function packet(symbol,time,price,exchange='CCY',type=14,currency){
 const ts=[];
 for(let n=time*2;;){
  const next=Math.floor(n/128);
  ts.push((n&127)+(next?128:0));
  if(!next)break;
  n=next;
 }
 const value=Buffer.alloc(4);value.writeFloatLE(price);
 const text=(tag,s)=>[tag,s.length,...Buffer.from(s)];
 const data=Buffer.from([...text(10,symbol),21,...value,24,...ts,...(currency?text(34,currency):[]),...text(42,exchange),48,type,56,1]);
 return JSON.stringify({type:'pricing',message:data.toString('base64')});
}
