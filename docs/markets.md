# Markets

Updated: 2026-12-11 UTC

Markets is a HUD Desk module: a watchlist of tickers on the glasses, a detail page per ticker with consensus estimates,
and a phone card to edit the list. HUD Desk is the entry in Even's Daily Utility contest Finance track. The same data
shapes serve the separate HUD Markets app (section "HUD Markets on the phone" below). Markets reads prices and estimates only:
no trading, no orders, no subscriptions.

Every page that shows data names its source, the data time and the delay (Even's Finance track rules).

## Glasses

- **Watchlist** (`app/src/main.ts` `marketsHome`, rows from `app/src/markets.ts` `marketColumns`): row 0 is
  `[Markets]`, the version, and on the right the source and data time (`Bloomberg 08:00`, in the phone's time zone).
  `(old)` follows the time when a failed read leaves the last prices on screen. `2/3` follows when the list
  has more than one page. Each row shows the ticker and name, with the last price and the day's signed % change
  on the right. Nine rows a page in
  native text, more in a pixel font. Opening Markets reads the list once, including when the app starts on Markets.
  Use the module switch, the module strip, the phone bar, or Ctrl+Shift+P. Refresh in the long-press menu or Ctrl+R
  reads it again. Paging, finding a ticker and returning from a ticker keep the list and its refresh time.
- **Marks**: moving dots while a quote read is in progress, with available prices left visible. `?` means the price
  is missing, the read failed, or the provider limited it. A failed read may still show the last available price.
  `/` means the price moved by at least the chosen percentage in either direction since the last time you opened
  the ticker. `-` means it is within the threshold. The first usable quote starts at `-` and becomes the baseline.
  Opening a ticker on the glasses or tapping it on the phone records the usable price shown by Price and consensus
  or the company overview. For a valid row, the watchlist takes that price when it differs from the list price.
  The phone stores up to 300 prices as `[provider, symbol, price]` entries, oldest first. Bloomberg, Twelve Data,
  FMP and Demo keep separate baselines. Removing a symbol forgets its baseline for that provider.
- **Failure**: the watchlist shows why (`Bloomberg Terminal not running`, `... not logged in`, `No Python with
  blpapi on the PC`, `Data source did not answer`) and keeps the last prices and time with an `(old)` marker when
  available. With no prices yet, select the Retry row or use Refresh. Markets waits for an open or refresh after a failure.
- **Company view** (click a company's row when the provider says `company: true`): pages you swipe through; section
  'Company view' below.
- **Detail page** (click an index's row, any row of a provider without the company view, or the company view's
  long-press Price and consensus; `openMarketDetail`, lines from `detailLines`): name, price with currency and change,
  last trade time and market cap; `Consensus (USD)`; per fiscal year (`FY26`, or `FY3/27` for a March year end) EPS
  and P/E, then revenue, EBITDA and EV/EBITDA; target price with its upside; analysts' buy / hold / sell and the
  average rating out of 5; next earnings date; then `Source ... · data ... · <delay>`. Missing figures are left out
  (an index has no consensus block). All ticker pages use the company picture layout, including when the list uses
  Native. The highlighted ticker and page counter stay at the top. Swipe to turn a page.
  Opening reads it once. Tap the page or choose Refresh in its long-press menu to read again. Double-tap goes back.
- **Long-press menu** (list): Refresh, `Data: <source>` (a picker of the providers the bridge offers), the menu font
  and Extra dimming. Ctrl+P (Quick Open) lists the watchlist; Ctrl+F finds a ticker in the list.
- Previews (Demo data, simulator, 2026-12-10): `.local/markets-preview/` in the worker's worktree (not tracked):
  `10-list-native.png`, `11-detail-native.png`, `12-detail-native-end.png`, `14-menu.png`, `20-list-terminus.png`,
  `21-detail-terminus.png`.

## Phone

The Markets module page (`app/src/phone-markets.ts`, `app/index.html` `#markets-card`) shows the watchlist in the glasses'
order with each price and change, Up / Down / Remove per ticker, Add a ticker, Refresh, and the source line (source, data
time and delay). It does not show the data source picker, API keys, plan notes, daily counters, terms links or the move
threshold. Under that list, one line names the active source and **Change in Settings** opens **Settings > Markets**
(`phone.revealSetting`, the same path as a News status line). The module page shares its read with the glasses. Refresh
reads the watchlist and the open ticker. A daily-limit banner still sits once at the top of the watchlist when a read is
paused. The marks before the tickers match the glasses.

**Settings > Markets** (`#markets-settings-card`; Eugene's design of 2026-12-11) holds the data source, the keys it
needs and **Mark a ticker new after a move of** (0.5%, 1%, 2% or 5%; the default is 1%). It does not show the watchlist.
The card folds like the other Settings cards: closed by default, and an opened card is kept in `phone-settings-open`.

- **Data source: radios, one choice at a time**, in this order: **Twelve Data + FMP (Recommended)** (`twelve-fmp`, the
  default for a new phone), **FMP**, **Twelve Data**, **Bloomberg (through your PC)** and **Capital IQ Mock**. The last two
  appear when the paired bridge lists them. `marketSourceChoices` and `marketChoiceLabel` in `app/src/markets.ts` build the list for both the
  phone and the glasses' **Data source** picker (long-press menu, `[x]` / `[ ]` rows), so the two always match.
- **Keys**: only the key fields the selected radio needs (both for Twelve Data + FMP). Each has **Get a free key** under
  the field (`TWELVE_DATA_SIGNUP_URL` in `app/src/markets-twelve-data.ts`, `FMP_SIGNUP_URL` in `app/src/markets-fmp.ts`:
  one constant per provider, so an affiliate link replaces it in one place) and **Remove key** once one is saved. An
  empty field says `No key saved yet`. A radio can be chosen before its key is saved.
- **Missing key on the Markets page**: one line above the watchlist names it (`Add your FMP key in Settings`, or both
  keys) and opens this card (`revealSetting`). The glasses' rows say the same.
- **No plan, limit or counter text in the card.** The limit and reset messages that appear when a limit is hit stay
  (watchlist banner, rows, glasses row 0). The per-UTC-day counters are still kept on the phone, but not shown.
- **Terms**: one line at the foot of the card, `Your own keys; Twelve Data's terms and FMP's terms apply.`, both
  phrases linked.
- **Demo data is not a radio.** It shows only while the app-wide Demo mode is on (Settings, connection section); turning
  Demo mode off returns Markets to the saved radio. While Demo mode is on, Settings > Markets edits the saved radio and
  keys, not the invented data on screen.
- **Old saves**: a saved `twelve-fmp` (both 1.0.265 checkboxes on) loads as the first radio; `twelve-data`, `fmp` and
  `bloomberg` load as that radio; a saved `yahoo` or `demo`, or nothing saved, loads as Twelve Data + FMP
  (`savedMarketProvider`, `app/src/markets-desk.ts`; the mapped value is written back).
- **When the phone offers Markets without a PC**: a phone radio is selected and at least one phone key is saved
  (`phoneSelected`). With no key at all the module is not offered offline and the app does not start on it; Settings >
  Markets is always there to add one.

Watchlist edits keep available prices and apply to the next read. Each bridge source saves its own watchlist on the PC
(`POST /api/markets/settings`). The three phone sources share a watchlist on the phone. The glasses read the
same watchlist as the card. A tap on a ticker opens it on the glasses and its company view (or quote) under the row
(section 'Company view').

Okay Krakora does no stock lookups since 2026-12-16 ([jarvis-navigation.md](jarvis-navigation.md); say "markets" and
pick a row, or search on the phone). Until then Krakora used the selected source for spoken lookups, a spoken source
name could override it, and a match on another source was opened only after a confirmation. The phone caches the last 30 opened securities per source and a public company directory for
local name matching. The directory refreshes on demand after 30 days. [Twelve Data reference directory](https://support.twelvedata.com/en/articles/5620513-how-to-find-all-available-symbols-at-twelve-data)

### Spoken lookup

*Name kept for links. Since 2026-12-16 Okay Krakora no longer calls this lookup; it serves typed search in Markets.*

On Bloomberg the bridge worker (`bridge/markets-bloomberg.py`, op `lookup`) sends one `instrumentListRequest` with no
yellow-key filter (every asset class, 100 results; since 2026-12-16). It turns each parse key into a security string
(`XBTUSD<crncy>` → `XBTUSD Curncy`) and drops custom indices (tickers that start with `.`) and ticker-level aggregate
rows (`GOOGL<corp>`, "Multiple Matches"). It then sends `ReferenceDataRequest`s (at most 50 securities each, so two for
100 rows, one after the other) with the fields below, and adds up to 10 primary listings that the search did not
return. A non-equity row that the reference request could not describe is dropped; a failed reference request leaves
the plain equity rows, ranked by name. The fields were checked with `FieldInfoRequest` / BDP on the live Terminal on
2026-12-15:

| Field | Description (FLDS) | Use |
|---|---|---|
| `SECURITY_TYP` | Security Type (`Common Stock`, `ETP`, `Equity WRT`, `CROSS`, `SPOT`, `Equity Index`, `Physical commodity future.`) | asset class |
| `SECURITY_TYP2` | Security Type 2 (`Common Stock`, `Mutual Fund`, `Warrant`, `CRYPTO`, `CROSS`, `Index`, `Future`, `Note`) | asset class |
| `ID_BB_COMPANY` | Bloomberg Company Identifier (Int32) | one listing per company (listed classes only) |
| `EQY_PRIM_SECURITY_TICKER` | Primary Security Ticker | the primary listing |
| `EQY_PRIM_SECURITY_COMP_EXCH` | Primary Security Composite Exchange Code | the primary listing |
| `COMPOSITE_EXCH_CODE` | Composite Exchange Code (ABEA GY → GR, GOOGL UW → US) | the line in a market |
| `CRNCY` | Currency (XBTUSD → USD; a SPOT row such as `XAU Curncy` → XAU) | the pair's sides |
| `BASE_CRNCY` | Base Currency (XBTUSD → XBT; `XAU Curncy` → USD) | the pair's sides |

A live check of the old top-12 explained the problem. For “Alphabet” the search ranked GOOGL US first, but the
ranking preferred “Alphabet Inc (Tradegate)”, whose name was an exact issuer match. For “Facebook” META US came
first and leveraged ETPs followed; META's name did not contain the spoken word, so only the ETPs remained. A
lookup took about 1.3 to 2.8 s on the Terminal with the equity filter (live, 2026-12-15); without it, 100 rows and two
reference requests take about 1.4 to 4.2 s (live, 2026-12-16).

### Asset classes (2026-12-16)

Eugene asked how to find Bitcoin or Ether in Markets (2026-12-15). All three sources quote crypto when the symbol is
typed, but every search was equity-only. His ruling: "I don't want to create custom mappings for every random security
and cryptocurrency that I discover doesn't work it needs to be much more systematic." So there is no name → symbol table.
Every lookup row and every opened or added entry carries one normalised class, derived only from the provider's own
metadata (`app/src/markets-asset-class.ts`):

| Class | Bloomberg | Twelve Data `instrument_type` | FMP search `exchange` |
|---|---|---|---|
| equity | `Equity` key, shares (`Common Stock`, `ADR`, `REIT`, …) | Common Stock, ADR, GDR, REIT, … | any listing venue |
| etf | `Equity` key, `ETP` / group `Mutual Fund` | ETF | (not told apart in search) |
| fund | `Equity` key, other `Mutual Fund` | Mutual Fund | – |
| index | `Index` key | Index | `INDEX`, or a `^` symbol |
| fx | `Curncy` key | Physical Currency | `FOREX` |
| crypto | `Curncy` key, group `CRYPTO` | Digital Currency | `CRYPTO` |
| commodity | `Comdty` key; a pair with an ISO 4217 metal code (XAU, XAG, XPT, XPD) | a metal pair | `COMMODITY`; a metal pair |
| bond | `Govt`, `Corp`, `Mtge`, `Muni` keys | Bond | – |
| other | options, warrants, rights, preferreds, private companies, swaps, CDS | Preferred, Warrant, Right | – |

Futures, forwards, swaps and options are marked `derivative`. A pair keeps its two sides: a CROSS row's base is
`BASE_CRNCY` and its quote `CRNCY`; a SPOT row is the other way round. An entry saved before classes falls back to its
symbol form (yellow key, `^`, `EUR/USD`, `EURUSD=X`); plain tickers count as equity. The app remembers the class a
provider reported for each opened or added symbol (localStorage `hud-desk:markets-asset-class:v1`, 400 symbols), so a
watchlist row keeps it (FMP's `BTCUSD` has no suffix that says crypto). The watchlist itself stays a list of symbols.

Ranking and collapsing by class (`app/src/markets-lookup.ts` `scoredMarketMatches`, `collapseByClass`; one place):

- **equity, etf, fund**: one line per issuer. Bloomberg rows collapse by `ID_BB_COMPANY` to the primary listing
  (stock-lookup-3, unchanged). Rows without a company id (FMP, Twelve Data) collapse by issuer name: when the issuer has
  a non-receipt line in the home market, its other-market lines drop out, unless a market was spoken.
- **fx, crypto, commodity pairs**: one pair per base asset (XBT, EUR, XAU): the best score, then the pair quoted in USD,
  then spot before a future, then the provider's order. Bloomberg gives every cross the same `ID_BB_COMPANY` (305221),
  so pairs never collapse by company.
- **index**: the index itself. Trackers (ETF, fund) found only by name score below any instrument named by the words,
  and leave the candidates when anything else matched; futures score 20 below the spot instrument.
- A pair is named by its base before ` / ` ("Bitcoin / United States Dollar Cross" is an exact name match for bitcoin);
  trailing class nouns (`INDEX`, `Spot`, `Cross`) are ignored in exact matches; spoken words found as words in the same
  order from the name's start ("euro dollar" → "Euro / United States Dollar Cross") outrank the words run together in a
  longer name ("Eurodollar Rates"). An instrument without a venue counts as being in the home market.
- A short lowercase word ("gold", "ether") is a guessed ticker: its exact-ticker lines compete with instruments named
  by the word (Bloomberg's order breaks a tie), and FMP also searches names for it (one more call).
- A described row the provider ranked high is inferred when no name matches (Facebook → META US; "US 10 year
  treasury" → CT10 Govt): it never opens unasked. Trackers and derivatives are never inferred.

Display by class: the company view opens for equity only (`markets-company.ts` `companyCandidate`). Prices show 2
digits for shares, ETFs, funds, indices and bonds; a currency pair 4 below 100 and 2 above (EURUSD 1.0842, USDJPY
155.23); a cryptocurrency 2 from 1 up (Bitcoin 44,281.53), more below 1 (`markets.ts` `instrumentPrice`). Before
classes every `Curncy` showed 4 digits (Bitcoin 44281.5300). The combined Twelve Data + FMP source asks FMP for
consensus only for listed classes.

Charts by class and provider: on Bloomberg the intraday chart opened live for XBTUSD Curncy, XETUSD Curncy, XAU Curncy,
EURUSD Curncy, SPX Index and CT10 Govt (86 or 82 five-minute bars each, 2026-12-16). Twelve Data (`BTC/USD`) and FMP
(`BTCUSD`) charts were not checked live: their keys live on the phone. Open: Bloomberg's SPOT rows report the priced
asset in `CRNCY`, so `XAU Curncy` shows "XAU" as its currency (the price is USD per ounce).

The phone watchlist's Add runs the same lookup for anything not already in a provider's symbol form (a yellow key, `^`,
`:`, `.`, `/` or `=` is added as typed): one clear match is added, several are offered as up to three buttons, no match
adds the text as typed.

## Intraday price

Opening any ticker, an index or a stock, starts on the intraday chart (2026-12-11). Page 1 is that line, with
the price, change and open, high and low it already shows. The quote or the company overview follows, then the
forward multiples, the quarterly beats, the fiscal years and the EPS, EBIT and segment charts. When the provider
has no intraday series, page 1 is one line (`Intraday unavailable: …`) and the rest follows; the page is never
empty. The phone puts the same chart, or that one line, first under the ticker, ahead of the company sections.
The Charts jump still moves to the first chart. The dashed line marks the previous close when available. The plot uses actual bar timestamps rather than giving
each bar the same time slot. Every chart includes its source, data time and delay.

Since 2026-12-11 the glasses picture and the phone chart both draw axes. The Y axis is three to five labels on
round steps that cover the session's prices and the previous close when that line is drawn. The X axis labels the
session open, two or three clocks between, and the last bar, in the same local time the rest of the page already
uses. The currency is the one named on the facts line; on the glasses it is also written once on the title row when
that row has room. The dashed previous-close line and the mark on the last point stay.

The app reads intraday data on ticker open or Refresh, sharing the request between the glasses and phone.
Bloomberg uses `GET /api/markets/intraday?provider=&symbol=` when the bridge advertises `intraday: true`.
Twelve Data uses one credit for the five-minute series and shares the quote reader's eight-credit rolling window
and cooldown. It requests UTC bars and groups them by exchange date when the feed supplies its timezone.
The most recent session in the result wins. A retained chart shows its earlier data time and the failure reason.
With no intraday support, the picture quote still opens. Demo mode draws invented bars.
See [Twelve Data's timezone documentation](https://support.twelvedata.com/en/articles/5745849-timezones).

### Index charts on free plans (2026-12-11)

When an index has real intraday data (Bloomberg through the bridge, FMP Starter+, Demo mode, or any provider answering
`intraday`), behaviour is unchanged: the real intraday chart is page 1 and no stand-in page is shown.

When an index has no intraday series on free plans (FMP Free refuses `/stable/historical-chart/5min` with HTTP 402;
Twelve Data Basic lists 0 cash indices), HUD Desk falls back to:

1. **Daily 3-month chart (page 1)**: the index's own daily closes for the last 3 months (~63 trading days), in the same
   chart style as intraday (labelled Y axis and date X axis, no previous-close line, header naming the period such as
   `S&P 500 · daily, 3 months`), on both the glasses and the phone.
2. **'Today' ETF stand-in page (page 2, US major indices only)**: right after the daily chart, using 5-minute intraday
   bars from Twelve Data's free Basic plan (or FMP when the user's plan includes intraday). Indices without a clear
   US-listed ETF (such as `^HSI` / `HSI`) skip the stand-in page quietly.

| Index symbols | ETF stand-in | Page header (English) | Notes |
| --- | --- | --- | --- |
| `^GSPC`, `SPX` (`SPX Index`) | `SPY` | `Today via SPY (tracks the S&P 500)` | Localized in all nine languages |
| `^NDX`, `NDX` (`NDX Index`) | `QQQ` | `Today via QQQ (tracks the Nasdaq 100)` | Localized in all nine languages |
| `^IXIC`, `IXIC` (`CCMP Index`) | `QQQ` | `Today via QQQ (Nasdaq 100 ETF)` | Labelled as Nasdaq 100 ETF, never Nasdaq Composite |
| `^DJI`, `DJI`, `INDU` (`INDU Index`) | `DIA` | `Today via DIA (tracks the Dow Jones)` | Localized in all nine languages |
| `^HSI`, `HSI`, other indices | *(none)* | *(page omitted)* | No stand-in request made; nothing shown |

**Free-plan index history coverage (checked 2026-12-11 UTC against documented free endpoints and public catalogs)**:
- **FMP Free (Basic, 250 calls/day)**: documents `/stable/historical-price-eod/light` (and `/full`) on the Free tier for
  end-of-day index history (`^GSPC`, `^IXIC`, `^DJI`; international or specialized indices such as `^HSI` or `^NDX`
  depend on FMP's free symbol pool and may return empty/402). `/stable/historical-chart/5min` requires Starter+.
- **Twelve Data Free (Basic, 8 req/min, 800/day)**: public catalog `GET /indices?show_plan=true` (1,429 entries) lists
  **0 indices on Basic** (`HSI` is Pro; major US cash indices are not on Basic). Twelve Data `GET /time_series?interval=1day&outputsize=65`
  is supported as a daily fallback for paid plans that include indices. Public catalog `GET /etf?show_plan=true` confirms
  US ETFs `SPY`, `QQQ` and `DIA` are all on **Basic (free)**, so Twelve Data serves their free 5-minute intraday stand-ins.
- **Twelve Data + FMP together**: routes index daily history to FMP first (Twelve Data `1day` fallback) and ETF stand-in
  intraday to Twelve Data first (FMP fallback), attributing each page to the provider that supplied it.

**Index quote page**: hides fields that do not apply to an index (market cap `0` or missing, shares, P/E, consensus);
never prints `Mkt cap 0` (also suppressed on any quote whose `marketCap <= 0`).

**Credits and caching**: daily history calls count in the existing per-provider daily counters (`FMP calls today`,
`Twelve Data credits today`). Daily history is cached for the UTC day so reopening an index costs 0 calls; FMP also
caches `historical-chart/5min` HTTP 402 plan refusals per symbol for 24 h (cleared when the key changes).

Previews (invented index fixtures, 2026-12-11): `.local/markets-index-charts/` (not tracked): `01-glasses-daily.png`,
`02-glasses-standin.png`, `03-glasses-ixic-standin.png`, `04-glasses-quote.png`, `05-phone-index-daily-standin.png`.

## Twelve Data in HUD Desk

1. Open HUD Desk in the Even Realities app with your G2 connected to the phone. Leave PC pairing blank.
2. In **Settings → Markets**, choose **Twelve Data (phone, your own key)** under **Data source**. Use the link to
   get a free key, paste it into the password field and tap **Save key**.
3. Tap **Markets** in the phone's bottom bar to show the watchlist on the glasses. The list starts with AAPL and MSFT.
   Use the phone card to add, reorder or remove symbols. The app checks ticker spelling and shows provider access or
   symbol errors on the affected row. Coverage of symbols such as 0700.HK depends on the plan.
4. Tap a ticker on the glasses for price and change, previous close, open/high/low, volume and the 52-week range
   when supplied (quotes only: no consensus or company pages). The page's foot names Twelve Data, the quote time or
   its absence, and the delay note, once (since 2026-12-10 the page has no second source line in its body). The phone
   links the source attribution to Twelve Data and shows each quote's time. In **Settings > Markets**, under the key field,
   one note says the key is your own Twelve Data account under Twelve Data's terms, linked to https://twelvedata.com/terms.

Basic allows eight requests per minute and 800 per day. A watchlist holds up to eight symbols. HUD Desk batches
eligible symbols into one `/quote` fetch, with one credit per symbol. The watchlist, detail and intraday reads share
the rolling eight-credit budget across the phone and glasses. Quote and intraday data have one-minute caches (error
rows such as `no price` or unavailable responses are not cached, so Refresh retries them immediately). Switching data
source reads the new source's watchlist instead of leaving unread placeholder rows. The phone stores the rate
reservations, daily reset time and this phone's UTC-day credit count across reloads.

**Credits and limits (2026-12-10)**:
- **Daily reset**: Twelve Data's free Basic plan caps usage at 800 API credits per day and resets at **00:00 UTC**
  (`00:00:00` UTC); paid plans have no daily cap, only per-minute limits
  ([Twelve Data Credits](https://support.twelvedata.com/en/articles/5615854-credits),
  [Twelve Data Advanced docs](https://twelvedata.com/docs/advanced)).
- **Daily limit reached**: a daily `429` (including Twelve Data's *"for the current day"* error) pauses requests until
  the next `00:00 UTC` (or a later `Retry-After`). The glasses' Markets head (row 0) shows `Daily limit, resets HH:MM`
  in the phone's time zone, each affected row shows `Today's credits used up, resets HH:MM` (keeping any cached price),
  and the phone's Markets card shows `Twelve Data: today's credits used up, resets HH:MM` once at the top of the
  watchlist rather than repeating it on every row.
- **Per-minute limit**: keeps `Twelve Data limit reached, retry in N s` up to 90 s, then `retry in N min` above 90 s,
  preserving cached prices when available.
- **Credits used today & `/api_usage`**: Twelve Data's `/api_usage` endpoint costs **1 API credit per request**
  ([Control over API usage](https://support.twelvedata.com/en/articles/5713553-control-over-api-usage),
  [Twelve Data Advanced docs](https://twelvedata.com/docs/advanced)), so HUD Desk does **not** call `/api_usage`.
  Instead, the phone counts its own reserved Twelve Data credits per UTC day (one per symbol in a `/quote` batch, one
  per `/time_series` call; persisted in the rate storage across WebView reloads and reset at `00:00 UTC`) and shows
  `Twelve Data credits today: N (this phone)`. Since 2026-12-11 (markets-settings-finish) the count is kept but not shown
  in **Settings > Markets** (Eugene: no plan or counter text in that card).

Coverage and delay depend on the exchange and plan.
[Twelve Data batch requests](https://support.twelvedata.com/en/articles/5203360-batch-api-requests)

The key stays in Even's local app storage on the phone and goes only to `https://api.twelvedata.com` in the
Authorization header. **Remove key** clears the saved key, cached quotes and chart data. Manifest: HUD Desk's `app/app.json`
network whitelist stays `[]` (coordinator, 2026-12-10). Even's networking page says "Anything not in the whitelist
is blocked" and does not say what an empty list does; HUD Desk has always shipped `[]` and reaches each user's own
bridge origin, which only the pairing code knows, so `[]` does not block in practice. Listing
`https://api.twelvedata.com` could block every bridge origin not listed, which would cut HUD Desk off from every
PC. Checked 2026-12-10 on Eugene's phone (installed beta 1.0.244, whitelist `[]`): Twelve Data quotes load on the
phone card and the glasses (four symbols, quote times shown), and the PC bridge works too. So `[]` lets both through;
keep it. HUD Markets (`app/app.markets.json`) lists the origin.
The provider's Authorization preflight passed in the earlier networking probe. [Even networking](https://hub.evenrealities.com/docs/build/networking) ·
[HUD Markets phone networking and packaging](markets-phone.md)

Use the Bloomberg choice with a paired PC for Terminal data, or choose **Twelve Data + FMP**, **FMP** or **Twelve Data**
for phone-only quotes and company fundamentals. Demo data is the app-wide Demo mode, not a source choice.
Turn Demo mode off under the connection settings to return to your real source. For provider attribution and the
open BYOK terms question, see the [HUD Markets store notes](../store/hud-markets.md).

## Financial Modeling Prep (FMP) in HUD Desk

FMP (`app/src/markets-fmp.ts`, provider ID `fmp`, source label `FMP`) runs directly from the phone WebView against
`https://financialmodelingprep.com/stable/...` using the user's own API key, filling the company view (quote, valuation,
forward multiples, quarterly EPS surprises, fiscal years, LTM, product segments, intraday) and Price & consensus without
Bloomberg or a PC bridge.

1. Open HUD Desk in the Even Realities app with your G2 connected to the phone (no PC pairing required).
2. In **Settings → Markets**, choose **Financial Modeling Prep (phone, your own key)** under **Data source**. Use **Get a
   free key at FMP** (`FMP_SIGNUP_URL`, one exported constant in `app/src/markets-fmp.ts`) to register, paste your key
   into the password field and tap **Save key**. **Remove key** clears the key and all FMP caches.
3. Write symbols in phone form: `AAPL`, `0700.HK`, `^GSPC`. All three phone radios (**Twelve Data + FMP**, **FMP**, **Twelve Data**) share **one unified phone watchlist** (`markets-phone-list`, up to 30 symbols; default `AAPL`, `MSFT`), migrated once as the deduplicated union of any prior phone lists with the Twelve Data list order first. Bloomberg keeps its own watchlist on the bridge. Indices (`^GSPC`, `^IXIC`, `^DJI`) open quote + intraday/daily only and never call company endpoints.

**Key handling and CORS (probed 2026-12-10 UTC)**:
- Although FMP's `/stable/` documentation lists both `?apikey=` and an `apikey` header, probing `OPTIONS` with an
  unrelated `Origin` (`https://example.org`) and `Access-Control-Request-Headers: apikey` (and `Authorization`,
  `X-API-Key`) against `/stable/quote`, `/stable/batch-quote`, `/stable/profile`, and `/stable/income-statement` returned
  **HTTP 401** (even though `Access-Control-Allow-Headers` includes `apikey`). Browsers and WebViews reject any non-2xx
  CORS preflight, so header auth fails in the WebView.
- HUD Desk therefore sends the key as the `apikey` query parameter on simple CORS `GET` requests (no custom headers ->
  no preflight; `GET` returns `Access-Control-Allow-Origin: *`), with `redirect: 'error'`, `credentials: 'omit'`, and
  `cache: 'no-store'`. The key is never written to logs, Diagnostics, error strings, DOM text, or stored URLs.
- Manifest: HUD Desk's `app/app.json` network whitelist stays `[]` (coordinator decision 2026-12-10).

**Endpoints and field mapping** ([FMP Stable API docs](https://site.financialmodelingprep.com/developer/docs/stable)):

| View / field | FMP `/stable/` endpoint | Mapped fields | Cache |
| --- | --- | --- | --- |
| Watchlist quotes | `/stable/batch-quote?symbols=...` (falls back to `/stable/quote?symbol=...` on HTTP 402) | `price`, `change`, `changePercentage`, `previousClose`, `open`, `dayHigh`, `dayLow`, `volume`, `yearLow`, `yearHigh`, `marketCap`, `timestamp`, `name`, `exchange` | 60 s (errors not cached) |
| Currency & profile | `/stable/profile?symbol=...` | `currency`, `companyName`, `exchange`, `marketCap`, `range` (fills quote currency when absent) | 24 h |
| Annual history & FY metadata | `/stable/income-statement?symbol=...&period=annual&limit=5` | `reportedCurrency`, `date` (`fiscalYearEndMonth`, `lastReportedPeriod`), `fiscalYear`, `revenue`, `operatingIncome`/`ebit`, `epsDiluted`/`eps`, `weightedAverageShsOutDil` | 24 h |
| LTM (sum of 4 quarters) | `/stable/income-statement?symbol=...&period=quarter&limit=4` | Sum of 4 consecutive quarters (same currency) for `revenue`, `operatingIncome`/`ebit`, `epsDiluted`/`eps`; updates `lastReportedPeriod` | 24 h |
| Net debt & EV | `/stable/balance-sheet-statement?symbol=...&period=quarter&limit=1` (falls back to `period=annual&limit=1`) | `netDebt` (else `totalDebt - cash`), `reportedCurrency`; `marketCapM = marketCap / 1e6`, `tevM = marketCapM + netDebtM` | 24 h |
| Forward multiples & estimates | `/stable/analyst-estimates?symbol=...&period=annual&limit=10` | Future fiscal years (`epsAvg`, `numAnalystsEps`, `revenueAvg`, `ebitAvg`, `ebitdaAvg`) -> `forward` (FY1..FY5 + P/E), `annual` estimates, and `detail` FY1/FY2 consensus | 24 h |
| Quarterly EPS & next earnings | `/stable/earnings?symbol=...&limit=12` | Up to 8 quarters (`epsActual`, `epsEstimated`, `surprise = actual - estimate`, `basis: 'adjusted'`), earliest future unreported `date` -> `nextEarnings` | 24 h |
| Product segments (revenue) | `/stable/revenue-product-segmentation?symbol=...&period=annual&structure=flat` | Annual product-line revenue in millions (up to 5 periods, oldest first). FMP does not provide segment EBIT; omitted with no placeholder. | 24 h |
| Target price | `/stable/price-target-consensus?symbol=...` | `targetConsensus` (fallback `targetMedian`), `targetHigh`, `targetLow` -> `CompanyView.analysts.summary` and `detail` (shared cache key `pt:`) | 24 h |
| Analyst ratings | `/stable/grades-consensus?symbol=...` | `strongBuy`+`buy`, `hold`, `sell`+`strongSell`, weighted 1–5 `consensus` -> `CompanyView.analysts.summary` and `detail` (shared cache key `grades:`) | 24 h |
| Ratings history (paid FMP) | `/stable/grades-historical?symbol=...&limit=36` | Monthly/historical Buy/Hold/Sell counts for the ANR stacked bars (no target-price history line); HTTP 402 skipped quietly | 24 h |
| Per-firm actions (paid FMP) | `/stable/grades?symbol=...&limit=40` | Per-firm rating rows (`Firm`, `Rating`, `Date`, `Action`, newest first) for the Analysts page; HTTP 402 skipped quietly (summary only) | 24 h |
| Intraday (5-min bars) | `/stable/historical-chart/5min?symbol=...&from=...&to=...` | Latest exchange-timezone session (mapped from exchange/suffix to IANA zone), `previousClose`, OHLC, thinned to at most 120 points | 60 s live / 15 min closed (402 cached 24 h) |
| Daily EOD history (indices) | `/stable/historical-price-eod/light?symbol=...&from=...&to=...` | 3 months (~63 trading days) of daily closes (`date`, `price`/`close`), thinned to at most 120 points, used for index page 1 when intraday is unavailable | UTC day |

Units are converted to millions for `CompanyView` amounts and kept in FMP's `reportedCurrency` without conversion; if a
quote's currency differs from `reportedCurrency`, price-derived totals (`price`, `marketCapM`, `tevM`, `P/E`) are omitted
so two currencies are never mixed.

**Calls per view**:
- **Watchlist refresh**: **1 call** on Starter+ (`/stable/batch-quote`; plus 1 `/stable/profile` per uncached equity once
  per 24 h). On Free (where `/stable/batch-quote` returns 402), HUD Desk falls back to `/stable/quote` per symbol (**N
  calls**) and skips `batch-quote` until the key changes.
- **Company view (first open of the day)**: **7 calls** after the watchlist (**6** cached 24 h fundamental endpoints + **1**
  intraday), or **9 calls** cold without a prior watchlist read (adds quote + profile).
- **Company view (same-day Refresh)**: **1–2 calls** (quote + intraday; profile and all 6 fundamental endpoints stay cached
  for 24 h).
- **Price & consensus (`detail`) on a company**: **2 extra calls** (`price-target-consensus` + `grades-consensus`, cached 24 h;
  reuses cached quote, profile, balance sheet, estimates and earnings).
- **Index (`^GSPC`, `^IXIC`, `^DJI`)**: **1–2 calls** (quote + intraday only).

**Plan limits, reset rule and call counter** ([FMP Pricing](https://site.financialmodelingprep.com/pricing-plans),
[FMP FAQs](https://site.financialmodelingprep.com/faqs), [FMP Terms](https://site.financialmodelingprep.com/terms-of-service)):
- **Free plan**: 250 calls/day, ~87 symbols, end-of-day data. Any symbol or endpoint refused with HTTP 402/403 (or FMP's
  *"not available under your current subscription"* / *"Restricted Endpoint"* / *"Special Endpoint"* wording) shows
  `Not in your FMP plan` on that watchlist row or company overview/detail section while the rest of the page still renders.
- **Starter plan**: 300 calls/minute, US stocks, batch quotes, intraday 5-minute bars, quarterly statements and estimates.
- **Daily limit / 429**: Per FMP's FAQ, the Free plan's 250 calls/day quota resets every 24 hours at **3 PM EST**
  (`20:00 UTC`; or a later `Retry-After` header). Glasses row 0 shows `Daily limit, resets HH:MM` (phone time zone),
  affected rows show `Today's calls used up, resets HH:MM`, and the phone card shows `FMP: today's calls used up, resets
  HH:MM` once at the top. Per-minute 429s show `FMP limit reached, retry in N s` (<= 90 s) or `N min` (> 90 s).
- **Calls today**: HUD Desk counts this phone's FMP API calls per UTC day (persisted in local storage across reloads,
  reset at `00:00 UTC`). Since 2026-12-11 the count is kept but not shown in **Settings > Markets**.
- **Attribution**: Every FMP view carries `Source: FMP`, the data/quote time, and `delay depends on your FMP plan`
  (linked to FMP on the phone). Sharing a glasses picture of FMP shows the Markets licence line (`shotMarketsLicence`).
- Previews (synthetic FMP fixtures, official simulator, 2026-12-10): `.local/markets-fmp/` in the worker's worktree
  (not tracked): `01-phone-settings-fmp.png`, `02-glasses-watchlist-fmp.png`, `03-glasses-company-overview-fmp.png`,
  `04-phone-company-card-fmp.png`, `05-glasses-company-intraday-fmp.png`, `06-glasses-company-quarters-fmp.png`.

## Data credits (2026-12-18)

FMP, Eugene's affiliate partner, asked for a small "Data powered by FMP" label on the glasses. Each provider is credited
only for its own data, so the label follows the data a page shows (the `source` the data carries), never the setting.
`dataCredit()` in `app/src/markets.ts` decides:

- FMP alone: `Data powered by FMP`.
- A page or list that shows both Twelve Data and FMP data: `Data: Twelve Data, FMP`. "Powered by" is kept for FMP as the
  sole source only.
- Bloomberg, Twelve Data alone, Yahoo, Demo data: no credit, the footer is unchanged (`Source ...`). A combined
  (Twelve Data + FMP) page whose data came only from Twelve Data names no FMP either.

Where it shows: it replaces the "Source: FMP" words in each glasses page's existing source line (quote page and its
footer, company pages per section, daily and intraday chart pages, index stand-in), and heads the one-row watchlist
note (it takes the place of "Oldest quote ..." there; the row 0 label already shows the data time). No new row, no
image. The HUD home complications carry no source line (prices only), so they show no credit; the Markets pages carry it.
The phone keeps "Source: FMP" (company view, charts, card) and adds no badge. The credit text stays English in all nine
languages (a brand credit, as the FMP and Bloomberg names do). Tests: `tests/markets-credit.test.mjs`.

## Twelve Data + FMP together (`app/src/markets-combined.ts`)

Since 2026-12-11 (worker markets-settings-finish) Twelve Data + FMP is the first of the source radios, **Twelve Data + FMP
(Recommended)**, and the default for a new phone (section 'Phone'). 1.0.265 had two independent checkboxes; a save with
both on loads as this radio. The routing below is unchanged.

When both Twelve Data and FMP are switched on (`provider: 'twelve-fmp'` internally):
- **Watchlist**: both sources use the same ticker form (`AAPL`, `0700.HK`, `^GSPC`), so turning the second phone source on
  keeps the watchlist that was showing and saves it under `markets-combined-list` (up to 30 tickers). Removing one key keeps
  the radio; the Markets page then names the key to add.
- **Row 0 and menu**: the glasses' watchlist head reads `Twelve Data + FMP <time>` (shortened to `TD + FMP` when stale or
  multi-page so it fits row 0 in all nine languages) and the long-press menu reads `Data: Twelve Data + FMP`.
- **Per-provider limits and counters**: both providers keep their own rate windows, daily reset times (00:00 UTC for Twelve
  Data, 20:00 UTC / 3 PM EST for FMP), per-section `'Not in your FMP plan'` notes, and independent daily counters
  (`Twelve Data credits today` and `FMP calls today`), kept on the phone and not shown in **Settings > Markets**.

**Routing and fallback table**:

| Data piece | Primary | Fallback | Attribution when served |
| --- | --- | --- | --- |
| Watchlist quotes | Twelve Data (live-ish free tier) | FMP when Twelve Data fails, is rate/daily-limited, or does not support the symbol (e.g. `^GSPC`) | `Source: Twelve Data` if all rows came from Twelve Data, `Source: FMP` if all fell back to FMP, `Source: Twelve Data, FMP` with both delay notes when mixed |
| Intraday 5-minute chart (Page 1) | Twelve Data (`/time_series`) | FMP (`/stable/historical-chart/5min`) on failure, credit limit, or unsupported symbol | `Source: Twelve Data` or `Source: FMP`, with that provider's own delay note |
| Company view (valuation, forward multiples + analyst counts, fiscal years + estimates, LTM, EPS/EBIT/segment charts, next earnings) | FMP | Twelve Data fills `valuation.price` (and derived totals/multiples) only when FMP lacks a price in the same currency; if FMP refuses a symbol (`fmp-plan`) while Twelve Data has a quote, opens Twelve Data's quote + intraday with `Consensus: Not in your FMP plan` | `Source: FMP` on pure FMP company pages; `Source: Twelve Data, FMP` when mixed |
| Quarterly EPS beats | FMP (`/stable/earnings`, Starter+) | Twelve Data (`/earnings`, Grow+ where available; cached 24 h and probed at most once per key if plan-blocked); else keeps `Quarterly EPS: Not in your FMP plan` | Glasses Quarterly EPS page names `Source: FMP` or `Source: Twelve Data` individually; phone company panel names `Source: Twelve Data, FMP` when mixed |
| Quote & consensus (`detail`) | Twelve Data quote + FMP consensus (P/E updated to live price) | FMP quote when Twelve Data fails or does not support the symbol | `Source: Twelve Data, FMP` when both contribute, else whichever provider supplied the page |

- **Attribution and sharing**: every page on both the glasses and the phone names only the provider(s) whose data it
  displays, each with its own delay note; the phone's watchlist source line links `Twelve Data` and `FMP` independently when
  present. Sharing a glasses picture while both are on shows the Markets licence warning (`shotMarketsLicence`).
- Previews (invented Demo shapes, 2026-12-11): `.local/markets-combined/` (not tracked): `01-glasses-intraday.png`,
  `02-glasses-company-overview.png`, `03-phone-settings-both.png`, `04-phone-settings-one-key.png`,
  `05-phone-company-combined.png`.

## Providers

Bloomberg and the optional Capital IQ mock run on the bridge. Yahoo Finance was removed on 2026-12-11 (Eugene; worker markets-settings-finish):
`bridge/markets-yahoo.mjs`, its tests and `scripts/markets-yahoo-fields.mjs` are deleted, `bridge/markets.mjs` no longer
registers it or reads `markets.yahoo` from the local config, and `bridge/server.mjs` lost its `provider=yahoo` 404 case.
A request naming `yahoo` gets `400 unknown provider` like any unknown id (`tests/markets.test.mjs`).

A provider is one data source behind one shape (`bridge/markets.mjs`):

```
{ id, name, source, delayNote, where: 'bridge',
  normalize(text) -> symbol | null,      // a watchlist entry in the provider's own form
  available() -> Promise<boolean>,       // usable on this PC at all
  quote(symbols) -> Promise<Quote[]>,    // one per symbol, in order; a bad symbol is a row with `error`
  detail(symbol) -> Promise<{ quote, estimates? }>,
  company?(symbol, quote) -> Promise<CompanyView>,
  intraday?(symbol, quote) -> Promise<IntradayView>,
  close() }
```

Errors are `MarketsError(code, status)`. Watchlists are kept per provider, because symbols are provider-specific
(`IBM US Equity` for Bloomberg).

- **bloomberg** (`bridge/markets-bloomberg.mjs`, `bridge/markets-bloomberg.py`): the Bloomberg Terminal on the bridge
  PC through the Desktop API (bbcomm, `localhost:8194`). Node has no blpapi, so a Python worker holds one blpapi
  session and runs reference-data (BDP, BDS), fiscal historical (BDH) and intraday bar requests over JSON lines on stdin/stdout, one at a time, and
  stops after 10 idle minutes (the pattern of `bridge/chat-voice.mjs`). Before each request a TCP probe of the port
  answers in about 1 ms whether anything listens, so a closed Terminal is named at once (blpapi's own session start
  takes about 17 s per attempt without a Terminal, measured 2026-12-10). Python: `markets.bloomberg.python` in
  `bridge/config.local.json`, else the first `python` / `python3` on PATH whose `import blpapi` works (a miss is
  remembered for 5 minutes). Request deadline 12 s; past it the worker is stopped and the next request starts a new
  one. Delay note: real-time or delayed by exchange, as the Terminal's entitlements allow.
- **capital-iq-mock** (`bridge/markets-capital-iq-mock.mjs`): local developer source for watchlist, quote detail and
  a synthetic intraday chart. See the setup below.
- **demo** (`app/src/markets-demo.ts`, Demo mode only): invented companies and prices, source `Demo data`.
- **HUD Markets' phone providers** (Twelve Data, its Demo data): in the app package, not on the bridge; same quote and
  detail fields (below).

Symbols for Bloomberg: `bloombergSecurity` writes the ticker in capitals and the yellow key in Bloomberg's form
(`ibm us` -> `IBM US Equity`, `spx index` -> `SPX Index`); without a key, `Equity` is added. `/isin/...` forms pass.
At most 48 characters of `A-Z a-z 0-9 space . / = : + & ' -`.

### Capital IQ Mock (local development)

The mock is off by default. Add the following to the gitignored `bridge/config.local.json` of your development
bridge. Merge the entry into any existing `markets` settings.

```json
{
  "markets": {
    "capitalIqMock": { "enabled": true }
  }
}
```

Start the development bridge and pair HUD Desk with it. In phone **Settings > Markets** or in the glasses'
Markets long-press **Data source** menu, choose **Capital IQ Mock**. The first watchlist is `MOCKNW`, `MOCKFB`
and `MOCKCT` (Northwind Robotics, Fabrikam Materials and Contoso Power). Open one for the intraday chart and
the same nine company pages as a fully covered Bloomberg company, including ANR and the broker list. The phone
shows the same sections in the ticker panel. Every page names **Capital IQ Mock** and its data time, fixed at
2026-01-15 21:00 UTC. Add `MISSING` to exercise the unavailable row. The company route returns HTTP 404 with
`unknown symbol` for symbols outside the three invented issuers. The mock runs in process and
uses no credentials or outbound requests. It has its own watchlist. To remove the choice, switch back to your
usual source, set `enabled` to `false` or remove the entry, and restart the development bridge.

The adapter takes a single async-capable `request(body)` function returning decoded JSON. The fixtures exercise
`inputRequests` with `function`, `identifier` and `mnemonic`. They use `GDSSDKResponse` entries with `ErrMsg`, `Headers`
and `Rows` containing `Row` arrays. The quote uses `GDSP` and `IQ_CLOSEPRICE` with fixture-only `MOCK_*` columns
for the previous close, name, currency and timestamp. `MOCK_INTRADAY`, `MOCK_CLOSE` and the five-minute cadence are
synthetic. The public guide describes daily through annual GDST frequencies. [S&P Capital IQ API developer guide](https://www.support.marketplace.spglobal.com/content/dam/spglobal/mi/en/documents/marketplace/api/guides/spglobalapidevelopersguide.pdf) · [S&P Capital IQ API release notes for IQ_CLOSEPRICE](https://www.spglobal.com/content/dam/spglobal/mi/en/documents/marketplace/newsletters/2022/data_management_solutions_communique_january_3_2022.pdf#page=11)

Company records use the following mnemonics. The fixture values are invented and amount columns already use
millions. The live transport can normalize entitled responses into the same named columns and pass them to
`mapCapitalIqCompany`. Live function, period and field combinations, units, and the real adjusted EPS basis
remain to be verified with account access.

| Provenance | Mnemonics or record conventions |
| --- | --- |
| S&P public API documentation | `IQ_TOTAL_REV` and `IQ_CLOSEPRICE` |
| S&P Excel plug-in documentation | `IQ_EBIT`, `IQ_DILUT_EPS_EXCL`, `IQ_EPS_EST`, `IQ_REVENUE_EST`, `IQ_EBIT_EST`, `IQ_PRICE_TARGET`, `IQ_AVG_BROKER_REC`. [S&P Capital IQ Excel plug-in formula guide (mirror)](https://assets.super.so/b1121fe9-6c32-45e4-8f29-fd5a47004dc9/files/2fd337ea-9715-4c22-b33a-fc4eab3799f7.pdf) |
| Fixture placeholders | `IQ_EPS_NUM_EST` uses a Capital IQ-style name whose API availability is unverified. `MOCK_COMPANY`, `MOCK_SHARES_OUT`, `MOCK_NET_DEBT`, `MOCK_SEGMENT_REVENUE`, `MOCK_SEGMENT_EBIT`, `MOCK_BROKER_DETAIL` and `MOCK_ANR_HISTORY` are mock names. |
| Fixture record layout | The `Period` labels and grouped rows for actuals, estimates, analyst counts, target statistics and rating counts are fixture conventions. For example, the S&P Excel guide lists `IQ_AVG_BROKER_REC` for a recommendation label. The mock uses it for a grouped record. |

The January snapshot includes eight quarterly EPS rows, five reported fiscal years, five forecast years, and
five years of segment revenue and EBIT. LTM matches FY2025 because Q4 is the latest reported quarter. NTM and six
calendar years show EPS, P/E and contributor counts. The 30 broker rows reconcile to the ANR summary. Both the weekly
and monthly history use the same invented price path, sampled at their respective intervals.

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
| `GET /api/markets/company?provider=&symbol=` | `{ company: CompanyView, stale? }` |
| `GET /api/markets/intraday?provider=&symbol=` | `{ intraday: IntradayView, stale? }` |

`GET /api/capabilities` has `markets: { providers: [{ id, name, source, delayNote, where, company?, intraday? }] }` and `markets` in
`modules` when the bridge offers Markets. The app can still use its phone sources.

Error codes: `terminal-offline` (503), `not-logged-in` (503), `not-entitled` (403), `no-python` / `no-blpapi` (503),
`timeout` (504), `failed` (502),
`bad request` / `bad symbol` / `bad watchlist` / `unknown provider` (400). Row
errors inside an answer: `unknown symbol`, `no price`, `no data`.

Cache: a quote is served from memory for 10 s (`markets.quoteTtlMs`), a detail for 60 s (`markets.detailTtlMs`);
concurrent asks share one request. When the provider fails, quotes and details read in the last 30 minutes come back
with `stale: { error }` and their own (older) `asOf`. An intraday chart uses the same stale window; its fresh
lifetime is in 'Intraday chart'.
Saved Markets records on bridge disk and phone IndexedDB require the current bridge or app version respectively, so missing or mismatched versions are cache misses and the next successful fetch replaces the record.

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

Watchlist row: one BDP for the whole list. Detail: one BDP for the quote (its `CRNCY`), then two BDPs started
together, `BEST_FPERIOD_OVERRIDE` `1FY` (with the non-year fields) and `2FY`. Both carry `EQY_FUND_CRNCY` set to
that `CRNCY` when it is three letters (Currency, below). The worker still runs one request at a time. Every
request sets `useUTCTime`.

| Shape | Field | Notes |
| --- | --- | --- |
| `name` | `LONG_COMP_NAME`, else `NAME` | |
| `last` | `PX_LAST` | |
| `change`, `changePct` | `CHG_NET_1D`, `CHG_PCT_1D` | |
| `currency` | `CRNCY` | the price currency; also the estimates' currency after the override below |
| `time` | `LAST_UPDATE_DT` + `TIME` | UTC through `useUTCTime`; the date alone when no time |
| `marketCap` | `CUR_MKT_CAP` | currency units (live check 2026-12-10: yes, at least 1e6, on the four default securities) |
| `years[].eps` | `BEST_EPS` | `BEST_FPERIOD_OVERRIDE` `1FY` / `2FY`, converted by `EQY_FUND_CRNCY` |
| `years[].revenue` | `BEST_SALES` | millions of that currency, multiplied to units |
| `years[].ebitda` | `BEST_EBITDA` | millions of that currency, multiplied to units |
| `years[].pe` | `BEST_PE_RATIO` | a ratio; price / EPS matches it once EPS is in the quote currency |
| `years[].evEbitda` | `BEST_EV_TO_BEST_EBITDA` | |
| `years[].period` | `BEST_FISCAL_PERIOD_DT` | `12/26 Y` -> `2026-12`; anything else (a rejected override) -> none |
| `targetPrice` | `BEST_TARGET_PRICE` | 12-month, already in the pricing currency |
| `ratings` | `TOT_BUY_REC`, `TOT_HOLD_REC`, `TOT_SELL_REC`, `EQY_REC_CONS` | average 1 sell .. 5 buy |
| `nextEarnings` | `EXPECTED_REPORT_DT` | |

Why `1FY` / `2FY` and not `1BF` / `2BF`: the BEST_* fields without an override answer the next fiscal *quarter*;
`1FY`..`5FY` are discrete fiscal years; `1BF` is a rolling 12-month blend of two fiscal years, not a year (Eugene's
own Bloomberg notes in his bbg-mcp repo, which this follows). `BEST_FISCAL_PERIOD_DT` shows which period came back.

Currency: `BEST_EPS`, `BEST_SALES` and `BEST_EBITDA` come back in the fundamentals currency (`EQY_FUND_CRNCY`). That
is often not the pricing currency (`CRNCY`): a Hong Kong listing can be priced in HKD while the company reports in
CNY. Detail reads `CRNCY` on a quote request, then sends the `1FY` and `2FY` requests with `EQY_FUND_CRNCY` set to
that code, which converts those three figures into the quote's currency. The estimates are labelled with the same
code. `BEST_TARGET_PRICE` is already in the pricing currency. `BEST_PE_RATIO` is a ratio; with EPS in the quote's
currency, price / 1FY EPS matches it (the live check, within 5 %).

A three-letter `CRNCY` is sent in upper case, except a minor-unit quote. Bloomberg spells those with a lower-case
last letter (`GBp` pence, `ZAr` South African cents, `ILs` agorot). That spelling is sent unchanged and is the
label. Upper-casing it to the major currency (`GBP`, `ZAR`, `ILS`) leaves the price in minor units and the
estimates in major units, so price / EPS is 100 times the P/E. Checked 2026-12-10 on the Terminal (read only;
currency codes and yes/no, no figures): VOD, HSBA, SHEL and BARC LN Equity (`GBp`), NPN SJ Equity (`ZAr`), TEVA
and LUMI IT Equity (`ILs`). The quote's own code matched; the major currency matched only after scaling EPS by
100. The same spelling covers any quote in that form. `ILa` and `ZAc` are the same class of code; these listings
returned `ILs` and `ZAr`, and those are the spellings that were checked.

When `CRNCY` is missing or not three letters, the year requests send no `EQY_FUND_CRNCY` override. The `1FY`
request asks for the field, and the label is that answer, so it is never assumed to be the price currency.

Live check: `node scripts/markets-fields.mjs [securities]` (read only) prints, per field, whether FLDS knows it and
its datatype, and per security which shape fields came back. It also prints the price currency code, the reporting
`EQY_FUND_CRNCY` (read with no currency override) and the estimates' currency code, plus two yes/no checks (market
cap in units; 1FY P/E matches price / EPS within 5 % on the converted figures). It prints no price, estimate, ratio
or count. Default securities: SPX Index, IBM US Equity, 700 HK Equity, BABA US Equity. Result: the worklog.

## Company view

`GET /api/markets/company` uses the pairing token and private-host gate. Bloomberg and Capital IQ Mock advertise `company: true`
on its entry in `capabilities.markets.providers`. A provider with no company support answers HTTP 404
`{ ok: false, error: 'not-supported' }`. The app supplies its own Demo company.

The bridge caches fundamentals in memory for 15 minutes per provider and normalized symbol, with one request in
flight per key. Price comes from the same quote cache as the watchlist (10 seconds by default). The bridge
recalculates market cap, TEV and P/E using that price without reading the fundamentals again. `company.asOf` is the
UTC fundamentals read time. During a provider failure, a company read less than 30 minutes ago can come back with
`stale: { error }` alongside it. Missing figures are omitted, except for `null` gaps in segment series.

The quote's `CRNCY` sets `EQY_FUND_CRNCY` on BDP and BDS, and the BDH `currency` and `EQY_FUND_CRNCY` parameters.
Minor units keep Bloomberg's spelling and scale, such as `GBp`. If the pricing currency is unavailable, the company
uses the reporting currency from `EQY_FUND_CRNCY` and leaves out price-derived figures whose currency cannot be confirmed.
Bloomberg performs the currency conversion. Company amount fields use millions of the displayed currency.

| Company data | Bloomberg requests and units |
| --- | --- |
| Header | BDP `NAME`, `EXPECTED_REPORT_DT`, `EQY_FISCAL_YR_END`, `EQY_FUND_CRNCY`, `LATEST_PERIOD_END_DT_FULL_RECORD`, `FUND_PER=Q`. Dates use `YYYY-MM-DD`. The most recent fiscal-year BDH row determines `lastFiscalYear`. |
| Valuation | Quote `PX_LAST` in currency per share. BDP `BS_SH_OUT` in millions of shares and `NET_DEBT` in millions of currency with `FUND_PER=Q`. Both pass through at Bloomberg's scale. Negative net debt means net cash. Market cap is shares in millions times price. TEV is market cap plus net debt. |
| Forward multiples | BDP `BEST_EPS`, `BEST_FPERIOD_OVERRIDE=1BF` (NTM) or `1CY` through `6CY` (current calendar year through five years ahead). EPS is currency per share. P/E is price divided by positive EPS. Because Bloomberg leaves `BEST_EPS_NUMEST` blank on `1BF`/`1CY..6CY`, contributor counts are filled from `BEST_EPS_NUMEST` on discrete fiscal years `1FY..6FY` (reusing the `1FY..5FY` estimate requests plus one extra `6FY` request): each CY row takes the fiscal year covering most of that calendar year (FY ending Jun–Dec of year Y maps to CY Y; FY ending Jan–May of year Y maps to CY Y-1), and NTM takes the fiscal year with the largest day overlap with the next 12 months. |
| Quarterly EPS | BDP `BEST_EPS` with explicit fiscal `BEST_FPERIOD_OVERRIDE` such as `2026Q1`; `BEST_FISCAL_PERIOD_DT` verifies the resolved quarter. Actuals use fiscal quarterly BDH `IS_COMP_EPS_ADJUSTED` (`basis: 'adjusted'`). Surprise is adjusted actual less estimate. If adjusted EPS is missing, reported `IS_DILUTED_EPS` can be shown as `basis: 'gaap'` and surprise is omitted. The grid starts at Q1 of the last reported fiscal year and spans eight quarters. |
| FY history | BDH `HistoricalDataRequest` with `periodicityAdjustment=FISCAL`, `periodicitySelection=YEARLY` and `FILING_STATUS=MR`. Up to five fiscal years. `SALES_REV_TURN`, `EBIT` and `EARN_FOR_COMMON` are in millions of currency. `IS_SH_FOR_DILUTED_EPS` is in millions of diluted weighted-average shares. Currency-per-share EPS is `EARN_FOR_COMMON / IS_SH_FOR_DILUTED_EPS`. |
| FY estimates | BDP `BEST_EPS`, `BEST_EPS_NUMEST`, `BEST_SALES` and `BEST_EBIT`, `BEST_FPERIOD_OVERRIDE=1FY` through `5FY` (plus `6FY` for `BEST_EPS_NUMEST` and `BEST_FISCAL_PERIOD_DT`). `BEST_FISCAL_PERIOD_DT` assigns each result to the fiscal year Bloomberg returned. EPS is currency per share. Sales and EBIT pass through in millions. |
| LTM | BDH as for FY history with `periodicitySelection=QUARTERLY`. Sum the last four consecutive quarters ending at the latest reported period. Each metric needs all four values. Revenue and EBIT are in millions and EPS is the sum of quarterly GAAP diluted EPS calculated from income and shares. The tested `FUND_PER=LTM` and `FUND_PER=T` BDP reads returned the latest FY figures even when the last four quarters differed. |
| Product segments | BDS `PG_REVENUE` and `PG_OPERATING_INCOME`, `PRODUCT_GEO_OVERRIDE=P`, `FUND_PER=Y` and `EQY_FUND_YEAR` set to the latest fiscal year. The worker returns named columns `Metric Name`, `Product Geographic Hierarchy Level` and `Period 1 Value` through `Period 5 Value` (newest first). The bridge keeps level 1 to avoid stacking a segment with its subsegments. The values pass through in millions and are returned oldest first, with Bloomberg's names and `null` for gaps. |
| Analysts (ANR) | BDP `TOT_BUY_REC`, `TOT_HOLD_REC`, `TOT_SELL_REC`, `EQY_REC_CONS`, `BEST_TARGET_PRICE`, `BEST_TARGET_MEDIAN`, `BEST_TARGET_HI`, `BEST_TARGET_LOW`. BDS `BEST_ANALYST_RECS_BULK` (firm, analyst, rating word + buy/hold/sell bucket, 1–5 score, target, date, action; sorted newest first and capped at 40 rows; `targetCount`/`targetAnalysts` counts rows carrying a target over total bulk rows before the 40-row cap). BDH `HistoricalDataRequest` with `periodicityAdjustment=ACTUAL` in two windows — 2Y `WEEKLY` (~105 points) and 5Y `MONTHLY` (~60 points) — for `TOT_BUY_REC`, `TOT_HOLD_REC`, `TOT_SELL_REC`, `EQY_REC_CONS`, `BEST_TARGET_PRICE`, `PX_LAST`, supplying the ANR chart history, 4-week consensus arrow (`consensus4w`), and 52-week LTM return (`price52w`, repriced when quotes refresh). Cached with the company view for the UTC day; `?refresh=1` fetches fresh. |

Segment coverage varies by issuer. The `PG_` fields used here do not supply segment EBITDA or capex. Manually keyed
SpaceX segment rows in the workbook and geographic segment charts have no source in this view. The company contract
has no rows for EBITDA, capex, cost of sales, R&D, SG&A or operating cash flow.

Live check on 2026-12-11 UTC (shape only, no figures or names) on NVDA US Equity, IBM US Equity and 700 HK Equity
returned 7 forward analyst counts on all 7 forward rows (from `1FY..6FY`), all ANR summary fields (`buy`, `hold`, `sell`,
`total`, `consensus`, `consensus4w`, `targetMean`, `targetCount`, `targetAnalysts`, `upsidePct`, `ltmReturnPct`),
weekly=108 and monthly=62 ANR history points with all 8 fields populated, and bulk broker rows (40/91, 34/34, 40/82).
`PG_OPERATING_INCOME` returned product segments for NVDA and was empty for IBM and 700 HK.

Run `node scripts/markets-fields.mjs --company "IBM US Equity" "NVDA US Equity" "700 HK Equity"` for a read-only live
check. It emits field names, shapes, counts and yes/no checks. The ratios check TEV arithmetic and whether the latest
annual derived EPS is within 5% of `IS_DILUTED_EPS`.

### On the glasses and the phone (app, worker markets-company-app)

Which ticker opens what: `openMarketSecurity` opens the company layout for an eligible ticker and shows
Loading with the ticker and source while the request runs. Missing company capability metadata leaves the
route eligible for one probe. An index, currency, commodity, bond or provider that lacks company support
opens quote detail. If the company route is present and the read fails, the company page shows the reason
and keeps any prior view and data time. Refresh can try again. Price and consensus opens detail on request.
Twelve Data offers the intraday line and quote facts. Consensus and company fundamentals are available on sources
that provide them.

**Glasses pages** (`app/src/markets-company.ts` builds the models, `app/src/markets-company-glasses.ts` draws them).
Every page is one 576x288 picture sent as the reader's four 288x144 image tiles (the SDK's limits: four images, at
most 288 wide and 144 high), with one blank text container taking the gestures, whatever the list font: tables need
columns that line up and charts need pixels. A page leaves out what the provider did not give, and a page with no data
is left out (Bloomberg had no segment EBIT for IBM and 700 HK).

1. Overview: symbol and name; next earnings, fiscal year-end month, last fiscal year, currency and 'millions'; the
   valuation sum (Shares (m), x Price, = Mkt cap, (-) Net cash or (+) Net debt, = TEV, a rule above each total; missing
   totals worked out as the contract defines them); forward multiples (NTM and CY rows: EPS, P/E, and an Analysts
   column only when a row has a count). Side by side when both fit, else one under the other.
2. Quarterly EPS (adjusted or GAAP, from the rows' basis): Est, Act, Beat/(Miss); a miss in brackets; a quarter not yet
   reported dim. A surprise is worked out (actual - estimate) only on an adjusted basis: a GAAP actual is not compared
   with an adjusted estimate (the bridge leaves it out too).
3. Fiscal years: Revenue, EBIT and EPS per year with A or E; estimates dim (his workbooks print them in red); LTM last,
   under a rule.
4. EPS (FY history and estimates), 5. GAAP EBIT (reported years, then LTM after a half-slot gap), 6. Revenue by
   segment, 7. EBIT by segment.
8. Analyst recommendations (ANR, second-to-last when the provider supplies analyst data): left column shows Consensus
   (1–5 with up/down mark vs 4 weeks earlier), Buy / Hold / Sell % and counts, 12M Target with `targets/analysts`
   (e.g. `61/91`), Last Price, Currency, Return potential, and LTM return; right area draws 100% stacked `%Buy / %Hold /
   %Sell` bars in the three lowest G2 brightness levels (Buy 3, Hold 2, Sell 1). The 12M Target and Price lines and
   their legend marks use solid strokes. Target is 2 px at level 15 and Price is 1 px at level 8 by default. Extra
   dimming keeps them at level 5 and 4 or higher, so both stay above all three bars. The
   G2 and phone charts plot one Price row and two Target rows per column between samples, with a one-pixel shadow below each trace.
   The lines end at their last samples at the same weight. Below the price axis, the `Spread (Tgt-Px)` panel joins
   adjacent spread bars with a stepped outline that stays visible under Extra dimming. It shows gaps where the provider
   lacks a target–price pair. Both plots share
   an X axis with month ticks and year labels. Defaults to `2Y`. The long-press menu offers `Period: 6M / 1Y / 2Y / 5Y` (5Y uses monthly
   points). Without target/price history (e.g. FMP `grades-historical`), draws the stacked bars on a 0–100% axis; without
   history, draws the stats column only.
9. Analysts (last page, only when per-firm broker rows exist): Firm, Rating, Target and Date, newest first, as many rows
   as fit the screen with `'N of M, newest first'` in the footer. Omitted when the provider supplies no broker rows (e.g.
   FMP Free) or no analyst data (Twelve Data).

Each page has a fixed ticker, name and counter ('Pg3/7') at the top. The band uses the Reader's background
setting. The footer wraps the source, time and delay (`companySource`; a kept answer adds 'old: <reason>').
Pages before the charts also give their page range. The layout fits the tables, chart and footer to one
576x288 screen using the largest monospace pixel font that fits, starting from the menu font. Native text
uses the Reader's pixel font for company pages. The test fixture matches the large-cap company response
shape and exercises every menu font, including Native, in all nine languages.

Navigation, as the detail page: swipe (or Left/Right, Up/Down on a keyboard) turns the page, nothing past the first or
last. Opening reads the view once. A click reads it again and sends only the tiles that changed. Double-click goes
back to the watchlist with the cursor on that row. The bridge serves cached fundamentals for 15 minutes and
cached prices for 10 seconds. Both ticker menus offer Refresh, Using font, Extra dimming and Background.
Display choices return to the ticker and page without a read. Price and consensus opens the quote detail
from a company page. Its double-click restores the company page.

Company swipes update the changed tiles. Slow chart transfers display 'Drawing chart…'. Each rejected tile
is retried once and the other tiles still send. If a tile is still missing, tap to complete the page from memory.
Diagnostics logs render time and tile send time separately. The company frame itself contains four images and
a blank event capture, so it has no native scrollable text.

**Chart rules on the glasses** (green, 16 steps, no colour). Since 2026-12-11 each chart has a Y axis and an X axis
(`app/src/markets-chart-axes.ts`, drawn in `app/src/markets-company-glasses.ts`). The Y axis is a vertical line in a
left gutter, with three to five labels on round steps that cover the series: EPS per share, and EBIT, revenue and
segments in the millions the chart title already names. A light gridline crosses the plot at each label, under the
bars. The X axis is a horizontal line with the period under each bar, the same short name the page uses (FY24, 26Q1).
Those names shorten (24, Q1), then drop from the middle, when they would overlap. Axis labels are Scientifica
(5×11), the smallest picture font, at every page-font setting, so a large page font does not enlarge them; the
plot takes the space that smaller labels free. The plot shrinks to leave the gutter;
the labels are not clipped. One zero line stays. Every bar still carries its value (in the largest monospace font in
which every label fits its slot; when none fits, no labels, never cut ones);
negative bars hang below zero with their label underneath; estimates are hollow outlines and their labels dim; LTM is
a half-lit (checker) bar with an outline. Stacked segments: positive pieces stack up from zero and negative ones down,
in the data's order, with 1 px of black between pieces; fills in order solid, rising hatch, dim solid, dots, falling
hatch, outline (the two hatches three apart: rising and falling 4 px hatches read alike where they meet). More than six
segments: the fifth on are added into 'Other'. The legend on the right lists the segments top-down as the stack reads,
each with its fill and its value in the latest period, then the total; when a column has gains and losses, a 2 px net
mark (black above and below it) crosses the column at the net value and the legend shows its key.

**Phone** (`app/src/phone-markets.ts`, `app/src/phone-company.ts`). The ticker and name of each watchlist row is a
button in the link colour (underlined while open; no chevron: at 360 px the row has about 78 px for the ticker beside
the price and the three 44 px buttons). A tap opens that security on the glasses (`openMarketFromPhone`: Markets first
when the glasses show another module, the watchlist cursor on its row so a double-click comes back to it, then the same
page a click opens) and, under the row, its sections; a second tap closes them. One ticker is open at a time. A click on
the glasses opens the same ticker's sections on the phone. The sections are the glasses' pages in HTML: the intraday chart first (or one line when it has no series), then
facts, the valuation sum and forward multiples (side by side from 480 px of card width), quarterly EPS, fiscal
years, then the EPS, EBIT and segment charts and the source line. The Charts button at the start of the panel
jumps to the first chart.
Providers without company support show the quote detail. Company read errors are shown in the ticker panel.
The phone and glasses share the ticker read on open. A watchlist refresh keeps the panel's
charts and open tables while its data, language and width are the same.

**Chart rules on the phone** (the dataviz method; colours are tokens on `.cv` in `app/index.html`). Since 2026-12-11
the same axes as the glasses, in both themes. Axis labels are the 12 px face drawn at 0.82 scale (about 10 px),
smaller than the values on the bars, and the plot uses the space that frees. Y labels (`.cv-y`) and period labels
(`.cv-tick`) are in the muted token, axis lines (`.cv-axis`) in the text token, and gridlines plus the zero line
(`.cv-grid`, `.cv-zero`) in the control-line
token. Actuals in the accent, estimates hollow (the accent outline on an 18 % accent wash), LTM after a wider gap; bars
at most 24 px wide with a 4 px rounded data end and a square base; a value on every bar. A label is never clipped: when
the labels are wider than their slot they drop the currency's mark (the title names the currency), then go on every
other bar counted back from the latest. Period labels use the page's short name and shorten the same way as on the
glasses when they would overlap (every figure is in the tables above). Segments: five hues checked with the dataviz validator on both surfaces (light `#2a78d6 #1baf7a #6250d6
#e87ba4 #eda100` on `#ffffff`, dark `#3987e5 #199e70 #9085e9 #d55181 #c98500` on `#161616`: adjacent pairs pass CVD and
normal vision; light aqua, magenta and yellow are under 3:1 on white, so every column carries its total, the legend its
values and the Numbers table every figure), no orange (Eugene's rule) and no red (a loss reads as red), grey for the
sixth or 'Other'; a 2 px surface gap between pieces; the net mark ringed in the surface colour. Text uses the text
tokens, never a series colour. Each bar has a `<title>` (period and value), each chart an accessible name listing its
values, each segment chart a 'Numbers' table (segments by period, then the total).

**Demo data** (`app/src/markets-demo.ts`): every invented equity has a company view, so reviewers and screenshots see
each page without Bloomberg; the provider says `company: true` and its source stays 'Demo data'. Two are written out
by hand for the two shapes of his workbook screens: Fabrikam Instruments (FBKM, a profitable grower, fiscal year to
January, a negative Corporate line in segment EBIT) and Relecloud Launch Systems (RLCD, new in the default watchlist: a
loss-maker whose segments turn profitable one by one while Deep space loses more each year; no P/E on a loss, 'n.m.').
The others are worked out from their quote and two consensus years (`generatedView`: EPS, revenue and EBIT agree after
a 22 % tax; segments add up to each year). Years count from the current year, so the pages read as a December view
whenever the demo runs. The quote detail's FY1 and FY2 are the company view's next two fiscal years.

Number style (his workbooks): amounts in millions with thousands separators in the interface language, negatives in
brackets ('(3,505)'); EPS with the currency's mark ('$4.90', 'HK$1.35', '£0.48', else the code: 'CHF 2.00'; a loss
'($0.38)'); multiples '13.5x', and 'n.m.' for a loss, zero or 1,000x and over; shares in millions.

Previews (Demo data only; `.local/company-preview/` in the worker's worktree, not tracked): every glasses page of
Fabrikam and Relecloud in Terminus 6x12 (English), Relecloud in Japanese and Fabrikam in German in UW ttyp0 8x15
(`glasses-<ticker>-<lang>-<font>-<page>.png`), and the phone card at 360 and 412 px, light and dark, with Fabrikam,
Relecloud and the Twelve Data quote and terms line open (`phone-<state>-<width>-<theme>.png`).

Axes (2026-12-11, Demo data only, `.local/markets-chart-axes/`, not tracked): the glasses chart pages of Fabrikam,
Relecloud and the Demo 500 index, and the same charts on the phone in the light and dark themes.

Analysts / ANR (2026-12-11, Demo data only, `.local/markets-analysts/`, not tracked): glasses overview with forward
analyst counts, ANR (`2Y`, `5Y`, `6M`, Japanese, and FMP bars-only), Analysts broker list last page, and phone dark/light
ANR panel (with `6M/1Y/2Y/5Y` chips, green/tan/red bars, target/price lines, spread area panel, and scrolling broker
table — no orange in the phone palette).

Demo and Capital IQ Mock intraday prices use a seeded geometric walk with an opening gap, larger moves near
the session edges and occasional jumps. The final bar matches the fixture quote. Demo index pages also include
three months of seeded weekday closes before the intraday page. Both sources' ANR price and target histories use
seeded paths. Refreshed glasses previews in the worker's worktree show the Demo chart and ANR changes
(`.local/markets-chart-axes/`, `.local/markets-analysts/`) and all ten Northwind Robotics pages
(`.local/markets-capital-iq-mock/`).

## Intraday chart

`GET /api/markets/intraday` uses the pairing token and the private-host gate. Bloomberg sets `intraday: true` on its
entry in `capabilities.markets.providers`. A provider with no intraday support answers HTTP 404
`{ ok: false, error: 'not-supported' }`. An unknown symbol is 404 `unknown symbol`. A window with no usable bars is
502 `no data`. The app draws the chart (the Markets app worker); this route only returns the series.

The bridge asks for the last four days (96 hours, inside the worker's five-day limit) of 5-minute bars and keeps the
bars whose exchange date is the latest bar's exchange date. That is today's session when it has started, and the
previous session before the open, after a weekend, or on a holiday. A session that trades across local midnight
(some futures, currencies) shows that latest date only, not the earlier part of the same trading day.

`live` is true when that date is today in the exchange zone and the latest bar is at most 30 minutes old (a bar up
to one minute ahead of the bridge clock still counts). There is no separate market-status field: a cash close more
than 30 minutes ago is not live, even on the same date.

The exchange zone is `ID_MIC_PRIM_EXCH` when that MIC is one the bridge maps to an IANA name (so New York and London
follow daylight saving). Otherwise `TIME_ZONE_NUM`. FLDS names that field only "Time Zone Number" (a double). A
number from -12 to 14 is read as hours from UTC. On 2026-12-10 the three names that returned it (IBM, 700 HK, CL1)
also had a mapped MIC, and that hour offset gave the same date as the MIC. SPX Index and EURUSD Curncy returned
neither field, so their session date is the UTC date. A US cash session finishes in the UTC evening, still on the
New York date, so those bars keep the right date. The check records which source was used (`zone=mic`,
`zone=offset` or `zone=utc`).

`previousClose` is `PX_YEST_CLOSE` when the session date is today and Bloomberg returned it: that field is the close
before today. When the session is an earlier date, `PX_YEST_CLOSE` is that session's own close, so the baseline is
the last bar of the previous date in the four-day window (`previous=prior-session`). It is omitted when the window
has no earlier session. `open` is the first bar's open; `high` and `low` are the max and min across every bar of the
session, including bars the chart does not plot; `last` is the last bar's close. `currency` is the quote's `CRNCY`,
with a minor unit left as Bloomberg spells it (`GBp`), the same rule as detail since 1.0.242.

Points are `{ t, close }` in UTC, oldest first, at most 120. A session with more bars (a 24-hour currency day is
about 288 five-minute bars) is thinned evenly; the first and the last bar stay. The worker does not invent a bar:
`gapFillInitialBar` is false.

The chart is cached per provider and symbol: 60 seconds while `live` is true, 15 minutes when it is not, one
request in flight per key. A failed read returns a chart from the last 30 minutes with `stale: { error }` and the
original `asOf`.

The worker sends one `IntradayBarRequest` on `//blp/refdata` (read only: no subscription, no order service). The
Core Developer Guide's intraday bar event types are TRADE, BID, ASK, BEST_BID and BEST_ASK, one type per request,
with start and end in UTC. Interval here is 5, and the worker rejects an interval outside 1-60 or a window longer
than five days. Bid ticks are published as BID or BEST_BID depending on the exchange. The request tries TRADE, then
BID, then BEST_BID, and keeps the first type that returns a bar. On 2026-12-10 TRADE answered every name that was
checked: SPX Index (82 bars), IBM US Equity (81), 700 HK Equity (70), EURUSD Curncy (260, thinned to 120) and
CL1 Comdty (198, thinned to 120). BID and BEST_BID were not needed. 700 HK was not live, and its baseline was the
prior session's last bar: the read was before the Hong Kong open, so the latest bar's exchange date was not today.
The others were live, and the baseline was `PX_YEST_CLOSE`. The check prints counts and shapes only.

`IntradayView` is `{ symbol, source, asOf, delayNote?, currency?, session: 'YYYY-MM-DD', live, intervalMin,
points: [{ t, close }], previousClose?, open?, high?, low?, last? }`. `session` is the exchange date. The wire
does not include the event type, the zone source or which close was used; `node scripts/markets-fields.mjs --intraday`
prints those, plus counts and shapes, and no price. The glasses and the phone draw this series with the axes
described in 'Intraday price' (2026-12-11).

## Persistence, saved-first rendering, quota visibility and call savings (2026-12-11)

- **Show saved first, then refresh**: every Markets view on both the glasses and the phone (watchlist, quote/detail, intraday chart, index 3-month daily chart, and company pages) renders the newest saved data at once with its data time (`data HH:MM`) and **no spinner**, fetches fresh data in the background, replaces the view when fresh data arrives, and keeps the saved view with the existing `(old)` / `old: ...` marker if refresh fails.
- **Phone persistence (`app/src/markets-cache.ts`)**: IndexedDB store (`hud-desk-markets-cache`; since 2026-12-18 watchlist securities only, no LRU eviction: see 'Markets cache', synchronous in-memory mirror hydrated on startup, memory fallback if IndexedDB fails) persists FMP and Twelve Data quotes (with time), profiles, company fundamentals & estimates (valid for the UTC day), index daily history (valid for the UTC day), intraday bars (appending only bars after the last saved bar; closed sessions treated as final for their exchange day), and rendered watchlist/security snapshots across reloads. Call/credit counters stay accurate (cache hits cost 0).
- **Bridge persistence (`bridge/markets-cache.mjs`, `bridge/markets.mjs`, `bridge/markets-bloomberg.mjs`)**: disk cache under `.local/markets-cache/` (gitignored, SHA-256 flat filenames, `0o700`/`0o600`, never logs values; since 2026-12-18 watchlist securities only and no size cap: see 'Markets cache') sits behind memory caches and survives bridge restarts. Bloomberg company views moved to the Markets cache on 2026-12-18; detail/estimates are cached for the UTC day (and refreshed on demand via `?refresh=1`) while repricing with short-lived quotes (`10 s`, memory-only). Bloomberg intraday fetches incrementally from the last saved bar onward (`intraday(..., { sinceMs })`), skipping redundant same-day BDP calls and keeping closed sessions final for their exchange day; 7-day disk stale fallback applies on failures.
- **Background top-up (`createMarketPrefetcher`)**: after the watchlist opens, unsaved watchlist equities not yet cached today are prefetched one at a time (initial 3 s delay, 20 s spacing -> at most 3 tickers/min) only while Markets is open, skipping indices and stopping immediately when Markets closes or on rate-limit/key/offline errors.
- **Refresh forces fresh**: clicking **Refresh** on the phone, choosing **Refresh** in the glasses long-press menu, or pressing `Ctrl+R` passes `{ refresh: true }` (`?refresh=1` on the bridge) to force a fresh read of what is on screen.
- **Diagnostics timing**: each Markets view records a retained Diagnostics line with `saved Nms / fresh Nms` (`saved -` on a cold read).
- **No blank rows**: every watchlist row without a usable price shows `?` and an explicit reason (`Today's calls used up, resets HH:MM`, `Not in your FMP plan`, `Add your FMP key in Settings`, `FMP data unavailable`, or `no price`); returning from Settings to Markets or switching source radios triggers a quote read whenever any placeholder row lacks a price and status.
- **Minimal quota line**: daily usage stays hidden in **Settings > Markets** and hidden under the watchlist below 80% of the free allowance (and hidden on paid plans whose allowance is unknown, until a daily-limit response arrives). From 80% to 99% of free allowances (FMP 250 calls/day resetting 20:00 UTC; Twelve Data 800 credits/day resetting 00:00 UTC), the watchlist's `#markets-source` line appends e.g. `FMP: 212 of 250 calls today, resets 04:00`; at 100% or after a daily `429`, it shows the daily-limit sentence.
- **Call savings**: reopening a saved FMP company page on the same UTC day costs **0 FMP calls** (reuses saved quote + profile + fundamentals; explicit Refresh bypasses it). In the combined radio (**Twelve Data + FMP**), watchlist, company, and detail reads pass Twelve Data's quote directly into FMP so FMP `/stable/quote` is **never** called unless Twelve Data fails.

## Markets cache (2026-12-18)

A local cache of data the user's own subscription or key already returned, so a company view does not pull closed
periods again. It is a cache, not a database: it is kept only for the user's watchlist, it is never sent anywhere else
(not redistributed, not uploaded, not shared between users), and Clear deletes it. One policy for every source,
in `app/src/markets-cache-policy.mjs`, used by the PC bridge and by the phone:

- **For whom**: only securities on a watchlist. The PC caches for a PC source (Bloomberg; later Capital IQ, Yahoo)
  under `.local/markets-watchlist-cache/` (`bridge/markets-watchlist-cache.mjs`) and, for details and intraday bars,
  `.local/markets-cache/` (`bridge/markets-cache.mjs`). The phone caches for a phone-key source (Twelve Data, FMP)
  in IndexedDB (`app/src/markets-cache.ts`). A security opened but not on a watchlist is read whole and kept in
  memory for that session only; nothing of it is written to disk or IndexedDB.
- **Deletion**: removing a security from a watchlist deletes its cached data at once (bridge: on the settings write;
  phone: when the desk's settings answer carries the new list). At bridge start, any cached security no longer on a
  watchlist is deleted. Settings > Markets shows `Cached on your PC: N securities, X MB` (a PC source) or
  `Cached on your phone: N securities, X MB` (a phone source) with **Clear**, which deletes the whole cache there.
- **Retention**: dated rows older than five years are dropped, on every write and at bridge start / app open.
  `CACHE_HISTORY_YEARS = 5`; on the PC `config.local.json` `markets.cacheYears` (1..20) overrides it. With the cache,
  the company view shows only years inside the window (a June fiscal year can show four reported years instead of
  five at the edge of the window).
- **No other expiry**: data of a watchlist security stays day after day and across bridge restarts and app releases.
  There is no age- or size-based eviction. The bridge entries carry a schema or field version instead of the bridge
  version, and phone provider data a cache schema instead of the app version, so a release does not discard them.
  The phone keeps `MARKETS_CACHE_LIMIT_BYTES` (50 MB) only as a guard against the WebView quota: over it a new entry
  stays in memory and no watchlist entry is evicted. Measured: 30 watchlist securities with five years of daily
  rows, statements, estimates, earnings, segments and a company snapshot take 2.94 MB (tests/markets-cache.test.mjs).
- **What is read again (the TTLs)**:
  - closed periods (fiscal years and reported quarters, their consensus, segments of a closed year, ANR weekly and
    monthly points before today): never, except the last two periods once after a new report or an earnings date
    (restatements); a read before the earnings date, or in the 36 hours after it, is repeated once after that window;
  - current values (forward consensus, open-quarter consensus, targets, ratings, the analyst summary and broker list,
    shares and net debt, today's ANR point, FMP estimates and earnings dates, Twelve Data earnings): after 12 hours
    (`CACHE_VOLATILE_TTL_MS`), and once after an earnings date;
  - the price: the route's short quote cache, never the history cache. **Refresh** reads everything again.
- **Incremental reads (Bloomberg)**: fiscal history asks only from the second-to-last stored period to the latest
  reported one; ANR history keeps its weekly and monthly grids (Bloomberg's ACTUAL periodicity anchors its points on
  the request end date, so a grid keeps its first anchor) and asks only for the anchors that have passed (none on most
  days), plus one short daily request for today's point. FMP charges per call, not per row, so the phone saves calls
  by not asking for statements and segments until an earnings date has passed (or 92 days without a known date).
- **Answer at once**: a cached company view older than 12 hours is answered at once with `refreshing: true`, and the
  bridge reads the changed blocks in the background; the phone and the glasses ask again every 3 s (at most 15 times)
  and redraw with the new data time. The warm-up keeps watchlist equities current in the background (bridge start
  plus 60 s, then hourly checks; one security at a time, 3 s apart, paused while someone is reading, stopped by a
  closed Terminal). Config: `markets.cache: { warm, warmEveryMinutes, staleHours }`.

Measured 2026-12-17 UTC with `scripts/markets-cache-measure.mjs` on two watchlist equities (Bloomberg Terminal on the
bridge PC; request counts and times only). The 19 next-day requests are the current values: 7 forward, 6 fiscal-year,
1 open quarter, analysts, brokers, today's ANR point and the quote; none for fiscal history, segments, reported
quarters or the ANR grids. "Second open" in the after column ran past the 10 s quote TTL.

```
open                           before            after
-----------------------------  ----------------  ---------------------------
cold (empty cache)             33 req, 23.4 s    33 req, 22.8 s
second open, same bridge        0 req,  0.0 s     1 req (quote), 1.7 s
after bridge restart            1 req,  2.1 s     1 req (quote), 1.6 s
next day                       33 req, 30.2 s     answer 1.6 s from cache;
                                                  19 req, 15.2 s background
after a bridge release         33 req (cache     as after a restart
                               discarded)
cold open after warm-up        33 req, about     3 req (quote, intraday),
                               23 s              company 1.7 s
```

## Config (`bridge/config.local.json`, all optional)

```
"markets": {
  "enabled": true | false,          // false: no Markets module; true: offered even with no usable provider
  "quoteTtlMs": 10000, "detailTtlMs": 60000,
  "cacheYears": 5,                  // Markets cache history window in years (1..20)
  "cache": { "warm": true, "warmEveryMinutes": 60, "staleHours": 12 },  // watchlist warm-up and SWR age
  "bloomberg": { "enabled": true, "python": "<path to python.exe with blpapi>", "host": "127.0.0.1", "port": 8194,
                 "connectMs": 3000, "requestTimeoutMs": 12000, "idleMs": 600000 }
}
```

The settings (chosen provider, watchlists) are in `.local/markets/settings.json`. A first watchlist for Bloomberg:
`SPX Index`, `NDX Index`, `HSI Index`.

## Seams for later work

- **One UI for both apps**: `app/src/markets.ts` (rows, row 0 label, detail lines, error words) takes only the contract
  shapes and has no screen code, so HUD Markets' entry (`app/src/markets-entry.ts`) can draw the same list and detail
  pages after the contest. `MarketsSource` is the data seam for bridge, Demo and phone-side sources. Company
  and intraday reads are optional.
- **News per ticker**: `GET /api/markets/quotes?symbols=` already serves any symbols; a per-ticker News list would
  add a provider call (or a Reader News feed per symbol) behind a new detail-page menu row. Not built.
- **WhatsApp commands from Messaging**: the routes take plain query strings and answer short JSON, so a Messaging
  command handler can call `quotes` / `detail` and write `detailLines()` as text. Not built.

## Share a company analysis

Choose **Share** on the phone's company view or from the G2 company menu. Select
**WhatsApp** or a mailbox address to send immediately. You can change the format before
sending. PDF is the default and the app remembers the last format across phone and
glasses. A successful send closes the picker and briefly displays a status message.
After a refusal, select the same destination in the open picker to retry.

- **PDF** sends one searchable A4 portrait document with vector charts.
- **A4 images** attaches separate PNG pages to one email. WhatsApp receives each A4 page
  as an inline photo, in order, with a caption on the first photo. If a page is refused,
  the share stops. Retry from the same share screen within 10 minutes to continue from
  that page. If delivery is uncertain, check the chat before sharing again.
- **Markdown** puts the tables and source in the email body with a Markdown
  attachment. The HTML email uses monospace tables that scroll sideways when needed.
  WhatsApp receives the tables in monospace code blocks. Longer reports go as one
  Markdown attachment. The text explains that the charts are omitted.

PDF and PNG use the same A4 layout with the ticker, company name, date, page numbers and source
data time on each page. The first row pairs Intraday with Valuation, and the next row fits Forward
multiples, Quarterly EPS and Fiscal years into as many columns as their text allows. The four
financial charts form a two-by-two grid when they fit. The analyst summary sits beside its
target, price and spread charts. The full-width broker table repeats its column headings at page
breaks. WhatsApp photos are rendered at a 1,600 px long side. The paired PC uses its installed
Chrome or Edge for print output. Text also works without either browser. Demo mode simulates
delivery in the app.

For email, open **Settings > Email**, expand **Email accounts > Advanced > Add a mailbox**,
and copy the setup command for your mail provider. Run it on the PC hosting your bridge.
Use a distinct account ID for each mailbox, such as `--account personal` and
`--account work`. Each available
mailbox then appears by address on the share sheet and sends from that account to its own
address. See the [Email setup guide](email.md#bridge-setup).

Market data stays subject to your data provider's terms. The bridge verifies connected
mailboxes and the WhatsApp self-chat to keep delivery personal. The share request carries
the selected mailbox ID and the bridge takes the recipient from that account. Gmail verifies
the authenticated profile. IMAP/SMTP requires login names that match the mailbox address.

## Phone bar and a shared picture (2026-12-10)

The phone's bottom bar is icons only (Eugene: "do i need any text at all? why not just icons?"). Coding, Email,
Messaging, Reader, AI Chat, Markets and Settings are seven 44 px targets, evenly spaced, and they fit a 320 px
phone (316 px in the model of tests/phone-style.test.mjs; also 360 and 412). The shown page's icon sits on a
filled pill, drawn in the pill's ink (black on the green pill in the dark theme, 11:1; the accent on the light
tint, 5.4:1) so the icon stays visible. Each name is the button's accessible name and its long-press hint, not drawn. Only a bridge that
offers every module shows seven buttons. The labelled bar overflowed 360 px (German 393 of 352 at 12 px); a 10 px
name was tried and reverted because it broke the four-text-sizes rule.

Sharing a glasses picture of the Markets pages (phone 'Glasses picture') shows a licence line while the source
is Bloomberg, Twelve Data or FMP: "Market data on this picture is licensed to you; check your data provider's terms
before you share it." (nine languages, `shotMarketsLicence`).
Demo data shows no line. Coding, Email, Messaging
and AI Chat keep their own line. `app/src/share.ts` `sharePictureNote`.

## Not done (2026-12-10)

- His G2 and phone check, including the icon-only bar and the Markets licence line.
- No Ctrl+1..6 shortcut for Markets (Ctrl+1..5 stay Coding .. AI Chat, Ctrl+6 Settings); row 0, the phone bar and
  Ctrl+Shift+P reach it.
- No per-ticker alerts, multi-session price history, News or WhatsApp commands. The intraday chart shows one
  session: today's, or the last one before the open (Bloomberg through the bridge's `GET /api/markets/intraday`,
  section 'Intraday chart'; Twelve Data and Demo on the phone). The company view charts fundamentals only. No trading
  of any kind.
- Company view (worker markets-company-app, 2026-12-10): not seen on his G2 or phone yet; Bloomberg's live answer not
  drawn yet (the app was built against the contract and Demo data; the bridge route merged the same day). No
  EBITDA, capex, cost lines or cash flow pages (the contract has none), no geographic segments, no per-bar tap
  tooltips on the phone beyond each bar's `<title>` (every value is on the bar or in a table).
- `site/` and the store description do not mention Markets yet (the coordinator writes those at release).

## HUD Markets on the phone

On 2026-12-10 Eugene chose Twelve Data with each user's own free API key for phone-only quotes and invented Demo data for reviewers. The standalone package opens Markets without a PC, pairing code or key. A local build with an explicitly allowed bridge origin can also pair for Bloomberg. The phone provider returns the same detail and quote fields as the bridge. The networking probes, provider options and pack steps are in [HUD Markets phone networking and packaging](markets-phone.md). The [draft store listing](../store/hud-markets.md) records the BYOK licensing question and attribution.
