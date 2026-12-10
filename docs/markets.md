# Markets

Updated: 2026-12-10 UTC

Markets is a HUD Desk module: a watchlist of tickers on the glasses, a detail page per ticker with consensus estimates,
and a phone card to edit the list. The same data shapes serve HUD Markets, the separate Even Hub app for the Daily
Utility contest's Finance track (section "HUD Markets on the phone" below). Markets reads prices and estimates only:
no trading, no orders, no subscriptions.

Every page that shows data names its source, the data time and the delay (Even's Finance track rules).

## Glasses

- **Watchlist** (`app/src/main.ts` `marketsHome`, rows from `app/src/markets.ts` `marketColumns`): row 0 is
  `[Markets]`, the version, and on the right the source and data time (`Bloomberg 08:00`, in the phone's time zone).
  `(old)` follows the time when the provider failed and the bridge answered kept prices; `2/3` follows when the list
  has more than one page. One row per ticker: `+` / `-` / `=` in the gutter (up, down, unchanged; `?` no price), the
  symbol without ` Equity` and the name, then the last price and the day's % change on the right. Nine rows a page in
  native text, more in a pixel font. The list is read again in place every 15 s while on screen (60 s while the
  glasses are off the face); the bridge serves repeats within 10 s from memory.
- **Failure**: one selectable row naming why (`Bloomberg Terminal not running`, `... not logged in`, `No Python with
  blpapi on the PC`, `Data source did not answer`), `Retry` on the right; a click tries again, and it is tried again
  every 30 s.
- **Detail page** (click a row; `openMarketDetail`, lines from `detailLines`): name, price with currency and change,
  last trade time and market cap; `Consensus (USD)`; per fiscal year (`FY26`, or `FY3/27` for a March year end) EPS
  and P/E, then revenue, EBITDA and EV/EBITDA; target price with its upside; analysts' buy / hold / sell and the
  average rating out of 5; next earnings date; then `Source ... · data ... · <delay>`. Missing figures are left out
  (an index has no consensus block). Drawn like the share review page: the native voice page (nine rows, scrolled
  by the glasses) or the menu font's pixel pages (swipe to turn). The bottom row keeps source and data time in view.
  Tap reads it again; double-tap goes back; read again every minute while on screen.
- **Long-press menu** (list): Refresh, `Data: <source>` (a picker of the providers the bridge offers), the menu font
  and Extra dimming. Ctrl+P (Quick Open) lists the watchlist; Ctrl+F finds a ticker in the list.
- Previews (Demo data, simulator, 2026-12-10): `.local/markets-preview/` in the worker's worktree (not tracked):
  `10-list-native.png`, `11-detail-native.png`, `12-detail-native-end.png`, `14-menu.png`, `20-list-terminus.png`,
  `21-detail-terminus.png`.

## Phone

The Markets card (`app/src/phone-markets.ts`, `app/index.html` `#markets-card`) shows while Markets is the module: the
watchlist in the glasses' order with each price and change as the glasses last read them (the card also reads them
itself when it opens), Up / Down / Remove per ticker, an Add field, the source line, and the data source when there
is more than one. A change is saved on the PC (`POST /api/markets/settings`), so glasses and phone show the same
list, and the glasses' list is read again. Every value from the PC is `textContent`.

## Providers

A provider is one data source behind one shape (`bridge/markets.mjs`):

```
{ id, name, source, delayNote, where: 'bridge',
  normalize(text) -> symbol | null,      // a watchlist entry in the provider's own form
  available() -> Promise<boolean>,       // usable on this PC at all
  quote(symbols) -> Promise<Quote[]>,    // one per symbol, in order; a bad symbol is a row with `error`
  detail(symbol) -> Promise<{ quote, estimates? }>,
  close() }
```

Errors are `MarketsError(code, status)`. Watchlists are kept per provider, because symbols are provider-specific
(`IBM US Equity` for Bloomberg).

- **bloomberg** (`bridge/markets-bloomberg.mjs`, `bridge/markets-bloomberg.py`): the Bloomberg Terminal on the bridge
  PC through the Desktop API (bbcomm, `localhost:8194`). Node has no blpapi, so a Python worker holds one blpapi
  session and runs reference-data requests (BDP) for the bridge over JSON lines on stdin/stdout, one at a time, and
  stops after 10 idle minutes (the pattern of `bridge/chat-voice.mjs`). Before each request a TCP probe of the port
  answers in about 1 ms whether anything listens, so a closed Terminal is named at once (blpapi's own session start
  takes about 17 s per attempt without a Terminal, measured 2026-12-10). Python: `markets.bloomberg.python` in
  `bridge/config.local.json`, else the first `python` / `python3` on PATH whose `import blpapi` works (a miss is
  remembered for 5 minutes). Request deadline 12 s; past it the worker is stopped and the next request starts a new
  one. Delay note: real-time or delayed by exchange, as the Terminal's entitlements allow.
- **demo** (`app/src/markets-demo.ts`, Demo mode only): invented companies and prices, source `Demo data`.
- **HUD Markets' phone providers** (Twelve Data, its Demo data): in the app package, not on the bridge; same quote and
  detail fields (below).

Symbols for Bloomberg: `bloombergSecurity` writes the ticker in capitals and the yellow key in Bloomberg's form
(`ibm us` -> `IBM US Equity`, `spx index` -> `SPX Index`); without a key, `Equity` is added. `/isin/...` forms pass.
At most 48 characters of `A-Z a-z 0-9 space . / = : + & ' -`.

## Routes

All behind the pairing token and the private-host gate (`bridge/server.mjs` `handlePrivate`, like Mail and the
Reader): the watchlist is personal and the Desktop API licence is for the Terminal's own user. Failures answer
`{ ok: false, error: <code> }`.

| Route | Answer |
| --- | --- |
| `GET /api/markets/settings` | `MarketsSettings` |
| `POST /api/markets/settings` `{ provider?, watchlist? }` | `MarketsSettings`; `watchlist` is the chosen provider's whole list (max 30) |
| `GET /api/markets/quotes?provider=&symbols=` | `MarketQuotes`; `symbols` comma-separated, default the watchlist |
| `GET /api/markets/detail?provider=&symbol=` | `MarketDetail` |

`GET /api/capabilities` has `markets: { providers: [{ id, name, source, delayNote, where }] }` and `markets` in
`modules` when a provider is usable on this PC (a Python with blpapi is found; the Terminal may still be closed) or
`markets.enabled` is true. Bridges before it omit both; the app then offers no Markets module.

Error codes: `terminal-offline` (503), `not-logged-in` (503), `not-entitled` (403), `no-python` / `no-blpapi` (503),
`timeout` (504), `failed` (502), `bad request` / `bad symbol` / `bad watchlist` / `unknown provider` (400). Row
errors inside an answer: `unknown symbol`, `no price`, `no data`.

Cache: a quote is served from memory for 10 s (`markets.quoteTtlMs`), a detail for 60 s (`markets.detailTtlMs`);
concurrent asks share one request. When the provider fails, quotes and details read in the last 30 minutes come back
with `stale: { error }` and their own (older) `asOf`.

## Shapes

`app/src/markets-contract.ts` is the one file of wire shapes for both apps (`MarketQuote`, `MarketEstimates`,
`MarketDetail` from worker markets-phone; `MarketsEnvelope`, `MarketQuotes`, `MarketYear`, `MarketRatings`,
`MarketsProviderInfo`, `MarketsSettings`, `MarketsChange` added by worker markets-core for the watchlist and settings
routes). Amounts are in currency units (Bloomberg's millions are multiplied out); times are ISO UTC.

```
MarketQuote   { symbol, name?, last?, change?, changePct?, currency?, time?, asOf?, marketCap?, error? }
MarketYear    { label: 'FY1'|'FY2', period?: 'YYYY-MM', eps?, revenue?, ebitda?, pe?, evEbitda? }
MarketEstimates { currency?, years?: MarketYear[], targetPrice?, ratings?: { buy?, hold?, sell?, average? }, nextEarnings?: 'YYYY-MM-DD' }
MarketsEnvelope { ok: true, provider, source, delayNote, asOf, stale?: { error } }
MarketQuotes  = MarketsEnvelope & { items: MarketQuote[] }
MarketDetail  = MarketsEnvelope & { symbol, quote: MarketQuote, estimates?: MarketEstimates }
MarketsSettings { ok: true, provider, watchlist, watchlists: { [provider]: symbols }, providers, max }
```

## Bloomberg fields

Watchlist row: one BDP for the whole list. Detail: two BDPs, `BEST_FPERIOD_OVERRIDE` `1FY` (with the quote and the
non-year fields) and `2FY`. Every request sets `useUTCTime`.

| Shape | Field | Notes |
| --- | --- | --- |
| `name` | `LONG_COMP_NAME`, else `NAME` | |
| `last` | `PX_LAST` | |
| `change`, `changePct` | `CHG_NET_1D`, `CHG_PCT_1D` | |
| `currency` | `CRNCY` | also the estimates' currency (see below) |
| `time` | `LAST_UPDATE_DT` + `TIME` | UTC through `useUTCTime`; the date alone when no time |
| `marketCap` | `CUR_MKT_CAP` | currency units (to verify live) |
| `years[].eps` | `BEST_EPS` | with `BEST_FPERIOD_OVERRIDE` `1FY` / `2FY` |
| `years[].revenue` | `BEST_SALES` | millions, multiplied to units |
| `years[].ebitda` | `BEST_EBITDA` | millions, multiplied to units |
| `years[].pe` | `BEST_PE_RATIO` | |
| `years[].evEbitda` | `BEST_EV_TO_BEST_EBITDA` | |
| `years[].period` | `BEST_FISCAL_PERIOD_DT` | `12/26 Y` -> `2026-12`; anything else (a rejected override) -> none |
| `targetPrice` | `BEST_TARGET_PRICE` | 12-month |
| `ratings` | `TOT_BUY_REC`, `TOT_HOLD_REC`, `TOT_SELL_REC`, `EQY_REC_CONS` | average 1 sell .. 5 buy |
| `nextEarnings` | `EXPECTED_REPORT_DT` | |

Why `1FY` / `2FY` and not `1BF` / `2BF`: the BEST_* fields without an override answer the next fiscal *quarter*;
`1FY`..`5FY` are discrete fiscal years; `1BF` is a rolling 12-month blend of two fiscal years, not a year (Eugene's
own Bloomberg notes in his bbg-mcp repo, which this follows). `BEST_FISCAL_PERIOD_DT` shows which period came back.

Currency: the estimates are labelled with the quote's `CRNCY` (BEst figures in the security's pricing currency). To
verify live: the check below compares price / 1FY EPS with the 1FY P/E. A security quoted in a minor unit (GBp) may
need `EQY_FUND_CRNCY`: not handled.

Live check: `node scripts/markets-fields.mjs [securities]` (read only) prints, per field, whether FLDS knows it and its
datatype, and per security which shape fields came back, plus two yes/no checks (market cap in units; P/E matches
price / EPS). It prints no value. Result: see the worklog entry of 2026-12-10 (worker markets-core).

## Config (`bridge/config.local.json`, all optional)

```
"markets": {
  "enabled": true | false,          // false: no Markets module; true: offered even with no usable provider
  "quoteTtlMs": 10000, "detailTtlMs": 60000,
  "bloomberg": { "enabled": true, "python": "<path to python.exe with blpapi>", "host": "127.0.0.1", "port": 8194,
                 "connectMs": 3000, "requestTimeoutMs": 12000, "idleMs": 600000 }
}
```

The settings (chosen provider, watchlists) are in `.local/markets/settings.json`. A first watchlist for Bloomberg:
`SPX Index`, `NDX Index`, `HSI Index`.

## Seams for later work

- **One UI for both apps**: `app/src/markets.ts` (rows, row 0 label, detail lines, error words) takes only the contract
  shapes and has no screen code, so HUD Markets' entry (`app/src/markets-entry.ts`) can draw the same list and detail
  pages after the contest. `MarketsSource` (settings, saveSettings, quotes, detail) is the data seam: the bridge
  (`api.markets`) today; a phone-side source (Twelve Data, Demo) can implement the same four calls.
- **News per ticker**: `GET /api/markets/quotes?symbols=` already serves any symbols; a per-ticker News list would
  add a provider call (or a Reader News feed per symbol) behind a new detail-page menu row. Not built.
- **WhatsApp commands from Messaging**: the routes take plain query strings and answer short JSON, so a Messaging
  command handler can call `quotes` / `detail` and write `detailLines()` as text. Not built.

## Not done (2026-12-10)

- Live check against the Terminal: not run during this work (the Terminal was closed on the bridge PC; nothing
  listened on 8194). The field list above is from Bloomberg's documented mnemonics and Eugene's notes; the unit and
  currency assumptions are marked "to verify". Run `scripts/markets-fields.mjs` once the Terminal is open.
- His G2 and phone check.
- **Phone bottom bar with all six modules** (Coding, Email, Messaging, Reader, AI Chat, Markets) plus Settings: seven
  buttons need 386 px (English), 389 (Spanish), 393 (German), 400 (French), 378 (Italian), 386 (Japanese), 322
  (Korean, Chinese) at the 12 px names (the model of tests/phone-style.test.mjs). That fits a 412 px phone (limit 404)
  but not a 360 px one (limit 352): there the row overflows. Only a bridge that offers every module shows seven
  buttons. A 10 px name size would fit at 360 px (German 352 of 352) but breaks the four-text-sizes rule
  (tests/phone-style.test.mjs 'four text sizes only'), so it was tried and reverted. Options for Eugene: a fifth text
  size for a full bar, an icon-only Settings button, shorter module names in the bar, or a bar that scrolls.
- No Ctrl+1..6 shortcut for Markets (Ctrl+1..5 stay Coding .. AI Chat, Ctrl+6 Settings); row 0, the phone bar and
  Ctrl+Shift+P reach it.
- No per-ticker alerts, charts, intraday history, News or WhatsApp commands. No trading of any kind.
- Securities quoted in minor units (GBp, ILa): price and estimates may differ by 100x in the detail page.
- `site/` and the store description do not mention Markets yet (the coordinator writes those at release).
- Sharing a glasses picture of the Markets pages (phone 'Glasses picture') shows no warning. Bloomberg data is for the
  Terminal user only; `app/src/share.ts` PRIVATE_MODULES would show the mail/chat wording, so a Markets-specific note
  (nine languages) is needed. Not built.

## HUD Markets on the phone

On 2026-12-10 Eugene chose Twelve Data with each user's own free API key for phone-only quotes and invented Demo data for reviewers. The standalone package opens Markets without a PC, pairing code or key. A local build with an explicitly allowed bridge origin can also pair for Bloomberg. The phone provider returns the same detail and quote fields as the bridge. The networking probes, provider options and pack steps are in [HUD Markets phone networking and packaging](markets-phone.md). The [draft store listing](../store/hud-markets.md) records the BYOK licensing question and attribution.
