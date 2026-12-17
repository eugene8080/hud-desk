// Links and Help (2026-12-18): in-place money links, the last page restored, the Help rows.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseHTML } from 'linkedom';
import { appLoader } from './app-loader.mjs';
import { loadI18n } from './load-i18n.mjs';

const load = appLoader();
const place = load('in-place-link.ts');
const support = load('support-links.ts');
const lastPage = load('last-page.ts');
const helpLinks = load('help-links.ts');
const fmp = load('markets-fmp.ts');
const twelve = load('markets-twelve-data.ts');
const { exports: i18n } = loadI18n();

test('the in-place list is explicit and pinned', () => {
  assert.deepEqual({ ...place.IN_PLACE_LINKS }, {
    fmpSignup: fmp.FMP_SIGNUP_URL,
    twelveDataSignup: twelve.TWELVE_DATA_SIGNUP_URL,
    premium: '',
    buyMeACoffee: 'https://buymeacoffee.com/quietsignal.apps/membership',
    feedbackForm: '',
  });
  assert.equal(place.isInPlaceLink(fmp.FMP_SIGNUP_URL), true);
  assert.equal(place.isInPlaceLink(twelve.TWELVE_DATA_SIGNUP_URL), true);
  // Everything else keeps the Copy dialog, including the provider homepages, terms and GitHub.
  for (const url of [fmp.FMP_HOME_URL, fmp.FMP_TERMS_URL, twelve.TWELVE_DATA_TERMS, 'https://twelvedata.com/',
    'https://github.com/eugene8080/hud-desk', 'https://openrouter.ai/typesafe/jev-router', '', 'http://x', 'not a url']) {
    assert.equal(place.isInPlaceLink(url), false, url);
  }
});

test('a set URL joins the list by origin and path, so the prefilled form matches; http never does', () => {
  const list = ['https://buymeacoffee.com/example', 'https://docs.google.com/forms/d/e/ID/viewform', ''];
  assert.equal(place.isInPlaceLink('https://buymeacoffee.com/example', list), true);
  assert.equal(place.isInPlaceLink('https://docs.google.com/forms/d/e/ID/viewform?entry.1=2', list), true);
  assert.equal(place.isInPlaceLink('https://docs.google.com/forms/d/e/OTHER/viewform', list), false);
  assert.equal(place.isInPlaceLink('http://buymeacoffee.com/example', list), false);
  assert.equal(place.isInPlaceLink('javascript:alert(1)', ['javascript:alert(1)']), false);
});

test('openInPlace saves the page, then navigates; other URLs do nothing', () => {
  const log = [];
  const win = { location: { assign: url => log.push(['go', url]) } };
  assert.equal(place.openInPlace(fmp.FMP_SIGNUP_URL, win, () => log.push(['save'])), true);
  assert.deepEqual(log, [['save'], ['go', fmp.FMP_SIGNUP_URL]]);
  log.length = 0;
  assert.equal(place.openInPlace('https://github.com/x/y', win, () => log.push(['save'])), false);
  assert.deepEqual(log, []);
  // A failing save never blocks the link.
  assert.equal(place.openInPlace(fmp.FMP_SIGNUP_URL, win, () => { throw new Error('storage'); }), true);
  assert.deepEqual(log, [['go', fmp.FMP_SIGNUP_URL]]);
});

test('the page handler navigates in place for a money link and still copies the rest', () => {
  const { document, window } = parseHTML(`<!doctype html><html><body>
    <button id="money" type="button" data-external-url="${fmp.FMP_SIGNUP_URL}">Get a key</button>
    <button id="other" type="button" data-external-url="https://github.com/eugene8080/hud-desk">GitHub</button>
  </body></html>`);
  const log = [];
  Object.defineProperty(window, 'location', { value: { assign: url => log.push(['go', url]) }, configurable: true });
  document.defaultView ?? Object.defineProperty(document, 'defaultView', { value: window });
  const { installExternalUrls } = load('external-url.ts');
  installExternalUrls(document, () => log.push(['save']));
  const sheet = document.querySelector('dialog');
  sheet.showModal = () => { sheet.open = true; };
  document.getElementById('money').dispatchEvent(new window.Event('click', { bubbles: true }));
  assert.deepEqual(log, [['save'], ['go', fmp.FMP_SIGNUP_URL]]);
  assert.notEqual(sheet.open, true);
  document.getElementById('other').dispatchEvent(new window.Event('click', { bubbles: true }));
  assert.equal(sheet.open, true);
  assert.equal(sheet.querySelector('textarea').value, 'https://github.com/eugene8080/hud-desk');
  assert.equal(log.length, 2);
});

test('the note line exists in nine languages', () => {
  const { exports: i18nAll, sandbox } = loadI18n();
  for (const lang of ['en', 'de', 'es', 'fr', 'it', 'ja', 'ko', 'zh-Hans', 'zh-Hant']) {
    i18nAll.setLang(lang);
    for (const key of ['inPlaceNote', 'helpSupport', 'helpFeedback', 'helpGithub']) {
      assert.ok(i18nAll.t(key) && i18nAll.t(key) !== key, `${lang} ${key}`);
    }
    if (lang !== 'en') assert.notEqual(i18nAll.t('inPlaceNote'), 'Opens here. Reopen HUD Desk to come back.', lang);
  }
  assert.ok(sandbox);
});

