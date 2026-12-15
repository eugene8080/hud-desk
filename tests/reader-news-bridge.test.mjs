// News feeds through the real Reader and its routes (2026-12-07, worker news-feed): the feed fetch is a fake, the PC's Chrome is
// a test client of the browser-job routes. Invented feeds and articles at example.test; no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { createImaging } from '../bridge/image.mjs';
import { readNews } from '../bridge/reader-news.mjs';
import { parseRedditListing, parseRedditThread, redditDocument } from '../bridge/reader-reddit.mjs';
import { ARTICLE_HTML, noEngines, PRIVATE_HOST, serve, tempDir, until } from './reader-helpers.mjs';
import { thread as THREADED_FIXTURE } from './fixtures/reader/reddit-thread.mjs';

const FEED_URL = 'https://feeds.bloomberg.com/news.rss';
const TEASER = new URL('./fixtures/reader/paywall-jsonld.html', import.meta.url);
const PROFILE = '1'.repeat(32);
const REDDIT_LIST = 'https://www.reddit.com/r/fixture_garden/new/';
const REDDIT_POST = 'https://www.reddit.com/r/fixture_garden/comments/abc12/';
const LINKED_ARTICLE = 'https://news.example.test/seeds';
const REDDIT_LISTING = { kind: 'Listing', data: { children: [
  { kind: 't3', data: { subreddit: 'Fixture_Garden', title: 'Seeds for the playground', permalink: `${REDDIT_POST}seeds/?ref=feed`,
    url_overridden_by_dest: LINKED_ARTICLE, num_comments: 14, score: 25 } },
  { kind: 't3', data: { subreddit: 'Fixture_Garden', title: 'The watering schedule', permalink: '/r/fixture_garden/comments/bee22/schedule/',
    is_self: true, selftext: 'Water the young plants before breakfast.', num_comments: 0, score: -2 } },
  { kind: 't3', data: { subreddit: 'Fixture_Garden', title: 'Seed tray photo', permalink: '/r/fixture_garden/comments/cab32/tray/',
    url: 'https://i.redd.it/example.png', post_hint: 'image' } },
] } };
const REDDIT_THREAD_URL = `${REDDIT_POST.slice(0, -1)}.json?sort=top&limit=100&raw_json=1`;
const PRIVATE_LINK = 'https://old.reddit.com/.rss?feed=fixture_only_abc123&user=fixture_account';
const REDDIT_ATOM = `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><title>Fixture front page</title>
  <link rel="self" href="${PRIVATE_LINK.replaceAll('&', '&amp;')}"/><entry><title>Seeds &amp; soils</title>
  <link href="${REDDIT_POST}"/><category term="fixture_garden"/><content type="html">&lt;div class="md"&gt;&lt;p&gt;Plant after the frost.&lt;/p&gt;&lt;/div&gt;</content>
  <updated>2026-12-09T12:00:00Z</updated></entry></feed>`;
const feedXml = paths => `<?xml version="1.0"?><rss version="2.0"><channel><title>Wire</title>${paths.map((path, i) =>
  `<item><title>Headline ${i + 1}</title><description>About ${i + 1}</description><link>https://news.example.test/${path}</link></item>`).join('')}</channel></rss>`;

async function fixture(t, { paths, html = ARTICLE_HTML, dir = tempDir(t), fresh = false, start = true, ...extra } = {}) {
  const fetched = [];
  if (!fresh) await writeFile(join(dir, 'settings.json'), JSON.stringify({ news: { feeds: [] } }));
  const h = await serve(t, { start, readerOptions: { dir, engines: noEngines, log: () => {}, checkPublic: async () => {},
    archivePolls: [0], sleep: () => new Promise(resolve => setTimeout(resolve, 1)), news: { paceMs: 0, busyMs: 5 },
    fetch: async url => {
      fetched.push(url);
      if (url === FEED_URL) return { bytes: Buffer.from(feedXml(paths)), contentType: 'application/rss+xml', url, status: 200 };
      if (url.startsWith('https://archive.org/')) throw Object.assign(new Error('remote-failed'), { status: 404 });
      return { bytes: Buffer.from(html), contentType: 'text/html', url, status: 200 };
    }, ...extra } });
  const capabilities = fresh ? (await h.get('/api/capabilities')).data : null;
  const setup = (await h.get(`/api/reader/bookmarklet?origin=https://${PRIVATE_HOST}:8443`)).data.setup;
  const token = new URLSearchParams(new URL(setup).hash.slice(1)).get('key');
  return { ...h, capabilities, fetched, token, send: (path, body) => h.call(path, { method: 'POST', body, token }) };
}

test('editing a feed preserves its settings and expires the old headlines and documents', async t => {
  const newUrl = 'https://example.org/replacement.xml';
  const h = await fixture(t, { paths: [], fetch: async url => ({ url, status: 200, bytes: Buffer.from(
    url === FEED_URL ? feedXml(['original']) : url === newUrl ? feedXml(['replacement']) : ARTICLE_HTML),
  contentType: url.endsWith('.rss') || url.endsWith('.xml') ? 'application/rss+xml' : 'text/html' }) });
  const route = '/api/reader/news';
  const change = body => h.post(`${route}/settings`, body);
  await change({ preload: 0 });
  const { data: { feeds: [feed] } } = await change({ add: { preset: 'bloomberg' } });
  const { data: { feeds: [, other] } } = await change({ add: { url: 'https://example.org/other.xml', name: 'Other' } });
  await change({ preloadMode: { id: feed.id, value: 'open' } });
  await change({ onlyReadable: { id: feed.id, value: false } });
  const listed = () => h.get(`${route}/list?feed=${feed.id}`);
  const { data: { items: [old] } } = await listed();
  const { data: preview } = await h.post(`${route}/preview`, { feed: feed.id, item: old.key });
  assert.equal((await h.get(`/api/reader/doc?id=${preview.id}`)).status, 200);
  const changeUrl = url => change({ edit: { id: feed.id, url } });
  assert.equal((await changeUrl('https://example.org/other.xml')).status, 409);
  assert.equal((await changeUrl('http://example.org/invalid')).status, 400);
  const { status, data } = await changeUrl(`https://www.linkedin.com/safety/go?url=${encodeURIComponent(newUrl)}`);
  assert.equal(status, 200);
  assert.deepEqual(data.feeds.map(entry => entry.id), [feed.id, other.id]);
  const [edited] = data.feeds;
  assert.deepEqual([edited.url, edited.access, edited.preloadMode, edited.onlyReadable, edited.preset],
    [newUrl, 'subscription', 'open', false, undefined]);
  assert.equal((await h.get(`/api/reader/doc?id=${preview.id}`)).status, 404);
  const { data: { items } } = await listed();
  assert.equal(items.length, 1);
  assert.notEqual(items[0].key, old.key);
});

