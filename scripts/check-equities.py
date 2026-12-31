"""Independent verification and aggregate-only UI data. Run after replay-equities.mjs."""
from collections import Counter
from pathlib import Path
import json
import hashlib
import sys

import numpy as np
import pandas as pd

ROOT = Path("validation/paired-equities")
DATA = Path(".pages-data-previous" if "--previous" in sys.argv else ".pages-data")
RETURNS = "Zero Mean AR1 Ridge RollingMean RollingAR AdvancedRidge OLS KNN50 Boosting DampedAR Adaptive Shrinkage".split()
PROBS = ["Even", "Frequency", "Logistic"]


def sha(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()


def check_prices(rows, manifest):
    """Reconstruct every retained price label and shrinkage forecast directly from Yahoo rows."""
    largest = 0
    for (market, ticker), group in rows.groupby(["market", "ticker"]):
        meta = manifest[market, ticker]
        source = json.loads((DATA / meta["file"]).read_bytes())
        assert source["metadata"]["instrumentType"] == "EQUITY"
        # Read only the model segment. Reject any discrepancy with the JS segment.
        series = [r for r in source["rows"] if r["complete"] and r["date"] <= meta["modelCutoff"]]
        series = series[-meta["modelObservations"]:]
        assert len(series) == meta["modelObservations"] and series[-1]["date"] == meta["modelCutoff"]
        idx = {r["date"]: i for i, r in enumerate(series)}
        prices = np.array([r["adjustedClose"] for r in series], dtype=float)
        assert (prices > 0).all() and np.isfinite(prices).all() and len(idx) == len(prices)
        daily = np.diff(np.log(prices))
        for row in group.itertuples(index=False):
            t, e = idx[row.origin], idx[row.target]
            assert e - t == row.h and t >= 471 and row.origin[:4] == row.target[:4]
            assert abs(row.actual - np.log(prices[e] / prices[t])) < 1e-11
            assert (prices[e] > prices[t]) == row.rose
            x = daily[max(0, t - 756):t]
            prev = x[:-1]
            denom = prev @ prev
            phi = np.clip(0.5 * (prev @ x[1:]) / denom, -0.25, 0.25) if denom else 0
            ar = x[-1] * phi * (1 - phi ** row.h) / (1 - phi)
            v = ((x @ x) / len(x) + (x[-60:] @ x[-60:]) / 60) / 2
            bound = 0.5 * np.sqrt(row.h * v)
            pred = np.clip(row.h * (x.sum() - 252 * v) / (len(x) + 504) + ar, -bound, bound)
            largest = max(largest, abs(row.Shrinkage - pred), abs(row.DampedAR - ar))
        if largest > 1e-10:
            raise ValueError((market, ticker, largest))
    print("Max absolute discrepancy vs independent estimates", largest, flush=True)


def sign(x):
    return np.where(np.abs(x) <= 1e-12, 0, np.sign(x))


def score(group):
    y = group.actual.to_numpy()[:, None]
    p = group[RETURNS].to_numpy()
    event = group.rose.to_numpy()[:, None]
    odds = group[PROBS].to_numpy()
    q = odds.clip(1e-12, 1 - 1e-12)
    scores = {
        "rmse": np.sqrt(np.mean((p - y) ** 2, axis=0)),
        "mae": np.mean(abs(p - y), axis=0),
        "direction": np.mean(sign(p) == sign(y), axis=0),
        "brier": np.mean((odds - event) ** 2, axis=0),
        "loss": -np.mean(event * np.log(q) + (1 - event) * np.log1p(-q), axis=0),
    }
    return dict(n=len(group), stocks=group.ticker.nunique(), dates=group.target.nunique(),
                start=group.target.min(), end=group.target.max(),
                **{k: v.round(12).tolist() for k, v in scores.items()})


def main():
    coverage = json.loads((ROOT / "coverage.json").read_bytes())
    manifest = DATA / "manifest.json"
    assert sha(manifest) == coverage["fingerprint"]
    meta = {(r["market"], r["ticker"]): r for r in json.loads(manifest.read_bytes())["histories"]}
    report = coverage["report"]
    assert len(report) == len(meta) == len({(r["market"], r["ticker"]) for r in report})
    source = ROOT / "pairs.csv"
    rows = pd.read_csv(source, keep_default_na=False, float_precision="round_trip")
    assert len(rows) == coverage["count"] and not rows.duplicated(["market", "ticker", "h", "origin"]).any()
    assert np.isfinite(rows[RETURNS + PROBS + ["actual"]].to_numpy()).all()
    assert set(rows.h) == {5, 20} and set(rows.market) == {"US", "IDX"}
    assert (rows.Zero == 0).all() and (rows.Even == 0.5).all()
    assert rows[PROBS].min().min() >= 0 and rows[PROBS].max().max() <= 1
    counts = rows.groupby(["market", "ticker", "h"]).size().to_dict()
    for r in report:
        for h in [5, 20]:
            assert counts.get((r["market"], r["ticker"], h), 0) + r["singular"][str(h)] == r["origins"]
    check_prices(rows, meta)
    output = dict(publishedAt=coverage["publishedAt"], fingerprint=coverage["fingerprint"],
                  returns=RETURNS, probabilities=PROBS, histories=len(report), observations=len(rows),
                  coverage=dict(Counter(r["status"] for r in report)), cohorts={})
    for market in ["IDX", "US"]:
        for h in [5, 20]:
            by_market = rows[(rows.market == market) & (rows.h == h)]
            for year in ["2025", "2026"]:
                g = by_market[by_market.target.str.startswith(year)]
                assert len(g) and g.target.max() <= "2026-12-30"
                item = score(g)
                item["monthly"] = [score(m) for _, m in g.groupby(g.target.str[:7])]
                output["cohorts"][f"{market}-{h}-{year}"] = item
                print(market, h, year, item["stocks"], len(g), RETURNS[np.argmin(item["rmse"])],
                      min(item["rmse"]), PROBS[np.argmin(item["brier"])], min(item["brier"]))
    assert sum(g["n"] for g in output["cohorts"].values()) == len(rows)
    output["unranked"] = {h: sum(r["singular"][h] for r in report) for h in ("5", "20")}
    print(output["coverage"], output["unranked"], sha(source))
    # Only aggregate numbers, no tickers, raw estimates, copied prices or account data.
    with Path("equity-benchmark.js").open("w", encoding="utf8", newline="\n") as f:
        f.write("// Fixed retrospective benchmark. Generated by scripts/check-equities.py.\n")
        f.write("export const benchmark=" + json.dumps(output, allow_nan=False, separators=(",", ":")).replace(
            '},{"n":', '},\n{"n":').replace('},"monthly":', '},\n"monthly":') + ";\n")


if __name__ == "__main__":
    main()
