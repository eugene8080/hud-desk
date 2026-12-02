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
//
// Coding: 'recent' (the bridge's order, newest output first: the default) or 'activity' (Eugene: "in orca
// I'm able to sort by 'agent activity' ... when a agent by their needs my attention or is recently finished
// it goes to the top. can you add that sorting option to the context menu on the G2 as well as to the phone
// app"). The app sorts (agentActivityOrder below), as only it knows which sessions you have read on the
// glasses; the bridge gives Orca's times (needsYouAt, finishedAt; bridge/activity.mjs has Orca's own rule).
// One saved setting ('coding-sort'), next to the Sessions setting ('view-origin'); offered with a bridge that
// sends those times (capabilities.codingSort).
import type { Thread } from './api';
import { t as tr, type Key } from './i18n';

export type ChatSort = 'recent' | 'unread';
export const CHAT_SORTS: readonly ChatSort[] = ['recent', 'unread'];
export const CHAT_SORT_KEY = 'chat-sort';

export type CodingSort = 'recent' | 'activity';
export const CODING_SORTS: readonly CodingSort[] = ['recent', 'activity'];
export const CODING_SORT_KEY = 'coding-sort';

type SortId = ChatSort | CodingSort;
const SORT_LABEL: Readonly<Record<SortId, Key>> = { recent: 'sortRecent', unread: 'sortUnread', activity: 'sortActivity' };
// The option's name in the active language ('Recent', 'Unread first', 'Agent activity').
export const sortLabel = (sort: SortId) => tr(SORT_LABEL[sort]);
// The Coding list's long-press menu row: the current order, a click selects the next ('Sort: Recent'). A menu
// row is at most 210 px and 32 bytes: Agent activity has a short name there in some languages ('Aktivität').
const MENU_LABEL: Readonly<Partial<Record<SortId, Key>>> = { activity: 'sortActivityMenu' };
export const sortMenuLabel = (sort: SortId) => tr('sortToggle', tr(MENU_LABEL[sort] ?? SORT_LABEL[sort]));

// A saved value that is not one of the choices (nothing saved, an older app, a corrupt value) is
// 'recent': the list as it was before the option existed.
export const parseChatSort = (value: unknown): ChatSort => value === 'unread' ? 'unread' : 'recent';
// Does this bridge sort the chat list? capabilities.chatSort lists the orders GET /api/chat/list takes.
export const chatSortOffered = (orders: unknown): boolean => Array.isArray(orders) && orders.includes('unread');
export const parseCodingSort = (value: unknown): CodingSort => value === 'activity' ? 'activity' : 'recent';
// Does this bridge send Agent activity's times? capabilities.codingSort lists the Coding orders it supports.
export const codingSortOffered = (orders: unknown): boolean => Array.isArray(orders) && orders.includes('activity');

// The pickers' sort row shows every choice, the current one in square brackets, as the Sessions row
// does (filters.ts originToggleRow): 'Sort: [Recent] Unread first'. A click selects the next choice.
export function sortToggleRow<S extends SortId>(options: readonly S[], current: S): string {
  return tr('sortToggle', options.map(option => option === current ? `[${sortLabel(option)}]` : sortLabel(option)).join(' '));
}
export function nextSort<S extends SortId>(options: readonly S[], current: S): S {
  return options[(options.indexOf(current) + 1) % options.length];
}

// ---- Agent activity (2026-12-02) ----
// Orca's sidebar order 'Agent Activity' (ui.sortBy 'smart'; its rule is quoted in bridge/activity.mjs) puts the
// workspaces whose agents need attention first, then by most recent activity: class 1 blocked or waiting, 2
// finished at most 30 min ago, 3 working, 4 a stale status, 5 the rest; within a class the newer class time,
// then the newer activity. HUD Desk lists sessions, so each session takes its own class:
//   1  needs you: the agent waits for an answer, a question or a permission (Orca's class 1; needsYouAt)
//   2  finished at most 30 min ago and not read yet: '/' on the glasses (Orca's class 2 counts read ones too)
//   3  working: the moving dot (state 'busy')
//   4  the rest
// Within a class: the newer class time (needsYouAt, finishedAt), then the newer output (lastOutputAt, the
// Recent order's own time), then the Recent order (the sort is stable). So with no session needing you,
// finished or working, Agent activity is the Recent order.
// Where it differs from Orca's order: sessions, not workspaces; a finished session you have read drops to the
// rest (Orca keeps it up for 30 min; the request was "recently finished ones he has not looked at"); working
// sessions by their last output, not their turn's start; no class for a stale status (it is the rest); a
// permission prompt seen only in a terminal title (no hook status) is not known to the bridge; plain CLI and
// Hermes sessions have no hook status, so for them only working (3) and the rest (4) apply.
export type ActivityFields = Pick<Thread, 'state' | 'lastOutputAt' | 'needsYouAt' | 'finishedAt'>;
export const ACTIVITY_NEEDS_YOU = 1, ACTIVITY_FINISHED = 2, ACTIVITY_WORKING = 3, ACTIVITY_REST = 4;
const time = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? value : undefined;
// unread: the session's glasses mark is '/' (coding-read.ts readMarker).
export function activityClass(t: ActivityFields, unread: boolean): number {
  if (time(t.needsYouAt) !== undefined) return ACTIVITY_NEEDS_YOU;
  if (time(t.finishedAt) !== undefined && unread) return ACTIVITY_FINISHED;
  if (t.state === 'busy') return ACTIVITY_WORKING;
  return ACTIVITY_REST;
}
// The time a class compares by (newest first); none for working and the rest.
function classTime(t: ActivityFields, rank: number): number {
  return (rank === ACTIVITY_NEEDS_YOU ? time(t.needsYouAt) : rank === ACTIVITY_FINISHED ? time(t.finishedAt) : undefined) ?? 0;
}
// A new array; the input (the Recent order) is not changed. The unread test runs once per session.
export function agentActivityOrder<T extends ActivityFields>(threads: readonly T[], unread: (t: T) => boolean): T[] {
  const keyed = threads.map(t => {
    const rank = activityClass(t, unread(t));
    return { t, rank, at: classTime(t, rank), last: time(t.lastOutputAt) ?? 0 };
  });
  keyed.sort((a, b) => a.rank - b.rank || b.at - a.at || b.last - a.last);
  return keyed.map(entry => entry.t);
}
// The Coding list in the chosen order: Recent is the bridge's order as it came.
export function codingOrder<T extends ActivityFields>(threads: readonly T[], sort: CodingSort, unread: (t: T) => boolean): T[] {
  return sort === 'activity' ? agentActivityOrder(threads, unread) : [...threads];
}
