// HUD Desk Reader, paywalled links (2026-12-04; Eugene on beta 1.0.181: "the Chrome version desktop work well but
// the Android version only saved the first two paragraphs of the article"). The bridge's own fetch of a Bloomberg
// article got an 897-character teaser that passed the 500-character rule. Covered here:
// - teaser detection (bridge/reader-markdown.mjs pageAccess, teaserOf): schema.org isAccessibleForFree false in
//   JSON-LD (on the article, in @graph, on hasPart, via mainEntity) and in microdata; a declared wordCount the text
//   falls well short of; a genuine short article not flagged; a soft paywall (the part in the HTML) not flagged;
// - archive first, then partial (bridge/reader.mjs fetchLink): a longer archive copy wins (engine archive), else the
//   document keeps the teaser, failed with 'paywalled, no archive copy' and `partial: true` on its list item;
// - POST /api/reader/link with wait: the answer about that one document (ready, partial, failed, pending within
//   the bound), and the extension's { check: true } key check.
// Synthetic data only: every site, archive and DNS answer is stubbed; tests/fixtures/reader/paywall-jsonld.html
// copies only the structure of the Bloomberg page's JSON-LD, with invented text.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createReader, LINK_WAIT_MS, PAYWALLED } from '../bridge/reader.mjs';
import { archiveTeaserWhy, articleFromHtml, countWords, declaredFull, fullLengthText, hasPaywallPrompt, MIN_DECLARED_WORDS, pageAccess, teaserOf, WORD_SHARE } from '../bridge/reader-markdown.mjs';
import { assertPublicUrl } from '../bridge/remote-image.mjs';
import { captureConsole, noEngines, PRIVATE_HOST, serve, tempDir } from './reader-helpers.mjs';
import { createRequire } from 'node:module';

const { parseHTML } = createRequire(import.meta.url)('linkedom');
const q = text => new URLSearchParams(text);
const FIXTURE = readFileSync(new URL('./fixtures/reader/paywall-jsonld.html', import.meta.url), 'utf8');
const ORIGIN = `https://${PRIVATE_HOST}:8443`;

