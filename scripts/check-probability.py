"""Paired Brier scores and an independent Newton fit on all eight pilots."""
from pathlib import Path
import json
import numpy as np
import pandas as pd


def reference(prices, h):
    r = np.diff(np.log(prices))
    X = np.empty((len(prices), 4))
    for t in range(60, len(prices)):
        daily = r[t-60:t]
        for k, window in enumerate([daily[-5:], daily]):
            length = np.linalg.norm(window)
            X[t, k] = window.sum()/length if length else 0
        X[t, 2] = (daily == 0).mean()
        X[t, 3] = np.sqrt(np.mean(daily**2))/.04
    X[60:] = X[60:].clip(-2, 2)

    def predict(t):
        tr = np.arange(t-h, 59, -h)[:120]
        y = (prices[tr+h] > prices[tr]).astype(int)
        mu = X[tr].mean(axis=0)
        z = X[tr]-mu
        beta = np.zeros(4)
        p0 = (y.sum()+10)/(len(y)+20)
        offset = np.log(p0/(1-p0))
        for _ in range(12):
            p = 1/(1+np.exp(-offset-z@beta))
            beta -= np.linalg.solve(z.T@np.diag(p*(1-p))@z+100*np.eye(4), z.T@(p-y)+100*beta)
        return .5*(p0+1/(1+np.exp(-offset-(X[t]-mu)@beta))), y.mean(), len(y)
    return predict


def check_pilots(df):
    pilots = df[df.group == 'pilot']
    groups = pilots.groupby(['market','ticker','horizon'])
    assert len(groups) == 16
    for (market, ticker, h), rows in groups:
        raw = json.loads(Path(f'.pages-data/history/{market}-{ticker}.json').read_text(encoding='utf-8'))
        valid = [r for r in raw['rows'] if r['complete'] and r['adjustedClose']]
        prices = np.array([r['adjustedClose'] for r in valid])
        dates = [r['date'] for r in valid]
        estimate = reference(prices, h)
        for row in rows.itertuples():
            t = dates.index(row.origin)
            assert dates[t+h] == row.target and row.rose == int(prices[t+h] > prices[t])
            np.testing.assert_allclose(estimate(t), [row.up, row.frequency, row.count], rtol=0, atol=1e-10)
    print('Verified', len(pilots), 'pilot probabilities')


def score(rows):
    p = rows[['up','frequency']].assign(coin=.5)
    brier = p.sub(rows.rose, axis=0).pow(2)
    prob = p.clip(1e-12, 1-1e-12)
    loss = -np.log(prob).mul(rows.rose, axis=0)-np.log1p(-prob).mul(1-rows.rose, axis=0)
    monthly = brier.groupby(rows.target.str[:7]).sum()
    rest = monthly.sum()-monthly
    worst = 100*(1-rest.rdiv(rest.up, axis=0).max())
    print(len(rows), rows.ticker.nunique(), 'mean/actual', round(rows.up.mean(),5), round(rows.rose.mean(),5),
          'Brier', brier.mean().round(7).to_list(), 'log loss', loss.mean().round(6).to_list(),
          'worst % vs frequency, coin', worst.round(4).to_list()[1:])


df = pd.read_csv('validation/adaptive/probability.csv', dtype={'ticker':str}, keep_default_na=False)
key = ['market','ticker','horizon']
assert not df.duplicated(key+['target']).any()
assert (df.origin < df.target).all() and df.target.between('2025-01-01','2026-12-30').all()
assert (df.groupby(key).target.shift().fillna('') <= df.origin).all()
assert df.rose.isin([0,1]).all() and df['count'].between(12,120).all()
assert df.frequency.between(0,1).all() and df.up.between(0,1).all()
check_pilots(df)
for keys, rows in df.groupby([df.target.str[:4],'group','market','horizon']):
    print(*keys, end=' ')
    score(rows)
