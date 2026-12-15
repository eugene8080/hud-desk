// News feeds in the app (2026-12-07): the headline rows (app/src/reader-news.ts) in the nine languages, and Settings > Reader >
// News feeds (app/src/phone-news.ts) on the real app/index.html in linkedom. Synthetic feeds; the bridge is a stub api.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import { loadI18n } from './load-i18n.mjs';

const { parseHTML } = createRequire(import.meta.url)('linkedom');
const transpile = name => ts.transpileModule(readFileSync(new URL(`../app/src/${name}`, import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const load = (name, context = {}) => { const exports = {}; vm.runInNewContext(transpile(name), { exports, Intl, ...context }); return exports; };
const { exports: i18n } = loadI18n();
const text = load('text.ts', { TextEncoder });
const ARIAL = JSON.parse(readFileSync(new URL('./fixtures/arial-21px-advances.json', import.meta.url), 'utf8')).advances;
const isWide = c => (c >= 0x1100 && c <= 0x115f) || (c >= 0x2e80 && c <= 0xa4cf) || (c >= 0xac00 && c <= 0xd7a3) || (c >= 0xf900 && c <= 0xfaff) ||
  (c >= 0xfe30 && c <= 0xfe4f) || (c >= 0xff00 && c <= 0xff60) || (c >= 0xffe0 && c <= 0xffe6);
const canvasWidth = value => [...value].reduce((sum, ch) => sum + (isWide(ch.codePointAt(0)) ? 21 : ARIAL[ch.codePointAt(0).toString(16)] ?? 21), 0);
const canvas = { createElement: () => ({ getContext: () => ({ font: '', measureText: value => ({ width: canvasWidth(value) }) }) }) };
const list = load('session-list.ts', { __APP_VERSION__: '1.0.208', TextEncoder, document: canvas, require: name => (name === './i18n' ? i18n : text) });
const news = load('reader-news.ts', { require: name => ({ './i18n': i18n, './session-list': list })[name] });
const LANGS = ['en', 'zh-Hans', 'zh-Hant', 'fr', 'de', 'it', 'ja', 'ko', 'es'];
const inLang = (lang, fn) => { const before = i18n.getLang(); i18n.setLang(lang); try { return fn(); } finally { i18n.setLang(before); } };
const plain = value => JSON.parse(JSON.stringify(value));

test('Reddit wrapping and later paragraphs align with the username in native and pixel layout', () => {
  const long = `Opening line. ${'Fresh soil and a cool afternoon make the seedlings easier to move. '.repeat(24)}Last line of this reply.`;
  const first = '-u/gardener: First paragraph.\n  \n  This later paragraph belongs to the same author.';
  const prefix = '    --u/sample {OP}: ';
  const source = `${first}\n--u/sample {OP}: ${long}\n\n-u/other: Right.`;
  for (const measure of [canvasWidth, value => value.length * 10]) {
    const width = measure(prefix + 'Two short sentences and more');
    const pages = text.readerPages(source, measure, width, 7, Infinity, 0, false, true);
    const rows = pages.flatMap(page => page.text.split('\n'));
    const replyStart = rows.findIndex(row => row.startsWith(prefix));
    const replyEnd = rows.findIndex(row => row.endsWith('reply.'));
    const hang = /^ +/.exec(rows[replyStart + 1])?.[0];
    assert.ok(pages.length > 1 && hang && replyEnd > replyStart);
    assert.ok(Math.abs(measure(hang) - measure('    --u/')) <= measure(' ') / 2);
    assert.ok(rows.slice(replyStart + 1, replyEnd + 1).every(row => row.startsWith(hang)));
    const textBody = [rows[replyStart].slice(prefix.length), ...rows.slice(replyStart + 1, replyEnd + 1)].map(row => row.trim()).join(' ');
    assert.equal(textBody, long);
    assert.ok(pages.some(page => page.continuation === '    (cont.) u/sample'));
    assert.ok(pages.every(page => page.text.split('\n').length + Number(!!page.continuation) <= 7));
    assert.ok(Math.abs(measure(/^ +/.exec(rows[1])[0]) - measure('  -u/')) <= measure(' ') / 2);
    const rootWrap = text.readerPages(`u/root: ${long}`, measure, width, 7, Infinity, 0, false, true)[0].text.split('\n')[1];
    assert.ok(Math.abs(measure(/^ +/.exec(rootWrap)[0]) - measure('u/')) <= measure(' ') / 2);
    assert.match(rows[1], /^ +This later paragraph/);
    assert.equal(rows.at(-1), '  -u/other: Right.');
    assert.ok(!rows.join('\n').includes('…'));
  }
});

test('rows: the age (minutes, hours, days) or the state on the right; a feed shows its access type', () => {
  inLang('en', () => {
    const now = Date.UTC(2026, 11, 7, 12);
    const row = (state, ago) => ({ ...news.headlineColumns({ key: 'k', title: 'Story', state, ...(ago !== undefined && { publishedAt: now - ago }) }, now) });
    assert.deepEqual([row('ready', 30_000).right, row('ready', 59 * 60_000).right, row('ready', 2 * 3600_000).right, row('new', 47 * 3600_000).right, row('ready', 3 * 86_400_000).right],
      ['[0m]', '[59m]', '[2h]', '[47h]', '[3d]']);
    assert.equal(row('ready').right, '', 'no date: nothing');
    assert.deepEqual([row('fetching', 1).right, row('failed', 1).right, row('partial', 1).right, row('subscriber', 1).right],
      ['[Fetching]', '[Failed]', '[Preview]', '[Subscriber]']);
    assert.equal(row('fetching').busy, true);
    assert.deepEqual({ ...news.feedColumns({ name: 'Wire', access: 'subscription' }) }, { marker: '', title: 'Wire', right: '[Subscribed]', preserveSuffix: false });
    assert.equal(news.feedAccessRight({ access: 'free-stories' }), 'Free stories');
    assert.equal(news.feedAccessRight({ access: 'free' }), 'Free');
    assert.equal(news.feedAccessRight({ access: 'metered', meter: { used: 2, total: 5, source: 'count' } }), '2/5');
    assert.equal(news.feedAccessRight({ access: 'metered', meter: { used: 2, source: 'count' } }), '2 used');
    assert.equal(news.feedAccessRight({ access: 'metered', meter: { used: 5, total: 5, source: 'count', exhausted: true } }), 'Used up');
    assert.equal(news.meterStatus({ meter: { used: 2, total: 5, source: 'site', seenAt: Date.UTC(2026, 11, 7, 14, 5) } }),
      'Used this month: 2 of 5 (site, 14:05)');
    assert.equal(news.meterStatus({ meter: { used: 2, source: 'count' } }), 'Used this month: 2 (counted by HUD Desk)');
    assert.equal(news.headlineRight({ state: 'ready', free: true, publishedAt: now - 3600_000 }, now), '[Free]');
    assert.equal(news.newsListHead({ name: 'Washington Post', access: 'metered', meter: { used: 2, total: 5, source: 'count' } }),
      '[Washington Post · 2 of 5 used]');
    assert.equal(news.newsListHead({ name: 'Washington Post', access: 'metered', meter: { used: 2, source: 'count' } }),
      '[Washington Post · 2 used]');
    assert.equal(news.newsListHead({ name: 'Wire', access: 'free' }), '[Wire]');
    assert.equal(news.newsAge(now + 5000, now), '0m', 'a date in the future is now');
  });
});

test('headline gutter: / fetched and unopened, - opened, the dots while fetching, o where no article is fetched (2026-12-07)', () => {
  inLang('en', () => {
    const marker = (state, opened) => news.headlineMarker({ state, ...(opened !== undefined && { opened }) });
    assert.equal(news.NEWS_NOT_FETCHED, 'o');
    assert.equal(marker('ready'), '/', 'older bridges send no opened flag: unopened');
    assert.equal(marker('ready', false), '/');
    assert.equal(marker('ready', true), '-');
    // Not fetched: never tried, 'When I open it' rows, summary rows, a failed fetch and a teaser: no full article here.
    for (const state of ['new', 'unopened', 'summary', 'failed', 'partial', 'subscriber']) assert.equal(marker(state, true), 'o', state);
    // Fetching: the busy dots draw the gutter, so the marker itself stays empty.
    assert.deepEqual([marker('fetching'), news.headlineColumns({ key: 'k', title: 'Story', state: 'fetching' }).busy], ['', true]);
    const columns = state => ({ ...news.headlineColumns({ key: 'k', title: 'Story', state, opened: state === 'ready' }, 0) });
    assert.deepEqual([columns('ready').marker, columns('ready').busy], ['-', false]);
    // A failed fetch keeps its right-hand label next to the new marker.
    assert.deepEqual([columns('failed').marker, columns('failed').right], ['o', '[Failed]']);
  });
});

test('phone paper labels are localized and keep the Metered budget in the short form', () => {
  const labels = feed => [...news.phonePaperLabels(feed, news.feedColumns(feed).right)];
  inLang('en', () => {
    assert.deepEqual(labels({ access: 'subscription' }), ['[Subscribed]', '[Sub]']);
    assert.deepEqual(labels({ access: 'free-stories' }), ['[Free stories]', '[Free]']);
    assert.deepEqual(labels({ access: 'free' }), ['[Free]', '[Free]']);
    assert.deepEqual(labels({ access: 'metered', meter: { used: 3, total: 5 } }), ['[Metered 3/5]', '[Mtr 3/5]']);
    assert.deepEqual(labels({ access: 'metered', meter: { used: 2 } }), ['[Metered 2 used]', '[Mtr 2]']);
    assert.deepEqual(labels({ access: 'metered', meter: { exhausted: true } }), ['[Used up]', '[Used up]']);
    assert.deepEqual(labels({ access: 'subscription', teaserPaused: true }), ['[Paused]', '[Paused]']);
  });
  for (const lang of LANGS) inLang(lang, () => {
    assert.equal(labels({ access: 'subscription' })[1], `[${i18n.t('newsAccessSubCompact')}]`);
    assert.equal(labels({ access: 'free-stories' })[1], `[${i18n.t('newsAccessStoriesCompact')}]`);
    assert.equal(labels({ access: 'metered', allowance: 5 })[1], `[${i18n.t('newsAccessMeterCompact')} 0/5]`);
  });
});

test('every language: the News labels fit the native right column (242 px) and the row titles', () => {
  for (const lang of LANGS) inLang(lang, () => {
    const now = Date.UTC(2026, 11, 7, 12);
    for (const state of ['fetching', 'failed', 'partial', 'subscriber']) {
      const right = news.headlineRight({ state, publishedAt: now }, now);
      assert.ok(list.glassWidth(right) <= 242, `${lang}: '${right}' is ${list.glassWidth(right)} px`);
    }
    for (const ago of [5 * 60_000, 5 * 3600_000, 5 * 86_400_000]) {
      const right = news.headlineRight({ state: 'ready', publishedAt: now - ago }, now);
      assert.ok(right.startsWith('[') && list.glassWidth(right) <= 242, `${lang}: '${right}'`);
    }
    for (const access of ['subscription', 'free-stories', 'free']) {
      const right = `[${news.feedAccessRight({ access })}]`;
      assert.ok(list.glassWidth(right) <= 242, `${lang}: '${right}' is ${list.glassWidth(right)} px`);
    }
    for (const feed of [
      { access: 'metered', meter: { used: 2, total: 5, source: 'count' } },
      { access: 'metered', meter: { used: 12, source: 'count' } },
      { access: 'metered', meter: { used: 5, total: 5, source: 'count', exhausted: true } },
    ]) {
      const right = `[${news.feedAccessRight(feed)}]`;
      assert.ok(list.glassWidth(right) <= 242, `${lang}: '${right}' is ${list.glassWidth(right)} px`);
    }
    const freeRight = news.headlineRight({ state: 'ready', free: true }, now);
    assert.ok(list.glassWidth(freeRight) <= 242, `${lang}: '${freeRight}'`);
    for (const feed of [
      { name: 'Washington Post', access: 'metered', meter: { used: 2, total: 5, source: 'count' } },
      { name: 'The Washington Post World Politics and National News Desk', access: 'metered', meter: { used: 12, total: 20, source: 'count' } },
      { name: 'Post', access: 'metered', meter: { used: 2, source: 'count' } },
    ]) {
      const head = news.newsListHead(feed);
      assert.ok(list.glassWidth(head) <= 548, `${lang}: '${head}' is ${list.glassWidth(head)} px`);
      assert.match(head, /^\[[\s\S]*\]$/);
    }
    for (const key of ['newsRow', 'newsHead', 'newsFeedsHead', 'newsEmpty']) {
      assert.ok(list.glassWidth(i18n.t(key)) <= 300, `${lang}.${key}: '${i18n.t(key)}' is ${list.glassWidth(i18n.t(key))} px`);
    }
    assert.ok(list.glassWidth(`[${i18n.t('newsFeedsHead')}]`) <= 260, `${lang}: row 0`);
    // Every phone string exists, and the placeholders are kept.
    assert.match(i18n.t('newsStatus', 'a', 'b', 'c', 'd', 'e'), /a.*b.*c.*d.*e/, lang);
    assert.match(i18n.t('newsFailedPage', 'because'), /because/, lang);
    assert.match(i18n.t('newsError', 'oops'), /oops/, lang);
    assert.match(i18n.t('newsUsedOf', '2', '5', 'x'), /2.*5.*x/, lang);
    assert.match(i18n.t('newsAccessUsed', '2'), /2/, lang);
  });
});

const INDEX = readFileSync(new URL('../app/index.html', import.meta.url), 'utf8');
const settle = async () => { for (let i = 0; i < 8; i++) await new Promise(resolve => setImmediate(resolve)); };

function phoneNews({ feeds = [], fail = null, starter = false, reddit = false } = {}) {
  const { document } = parseHTML(INDEX);
  const calls = { news: 0, change: [], changed: 0, reveal: [], chrome: [] };
  const state = { feeds: feeds.map(feed => ({ ...feed })), preload: 10 };
  const answer = () => ({ ok: true, preload: state.preload, feeds: state.feeds.map(feed => ({ ...feed })),
    ...(reddit && { canAddReddit: true }), canMoveFeeds: true,
    ...(starter && { canAddFreePapers: !state.feeds.some(feed => feed.preset === 'bbc') }),
    presets: [{ id: 'bloomberg', name: 'Bloomberg front page', kind: 'rss', paper: 'Bloomberg', paywall: true }, { id: 'nyt', name: 'New York Times top stories', kind: 'rss', paper: 'The New York Times', paywall: true },
      { id: 'cnn', name: 'CNN front page', kind: 'page', paper: 'CNN', paywall: false }] });
  const api = {
    news: async () => { calls.news++; return answer(); },
    addBrowserSite: async site => {
      calls.chrome.push(site);
      state.feeds = state.feeds.map(feed => feed.site === site ? { ...feed, chrome: true, chromeGranted: false } : feed);
    },
    changeNews: async change => {
      calls.change.push(plain(change));
      if (fail) throw new Error(fail);
      if (change.add?.url === 'http://example.com/plain') throw new Error('https feed address only');
      if (change.add) state.feeds.push({ id: `${state.feeds.length}`.padStart(16, '0'), name: change.add.name ?? 'Added',
        url: change.add.kind === 'reddit-private' ? 'https://www.reddit.com/.rss?••••••••' : change.add.url ?? 'https://example.com/preset', preset: change.add.preset,
        kind: change.add.kind ?? (change.add.preset === 'cnn' ? 'page' : 'rss'),
        onlyReadable: true, refreshedAt: 0, items: 0, ready: 0, subscriber: 0, failed: 0, fetching: 0, error: '' });
      if (change.remove) state.feeds = state.feeds.filter(feed => feed.id !== change.remove);
      if (change.edit) state.feeds = state.feeds.map(feed => feed.id === change.edit.id ? { ...feed,
        url: feed.kind === 'reddit-private' ? 'https://www.reddit.com/.rss?••••••••' : change.edit.url } : feed);
      if (change.addFreePapers) state.feeds.push({ ...FEED, id: 'bbbbbbbbbbbbbbbb', name: 'BBC', preset: 'bbc' });
      if (change.retry) state.feeds = state.feeds.map(feed => feed.id === change.retry ? { ...feed, teaserPaused: false } : feed);
      if (change.preload !== undefined) state.preload = change.preload;
      if (change.preloadMode) state.feeds = state.feeds.map(feed => (feed.id === change.preloadMode.id ? { ...feed, preloadMode: change.preloadMode.value } : feed));
      if (change.onlyReadable) state.feeds = state.feeds.map(feed => (feed.id === change.onlyReadable.id ? { ...feed, onlyReadable: change.onlyReadable.value } : feed));
      if (change.access) state.feeds = state.feeds.map(feed => (feed.id === change.access.id
        ? { ...feed, access: change.access.value, ...(change.access.value !== 'metered' ? { allowance: undefined } : {}) } : feed));
      if (change.allowance) state.feeds = state.feeds.map(feed => (feed.id === change.allowance.id
        ? { ...feed, ...(change.allowance.value == null ? { allowance: undefined } : { allowance: change.allowance.value }) } : feed));
      return answer();
    },
  };
  const module = load('phone-news.ts', { document, setTimeout: () => 0, require: name => ({ './api': { api: { reader: api } }, './i18n': i18n, './reader-news': news })[name] });
  const phone = module.createPhoneNews({ offered: () => true, changed: () => { calls.changed++; }, reveal: id => { calls.reveal.push(id); } }, document);
  const $ = id => document.getElementById(id);
  const click = node => node.dispatchEvent(new document.defaultView.Event('click'));
  const buttons = () => [...document.querySelectorAll('#news-feeds button')].filter(button => !button.hidden).map(button => button.textContent);
  const press = label => click([...document.querySelectorAll('#news-feeds button')].find(button => button.textContent === label));
  return { document, phone, calls, $, click, buttons, press };
}
const FEED = { id: 'aaaaaaaaaaaaaaaa', name: 'Wire', url: 'https://example.com/feed.xml', site: 'example.com', onlyReadable: true, refreshedAt: Date.now() - 600_000, items: 20, ready: 10, subscriber: 3, failed: 1, fetching: 0, error: '', chrome: false };

test('News separates existing feeds, suggestions and feed options in all nine languages', async () => {
  const p = phoneNews({ feeds: [FEED] });
  p.phone.render(true);
  await settle();
  assert.equal(p.$('news-list').nextElementSibling, p.$('news-suggested'));
  assert.equal(p.$('news-suggested').nextElementSibling, p.$('news-options'));
  assert.ok(p.$('news-suggested').contains(p.$('news-preset-note')));
  assert.ok(p.$('news-options').contains(p.$('news-add')) && p.$('news-options').contains(p.$('news-preload')));
  assert.equal(p.$('news-suggested').hidden || p.$('news-options').hidden, false);
  const headings = LANGS.map(lang => [i18n.dictionaryFor(lang).newsSuggestedFeeds, i18n.dictionaryFor(lang).newsFeedOptions]);
  assert.equal(new Set(headings.map(([heading]) => heading)).size, LANGS.length);
  assert.ok(headings.every(([suggested, options]) => suggested && options && suggested !== options));
  assert.equal(i18n.newsErrorText('Reddit requires human verification', 'en'), 'Reddit required human verification before showing the posts.');
});

test('phone News offers the starter action and a per-paper retry with localized pause text', async () => {
  i18n.setLang('en');
  for (const feeds of [[], [{ ...FEED, teaserPaused: true, site: 'example.com' }]]) {
    const p = phoneNews({ feeds, starter: true });
    p.phone.render(true);
    await settle();
    const starter = p.$('news-add-free');
    assert.equal(starter.hidden, false);
    assert.equal(starter.classList.contains('link'), feeds.length > 0);
    assert.equal(p.$('part-news-fold').hidden, true);
    assert.equal(starter.nextElementSibling, p.$('news-add-free-status'));
    assert.equal(starter.nextElementSibling.nextElementSibling, p.$('part-news-fold'), 'the starter sits above the folded feed list');
    if (feeds.length) {
      assert.match(p.$('news-list').textContent, /Subscriber-only: sign in to example\.com in the PC’s Chrome/);
      p.press('Retry');
      await settle();
      assert.deepEqual(p.calls.change.at(-1), { retry: FEED.id });
      assert.equal(p.document.querySelector('.news-retry'), null);
    }
    p.click(starter);
    await settle();
    assert.deepEqual(p.calls.change.at(-1), { addFreePapers: true });
    assert.equal(starter.hidden, true);
    assert.equal(p.$('news-add-free-status').textContent, i18n.t('newsSaved'));
  }
  const refused = phoneNews({ starter: true, fail: 'Could not add these feeds' });
  refused.phone.render(true);
  await settle();
  refused.click(refused.$('news-add-free'));
  await settle();
  assert.equal(refused.$('news-add-free').hidden, false);
  assert.equal(refused.$('news-add-free-status').textContent, i18n.t('newsErrorUnavailable'));
});

test('phone News hides Add free papers with all starters present, at the feed limit or on an older bridge', async () => {
  for (const options of [
    { feeds: [{ ...FEED, preset: 'bbc' }], starter: true },
    { feeds: Array.from({ length: 30 }, (_, i) => ({ ...FEED, id: String(i) })), starter: true },
    { feeds: [] },
  ]) {
    const p = phoneNews(options);
    p.phone.render(true);
    await settle();
    assert.equal(p.$('news-add-free').hidden, true);
  }
});

test('phone Settings > Reader > News feeds: presets with one tap, the status line, the switch, remove, an address, the preload', async () => {
  i18n.setLang('en');
  const p = phoneNews({ feeds: [FEED] });
  p.phone.render(true);
  await settle();
  assert.equal(p.$('news-feeds').hidden, false);
  const root = p.document.querySelector('#news-list .library-root');
  assert.equal(root.querySelector('strong').textContent, 'Wire');
  const notes = [...root.querySelectorAll('.note')].map(note => note.textContent);
  assert.match(notes[0], /^Read 10m · 20 items · 10 ready · 3 subscriber only · 1 failed$/);
  assert.ok(root.querySelector('.news-paper-head').textContent.includes('↑↓Remove'));
  assert.ok(p.buttons().includes('Add') && p.buttons().includes('Add another feed'));
  assert.ok(!p.buttons().includes('Add Bloomberg front page'), 'presets are a compact select, not one button each');
  const options = [...p.$('news-preset').querySelectorAll('option')].map(option => option.getAttribute('value'));
  assert.deepEqual(options, ['bloomberg', 'nyt', 'cnn']);
  p.click(p.$('news-preset-add'));
  await settle();
  assert.deepEqual(p.calls.change.at(-1), { add: { preset: 'bloomberg' } });
  assert.equal(p.calls.changed, 1, 'the app reads the capabilities again');
  assert.ok(![...p.$('news-preset').querySelectorAll('option')].some(option => option.value === 'bloomberg'), 'already-added presets are not offered again');
  assert.equal(p.$('news-status').textContent, 'Saved.');
  // The switch: the same markup as the other Settings switches.
  const label = p.document.querySelector('#news-list label.check');
  const box = label.querySelector('input[type="checkbox"]');
  assert.equal(label.className, 'check');
  assert.equal(box.getAttribute('role'), 'switch');
  assert.equal(label.querySelector('span').textContent, 'Only articles I can read');
  box.checked = false;
  box.dispatchEvent(new p.document.defaultView.Event('change'));
  await settle();
  assert.deepEqual(p.calls.change.at(-1), { onlyReadable: { id: FEED.id, value: false } });
  // An address.
  p.press('Add another feed');
  assert.equal(p.$('news-form').hidden, false);
  p.$('news-url').value = 'http://example.com/plain';
  p.$('news-form').dispatchEvent(new p.document.defaultView.Event('submit', { cancelable: true }));
  await settle();
  assert.equal(p.$('news-error').textContent, 'Use a public HTTPS feed address.');
  p.$('news-url').value = 'https://example.org/atom.xml';
  p.$('news-name').value = 'Harbour Post';
  p.$('news-form').dispatchEvent(new p.document.defaultView.Event('submit', { cancelable: true }));
  await settle();
  assert.deepEqual(p.calls.change.at(-1), { add: { url: 'https://example.org/atom.xml', name: 'Harbour Post' } });
  assert.equal(p.$('news-form').hidden, true);
  p.press('Add another feed');
  p.$('news-kind').querySelector('option[value="page"]').selected = true;
  p.$('news-kind').dispatchEvent(new p.document.defaultView.Event('change'));
  p.$('news-url').value = 'https://example.com/';
  p.$('news-form').dispatchEvent(new p.document.defaultView.Event('submit', { cancelable: true }));
  await settle();
  assert.deepEqual(p.calls.change.at(-1), { add: { url: 'https://example.com/', kind: 'page' } });
  // The preload.
  p.$('news-preload').value = '5';
  p.$('news-preload').dispatchEvent(new p.document.defaultView.Event('change'));
  await settle();
  assert.deepEqual(p.calls.change.at(-1), { preload: 5 });
  p.$('news-preload').value = '40';
  p.$('news-preload').dispatchEvent(new p.document.defaultView.Event('change'));
  await settle();
  assert.deepEqual(p.calls.change.at(-1), { preload: 5 }, 'out of range: not sent');
  // Remove.
  p.press('Remove');
  await settle();
  assert.deepEqual(p.calls.change.at(-1), { remove: FEED.id });
  // Not offered: hidden.
  p.phone.reset();
});

test('phone News feeds: a refusal shows the bridge\'s reason', async () => {
  i18n.setLang('en');
  const p = phoneNews({ fail: 'feed already added' });
  p.phone.render(true);
  await settle();
  p.click(p.$('news-preset-add'));
  await settle();
  assert.equal(p.$('news-status').textContent, 'This feed is already on your list.');
});

test('the Chrome action adds one domain and shows the grant reminder only when needed', async () => {
  i18n.setLang('en');
  const p = phoneNews({ feeds: [FEED, { ...FEED, site: 'example.org', id: 'bbbbbbbbbbbbbbbb', name: 'Listed', chrome: true, chromeGranted: true }] });
  p.phone.render(true);
  await settle();
  const add = [...p.document.querySelectorAll('#news-list .news-add-chrome')];
  assert.equal(add.length, 1);
  assert.equal(add[0].textContent, 'Add example.com to PC’s Chrome');
  p.click(add[0]);
  await settle();
  assert.deepEqual(p.calls.chrome, ['example.com']);
  const [first, second] = p.$('news-list').querySelectorAll('.news-card');
  assert.match(first.textContent, /Fetched through the PC’s Chrome.*Allow this site in the desktop extension/);
  assert.doesNotMatch(second.textContent, /Allow this site/);
  p.click([...first.querySelectorAll('button')].find(button => button.textContent === 'Chrome sites'));
  assert.deepEqual(p.calls.reveal, ['send-browser-sites'], 'asks for the site list');
  assert.ok(p.$('send-browser-sites'), 'and that element exists on the page');
});

test('the inline address editor can cancel and save while private Reddit links stay masked', async () => {
  const p = phoneNews({ feeds: [FEED, { ...FEED, id: 'bbbbbbbbbbbbbbbb', kind: 'reddit-private', url: 'https://www.reddit.com/.rss?••••••••' }] });
  p.phone.render(true);
  await settle();
  const edit = id => p.click(p.$(`news-edit-${id}`));
  const input = () => p.document.querySelector('.news-edit-url');
  const submit = () => input().closest('form').dispatchEvent(new p.document.defaultView.Event('submit', { cancelable: true }));
  edit(FEED.id);
  assert.equal(input().value, FEED.url);
  p.click(input().closest('form').querySelector('button[type=button]'));
  assert.equal(input(), null);
  assert.equal(p.calls.change.length, 0);
  edit(FEED.id);
  input().value = 'https://example.com/new.xml';
  submit();
  await settle();
  assert.deepEqual(p.calls.change.at(-1), { edit: { id: FEED.id, url: 'https://example.com/new.xml' } });
  assert.match(p.$('news-list').textContent, /new\.xml/);
  edit('bbbbbbbbbbbbbbbb');
  assert.equal(input().type, 'password');
  assert.equal(input().value, '');
  input().value = 'https://www.reddit.com/.rss?feed=example_secret&user=example_account';
  submit();
  await settle();
  assert.doesNotMatch(p.$('news-list').textContent, /example_secret|example_account/);
});

test('feed errors resolve to localized sentences for all nine languages', () => {
  for (const lang of i18n.LANGS) {
    i18n.setLang(lang);
    for (const [code, key] of [['reddit-private-retired', 'newsRedditPrivateRetired'], ['not a feed', 'newsErrorFeed'],
      ['HTTP 403', 'newsErrorDenied'], ['HTTP 404', 'newsErrorMissing'], ['HTTP 429', 'newsErrorBusy'],
      ['Chrome did not read the page (load-timeout:status-loading)', 'newsErrorTimeout'], ['unknown-for-test', 'newsErrorUnavailable']]) {
      assert.equal(news.feedStatus({ ...FEED, error: code }).at(-1), i18n.dictionaryFor(lang)[key]);
    }
  }
  i18n.setLang('en');
});

test('phone News feeds: presets grouped by newspaper with a paywall note, the preload mode select per feed, the no-subscription status line', async () => {
  i18n.setLang('en');
  const p = phoneNews({ feeds: [{ ...FEED, preloadMode: 'open', summary: true }] });
  p.phone.render(true);
  await settle();
  const groups = [...p.$('news-preset').querySelectorAll('optgroup')].map(group => group.getAttribute('label'));
  assert.deepEqual(groups, ['Bloomberg', 'The New York Times', 'CNN']);
  assert.equal(p.$('news-preset-note').hidden, false, 'the first preset is paywalled: the note shows');
  assert.match(p.$('news-preset-note').textContent, /subscription in the PC's Chrome/);
  const root = p.document.querySelector('#news-list .library-root');
  assert.ok([...root.querySelectorAll('.note')].some(note => note.textContent === 'No full articles with this login: headlines and summaries'));
  const select = root.querySelector('.news-mode select');
  assert.deepEqual([...select.querySelectorAll('option')].map(option => [option.getAttribute('value'), option.textContent, !!option.selected]),
    [['ahead', 'Ready in advance', false], ['open', 'When I open it', true]]);
  const ahead = [...select.querySelectorAll('option')][0];
  [...select.querySelectorAll('option')].forEach(option => { option.selected = option === ahead; });
  select.dispatchEvent(new p.document.defaultView.Event('change'));
  await settle();
  assert.deepEqual(p.calls.change.at(-1), { preloadMode: { id: FEED.id, value: 'ahead' } });
  for (const lang of LANGS) inLang(lang, () => {
    for (const key of ['newsModeLabel', 'newsModeAhead', 'newsModeOpen', 'newsModeNote', 'newsPaywallNote', 'newsSummaryStatus', 'newsSummaryShort',
      'newsAccessLabel', 'newsAccessSubscribed', 'newsAccessExhausted', 'newsAllowanceLabel', 'newsUsedByDesk']) {
      assert.ok(i18n.t(key).length > 1, `${lang}.${key}`);
    }
    const right = news.headlineRight({ state: 'unopened' }, 0);
    assert.ok(list.glassWidth(right) <= 242, `${lang}: '${right}'`);
  });
});

test('phone News feeds: access type select, allowance field, and the used-this-month line', async () => {
  i18n.setLang('en');
  const p = phoneNews({ feeds: [{ ...FEED, access: 'metered', allowance: 5, meter: { used: 2, total: 5, source: 'site', seenAt: Date.UTC(2026, 11, 7, 14, 5) } }] });
  p.phone.render(true);
  await settle();
  const root = p.document.querySelector('#news-list .library-root');
  assert.ok([...root.querySelectorAll('.note')].some(note => note.textContent === 'Used this month: 2 of 5 (site, 14:05)'));
  const access = root.querySelector('.news-access select');
  assert.deepEqual([...access.querySelectorAll('option')].map(option => [option.getAttribute('value'), !!option.selected]),
    [['subscription', false], ['metered', true], ['free-stories', false], ['free', false]]);
  const allow = root.querySelector('.news-allowance input');
  assert.equal(allow.value, '5');
  allow.value = '10';
  allow.dispatchEvent(new p.document.defaultView.Event('change'));
  await settle();
  assert.deepEqual(p.calls.change.at(-1), { allowance: { id: FEED.id, value: 10 } });
  const free = [...access.querySelectorAll('option')].find(option => option.getAttribute('value') === 'free');
  [...access.querySelectorAll('option')].forEach(option => { option.selected = option === free; });
  access.dispatchEvent(new p.document.defaultView.Event('change'));
  await settle();
  assert.deepEqual(p.calls.change.at(-1), { access: { id: FEED.id, value: 'free' } });
});

test('News Fetch again has a firmware-sized label in all nine languages and is wired to both G2 lists and article views', () => {
  for (const lang of LANGS) inLang(lang, () => {
    const label = i18n.t('readerFetchAgain');
    assert.ok(label && Buffer.byteLength(label, 'utf8') <= 32, lang);
  });
  const main = readFileSync(new URL('../app/src/main.ts', import.meta.url), 'utf8');
  assert.match(main, /newsRefetchMenu\(feed\.id, \(\) => result\.items\[positions\.reader\.cursor - first - 1\]/);
  assert.match(main, /newsRefetchMenu\(feed\.id, \(\) => result\.items\[\(screen\.selected \?\? 0\) - 1\]/);
  assert.match(main, /refetchNews \? \[\{ id: LINK_MENU_ID\.refetch/);
  assert.match(main, /openDocument\(item, backToList, false, refetch\)/);
});

test('Add news source offers Reddit sort choices and masks the private RSS URL', async () => {
  i18n.setLang('en');
  const p = phoneNews({ reddit: true });
  p.phone.render(true);
  await settle();
  const select = (name, value) => {
    p.$(name).querySelector(`option[value="${value}"]`).selected = true;
    p.$(name).dispatchEvent(new p.document.defaultView.Event('change'));
  };
  const submit = () => p.$('news-form').dispatchEvent(new p.document.defaultView.Event('submit', { cancelable: true }));
  select('news-preset', 'reddit');
  p.click(p.$('news-preset-add'));
  assert.equal(p.$('news-form').hidden, false);
  assert.equal(p.$('news-reddit-sort').hidden, false);
  assert.equal(p.$('news-url-label').textContent, 'Subreddit name or URL');
  p.$('news-url').value = 'r/fixture_garden';
  select('news-reddit-sort', 'top');
  submit();
  await settle();
  assert.deepEqual(p.calls.change.at(-1), { add: { kind: 'reddit', subreddit: 'r/fixture_garden', sort: 'top' } });
  select('news-preset', 'reddit-private');
  p.click(p.$('news-preset-add'));
  assert.equal(p.$('news-url').type, 'password');
  assert.equal(p.$('news-reddit-sort').hidden, true);
  p.$('news-url').value = 'https://old.reddit.com/.rss?feed=fixture_only&user=fixture_account';
  submit();
  await settle();
  assert.equal(p.calls.change.at(-1).add.kind, 'reddit-private');
  assert.equal(p.$('news-url').value, '');
  assert.match(p.$('news-list').textContent, /••••••••/);
  assert.doesNotMatch(p.$('news-list').textContent, /fixture_only|fixture_account/);
});

test('Reddit headlines and article labels render in the nine interface languages', () => {
  for (const lang of LANGS) inLang(lang, () => {
    const row = news.headlineColumns({ key: 'k', title: 'Seed tray', state: 'unopened',
      reddit: { subreddit: 'fixture_garden', score: 42, comments: 7, image: true } });
    assert.equal(row.title, `r/fixture_garden [42↑ 7c] [${i18n.t('newsRedditImage')}] Seed tray`);
    assert.match(list.menuNativeText([row]), /r\/fixture_garden \[42↑ 7c\]/);
    assert.equal(row.right, '');
    for (const label of Object.values(news.redditLabels())) assert.ok(label && !label.startsWith('newsReddit'), lang);
  });
});