// ---- Synthetic pages: about 130 characters and 23 words per paragraph -------------------------------------------
const sentence = i => `Paragraph ${i} tells how the harbour board counted the ferries, the boats at the north pier and the people waiting on the quay.`;
const paragraphs = (n, from = 1) => Array.from({ length: n }, (_, i) => `<p>${sentence(from + i)}</p>`).join('\n');
function pageHtml({ title = 'Harbour Ferries', count = 6, head = '', article = '', extra = '' } = {}) {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${title}</title>${head}</head><body><nav><a href="/">Home</a></nav>` +
    `<main><article ${article}><h1>${title}</h1>${paragraphs(count)}${extra}</article></main><footer><a href="/terms">Terms</a></footer></body></html>`;
}
const ld = data => `<script type="application/ld+json">${typeof data === 'string' ? data : JSON.stringify(data)}</script>`;
const ARTICLE = { '@context': 'https://schema.org', '@type': 'NewsArticle', headline: 'Harbour Ferries' };
const URL_A = 'https://news.example.test/a';
const found = html => articleFromHtml(html, URL_A);
const verdict = html => teaserOf(found(html));

test('teaserOf: isAccessibleForFree false in JSON-LD on the article, in @graph, on hasPart and through mainEntity', () => {
  // Five paragraphs: about 650 characters, above the old 500-character rule.
  assert.ok(found(pageHtml({ count: 5 })).length > 500);
  assert.equal(verdict(pageHtml({ count: 5 })), null, 'no signal: an article');
  for (const value of [false, 'False', 'false', ' FALSE ', 'https://schema.org/False', 'http://schema.org/False', [false]]) {
    assert.equal(verdict(pageHtml({ count: 5, head: ld({ ...ARTICLE, isAccessibleForFree: value }) })), 'not free', JSON.stringify(value));
  }
  for (const value of [true, 'True', 'true', 'https://schema.org/True', 'no', 0, null]) {
    assert.equal(verdict(pageHtml({ count: 5, head: ld({ ...ARTICLE, isAccessibleForFree: value }) })), null, JSON.stringify(value));
  }
  // Other article and page types; a type with a schema.org prefix; a list of types.
  for (const type of ['Article', 'ReportageNewsArticle', 'BlogPosting', 'WebPage', 'schema:NewsArticle', 'https://schema.org/Article', ['CreativeWork', 'Product']]) {
    assert.equal(verdict(pageHtml({ count: 5, head: ld({ '@type': type, isAccessibleForFree: false }) })), 'not free', JSON.stringify(type));
  }
  // @graph members, and an array at the top.
  const graph = { '@context': 'https://schema.org', '@graph': [{ '@type': 'WebSite', name: 'Example' }, { '@type': 'WebPage' }, { ...ARTICLE, isAccessibleForFree: 'False' }] };
  assert.equal(verdict(pageHtml({ count: 5, head: ld(graph) })), 'not free');
  assert.equal(verdict(pageHtml({ count: 5, head: ld([{ '@type': 'Organization' }, { ...ARTICLE, isAccessibleForFree: false }]) })), 'not free');
  // hasPart only (the article itself says nothing): the paywalled part names a selector the page lacks.
  const part = (selector, extra = {}) => ({ '@type': 'WebPageElement', isAccessibleForFree: false, cssSelector: selector, ...extra });
  assert.equal(verdict(pageHtml({ count: 5, head: ld({ ...ARTICLE, hasPart: part('.paywall') }) })), 'part missing');
  assert.equal(verdict(pageHtml({ count: 5, head: ld({ ...ARTICLE, hasPart: [part('.locked-a'), part('.locked-b')] }) })), 'part missing');
  // A free hasPart is no signal.
  assert.equal(verdict(pageHtml({ count: 5, head: ld({ ...ARTICLE, hasPart: { '@type': 'WebPageElement', isAccessibleForFree: true, cssSelector: '.x' } }) })), null);
  // A hasPart whose selector the DOM cannot read gives no measure: the declaration stands.
  assert.equal(verdict(pageHtml({ count: 5, head: ld({ ...ARTICLE, isAccessibleForFree: false, hasPart: part('.a[b') }) })), 'not free');
  // Through a WebPage's mainEntity.
  assert.equal(verdict(pageHtml({ count: 5, head: ld({ '@type': 'WebPage', mainEntity: { ...ARTICLE, isAccessibleForFree: false } }) })), 'not free');
});

test('teaserOf: microdata on the article item and on its hasPart item; other items are not about the page', () => {
  const meta = (prop, content) => `<meta itemprop="${prop}" content="${content}">`;
  const item = 'itemscope itemtype="https://schema.org/NewsArticle"';
  assert.equal(verdict(pageHtml({ count: 5, article: item, extra: meta('isAccessibleForFree', 'False') })), 'not free');
  // The paywalled part as a hasPart item with its selector; the selected part not in the page.
  const hasPart = `<div itemprop="hasPart" itemscope itemtype="https://schema.org/WebPageElement">${meta('isAccessibleForFree', 'false')}${meta('cssSelector', '.locked')}</div>`;
  assert.equal(verdict(pageHtml({ count: 5, article: item, extra: hasPart })), 'part missing');
  // A property outside any item is about the page.
  assert.equal(verdict(pageHtml({ count: 5, head: meta('isAccessibleForFree', 'false') })), 'not free');
  // A related product or a review of something else that is not free says nothing about this article.
  const product = `<div itemscope itemtype="https://schema.org/Product">${meta('isAccessibleForFree', 'false')}<span itemprop="name">Box</span></div>`;
  assert.equal(verdict(pageHtml({ count: 5, extra: product })), null);
  // A microdata word count.
  assert.equal(verdict(pageHtml({ count: 5, article: item, extra: meta('wordCount', '1500') })), 'word count');
});

test('teaserOf: a declared wordCount decides, both ways; under 150 declared words it says nothing', () => {
  const words = html => found(html).words;
  const six = pageHtml({ count: 6 });
  // Six paragraphs of 23 words, plus the title: about 140 words.
  assert.ok(words(six) > 130 && words(six) < 150, String(words(six)));
  assert.equal(verdict(pageHtml({ count: 6, head: ld({ ...ARTICLE, wordCount: 1200 }) })), 'word count');
  assert.equal(verdict(pageHtml({ count: 6, head: ld({ ...ARTICLE, wordCount: '1,200' }) })), 'word count', 'a string count');
  // Just over half of the declared count: an article (Readability may drop a box or a caption).
  const declared = Math.floor(words(six) / WORD_SHARE) - 2;
  assert.equal(verdict(pageHtml({ count: 6, head: ld({ ...ARTICLE, wordCount: declared }) })), null, String(declared));
  assert.equal(verdict(pageHtml({ count: 6, head: ld({ ...ARTICLE, wordCount: declared + 10 }) })), 'word count');
  // Under MIN_DECLARED_WORDS: no measure.
  assert.equal(verdict(pageHtml({ count: 6, head: ld({ ...ARTICLE, wordCount: MIN_DECLARED_WORDS - 1 }) })), null);
  // Not free, but the count says the whole article came (a soft paywall that sends everything): an article.
  assert.equal(verdict(pageHtml({ count: 6, head: ld({ ...ARTICLE, isAccessibleForFree: false, wordCount: 150 }) })), null);
  // Not free, and the count says a teaser.
  assert.equal(verdict(pageHtml({ count: 6, head: ld({ ...ARTICLE, isAccessibleForFree: false, wordCount: 900 }) })), 'word count');
  // Nonsense counts are ignored.
  for (const value of [0, -5, 2_000_000, 'many', 12.5]) assert.equal(verdict(pageHtml({ count: 6, head: ld({ ...ARTICLE, wordCount: value }) })), null, String(value));
});

test('teaserOf: a genuine short article, a soft paywall with its part in the page, lists of other articles: never a teaser', () => {
  // A short article with no signal: above 500 characters it is an article, as before.
  assert.equal(verdict(pageHtml({ count: 5 })), null);
  assert.equal(verdict(pageHtml({ count: 1 })), 'short', 'under 500 characters: a stub, as before');
  // A soft paywall: not free, but the part its selector names is in the HTML (a script hides it in a browser).
  const soft = pageHtml({ count: 3, head: ld({ ...ARTICLE, isAccessibleForFree: false, hasPart: { '@type': 'WebPageElement', isAccessibleForFree: false, cssSelector: '.paywall' } }),
    extra: `<div class="paywall">${paragraphs(10, 4)}</div>` });
  assert.equal(verdict(soft), null);
  assert.ok(found(soft).access.partChars > 1000);
  // A free article whose page lists paywalled related stories (an ItemList), or says a related product is not free.
  const related = { '@context': 'https://schema.org', '@type': 'ItemList', itemListElement: [
    { '@type': 'ListItem', position: 1, item: { ...ARTICLE, headline: 'Other', isAccessibleForFree: false } }] };
  assert.equal(verdict(pageHtml({ count: 5, head: ld(ARTICLE) + ld(related) })), null);
  assert.equal(verdict(pageHtml({ count: 5, head: ld({ '@type': 'Organization', isAccessibleForFree: false }) })), null);
  // A broken JSON-LD block is skipped; a wrapped one, or one with raw line breaks in a string, is read.
  assert.equal(verdict(pageHtml({ count: 5, head: ld('{"@type": "NewsArticle", "isAccessibleForFree": false,') })), null);
  assert.equal(verdict(pageHtml({ count: 5, head: ld(`//<![CDATA[\n${JSON.stringify({ ...ARTICLE, isAccessibleForFree: false })}\n//]]>`) })), 'not free');
  assert.equal(verdict(pageHtml({ count: 5, head: ld('{"@type": "NewsArticle", "description": "two\nlines", "isAccessibleForFree": "False"}') })), 'not free');
  // Words: CJK characters count one each, so a Chinese or Japanese article is never short of its own count.
  assert.equal(countWords('The harbour, the boats.'), 4);
  assert.equal(countWords('港口今天重新开放'), 8);
  assert.equal(countWords('Ferry 渡轮 runs — 3 times'), 6);
  assert.equal(countWords(''), 0);
});

