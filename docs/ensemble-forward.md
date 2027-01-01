# Ensemble v1 forward test

Protocol fixed on 1 January 2027, before observing any future targets. Use the last published December 2026 [Ensemble v1](ensemble-protocol.md) fit for each exchange and horizon unchanged throughout this test. No refit, parameter search or change of the default model. December fits use labels completed before December. The original monthly replay remains separate.

## Primary comparison

For US and IDX separately, freeze one cross-section on the first eligible local publication per exchange. Use every validated Yahoo EQUITY history with the exchange's latest completed date, an adjusted model cutoff on that date (31 December 2026 or later) and at least 350 contiguous eligible observations. Require a supported listing, currency, ticker and source. Report exclusions. Both forecasts must be registered together after the completed close and before a possible later opening, using the conservative weekday rule already used in Forecast review. Never backdate or fill an ineligible exchange. Repeat checks never add or replace members of a frozen cross-section.

Compare the Ensemble with Damped AR, Adaptive and Shrinkage on the same stocks at 5 and 20 subsequent completed source sessions. Primary measure is RMSE of log return, separately in the four exchange/horizon groups. Test whether Ensemble RMSE is lower than each component. Report MAE, exact sign agreement (neutral within 1e-12), sample size, pending and withheld counts. Weight each scored stock equally. No ranking before outcomes. Keep the first settled window, recheck for revisions, and withhold changed anchors or windows. Do not substitute another source, price basis, instrument or endpoint.

This is a first prospective wave. Common shocks, overlapping horizons, coverage and unresolved price revisions limit inference. A single wave cannot establish persistent superiority or trading profitability. Local timestamps depend on the device clock. The registry is research data and contains no orders.

## Cloud operation from 1 January 2027

The original US registration at 06:10:10.506 UTC uses the 31 December close. During migration the original file hash and the compact projection of 5,798 tickers, base prices and both sets of four forecasts were pinned in `scripts/ensemble-state.mjs`. This preserves the original sample even though the live charts cover a smaller universe. The original protocol above predates migration. For the outstanding IDX registration, the publication of record is now the latest verified main Pages release. The cloud job checks the original eligibility rules at the start and end of registration. A late or stale publication must wait for another eligible close.

[Score market-wide forecasts](../.github/workflows/ensemble.yml) runs after successful main Office publications and is scheduled for 00:41, 11:41, 17:41 and 22:41 UTC. GitHub may delay scheduled runs. To retry, use `gh workflow run ensemble.yml --ref main`. No local computer needs to be running.

- At least three reference listings must confirm a completed session before it advances market progress. Each stock settles on its own adjusted closes. After five sessions, the job uses verified public histories and requests missing US histories from the same Yahoo daily provider. Unavailable data is retried. A changed base price or settlement window withholds the affected score until the source agrees with the original.
- The dedicated branch `codex/ensemble-data` contains encrypted registrations, first settlements and scan checkpoints, plus the aggregate report. Keep the GitHub Actions secret `ENSEMBLE_WAVE_KEY` intact. Losing or replacing it prevents decryption. A failed run leaves the remote checkpoint in place. Never regenerate the US wave or commit local validation files.
- Pages and native price refreshes read only the validated aggregate report. The next successful publication shows progress, sample sizes and available scores in [Forecast review](https://ridwanns.github.io/longhand-office/#quant/view/validation). Check the report time and each market's latest close when assessing freshness. Browser registrations stay separate.

## Local archive

Keep `validation/ensemble-forward/` together for audit. The local development server can still read its own historical review. Local price refreshes no longer register or settle this study. Running `node scripts/ensemble-forward.mjs` manually creates or updates a separate local study and cannot update the public report.

## Individual research

Record eligible adjusted Yahoo stock analyses separately in the browser's versioned Forecast review. Preserve existing four- and five-model records and their original probability definitions. Use the same frozen fit and score all registered forecasts on identical outcomes within each cohort. User selections and repeated origins are descriptive and never enter the primary cross-section. Market Intelligence is context only and cannot influence eligibility, weights or scoring.
