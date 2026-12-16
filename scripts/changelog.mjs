#!/usr/bin/env node
// The user-facing changelog (Eugene, 2026-12-16: "there should be a running change log for users and it should be on
// our website ... Github read me and a section in the Even App settings help section"). CHANGELOG.md at the repo root
// is the one source; this script renders it into three places and tests/changelog.test.mjs fails while any is stale:
//
//   README.md                  the last README_COUNT versions between <!-- changelog:start --> and <!-- changelog:end -->
//   site/changelog.html        every version, one anchor per version (#v1-0-394), in the website's style
//   app/src/changelog-data.ts  the last APP_COUNT versions, bundled into the phone app (works offline)
//
// Run `npm run changelog` after a hand edit of CHANGELOG.md; scripts/changelog-add.mjs runs it for a new version.
//
// CHANGELOG.md grammar (the parser accepts only this, and throws on anything it cannot place, so a typo fails the test
// instead of silently dropping a line):
//   ## 1.0.394 — 2026-12-16                    one version
//   ## 1.0.362–1.0.363 — 2026-12-15            a run of versions folded together (date = the newest build)
//   ## 1.0.300 — 2026-12-12 — public release   the build published on Even Hub
//   - A bullet.                                 one user-facing change; long bullets may not wrap onto a second line
//   A plain line.                               a paragraph (the public releases' 'Published on ...' line)
//   ## Older versions                           a heading without a version closes the list; its text is the footer
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { COUNTER, escapeHtml, ISSUES } from './build-site-privacy.mjs';

export const SOURCE = 'CHANGELOG.md';
export const README = 'README.md';
export const SITE_PAGE = 'site/changelog.html';
export const APP_DATA = 'app/src/changelog-data.ts';
export const SITE_URL = 'https://eugene8080.github.io/hud-desk/changelog.html';
export const REPO_URL = 'https://github.com/eugene8080/hud-desk/blob/main/CHANGELOG.md';
export const README_COUNT = 3;
export const APP_COUNT = 10;
export const README_START = '<!-- changelog:start -->';
export const README_END = '<!-- changelog:end -->';

const root = new URL('../', import.meta.url);
// CRLF is read as LF: git stores LF, and a Windows checkout (core.autocrlf) may write CRLF.
export const readText = path => readFileSync(new URL(path, root), 'utf8').replace(/\r\n/g, '\n');

const VERSION = String.raw`\d+\.\d+\.\d+`;
// The separator is an em dash with spaces; a run of versions uses an en dash (1.0.362–1.0.363).
const HEADING = new RegExp(String.raw`^## (${VERSION})(?:–(${VERSION}))? — (\d{4}-\d{2}-\d{2})( — public release)?$`);

/** Compare two x.y.z versions numerically (1.0.99 < 1.0.100). */
export function compareVersions(a, b) {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i += 1) if (pa[i] !== pb[i]) return pa[i] - pb[i];
  return 0;
}

/** Every version from low to high inclusive, same major.minor (the app only bumps the patch number). */
export function versionRange(low, high) {
  const [a, b] = [low, high].sort(compareVersions);
  const [major, minor, from] = a.split('.').map(Number);
  const [major2, minor2, to] = b.split('.').map(Number);
  if (major !== major2 || minor !== minor2) throw new Error(`A version run must share major.minor: ${low}–${high}`);
  const out = [];
  for (let patch = to; patch >= from; patch -= 1) out.push(`${major}.${minor}.${patch}`);
  return out; // newest first, as the file is
}

/**
 * Parse CHANGELOG.md.
 * @param {string} markdown
 * @returns {{ entries: { version: string, versions: string[], date: string, publicRelease: boolean,
 *   items: string[], paragraphs: string[] }[], footer: string[] }}
 */