test('the Bloomberg-shaped fixture: not free on the article and its hasPart, the .paywall part missing, over 500 characters', () => {
  const result = found(FIXTURE);
  assert.ok(result.length >= 500, `${result.length} characters: the old rule took it as an article`);
  assert.deepEqual(result.access, { notFree: true, free: false, wordCount: null, partChars: 0 });
  assert.equal(teaserOf(result), 'part missing');
  // pageAccess reads the DOM before Readability changes it (Readability removes the scripts).
  assert.deepEqual(pageAccess(parseHTML(FIXTURE).document), { notFree: true, free: false, wordCount: null, partChars: 0 });
});

// ---- The Reader: archive first, then partial --------------------------------------------------------------------
const STORY = 'https://paper.example.test/2026/12/04/ferries.html?share=GIFT123';
const AVAILABLE = `https://archive.org/wayback/available?url=${encodeURIComponent(STORY)}`;
const STAMP = '20261204010000';
const CAPTURE = `https://web.archive.org/web/${STAMP}id_/${STORY}`;
const reply = (body, url, type = 'text/html; charset=utf-8') => ({ bytes: Buffer.from(body), contentType: type, url, status: 200 });
const snapshot = url => reply(JSON.stringify({ archived_snapshots: { closest: { available: true, status: '200', timestamp: STAMP, url: `http://web.archive.org/web/${STAMP}/${STORY}` } } }), url, 'application/json');
const noSnapshot = url => reply(JSON.stringify({ archived_snapshots: {} }), url, 'application/json');
const refused = status => Object.assign(new Error('remote-failed'), { status });
const publicOnly = url => assertPublicUrl(url, { lookup: async host => [{ address: /intranet/.test(host) ? '10.0.0.5' : '93.184.216.34', family: 4 }] });
const TEASER = pageHtml({ count: 5, head: ld({ ...ARTICLE, isAccessibleForFree: false, hasPart: { '@type': 'WebPageElement', isAccessibleForFree: false, cssSelector: '.paywall' } }) });
const FULL = pageHtml({ count: 40 });

// A library whose fetch answers from `site(url)`; every URL asked is in `calls`.
function library(t, site, extra = {}) {
  const calls = [];
  const logs = [];
  const reader = createReader({ folder: false }, { dir: tempDir(t), log: line => logs.push(line), engines: noEngines, checkPublic: publicOnly,
    archivePolls: [0], sleep: async () => {}, fetch: async url => { calls.push(url); return site(url); }, ...extra });
  t.after(() => reader.close());
  return {
    reader, calls, logs,
    add: url => reader.routes['POST /api/reader/add'](null, { url }),
    item: async id => (await reader.routes['GET /api/reader/list'](q('page=0'))).items.find(entry => entry.id === id),
    doc: id => reader.routes['GET /api/reader/doc'](q(`id=${id}`)),
  };
}

