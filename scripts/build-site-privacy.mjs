#!/usr/bin/env node
// Renders site/privacy.html from store/privacy-and-terms.md, so the website shows the same policy
// text as the Even Hub listing. Run `npm run site:privacy` after changing the Markdown; the test in
// tests/site.test.mjs fails while the two differ.
//
// The converter covers only what that file uses: '#', '##', '###' headings, paragraphs (one source
// line per visual line, joined with <br>), **bold**, a '---' rule, bare https URLs and e-mail
// addresses. Anything else stays literal text, escaped, so new Markdown syntax shows up as visible
// asterisks in the preview rather than as silently wrong HTML.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const SOURCE = 'store/privacy-and-terms.md';
export const TARGET = 'site/privacy.html';
// The repository's issue forms (bug report, feature request), as linked from the site's footer.
export const ISSUES = 'https://github.com/eugene8080/hud-desk/issues/new/choose';
// The website's visit counter (Eugene, 2026-12-03: see which posts bring visitors). GoatCounter sets no
// cookies and keeps no IP address; its count.js skips localhost, so local previews are not counted.
// site/index.html carries the same tag; tests/site.test.mjs allows this one script from another origin.
export const COUNTER_SRC = 'https://gc.zgo.at/count.js';
export const COUNTER_ENDPOINT = 'https://quietsignalapp.goatcounter.com/count';
export const COUNTER = `<script data-goatcounter="${COUNTER_ENDPOINT}" async src="${COUNTER_SRC}"></script>`;

const root = new URL('../', import.meta.url);

/** Escape the three characters that change meaning in HTML text and in double-quoted attributes. */
export function escapeHtml(text) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Inline Markdown on one escaped line: **bold**, bare URLs, e-mail addresses. */
export function inline(text) {
  let html = escapeHtml(text);
  html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  // A URL ends before whitespace, '<' or a closing parenthesis; trailing sentence punctuation is
  // not part of it ("... at https://example.org." links without the full stop).
  html = html.replace(/https?:\/\/[^\s<)]+/g, url => {
    const match = url.match(/^(.*?)([.,;:]*)$/);
    const href = match ? match[1] : url;
    const tail = match ? match[2] : '';
    return `<a href="${href}">${href}</a>${tail}`;
  });
  html = html.replace(/(^|[\s(])([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/g,
    (_, lead, mail) => `${lead}<a href="mailto:${mail}">${mail}</a>`);
  return html;
}

/** Turn a heading into an id: lower case, letters and digits joined by '-'. */
export function slug(text) {
  return text.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'section';
}

/**
 * Convert the policy Markdown to an HTML fragment.
 * @param {string} markdown
 * @returns {{ html: string, headings: { level: number, text: string }[] }}
 */
export function renderMarkdown(markdown) {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  const headings = [];
  const used = new Map();
  let paragraph = [];

  const flush = () => {
    if (paragraph.length === 0) return;
    const cls = /^Updated /.test(paragraph[0]) ? ' class="updated"' : '';
    out.push(`<p${cls}>${paragraph.map(inline).join('<br>\n')}</p>`);
    paragraph = [];
  };

  for (const raw of lines) {
    const line = raw.trimEnd();
    const heading = line.match(/^(#{1,3})\s+(.+)$/);
    if (heading) {
      flush();
      const level = heading[1].length;
      const text = heading[2].trim();
      headings.push({ level, text });
      // Ids keep links stable (privacy.html#terms-of-use); a repeated heading gets -2, -3.
      const base = slug(text);
      const count = (used.get(base) || 0) + 1;
      used.set(base, count);
      const id = count === 1 ? base : `${base}-${count}`;
      out.push(`<h${level} id="${id}">${inline(text)}</h${level}>`);
    } else if (/^-{3,}$/.test(line)) {
      flush();
      out.push('<hr>');
    } else if (line === '') {
      flush();
    } else {
      paragraph.push(line);
    }
  }
  flush();
  return { html: out.join('\n'), headings };
}

/** The whole privacy page: the site's header and footer around the rendered policy. */
export function renderPrivacyPage(markdown) {
  const { html } = renderMarkdown(markdown);
  return `<!doctype html>
<!-- Generated from ${SOURCE} by scripts/build-site-privacy.mjs. Do not edit by hand: edit the
     Markdown and run npm run site:privacy. -->
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>HUD Desk: privacy policy and terms of use</title>
  <meta name="description" content="Privacy policy and terms of use for HUD Desk, a plugin for Even Realities G2 by Quiet Signal.">
  <meta property="og:url" content="https://huddesk.ai/privacy.html">
  <link rel="canonical" href="https://huddesk.ai/privacy.html">
  <meta name="color-scheme" content="dark">
  <meta name="theme-color" content="#000000">
  <link rel="icon" href="favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="style.css">
  ${COUNTER}
</head>
<body>
<a class="skip" href="#main">Skip to content</a>

<header class="top">
  <div class="wrap top-row">
    <a class="brand" href="./" aria-label="HUD Desk home">
      <img src="favicon.svg" width="24" height="24" alt="">
      <span>HUD Desk</span>
    </a>
    <nav class="top-nav" aria-label="Main">
      <a href="index.html#features">Features</a>
      <a href="index.html#your-data">Your data</a>
      <a href="index.html#setup">Set up</a>
      <a href="changelog.html">Changelog</a>
      <a href="privacy.html" aria-current="page">Privacy</a>
      <a href="https://github.com/eugene8080/hud-desk">GitHub</a>
    </nav>
  </div>
</header>

<main id="main" class="doc">
${html}
</main>

<footer class="foot">
  <div class="wrap foot-grid">
    <div>
      <p class="foot-brand">HUD Desk</p>
      <p>By Quiet Signal. <a href="mailto:quietsignal.apps@gmail.com">quietsignal.apps@gmail.com</a></p>
    </div>
    <div>
      <p><a href="index.html">Back to the HUD Desk page</a></p>
      <p><a href="https://github.com/eugene8080/hud-desk/blob/main/${SOURCE}">This policy on GitHub</a></p>
      <p><a href="${ISSUES}">Report a bug</a> · <a href="${ISSUES}">Suggest a feature</a></p>
    </div>
    <div>
      <p>Headings in Departure Mono by Helena Zhang, <a href="fonts/DEPARTURE-MONO-OFL.txt">SIL Open Font License 1.1</a>.</p>
    </div>
  </div>
</footer>
</body>
</html>
`;
}

function main() {
  const markdown = readFileSync(new URL(SOURCE, root), 'utf8');
  const page = renderPrivacyPage(markdown);
  const target = new URL(TARGET, root);
  writeFileSync(target, page, 'utf8');
  console.log(`Wrote ${fileURLToPath(target)} (${Buffer.byteLength(page)} bytes) from ${SOURCE}.`);
}

// Run only when called as a script; tests import the functions above.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
