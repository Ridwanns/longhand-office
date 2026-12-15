# Wave 03 · US and IDX replay

The damped AR forecast did not consistently beat a zero return forecast. Keep the existing baseline and model settings. The largest improvement in the primary sample was on IDX at five sessions. At twenty sessions in either market the sign of the advantage changed when individual months were omitted.

## Snapshot and verification

The local Yahoo Finance publication dated 2026-12-15T10:55:10.229Z contained 1,552 histories. The latest completed dates were 14 December for US and 15 December for IDX. The replay used adjusted closes through each published model cutoff. There were 21 histories without a cutoff. A further 24 and 31 histories respectively lacked mature targets at five and twenty sessions. No gaps were filled.

The existing advanced replay checked up to 40 non-overlapping targets per instrument and horizon. It ran Zero, Mean, AR1, Ridge, OLS, KNN50, Boosting and DampedAR. The separate Python checker reconciled the origin dates, training boundaries, outcomes, Mean and DampedAR values against the source for 79,254 targets. It did not independently refit all models.

| Market | Sessions | Eligible instruments | Targets | DampedAR RMSE reduction vs Zero | vs Mean |
|---|---:|---:|---:|---:|---:|
| IDX | 5 | 808 | 31,835 | +0.1363% | +0.8198% |
| IDX | 20 | 803 | 10,391 | −0.0038% | +2.7445% |
| US | 5 | 699 | 27,825 | −0.0359% | +0.5237% |
| US | 20 | 697 | 9,203 | −0.0645% | +1.8913% |

## Cost sensitivity

The existing primary sample uses equities outside the original eight pilot instruments, with origins from 1 July 2026. A positive forecast enters at the following observed open and exits at the target close. Otherwise cash earns zero. The comparison enters every eligible window and exits on the same schedule. Each observation has equal weight. These are mean independent window returns, not compounded portfolio returns. Ten basis points per side is a hypothetical sensitivity test. It is not a broker tariff.

| Market | Sessions | Primary RMSE reduction vs Zero | Usable windows | Omitted | Positive signals | Signal / always long, gross | Signal / always long, 10 bp per side |
|---|---:|---:|---:|---:|---:|---:|---:|
| IDX | 5 | +0.1670% | 17,977 | 344 | 7,052 | −0.26% / −0.56% | −0.34% / −0.76% |
| IDX | 20 | +0.0256% | 3,881 | 89 | 1,450 | −0.74% / −1.69% | −0.81% / −1.89% |
| US | 5 | −0.0472% | 11,181 | 0 | 5,579 | −0.19% / −0.22% | −0.29% / −0.42% |
| US | 20 | +0.0056% | 1,953 | 0 | 858 | +0.13% / +0.39% | +0.05% / +0.19% |

The cost check requires valid raw entry and exit bars with reported daily volume of at least one share in the US and 100 shares on IDX. Both comparisons omit the same unusable windows. Daily volume cannot guarantee execution at a specific time. Price-only results exclude dividends, taxes, liquidity constraints beyond that screen and any correction for corporate actions within the window. The published universe can have survival bias. Windows across securities share market conditions. No threshold, horizon or parameter was fitted to the test results.

## Reproduction

Use a separate working directory with the same .pages-data snapshot to avoid overwriting earlier validation files. Later snapshots will give different results.

```sh
node scripts/replay-advanced-universe.mjs
python scripts/check-advanced-replay.py
python scripts/check-replay-costs.py validation/advanced-replay --cost-bp 0
python scripts/check-replay-costs.py validation/advanced-replay --cost-bp 10
```