test('search and share wrappers normalize before adding or editing Reddit and private feeds', async t => {
  const h = await fixture(t, { paths: [] });
  const change = body => h.post('/api/reader/news/settings', body);
  const listing = 'https://www.reddit.com/r/fixture_garden/new/';
  const bing = `https://www.bing.com/ck/a?u=a1${Buffer.from(listing).toString('base64url')}`;
  const wrapper = `http://www.google.com/url?sa=t&source=${bing}`;
  const { data: { feeds: [feed] } } = await change({ add: { url: wrapper } });
  assert.deepEqual([feed.kind, feed.sort, feed.url], ['reddit', 'new', listing]);
  const { data: { feeds: [edited] } } = await change({ edit: { id: feed.id, url: 'fixture_seeds' } });
  assert.deepEqual([edited.id, edited.name, edited.sort, edited.url],
    [feed.id, 'r/fixture_seeds', 'new', 'https://www.reddit.com/r/fixture_seeds/new/']);
  const { data: { feeds } } = await change({ add: { kind: 'reddit-private', url: `https://l.facebook.com/l.php?u=${encodeURIComponent(PRIVATE_LINK)}` } });
  const privateId = feeds[1].id;
  const replacement = PRIVATE_LINK.replace('fixture_only_abc123', 'replacement_secret');
  const { status, data } = await change({ edit: { id: privateId, url: `https://www.google.com/url?q=${encodeURIComponent(replacement)}` } });
  assert.equal(status, 200);
  assert.deepEqual([data.feeds[1].id, data.feeds[1].kind, data.feeds[1].url], [privateId, 'reddit-private', 'https://old.reddit.com/.rss?••••••••']);
  assert.doesNotMatch(JSON.stringify(data), /replacement_secret|fixture_account/);
  assert.ok(h.fetched.every(url => /reddit\.com/.test(new URL(url).hostname)), 'only the unwrapped source is fetched');
});

test('Reddit refresh recovers a sparse Chrome listing through JSON and identifies a verification page', async t => {
  const h = await fixture(t, { paths: [] });
  const jobs = '/api/reader/browser-jobs';
  const route = '/api/reader/news';
  const poll = () => h.send(jobs, { action: 'poll-profile', profileId: PROFILE });
  const claim = async () => {
    const pending = await until(async () => (await poll()).data.pending[0]);
    return (await h.send(jobs, { action: 'claim', jobId: pending.id, profileId: PROFILE })).data.job;
  };
  const deliver = (job, url, html) => h.send('/api/reader/page', { jobId: job.id, claim: job.claim, url, html });
  await poll();
  const { data: { feeds: [feed] } } = await h.post(`${route}/settings`, { add: { url: REDDIT_LIST } });
  const compact = await claim();
  const mixedCase = compact.url.replace('fixture_garden', 'Fixture_Garden');
  const html = `<shreddit-feed>${Array.from({ length: 9 }, (_, i) => `<shreddit-post post-title="Compact ${i}"
    permalink="/r/Fixture_Garden/comments/plant${i}/"></shreddit-post>`).join('')}</shreddit-feed>`;
  assert.equal((await deliver(compact, mixedCase, html)).status, 200);
  const json = await claim();
  assert.equal(json.url, 'https://www.reddit.com/r/fixture_garden/new.json?limit=25&raw_json=1');
  const children = Array.from({ length: 26 }, (_, i) => ({ kind: 't3', data: { title: `Plant ${i}`,
    permalink: `/r/${i === 25 ? 'fictional_other' : 'fixture_garden'}/comments/plant${i}/` } }));
  assert.equal((await deliver(json, json.url, `<html><body><section><pre><code>${JSON.stringify({ kind: 'Listing', data: { children } })}</code></pre></section></body></html>`)).status, 200);
  const page = await h.get(`${route}/list?feed=${feed.id}&size=40`);
  assert.equal(page.data.total, 25);
  assert.match(page.data.items[0].title, /^Plant /);

  const { data: { feeds: [, blocked] } } = await h.post(`${route}/settings`, { add: { url: 'https://www.reddit.com/r/fixture_books/' } });
  const gate = await claim();
  assert.equal((await deliver(gate, gate.url, '<html><title>Reddit</title><form><input name="js_challenge"></form></html>')).status, 200);
  const error = await until(async () => (await h.get(route)).data.feeds.find(row => row.id === blocked.id)?.error);
  assert.equal(error, 'Reddit requires human verification');
  assert.equal((await poll()).data.pending.length, 0);
});

test('Reddit follows a redirect shell with canonical spelling and remembers it for the next refresh', async t => {
  let now = Date.now();
  const dir = tempDir(t), logs = [];
  const h = await fixture(t, { dir, paths: [], now: () => now, news: { staleMs: 1000 }, log: line => logs.push(line) });
  const jobs = '/api/reader/browser-jobs';
  const route = '/api/reader/news';
  const poll = () => h.send(jobs, { action: 'poll-profile', profileId: PROFILE });
  const grab = async () => {
    const pending = await until(async () => (await poll()).data.pending[0]);
    return (await h.send(jobs, { action: 'claim', jobId: pending.id, profileId: PROFILE })).data.job;
  };
  const deliver = (job, html) => h.send('/api/reader/page', { jobId: job.id, claim: job.claim, url: job.url, html });
  const hint = path => `<html><body><shreddit-app user-logged-in="true"><div id="canonical-url-updater" value="${path}"
    actioned></div><div id="shreddit-redirect" actioned></div></shreddit-app></body></html>`;
  assert.equal(parseRedditListing(hint('/r/Fixture_Garden/hot/'), { feedUrl: REDDIT_LIST }), null, 'the hint must preserve sort');
  assert.equal(parseRedditListing(hint('/r/another_fixture/new/'), { feedUrl: REDDIT_LIST }), null, 'the hint must preserve community');
  assert.equal(parseRedditListing(hint('https://example.org/r/Fixture_Garden/new/'), { feedUrl: REDDIT_LIST }), null);

  await poll();
  const { data: { feeds: [feed] } } = await h.post(`${route}/settings`, { add: { url: REDDIT_LIST } });
  const lower = await grab();
  assert.equal(lower.url, `${REDDIT_LIST}?feedViewType=compactView`);
  assert.equal((await deliver(lower, hint('/r/Fixture_Garden/new/'))).status, 200);
  const canonical = await grab();
  assert.equal(canonical.url, lower.url.replace('fixture_garden', 'Fixture_Garden'));
  assert.equal((await deliver(canonical, JSON.stringify(REDDIT_LISTING))).status, 200);
  assert.equal((await h.get(`${route}/list?feed=${feed.id}`)).data.total, 3);
  const saved = readNews(JSON.parse(await readFile(join(dir, 'settings.json'), 'utf8')).news).feeds[0];
  assert.deepEqual([saved.url, saved.canonicalSubreddit, saved.name], [REDDIT_LIST, 'Fixture_Garden', 'r/Fixture_Garden']);
  assert.ok(logs.some(line => line.includes('listing=canonical-redirect')));

  now += 2000;
  await h.get(`${route}/list?feed=${feed.id}`);
  const refreshed = await grab();
  assert.equal(refreshed.url, canonical.url);
  assert.equal((await deliver(refreshed, JSON.stringify(REDDIT_LISTING))).status, 200);
});

