// News feeds (2026-12-07, worker news-feed): bridge/reader-news.mjs. Invented feeds at example.com, fake link-path hooks,
// an injected clock: no network, no Chrome, no real feed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chromeFeedText, cleanPageTitle, COLD_TRIES, createNews, DAILY_CAP, DEFAULT_PRELOAD, isPhotoCredit, MAX_FEEDS, MAX_PAGE_ITEMS, PRESETS, isArticleHref, parseFeed, parseMeter, parsePage, readNews } from '../bridge/reader-news.mjs';
import { tempDir } from './reader-helpers.mjs';

const RSS = items => `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/"><channel>
<title>Example Wire</title><link>https://example.com/</link>${items}</channel></rss>`;
const item = (n, { path = 'news/articles', creator = true, date = 'Mon, 07 Dec 2026 01:00:00 GMT' } = {}) =>
  `<item><title><![CDATA[Story ${n} &amp; more]]></title><description>Summary &lt;b&gt;${n}&lt;/b&gt; of the story.</description>` +
  `<link>https://example.com/${path}/story-${n}</link><guid>g${n}</guid>${creator ? '<dc:creator>Alex Example</dc:creator>' : ''}<pubDate>${date}</pubDate></item>`;
const ATOM = `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><title>Atom Example</title>
<entry><title>Zed</title><link rel="alternate" href="https://example.org/z"/><summary>zzz</summary><updated>2026-12-07T01:00:00Z</updated><author><name>Sam Sample</name></author></entry>
<entry><title>Alpha</title><link href="https://example.org/a"/><content type="html">&lt;p&gt;aaa&lt;/p&gt;</content><published>2026-12-06T01:00:00Z</published></entry>
<entry><title>Plain http</title><link href="http://example.org/h"/></entry></feed>`;

test('parseFeed: RSS 2.0 keeps the feed order, plain text, author and date; the skip rule drops videos and audio', () => {
  const xml = RSS(item(2, { date: 'Sun, 06 Dec 2026 01:00:00 GMT' }) + item(1, { path: 'news/videos', creator: false }) + item(3, { path: 'news/audio' }) +
    item(4, { path: 'news/newsletters' }) + '<item><title>No link</title></item><item><title>Http</title><link>http://example.com/x</link></item>');
  const all = parseFeed(xml);
  assert.equal(all.title, 'Example Wire');
  assert.deepEqual(all.items.map(entry => entry.link.split('/').pop()), ['story-2', 'story-1', 'story-3', 'story-4'], 'feed order, not date order; http and link-less items dropped');
  assert.equal(all.items[0].title, 'Story 2 & more');
  assert.equal(all.items[0].desc, 'Summary 2 of the story.');
  assert.equal(all.items[0].author, 'Alex Example');
  assert.equal(all.items[0].date, Date.UTC(2026, 11, 6, 1));
  assert.equal(all.items[1].author, '');
  const skipped = parseFeed(xml, { skip: PRESETS.bloomberg.skip });
  assert.deepEqual(skipped.items.map(entry => entry.link.split('/').pop()), ['story-2', 'story-4']);
});

test('parseFeed: Atom, with the alternate link, html content as text, and its order', () => {
  const feed = parseFeed(ATOM);
  assert.equal(feed.title, 'Atom Example');
  assert.deepEqual(feed.items.map(entry => [entry.title, entry.link, entry.desc, entry.author]),
    [['Zed', 'https://example.org/z', 'zzz', 'Sam Sample'], ['Alpha', 'https://example.org/a', 'aaa', '']]);
});

test('parseFeed: refuses a non-feed and a feed that declares entities', () => {
  assert.throws(() => parseFeed('<html><body>hi</body></html>'), /not a feed/);
  assert.throws(() => parseFeed('<?xml version="1.0"?><!DOCTYPE r [<!ENTITY a "b">]><rss><channel/></rss>'), /not accepted/);
});

test('readNews: validates feeds like the library roots (https only, at most 30, unique ids) and the preload', () => {
  const good = { id: '0123456789abcdef', name: ' Wire ', url: 'https://example.com/feed.xml', addedAt: 5 };
  const many = Array.from({ length: 35 }, (_, i) => ({ ...good, id: i.toString(16).padStart(16, '0'), url: `https://example.com/${i}` }));
  assert.deepEqual(readNews(undefined), { feeds: [], preload: DEFAULT_PRELOAD });
  const result = readNews({ feeds: [good, { ...good }, { ...good, id: 'bad' }, { ...good, id: 'fedcba9876543210', url: 'http://example.com/a' },
    { ...good, id: '1111111111111111', url: 'https://user:pw@example.com/a' }, { ...good, id: '2222222222222222', preset: 'nope', name: '' }], preload: 7 });
  assert.deepEqual(result.feeds.map(feed => [feed.id, feed.name, feed.onlyReadable, feed.preset]),
    [['0123456789abcdef', 'Wire', true, undefined], ['2222222222222222', 'example.com', true, undefined]]);
  assert.equal(result.preload, 7);
  assert.equal(readNews({ feeds: many }).feeds.length, MAX_FEEDS);
  for (const preload of [-1, 21, 2.5, '5', null]) assert.equal(readNews({ preload }).preload, DEFAULT_PRELOAD);
  assert.equal(readNews({ preload: 0 }).preload, 0);
  assert.equal(readNews({ feeds: [{ ...good, onlyReadable: false }] }).feeds[0].onlyReadable, false);
  const page = readNews({ feeds: [{ ...good, id: '3333333333333333', url: 'https://example.com/', kind: 'page' }] });
  assert.equal(page.feeds[0].kind, 'page');
  assert.equal(readNews({ feeds: [good] }).feeds[0].kind, undefined, 'absent kind is RSS');
});

const PAGE = `<!doctype html><html><body>
<a href="https://example.com/2026/12/07/world/dated-story">Harbour board adds winter ferry runs</a>
<a href="/news/local-news/a-hyphen-slug">Province reporters cover the harbour vote</a>
<a href="https://example.com/world/also-a-slug">Generic slug for a world story</a>
<a href="https://example.com/2026/12/07/world/video/a-clip">Video dated clip of the storm</a>
<a href="https://example.com/world/">Section index</a>
<a href="https://other.example/2026/12/07/world/off-site">Other host story that is long enough</a>
<a href="https://news.example.com/2026/12/07/us/subdomain-story"><h2>Subdomain</h2></a>
<a href="http://example.com/2026/12/07/world/plain-http">Http story that is long enough here</a>
<a href="https://example.com/2026/12/07/world/dated-story">Duplicate harbour board winter ferry</a>
<a href="/video/not-an-article">Video path that is long enough here</a>
</body></html>`;

test('parsePage: document order, https, same site, at most 40; dated, province and generic rules', () => {
  const generic = parsePage(PAGE, { url: 'https://example.com/', site: 'example.com', rule: 'generic' });
  assert.deepEqual(generic.items.map(entry => entry.title),
    ['Harbour board adds winter ferry runs', 'Province reporters cover the harbour vote', 'Generic slug for a world story', 'Subdomain'],
    'order kept; video, section, other host, http dropped; short heading kept');
  assert.equal(generic.items[0].desc, '');
  const dated = parsePage(PAGE, { url: 'https://example.com/', site: 'example.com', rule: 'dated' });
  assert.deepEqual(dated.items.map(entry => entry.link.split('/').pop()), ['dated-story', 'subdomain-story']);
  const province = parsePage(PAGE, { url: 'https://example.com/', site: 'example.com', rule: 'province' });
  assert.deepEqual(province.items.map(entry => entry.title), ['Province reporters cover the harbour vote']);
  assert.equal(isArticleHref('https://example.com/world/', { pageUrl: 'https://example.com/', site: 'example.com' }), false);
  assert.equal(isArticleHref('https://cdn.example.com/news/a-long-slug', { pageUrl: 'https://example.com/', site: 'example.com' }), true);
  const many = `<html><body>${Array.from({ length: 50 }, (_, i) => `<a href="https://example.com/news/story-${i}">Long enough title for story ${i} here</a>`).join('')}</body></html>`;
  assert.equal(parsePage(many, { url: 'https://example.com/', site: 'example.com' }).items.length, MAX_PAGE_ITEMS);
});

