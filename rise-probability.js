// Fixed research estimator. Training endpoints may equal the origin, never exceed it.
export const RISE_VERSION='longhand-rise-1.0.0';
const sigmoid=x=>1/(1+Math.exp(-x));
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]+a[3]*b[3];
const bounded=x=>Math.min(2,Math.max(-2,x));

function features(prices,t){
 let sum=0,sq=0,flat=0,short=0;
 for(let i=t;i>t-60;i--){
  const a=prices[i],b=prices[i-1];
  if(!(a>0&&b>0&&Number.isFinite(a)&&Number.isFinite(b)))throw Error('Invalid probability history.');
  const r=Math.log(a/b);
  if(!Number.isFinite(r))throw Error('Invalid probability return.');
  if(a===b)flat++;
  sum+=r;
  sq+=r*r;
  if(i===t-4&&sq)short=sum/Math.sqrt(sq);
 }
 return [bounded(short),sq?bounded(sum/Math.sqrt(sq)):0,flat/60,bounded(Math.sqrt(sq/60)/.04)];
}

// Solve the positive definite Newton system in place via Cholesky.
function solve(a,b){
 for(let i=0;i<4;i++){
  for(let j=0;j<=i;j++){
   let v=a[4*i+j];
   for(let k=0;k<j;k++)v-=a[4*i+k]*a[4*j+k];
   a[4*i+j]=i===j?Math.sqrt(v):v/a[5*j];
  }
  for(let k=0;k<i;k++)b[i]-=a[4*i+k]*b[k];
  b[i]/=a[5*i];
 }
 for(let i=3;i>=0;i--){
  for(let k=i+1;k<4;k++)b[i]-=a[4*k+i]*b[k];
  b[i]/=a[5*i];
 }
 return b;
}

export function riseForecaster(prices,h){
 if(!Array.isArray(prices)||![5,20].includes(h))throw Error('Invalid probability horizon or prices.');
 const cache=new Map();
 function at(t){
  if(!cache.has(t))cache.set(t,features(prices,t));
  return cache.get(t);
 }
 return function predict(t){
  if(!Number.isInteger(t)||t<0||t>=prices.length)throw Error('Invalid probability origin.');
  const count=Math.min(120,Math.floor((t-60)/h));
  if(count<12)return null;
  const query=at(t),x=new Float64Array(4*count),y=new Uint8Array(count),center=[0,0,0,0];
  let rises=0;
  for(let i=0;i<count;i++){
   const start=t-(i+1)*h,row=at(start);
   y[i]=Number(prices[start+h]>prices[start]);
   rises+=y[i];
   for(let j=0;j<4;j++){
    center[j]+=row[j]/count;
    x[4*i+j]=row[j];
   }
  }
  for(let i=0;i<x.length;i++)x[i]-=center[i%4];
  const prior=(rises+10)/(count+20),intercept=Math.log(prior/(1-prior));
  const beta=[0,0,0,0],a=new Float64Array(16),penalty=100;
  for(let iter=0;iter<16;iter++){
   a.fill(0);
   for(let j=0;j<4;j++)a[5*j]=penalty;
   const gradient=beta.map(b=>penalty*b);
   for(let i=0;i<count;i++){
    const k=i*4;
    const p=sigmoid(intercept+x[k]*beta[0]+x[k+1]*beta[1]+x[k+2]*beta[2]+x[k+3]*beta[3]);
    const w=p*(1-p);
    for(let j=0;j<4;j++){
     gradient[j]+=x[k+j]*(p-y[i]);
     for(let l=0;l<=j;l++)a[4*j+l]+=w*x[k+j]*x[k+l];
    }
   }
   const step=solve(a,gradient);
   for(let j=0;j<4;j++)beta[j]-=step[j];
   if(dot(step,step)<1e-20){
    const fitted=sigmoid(intercept+dot(beta,query.map((v,j)=>v-center[j])));
    return {up:(fitted+prior)/2,frequency:rises/count,count};
   }
  }
  throw Error('Ridge logistic estimator did not converge.');
 };
}

export function riseScores(rows){
 const n=rows.length;
 if(!n)return null;
 let brier=0,frequencyBrier=0,total=0,rises=0;
 for(const {up,frequency,rose} of rows){
  brier+=(up-rose)**2;
  frequencyBrier+=(frequency-rose)**2;
  total+=up;
  rises+=Number(rose);
 }
 return {count:n,brier:brier/n,frequencyBrier:frequencyBrier/n,meanUp:total/n,observed:rises/n};
}
