# Longhand Research and Tools

## Reproduce a result

Open Library at #library to inspect a dated series. In Research Lab → Advanced tools (#quant/view/tools), choose a calculator in Model workbench. Pin baseline preserves one result while you change a window or assumption. Clearing the baseline, resetting the calculator or leaving the room can discard the comparison. Export the calculation first. JSON contains inputs, model columns, chart rows and source history for studies that used it. It is separate from the manual archive and cannot be restored through the legacy import control.

Profiles of the [Andra Lab](https://andramarkets.com/lab/) and [Research](https://andramarkets.com/research-map/) informed the navigation and interaction review. Longhand uses its own implementations, local inputs and published observations. No Andra feed or account is connected.

## What each study measures

| Calculator | Inputs and interaction | Interpretation |
|---|---|---|
| Portfolio return | Select US or IDX, symbols, window, price basis and equal weights, percentages or currency amounts. Inspect the worst windows. | A constant-weight portfolio rebalanced after each session. No tax, slippage, costs or FX. |
| Risk & correlation | Select a matrix cell to compare two cumulative paths. | Sample covariance uses daily returns and n−1. Variance shares may be negative. A constant series has undefined correlation. |
| Two-asset frontier | Use two histories or enter annual moments. Supply the risk-free rate. Click a point to choose its weight. | Returns use arithmetic annualization. Minimum variance is analytical. Maximum finite Sharpe is a search in increments of one percentage point. A historical estimate is not an expected return guarantee. |
| Position size & VaR | Set a long entry, stop, capital, loss budget, annual volatility, confidence and horizon. | Cash-capped whole units. Gaussian zero-drift VaR and expected shortfall assume independent returns. Stops may gap. |
| Strategy payoff | Pick one of ten strategies and set strikes, expiry, spot, volatility and rates. | European model entry cost, current repricing and expiry P&L per unit. No observed option-chain premium or early exercise. |
| European option | Inspect spot sensitivity for value and five Greeks. | Continuous rates and dividend yield. Vega and rho per percentage point. Theta per calendar day. |
| Implied volatility | Supply a European premium and select a Greek. | Model inversion by bisection. Impossible premiums are rejected. |
| Price & duration | Change the nominal yield or inspect the coupon schedule. | Regular payments on a coupon boundary. Full revaluation versus a local duration approximation. |
| Yield to maturity | Supply a full price instead of yield. | Numerical solution with nominal and effective rates. No accrued interest or embedded options. |
| Discounted cash flow | Supply FCFF, two growth phases, WACC, perpetual growth, net debt and shares. Inspect the sensitivity grid. | Year-end flows. Year 11 FCFF divided by WACC minus perpetual growth gives terminal value at year 10. WACC must exceed perpetual growth. See [NYU Stern, FCFF valuation](https://pages.stern.nyu.edu/~adamodar/New_Home_Page/lectures/fcff.html). |
| Compound growth | Supply opening value, monthly deposit, annual effective return and years. | Month-end deposits. Doubling time excludes deposits. |
| Real return | Supply inflation in addition to the savings assumptions. | Purchasing power discounts each nominal value back to the starting year. |

## Source and coverage boundaries

- The securities selector reads data/manifest.json. A listed history may be too short for a particular window. The default US and IDX pairs illustrate coverage using actual histories. They are not recommendations.
- Each selected series needs one more complete price than the requested number of returns. Longhand uses a common cutoff, checks currency and rejects mismatched dates inside the window. Raw and adjusted prices are distinct. No interpolation or automatic FX conversion.
- The workbench accepts up to six instruments per portfolio. This matches the existing portfolioResearch engine. All weights and DCF inputs describe scenarios.
- The Research desk shows public macro-context observations. The US curve uses the 10-year yield less the 2-year yield on common dates, in basis points. This alone cannot establish a recession. The data are snapshots, not streaming quotes.
- Macro → Cycle & quad lets you switch between mixed-frequency latest releases and World Bank annual changes. Archive coverage varies. Unavailable observations are separate from a valid quadrant. A missing year breaks the historical path.
- Reports open from Longhand's own catalogue. Verify source documents separately. The desk does not provide automated filing extraction or substitute generated reports for missing evidence.
