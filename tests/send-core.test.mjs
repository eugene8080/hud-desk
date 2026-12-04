// Send to HUD Desk, the browser code shared by the Android share target and the desktop extension
// (extension/lib/send-core.js, 2026-12-04): the share-payload parser on real-world shapes, the setup code,
// the language pick, the texts (the keys shared with the bookmark keep its wording), and the page copy, which
// must clean a page exactly as the bookmark does. Synthetic data only; no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { copyPage, format, hostPattern, LANGS, MAX_PAGE_HTML_BYTES, PAGE_DROP, parseSetup, pickLang, setupAddress, sharedLink, showNote, textFor } from '../extension/lib/send-core.js';
import { bookmarkletCode, MAX_PAGE_HTML_BYTES as BRIDGE_MAX, PAGE_LANGS, pageText } from '../bridge/reader-page.mjs';
import { ARTICLE_HTML } from './reader-helpers.mjs';

const { parseHTML } = createRequire(import.meta.url)('linkedom');
const KEY = 'AbCdEfGhIjKlMnOpQrStUvWxYz012-_9';
const ORIGIN = 'https://device.example.test:8443';

test('sharedLink: the link and a title from the shapes Android apps share', () => {
  const cases = [
    // Chrome: the page title, the address as text, url empty (Chrome's own docs: the url field is often empty).
    [{ title: 'Tidal gardens of the North Coast | Example News', text: 'https://news.example.test/2026/11/29/tidal.html?unlocked_article_code=GIFT123', url: '' },
      { url: 'https://news.example.test/2026/11/29/tidal.html?unlocked_article_code=GIFT123', title: 'Tidal gardens of the North Coast | Example News' }],
    // A news app: 'Headline https://...' in text, no title.
    [{ title: '', text: 'The harbour reopens after the winter storms https://news.example.test/a.html?smid=android-share', url: '' },
      { url: 'https://news.example.test/a.html?smid=android-share', title: 'The harbour reopens after the winter storms' }],
    // A news aggregator: headline, blank line, link.
    [{ text: 'Tide tables explained\n\nhttps://aggregator.example.test/articles/CBMiQ2h0dHBz?hl=en' },
      { url: 'https://aggregator.example.test/articles/CBMiQ2h0dHBz?hl=en', title: 'Tide tables explained' }],
    // A forum app: the post's title as title, a short share link as text.
    [{ title: 'r/example - Tide tables explained', text: 'https://forum.example.test/r/example/s/AbCdEf1234' },
      { url: 'https://forum.example.test/r/example/s/AbCdEf1234', title: 'r/example - Tide tables explained' }],
    // The url field when it holds a web link; the text's link otherwise (an intent: url is skipped).
    [{ url: 'https://example.org/b', text: 'Something else https://example.net/c' }, { url: 'https://example.org/b', title: 'Something else' }],
    [{ url: 'intent://example.org/x#Intent;end', text: 'https://example.org/z' }, { url: 'https://example.org/z', title: '' }],
    // The link only in title.
    [{ title: 'https://example.org/t', text: '' }, { url: 'https://example.org/t', title: '' }],
    // The title is the link itself: the words in text name it.
    [{ title: 'https://example.org/y', text: 'Words about tides https://example.org/y' }, { url: 'https://example.org/y', title: 'Words about tides' }],
    // Sentence punctuation after the link, brackets around it, separators before it.
    [{ text: 'Read this: https://example.org/a.' }, { url: 'https://example.org/a', title: 'Read this' }],
    [{ text: '(see https://example.org/a)' }, { url: 'https://example.org/a', title: '(see' }],
    [{ text: 'Tide - https://en.example.org/wiki/Tide_(disambiguation)' }, { url: 'https://en.example.org/wiki/Tide_(disambiguation)', title: 'Tide' }],
    [{ text: 'Headline — https://example.org/a' }, { url: 'https://example.org/a', title: 'Headline' }],
    // Full-width punctuation ends a link in Chinese or Japanese text.
    [{ text: '看看这个 https://example.org/a，很好' }, { url: 'https://example.org/a', title: '看看这个 ，很好' }],
    // The first of two links; an http link goes as https (2026-12-04: the bridge fetches https only).
    [{ text: 'https://example.org/one https://example.org/two' }, { url: 'https://example.org/one', title: '' }],
    [{ text: 'http://plain.example.org/a' }, { url: 'https://plain.example.org/a', upgraded: true, title: '' }],
    // Control characters and runs of spaces in a title become single spaces; two characters are no title.
    [{ title: 'Line one\nLine\ttwo', text: 'https://example.org/c' }, { url: 'https://example.org/c', title: 'Line one Line two' }],
    [{ text: 'ok https://example.org/d' }, { url: 'https://example.org/d', title: '' }],
  ];
  for (const [payload, expected] of cases) assert.deepEqual(sharedLink(payload), expected, JSON.stringify(payload));
  assert.equal(sharedLink({ title: 'x'.repeat(500), text: 'https://example.org/e' }).title.length, 200);
  for (const nothing of [null, undefined, 'https://example.org', {}, { text: 'just words' }, { text: 'ftp://example.org/x' }, { url: 42, text: ['https://example.org'] }]) {
    assert.equal(sharedLink(nothing), null, JSON.stringify(nothing));
  }
});

