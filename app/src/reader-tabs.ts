// Reader list tab row: '[Feed {5}]  Metered 3/10  Clipped {2}  PC Library'.
// Brackets mark the selected tab; counts use curly braces (Clipped = never-opened documents; Feed = ready
// articles not yet opened; PC Library has no count). Only tabs that exist are shown; with only Clipped there is no row.
// Tab names (reader-tabs-2, 2026-12-07): Saved -> Clipped, News -> Feed, PC -> PC Library; the ids stay 'saved'/'news'/'pc'
// because the phone keeps the choice under 'reader-tab'.
// Phone mark: a row whose document has a copy on the phone ends its right column with '|P' inside the brackets
// ('[Web|20:04|P]'). 'P' is plain ASCII, so every font draws it. 'Only on phone' is a per-tab filter kept under
// 'reader-tab-phone'; a filtered tab shows '|P' after its name ('[Clipped {2}|P]').
import { t, type Key } from './i18n';
import { fineListLayout, fineMeasure, type FineFont } from './fine-text';
import { formatCount, glassWidth, stripText, unreadBraces } from './session-list';

export type ReaderTab = 'saved' | 'news' | 'metered' | 'pc';
export type NewsTab = Extract<ReaderTab, 'news' | 'metered'>;
export const isNewsTab = (tab: ReaderTab): tab is NewsTab => tab === 'news' || tab === 'metered';
export const READER_TAB_KEY = 'reader-tab';
export const READER_TABS: readonly ReaderTab[] = ['news', 'metered', 'saved', 'pc'];

const TAB_LABEL: Readonly<Record<ReaderTab, Key>> = {
  saved: 'readerTabSaved',
  news: 'readerTabNews',
  metered: 'readerTabMetered',
  pc: 'readerTabPc',
};

export const PHONE_MARK = 'P';
export const PHONE_ONLY_KEY = 'reader-tab-phone';
export type PhoneOnly = Record<ReaderTab, boolean>;
export const NO_PHONE_ONLY: Readonly<PhoneOnly> = { saved: false, news: false, metered: false, pc: false };

// The stored filter: a JSON list of the tab ids it is on for. Anything else (missing, broken, other types) is all off.
export function parsePhoneOnly(value: unknown): PhoneOnly {
  const out: PhoneOnly = { ...NO_PHONE_ONLY };
  let list: unknown = value;
  if (typeof value === 'string') { try { list = JSON.parse(value); } catch { list = []; } }
  if (Array.isArray(list)) for (const tab of READER_TABS) if (list.includes(tab)) out[tab] = true;
  return out;
}
export const serializePhoneOnly = (filter: PhoneOnly): string => JSON.stringify(READER_TABS.filter(tab => filter[tab]));

// Add the phone mark to a right column (or to a row's columns: markRow): '[Web|20:04]' -> '[Web|20:04|P]'; an empty column -> '[P]'. Off: unchanged.
export function withPhoneMark(right: string, onPhone: boolean): string {
  if (!onPhone) return right;
  if (!right) return `[${PHONE_MARK}]`;
  return right.endsWith(']') ? `${right.slice(0, -1)}|${PHONE_MARK}]` : `${right} ${PHONE_MARK}`;
}

// One page of an already filtered list (the filter works on the phone's copy, so the paging is local too).
export function pagePhoneRows<T>(rows: readonly T[], page: number, size: number): { items: T[]; page: number; pages: number; hasMore: boolean } {
  const per = Math.max(1, Math.floor(size));
  const pages = Math.max(1, Math.ceil(rows.length / per));
  const at = Math.max(0, Math.min(Math.floor(page) || 0, pages - 1));
  return { items: rows.slice(at * per, (at + 1) * per), page: at, pages, hasMore: (at + 1) * per < rows.length };
}

export function parseReaderTab(value: unknown): ReaderTab | null {
  return READER_TABS.find(tab => tab === value) ?? null;
}

export function selectedReaderTab(tabs: readonly ReaderTab[], preferred: ReaderTab | null): ReaderTab {
  return preferred && tabs.includes(preferred) ? preferred : tabs[0] ?? 'saved';
}
export function readerTabLabel(tab: ReaderTab): string {
  return t(TAB_LABEL[tab]);
}

// Tabs that exist on this phone: Saved always; News with at least one feed; PC with library folders.
export function readerAvailableTabs(opts: { news?: boolean; metered?: boolean; library?: boolean }): ReaderTab[] {
  return READER_TABS.filter(tab => tab === 'saved' || (tab === 'pc' ? opts.library : opts[tab]));
}

// One segment: selected gets square brackets; a positive count gets curly braces; zero hides the braces.
export function readerTabSegment(tab: ReaderTab, selected: ReaderTab, count: number | null | undefined, label = readerTabLabel(tab), phoneOnly = false): string {
  const n = typeof count === 'number' && Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  const counted = n > 0 ? `${label} ${unreadBraces(formatCount(n))}` : label;
  const body = phoneOnly ? `${counted}|${PHONE_MARK}` : counted;
  return tab === selected ? `[${body}]` : body;
}

export type TabRowCounts = { saved: number; news?: number | null; metered?: number | null; meteredAllowance?: string };

// Build the row and shorten labels (from the end) until it fits the glasses' row width.
export function readerTabRow(
  tabs: readonly ReaderTab[],
  selected: ReaderTab,
  counts: TabRowCounts,
  measure: (text: string) => number,
  max: number,
  phoneOnly: Partial<PhoneOnly> = {},
  choosing = false,
  numbers?: ReadonlyMap<ReaderTab, number>,
): string {
  if (tabs.length < 2) return '';
  const pick = tabs.includes(selected) ? selected : tabs[0];
  const labels = Object.fromEntries(tabs.map(tab => [tab, readerTabLabel(tab)])) as Record<ReaderTab, string>;
  const build = () => choosing ? stripText(tabs.map(tab => numbers?.has(tab) ? `${numbers.get(tab)} ${labels[tab]}` : labels[tab]), tabs.indexOf(pick)) : tabs.map(tab => {
    const label = tab === 'metered' && counts.meteredAllowance ? `${labels[tab]} ${counts.meteredAllowance}` : labels[tab];
    const number = numbers?.get(tab);
    return (number ? `${number} ` : '') + readerTabSegment(tab, pick, tab === 'pc' ? null : counts[tab], label, !!phoneOnly[tab]);
  }).join('  ');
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
  phoneOnly: Partial<PhoneOnly> = {},
  choosing = false,
  numbers?: ReadonlyMap<ReaderTab, number>,
): string {
  if (font === 'native') return readerTabRow(tabs, selected, counts, glassWidth, NATIVE_TAB_MAX, phoneOnly, choosing, numbers);
  return readerTabRow(tabs, selected, counts, fineMeasure(font), fineTabMax(font), phoneOnly, choosing, numbers);
}

// A row's columns with the phone mark on the right when the document has a copy on the phone.
export function markRow<T extends { right?: string }>(columns: T, onPhone: boolean): T {
  return onPhone ? { ...columns, right: withPhoneMark(columns.right ?? '', true) } : columns;
}

// A paper's head row with the filter mark: '[Bloomberg]' -> '[Bloomberg|P]'; '[Paper · 2 of 5 used]' -> '[Paper · 2 of 5 used|P]'.
// A head without the closing bracket gets ' P'. Off: unchanged.
export function markHead(head: string, on: boolean): string {
  if (!on) return head;
  return head.endsWith(']') ? `${head.slice(0, -1)}|${PHONE_MARK}]` : `${head} ${PHONE_MARK}`;
}
