# Longhand forward test

The local experiment started at 09:00:47 UTC on 18 December 2026 with the completed 17 December snapshot. The fixed cohort includes 489 US and 820 IDX equities with a current cutoff, at least 382 observations and valid adjusted prices. All seven strategy accounts and buy & hold start in cash for each symbol. These are separate paper simulations, independent of personal portfolios.

## Audit trail

- Rule fingerprint for this run is `24f186cf60efa0b33325f439cd37c577c49996db41697af060ba37b338d4eb31`.
- First checkpoint is `b9b525804bbf001c51bd67b18021dffc53514c3e226f50f16407e484b4ec6183`.
- The local `.forward-test/` directory holds the frozen adjusted history and compressed checkpoints. Back up the entire directory when migrating. Git excludes these local data files. A fresh checkout cannot reconstruct a previous run from today's prices.
- `node scripts/forward-test.mjs --init` starts a new cohort in an uninitialized workspace. Running without the flag resumes the existing run. On this computer the existing Windows task runs the refresh script daily at 06:00 and 17:00 WIB. It needs a running machine, network access and valid price data. Verified local builds also check for new observations. Duplicate dates are ignored.
- The fingerprints cover the trading math, engine and runner. A changed fingerprint halts the run. Preserve the frozen files and checkpoints before starting any separate experiment. The hash chain provides an audit trail, not a tamper-proof external timestamp. Only the derived forward summary and signal rows are served. No real order is sent.
- A market advances when more than half the frozen cohort reports a completed date. A symbol missing part of its price chain stays out of the current comparison until the chain is complete. Each new mark uses the adjusted ratio between adjacent closes in the same snapshot. Prior ratios, forecasts and transactions remain frozen.
- Only a target recorded before 09:00 Jakarta or 09:30 New York can execute at that session's close. The initial IDX snapshot was locked after the open. Its first incoming close updates the signal without a retroactive fill. A batch covering several dates may fill the previously recorded target on the first eligible date only. Intermediate prices mark existing positions without inventing trades. Zero or missing volume blocks a fill.
- A 5 bp fee plus 5 bp slippage applies to notional traded on each side. The partial allocation rebalance threshold is 10 percentage points. The benchmark buys once at its first eligible liquid close. Open positions remain marked, without hypothetical liquidation costs. The ridge model refits on its original 20-session schedule with matured labels. No threshold is refit to the forward results.
- The US and IDX tables compare cumulative marked returns on the same covered stocks. Excess is the median of per-stock differences. Beat counts strictly positive differences above 1e-12. Blocks pools paired wins over completed non-overlapping 21-session windows per stock. The first scored session includes entry costs. Cross-stock results are correlated. This is a descriptive comparison and provides no guarantee of future performance.

## Price display

Streaming uses the existing Yahoo price protocol. Quotes can be delayed or absent. The Portfolio stream is opt-in and transmits ticker symbols only. Prices, quantities and costs entered in the ledger are not transmitted. Closing-price previews use matching currency, listing and split checks. The Buy / Sell / Hold counts use the experimental accounts, independent of actual holdings. They do not submit transactions or automatically update recorded costs.

## Stock screener and portfolio notices

Open Research Lab → Models → Trading Lab → Screener in the local Office. Each model has one vote. Enter and Add mean Buy, Exit and Trim mean Sell, and Hold includes staying in cash. A majority needs four votes. Agreement is a count, not a calibrated probability. The initial cash baseline can have no Sell votes. Trading Lab does not submit orders.

The directory includes all classified equities, including Unrated names. Local refreshes with a frozen seed request histories beyond the hosted US limit. A provider error, stale cutoff, missing chain or insufficient data can prevent a rating. Wider refreshes require more time and disk space. Existing cohort members use only their recorded signals. For other listings marked † the engine simulates up to 252 previous closes starting in cash after at least 382 observations, applying the same cost thresholds and volume checks. These reconstructed signals never enter the forward benchmark.

The separate local .forward-test/screener.json cache stores recent model votes. The public file is dist/office/data/screener.json. Keep .pages-data/screener.json reserved for the raw provider directory. The browser checks the public report every minute while visible with holdings or an active Trading Lab, and on return. Signals change only on published closes. Alerts compare successive available signal dates per ticker and retain 30 change dates across markets. Portfolio matching runs locally across open real and paper holdings. Mark all read stores a timestamp for the current Office path in this browser. There is no background push or email.