test('presets: skip rules of the new RSS sources, page presets, validation', () => {
  assert.deepEqual([...PRESETS.bbc.skip], ['/news/videos/', '/iplayer/', '/sounds/']);
  assert.deepEqual([...PRESETS.cbc.skip], ['/player/']);
  assert.deepEqual([...PRESETS.guardian.skip], ['/video/', '/audio/', '/gallery/']);
  assert.deepEqual([...PRESETS.economist.skip], ['/podcasts/']);
  assert.deepEqual([...PRESETS.scmp.skip], ['/presented/', '/video/']);
  assert.equal(PRESETS.cnn.kind, 'page');
  assert.equal(PRESETS.wapo.kind, 'page');
  assert.equal(PRESETS.provincePage.kind, 'page');
  assert.equal(PRESETS.bbc.site, 'bbc.co.uk');
  assert.equal(Object.keys(PRESETS).length, 23);
  const xml = RSS(
    '<item><title>Ok</title><link>https://www.bbc.co.uk/news/articles/ok</link></item>' +
    '<item><title>Vid</title><link>https://www.bbc.co.uk/news/videos/clip</link></item>' +
    '<item><title>Play</title><link>https://www.bbc.co.uk/iplayer/episode/x</link></item>' +
    '<item><title>Snd</title><link>https://www.bbc.co.uk/sounds/play/x</link></item>');
  assert.deepEqual(parseFeed(xml, { skip: PRESETS.bbc.skip }).items.map(entry => entry.title), ['Ok']);
});

// A service over fake hooks. `behaviour(url)` decides what a fetched article becomes: 'ready', 'failed', 'partial' (a
// teaser from the bridge's fetch), 'chrome-teaser'.
function harness(t, { feed = RSS(Array.from({ length: 12 }, (_, i) => item(i + 1)).join('')), settings = {}, options = {}, behaviour = () => 'ready', pageHtml = PAGE, chromeHtml = null, refuse = 0 } = {}) {
  const log = [];
  const clock = { now: Date.UTC(2026, 11, 7, 12) };
  const records = new Map();
  const requests = [];
  const sleeps = [];
  const fetches = [];
  const pageJobs = [];
  let feedBody = feed;
  let userBusy = false;
  let chromeNow = chromeHtml;
  let refuseStatus = refuse;
  const listed = new Set(['example.com', 'example.org']);
  let saved = { feeds: [{ id: 'aaaaaaaaaaaaaaaa', name: 'Wire', url: 'https://example.com/feed.xml', addedAt: 1, onlyReadable: true }], preload: 10, ...settings };
  let counter = 0;
  const deps = {
    dir: tempDir(t, 'hud-news-'), now: () => clock.now, log: line => log.push(line),
    sleep: async ms => { sleeps.push(ms); clock.now += ms; await new Promise(resolve => setTimeout(resolve, 1)); },
    fetch: async url => {
      requests.push(url);
      if (refuseStatus) throw Object.assign(new Error('refused'), { status: refuseStatus });
      const body = typeof feedBody === 'function' ? feedBody() : feedBody;
      const html = String(url).includes('/feed') || String(url).endsWith('.xml') || String(url).includes('rss') ? body : pageHtml;
      return { bytes: Buffer.from(html), status: 200, url };
    },
    checkPublic: async () => {},
    feedsOf: () => saved, saveNews: async next => { saved = next; },
    newId: () => (++counter).toString(16).padStart(16, '0'),
    fail: (code, status) => Object.assign(new Error(code), { code, status }),
    paceMs: 30_000, ...options,
    hooks: {
      fetchArticle: async ({ url, title, feed: feedId }) => {
        fetches.push(url);
        const id = `rec${fetches.length}`.padEnd(16, '0');
        const outcome = behaviour(url);
        const paywalled = ['partial', 'chrome-teaser', 'paywalled'].includes(outcome);
        const error = outcome === 'failed' ? 'site refused the fetch, no archive copy' : paywalled ? 'paywalled, no archive copy' : '';
        const extra = typeof outcome === 'object' && outcome ? outcome : { status: outcome };
        const status = extra.status ?? 'ready';
        records.set(id, { url, news: feedId, outcome: status, status: status === 'ready' ? 'ready' : 'failed',
          partial: status === 'partial' || status === 'chrome-teaser', chromeTeaser: status === 'chrome-teaser', paywalled, error,
          free: extra.free === true, ...(extra.meter && { meter: extra.meter }) });
        return id;
      },
      settle: async () => {},
      info: id => records.get(id) ?? null,
      drop: async id => { const found = records.get(id); if (!found?.news) return false; records.delete(id); return true; },
      busy: () => userBusy,
      previewDoc: async ({ title }) => { const id = `pre${records.size}`.padEnd(16, '0'); records.set(id, { news: 'x', status: 'ready', title }); return id; },
      chromeListed: url => [...listed].some(site => new URL(url).hostname === site || new URL(url).hostname.endsWith(`.${site}`)),
      chromeCanFix: id => {
        const record = records.get(id);
        return !!record && record.status === 'failed' && (record.partial ||
          ['paywalled, no archive copy', 'site refused the fetch, no archive copy', 'fetch failed, no archive copy'].includes(record.error));
      },
      fetchPage: async url => {
        pageJobs.push(url);
        return chromeNow ? { html: chromeNow, url } : { reason: 'Chrome not connected' };
      },
    },
  };
  const news = createNews(deps);
  t.after(() => news.close());
  return { news, log, clock, records, requests, sleeps, fetches, pageJobs, setFeed: body => { feedBody = body; }, setChrome: html => { chromeNow = html; }, setBusy: value => { userBusy = value; }, setRefuse: status => { refuseStatus = status; },
    restart: async () => { await news.close(); const reopened = createNews(deps); t.after(() => reopened.close()); return reopened; },
    saved: () => saved, FEED: 'aaaaaaaaaaaaaaaa', listed, setListed: sites => { listed.clear(); for (const site of sites) listed.add(site); } };
}

test('no feed: no request, no timer work, an empty overview', async t => {
  const h = harness(t, { settings: { feeds: [] } });
  h.news.start();
  await h.news.refreshAll();
  await h.news.idle();
  assert.deepEqual(h.requests, []);
  assert.deepEqual((await h.news.overview()).feeds, []);
  assert.equal(h.news.feedCount(), 0);
});

test('preload: the first 10 items in feed order, one at a time, a 30 s pause between fetches, none after the last', async t => {
  const h = harness(t);
  await h.news.refresh(h.FEED);
  await h.news.idle();
  assert.deepEqual(h.fetches.map(url => url.split('/').pop()), Array.from({ length: 10 }, (_, i) => `story-${i + 1}`));
  assert.equal(h.sleeps.filter(ms => ms === 30_000).length, 9, 'a pause between the ten fetches, none after the tenth');
  const list = await h.news.list(h.FEED, 0, 40);
  assert.equal(list.total, 12);
  assert.deepEqual(list.items.map(entry => entry.state), [...Array(10).fill('ready'), 'new', 'new']);
  assert.ok(h.log.some(line => /^news feed=aaaaaaaaaaaaaaaa http=200 items=12 new=12 queued=10 expired=0 via=fetch$/.test(line)), h.log.join('\n'));
  // A second refresh with ten ready fetches nothing more.
  h.clock.now += 6 * 60_000;
  await h.news.refresh(h.FEED);
  await h.news.idle();
  assert.equal(h.fetches.length, 10);
});

