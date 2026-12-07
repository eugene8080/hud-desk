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
//   a feed       'Wire                    [3/12]'      articles ready / items
import type { NewsFeed, NewsHeadline } from './api';
import { t } from './i18n';
import type { SessionColumns } from './session-list';

const MINUTE = 60_000, HOUR = 60 * MINUTE, DAY = 24 * HOUR;

// 'now' under a minute is '0m'; then minutes, hours (up to 47 h), days. No date: ''.
export function newsAge(publishedAt: number | undefined, now = Date.now()): string {
  if (!Number.isFinite(publishedAt)) return '';
  const elapsed = Math.max(0, now - (publishedAt as number));
  if (elapsed < HOUR) return t('newsAgeMinutes', String(Math.floor(elapsed / MINUTE)));
  if (elapsed < 2 * DAY) return t('newsAgeHours', String(Math.floor(elapsed / HOUR)));
  return t('newsAgeDays', String(Math.floor(elapsed / DAY)));
}

// The right column of a headline: its state's word, else its age.
export function headlineRight(headline: Pick<NewsHeadline, 'state' | 'publishedAt'>, now = Date.now()): string {
  const word = headline.state === 'fetching' ? t('newsFetching') : headline.state === 'failed' ? t('newsFailed')
    : headline.state === 'partial' ? t('newsPreviewShort') : headline.state === 'subscriber' ? t('newsSubscriberShort')
      : headline.state === 'summary' || headline.state === 'unopened' ? t('newsSummaryShort') : newsAge(headline.publishedAt, now);
  return word ? `[${word}]` : '';
}

export const headlineColumns = (headline: NewsHeadline, now = Date.now()): SessionColumns =>
  ({ marker: '', title: headline.title, right: headlineRight(headline, now), busy: headline.state === 'fetching', preserveSuffix: false });

export const feedColumns = (feed: Pick<NewsFeed, 'name' | 'ready' | 'items'>): SessionColumns =>
  ({ marker: '', title: feed.name, right: `[${feed.ready}/${feed.items}]`, preserveSuffix: false });

// The phone's status line of a feed: when it was read, the counts, and the last error.
export function feedStatus(feed: NewsFeed, now = Date.now()): string[] {
  const lines: string[] = [];
  if (!feed.refreshedAt) lines.push(t('newsNeverRead'));
  else lines.push(t('newsStatus', newsAge(feed.refreshedAt, now), String(feed.items), String(feed.ready), String(feed.subscriber), String(feed.failed)));
  if (feed.summary) lines.push(t('newsSummaryStatus'));
  if (feed.error) lines.push(t('newsError', feed.error));
  if (feed.chrome === false) lines.push(t('newsNoChrome'));
  return lines;
}
