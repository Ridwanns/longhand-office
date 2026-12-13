"""Verify and score the advanced replay, using only the saved public daily observations."""
import csv
import json
import math
from collections import defaultdict, Counter
from itertools import groupby
from pathlib import Path
import numpy as np

BASE = Path('validation/advanced-replay')
DATA = Path('.pages-data')
MODELS = ['Zero', 'Mean', 'AR1', 'Ridge', 'OLS', 'KNN50', 'Boosting', 'DampedAR']
PILOT = {'US:AAPL', 'US:SPY', 'US:MSFT', 'US:NVDA', 'IDX:BBCA', 'IDX:BBRI', 'IDX:ASII', 'IDX:TLKM'}
START = '2026-07-01'


def read(name):
    with (BASE / name).open(encoding='utf-8', newline='') as stream:
        yield from csv.DictReader(stream)


def save(name, rows):
    with (BASE / name).open('w', newline='', encoding='utf-8') as stream:
        writer = csv.DictWriter(stream, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)


def key(row):
    return row['market'], row['ticker'], int(row['horizon'])


def gain(model, baseline):
    return 100 * (1 - math.sqrt(model / baseline)) if baseline > 0 else None


def assess(group, market, horizon, observations):
    # Compare a model only against baseline rows with a valid prediction.
    results = []
    for i, model in enumerate(MODELS):
        subset = [o for o in observations if o[3][i] is not None]
        if not subset:
            continue
        actual = np.array([o[2] for o in subset])
        error = np.array([o[3][i] for o in subset]) - actual
        err2 = error**2
        zero2 = actual**2
        mean2 = (np.array([o[3][1] for o in subset]) - actual)**2
        results.append(dict(group=group, market=market, sessions=horizon, model=model,
                            instruments=len(set(o[0] for o in subset)), targets=len(subset),
                            rmse=float(np.sqrt(err2.mean())), mae=float(np.abs(error).mean()),
                            vs_zero_pct=gain(err2.sum(), zero2.sum()),
                            vs_mean_pct=gain(err2.sum(), mean2.sum())))
    return results


def run():
    if not __debug__:
        raise RuntimeError('Verification needs Python assertions enabled')
    entries = json.loads((DATA/'manifest.json').read_text(encoding='utf-8'))['histories']
    manifest = {(e['market'],e['ticker']):e for e in entries}
    coverage = {key(row):row for row in read('coverage.csv')}
    assert len(coverage) == 2*len(entries)
    scores, per_symbol, monthly = [], [], []
    sets = defaultdict(list)
    seen = Counter()
    for (market,ticker), group in groupby(read('predictions.csv'),lambda row:key(row)[:2]):
        entry = manifest[market,ticker]
        data = json.loads((DATA/entry['file']).read_text(encoding='utf-8'))
        meta = data['metadata']
        assert meta['market']==market and meta['ticker']==ticker and meta['provider']=='yahoo'
        assert meta['retrievedAt']==entry['retrievedAt']
        pilot = market+':'+ticker in PILOT
        for (_,_,h), records in groupby(group,key):
            rec = coverage[market,ticker,h]
            assert meta['sourceHash']==rec['source_hash'] and rec['type']==meta['instrumentType']
            n = int(rec['observations'])
            sample = [x for x in data['rows'] if x['complete'] and x['date']<=entry['modelCutoff']][-n:]
            dates = [x['date'] for x in sample]
            p = np.array([x['adjustedClose'] for x in sample], dtype=float)
            assert len(p)==n and np.isfinite(p).all() and np.all(p>0) and dates==sorted(set(dates))
            idx = {d:i for i,d in enumerate(dates)}
            r = np.diff(np.log(p))
            minimum = 252 if n<1200 else 756
            first = max(200+minimum-1+h,n-1-40*h)
            observations = []
            for j,row in enumerate(records):
                assert row['type']==rec['type'] and int(row['pilot'])==int(pilot)
                o,t = idx[row['origin']],idx[row['target']]
                assert o==first+j*h and t==o+h and idx[row['last_training_target']]<=o
                actual = math.log(p[t]/p[o])
                pred = [float(row[name]) if row[name] else None for name in MODELS]
                assert all(math.isfinite(x) if x is not None else name=='OLS' for name,x in zip(MODELS,pred))
                assert abs(float(row['actual'])-actual)<1e-10 and pred[0]==0
                train = np.arange(max(200,o-h-755),o-h+1)
                assert len(train)>=minimum
                assert abs(np.log(p[train+h]/p[train]).mean()-pred[1])<1e-10
                history = r[max(0,o-756):o]
                lag = history[:-1]
                energy = lag@lag
                coefficient = min(.25,max(-.25,(lag@history[1:])/(2*energy))) if energy else 0
                expected = history[-1]*coefficient*(1-coefficient**h)/(1-coefficient)
                assert abs(pred[-1]-expected)<1e-10
                item = (ticker,row['target'][:7],actual,pred)
                observations.append(item)
                sets['all',market,h].append(item)
                sets[rec['type'],market,h].append(item)
                if pilot:
                    sets['pilot',market,h].append(item)
                if row['origin']>=START and not pilot and rec['type']=='EQUITY':
                    sets['primary',market,h].append(item)
            assert len(observations)==len(range(first,n-h,h))
            seen[market,ticker,h]+=len(observations)
            per_symbol.extend(assess(ticker,market,h,observations))
    for k,rec in coverage.items():
        assert int(rec['targets'])==seen[k]
        if rec['status']=='no model cutoff':
            assert not manifest[k[:2]]['modelCutoff'] and manifest[k[:2]]['rows']<350
        elif rec['status']=='insufficient mature targets':
            assert int(rec['observations'])<452+2*k[2]
        else:
            assert rec['status']=='evaluated' and seen[k]>0
    for (group,market,h),items in sorted(sets.items()):
        scores.extend(assess(group,market,h,items))
        if group!='primary':
            continue
        months=sorted(set(item[1] for item in items))
        for month in months:
            for kind in ('only','omit'):
                sample=[o for o in items if (o[1]==month)==(kind=='only')]
                s=next(x for x in assess(group,market,h,sample) if x['model']=='DampedAR')
                monthly.append(dict(month=month,subset=kind,**s))
    assert len([s for s in scores if s['group']=='primary' and s['model']=='DampedAR'])==4
    save('scores.csv',scores)
    save('per-instrument.csv',per_symbol)
    save('monthly.csv',monthly)
    print('Verified',sum(seen.values()),'targets across',len(seen),'instrument-horizons')
    for s in scores:
        if s['group']=='primary' and s['model']=='DampedAR':
            omitted=[x['vs_zero_pct'] for x in monthly if x['subset']=='omit' and
                     x['market']==s['market'] and x['sessions']==s['sessions']]
            print(s,'Worst leave-one-month-out gain:',min(omitted))


if __name__=='__main__':
    run()