test('preload N means N READABLE: a failure or a teaser does not count, the next items are tried; a failure is not tried twice in a refresh', async t => {
  const bad = new Set(['story-2', 'story-3', 'story-5']);
  const h = harness(t, { settings: { preload: 4 }, behaviour: url => (bad.has(url.split('/').pop()) ? (url.endsWith('story-3') ? 'partial' : 'failed') : 'ready') });
  await h.news.refresh(h.FEED);
  await h.news.idle();
  const order = h.fetches.map(url => url.split('/').pop());
  assert.deepEqual(order, ['story-1', 'story-2', 'story-3', 'story-4', 'story-5', 'story-6', 'story-7'], 'tried until four are ready; the failed ones once');
  const states = (await h.news.list(h.FEED, 0, 40)).items.map(entry => entry.state);
  assert.deepEqual(states.slice(0, 7), ['ready', 'failed', 'partial', 'ready', 'failed', 'ready', 'ready']);
  // The next refresh tries the failed ones again (not the teaser), and stops once four are ready again.
  h.clock.now += 6 * 60_000;
  await h.news.refresh(h.FEED);
  await h.news.idle();
  assert.equal(h.fetches.length, 7, 'four are ready: nothing to fetch');
});

test('overview unread: ready articles not yet opened (Reader tab count); open alone does not clear it', async t => {
  const h = harness(t, { settings: { preload: 2 } });
  await h.news.refresh(h.FEED);
  await h.news.idle();
  const overview = await h.news.overview();
  assert.equal(overview.unread, 2, 'two ready, none opened');
  assert.equal(overview.feeds[0].unread, 2);
  const key = (await h.news.list(h.FEED, 0, 40)).items.find(entry => entry.state === 'ready').key;
  await h.news.open(h.FEED, key);
  // The Reader marks opened after display; until then unread stays (the stub record has no opened flag).
  assert.equal((await h.news.overview()).unread, 2);
});

test('list rows carry opened for a ready article whose record was opened (headline gutter), and agree with the unread count', async t => {
  const h = harness(t, { settings: { preload: 2 } });
  await h.news.refresh(h.FEED);
  await h.news.idle();
  let list = await h.news.list(h.FEED, 0, 40);
  assert.ok(list.items.filter(entry => entry.state === 'ready').every(entry => !('opened' in entry)), 'none opened: no field');
  const ready = list.items.filter(entry => entry.state === 'ready');
  assert.equal(ready.length, 2);
  h.records.get(ready[0].id).opened = true; // what the Reader does after displaying the article
  list = await h.news.list(h.FEED, 0, 40);
  assert.deepEqual(list.items.filter(entry => entry.state === 'ready').map(entry => entry.opened === true), [true, false]);
  assert.ok(list.items.filter(entry => entry.state !== 'ready').every(entry => !('opened' in entry)));
  assert.equal((await h.news.overview()).feeds[0].unread, list.items.filter(entry => entry.state === 'ready' && !entry.opened).length, 'the tab count matches the rows');
});

test('a user open goes before the queued preloads: the preload waits while a user fetch runs, and an opened item is not fetched twice', async t => {
  const h = harness(t, { settings: { preload: 3 }, options: { busyMs: 1000 } });
  h.setBusy(true);
  await h.news.refresh(h.FEED);
  await new Promise(resolve => setTimeout(resolve, 30));
  assert.deepEqual(h.fetches, [], 'the preload waits while a user fetch is running');
  const key = (await h.news.list(h.FEED, 0, 40)).items[1].key;
  const opened = await h.news.open(h.FEED, key);
  assert.equal(h.fetches.length, 1, 'the opened item is fetched at once, with no pause');
  assert.match(opened.id, /^rec1/);
  h.setBusy(false);
  await h.news.idle();
  assert.deepEqual(h.fetches.map(url => url.split('/').pop()), ['story-2', 'story-1', 'story-3'],
    'story-2 was opened by hand; the preload then fills the three READABLE ones in feed order');
  assert.equal((await h.news.open(h.FEED, key)).id, opened.id, 'a ready item is opened, not fetched again');
});

test('the daily cap: at most 100 preload fetches per feed per UTC day, and a new UTC day starts again', async t => {
  const many = RSS(Array.from({ length: 30 }, (_, i) => item(i + 1)).join(''));
  const h = harness(t, { feed: many, settings: { preload: 20 }, options: { capPerDay: 3 }, behaviour: () => 'failed' });
  await h.news.refresh(h.FEED);
  await h.news.idle();
  assert.equal(h.fetches.length, 3);
  assert.ok(h.log.some(line => /daily cap reached \(3 fetches\)/.test(line)));
  h.clock.now = Date.UTC(2026, 11, 8, 1);
  await h.news.refresh(h.FEED);
  await h.news.idle();
  assert.equal(h.fetches.length, 6, 'the next UTC day');
  assert.equal(DAILY_CAP, 100);
});

test('expiry removes only News records: an item that left the feed is removed after 48 h, the others stay', async t => {
  const h = harness(t, { settings: { preload: 3 }, options: { keepMs: 48 * 3600_000 } });
  await h.news.refresh(h.FEED);
  await h.news.idle();
  await h.news.change({ preload: 0 });
  const own = 'ffffffffffffffff';
  h.records.set(own, { status: 'ready', partial: false });            // a document the user added: no `news` flag
  const first = h.news.peek().feeds[h.FEED].items[h.news.peek().feeds[h.FEED].order[0]];
  h.records.delete(first.recordId);
  first.recordId = own;
  const before = [...h.records.keys()].length;
  h.setFeed(RSS(item(20) + item(21)));
  h.clock.now += 3600_000;
  await h.news.refresh(h.FEED);
  assert.equal([...h.records.keys()].length, before, 'one hour after: nothing removed (the items only left the feed)');
  h.clock.now += 49 * 3600_000;
  await h.news.refresh(h.FEED);
  await h.news.idle();
  assert.ok(h.records.has(own), 'the user\'s own document is never removed');
  const news = [...h.records.values()].filter(record => record.news);
  assert.ok(news.every(record => /story-(20|21)$/.test(record.url)), 'the News records of items that left the feed are gone');
  assert.ok(h.log.some(line => /expired=\d+/.test(line) && !/expired=0/.test(line)));
});

test('only articles I can read: a Chrome teaser is hidden (switch on) or marked (switch off); a bridge-only teaser stays listed', async t => {
  const outcome = url => (url.endsWith('story-2') ? 'chrome-teaser' : url.endsWith('story-3') ? 'partial' : 'ready');
  const h = harness(t, { settings: { preload: 3 }, behaviour: outcome });
  await h.news.refresh(h.FEED);
  await h.news.idle();
  const titles = async () => (await h.news.list(h.FEED, 0, 40)).items.slice(0, 4).map(entry => `${entry.title.slice(0, 7)}:${entry.state}`);
  assert.deepEqual(await titles(), ['Story 1:ready', 'Story 3:partial', 'Story 4:ready', 'Story 5:ready'], 'story 2 is hidden; the bridge-only teaser (3) stays, with its state');
  assert.deepEqual(h.fetches.map(url => url.split('/').pop()), ['story-1', 'story-2', 'story-3', 'story-4', 'story-5'], 'the preload goes on until three are readable');
  const overview = (await h.news.overview()).feeds[0];
  assert.deepEqual([overview.ready, overview.subscriber, overview.failed], [3, 1, 0]);
  await h.news.change({ onlyReadable: { id: h.FEED, value: false } });
  assert.deepEqual(await titles(), ['Story 1:ready', 'Story 2:subscriber', 'Story 3:partial', 'Story 4:ready'], 'the switch off: marked, not hidden');
});

test('a subscriber-only item is tried once more after 24 h while it is still in the feed, and no more', async t => {
  let calls = 0;
  const h = harness(t, { settings: { preload: 1 }, behaviour: url => (url.endsWith('story-1') ? (++calls === 1 ? 'chrome-teaser' : 'chrome-teaser') : 'ready') });
  await h.news.refresh(h.FEED);
  await h.news.idle();
  assert.deepEqual(h.fetches.map(url => url.split('/').pop()), ['story-1', 'story-2']);
  h.clock.now += 23 * 3600_000;
  await h.news.refresh(h.FEED);
  await h.news.idle();
  assert.equal(h.fetches.filter(url => url.endsWith('story-1')).length, 1, 'not before 24 h');
  h.clock.now += 2 * 3600_000;
  await h.news.refresh(h.FEED);
  await h.news.idle();
  assert.equal(h.fetches.filter(url => url.endsWith('story-1')).length, 2, 'tried again after 24 h');
  h.clock.now += 48 * 3600_000;
  await h.news.refresh(h.FEED);
  await h.news.idle();
  assert.equal(h.fetches.filter(url => url.endsWith('story-1')).length, 2, 'at most once');
});

