// The website's shared page chrome: <head> metadata, the top bar and the footer, used by every content page of
// site/ so they look and behave the same (Eugene, 2026-12-19: website revamp, "so it doesn't look copied").
//
// Generated pages (site/privacy.html from scripts/build-site-privacy.mjs, site/changelog.html from
// scripts/changelog.mjs) call these functions. The hand-written pages (site/index.html,
// site/demo/is-there-a-santa-claus.html) carry the same markup verbatim; tests/site.test.mjs checks that each
// content page contains siteHeader() and siteFooter() for its folder, so the copies cannot drift.
//
// The look comes from the phone app's own colour themes (app/src/design/tokens.mjs): Tokyo Night by default, the
// app's light ground when the visitor's system asks for light, and a switcher (footer) offering the other themes.
// The switcher needs site/site.js; without JavaScript it stays hidden and the page follows the system setting.

// The repository's issue forms (bug report, feature request), as linked from the footer.
export const ISSUES = 'https://github.com/eugene8080/hud-desk/issues/new/choose';
export const REPO = 'https://github.com/eugene8080/hud-desk';
export const EVEN_HUB = 'https://hub.evenrealities.com/catalogue/com.eugene8080.orcaglass';
export const SITE = 'https://huddesk.ai/';
// The website's visit counter (Eugene, 2026-12-03: see which posts bring visitors). GoatCounter sets no
// cookies and keeps no IP address; its count.js skips localhost, so local previews are not counted.
// tests/site.test.mjs allows this one script from another origin.
export const COUNTER_SRC = 'https://gc.zgo.at/count.js';
export const COUNTER_ENDPOINT = 'https://quietsignalapp.goatcounter.com/count';
export const COUNTER = `<script data-goatcounter="${COUNTER_ENDPOINT}" async src="${COUNTER_SRC}"></script>`;
// The social preview card (1200x630, drawn by scripts/make-site-share-card.py).
export const OG_IMAGE = `${SITE}img/share-card.png`;
export const OG_IMAGE_ALT = 'HUD Desk by Quiet Signal: your whole desk on Even Realities G2 glasses.';

// The site's colour themes: [data-site-theme] value, label. '' is Auto (follow the system: Tokyo Night dark,
// Light light). The CSS for each lives in site/style.css; tests/site.test.mjs checks both lists agree.
export const SITE_THEMES = [
  ['', 'Auto'],
  ['tokyo-night', 'Tokyo Night'],
  ['night-owl', 'Night Owl'],
  ['nord', 'Nord'],
  ['noir-gold', 'Noir Gold'],
  ['light', 'Light'],
];
// localStorage key for the visitor's theme choice; it stays in the browser (disclosed in the policy).
export const THEME_KEY = 'huddesk-site-theme';

// Applied before the first paint, so a saved theme does not flash the default. Kept tiny and inline on purpose.
export const THEME_BOOT = `<script>try{var t=localStorage.getItem('${THEME_KEY}');if(t)document.documentElement.setAttribute('data-site-theme',t)}catch(e){}document.documentElement.classList.add('js');</script>`;

/** Escape the characters that change meaning in HTML text and in double-quoted attributes. */
const esc = text => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * The shared part of <head> for a content page.
 * @param {{ title: string, description: string, path: string, base?: string, type?: string }} page
 *   path: the page's path under the site root ('' for the home page); base: '' or '../' for a subfolder.
 */
export function siteHead({ title, description, path, base = '', type = 'website' }) {
  const url = `${SITE}${path}`;
  return `<meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <link rel="canonical" href="${url}">
  <meta property="og:site_name" content="HUD Desk">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:type" content="${type}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="${OG_IMAGE}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${esc(OG_IMAGE_ALT)}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${esc(title)}">
  <meta name="twitter:description" content="${esc(description)}">
  <meta name="twitter:image" content="${OG_IMAGE}">
  <meta name="color-scheme" content="dark light">
  <meta name="theme-color" content="#1a1b26" media="(prefers-color-scheme: dark)">
  <meta name="theme-color" content="#f4f4f2" media="(prefers-color-scheme: light)">
  <link rel="icon" href="${base}favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="${base}style.css">
  ${THEME_BOOT}
  <script src="${base}site.js" defer></script>
  ${COUNTER}`;
}

