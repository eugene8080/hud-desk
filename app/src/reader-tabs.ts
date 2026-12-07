// Reader list tab row (2026-12-07): '[Saved {2}]  News {5}  PC' replaces the Browse and News lead rows.
// Brackets mark the selected tab; counts use curly braces (Saved = never-opened documents; News = ready
// articles not yet opened; PC has no count). Only tabs that exist are shown; with only Saved there is no row.
import { t, type Key } from './i18n';
import { fineListLayout, fineMeasure, type FineFont } from './fine-text';
import { formatCount, glassWidth, unreadBraces } from './session-list';

export type ReaderTab = 'saved' | 'news' | 'pc';
export const READER_TAB_KEY = 'reader-tab';
export const READER_TABS: readonly ReaderTab[] = ['saved', 'news', 'pc'];

const TAB_LABEL: Readonly<Record<ReaderTab, Key>> = {
  saved: 'readerTabSaved',
  news: 'readerTabNews',
  pc: 'readerTabPc',
};

export function parseReaderTab(value: unknown): ReaderTab {
  return value === 'news' || value === 'pc' || value === 'saved' ? value : 'saved';
}

export function readerTabLabel(tab: ReaderTab): string {
  return t(TAB_LABEL[tab]);
}

// Tabs that exist on this phone: Saved always; News with at least one feed; PC with library folders.
export function readerAvailableTabs(opts: { news?: boolean; library?: boolean }): ReaderTab[] {
  const tabs: ReaderTab[] = ['saved'];
  if (opts.news) tabs.push('news');
  if (opts.library) tabs.push('pc');
  return tabs;
}

// One segment: selected gets square brackets; a positive count gets curly braces; zero hides the braces.
export function readerTabSegment(tab: ReaderTab, selected: ReaderTab, count: number | null | undefined, label = readerTabLabel(tab)): string {
  const n = typeof count === 'number' && Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  const body = n > 0 ? `${label} ${unreadBraces(formatCount(n))}` : label;
  return tab === selected ? `[${body}]` : body;
}

export type TabRowCounts = { saved: number; news?: number | null };

// Build the row and shorten labels (from the end) until it fits the glasses' row width.
export function readerTabRow(
  tabs: readonly ReaderTab[],
  selected: ReaderTab,
  counts: TabRowCounts,
  measure: (text: string) => number,
  max: number,
): string {
  if (tabs.length < 2) return '';
  const pick = tabs.includes(selected) ? selected : tabs[0];
  const countOf = (tab: ReaderTab): number | null | undefined => {
    if (tab === 'saved') return counts.saved;
    if (tab === 'news') return counts.news;
    return null;
  };
  const labels = Object.fromEntries(tabs.map(tab => [tab, readerTabLabel(tab)])) as Record<ReaderTab, string>;
  const build = () => tabs.map(tab => readerTabSegment(tab, pick, countOf(tab), labels[tab])).join('  ');
  let text = build();
  if (measure(text) <= max) return text;
  // Shorten the longest label first, then the next, until it fits or every label is one character.
  for (;;) {
    let longest: ReaderTab | null = null;
    let longestLen = 1;
    for (const tab of tabs) {
      if (labels[tab].length > longestLen) { longest = tab; longestLen = labels[tab].length; }
    }
    if (!longest) break;
    labels[longest] = Array.from(labels[longest]).slice(0, -1).join('');
    text = build();
    if (measure(text) <= max) return text;
  }
  return text;
}

// Native list title room (MENU_LEFT width minus the leading gutter space).
export const NATIVE_TAB_MAX = 544;

export function nativeTabFits(text: string, max = NATIVE_TAB_MAX): boolean {
  return glassWidth(text) <= max;
}

export function fineTabMax(font: FineFont): number {
  const L = fineListLayout(font);
  // Title pixels from the mark column to the right edge (empty right label).
  return Math.max(40, L.right - L.titleX);
}

export function buildReaderTabRow(
  tabs: readonly ReaderTab[],
  selected: ReaderTab,
  counts: TabRowCounts,
  font: 'native' | FineFont = 'native',
): string {
  if (font === 'native') return readerTabRow(tabs, selected, counts, glassWidth, NATIVE_TAB_MAX);
  return readerTabRow(tabs, selected, counts, fineMeasure(font), fineTabMax(font));
}