test('refresh: a failure is reported in the status line and one refresh at a time per feed; the list refreshes only when stale', async t => {
  const h = harness(t, { settings: { preload: 0 } });
  const [a, b] = await Promise.all([h.news.refresh(h.FEED), h.news.refresh(h.FEED)]);
  assert.deepEqual([a, b], [true, true]);
  assert.equal(h.requests.length, 1, 'one refresh at a time');
  await h.news.list(h.FEED, 0, 8);
  assert.equal(h.requests.length, 1, 'fresh: the list does not read the feed again');
  h.clock.now += 6 * 60_000;
  await h.news.list(h.FEED, 0, 8);
  await h.news.idle();
  assert.equal(h.requests.length, 2, 'older than 5 minutes: read again');
  h.setFeed('<html>no</html>');
  h.clock.now += 6 * 60_000;
  assert.equal(await h.news.refresh(h.FEED), false);
  const status = (await h.news.overview()).feeds[0];
  assert.equal(status.error, 'not a feed');
  assert.equal(status.items, 12, 'the last good list stays');
});

test('settings: add the preset or a URL, refuse http and duplicates, remove (its documents go), preload range', async t => {
  const h = harness(t, { settings: { feeds: [], preload: 10 } });
  const added = await h.news.change({ add: { preset: 'bloomberg' } });
  assert.equal(added.feeds[0].url, PRESETS.bloomberg.url);
  assert.equal(added.feeds[0].preset, 'bloomberg');
  await assert.rejects(h.news.change({ add: { preset: 'bloomberg' } }), /already added/);
  await assert.rejects(h.news.change({ add: { url: 'http://example.com/feed' } }), /https feed address only/);
  await assert.rejects(h.news.change({ add: { preset: 'nope' } }), /unknown preset/);
  const custom = await h.news.change({ add: { url: 'https://example.org/atom.xml', name: ' My feed ' } });
  assert.deepEqual([custom.feeds[1].name, custom.feeds[1].preset], ['My feed', undefined]);
  assert.equal((await h.news.change({ preload: 5 })).preload, 5);
  await assert.rejects(h.news.change({ preload: 21 }), /preload 0 to 20/);
  await assert.rejects(h.news.change({ preload: 1, add: { preset: 'nyt' } }), /unknown setting/);
  await h.news.idle();
  const id = h.saved().feeds[1].id;
  await h.news.refresh(id);
  await h.news.idle();
  assert.ok([...h.records.values()].some(record => record.news === id));
  await h.news.change({ remove: id });
  assert.ok(![...h.records.values()].some(record => record.news === id), 'removing a feed removes its News documents');
  await assert.rejects(h.news.change({ remove: id }), /not found/);
});

test('preload: a Chrome-list refusal is one probe per refresh, attempts not counted; the site added resumes at once', async t => {
  const h = harness(t, { settings: { preload: 4 }, behaviour: () => 'failed' });
  h.setListed([]);
  await h.news.refresh(h.FEED);
  await h.news.idle();
  assert.equal(h.fetches.length, 1, 'one probe, then the feed is paused');
  assert.ok(h.log.some(line => line === 'news feed=aaaaaaaaaaaaaaaa paused (site not on the Chrome list)'));
  assert.equal(h.log.filter(line => /paused \(site not on the Chrome list\)/.test(line)).length, 1);
  const first = h.news.peek().feeds[h.FEED].items[h.news.peek().feeds[h.FEED].order[0]];
  assert.equal(first.attempts, 0, 'the refusal is not counted toward the tries');
  assert.equal(first.chromeWait, true);
  const states = (await h.news.list(h.FEED, 0, 40)).items.map(entry => entry.state);
  assert.deepEqual(states.slice(0, 3), ['summary', 'summary', 'summary'], 'no readable article and Chrome cannot fix it here: headlines with summaries');
  const opened = await h.news.open(h.FEED, (await h.news.list(h.FEED, 0, 40)).items[1].key);
  assert.equal(h.fetches.length, 2, 'opening an untried item still fetches it');
  assert.match(opened.id, /^rec/);
  h.clock.now += 6 * 60_000;
  await h.news.refresh(h.FEED);
  await h.news.idle();
  assert.equal(h.fetches.length, 3, 'the next refresh probes once more');
  assert.equal(h.log.filter(line => /paused \(site not on the Chrome list\)/.test(line)).length, 2);
  h.setListed(['example.com']);
  await h.news.chromeListChanged();
  await h.news.idle();
  assert.ok(h.fetches.length > 3, 'the site on the Chrome list: the paused items are fetched at once');
  const after = h.news.peek().feeds[h.FEED].items[h.news.peek().feeds[h.FEED].order[0]];
  assert.equal(after.attempts >= 1, true, 'tries were reset, then the resumed fetch counted one');
});

test('preload: a feed whose bridge fetch works is unchanged when its site is not on the Chrome list', async t => {
  const h = harness(t, { settings: { preload: 3 } });
  h.setListed([]);
  await h.news.refresh(h.FEED);
  await h.news.idle();
  assert.deepEqual(h.fetches.map(url => url.split('/').pop()), ['story-1', 'story-2', 'story-3']);
  assert.ok(!h.log.some(line => /paused/.test(line)));
});

test('a listed page feed whose Chrome read fails keeps its last list, never uses the bridge fetch, logs the reason; an unlisted one still fetches', async t => {
  const feeds = [{ id: 'bbbbbbbbbbbbbbbb', name: 'Example front', url: 'https://example.com/', kind: 'page', addedAt: 1, onlyReadable: true }];
  const h = harness(t, { settings: { feeds, preload: 0 }, chromeHtml: PAGE });
  await h.news.refresh('bbbbbbbbbbbbbbbb');
  const before = (await h.news.list('bbbbbbbbbbbbbbbb', 0, 40)).items.map(entry => entry.title);
  assert.equal(before.length, 4);
  // Chrome goes away: the next refresh fails with Chrome's reason and the list stays.
  h.setChrome(null);
  h.clock.now += 6 * 60_000;
  assert.equal(await h.news.refresh('bbbbbbbbbbbbbbbb'), false);
  assert.deepEqual(h.requests, [], 'the bridge never fetched a listed front page');
  assert.deepEqual((await h.news.list('bbbbbbbbbbbbbbbb', 0, 40)).items.map(entry => entry.title), before);
  assert.ok(h.log.some(line => /failed \(Chrome did not read the page \(Chrome not connected\)\)/.test(line)), h.log.join(', '));
  // Chrome returns: the next refresh succeeds again.
  h.setChrome(PAGE);
  h.clock.now += 6 * 60_000;
  assert.equal(await h.news.refresh('bbbbbbbbbbbbbbbb'), true);
  assert.deepEqual(h.requests, []);
});

test('a page feed whose Chrome HTML has links but 0 article matches keeps its last list and logs no article links', async t => {
  const feeds = [{ id: 'bbbbbbbbbbbbbbbb', name: 'Example front', url: 'https://example.com/', kind: 'page', addedAt: 1, onlyReadable: true }];
  const h = harness(t, { settings: { feeds, preload: 0 }, chromeHtml: PAGE });
  await h.news.refresh('bbbbbbbbbbbbbbbb');
  const before = (await h.news.list('bbbbbbbbbbbbbbbb', 0, 40)).items.map(entry => entry.title);
  assert.equal(before.length, 4);
  // Nav-only page: same-site https links, none that pass the article rule (Sportsnet before the bottom list).
  const navOnly = `<!doctype html><html><body>
    <a href="https://example.com/">Home</a>
    <a href="https://example.com/hockey/nhl/teams/overview/">Team overview</a>
    <a href="https://example.com/video/clip">Video path that is long enough here</a>
  </body></html>`;
  h.setChrome(navOnly);
  h.clock.now += 6 * 60_000;
  assert.equal(await h.news.refresh('bbbbbbbbbbbbbbbb'), true);
  assert.deepEqual((await h.news.list('bbbbbbbbbbbbbbbb', 0, 40)).items.map(entry => entry.title), before);
  assert.ok(h.log.some(line => /items=0 kept=4 via=chrome no article links/.test(line)), h.log.join('\n'));
});

