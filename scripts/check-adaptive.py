"""Independent pilot calculations and paired metrics for scripts/replay-adaptive.mjs."""
from functools import cache
import json
import math
from pathlib import Path

import numpy as np
import pandas as pd


def reference(prices, h):
    daily = np.diff(np.log(prices))

    @cache
    def experts(t):
        x = daily[max(0, t-756):t]
        lag = x[:-1]
        phi = np.clip(.5 * (lag @ x[1:]) / (lag @ lag), -.25, .25) if lag @ lag else 0
        ar = x[-1] * sum(phi**k for k in range(1, h+1))
        ew = np.r_[.94**59, .06 * .94**np.arange(58, -1, -1)] @ (x[-60:]**2)
        s2 = h * (ew + np.mean(x[-252:]**2)) / 2
        s = math.sqrt(s2)
        return s, np.clip([0, ar, -.15*x[-5:].sum(), .25*h*x[-252:].mean(), -.5*s2], -s/2, s/2)

    @cache
    def point(t):
        loss = np.zeros(5)
        for o in range(max(t-60*h, 60 + (t-60) % h), t, h):
            s, pred = experts(o)
            loss *= .95
            if s:
                y = daily[o:o+h].sum()
                loss += np.clip(((pred-y)**2-y*y)/(s*s), -2, 2)
        weights = np.exp(-.5*loss) * [.2, .2, .2, .1, .3]
        return np.average(experts(t)[1], weights=weights)

    def estimate(t):
        errors = [abs(daily[o:o+h].sum()-point(o))/experts(o)[0]
                  for o in range(t-h, max(59, t-61*h), -h) if experts(o)[0]]
        radius = sorted(errors)[math.ceil(.9*(len(errors)+1))-1]*experts(t)[0] if len(errors) >= 20 else 0
        f = point(t)
        return f, f-radius if radius else np.nan, f+radius if radius else np.nan

    return estimate


def check_pilots(df):
    groups = df[df.group == 'pilot'].groupby(['market', 'ticker', 'horizon'])
    assert len(groups) == 16
    for (market, ticker, h), rows in groups:
        data = json.loads(Path(f'.pages-data/history/{market}-{ticker}.json').read_text(encoding='utf-8'))
        history = {r['date']: r['adjustedClose'] for r in data['rows'] if r['complete'] and r['adjustedClose']}
        prices = np.array(list(history.values()))
        dates = list(history)
        estimate = reference(prices, h)
        for row in rows.itertuples():
            t = dates.index(row.origin)
            assert dates[t+h] == row.target
            assert abs(math.log(prices[t+h]/prices[t])-row.actual) < 1e-12
            np.testing.assert_allclose(estimate(t), [row.Adaptive, row.lower, row.upper], atol=1e-10, rtol=0)
    print('Pilot forecasts and intervals verified', len(df[df.group == 'pilot']))


def score(rows, primary):
    models = ['Adaptive', 'Zero', 'Mean'] + (['AR1', 'Ridge', 'DampedAR'] if primary else [])
    errors = rows[models].sub(rows.actual, axis=0)
    assert np.isfinite(errors.to_numpy()).all()
    mse = errors.pow(2).mean()
    metrics = dict(instruments=rows.ticker.nunique(), targets=len(rows), dates=rows.target.nunique(),
                   **np.sqrt(mse).round(9).to_dict())
    for base in ['Zero', 'Mean']:
        by_instrument = errors[['Adaptive', base]].pow(2).groupby(rows.ticker).sum()
        metrics['winsVs'+base] = int((by_instrument.Adaptive < by_instrument[base]).sum())
        metrics['vs'+base] = 100 * (1-math.sqrt(mse.Adaptive/mse[base])) if mse[base] else None
        if not primary:
            monthly = errors.pow(2).groupby(rows.target.str[:7]).sum()
            rest = monthly.sum()-monthly
            metrics['worstVs'+base] = 100 * (1-np.sqrt(rest.Adaptive/rest[base]).max())
    intervals = rows.dropna(subset=['lower', 'upper'])
    sign = lambda s: np.sign(s.where(s.abs() > 1e-12, 0))
    metrics.update(mae=errors.Adaptive.abs().mean(), zeroMAE=errors.Zero.abs().mean(),
                   direction=(sign(rows.Adaptive) == sign(rows.actual)).mean(),
                   intervals=len(intervals), coverage=intervals.actual.between(intervals.lower, intervals.upper).mean(),
                   meanWidth=(intervals.upper-intervals.lower).mean())
    return metrics


df = pd.read_csv('validation/adaptive/paired.csv', dtype={'ticker': str}, keep_default_na=False, na_values=[''])
by = ['market', 'ticker', 'horizon']
assert not df.duplicated(by+['target']).any()
assert (df.origin < df.target).all() and df.target.between('2026-01-01', '2026-12-30').all()
assert (df.groupby(by).target.shift().fillna('') <= df.origin).all()
assert (df.lower.isna() == df.upper.isna()).all() and (df.Zero == 0).all()
check_pilots(df)
for primary in [True, False]:
    sample = df[df.target > '2026-12-11'] if primary else df
    print('New targets' if primary else 'Full year')
    for key, rows in sample.groupby(['group', 'market', 'horizon']):
        print(*key, json.dumps(score(rows, primary), allow_nan=False))
