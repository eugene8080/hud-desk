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
//   a feed       'Wire                    [Subscribed]'  access type, or for metered '2/5' / '2 used' / 'Used up'
import type { NewsAccess, NewsFeed, NewsHeadline, NewsMeter } from './api';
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

export const feedColumns = (feed: Pick<NewsFeed, 'name' | 'access' | 'meter' | 'allowance'>): SessionColumns =>
  ({ marker: '', title: feed.name, right: `[${feedAccessRight(feed)}]`, preserveSuffix: false });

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
  else lines.push(t('newsStatus', newsAge(feed.refreshedAt, now), String(feed.items), String(feed.ready), String(feed.subscriber), String(feed.failed)));
  if (feed.summary) lines.push(t('newsSummaryStatus'));
  if ((feed.access ?? 'free') === 'metered') {
    lines.push(meterStatus(feed, now));
    if (feed.meter?.exhausted) lines.push(t('newsMeterExhausted'));
  }
  if (feed.error) lines.push(t('newsError', feed.error));
  if (feed.chrome === false) lines.push(t('newsNoChrome'));
  return lines;
}
