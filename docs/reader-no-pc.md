# Reader without the PC bridge: adding and fetching articles (scope)

Updated: 2026-12-19 UTC. Status: scope only. No product code, no beta. Worker reader-no-pc-scope (Claude Opus 5.5).
Option a and its upload step (section 2a, step 6) are built: worker reader-paste, 2026-12-19, `docs/reader.md` 'Save from
Chrome without the PC'. Differences from this scope: a teaser is not marked partial on the phone (the bridge does not mark
a page sent from a browser either); the upload route uses the bridge token (`POST /api/reader/phone-copy`), not the
add-only key.

Eugene, 2026-12-19: he wants the posts to say the PC bridge is optional for the Reader too. "PC bridge optional but we
need it for the daily fetches." Today, without the bridge, the Reader only reads copies saved earlier
(`docs/reader.md` "Reading without the PC", line 1495). Every way in needs the bridge (`docs/no-pc.md:24`: "Reader
intake, PC Library and processing: Needs the PC").

This document answers: what the plugin can do on the phone alone, five ways to add articles without the PC, one
recommendation with the wording the posts can use, and the open questions.

## 1. Constraints (checked in code, docs and with probes)

### 1.1 What the plugin's WebView can fetch

- **The whitelist does not block.** `app/app.json` ships `"whitelist": []` for the `network` permission. Even's
  networking page says "Anything not in the whitelist is blocked", but with `[]` the phone reaches the user's bridge,
  Twelve Data, FMP, OpenRouter, Open-Meteo and Chesly (`docs/markets.md:300-306`, checked on Eugene's phone
  2026-12-10, beta 1.0.244; `docs/growth-options.md:27-43`). Listing one origin could block every bridge origin, so the
  list stays `[]`. A new phone-side service therefore needs no manifest change, only a line in the permission's
  `desc`.
- **CORS is the real limit.** The plugin runs at `http://127.0.0.1:<port>` inside the Even app
  (`docs/chesly.md:63`). A `fetch()` to another site gets its body only when the site answers with
  `Access-Control-Allow-Origin` for that origin (or `*`). Probe 2026-12-19 UTC (curl, `Origin: http://127.0.0.1:12345`,
  final response after redirects):

  ```
  URL                                                   HTTP  ACAO
  ----------------------------------------------------  ----  ------------------
  feeds.content.dowjones.io/public/rss/RSSWorldNews      200  *
  rss.nytimes.com/services/xml/rss/nyt/HomePage.xml      200  *
  feeds.bloomberg.com/news.rss                           200  localhost (no)
  feeds.bbci.co.uk/news/rss.xml                          200  none
  www.cbc.ca/webfeed/rss/rss-topstories                  200  none
  www.theguardian.com/international/rss                  200  none
  www.economist.com/latest/rss.xml                       200  none
  feeds.washingtonpost.com/rss/world                     200  none
  www.scmp.com/rss/91/feed                               200  none
  theprovince.com/feed                                   200  none
  hnrss.org/frontpage                                    200  none
  www.reddit.com/r/news/.rss                             403  none
  www.bbc.com/news (article page)                        200  none
  www.theguardian.com/international (page)               200  none
  en.wikipedia.org/wiki/Main_Page (page)                 200  none
  r.jina.ai/https://example.com/                         200  echoes origin
  ```

  Notes: Bloomberg answers `Access-Control-Allow-Origin: localhost`, which does not match `127.0.0.1`, so the
  WebView refuses it. Jina's preflight allows the `authorization` header. The probe ran from the PC through its proxy,
  not from the phone; a site can answer a phone differently.
- **Result:** the phone can read 2 of the 12 probed feeds itself, and **no article page**. Every article fetch needs
  a server: the user's PC (today), a third-party reader API, or a relay we run. This is also why the 2026-11-30
  bookmark exists: the Even WebView "cannot read another site's page" (`docs/reader.md:666-669`).

### 1.2 Can the plugin receive a shared link or page without the bridge?

- **No share target, no deep link.** The Even Hub SDK (`@evenrealities/even_hub_sdk` 0.0.16, the version in
  `app/package.json`) offers these app calls only: user and glasses info, local storage, location, album and camera
  pictures, the glasses page containers, microphone and IMU (`dist/index.d.ts`, `enum EvenAppMethod`, lines 7-40).
  The launch source is `'appMenu' | 'glassesMenu'` only (lines 66-80); there are no launch parameters, no URL scheme
  and no Android intent. A plugin cannot appear in Android's share sheet: the share target today is a web app on the
  bridge's origin, installed from Chrome (`docs/reader.md:802-859`; "the Even app's WebView cannot install web apps",
  line 825).
