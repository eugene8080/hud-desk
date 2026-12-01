# HUD Desk website

Updated: 2026-11-30

A one-page site for HUD Desk in `site/`, deployed to GitHub Pages by `.github/workflows/pages.yml`.
Nothing in it is built: plain HTML, CSS, a little JavaScript, images and one font.

## Files

- `site/index.html`: the page (hero with rotating G2 screens, the five modules, Pictures, Keyboard,
  Display, the phone page, what leaves your PC, set up, footer).
- `site/privacy.html`: generated from `store/privacy-and-terms.md` by
  `scripts/build-site-privacy.mjs`. After you change the Markdown, run `npm run site:privacy`.
  `tests/site.test.mjs` fails while the two differ.
- `site/style.css`, `site/site.js` (rotators and copy buttons; no network calls), `site/favicon.svg`
  (the app icon's pixels in green).
- `site/fonts/`: Departure Mono 1.500 (Helena Zhang, SIL Open Font License 1.1, no Reserved Font
  Name), the woff2 from the official release zip, unmodified, with its licence. Headings only;
  sizes are multiples of 11 px so the pixels stay sharp.
- `site/img/glasses/`: copies of `store/screenshots/*.png` (opaque 576x288 captures; the test checks
  that they are byte-identical to the store files). `site/img/phone/`: the three phone captures,
  re-encoded to 256-colour PNG (same size, about half the bytes).

The site loads nothing from another origin: no web fonts, analytics, trackers or CDNs
(`tests/site.test.mjs` checks every `src` and `href` the browser fetches by itself).

## Preview

Serve `site/` and open it: `python -m http.server 8805 --bind 127.0.0.1 --directory site`
(run it in an Orca terminal tab in the worktree, per `CLAUDE.md`).

## Publish (needs Eugene's approval)

1. GitHub repository Settings > Pages > Build and deployment > Source: **GitHub Actions**.
2. Merge to `main`. The workflow runs on a push to `main` that changes `site/**` or the workflow,
   and from the Actions tab (workflow_dispatch). Before step 1 its configure-pages step fails.
3. The address will be `https://eugene8080.github.io/hud-desk/` (all links in the site are relative,
   so the `/hud-desk/` path needs no change).

## Links used

- Even Hub: `https://hub.evenrealities.com/catalogue/com.eugene8080.orcaglass`, the public catalogue
  page for the plugin ID (checked 2026-11-30: the public storefront API returns the listing for this ID
  and "data not found" for an invented one). It shows the public build's listing until Even approves
  the next one.
- Source: `https://github.com/eugene8080/hud-desk`.