test('Reddit lists standalone post titles and reports network denial separately from the upload status', async t => {
  const logs = [];
  const h = await fixture(t, { paths: [], log: line => logs.push(line) });
  const jobs = '/api/reader/browser-jobs';
  const route = '/api/reader/news';
  const poll = () => h.send(jobs, { action: 'poll-profile', profileId: PROFILE });
  const deliver = async html => {
    const pending = await until(async () => (await poll()).data.pending[0]);
    const { job } = (await h.send(jobs, { action: 'claim', jobId: pending.id, profileId: PROFILE })).data;
    const page = await h.send('/api/reader/page', { jobId: job.id, claim: job.claim, url: job.url, html });
    assert.equal(page.status, 200);
  };
  const denied = "<html><body><div><div class='font-bold'>You've been blocked by network security.</div><a href='https://support.reddithelp.com/hc/en-us/requests/new'>Support</a></div></body></html>";
  await poll();
  const { data: { feeds: [feed] } } = await h.post(`${route}/settings`, { add: { url: REDDIT_LIST } });
  await deliver(denied);
  await deliver(denied);
  const titles = `<html><body><main><h3><a href="${REDDIT_POST}">Garden notes</a></h3>
    <a data-testid="post-title" href="${REDDIT_POST}">Duplicate</a>
    <aside><h2><a href="/r/fixture_garden/comments/notice/">Sidebar</a></h2></aside>
    <a slot="title" href="/r/fixture_books/comments/other/">Other community</a>
    <a href="/r/fixture_garden/comments/thread/">Generic content link</a></main></body></html>`;
  await deliver(titles);
  const list = (await h.get(`${route}/list?feed=${feed.id}`)).data;
  assert.deepEqual(list.items.map(item => item.title), ['Garden notes']);
  assert.ok(logs.some(line => /listing=denied articles=0/.test(line)));

  const { data: { feeds: [, blocked] } } = await h.post(`${route}/settings`, { add: { url: 'https://www.reddit.com/r/fixture_books/' } });
  await deliver(denied);
  await deliver(denied);
  await deliver(denied);
  const error = await until(async () => (await h.get(route)).data.feeds.find(row => row.id === blocked.id)?.error);
  assert.equal(error, 'Reddit blocked this browser request');
});

test('public Reddit direct fetch permits canonical spelling redirects only for the same listing', async t => {
  const h = await fixture(t, { paths: [], fetch: async (url, options) => {
    const canonical = url.replace('fixture_garden', 'Fixture_Garden');
    assert.equal(options.follow(canonical), true);
    assert.equal(options.follow(canonical.replace('/new/', '/hot/')), false);
    assert.equal(options.follow(canonical.replace('Fixture_Garden', 'fixture_books')), false);
    assert.equal(options.follow(canonical.replace('www.reddit.com', 'example.org')), false);
    return { url: canonical, status: 200, bytes: Buffer.from(JSON.stringify(REDDIT_LISTING)) };
  } });
  const route = '/api/reader/news';
  const { data: { feeds: [feed] } } = await h.post(`${route}/settings`, { add: { url: REDDIT_LIST } });
  assert.equal((await h.get(`${route}/list?feed=${feed.id}`)).data.total, 3);
});

test('one-tap Chrome add shares list validation and reports grants from any current profile', async t => {
  const h = await fixture(t, { paths: [] });
  const settings = '/api/reader/settings';
  const route = '/api/reader/news';
  await h.post(`${route}/settings`, { add: { preset: 'hockeyNews' } });
  const domains = Array.from({ length: 38 }, (_, i) => `paper${i}.example.org`);
  await h.post(settings, { browserSites: domains });
  const added = await Promise.all(['thehockeynews.com', 'example.com'].map(addBrowserSite => h.post(settings, { addBrowserSite })));
  assert.ok(added.every(result => result.status === 200));
  assert.deepEqual((await h.get(settings)).data.browserSites, [...domains, 'thehockeynews.com', 'example.com']);
  assert.equal((await h.post(settings, { addBrowserSite: 'www.thehockeynews.com' })).status, 200, 'covered by a parent even at the limit');
  assert.equal((await h.post(settings, { addBrowserSite: 'example.net' })).status, 400);
  assert.equal((await h.post(settings, { addBrowserSite: 'https://example.com' })).status, 400);
  const feed = async () => (await h.get(route)).data.feeds[0];
  assert.deepEqual([(await feed()).chrome, (await feed()).chromeGranted], [true, false]);
  const report = (profileId, sites) => h.send('/api/reader/browser-jobs', { action: 'grants', profileId, sites });
  assert.equal((await report(PROFILE, ['thehockeynews.com'])).status, 200);
  assert.equal((await report('2'.repeat(32), [])).status, 200);
  assert.equal((await feed()).chromeGranted, true);
  assert.equal((await report(PROFILE, [])).status, 200);
  assert.equal((await feed()).chromeGranted, false);
});