- **No localhost handoff.** The Even app serves the plugin on `127.0.0.1:<port>`, but that is the Even app's own file
  server: a request from Chrome to it does not reach the plugin's JavaScript, the port is the Even app's choice, and it
  only exists while the Even app runs. Chrome would also treat an https page calling `http://127.0.0.1` as mixed
  content or a Local Network Access request. Not usable.
- **The clipboard works, by hand.** A user can long-press and Paste into a text field in the plugin: users already
  paste API keys into the phone's key fields (`app/src/phone-key-field.ts`; Chesly, FMP, Twelve Data, OpenRouter).
  `navigator.clipboard.readText()` needs a secure context and permission; MDN lists it as widely available since April
  2024, but whether the Even app's WebView grants it is **not known** (no test on a phone). Size: Android's Binder
  buffer is "currently 1MB, shared by all transactions in progress for the process" (Android
  `TransactionTooLargeException` reference), and Java strings are UTF-16, so keep a clipboard payload well under
  500,000 characters. An article's cleaned text is usually 10,000-60,000 characters.

### 1.3 Storage on the phone

`app/src/offline-store.ts`: IndexedDB of the WebView first (`navigator.storage.persist()`, quota from
`navigator.storage.estimate()`), else the SDK's `setLocalStorage` in chunks (lines 10-31). Limit 100 MB by default,
25 MB to 1 GB in Settings, also 90 % of the reported quota (`OFFLINE_DEFAULT_LIMIT_MB`, `OFFLINE_LIMIT_CHOICES_MB`,
lines 21-22; `docs/reader.md:1508`). Text and structure only, no images (`docs/reader.md:1510-1511`). A 50,000-character
article is about 0.1 MB, so storage is not a limit. *Keep on phone* pins a copy against eviction (`docs/reader.md:1507`).

### 1.4 Background work

None while the app is closed. The SDK has foreground enter and exit events (`dist/index.d.ts` lines 875-876) and no
background task, alarm or push API. `app/src/offline-sync.ts` runs 4 s after the bridge answers and every 15 minutes
**while the app is open and connected** (`docs/reader.md:1522-1527`). So without the PC, "daily fetches" can only be
done by (a) a server on a schedule, or (b) the phone at the moment the user opens HUD Desk.

### 1.5 What the app already has that a no-PC path can reuse