// 2026-12-04: the share shapes behind '/api/reader/link 400 host=-' (worker paywall-share). The share page never sends
// a body without a link (sharedLink null -> 'no web link'); these shapes now give a link where one can be found.
test('sharedLink: deep links, bare www addresses, short links, http, and shares with no web link', () => {
  const cases = [
    // Title only, holding the link; title only, holding words: no link (below).
    [{ title: 'https://news.example.test/a?id=1', text: '', url: '' }, { url: 'https://news.example.test/a?id=1', title: '' }],
    // Text with the link after words, or on a new line after them.
    [{ text: 'The harbour reopens, read more at https://news.example.test/b' }, { url: 'https://news.example.test/b', title: 'The harbour reopens, read more at' }],
    [{ text: 'The harbour reopens\nhttps://news.example.test/c\n' }, { url: 'https://news.example.test/c', title: 'The harbour reopens' }],
    // url empty but text holding the link; url holding spaces around it.
    [{ url: '', text: 'https://news.example.test/d' }, { url: 'https://news.example.test/d', title: '' }],
    [{ url: '  https://news.example.test/e  ' }, { url: 'https://news.example.test/e', title: '' }],
    // A shortened link stays as shared: the bridge follows its redirects.
    [{ text: 'Tide tables https://t.co/AbC123xyz' }, { url: 'https://t.co/AbC123xyz', title: 'Tide tables' }],
    [{ text: 'https://bit.ly/3xAmPlE' }, { url: 'https://bit.ly/3xAmPlE', title: '' }],
    // http, upper-case scheme, http with port 80.
    [{ url: 'HTTP://News.Example.Test/f' }, { url: 'https://news.example.test/f', upgraded: true, title: '' }],
    [{ text: 'http://news.example.test:80/g' }, { url: 'https://news.example.test/g', upgraded: true, title: '' }],
    // Android deep links that carry a web address.
    [{ text: 'Harbour story android-app://com.example.news/https/news.example.test/story/1?ref=app' },
      { url: 'https://news.example.test/story/1?ref=app', title: 'Harbour story' }],
    [{ url: 'intent://news.example.test/story/2#Intent;scheme=https;package=com.example.news;end', title: 'Harbour' },
      { url: 'https://news.example.test/story/2', title: 'Harbour' }],
    // A real web link wins over a deep link in another field.
    [{ url: 'android-app://com.example.news/https/news.example.test/story/3', text: 'https://news.example.test/story/4' },
      { url: 'https://news.example.test/story/4', title: '' }],
    // A bare www address in words.
    [{ text: 'Read www.news.example.test/story/5 tonight' }, { url: 'https://www.news.example.test/story/5', title: 'Read tonight' }],
    [{ title: 'www.news.example.test/story/6', text: 'Tide words' }, { url: 'https://www.news.example.test/story/6', title: 'Tide words' }],
  ];
  for (const [payload, expected] of cases) assert.deepEqual(sharedLink(payload), expected, JSON.stringify(payload));
  // No web link: words only (title only), an app's own deep link, an intent without a web scheme, a file, a phone number.
  for (const nothing of [{ title: 'Only a headline' }, { text: 'Open in the app: examplenews://story/123' },
    { url: 'intent://story/7#Intent;scheme=examplenews;end' }, { url: 'content://com.example.files/doc.pdf' }, { text: 'tel:+15550100' },
    { text: 'android-app://com.example.news' }, { text: 'wwwexample' }]) {
    assert.equal(sharedLink(nothing), null, JSON.stringify(nothing));
  }
});

