// HUD Desk Reader: News feeds (2026-12-07, worker news-feed).
// Eugene: Even's news widget shows short previews; he wants full-length articles from his subscriptions, preloaded, in a
// scrollable and selectable list on the glasses. An Even Widget cannot scroll or select, so the list lives in the Reader.
//
// What this module does (the article fetch itself is NOT here: it is the Reader's link path, bridge/reader.mjs linkIn,
// which asks the PC's Chrome first for a listed site, then the bridge's own fetch, the Wayback copy and the paywall
// rules; this module only decides WHICH links to fetch, WHEN, and keeps the list):
// - settings.json `news`: { feeds: [{ id, name, url, addedAt, preset?, kind?, onlyReadable, access?, allowance? }], preload }.
//   A fresh News configuration starts with four free papers. With no feeds this module makes no requests. `kind` is 'rss' or 'page' (absent = 'rss'): a
//   page feed's URL is a site's home page; its article links are taken in document order (at most 40). Reddit feeds
//   use the selected subreddit listing or a private front-page RSS address, and open posts on demand.
// - Access type (2026-12-07): 'subscription' | 'metered' | 'free-stories' | 'free'. Presets carry a default (unverified);
//   the user can change it on the phone. Metered: used/total per site per UTC month (a site meter on the page wins).
// - A feed is read at start, every 30 minutes, and when a News list is opened and the last try is older than 5 minutes.
//   RSS/Atom: the bridge's public fetch (https only, 2 MB, 5 redirects). A page feed: the PC's Chrome when the site is on
//   'Fetch through the PC's Chrome' (one Chrome page load per refresh; the HTML is read for links, no Reader document),
//   else the bridge's own fetch. Items keep the FEED'S ORDER (a front page is not time order).
// - Preload: `preload` (default 10) READABLE articles are kept ready per feed. Items are fetched in feed order, one at
//   a time with a pause between fetches (a reading pace; Chrome never opens ten tabs at once), until that many are
//   ready or the items run out, at most 100 fetches per feed per UTC day. A teaser does not count as readable.
// - 'Only articles I can read' (on by default): an item whose copy from the PC's Chrome is a teaser is hidden from the
//   headline list (subscriber only for this login). It is tried once more when it is still in the feed after 24 h.
//   A teaser from the bridge's own fetch (Chrome away, site not on the Chrome list) is not 'subscriber only': it stays
//   listed with its reason.
// - The articles are ordinary link records of the Reader (source 'link', `news: <feed id>`), kept out of the main
//   Reader list, search and unread count; they live in the Reader's own docs folder (bridge local state), never in the
//   Reader folder or a library folder. An item that left the feed is removed with its files 48 h after it was last
//   seen; only records carrying `news` are ever removed here.
// Logs carry feed ids, record ids, counts, statuses and times; never a title, a link or a feed address.
import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { DOMParser, parseHTML } from 'linkedom';
import { hasRedditFeedKey, parseRedditListing, privateRedditFeed, REDDIT_AGENT, redditListingMatches,
  subredditFeed } from './reader-reddit.mjs';

export const MAX_FEEDS = 30;
export const DEFAULT_PRELOAD = 10;
export const MAX_PRELOAD = 20;
export const MAX_FEED_BYTES = 2 * 1024 * 1024;
export const FEED_TIMEOUT_MS = 15_000;
export const FEED_DEADLINE_MS = 40_000;
export const FEED_REDIRECTS = 5;
// Items kept from one feed's answer (the first ones, in the feed's order).
export const MAX_FEED_ITEMS = 100;
// Article links taken from a front page, in document order.
export const MAX_PAGE_ITEMS = 40;
// A front page's HTML: CNN's is over 5 MB unparsed; Chrome's copy drops scripts first.
export const MAX_PAGE_BYTES = 8 * 1024 * 1024;
export const REFRESH_EVERY_MS = 30 * 60_000;
export const STALE_MS = 5 * 60_000;
// The pause after each preload fetch.
export const PACE_MS = 30_000;
export const DAILY_CAP = 100;
export const KEEP_MS = 48 * 60 * 60_000;
// A subscriber-only item is tried again once, after this long, while it is still in the feed.
export const SUBSCRIBER_RETRY_MS = 24 * 60 * 60_000;
// One preload fetch is waited for at most this long (a Chrome job's deadline is 90 s; the bridge fetch and Wayback follow).
export const SETTLE_MS = 240_000;
// A failed item is tried this many times over all refreshes (never twice in one refresh).
export const MAX_ATTEMPTS = 3;
// A run of teasers pauses the feed across refreshes and restarts. Other cold feeds still get a per-refresh budget.
export const SUBSCRIBER_STREAK_STOP = 3;
export const COLD_WINDOW = 20;
export const COLD_TRIES = 2;
const ID = /^[0-9a-f]{16}$/;
const KEY = /^[0-9a-f]{16}$/;

// Access type of a feed (2026-12-07; Eugene: show which papers have a monthly allowance vs free stories).
// Preset defaults are unverified guesses the user can change on the phone. Custom feeds start as 'free'.
export const ACCESS_TYPES = Object.freeze(['subscription', 'metered', 'free-stories', 'free']);
export const MAX_ALLOWANCE = 100;

// Presets the phone offers. `skip`: link path parts that have no article text, dropped from that feed.
// `site`: the articles' site, so the phone can say when it is not on 'Fetch through the PC's Chrome'.
// `kind`: 'rss' (default) or 'page'. `rule`: which front-page links are articles (page presets).
// `paper`: the newspaper the phone's add select groups the preset under. `paywall`: most of its stories need a
// subscription (the phone says so: full text needs a subscription in the PC's Chrome). `mode`: the feed's preload mode
// when it is added: 'open' (metered sites: nothing is fetched until the user opens a headline) or 'ahead'.
// `access`: subscription | metered | free-stories | free (default unverified).
// No private data: public feed addresses only.
const preset = (id, name, url, { skip = [], site, kind = 'rss', rule, paper, paywall = false, mode = 'ahead', access = 'free' } = {}) => Object.freeze({
  id, name, url, site, kind, paper: paper ?? name, paywall, mode, access, skip: Object.freeze([...skip]), ...(rule && { rule }),
});
const WSJ_FEEDS = 'https://feeds.content.dowjones.io/public/rss/';
const WSJ = { site: 'wsj.com', paper: 'The Wall Street Journal', paywall: true, mode: 'ahead', access: 'free-stories', skip: ['/video/', '/podcasts/'] };
const WAPO = { site: 'washingtonpost.com', paper: 'The Washington Post', paywall: true, mode: 'open', access: 'metered' };
export const PRESETS = Object.freeze({
  bloomberg: preset('bloomberg', 'Bloomberg front page', 'https://feeds.bloomberg.com/news.rss',
    { skip: ['/news/videos/', '/news/audio/'], site: 'bloomberg.com', paper: 'Bloomberg', paywall: true, access: 'subscription' }),
  nyt: preset('nyt', 'New York Times top stories', 'https://rss.nytimes.com/services/xml/rss/nyt/HomePage.xml',
    { site: 'nytimes.com', paper: 'The New York Times', paywall: true, access: 'free-stories' }),
  bbc: preset('bbc', 'BBC News top stories', 'https://feeds.bbci.co.uk/news/rss.xml',
    { skip: ['/news/videos/', '/iplayer/', '/sounds/'], site: 'bbc.co.uk', paper: 'BBC', access: 'free' }),
  cbc: preset('cbc', 'CBC top stories', 'https://www.cbc.ca/webfeed/rss/rss-topstories',
    { skip: ['/player/'], site: 'cbc.ca', paper: 'CBC', access: 'free' }),
  guardian: preset('guardian', 'The Guardian international', 'https://www.theguardian.com/international/rss',
    { skip: ['/video/', '/audio/', '/gallery/'], site: 'theguardian.com', paper: 'The Guardian', access: 'free' }),
  economist: preset('economist', 'The Economist latest', 'https://www.economist.com/latest/rss.xml',
    { skip: ['/podcasts/'], site: 'economist.com', paper: 'The Economist', paywall: true, mode: 'open', access: 'metered' }),
  ft: preset('ft', 'Financial Times home', 'https://www.ft.com/rss/home',
    { site: 'ft.com', paper: 'Financial Times', paywall: true, mode: 'ahead', access: 'free-stories' }),
  wapoWorld: preset('wapoWorld', 'Washington Post world', 'https://feeds.washingtonpost.com/rss/world', WAPO),
  wapoPolitics: preset('wapoPolitics', 'Washington Post politics', 'https://feeds.washingtonpost.com/rss/politics', WAPO),
  wapoUs: preset('wapoUs', 'Washington Post U.S.', 'https://feeds.washingtonpost.com/rss/national', WAPO),
  wapo: preset('wapo', 'Washington Post front page', 'https://www.washingtonpost.com/',
    { ...WAPO, kind: 'page', rule: 'dated' }),
  scmp: preset('scmp', 'South China Morning Post news', 'https://www.scmp.com/rss/91/feed',
    { skip: ['/presented/', '/video/'], site: 'scmp.com', paper: 'South China Morning Post', paywall: true, mode: 'open', access: 'metered' }),
  province: preset('province', 'The Province', 'https://theprovince.com/feed', { site: 'theprovince.com', paper: 'The Province', access: 'free' }),
  provincePage: preset('provincePage', 'The Province front page', 'https://theprovince.com/',
    { kind: 'page', site: 'theprovince.com', rule: 'province', paper: 'The Province', access: 'free' }),
  cnn: preset('cnn', 'CNN front page', 'https://edition.cnn.com/',
    { kind: 'page', site: 'edition.cnn.com', rule: 'dated', paper: 'CNN', access: 'free' }),
  latimes: preset('latimes', 'Los Angeles Times', 'https://www.latimes.com/index.rss',
    { site: 'latimes.com', paywall: true, mode: 'open', access: 'metered' }),
  hockeyNews: preset('hockeyNews', 'The Hockey News', 'https://thehockeynews.com/rss/THNHOME/full',
    { site: 'thehockeynews.com' }),
  // WSJ (2026-12-07): the old feeds.a.dj.com feeds stopped 2025-01-27; these are the live ones. Opinion (video series and
  // podcasts mixed in) and Lifestyle exist too and can be added by address. The front page uses the generic link rule
  // (not checked against the live page: no network in the worker that added it).
  wsjWorld: preset('wsjWorld', 'WSJ World', `${WSJ_FEEDS}RSSWorldNews`, WSJ),
  wsjMarkets: preset('wsjMarkets', 'WSJ Markets', `${WSJ_FEEDS}RSSMarketsMain`, WSJ),
  wsjBusiness: preset('wsjBusiness', 'WSJ U.S. Business', `${WSJ_FEEDS}WSJcomUSBusiness`, WSJ),
  wsjTech: preset('wsjTech', 'WSJ Technology', `${WSJ_FEEDS}RSSWSJD`, WSJ),
  wsjPolitics: preset('wsjPolitics', 'WSJ Politics', `${WSJ_FEEDS}socialpoliticsfeed`, WSJ),
  // WSJ front page: last path segment ends with '-' and 8 lowercase hex (not the generic hyphen-slug rule).
  wsj: preset('wsj', 'WSJ front page', 'https://www.wsj.com/', { ...WSJ, kind: 'page', rule: 'wsj' }),
});
const FREE_PAPERS = ['bbc', 'cbc', 'guardian', 'cnn'];

