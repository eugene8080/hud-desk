# HUD Desk website

Updated: 2026-12-19 (revamp)

The HUD Desk website is [huddesk.ai](https://huddesk.ai/). GitHub Pages deploys `site/` using `.github/workflows/pages.yml`.
Nothing in it is built: plain HTML, CSS, a little JavaScript and images. Three pages share their chrome through
`scripts/site-chrome.mjs`.

## Files

- `site/index.html`: the home page (hero with rotating G2 screens and the theme switcher, HUD home with all seven
  styles, Videos with the 4-minute tour and three more click-to-play videos, With or without your PC, the module tabs
  with Markets first, Pictures, Keyboard, Display, On the phone, What leaves your PC, HUD Desk+, Questions, Get HUD Desk).
  Hand-written; its head metadata, top bar, footer and hero switcher come from `scripts/site-chrome.mjs` (below).
- `site/privacy.html`: generated from `store/privacy-and-terms.md` by
  `scripts/build-site-privacy.mjs`. After you change the Markdown, run `npm run site:privacy`.
  `tests/site.test.mjs` fails while the two differ.
- `site/changelog.html`: generated from `CHANGELOG.md` by `scripts/changelog.mjs` (`npm run changelog`);
  `tests/changelog.test.mjs` fails while it is stale. See `docs/changelog.md`.
- `site/demo/is-there-a-santa-claus.html`: the public-domain demo article for Send to HUD Desk (hand-written, shared chrome).
- `site/style.css`, `site/site.js` (rotators, module tabs, copy buttons, theme switcher, click-to-play videos; no
  network calls of its own), `site/favicon.svg` (the app icon's pixels in Tokyo Night orange).
- `site/robots.txt`, `site/sitemap.xml`, `site/llms.txt`: see 'Search engines and AI crawlers'.
- `site/img/video/`: local video thumbnails. `tour-poster.jpg` (1280x720, frame from the 1.0.233 tour mp4);
  `reader-tour.jpg`, `huds-markets.jpg`, `lifestyle.jpg` (640x360 JPEG, from our own renders: the Reader tour
  thumbnail used on YouTube, the 1.0.300 thumbnail '7 HUDs + Markets', the lifestyle collage). Eugene, 2026-12-19: no
  downloads from YouTube.
- `site/img/share-card.png`: the 1200x630 Open Graph / Twitter card, drawn by `python scripts/make-site-share-card.py`.
- `site/img/glasses/`: copies of `store/screenshots/*.png` (opaque 576x288 captures; the test checks
  that they are byte-identical to the store files). `site/img/phone/`: three dark 360x760 phone pictures
  from the official simulator WebView (see 'Phone pictures'). `site/img/source/infographic.png`: the
  invented fact sheet in colour (from `scripts/make-store-infographic.py`), shown before its four G2 views.

## Look and themes (revamp, 2026-12-19)

Eugene, 2026-12-19: "Our website was copied from ocuclaw's website when this was still a pet project ... the website
needs a revamp so it doesn't look copied." The identity now comes from the phone app, not from a terminal: its
colour themes (`app/src/design/tokens.mjs`), cards, pill buttons, chips and segmented controls, and system-ui type.
No scanlines, no green-on-black, no monospace chrome, no '>' prompts; green appears only inside real glasses captures.
The previous tube look (scanlines, Departure Mono headings) and its font files were removed.

Three directions were mocked up (A Night Owl cards, B light paper, C Tokyo Night with a theme switcher); Eugene picked
C. The default is Tokyo Night; on a light system setting (no choice saved) the page uses the app's light ground with
Tokyo Night's light accent. The footer, and the home page hero, offer Auto, Tokyo Night, Night Owl, Nord, Noir Gold and
Light as the app's segmented control. The choice is `html[data-site-theme]`, kept in localStorage
(`huddesk-site-theme`; no cookie, nothing sent; disclosed in the policy's 'This website' section). An inline script
in `<head>` applies it before the first paint. Without JavaScript the switcher stays hidden and the page follows the
system. Tests: every theme's text, muted text and links reach 4.5:1 on the page, cards and controls, button text 4.5:1
on the accent; no theme accent is green; no scanline overlay.

Colours that differ from the app tokens, for contrast on cards: Tokyo Night muted `#a3aad3` (app `#949bc5`),
Night Owl muted `#9db4b4` (app `#829f9f`), Nord muted `#c3cee2` (app `#b2c0da`), Noir Gold muted `#bda57c`
(app `#a68a5c`).

## Shared chrome

`scripts/site-chrome.mjs` holds the `<head>` metadata (title, description, canonical, Open Graph, Twitter card,
theme boot script, stylesheet, `site.js`, the GoatCounter tag), the top bar, the footer and the theme switcher.
The generators call it; the hand-written pages hold the same markup between `<!-- chrome:head -->`,
`<!-- chrome:header -->`, `<!-- chrome:footer -->` and `<!-- chrome:theme -->` markers, rewritten by
`npm run site:chrome` (`scripts/build-site-chrome.mjs`). After any change to the chrome run `npm run site:chrome`,
`npm run site:privacy` and `npm run changelog`; the tests fail while a page differs.

## Videos

The Videos section (`#videos`, with the tour at `#tour`) shows the four YouTube videos of the Quiet Signal channel:
the 4-minute tour (HtZRN_1xOh0), the Reader tour (6WYhAJ1o3lg), HUD Desk 1.0.300 HUDs and Markets (UrxNhBCVZ6w) and
'cafe, plane, couch, store' (OzjeC5L65EA), plus a link to the 57-second short. Each is a local thumbnail linked to the
YouTube watch page; `site.js` swaps it for a `youtube-nocookie.com` iframe only when the visitor presses play. No
YouTube or Google request before that, and without JavaScript the thumbnail is a plain link.

## Search engines and AI crawlers

- Every content page: its own `<title>` and meta description, canonical `https://huddesk.ai/...`, Open Graph and
  Twitter card with `img/share-card.png`, one `<h1` and semantic sections; all text is real text, not pictures.
- `site/index.html` carries JSON-LD: Organization (Quiet Signal), SoftwareApplication (free offer, Even Hub download,
  operating system, category, screenshots), one VideoObject per video (upload dates from the worklog and
  `store/promo-posts-2026-12.md`; the 1.0.300 video's date is not recorded in the repo, so it has none) and FAQPage.
  The FAQ's questions and answers are the visible Questions section word for word (the test compares them).
- `site/robots.txt` allows every crawler and names the AI crawlers explicitly (GPTBot, OAI-SearchBot, ChatGPT-User,
  ClaudeBot, Claude-User, Claude-SearchBot, PerplexityBot, Perplexity-User, Google-Extended, Applebot-Extended, CCBot).
  Chosen 2026-12-19: the site is public product information with nothing private, and being cited by AI answers is
  wanted. To opt out of model training later, change the Google-Extended, GPTBot, Applebot-Extended and CCBot groups to
  `Disallow: /`.
- `site/sitemap.xml` lists the home page, changelog, privacy policy and llms.txt. Update `<lastmod>` when a page
  changes materially. The demo article and the two sign-up redirects are left out on purpose.
- `site/llms.txt` (llmstxt.org format): a plain-fact summary for language models with links to the pages, docs and
  videos. It names no version numbers, so releases do not make it stale; keep its facts in step with
  `store/description.txt` and `docs/no-pc.md`.

## Partner links (off)

Eugene, 2026-12-19: no affiliate or partner links on the site yet. The places they would go are hidden HTML comments:
in `site/index.html`, the Markets section (the FMP affiliate URL and disclosure, see 'HUD home and Markets') and the
'With your PC' card of `#no-pc` ('Partner link placeholder': a phone-only Messaging and Email provider). Switch one on
through a short redirect like `/fmp/` (`scripts/build-site-redirects.mjs`), whose pages stay untouched. The test
'no partner or affiliate links yet' fails on a referral-style link and must change with that decision.

## Pictures

The glasses pictures come from the store fixture. For the website hero (and other dense reader
screens) they are recaptured with larger text so they stay readable at 2x / phone width: Menu font
Blex 8x19, Reader font Native, Background bar (not Tube 1/2), Halo off. `node scripts/store-preview.mjs`
prints the store URL; hero-readable prefs and the capture script are in
`scripts/site-capture-hero-readable.mjs`. Open that URL in the official simulator and capture with its
automation API. The infographic is drawn by `scripts/make-store-infographic.py` (invented data,
gitignored output in `.local/store-assets/`).

## Capture size

Eugene, 2026-12-03: the glasses screens were unreadable when drawn below their 576 px width. Every capture shows at
whole-number scale: 1x (576 px, `image-rendering: pixelated`) beside the text on desktop, stacked at 1x below 1226 px,
and the full content width only at 640 px and below.

The site loads nothing from another origin except the GoatCounter visit counter: no web fonts, trackers
or CDNs (`tests/site.test.mjs` checks every `src` and `href` the browser fetches by itself, and allows only
the exact counter tag). Videos are click-to-play (see 'Videos'; disclosed in the policy's 'This website' section).

## Visit counter

Eugene, 2026-12-03: "can [I] track traffic from my reddit post". GitHub Pages has no visitor statistics,
so every content page carries GoatCounter's tag in `<head>` (`COUNTER` in `scripts/site-chrome.mjs`; the
same line in `site/index.html`). Account `quietsignalapp` (Eugene's; dashboard
`https://quietsignalapp.goatcounter.com`, his sign-in). No cookies, no stored IP address; disclosed in the
policy's 'This website' section and the 'What leaves your PC' section of the index page.

- Links in posts carry `?ref=<source>` (for example `https://huddesk.ai/?ref=reddit`):
  GoatCounter shows it as the source. The Reddit phone app often sends no referrer, so without it those
  visits show as unknown.
- count.js skips localhost, so local previews are not counted. To stop counting your own browser, open the
  site once with `#toggle-goatcounter` at the end of the address (GoatCounter's own switch, kept in that
  browser's local storage).
- Even's developer portal shows the listing's views, installs, weekly active users, return rate and median
  use (Eugene's screenshot, 2026-12-02); the evenhub CLI shows none of these.
- The GitHub repo's own traffic (Insights > Traffic, 14 days) is separate:
  `gh api repos/eugene8080/hud-desk/traffic/views` and `.../traffic/popular/referrers`.

## Phone pictures

Recaptured 2026-12-03 from beta 1.0.165 for the public submission (Eugene: "update the website"), from the
official G2 simulator WebView at 360 CSS px, dark, invented store-preview data. Site copies are 360x760,
256 colours:

```
picture          size     what
---------------  -------  --------------------------------------------------
phone-companion  360x760  Coding: bottom bar (icons only, no names), On your glasses strip, Sessions
phone-setup      360x760  Settings: Demo, Appearance Light/Dark/System, display
phone-ai-chat    360x760  Settings: AI Chat (Ollama open) and Calendars card
```

1. Run `node scripts/store-preview.mjs` (port 8792) and the official simulator with
   `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9338` and `--automation-port 9908`.
2. `node scripts/site-capture-165.mjs` (and the calendar/slash fix scripts beside it) captures via CDP at
   360x760, 2x DPR, then resizes to 360 px and quantizes for `site/img/phone/`.
3. New glasses shots for this release (also under `store/screenshots/`, byte-identical): `35-search-results.png`,
   `36-slash-picker.png`, `37-calendar-review.png`.

## 1.0.232 captures and module tabs (2026-12-08)

- Glasses shots 38-48 (`store/screenshots/`, `native/`, `site/img/glasses/`): Reader tabs, Feed, headlines, a full article,
  PC Library, AI Chat engines. Made with the store fixture (`scripts/store-preview.mjs`), which now carries four invented
  papers, a PC library and ONE real text: the public-domain editorial 'Is There a Santa Claus?' (The Sun, New York,
  21 September 1897; `scripts/store-fixture-santa.md`, words verbatim from Wikisource). Show the caption 'Public-domain
  example: The Sun (New York), 21 September 1897.' wherever it appears. No real paper name or headline in any picture.
- The fixture needs ffmpeg on PATH (the Mandelbrot picture) and `.local/store-assets/` copied from another checkout
  (gitignored). Simulator: `--automation-port 9899`, then press Ctrl+1 and Ctrl+4 after each page reload (a fresh load can
  show 'Reader unavailable' until the module is entered again).
- Phone Reader card: `ORCA_GLASS_SIMULATOR_PORT=9899 node scripts/site-capture-1232.mjs` writes `site/img/phone/phone-reader.png`
  and `store/screenshots/phone-reader.png`.
- `site/index.html` has module tabs (Markets, Reader, Coding, Email, Messaging, AI Chat, Set up). `site/site.js` `setupTabs()` builds
  the tab list (WAI-ARIA tabs, arrow keys, Home/End, URL hash such as `#markets` or `#reader`); with JavaScript off every panel stays open,
  in order. Checked in the simulator's WebView: hash opens the tab, ArrowRight moves it.

## HUD home and Markets (2026-12-12)

- **HUD home (`#hud-home`)**: placed right after the hero as the start screen overview, with a 7-style
  carousel copied byte-identical from `store/screenshots/57-hud-vector-ledger.png` through
  `63-hud-prism-chassis.png` (Demo data only; display names match `app/src/hud-home/styles/index.ts`:
  Vector Ledger, Capital Maven, Archival Index, Smoked Optics, Phosphor Strata, Veil Meridian, Prism Chassis).
- **Markets (`#markets`)**: first tab in `#modules`, with four Demo-data captures copied byte-identical from
  `store/screenshots/49-markets-watchlist.png` through `52-markets-beats.png` (watchlist, company overview,
  quarterly EPS beats, analyst recommendations). Names Twelve Data, Financial Modeling Prep (FMP) and
  Bloomberg only.
- **FMP sign-up link**: the Markets section has one "Get a free FMP key" link pointing at the same URL as
  `FMP_SIGNUP_URL` in `app/src/markets-fmp.ts` (`https://site.financialmodelingprep.com/register`). Once FMP
  approves the affiliate application, replace both `FMP_SIGNUP_URL` in `app/src/markets-fmp.ts` and this link in
  `site/index.html` with the affiliate URL, and add a one-line affiliate disclosure at the HTML comment beside
  the link in `site/index.html`.

## Preview

Serve `site/` and open it: `python -m http.server 8805 --bind 127.0.0.1 --directory site`
(run it in an Orca terminal tab in the worktree, per `CLAUDE.md`).

## Publish (needs Eugene's approval)

Repository Settings > Pages uses **GitHub Actions** as its source. The workflow runs on a push to
`main` that changes `site/**` or `.github/workflows/pages.yml`. It can also run from the Actions tab.
The workflow reads the Pages configuration, uploads `site/` and deploys it. The custom domain stays
in repository Settings > Pages. A workflow deployment ignores a `CNAME` file.

## Domain and DNS

Cloudflare serves DNS for `huddesk.ai`. In the zone's **DNS > Records**, use these values with
**DNS only** and automatic TTL. Leave Email Routing's MX and TXT records in place.

| Name | Type | Value |
| --- | --- | --- |
| `@` | A | `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153` (one record per address) |
| `@` | AAAA | `2606:50c0:8000::153`, `2606:50c0:8001::153`, `2606:50c0:8002::153`, `2606:50c0:8003::153` (one record per address) |
| `www` | CNAME | `eugene8080.github.io` |

To change the site's domain, verify the new domain in the owning GitHub account first. Save the new
apex under **Repository Settings > Pages > Custom domain**, then add the corresponding DNS records in
Cloudflare. Check them with `Resolve-DnsName <domain> -Type A`, `-Type AAAA`, and
`Resolve-DnsName www.<domain> -Type CNAME`. Check the certificate with
`gh api repos/eugene8080/hud-desk/pages --jq '.https_certificate.state'`. When it says `approved`,
select **Enforce HTTPS** under repository Settings > Pages. Check HTTP and both hostnames with
`curl.exe -sS -D - -o NUL <url>` and repeat with `-L` to check the final response.
See [GitHub's Pages domain setup](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site).

The certificate for `huddesk.ai` was approved on 2026-12-19 UTC. HTTPS enforcement is on.
GitHub sends HTTP and `www.huddesk.ai` to `https://huddesk.ai` with a `301`, preserving deep paths
and query strings.

### Verify ownership in the GitHub account

Eugene can reserve the domain and its immediate subdomains for repositories owned by the
`eugene8080` account.

1. In the account's [personal Pages settings](https://github.com/settings/pages), select
   **Add a domain**, enter `huddesk.ai` and select **Add domain**.
2. Add the GitHub-provided TXT record in Cloudflare's **DNS > Records**. Use the exact name and
   challenge value GitHub shows. The record name resolves as
   `_github-pages-challenge-eugene8080.huddesk.ai`.
3. Confirm DNS returns the challenge with
   `Resolve-DnsName _github-pages-challenge-eugene8080.huddesk.ai -Type TXT`, then click **Verify**
   in the account's Pages settings. Keep the TXT record in Cloudflare after verification.

See [GitHub's Pages domain verification steps](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/verifying-your-custom-domain-for-github-pages).

### Legacy redirect checks

On 2026-12-19 UTC, `curl.exe` checked the URLs below. Add each left-hand suffix to
`https://eugene8080.github.io/hud-desk`. Add the right-hand suffix to `https://huddesk.ai`
to get the first `Location` header. Every first response was `HTTP/1.1 301 Moved Permanently`,
and following the HTTP redirects returned `200`.

| Old URL suffix | First Location suffix |
| --- | --- |
| (none) | (none) |
| `/` | `/` |
| `/index.html` | `/index.html` |
| `/#setup` | `/` |
| `/#markets` | `/` |
| `/?ref=reddit` | `/?ref=reddit` |
| `/?ref=discord` | `/?ref=discord` |
| `/?ref=youtube` | `/?ref=youtube` |
| `/changelog.html` | `/changelog.html` |
| `/changelog.html#v1-0-445` | `/changelog.html` |
| `/privacy.html` | `/privacy.html` |
| `/privacy.html#terms-of-use` | `/privacy.html` |
| `/demo/is-there-a-santa-claus.html` | `/demo/is-there-a-santa-claus.html` |
| `/fmp` | `/fmp` |
| `/fmp/` | `/fmp/` |
| `/fmp?ref=app` | `/fmp?ref=app` |
| `/fmp/?ref=app` | `/fmp/?ref=app` |
| `/fmp/?ref=app&campaign=settings%20link` | `/fmp/?ref=app&campaign=settings%20link` |
| `/fmp/index.html?ref=app` | `/fmp/index.html?ref=app` |
| `/twelve-data` | `/twelve-data` |
| `/twelve-data/` | `/twelve-data/` |
| `/twelve-data?ref=app` | `/twelve-data?ref=app` |
| `/twelve-data/?ref=app` | `/twelve-data/?ref=app` |
| `/twelve-data/?ref=app&campaign=settings%20link` | `/twelve-data/?ref=app&campaign=settings%20link` |
| `/twelve-data/index.html?ref=app` | `/twelve-data/index.html?ref=app` |

Browsers keep the original fragment when a redirect's Location omits it. URL fragments stay on
the client. Pages adds a trailing slash to the two directory URLs while keeping their query.
The two `200` sign-up pages then use their existing meta refresh to reach the provider URL.

## Links used

- Even Hub: `https://hub.evenrealities.com/catalogue/com.eugene8080.orcaglass`, the public catalogue
  page for the plugin ID (checked 2026-11-30: the public storefront API returns the listing for this ID
  and "data not found" for an invented one). It shows the public build's listing until Even approves
  the next one.
- Source: `https://github.com/eugene8080/hud-desk`.
