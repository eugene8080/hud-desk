# Find and search on the module lists

Updated: 2026-12-02

Eugene, 2026-12-02: "For BT keyboard shortcuts, I also want Ctrl F and F3 allow searching on the main
Code/message/email/reader/AI chat menus. Not sure if I should allow the search to allow searching just the titles
of the content as well." The answer is two levels, so typing is instant and Enter reaches the content.

## Keys on a module list (Coding, Email, Messaging, Reader, AI Chat)

| Key | What it does |
|---|---|
| Ctrl+F | Find in the list. Row 0's right column (where `1-8 of 56` shows) becomes `Find: <query>|`. A list has no status row, so the query goes there. |
| typing | Moves the cursor to the first row, from where Find started, whose shown text holds every typed word. The page on screen is searched at once; further pages after a 300 ms pause in typing. |
| F3, Shift+F3 | The next or previous matching row, across pages. Past the end (or the start) the search goes round the list and row 0 says `· wrapped`. No match: `· not found`. |
| Enter | Searches the module's content (below) and shows `[Search: <query>]` with the results. |
| Esc | Ends Find. The cursor stays. |
| F3 with Find off | Starts Find again with the last query and goes to the next match. |

Ctrl+Shift+P lists `Find (Ctrl+F)` on a module list too. The `?` page has the rows `Previous match  Shift+F3 ·
Shift+Enter` and `Search content  Ctrl+F, Enter`.

### The match rule

Every word of the query must appear, in any order. Case and accents are ignored (`cafe` finds `Café`), and
full-width letters match their normal forms (NFKD). A query without spaces matches as a substring, so CJK text
works. The app, the reader's own Find and the bridge use the same code (`app/src/text-match.mjs`), so a result the
bridge finds is found again on its pages.

What Find reads in a list: each row's title, its suffix (a chat's `{3}`, a mail's `*PDF*`) and its right label
(the time, the network, `[repo/Agent]`). It does not read row 0, the Filter rows or a loading row.

### Bounds

- Find reads at most 10 pages besides the one on screen; past that row 0 says `· not in 10 pages`. Coding's list
  is one read of the session list, so it has no page bound.
- The query is at most 100 characters.

## Find marks on a reader page

Eugene, 2026-12-02: "The ? Menu does not show shift F3 for previous, does it work? The searched term is not
highlighted or boxed or shown in anyway. Should we add highlighting or underline or boxing? I'm aware that we already
use some highlighting for our send and reply messages and I want to make sure the search highlighting works with
that."

- Shift+F3 (and Shift+Enter while typing the query) goes to the previous page with the query; the `?` page has the
  row `Previous match  Shift+F3 · Shift+Enter` under `Find, next  Ctrl+F · F3`.
- When Find lands on a page (Enter, F3, Shift+F3, or a search result opened on its match), every match on the page
  is marked, in the Coding, Email, Messaging, Reader and AI Chat readers. Find in a list has no marks: the cursor
  shows the row.
- Pixel fonts: reverse video on the matched characters, a lit box with the letters cut out dark, at ink level 8 of
  15 (`FIND_MARK_INK`, never brighter than the text). Underline and frame are turn backgrounds already, so they
  would be ambiguous; the box is brighter than every band (Ink 1) and than the dimmed replies, and it is drawn last,
  after the halo and the Tube scanlines, so neither darkens it.
