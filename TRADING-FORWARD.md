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

The separate local .forward-test/screener.json cache stores recent model votes. The public file is dist/office/data/screener.json. Keep .pages-data/screener.json reserved for the raw provider directory. The browser checks the public report every minute while visible with holdings or an active Trading Lab, and on return. Signals change only on published closes. Alerts compare successive available signal dates per ticker and retain 30 change dates across markets. Portfolio matching runs locally across open real and paper holdings. Mark all read stores a timestamp for the current Office path in this browser. Desktop notices are opt-in under Alerts. A tab must stay open, and the browser may suspend checks in the background. The watchlist stores public symbols locally. It does not create holdings or generate portfolio alerts.

## Daily research and local simulations

- The scheduled local refresh requests supported US and IDX listings, prioritizing the forward cohort and missing names. Rate limits trigger a shared pause. Older verified files keep their original timestamp. Replay names and locked names use separate paths. A ticker can have a chart without a current, valid vote.
- The historical leaderboard uses the most frequent completed equity cutoff per exchange and a common 505-close calendar for two consecutive 252-session periods. The earlier window has a separate sample. Every simulation starts in cash. Forecasts at evaluation boundaries are checked against truncated inputs. Positive-volume checks apply to fills. The seven models are ranked by median paired excess by default. Results can be negative even when they beat hold. Selection bias, stale prices and testing multiple strategies limit interpretation. Forward returns stay separate and unranked until there are at least two scored sessions.
- The paper plan uses the last matching close, a fixed two-ATR stop and a target twice the modeled risk after 10 bp costs per side. Default hypothetical budgets are USD 10,000 or IDR 10,000,000 with 0.5% risk. No short trades. Price levels are theoretical and do not apply exchange tick sizes. A zero or missing volume prevents entry. No transaction is placed.
- Portfolio risk requires matching verified closes for all open positions. Simulated daily rebalancing maintains current invested weights over 63 aligned returns. Cash and costs are excluded. Effective holdings is the inverse sum of squared weights. Equal-weight differences are hypothetical. Portfolio data stays local.
- Intraday candles summarize up to 5,000 incoming trade samples per selected chart in UTC buckets. No backfill. Delays, hidden tabs and connection gaps can omit trades. These quotes never feed the plan, forward experiment or historical results.

## Three research screens

Use Screener → Trend strength, Volume breakout or Pullback recovery. The results are new setup entries at the latest completed market close. The seven-model vote is shown separately and still controls the paper plan. Selecting an entry loads its rule in Strategy test. The three new screens do not vote, issue portfolio alerts, or enter the locked forward ledger.

The rules in quant-setups.js use adjusted closing prices, positive current volume and a positive average of 20 complete prior volume observations. The first eligible close is observation 221. An active rule cannot trigger another entry before its exit.

| Screen | Entry at the close | Exit signal | Rank |
| --- | --- | --- | --- |
| Trend strength | Price above SMA 200, SMA 200 rising versus 20 sessions ago, SMA 50 above SMA 200, positive 63-session return | Price below SMA 200 | 63-session return |
| Volume breakout | Price above all prior 55 closes, volume at least 1.5 times its previous 20-session average | Price below all prior 20 closes | Relative volume |
| Pullback recovery | Above SMA 200, Wilder RSI 14 moves from 40 or less to above 40 and below 60 | RSI at least 60 or price below SMA 200 | One-day RSI change |

Research accounts target 100% while active and cash otherwise. The existing managed execution function receives a binary target and unit weight. Each evaluation window starts in cash and can enter an already active state on the first eligible close. In contrast, the screens list only new transitions. Blocked fills are skipped. The next close uses the next decision. Reported strategy returns include cash days, transaction costs and liquidation when possible. They are not average returns per alert.

The three rules were specified after earlier experiments had already exposed market performance. They use the same settings in both markets without optimizing parameters on these results. The historical comparisons are exploratory. Current constituents, missing histories, correlated stocks and multiple tests limit what can be inferred. Evaluate on genuinely new data before considering promotion. Keep the original seven strategies and forward files unchanged.

For a reproducible local comparison, run the pinned Node version with scripts/backtest-trading.mjs validation/trading .pages-data --parallel --publish under the local refresh lease. The optional parallel path splits eligible listings into six independent worker batches. Forecast and screening prefixes are checked at two historical boundaries, and every recorded strategy fill must have positive volume. Check the per-market as-of dates and exclusions before comparing samples.

The supported US listing suffixes now include preferred series, warrants, rights and units. These instruments have different risks from common shares. Their own prices are used without substituting the issuer. Unverified currency, OTC venue mismatch and unusable bars stay unrated. A chart-only history never supplies a simulated order.
## Public Trading Lab

One opted-in workstation maintains the original frozen experiment. The scheduled local refresh builds the verified edition, then runs scripts/publish-trading.mjs only when .tools/enable-market-publication exists. Remove that local marker to stop uploads. No credentials belong in that file. A sleeping or disconnected publisher delays new observations. Quotes arriving on a chart never advance the study.

Only reconstructed market reports and numeric completed daily bars travel to the separate codex/trading-data branch. Never merge this branch into main. The public directory supplies display names. The original ledger, seed, checkpoints, personal positions, storage, database, and backups do not go to Pages. Both publication boundaries validate the market fields. Dates and protocol must agree across reports. A changed snapshot requests an interface release through the signed-in GitHub CLI. The six-hour Pages build also reads the feed independently. A main push with a subject starting with [interface] reuses the preceding verified public source data and installs the new trading snapshot. All other main pushes keep the full acquisition path.

The browser decodes one gzip series per selected listing. Screener replays remain distinct from locked observations. Missing listings remain unrated. Inspect the displayed US and IDX dates before interpreting the results.
