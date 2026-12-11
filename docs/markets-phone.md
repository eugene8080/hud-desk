# HUD Markets phone networking and packaging

Updated: 2026-12-10 UTC (provider comparison added)

## Feasibility

An Even Hub Plugin uses the Even Realities app's WebView on the phone. The platform checks full HTTPS origins in the app manifest, and the WebView checks CORS. The installed Even SDK 0.0.16 types expose device operations, glasses pages and local preferences. They expose no general native HTTP request method. Widget requests use a separate native network path and cannot serve as the Plugin's fetch API. The project's SDK feature request notes describe device and presentation APIs. [Even networking](https://hub.evenrealities.com/docs/build/networking) · [Even Widgets](https://hub.evenrealities.com/docs/build/widgets) · [SDK notes](sdk-feature-requests.md)

On 2026-12-10, requests with an unrelated HTTPS Origin and no cookie or crumb returned:

| API | HTTP | CORS | Implication |
| --- | --- | --- | --- |
| Yahoo `query1` and `query2` `/v8/finance/chart/AAPL` | 200 | No allow-origin header | Chart metadata carries regular-market price and time, but the Plugin cannot read it. |
| Yahoo `query1` `/v7/finance/quote` | 401 | No allow-origin header | The anonymous quote request was unauthorized. |
| Yahoo `query2` `/v10/finance/quoteSummary`, `earningsTrend` | 401, Invalid Crumb | No allow-origin header | No forward estimates from an anonymous request. |
| Twelve Data `/quote`, public demo key | 200 | `*` | A cross-origin quote works. Authorization header preflight returned 204 and explicitly allowed Authorization. |
| Finnhub `/api/v1/quote`, no key | 401 | `*` | Only the error response's CORS and authentication requirement were verified. |
| FMP `/stable/quote`, no key | 401 | `*` | Only the error response's CORS and authentication requirement were verified. |

The Windows simulator (0.9.5, WebView2) rejected Yahoo chart fetch with a TypeError. It loaded the Twelve Data public demo quote both by query key in the probe and by Authorization header from the packaged app. The packaged app opened to Demo data, mirrored a glasses swipe on the phone, persisted a selected provider and key across reload, and cleared the quote on key removal. Synthetic data drove the bridge variant's direct pairing and detail response, including consensus. The simulator checks browser behavior from a developer URL. A fresh installed package and physical glasses must still verify Even's whitelist, native local storage, a user's own Twelve Data key, G2 navigation and an optional live bridge.

Yahoo publishes venue-specific delays for its website and provides no documented quota or reliability guarantee for these unofficial JSON endpoints. This small probe did not measure rate limits. Yahoo's US Terms §6.10.9 prohibits attempts to “access or collect data” “using any automated means” “for any purpose without our express, prior permission.” The phone build uses Twelve Data. [Yahoo Terms](https://legal.yahoo.com/us/en/yahoo/terms/otos/index.html) · [Yahoo exchange delays](https://help.yahoo.com/kb/yahoo-finance-plus/partnerships-sln2310.html)