export function parseChangelog(markdown) {
  const entries = [];
  const footer = [];
  let current = null;
  let inFooter = false;
  let seenFirst = false;
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  lines.forEach((raw, index) => {
    const line = raw.trimEnd();
    const where = `${SOURCE}:${index + 1}`;
    if (line.startsWith('## ')) {
      const match = line.match(HEADING);
      if (!match) {
        // A heading with no version ends the list; everything after it is the footer.
        if (/\d+\.\d+\.\d+/.test(line)) throw new Error(`${where}: a version heading must read '## 1.0.NNN — YYYY-MM-DD': ${line}`);
        inFooter = true;
        current = null;
        return;
      }
      if (inFooter) throw new Error(`${where}: a version after the footer heading`);
      seenFirst = true;
      const versions = match[2] ? versionRange(match[1], match[2]) : [match[1]];
      current = { version: versions[0], versions, date: match[3], publicRelease: Boolean(match[4]), items: [], paragraphs: [] };
      entries.push(current);
      return;
    }
    if (line === '') return;
    if (inFooter) { footer.push(line); return; }
    if (!seenFirst) return; // the title and the introduction
    if (!current) throw new Error(`${where}: text outside a version`);
    if (line.startsWith('- ')) current.items.push(line.slice(2).trim());
    else if (/^\s/.test(raw) || line.startsWith('#')) throw new Error(`${where}: unsupported Markdown: ${line}`);
    else current.paragraphs.push(line);
  });
  for (const entry of entries) {
    if (entry.items.length === 0 && entry.paragraphs.length === 0) throw new Error(`${SOURCE}: ${entry.version} has no text`);
  }
  // Newest first, no version twice, dates never go up as versions go down.
  const all = entries.flatMap(entry => entry.versions);
  for (let i = 1; i < all.length; i += 1) {
    if (compareVersions(all[i - 1], all[i]) <= 0) throw new Error(`${SOURCE}: ${all[i - 1]} is followed by ${all[i]}; newest first, each version once`);
  }
  for (let i = 1; i < entries.length; i += 1) {
    if (entries[i - 1].date < entries[i].date) throw new Error(`${SOURCE}: ${entries[i - 1].version} (${entries[i - 1].date}) is dated before ${entries[i].version} (${entries[i].date})`);
  }
  return { entries, footer };
}

/** The heading text: '1.0.394' or '1.0.362–1.0.363'. */
export const versionLabel = entry => entry.versions.length > 1
  ? `${entry.versions[entry.versions.length - 1]}–${entry.versions[0]}` : entry.version;

/** The anchor for a version on the website: 1.0.394 -> v1-0-394. */
export const anchor = version => `v${version.replaceAll('.', '-')}`;

/** Inline text to HTML: escaped, bare https URLs linked (trailing sentence punctuation and ')' stay outside). */
export function inlineHtml(text) {
  return escapeHtml(text).replace(/https:\/\/[^\s<)]+/g, url => {
    const [, href, tail] = url.match(/^(.*?)([.,;:]*)$/);
    return `<a href="${href}">${href}</a>${tail}`;
  });
}

/** The README block: the newest README_COUNT versions and links to the full list. */
export function renderReadme(entries) {
  const lines = [README_START];
  for (const entry of entries.slice(0, README_COUNT)) {
    lines.push(`### ${versionLabel(entry)} (${entry.date}${entry.publicRelease ? ', public release' : ''})`, '');
    for (const paragraph of entry.paragraphs) lines.push(paragraph, '');
    for (const item of entry.items) lines.push(`- ${item}`);
    lines.push('');
  }
  lines.push(`Every version: [CHANGELOG.md](CHANGELOG.md) and the [changelog on the website](${SITE_URL}).`, README_END);
  return lines.join('\n');
}

/** README.md with its changelog block replaced. Throws if the markers are missing. */
export function updateReadme(readme, entries) {
  const start = readme.indexOf(README_START);
  const end = readme.indexOf(README_END);
  if (start < 0 || end < start) throw new Error(`${README} has no ${README_START} ... ${README_END} block`);
  return readme.slice(0, start) + renderReadme(entries) + readme.slice(end + README_END.length);
}