test('a page feed: Chrome HTML when listed (no Reader record), else the bridge fetch; old settings without kind stay RSS', async t => {
  const chrome = harness(t, { settings: { feeds: [{ id: 'bbbbbbbbbbbbbbbb', name: 'Example front', url: 'https://example.com/', kind: 'page', addedAt: 1, onlyReadable: true }], preload: 2 },
    chromeHtml: PAGE });
  await chrome.news.refresh('bbbbbbbbbbbbbbbb');
  await chrome.news.idle();
  assert.deepEqual(chrome.pageJobs, ['https://example.com/']);
  assert.deepEqual(chrome.requests, [], 'listed: the bridge does not fetch the front page');
  assert.ok(chrome.log.some(line => /via=chrome/.test(line)));
  const titles = (await chrome.news.list('bbbbbbbbbbbbbbbb', 0, 40)).items.map(entry => entry.title);
  assert.deepEqual(titles, ['Harbour board adds winter ferry runs', 'Province reporters cover the harbour vote', 'Generic slug for a world story', 'Subdomain']);
  assert.ok([...chrome.records.values()].every(record => record.news), 'preload records are News articles, not a saved front page');

  const plain = harness(t, { settings: { feeds: [{ id: 'cccccccccccccccc', name: 'Example front', url: 'https://example.com/', kind: 'page', addedAt: 1, onlyReadable: true }], preload: 0 } });
  plain.setListed([]);
  await plain.news.refresh('cccccccccccccccc');
  await plain.news.idle();
  assert.deepEqual(plain.pageJobs, []);
  assert.deepEqual(plain.requests, ['https://example.com/']);
  assert.ok(plain.log.some(line => /via=fetch/.test(line)));
  assert.equal((await plain.news.list('cccccccccccccccc', 0, 40)).total, 4);

  const custom = await chrome.news.change({ add: { url: 'https://example.org/', name: 'Org front', kind: 'page' } });
  assert.equal(custom.feeds.at(-1).kind, 'page');
  const cnn = await chrome.news.change({ add: { preset: 'cnn' } });
  assert.equal(cnn.feeds.at(-1).kind, 'page');
  assert.equal(cnn.feeds.at(-1).url, PRESETS.cnn.url);
});

// ---- news-sources-2 (2026-12-07): 30 feeds, feeds read through Chrome, WSJ, presets on URL feeds, readers without a subscription ----

test('30 feeds: the 31st is refused, readNews keeps 30, and the glasses page 30 feeds', async t => {
  const feeds = Array.from({ length: 30 }, (_, i) => ({ id: i.toString(16).padStart(16, '0'), name: `Wire ${i}`, url: `https://example.com/feed${i}.xml`, addedAt: 1 }));
  assert.equal(MAX_FEEDS, 30);
  assert.equal(readNews({ feeds: [...feeds, { ...feeds[0], id: 'ffffffffffffffff', url: 'https://example.com/more.xml' }] }).feeds.length, 30);
  const h = harness(t, { settings: { feeds, preload: 0 } });
  await assert.rejects(h.news.change({ add: { url: 'https://example.org/more.xml' } }), /at most 30 feeds/);
  const overview = await h.news.overview();
  assert.equal(overview.feeds.length, 30);
  assert.ok(overview.presets.every(preset => typeof preset.paper === 'string' && typeof preset.paywall === 'boolean'));
});

test('a feed the bridge cannot fetch (403) is read through the PC\'s Chrome when its site is on the list; the route is logged', async t => {
  const h = harness(t, { settings: { preload: 0 }, refuse: 403, chromeHtml: RSS(item(1) + item(2)) });
  assert.equal(await h.news.refresh(h.FEED), true);
  assert.deepEqual(h.pageJobs, ['https://example.com/feed.xml'], 'one Chrome job, the same no-record job as a front page');
  assert.equal((await h.news.list(h.FEED, 0, 40)).total, 2);
  assert.ok(h.log.some(line => /http=200 items=2 .* via=chrome$/.test(line)), h.log.join('\n'));
  // Not on the Chrome list: the refusal stays the reason, Chrome is not asked.
  const other = harness(t, { settings: { preload: 0 }, refuse: 403, chromeHtml: RSS(item(1)) });
  other.setListed([]);
  assert.equal(await other.news.refresh(other.FEED), false);
  assert.deepEqual(other.pageJobs, []);
  assert.equal((await other.news.overview()).feeds[0].error, 'HTTP 403');
  // Chrome away (no page back): the same refusal.
  const away = harness(t, { settings: { preload: 0 }, refuse: 403 });
  assert.equal(await away.news.refresh(away.FEED), false);
  assert.equal((await away.news.overview()).feeds[0].error, 'HTTP 403');
  // A 404 is not a refusal Chrome can fix.
  const gone = harness(t, { settings: { preload: 0 }, refuse: 404, chromeHtml: RSS(item(1)) });
  assert.equal(await gone.news.refresh(gone.FEED), false);
  assert.deepEqual(gone.pageJobs, []);
});

test('chromeFeedText: XML text passes; Chrome\'s XML viewer copy gives back the source XML', () => {
  const xml = RSS(item(1));
  assert.equal(chromeFeedText(xml), xml);
  const viewer = '<html><body><div id="webkit-xml-viewer-source-xml"><rss version="2.0"><channel><title>T</title></channel></rss></div></body></html>';
  const text = chromeFeedText(viewer);
  assert.match(text, /^<rss/);
  assert.equal(parseFeed(text).title, 'T');
  assert.equal(chromeFeedText('<html><body>hi</body></html>'), '<html><body>hi</body></html>');
});

test('WSJ presets: live feed addresses, video and podcast links skipped, a front page with the generic rule', () => {
  const ids = ['wsjWorld', 'wsjMarkets', 'wsjBusiness', 'wsjTech', 'wsjPolitics'];
  assert.deepEqual(ids.map(id => PRESETS[id].url.split('/').pop()), ['RSSWorldNews', 'RSSMarketsMain', 'WSJcomUSBusiness', 'RSSWSJD', 'socialpoliticsfeed']);
  for (const id of ids) {
    assert.deepEqual([...PRESETS[id].skip], ['/video/', '/podcasts/']);
    assert.equal(PRESETS[id].paper, 'The Wall Street Journal');
    assert.equal(PRESETS[id].paywall, true);
    assert.ok(PRESETS[id].url.startsWith('https://feeds.content.dowjones.io/public/rss/'));
  }
  assert.equal(PRESETS.wsj.kind, 'page');
  assert.equal(PRESETS.wsj.url, 'https://www.wsj.com/');
  assert.equal(PRESETS.wsj.rule, 'wsj');
  const xml = RSS(
    '<item><title>Ok</title><link>https://www.wsj.com/world/china/some-story-abc123</link></item>' +
    '<item><title>Vid</title><link>https://www.wsj.com/video/series/clip</link></item>' +
    '<item><title>Pod</title><link>https://www.wsj.com/podcasts/the-journal/ep-1</link></item>');
  assert.deepEqual(parseFeed(xml, { skip: PRESETS.wsjWorld.skip }).items.map(entry => entry.title), ['Ok']);
  assert.equal(isArticleHref('https://www.wsj.com/world/china/some-story-abc123', { pageUrl: 'https://www.wsj.com/', site: 'wsj.com' }), true);
  assert.equal(isArticleHref('https://www.wsj.com/video/series/clip', { pageUrl: 'https://www.wsj.com/', site: 'wsj.com' }), false);
});

