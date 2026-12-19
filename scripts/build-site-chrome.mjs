#!/usr/bin/env node
// Writes the shared page chrome (scripts/site-chrome.mjs: <head> metadata, top bar, footer) into the hand-written
// pages of site/, between their marker comments:
//   <!-- chrome:head -->...<!-- /chrome:head -->, <!-- chrome:header -->...<!-- /chrome:header -->,
//   <!-- chrome:footer -->...<!-- /chrome:footer -->, and where present <!-- chrome:theme -->...<!-- /chrome:theme -->
// Run `npm run site:chrome` after changing scripts/site-chrome.mjs; tests/site.test.mjs fails while a page differs.
// The generated pages (privacy.html, changelog.html) call the same functions from their own scripts.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { siteFooter, siteHead, siteHeader, themeSwitch } from './site-chrome.mjs';

const root = new URL('../', import.meta.url);

/** The hand-written pages and their head metadata. */
export const HAND_PAGES = [
  {
    file: 'site/index.html', base: '', current: 'home', path: '',
    title: 'HUD Desk: your whole desk on Even Realities G2 glasses',
    description: 'HUD Desk by Quiet Signal is a free plugin for Even Realities G2 glasses: a HUD home in seven styles, Markets, Reader, Coding, Email, Messaging and AI Chat. Markets works from the phone with free keys; the rest runs through a bridge on your own Windows PC or Mac.',
  },
  {
    file: 'site/demo/is-there-a-santa-claus.html', base: '../', current: '', path: 'demo/is-there-a-santa-claus.html',
    type: 'article', title: 'Is There a Santa Claus?',
    description: 'The editorial Is There a Santa Claus?, The Sun, New York, 21 September 1897. Public domain. A demo page for HUD Desk.',
  },
];

/** Replace the text between one marker pair; throws when the page lacks the pair. */
function fill(html, name, body, file) {
  const start = `<!-- chrome:${name} -->`;
  const end = `<!-- /chrome:${name} -->`;
  const a = html.indexOf(start);
  const b = html.indexOf(end);
  if (a < 0 || b < a) throw new Error(`${file}: missing ${start} ... ${end}`);
  return `${html.slice(0, a + start.length)}\n${body}\n${html.slice(b)}`;
}

/** The page with its chrome regions rewritten from scripts/site-chrome.mjs. */
export function applyChrome(html, page) {
  let out = fill(html, 'head', `  ${siteHead(page)}`, page.file);
  out = fill(out, 'header', siteHeader(page.base, page.current), page.file);
  out = fill(out, 'footer', siteFooter(page.base, page.current), page.file);
  // Optional: the home page also offers the theme switcher in its hero.
  if (out.includes('<!-- chrome:theme -->')) out = fill(out, 'theme', `      ${themeSwitch('theme-label-hero')}`, page.file);
  return out;
}

function main() {
  for (const page of HAND_PAGES) {
    const url = new URL(page.file, root);
    // CRLF is read as LF: git stores LF, and a Windows checkout may write CRLF.
    const html = readFileSync(url, 'utf8').replace(/\r\n/g, '\n');
    const next = applyChrome(html, page);
    if (next !== html) writeFileSync(url, next, 'utf8');
    console.log(`${next === html ? 'Unchanged' : 'Wrote'} ${fileURLToPath(url)}`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main();
