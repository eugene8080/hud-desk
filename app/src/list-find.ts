// Find in a module list (2026-12-02; Eugene: "For BT keyboard shortcuts, I also want Ctrl F and F3 allow
// searching on the main Code/message/email/reader/AI chat menus"). The coordinator's two levels:
// 1. Typing finds rows: Ctrl+F on a module list puts 'Find: <query>|' where row 0's range shows; each typed
//    character moves the cursor to the first row at or after where Find started whose shown text (title,
//    its suffix and the right label) holds every typed word, case and accents ignored (text-match.mjs).
//    F3 / Shift+F3 go to the next / previous match across the list's pages, loading further pages up to a
//    cap and wrapping round the list with a note. Enter is level 2, not 'next'.
// 2. Enter searches the content (main.ts searchContent; bridge/search.mjs).
// This file is the part without the glasses: which row matches and where the next match is. main.ts loads
// pages (the same requests the lists make) and moves the cursor.
import { matchesWords } from './text-match.mjs';
import type { SessionColumns } from './session-list';

// The text a row shows: what Find matches. Mail: 'Sender - Subject' and the date; Messaging: the chat's title,
// its '{3}' and '[12:04|WhatsApp]'; Coding: the title with its handle and '[repo/Agent]'.
export const rowText = (row: Pick<SessionColumns, 'title' | 'right' | 'titleSuffix'>) =>
  `${row.title}${row.titleSuffix ?? ''} ${row.right}`;

// One page of a list as Find sees it: its item rows by screen row (row 0 and the Filter rows are not
// items), and whether a next page exists.
export type FindRow = { row: number; text: string };
export type FindPage = { rows: FindRow[]; hasMore: boolean };
// A match: its page and screen row; wrapped: the search passed the end (forward) or the start (backward).
export type FindHit = { page: number; row: number; wrapped: boolean };
// No match: capped = pages remained unread when the cap was reached, so a match may lie beyond them.
export type FindMiss = { none: true; capped: boolean };
export type FindResult = FindHit | FindMiss;
export const isHit = (result: FindResult): result is FindHit => !('none' in result);

// The next (step 1) or previous (step -1) row whose text holds every word, from screen row `row` of page
// `page`, the row itself counted when `inclusive` (typing: the cursor's row may already match). load(p) gives
// page p (null: it does not exist or failed). At most `maxPages` pages besides the current one are loaded.
// Forward: the rest of this page, the following pages, then (wrapped) the pages before and the start of
// this page. Backward: the start of this page in reverse, the pages before it, then (wrapped) the following
// pages from the last one read, and the rest of this page.
export async function findStep({ page, row, step, inclusive, words, load, maxPages }: {
  page: number; row: number; step: 1 | -1; inclusive: boolean; words: readonly string[];
  load: (page: number) => Promise<FindPage | null>; maxPages: number;
}): Promise<FindResult> {
  if (!words.length) return { none: true, capped: false };
  const current = await load(page);
  if (!current) return { none: true, capped: false };
  const hit = (rows: FindRow[], at: number, wrapped: boolean): FindHit | null => {
    const found = rows.find(candidate => matchesWords(candidate.text, words));
    return found ? { page: at, row: found.row, wrapped } : null;
  };
  const ahead = current.rows.filter(r => inclusive ? r.row >= row : r.row > row);
  const behind = current.rows.filter(r => inclusive ? r.row < row : r.row < row || r.row === row);
  let loaded = 0;
  if (step === 1) {
    const here = hit(ahead, page, false);
    if (here) return here;
    let more = current.hasMore;
    for (let p = page + 1; more; p++) {
      if (loaded >= maxPages) return { none: true, capped: true };
      const next = await load(p);
      loaded++;
      if (!next) break;
      const found = hit(next.rows, p, false);
      if (found) return found;
      more = next.hasMore;
    }
    for (let p = 0; p < page; p++) {
      if (loaded >= maxPages) return { none: true, capped: true };
      const earlier = await load(p);
      loaded++;
      const found = earlier && hit(earlier.rows, p, true);
      if (found) return found;
    }
    // The rows before the cursor, and (F3) the cursor's own row last: the only match is where it is.
    return hit([...behind.filter(r => r.row !== row), ...behind.filter(r => r.row === row)], page, true) ?? { none: true, capped: false };
  }
  const back = <T,>(rows: T[]) => [...rows].reverse();
  const here = hit(back(behind.filter(r => r.row !== row)), page, false);
  if (here) return here;
  for (let p = page - 1; p >= 0; p--) {
    if (loaded >= maxPages) return { none: true, capped: true };
    const earlier = await load(p);
    loaded++;
    const found = earlier && hit(back(earlier.rows), p, false);
    if (found) return found;
  }
  // Wrap: the pages after this one, read forward (the last page is not known in advance), searched from
  // the last one back.
  const later: { page: number; rows: FindRow[] }[] = [];
  let more = current.hasMore;
  for (let p = page + 1; more; p++) {
    if (loaded >= maxPages) return { none: true, capped: true };
    const next = await load(p);
    loaded++;
    if (!next) break;
    later.push({ page: p, rows: next.rows });
    more = next.hasMore;
  }
  for (const { page: p, rows } of back(later)) {
    const found = hit(back(rows), p, true);
    if (found) return found;
  }
  return hit([...back(ahead), ...behind.filter(r => r.row === row)], page, true) ?? { none: true, capped: false };
}

// The find label in row 0's right column: `template` with the query shortened from the start ('…' then its
// end, which is what was typed last) until `fits` accepts it. The template's {0} is the query.
export function fitFindLabel(template: (query: string) => string, query: string, fits: (text: string) => boolean): string {
  let label = template(query);
  if (fits(label)) return label;
  const chars = Array.from(query);
  for (let cut = 1; cut < chars.length; cut++) {
    label = template(`…${chars.slice(cut).join('')}`);
    if (fits(label)) return label;
  }
  return template('…');
}