test('Reddit Chrome list and JSON fallback keep the post and nested replies in one document and refresh on reopen', async t => {
  const logs = [], requests = [];
  let now = Date.now();
  const h = await fixture(t, { paths: [], now: () => now, news: { staleMs: 1000 }, log: line => logs.push(line), fetch: async (url, options) => {
    requests.push({ url, options });
    if (url === LINKED_ARTICLE) return { bytes: Buffer.from(ARTICLE_HTML), contentType: 'text/html', url, status: 200 };
    throw new Error('fixture: Chrome should have read Reddit');
  } });
  const jobs = '/api/reader/browser-jobs';
  const poll = () => h.send(jobs, { action: 'poll-profile', profileId: PROFILE });
  await poll();
  const route = '/api/reader/news';
  const { data: { feeds: [feed] } } = await h.post(`${route}/settings`, { add: { kind: 'reddit', subreddit: 'https://old.reddit.com/r/Fixture_Garden/', sort: 'new' } });
  assert.deepEqual([feed.name, feed.url, feed.access, feed.preloadMode], ['r/fixture_garden', REDDIT_LIST, 'free', 'open']);
  const claim = async kind => {
    const pending = await until(async () => (await poll()).data.pending[0]);
    const { data: { job, sites } } = await h.send(jobs, { action: 'claim', jobId: pending.id, profileId: PROFILE });
    assert.equal(job.reddit, kind);
    assert.equal(job.links, true);
    assert.deepEqual(sites, ['reddit.com', 'redd.it', 'i.imgur.com']);
    return job;
  };
  const deliver = (job, data) => h.send('/api/reader/page', { jobId: job.id, claim: job.claim, url: job.url,
    html: `<html><body><pre>${JSON.stringify(data)}</pre></body></html>` });
  const listing = await claim('listing');
  assert.equal(listing.url, `${REDDIT_LIST}?feedViewType=compactView`);
  assert.equal((await deliver(listing, REDDIT_LISTING)).status, 200);
  const { data: { items } } = await h.get(`${route}/list?feed=${feed.id}`);
  assert.deepEqual(items.map(row => row.reddit), [
    { subreddit: 'Fixture_Garden', score: 25, comments: 14, image: false },
    { subreddit: 'Fixture_Garden', score: -2, comments: 0, image: false },
    { subreddit: 'Fixture_Garden', score: null, comments: null, image: true },
  ]);
  assert.ok(items.every(row => row.state === 'unopened'));
  assert.equal((await poll()).data.pending.length, 0);
  assert.deepEqual(requests, [], 'no plain Reddit attempt or article preload');
  const open = () => h.post(`${route}/open`, { feed: feed.id, item: items[0].key, labels: { moreReplies: '… {0} extra replies' } });
  const { data: opened } = await open();
  const thread = await claim('thread');
  assert.equal(thread.url, REDDIT_THREAD_URL);
  assert.equal((await deliver(thread, THREADED_FIXTURE)).status, 200);
  const read = () => until(async () => {
    const result = await h.get(`/api/reader/doc?id=${opened.id}`);
    return result.status === 200 && result.data;
  });
  const doc = await read();
  assert.equal(doc.redditThread, true);
  assert.match(doc.text, /^# Seeds for the playground\nu\/sample_grower: Good spot for our #3 bed & carrots\./);
  assert.match(doc.text, /-u\/small_pots: Small pots[\s\S]*--u\/sample_grower \{OP\}: Thanks \*for the tip\* &[\s\S]*---u\/frost_line:[\s\S]*----u\/frame_builder:[\s\S]*----u\/deep_reply:[\s\S]*----u\/deepest_reply:[\s\S]*---… 37 extra replies[\s\S]*--u\/kept_reply:[\s\S]*-u\/spring_planter:/);
  assert.doesNotMatch(doc.text, /-----u\/|Pinned rules|\[removed\]|unavailable/i);
  assert.deepEqual(requests.map(({ url }) => url).sort(), [LINKED_ARTICLE, REDDIT_THREAD_URL].sort());
  assert.equal((await open()).data.state, 'ready');
  assert.equal((await poll()).data.pending.length, 0);
  now += 1500;
  await h.get(`${route}/list?feed=${feed.id}`);
  assert.equal((await deliver(await claim('listing'), REDDIT_LISTING)).status, 200);
  await until(async () => (await h.get(route)).data.feeds[0].refreshedAt === now);
  assert.equal((await open()).data.id, opened.id);
  const updated = structuredClone(THREADED_FIXTURE);
  updated[1].data.children.at(-2).data.body = 'Now planting this weekend.';
  assert.equal((await deliver(await claim('thread'), updated)).status, 200);
  assert.match((await read()).text, /Now planting this weekend/);
  assert.equal((await h.get('/api/reader/list')).data.items.length, 0);
  assert.ok(logs.some(line => /items=3 .*via=chrome/.test(line)));
});

test('Reddit HTML fallback keeps nested replies and caps the first response at 100 rows', () => {
  const html = `<shreddit-post author="sample_grower"><div slot="text-body"><p>Original</p></div></shreddit-post>
    <shreddit-comment author="small_pots"><div slot="comment"><p>Parent &amp; friend</p></div>
      <shreddit-comment author="sample_grower"><p slot="comment-body">Nested</p></shreddit-comment>
      <shreddit-more-comments count="22"></shreddit-more-comments>
    </shreddit-comment>`;
  const parsed = parseRedditThread(html);
  assert.match(redditDocument({ title: 'HTML fixture' }, parsed), /-u\/small_pots: Parent & friend\n--u\/sample_grower \{OP\}: Nested\n--… 22 more replies/);
  const large = structuredClone(THREADED_FIXTURE);
  large[1].data.children = Array(110).fill(large[1].data.children[2]);
  assert.equal(parseRedditThread(JSON.stringify(large)).comments.length, 100);
});

test('Reddit keeps full post and comment bodies from JSON and preserves paragraph breaks and HTML line breaks', () => {
  const sample = structuredClone(THREADED_FIXTURE);
  const op = `First paragraph.\n\n${'Full post body. '.repeat(1000)}Final post words.`;
  const reply = `First reply paragraph.\n\n${'Full reply body. '.repeat(220)}Final reply words.`;
  sample[0].data.children[0].data.selftext = op;
  sample[1].data.children[0].data.body = reply;
  const details = parseRedditThread(JSON.stringify(sample));
  assert.equal(details.body, op);
  assert.equal(details.comments[0].body, reply);
  const doc = redditDocument({ title: 'Long fixture' }, details);
  assert.ok(doc.includes(op.replaceAll('\n', '\n  ')));
  assert.ok(doc.includes(reply.replaceAll('\n', '\n  ')));
  assert.match(doc, /still here\.\n\n-u\/spring_planter:/);
  const html = '<shreddit-post author="sample_grower"><div slot="text-body"><p>Line one<br>Line two</p><p>Another paragraph.</p></div></shreddit-post>';
  assert.equal(parseRedditThread(html).body, 'Line one\nLine two\n\nAnother paragraph.');
});

test('Reddit text, image and video go from unbuilt to fetching to unread to opened, surviving refresh and restart', async t => {
  const route = '/api/reader/news';
  const dir = tempDir(t);
  let now = Date.now();
  const posts = [
    { id: 'abc01', title: 'Text fixture', author: 'sample_grower', is_self: true, selftext: 'Original post' },
    { id: 'abc02', title: 'Image fixture', author: 'sample_grower', is_self: false, url: 'https://i.redd.it/fixture.png' },
    { id: 'abc03', title: 'Video fixture', author: 'sample_grower', is_self: false, is_video: true,
      secure_media: { reddit_video: { fallback_url: 'https://v.redd.it/fixture/DASH_240.mp4' } } },
  ].map(post => ({ kind: 't3', data: { ...post, subreddit: 'fixture_media', permalink: `/r/fixture_media/comments/${post.id}/` } }));
  const listingOf = children => ({ kind: 'Listing', data: { children } });
  let release;
  const options = { dir, now: () => now, news: { staleMs: 1000 }, fetch: async url => {
    const match = /\/comments\/(abc\d+)\.json/.exec(url);
    if (match) await new Promise(resolve => { release = resolve; });
    const listing = listingOf(match ? posts.filter(post => post.data.id === match[1]) : posts);
    const value = match ? [listing, listingOf([])] : listing;
    return { url, status: 200, bytes: Buffer.from(JSON.stringify(value)) };
  } };
  const h = await fixture(t, options);
  const { data: { feeds: [feed] } } = await h.post(`${route}/settings`, { add: { url: 'https://www.reddit.com/r/fixture_media/new/' } });
  const { data: { feeds: [, other] } } = await h.post(`${route}/settings`, { add: { url: 'https://www.reddit.com/r/fixture_unopened/new/' } });
  const assertUnread = async expected => {
    const { feeds, unread } = (await h.get(route)).data;
    assert.equal(feeds.find(paper => paper.id === feed.id).unread, expected);
    assert.equal(feeds.find(paper => paper.id === other.id).unread, 0);
    assert.equal(unread, feeds.reduce((sum, paper) => sum + paper.unread, 0));
  };
  const read = async bridge => (await bridge.get(`${route}/list?feed=${feed.id}`)).data.items;
  const initial = await read(h);
  assert.deepEqual(initial.map(item => [item.state, item.opened, item.id, item.reddit.image, !!item.reddit.video]),
    [['unopened', undefined, undefined, false, false], ['unopened', undefined, undefined, true, false],
      ['unopened', undefined, undefined, true, true]]);
  const opened = [];
  for (const row of initial) {
    release = undefined;
    const { data: { id } } = await h.post(`${route}/open`, { feed: feed.id, item: row.key });
    try {
      await until(() => release);
      assert.equal((await read(h)).find(item => item.key === row.key).state, 'fetching');
    } finally { release?.(); }
    const doc = await until(async () => {
      const result = await h.get(`/api/reader/doc?id=${id}`);
      return result.status === 200 && result.data;
    });
    assert.equal(doc.redditThread, true);
    assert.deepEqual((await read(h)).find(item => item.key === row.key), { ...row, state: 'ready', id });
    await assertUnread(1);
    assert.equal((await h.post('/api/reader/position', { id, position: doc.position, length: doc.text.length })).status, 200);
    assert.equal((await read(h)).find(item => item.key === row.key).opened, true);
    await assertUnread(0);
    opened.push(id);
  }
  now += 1500;
  await read(h);
  await until(async () => (await h.get(route)).data.feeds[0].refreshedAt === now);
  const expected = opened.map(id => [id, 'ready', true]);
  assert.deepEqual((await read(h)).map(row => [row.id, row.state, row.opened]), expected);
  await h.reader.close();
  const restarted = await fixture(t, { ...options, fresh: true });
  assert.deepEqual((await read(restarted)).map(row => [row.id, row.state, row.opened]), expected);
});

test('generic Reddit addresses become one canonical feed and saved share links migrate in place', async t => {
  const dir = tempDir(t);
  const savedId = 'dd00dd00dd00dd00';
  await writeFile(join(dir, 'settings.json'), JSON.stringify({ news: { feeds: [
    { id: savedId, name: 'reddit.com', url: 'https://www.reddit.com/r/fixture_garden/s/exampleCode', kind: 'page', addedAt: 100 },
  ] } }));
  const h = await fixture(t, { dir, fresh: true, start: false, fetch: async () => { throw new Error('no remote fetch needed'); } });
  const { feeds: [saved] } = (await h.get('/api/reader/news')).data;
  assert.deepEqual([saved.id, saved.name, saved.url, saved.kind, saved.chrome],
    [savedId, 'r/fixture_garden', 'https://www.reddit.com/r/fixture_garden/hot/', 'reddit', true]);
  const settings = (await h.get('/api/reader/settings')).data;
  assert.deepEqual(settings.browserSites, []);
  const route = '/api/reader/news/settings';
  assert.equal((await h.post(route, { add: { url: 'reddit.com/r/Fixture_Garden' } })).status, 409);
  const share = await h.post(route, { add: { url: 'https://www.reddit.com/r/fixture_books/s/inventedCode?ref=example', kind: 'page', name: 'Books' } });
  assert.equal(share.status, 200);
  const added = share.data.feeds.find(feed => feed.name === 'Books');
  assert.deepEqual([added.url, added.kind, added.access, added.preloadMode, added.chrome],
    ['https://www.reddit.com/r/fixture_books/hot/', 'reddit', 'free', 'open', true]);
  const sorted = await h.post(route, { add: { url: 'reddit.com/r/fixture_books/new/' } });
  assert.deepEqual(sorted.data.feeds.map(feed => feed.sort), ['hot', 'hot', 'new']);
  assert.doesNotMatch(await readFile(join(dir, 'settings.json'), 'utf8'), /inventedCode|exampleCode/);
});

test('a Reddit gallery reuses the picture renderer, with a Chrome asset job after a plain refusal', async t => {
  const first = 'https://media.redd.it/v1/fixture-image';
  const second = 'https://i.imgur.com/Fixture.gif';
  const bitmap = await sharp({ create: { width: 32, height: 24, channels: 3, background: '#9aaf39' } }).png().toBuffer();
  const imaging = createImaging({ codec: { decode: async bytes => {
    const { data, info } = await sharp(bytes).greyscale().raw().toBuffer({ resolveWithObject: true });
    return { width: info.width, height: info.height, pixels: data };
  } }, prefetch: false });
  const listing = { kind: 'Listing', data: { children: [{ kind: 't3', data: { title: 'Fixture planting gallery',
    subreddit: 'fixture_garden', permalink: REDDIT_POST, is_gallery: true,
    gallery_data: { items: [{ media_id: 'first' }, { media_id: 'second' }] },
    media_metadata: { first: { s: { u: first } }, second: { s: { gif: second } } }, score: 18, num_comments: 1 } }] } };
  const asked = [];
  const h = await fixture(t, { imaging, fetch: async url => {
    asked.push(url);
    if (url === second) throw Object.assign(new Error('remote-failed'), { status: 403 });
    const bytes = url === first ? bitmap : Buffer.from(JSON.stringify(url.includes('/comments/') ? [listing, { data: { children: [] } }] : listing));
    return { bytes, url, status: 200 };
  } });
  const route = '/api/reader/news';
  const { feeds: [feed] } = (await h.post(`${route}/settings`, { add: { url: 'https://www.reddit.com/r/fixture_garden' } })).data;
  const { items: [post] } = (await h.get(`${route}/list?feed=${feed.id}`)).data;
  assert.equal(post.reddit.image, true);
  assert.equal(Object.hasOwn(post.reddit, 'media'), false);
  const { id } = (await h.post(`${route}/open`, { feed: feed.id, item: post.key, labels: { video: 'moving image' } })).data;
  const doc = await until(async () => {
    const result = await h.get(`/api/reader/doc?id=${id}`);
    return result.status === 200 && result.data;
  });
  assert.equal(doc.redditImages, 2);
  assert.match(doc.text, /\[Image 1\]\n\[Image 2 · moving image\]/);
  assert.ok(!asked.includes(first) && !asked.includes(second), 'opening the text leaves pictures on demand');
  const picture = await h.post(`${route}/image`, { id, index: 1 });
  assert.equal(picture.status, 200);
  assert.equal(Buffer.from(picture.data.data, 'base64').length, 576 * 288 / 2);
  assert.equal((await h.post(`${route}/image`, { id, index: 3 })).status, 404);
  const jobs = '/api/reader/browser-jobs';
  const poll = () => h.send(jobs, { action: 'poll-profile', profileId: PROFILE });
  await poll();
  const fallback = h.post(`${route}/image`, { id, index: 2 });
  const pending = await until(async () => (await poll()).data.pending[0]);
  const { job } = (await h.send(jobs, { action: 'claim', profileId: PROFILE, jobId: pending.id })).data;
  assert.equal(job.reddit, 'media');
  assert.equal(job.url, second);
  assert.equal((await h.send('/api/reader/page', { jobId: job.id, claim: job.claim, url: second, type: 'image/png', data: bitmap.toString('base64') })).status, 200);
  assert.equal((await fallback).status, 200);
  assert.deepEqual(asked.filter(url => [first, second].includes(url)), [first, second]);
});

test('private Reddit Atom link is write-only, stays in settings and is fetched once without redirects', async t => {
  const dir = tempDir(t), logs = [], requests = [];
  const h = await fixture(t, { dir, paths: [], log: line => logs.push(line), fetch: async (url, options) => {
    requests.push({ url, options });
    return { bytes: Buffer.from(url === PRIVATE_LINK ? REDDIT_ATOM : JSON.stringify(REDDIT_THREAD)), url, status: 200 };
  } });
  const route = '/api/reader/news';
  assert.equal((await h.post(`${route}/settings`, { add: { url: PRIVATE_LINK } })).status, 400);
  assert.equal((await h.post(`${route}/settings`, { add: { kind: 'reddit-private', url: PRIVATE_LINK.replace('old.reddit.com', 'reddit.example.test') } })).status, 400);
  assert.equal((await h.post(`${route}/settings`, { add: { kind: 'reddit-private', url: PRIVATE_LINK.replace('/.rss', '/message/inbox/.rss') } })).status, 400);
  const { data: { feeds: [feed] } } = await h.post(`${route}/settings`, { add: { kind: 'reddit-private', url: PRIVATE_LINK } });
  assert.equal(feed.kind, 'reddit-private');
  assert.match(feed.url, /•{8}$/);
  const list = await h.get(`${route}/list?feed=${feed.id}`);
  assert.equal(list.data.items[0].title, 'Seeds & soils');
  assert.equal(list.data.items[0].reddit.score, null);
  assert.equal((await h.get(`${route}/list?feed=${feed.id}`)).status, 200);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, PRIVATE_LINK);
  assert.equal(requests[0].options.redirects, 0);
  assert.match(requests[0].options.headers['user-agent'], /HUD Desk/);
  // The listing can be served from memory while its atomic state write is still running.
  const newsState = await until(() => readFile(join(dir, 'news.json'), 'utf8').catch(error => {
    if (error.code === 'ENOENT') return null;
    throw error;
  }));
  assert.doesNotMatch(JSON.stringify([list.data, await h.get(route), logs, newsState]), /fixture_only_abc123|fixture_account/);
  assert.match(await readFile(join(dir, 'settings.json'), 'utf8'), /fixture_only_abc123/);
  const reopened = await fixture(t, { dir, fresh: true, start: false });
  assert.equal((await reopened.get(route)).data.feeds[0].url, feed.url);
});

