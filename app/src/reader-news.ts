// News feeds on the glasses and the phone (2026-12-07; docs/reader.md 'News feeds', bridge/reader-news.mjs).
// Eugene: Even's news widget shows short previews; he wants the full articles from his subscriptions, preloaded, in a
// scrollable and selectable list. The Reader list gets a 'News' row (when a feed is set); it opens the feed's headline list
// (a list of feeds first when there are several). Rows, in the menu's columns (marker | title | [right]):
//   a headline   'Story title            [2h]'        the age of the item, or the state:
//                '                         [Fetching]'   the article is being fetched
//                '                         [Failed]'     the fetch failed (a click fetches it again, then offers the preview)
//                '                         [Preview]'    only a teaser came from the PC's own fetch
//                '                         [Subscriber]' the PC's Chrome got a teaser (listed only with 'Only articles I can read' off)
//                '                         [Summary]'    the feed has no readable article: a click shows the feed's description
//   a feed       'Wire {3}                [Subscribed]'  unread after the name, access type or metered budget on the right
import type { NewsAccess, NewsFeed, NewsHeadline, NewsMeter, RedditLabels } from './api';
import type { NewsTab } from './reader-tabs';
import type { PaperLabels } from './reader-mirror';
import { newsErrorText, t } from './i18n';
import { formatCount, glassWidth, moduleButton, unreadBraces, type SessionColumns } from './session-list';

const MINUTE = 60_000, HOUR = 60 * MINUTE, DAY = 24 * HOUR;
// Same as session-list MENU_HEAD.width: the glasses' native row-0 head (imported width can be undefined in the UI test VM).
const HEAD_WIDTH = 548;

export const newsTabOf = (feed: Pick<NewsFeed, 'access'>): NewsTab => feed.access === 'metered' ? 'metered' : 'news';

// A single allowance, or the lowest known remaining allowance across papers.
export function meteredTabAllowance(feeds: readonly Pick<NewsFeed, 'access' | 'allowance' | 'meter'>[]): string | undefined {
  let lowest: { remaining: number; total: number } | undefined;
  for (const feed of feeds) {
    if (feed.access !== 'metered') continue;
    const total = feed.meter?.total ?? feed.allowance;
    if (total === undefined || !Number.isInteger(total) || total < 1) continue;
    const remaining = Math.max(0, total - (feed.meter?.used ?? 0));
    if (!lowest || remaining < lowest.remaining) lowest = { remaining, total };
  }
  return lowest && `${lowest.remaining}/${lowest.total}`;
}

// 'now' under a minute is '0m'; then minutes, hours (up to 47 h), days. No date: ''.
export function newsAge(publishedAt: number | undefined, now = Date.now()): string {
  if (!Number.isFinite(publishedAt)) return '';
  const elapsed = Math.max(0, now - (publishedAt as number));
  if (elapsed < HOUR) return t('newsAgeMinutes', String(Math.floor(elapsed / MINUTE)));
  if (elapsed < 2 * DAY) return t('newsAgeHours', String(Math.floor(elapsed / HOUR)));
  return t('newsAgeDays', String(Math.floor(elapsed / DAY)));
}

// The right column of a headline: its state's word, Free when a known free story, else its age.
export function headlineRight(headline: Pick<NewsHeadline, 'state' | 'publishedAt' | 'free'>, now = Date.now()): string {
  const word = headline.state === 'fetching' ? t('newsFetching') : headline.state === 'failed' ? t('newsFailed')
    : headline.state === 'partial' ? t('newsPreviewShort') : headline.state === 'subscriber' ? t('newsSubscriberShort')
      : headline.state === 'summary' || headline.state === 'unopened' ? t('newsSummaryShort')
        : headline.free ? t('newsFreeShort') : newsAge(headline.publishedAt, now);
  return word ? `[${word}]` : '';
}

// The gutter of a headline row, as the Reader's documents have it: '/' the article is fetched and not opened yet, '-' opened,
// the moving dots (busy) while it is fetched, and NEWS_NOT_FETCHED where no full article is here yet (not tried, 'When I open it'
// feeds, summary rows, a failed fetch, a teaser). 'o' is plain ASCII, so the native font and every pixel font draw it, and it
// reads as an empty place (Eugene, 2026-12-07: "a symbol for articles that are not yet fetched").
// For Reddit the document is the whole post page. Listing metadata and media URLs do not count as a fetched page.
export const NEWS_NOT_FETCHED = 'o';
export function headlineMarker(headline: Pick<NewsHeadline, 'state' | 'opened'>): string {
  if (headline.state === 'fetching') return '';
  if (headline.state === 'ready') return headline.opened ? '-' : '/';
  return NEWS_NOT_FETCHED;
}

export const redditLabels = (): RedditLabels => ({ comments: t('newsRedditComments'), image: t('newsRedditImage'), video: t('newsRedditVideo'),
  articleUnavailable: t('newsRedditArticleUnavailable'), postUnavailable: t('newsRedditPostUnavailable'),
  moreReplies: t('newsRedditMoreReplies', '{0}') });

export function headlineColumns(headline: NewsHeadline, now = Date.now()): SessionColumns {
  const row = { marker: headlineMarker(headline), title: headline.title, right: headlineRight(headline, now),
    busy: headline.state === 'fetching', preserveSuffix: false };
  const reddit = headline.reddit;
  if (!reddit) return row;
  const counts = `[${reddit.score ?? '–'}↑ ${reddit.comments ?? '–'}c]`;
  const image = reddit.image ? ` [${t(reddit.video ? 'newsRedditVideo' : 'newsRedditImage')}]` : '';
  return { ...row, title: `r/${reddit.subreddit} ${counts}${image} ${headline.title}`,
    right: headline.state === 'fetching' || headline.state === 'failed' ? row.right : '' };
}

