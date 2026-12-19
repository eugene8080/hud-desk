# HUD Desk website

Updated: 2026-12-19

The HUD Desk website is [huddesk.ai](https://huddesk.ai/). GitHub Pages deploys `site/` using `.github/workflows/pages.yml`.
Nothing in it is built: plain HTML, CSS, a little JavaScript, images and one font.

## Files

- `site/index.html`: the page (hero with rotating G2 screens, HUD home with all seven styles, the
  click-to-load 4-minute tour, the six modules with Markets first in the tab list, Pictures with one
  picture in all four views, Keyboard, Display, the phone page, what leaves your PC, set up with
  links to the issue forms, footer).
- `site/privacy.html`: generated from `store/privacy-and-terms.md` by
  `scripts/build-site-privacy.mjs`. After you change the Markdown, run `npm run site:privacy`.
  `tests/site.test.mjs` fails while the two differ.
- `site/changelog.html`: generated from `CHANGELOG.md` by `scripts/changelog.mjs` (`npm run changelog`);
  `tests/changelog.test.mjs` fails while it is stale. Linked from the menu and the footer. See `docs/changelog.md`.
- `site/style.css`, `site/site.js` (rotators, module tabs, copy buttons, click-to-load tour; no
  network calls of its own), `site/favicon.svg` (the app icon's pixels in green).
- `site/img/video/tour-poster.jpg`: local 1280x720 poster for the tour (frame from the 1.0.233
  tour mp4 at about 1.5 s). YouTube loads only after the visitor presses play
  (`youtube-nocookie.com` iframe from `site.js`).
- `site/fonts/`: Departure Mono 1.500 (Helena Zhang, SIL Open Font License 1.1, no Reserved Font
  Name), the woff2 from the official release zip, unmodified, with its licence. Headings only;
  sizes are multiples of 11 px so the pixels stay sharp.
- `site/img/glasses/`: copies of `store/screenshots/*.png` (opaque 576x288 captures; the test checks
  that they are byte-identical to the store files). `site/img/phone/`: three dark 360x760 phone pictures
  from the official simulator WebView (see 'Phone pictures'). `site/img/source/infographic.png`: the
  invented fact sheet in colour (from `scripts/make-store-infographic.py`), shown before its four G2 views
  (Eugene: "show the original colored picture before being processed"); it sits above the scanline layer.

## The tube look

Eugene, 2026-11-30: "more of a tube TV feel like my terminal watch face with the scan lines". One fixed
layer over the page (`body::after` in `site/style.css`): every third row darker by 38 % (`--scan-pitch`
3px, `--scan-dark` 1px, `--scan-dim` 0.38, as on his Garmin terminal face), and a light vignette at the
outer edge. `site.js` rounds the pitch and the dark row to whole device pixels (at 2.25x: 7 and 2), so
the lines stay sharp. Green text has a phosphor glow; the body copy has none. A faint band rolls down
every 9 s (`body::before`); it is off for `prefers-reduced-motion`, and the whole overlay is off for
`prefers-contrast: more`, forced colours and print. No flicker. The test checks that the body, muted and
green text keep 4.5:1 on black even on a dimmed scanline row.

## Pictures

The glasses pictures come from the store fixture. For the website hero (and other dense reader
screens) they are recaptured with larger text so they stay readable at 2x / phone width: Menu font
Blex 8x19, Reader font Native, Background bar (not Tube 1/2), Halo off. `node scripts/store-preview.mjs`
prints the store URL; hero-readable prefs and the capture script are in
`scripts/site-capture-hero-readable.mjs`. Open that URL in the official simulator and capture with its
automation API. The infographic is drawn by `scripts/make-store-infographic.py` (invented data,
gitignored output in `.local/store-assets/`).

## Hero rotator size

Eugene, 2026-12-03: the eight top screens were unreadable when drawn below their 576 px width. The
hero stacks under the headline and shows each capture at 2x (1152 CSS px) with `image-rendering:
pixelated` when the viewport is at least 1226 px wide; between that and phone width it stays at 1x
(never a fractional scale on desktop); at 640 px and below the capture uses the full content width.

The site loads nothing from another origin except the GoatCounter visit counter: no web fonts, trackers
or CDNs (`tests/site.test.mjs` checks every `src` and `href` the browser fetches by itself, and allows only
the exact counter tag). The home-page tour is click-to-load: the poster and play control are local; an
iframe to `youtube-nocookie.com` appears only after play (disclosed in the policy's 'This website'
section).

## Visit counter

Eugene, 2026-12-03: "can [I] track traffic from my reddit post". GitHub Pages has no visitor statistics,
so both pages carry GoatCounter's tag in `<head>` (`COUNTER` in `scripts/build-site-privacy.mjs`; the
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