test('a teaser by isAccessibleForFree: the longer archive copy wins (engine archive)', async t => {
  const lib = library(t, url => url === STORY ? reply(TEASER, url) : url === AVAILABLE ? snapshot(url) : url === CAPTURE ? reply(FULL, url) : Promise.reject(refused(404)));
  const { id } = await lib.add(STORY);
  await lib.reader.idle();
  const item = await lib.item(id);
  assert.deepEqual([item.status, item.engine, item.partial], ['ready', 'archive', undefined]);
  assert.deepEqual(lib.calls, [STORY, AVAILABLE, CAPTURE]);
  assert.match((await lib.doc(id)).text, /Paragraph 40 tells/);
  assert.ok(lib.logs.some(line => /teaser \(part missing, \d+ chars\)/.test(line)), 'the reason in the log');
  assert.equal(lib.logs.join('\n').includes('paper.example.test'), false, 'no address in the log');
});

test('a teaser with no longer archive copy: kept, failed with the paywall reason, marked partial', async t => {
  // The archive has the same teaser (a capture of the paywalled page), or nothing at all.
  for (const archive of ['same', 'none']) {
    const lib = library(t, url => url === STORY ? reply(TEASER, url)
      : url === AVAILABLE ? (archive === 'same' ? snapshot(url) : noSnapshot(url))
        : url === CAPTURE ? reply(TEASER, url) : Promise.reject(refused(404)));
    const { id } = await lib.add(STORY);
    await lib.reader.idle();
    const item = await lib.item(id);
    assert.deepEqual([item.status, item.error, item.partial, item.engine, item.title], ['failed', PAYWALLED, true, 'readability', 'Harbour Ferries'], archive);
    assert.ok(item.length > 500);
    assert.match((await lib.doc(id)).text, /Paragraph 5 tells/, 'the start stays readable');
  }
});

test('the site refuses and the archive holds only a teaser capture: that capture is the partial text (engine archive)', async t => {
  const lib = library(t, url => url === STORY ? Promise.reject(refused(403)) : url === AVAILABLE ? snapshot(url) : url === CAPTURE ? reply(TEASER, url) : Promise.reject(refused(404)));
  const { id } = await lib.add(STORY);
  await lib.reader.idle();
  const item = await lib.item(id);
  assert.deepEqual([item.status, item.error, item.partial, item.engine], ['failed', PAYWALLED, true, 'archive']);
});

test('a genuine article (short, or with a matching wordCount) is ready at once: no archive request', async t => {
  const short = pageHtml({ count: 5 });
  const counted = pageHtml({ count: 12, head: ld({ ...ARTICLE, isAccessibleForFree: false, wordCount: 290 }) });
  const lib = library(t, url => url.endsWith('/short') ? reply(short, url) : url.endsWith('/counted') ? reply(counted, url) : Promise.reject(refused(404)));
  const a = await lib.add('https://paper.example.test/short');
  const b = await lib.add('https://paper.example.test/counted');
  await lib.reader.idle();
  for (const id of [a.id, b.id]) {
    const item = await lib.item(id);
    assert.deepEqual([item.status, item.engine, item.partial], ['ready', 'readability', undefined]);
  }
  assert.deepEqual(lib.calls, ['https://paper.example.test/short', 'https://paper.example.test/counted']);
});

test('Fetch again of a ready article that now gives a teaser keeps the article; a page from the browser fills a partial one', async t => {
  let teaser = false;
  const lib = library(t, url => url === STORY ? reply(teaser ? TEASER : FULL, url) : url === AVAILABLE ? noSnapshot(url) : Promise.reject(refused(404)));
  const { id } = await lib.add(STORY);
  await lib.reader.idle();
  teaser = true;
  await lib.reader.routes['POST /api/reader/refetch'](null, { id });
  await lib.reader.idle();
  const kept = await lib.item(id);
  assert.deepEqual([kept.status, kept.error, kept.partial], ['ready', PAYWALLED, undefined]);
  assert.match((await lib.doc(id)).text, /Paragraph 40 tells/);
  // A new link that is paywalled, then the same page sent from the browser (the bookmark or the extension).
  const other = 'https://paper.example.test/2026/12/04/other.html';
  const lib2 = library(t, url => url === other ? reply(TEASER, url) : url.startsWith('https://archive.org/') ? noSnapshot(url) : Promise.reject(refused(404)));
  const added = await lib2.add(other);
  await lib2.reader.idle();
  assert.equal((await lib2.item(added.id)).partial, true);
  const sent = await lib2.reader.addPage({ url: other, title: 'Harbour Ferries', html: FULL });
  assert.equal(sent.id, added.id, 'the partial document is filled, not doubled');
  const filled = await lib2.item(added.id);
  assert.deepEqual([filled.status, filled.engine, filled.partial, filled.error], ['ready', 'browser', undefined, undefined]);
});

test('a short link: where its fetch landed is kept, so the article\'s own page fills the partial document', async t => {
  const SHORT = 'https://t.example.test/AbC123';
  const LANDED = 'https://paper.example.test/2026/12/04/landed.html';
  const lib = library(t, url => url === SHORT ? reply(TEASER, LANDED) : url.startsWith('https://archive.org/') ? noSnapshot(url) : Promise.reject(refused(404)));
  const { id } = await lib.add(SHORT);
  await lib.reader.idle();
  assert.equal((await lib.item(id)).partial, true);
  const sent = await lib.reader.addPage({ url: `${LANDED}?utm_source=share`, html: FULL });
  assert.equal(sent.id, id);
  assert.deepEqual(await lib.item(id).then(item => [item.status, item.engine]), ['ready', 'browser']);
});