// Short right label for a feed's access type (glasses feed list). Metered: used/total, 'N used', or 'Used up'.
export function feedAccessRight(feed: Pick<NewsFeed, 'access' | 'meter' | 'allowance'>): string {
  const access = (feed.access ?? 'free') as NewsAccess;
  if (access === 'subscription') return t('newsAccessSubscribed');
  if (access === 'free-stories') return t('newsAccessFreeStories');
  if (access === 'free') return t('newsAccessFree');
  const meter = feed.meter as NewsMeter | undefined;
  if (meter?.exhausted) return t('newsAccessExhausted');
  const used = meter?.used ?? 0;
  const total = meter?.total ?? feed.allowance;
  if (Number.isInteger(total) && (total as number) > 0) return `${used}/${total}`;
  return t('newsAccessUsed', String(used));
}

export function feedColumns(feed: Pick<NewsFeed, 'name' | 'access' | 'meter' | 'allowance' | 'teaserPaused' | 'unread'>): SessionColumns {
  const unread = feed.unread ?? 0;
  return { marker: '', title: feed.name, right: `[${feed.teaserPaused ? t('newsPausedShort') : feedAccessRight(feed)}]`,
    preserveSuffix: false, ...(unread > 0 && { titleSuffix: ` ${unreadBraces(formatCount(unread))}` }) };
}

export function phonePaperLabels(feed: Pick<NewsFeed, 'access' | 'meter' | 'allowance' | 'teaserPaused'>, full: string): PaperLabels {
  if (feed.teaserPaused) return [full, full];
  if (feed.access === 'subscription') return [full, `[${t('newsAccessSubCompact')}]`];
  if (feed.access === 'free-stories') return [full, `[${t('newsAccessStoriesCompact')}]`];
  if (feed.access === 'metered' && !feed.meter?.exhausted) {
    const total = feed.meter?.total ?? feed.allowance;
    const used = feed.meter?.used ?? 0;
    const budget = total && total > 0 ? `${used}/${total}` : String(used);
    return [`[${t('readerTabMetered')} ${feedAccessRight(feed)}]`, `[${t('newsAccessMeterCompact')} ${budget}]`];
  }
  return [full, full];
}

// Row 0 of a metered feed's headline list: '[Paper · 2 of 5 used]'. Cut the paper name first to fit.
export function newsListHead(feed: Pick<NewsFeed, 'name' | 'access' | 'meter' | 'allowance' | 'teaserPaused'>, width = HEAD_WIDTH): string {
  const name = feed.name || '';
  if (feed.access !== 'metered' && !feed.teaserPaused) return moduleButton(name);
  const meter = feed.meter;
  const used = meter?.used ?? 0;
  const total = meter?.total ?? feed.allowance;
  const budget = feed.teaserPaused ? t('newsPausedShort') : Number.isInteger(total) && (total as number) > 0
    ? t('newsBudgetOf', String(used), String(total))
    : t('newsBudgetUsed', String(used));
  const wrap = (paper: string) => moduleButton(paper ? `${paper} · ${budget}` : budget);
  if (glassWidth(wrap(name)) <= width) return wrap(name);
  let paper = name;
  while (paper.length > 1 && glassWidth(wrap(`${paper}…`)) > width) paper = paper.slice(0, -1);
  if (glassWidth(wrap(`${paper}…`)) <= width && paper.length < name.length) return wrap(`${paper}…`);
  return wrap('');
}

// HH:MM UTC of a meter banner sighting (phone line).
export function meterTime(seenAt: number | undefined, now = Date.now()): string {
  if (!Number.isFinite(seenAt) || (seenAt as number) <= 0) return '';
  const date = new Date(seenAt as number);
  if (Number.isNaN(date.getTime())) return '';
  void now;
  return `${String(date.getUTCHours()).padStart(2, '0')}:${String(date.getUTCMinutes()).padStart(2, '0')}`;
}

// The phone's "Used this month" line for a metered feed.
export function meterStatus(feed: Pick<NewsFeed, 'meter' | 'allowance'>, now = Date.now()): string {
  const meter = feed.meter;
  if (!meter) return t('newsUsedCounted', '0', t('newsUsedByDesk'));
  const source = meter.source === 'site'
    ? t('newsUsedBySite', meterTime(meter.seenAt, now) || '—')
    : t('newsUsedByDesk');
  if (Number.isInteger(meter.total)) return t('newsUsedOf', String(meter.used), String(meter.total), source);
  if (Number.isInteger(feed.allowance)) return t('newsUsedOf', String(meter.used), String(feed.allowance), source);
  return t('newsUsedCounted', String(meter.used), source);
}

// The phone's status line of a feed: when it was read, the counts, and the last error.
export function feedStatus(feed: NewsFeed, now = Date.now()): string[] {
  const lines: string[] = [];
  if (!feed.refreshedAt) lines.push(t('newsNeverRead'));
  else if (feed.kind === 'reddit' || feed.kind === 'reddit-private') lines.push(t('newsRedditStatus', newsAge(feed.refreshedAt, now), String(feed.items)));
  else lines.push(t('newsStatus', newsAge(feed.refreshedAt, now), String(feed.items), String(feed.ready), String(feed.subscriber), String(feed.failed)));
  if (feed.teaserPaused) lines.push(t('newsPausedSignIn', feed.site || new URL(feed.url).hostname));
  if (feed.summary) lines.push(t('newsSummaryStatus'));
  if ((feed.access ?? 'free') === 'metered') {
    lines.push(meterStatus(feed, now));
    if (feed.meter?.exhausted) lines.push(t('newsMeterExhausted'));
  }
  if (feed.error) lines.push(newsErrorText(feed.error));
  return lines;
}
