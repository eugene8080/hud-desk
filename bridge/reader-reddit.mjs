import { DOMParser, parseHTML } from 'linkedom';

const ORIGIN = 'https://www.reddit.com';
const HOSTS = new Set(['reddit.com', 'www.reddit.com', 'old.reddit.com', 'rss.reddit.com']);
const redditHost = host => /(?:^|\.)reddit\.com\.?$/i.test(host);
const SUBREDDIT = /^[a-z0-9_]{2,21}$/i;
const POST = /^\/r\/([a-z0-9_]{2,21})\/comments\/([a-z0-9]+)(?:\/|$)/i;
const IMAGE = /\.(?:png|jpe?g|gif|webp|avif)(?:$|[?#])|^https:\/\/(?:i|preview)\.redd\.it\//i;
const MEDIA_HOST = /^(?:(?:i|v|media|preview|external-preview)\.redd\.it|i\.imgur\.com)$/i;
const VIDEO = /\.(?:mp4|gif|gifv)(?:$|[?#])|[?&]format=mp4(?:&|$)/i;
const MAX_MEDIA = 20;
const SORTS = new Set(['hot', 'new', 'top']);
const MAX_POSTS = 100;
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
const bodyText = (value, max) => typeof value === 'string'
  ? value.replace(/[^\S\r\n]+/g, ' ').replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f]/g, '').trim().slice(0, max) : '';
const text = (node, selector) => node?.querySelector(selector)?.textContent ?? '';
const attr = (node, name) => node?.getAttribute(name) || '';
const integer = value => /^-?\d+$/.test(String(value ?? '').trim()) && Number.isSafeInteger(Number(value)) ? Number(value) : null;
const dateOf = value => Number.isFinite(value) && value > 0 ? value * 1000 : Date.parse(value) || 0;

function postItem({ title: titleText, permalink, destination, subreddit, date, body, score, comments, image, media = [] }) {
  const link = redditPostUrl(permalink);
  const title = single(titleText, 240);
  if (!link || !title) return null;
  const community = String(subreddit || '').replace(/^r\//i, '');
  const url = urlOf(destination, ORIGIN);
  const images = media.length ? media : redditMedia([destination]);
  const isImage = image || images.length > 0 || !!(url && IMAGE.test(url.href));
  const external = url && !isImage && !redditHost(url.hostname) && !/(?:^|\.)redd\.it$/.test(url.hostname) ? url.href : '';
  return { title, link, date: date || 0, desc: bodyText(body, 12000), author: '',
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
    subreddit: post.subreddit, date: dateOf(post.created_utc), body: post.selftext, score: post.score, comments: post.num_comments,
    image: post.post_hint === 'image' || post.is_gallery === true });
}

function htmlPost(node) {
  if (node.hasAttribute('is-promoted') || node.classList.contains('promoted')) return null;
  const old = node.classList.contains('link');
  const titleNode = node.querySelector(old ? 'a.title' : '[slot="title"], [slot="full-post-link"]');
  const type = attr(node, 'post-type');
  const destination = type === 'text' ? '' : attr(node, 'content-href') || (old ? attr(titleNode, 'href') : '');
  return postItem({ title: attr(node, 'post-title') || titleNode?.textContent,
    permalink: attr(node, 'permalink') || attr(node, 'data-permalink') || attr(titleNode, 'href'),
    destination, media: htmlMedia(node, type, destination),
    subreddit: attr(node, 'subreddit-name') || attr(node, 'subreddit-prefixed-name') || attr(node, 'data-subreddit'),
    date: dateOf(attr(node, 'created-timestamp') || attr(node.querySelector('time'), 'datetime')),
    body: prose(node.querySelector('[slot="text-body"], .expando .md')),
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
  const blocks = [...element.querySelectorAll('p, li, pre')];
  return blocks.length ? blocks.map(block => block.textContent.trim()).filter(Boolean).join('\n\n') : element.textContent;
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
      body: prose(document.querySelector('.md')), score: text(entry, 'score'), comments: text(entry, 'num_comments'),
      image: !!destination && IMAGE.test(destination) });
  });
}

