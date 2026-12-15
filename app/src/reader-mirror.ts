// The phone's Reader Documents card follows the glasses' Reader list (phone-mirror-reader, 2026-12-07).
// Eugene: "I want the document section of the reader module in the even app to reflect the articles that I have up on my G2
// screen". main.ts publishes what the glasses list shows (tab, place, rows) each time it draws a Reader list; phone.ts
// draws the card from it. This file holds the pure parts: the row model and the helpers that build it.
// Type-only imports on purpose: phone.ts loads this file's types only, so no test harness needs it at run time.
import type { ReaderItem } from './api';
import type { ReaderTab } from './reader-tabs';
import type { SessionColumns } from './session-list';
import type { NewsViewField, NewsViewPrefs } from './news-view';

// One row of the glasses list. marker / title / right are the glasses' own columns ('/' never opened, '-' opened, 'o' not
// fetched; '[Web|20:04|P]' with the phone mark). item: the document behind a Clipped row, so the card keeps its per-row
// actions (share, delete, Keep on phone, conversions). pick: what a click on the row does on the glasses; absent on a
// heading or a message row.
// busy: the row's document is in progress (converting, downloading, being fetched): the card shows its working sign.
export type MirrorHeadline = { id: string; dismiss: () => Promise<void>; refetch?: () => Promise<void> };
export type MirrorPaper = { id: string; name: string; first: boolean; last: boolean };
export type PaperLabels = readonly [full: string, short: string];
export type MirrorRow = { marker: string; title: string; titleSuffix?: string; right: string; busy?: boolean; item?: ReaderItem; pick?: () => void; headline?: MirrorHeadline; paper?: MirrorPaper; paperLabels?: PaperLabels };
export type MirrorTab = { tab: ReaderTab; count: number | null; phoneOnly: boolean; allowance?: string };
export type ReaderNewsControls = {
  fields: readonly NewsViewField[];
  preferences: NewsViewPrefs;
  apply(changes: Partial<NewsViewPrefs>): Promise<void>;
};
export type ReaderMirror = {
  tab: ReaderTab;
  // The place inside the tab: '' (the tab's top), a paper's name, a library folder.
  place: string;
  // 'Only on phone' is on for this tab (the glasses show '|P' after the tab name).
  phoneOnly: boolean;
  // The tabs the glasses offer; fewer than two means no tab control.
  tabs: MirrorTab[];
  rows: MirrorRow[];
  // The page's range ('1-7 of 23'), as the glasses show it on row 0.
  count: string;
  newsControls?: ReaderNewsControls;
};

export type MirrorRowOptions = {
  // Leading columns the card does not draw (the tab row).
  skip: number;
  // The columns from firstItem for itemCount rows are clickable; earlier ones are headings, later ones messages.
  firstItem: number;
  itemCount: number;
  // Documents behind the clickable rows, in order (index 0 = column firstItem).
  items?: readonly (ReaderItem | undefined)[];
  headlines?: readonly MirrorHeadline[];
  papers?: readonly MirrorPaper[];
  paperLabels?: readonly PaperLabels[];
  // The glasses list's click on column `index` (an index into `columns`).
  pick(index: number): void;
};

export function mirrorRows(columns: readonly SessionColumns[], options: MirrorRowOptions): MirrorRow[] {
  const rows: MirrorRow[] = [];
  for (let i = Math.max(0, options.skip); i < columns.length; i++) {
    const column = columns[i];
    const pickable = i >= options.firstItem && i < options.firstItem + options.itemCount;
    const item = pickable ? options.items?.[i - options.firstItem] : undefined;
    const headline = pickable ? options.headlines?.[i - options.firstItem] : undefined;
    const paper = pickable ? options.papers?.[i - options.firstItem] : undefined;
    const paperLabels = pickable ? options.paperLabels?.[i - options.firstItem] : undefined;
    rows.push({
      marker: column.marker ?? '',
      title: column.title ?? '',
      ...(column.titleSuffix && { titleSuffix: column.titleSuffix }),
      right: column.right ?? '',
      ...(column.busy && { busy: true }),
      ...(item && { item }),
      ...(headline && { headline }),
      ...(paper && { paper }),
      ...(paperLabels && { paperLabels }),
      ...(pickable && { pick: () => options.pick(i) }),
    });
  }
  return rows;
}

// The card's title: the tab and the place, '|P' while 'Only on phone' is on: 'Feed · Bloomberg', 'Clipped |P'.
export function mirrorTitle(tabLabel: string, place: string, phoneOnly: boolean): string {
  return `${tabLabel}${place ? ` · ${place}` : ''}${phoneOnly ? ' |P' : ''}`;
}

// The tabs the glasses show, with the counts their tab row carries (null: no count).
export function mirrorTabs(tabs: readonly ReaderTab[], counts: Partial<Record<ReaderTab, number | null | undefined>>, flags: Partial<Record<ReaderTab, boolean>>, allowance?: string): MirrorTab[] {
  return tabs.map(tab => ({ tab, count: counts[tab] ?? null, phoneOnly: !!flags[tab], ...(tab === 'metered' && allowance && { allowance }) }));
}