test('a private Reddit 404 reports the retired feed and keeps the exact query order on the requested host', async t => {
  const url = 'https://old.reddit.com/.rss?user=fixture_account&feed=fixture_only_abc123';
  const requests = [];
  const h = await fixture(t, { fetch: async (address, options) => {
    requests.push({ address, redirects: options.redirects });
    throw Object.assign(new Error('remote-failed'), { status: 404 });
  } });
  const route = '/api/reader/news';
  const { feeds: [feed] } = (await h.post(`${route}/settings`, { add: { kind: 'reddit-private', url } })).data;
  assert.equal(feed.url, 'https://old.reddit.com/.rss?••••••••');
  assert.equal((await h.get(`${route}/list?feed=${feed.id}`)).data.error, 'reddit-private-retired');
  assert.deepEqual(requests, [{ address: url, redirects: 0 }]);
  assert.equal((await h.get(route)).data.feeds[0].error, 'reddit-private-retired');
});

test('fresh News is seeded once on disk, and removing every starter survives reopening the Reader', async t => {
  const dir = tempDir(t);
  const h = await fixture(t, { dir, fresh: true, start: false });
  assert.equal(h.capabilities.readerNews, 4, 'the first capabilities read waits for the initial configuration');
  const route = '/api/reader/news';
  const initial = (await h.get(route)).data;
  assert.deepEqual(initial.feeds.map(feed => feed.preset), ['bbc', 'cbc', 'guardian', 'cnn']);
  assert.equal(initial.canAddFreePapers, false);
  const disk = async () => JSON.parse(await readFile(join(dir, 'settings.json'), 'utf8')).news;
  assert.equal((await disk()).starterSeeded, true);
  assert.deepEqual((await disk()).feeds.map(feed => feed.id), initial.feeds.map(feed => feed.id));
  for (const { id } of initial.feeds) assert.equal((await h.post(`${route}/settings`, { remove: id })).status, 200);
  assert.deepEqual(await disk(), { feeds: [], preload: 10, starterSeeded: true });
  const reopened = await fixture(t, { dir, fresh: true, start: false });
  assert.equal(reopened.capabilities.readerNews, 0);
  assert.deepEqual((await reopened.get(route)).data.feeds, []);
  assert.equal((await reopened.get(route)).data.canAddFreePapers, true);
});

