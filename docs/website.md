# HUD Desk website

Updated: 2026-12-01

A one-page site for HUD Desk in `site/`, deployed to GitHub Pages by `.github/workflows/pages.yml`.
Nothing in it is built: plain HTML, CSS, a little JavaScript, images and one font.

## Files

- `site/index.html`: the page (hero with rotating G2 screens, the five modules, Pictures with one
  picture in all four views, Keyboard, Display, the phone page, what leaves your PC, set up with links
  to the issue forms, footer).
- `site/privacy.html`: generated from `store/privacy-and-terms.md` by
  `scripts/build-site-privacy.mjs`. After you change the Markdown, run `npm run site:privacy`.
  `tests/site.test.mjs` fails while the two differ.
- `site/style.css`, `site/site.js` (rotators and copy buttons; no network calls), `site/favicon.svg`
  (the app icon's pixels in green).
- `site/fonts/`: Departure Mono 1.500 (Helena Zhang, SIL Open Font License 1.1, no Reserved Font
  Name), the woff2 from the official release zip, unmodified, with its licence. Headings only;
  sizes are multiples of 11 px so the pixels stay sharp.
- `site/img/glasses/`: copies of `store/screenshots/*.png` (opaque 576x288 captures; the test checks
  that they are byte-identical to the store files). `site/img/phone/`: the three dark phone pictures
  (`store/screenshots/phone-{companion,setup,ai-chat}.png`) reduced to 256 colours by
  `scripts/phone-shots.py --site` (same size, about 40 % of the bytes); see 'Phone pictures'. `site/img/source/infographic.png`: the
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

The glasses pictures come from the store fixture with Eugene's display settings (Menu font Blex 8x19,
Reader font Terminus 6x12, Background Tube 1/2, Halo off). `node scripts/store-preview.mjs` prints the
URL that seeds them (`?prefs=...`); open it in the official simulator and capture with its automation
API (`store/listing.md`, 'Screenshot recapture, 2026-11-30'). The infographic is drawn by
`scripts/make-store-infographic.py` (invented data, gitignored output in `.local/store-assets/`).

The site loads nothing from another origin: no web fonts, analytics, trackers or CDNs
(`tests/site.test.mjs` checks every `src` and `href` the browser fetches by itself).

## Phone pictures

Recaptured 2026-12-01 from beta 1.0.150 (Eugene approved replacing the website's three phone pictures),
412 px wide, dark and light, invented data from the store fixture only:

```
picture          size      what
---------------  --------  --------------------------------------------------
phone-companion  412x1204  Home, Coding tab: header to the end of Usage
phone-setup      412x552   Home, connection row open (Demo mode on)
phone-ai-chat    412x639   Settings, AI Chat card alone, Ollama open
```

The AI Chat picture is the card alone, so it has no version line; the other two show `1.0.150`.

1. Run the fixture in an Orca terminal tab: `$env:STORE_PREVIEW_PORT='8799'; node scripts/store-preview.mjs
   --phone`. A worktree needs `app/node_modules` (a junction to the main checkout's), the invented
   pictures in `.local/store-assets/` (copied from the main checkout) and ffmpeg on `PATH` (or
   `bridge/config.local.json`).
2. In Claude in Chrome (the connected browser; localhost only) open `http://127.0.0.1:8799/?code=demo&lang=en`
   and replace the page with the app in a 412 px iframe, with room to scroll below it:
   `document.documentElement.innerHTML = '<head><style>html,body{margin:0}iframe{display:block;border:0;width:412px}</style></head><body style="padding-bottom:2000px"><iframe id="f" src="/?code=demo&lang=en"></iframe></body>'`.
   Choose Settings > Appearance > Dark or Light (not System). Make the iframe as tall as its page
   (height 4000 px, then the body's bottom): an iframe shorter than its page draws a scrollbar, which
   narrows the layout to 397 px.
3. Capture strips with the extension's `zoom` action: region (0,0)-(412,400), scale 1, save to disk. On a
   screen with a device pixel ratio above 1 this is a lossless PNG at device resolution (927x900 at 2.25x
   on the bridge PC); the ordinary screenshot is a 1x JPEG, so do not use it. Move between strips with
   `window.scrollTo` on the outer page, in steps of whole device pixels (multiples of 4 CSS px at 2.25x),
   and let consecutive strips overlap.
4. `python scripts/phone-shots.py NAME [--top T] --height H [--site] SCROLL=strip.png ...` joins the strips,
   stops if two overlapping strips differ, crops CSS rows T to T+H, scales to 412 px (Lanczos) and writes
   `store/screenshots/NAME.png`; `--site` also writes the 256-colour copy in `site/img/phone/`.

The calls of 2026-12-01 (strip scroll positions; the strips themselves are not kept):
`phone-companion --height 1204 --site` and `phone-companion-light --height 1204` with strips at 0, 400,
800, 828; `phone-setup --height 552 --site` and `-light` at 0, 152; `phone-ai-chat --top 815 --height 639
--site` and `-light` at 812, 1056 (with Ollama open, the AI Chat card spans CSS rows 823-1446 of Settings).
Checked in the page: all 501 resources came from `http://127.0.0.1:8799`; the only font is the app's
`src/fonts/hd-mono.woff2`.

Seen while capturing, not changed (app): the 'On your glasses' strip leaves out row 0's range ('1-7 of 7')
that the glasses draw at the right of `[Coding 2]  HUD Desk 1.0.150` (store/screenshots/01-coding-list.png
has it). In `site/style.css` the `.phone-frame.tall` rule is now unused: no phone picture is taller than
its column needs.

## Preview

Serve `site/` and open it: `python -m http.server 8805 --bind 127.0.0.1 --directory site`
(run it in an Orca terminal tab in the worktree, per `CLAUDE.md`).

## Publish (needs Eugene's approval)

1. GitHub repository Settings > Pages > Build and deployment > Source: **GitHub Actions**. DONE
   2026-11-30 UTC at Eugene's request (`gh api -X POST repos/eugene8080/hud-desk/pages -f build_type=workflow`):
   build_type workflow, HTTPS enforced, address below; nothing deployed until step 2.
2. Merge to `main`. The workflow runs on a push to `main` that changes `site/**` or the workflow,
   and from the Actions tab (workflow_dispatch). Before step 1 its configure-pages step fails.
   DONE 2026-12-01 03:57 UTC at Eugene's request ("merge to main and push it"): merge d6f14a2, pages
   run 46572228047 succeeded; checked live: index, privacy page, CSS (byte-identical to site/), font and
   pictures answer 200.
3. The address will be `https://eugene8080.github.io/hud-desk/` (all links in the site are relative,
   so the `/hud-desk/` path needs no change).

## Links used

- Even Hub: `https://hub.evenrealities.com/catalogue/com.eugene8080.orcaglass`, the public catalogue
  page for the plugin ID (checked 2026-11-30: the public storefront API returns the listing for this ID
  and "data not found" for an invented one). It shows the public build's listing until Even approves
  the next one.
- Source: `https://github.com/eugene8080/hud-desk`.