test('a teaser kept before 2026-12-04 (no flag, its reason and text) is marked partial; a failed link with no text is not', async t => {
  const dir = tempDir(t);
  mkdirSync(join(dir, 'docs'), { recursive: true });
  writeFileSync(join(dir, 'docs', 'aaaaaaaaaaaaaaaa.md'), 'The first lines, then a paywall.');
  const base = { kind: 'article', source: 'link', engine: null, opened: false, position: 0, addedAt: 1, status: 'failed' };
  writeFileSync(join(dir, 'index.json'), JSON.stringify({ version: 1, items: [
    { ...base, id: 'aaaaaaaaaaaaaaaa', title: 'Teaser', url: STORY, length: 32, error: PAYWALLED },
    { ...base, id: 'bbbbbbbbbbbbbbbb', title: 'Gone', url: 'https://paper.example.test/gone', length: 0, error: 'page not found, no archive copy' },
  ] }));
  const reader = createReader({ folder: false }, { dir, log: () => {}, engines: noEngines, checkPublic: publicOnly, fetch: async () => { throw refused(403); } });
  t.after(() => reader.close());
  const items = (await reader.routes['GET /api/reader/list'](q('page=0'))).items;
  assert.equal(items.find(item => item.id === 'aaaaaaaaaaaaaaaa').partial, true);
  assert.equal(items.find(item => item.id === 'bbbbbbbbbbbbbbbb').partial, undefined);
});

// ---- POST /api/reader/link with wait ------------------------------------------------------------------------------
async function bridge(t, site, readerOptions = {}) {
  const served = await serve(t, { readerOptions: { dir: tempDir(t), engines: noEngines, log: () => {}, archivePolls: [0], sleep: async () => {},
    checkPublic: url => assertPublicUrl(url, { lookup: async () => [{ address: '93.184.216.34', family: 4 }] }), fetch: async url => site(url), ...readerOptions } });
  const setup = (await served.call(`/api/reader/bookmarklet?origin=${encodeURIComponent(ORIGIN)}&lang=en`)).data.setup;
  const key = /#key=([A-Za-z0-9_-]{32})$/.exec(setup)[1];
  return { ...served, post: body => served.call('/api/reader/link', { method: 'POST', body, token: key }) };
}

test('the link route with wait: ready, partial, failed; only that document, no text; the outcome in the log', async t => {
  const pages = {
    'https://news.example.test/full': FULL,
    'https://news.example.test/teaser': TEASER,
  };
  const h = await bridge(t, url => pages[url] ? reply(pages[url], url) : url.startsWith('https://archive.org/') ? noSnapshot(url) : Promise.reject(refused(403)));
  const logs = captureConsole(t);
  const ready = await h.post({ url: 'https://news.example.test/full', title: 'Shared words', wait: true });
  assert.equal(ready.status, 200);
  assert.deepEqual(Object.keys(ready.data).sort(), ['id', 'ok', 'status', 'title']);
  assert.deepEqual([ready.data.status, ready.data.title], ['ready', 'Harbour Ferries'], 'the article\'s own title after the fetch');
  const partial = await h.post({ url: 'https://news.example.test/teaser', wait: true });
  assert.deepEqual(Object.keys(partial.data).sort(), ['id', 'ok', 'reason', 'status', 'title']);
  assert.deepEqual([partial.data.status, partial.data.reason], ['partial', PAYWALLED]);
  const failed = await h.post({ url: 'https://news.example.test/refused', title: 'Kept words', wait: true });
  assert.deepEqual([failed.data.status, failed.data.reason, failed.data.title], ['failed', 'site refused the fetch, no archive copy', 'Kept words']);
  // The same link again with wait: a ready one answers at once, existing.
  const again = await h.post({ url: 'https://news.example.test/full', wait: true });
  assert.deepEqual([again.data.status, again.data.existing, again.data.id], ['ready', true, ready.data.id]);
  // A failed one is fetched again, and the answer waits for it.
  const retried = await h.post({ url: 'https://news.example.test/teaser', wait: true });
  assert.deepEqual([retried.data.status, retried.data.existing], ['partial', true]);
  const joined = logs.join('\n');
  assert.match(joined, /\/api\/reader\/link 200 host=news\.example\.test ready/);
  assert.match(joined, /\/api\/reader\/link 200 host=news\.example\.test partial/);
  assert.match(joined, /\/api\/reader\/link 200 host=news\.example\.test failed/);
  for (const secret of ['Shared words', 'Kept words', '/teaser', '/full']) assert.equal(joined.includes(secret), false, secret);
  // wait must be a boolean.
  assert.deepEqual((await h.post({ url: 'https://news.example.test/x', wait: 'yes' })).data, { ok: false, error: 'bad wait' });
});