test('News moves swap same-tab slots, accept a boundary move, and persist the shared order', async t => {
  const dir = tempDir(t);
  const h = await fixture(t, { dir, paths: [] });
  const route = '/api/reader/news/settings';
  const presets = ['bbc', 'wapo', 'cbc', 'economist', 'guardian'];
  for (const preset of presets) assert.equal((await h.post(route, { add: { preset } })).status, 200, preset);
  const saved = (await h.get('/api/reader/news')).data;
  assert.equal(saved.canMoveFeeds, true);
  const [bbc, wapo, cbc, economist, guardian] = saved.feeds.map(feed => feed.id);
  const move = async (id, direction) => {
    const result = await h.post(route, { move: { id, direction } });
    assert.equal(result.status, 200);
    return result.data.feeds.map(feed => feed.id);
  };
  assert.deepEqual(await move(bbc, 'up'), [bbc, wapo, cbc, economist, guardian]);
  assert.deepEqual(await move(cbc, 'up'), [cbc, wapo, bbc, economist, guardian]);
  assert.deepEqual(await move(wapo, 'down'), [cbc, economist, bbc, wapo, guardian]);
  assert.deepEqual(await move(bbc, 'down'), [cbc, economist, guardian, wapo, bbc]);
  assert.deepEqual(await move(wapo, 'down'), [cbc, economist, guardian, wapo, bbc]);
  assert.equal((await h.post(route, { move: { id: bbc, direction: 'sideways' } })).status, 400);
  assert.equal((await h.post(route, { move: { id: 'f'.repeat(16), direction: 'up' } })).status, 404);
  const reopened = await fixture(t, { dir, fresh: true, start: false });
  assert.deepEqual((await reopened.get('/api/reader/news')).data.feeds.map(feed => feed.id), [cbc, economist, guardian, wapo, bbc]);
});