| Keyed alternative | Free tier | Forward estimates |
| --- | --- | --- |
| Twelve Data | 8 credits/minute, 800/day. Basic plans have personal-use limits. | Earnings estimates on Ultra. App uses the quote endpoint only. [Individual pricing](https://twelvedata.com/pricing) |
| Finnhub | 60 calls/minute on the personal free stock API plan. | Company EPS and revenue estimates are Premium. [Pricing](https://finnhub.io/pricing) · [API docs](https://finnhub.io/docs/api) |
| Financial Modeling Prep | 250 calls/day and limited US equities, personal use. Separate data-display agreement for external display. | Basic advertises annual estimates for 87 symbols, up to 10 responses per call. [Pricing](https://site.financialmodelingprep.com/pricing-plans) |

Twelve Data was selected because its quote and Authorization preflight both passed public probes. See the [draft store listing](../store/hud-markets.md) for the BYOK licensing question and attribution.

## Second phone source: provider comparison (2026-12-10 UTC)

Status (2026-12-10 UTC): Financial Modeling Prep (`fmp`) is implemented in HUD Desk (`app/src/markets-fmp.ts`, see
[Markets](markets.md#financial-modeling-prep-fmp-in-hud-desk)) with the user's own API key (sent via `apikey` query
parameter on simple GET because `OPTIONS` preflight with an `apikey` header returned HTTP 401; `app/app.json` whitelist
unchanged `[]`).

Eugene asked for a source with more of the Bloomberg data points than Twelve Data's quote. Research by a coordinator
subagent from the providers' pricing pages and API docs (2026-12-10); CORS probed by the coordinator with an unrelated
HTTPS Origin and no key: FMP, Finnhub, Alpha Vantage, Massive (Polygon, renamed 2025-10-30) and Twelve Data answer
`Access-Control-Allow-Origin: *`; EODHD answers only its own origin; Tiingo and Yahoo send none (those three need the
PC bridge). Cells: F free, F* free with limits, a number = cheapest plan in USD per month, No, ? unverified.

| # | Data point | FMP | Finnhub | Alpha Vantage | Twelve Data | Massive |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Quote | F*/29 | F | F*/50 | F | F*/29 |
| 2 | Previous close, OHLC, volume | F*/29 | F (volume 50) | F*/50 | F | F*/29 |
| 3 | 52-week range | F*/29 | F | 50 | F | F (computed) |
| 4 | Market cap | F*/29 | F | 50 | 99 | F |
| 5 | Consensus FY1/FY2 EPS, revenue, EBITDA | F*/29 | 75 | F (no EBITDA) | 329 (no EBITDA) | No |
| 6 | Target price | F*/29 | 75? | 50 | 329 | 99 |
| 7 | Analyst ratings | F*/29 | F | 50 | 329 | 99 |
| 8 | Next earnings date | F*/29 | F | F | 29? | 99 |
| 9 | Shares, net debt, EV | F*/29 | F/? | 50 | 99 | 29 |
| 10 | Forward EPS with analyst counts | 29 annual / 69 quarterly | 75 | F | 329 | No? |
| 11 | Quarterly EPS surprise, 8 quarters | 29 | F (4 quarters) / 75 | F | 29 | 99 |
| 12 | 5 reported years | F*/29 | F*/50 | F | 99 | 29 |
| 13 | 5 estimate years | 29? | 75 | No | No | No |
| 14 | LTM | 29 (sum) / 139 | 50? | F (sum) / 50 | 99 | 29? |
| 15 | Segment revenue | F*/29 | ? | No | No | No |
| 16 | Segment EBIT | No | ? | No | No | No |
| 17 | Fiscal year end, last period | F*/29 | F | F*/50 | 99 | 29? |
| 18 | 5-minute bars today, stocks / indices | 29 / 29 | 50 / ? | 50 / No | F / ? | 29 / 49 |
| 19 | HK stocks / Hang Seng | 139 / 139? | No / ? | ? / No | 99 / ? | No / ? |

Limits that change the reading: FMP's free tier covers about 87 symbols with end-of-day data and 250 calls a day
(Starter $29, $19 billed yearly, US; Ultimate $139 adds HK). Alpha Vantage's free tier is 25 requests a day and its
OVERVIEW endpoint is now Premium. Finnhub's free tier is 60 calls a minute, US real-time, personal use. Every
provider's individual plan is for personal use; none addresses a third-party app on the user's own key (unverified).
Popularity (client downloads a month, 2026-11/12; SDK counts undercount REST-only users): Massive 562k PyPI + 149k npm,
Finnhub 188k, Twelve Data 124k, Alpha Vantage 104k (community client), EODHD 19k, Tiingo 11k, FMP 3k (claims 100,000+
customers); unofficial Yahoo clients 16M. Affiliate programmes: FMP (recurring, rate behind enrolment) and EODHD (5% of
payments for 3 months); none found for the others. Yahoo: still no official Finance API (developer.yahoo.com,
2026-12-10).

## Build

Run `npm run markets:pack` from the repository root. The output is `.local/markets/hud-markets-<version>.ehpk`, with its generated `app.json` and assets alongside it. The command uses HUD Desk's current version and SDK minimum. HUD Markets opens `markets.html` and has its own package ID and permissions. The regular HUD Desk build still uses `index.html` and its existing manifest.

For a local Bloomberg build, supply the allowed HTTPS bridge origin in `HUD_MARKETS_BRIDGE_ORIGIN` before running the pack, for example `$env:HUD_MARKETS_BRIDGE_ORIGIN = 'https://bridge.example.org'` in PowerShell. Repack when the origin changes. The public build has only the Twelve Data origin. Even documents a static whitelist, so an arbitrary pairing URL is unsuitable for a distributed package. The Bloomberg choice appears in the local build and accepts a matching direct pairing code. Keep the local package private because it carries the configured origin.
