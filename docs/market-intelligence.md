# Market Intelligence

Open [Research Lab → Company → Market Intelligence](https://ridwanns.github.io/longhand-office/#quant/view/intelligence) to browse the full scan without creating a study. Choose US or IDX, then type a ticker or company. Entering `BBCA.JK` switches to Indonesia and `US:AAPL` selects the US. Click a column heading to sort, then choose a stock to inspect its relative return. Each market shows its own completed date, the count of matched stocks and the scan time. A missing observation removes that comparison from the coverage count. Shorter comparisons can remain available.

## Stock Signals

Open **Research Lab → Company → Stock Signals** for [US](https://ridwanns.github.io/longhand-office/?signal=consensus#quant/view/signals) or [IDX](https://ridwanns.github.io/longhand-office/?exchange=IDX&signal=consensus#quant/view/signals). The page shares one scan, market, window, watchlist and research book with Market Intelligence. The **Stock Signals** shortcut in Market Intelligence carries over the current result list. **Exchange** returns to the whole exchange. Search and watchlist filters leave the underlying ranks unchanged.

| Tab | Calculation |
| --- | --- |
| Multi-Factor Consensus | Average of five published 0–100 ranks, each weighted 20%. Earnings yield, profitability, momentum, stability and three-session Market Activity must all be available. Round the mean to two decimals. |
| Stock Opportunity Radar | Count four observations, one point each. A positive three-session return that increased, a positive three-session excess return that increased, a new closing high and relative volume of at least 1.50×. A missing component leaves the total blank. |
| Relative Strength Ranking | Market rank uses the existing momentum percentile. Sector rank uses the selected adjusted return among matched stocks in the same sector and exchange. Subtract the average return of the **other** members for the peer gap. |

The two short returns run from close −6 to −3 and −3 to the current close. Each return is 100 × (end / start − 1). Excess return subtracts the local price index return over the same dates. Excess Δ subtracts the earlier excess return from the later one in percentage points. The breakout requires the latest adjusted close to exceed the highest of the preceding 5, 20 or 60 adjusted closes. Relative volume uses the Trading Lab ratio of last volume to the mean of the previous 20 bars, rounded to four decimals. It requires the same exchange, ticker and closing date. Missing or stale volume stays unavailable.

Percentile ranks use 100 × (number below + half the number of **other** tied observations) / (number measured − 1). A sector needs at least two measured members. The peer gap differs from the inclusive sector average in Sector Rotation and Stock Report. A rank of 80 describes relative position. It gives no probability of a gain.

Select a stock to inspect its factors and open its report, watchlist, comparison, daily changes or sector. Choose the market label to inspect the full-market regime. **Compare first five** uses the visible sort order. **Heatmap**, **Screen list** and **Track list** use every filtered page. A transferred list is a temporary selection. For persistent alerts use one of the six model rules in the Smart Stock Screener.

### Historical Signal Backtest and Model Performance Leaderboard

Open **Backtest** or **Leaderboard** in Stock Signals. Choose US or IDX, a 5, 20 or 60-session lookback and an independent holding period of 1, 3, 5, 20 or 60 sessions. The ten screener presets use the shared model tests. Three additional rows test Consensus ≥ 70, Radar ≥ 2 and sector rank ≥ 80. **Test signal** opens the active signal rule. Smart Screener and saved screen alerts can open the base preset. Personal filters, watchlists and current membership never change historical selections.

The original list keeps missing observations. Its links match tickers against today's directory, so a rename, reuse or delisting may prevent a valid current comparison. Current reports link to watchlists, comparison, daily changes, sector views and the model breakdown. Screening, the heatmap, market regime and tracking use current data. Starting a tracker records a new group at today's close.

| Dataset | How the selection is fixed |
| --- | --- |
| Historical replay | The archived universe, price paths, available per-share fundamentals and dated volume inputs determine each selection. The rules were designed later. These two observations per exchange cannot establish out-of-sample performance. |
| Forward records | The first published scan for each new exchange close freezes all 39 lists. The next publication carries them forward, keeps the latest 100 distinct forward dates per exchange and adds only newly measurable horizons. The original replays remain separate. |

The decision time is the latest required publication or source timestamp. The original closing date can be earlier. The first index close **after the local decision date** in New York or Jakarta defines entry. The exit is the index close exactly H sessions later. A weekend or holiday contributes no bar. A missing price never moves an entry or exit to another day.

For each stock, both endpoints need positive raw and adjusted closes and positive volume. For cost c in basis points per side, let f = c / 10,000. Each equal-capital investment earns 100 × [(adjusted exit / adjusted entry) × (1 − f) / (1 + f) − 1] percent. The portfolio return is the arithmetic mean. The comparison is the S&P 500 or IDX Composite price return on the same dates. Excess is the portfolio return minus that index return in percentage points. Adjusted closes can include dividends and later corporate-action corrections. Price indices exclude dividends. Cost assumptions do not model individual fills, market impact, taxes, currencies or lot sizes.

The leaderboard takes the earliest matured period and then the first entry at or after the preceding exit, repeating across the common calendar. Every row uses the same periods. A missing input, empty selection or incomplete return in any included period prevents a rank. One eligible row gets no ordinal rank. Ties share a position. **Beat index** counts strictly positive excess returns. The averages are descriptive, with no compounding or annualization. The sample is subject to rule selection, source revisions, ticker identity changes and incomplete coverage of delisted or suspended stocks.

#### Reproducing the initial archive

The 18 and 26 December 2026 public releases contain 7,343 and 7,213 US equities and 842 and 840 IDX equities, respectively. The entry dates are 21 and 28 December. Neither release contains verified sector membership, so both sector rules have no historical inputs. Missing or nonpositive adjusted closes interrupt the consecutive price path. Archived outcomes use a separate trading snapshot and the 2 January 2027 market scan, after membership has been frozen. The initial archive has no 20 or 60-session exits.

The [replay file](../sources/signal-replays.json) stores decision times, Git revisions and SHA-256 digests, the membership masks in [protocol order](../signal-performance.js) and dated outcomes. Reproduction requires the matching original Pages tar files, local trading-data Git objects and the exact outcome scan. These raw files are outside the app bundle. From the repository root run the following commands with their paths.

```sh
python scripts/extract-signal-vintages.py december18.tar december26.tar work
node scripts/replay-signal-archives.mjs work outcome-scan.json replay.json
node scripts/audit-signal-history.mjs work outcome-scan.json
```

The independent audit reads the committed replay, verifies the hashes of the outcome sources and recomputes each endpoint, missing observation, fee scenario and common-period comparison. The Pages scan publishes only the validated ledger to `data/signal-history.json`. A dated ledger that fails validation stops publication. A missing first archive starts from the pinned replay. If the previous market scan advertises a ledger, a missing archive stops publication.

## Stock tools

The stock tools use the same scan. Choose 5, 20 or 60 sessions. Each requires 6, 21 or 61 consecutive adjusted closes on the market calendar. A search selects a company. Choosing a filter clears the search and shows that market’s matching stocks. Filters and sorting never change the scores. The selected view and exchange have a shareable URL. Choose a stock to inspect its chart, sources and economic context.

### Smart Stock Screener

Choose **Smart Screener** for [US](https://ridwanns.github.io/longhand-office/?scan=screener#quant/view/intelligence) or [IDX](https://ridwanns.github.io/longhand-office/?scan=screener&exchange=IDX#quant/view/intelligence). Enter a minimum, a maximum or both. Each limit is inclusive. A stock must pass every active filter and match any search text. Leave a limit blank to remove it. Missing data excludes a stock only when a filter needs that value.

Choose earnings yield in percent or trailing P/E as a multiple. Only the selected measure applies. The volume filter uses the three-month average number of shares traded per day. Momentum, profitability, risk and average rank use the published 0–100 scale. Higher risk means more observed risk. Use an upper limit to exclude riskier stocks. The 5, 20 or 60 session window changes momentum, risk, average rank and the associated market signals. Average rank always uses the four Earnings yield scorecard factors, including when filtering by P/E. Sorting and filtering preserve the original peer groups.

Each preset replaces the current filters and clears the search. Adjust any range after choosing a preset.

| Preset | Starting filters |
| --- | --- |
| Value & quality | Earnings yield ≥ 5% and profitability rank ≥ 70 |
| Lower-risk momentum | Momentum rank ≥ 70 and risk rank ≤ 40 |
| Liquid breakouts | New high and average volume ≥ 1,000,000 shares per day |
| Sector leaders | Sector return above the local index and momentum rank ≥ 80 |
| Watchlist alerts | Watched stocks with at least one current alert, including read alerts |

Use **Screen these stocks** in Daily Changes, Sector Rotation or Watchlist to start with the current selection. Watchlist searches cover the entire exchange. Clear the search before transferring a watched-only list. You can also combine all three directly in the screener. For example, choose New highs, Beating index and Unread alerts. Score changes require two consecutive scorecards. Strengthening and weakening require matched sector returns in both windows.

Switch between **Factors** and **Changes & alerts** to inspect the same matches. The bookmark beside a ticker changes the watchlist immediately. Choose a ticker to see the underlying values and open its daily changes, sector or watchlist. **Back to screen** restores the search, filters and window.

Enter a screen name and choose **Save screen**. A different name creates another screen on this exchange. To edit an existing screen, load it, change the filters and choose **Update screen**. Changing the rules or window starts a fresh comparison. **Reset** clears the working filters, search and temporary selection. Older single-screen saves appear as **Saved screen**.

#### Model presets

The four original models stay visible. Expand **Stock Signals** for six more. Counts cover the full exchange at the selected window. Choose a model to start a screen, then narrow it with additional filters. **Remove model** keeps those extra filters. Saving a screen stores the model, the window and the extra rules. Older saved screens retain their original rules. Alerts pause if an entire required input is unavailable.

| Model | All requirements |
| --- | --- |
| Balanced quality | Earnings yield score ≥ 70, positive earnings yield, profitability rank ≥ 60, risk rank ≤ 50 |
| Dual scorecard | Earnings yield and original P/E scores each ≥ 65, positive earnings yield and P/E, risk rank ≤ 50 |
| Defensive quality | Stability ≥ 75, profitability rank ≥ 65, positive earnings yield, earnings yield score ≥ 60 |
| Confirmed momentum | Momentum ≥ 75, price score ≥ 65, activity ≥ 60, positive return over the selected window and positive three-session return relative to the local index |
| All-Round Leaders | Consensus ≥ 70, all five ranks ≥ 50 and positive earnings yield |
| Early Momentum | Valid selected window, positive and rising three-session return, earlier three-session excess return ≤ 0 and latest excess return > 0. The same short intervals apply to all three windows. |
| Quality Breakout | New closing high, profitability rank ≥ 60, positive earnings yield and selected return above the index |
| Undervalued Recovery | Positive earnings yield ranked ≥ 70, negative selected return, negative earlier three-session return and positive recent three-session return above the index. Yield rank is a valuation proxy and does not establish intrinsic value. |
| Sector Outperformers | Sector rank ≥ 80, positive index gap and positive peer gap |
| Defensive Leaders | Consensus ≥ 60, stability ≥ 75, profitability rank ≥ 65 and positive earnings yield |

Each rule uses the published exchange ranks. A missing required value fails that rule. The financial scorecards share momentum and stability, so agreement between them is partly mechanical. Price score is the mean of momentum and stability. Activity always uses three sessions and three-month volume. These thresholds are research choices. They have no demonstrated excess return. Use **Track results** to start a forward record.

To check a published snapshot, run `node scripts/audit-market-models.mjs path/to/market-scan.json`. The audit recomputes returns, daily risk statistics, cross-sectional ranks and composite scores from the supplied data. It uses the published precision of seven decimals for returns and six for risk statistics. It cannot establish the accuracy of the provider’s source prices or financial statements.

### Market heatmap

Open **Market heatmap** from a screen, watchlist, Daily Changes or Sector Rotation. Each sector tile shows how many of the current results have the selected measurement. The sector value is the median for earnings yield and eligible positive P/E, and the equal-weight mean for other measures. Missing observations stay out of both calculations. Sector Rotation continues to describe the entire sector.

Tiles have equal size. Each panel scales color intensity to the 90th percentile of absolute distances from its center. If that distance is zero, the largest distance sets the scale. Returns and yield center on zero, Radar on two, ranks on 50 and P/E on the panel median. Blue marks higher values for returns, yield and ranks except risk. For risk and P/E, blue marks lower values. Use the numeric labels to compare panels.

Choose a sector to see its stocks. **Screen sector** carries the selection into the screener. **Compare first five** replaces the comparison with the first five in the chosen order. **Track group** records the entire selection across all pages. Choose a ticker for its report.

### Stock report

The report uses the latest available local close. It compares the adjusted return with the index and the whole sector in percentage points. It shows daily changes, screen membership, watchlist alerts, forward records and the market regime. Each of the four ranks contributes 25% to the earnings yield score. The report highlights ranks at or above 75 and at or below 25. Missing factors leave the score unavailable. Financial statement dates can precede the price date.

### Market regime

The detector uses the full US or IDX scan regardless of filters. For each 5, 20 or 60 session window, it measures the index return and the share of matched stocks rising, falling or unchanged. Coverage below 80% or a missing index window leaves the trend unclassified.

The sideways band is ±0.5 × daily index volatility × √sessions, including both endpoints. Volatility is the sample standard deviation of daily simple percentage returns. An index move above the band is bullish when at least 55% of matched stocks rose. A move below the band is bearish when at least 55% fell. Other moves outside the band are mixed. Unchanged stocks count in the denominator.

High volatility is a separate flag. It requires volatility over the latest five returns to reach at least 1.5 times volatility over the preceding 20 returns. These intervals share a boundary close and no returns. The ratio needs 26 closes and a positive baseline. The labels describe observed conditions and do not predict the next session.

### Smart Screener Alerts

Open **Screen alerts** above the filters in [US](https://ridwanns.github.io/longhand-office/?scan=screener&tool=alerts#quant/view/intelligence) or [IDX](https://ridwanns.github.io/longhand-office/?scan=screener&exchange=IDX&tool=alerts#quant/view/intelligence). To follow a daily signal, sector or watchlist filter, first choose **Screen these stocks** in its view, then save the screen. The saved rules apply to the exchange as a whole. The search box and temporary stock selections stay out of these rules.

The first observation records the matching tickers. On a new closing date, **Entered** and **Left** show membership changes since the last distinct observed close. These dates can span several sessions. Repeated checks of one close retain the baseline. A change to watchlist membership, alert status, coverage or published inputs can also change a match. If a required scorecard or sector comparison is unavailable, the screen waits for usable data. A stock missing from the new directory can appear among departures even though its current details are unavailable.

Select a count to inspect the stocks. Use **Mark read** to acknowledge changes, or **Mute alerts** to silence the badge while the screen keeps updating. **Compare top five** takes the five highest average ranks, breaking ties by ticker and sorting missing scores last. **Track matches** prepares the entire matching list. Removing a saved screen leaves its performance records intact.

### Stock Comparison

Open [US comparison](https://ridwanns.github.io/longhand-office/?scan=screener&tool=compare#quant/view/intelligence) or [IDX comparison](https://ridwanns.github.io/longhand-office/?scan=screener&exchange=IDX&tool=compare#quant/view/intelligence). Select up to five tickers using the checkboxes in Smart Screener, Daily Changes, Sector Rotation or Watchlist. Selections survive filters, pagination and reloads. **Add from results** fills open places in the current result order. Each exchange has its own comparison.

The chart rebases each available adjusted price series and the local index to zero percent over 5, 20 or 60 sessions. Move across the chart or focus it and use the arrow keys, Home or End. The matrix compares valuation, profitability, momentum, risk, volume, sector strength, daily signals and alerts. On a phone, scroll the matrix horizontally to see all columns. Choose a ticker to inspect it, toggle **Watch** to change the watchlist, **Screen selection** to filter the selection, or **Track selection** to measure it from the current close.

### Strategy Performance Tracker

Open [US performance](https://ridwanns.github.io/longhand-office/?scan=screener&tool=performance#quant/view/intelligence) or [IDX performance](https://ridwanns.github.io/longhand-office/?scan=screener&exchange=IDX&tool=performance#quant/view/intelligence). Use **Track results** to capture a filtered list across all pages, including any search and temporary selection. Give the record a name and select **Start tracking**. Recording is explicit. The starting members stay fixed when a screen or watchlist changes. **View starting stocks** opens the original list with current measurements. **Compare first five** keeps the recorded order.

Performance starts at the displayed closing date. At each checkpoint of 5, 20 and 60 exchange sessions, the tracker computes each eligible stock’s percentage return from adjusted prices and takes their equal-weight average. It subtracts the S&P 500 or IDX Composite price return over the same period to show the difference in percentage points. These indices exclude dividends. **Matched** shows how many starting stocks have both prices. **Beat index** counts outperformers among matched stocks. Missing returns stay out of the mean, which can bias results if coverage changes. Results exclude costs, taxes and execution effects. There is no trading or historical reconstruction of screen membership.

Checks can catch up with earlier checkpoints within the 61-close history. When the starting close rolls out, the tracker can link returns through the last observed close shared by both scans. Each leg uses adjusted prices from a single publication. A longer gap without an overlapping close leaves later results unavailable. Completed checkpoints are retained.

Saved filters, match history, comparison picks and tracking records stay in this browser workspace, separately for US and IDX. Temporary workspaces lose local settings on close. Updates use the common market scan on load, on **Check for updates**, and hourly while Market Intelligence is visible and screens, unfinished records or watched stocks need checks. The app does not send these lists to a server or issue notifications while closed.

### Daily Changes

Open [US changes](https://ridwanns.github.io/longhand-office/?scan=changes#quant/view/intelligence) or [IDX changes](https://ridwanns.github.io/longhand-office/?scan=changes&exchange=IDX#quant/view/intelligence). Select either side of a bar to list the corresponding stocks. Advancers and decliners use one-day raw returns. A new high or low breaks the preceding window of adjusted closes. A turn compares the two halves of that window as in Breakout Scanner. Each bar compares just the two named counts, excluding flat and unmatched stocks.

Score changes use the difference in the Stock Scorecard's four-factor earnings-yield average peer rank, in points. Percentiles rank that average among all stocks with complete scores on the same exchange for the same horizon. Ties share their average position. Top 10% entry and exit require a crossing of the 90th percentile, with valid ranks on both dates. A change in peer coverage or reported fundamentals can affect a rank even if price is unchanged.

The scanner keeps one compact prior scorecard per market. It checks the previous closing date against that exchange's benchmark calendar. Repeated updates for the same close keep the earlier comparison. A skipped session, missing score or failed check leaves the affected comparison blank. Before the first consecutive pair the table shows current returns and relative performance. The local server keeps its own last public-data scan in the ignored `.tools/local-market-scan/` directory.

### Sector Rotation

Open [US sectors](https://ridwanns.github.io/longhand-office/?scan=sectors#quant/view/intelligence) or [IDX sectors](https://ridwanns.github.io/longhand-office/?scan=sectors&exchange=IDX#quant/view/intelligence). Rank sectors by relative return or its change since the previous close. Select a sector for constituents, breadth and paired coverage. An individual stock's comparison to its sector includes the stock in the sector average.

Each classified stock with a matched window has equal weight. **vs index** subtracts the S&P 500 or IDX Composite price return from the mean adjusted stock return. **Change** compares rolling relative returns for the same members at consecutive closes, in percentage points. The 5- and 20-session comparisons use an extra matched close in the chart history. For 60 sessions the scanner needs the preceding scan and matching calendars. A dash indicates insufficient data.

The [sector directory](../sources/market-sectors.json) records Yahoo Finance equity screener membership and its collection date. It uses current sector membership for both windows. Exchange, currency, source symbol and issuer name must match, ignoring case, punctuation and spacing in names. Unclassified listings stay searchable and do not contribute to sector averages. The directory is a dated snapshot. To refresh, run `python -I scripts/refresh-sector-directory.py` from the repository root with the existing data environment, review the directory diff and run `python tests/sector-directory.py` and `node --test tests/sector-rotation.test.mjs`.

### Watchlist

Open the [US watchlist](https://ridwanns.github.io/longhand-office/?scan=watchlist#quant/view/intelligence) or [IDX watchlist](https://ridwanns.github.io/longhand-office/?scan=watchlist&exchange=IDX#quant/view/intelligence). Search across the selected market, choose **Watch** on a stock and clear the search to see watched stocks. **Copy from Markets** adds matching saved symbols once and leaves the original list unchanged. Select **Watching** to remove a stock.

The default alert rules flag moves of at least 3% in a day or 5 score points in either direction, new highs and lows, and entries into or exits from the top 10%. Adjust both thresholds in **Alert rules**. An unread count represents stocks, so multiple events on one ticker count once. Marking an alert read applies only to that stock, exchange, close, window and alert reasons. **Since visit** compares scores with the previous distinct closing date observed here for that watched stock. It can span multiple sessions.

The watchlist, rules and read status stay in this browser's workspace. Temporary sessions discard them on close. Watchlist alerts run on load, on **Check for updates**, and hourly while Market Intelligence is visible with watched stocks. Checks use the same public scan for everyone. Alerts appear in the app only and depend on completed market data. They do not send external messages, submit orders or run while the app is closed.

### [Stock Scorecard](https://ridwanns.github.io/longhand-office/?scan=scorecard#quant/view/intelligence)

Each factor uses eligible stocks in the same market. The lowest observation receives 0 and the highest 100, with tied values sharing their average position. A factor needs at least two eligible observations. Open **How the scores are calculated** to see the inputs, dates and peer counts.

- **Momentum** ranks the adjusted return minus the local index return.
- **Stability** equals 100 minus the risk score below.
- **Value** in [Original P/E](https://ridwanns.github.io/longhand-office/?scan=scorecard&basis=pe#quant/view/intelligence) ranks lower positive trailing P/E multiples higher. It uses the same eligibility rules as the scan median.
- **Quality** in Original P/E ranks trailing EPS divided by positive book value per share, a simple profitability proxy. Both must use the listing currency. The latest published fundamentals can have a different date from the market close.

The price score averages momentum and stability. The full score weights all four factors at 25% each. A missing factor leaves the corresponding score blank. These are cross-industry comparisons. They do not measure the likelihood of a gain.

#### Earnings yield and financial coverage

The default **Earnings yield** model preserves the first two factors and their weights. It uses signed trailing earnings divided by price for value. A loss can have a negative yield, and reported zero earnings give zero yield. A missing observation stays blank. The profitability factor uses trailing EPS divided by positive book value. Choose **Original P/E** to see the original peer ranks. The expanded model has different peers and its scores can change even for companies covered by both models.

Each cloud scan checks every listing against the published Yahoo Finance screener. The price must match the market date. If the quote does not match, a verified raw close from that exact date can supply the price. The scanner checks [Yahoo Finance](https://finance.yahoo.com/) statements when currency, earnings or book value prevent the per-share calculation. Trailing common income, quarter-end common equity and total assets must refer to one issuer, period end and currency. The period must end on or before the market date and be no more than 400 days old. This is a current snapshot, not a historical backtest.

- An absolute screener EPS at least ten times the stock price triggers an extra statement check. This is a review threshold chosen to catch potential share-unit or split discrepancies. Without matching statements the expanded model withholds both financial ranks in these cases. The original model remains visible with a warning. A sign disagreement between screener EPS and statement income is also flagged.
- For statements, both factors use the same trailing common income. Yield divides that income by verified same-session market capitalization. If currencies differ, the conversion first checks the closing date’s [ECB reference rates](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html). When either currency is missing, both sides use [Frankfurter](https://frankfurter.dev/) reference rates from the same date, in units per US dollar. No exchange rate or depositary-share ratio is guessed.
- Profitability uses common income divided by positive ending common equity, ranked alongside the per-share profitability proxy. With nonpositive common equity, profitability uses income over ending assets and ranks **only within that separate group** in the market. These are period-end proxies. The denominator and peer count are shown on the card.
- **Financial coverage** identifies one primary obstacle per listing in the original model, in order of missing EPS, incompatible currency, nonpositive earnings, unusable book value, unmatched quote date and missing price ranks. **Newly covered** selects complete scores added by the expanded model. **Statements** shows matched statement records, including partial cards.
- The cloud refreshes gap statements weekly. Empty results are checked daily. Temporary failures are retried in later runs, with US and IDX requests interleaved. Restrictions stop further requests. A verified statement can be retained for at most 30 days with its original retrieval date. Each new scan recalculates currency conversion and eligibility. Refreshing the separate live prices panel preserves the dated analysis.

#### Additional financial sources

The **Other sources** filter selects cards with additional statement or currency evidence. When the primary statement is unavailable, a listing with a verified market capitalization may use the following sources. All financial calculations require a matching listing, reporting currency, period and market-date inputs.

- For US issuers the cloud matches the ticker to one SEC identifier and reads US GAAP facts from [EDGAR](https://www.sec.gov/search-filings/edgar-application-programming-interfaces). Equity and assets must share the latest filing. The calculation first looks for income available to common shareholders. When that field is missing it can use net income, excluding records with identified positive preferred equity. A full fiscal year provides 12 months of income. For interim reports, use the preceding year plus current year-to-date income minus the same prior-year period.
- For IDX issuers the cloud checks [Seoultra’s open dataset](https://github.com/seoultra/stocks-idx-data) for matching consolidated filing references. It reconciles the two interim periods with the preceding fiscal year. USD amounts are converted from millions and IDR amounts from billions to full units.
- If neither supplies a compatible period, the cloud can use a matched 12-month Yahoo fiscal year. The card labels the source and period explicitly. This observation may lag the latest quarter. The 400-day reporting age limit and 30-day retrieval limit still apply. A preferred share, unit or warrant with no verified capitalization does not inherit the issuer’s common market capitalization.

#### [Market activity](https://ridwanns.github.io/longhand-office/?scan=scorecard&basis=activity#quant/view/intelligence)

This independent scorecard covers listings with four consecutive matched adjusted closes and reported average share volume. Its three-session window is fixed across the market. It averages four equally weighted percentile ranks for return relative to the index, number of positive days, average absolute daily move and three-month average daily shares traded. Flat days and explicitly reported zero volume count as observations. Missing inputs receive no score.

Large declines can increase the movement factor. High share counts depend on units and price. This view describes trading and does not estimate company value, profitability or probability of a gain. It leaves all financial and risk scores unchanged. Use **Earnings yield** or **Original P/E** to return to the financial views.

### [Breakout Scanner](https://ridwanns.github.io/longhand-office/?scan=breakouts#quant/view/intelligence)

New highs and lows require the last adjusted close to be strictly outside the range of the preceding 5, 20 or 60 closes. The distances are percentage changes from the previous high and low. A turn requires opposite signs for the returns over the first and second parts of the window, split into 2 and 3, 10 and 10, or 30 and 30 sessions. A turn and a breakout can occur together.

### [Risk Monitor](https://ridwanns.github.io/longhand-office/?scan=risk#quant/view/intelligence)

Daily volatility is the sample standard deviation of simple daily returns. Downside is the root mean square of negative returns, counting positive days as zero in the full window. Drawdown is the percentage below the running peak. The chart shows that path, and the table separates the latest decline from the maximum decline. The risk score equally weights the market percentile ranks of volatility, downside and maximum drawdown. Larger scores mean more observed risk. No annualization is applied. A completely flat series receives no risk or stability score because the prices could be stale. Risk filters at 25 and 75 refer to score points. The off-peak filter uses an observed 10% decline.

## Instrument brief

Open Research Lab → Company → Instrument brief and analyse a US or IDX stock. The section below the price history combines momentum, market breadth, valuation and two macroeconomic readings. Use the session buttons to change the comparison, then drag across the chart or use the arrow keys, Home and End to inspect a date.

## Scheduled market scan

The [Office publication workflow](../.github/workflows/pages.yml) computes `data/market-scan.json` on every Office release, scheduled at 00:17, 06:17, 12:17 and 18:17 UTC. Publication time depends on provider and runner availability. Fast price updates retain the same dated scan. The scan uses the exact [5,798 US tickers](../sources/intelligence-us.txt) from the original cross-section and the current published IDX equity directory, independently of IDX forward-test eligibility. The forward-test registry and browser records are never opened.

When a direct series is unavailable, the scan can use a whole Yahoo series from the public Trading Lab archive if it ends on the same completed date. A longer series must agree with the overlapping adjusted path before it can replace a shorter one. The scan never splices price sources. Three preferred listings absent from that archive have [indexed performance paths](../sources/intelligence-returns.json) for the 31 December 2026 publication. The paths are limited to the exact original benchmark calendar. All 60 earlier adjusted closes were cross-checked against a second retrieval and the closing prices were checked against dated public quotes. The report identifies retained histories and their dates.

The scan takes the latest index date supported by at least three completed reference histories. It validates each equity's own adjusted series and uses Yahoo daily charts to supplement missing US histories. For unchanged benchmark dates the job may reuse already published indexed paths from that same window with their original retrieval times. It recomputes the comparisons and coverage. Provider access restrictions stop further requests until another run. Blank values are excluded from rankings. Completed raw close pairs set the daily change and breadth. The P/E median covers only qualifying quotes in the scanned universe on the comparison date. Macro readings retain their own periods.

## Instrument brief inputs

The instrument brief covers the broader published catalogue. Its quote-based breadth and peer median can differ from the completed-close scan of the fixed US group and the current IDX directory.

- **Momentum** compares the study's adjusted stock closes with the S&P 500 or IDX Composite price index. Both paths start at zero. The difference is measured in percentage points. The index excludes dividends, so this is a descriptive comparison of different return bases. Each window requires all 6, 21 or 61 matched dates. Material gaps, nonpositive prices and missing matches suppress the chart. The study sets the last date, even if later index history is available.
- **Breadth** counts stocks with the same quote date and prior reference date as the market's index quote, including unchanged stocks. The headline shows the larger share of advancers or decliners. Treat price differences within the larger of 0.00000001 currency units and 0.00001% of the reference as unchanged to accommodate published rounding. The denominator covers matched equities, with no capitalization weights. Breadth is a proxy for sentiment. Investor opinions are not observed.
- **Valuation** divides the published price by positive trailing earnings per share in the same financial and listing currency. The median includes the selected stock if eligible, spans sectors and uses the index quote date. It excludes ETFs, nonpositive or unavailable earnings and mismatched currencies. The brief requires the same quote price and date for the selected ticker. These multiples do not estimate fair value.
- **Macro** shows the latest available year-over-year real GDP growth and CPI inflation, with changes since the separately identified previous available observation. US readings use BEA and BLS data via FRED with seasonally adjusted CPI. Indonesia uses BPS. Periods, collection dates and market dates can differ. The readings describe the publication and cannot serve as historical point-in-time inputs.

The Pages build generates a compact public snapshot from the market, manifest, fundamentals, index history and macro files. The local server derives it from the same inputs. A stored study from another market publication needs a refresh before context can be combined. This panel does not use personal portfolio data, change model parameters, affect [forward testing](ensemble-forward.md) or submit trades.
