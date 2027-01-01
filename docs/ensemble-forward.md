# Ensemble v1 forward test

Protocol fixed on 1 January 2027, before observing any future targets. Use the last published December 2026 [Ensemble v1](ensemble-protocol.md) fit for each exchange and horizon unchanged throughout this test. No refit, parameter search or change of the default model. December fits use labels completed before December. The original monthly replay remains separate.

## Primary comparison

For US and IDX separately, freeze one cross-section on the first eligible local publication per exchange. Use every validated Yahoo EQUITY history with the exchange's latest completed date, an adjusted model cutoff on that date (31 December 2026 or later) and at least 350 contiguous eligible observations. Require a supported listing, currency, ticker and source. Report exclusions. Both forecasts must be registered together after the completed close and before a possible later opening, using the conservative weekday rule already used in Forecast review. Never backdate or fill an ineligible exchange. Repeat checks never add or replace members of a frozen cross-section.

Compare the Ensemble with Damped AR, Adaptive and Shrinkage on the same stocks at 5 and 20 subsequent completed source sessions. Primary measure is RMSE of log return, separately in the four exchange/horizon groups. Test whether Ensemble RMSE is lower than each component. Report MAE, exact sign agreement (neutral within 1e-12), sample size, pending and withheld counts. Weight each scored stock equally. No ranking before outcomes. Keep the first settled window, recheck for revisions, and withhold changed anchors or windows. Do not substitute another source, price basis, instrument or endpoint.

This is a first prospective wave. Common shocks, overlapping horizons, coverage and unresolved price revisions limit inference. A single wave cannot establish persistent superiority or trading profitability. Local timestamps depend on the device clock. The registry is research data and contains no orders.

## Local operation

Run `node scripts/ensemble-forward.mjs` with the project's patched Node runtime to initialize or review from the current local publication. It holds the shared snapshot lock. Once initialized, successful verified price refreshes in `scripts/refresh-local-data.mjs` run this check under their existing lock. No new scheduler or external upload is involved.

The local directory `validation/ensemble-forward/` contains one hash-named registration per market, immutable first-settlement files, a readable `report.md` and a replaceable `review.json` with withheld reasons. Keep the directory together. A source hash detects accidental changes, without providing independent proof of time. A later publication can make a withheld window usable again only when it agrees with the retained prices. An unavailable or inconsistent publication cannot certify new results.

The loopback Office preview and development server show aggregate counts and settled metrics at Research Lab → Models → Forecast review. Only these local servers read the local review. The Pages build excludes the registry and all local results. The browser's review button checks individual registrations. The market-wide check runs through the local price refresh or the command above.

## Individual research

Record eligible adjusted Yahoo stock analyses separately in the browser's versioned Forecast review. Preserve existing four- and five-model records and their original probability definitions. Use the same frozen fit and score all registered forecasts on identical outcomes within each cohort. User selections and repeated origins are descriptive and never enter the primary cross-section. Market Intelligence is context only and cannot influence eligibility, weights or scoring.