- `extension/lib/send-core.js`: `copyPage` (line 170, the bookmark's DOM cleaning, browser code) and `sharedLink`
  (line 145, link extraction from share payloads).
- `extension/lib/page-access.js`: `pageAccess`, `partMissing` (lines 51-55): paywall-teaser detection, browser code.
- `@mozilla/readability` is a dependency of the bridge (root `package.json`), not of `app/`; it runs on a browser
  `DOMParser` document, so the app can bundle it. `bridge/reader-markdown.mjs` (494 lines) is the conversion to reader
  text; it uses linkedom on Node and would need a browser port of the parts the app needs.
- `app/src/phone.ts:647` `readerAway()`: while the bridge is away the phone's Reader page shows the offline list and
  **hides the add card** (`docs/reader.md:1552-1554`). That card is where a no-PC paste would go.

## 2. Options

Each option: how it works end to end, what works without any PC, privacy, cost and limits, terms, effort.
Effort is for one worker, including the nine i18n files and tests.

### a. "Copy for HUD Desk" bookmark and paste (no service at all)

**How it works.**

1. Phone Chrome, on the article: the user taps a second bookmark, *Copy for HUD Desk*. It runs the existing
   `copyPage` cleaning (no scripts, styles, frames, media), keeps `<article>` or `<main>` when the page is larger than
   the clipboard budget, and puts `HUDDESK1`, the URL, the title and the cleaned HTML on the clipboard, at most about
   300,000 characters.
2. Copying needs a user gesture (`navigator.clipboard.writeText`, with `document.execCommand('copy')` as the
   fallback). A tap on a bookmark from the address bar may not count as one, so the bookmark shows a small note at
   the top of the page with a **Copy** button. That tap is a gesture. The same note style as the current bookmark
   (`docs/reader.md:684-689`).
3. The user switches to the Even app > HUD Desk > Reader. The add card (now shown also while the bridge is away) has
   **Paste page**: a text field (long-press, Paste), plus a **Paste** button that tries `navigator.clipboard.readText()`
   first and falls back to the field.
4. The phone checks the `HUDDESK1` header, parses the HTML with `DOMParser` (no script runs in a parsed document), runs
   Readability and `pageAccess`, converts to reader text and structure, and saves it in the offline store with *Keep on
   phone* on and source label = the site's host. A teaser is saved and marked partial, as on the bridge.
5. The glasses' Reader list shows it at once under Clipped with `|P`; it reads from the phone as any offline copy.
6. When the bridge is back (optional): the sync sends the phone-only copy to the bridge as a page (a new bridge route
   with the bridge token, or the existing `/api/reader/page` with the add-only key), so it joins the PC library. Until
   then it stays phone-only.

Plain text works too: select all, copy, Paste page. Without the header, it is saved as pasted text.

- **Without any PC:** yes, all of it. It also works with no internet after the copy (the parse is local).
- **Privacy:** nothing leaves the phone. Android's clipboard is shared: a keyboard's clipboard history (Gboard) can keep
  the text, and Android 13+ shows a toast when an app reads it. Say so in one line.
- **Cost and limits:** free. Two taps more than the PC bookmark (Copy, then switch app and Paste). No images. A site
  with a very large DOM is cut to its article element; a page where the bookmark's script does not run or fails falls
  back to select-all text copy (not tested which sites). Chrome on Android adds bookmarklets by hand (edit a bookmark's URL), as today.
- **Terms:** the user's own browser shows the page; HUD Desk copies what is already on screen. No paywall bypass, no
  archive scraping, no server fetch. Same position as the 2026-11-30 bookmark (`docs/reader.md:666-673`).
- **Effort:** about 3-4 days. Files: `app/src/reader-send.ts` (the no-PC bookmark text, built on the phone),
  `extension/lib/send-core.js` (a clipboard mode for the shared code), a new `app/src/reader-paste.ts` (header parse,
  Readability, conversion; a browser port of the needed parts of `bridge/reader-markdown.mjs`), `app/package.json`
  (`@mozilla/readability`, about 40 KB minified), `app/src/offline-store.ts` (a phone-only source kind),
  `app/src/phone.ts` (show the add card while away), `app/src/reader-module.ts` (list a phone-only copy), nine i18n
  files, tests. Step 6 (upload to the bridge later) adds about 1 day and a bridge route.

### b. A hosted relay or inbox

**How it works.** A small Cloudflare Worker with KV (or D1). Each phone makes a key pair and an inbox id; the setup
address (same format as today's `<origin>/share/#key=...`) carries the inbox id and the public key in the fragment.

1. The share page (a static copy of `bridge/share/` on a public https origin, for example the project site, so
   Android's share sheet works without the bridge), the bookmark and the desktop extension post to
   `POST /inbox/<id>` with the add-only key. They **encrypt** `{ url, title, html? }` with the phone's public key
   (WebCrypto), so the relay stores ciphertext only.
2. The phone pulls `GET /inbox/<id>` with its read key when HUD Desk opens and every few minutes while open, decrypts,
   and runs step 4 of option a on a page. A link alone still has to be fetched: by the PC when it is back, or by option
   c with the user's key.
3. Variant b2 (the "daily fetches"): the relay also fetches feeds and public articles on a cron and keeps them ready.
   That is HUD Desk Cloud Stage 2 (`docs/cloud-plan.md:50`, `:211`, `:250`): the relay then sees the URLs and the
   article text (no end-to-end encryption possible, because the server reads the page).

- **Without any PC:** b1: Android share sheet and bookmark one-tap send, read when the app opens; link-only shares need
  option c or wait for the PC. b2: everything except subscriber-only papers, PDFs/EPUB conversion and PC Library.
- **Privacy:** b1: the operator (Eugene) sees inbox ids, sizes, times and client IP addresses, not URLs or text.
  b2: the operator sees each user's feeds, URLs and article text; needs a privacy policy, retention rules and deletion
  (`docs/cloud-plan.md:218-228`).
- **Cost and limits (Cloudflare docs, 2026-12-19):** Workers Free: 100,000 requests/day, 10 ms CPU per request, 5 Cron
  Triggers. KV Free: 100,000 reads/day, 1,000 writes/day, value up to 25 MiB, 1 GB. Workers Paid $5/month (10M requests,
  30M CPU ms). b1 fits the free tier for hundreds of users (a few writes per user per day; the 1,000 writes/day is the
  first limit). b2 needs Paid: Readability on a page takes more than 10 ms CPU.
- **Who runs it:** Eugene (an account, a domain, monitoring, abuse handling). An inbox endpoint that accepts posts is a
  spam target: rate-limit per key, cap size (the 5 MB the bridge accepts is too much; 1 MB), expire unread items after
  7 days. Even Hub review of a plugin that talks to a developer-run server: not checked.
- **Terms:** b1 moves what the user's browser already has; same as option a. b2 is a server fetching publishers' pages
  for many users: publishers' terms and robots rules apply to the operator, and a fetch service must not become an open
  proxy (keyed users only, https public hosts only, as `assertPublicUrl` does on the bridge).
- **Effort:** b1 about 5-7 days plus operations (Worker, KV, crypto in three clients, the static share page on a public
  origin, setup UI, tests). b2 is the Cloud Stage 2 project (weeks; see `docs/cloud-plan.md`).

### c. A third-party reader API with the user's own key (phone-side, like Chesly and FMP)

**How it works.** Settings > Reader > *Fetch without the PC*: the user pastes their own key. *Add link* on the phone
(and links pasted from the share sheet's Copy) call the service from the WebView; the answer is converted and saved
as in option a step 4.

```
Service          Free                    Paid                   CORS from phone
---------------  ----------------------  ---------------------  ----------------
Jina Reader      10M tokens per new key  $50 per 1B tokens      yes (probed)
Firecrawl        1,000 pages/month       $19/mo, 5,000 pages    not checked
Readwise Reader  30-day trial            $7.99/mo yearly        not checked
```

- **Jina Reader** (`https://r.jina.ai/<url>`; jina.ai/reader, jina.ai/pricing, terms of 2026-05-04): 20 requests/minute
  without a key, 500 with one. 10M free tokens is about 2,000-3,000 articles. CORS confirmed by the probe above
  (origin echoed, `authorization` allowed). Its pages say nothing about paywalls; it fetches as an anonymous visitor, so
  a paywalled article returns the teaser (then the existing teaser detection marks it partial). It offers
  `X-Set-Cookie` and `X-Proxy-Url` headers: HUD Desk must **never** send a user's cookies or a proxy through them (that
  would hand a subscription session to a third party). Terms: "Customer is liable for all activities ... including the
  activities of any end user" (section 3.6); a user with their own key is the customer. Jina "will only store Input or
  Output ... to the extent required to provide the Services" (section 4.6); retention period not stated. Data
  processing falls under Elastic's DPA. EU endpoint `eu.r.jina.ai` exists.
- **Firecrawl**: 1 credit per page, robots.txt respected (docs). CORS from a WebView and terms for end-user keys not
  checked.
- **Readwise Reader**: `POST /api/v3/save/` with a URL makes Readwise fetch it on its servers; `GET /api/v3/list/` with
  `withHtmlContent=true` returns the HTML. 50 saves and 20 lists per minute. Good for users who already pay for
  Readwise; a subscription is too much to ask only for HUD Desk. CORS not checked.
- **Without any PC:** Add link on the phone for public pages; feeds too, if the service is used to fetch them (option d).
  Not the Android share sheet into HUD Desk (no share target; the user copies the link and pastes it).
- **Privacy:** the service sees each URL and the article text, and the user's IP is not sent (the service fetches).
  Same disclosure pattern as Chesly (`docs/chesly.md`, "What Chesly keeps").
- **Cost:** the user's key; free for normal reading on Jina's grant.
- **Terms:** no paywall circumvention as long as no cookie or proxy header is sent; no archive services. HUD Desk does not
  resell access; each user holds their own key (the FMP and Chesly model).
- **Effort:** about 2 days on top of option a's conversion (key field via `app/src/phone-key-field.ts`, an
  `app/src/reader-fetch-phone.ts` client with timeouts and size caps, Add link on the away card, privacy line, nine
  i18n files, tests). Without option a it is about 3-4 days (the conversion port is the shared part).

### d. RSS/Atom feeds fetched from the phone

**How it works.** When HUD Desk opens (and every 15 minutes while open, like the offline sync), the phone reads each
free feed, lists headlines, and preloads articles for free feeds through option c.

- **Feeds:** 2 of the 12 probed feeds allow the phone's origin (NYT, WSJ/Dow Jones). The rest need a CORS-friendly
  fetcher: Jina with the user's key (an RSS URL through Jina returns converted text, not XML; parsing that is fragile
  and not tested), **rss2json** (free 30,000 requests/day, 20 feeds, refreshed every 24 h, so stale; paid $49 per 12
  months for 30-minute refresh; CORS stated; it returns JSON, not the original XML), or the relay of option b.
- **Articles:** the feed gives headline, link and summary. Full text needs option c (or b2). Paywalled papers return the
  teaser; **subscribed and metered papers stay PC-only** because they need the user's logged-in Chrome
  (`docs/reader.md` "Fetch through the PC's Chrome", line 920).
- **"Daily":** only when the app is open (section 1.4). The phone cannot fetch overnight. A post can say "fresh when you
  open HUD Desk", not "ready every morning".
- **Privacy:** feed URLs go to the feed host, or to rss2json/Jina when they are used.
- **Effort:** about 3 days on top of c: a browser port of `parseFeed` (`bridge/reader-news.mjs:313`, it uses linkedom's
  `DOMParser`, so the port is small), a phone feed list in storage, the preload rules (only *free* access feeds), and
  the glasses' Feed tab reading the phone's list.

### e. Other ways found

- **Share sheet "Copy link" + paste.** Android's share sheet always offers Copy. With option c, the user copies a link in
  any app and pastes it in HUD Desk. No new code beyond c's Add link (the paste field accepts a share payload;
  `sharedLink` already extracts the link from text, `extension/lib/send-core.js:145`).
- **Static share page on the project site, without a relay.** It would appear in the share sheet but cannot hand the
  link to the plugin (different origin storage, no deep link). It could only copy the link to the clipboard: the same
  result as Copy link with one more step. Not worth it.
- **Desktop extension without the bridge.** Out of scope: the desktop case has a PC anyway.
- **Not used:** archive.today or Wayback fetches from the phone (the brief rules out archive scraping); any service that
  takes the user's cookies to read paywalled pages.

## 3. Recommendation

**Build option a first, then option c.** Option a is the only way that lets the posts say "no PC needed to save and read
articles" with no service, no cost and nothing leaving the phone, and it is the only no-PC way that gets a subscriber's
own paywalled article (the user's Chrome already shows it). Option c (Jina with the user's own key) then adds *Add link*
for public pages, which makes "share from any app" true through Copy link and paste. Option b (a relay) and phone feeds
(d) are the Cloud plan's job: they only pay off with a hosted service and its privacy policy, and the phone cannot
fetch while closed anyway.

Effort: option a 3-4 days (plus 1 day for the later upload to the bridge), option c 2 more days. One worker each, in
order (c reuses a's conversion).

**Still needs the PC after a + c:**

- One-tap Android share into HUD Desk (the installed share web app lives on the bridge's origin).
- Daily and background News fetches, preload *Ready in advance*, Metered allowances.
- Subscriber-only and metered papers fetched for you (Fetch through the PC's Chrome).
- PDFs and EPUBs (conversion, OCR, Marker, Claude/Codex conversion), uploads from the phone, watched folders.
- PC Library folders, Fetch again with the Wayback fallback, Save to Wayback, Send to a chat, Ask AI with PC models.

**Wording the store and posts could use after a + c ship** (not before):

> No PC needed to save and read articles: in your phone's Chrome, tap *Copy for HUD Desk*, paste it into HUD Desk, and
> read it on your G2, even offline. Add links from any app with your own free Jina key. Connect the free PC bridge for
> one-tap sharing, daily News feeds made ready for you, subscriber papers, PDFs and EPUBs, and your PC Library.

Short form: "Reader works without a PC: save articles from your phone and read them offline. The PC bridge adds daily
News fetches, subscriber papers, PDFs and your library."

Until option a ships, the truthful line is the current one: "Read the articles you saved on your phone without the PC."

## 4. Open questions for Eugene

1. Is a two-step save (Copy in Chrome, then Paste in HUD Desk) good enough for the posts, or is one-tap sharing a must
   (which means the relay, option b)?
2. Jina Reader with each user's own key: acceptable, as with Chesly and FMP? Its terms do not address end-user keys in a
   third-party app; do you want to ask Jina, as was done with Chesly?
3. A hosted relay: do you want to run one at all (Cloudflare account, domain, abuse handling), and if yes, the
   encrypted inbox only (b1, sees no URLs) or the Cloud Stage 2 fetcher (b2, sees URLs and text, paid tier)?
4. Should a phone-only copy go up to the PC library when the bridge comes back (1 more day, a bridge route), or stay
   phone-only?
5. Is any of this a HUD Desk+ (supporters) feature, or free for everyone? (The recommendation assumes free: it costs
   nothing to run.)
6. Phone feeds (option d) without a relay give "fresh when you open the app", not "ready every morning". Worth building,
   or leave News to the PC and the Cloud plan?

## Not done, and why

- No product code, beta, push or version change (the brief is scope only).
- Not tested on a phone: `navigator.clipboard.readText()` in the Even app's WebView, a bookmark's Copy button on Chrome
  for Android, CORS answers seen from a phone instead of the PC's proxy.
- Not checked: CORS and terms of Firecrawl and Readwise for this use; Even Hub review rules for a plugin that talks to a
  developer-run relay.
- Sources for the services: jina.ai/reader, jina.ai/pricing, jina.ai/legal; readwise.io/reader_api, readwise.io/pricing;
  firecrawl.dev/pricing, docs.firecrawl.dev; rss2json.com/plans; developers.cloudflare.com (Workers limits and pricing,
  KV limits); developer.android.com (`TransactionTooLargeException`); MDN (`Clipboard.readText`). Read 2026-12-19 UTC.

## Decisions (Eugene, 2026-12-19)

- Step 1 (Copy-for-HUD-Desk bookmark + Paste page, no service) approved and in progress (worker reader-paste), with the
  upload of phone-only saves to the PC library when the bridge returns. Tier (free or HUD Desk+) still open.
- Step 2 (Jina Reader with user keys) CANCELLED: no Jina integration. Eugene's test the same day: r.jina.ai returned
  only Bloomberg's metered shell (headline, summary, subscribe banner) for an article his own Chrome extension saved in
  full; an anonymous server fetch cannot help with subscriptions, and public pages alone did not justify a third party.
  No email was sent to Jina.
- Hosted relay and phone-side feeds: not now.