function payload(bytes) {
  const source = String(bytes ?? '').replace(/^\ufeff/, '').trim();
  if (/^[\[{]/.test(source)) return { json: JSON.parse(source) };
  if (/^(?:<\?xml[^>]*>\s*)?<(?:rss|feed)\b/i.test(source) && !/<!\s*(?:DOCTYPE|ENTITY)\b/i.test(source)) return { rss: source };
  const { document } = parseHTML(source);
  const pre = document.querySelector('body > pre:only-child')?.textContent?.trim();
  if (pre && /^[\[{]/.test(pre)) return { json: JSON.parse(pre) };
  return { document };
}

export function parseRedditListing(bytes, { privateFeed = false } = {}) {
  const { json, rss, document } = payload(bytes);
  if (privateFeed && !rss && !Array.isArray(json?.data?.children)) return null; // A sign-in or error page is not the private front page.
  if (!rss && !Array.isArray(json?.data?.children) && !document?.querySelector('shreddit-post, #siteTable, shreddit-feed')) return null;
  const items = rss ? rssItems(rss) : json ? (json.data?.children ?? []).filter(item => item.kind === 't3').map(item => jsonPost(item.data))
    : [...document.querySelectorAll('shreddit-post, #siteTable > .thing.link')].map(htmlPost);
  return { items: items.filter(Boolean).slice(0, MAX_POSTS) };
}

function comment(body, score) {
  if (typeof body !== 'string' || /^\[(?:deleted|removed)\]$/.test(body.trim())) return null;
  const cleaned = single(body, 401);
  if (!cleaned) return null;
  return { score: integer(score), body: cleaned.length > 400 ? `${cleaned.slice(0, 399).trimEnd()}…` : cleaned };
}

export function parseRedditThread(bytes) {
  const { json, document } = payload(bytes);
  const post = json ? jsonPost(json[0]?.data?.children?.[0]?.data) : null;
  const data = json?.[1]?.data?.children;
  const comments = Array.isArray(data) ? data.filter(item => item.kind === 't1' && !item.data?.stickied).map(item => comment(item.data?.body, item.data?.score))
    : [...(document?.querySelectorAll('shreddit-comment, .commentarea .thing.comment') ?? [])].flatMap(node => {
      if (node.parentElement?.closest('shreddit-comment, .thing.comment') || node.hasAttribute('stickied') || node.classList.contains('stickied')) return [];
      return [comment(prose(node.querySelector('[slot="comment"], [slot="comment-body"], .usertext-body .md')), attr(node, 'score') || attr(node, 'data-score') || attr(node.querySelector('.score.unvoted'), 'title'))];
    });
  const pagePost = document?.querySelector('shreddit-post, .sitetable .thing.link');
  const body = post?.desc || prose(pagePost?.querySelector('[slot="text-body"], .usertext-body .md'));
  const media = post?.reddit?.media ?? htmlMedia(pagePost, attr(pagePost, 'post-type'), attr(pagePost, 'content-href'));
  return { body: bodyText(body, 12000), media, comments: comments.filter(Boolean).sort((a, b) => (b.score ?? -Infinity) - (a.score ?? -Infinity)).slice(0, 3) };
}

const escapeMarkdown = value => value.replace(/[\\`*_{}\[\]<>|#]/g, '\\$&');
const label = (value, fallback) => escapeMarkdown(single(value, 60) || fallback);

export function redditDocument(post, details, article, labels) {
  const blocks = [`# ${escapeMarkdown(post.title)}`];
  if (post.media?.length) {
    blocks.push(post.media.map((item, i) => item.video ? `[Image ${i + 1} · ${label(labels?.video, 'video')}]` : `[Image ${i + 1}]`).join('\n'));
  } else if (post.image) blocks.push(`[${label(labels?.image, 'image')}]`);
  if (article) blocks.push(article);
  else if (post.external) blocks.push(label(labels?.articleUnavailable, 'Linked article unavailable'));
  const body = details?.body || post.body;
  if (body) blocks.push(escapeMarkdown(body));
  if (details?.comments.length) {
    blocks.push(`## ${label(labels?.comments, 'Top comments')}`);
    for (const { body, score } of details.comments) blocks.push(`${score === null ? '' : `[${score}↑] `}${escapeMarkdown(body)}`);
  }
  if (blocks.length === 1) blocks.push(label(labels?.postUnavailable, 'Post text unavailable'));
  return blocks.join('\n\n');
}