test('News through the routes: the preset, the headline list, an open, and no News article in the main Reader list', async t => {
  const h = await fixture(t, { paths: ['news/articles/a', 'news/videos/skipped', 'news/articles/b', 'news/articles/c'] });
  assert.equal((await h.get('/api/capabilities')).data.readerNews, 0);
  assert.deepEqual(h.fetched, [], 'no feed: no request');
  const set = (await h.post('/api/reader/news/settings', { add: { preset: 'bloomberg' }, })).data;
  assert.equal(set.feeds.length, 1);
  assert.equal((await h.post('/api/reader/news/settings', { preload: 2 })).data.preload, 2);
  assert.equal((await h.get('/api/capabilities')).data.readerNews, 1);
  const feed = set.feeds[0].id;
  const list = async () => (await h.get(`/api/reader/news/list?feed=${feed}&size=8`)).data;
  await until(async () => (await list()).items.filter(entry => entry.state === 'ready').length === 2);
  const shown = await list();
  assert.deepEqual(shown.items.map(entry => entry.title), ['Headline 1', 'Headline 3', 'Headline 4'], 'the video is skipped, the feed order kept');
  assert.deepEqual(shown.items.map(entry => entry.state), ['ready', 'ready', 'new']);
  assert.deepEqual((await h.get('/api/reader/list')).data.items, [], 'News articles are not in the main Reader list');
  assert.equal((await h.get('/api/reader/list')).data.unread, 0);
  assert.equal((await h.get('/api/reader/search?q=Tidal')).data.hits?.length ?? 0, 0);
  const opened = (await h.post('/api/reader/news/open', { feed, item: shown.items[2].key })).data;
  assert.equal(opened.ok, true);
  await until(async () => (await h.get(`/api/reader/item?id=${opened.id}`)).data.item.status === 'ready');
  const doc = (await h.get(`/api/reader/doc?id=${opened.id}`)).data;
  assert.ok(JSON.stringify(doc).includes('Tidal') || doc.ok, 'the article opens through the normal document route');
  // A link the user shares for a News article takes it into the main list.
  const shared = (await h.post('/api/reader/add', { url: 'https://news.example.test/news/articles/a' })).data;
  const mine = (await h.get('/api/reader/list')).data.items;
  assert.deepEqual(mine.map(entry => entry.id), [shared.id]);
  // The status line of the phone.
  const status = (await h.get('/api/reader/news')).data.feeds[0];
  assert.deepEqual([status.items, status.error], [3, '']);
  // A preview for an article that could not be fetched.
  const preview = (await h.post('/api/reader/news/preview', { feed, item: shown.items[0].key, label: 'Preview' })).data;
  assert.equal(preview.ok, true);
  assert.equal((await h.get(`/api/reader/item?id=${preview.id}`)).data.item.title, 'Preview: Headline 1');
  assert.equal((await h.get('/api/reader/list')).data.items.length, 1, 'a preview is a News document too');
  assert.equal((await h.post('/api/reader/news/open', { feed: 'f'.repeat(16), item: shown.items[0].key })).status, 404);
  assert.equal((await h.get('/api/reader/news/list?feed=bad')).status, 404);
});

test('headline views sort or filter the entire feed before slicing pages', async t => {
  const route = '/api/reader/news';
  const paths = ['news/articles/a', 'news/articles/b', 'news/articles/c'];
  const dates = ['Tue, 08 Dec 2026 00:00:00 GMT', 'Fri, 11 Dec 2026 00:00:00 GMT', 'Thu, 10 Dec 2026 00:00:00 GMT'];
  let i = 0;
  const xml = feedXml(paths).replace(/<\/item>/g, () => `<pubDate>${dates[i++]}</pubDate></item>`);
  const h = await fixture(t, { fetch: async url => ({ url, status: 200, bytes: Buffer.from(url === FEED_URL ? xml : ARTICLE_HTML),
    contentType: url === FEED_URL ? 'application/rss+xml' : 'text/html' }) });
  await h.post(`${route}/settings`, { preload: 0 });
  const { data: { feeds: [feed] } } = await h.post(`${route}/settings`, { add: { preset: 'bloomberg' } });
  const list = async (query = '') => (await h.get(`${route}/list?feed=${feed.id}${query}`)).data;
  const source = await list();
  for (const item of source.items.slice(0, 2)) assert.equal((await h.post(`${route}/open`, { feed: feed.id, item: item.key })).status, 200);
  const { items } = await until(async () => {
    const result = await list();
    return result.items.filter(item => item.state === 'ready').length === 2 && result;
  });
  const doc = (await h.get(`/api/reader/doc?id=${items[0].id}`)).data;
  assert.equal(items[0].state, 'ready');
  await h.post('/api/reader/position', { id: items[0].id, position: 0, length: doc.text.length });
  const first = await list('&sort=unread&size=1');
  assert.equal(first.items[0].key, items[1].key);
  assert.equal(first.viewApplied, true);
  assert.equal(first.hasMore, true);
  assert.equal((await list('&filter=unread')).total, 1);
  assert.equal((await list('&filter=ready')).total, 2);
  assert.equal((await list('&sort=newest&page=1&size=1')).items[0].key, items[2].key);
  assert.equal((await h.get(`${route}/list?feed=${feed.id}&sort=invalid`)).status, 400);
});

