import type { NewsAccess, NewsHeadline } from './api';
import { getLang, type Key } from './i18n';

const feedSort = { order: 'newsOrder', unread: 'newsMostUnread', fetched: 'newsLastFetched', name: 'newsNameOrder' } as const;
const status = { all: 'newsViewAll', unread: 'newsViewUnread', ready: 'newsViewReady' } as const;
const feedFilter = { ...status, subscription: 'newsAccessSubscribed', metered: 'readerTabMetered', free: 'newsAccessFree' } as const;
const headlineSort = { source: 'newsSourceOrder', newest: 'newsNewest', unread: 'newsUnreadFirst' } as const;

export const NEWS_VIEW_OPTIONS = { feedSort, feedFilter, headlineSort, headlineFilter: status } satisfies Record<string, Record<string, Key>>;
export type NewsViewPrefs = { [K in keyof typeof NEWS_VIEW_OPTIONS]: keyof (typeof NEWS_VIEW_OPTIONS)[K] };
export type NewsViewField = keyof NewsViewPrefs;
export const NEWS_VIEW_FIELDS: Record<NewsViewField, Key> = {
  feedSort: 'newsSortFeeds', feedFilter: 'newsFilterFeeds', headlineSort: 'newsSortHeadlines', headlineFilter: 'newsFilterHeadlines',
};
export type HeadlineView = { sort: NewsViewPrefs['headlineSort']; filter: NewsViewPrefs['headlineFilter'] };
export const NEWS_VIEW_KEY = 'reader-news-view';
export const DEFAULT_NEWS_VIEW: Readonly<NewsViewPrefs> = {
  feedSort: 'order', feedFilter: 'all', headlineSort: 'source', headlineFilter: 'all',
};

export function parseNewsView(value: unknown): NewsViewPrefs {
  if (typeof value === 'string') {
    try { value = JSON.parse(value); } catch { return { ...DEFAULT_NEWS_VIEW }; }
  }
  const result = { ...DEFAULT_NEWS_VIEW };
  if (!value || typeof value !== 'object') return result;
  const input = value as Record<string, unknown>;
  for (const field of Object.keys(NEWS_VIEW_OPTIONS) as NewsViewField[]) {
    const option = input[field];
    if (typeof option === 'string' && Object.hasOwn(NEWS_VIEW_OPTIONS[field], option)) Object.assign(result, { [field]: option });
  }
  return result;
}

export const headlineView = (prefs: NewsViewPrefs): HeadlineView => ({ sort: prefs.headlineSort, filter: prefs.headlineFilter });

export function visibleFeeds<T extends { name: string; access?: NewsAccess; refreshedAt: number; unread?: number; ready: number }>(
  feeds: readonly T[], { feedSort: sort, feedFilter: filter }: NewsViewPrefs,
): T[] {
  const shown = feeds.filter(feed => {
    if (filter === 'all') return true;
    if (filter === 'unread') return (feed.unread ?? 0) > 0;
    if (filter === 'ready') return feed.ready > 0;
    const access = feed.access ?? 'free';
    return filter === 'free' ? access === 'free' || access === 'free-stories' : access === filter;
  });
  if (sort === 'unread') shown.sort((a, b) => (b.unread ?? 0) - (a.unread ?? 0));
  if (sort === 'fetched') shown.sort((a, b) => b.refreshedAt - a.refreshedAt);
  if (sort === 'name') shown.sort((a, b) => a.name.localeCompare(b.name, getLang(), { sensitivity: 'base', numeric: true }));
  return shown;
}

// The phone's copies and the fallback for older bridges use the same rules as the bridge's paged list.
export function visibleHeadlines(headlines: readonly NewsHeadline[], { sort, filter }: HeadlineView): NewsHeadline[] {
  const unread = (headline: NewsHeadline) => headline.state === 'ready' && !headline.opened;
  const shown = headlines.filter(headline => filter === 'all' || (filter === 'unread' ? unread(headline) : headline.state === 'ready'));
  if (sort === 'unread') shown.sort((a, b) => Number(unread(b)) - Number(unread(a)));
  if (sort === 'newest') shown.sort((a, b) => (b.publishedAt ?? 0) - (a.publishedAt ?? 0));
  return shown;
}
