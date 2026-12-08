// The website's demo article (site/demo/is-there-a-santa-claus.html, 2026-12-08): the page Eugene shares to HUD Desk from
// Android and from desktop Chrome for the store pictures. This runs the bridge's own page reading on that file, both ways it
// arrives (a shared link the bridge fetches, and a page the bookmark or the extension posts), and checks the Reader holds the
// whole 1897 editorial, headlined, ready, and not a teaser. Synthetic: the fetch is a stub; no site request is made.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assertPublicUrl } from '../bridge/remote-image.mjs';
import { PRIVATE_HOST, noEngines, serve, tempDir } from './reader-helpers.mjs';

const ORIGIN = `https://${PRIVATE_HOST}:8443`;
const PAGE_URL = 'https://eugene8080.github.io/hud-desk/demo/is-there-a-santa-claus.html';
const HTML = readFileSync(new URL('../site/demo/is-there-a-santa-claus.html', import.meta.url), 'utf8');
const FIXTURE = readFileSync(new URL('../scripts/store-fixture-santa.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const lookup = async () => [{ address: '185.199.108.153', family: 4 }];
// The editorial's paragraphs as the fixture (the store pictures) holds them: no title, no source line, no '>' marks.
const paragraphs = FIXTURE.split('\n\n').slice(2).join('\n\n').split('\n').map(line => line.replace(/^>\s?/, '').trim()).filter(Boolean);
const normal = text => text.replace(/\s+/g, ' ').trim();

async function bridge(t) {
  const dir = tempDir(t);
  const served = await serve(t, { readerOptions: { dir, engines: noEngines, log: () => {}, archivePolls: [0], sleep: async () => {},
    checkPublic: url => assertPublicUrl(url, { lookup }),
    fetch: async url => {
      if (url === PAGE_URL) return { bytes: Buffer.from(HTML), contentType: 'text/html; charset=utf-8', url, status: 200 };
      throw Object.assign(new Error('remote-failed'), { status: 404 });
    } } });
  const answer = (await served.call(`/api/reader/bookmarklet?origin=${encodeURIComponent(ORIGIN)}&lang=en`)).data;
  const key = /#key=([A-Za-z0-9_-]{32})$/.exec(answer.setup ?? '')?.[1];
  return { ...served, key };
}
const list = async call => (await call('/api/reader/list?page=0')).data.items;

function assertWholeArticle(item, text) {
  assert.deepEqual([item.status, item.title, item.error], ['ready', 'Is There a Santa Claus?', undefined]);
  assert.match(text, /^# Is There a Santa Claus\?\n/);
  const body = normal(text);
  for (const paragraph of paragraphs) assert(body.includes(normal(paragraph)), `the Reader text holds: ${paragraph.slice(0, 50)}`);
  assert(body.includes('Yes, Virginia, there is a Santa Claus.'));
  assert(body.endsWith('childhood.') || body.includes('make glad the heart of childhood.'), 'the last sentence is there');
  assert(text.length > 2400, `a whole article, not a teaser (${text.length} characters)`);
}

test('the demo page carries what a reader and a crawler need: title, one article, the byline, NewsArticle data, the note', () => {
  assert.match(HTML, /<title>Is There a Santa Claus\?<\/title>/);
  assert.match(HTML, /<meta property="og:title" content="Is There a Santa Claus\?">/);
  assert.equal(HTML.split('<article>').length - 1, 1);
  assert.match(HTML, /<article>\s*<h1>Is There a Santa Claus\?<\/h1>/);
  assert(HTML.includes('The Sun, New York, 21 September 1897. Public domain.'));
  assert(HTML.includes('A demo page for HUD Desk: share this page to HUD Desk from Android or Chrome.'));
  const ld = JSON.parse(/<script type="application\/ld\+json">([^]*?)<\/script>/.exec(HTML)[1]);
  assert.deepEqual([ld['@type'], ld.headline, ld.datePublished, ld.isAccessibleForFree], ['NewsArticle', 'Is There a Santa Claus?', '1897-09-21', true]);
});

test('a link shared from Android or the extension: the bridge fetches the demo page and the Reader holds the whole editorial', async t => {
  const h = await bridge(t);
  const sent = await h.call('/api/reader/link', { method: 'POST', body: { url: PAGE_URL, wait: true }, token: h.key });
  assert.equal(sent.status, 200);
  assert.equal(sent.data.status, 'ready', 'the share page says ready');
  await h.reader.idle();
  const [item] = await list(h.call);
  assert.equal(item.engine, 'readability');
  assertWholeArticle(item, (await h.call(`/api/reader/doc?id=${item.id}`)).data.text);
});

test('a page sent by the bookmark or the extension: the browser\'s HTML gives the same whole article', async t => {
  const h = await bridge(t);
  const sent = await h.call('/api/reader/page', { method: 'POST', body: { url: PAGE_URL, title: 'Is There a Santa Claus?', html: HTML }, token: h.key });
  assert.equal(sent.status, 200);
  assert.equal(sent.data.title, 'Is There a Santa Claus?');
  const [item] = await list(h.call);
  assert.equal(item.engine, 'browser');
  assertWholeArticle(item, (await h.call(`/api/reader/doc?id=${item.id}`)).data.text);
});
