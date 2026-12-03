// Content search for the module lists (2026-12-02; Eugene: "Ctrl F and F3 allow searching on the main
// Code/message/email/reader/AI chat menus"). On a list, Ctrl+F finds rows by their shown text in the app;
// Enter on the query asks the bridge to search the module's content. One read-only GET route per module,
// each behind that module's own gate (mail, chat, reader and AI Chat: the bearer token and the private-host
// gate; Coding: the bearer token, like every Coding route):
//   GET /api/mail/search?account=&q=&page=&size=    Gmail's own search of the whole mailbox; IMAP: TEXT search
//   GET /api/chat/search?q=&networks=&page=&size=   Beeper Desktop's message search; results are chats
//   GET /api/reader/search?q=&page=&size=           the stored documents' titles and text
//   GET /api/ai/search?q=&page=&size=               the stored chats' titles, questions and answers
//   GET /api/threads/search?q=&handles=&page=&size= the listed Coding sessions' transcripts (bounded)
// Every route answers { items, hasMore, total, totalExact?, searched?, of?, partial? }; each item is the
// module's normal list item plus `snippet`, a one-line excerpt around the match for the glasses' status row.
// Nothing here writes: no Gmail label, no Beeper read mark, no transcript, no stored chat or document.
// Logs name the route, status and count only (bridge/server.mjs handlePrivate), never the query or a text.
import { MAX_QUERY_CHARS, leadSnippet, matchSnippet, matchesWords, queryWords } from '../app/src/text-match.mjs';

export { MAX_QUERY_CHARS, leadSnippet, matchSnippet, matchesWords, queryWords };

// The most results one search keeps (about twelve native pages): the search reads no further.
export const MAX_RESULTS = 100;
// The largest page a search route answers (the list's own cap, bridge MAX_PAGE_SIZE).
export const MAX_SEARCH_PAGE = 40;
// A page beyond this is refused: at most MAX_RESULTS results exist.
const MAX_PAGE = 1000;
// How long a search result set is kept for its next pages (the user pages through it on the glasses).
export const RESULT_TTL_MS = 60_000;

// An error a non-private route (Coding) answers with its own status (bridge/server.mjs handle()).
export class SearchError extends Error {
  constructor(code, status = 400) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

// The query and paging of a search request. `bad` makes the module's own 400 error. The query: 1 to
// MAX_QUERY_CHARS characters after trimming, no control characters, at least one word.
export function readSearch(params, bad) {
  const raw = params.get('q');
  if (typeof raw !== 'string' || raw.length > MAX_QUERY_CHARS * 2 || /[\u0000-\u001f\u007f]/u.test(raw)) throw bad();
  const query = raw.replace(/\s+/gu, ' ').trim();
  const words = queryWords(query);
  if (!query || query.length > MAX_QUERY_CHARS || !words.length || !query.isWellFormed()) throw bad();
  const rawPage = params.get('page') ?? '0';
  const rawSize = params.get('size') ?? '8';
  if (!/^\d{1,4}$/.test(rawPage) || !/^\d{1,3}$/.test(rawSize)) throw bad();
  const page = Number(rawPage), size = Number(rawSize);
  if (page > MAX_PAGE || size < 1 || size > MAX_SEARCH_PAGE) throw bad();
  return { query, words, page, size };
}

// One page of a result list (already capped at MAX_RESULTS). totalExact false: the search stopped at the
// cap, so more items may match than `total` (the app shows '1-8 of 100+').
export function pageOf(results, page, size, extra = {}) {
  const start = page * size;
  return { items: results.slice(start, start + size), hasMore: start + size < results.length, total: results.length,
    ...(results.length >= MAX_RESULTS && { totalExact: false }), ...extra };
}

// The newest few searches, each for RESULT_TTL_MS: page 2 of a search does not search again. A failed
// search is not kept. `key` must include everything the result depends on (query, account, filter).
// fresh: search again even when kept (page 0 is a new search: Enter on the query; later pages page it).
export function resultCache({ ttl = RESULT_TTL_MS, max = 16, now = Date.now } = {}) {
  const entries = new Map();
  return {
    get(key, load, fresh = false) {
      const hit = entries.get(key);
      if (hit && !fresh && now() - hit.at < ttl) return hit.value;
      const value = Promise.resolve().then(load);
      entries.delete(key);
      entries.set(key, { at: now(), value });
      value.catch(() => { if (entries.get(key)?.value === value) entries.delete(key); });
      while (entries.size > max) entries.delete(entries.keys().next().value);
      return value;
    },
    clear() { entries.clear(); },
  };
}

// The snippet for an item: the first of `texts` (in order of interest) with a query word in it, else the
// lead of the first non-empty one.
export function snippetOf(texts, words) {
  for (const text of texts) {
    const found = matchSnippet(text, words);
    if (found) return found;
  }
  const first = texts.find(text => String(text ?? '').trim());
  return first === undefined ? '' : leadSnippet(first);
}