function newFeed({ url, name, preset, kind, mode, access, sort, canonicalSubreddit }, id, addedAt) {
  return { id, name, url, addedAt, ...(preset && { preset }), ...(kind !== 'rss' && kind && { kind }),
    ...(sort && { sort }), ...(canonicalSubreddit && { canonicalSubreddit }), preloadMode: mode, access, onlyReadable: true };
}

const subredditName = pathname => pathname.split('/')[2];

export function starterNews(newId, now) {
  return {
    feeds: FREE_PAPERS.map(preset => newFeed({ ...PRESETS[preset], preset }, newId(), now())),
    preload: DEFAULT_PRELOAD,
    starterSeeded: true,
  };
}
// Preload mode of a feed (2026-12-07; Eugene: on metered sites such as the Washington Post the background preload may use up the
// monthly free articles instead of finding free stories). 'ahead' = the preload of today; 'open' = no background fetch: every
// headline is listed and an article is fetched when the user opens it. Default: the preset's, else 'ahead'.
export const PRELOAD_MODES = Object.freeze(['ahead', 'open']);
export const isRedditFeed = feed => feed?.kind === 'reddit' || feed?.kind === 'reddit-private';
export const accessOf = feed => (!isRedditFeed(feed) && ACCESS_TYPES.includes(feed?.access) ? feed.access : PRESETS[feed?.preset]?.access ?? 'free');
export const modeOf = feed => isRedditFeed(feed) || accessOf(feed) === 'metered' ? 'open'
  : PRELOAD_MODES.includes(feed?.preloadMode) ? feed.preloadMode : PRESETS[feed?.preset]?.mode ?? 'ahead';
export const allowanceOf = feed => {
  const n = feed?.allowance;
  return Number.isInteger(n) && n >= 1 && n <= MAX_ALLOWANCE ? n : null;
};
export const skipOf = feed => PRESETS[feed?.preset]?.skip ?? [];
export const kindOf = feed => isRedditFeed(feed) ? feed.kind : (feed?.kind === 'page' || PRESETS[feed?.preset]?.kind === 'page' ? 'page' : 'rss');
export const ruleOf = feed => PRESETS[feed?.preset]?.rule ?? 'generic';
export const siteOf = feed => {
  if (feed?.preset && PRESETS[feed.preset]?.site) return PRESETS[feed.preset].site;
  try { return new URL(feed.url).hostname.replace(/^www\./, ''); } catch { return ''; }
};

// The preset whose address is this (normalized) address, or null.
export const presetForUrl = url => Object.values(PRESETS).find(entry => feedUrl(entry.url) === url) ?? null;

const cleanName = value => String(value ?? '').replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);

// Read known search/share wrappers without ever requesting the redirector. The result still goes
// through the same feed and public-address checks as a directly pasted URL.
export function unwrapFeedAddress(value) {
  if (typeof value !== 'string' || value.length > 4096) return value;
  let address = value.trim();
  for (let depth = 0; depth < 4; depth++) {
    let wrapper;
    try { wrapper = new URL(address); } catch { break; }
    if (!['http:', 'https:'].includes(wrapper.protocol) || wrapper.username || wrapper.password || wrapper.port) break;
    const host = wrapper.hostname;
    const path = wrapper.pathname;
    const google = /^(?:www\.)?google\.(?:com|[a-z]{2}|(?:com|co)\.[a-z]{2})$/.test(host) && path === '/url';
    const bing = /^(?:www\.)?bing\.com$/.test(host) && /^\/(?:ck\/a|aclick|url|alink\/link)$/.test(path);
    const facebook = /^(?:(?:www|m|l|lm)\.)?facebook\.com$/.test(host) && path === '/l.php';
    const linkedin = /^(?:www\.)?linkedin\.com$/.test(host) && /^\/(?:redir\/redirect(?:-orig)?|safety\/go\/?|redirect\/?)$/.test(path);
    if (!google && !bing && !facebook && !linkedin) break;
    const candidates = ['url', 'q', 'u'].map(key => wrapper.searchParams.get(key) ?? '');
    if (bing && /^a1[A-Za-z0-9_-]+={0,2}$/.test(candidates[2])) {
      candidates[2] = Buffer.from(candidates[2].slice(2), 'base64url').toString('utf8');
    }
    // Some copied search links lose the parameter boundary but retain the embedded address.
    const nested = [...candidates, wrapper.search.slice(1)].map(candidate => {
      if (/^https:\/\/\S+$/i.test(candidate)) return candidate;
      const decoded = candidate.replace(/https%3a%2f%2f[^\s&]*/ig, encoded => {
        try { return decodeURIComponent(encoded); } catch { return encoded; }
      });
      return decoded.match(/^https:\/\/\S+$/i)?.[0] ?? decoded.match(/https:\/\/[^\s&]+/i)?.[0];
    }).find(Boolean);
    if (!nested || nested === address) return '';
    address = nested;
  }
  return address;
}

// An https feed address: no user name or password, up to 4096 characters. Returns the normalized href or null.
export function feedUrl(value) {
  if (typeof value !== 'string' || value.length > 4096) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== 'https:' || url.username || url.password || !url.hostname) return null;
    url.hash = '';
    return url.href;
  } catch { return null; }
}

// settings.json `news`, validated like `library`: anything of another shape is left out (the rest stays).
// feeds: at most MAX_FEEDS, unique ids, https addresses only; preload an integer 0..MAX_PRELOAD (default 10).
export function readNews(value) {
  const input = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const feeds = [];
  if (Array.isArray(input.feeds)) {
    for (const entry of input.feeds) {
      if (!entry || typeof entry !== 'object' || !ID.test(entry.id) || feeds.some(feed => feed.id === entry.id)) continue;
      const reddit = !isRedditFeed(entry) && subredditFeed(entry.url);
      if (reddit || isRedditFeed(entry)) {
        const fields = reddit || (entry.kind === 'reddit-private' ? privateRedditFeed(entry.url) : subredditFeed(entry.url, entry.sort));
        const oldName = cleanName(entry.name);
        const name = oldName && !/(?:^|\.)reddit\.com$/i.test(oldName) && fields?.kind === 'reddit' ? oldName : fields?.name;
        const canonicalSubreddit = fields?.kind === 'reddit' && typeof entry.canonicalSubreddit === 'string' &&
          entry.canonicalSubreddit.toLowerCase() === subredditName(new URL(fields.url).pathname) ? entry.canonicalSubreddit : undefined;
        if (fields) feeds.push(newFeed({ ...fields, name, mode: 'open', access: 'free', canonicalSubreddit }, entry.id,
          Number.isSafeInteger(entry.addedAt) && entry.addedAt >= 0 ? entry.addedAt : 0));
        if (feeds.length >= MAX_FEEDS) break;
        continue;
      }
      const url = feedUrl(entry.url);
      if (!url || hasRedditFeedKey(url)) continue;
      const host = new URL(url).hostname;
      const named = Object.hasOwn(PRESETS, entry.preset) ? PRESETS[entry.preset] : null;
      // A feed added by address that a preset now covers (same address) takes the preset (2026-12-07): its skip rules, site and
      // notes. A name the user typed stays; the default name (the host) becomes the preset's.
      const attached = named ?? presetForUrl(url);
      const kind = entry.kind === 'page' || attached?.kind === 'page' ? 'page' : 'rss';
      const cleaned = cleanName(entry.name);
      const access = ACCESS_TYPES.includes(entry.access) ? entry.access : attached?.access ?? 'free';
      const allowance = Number.isInteger(entry.allowance) && entry.allowance >= 1 && entry.allowance <= MAX_ALLOWANCE
        ? entry.allowance : undefined;
      feeds.push({ id: entry.id, name: (!named && attached && (!cleaned || cleaned === host) ? attached.name : cleaned) || host, url,
        addedAt: Number.isSafeInteger(entry.addedAt) && entry.addedAt >= 0 ? entry.addedAt : 0,
        ...(attached && { preset: attached.id }),
        ...(kind === 'page' && { kind }),
        preloadMode: PRELOAD_MODES.includes(entry.preloadMode) ? entry.preloadMode : attached?.mode ?? 'ahead',
        access,
        ...(allowance !== undefined && { allowance }),
        onlyReadable: entry.onlyReadable !== false });
      if (feeds.length >= MAX_FEEDS) break;
    }
  }
  const preload = Number.isInteger(input.preload) && input.preload >= 0 && input.preload <= MAX_PRELOAD ? input.preload : DEFAULT_PRELOAD;
  return { feeds, preload, ...(input.starterSeeded === true && { starterSeeded: true }) };
}

// ---- Reading a feed -----------------------------------------------------------------------------------------------