test('News refetch uses Chrome for the selected headline, then updates the same record from fetching to ready', async t => {
  const h = await fixture(t, { paths: ['news/articles/a', 'news/articles/b'] });
  await h.post('/api/reader/news/settings', { preload: 0 });
  await h.post('/api/reader/settings', { browserSites: ['example.test'] });
  await h.send('/api/reader/browser-jobs', { action: 'poll-profile', profileId: PROFILE });
  const { feeds: [source] } = (await h.post('/api/reader/news/settings', {
    add: { url: FEED_URL, name: 'Wire' },
  })).data;
  const feed = source.id;
  await h.post('/api/reader/news/settings', { preloadMode: { id: feed, value: 'open' } });
  const list = async () => (await h.get(`/api/reader/news/list?feed=${feed}`)).data.items;
  const [first, second] = await list();
  const sendAgain = () => h.post('/api/reader/news/refetch', { feed, item: first.key });
  const claim = async () => {
    const { pending } = (await h.send('/api/reader/browser-jobs', { action: 'poll-profile', profileId: PROFILE })).data;
    assert.equal(pending.length, 1);
    return (await h.send('/api/reader/browser-jobs', { action: 'claim', jobId: pending[0].id, profileId: PROFILE })).data.job;
  };
  const complete = async title => {
    const job = await claim();
    assert.equal(job.url, 'https://news.example.test/news/articles/a');
    const result = await h.send('/api/reader/page', { jobId: job.id, claim: job.claim, url: job.url,
      title, html: ARTICLE_HTML, diagnostics: true });
    assert.deepEqual([result.data.verdict.outcome, result.data.verdict.code], ['full', 'article-extracted']);
    await until(async () => (await list())[0]?.state === 'ready');
  };
  const added = (await sendAgain()).data;
  assert.equal(added.state, 'fetching');
  assert.deepEqual((await list()).map(row => row.state), ['fetching', 'unopened']);
  assert.equal((await sendAgain()).data.id, added.id, 'a repeat joins the pending fetch');
  await complete('Synthetic article');
  assert.equal((await sendAgain()).data.id, added.id, 'a ready article is explicitly queued again in place');
  assert.equal((await list())[0].state, 'fetching');
  await complete('Synthetic update');
  assert.ok(!h.fetched.some(url => url.endsWith('/a') || url.endsWith('/b')), 'the selected article used Chrome both times');

  const body = { feed, item: second.key };
  assert.equal((await h.post('/api/reader/news/dismiss', body)).data.ok, true);
  await h.reader.news.refresh(feed);
  assert.deepEqual((await list()).map(row => row.key), [first.key], 'dismissal survives the same headline returning in RSS');
  assert.equal((await h.post('/api/reader/news/refetch', body)).status, 404);

  const route = '/api/reader/browser-diagnostics';
  assert.equal((await h.call(route, { host: 'other.example.test' })).status, 403);
  assert.equal((await h.call(route, { token: h.token })).status, 401);
  assert.equal((await h.post(route, {})).status, 404);
  const { entries } = (await h.get(route)).data;
  assert.deepEqual(entries.map(row => row.code), ['article-extracted', 'article-extracted']);
  assert.ok(entries.every(row => row.profile === PROFILE.slice(0, 6) && Number.isInteger(row.parseMs)));
  assert.doesNotMatch(JSON.stringify(entries), /Synthetic|Tidal|https:\/\/|1111111111111111/);
});

test('a teaser from the PC\'s Chrome hides the item (subscriber only); the Reader keeps the other articles', async t => {
  const html = await readFile(TEASER, 'utf8');
  let now = 0;
  const h = await fixture(t, { paths: ['news/articles/a'], html, now: () => now, browserDeadlineMs: 1500 });
  await h.post('/api/reader/settings', { browserSites: ['example.test'] });
  await h.send('/api/reader/browser-jobs', { action: 'poll-profile', profileId: PROFILE });
  const set = (await h.post('/api/reader/news/settings', { add: { preset: 'bloomberg' } })).data;
  const feed = set.feeds[0].id;
  const job = await until(async () => {
    const [pending] = (await h.send('/api/reader/browser-jobs', { action: 'poll-profile', profileId: PROFILE })).data.pending;
    return pending ? (await h.send('/api/reader/browser-jobs', { action: 'claim', jobId: pending.id, profileId: PROFILE })).data.job : null;
  });
  assert.equal((await h.send('/api/reader/page', { jobId: job.id, claim: job.claim, url: job.url, html })).data.teaser, true);
  await until(async () => {
    now += 2000;
    await h.send('/api/reader/browser-jobs', { action: 'poll-profile', profileId: PROFILE });
    return (await h.get('/api/reader/news')).data.feeds[0].subscriber === 1;
  });
  const list = (await h.get(`/api/reader/news/list?feed=${feed}`)).data;
  // No readable article at all (2026-12-07): the headline stays as a summary row instead of an empty list.
  assert.deepEqual(list.items.map(entry => entry.state), ['summary'], 'no readable article: the headline with its summary');
  await h.post('/api/reader/news/settings', { onlyReadable: { id: feed, value: false } });
  assert.deepEqual((await h.get(`/api/reader/news/list?feed=${feed}`)).data.items.map(entry => entry.state), ['summary'], 'switch off, still no readable article: the summary row');
});

test('a page feed is read through a Chrome job that makes no Reader record', async t => {
  const pageHtml = `<!doctype html><html><body>
    <a href="https://news.example.test/2026/12/07/world/first-story">First story from the harbour board</a>
    <a href="https://news.example.test/world/">World</a>
    <a href="https://news.example.test/2026/12/07/us/second-story">Second story on the winter ferry</a>
    </body></html>`;
  const logs = [];
  const h = await fixture(t, { paths: [], log: line => logs.push(line), fetch: async url => {
    if (url === 'https://news.example.test/') return { bytes: Buffer.from(pageHtml), contentType: 'text/html', url, status: 200 };
    if (url.startsWith('https://archive.org/')) throw Object.assign(new Error('remote-failed'), { status: 404 });
    return { bytes: Buffer.from(ARTICLE_HTML), contentType: 'text/html', url, status: 200 };
  } });
  await h.post('/api/reader/settings', { browserSites: ['example.test'] });
  await h.send('/api/reader/browser-jobs', { action: 'poll-profile', profileId: PROFILE });
  const set = (await h.post('/api/reader/news/settings', { add: { url: 'https://news.example.test/', name: 'Example front', kind: 'page' } })).data;
  assert.equal(set.feeds[0].kind, 'page');
  const job = await until(async () => {
    const [pending] = (await h.send('/api/reader/browser-jobs', { action: 'poll-profile', profileId: PROFILE })).data.pending;
    return pending ? (await h.send('/api/reader/browser-jobs', { action: 'claim', jobId: pending.id, profileId: PROFILE })).data.job : null;
  });
  assert.equal(job.url, 'https://news.example.test/');
  assert.equal(job.links, true);
  assert.equal((await h.send('/api/reader/page', {
    jobId: job.id, claim: job.claim, url: job.url, html: pageHtml, linkCount: 3, linksGrew: true,
  })).data.ok, true);
  assert.ok(logs.some(line => /browser job id=\S+ links profile=\S+ links=3 scrolled=yes articles=2/.test(line)),
    logs.filter(line => /browser job/.test(line)).join('\n'));
  const feed = set.feeds[0].id;
  await until(async () => (await h.get(`/api/reader/news/list?feed=${feed}`)).data.total === 2);
  const list = (await h.get(`/api/reader/news/list?feed=${feed}`)).data;
  assert.deepEqual(list.items.map(entry => entry.title), ['First story from the harbour board', 'Second story on the winter ferry']);
  assert.deepEqual((await h.get('/api/reader/list')).data.items, [], 'the front page is not a Reader document');
  assert.ok(logs.some(line => /news feed=\S+ http=200 items=2 .* via=chrome/.test(line)), logs.join('\n'));
});