test('the link route with wait: a fetch slower than the bound answers pending, and finishes afterwards', async t => {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const h = await bridge(t, async url => {
    if (url === 'https://news.example.test/slow') { await gate; return reply(FULL, url); }
    return Promise.reject(refused(404));
  }, { linkWaitMs: 150 });
  const started = Date.now();
  const answer = await h.post({ url: 'https://news.example.test/slow', wait: true });
  const took = Date.now() - started;
  assert.deepEqual([answer.status, answer.data.status], [200, 'pending']);
  assert.ok(took >= 140 && took < 5000, `${took} ms`);
  release();
  await h.reader.idle();
  const [item] = (await h.call('/api/reader/list?page=0')).data.items;
  assert.deepEqual([item.id, item.status], [answer.data.id, 'ready']);
  // The default bound sits under the share page's and the extension's 30-second limit.
  assert.ok(LINK_WAIT_MS <= 20_000);
});

test('the key check: { check: true } answers { ok, check } and adds nothing; an empty body still answers 400', async t => {
  const h = await bridge(t, () => Promise.reject(refused(404)));
  const logs = captureConsole(t);
  const check = await h.post({ check: true });
  assert.deepEqual([check.status, check.data], [200, { ok: true, check: true }]);
  assert.deepEqual([(await h.post({})).status, (await h.post({})).data], [400, { ok: false, error: 'url' }]);
  assert.deepEqual((await h.call('/api/reader/list?page=0')).data.items, []);
  assert.match(logs.join('\n'), /\/api\/reader\/link 200 host=- check/);
});

// ---- A page declared not free that carries the whole story (2026-12-07, The Province) ---------------------------
const NOT_FREE = { ...ARTICLE, isAccessibleForFree: false };

test('teaserOf: declared not free, no part named, 1,500 words and no prompt: a full article (declaredFull)', () => {
  const html = pageHtml({ count: 66, head: ld(NOT_FREE) });
  const result = found(html);
  assert.ok(result.words >= 1400, String(result.words));
  assert.equal(result.access.notFree, true);
  assert.equal(teaserOf(result), null);
  assert.equal(declaredFull(result), true);
});

test('teaserOf: declared not free and short, or ending in a subscribe prompt, or with its part missing: still a teaser', () => {
  assert.equal(verdict(pageHtml({ count: 6, head: ld(NOT_FREE) })), 'not free', 'short');
  assert.equal(verdict(pageHtml({ count: 30, head: ld(NOT_FREE) })), 'not free', 'under 800 words');
  const prompt = '<p>Subscribe to keep reading. Already have an account? Sign in.</p>';
  assert.equal(verdict(pageHtml({ count: 66, head: ld(NOT_FREE), extra: prompt })), 'not free', 'prompt at the end');
  // Bloomberg-like: long text in the page but the declared part is missing.
  const part = { ...NOT_FREE, hasPart: { '@type': 'WebPageElement', isAccessibleForFree: false, cssSelector: '.paywall' } };
  assert.equal(verdict(pageHtml({ count: 66, head: ld(part) })), 'part missing');
  assert.equal(declaredFull(found(pageHtml({ count: 66, head: ld(part) }))), false);
  // A page that is not declared not free is not touched by the rule.
  assert.equal(declaredFull(found(pageHtml({ count: 66 }))), false);
});

test('fullLengthText: the saved-text rule, 800 words and a clean ending', () => {
  const words = n => Array.from({ length: n }, (_, i) => `word${i}`).join(' ');
  assert.equal(fullLengthText(words(900), 900), true);
  assert.equal(fullLengthText(words(799), 799), false);
  assert.equal(fullLengthText(`${words(900)} Sign in to read more`, 905), false);
  assert.equal(fullLengthText(`${words(900)} Log in`, 902), false);
  // A newsletter box is not a paywall prompt; a real prompt next to it still is.
  assert.equal(fullLengthText(`${words(900)}

Sign up for our newsletter

Get the day's top stories. Sign up now.`, 910), true);
  assert.equal(fullLengthText(`${words(900)}

Sign up to get our newsletters. Subscribe to our newsletter.`, 910), true);
  assert.equal(fullLengthText(`${words(900)}

Sign in to continue reading.`, 905), false);
  assert.equal(fullLengthText(`${words(900)}

Sign up for our newsletter. Subscribe to keep reading.`, 910), false);
  assert.equal(fullLengthText(`${words(900)}

Already a subscriber? Unlock this article.`, 905), false);
  assert.equal(fullLengthText('x', 90, 100), true, 'declared count: 85 %');
  assert.equal(fullLengthText('x', 84, 100), false);
});

test('a link whose page is declared not free but whole is ready, logged paywall=declared-full; a short one stays a teaser', async t => {
  const full = library(t, url => (url.startsWith(STORY) ? reply(pageHtml({ count: 66, head: ld(NOT_FREE) }), url) : noSnapshot(url)));
  const added = await full.add(STORY);
  await full.reader.idle?.();
  assert.equal((await full.item(added.id))?.partial, undefined);
  assert.equal((await full.item(added.id))?.status, 'ready');
  assert.ok(full.logs.some(line => line.includes('paywall=declared-full')), full.logs.join('\n'));
});