test('a preset with the address of a feed added by hand attaches to it, on load and on add; the user\'s name stays', async t => {
  const economist = { id: '0000000000000001', name: 'www.economist.com', url: PRESETS.economist.url, addedAt: 1 };
  const named = { id: '0000000000000002', name: 'My FT', url: PRESETS.ft.url, addedAt: 1 };
  const loaded = readNews({ feeds: [economist, named] }).feeds;
  assert.deepEqual(loaded.map(feed => [feed.preset, feed.name]), [['economist', PRESETS.economist.name], ['ft', 'My FT']]);
  const h = harness(t, { settings: { feeds: [{ id: 'aaaaaaaaaaaaaaaa', name: 'Mine', url: PRESETS.cbc.url, addedAt: 1, onlyReadable: true }], preload: 0 } });
  const answer = await h.news.change({ add: { preset: 'cbc' } });
  assert.equal(answer.feeds.length, 1, 'no duplicate');
  assert.deepEqual([answer.feeds[0].preset, answer.feeds[0].name], ['cbc', 'Mine']);
  assert.deepEqual(h.saved().feeds[0].preset, 'cbc');
  await assert.rejects(h.news.change({ add: { preset: 'cbc' } }), /already added/);
});

const manyItems = count => RSS(Array.from({ length: count }, (_, i) => item(i + 1)).join(''));