// The app icon (site/favicon.svg) drawn in the theme's accent on its surface: the bracketed prompt glyph of the
// Even Hub icon, at its own 24x24 pixel grid. aria-hidden: the link around it carries the name.
export const BRAND_MARK = '<svg class="mark" viewBox="0 0 24 24" width="32" height="32" shape-rendering="crispEdges" aria-hidden="true" focusable="false"><path d="M0 0h4v2H2v20h2v2H0zM20 0h4v24h-4v-2h2V2h-2zM6 6h4v2h2v2h2v2h-2v2h-2v2H6v-2h2v-2h2v-2H8V8H6zM14 16h6v2h-6z"/></svg>';

/**
 * The top bar.
 * @param {string} base '' at the site root, '../' in a subfolder.
 * @param {string} current 'home' | 'changelog' | 'privacy' | '' (sets aria-current on that link).
 */
export function siteHeader(base = '', current = '') {
  // On the home page the section links stay on the page; elsewhere they go to index.html#section.
  const home = current === 'home' ? '' : `${base}index.html`;
  const mark = page => (page === current ? ' aria-current="page"' : '');
  return `<header class="top">
  <div class="wrap top-row">
    <a class="brand" href="${base || './'}" aria-label="HUD Desk home">${BRAND_MARK}<span class="brand-name">HUD Desk<small>by Quiet Signal</small></span></a>
    <nav class="top-nav" aria-label="Main">
      <a href="${home}#features">Features</a>
      <a href="${home}#videos">Videos</a>
      <a href="${home}#no-pc">Without a PC</a>
      <a href="${home}#setup">Set up</a>
      <a href="${base}changelog.html"${mark('changelog')}>Changelog</a>
      <a href="${base}privacy.html"${mark('privacy')}>Privacy</a>
    </nav>
    <a class="btn btn-primary btn-small" href="${EVEN_HUB}">Get it on Even Hub</a>
  </div>
</header>`;
}

/** The theme switcher: the app's Appearance control as a segmented row. Hidden until site.js runs. */
export function themeSwitch(id = 'theme-label') {
  const buttons = SITE_THEMES.map(([id, label]) =>
    `<button type="button" data-theme-choice="${id}" aria-pressed="false">${label}</button>`).join('');
  return `<div class="theme-switch" data-theme-switch hidden><span class="theme-label" id="${id}">Site colours, from the app's themes</span><div class="seg" role="group" aria-labelledby="${id}">${buttons}</div></div>`;
}

/**
 * The footer.
 * @param {string} base '' at the site root, '../' in a subfolder.
 * @param {string} current 'home' on the home page (section links stay on the page).
 */
export function siteFooter(base = '', current = '') {
  const home = current === 'home' ? '' : `${base}index.html`;
  return `<footer class="foot">
  <div class="wrap foot-grid">
    <div class="foot-about">
      <a class="brand" href="${base || './'}" aria-label="HUD Desk home">${BRAND_MARK}<span class="brand-name">HUD Desk<small>by Quiet Signal</small></span></a>
      <p>A plugin for Even Realities G2. Independent: not made or endorsed by Even Realities.</p>
      <p><a href="mailto:quietsignal.apps@gmail.com">quietsignal.apps@gmail.com</a></p>
    </div>
    <div>
      <p class="foot-head" role="heading" aria-level="2">Product</p>
      <ul>
        <li><a href="${home}#features">Modules</a></li>
        <li><a href="${home}#videos">Videos</a></li>
        <li><a href="${home}#no-pc">With or without a PC</a></li>
        <li><a href="${base}changelog.html">Changelog: what's new in each version</a></li>
        <li><a href="${EVEN_HUB}">HUD Desk on Even Hub</a></li>
      </ul>
    </div>
    <div>
      <p class="foot-head" role="heading" aria-level="2">Help</p>
      <ul>
        <li><a href="${home}#setup">Set up</a></li>
        <li><a href="${home}#faq">Questions</a></li>
        <li><a href="${ISSUES}">Report a bug</a></li>
        <li><a href="${ISSUES}">Suggest a feature</a></li>
      </ul>
    </div>
    <div>
      <p class="foot-head" role="heading" aria-level="2">Open source</p>
      <ul>
        <li><a href="${REPO}">Source on GitHub</a></li>
        <li><a href="${REPO}/blob/main/LICENSE">MIT License</a></li>
        <li><a href="https://github.com/2ero20ne/orca-glass">Fork of 2ero20ne/orca-glass</a></li>
        <li><a href="${base}privacy.html">Privacy policy and terms</a></li>
      </ul>
    </div>
  </div>
  <div class="wrap foot-base">
    ${themeSwitch('theme-label-foot')}
    <p class="fine">Glasses and phone pictures show invented Demo data.</p>
  </div>
</footer>`;
}
