# Third-party source notice

The pinned symbol-to-MSN identifier mapping in `scripts/idx-msn-symbols.tsv` is from
0xrsydn/idx-cli, revision a0471127374becb95b487ed660dad88a385222e1:
https://github.com/0xrsydn/idx-cli

The local MSN endpoint adapter is informed by that repository. Code licensing
does not grant redistribution rights to MSN financial observations. Office does
not include fetched MSN prices, statements, caches or ownership databases in its
public Pages artifact.

MIT License

Copyright (c) 2026 idx-cli contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Market research and map sources

The new maps and diagrams are drawn in Longhand Office. No frames, logos or data were extracted from Andra Markets for distribution.

- The [Natural Earth I relief and water map](https://www.naturalearthdata.com/downloads/50m-raster-data/50m-natural-earth-1/) is resampled as `office-earth.webp`. The [Natural Earth coastline](https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_10m_coastline.geojson) is clipped to the Baltic and simplified in `office-baltic.js`. [Natural Earth terms](https://www.naturalearthdata.com/about/terms-of-use/).
- `office-night.webp` is a WebP conversion of the [NASA Earth Observatory Black Marble 2016 mosaic](https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/). NASA Earth Observatory images by Joshua Stevens, using Suomi NPP VIIRS data from Miguel Román, NASA's Goddard Space Flight Center. The night image is a historical background.
- Ship positions from Fintraffic / [Digitraffic](https://www.digitraffic.fi/en/marine-traffic/) are used under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Office joins vessel metadata, filters ship types and observation times and displays recorded tracks. [IMF PortWatch](https://portwatch.imf.org/) supplies daily transit counts. Map anchors are approximate.
- `observations-jets.json` contains information from [adsb.lol](https://www.adsb.lol/) made available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The filtered database in that file is available under the same license. Identifiers and registration details are omitted. The map displays selected aircraft types.
- We acknowledge the use of data and imagery from NASA's [Fire Information for Resource Management System](https://firms.modaps.eosdis.nasa.gov/) (FIRMS), part of NASA's Earth Science Data and Information System (ESDIS). The orbit layer aggregates the previous 24 hours of NOAA-20 VIIRS detections into one-degree cells.
- The public [Manifold API](https://docs.manifold.markets/api) supplies market questions, estimates, participation and recent history. The community authors the questions. [Wikimedia Analytics](https://doc.wikimedia.org/generated-data-platform/aqs/analytics-api/reference/page-views.html) supplies readership counts.
- Data aggregated by [pdata.world](https://pdata.world/data) from Polymarket and Kalshi, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Source data © each venue. Longhand selects firm, two-sided binary quotes, groups events and topics, rounds some values and computes changes in percentage points. The packaged snapshot records its own retrieval time. Quotes have independent update times.
- [Open Waters AIS](https://openwaters.io/ais/#license) is queried from the browser for personal, noncommercial research. [Source terms](https://openwaters.io/ais/faq/license/) and [access terms](https://openwaters.io/terms/) apply. No Open Waters report feed or track export is bundled. Data from [AISHub contributors](https://www.aishub.net/), [Fintraffic / Digitraffic](https://www.digitraffic.fi/en/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), [BarentsWatch](https://www.barentswatch.no/) and the [Norwegian Coastal Administration](https://www.kystverket.no/en/) under [NLOD 2.0](https://data.norge.no/nlod/en/2.0). Contains information from the [Open Waters AIS volunteer database](https://openwaters.io/ais/), available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Selected vessel types, sampled and reprojected for display.
- The historical density layer in `office-lanes.webp` derives from [Global Shipping Traffic Density](https://datacatalog.worldbank.org/search/dataset/0037580/global-shipping-traffic-density), World Bank with the IMF, commercial layer, January 2015 through February 2021, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Original 0.005° cells summed into 0.08° cells and displayed on a logarithmic brightness scale. `office-coasts.js` contains simplified [Natural Earth 1:10m coastline](https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_10m_coastline.geojson) paths by region.
- The additional market panels display data from [Nasdaq](https://www.nasdaq.com/market-activity/insiders), [EDGAR](https://www.sec.gov/edgar/search/), [ECB](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html), [EIA](https://www.eia.gov/electricity/gridmonitor/), [CoinGecko](https://www.coingecko.com/), [DefiLlama](https://defillama.com/), [BlockCypher](https://www.blockcypher.com/) and [Alternative.me](https://alternative.me/crypto/fear-and-greed-index/).
- [FRED](https://fred.stlouisfed.org/), Federal Reserve Bank of St. Louis, supplies the series in `observations-cycle.json`. The underlying series retain their own source terms. They include the S&P 500 from S&P Dow Jones Indices LLC, Moody's corporate bond spread, NBER recession indicator, BLS data, initial claims and US Treasury rates. The Longhand calculations and visualizations are independent.
- The economic calendar uses the local [BLS release calendar](https://www.bls.gov/schedule/) and the final scheduled dates of the [Federal Reserve's 2027 meetings](https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm), consulted on December 29, 2026. Meeting dates are tentative. The policy comparison uses [BIS central bank policy rates](https://data.bis.org/topics/CBPOL). The globe and index map reuse the attributed relief and night rasters above.

## Longhand Research

The local catalogue includes titles, summaries, dates, tickers and links from the [Longhand Research publication index](https://github.com/LonghandResearch/longhandresearch.github.io/blob/main/reports/reports.js), retrieved on 29 December 2026. The full publications remain on the Longhand Research site.