test('three consecutive paywall results pause across refresh and restart, then a single teaser probe pauses again', async t => {
  const h = harness(t, { feed: manyItems(2), settings: { preload: 10 }, behaviour: url => url.endsWith('story-1') ? 'chrome-teaser' : url.endsWith('story-2') ? 'partial' : 'paywalled' });
  await h.news.refresh(h.FEED);
  await h.news.idle();
  assert.equal(h.fetches.length, 2);
  assert.equal((await h.news.overview()).feeds[0].teaserPaused, undefined);
  h.setFeed(manyItems(3));
  await h.news.refresh(h.FEED);
  await h.news.idle();
  assert.equal(h.fetches.length, 3);
  assert.equal((await h.news.overview()).feeds[0].teaserPaused, true);
  const pausedAt = h.news.peek().feeds[h.FEED].teaserPausedAt;
  const news = await h.restart();
  h.setFeed(manyItems(12));
  h.clock.now += 31 * 60_000;
  await news.refresh(h.FEED);
  await news.idle();
  const list = await news.list(h.FEED, 0, 40);
  assert.equal(list.total, 12, 'new headlines still arrive');
  assert.equal(list.items[3].state, 'unopened');
  assert.equal(h.fetches.length, 3, 'the pause survives reload and refresh');
  h.clock.now = pausedAt + 24 * 60 * 60_000;
  await news.refresh(h.FEED);
  await news.idle();
  assert.equal(h.fetches.length, 4, 'exactly one probe after 24 hours');
  assert.equal((await news.overview()).feeds[0].teaserPaused, true);
  assert.deepEqual(h.log.filter(line => / (paused|resumed) \(subscriber-only/.test(line)), [
    `news feed=${h.FEED} paused (subscriber-only)`, `news feed=${h.FEED} resumed (subscriber-only: 24-hour probe)`,
    `news feed=${h.FEED} paused (subscriber-only)`,
  ]);
});

test('one free story among subscriber-only ones: the list shows only the readable articles, no summary rows', async t => {
  const h = harness(t, { feed: manyItems(12), settings: { preload: 1 }, behaviour: url => (url.endsWith('story-4') ? 'ready' : 'chrome-teaser') });
  await h.news.refresh(h.FEED);
  await h.news.idle();
  const paused = await h.news.list(h.FEED, 0, 40);
  const fourth = paused.items.find(entry => /^Story 4\b/.test(entry.title));
  assert.equal(fourth.state, 'unopened');
  await h.news.open(h.FEED, fourth.key);
  await h.news.idle();
  const list = await h.news.list(h.FEED, 0, 40);
  assert.equal(list.items[0].state, 'ready', 'the readable article comes first');
  assert.equal(list.items.some(entry => entry.state === 'summary'), false);
  assert.equal(list.items.some(entry => /Story [123]\b/.test(entry.title)), false, 'subscriber-only items stay hidden');
  assert.equal((await h.news.overview()).feeds[0].summary, false);
  assert.equal((await h.news.overview()).feeds[0].teaserPaused, undefined);
});

test('a feed whose last 20 tries gave no readable article tries at most 2 new items per refresh', async t => {
  const h = harness(t, { feed: manyItems(100), settings: { preload: 20 }, behaviour: () => 'failed' });
  const perRefresh = [];
  for (let round = 0; round < 9; round++) {
    const before = h.fetches.length;
    h.clock.now += 31 * 60_000;
    await h.news.refresh(h.FEED);
    await h.news.idle();
    perRefresh.push(h.fetches.length - before);
  }
  assert.deepEqual(perRefresh, [20, ...Array(8).fill(COLD_TRIES)]);
  // One free story ends the cold spell.
  const free = harness(t, { feed: manyItems(40), settings: { preload: 20 }, behaviour: url => (url.endsWith('story-2') ? 'ready' : 'chrome-teaser') });
  for (let round = 0; round < 3; round++) { free.clock.now += 31 * 60_000; await free.news.refresh(free.FEED); await free.news.idle(); }
  assert.equal(free.news.peek().feeds[free.FEED].recent.some(Boolean), true);
});

test('preload mode: only the metered presets (Washington Post, SCMP, The Economist) default to "When I open it"; free-stories papers (FT, WSJ) and the others to "Ready in advance"; a matched URL feed takes the preset\'s', () => {
  const open = ['wapoWorld', 'wapoPolitics', 'wapoUs', 'wapo', 'scmp', 'economist', 'latimes'];
  for (const id of Object.keys(PRESETS)) assert.equal(PRESETS[id].mode, open.includes(id) ? 'open' : 'ahead', id);
  const feeds = readNews({ feeds: [
    { id: '0000000000000001', name: 'x', url: PRESETS.wapoWorld.url, addedAt: 1 },
    { id: '0000000000000002', name: 'x', url: 'https://example.com/custom', addedAt: 1 },
    { id: '0000000000000003', name: 'x', url: PRESETS.bbc.url, addedAt: 1 },
    { id: '0000000000000004', name: 'x', url: PRESETS.ft.url, addedAt: 1, preloadMode: 'open' },
    { id: '0000000000000005', name: 'x', url: PRESETS.wsj.url, addedAt: 1 }] }).feeds;
  assert.deepEqual(feeds.map(feed => feed.preloadMode), ['open', 'ahead', 'ahead', 'open', 'ahead'], 'a saved choice stays (FT saved as open); otherwise the preset\'s default; custom feeds are ahead');
});

test('"When I open it": no background fetch, every headline listed, an opened one is fetched then and a known subscriber-only one is hidden or marked', async t => {
  const h = harness(t, { feed: manyItems(6), settings: { feeds: [{ id: 'aaaaaaaaaaaaaaaa', name: 'Post', url: 'https://example.com/feed.xml', addedAt: 1, onlyReadable: true, preloadMode: 'open' }], preload: 10 },
    behaviour: url => (url.endsWith('story-2') ? 'chrome-teaser' : 'ready') });
  await h.news.refresh(h.FEED);
  await h.news.idle();
  assert.deepEqual(h.fetches, [], 'nothing is fetched in the background');
  let list = await h.news.list(h.FEED, 0, 40);
  assert.equal(list.total, 6);
  assert.ok(list.items.every(entry => entry.state === 'unopened'), 'every headline, unknown ones as summary rows');
  const overview = (await h.news.overview()).feeds[0];
  assert.deepEqual([overview.preloadMode, overview.summary], ['open', false]);
  const keys = list.items.map(entry => entry.key);
  await h.news.open(h.FEED, keys[0]);
  await h.news.open(h.FEED, keys[1]);
  assert.deepEqual(h.fetches.map(url => url.split('/').pop()), ['story-1', 'story-2'], 'fetched when opened');
  list = await h.news.list(h.FEED, 0, 40);
  assert.deepEqual(list.items.map(entry => entry.state), ['ready', 'unopened', 'unopened', 'unopened', 'unopened'], 'the subscriber-only story is hidden');
  await h.news.change({ onlyReadable: { id: h.FEED, value: false } });
  assert.deepEqual((await h.news.list(h.FEED, 0, 40)).items.slice(0, 2).map(entry => entry.state), ['ready', 'subscriber'], 'marked when the switch is off');
  await assert.rejects(h.news.change({ preloadMode: { id: h.FEED, value: 'sometimes' } }), /bad request/);
  const after = await h.news.change({ preloadMode: { id: h.FEED, value: 'ahead' } });
  assert.equal(after.feeds[0].preloadMode, 'ahead');
  await h.news.idle();
  assert.ok(h.fetches.length > 2, 'back to "Ready in advance": the preload runs again');
  assert.equal(h.saved().feeds[0].preloadMode, 'ahead');
});

test('access types: preset defaults, custom feeds free, phone can change access and allowance', async t => {
  assert.equal(PRESETS.bloomberg.access, 'subscription');
  assert.equal(PRESETS.wapoWorld.access, 'metered');
  assert.equal(PRESETS.economist.access, 'metered');
  assert.equal(PRESETS.scmp.access, 'metered');
  assert.equal(PRESETS.nyt.access, 'free-stories');
  assert.equal(PRESETS.ft.access, 'free-stories');
  assert.equal(PRESETS.wsjWorld.access, 'free-stories');
  assert.equal(PRESETS.bbc.access, 'free');
  const feeds = readNews({ feeds: [
    { id: '0000000000000001', name: 'x', url: PRESETS.bloomberg.url, addedAt: 1 },
    { id: '0000000000000002', name: 'x', url: 'https://example.com/custom', addedAt: 1 },
    { id: '0000000000000003', name: 'x', url: PRESETS.wapoWorld.url, addedAt: 1, access: 'subscription', allowance: 5 },
  ] }).feeds;
  assert.deepEqual(feeds.map(feed => [feed.access, feed.allowance]), [['subscription', undefined], ['free', undefined], ['subscription', 5]]);
  const h = harness(t, { settings: { feeds: [{ id: 'aaaaaaaaaaaaaaaa', name: 'Post', url: 'https://example.com/feed.xml', addedAt: 1, onlyReadable: true, access: 'metered' }], preload: 0 } });
  const after = await h.news.change({ allowance: { id: h.FEED, value: 5 } });
  assert.equal(after.feeds[0].allowance, 5);
  assert.equal((await h.news.change({ access: { id: h.FEED, value: 'free-stories' } })).feeds[0].access, 'free-stories');
  assert.equal(h.saved().feeds[0].allowance, undefined, 'leaving metered drops the allowance');
});

test('parseMeter: remaining/total from invented banners; free declaration is not counted as used', () => {
  assert.deepEqual(parseMeter('<p>You have 3 of 10 free articles this month.</p>'), { remaining: 3, total: 10, used: 7 });
  assert.deepEqual(parseMeter('<div>2 free articles left</div>'), { remaining: 2 });
  assert.deepEqual(parseMeter('You have 4 articles remaining on your plan.'), { remaining: 4 });
  assert.equal(parseMeter('<p>No meter here</p>'), null);
});

test('metered: HUD Desk counts full loads per site per UTC month; free schema.org stories skip; a site banner wins; month rolls over', async t => {
  const h = harness(t, {
    settings: { feeds: [{ id: 'aaaaaaaaaaaaaaaa', name: 'Post', url: 'https://example.com/feed.xml', addedAt: 1, onlyReadable: true, access: 'metered', allowance: 5 }], preload: 4 },
    behaviour: url => {
      if (url.endsWith('story-2')) return { status: 'ready', free: true };
      if (url.endsWith('story-3')) return { status: 'ready', meter: { remaining: 2, total: 5 } };
      return 'ready';
    },
  });
  await h.news.refresh(h.FEED);
  await h.news.idle();
  assert.equal(h.fetches.length, 0, 'a metered feed always fetches on open, even with preload enabled');
  for (const entry of (await h.news.list(h.FEED, 0, 40)).items.slice(0, 4)) await h.news.open(h.FEED, entry.key);
  const overview = (await h.news.overview()).feeds[0];
  // story-2 declared free (not used); story-3's site banner (2 of 5 left) wins: used=3, total=5.
  assert.equal(overview.meter.source, 'site');
  assert.deepEqual([overview.meter.used, overview.meter.total, overview.meter.exhausted], [3, 5, false]);
  assert.ok(overview.meter.seenAt > 0);
  // Without a fresh banner, the count of non-free ready stories this month (story-1,3,4; story-2 free).
  const counted = h.news.peek().meters['example.com'];
  assert.equal(counted.keys.length, 3, 'free story not in the counted keys');
  // Month rollover clears the count.
  h.clock.now = Date.UTC(2027, 0, 2, 12);
  const next = (await h.news.overview()).feeds[0];
  assert.deepEqual([next.meter.used, next.meter.total, next.meter.source], [0, 5, 'count']);
  // Exhausted: list still opens, the overview says so.
  const e = harness(t, {
    settings: { feeds: [{ id: 'aaaaaaaaaaaaaaaa', name: 'Post', url: 'https://example.com/feed.xml', addedAt: 1, onlyReadable: true, access: 'metered', allowance: 2 }], preload: 2 },
  });
  await e.news.refresh(e.FEED);
  await e.news.idle();
  for (const entry of (await e.news.list(e.FEED, 0, 40)).items.slice(0, 2)) await e.news.open(e.FEED, entry.key);
  const done = (await e.news.overview()).feeds[0];
  assert.equal(done.meter.exhausted, true);
  assert.equal(done.meter.used, 2);
  // A free ready story is marked on the headline list.
  const freeList = await h.news.list(h.FEED, 0, 40);
  assert.equal(freeList.feed.access, 'metered');
  assert.equal(freeList.items.find(entry => entry.title.startsWith('Story 2'))?.free, true);
  assert.equal(freeList.items.find(entry => entry.title.startsWith('Story 1'))?.free, undefined);
});

test('manual retry resumes immediately, and ordinary failures break the paywall streak', async t => {
  let paywall = true;
  const h = harness(t, { feed: manyItems(12), settings: { preload: 1 }, behaviour: url =>
    url.endsWith('story-2') ? 'failed' : paywall ? 'paywalled' : 'ready' });
  await h.news.refresh(h.FEED);
  await h.news.idle();
  assert.equal(h.fetches.length, 5);
  assert.equal((await h.news.overview()).feeds[0].teaserPaused, true);
  paywall = false;
  assert.equal((await h.news.change({ retry: h.FEED })).feeds[0].teaserPaused, undefined);
  await h.news.idle();
  assert.equal(h.fetches.length, 6);
  assert.equal((await h.news.overview()).feeds[0].ready, 1);
});

test('free papers add together, skip matching URLs, and respect capacity in preset order', async t => {
  const existing = { id: 'aaaaaaaaaaaaaaaa', name: 'My BBC', url: PRESETS.bbc.url, addedAt: 1 };
  const h = harness(t, { settings: { feeds: [existing], preload: 0 } });
  const result = await h.news.change({ addFreePapers: true });
  assert.deepEqual(result.feeds.map(feed => feed.url), ['bbc', 'cbc', 'guardian', 'cnn'].map(id => PRESETS[id].url));
  assert.equal(result.feeds[0].name, 'My BBC');
  assert.equal(result.canAddFreePapers, false);
  assert.equal((await h.news.change({ addFreePapers: true })).feeds.length, 4);
  const full = harness(t, { settings: { preload: 0, feeds: Array.from({ length: MAX_FEEDS - 1 }, (_, i) => ({
    ...existing, id: (100 + i).toString(16).padStart(16, '0'), url: `https://example.org/${i}.xml`,
  })) } });
  const capped = await full.news.change({ addFreePapers: true });
  assert.equal(capped.feeds.length, MAX_FEEDS);
  assert.equal(capped.feeds.at(-1).preset, 'bbc');
  await Promise.all([h.news.idle(), full.news.idle()]);
});

test('Los Angeles Times and The Hockey News attach to hand-added feed URLs with existing names and access defaults', () => {
  const urls = ['https://www.latimes.com/index.rss', 'https://thehockeynews.com/rss/THNHOME/full'];
  const feeds = readNews({ feeds: urls.map((url, i) => ({ id: String(i + 1).repeat(16), name: 'My paper', url })) }).feeds;
  assert.deepEqual(feeds.map(({ preset, name, access, preloadMode }) => [preset, name, access, preloadMode]), [
    ['latimes', 'My paper', 'metered', 'open'], ['hockeyNews', 'My paper', 'free', 'ahead'],
  ]);
});

test('parsePage titles: best anchor wins, kickers stripped, short non-heading dropped; WSJ hex rule', () => {
  assert.equal(isPhotoCredit('Ronen Zvulun/Reuters'), true);
  assert.equal(isPhotoCredit('AFP/Getty Images'), true);
  assert.equal(isPhotoCredit('AP Photo'), true);
  assert.equal(isPhotoCredit('Harbour board adds winter ferry runs'), false);
  assert.equal(cleanPageTitle('2 hrs ago Supreme Court debating the harbour bill'), 'Supreme Court debating the harbour bill');
  assert.equal(cleanPageTitle('• Analysis Harbour court debates the winter ferry plan'), 'Harbour court debates the winter ferry plan');
  assert.equal(isPhotoCredit(cleanPageTitle('• Analysis Saul Loeb/AFP/Getty Images')), true);
  assert.equal(cleanPageTitle('Markets open higher on Monday • Live'), 'Markets open higher on Monday');
  const html = `<!doctype html><html><body>
<a href="https://edition.cnn.com/2026/12/07/world/harbour-vote">Ronen Zvulun/Reuters</a>
<a href="https://edition.cnn.com/2026/12/07/world/harbour-vote"><h2>Harbour board votes for winter ferry runs today</h2></a>
<a href="https://edition.cnn.com/2026/12/07/us/short-one">2 hrs ago Short one</a>
<a href="https://edition.cnn.com/2026/12/07/us/court-case">2 hrs ago Supreme Court debating the harbour bill</a>
<a href="https://edition.cnn.com/2026/12/07/business/oil">Crude Oil82.04-1.33%</a>
<a href="https://edition.cnn.com/2026/12/07/opinion/piece" aria-label="Free Expression on the harbour plan today">Latest Headlines</a>
</body></html>`;
  const cnn = parsePage(html, { url: 'https://edition.cnn.com/', site: 'edition.cnn.com', rule: 'dated' });
  assert.deepEqual(cnn.items.map(entry => entry.title),
    ['Harbour board votes for winter ferry runs today', 'Supreme Court debating the harbour bill', 'Free Expression on the harbour plan today'],
    'photo credit and short kickers dropped; heading and aria-label preferred');
  assert.equal(isArticleHref('https://www.wsj.com/articles/china-ai-deepseek-chatbot-6ac4ad33', { pageUrl: 'https://www.wsj.com/', site: 'wsj.com', rule: 'wsj' }), true);
  assert.equal(isArticleHref('https://www.wsj.com/world/middle-east/ceasefire-talks-resume-a1b2c3d4?mod=hp', { pageUrl: 'https://www.wsj.com/', site: 'wsj.com', rule: 'wsj' }), true);
  assert.equal(isArticleHref('https://www.wsj.com/articles/crude-oil-prices', { pageUrl: 'https://www.wsj.com/', site: 'wsj.com', rule: 'wsj' }), false);
  assert.equal(isArticleHref('https://www.wsj.com/news/latest-headlines', { pageUrl: 'https://www.wsj.com/', site: 'wsj.com', rule: 'wsj' }), false);
  const wsjHtml = `<html><body>
<a href="https://www.wsj.com/articles/china-ai-deepseek-chatbot-6ac4ad33?mod=hp">China AI chatbot deepseek story for readers</a>
<a href="https://www.wsj.com/articles/china-ai-deepseek-chatbot-6ac4ad33">China AI chatbot deepseek story for readers extra</a>
<a href="https://www.wsj.com/world/middle-east/ceasefire-talks-a1b2c3d4">Ceasefire talks resume in the middle east region</a>
<a href="https://www.wsj.com/articles/crude-oil-prices">Crude Oil82.04-1.33% and more words here</a>
</body></html>`;
  const wsj = parsePage(wsjHtml, { url: 'https://www.wsj.com/', site: 'wsj.com', rule: 'wsj' });
  assert.deepEqual(wsj.items.map(entry => [entry.link.split('?')[0].split('/').pop(), entry.title]),
    [['china-ai-deepseek-chatbot-6ac4ad33', 'China AI chatbot deepseek story for readers'],
     ['ceasefire-talks-a1b2c3d4', 'Ceasefire talks resume in the middle east region']],
    'query stripped; hex id required; the first headline-like text wins (2026-12-07: no longer the longest)');
});

// ---- Front-page titles (2026-12-07): kickers, headline + subtitle, headline and summary anchors -----------------------
const titlesOf = (html, rule = 'dated') => parsePage(`<!doctype html><body>${html}</body>`, { url: 'https://example.com/', site: 'example.com', rule }).items.map(item => item.title);

test('parsePage: a bare kicker word before an upper-case word is stripped; an ordinary lower-case word after it is kept', () => {
  assert.equal(cleanPageTitle('Analysis US Attorney General moves on the harbour'), 'US Attorney General moves on the harbour');
  assert.equal(cleanPageTitle("Analysis Schumer's move splits the caucus"), "Schumer's move splits the caucus");
  assert.equal(cleanPageTitle('• Opinion The ferry vote was a mistake'), 'The ferry vote was a mistake');
  assert.equal(cleanPageTitle('Breaking Storm closes the north pier'), 'Storm closes the north pier');
  assert.equal(cleanPageTitle('Watch how the ferry docks in a gale'), 'Watch how the ferry docks in a gale');
  assert.equal(cleanPageTitle('Live music returns to the quay this week'), 'Live music returns to the quay this week');
  assert.deepEqual(titlesOf('<a href="/2026/12/07/us/a-story">Analysis US Attorney General moves on the harbour</a>'), ['US Attorney General moves on the harbour']);
});

test('parsePage: an anchor that runs a headline into a subtitle gives its heading child, else its first block', () => {
  const head = 'The little-known Israeli politician who could end the Netanyahu era';
  const sub = 'If the coalition holds together through the winter session of the parliament in Jerusalem';
  assert.deepEqual(titlesOf(`<a href="/2026/12/07/world/one"><div><span>${head}</span><span>${sub}</span></div></a>`), [head]);
  assert.deepEqual(titlesOf(`<a href="/2026/12/07/world/two"><div><h3>${head}</h3><p>${sub}</p></div></a>`), [head]);
  assert.deepEqual(titlesOf(`<a href="/2026/12/07/world/three"><span>Analysis</span><span>${head}</span><span>${sub}</span></a>`), [head]);
  assert.deepEqual(titlesOf(`<a href="/2026/12/07/world/four">${head}\n${sub}</a>`), [head]);
});

test('parsePage: a headline anchor and a summary anchor to one article give the headline (WSJ shape); a summary only when nothing else', () => {
  const headline = 'Musk companies weigh a merger of two rockets and cars';
  const summary = 'The Elon Musk-run companies had been working for weeks on a potential combination that would reshape the industry and its investors across several markets.';
  const wsj = (a, b) => `<a href="https://example.com/business/x-1a2b3c4d?mod=hp">${a}</a><a href="https://example.com/business/x-1a2b3c4d">${b}</a>`;
  assert.deepEqual(titlesOf(wsj(headline, summary), 'wsj'), [headline]);
  assert.deepEqual(titlesOf(wsj(summary, headline), 'wsj'), [headline], 'a summary first is replaced by a headline later');
  assert.deepEqual(titlesOf(`<a href="https://example.com/business/x-1a2b3c4d"><h3>${headline}</h3></a><a href="https://example.com/business/x-1a2b3c4d">${summary}</a>`, 'wsj'), [headline]);
  assert.deepEqual(titlesOf(`<a href="https://example.com/business/y-1a2b3c4d">${summary}</a>`, 'wsj'), [summary]);
  assert.deepEqual(titlesOf(wsj('The IT consulting firm said the longtime senior executive was terminated for...', headline), 'wsj'), [headline], 'cut off text ranks below a clean headline');
});