test('the setup code: one format for the share target and the extension; the key only in the fragment', () => {
  const code = setupAddress(ORIGIN, KEY);
  assert.equal(code, `${ORIGIN}/share/#key=${KEY}`);
  assert.deepEqual(parseSetup(code), { origin: ORIGIN, key: KEY });
  assert.deepEqual(parseSetup(`  ${code}\n`), { origin: ORIGIN, key: KEY }, 'pasted with spaces');
  assert.deepEqual(parseSetup(`${ORIGIN}/share#key=${KEY}`), { origin: ORIGIN, key: KEY });
  assert.deepEqual(parseSetup(`http://localhost:8787/share/#key=${KEY}`), { origin: 'http://localhost:8787', key: KEY }, 'http on this computer');
  assert.equal(setupAddress('https://DEVICE.example.test:443', KEY), `https://device.example.test/share/#key=${KEY}`, 'the origin normalised');
  for (const bad of [
    `http://device.example.test/share/#key=${KEY}`, // http off this computer
    `${ORIGIN}/share/?key=${KEY}`, // a key in the query would reach the server's logs
    `${ORIGIN}/share/?x=1#key=${KEY}`, `${ORIGIN}/other/#key=${KEY}`, `${ORIGIN}/share/#key=${KEY.slice(1)}`,
    `${ORIGIN}/share/#key=${KEY}&key=${KEY}`, `https://u:p@device.example.test/share/#key=${KEY}`, `javascript:alert(1)//share/#key=${KEY}`,
    KEY, '', null, `${ORIGIN}/share/#key=${'x'.repeat(2100)}`,
  ]) assert.equal(parseSetup(bad), null, String(bad).slice(0, 80));
  assert.throws(() => setupAddress(ORIGIN, 'short'), /bad key/);
  assert.throws(() => setupAddress('http://device.example.test', KEY), /bad origin/);
  // The extension asks for the bridge's host on any port.
  assert.equal(hostPattern(ORIGIN), 'https://device.example.test/*');
  assert.equal(hostPattern('http://localhost:8787'), 'http://localhost/*');
});

test('pickLang: the first of the browser languages HUD Desk speaks; Chinese by script or region', () => {
  assert.equal(pickLang(['de-DE', 'en']), 'de');
  assert.equal(pickLang(['zh-TW']), 'zh-Hant');
  assert.equal(pickLang(['zh-Hant-HK']), 'zh-Hant');
  assert.equal(pickLang(['zh-HK']), 'zh-Hant');
  assert.equal(pickLang(['zh-CN']), 'zh-Hans');
  assert.equal(pickLang(['zh']), 'zh-Hans');
  assert.equal(pickLang(['pt-BR', 'fr-CA']), 'fr');
  assert.equal(pickLang('ja'), 'ja');
  assert.equal(pickLang(['ko_KR']), 'ko');
  assert.equal(pickLang([]), 'en');
  assert.equal(pickLang([undefined]), 'en');
});

test('the texts: the nine languages, the same keys, {0} in the setup line, the bookmark\'s own wording where shared', () => {
  assert.deepEqual([...LANGS].sort(), [...PAGE_LANGS].sort());
  const keys = Object.keys(textFor('en')).sort();
  for (const lang of LANGS) {
    const t = textFor(lang);
    assert.deepEqual(Object.keys(t).sort(), keys, lang);
    for (const key of keys) assert.ok(typeof t[key] === 'string' && t[key].trim(), `${lang}.${key}`);
    assert.match(t.current, /\{0\}/, lang);
    assert.match(t.optIntro, /npm run send:code/, lang);
    for (const shared of ['sending', 'done', 'https', 'big', 'failed', 'added', 'notAdded']) {
      assert.equal(t[shared], pageText(lang)[shared], `${lang}.${shared}`);
    }
  }
  assert.equal(textFor('xx'), textFor('en'));
  assert.equal(format(textFor('en').current, ORIGIN), `Set up for ${ORIGIN}.`);
});