test('a link added by hand (no news feed): its saved partial text is re-checked at the next start; a newsletter box ends it, a sign-in prompt does not', async t => {
  const dir = tempDir(t);
  mkdirSync(join(dir, 'docs'), { recursive: true });
  const body = Array.from({ length: 70 }, (_, i) => sentence(i + 1)).join('\n\n');
  writeFileSync(join(dir, 'docs', 'aaaaaaaaaaaaaaaa.md'), `# Live blog

${body}

Sign up for our newsletter

Get the day's headlines.`);
  writeFileSync(join(dir, 'docs', 'bbbbbbbbbbbbbbbb.md'), `# Gated

${body}

Sign in to continue reading.`);
  const base = { kind: 'article', source: 'link', engine: 'readability', opened: false, position: 0, addedAt: 1, status: 'failed', error: PAYWALLED, partial: true };
  writeFileSync(join(dir, 'index.json'), JSON.stringify({ version: 1, items: [
    { ...base, id: 'aaaaaaaaaaaaaaaa', title: 'Hand added', url: STORY, length: 9000 },
    { ...base, id: 'bbbbbbbbbbbbbbbb', title: 'Gated', url: `${STORY}2`, length: 9000 },
  ] }));
  const calls = [];
  const reader = createReader({ folder: false }, { dir, log: () => {}, engines: noEngines, checkPublic: publicOnly, fetch: async url => { calls.push(url); throw refused(403); } });
  t.after(() => reader.close());
  await reader.routes['GET /api/reader/list'](q('page=0'));
  await reader.close();
  const saved = JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8')).items;
  assert.equal(saved.find(item => item.id === 'aaaaaaaaaaaaaaaa').status, 'ready');
  assert.equal(saved.find(item => item.id === 'bbbbbbbbbbbbbbbb').partial, true);
  assert.deepEqual(calls, []);
});

test('a saved partial whose text is whole becomes ready at the next start, with no page load', async t => {
  const dir = tempDir(t);
  mkdirSync(join(dir, 'docs'), { recursive: true });
  const body = Array.from({ length: 70 }, (_, i) => sentence(i + 1)).join('\n\n');
  writeFileSync(join(dir, 'docs', 'aaaaaaaaaaaaaaaa.md'), `# Harbour Ferries\n\n${body}`);
  writeFileSync(join(dir, 'docs', 'bbbbbbbbbbbbbbbb.md'), `# Short\n\n${sentence(1)}`);
  writeFileSync(join(dir, 'docs', 'cccccccccccccccc.md'), `# Full but asks\n\n${body}\n\nSubscribe to keep reading.`);
  const base = { kind: 'article', source: 'link', engine: 'readability', opened: false, position: 0, addedAt: 1, status: 'failed', news: 'feed1', error: PAYWALLED, partial: true };
  writeFileSync(join(dir, 'index.json'), JSON.stringify({ version: 1, items: [
    { ...base, id: 'aaaaaaaaaaaaaaaa', title: 'Whole', url: STORY, length: 9000 },
    { ...base, id: 'bbbbbbbbbbbbbbbb', title: 'Short', url: `${STORY}2`, length: 140 },
    { ...base, id: 'cccccccccccccccc', title: 'Asks', url: `${STORY}3`, length: 9000 },
  ] }));
  const calls = [];
  const reader = createReader({ folder: false }, { dir, log: () => {}, engines: noEngines, checkPublic: publicOnly, fetch: async url => { calls.push(url); throw refused(403); } });
  t.after(() => reader.close());
  // News records stay out of the main list: load the library, stop it (the index is saved) and read the index.
  await reader.routes['GET /api/reader/list'](q('page=0'));
  await reader.close();
  const saved = JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8')).items;
  const info = id => { const record = saved.find(item => item.id === id); return { status: record.status, partial: record.partial === true }; };
  assert.equal(info('aaaaaaaaaaaaaaaa').status, 'ready');
  assert.equal(info('aaaaaaaaaaaaaaaa').partial, false);
  assert.equal(info('bbbbbbbbbbbbbbbb').partial, true, 'short text stays a partial');
  assert.equal(info('cccccccccccccccc').partial, true, 'a subscribe prompt at the end stays a partial');
  assert.deepEqual(calls, []);
});

// ---- Archive copy of a paywall page (2026-12-07: FT Wayback 'Subscribe to unlock this article') -----------------
// Invented FT-like text only: no live FT or archive.org request.
const FT_LEDE = Array.from({ length: 8 }, (_, i) =>
  `<p>The yield curve section ${i + 1} notes how the harbour board priced the overnight rate, the ten-year note and the people waiting for the open.</p>`).join('\n');
const FT_PAYWALL = pageHtml({
  title: 'The bond yield that rules the world',
  count: 0,
  extra: `${FT_LEDE}<p>Subscribe to unlock this article. Already a subscriber? Sign in.</p>`,
});
const ARCHIVE_FULL = pageHtml({ count: 40 });

