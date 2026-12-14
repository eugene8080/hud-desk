import { DOMParser, parseHTML } from 'linkedom';

const ORIGIN = 'https://www.reddit.com';
const HOSTS = new Set(['reddit.com', 'www.reddit.com', 'old.reddit.com', 'rss.reddit.com']);
const redditHost = host => /(?:^|\.)reddit\.com\.?$/i.test(host);
const SUBREDDIT = /^[a-z0-9_]{2,21}$/i;
const POST = /^\/r\/([a-z0-9_]{2,21})\/comments\/([a-z0-9]+)(?:\.json)?(?:\/|$)/i;
const IMAGE = /\.(?:png|jpe?g|gif|webp|avif)(?:$|[?#])|^https:\/\/(?:i|preview)\.redd\.it\//i;
const MEDIA_HOST = /^(?:(?:i|v|media|preview|external-preview)\.redd\.it|i\.imgur\.com)$/i;
const VIDEO = /\.(?:mp4|gif|gifv)(?:$|[?#])|[?&]format=mp4(?:&|$)/i;
const MAX_MEDIA = 20;
const SORTS = new Set(['hot', 'new', 'top']);
const MAX_POSTS = 100;
const MAX_COMMENTS = 100;
const MAX_THREAD_DEPTH = 64;
export const REDDIT_AGENT = 'HUD Desk Reader/1.0';

function urlOf(value, base) {
  if (typeof value !== 'string' || !value || value.length > 4096) return null;
  try {
    const url = new URL(value.trim(), base);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
    if (redditHost(url.hostname)) url.hostname = url.hostname.replace(/\.$/, '');
    url.hash = '';
    return url;
  } catch { return null; }
}

// Without an explicit sort, the generic News form supplies a URL. Keep the sort in a listing URL, or use Hot
// for a community address or share URL. The share code never needs to be resolved or kept.
export function subredditFeed(value, sort = null) {
  if (typeof value !== 'string' || (sort !== null && !SORTS.has(sort))) return null;
  const typed = value.trim();
  const address = /^(?:www\.|old\.)?reddit\.com\//i.test(typed) ? `https://${typed}` : typed;
  const url = urlOf(address, /^\/?r\//i.test(address) ? ORIGIN : undefined);
  if (url && (!HOSTS.has(url.hostname) || hasRedditFeedKey(url.href))) return null;
  const match = url ? /^\/r\/([a-z0-9_]{2,21})(?:\/(hot|new|top)|\/s\/[a-z0-9_-]+)?\/?$/i.exec(url.pathname)
    : sort && /^(?:\/?r\/)?([a-z0-9_]{2,21})(?:\/(hot|new|top))?\/?$/i.exec(typed);
  if (!match) return null;
  const name = match[1].toLowerCase();
  const selected = sort ?? match[2]?.toLowerCase() ?? 'hot';
  return { name: `r/${name}`, url: `${ORIGIN}/r/${name}/${selected}/${selected === 'top' ? '?t=day' : ''}`,
    kind: 'reddit', sort: selected };
}

export function hasRedditFeedKey(value) {
  const url = urlOf(value);
  return !!(url && redditHost(url.hostname) && [...url.searchParams.keys()].some(key => /^(?:feed|token_v2|reddit_session)$/i.test(key)));
}

export function privateRedditFeed(value) {
  const url = urlOf(value);
  if (!url || !HOSTS.has(url.hostname) || url.pathname !== '/.rss') return null;
  const feed = url.searchParams.getAll('feed');
  const user = url.searchParams.getAll('user');
  if (url.searchParams.size !== 2 || feed.length !== 1 || user.length !== 1 ||
      !/^[a-z0-9_-]{1,256}$/i.test(feed[0]) || !/^[a-z0-9_-]{1,30}$/i.test(user[0])) return null;
  return { name: 'Your Reddit front page', url: url.href, kind: 'reddit-private' };
}

export function redditPostUrl(value) {
  const url = urlOf(value, ORIGIN);
  const post = url && HOSTS.has(url.hostname) && POST.exec(url.pathname);
  // The post ID is stable across titles, redirects and tracking parameters.
  return post ? `${ORIGIN}/r/${post[1].toLowerCase()}/comments/${post[2].toLowerCase()}/` : null;
}

// Feed sources can supply asset addresses but cannot turn the Reader into a general image fetcher.
export function redditMediaUrl(value) {
  const url = urlOf(typeof value === 'string' ? value.replaceAll('&amp;', '&') : value);
  if (!url || !MEDIA_HOST.test(url.hostname)) return null;
  if (url.hostname === 'v.redd.it' && !/\.mp4$/i.test(url.pathname)) return null;
  if (url.hostname === 'i.imgur.com' && /\.gifv$/i.test(url.pathname)) url.pathname = url.pathname.slice(0, -1);
  if (url.hostname === 'i.imgur.com' && !/\.(?:png|jpe?g|gif|webp|avif|mp4)$/i.test(url.pathname)) return null;
  return url.href;
}

export function redditMedia(items, video = false) {
  const seen = new Set();
  const media = [];
  for (const item of items) {
    const url = redditMediaUrl(typeof item === 'string' ? item : item?.url);
    if (!url || seen.has(url)) continue;
    seen.add(url);
    media.push({ url, video: video || item?.video === true || VIDEO.test(url) });
    if (media.length === MAX_MEDIA) break;
  }
  return media;
}

const single = (value, max) => typeof value === 'string'
  ? value.replace(/[\x00-\x1f\x7f-\x9f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '';
const bodyText = value => typeof value === 'string'
  ? value.replace(/\r\n?/g, '\n').replace(/[^\S\n]+/g, ' ').replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f]/g, '').trim() : '';
const text = (node, selector) => node?.querySelector(selector)?.textContent ?? '';
const attr = (node, name) => node?.getAttribute(name) || '';
const integer = value => /^-?\d+$/.test(String(value ?? '').trim()) && Number.isSafeInteger(Number(value)) ? Number(value) : null;
const dateOf = value => Number.isFinite(value) && value > 0 ? value * 1000 : Date.parse(value) || 0;

const userName = value => typeof value === 'string' && /^[\w-]{1,32}$/.test(value) ? value : '';

function postItem({ title: titleText, permalink, destination, subreddit, date, body, author, score, comments, image, media = [] }) {
  const link = redditPostUrl(permalink);
  const title = single(titleText, 240);
  if (!link || !title) return null;
  const community = String(subreddit || '').replace(/^r\//i, '');
  const url = urlOf(destination, ORIGIN);
  const images = media.length ? media : redditMedia([destination]);
  const isImage = image || images.length > 0 || !!(url && IMAGE.test(url.href));
  const external = url && !isImage && !redditHost(url.hostname) && !/(?:^|\.)redd\.it$/.test(url.hostname) ? url.href : '';
  return { title, link, date: date || 0, desc: bodyText(body), author: userName(author),
    reddit: { subreddit: SUBREDDIT.test(community) ? community : POST.exec(new URL(link).pathname)[1],
      score: integer(score), comments: integer(comments), image: !!isImage,
      ...(images.length && { media: images }), ...(images[0]?.video && { video: true }), ...(external && { external }) } };
}

function jsonPost(post) {
  if (!post || post.hidden === true || post.promoted === true) return null;
  const destination = post.is_self ? '' : post.url_overridden_by_dest ?? post.url;
  const gallery = Array.isArray(post.gallery_data?.items) ? post.gallery_data.items.flatMap(item => {
    const entry = post.media_metadata?.[item?.media_id]?.s;
    return entry ? [entry.mp4 || entry.gif || entry.u] : [];
  }) : [];
  const clip = post.secure_media?.reddit_video ?? post.media?.reddit_video ?? post.preview?.reddit_video_preview;
  const media = gallery.length ? redditMedia(gallery) : redditMedia([clip?.fallback_url, destination], !!clip);
  if (!media.length && (clip || post.post_hint === 'image')) media.push(...redditMedia([post.preview?.images?.[0]?.source?.url], !!clip));
  return postItem({ title: post.title, permalink: post.permalink, destination, media,
    subreddit: post.subreddit, date: dateOf(post.created_utc), body: post.selftext, author: post.author, score: post.score, comments: post.num_comments,
    image: post.post_hint === 'image' || post.is_gallery === true });
}

function htmlPost(node) {
  if (node.hasAttribute('is-promoted') || node.classList.contains('promoted')) return null;
  const old = node.classList.contains('link');
  const titleNode = node.querySelector(old ? 'a.title' : '[slot="title"], [slot="full-post-link"]');
  const titleLink = titleNode?.matches('a[href]') ? titleNode : titleNode?.querySelector('a[href]');
  const type = attr(node, 'post-type');
  const destination = type === 'text' ? '' : attr(node, 'content-href') || (old ? attr(titleNode, 'href') : '');
  return postItem({ title: attr(node, 'post-title') || titleNode?.textContent,
    permalink: attr(node, 'permalink') || attr(node, 'data-permalink') || attr(titleLink, 'href'),
    destination, media: htmlMedia(node, type, destination),
    subreddit: attr(node, 'subreddit-name') || attr(node, 'subreddit-prefixed-name') || attr(node, 'data-subreddit'),
    date: dateOf(attr(node, 'created-timestamp') || attr(node.querySelector('time'), 'datetime')),
    body: prose(node.querySelector('[slot="text-body"], .expando .md')), author: attr(node, 'author') || text(node, 'a.author'),
    score: attr(node, 'score') || attr(node, 'data-score'), comments: attr(node, 'comment-count') || attr(node, 'data-comments-count'),
    image: /^(?:image|gallery)$/i.test(type) || node.classList.contains('image') });
}

function htmlMedia(node, type, destination) {
  if (!node) return [];
  const gallery = node.querySelector('gallery-carousel, shreddit-gallery-carousel, [data-gallery]');
  if (gallery) {
    const slides = [...gallery.querySelectorAll('img')].map(img => attr(img, 'src') || attr(img, 'data-src'));
    const images = redditMedia(slides);
    if (images.length) return images;
  }
  const motion = /video|gif/i.test(type);
  const player = motion ? node.querySelector('shreddit-player, video') : null;
  const videos = [attr(player?.querySelector('source[type="video/mp4"]'), 'src'), attr(player, 'src'), destination];
  const direct = redditMedia(videos, motion);
  if (direct.length) return [direct[0]];
  if (!motion && !/image|gallery/i.test(type)) return [];
  const img = node.querySelector('[slot="post-media-container"] img, [slot="post-media"] img, img[id^="post-image"], img[alt^="r/"]');
  return redditMedia([attr(player, 'poster') || attr(player, 'poster-url') || attr(img, 'src') || attr(img, 'data-src')], motion);
}

// Keep paragraph breaks from the page. Reddit text/comments are quoted as plain text and images are omitted.
function prose(element) {
  if (!element) return '';
  const parts = [];
  function walk(node) {
    if (node.nodeType === 3) { parts.push(node.textContent); return; }
    if (node.nodeType !== 1 || /^(?:SCRIPT|STYLE)$/i.test(node.nodeName)) return;
    if (/^BR$/i.test(node.nodeName)) { parts.push('\n'); return; }
    const block = /^(?:P|DIV|LI|PRE|BLOCKQUOTE|H[1-6])$/i.test(node.nodeName);
    if (block) parts.push('\n\n');
    for (const child of node.childNodes) walk(child);
    if (block) parts.push('\n\n');
  }
  walk(element);
  return parts.join('').replace(/(?:\n[ \t]*){3,}/g, '\n\n').trim();
}

function rssItems(source) {
  const doc = new DOMParser().parseFromString(source, 'text/xml');
  return [...doc.querySelectorAll('entry, item')].map(entry => {
    const permalink = attr(entry.querySelector('link[rel="alternate"], link[href]'), 'href') || text(entry, 'link');
    const content = text(entry, 'content, description');
    const { document } = parseHTML(`<body>${content}</body>`);
    const anchors = [...document.querySelectorAll('a[href]')];
    const destination = attr(anchors.find(anchor => /^\[?link\]?$/i.test(anchor.textContent.trim())), 'href');
    const category = entry.querySelector('category');
    return postItem({ title: text(entry, 'title'), permalink, destination,
      subreddit: attr(category, 'term') || category?.textContent, date: dateOf(text(entry, 'published, updated, pubDate')),
      body: prose(document.querySelector('.md')), author: text(entry, 'author > name').replace(/^\/?u\//, ''),
      score: text(entry, 'score'), comments: text(entry, 'num_comments'),
      image: !!destination && IMAGE.test(destination) });
  });
}

function payload(bytes) {
  const source = String(bytes ?? '').replace(/^\ufeff/, '').trim();
  if (/^[\[{]/.test(source)) return { json: JSON.parse(source) };
  if (/^(?:<\?xml[^>]*>\s*)?<(?:rss|feed)\b/i.test(source) && !/<!\s*(?:DOCTYPE|ENTITY)\b/i.test(source)) return { rss: source };
  const { document } = parseHTML(source);
  // The browser or a JSON viewer can put the response inside a display wrapper.
  // Try the visible JSON text without letting an unrelated code sample suppress the HTML listing.
  if (document.querySelector('shreddit-post, #siteTable, shreddit-comment')) return { document };
  const isListing = value => value?.kind === 'Listing' || Array.isArray(value?.data?.children);
  for (const node of document.querySelectorAll('body pre')) {
    const candidate = node.textContent.replace(/^\ufeff/, '').trim();
    if (!/^[\[{]/.test(candidate)) continue;
    try {
      const value = JSON.parse(candidate);
      if (isListing(value) || (Array.isArray(value) && isListing(value[0])) || value?.error === 403) {
        return { json: value };
      }
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
    }
  }
  return { document };
}

function htmlListing(document) {
  const cards = [...document.querySelectorAll('shreddit-post, #siteTable > .thing.link')];
  const items = cards.map(htmlPost).filter(Boolean);
  if (items.length) return items;
  const links = document.querySelectorAll('main a[slot="title"], main a[data-testid="post-title"], main a[slot="full-post-link"], main h2 a, main h3 a');
  // A card can contain its own title, body links and a nested crosspost. Read standalone titles only.
  for (const link of links) {
    if (link.closest('shreddit-post, [is-promoted], .promoted, shreddit-comment, nav, aside')) continue;
    const item = postItem({ title: link.textContent.trim() || attr(link, 'aria-label'), permalink: attr(link, 'href') });
    if (item) items.push(item);
  }
  return items.length || document.querySelector('#siteTable') ? items : null;
}

export function redditListingMatches(expected, actual) {
  const url = urlOf(actual);
  if (!url || !HOSTS.has(url.hostname) || hasRedditFeedKey(url.href)) return false;
  url.pathname = url.pathname.replace(/\.json\/?$/i, '/');
  return subredditFeed(url.href)?.url === expected;
}

export function parseRedditListing(bytes, { privateFeed = false, feedUrl } = {}) {
  let content;
  try { content = payload(bytes); } catch (error) {
    if (error instanceof SyntaxError) return null;
    throw error;
  }
  const { json, rss, document } = content;
  if (!privateFeed && document?.querySelector('input[name="js_challenge"], #challenge-form, [id^="cf-chl-"]')) {
    return { items: [], verification: true };
  }
  if (privateFeed && !rss && !Array.isArray(json?.data?.children)) return null; // A sign-in or error page is not the private front page.
  const items = rss ? rssItems(rss) : Array.isArray(json?.data?.children)
    ? json.data.children.filter(item => item?.kind === 't3').map(item => jsonPost(item.data))
    : document && htmlListing(document);
  if (!items) {
    // Reddit can answer with a 200 shell and a JavaScript redirect when the spelling needs normalizing.
    if (!privateFeed && document?.getElementById('shreddit-redirect')) {
      const canonical = urlOf(attr(document.getElementById('canonical-url-updater'), 'value'), ORIGIN);
      if (canonical?.origin === ORIGIN && subredditFeed(canonical.href) &&
          (!feedUrl || canonical.pathname.toLowerCase() === new URL(feedUrl).pathname.toLowerCase())) {
        return { items: [], canonicalPath: canonical.pathname };
      }
    }
    // This is Reddit's rendered access page, which can be uploaded to the bridge with HTTP 200.
    if (!privateFeed && (json?.error === 403 || (document?.body?.textContent ?? '').includes("You've been blocked by network security."))) {
      return { items: [], denied: true };
    }
    return null;
  }
  const community = feedUrl && new URL(feedUrl).pathname.split('/')[2];
  const accepted = new Map();
  for (const item of items) {
    if (item && (!community || POST.exec(new URL(item.link).pathname)?.[1] === community) && !accepted.has(item.link)) {
      accepted.set(item.link, item);
    }
    if (accepted.size === MAX_POSTS) break;
  }
  if (items.length && !accepted.size) return null;
  return { items: [...accepted.values()], html: !!document, format: document ? 'html' : rss ? 'rss' : 'json' };
}

// Reddit returns Markdown escapes in JSON and entities in both JSON and HTML. Protect angle
// brackets before using the HTML parser so pasted tags are displayed as text.
function redditText(value) {
  if (typeof value !== 'string') return '';
  const plain = value.replace(/\\([\x21-\x2f\x3a-\x40\x5b-\x60\x7b-\x7e])/g, '$1');
  const safe = plain.replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  return bodyText(parseHTML(`<p>${safe}</p>`).document.documentElement.textContent);
}

function comment(body, author, op, depth) {
  const cleaned = redditText(body);
  const name = userName(author);
  if (!name || !cleaned || /^\[(?:deleted|removed)\]$/i.test(cleaned)) return null;
  return { author: name, op, depth, body: cleaned };
}

function jsonComments(rows, author) {
  const comments = [];
  function walk(children, depth, root) {
    if (!Array.isArray(children) || depth >= MAX_THREAD_DEPTH) return;
    for (const item of children) {
      if (comments.length >= MAX_COMMENTS) break;
      const group = root ?? comments.length;
      const data = item?.data;
      if (item?.kind === 'more') {
        const count = integer(data?.count) ?? data?.children?.length ?? 0;
        if (count > 0) comments.push({ more: count, depth, group });
      } else if (item?.kind === 't1' && data) {
        const row = !data.stickied && comment(data.body, data.author, data.is_submitter === true || data.author === author, depth);
        if (row) comments.push({ ...row, group });
        walk(data.replies?.data?.children, depth + 1, group);
      }
    }
  }
  walk(rows, 1);
  return comments;
}

function htmlComments(document, author) {
  const selector = 'shreddit-comment, .commentarea .thing.comment';
  const rows = [];
  const groups = new Map();
  for (const node of document.querySelectorAll(`${selector}, .commentarea .morechildren, shreddit-more-comments`)) {
    if (rows.length >= MAX_COMMENTS) break;
    let depth = 1;
    let root = node;
    for (let parent = node.parentElement?.closest(selector); parent && depth < MAX_THREAD_DEPTH; parent = parent.parentElement?.closest(selector)) {
      root = parent;
      depth++;
    }
    if (!groups.has(root)) groups.set(root, groups.size);
    const group = groups.get(root);
    if (!node.matches('shreddit-comment, .thing.comment')) {
      const count = integer(attr(node, 'count') || /\b\d+\b/.exec(node.textContent)?.[0]);
      if (count > 0) rows.push({ more: count, depth, group });
      continue;
    }
    const own = candidate => candidate.closest(selector) === node;
    const name = attr(node, 'author') || [...node.querySelectorAll('a.author')].find(own)?.textContent;
    const body = [...node.querySelectorAll('[slot="comment"], [slot="comment-body"], .usertext-body .md')].find(own);
    const row = !node.hasAttribute('stickied') && !node.classList.contains('stickied') &&
      comment(prose(body), name, node.hasAttribute('is-op') || name === author, depth);
    if (row) rows.push({ ...row, group });
  }
  return rows;
}

export function parseRedditThread(bytes) {
  const { json, document } = payload(bytes);
  const post = json ? jsonPost(json[0]?.data?.children?.[0]?.data) : null;
  const data = json?.[1]?.data?.children;
  const pagePost = document?.querySelector('shreddit-post, .sitetable .thing.link');
  if (!pagePost && !Array.isArray(data)) return null;
  const author = post?.author || userName(attr(pagePost, 'author') || text(pagePost, 'a.author'));
  const body = post?.desc || prose(pagePost?.querySelector('[slot="text-body"], .usertext-body .md'));
  const media = post?.reddit?.media ?? htmlMedia(pagePost, attr(pagePost, 'post-type'), attr(pagePost, 'content-href'));
  const comments = Array.isArray(data) ? jsonComments(data, author) : htmlComments(document, author);
  return { author, body, media, comments };
}

const label = (value, fallback) => single(value, 60) || fallback;

export function redditDocument(post, details, article, labels) {
  const blocks = [`# ${redditText(post.title)}`];
  const author = details?.author || post.author;
  const body = redditText(details?.body || post.body).replaceAll('\n', '\n  ');
  const content = [];
  if (post.media?.length) {
    content.push(post.media.map((item, i) => item.video ? `[Image ${i + 1} · ${label(labels?.video, 'video')}]` : `[Image ${i + 1}]`).join(author ? '\n  ' : '\n'));
  } else if (post.image) content.push(`[${label(labels?.image, 'image')}]`);
  if (body) content.push(body);
  if (content.length || author) blocks.push(`${author ? `u/${author}: ` : ''}${content.join(' ') || label(labels?.postUnavailable, 'Post text unavailable')}`);
  if (article) blocks.push(article);
  else if (post.external) blocks.push(label(labels?.articleUnavailable, 'Linked article unavailable'));
  if (details?.comments.length) {
    const rows = details.comments.map((row, i, comments) => {
      const depth = '-'.repeat(Math.min(4, row.depth));
      const gap = i > 0 && row.group !== comments[i - 1].group ? '\n' : '';
      if (row.more) return `${gap}${depth}${label(labels?.moreReplies, '… {0} more replies').replace('{0}', String(row.more))}`;
      return `${gap}${depth}u/${row.author}${row.op ? ' {OP}' : ''}: ${row.body.replaceAll('\n', '\n  ')}`;
    });
    blocks.push(rows.join('\n'));
  }
  if (blocks.length === 1) blocks.push(label(labels?.postUnavailable, 'Post text unavailable'));
  return blocks.join('\n');
}
