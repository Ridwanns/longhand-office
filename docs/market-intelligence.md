# Market Intelligence

Open [Research Lab → Company → Market Intelligence](https://ridwanns.github.io/longhand-office/#quant/view/intelligence) to browse the full scan without creating a study. Choose US or IDX, then type a ticker or company. Entering `BBCA.JK` switches to Indonesia and `US:AAPL` selects the US. Click a column heading to sort, then choose a stock to inspect its relative return. Each market shows its own completed date, the count of matched stocks and the scan time. A missing observation removes that comparison from the coverage count. Shorter comparisons can remain available.

## Instrument brief

Open Research Lab → Company → Instrument brief and analyse a US or IDX stock. The section below the price history combines momentum, market breadth, valuation and two macroeconomic readings. Use the session buttons to change the comparison, then drag across the chart or use the arrow keys, Home and End to inspect a date.

## Scheduled market scan

The [Office publication workflow](../.github/workflows/pages.yml) computes `data/market-scan.json` on every Office release, scheduled at 00:17, 06:17, 12:17 and 18:17 UTC. Publication time depends on provider and runner availability. Fast price updates retain the same dated scan. The scan uses the exact [5,798 US tickers](../sources/intelligence-us.txt) from the original cross-section and the current published IDX equity directory, independently of IDX forward-test eligibility. The forward-test registry and browser records are never opened.

The scan takes the latest index date supported by at least three completed reference histories. It validates each equity's own adjusted series and uses Yahoo daily charts to supplement missing US histories. For unchanged benchmark dates the job may reuse already published indexed paths from that same window with their original retrieval times. It recomputes the comparisons and coverage. Provider access restrictions stop further requests until another run. Blank values are excluded from rankings. Completed raw close pairs set the daily change and breadth. The P/E median covers only qualifying quotes in the scanned universe on the comparison date. Macro readings retain their own periods.

## Instrument brief inputs

The instrument brief covers the broader published catalogue. Its quote-based breadth and peer median can differ from the completed-close scan of the fixed US group and the current IDX directory.

- **Momentum** compares the study's adjusted stock closes with the S&P 500 or IDX Composite price index. Both paths start at zero. The difference is measured in percentage points. The index excludes dividends, so this is a descriptive comparison of different return bases. Each window requires all 6, 21 or 61 matched dates. Material gaps, nonpositive prices and missing matches suppress the chart. The study sets the last date, even if later index history is available.
- **Breadth** counts stocks with the same quote date and prior reference date as the market's index quote, including unchanged stocks. The headline shows the larger share of advancers or decliners. Treat price differences within the larger of 0.00000001 currency units and 0.00001% of the reference as unchanged to accommodate published rounding. The denominator covers matched equities, with no capitalization weights. Breadth is a proxy for sentiment. Investor opinions are not observed.
- **Valuation** divides the published price by positive trailing earnings per share in the same financial and listing currency. The median includes the selected stock if eligible, spans sectors and uses the index quote date. It excludes ETFs, nonpositive or unavailable earnings and mismatched currencies. The brief requires the same quote price and date for the selected ticker. These multiples do not estimate fair value.
- **Macro** shows the latest available year-over-year real GDP growth and CPI inflation, with changes since the separately identified previous available observation. US readings use BEA and BLS data via FRED with seasonally adjusted CPI. Indonesia uses BPS. Periods, collection dates and market dates can differ. The readings describe the publication and cannot serve as historical point-in-time inputs.

The Pages build generates a compact public snapshot from the market, manifest, fundamentals, index history and macro files. The local server derives it from the same inputs. A stored study from another market publication needs a refresh before context can be combined. This panel does not use personal portfolio data, change model parameters, affect [forward testing](ensemble-forward.md) or submit trades.
