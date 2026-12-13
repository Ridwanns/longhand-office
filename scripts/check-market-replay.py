"""Independent numerical checks for scripts/replay-published-models.mjs. Requires NumPy."""
from pathlib import Path
import csv, json, math
import numpy as np

out = Path('validation/market-replay')
scores = []
def close(a,b):
    np.testing.assert_allclose(a,b,rtol=1e-8,atol=1e-10)

def risk(p,h,level,result):
    losses=1-p[h:]/p[:-h]
    v=np.quantile(losses,level)
    close(result['var'],v)
    close(result.get('es',result.get('expectedShortfall')),losses[losses>=v].mean())

def features(p):
    r=np.diff(np.log(p))
    gain,loss=np.maximum(np.diff(p),0),np.maximum(-np.diff(p),0)
    g,l=gain[:14].mean(),loss[:14].mean()
    x=[]
    for t in range(15,len(p)):
        g,l=(13*g+gain[t-1])/14,(13*l+loss[t-1])/14
        if t>=200:
            x.append([*[np.log(p[t]/p[t-h]) for h in (1,5,20,60)],
                      r[t-20:t].std(ddof=1),r[t-60:t].std(ddof=1),
                      p[t]/p[t-49:t+1].mean()-1,p[t]/p[t-199:t+1].mean()-1,
                      g/(g+l) if g+l else .5,p[t]/p[t-199:t+1].max()-1])
    return np.array(x)

def check_fit(x,y,query,pred,penalty):
    scale=x.std(axis=0)
    scale[scale<=1e-12]=1
    z=(x-x.mean(axis=0))/scale
    q=(query-x.mean(axis=0))/scale
    ridge=np.linalg.solve(z.T@z+penalty*np.eye(z.shape[1]),z.T@(y-y.mean()))
    close(pred['Ridge'],y.mean()+q@ridge)
    if pred.get('OLS') is not None:
        close(pred['OLS'],y.mean()+q@np.linalg.lstsq(z,y-y.mean(),rcond=None)[0])
    if 'KNN50' in pred:
        close(pred['KNN50'],y[np.argsort(((z-q)**2).sum(axis=1),kind='stable')[:50]].mean())
        close(pred['Mean'],y.mean())

def check_boost(x,y,query,pred):
    # Compare against the already reconciled JS feature rows to preserve exact ties
    # when selecting the cut for a discontinuous decision stump.
    order=np.argsort(x.T,axis=1,kind='stable')
    n=len(x)
    cuts=[]
    for j,col in enumerate(x.T):
        sorted_col=col[order[j]]
        for limit in np.unique(sorted_col[np.arange(1,32)*n//32]):
            count=np.searchsorted(sorted_col,limit,side='right')
            if 40<=count<=n-40:
                cuts.append((j,count,limit))
    cols,counts,limits=map(np.array,zip(*cuts))
    fitted=np.full(n,y.mean())
    estimate=y.mean()
    for _ in range(80):
        residual=y-fitted
        left=np.cumsum(residual[order],axis=1)[cols,counts-1]
        right=residual.sum()-left
        scores=left**2/(counts+10)+right**2/(n-counts+10)
        best=np.argmax(scores)
        j,count,limit=cuts[best]
        a,b=.05*left[best]/(count+10),.05*right[best]/(n-count+10)
        fitted+=np.where(x[:,j]<=limit,a,b)
        estimate+=a if query[j]<=limit else b
    close(estimate,pred)

def check_ar(prices,h,pred):
    r=np.diff(np.log(prices))
    a,b=np.linalg.lstsq(np.column_stack((np.ones(len(r)-1),r[:-1])),r[1:],rcond=None)[0]
    current,total=r[-1],0
    for _ in range(h):
        current=a+b*current
        total+=current
    close(pred,total)

for f in sorted(out.glob('*-*.json')):
    data=json.loads(f.read_text())
    src=data['source']
    p=np.array([r['price'] for r in src['rows']])
    r=np.diff(np.log(p))
    x=features(p)
    close(data['features'][200:],x)
    tree_x=np.array(data['features'][200:])
    adv=data['advanced']
    params=adv['volatility']['parameters']
    variance=params['backcast']
    for shock in r[-756:]:
        variance=params['omega']+params['alpha']*shock**2+params['beta']*variance
    close(variance,adv['volatility']['current']['garch'])
    for item in adv['risk']:
        risk(p[-757:],1,item['confidence'],item)
    core_x=np.array([[*r[i-4:i+1][::-1],r[i-19:i+1].mean(),r[i-19:i+1].std(ddof=1)] for i in range(19,len(r))])
    for family,engine in [('core',data['core']),('advanced',adv)]:
        for forecast in engine['forecasts']:
            h=forecast['horizon']
            models=forecast['models']
            last=-1
            errors={m['name']:[] for m in models}
            if family=='core':
                rows=[dict(origin=s['origin']+1,target=s['targetEnd']+1,actual=s['actual'],
                           predictions={m['name']:m['scores'][i]['prediction'] for m in models})
                      for i,s in enumerate(models[0]['scores'])]
            else:
                rows=forecast['rows']
            for row in rows:
                o,t,pred=row['origin'],row['target'],row['predictions']
                assert o>=last and t==o+h and t<len(p)
                last=t
                actual=np.log(p[t]/p[o])
                close(row['actual'],actual)
                close(pred['Zero'],0)
                if family=='advanced':
                    assert row['audit']['lastTrainingTarget']<=o
                    idx=np.arange(max(200,o-h-755),o-h+1)
                    check_fit(x[idx-200],np.log(p[idx+h]/p[idx]),x[o-200],pred,10)
                    check_boost(tree_x[idx-200],np.log(p[idx+h]/p[idx]),tree_x[o-200],pred['Boosting'])
                    check_ar(p[max(0,o-756):o+1],h,pred['AR1'])
                else:
                    idx=np.arange(20,o-h+1)
                    check_fit(core_x[idx-20],np.log(p[idx+h]/p[idx]),core_x[o-20],pred,1)
                    check_ar(p[:o+1],h,pred['AR1'])
                    close(pred['Mean'],r[:o].mean()*h)
                for name,value in pred.items():
                    if value is not None:
                        errors[name].append(actual-value)
            for m in models:
                e=np.array(errors[m['name']])
                assert len(e)==m['count']
                if not len(e):
                    continue
                close(m['rmse'],np.sqrt((e**2).mean()))
                close(m['mae'],np.abs(e).mean())
                scores.append([src['market'],src['ticker'],family,h,m['name'],len(e),m['rmse'],m['mae'],src['cutoff'],data['hash']])
    print('Verified',f.stem,len(p),flush=True)
with (out/'scores.csv').open('w',newline='') as dest:
    w=csv.writer(dest)
    w.writerow(['market','ticker','engine','sessions','model','forecasts','rmse_log','mae_log','cutoff','source_sha256'])
    w.writerows(scores)
summary=json.loads((out/'risk.json').read_text())
for item in summary:
    raw=json.loads((Path('.pages-data/history')/(item['market']+'-'+item['ticker']+'.json')).read_text())
    p=np.array([row['adjustedClose'] for row in raw['rows'] if row['complete'] and item['start']<=row['date']<=item['cutoff']])
    assert len(p)==item['n'] and (p>0).all()
    risk(p,20,.95,item['risk'])
    close(np.std(np.diff(np.log(p)),ddof=1)*np.sqrt(252),item['annualizedVolatility'])
    close(np.min(p/np.maximum.accumulate(p)-1),item['maxDrawdown'])
print('Verified risk histories',len(summary))