test('archiveTeaserWhy / hasPaywallPrompt: FT-like unlock wording is a teaser; a full archive article is not', () => {
  const gated = found(FT_PAYWALL);
  assert.ok(gated.length >= 500, String(gated.length));
  assert.ok(gated.words < 400, String(gated.words));
  assert.equal(teaserOf(gated), null, 'no schema.org signal: the old rule would have taken it as ready');
  assert.equal(hasPaywallPrompt(gated.markdown), true);
  assert.equal(archiveTeaserWhy(gated), 'paywall prompt');
  const full = found(ARCHIVE_FULL);
  assert.equal(archiveTeaserWhy(full), null);
  assert.equal(hasPaywallPrompt(full.markdown), false);
});

test('an archive snapshot of a paywall page (Subscribe to unlock) is a teaser; a full archive article stays ready', async t => {
  const gated = library(t, url => url === STORY ? Promise.reject(refused(403))
    : url === AVAILABLE ? snapshot(url)
      : url === CAPTURE ? reply(FT_PAYWALL, url)
        : Promise.reject(refused(404)));
  const a = await gated.add(STORY);
  await gated.reader.idle();
  const teaser = await gated.item(a.id);
  assert.deepEqual([teaser.status, teaser.error, teaser.partial, teaser.engine], ['failed', PAYWALLED, true, 'archive']);
  assert.ok(gated.logs.some(line => /archive=teaser/.test(line)), gated.logs.join('\n'));
  assert.match((await gated.doc(a.id)).text, /Subscribe to unlock this article/);

  const other = 'https://paper.example.test/2026/12/07/full.html';
  const available = `https://archive.org/wayback/available?url=${encodeURIComponent(other)}`;
  const capture = `https://web.archive.org/web/${STAMP}id_/${other}`;
  const full = library(t, url => url === other ? Promise.reject(refused(403))
    : url === available ? reply(JSON.stringify({ archived_snapshots: { closest: { available: true, status: '200', timestamp: STAMP, url: `http://web.archive.org/web/${STAMP}/${other}` } } }), url, 'application/json')
      : url === capture ? reply(ARCHIVE_FULL, url)
        : Promise.reject(refused(404)));
  const b = await full.add(other);
  await full.reader.idle();
  const ready = await full.item(b.id);
  assert.deepEqual([ready.status, ready.engine, ready.partial], ['ready', 'archive', undefined]);
  assert.ok(full.logs.some(line => /archive=full/.test(line)), full.logs.join('\n'));
});

test('recheck: a saved ready archive paywall copy becomes a teaser; Chrome and bridge copies stay', async t => {
  const dir = tempDir(t);
  mkdirSync(join(dir, 'docs'), { recursive: true });
  const body = Array.from({ length: 8 }, (_, i) =>
    `The yield curve section ${i + 1} notes how the harbour board priced the overnight rate, the ten-year note and the people waiting for the open.`).join('\n\n');
  writeFileSync(join(dir, 'docs', 'aaaaaaaaaaaaaaaa.md'), `# The bond yield that rules the world

${body}

Subscribe to unlock this article.`);
  writeFileSync(join(dir, 'docs', 'bbbbbbbbbbbbbbbb.md'), `# Harbour Ferries

${Array.from({ length: 40 }, (_, i) => sentence(i + 1)).join('\n\n')}`);
  writeFileSync(join(dir, 'docs', 'cccccccccccccccc.md'), `# Bridge copy

${Array.from({ length: 40 }, (_, i) => sentence(i + 1)).join('\n\n')}`);
  const base = { kind: 'article', source: 'link', opened: false, position: 0, addedAt: 1, status: 'ready' };
  writeFileSync(join(dir, 'index.json'), JSON.stringify({ version: 1, items: [
    { ...base, id: 'aaaaaaaaaaaaaaaa', title: 'FT archive', url: STORY, engine: 'archive', length: 900, news: 'feed1' },
    { ...base, id: 'bbbbbbbbbbbbbbbb', title: 'Chrome full', url: `${STORY}2`, engine: 'browser', length: 9000 },
    { ...base, id: 'cccccccccccccccc', title: 'Bridge full', url: `${STORY}3`, engine: 'readability', length: 9000 },
  ] }));
  const calls = [];
  const logs = [];
  const reader = createReader({ folder: false }, { dir, log: line => logs.push(line), engines: noEngines, checkPublic: publicOnly,
    fetch: async url => { calls.push(url); throw refused(403); } });
  t.after(() => reader.close());
  await reader.routes['GET /api/reader/list'](q('page=0'));
  await reader.close();
  const saved = JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8')).items;
  const row = id => saved.find(item => item.id === id);
  assert.deepEqual([row('aaaaaaaaaaaaaaaa').status, row('aaaaaaaaaaaaaaaa').partial, row('aaaaaaaaaaaaaaaa').error],
    ['failed', true, PAYWALLED]);
  assert.ok(logs.some(line => /archive=teaser/.test(line) && /saved text re-checked/.test(line)), logs.join('\n'));
  assert.equal(row('bbbbbbbbbbbbbbbb').status, 'ready');
  assert.equal(row('cccccccccccccccc').status, 'ready');
  assert.deepEqual(calls, []);
});