// ---- The page copy: the extension runs copyPage in the page (chrome.scripting.executeScript serialises the
// function's source); the bookmark runs its own code. Both must send the same HTML. ----
function pageContext(html, href) {
  const { document } = parseHTML(html);
  const calls = [];
  const context = vm.createContext({
    window: {}, document, location: { href }, Blob, JSON, String,
    setTimeout: () => 0,
    fetch: (url, options) => { calls.push({ url, options }); return new Promise(() => {}); },
  });
  return { document, context, calls };
}
// As chrome.scripting.executeScript runs `func`: its source alone, with JSON arguments.
const injected = (fn, args, context) => vm.runInContext(`(${fn.toString()})(...${JSON.stringify(args)})`, context);

test('copyPage cleans a page exactly as the bookmark does: the same selector, the same HTML, the same limit', () => {
  const PAGE = 'https://news.example.test/2026/11/29/tidal-gardens.html?unlocked_article_code=GIFT123';
  const html = ARTICLE_HTML.replace('</head>', '<script>window.secretState = {"user":"fixture"}</script><script type="application/ld+json">{"@type":"NewsArticle","headline":"Tidal Gardens"}</script><style>p{color:red}</style><link rel="stylesheet" href="/x.css"></head>')
    .replace('</body>', '<iframe src="https://ads.example.test/"></iframe><video src="v.mp4"></video><svg><path d="M0 0"/></svg><noscript>Enable JS</noscript></body>');
  const code = bookmarkletCode({ origin: ORIGIN, key: KEY, lang: 'en' });
  assert.ok(code.includes(`querySelectorAll('${PAGE_DROP}')`), 'the bookmark drops the same set');
  assert.equal(MAX_PAGE_HTML_BYTES, BRIDGE_MAX);
  // The bookmark's copy: the body of its fetch.
  const bookmark = pageContext(html, PAGE);
  vm.runInContext(code.slice('javascript:'.length), bookmark.context);
  const sent = JSON.parse(bookmark.calls[0].options.body);
  // The extension's copy, on a fresh parse of the same page.
  const extension = pageContext(html, PAGE);
  const copied = injected(copyPage, [MAX_PAGE_HTML_BYTES, PAGE_DROP], extension.context);
  // (Spread: the object comes from the page's realm, as executeScript's result is a structured copy.)
  assert.deepEqual({ ...copied }, { url: PAGE, title: sent.title, html: sent.html });
  assert.equal(copied.html.includes('secretState'), false, 'page scripts are not sent');
  assert.match(copied.html, /application\/ld\+json/, 'JSON-LD kept for Readability');
  for (const gone of ['p{color:red}', '<iframe', '<video', '<svg', 'Enable JS', 'x.css']) assert.equal(copied.html.includes(gone), false, gone);
  assert.match(copied.html, /Sea kale/);
  // The live page is untouched (the copy is a clone).
  assert.match(extension.document.documentElement.outerHTML, /secretState/);
  // Not https, or more than 5 MB: an error instead of the HTML.
  assert.deepEqual({ ...injected(copyPage, [MAX_PAGE_HTML_BYTES, PAGE_DROP], pageContext(html, 'http://www.example.test/a').context) }, { error: 'https' });
  const big = pageContext(`<html><body><p>${'b'.repeat(5 * 1024 * 1024 + 10)}</p></body></html>`, PAGE);
  assert.deepEqual({ ...injected(copyPage, [MAX_PAGE_HTML_BYTES, PAGE_DROP], big.context) }, { error: 'big' });
});

test('showNote: the bookmark\'s note at the top of the page, one at a time, gone on a tap', () => {
  const { document, context } = pageContext('<html><body><p>Page</p></body></html>', 'https://example.org/');
  const timers = [];
  context.setTimeout = (fn, ms) => { timers.push({ fn, ms }); return timers.length; };
  assert.equal(injected(showNote, ['Sent to HUD Desk.\nA title', 6000], context), true);
  injected(showNote, ['Second', 0], context);
  const notes = document.querySelectorAll('#hud-desk-note');
  assert.equal(notes.length, 1);
  assert.equal(notes[0].textContent, 'Second');
  assert.equal(notes[0].style.position, 'fixed');
  assert.deepEqual(timers.map(timer => timer.ms), [6000], 'a wait of 0 keeps the note');
  notes[0].onclick();
  assert.equal(document.getElementById('hud-desk-note'), null);
});