- Native text (the glasses' own font cannot style text): the match stands between two marker characters,
  `▷match◁`. The pages are cut from the text with the markers in it, so wrapping and page numbers stay right; when
  the marks come or go, the reader stays on the same text. In the official simulator's native font these two are
  drawn; `⟦⟧ ⟨⟩ ❮❯ ⌜⌝ ⁅⁆` were not; `[ ]` are common in code and chat. Not yet checked on the G2.
- Esc ends Find and removes the marks; the page stays. With the marks on but no query being typed (F3, a search
  result), the first Esc removes them and the next goes back.

## Enter: search the content

The results list has its own row 0 (`[Search: invoice]` and the range) and normal rows: each result is the
module's own row (the same title, marks and right label as the list). The last row is the status row: the
snippet of the row under the cursor, one line around the first matched word (G2 rows are one line, so a snippet
does not fit beside a title). A click opens the item on the first page with the query, with Find carried over:
F3 and Shift+F3 go on from there. When no page of the item holds the query, the status row says so: `· not on
these pages` (the match was in a title or a subject), or for a chat `· in older messages` (the chat shows only
the messages it loads). Back from the item returns to the results; Esc on the results returns to the list where
Find started, cursor kept.

Opening a result does not mark a mail or a chat read (the same as an item opened from another page that
returns to it). An AI chat opened from the results is marked read on the PC, as from the list.

| Module | What is searched | Route |
|---|---|---|
| Email | Gmail: Gmail's own search of the whole mailbox on screen (its query grammar; Spam and Trash left out, as Gmail's search box does), not only the list's `mail.windowDays` window. Newest first, up to 100 threads. IMAP: a TEXT search in every listed folder (Gmail over IMAP: X-GM-RAW in All Mail), within the threads the bridge's catalog holds. | `GET /api/mail/search?account=&q=&page=&size=` |
| Messaging | Beeper Desktop's message search (`GET /v1/messages/search`, literal words in any order, 20 a request): read until 40 chats or 5 requests (100 messages). The results are the chats holding a match, at their newest match; the snippet is that message with its sender. The list's network filter applies. | `GET /api/chat/search?q=&networks=&page=&size=` |
| Reader | The stored documents' titles and text (the `.md` the Reader keeps), in the list's order. A converting or failed document is matched on its title. Up to 100 results and 5 s of reading; then `searched` and `of` say how many documents were read. | `GET /api/reader/search?q=&page=&size=` |
| AI Chat | The stored chats' titles, questions and answers, newest first. | `GET /api/ai/search?q=&page=&size=` |
| Coding | The saved conversations of the sessions the list shows (its Sessions, agent and workspace filters), newest output first, at most 30, read as the reader reads them (the transcript, or Orca's bounded scrollback), three at a time, for at most 8 s. When the time runs out, the results list says how many sessions were read. | `GET /api/threads/search?q=&handles=&page=&size=` |

All five routes are GET and read only: nothing is written to Gmail, Beeper, a transcript, a stored chat or a
document. The mail, chat, Reader and AI Chat routes are behind the bearer token and the private-host gate, like
the rest of each module; Coding's is behind the bearer token, like every Coding route. Every route takes a query of
1 to 100 characters with at least one word (no control characters), a page and a size up to 40, keeps at most 100
results, and keeps a search's results for 60 s so the next pages do not search again (page 0 always searches
again). The logs name the route, the status and the count, never the query or a text.

### An older bridge

`GET /api/capabilities` lists the searchable modules in `search` (`['coding', 'email', 'chat', 'reader', 'ai']`, the
ones the bridge runs). An older bridge sends no `search`: Enter then shows `Search: update the bridge` in row 0, and
Find in the list keeps working.

## Code

- `app/src/text-match.mjs`: the match rule and the snippet (shared with the bridge).
- `app/src/list-find.ts`: which row matches and where the next match is (`findStep`), and the label's fit.
- `app/src/main.ts`: `startListFind`, `listFindType`, `runListFind`, `searchContent`, `searchScreen`, `findFirst`,
  `setFindMarks` (the marks; native layout with `▷ ◁`); `app/src/fine-text.ts`: `drawFindMarks`, `findMarkBoxes`.
- Renders: `scripts/check-list-find-simulator.mjs` (the official simulator, demo data, keys over the WebView's DevTools port).
- `bridge/search.mjs`: query checks, paging, the result cache; each module's route sits with the module
  (`bridge/mail.mjs`, `bridge/mail-imap.mjs`, `bridge/beeper.mjs`, `bridge/reader.mjs`, `bridge/ai-chat.mjs`,
  `bridge/server.mjs` for Coding).
- Tests: `tests/list-find.test.mjs`, `tests/content-search.test.mjs`, `tests/local-agents.test.mjs` (Coding's
  route), `tests/ui.test.mjs` ('List find', 'Search'), `tests/ui-languages.test.mjs` (the labels in nine languages).