// Plain text of a feed field: tags removed, entities decoded once, spaces collapsed. linkedom never runs a script.
function plain(value, max) {
  const text = String(value ?? '');
  const decoded = /[<&]/.test(text) ? parseHTML(`<!doctype html><html><body><div>${text}</div></body></html>`).document.body.textContent : text;
  return decoded.replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

// A site's own meter banner on a captured page (generic English patterns). Prefer this over HUD Desk's count when
// both remaining and total are present: used = total - remaining. Invented HTML in tests; no live page checked.
export function parseMeter(html) {
  if (typeof html !== 'string' || !html) return null;
  const text = plain(html.length > 200_000 ? html.slice(0, 200_000) : html, 80_000);
  if (!text) return null;
  let match = /(\d{1,3})\s+of\s+(\d{1,3})\s+free\s+articles?\b/i.exec(text);
  if (match) {
    const remaining = Number(match[1]), total = Number(match[2]);
    if (remaining <= total && total >= 1 && total <= MAX_ALLOWANCE) return { remaining, total, used: total - remaining };
  }
  match = /(?:you have\s+)?(\d{1,3})\s+free\s+articles?\s+(?:left|remaining)\b/i.exec(text);
  if (match) {
    const remaining = Number(match[1]);
    if (remaining >= 0 && remaining <= MAX_ALLOWANCE) return { remaining };
  }
  match = /you have\s+(\d{1,3})\s+articles?\s+remaining\b/i.exec(text);
  if (match) {
    const remaining = Number(match[1]);
    if (remaining >= 0 && remaining <= MAX_ALLOWANCE) return { remaining };
  }
  return null;
}
// A child element by its name without a prefix ('dc:creator' is 'creator': linkedom keeps the prefix in the name).
const nameOf = node => String(node.localName ?? node.nodeName).toLowerCase().split(':').pop();
const children = (element, name) => [...element.childNodes].filter(node => node.nodeType === 1 && nameOf(node) === name);
const textOf = (element, ...names) => {
  for (const name of names) {
    const found = children(element, name)[0];
    if (found && String(found.textContent ?? '').trim()) return found.textContent;
  }
  return '';
};

export class FeedError extends Error {
  constructor(code) { super(code); this.code = code; }
}

// RSS 2.0 or Atom -> { title, items: [{ title, link, desc, author, date }] } in the feed's order, at most
// MAX_FEED_ITEMS. An item with no https link (or a link of the skip list) is dropped. A feed that declares entities
// (a DOCTYPE with ENTITY) is refused: nothing here expands them, and nothing should.
export function parseFeed(bytes, { skip = [] } = {}) {
  const text = Buffer.isBuffer(bytes) ? bytes.toString('utf8') : String(bytes ?? '');
  if (/<!ENTITY/i.test(text)) throw new FeedError('feed not accepted');
  let document;
  try { document = new DOMParser().parseFromString(text, 'text/xml'); } catch { throw new FeedError('not a feed'); }
  const root = document?.documentElement;
  const rootName = root ? nameOf(root) : '';
  let title = '', nodes = [];
  if (rootName === 'rss' || rootName === 'rdf') {
    const channel = children(root, 'channel')[0] ?? root;
    title = textOf(channel, 'title');
    nodes = children(channel, 'item');
    if (rootName === 'rdf' && !nodes.length) nodes = children(root, 'item');
  } else if (rootName === 'feed') {
    title = textOf(root, 'title');
    nodes = children(root, 'entry');
  } else throw new FeedError('not a feed');
  const items = [];
  for (const node of nodes) {
    let link = textOf(node, 'link').trim();
    if (rootName === 'feed' || !link) {
      const links = children(node, 'link');
      const alternate = links.find(el => !el.getAttribute('rel') || el.getAttribute('rel') === 'alternate') ?? links[0];
      link = alternate?.getAttribute('href') ?? link;
    }
    const href = feedUrl(link);
    if (!href) continue;
    if (skip.some(part => new URL(href).pathname.includes(part))) continue;
    const when = Date.parse(textOf(node, 'pubdate', 'published', 'updated', 'date').trim());
    const author = rootName === 'feed' ? textOf(children(node, 'author')[0] ?? node, 'name') : textOf(node, 'creator', 'author');
    const heading = plain(textOf(node, 'title'), 300);
    items.push({ title: heading || plain(href, 120), link: href, desc: plain(textOf(node, 'description', 'summary', 'content'), 800),
      author: plain(author, 120), date: Number.isFinite(when) ? when : null });
    if (items.length >= MAX_FEED_ITEMS) break;
  }
  return { title: plain(title, 120), items };
}

// The text of a feed that the PC's Chrome loaded (2026-12-07). The extension sends an XML document as its own XML text
// (send-core.js copyPage, 1.0.9); an older capture of Chrome's XML viewer is HTML around the original XML in
// #webkit-xml-viewer-source-xml, which is read back here. Anything else is returned as it is (parseFeed then refuses it).
export function chromeFeedText(html) {
  const text = String(html ?? '');
  if (/^\s*(?:<\?xml|<rss|<feed|<rdf)/i.test(text)) return text;
  if (!/webkit-xml-viewer-source-xml/.test(text)) return text;
  try {
    const source = parseHTML(text).document.getElementById('webkit-xml-viewer-source-xml');
    return source ? String(source.innerHTML ?? '') : text;
  } catch { return text; }
}

// A refusal the PC's Chrome (with the user's login) may get past: 401, 403, 429, 451 and the like; not 404 or 410.
const refusedFetch = error => Number.isInteger(error?.status) && error.status >= 400 && error.status < 500 && error.status !== 404 && error.status !== 410;

// ---- A front page -------------------------------------------------------------------------------------------------

const DATED = /(?:^|\/)\d{4}\/\d{2}\/\d{2}(?:\/|$)/;
const BLOCKED = /\/(?:video|videos|live-tv|audio|podcasts|newsletters|account|subscribe|search|tag|topic|author|category)(?:\/|$)/i;
const SLUG = /-/;

const hostOnSite = (host, site, pageHost) => host === pageHost || host === site || (site && host.endsWith(`.${site}`));

// Which front-page href is an article. CNN and Washington Post: a dated path. The Province: /news/ plus a slug
// (Postmedia: /news/<slug> or /news/<section>/<slug>; checked 2026-12-07). WSJ: last segment ends with '-' and 8
// lowercase hex (2026-12-07 live check). A custom page: same site, 2+ segments, last one a hyphen slug or a dated
// path; not video/audio/account/section indexes.
const WSJ_ID = /-[0-9a-f]{8}$/;
export function isArticleHref(href, { pageUrl, site, rule = 'generic' } = {}) {
  let url;
  try { url = new URL(href); } catch { return false; }
  if (url.protocol !== 'https:') return false;
  const pageHost = (() => { try { return new URL(pageUrl).hostname; } catch { return ''; } })();
  if (!hostOnSite(url.hostname, site, pageHost)) return false;
  const path = url.pathname;
  if (BLOCKED.test(path) || /\/video\//i.test(path)) return false;
  const parts = path.split('/').filter(Boolean);
  if (!parts.length) return false;
  const last = parts.at(-1);
  if (rule === 'dated') return DATED.test(path) && last.length > 0;
  if (rule === 'province') return parts[0] === 'news' && parts.length >= 2 && SLUG.test(last);
  if (rule === 'wsj') return WSJ_ID.test(last);
  if (parts.length < 2) return false;
  if (DATED.test(path)) return true;
  return SLUG.test(last);
}

// Photo / wire credits on a front page (CNN): never the article title.
const PHOTO_CREDIT = /^(?:[A-Za-z][\w'.-]*(?:\s+[A-Za-z][\w'.-]*){0,4}\s*)?\/\s*(?:Reuters|AFP|AP|Getty(?:\s+Images)?|Bloomberg)\b/i;
const PHOTO_CREDIT_END = /\b(?:Images|Reuters|AP|AFP|Getty|Bloomberg)$/;
const PHOTO_CREDIT_FULL = /^(?:AFP\/Getty(?:\s+Images)?|AP\s+Photo|Getty\s+Images)\b/i;
export function isPhotoCredit(text) {
  const value = String(text ?? '').trim();
  if (!value) return true;
  if (PHOTO_CREDIT.test(value) || PHOTO_CREDIT_FULL.test(value)) return true;
  // Short lines that only name the agency (or end with it): 'Evan Vucci/Reuters', 'Getty Images'.
  return PHOTO_CREDIT_END.test(value) && value.split(/\s+/).length <= 6;
}

// Kickers and age stamps that CNN and similar papers prepend or append to the link text.
// A kicker is a bare label word before the headline: '• Analysis ...' or 'Analysis US Attorney General ...' (2026-12-07
// live check: CNN 1.0.215 still showed the bare form). It is stripped only when an upper-case word follows, so a headline
// that begins with the same word as ordinary English ('Watch how ...', 'Live music returns ...') is kept.
const TITLE_AGE = /^\d+\s+(?:mins?|hrs?|hours?|days?)\s+ago\s+/i;
const TITLE_KICKER_BULLET = /^•\s*(?:Analysis|Opinion|Live|Video|Exclusive|Breaking|Watch)\s+/i;
const TITLE_KICKER_BARE = /^(?:Analysis|Opinion|Live|Video|Exclusive|Breaking|Watch)\s+(?=\p{Lu})/u;
const LONE_KICKER = /^•?\s*(?:Analysis|Opinion|Live|Video|Exclusive|Breaking|Watch)$/i;
const TITLE_TAG = /\s+•\s+.+$/;
export function cleanPageTitle(text) {
  let value = plain(text, 300);
  value = value.replace(TITLE_AGE, '').replace(TITLE_KICKER_BULLET, '').replace(TITLE_KICKER_BARE, '').replace(TITLE_TAG, '').trim();
  return value;
}

const wordsOf = text => String(text ?? '').trim().split(/\s+/).filter(Boolean);
const HEADLINE_MIN_WORDS = 4;
const HEADLINE_MAX_WORDS = 20;
const SUMMARY_WORDS = 25;
const headingIn = node => {
  if (!node) return null;
  if (/^H[1-6]$/i.test(node.tagName ?? '')) return node;
  return node.querySelector?.('h1, h2, h3, h4, h5, h6') ?? null;
};
const labelOf = node => plain(node.getAttribute?.('aria-label') || node.getAttribute?.('title') || '', 300);

// The first block of an anchor whose text runs a headline into a subtitle (CNN, 2026-12-07: 'The little-known Israeli
// politician who could end the Netanyahu era If G...'). textContent joins block elements with no space, so the blocks are
// read from the child elements: a lone kicker word or an age stamp in front is skipped, then the first block is taken
// (descending while the anchor wraps one element). Without child blocks, the first line of the text.
function firstBlock(node) {
  const kids = Array.from(node.children ?? []).map(child => ({ child, text: plain(child.textContent, 300) })).filter(kid => kid.text);
  const body = kids.filter(kid => !LONE_KICKER.test(kid.text) && !TITLE_AGE.test(`${kid.text} `));
  if (body.length >= 2) return body[0].text;
  if (body.length === 1 && kids.length >= 1) return firstBlock(body[0].child) || body[0].text;
  const line = String(node.textContent ?? '').split(/\r?\n+/).map(part => plain(part, 300)).find(Boolean);
  return line || plain(node.textContent, 300);
}

// One candidate title from an anchor. rank: 3 a heading or aria-label/title text, 2 headline-like text (4-20 words),
// 1 short or in between (under 4 words, or 21-25 words, or cut off with an ellipsis), 0 a summary (over 25 words). A text
// of a lower rank is used only when the page gives nothing better for that article. Photo credits never qualify.
function titleCandidate(node) {
  const heading = headingIn(node);
  const label = labelOf(node);
  const raw = heading ? String(heading.textContent ?? '') : (label || firstBlock(node));
  const title = cleanPageTitle(raw);
  if (!title || isPhotoCredit(title)) return null;
  const count = wordsOf(title).length;
  const cutOff = /(?:\.\.\.|…)$/.test(title);
  const hasHeading = !!heading;
  const named = hasHeading || !!label;
  let rank;
  if (count > SUMMARY_WORDS) rank = 0;
  else if (named) rank = 3;
  else if (count >= HEADLINE_MIN_WORDS && count <= HEADLINE_MAX_WORDS && !cutOff) rank = 2;
  else rank = 1;
  return { title, hasHeading, rank };
}

// A later anchor replaces the kept one only with a higher rank: among equals, the first in document order stays.
const betterTitle = (next, cur) => !cur || next.rank > cur.rank;

// Front-page HTML -> { title, items } in document order, at most MAX_PAGE_ITEMS.
// Several anchors to the same article: the best-ranked text wins (titleCandidate), the first among equals; never a photo credit.
// A cleaned title under 4 words with no heading anchor is dropped (2026-12-07, CNN/WSJ live check).
export function parsePage(bytes, { url, site, rule = 'generic' } = {}) {
  const html = Buffer.isBuffer(bytes) ? bytes.toString('utf8') : String(bytes ?? '');
  let document;
  try { document = parseHTML(`<!doctype html>${html}`).document; } catch { throw new FeedError('not a page'); }
  if (!document?.querySelectorAll) throw new FeedError('not a page');
  const order = [];
  const best = new Map();
  for (const node of document.querySelectorAll('a[href]')) {
    let resolved;
    try { resolved = new URL(node.getAttribute('href'), url); } catch { continue; }
    if (rule === 'wsj') resolved.search = '';
    const href = feedUrl(resolved.href);
    if (!href) continue;
    if (!isArticleHref(href, { pageUrl: url, site, rule })) continue;
    const candidate = titleCandidate(node);
    if (!candidate) continue;
    if (!best.has(href)) order.push(href);
    if (betterTitle(candidate, best.get(href))) best.set(href, candidate);
  }
  const items = [];
  for (const link of order) {
    const candidate = best.get(link);
    if (!candidate) continue;
    if (wordsOf(candidate.title).length < 4 && !candidate.hasHeading) continue;
    items.push({ title: candidate.title, link, desc: '', author: '', date: null });
    if (items.length >= MAX_PAGE_ITEMS) break;
  }
  return { title: '', items };
}

const keyOf = item => createHash('sha1').update(item.link).digest('hex').slice(0, 16);
const dayOf = ms => new Date(ms).toISOString().slice(0, 10);
const monthOf = ms => new Date(ms).toISOString().slice(0, 7);
const reasonOf = error => {
  if (error?.chromeReason) return `Chrome did not read the page (${error.chromeReason})`;
  const status = error?.status;
  if (error instanceof FeedError) return error.code;
  if (error?.message === 'remote-refused') return 'address refused';
  if (status === 413) return 'feed too large';
  if (Number.isInteger(status) && status > 0) return `HTTP ${status}`;
  return 'feed unreachable';
};

// ---- The service --------------------------------------------------------------------------------------------------
//
// deps:
//   dir, now, log, sleep, fetch (url, options) -> { bytes, status }, checkPublic (url) -> rejects when not public,
//   feedsOf () -> { feeds, preload }          the validated settings now
//   saveNews (next) -> Promise                 persists { feeds, preload } (serialized by the Reader's settings lane)
//   fail (code, status) -> Error               the Reader's error class
//   hooks (the Reader's link path, bridge/reader.mjs):
//     fetchArticle({ url, title, feed }) -> Promise<id>   a link record flagged `news`, fetched like any shared link
//     settle (id, ms) -> Promise                          until that record's jobs end
//     info (id) -> null | { status, partial, chromeTeaser, error, length, free?, meter? }
//     drop (id) -> Promise<boolean>                       removes the record only when it carries `news`
//     busy () -> boolean                                  a document the USER asked for is being fetched
//     previewDoc ({ title, text, feed }) -> Promise<id>   a short text record flagged `news`
//     chromeListed (url) -> boolean                       the site is on 'Fetch through the PC's Chrome'
//     chromeCanFix (id) -> boolean                        the failure is one the PC's Chrome can do better than
//   paceMs, refreshEveryMs, staleMs, keepMs, capPerDay, busyMs: timings (tests inject them)
export function createNews(deps) {
  const { dir, now, log, sleep, hooks, fail } = deps;
  const paceMs = deps.paceMs ?? PACE_MS;
  const refreshEveryMs = deps.refreshEveryMs ?? REFRESH_EVERY_MS;
  const staleMs = deps.staleMs ?? STALE_MS;
  const keepMs = deps.keepMs ?? KEEP_MS;
  const capPerDay = deps.capPerDay ?? DAILY_CAP;
  const busyMs = deps.busyMs ?? 3000;
  const file = join(dir, 'news.json');

  let state = null;
  let loading = null;
  let saving = Promise.resolve();
  let changing = Promise.resolve();
  let timer = null, closed = false, pumping = false;
  const refreshing = new Map();
  const inFlight = new Set();
  const tried = new Map();
  // A feed whose site is not on the Chrome list and whose last preload failed with a reason only Chrome
  // can fix: no further preload until the next refresh (one probe per refresh).
  const paused = new Set();
  const manualProbes = new Set();
  // Items tried per feed since its last refresh (the cold-feed limit).
  const attempts = new Map();
  // A feed whose last COLD_WINDOW tries gave no readable article.
  const cold = fs => (fs.recent?.length ?? 0) >= COLD_WINDOW && !fs.recent.some(Boolean);

  const settings = () => deps.feedsOf();
  const feedById = id => settings().feeds.find(feed => feed.id === id) ?? null;

  function rememberRedditSpelling(feed, canonicalSubreddit) {
    // Share the settings queue so a refresh cannot overwrite a simultaneous edit or removal.
    const run = changing.then(async () => {
      const saved = feedById(feed.id);
      if (saved?.url !== feed.url || saved.canonicalSubreddit === canonicalSubreddit) return;
      const defaultName = `r/${saved.canonicalSubreddit ?? subredditName(new URL(saved.url).pathname)}`;
      const updated = { ...saved, canonicalSubreddit, ...(saved.name === defaultName && { name: `r/${canonicalSubreddit}` }) };
      const current = settings();
      await deps.saveNews({ ...current, feeds: current.feeds.map(row => row.id === feed.id ? updated : row) });
    });
    changing = run.catch(() => {});
    return run;
  }

  function load() {
    return loading ??= (async () => {
      state = { feeds: {}, meters: {} };
      try {
        const data = JSON.parse(await readFile(file, 'utf8'));
        if (data && typeof data === 'object' && data.feeds && typeof data.feeds === 'object') {
          for (const [id, fs] of Object.entries(data.feeds)) {
            if (!ID.test(id) || !fs || typeof fs !== 'object' || typeof fs.items !== 'object' || !Array.isArray(fs.order)) continue;
            const items = {};
            for (const [key, item] of Object.entries(fs.items ?? {})) {
              if (KEY.test(key) && item && typeof item.link === 'string' && typeof item.title === 'string') items[key] = item;
            }
            const { teaserStreak, teaserPausedAt, ...rest } = fs;
            state.feeds[id] = { ...rest, items, order: fs.order.filter(key => items[key]),
              ...(Number.isInteger(teaserStreak) && teaserStreak > 0 && teaserStreak <= SUBSCRIBER_STREAK_STOP && { teaserStreak }),
              ...(Number.isSafeInteger(teaserPausedAt) && teaserPausedAt >= 0 && { teaserPausedAt }) };
          }
        }
        // Per-site monthly meter (2026-12-07): used keys this UTC month, and the last site banner if any.
        if (data?.meters && typeof data.meters === 'object') {
          for (const [site, entry] of Object.entries(data.meters)) {
            if (typeof site !== 'string' || !site || site.length > 253 || !entry || typeof entry !== 'object') continue;
            const month = typeof entry.month === 'string' && /^\d{4}-\d{2}$/.test(entry.month) ? entry.month : '';
            const keys = Array.isArray(entry.keys) ? entry.keys.filter(key => typeof key === 'string' && KEY.test(key)).slice(0, 500) : [];
            const used = Number.isInteger(entry.used) && entry.used >= 0 ? entry.used : keys.length;
            const meter = { month, used, keys };
            if (entry.site && typeof entry.site === 'object') {
              const remaining = Number.isInteger(entry.site.remaining) ? entry.site.remaining : null;
              const total = Number.isInteger(entry.site.total) && entry.site.total >= 1 && entry.site.total <= MAX_ALLOWANCE ? entry.site.total : null;
              const seenAt = Number.isSafeInteger(entry.site.seenAt) ? entry.site.seenAt : 0;
              if (remaining !== null || total !== null) meter.site = { ...(remaining !== null && { remaining }), ...(total !== null && { total }),
                ...(total !== null && remaining !== null && { used: Math.max(0, total - remaining) }), seenAt };
            }
            state.meters[site] = meter;
          }
        }
      } catch (error) {
        if (error?.code !== 'ENOENT') log('news state unreadable, starting empty');
      }
    })();
  }

  function save() {
    saving = saving.then(async () => {
      await mkdir(dir, { recursive: true });
      const temporary = `${file}.${process.pid}.tmp`;
      await writeFile(temporary, JSON.stringify({ version: 1, feeds: state.feeds, meters: state.meters }, null, 1));
      for (let attempt = 0; ; attempt++) {
        try { await rename(temporary, file); break; } catch (error) {
          if (attempt >= 4) { await rm(temporary, { force: true }).catch(() => {}); throw error; }
          await new Promise(resolve => setTimeout(resolve, 50 * (attempt + 1)));
        }
      }
    }).catch(error => log(`news state not saved (${error?.code ?? 'error'})`));
    return saving;
  }

  // The meter bucket for a site in the current UTC month (creates and rolls over as needed).
  function meterState(site) {
    if (!site) return null;
    const month = monthOf(now());
    let entry = state.meters[site];
    if (!entry || entry.month !== month) {
      entry = state.meters[site] = { month, used: 0, keys: [] };
    }
    return entry;
  }

  // After a full article load on a metered feed: count it for the site unless schema.org declared it free;
  // prefer a site meter banner from the captured page when it names remaining and total.
  // Free stories are marked on the item so the headline list can show Free on the right.
  function noteArticle(feed, item, info) {
    if (!item?.key) return;
    if (info?.free === true) item.free = true;
    else delete item.free;
    if (accessOf(feed) !== 'metered') return;
    const site = siteOf(feed);
    const entry = meterState(site);
    if (!entry) return;
    if (info?.meter && typeof info.meter === 'object') {
      const remaining = Number.isInteger(info.meter.remaining) ? info.meter.remaining : null;
      const total = Number.isInteger(info.meter.total) && info.meter.total >= 1 && info.meter.total <= MAX_ALLOWANCE ? info.meter.total : null;
      if (remaining !== null || total !== null) {
        entry.site = { ...(remaining !== null && { remaining }), ...(total !== null && { total }),
          ...(total !== null && remaining !== null && { used: Math.max(0, total - remaining) }), seenAt: now() };
      }
    }
    // isAccessibleForFree true: a free story, not an allowance use.
    if (info?.free === true) return;
    if (entry.keys.includes(item.key)) return;
    entry.keys = [...entry.keys, item.key].slice(-500);
    entry.used = entry.keys.length;
  }

  // Display numbers for a metered feed: site banner preferred, else HUD Desk's count + the feed's allowance.
  function meterAnswer(feed) {
    if (accessOf(feed) !== 'metered') return null;
    const site = siteOf(feed);
    const entry = meterState(site);
    const allowance = allowanceOf(feed);
    const banner = entry?.site;
    if (banner && Number.isInteger(banner.total) && Number.isInteger(banner.remaining)) {
      const used = Math.max(0, banner.total - banner.remaining);
      return { used, total: banner.total, source: 'site', seenAt: banner.seenAt || 0, exhausted: used >= banner.total };
    }
    if (banner && Number.isInteger(banner.remaining) && allowance !== null) {
      const used = Math.max(0, allowance - banner.remaining);
      return { used, total: allowance, source: 'site', seenAt: banner.seenAt || 0, exhausted: used >= allowance };
    }
    const used = entry?.used ?? 0;
    return { used, ...(allowance !== null && { total: allowance }), source: 'count', exhausted: allowance !== null && used >= allowance };
  }

  function feedState(id) {
    return state.feeds[id] ??= { items: {}, order: [], refreshedAt: 0, checkedAt: 0, http: 0, error: '', day: '', fetches: 0 };
  }

  // ---- What an item is now --------------------------------------------------------------------------------------

  // 'ready' | 'fetching' | 'failed' | 'partial' (a teaser from the bridge's own fetch) | 'subscriber' (a teaser the
  // PC's Chrome got) | 'new' (no document yet).
  function stateOf(item) {
    const info = item.recordId ? hooks.info(item.recordId) : null;
    if (!info) return inFlight.has(item) ? 'fetching' : 'new';
    if (info.status === 'converting' || inFlight.has(item)) return 'fetching';
    if (info.status === 'failed') return info.partial ? (info.chromeTeaser ? 'subscriber' : 'partial') : 'failed';
    // Reddit's listing can know about images, video or a linked article before we have a post page.
    if (item.reddit && !info.redditPost) return 'new';
    return 'ready';
  }

  function teaserPaused(fs) { return fs.teaserPausedAt !== undefined; }

  function resumeTeasers(feedId, fs, reason) {
    if (teaserPaused(fs)) log(`news feed=${feedId} resumed (subscriber-only: ${reason})`);
    delete fs.teaserPausedAt;
    delete fs.teaserStreak;
  }

  // Items that left the feed are not listed. A subscriber-only item is hidden while 'Only articles I can read' is on.
  const listed = (feed, item) => item.inFeed && !item.dismissed && !(feed.onlyReadable && stateOf(item) === 'subscriber');

  // No readable article in the feed at all, and at least one item tried and found unreadable (subscriber only, failed, or a
  // teaser): the headline list then shows the headlines with the feed's summary instead of an empty list (2026-12-07).
  // A feed with one readable article lists only its readable articles, as before.
  function summaryMode(fs) {
    let concluded = false;
    for (const key of fs.order) {
      const item = fs.items[key];
      if (!item?.inFeed || item.dismissed) continue;
      const status = stateOf(item);
      if (status === 'ready') return false;
      if (status === 'subscriber' || status === 'failed' || status === 'partial') concluded = true;
    }
    return concluded;
  }

  // Reads the records' state back into the items: a record the user deleted (the item then stays as it is, not fetched
  // again by itself; opening it fetches it), the time a subscriber-only copy was first seen.
  function reconcile(feed) {
    const fs = feedState(feed.id);
    for (const item of Object.values(fs.items)) {
      if (item.recordId && !hooks.info(item.recordId)) { delete item.recordId; item.gone = true; }
      if (stateOf(item) === 'subscriber') item.subscriberAt ??= now();
    }
  }

  // ---- Refresh --------------------------------------------------------------------------------------------------

  function refresh(feedId) {
    const feed = feedById(feedId);
    if (!feed || closed) return Promise.resolve(false);
    if (refreshing.has(feedId)) return refreshing.get(feedId);
    const run = (async () => {
      await load();
      // Saved partials that are whole (reader.mjs recheckPartials) become ready before this refresh judges them.
      await hooks.recheck?.().catch(() => {});
      if (feedById(feedId)?.url !== feed.url) return false;
      const fs = feedState(feedId);
      fs.checkedAt = now();
      let parsed;
      let http = 0;
      let via = '';
      try {
        const site = siteOf(feed);
        const onChromeList = () => !!(hooks.chromeListed?.(feed.url) || hooks.chromeListed?.(`https://${site || new URL(feed.url).hostname}/`));
        if (isRedditFeed(feed)) {
          const privateFeed = feed.kind === 'reddit-private';
          const canonical = new URL(feed.url);
          if (feed.canonicalSubreddit) canonical.pathname = canonical.pathname.replace(/^\/r\/[^/]+/, `/r/${feed.canonicalSubreddit}`);
          if (!privateFeed && hooks.redditChromeReady?.(feed.url)) {
            const listing = new URL(canonical);
            listing.searchParams.set('feedViewType', 'compactView');
            const read = async address => {
              const page = await hooks.fetchPage(address, { reddit: 'listing' });
              if (!page?.html) return { reason: page?.reason };
              const result = parseRedditListing(page.html, { feedUrl: feed.url });
              if (result?.verification) return { verification: true };
              if (result?.denied) return { denied: true };
              if (page.url && !redditListingMatches(feed.url, page.url)) return { reason: 'wrong Reddit listing' };
              if (result?.canonicalPath) return { canonicalPath: result.canonicalPath };
              return { listing: result };
            };
            let compact = await read(listing.href);
            let discovered;
            if (compact.canonicalPath && compact.canonicalPath !== listing.pathname) {
              canonical.pathname = listing.pathname = compact.canonicalPath;
              discovered = subredditName(canonical.pathname);
              compact = await read(listing.href);
            }
            if (compact.verification) throw new FeedError('Reddit requires human verification');
            parsed = compact.listing;
            let fallback, standard;
            if ((!parsed && !compact.reason) || (parsed?.html && parsed.items.length < 25)) {
              const json = new URL(canonical);
              json.pathname = json.pathname.replace(/\/$/, '.json');
              json.searchParams.set('limit', '25');
              json.searchParams.set('raw_json', '1');
              fallback = await read(json.href);
              if (!parsed || fallback.listing?.items.length > parsed.items.length) parsed = fallback.listing;
              if (!parsed && !fallback.verification && !compact.reason) {
                standard = await read(canonical.href);
                parsed = standard.listing;
                if (standard.verification) throw new FeedError('Reddit requires human verification');
              }
            }
            if (!parsed && fallback?.verification) throw new FeedError('Reddit requires human verification');
            if (!parsed && (compact.denied || fallback?.denied || standard?.denied)) throw new FeedError('Reddit blocked this browser request');
            if (!parsed && compact.reason) throw Object.assign(new Error('chrome'), { chromeReason: compact.reason });
            if (parsed?.items.length && discovered) await rememberRedditSpelling(feed, discovered).catch(() => {});
            via = 'chrome';
            http = 200;
          } else {
            // A private URL is sent only to the exact Reddit endpoint, without following redirects.
            // Public listings can redirect to the canonical spelling of the same community.
            const answer = await deps.fetch(canonical.href, { maxBytes: MAX_PAGE_BYTES, timeout: FEED_TIMEOUT_MS,
              deadline: FEED_DEADLINE_MS, redirects: privateFeed ? 0 : 2,
              ...(!privateFeed && { follow: next => redditListingMatches(feed.url, next) }),
              headers: { 'user-agent': REDDIT_AGENT,
                accept: privateFeed ? 'application/atom+xml, application/rss+xml, application/xml' : 'text/html' } });
            http = answer.status ?? 200;
            parsed = parseRedditListing(answer.bytes, { privateFeed, feedUrl: privateFeed ? undefined : feed.url });
            if (parsed?.verification) throw new FeedError('Reddit requires human verification');
            if (parsed?.denied) throw new FeedError('Reddit blocked this browser request');
            if (parsed?.canonicalPath) parsed = null;
            via = 'fetch';
          }
          if (!parsed) throw new FeedError(privateFeed ? 'private Reddit feed unavailable' : 'Reddit returned no post list');
        } else if (kindOf(feed) === 'page') {
          // A listed site is read through the PC's Chrome only: its bridge fetch is refused (WSJ answers 401), and a
          // failed Chrome read must not replace the last good list with an error page. The refresh fails with Chrome's
          // reason, the saved list stays and the next refresh (list open after 5 minutes, or the 30-minute timer) asks again.
          if (onChromeList() && hooks.fetchPage) {
            let page = null;
            try { page = await hooks.fetchPage(feed.url, { rule: ruleOf(feed), site }); }
            catch (error) { page = { reason: reasonOf(error) }; }
            if (!page?.html) throw Object.assign(new Error('chrome'), { chromeReason: page?.reason || 'no reason' });
            parsed = parsePage(page.html, { url: feed.url, site, rule: ruleOf(feed) });
            http = 200;
            via = 'chrome';
          }
          if (!parsed) {
            const answer = await deps.fetch(feed.url, {
              accept: () => true, maxBytes: MAX_PAGE_BYTES, timeout: FEED_TIMEOUT_MS, deadline: FEED_DEADLINE_MS, redirects: FEED_REDIRECTS,
              headers: { accept: 'text/html, application/xhtml+xml;q=0.9, */*;q=0.5' },
            });
            http = answer.status ?? 200;
            parsed = parsePage(answer.bytes, { url: feed.url, site, rule: ruleOf(feed) });
            via = 'fetch';
          }
        } else {
          try {
            const answer = await deps.fetch(feed.url, {
              accept: () => true, maxBytes: MAX_FEED_BYTES, timeout: FEED_TIMEOUT_MS, deadline: FEED_DEADLINE_MS, redirects: FEED_REDIRECTS,
              headers: { accept: 'application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.9, */*;q=0.5' },
            });
            http = answer.status ?? 200;
            parsed = parseFeed(answer.bytes, { skip: skipOf(feed) });
            via = 'fetch';
          } catch (error) {
            // The bridge's own fetch was refused (an Economist feed answers 403): when the site is on 'Fetch through the PC's
            // Chrome', the PC's Chrome loads the feed itself (the same no-record job as a front page).
            if (!refusedFetch(error) || !onChromeList() || !hooks.fetchPage) throw error;
            let page = null;
            try { page = await hooks.fetchPage(feed.url); } catch { /* the first refusal is the reason */ }
            if (!page?.html) throw error;
            parsed = parseFeed(chromeFeedText(page.html), { skip: skipOf(feed) });
            http = 200;
            via = 'chrome';
          }
        }
      } catch (error) {
        if (state.feeds[feedId] !== fs || feedById(feedId)?.url !== feed.url) return false;
        fs.http = Number.isInteger(error?.status) ? error.status : http;
        fs.error = feed.kind === 'reddit-private' && [404, 410].includes(fs.http) ? 'reddit-private-retired' : reasonOf(error);
        log(`news feed=${feedId} http=${fs.http || '-'} failed (${fs.error})`);
        await save();
        return false;
      }
      if (state.feeds[feedId] !== fs || feedById(feedId)?.url !== feed.url) return false;
      fs.http = http;
      fs.error = '';
      // A page feed whose HTML had no article links (Sportsnet bottom list still loading, 2026-12-07): keep the
      // last good list; do not replace it with an empty one. The links job log already shows articles=0.
      if (kindOf(feed) === 'page' && (parsed.items?.length ?? 0) === 0) {
        const kept = fs.order?.length ?? 0;
        log(`news feed=${feedId} http=${http} items=0 kept=${kept}${via ? ` via=${via}` : ''} no article links`);
        await save();
        return true;
      }
      fs.refreshedAt = now();
      if (parsed.title && !feed.preset) fs.title = parsed.title;
      let added = 0;
      const seen = new Set();
      const order = [];
      for (const found of parsed.items) {
        const key = keyOf(found);
        if (seen.has(key)) continue;
        seen.add(key);
        order.push(key);
        let item = fs.items[key];
        if (!item) { item = fs.items[key] = { key, firstSeen: now(), attempts: 0 }; added++; }
        Object.assign(item, { title: found.title, link: found.link, desc: found.desc, author: found.author, date: found.date,
          ...(found.reddit && { reddit: found.reddit }), lastSeen: now(), inFeed: true });
      }
      for (const item of Object.values(fs.items)) if (!seen.has(item.key)) item.inFeed = false;
      fs.order = order;
      tried.set(feedId, new Set());
      attempts.delete(feedId);
      paused.delete(feedId);
      reconcile(feed);
      // A subscriber-only item still in the feed after 24 h: once more (a free story can change; the login can too).
      if (feed.onlyReadable && !teaserPaused(fs)) {
        for (const item of Object.values(fs.items)) {
          if (!item.inFeed || item.dismissed || item.retried || stateOf(item) !== 'subscriber' || now() - (item.subscriberAt ?? now()) < SUBSCRIBER_RETRY_MS) continue;
          await hooks.drop(item.recordId).catch(() => {});
          delete item.recordId;
          delete item.subscriberAt;
          item.retried = true;
          item.retryDue = true;
          item.attempts = 0;
        }
      }
      const removed = await expire(feedId);
      const queued = pending(feed).length;
      log(`news feed=${feedId} http=${http} items=${order.length} new=${added} queued=${queued} expired=${removed}${via ? ` via=${via}` : ''}`);
      await save();
      void pump();
      return true;
    })().finally(() => refreshing.delete(feedId));
    refreshing.set(feedId, run);
    return run;
  }

  // Items that left the feed more than keepMs ago: the item and its record's files (only a record that carries `news`).
  async function expire(feedId) {
    const fs = feedState(feedId);
    let removed = 0;
    for (const item of Object.values(fs.items)) {
      if (item.inFeed || now() - (item.lastSeen ?? 0) < keepMs) continue;
      if (item.recordId) await hooks.drop(item.recordId).catch(() => {});
      if (item.previewId) await hooks.drop(item.previewId).catch(() => {});
      delete fs.items[item.key];
      removed++;
    }
    return removed;
  }

  async function refreshAll() {
    await load();
    for (const feed of settings().feeds) await refresh(feed.id).catch(() => {});
    // A failed headline refresh can still leave cached headlines for an expired pause's probe.
    void pump();
  }

  // ---- Preload --------------------------------------------------------------------------------------------------

  const wanted = () => settings().preload;
  const candidate = (item, feedId) => {
    if (!item.inFeed || item.dismissed || item.gone || item.subscriberAt || tried.get(feedId)?.has(item.key)) return false;
    const status = stateOf(item);
    return status === 'new' || (status === 'failed' && (item.attempts ?? 0) < MAX_ATTEMPTS);
  };

  // The items to fetch now for one feed, in feed order: while fewer than `preload` items are ready, the items that have
  // no document (or failed, with tries left) - as many as are missing. After each fetch pump asks again, so a teaser or a
  // failure is followed by the next item, until `preload` are ready or the feed's items run out.
  function pending(feed) {
    if (modeOf(feed) === 'open') return [];
    const fs = feedState(feed.id);
    if (teaserPaused(fs)) return [];
    const items = fs.order.map(key => fs.items[key]).filter(item => item?.inFeed && !item.dismissed);
    const need = wanted() - items.filter(item => stateOf(item) === 'ready').length;
    return need > 0 ? items.filter(item => candidate(item, feed.id)).slice(0, need) : [];
  }

  function nextPick() {
    for (const feed of settings().feeds) {
      if (paused.has(feed.id) || modeOf(feed) === 'open') continue;
      const fs = feedState(feed.id);
      const timerProbe = teaserPaused(fs) && now() - fs.teaserPausedAt >= SUBSCRIBER_RETRY_MS;
      if (teaserPaused(fs) && !timerProbe) continue;
      const probe = wanted() > 0 && (timerProbe || manualProbes.has(feed.id));
      if (timerProbe && !probe) continue;
      const today = dayOf(now());
      if (fs.day !== today) { fs.day = today; fs.fetches = 0; delete fs.capLogged; }
      // The one retry of a subscriber-only item is fetched even when `preload` articles are ready (it is a chance for
      // the item to join the list), still at the pace and inside the cap.
      const due = Object.values(fs.items).find(item => item.retryDue && item.inFeed && !item.dismissed && !tried.get(feed.id)?.has(item.key));
      const limited = cold(fs) && (attempts.get(feed.id) ?? 0) >= COLD_TRIES;
      const probeItems = probe ? fs.order.map(key => fs.items[key]).filter(item => item?.inFeed && !item.dismissed && !item.gone &&
        !inFlight.has(item) && stateOf(item) !== 'ready' && stateOf(item) !== 'fetching') : [];
      const first = probe ? probeItems.find(item => stateOf(item) === 'new') ?? probeItems[0] : due ?? (limited ? null : pending(feed)[0]);
      if (!first) continue;
      if (fs.fetches >= capPerDay) {
        if (!fs.capLogged) { fs.capLogged = true; log(`news feed=${feed.id} daily cap reached (${capPerDay} fetches)`); }
        continue;
      }
      return { feed, fs, item: first, due: first === due, probe, timerProbe };
    }
    return null;
  }

  // One fetch at a time over all feeds, a pause after each. A document the user asked for (hooks.busy) goes first: the
  // preload waits until it is done, and picks again afterwards.
  async function pump() {
    if (pumping || closed) return;
    pumping = true;
    try {
      await load();
      while (!closed) {
        if (hooks.busy()) { await sleep(busyMs); continue; }
        const pick = nextPick();
        if (!pick) break;
        const { feed, fs, item, due, probe, timerProbe } = pick;
        if (timerProbe) resumeTeasers(feed.id, fs, '24-hour probe');
        if (probe) manualProbes.delete(feed.id);
        tried.get(feed.id)?.add(item.key) ?? tried.set(feed.id, new Set([item.key]));
        fs.fetches++;
        item.attempts = (item.attempts ?? 0) + 1;
        delete item.retryDue;
        inFlight.add(item);
        let fetched = false;
        try {
          item.recordId = await hooks.fetchArticle({ url: item.link, title: item.title, feed: feed.id, ...(probe && { refetch: true }) });
          if (state.feeds[feed.id] !== fs || feedById(feed.id)?.url !== feed.url) {
            await hooks.drop(item.recordId).catch(() => {});
            continue;
          }
          await hooks.settle(item.recordId, SETTLE_MS);
          fetched = true;
        } catch (error) {
          log(`news feed=${feed.id} fetch refused (${error?.message ?? 'error'})`);
        } finally { inFlight.delete(item); }
        if (state.feeds[feed.id] !== fs || feedById(feed.id)?.url !== feed.url) continue;
        const result = fetched ? stateOf(item) : 'failed';
        const info = fetched && item.recordId ? hooks.info(item.recordId) : null;
        const teaser = info?.status === 'failed' && (info.chromeTeaser || info.paywalled);
        if (teaser) {
          fs.teaserStreak = timerProbe ? SUBSCRIBER_STREAK_STOP : (fs.teaserStreak ?? 0) + 1;
          if (fs.teaserStreak >= SUBSCRIBER_STREAK_STOP) {
            fs.teaserPausedAt = now();
            log(`news feed=${feed.id} paused (subscriber-only)`);
          }
        } else delete fs.teaserStreak;
        if (result === 'subscriber') item.subscriberAt ??= now();
        else if (result === 'ready') delete item.subscriberAt;
        if (result === 'ready' && info) noteArticle(feed, item, info);
        if (result !== 'fetching') {
          fs.recent = [...(fs.recent ?? []), result === 'ready'].slice(-COLD_WINDOW);
          if (!due) attempts.set(feed.id, (attempts.get(feed.id) ?? 0) + 1);
        }
        // A refusal only the PC's Chrome can fix, and the site is not on the Chrome list: stop this feed's
        // preload until the next refresh, and do not count the failure toward MAX_ATTEMPTS. Untried items
        // stay 'new' (opening one still fetches it).
        if (info && !teaser && result === 'failed' && hooks.chromeCanFix?.(item.recordId) && !hooks.chromeListed(item.link)) {
          item.attempts = Math.max(0, (item.attempts ?? 1) - 1);
          item.chromeWait = true;
          if (!paused.has(feed.id)) {
            paused.add(feed.id);
            log(`news feed=${feed.id} paused (site not on the Chrome list)`);
          }
        }
        log(`news feed=${feed.id} preload id=${item.recordId ?? '-'} result=${result} fetched_today=${fs.fetches}`);
        await save();
        if (closed || !nextPick()) break;
        await sleep(paceMs);
      }
    } catch (error) {
      log(`news preload error (${error?.message ?? 'error'})`);
    } finally { pumping = false; }
  }

  // ---- Routes ---------------------------------------------------------------------------------------------------

  const find = (feedId, key) => {
    const feed = typeof feedId === 'string' && ID.test(feedId) ? feedById(feedId) : null;
    const item = feed && typeof key === 'string' && KEY.test(key) ? state.feeds[feed.id]?.items[key] : null;
    if (!feed || !item) throw fail('not found', 404);
    return { feed, item };
  };

  function countsOf(feed) {
    const fs = feedState(feed.id);
    // unread: ready articles whose Reader document has not been opened (Reader list tab row; 2026-12-07).
    const counts = { items: 0, ready: 0, unread: 0, subscriber: 0, failed: 0, fetching: 0 };
    for (const key of fs.order) {
      const item = fs.items[key];
      if (!item?.inFeed || item.dismissed) continue;
      counts.items++;
      const status = stateOf(item);
      if (status === 'ready') {
        counts.ready++;
        const info = item.recordId ? hooks.info(item.recordId) : null;
        if (!info?.opened) counts.unread++;
      } else if (status === 'subscriber') counts.subscriber++;
      else if (status === 'failed') counts.failed++;
      else if (status === 'fetching') counts.fetching++;
    }
    return counts;
  }

  const feedError = (feed, fs) => feed.kind === 'reddit-private' && [404, 410].includes(fs.http) ? 'reddit-private-retired' : fs.error || '';

  function feedAnswer(feed) {
    const fs = feedState(feed.id);
    const sample = fs.order.map(key => fs.items[key]).find(Boolean);
    const site = !feed.preset && !isRedditFeed(feed) && sample?.link ? siteOf({ url: sample.link }) : siteOf(feed);
    const probe = site ? `https://${site}/` : feed.url;
    const chrome = feed.kind === 'reddit' ? !!hooks.redditChromeListed?.(feed.url)
      : !!hooks.chromeListed(probe);
    const access = accessOf(feed);
    const allowance = allowanceOf(feed);
    const meter = meterAnswer(feed);
    return { id: feed.id, name: feed.name, url: feed.kind === 'reddit-private' ? `${new URL(feed.url).origin}/.rss?••••••••` : feed.url,
      kind: kindOf(feed), ...(feed.sort && { sort: feed.sort }), preloadMode: modeOf(feed), access,
      ...(modeOf(feed) !== 'open' && teaserPaused(fs) && { teaserPaused: true }),
      ...(allowance !== null && { allowance }), ...(meter && { meter }),
      summary: modeOf(feed) !== 'open' && !teaserPaused(fs) && summaryMode(fs), ...(feed.preset && { preset: feed.preset }), onlyReadable: feed.onlyReadable,
      refreshedAt: fs.refreshedAt || 0, ...countsOf(feed), error: feedError(feed, fs),
      // false: the articles' site is not on 'Fetch through the PC's Chrome' (only the bridge's own fetch reads it).
      ...(feed.kind !== 'reddit-private' && { site, chrome, ...(chrome && { chromeGranted: hooks.chromeGranted?.(probe) ?? false }) }) };
  }

  async function overview() {
    await load();
    const { feeds, preload } = settings();
    const answered = feeds.map(feedAnswer);
    // Total ready-unopened across feeds (older apps ignore unread; older bridges omit it).
    const unread = answered.reduce((n, feed) => n + (feed.unread || 0), 0);
    const canAddFreePapers = feeds.length < MAX_FEEDS && FREE_PAPERS.some(id => !feeds.some(feed => feed.url === PRESETS[id].url));
    return { ok: true, preload, feeds: answered, unread, canAddFreePapers, canMoveFeeds: true, canAddReddit: true,
      presets: Object.values(PRESETS).map(({ id, name, site, kind, paper, paywall, mode, access }) => ({ id, name, site, kind, paper, paywall, mode, access })) };
  }

  // The headline list: GET /api/reader/news/list?feed=&page=&size=
  async function list(feedId, page, size, { sort = 'source', filter = 'all' } = {}) {
    await load();
    const feed = typeof feedId === 'string' && ID.test(feedId) ? feedById(feedId) : null;
    if (!feed) throw fail('not found', 404);
    const fs = feedState(feed.id);
    // The first list of a feed waits (briefly) for its first read; later ones read again in the background.
    if (!fs.refreshedAt && !(isRedditFeed(feed) && fs.error && now() - fs.checkedAt <= staleMs)) {
      await Promise.race([refresh(feed.id), new Promise(resolve => { const t = setTimeout(resolve, 8000); t.unref?.(); })]);
    }
    else if (now() - fs.checkedAt > staleMs) void refresh(feed.id);
    reconcile(feed);
    // 'When I open it': every headline is listed, nothing was fetched ahead; an unknown one is 'unopened' (marked Summary, a click
    // fetches it). A subscriber-only one is hidden with 'Only articles I can read' on, marked when off.
    const onOpen = modeOf(feed) === 'open';
    const summaries = !onOpen && summaryMode(fs);
    const onDemand = onOpen || teaserPaused(fs);
    const shown = fs.order.map(key => fs.items[key]).filter(item => item && !item.dismissed && (summaries ? item.inFeed : listed(feed, item)));
    const nonDefault = sort !== 'source' || filter !== 'all';
    const rows = (nonDefault ? shown : shown.slice(page * size, (page + 1) * size)).map(item => {
      const status = stateOf(item);
      // 'summary': opening it shows the feed's description (the Preview document), no page load.
      const state = !onDemand && summaries && (status === 'subscriber' || status === 'failed' || status === 'new') ? 'summary'
        : onDemand && status === 'new' ? 'unopened' : status;
      return { key: item.key, title: item.title, state, ...(item.date && { publishedAt: item.date }),
        ...(item.reddit && { reddit: { subreddit: item.reddit.subreddit, score: item.reddit.score, comments: item.reddit.comments,
          image: item.reddit.image, ...(item.reddit.video && { video: true }) } }),
        ...(item.recordId && { id: item.recordId }), ...(item.free && status === 'ready' && { free: true }),
        // opened: the article's Reader record was opened (the tab row's unread count is the ready ones without it). Older bridges send none.
        ...(status === 'ready' && item.recordId && hooks.info(item.recordId)?.opened && { opened: true }) };
    });
    const unread = row => row.state === 'ready' && !row.opened;
    const visible = nonDefault ? rows.filter(row => filter === 'all' || (filter === 'unread' ? unread(row) : row.state === 'ready')) : rows;
    if (sort === 'unread') visible.sort((a, b) => Number(unread(b)) - Number(unread(a)));
    if (sort === 'newest') visible.sort((a, b) => (b.publishedAt || 0) - (a.publishedAt || 0));
    const total = nonDefault ? visible.length : shown.length;
    const access = accessOf(feed);
    const allowance = allowanceOf(feed);
    const meter = meterAnswer(feed);
    return { ok: true, feed: { id: feed.id, name: feed.name, ...(isRedditFeed(feed) && { kind: feed.kind }), access, teaserPaused: !onOpen && teaserPaused(fs),
      ...(allowance !== null && { allowance }), ...(meter && { meter }) },
      items: nonDefault ? visible.slice(page * size, (page + 1) * size) : visible,
      hasMore: (page + 1) * size < total, total, ...(nonDefault && { viewApplied: true }),
      refreshedAt: fs.refreshedAt || 0, ...(fs.error && !shown.length && { error: feedError(feed, fs) }) };
  }

  // A headline the user opened: its article now, ahead of the preload (the preload waits while it is fetched). An
  // item with a document (ready, fetching, or a kept teaser) is just opened; one with none, or a failed one, is fetched.
  async function open(feedId, key, refetch = false, labels) {
    await load();
    const { feed, item } = find(feedId, key);
    if (item.dismissed) throw fail('not found', 404);
    tried.get(feed.id)?.add(item.key);
    const fs = feedState(feed.id);
    const status = stateOf(item);
    const openedFull = () => {
      if (!teaserPaused(fs)) return false;
      resumeTeasers(feed.id, fs, 'full article opened');
      fs.recent = [...(fs.recent ?? []), true].slice(-COLD_WINDOW);
      return true;
    };
    const retryTeaser = teaserPaused(fs) && (status === 'partial' || status === 'subscriber' || status === 'failed');
    const reddit = item.reddit && isRedditFeed(feed);
    const threadAt = reddit ? hooks.info(item.recordId)?.redditThreadAt : undefined;
    const staleThread = reddit && (!Number.isSafeInteger(threadAt) || threadAt < fs.refreshedAt);
    if (item.recordId && (status === 'fetching' || (!refetch && !retryTeaser && !staleThread && status !== 'failed' && status !== 'new'))) {
      return { ok: true, id: item.recordId, state: status };
    }
    if (inFlight.has(item)) throw fail('converting', 409);
    inFlight.add(item);
    try {
      item.gone = false;
      item.recordId = reddit
        ? await hooks.redditDoc({ item, feed: feed.id, refreshedAt: fs.refreshedAt, refetch, labels })
        : await hooks.fetchArticle({ url: item.link, title: item.title, feed: feed.id, refetch: refetch || retryTeaser });
    } catch (error) {
      throw fail(error?.code ?? 'address refused: public https sites only', error?.status ?? 400);
    } finally { inFlight.delete(item); }
    if (state.feeds[feedId] !== fs || feedById(feedId)?.url !== feed.url) {
      await hooks.drop(item.recordId).catch(() => {});
      throw fail('not found', 404);
    }
    // Meter count once the article is ready (a user open does not wait on settle; the preload path already does).
    const id = item.recordId;
    if (id) {
      void hooks.settle(id, SETTLE_MS).then(async () => {
        if (state.feeds[feedId] === fs && item.recordId === id && stateOf(item) === 'ready') {
          delete item.subscriberAt;
          noteArticle(feed, item, hooks.info(id));
          const resumed = openedFull();
          await save();
          if (resumed) void pump();
        }
      }).catch(() => {});
    }
    log(`news feed=${feed.id} open id=${item.recordId}`);
    await save();
    return { ok: true, id: item.recordId, state: stateOf(item) };
  }

  async function dismiss(feedId, key) {
    await load();
    const { item } = find(feedId, key);
    item.dismissed = true;
    await save();
    void pump();
    return { ok: true };
  }

  // The feed's description as a short document, for an article that could not be fetched. `label` is the interface
  // language's word for 'Preview' (the app sends it; the bridge has no translations).
  async function preview(feedId, key, label) {
    await load();
    const { feed, item } = find(feedId, key);
    if (item.dismissed) throw fail('not found', 404);
    const word = cleanName(label).slice(0, 30) || 'Preview';
    if (item.previewId && hooks.info(item.previewId)) return { ok: true, id: item.previewId };
    const text = [`# ${word}: ${item.title}`, item.author && `${item.author}`, item.desc || item.title, `[${word}] ${new URL(item.link).hostname}`]
      .filter(Boolean).join('\n\n');
    item.previewId = await hooks.previewDoc({ title: `${word}: ${item.title}`.slice(0, 200), text, feed: feed.id });
    if (state.feeds[feedId]?.items[key] !== item || feedById(feedId)?.url !== feed.url) {
      await hooks.drop(item.previewId).catch(() => {});
      throw fail('not found', 404);
    }
    await save();
    return { ok: true, id: item.previewId };
  }

  // Serialize News changes through the read/modify/write, including overlapping adds from different clients.
  function change(body) {
    const run = changing.then(() => applyChange(body));
    changing = run.catch(() => {});
    return run;
  }

  async function applyChange(body) {
    await load();
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw fail('bad request', 400);
    const keys = ['add', 'edit', 'addFreePapers', 'retry', 'remove', 'move', 'preload', 'onlyReadable', 'preloadMode', 'access', 'allowance'].filter(name => Object.hasOwn(body, name));
    if (keys.length !== 1) throw fail('unknown setting', 400);
    if (keys[0] === 'retry') {
      const id = body.retry;
      if (typeof id !== 'string' || !ID.test(id) || !feedById(id)) throw fail('not found', 404);
      const fs = feedState(id);
      if (teaserPaused(fs)) {
        resumeTeasers(id, fs, 'manual retry');
        manualProbes.add(id);
        tried.delete(id);
        attempts.delete(id);
        await save();
        void pump();
      }
      return overview();
    }
    const current = settings();
    const next = { ...current, feeds: current.feeds.map(feed => ({ ...feed })) };
    const added = [];
    let removed = null;
    let edited = null;
    const append = fields => {
      const feed = newFeed(fields, deps.newId(), now());
      next.feeds.push(feed);
      added.push(feed.id);
    };
    if (keys[0] === 'addFreePapers') {
      if (body.addFreePapers !== true) throw fail('bad request', 400);
      for (const id of FREE_PAPERS) {
        if (next.feeds.length >= MAX_FEEDS) break;
        const preset = PRESETS[id];
        if (!next.feeds.some(feed => feed.url === preset.url)) append({ ...preset, preset: id });
      }
      if (!added.length) return overview();
    } else if (keys[0] === 'add') {
      const input = body.add;
      if (!input || typeof input !== 'object') throw fail('bad request', 400);
      let url, name, preset, sort, kind = 'rss', mode = 'ahead', access = 'free';
      if (isRedditFeed(input)) {
        const fields = input.kind === 'reddit' ? subredditFeed(unwrapFeedAddress(input.subreddit), input.sort) : privateRedditFeed(unwrapFeedAddress(input.url));
        if (!fields) throw fail(input.kind === 'reddit' ? 'invalid subreddit or sort' : 'invalid Reddit front-page RSS link', 400);
        ({ url, name, kind, sort } = fields);
        mode = 'open';
      } else if (input.preset !== undefined) {
        const found = Object.hasOwn(PRESETS, input.preset) ? PRESETS[input.preset] : null;
        if (!found) throw fail('unknown preset', 400);
        ({ url, name } = found);
        preset = found.id;
        kind = found.kind === 'page' ? 'page' : 'rss';
        mode = found.mode;
        access = found.access;
      } else {
        if (input.kind !== undefined && input.kind !== 'rss' && input.kind !== 'page') throw fail('bad request', 400);
        const address = unwrapFeedAddress(input.url);
        const reddit = subredditFeed(address);
        if (reddit) {
          ({ url, name, kind, sort } = reddit);
          name = cleanName(input.name) || name;
          mode = 'open';
        } else {
          url = await publicFeedUrl(address);
          name = cleanName(input.name) || new URL(url).hostname;
          kind = input.kind === 'page' ? 'page' : 'rss';
          access = presetForUrl(url)?.access ?? 'free';
        }
      }
      if (next.feeds.length >= MAX_FEEDS && !next.feeds.some(feed => feed.url === url && preset && !feed.preset)) throw fail(`at most ${MAX_FEEDS} feeds`, 400);
      const same = next.feeds.find(feed => feed.url === url || (kind === 'reddit-private' && feed.kind === kind));
      if (same) {
        // The same address added by hand before: a preset joins it (the user's name stays); an address already a preset is a duplicate.
        if (!preset || same.preset) throw fail('feed already added', 409);
        same.preset = preset;
        if (kind === 'page') same.kind = 'page';
        same.preloadMode = mode;
        same.access = access;
        if (!same.name || same.name === new URL(url).hostname) same.name = name;
        await deps.saveNews(next);
        return overview();
      }
      append({ url, name, preset, kind, mode, access, sort });
    } else if (keys[0] === 'edit') {
      const { id, url: input } = body.edit ?? {};
      const target = next.feeds.find(feed => feed.id === id);
      if (!target) throw fail('not found', 404);
      const address = unwrapFeedAddress(input);
      const reddit = target.kind === 'reddit-private' ? privateRedditFeed(address) : subredditFeed(address, target.sort ?? null);
      if (isRedditFeed(target) && !reddit) throw fail(target.kind === 'reddit' ? 'invalid subreddit or sort' : 'invalid Reddit front-page RSS link', 400);
      const url = reddit?.url ?? await publicFeedUrl(address);
      if (url === target.url) return overview();
      if (next.feeds.some(feed => feed.id !== id && feed.url === url)) throw fail('feed already added', 409);
      // Preset URL rules belong to the address. Keep the user's feed preferences and its slot.
      const oldPreset = PRESETS[target.preset];
      const defaultName = target.kind === 'reddit' ? `r/${target.canonicalSubreddit ?? subredditName(new URL(target.url).pathname)}`
        : oldPreset?.name ?? new URL(target.url).hostname;
      delete target.preset;
      delete target.canonicalSubreddit;
      if (reddit) {
        target.kind = reddit.kind;
        if (reddit.sort) target.sort = reddit.sort;
      }
      if (target.name === defaultName) target.name = reddit?.name ?? presetForUrl(url)?.name ?? new URL(url).hostname;
      target.url = url;
      edited = id;
    } else if (keys[0] === 'remove') {
      if (typeof body.remove !== 'string' || !ID.test(body.remove) || !next.feeds.some(feed => feed.id === body.remove)) throw fail('not found', 404);
      removed = body.remove;
      next.feeds = next.feeds.filter(feed => feed.id !== removed);
    } else if (keys[0] === 'move') {
      const { id, direction } = body.move ?? {};
      if (typeof id !== 'string' || !ID.test(id) || !['up', 'down'].includes(direction)) throw fail('bad request', 400);
      const at = next.feeds.findIndex(feed => feed.id === id);
      if (at < 0) throw fail('not found', 404);
      const step = direction === 'up' ? -1 : 1;
      const metered = accessOf(next.feeds[at]) === 'metered';
      // Swap only matching tab slots, even when the other tab has feeds between them.
      let to = at + step;
      while (to >= 0 && to < next.feeds.length && (accessOf(next.feeds[to]) === 'metered') !== metered) to += step;
      if (to < 0 || to >= next.feeds.length) return overview();
      [next.feeds[at], next.feeds[to]] = [next.feeds[to], next.feeds[at]];
    } else if (keys[0] === 'preload') {
      if (!Number.isInteger(body.preload) || body.preload < 0 || body.preload > MAX_PRELOAD) throw fail(`preload 0 to ${MAX_PRELOAD}`, 400);
      next.preload = body.preload;
    } else if (keys[0] === 'preloadMode') {
      const input = body.preloadMode;
      const target = input && typeof input.id === 'string' ? next.feeds.find(feed => feed.id === input.id) : null;
      if (!target || isRedditFeed(target) || !PRELOAD_MODES.includes(input.value)) throw fail('bad request', 400);
      target.preloadMode = input.value;
    } else if (keys[0] === 'access') {
      const input = body.access;
      const target = input && typeof input.id === 'string' ? next.feeds.find(feed => feed.id === input.id) : null;
      if (!target || isRedditFeed(target) || !ACCESS_TYPES.includes(input.value)) throw fail('bad request', 400);
      target.access = input.value;
      if (input.value !== 'metered') delete target.allowance;
    } else if (keys[0] === 'allowance') {
      const input = body.allowance;
      const target = input && typeof input.id === 'string' ? next.feeds.find(feed => feed.id === input.id) : null;
      if (!target || accessOf(target) !== 'metered') throw fail('bad request', 400);
      if (input.value === null || input.value === undefined || input.value === '') { delete target.allowance; }
      else if (!Number.isInteger(input.value) || input.value < 1 || input.value > MAX_ALLOWANCE) throw fail(`allowance 1 to ${MAX_ALLOWANCE}`, 400);
      else target.allowance = input.value;
    } else {
      const input = body.onlyReadable;
      const target = input && typeof input.id === 'string' ? next.feeds.find(feed => feed.id === input.id) : null;
      if (!target || isRedditFeed(target) || typeof input.value !== 'boolean') throw fail('bad request', 400);
      target.onlyReadable = input.value;
    }
    await deps.saveNews(next);
    if (removed) await forget(removed);
    if (edited) {
      await forget(edited);
      // A previous read may still be waiting on the network. Refresh after it releases its slot.
      const id = edited;
      if (refreshing.has(id)) void refreshing.get(id).then(() => refresh(id), () => refresh(id));
      else void refresh(id);
    }
    if (added.length) for (const id of added) void refresh(id);
    else if (keys[0] === 'preload' || keys[0] === 'preloadMode') void pump();
    return overview();
  }

  async function publicFeedUrl(address) {
    const url = feedUrl(address);
    if (!url || hasRedditFeedKey(url)) throw fail('https feed address only', 400);
    try { await deps.checkPublic(url); } catch { throw fail('address refused: public https sites only', 400); }
    return url;
  }

  // A removed feed: its items and their documents go (only records that carry `news`), its state with them.
  async function forget(feedId) {
    const fs = state.feeds[feedId];
    delete state.feeds[feedId];
    tried.delete(feedId);
    paused.delete(feedId);
    manualProbes.delete(feedId);
    attempts.delete(feedId);
    if (!fs) return;
    for (const item of Object.values(fs.items)) {
      if (item.recordId) await hooks.drop(item.recordId).catch(() => {});
      if (item.previewId) await hooks.drop(item.previewId).catch(() => {});
    }
    await save();
  }

  // The Chrome list changed (POST /api/reader/settings with browserSites). A feed whose site is now
  // listed: items that failed because Chrome was needed become candidates at once, with their tries reset.
  async function chromeListChanged() {
    await load();
    let resume = false;
    for (const feed of settings().feeds) {
      const fs = state.feeds[feed.id];
      if (!fs) continue;
      const sample = fs.order.map(key => fs.items[key]).find(item => item?.link);
      if (!sample || !hooks.chromeListed(sample.link)) continue;
      paused.delete(feed.id);
      for (const item of Object.values(fs.items)) {
        if (!item.chromeWait) continue;
        delete item.chromeWait;
        item.attempts = 0;
        tried.get(feed.id)?.delete(item.key);
        resume = true;
      }
    }
    if (resume) void pump();
  }

  return {
    parseFeed, refresh, refreshAll, pump, overview, list, open, dismiss, preview, change, chromeListChanged,
    feedCount: () => settings().feeds.length,
    // Bridge start: read every feed now and then every 30 minutes. No feed, no request.
    start() {
      if (timer || closed) return;
      if (settings().feeds.length) void refreshAll();
      timer = setInterval(() => { if (settings().feeds.length) void refreshAll(); }, refreshEveryMs);
      timer.unref?.();
    },
    async close() {
      closed = true;
      clearInterval(timer);
      timer = null;
      await saving;
    },
    // Tests: wait until the preload pump is idle.
    async idle() {
      while (pumping || refreshing.size) await Promise.allSettled([...refreshing.values(), new Promise(resolve => setTimeout(resolve, 5))]);
      await saving;
    },
    // Tests and the Reader: the item and its state.
    peek: () => state,
  };
}
