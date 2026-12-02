// The list orders a module offers (Eugene, 2026-12-02), shared by the glasses pickers and the phone
// page so both show the same choice. Pure: no bridge, storage or DOM access.
//
// Messaging: 'recent' (newest activity first: the order before the option, and the default) or 'unread'
// (Eugene: "an option in the filter menu to sort by unread both in the g2 and the app"): the chats with
// unread messages first, newest first among them, then the read chats as before. The bridge sorts before
// it pages (GET /api/chat/list ?sort=unread, bridge/beeper.mjs), so pages, row 0's count and Filter by
// Network stay right; a bridge without it (no capabilities.chatSort) gets no ?sort= and the option is
// hidden. One saved setting ('chat-sort'), kept beside the network filter ('chat-networks') in the Even
// app's storage: the glasses and the phone read and write the same value through main.ts.
import { t as tr, type Key } from './i18n';

export type ChatSort = 'recent' | 'unread';
export const CHAT_SORTS: readonly ChatSort[] = ['recent', 'unread'];
export const CHAT_SORT_KEY = 'chat-sort';

type SortId = ChatSort;
const SORT_LABEL: Readonly<Record<SortId, Key>> = { recent: 'sortRecent', unread: 'sortUnread' };
// The option's name in the active language ('Recent', 'Unread first').
export const sortLabel = (sort: SortId) => tr(SORT_LABEL[sort]);

// A saved value that is not one of the choices (nothing saved, an older app, a corrupt value) is
// 'recent': the list as it was before the option existed.
export const parseChatSort = (value: unknown): ChatSort => value === 'unread' ? 'unread' : 'recent';
// Does this bridge sort the chat list? capabilities.chatSort lists the orders GET /api/chat/list takes.
export const chatSortOffered = (orders: unknown): boolean => Array.isArray(orders) && orders.includes('unread');

// The pickers' sort row shows every choice, the current one in square brackets, as the Sessions row
// does (filters.ts originToggleRow): 'Sort: [Recent] Unread first'. A click selects the next choice.
export function sortToggleRow<S extends SortId>(options: readonly S[], current: S): string {
  return tr('sortToggle', options.map(option => option === current ? `[${sortLabel(option)}]` : sortLabel(option)).join(' '));
}
export function nextSort<S extends SortId>(options: readonly S[], current: S): S {
  return options[(options.indexOf(current) + 1) % options.length];
}