/** The website page with every version. */
export function renderSitePage({ entries, footer }) {
  const sections = entries.map(entry => {
    // Extra versions of a folded run get their own empty anchors, so #v1-0-362 still lands on its section.
    const extra = entry.versions.slice(1).map(version => `<span id="${anchor(version)}"></span>`).join('');
    const tag = entry.publicRelease ? ' <span class="release-tag">Public release</span>' : '';
    const parts = [`<section class="release${entry.publicRelease ? ' public' : ''}" id="${anchor(entry.version)}">${extra}`,
      `<h2><a href="#${anchor(entry.version)}">${escapeHtml(versionLabel(entry))}</a>${tag}</h2>`,
      `<p class="updated"><time datetime="${entry.date}">${entry.date}</time></p>`];
    for (const paragraph of entry.paragraphs) parts.push(`<p>${inlineHtml(paragraph)}</p>`);
    if (entry.items.length) parts.push(`<ul>\n${entry.items.map(item => `  <li>${inlineHtml(item)}</li>`).join('\n')}\n</ul>`);
    parts.push('</section>');
    return parts.join('\n');
  });
  const foot = footer.map(line => `<p>${inlineHtml(line)}</p>`).join('\n');
  return `<!doctype html>
<!-- Generated from ${SOURCE} by scripts/changelog.mjs. Do not edit by hand: edit ${SOURCE} and run npm run changelog. -->
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>HUD Desk: changelog</title>
  <meta name="description" content="What changed in each version of HUD Desk, a plugin for Even Realities G2 by Quiet Signal.">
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
      <a href="index.html#setup">Set up</a>
      <a href="changelog.html" aria-current="page">Changelog</a>
      <a href="privacy.html">Privacy</a>
      <a href="https://github.com/eugene8080/hud-desk">GitHub</a>
    </nav>
  </div>
</header>

<main id="main" class="doc changelog">
<h1 id="changelog">Changelog</h1>
<p>What changed in each version, newest first. Betas reach testers first; a <strong>public release</strong> is the version published on Even Hub for everyone. Dates are the day the build was made (UTC).</p>
${sections.join('\n')}
${foot}
</main>

<footer class="foot">
  <div class="wrap foot-grid">
    <div>
      <p class="foot-brand">HUD Desk</p>
      <p>By Quiet Signal. <a href="mailto:quietsignal.apps@gmail.com">quietsignal.apps@gmail.com</a></p>
    </div>
    <div>
      <p><a href="index.html">Back to the HUD Desk page</a></p>
      <p><a href="${REPO_URL}">This changelog on GitHub</a></p>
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

/** The phone app's bundled copy: the newest APP_COUNT versions as data (the app escapes when it draws). */
export function renderAppData(entries) {
  const data = entries.slice(0, APP_COUNT).map(entry => ({
    version: versionLabel(entry), anchor: anchor(entry.version), date: entry.date,
    publicRelease: entry.publicRelease, paragraphs: entry.paragraphs, items: entry.items,
  }));
  return `// Generated from ${SOURCE} by scripts/changelog.mjs. Do not edit by hand: edit ${SOURCE} and run npm run changelog.
// Settings > Help > What's new draws these entries (app/src/whats-new.ts); the text stays English in every language.
export type ChangelogEntry = {
  version: string;
  anchor: string;
  date: string;
  publicRelease: boolean;
  paragraphs: string[];
  items: string[];
};

export const CHANGELOG_URL = ${JSON.stringify(SITE_URL)};

export const CHANGELOG: readonly ChangelogEntry[] = ${JSON.stringify(data, null, 2)};
`;
}

/** Every generated file, as { path: expected text }. */
export function renderAll(markdown, readme) {
  const parsed = parseChangelog(markdown);
  return {
    [README]: updateReadme(readme, parsed.entries),
    [SITE_PAGE]: renderSitePage(parsed),
    [APP_DATA]: renderAppData(parsed.entries),
  };
}

/** Regenerate the three outputs from CHANGELOG.md. Returns the paths that changed. */
export function writeAll(base = root) {
  const read = path => readFileSync(new URL(path, base), 'utf8').replace(/\r\n/g, '\n');
  const outputs = renderAll(read(SOURCE), read(README));
  const changed = [];
  for (const [path, text] of Object.entries(outputs)) {
    let before = null;
    try { before = read(path); } catch { /* a new file */ }
    if (before === text) continue;
    writeFileSync(new URL(path, base), text, 'utf8');
    changed.push(path);
  }
  return changed;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const changed = writeAll();
  console.log(changed.length ? `Updated ${changed.join(', ')} from ${SOURCE}.` : `Up to date with ${SOURCE}.`);
}