test('the Markets key form and the HUD buy link show the note', () => {
  const markets = readFileSync(new URL('../app/src/phone-markets.ts', import.meta.url), 'utf8');
  const hud = readFileSync(new URL('../app/src/hud-home/phone-hud.ts', import.meta.url), 'utf8');
  assert.match(markets, /keyForm\.append\(keyHead, missingNote, el\(doc, 'p', 'note in-place-note', tr\('inPlaceNote'\)\)/);
  assert.equal((hud.match(/makeBuyLink\(buyHref\), el\('p', 'note in-place-note', tr\('inPlaceNote'\)\)/g) ?? []).length, 2);
});

const NOW = Date.UTC(2026, 11, 18, 12);

test('last page: a saved page is read back; stale, malformed or unknown state is ignored', () => {
  const ok = lastPage.serializeLastPage('settings', 812.4, NOW);
  assert.deepEqual({ ...lastPage.parseLastPage(ok, NOW + 1000) }, { v: 1, page: 'settings', scroll: 812, at: NOW });
  const bad = [null, undefined, '', 'x', '[]', 'null', '{}',
    JSON.stringify({ v: 2, page: 'home', scroll: 0, at: NOW }),
    JSON.stringify({ v: 1, page: 'markets', scroll: 0, at: NOW }),
    JSON.stringify({ v: 1, page: 'home', scroll: -1, at: NOW }),
    JSON.stringify({ v: 1, page: 'home', scroll: '5', at: NOW }),
    JSON.stringify({ v: 1, page: 'home', scroll: 1e9, at: NOW }),
    JSON.stringify({ v: 1, page: 'home', scroll: 0, at: NOW - 25 * 3600 * 1000 }),
    JSON.stringify({ v: 1, page: 'home', scroll: 0, at: NOW + 3600 * 1000 })];
  for (const raw of bad) assert.equal(lastPage.parseLastPage(raw, NOW), null, String(raw));
  assert.equal(JSON.parse(lastPage.serializeLastPage('home', NaN, NOW)).scroll, 0);
});

function lastPageHarness(stored) {
  const { document, window } = parseHTML('<!doctype html><html><body></body></html>');
  const writes = [];
  const shown = [];
  const scrolls = [];
  let page = 'home';
  const store = { get: async () => stored, set: async (key, value) => { writes.push([key, value]); } };
  const win = { addEventListener: (type, fn) => window.addEventListener(type, fn), scrollY: 340, scrollTo: (x, y) => scrolls.push(y) };
  const ctl = lastPage.createLastPage({
    doc: document, win, store, now: () => NOW, page: () => page,
    showPage: next => { shown.push(next); page = next; },
  });
  return { ctl, window, writes, shown, scrolls, setPage: next => { page = next; } };
}

test('last page: restore shows the saved page and scroll once; an invalid state changes nothing', async () => {
  const h = lastPageHarness(lastPage.serializeLastPage('settings', 500, NOW - 1000));
  assert.equal(await h.ctl.restore(), true);
  assert.deepEqual(h.shown, ['settings']);
  assert.deepEqual(h.scrolls, [500]);
  assert.equal(await h.ctl.restore(), false, 'a second call does nothing');
  const bad = lastPageHarness('{"v":1,"page":"nope"}');
  assert.equal(await bad.ctl.restore(), false);
  assert.deepEqual(bad.shown, []);
  const throwing = lastPage.createLastPage({
    doc: parseHTML('<html><body></body></html>').document, win: { addEventListener() {} },
    store: { get: async () => { throw new Error('storage'); }, set: async () => {} },
    now: () => NOW, page: () => 'home', showPage() {},
  });
  assert.equal(await throwing.restore(), false);
});

test('last page: nothing is written before restore; save and pagehide write the page and scroll after', async () => {
  const h = lastPageHarness(null);
  h.ctl.save();
  h.window.dispatchEvent(new h.window.Event('pagehide'));
  assert.deepEqual(h.writes, [], 'the boot default must not overwrite the real place');
  await h.ctl.restore();
  h.setPage('settings');
  h.ctl.save();
  h.window.dispatchEvent(new h.window.Event('pagehide'));
  assert.equal(h.writes.length, 2);
  assert.equal(h.writes[0][0], 'last-page');
  assert.deepEqual({ ...JSON.parse(h.writes[0][1]) }, { v: 1, page: 'settings', scroll: 340, at: NOW });
});

const helpDom = () => parseHTML(`<!doctype html><html><body>
  <p id="help-support-row" hidden><button id="help-support"></button></p>
  <p id="help-feedback-row" hidden><button id="help-feedback"></button></p>
  <p id="help-github-row"><button id="help-github"></button></p></body></html>`);
const ctx = { appVersion: '1.0.413', bridgeVersion: '', phoneOs: 'Android 14', evenApp: '', module: 'markets', language: 'de' };

test('Help rows are hidden while their URL is empty; GitHub always shows and copies', () => {
  const { document } = helpDom();
  // Empty URLs injected: the rule under test is 'hidden while empty', whatever the shipped constants are.
  const links = helpLinks.createHelpLinks({ doc: document, context: () => ctx, urls: { support: '', feedback: '', github: support.GITHUB_ISSUES_URL } });
  links.render();
  assert.equal(document.getElementById('help-support-row').hidden, true);
  assert.equal(document.getElementById('help-feedback-row').hidden, true);
  assert.equal(document.getElementById('help-support').dataset.externalUrl, undefined);
  assert.equal(document.getElementById('help-github-row').hidden, false);
  const github = new URL(document.getElementById('help-github').dataset.externalUrl);
  assert.equal(github.origin + github.pathname, support.GITHUB_ISSUES_URL);
  assert.match(github.searchParams.get('body'), /Bridge: none/);
  assert.equal(document.querySelectorAll('.in-place-note').length, 0);
  assert.equal(place.isInPlaceLink(document.getElementById('help-github').dataset.externalUrl), false);
});

test('Help rows show, carry the note and prefill the feedback form once their URLs are set', () => {
  const { document, window } = helpDom();
  let current = ctx;
  const urls = { support: 'https://buymeacoffee.com/example', feedback: 'https://docs.google.com/forms/d/e/ID/viewform', github: support.GITHUB_ISSUES_URL };
  const links = helpLinks.createHelpLinks({ doc: document, context: () => current, urls });
  links.render();
  assert.equal(document.getElementById('help-support-row').hidden, false);
  assert.equal(document.getElementById('help-support').dataset.externalUrl, urls.support);
  assert.equal(document.getElementById('help-feedback-row').hidden, false);
  assert.equal(document.querySelectorAll('#help-support-row .in-place-note, #help-feedback-row .in-place-note').length, 2);
  assert.equal(document.querySelector('#help-github-row .in-place-note'), null);
  const feedback = new URL(document.getElementById('help-feedback').dataset.externalUrl);
  assert.deepEqual(Object.fromEntries(feedback.searchParams), {
    app_version: '1.0.413', bridge_version: 'none', phone_os: 'Android 14', even_app_version: 'unknown', module: 'markets', language: 'de',
  });
  // Re-rendering does not stack notes, and the URL follows the module on screen at the tap.
  links.render();
  assert.equal(document.querySelectorAll('.in-place-note').length, 2);
  current = { ...ctx, module: 'chat', bridgeVersion: '1.0.413' };
  document.getElementById('help-feedback').dispatchEvent(new window.Event('click', { bubbles: true }));
  const tapped = new URL(document.getElementById('help-feedback').dataset.externalUrl);
  assert.equal(tapped.searchParams.get('module'), 'chat');
  assert.equal(tapped.searchParams.get('bridge_version'), '1.0.413');
  assert.equal(place.isInPlaceLink(tapped.toString(), Object.values(urls)), true);
});

test('the feedback links carry only the six technical fields; control characters and non-https bases are dropped', () => {
  assert.deepEqual([...support.FEEDBACK_PARAMS], ['app_version', 'bridge_version', 'phone_os', 'even_app_version', 'module', 'language']);
  const url = new URL(support.feedbackUrl('https://docs.google.com/forms/x/viewform?usp=pp_url', { ...ctx, module: 'a\nb\u0085' + 'c'.repeat(200) }));
  assert.equal(url.searchParams.get('usp'), 'pp_url');
  assert.equal([...url.searchParams.keys()].length, 7);
  assert.equal(url.searchParams.get('module').length <= 80, true);
  assert.doesNotMatch(url.searchParams.get('module'), /[\n\u0085]/);
  assert.equal(support.feedbackUrl('http://example.com/f', ctx), '');
  assert.equal(support.feedbackUrl('', ctx), '');
  assert.equal(support.githubIssueUrl('javascript:x', ctx), '');
  assert.equal(helpLinks.phoneOsFromUserAgent('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit'), 'Android 14');
  assert.equal(helpLinks.phoneOsFromUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X)'), 'iOS 17.2');
  assert.equal(helpLinks.phoneOsFromUserAgent('curl/8'), '');
});

test('index.html has the three Help rows and docs/feedback.md names every prefill parameter', () => {
  const html = readFileSync(new URL('../app/index.html', import.meta.url), 'utf8');
  for (const id of ['help-support-row', 'help-feedback-row', 'help-github-row']) assert.match(html, new RegExp(`id="${id}"`));
  assert.match(html, /id="help-support-row" hidden/);
  assert.match(html, /id="help-feedback-row" hidden/);
  const doc = readFileSync(new URL('../docs/feedback.md', import.meta.url), 'utf8');
  for (const name of support.FEEDBACK_PARAMS) assert.ok(doc.includes('`' + name + '`'), name);
});
