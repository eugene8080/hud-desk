# HUD Markets phone networking and packaging

Updated: 2026-12-10 UTC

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

## Build

Run `npm run markets:pack` from the repository root. The output is `.local/markets/hud-markets-<version>.ehpk`, with its generated `app.json` and assets alongside it. The command uses HUD Desk's current version and SDK minimum. HUD Markets opens `markets.html` and has its own package ID and permissions. The regular HUD Desk build still uses `index.html` and its existing manifest.

For a local Bloomberg build, supply the allowed HTTPS bridge origin in `HUD_MARKETS_BRIDGE_ORIGIN` before running the pack, for example `$env:HUD_MARKETS_BRIDGE_ORIGIN = 'https://bridge.example.org'` in PowerShell. Repack when the origin changes. The public build has only the Twelve Data origin. Even documents a static whitelist, so an arbitrary pairing URL is unsuitable for a distributed package. The Bloomberg choice appears in the local build and accepts a matching direct pairing code. Keep the local package private because it carries the configured origin.
