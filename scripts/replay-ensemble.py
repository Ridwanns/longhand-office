"""Run after ensemble-inputs.mjs. The original comparison remains byte-for-byte frozen."""
from pathlib import Path
import hashlib
import json
import numpy as np
import pandas as pd
from ensemble_fit import BASE, PRIOR, design, fit_month

ROOT = Path("validation/ensemble")
PAIRS = Path("validation/paired-equities/pairs.csv")
PAIR_HASH = "abda53ceb34e21c4b9c884e738de6c8d690fa54e401a2fd292cca54e033facdc"
KEYS = ["market", "ticker", "h", "origin", "target"]
NEW = ["EqualMix", "Stack", "Ensemble"]
FITS = ["Stack", "Ensemble", "Half", "Double"]


def read_pairs(old):
    source = json.loads((ROOT / "source.json").read_bytes())
    assert source["hash"] == old["fingerprint"] and source["publishedAt"] == old["publishedAt"]
    assert source["done"] == old["histories"]
    assert hashlib.sha256(PAIRS.read_bytes()).hexdigest() == PAIR_HASH
    opts = dict(keep_default_na=False, float_precision="round_trip")
    raw = pd.read_csv(ROOT / "inputs.csv", **opts)
    pairs = pd.read_csv(PAIRS, **opts)
    assert len(raw) == source["rows"] and len(pairs) == old["observations"]
    assert not raw.duplicated(KEYS[:-1]).any() and not pairs.duplicated(KEYS[:-1]).any()
    assert (raw.origin < raw.target).all() and (raw.variance >= 0).all()
    assert np.isfinite(raw[BASE + ["actual", "variance"]].to_numpy()).all()
    test = raw[raw.test == 1]
    for h in [5, 20]:
        assert (test.h == h).sum() - (pairs.h == h).sum() == old["unranked"][str(h)]
    joined = pairs.merge(test, on=KEYS, validate="one_to_one", suffixes=("", "_replay"))
    assert len(joined) == len(pairs)
    for name in BASE + ["actual"]:
        assert np.array_equal(joined[name], joined[name + "_replay"]), name
    print("Identical forecasts and targets", len(joined), flush=True)
    return raw[raw.train == 1], joined


def score(group, models):
    p, y = group[models].to_numpy(), group.actual.to_numpy()[:, None]
    signs = lambda a: np.where(abs(a) <= 1e-12, 0, np.sign(a))
    return dict(rmse=np.sqrt(np.mean((p - y) ** 2, axis=0)).round(12).tolist(),
                mae=np.mean(abs(p - y), axis=0).round(12).tolist(),
                direction=np.mean(signs(p) == signs(y), axis=0).round(12).tolist())


def extend(group, original, names):
    assert len(group) == original["n"] and group.target.max() == original["end"]
    for k, values in score(group, names).items():
        assert values == original[k], (k, original["end"])
    return dict(n=len(group), end=original["end"], **score(group, NEW),
                mix=group[["wAR", "wAdaptive", "wShrinkage", "bias"]].mean().round(12).tolist(),
                correction=float(group.correction.mean()))


def paired_range(old, new, i, rng):
    # Resample whole observed target months, preserving all cross-sectional shocks.
    n = np.array([m["n"] for m in old])
    before = n * np.square([m["rmse"][i] for m in old])
    after = n * np.square([m["rmse"][NEW.index("Ensemble")] for m in new])
    starts = rng.integers(len(n), size=(5000, (len(n) + 1) // 2))
    blocks = np.stack((starts, (starts + 1) % len(n)), axis=2).reshape(5000, -1)[:, :len(n)]
    gain = 100 * (1 - np.sqrt(after[blocks].sum(axis=1) / before[blocks].sum(axis=1)))
    return np.percentile(gain, [2.5, 97.5]).round(8).tolist()


def run():
    if not __debug__:
        raise RuntimeError("Verification requires Python assertions")
    old = json.loads(Path("equity-benchmark.js").read_text().split("export const benchmark=")[1].strip()[:-1])
    train, test = read_pairs(old)
    names = old["returns"]
    rng = np.random.default_rng(20270101)
    results, schedule, local = {}, {}, []
    for (market, h), group in test.groupby(["market", "h"], sort=True):
        group = group.copy()
        key = f"{market}-{h}"
        pool = train[(train.market == market) & (train.h == h)]
        fits = {str(month): fit_month(pool, str(month)) for month in pd.period_range("2025-01", "2026-12", freq="M")}
        schedule[key] = {m: {k: v for k, v in f.items() if k not in ["Half", "Double"]} for m, f in fits.items()}
        x = design(group)
        group["EqualMix"] = x @ PRIOR
        for variant in FITS:
            w = np.array([fits[d[:7]][variant] for d in group.origin])
            group[variant] = np.sum(x * w, axis=1)
            if variant == "Ensemble":
                group[["wAR", "wAdaptive", "wShrinkage", "bias"]] = w
                group["correction"] = x[:, 3] * w[:, 3]
        assert np.isfinite(group[FITS + NEW].to_numpy()).all()
        local.append(group[KEYS + BASE + ["variance", "actual"] + NEW])
        for year, g in group.groupby(group.target.str[:4]):
            ident = key + "-" + year
            ref = old["cohorts"][ident]
            item = extend(g, ref, names)
            months = [m for _, m in g.groupby(g.target.str[:7])]
            item["monthly"] = [extend(m, raw, names) for m, raw in zip(months, ref["monthly"], strict=True)]
            i = int(np.argmin(ref["rmse"]))
            item["incumbent"] = names[i]
            item["range"] = paired_range(ref["monthly"], item["monthly"], i, rng)
            item["sensitivity"] = score(g, ["Half", "Double"])["rmse"]
            results[ident] = item
            print(ident, len(g), names[i], ref["rmse"][i], NEW, item["rmse"], item["range"], flush=True)
    assert results.keys() == old["cohorts"].keys()
    pd.concat(local).to_csv(ROOT / "scored.csv", index=False)
    for file, name, obj in [("ensemble-schedule.js", "schedule", schedule),
                            ("ensemble-results.js", "ensembleResults", dict(models=NEW, cohorts=results,
                             fingerprint=old["fingerprint"], observations=old["observations"]))]:
        text = json.dumps(obj, allow_nan=False, separators=(",", ":")).replace('},"20', '},\n"20').replace('},{"n":', '},\n{"n":')
        Path(file).write_text("// Generated by scripts/replay-ensemble.py. Aggregate only.\nexport const " +
                              name + "=" + text + ";\n", encoding="utf8", newline="\n")


if __name__ == "__main__":
    run()
