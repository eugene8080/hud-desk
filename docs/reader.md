# HUD Desk Reader: documents on the glasses (bridge side)

Updated: 2026-12-05

The Reader puts articles, PDFs, EPUBs, text and Markdown files on the G2 glasses. The bridge on your PC
fetches and converts documents to Markdown and keeps the library and reading positions. The phone's
Reader card opens documents on the glasses. Eugene asked for it on 2026-11-30 ("can we just build
the reader now so it's done then submit to evenhub with the reader included?") and chose the intake
routes, the formats and the PDF engines described here. The glasses and phone screens are a separate
part of the app (`app/src`), built against the [Bridge API](#bridge-api) below.

## Extra dimming

Use **Extra dimming** in the HUD home's or Reader's long-press menu, or in phone Settings. The setting dims all
HUD Desk content on the glasses, including the HUD, module lists, articles, News headlines and pictures.
The Reader font controls article text and the Menu font controls lists. The Even app sets system brightness.
The firmware draws its long-press popup at system brightness.

The choices share one saved setting. Native text has four visible brightness levels. **Off–3**, **4–7**,
**8–11** and **12–14** each produce one native text level, in order from brightest to dimmest.
Choose a pixel font for finer or deeper dimming. Pixel fonts use all 15 visible image levels, so
Off, 7 and 14 send levels 15, 8 and 1 respectively.

## Getting documents in

1. **Phone page.** Paste a link or a text on HUD Desk's phone page. The app sends it to
   `POST /api/reader/add`. A link answers at once; the document shows as *converting* until the
   bridge has fetched it.
2. **A folder on the PC.** Put `.pdf`, `.epub`, `.txt`, `.md` or `.markdown` files into the Reader folder, at
   the top or in subfolders. The bridge picks them up within seconds.
   - Default folder: your **Documents** folder + `HUD Desk Reader`, created if it is missing.
     On Windows this is the Documents *known folder* from the registry
     (`HKCU\...\Explorer\User Shell Folders\Personal`), which follows a redirection to OneDrive or
     elsewhere. On macOS it is `~/Documents/HUD Desk Reader`.
   - The phone's **Reader** card and **Settings > Reader** show the full PC path, a Copy button,
     accepted types, the last scan's file count and whether the watcher is active.
   - **Change folder** offers the PC's Documents and Desktop folders, plus OneDrive when configured.
     Choose a suggestion or enter a full path. To create a missing folder, tick **Create the folder
     if it does not exist**. Its parent must already exist.
   - The bridge refuses drive and volume roots, administrative shares, system and program folders,
     the profile root and its ancestors, AppData or Library, dot-folders, the HUD Desk repo and its
     ancestors, and any path through a link or junction. The folder must be readable.
   - Saving starts watching and indexing the new folder. Existing documents keep their original
     source file, even when the new folder contains a file with the same name.
   - The bridge watches the folder (`fs.watch`, recursive) and also scans it every 60 seconds in case
     an event was missed.
   - A changed file is converted again (same document, reading position kept in proportion).
   - A deleted file hides its document and deletes the library's copy of its text. If the file comes
     back (a sync tool can remove and restore a file), the document shows again with its position.
   - The bridge **never writes or renames anything in the folder**, and deletes a file only when you
     delete its document (2026-11-30, *Delete* below): then the file goes to the **Recycle Bin**
     (macOS: the Trash), from where it can be restored, and OneDrive or another sync tool passes the
     deletion on. It does not follow symbolic links or Windows junctions (in or out of the folder),
     and it reads or moves a file only when the file's real path is inside the folder.
   - A file that cannot be read yet (an online-only OneDrive file, a copy still in progress, a lock)
     gets no document; the bridge tries again later, waiting 15 s, 30 s, 60 s ... up to 10 minutes.
   - Hidden files (`.name`) and Office lock files (`~$name`) are skipped. Depth limit 10 folders,
     5,000 files.
3. **Send to HUD Desk** from a browser or another app, with an add-only key: a bookmark in Chrome sends
   the page you are on (2026-11-30); Android's share sheet and a desktop Chrome extension send a link or
   the page (2026-12-04). See the two sections below.
4. **Library folders** (2026-12-05): folders on the PC or in OneDrive, Dropbox or Google Drive that the glasses
   browse; a file becomes a document only when you open it. See [Library folders](#library-folders-2026-12-05).

## Library folders (2026-12-05)

Eugene: "can the even app have an option to add a folder on the PC or in a cloud location such as onedrive Dropbox,
Google drive, where users store all of their reading material. and instead of loading all these documents you can just
navigate around this directory before selecting the PDF or document you want to read."

**Browse, not import.** The Reader folder above imports every supported file under it and converts each one up front:
right for a small inbox, wrong for a library of hundreds of books. A library folder is only listed. The bridge reads
one folder's names and their sizes and times when you open that folder, and converts a file only when you open it. Code:
`bridge/reader-library.mjs` (bridge), `app/src/reader-browse.ts` (rows), `app/src/main.ts` (glasses screens),
`app/src/phone-library.ts` (phone).

- **Adding a folder** (phone: Settings > Reader > *Library folders*, *Add folder*): pick a suggestion or type a full
  path, and the name the glasses show (default: the folder's own name). Rename and Remove per folder. At most 20.
  Removing a folder keeps the documents already opened from it (their text stays; Delete removes them).
- **Same safety rules as the Reader folder** (`validateReaderFolder`): no drive or volume root, no system, program,
  profile (or a folder holding the profile), AppData, dot or HUD Desk repo folder, no path through a symbolic link or a
  junction; the folder must exist (a library folder is never created) and is stored as its real path. One difference:
  on macOS a folder below `~/Library/CloudStorage/<provider>` is allowed for a library folder only, because the sync
  clients keep their folders there (the rest of `~/Library` stays refused). The same folder twice is refused
  (`folderIssue: 'duplicate'`), a 21st folder too (`'limit'`).
- **Read-only.** The bridge never writes, renames or deletes anything in a library folder. *Delete* on a library
  document removes only the library's copy of its text (the Yes/No page says 'The file on the PC stays.').
- **Suggestions** (only folders that exist; found again at most every 5 minutes):
  - *Documents* and *Desktop*: the Windows known folders from the registry (as the Reader folder's default), else
    `~/Documents` and `~/Desktop`.
  - *OneDrive*: the client's own environment variables (`OneDriveConsumer`, `OneDriveCommercial`, `OneDrive`), and on
    Windows its registry values (`HKCU\Software\Microsoft\OneDrive` `UserFolder`, and `Accounts\Personal`,
    `Accounts\Business1..3` `UserFolder`). macOS: `~/Library/CloudStorage/OneDrive-*`.
  - *Dropbox*: its `info.json` (Windows `%APPDATA%\Dropbox` and `%LOCALAPPDATA%\Dropbox`; elsewhere `~/.dropbox`),
    which names the folder of each account (`personal`, `business`). macOS also `~/Library/CloudStorage/Dropbox*`.
  - *Google Drive for desktop*: on Windows a fixed drive whose volume label mentions Google or has the
    `<account> - Google Drive` form (the label is cut at 32 characters, checked 2026-12-05 on the bridge PC) and whose
    root holds `My Drive`; the suggestions are `<drive>:\My Drive` and `<drive>:\Shared drives` (a drive root is
    refused). The labels come from Windows PowerShell (System32's) running a fixed `[IO.DriveInfo]` script with no
    input, 8 s at most; network drives are not asked. macOS: `~/Library/CloudStorage/GoogleDrive-*/My Drive`, or the
    older `/Volumes/GoogleDrive/My Drive`.
  - A folder's sync client (shown next to it: *OneDrive*, *Dropbox*, *Google Drive*) is the detected folder it sits in,
    else a step of its path named `OneDrive…`, `Dropbox…`, `My Drive` or `GoogleDrive-…`; kept with the folder when it
    is added.
- **Browse** (`GET /api/reader/browse`): one folder per request: its folders first, then its `.pdf`, `.epub`, `.txt`,
  `.md` and `.markdown` files (other files, hidden `.names`, Office `~$` lock files, `$RECYCLE.BIN` and `System Volume
  Information` are left out), sorted by name (numbers in names in number order) or by modified time (newest first),
  paged. Only `readdir` and `lstat`: no file is opened, so no online-only file is downloaded by browsing. A link or a
  junction is never shown or followed; the path asked for is checked step by step (each step a plain name, not a link)
  and its real path must be the path itself, inside the folder's real path. Limits per request, not for the tree: the
  first 2,000 names of a folder (more: `truncated`, the glasses' range reads '1-7 of many'), 32 folder steps.
- **Online-only files.** A file of 1 KB or more with no space allocated on disk is shown *Online* (Windows: the
  placeholders of OneDrive and Dropbox report AllocationSize 0, which Node gives as `blocks`; macOS: a dataless file).
  Smaller files can live inside the NTFS file record with no allocation of their own, so they are never flagged.
  Whether Google Drive for desktop's virtual drive reports this is **not checked**; there the read simply waits.
- **Open on demand** (`POST /api/reader/open`): the file becomes a document with source `library` (the folder's id and
  the file's path below it). Opening it again reuses that document while the file's size and modified time are the
  same; a changed file is converted again **in place** (same document, the reading place moved in proportion). Two
  library reads at most run at once (an online-only read holds one of Node's file threads until the sync client
  delivers it). The answer waits up to 2.5 s for the text, so a text file or a short PDF opens at once.
  - **Downloads.** An online-only file (or any read still running after 1.5 s) shows *Downloading from OneDrive…*
    (the client's name, or *Downloading…*). Reading the file is what makes the sync client download it. A read is
    waited for up to 60 s, then tried again after 15 s, 30 s, 60 s, 120 s ... (a second try joins the first read
    rather than starting another), up to 10 minutes in all; then the document fails with *file not downloaded*.
  - **PDFs: the text layer first**, then the better engine in the background, as *PDF conversion* says: `local` ->
    Marker when it runs; `claude` / `codex` -> that engine for a document first opened after the choice, while its CLI
    is on the PC; `text` and `ask` -> nothing more (Ask's user picks with *Convert…*). The document stays readable on
    the text layer meanwhile (status `ready`, `upgrading: 'marker'`; the glasses' status row says 'Converting with
    Marker (local)…'), and when the engine is done its text replaces the text layer's, the reading place moved in
    proportion. The glasses show the new text the next time the document is opened; a place saved from the older text
    is moved in proportion too (`length` in `POST /api/reader/position`). A scan (no text layer) gets the better engine
    as its first conversion. A document converted before (a changed file, or an unchanged one still on its text layer,
    e.g. a Marker run cut off by a bridge stop) gets Marker at most: a cloud engine never runs by itself on a document
    that already had text. *Convert…* still adds versions as for any PDF.
  - **EPUB books** (merged with worker reader-navigate, 2026-12-05) open through the Reader's EPUB conversion
    (`bridge/reader-epub.mjs`, see *EPUB* above): chapters in book order, the book's contents for *Contents*, the
    book's own title, as a Reader folder EPUB. A PDF's text layer keeps its page starts and outline, and Marker, Claude
    and Codex go through the same transcription as a Convert… (their page markers become *Go to page*); a library
    PDF's title stays its file's name.
  - Same size limit as the rest of the Reader: 50 MB (413 `file over 50 MB`, no document made).
- **Glasses.** The Reader list's **PC** tab (2026-12-07; was the *Browse PC folders* lead row) shows *Recently opened*
  and each library folder with its sync client (`[OneDrive]`; `[Not available]` when the folder is gone). A click opens
  a folder page: row 0 is the folder's place shortened from the left (`[…/Fiction/Sea stories]`) and the range;
  row 1 the sort (*Sort: Name* / *Sort: Modified*, a click switches it); then folders (`[Folder]`) and files:
  `[PDF|2.4 MB]`, `[PDF|Online|80 MB]` for an online-only file, `- Title [PDF|35%]` once opened (`/` opened but not
  read yet), `[PDF|Converting…]` with the moving dot. A click on a folder opens it, on a file opens the document (a
  waiting page while it downloads or converts, which opens it when ready). A double-click goes up a folder, to the row
  it came from; from a library folder's top to the library page; from there to the Reader list on the PC tab; from a
  document back to its folder page. Each library folder reopens at the folder last shown (kept on the phone,
  `reader-browse-last`; the sort in `reader-browse-sort`). *Recently opened*: the library documents, last opened or
  read first, `[PDF|35%]`; a click opens it at its place. Library documents are also in the Clipped tab (newest first
  opened on top), where Delete, Convert…, Send to a chat and AI Chat work as for any document.
- **Phone.** Home > Reader, card **Library**: the same browser (Recently opened, the library folders, a folder's
  folders and files with *Up*, *All folders*, the sort and *More*); a tap on a folder opens it, on a file reads it on
  the glasses, on a recent document opens it there. Settings > Reader, **Library folders**: the list (name, full path,
  sync client) with Rename and Remove, and Add folder.
- **Logs** carry the folder's id, document ids, kinds, depths, counts, times and the sync client's name; never a path, a
  folder or file name or a label. The server's access line carries the route without its query.
- **Not checked live:** a real OneDrive, Dropbox or Google Drive download, the Google Drive online-only flag, macOS,
  the phone card in the Even app's WebView, and the glasses screens on a G2 (tests use temporary folders and stubs).

## Reader list tabs (updated 2026-12-13)

Eugene: "on the reader menu page I'm thinking we can have the second row show 'Saved News PC' … square bracket around
the one that is selected … click on that row to cycle … the unread article {} indicator will move from after reader at
the top to after each one of saved, News, PC".

Row 1 of the Reader list shows `[Feed {5}]  Metered 3/10  Clipped {2}  PC Library`. **Feed** holds subscription, free-stories
and open-access papers. **Metered** holds papers with monthly allowances. Its fraction is the remaining allowance over
the total. If several papers have a known allowance, it shows the one with the fewest articles remaining. Each paper
also shows its own usage. **Clipped** holds what the user sent (Android share page, Chrome extension or links added in
the app), and **PC Library** shows the PC's library folders.

Square brackets mark the selected tab. Curly braces count documents never opened in Clipped and ready, unopened articles
in Feed or Metered. Each paper row shows its share of that count after its name, on the glasses and phone. Only ready,
unopened headlines currently listed in a feed count toward its total. With the bridge offline or the tab set to
*Only on phone*, the counts use the saved phone copies and their local open status. A zero count has no braces.
The two news tabs appear when they have feeds (offline, when they have
saved articles). PC Library appears when the bridge offers library folders. With only Clipped, there is no row 1 and
row 0 shows `[Reader {n}]`. With a tab row, row 0 shows `[Reader]` and the module switch keeps the Clipped unread count.

A click or Enter on row 1 opens the tab chooser with the current tab bracketed. Ring swipes and Left/Right move the
brackets through the available tabs, wrapping at the ends. The list and its cursor stay in place. Click or press Enter
to select the bracketed tab. Select the current tab, double-click or press Esc to close the chooser with the same tab
open. The live phone preview supports the same tap and swipe gestures. With the chooser closed, Left and Right on row 1
switch tabs directly. Elsewhere they change pages. A news tab shows its papers or, with one paper, its headlines. A double-click
from an article or folder returns to the selected tab. Feed is the first-open default when present. The phone keeps the
selected `reader-tab` (`news`, `metered`, `saved` or `pc`). An older `news` preference still selects Feed when available.
If the saved tab is absent, the first available tab opens. The row fits Native and every pixel font in all nine languages.
The labels shorten as needed to keep the counts and allowance visible.

**Phone mark** (online only). A row whose document has a copy on the phone (the offline store, see *Reading without the PC*)
ends its right column with `|P` inside the brackets: `[Web|20:04|P]`, `[PDF|35%|P]`, a Feed headline `[…|P]`, a library
file or a Recently opened row. `P` is plain ASCII, so every font draws it. The list is not asked again to learn this: the
store is on the phone. Offline every listed row is on the phone, so no mark is drawn and the offline rows keep
`[PDF|On phone]`.

**Only on phone** (long-press menu row, online, when the tab row shows; since 2026-12-07 the row is a value row that shows the current setting, `Location: All` or `Location: Phone`, and a click switches it; nine languages). The filter is per
tab, kept on the phone as `reader-tab-phone` (a JSON list of tab ids, for example `["saved","news"]`) until switched
off, and shown on the tab as `|P` (`[Clipped {2}|P]`). A filtered tab is drawn from the phone's copy (the same view as
offline, with the mark and the online menu): paging, the range count and the tab's unread count follow the filter.
Clipped lists the copies that are not News articles. Feed and Metered list their saved papers or headlines. PC Library lists
the library documents that have a copy (its roots and Recently opened need the PC). Delete and Keep work as online.
With only Clipped (no tab row) the filter is not offered, because nothing would show it is on.

### The phone's Documents card follows the glasses (2026-12-07, worker phone-mirror-reader)

Eugene: "I want the document section of the reader module in the even app to reflect the articles that I have up on my G2
screen." The phone's Reader page Documents card shows the list the glasses' Reader shows, not a list of its own.
- **Title**: the tab and the place: `Clipped`, `Feed`, `Feed · Bloomberg`, `PC Library`, `PC Library · <folder>`,
  `Recently opened`. While 'Only on phone' is on for the tab, the line under the title adds `Location: Phone` after the page range (the segment keeps the glasses' `|P`).
- **Rows**: the glasses' rows in the glasses' order: the marker (`/` never opened, `-` opened, `o` not fetched) and the
  right column (`[Web|20:04|P]`). A row that has a document behind it (Clipped, the offline copies) keeps the card's own
  look and actions (share, swipe to delete, Keep on phone, conversions). Feeds, a paper's headlines, library folders and
  files, Recently opened and the sort row are plain rows. On the phone, each paper occupies one line with its name,
  unread count, access label or budget, and move arrows. The access label uses its short form when space is tight,
  then the name shortens if needed. The range of the glasses page (`1-7 of 23`) is under the title.
  The card shows the glasses' page only; the glasses' page turns move it.
- **Sort / Filter**: use the button beside Refresh on the phone or the long-press action on the glasses. The phone
  saves the choices and both surfaces use them. Sort papers by your saved order, most unread, last successful feed fetch,
  or name. Filter to papers with unread articles, with at least one ready article, or by access. Choosing Metered
  opens the Metered tab when available. Subscribed and Free open Feed. Free includes papers offering free stories.
  The move arrows are available in the unfiltered saved order. Inside a paper, choose feed order, newest first,
  or unread first, and show all, unread, or ready headlines. An unread headline is ready and has never been opened.
  A single paper shown directly under the tab offers both sets of controls. The tab's unread total covers all its feeds.
- **Tap**: a document row opens on the glasses (as before). Any other row runs the click the glasses run (open a paper, a
  folder, a headline, a library file). The glasses go to the Reader module first when they are elsewhere.
- **Tabs**: a segmented control with the glasses' order, counts and allowance (`Feed 5`, `Metered 3/10`, `Clipped 2`, `PC Library`); tabs the glasses
  hide (no feeds, no library, only Clipped) are not here. A tap moves the glasses' Reader to that tab.
- **Update**: every time the glasses draw a Reader list (tab, paper, folder or page change; a row going from fetching to
  ready on the Reader's poll) main.ts publishes it (`publishReaderMirror`, `app/src/main.ts`; row model in
  `app/src/reader-mirror.ts`) and phone.ts draws it.
- **Glasses elsewhere**: the card keeps the last Reader state. Before the glasses drew a Reader list (a fresh start) it
  shows the Clipped list it read itself, as before.
- **Offline** (no PC): the glasses list the phone copies, and so does the card.

**Only on phone in a paper's headline list** (2026-12-07, worker phone-filter-feeds). Each paper's online headline list has
the same long-press row (`Location: All` / `Location: Phone`, menu id 1133). Each paper shares its tab's setting (`news` or
`metered` in `reader-tab-phone`). Switching it on in a paper switches it on for its tab and the other papers in that tab. Switching it off
anywhere switches it off everywhere, so no per-paper switch can hide headlines. On, the list shows only the headlines
whose article has a phone copy, newest first, paged and counted on the phone; rows end `|P]`, row 0 reads `[Paper|P]`, a
click opens the copy and a double-click returns to the list. Metered papers keep the last saved allowance while filtered
or offline. Offline everything listed is on the phone, with no Location row or
mark. The paper list of feeds (before a paper is opened) has no filter row.

**A paper opened from the filtered Feed tab** (2026-12-08, worker ai-flap). With the filter on, the Feed tab lists papers from the phone
copy and a paper opens through `showOfflineNewsList`, which had no Location row (Eugene: 'a one-way street': All -> Phone worked, then
back to the Feed tab and into the paper, no row). It has the row now (`offlineNewsLocationMenu`, not with the bridge away); 'Location: Phone'
-> All leaves for the online headline list, whose own row switches back. Test: tests/ui.test.mjs 'a paper opened from the filtered Feed tab'.

## News feeds (2026-12-07)

Eugene: Even's news widget shows short previews; he wants full-length articles from his subscriptions, preloaded, in a
list he can scroll and select. An Even Widget cannot scroll, select or open the Plugin, so the list is in the Reader.
First feed: Bloomberg's front page, 10 articles preloaded; the New York Times' free stories since the same day. Code:
`bridge/reader-news.mjs` (feeds, preload, state), `bridge/reader.mjs` (the link path, the routes), `app/src/reader-news.ts`
(rows), `app/src/main.ts` (glasses screens), `app/src/phone-news.ts` (phone).

- **Sources.** The first time the bridge has no News settings, it saves BBC, CBC, The Guardian and CNN as starter papers.
  Remove them in Settings > Reader > *News feeds*. An existing News configuration, including an empty feed list, is kept.
  With no feeds, the bridge makes no feed requests. *Add free papers* adds any missing starters and stops at the
  feed limit. It sits above the fold and appears as a button with no feeds or a smaller link with existing feeds.
  It is hidden when no starter feed can be added. Add other feeds
  with the preset picker or by address. Web sources can be
  **RSS/Atom** (the default; `kind` absent or `'rss'`) and **front page** (`kind: 'page'`). A page feed's URL is a site's
  home page. At most 30 feeds (10 until 2026-12-07), stored in the Reader's `settings.json` as `news: { feeds: [{ id, name, url, addedAt,
  preset?, kind?, onlyReadable, access?, allowance? }], preload, starterSeeded? }`, validated like the library folders (https only, unique ids). An RSS feed
  is read with the bridge's public fetch: https only, 2 MB, 15 s idle and 40 s in all, 5 redirects, a feed that declares
  XML entities refused. **The feed's order is kept** (a front page is not in time order); title, link, plain-text
  description, author and date are kept; an item with no https link is dropped.

  Use the up and down arrows next to a paper on the phone's Feed or Metered list, or in Settings > Reader > *News feeds*.
  Each move swaps the paper with its neighbor in the same tab. The bridge saves one order for both phone surfaces and the glasses.

  | Preset | Kind | Address | Skip / article rule | Chrome list |
  |---|---|---|---|---|
  | Bloomberg front page | RSS | `https://feeds.bloomberg.com/news.rss` | `/news/videos/`, `/news/audio/` | bloomberg.com (full text) |
  | New York Times top stories | RSS | `https://rss.nytimes.com/services/xml/rss/nyt/HomePage.xml` | none | nytimes.com (login, full text) |
  | BBC News top stories | RSS | `https://feeds.bbci.co.uk/news/rss.xml` | `/news/videos/`, `/iplayer/`, `/sounds/` | not required for the public articles |
  | CBC top stories | RSS | `https://www.cbc.ca/webfeed/rss/rss-topstories` | `/player/` | not required for the public articles |
  | The Guardian international | RSS | `https://www.theguardian.com/international/rss` | `/video/`, `/audio/`, `/gallery/` | not required for the articles; the feed itself answers HTTP 403 to the bridge's fetch (2026-12-07), so add theguardian.com to the list to read the feed through Chrome |
  | The Economist latest | RSS | `https://www.economist.com/latest/rss.xml` | `/podcasts/` | economist.com (the feed reads fine with the bridge's fetch, 100 items, 2026-12-07; the articles are teasers without a login) |
  | Financial Times home | RSS | `https://www.ft.com/rss/home` | none | ft.com (login; most stories are teasers) |
  | Washington Post world | RSS | `https://feeds.washingtonpost.com/rss/world` | none | washingtonpost.com (full text) |
  | Washington Post politics | RSS | `https://feeds.washingtonpost.com/rss/politics` | none | washingtonpost.com |
  | Washington Post U.S. | RSS | `https://feeds.washingtonpost.com/rss/national` | none | washingtonpost.com |
  | South China Morning Post news | RSS | `https://www.scmp.com/rss/91/feed` | `/presented/`, `/video/` | scmp.com (paywalled) |
  | The Province | RSS | `https://theprovince.com/feed` | none | not required for the public articles |
  | CNN front page | page | `https://edition.cnn.com/` | dated path `/YYYY/MM/DD/…` | edition.cnn.com (the page, and the articles) |
  | Los Angeles Times | RSS | `https://www.latimes.com/index.rss` | none | latimes.com (metered) |
  | The Hockey News | RSS | `https://thehockeynews.com/rss/THNHOME/full` | none | public articles |
  | Washington Post front page | page | `https://www.washingtonpost.com/` | dated path | washingtonpost.com |
  | WSJ World / Markets / U.S. Business / Technology / Politics | RSS | `https://feeds.content.dowjones.io/public/rss/` + `RSSWorldNews` / `RSSMarketsMain` / `WSJcomUSBusiness` / `RSSWSJD` / `socialpoliticsfeed` | `/video/`, `/podcasts/` | wsj.com (paywalled) |
  | WSJ front page | page | `https://www.wsj.com/` | last path segment ends with `-` and 8 lowercase hex (query stripped); live check 2026-12-07 | wsj.com |
  | The Province front page | page | `https://theprovince.com/` | `/news/` plus a hyphen slug | theprovince.com (plain HTML had no article links, 2026-12-07) |

  The old `feeds.a.dj.com` WSJ feeds stopped on 2025-01-27; `https://www.wsj.com/xml/rss/3_7085.xml` answers 401. The
  Dow Jones feeds `RSSOpinion` (it mixes in `/video/series` and `/podcasts/`) and `RSSLifestyle` have no preset: add them by
  address. The phone's add select groups the presets by newspaper (`paper` in the presets list); a preset with `paywall: true`
  shows a note: full text needs a subscription in the PC's Chrome; without one you get headlines, summaries and any free
  stories.

  **Preload mode (2026-12-07; per feed).** Eugene: on metered sites such as the Washington Post the background preload may
  use up the monthly free articles instead of finding free stories. *Ready in advance* (`preloadMode: 'ahead'`) is the preload
  described below. *When I open it* (`'open'`) fetches nothing in the background: the headline list shows **every** headline
  (an unknown one marked *Summary*, a click fetches it through Chrome as usual); a story once known to be subscriber only
  is hidden with *Only articles I can read* on and marked *Subscriber* when off; if its fetch fails, the failure page still
  offers the feed's description as the Preview document. Metered access always uses *When I open it*, including older feeds
  with a saved *Ready in advance* setting. Other feeds still use their saved preload choice. Their preset default is
  *Ready in advance*. The phone's Access setting moves a paper between Feed and Metered as soon as it saves.

  **Access type and monthly allowance (2026-12-07; per feed).** Eugene: the glasses' feed list should show which papers have a
  monthly allowance and how many are used, and which only have the site's free stories. Each feed has `access`:
  `subscription` | `metered` | `free-stories` | `free`. Preset defaults (unverified; change them on the phone): Bloomberg
  `subscription`; Washington Post, SCMP, The Economist, Los Angeles Times `metered`; NYT, FT, WSJ `free-stories`; BBC, CBC,
  The Guardian, The Province, CNN and The Hockey News `free`. A custom feed starts as `free`. Metered feeds also have optional `allowance` (1–100), the monthly
  total the user typed. **Used** is counted **per site per UTC calendar month**: each full article HUD Desk loaded from that
  site that was not declared free (`schema.org` `isAccessibleForFree` true does not count). When a captured page shows the
  site's own meter (patterns such as "N of M free articles", "N free articles left", "You have N articles remaining"), that
  reading is preferred: used = M − N, total = M, with the time seen. Otherwise total is the feed's allowance, or unknown.
  State: `meters` in `news.json`. Glasses right label: *Subscribed*, *Free stories*, *Free*, or for metered `2/5`, `2 used`,
  or *Used up* when exhausted (opening a headline still works; the site may show a teaser). A metered feed's **headline
  list** puts the budget in row 0 (`[Washington Post · 2 of 5 used]`; cut the paper name first to fit). A headline already
  known free (schema.org free when loaded) shows *Free* on the right instead of the age. Phone: a select per feed, the
  allowance field when metered, and *Used this month: 2 of 5 (site, 14:05)* or *(counted by HUD Desk)*.
  `POST /api/reader/news/settings` `{ access: { id, value } }` | `{ allowance: { id, value: n|null } }`.

  **A preset with the address of a feed added by hand joins that feed** when the settings load and when it is added
  (no duplicate): the skip rules, site and note apply; a name the user typed stays, the default name (the host) becomes the preset's.

  A custom address is RSS/Atom unless the form's *Front page* choice is set. A custom front page uses a generic rule:
  same site (the page's host or a subdomain of it), https, a path of 2+ segments whose last one is a hyphen slug or a
  dated path; never `/video`, `/videos`, `/live-tv`, `/audio`, `/podcasts`, `/newsletters`, `/account`, `/subscribe`,
  `/search`, `/tag`, `/topic`, `/author`, `/category`, or a section index. Links in document order, deduplicated, at most
  40. Title (2026-12-07 rule) = among anchors to one URL, a heading or aria-label/title text first; else the first
  headline-like text in document order (4-20 words); a text of 21-25 words, under 4 words, or cut off with an ellipsis
  ranks below that, and a text over 25 words is a summary used only when nothing else exists. A later anchor replaces
  the kept one only with a higher rank, so among equals the first stays (WSJ: the summary anchor no longer wins by
  length). An anchor that runs a headline into a subtitle gives its heading child or its first block (child element,
  else first line). Never a photo credit such as `Name/Reuters`; leading age stamps and a bare kicker word (Analysis,
  Opinion, Live, Video, Exclusive, Breaking, Watch; with or without the bullet) stripped when an upper-case word follows
  it; under 4 words with no heading dropped. CNN's
  RSS is not used (last built 2024, newest item 2023).
- **Front pages through Chrome.** When the page's site is on *Fetch through the PC's Chrome*, refresh queues **one
  Chrome page load** for that home page. The job is not a Reader document: the bridge takes the returned HTML, reads
  the article links, and keeps no record. When the site is not on the list, the bridge fetches the home page itself
  (sites that serve the links in the HTML). **Extension 1.0.10 / 1.0.11 (2026-12-07):** a front-page (`links`) job no longer
  waits for `readyState` `complete` (ads and players often keep the tab loading past the 23 s capture budget). Once the
  document is interactive, the background tab scrolls to the bottom in steps so lazy lists fill, then copies when the
  count of same-site https links has not grown for about 2 seconds (about 4 seconds after a scroll has reached the
  bottom, so a late list can still land — Sportsnet Canucks overview, live 2026-12-07), or 3 seconds before the capture
  budget ends. When the page height grows at the bottom, the tab scrolls to the new bottom and the quiet window
  restarts. A short page that never scrolled stays on the 2 s quiet. The bridge's `browser job … links` log line carries
  `links=<n>`, `scrolled=yes|no`, and `articles=<m>` (how many of those anchors pass the feed's link rule). A page feed
  whose HTML yields 0 article links keeps its last list and logs `no article links` (it does not wipe a good list).
  Article jobs keep the article-text / paywall / placeholder rules. Older extension 1.0.9 still waits for `complete`
  with body text; 1.0.10 scrolls but uses only the 2 s quiet. Cost: one Chrome page load per front page per refresh,
  besides each article later fetched. **Titles (2026-12-07):** live CNN through the Work Chrome had photo credits and age
  kickers as row titles; the parser now picks the best anchor text and drops short non-heading rows.
- **A feed the bridge cannot fetch (2026-12-07).** When the bridge's own fetch of an RSS/Atom feed is refused (401, 403, 429,
  451 or another 4xx except 404 and 410: The Economist's feed answers 403 to the bridge) and the site is on *Fetch through the
  PC's Chrome*, the feed is loaded by the PC's Chrome with the same no-record job as a front page. Extension 1.0.9+ sends a
  page whose content type is XML as its own XML text (`XMLSerializer`, no wait for body text); a copy of Chrome's XML viewer
  from an older extension is read back from `#webkit-xml-viewer-source-xml` (`chromeFeedText`). Extension 1.0.10 skips the
  scroll settle for XML and copies once the document is complete. The log line of each refresh ends with `via=fetch` or
  `via=chrome`. Site not on the list, or Chrome away: the refusal stays the reason (`HTTP 403`).
- **Readers without a subscription (2026-12-07).** A feed never ends as an empty list or a list of failures. While the feed
  has **no readable article** and at least one tried item was subscriber only, failed, or a teaser, the headline list shows
  **every headline** with the marker *Summary*; opening one shows the feed's description as the *Preview* document, with
  no page load. The moment one article is readable, the list shows only its readable articles (subscriber-only items stay
  hidden with *Only articles I can read* on), as before. The phone's status line then says *No full articles with this
  login: headlines and summaries*.
- **Subscriber-only pause (2026-12-13).** Three consecutive preloads ending in a Chrome subscriber teaser or a paywall
  without an archive copy pause the paper. Ordinary failures and successful preloads break the streak. The pause and streak
  survive refreshes and bridge restarts. Headlines keep refreshing and a user can still open one to try for full text.
  On the glasses, the paper is marked *Paused*. On the phone the paper shows *Subscriber-only: sign in to &lt;site&gt; in the
  PC’s Chrome* and a **Retry** button. Preload resumes when the user opens a headline and the fetch returns the full article,
  or when the user taps Retry. After 24 hours,
  the next preload pass makes one probe. Another paywall starts a new 24-hour pause. While paused, the feed skips its
  automatic per-item teaser retries. The prior per-refresh three-teaser limit is now this persistent pause. The separate
  limit of **two new tries per refresh** after **20 attempts without a full article** still applies to cold feeds. The bridge
  stores the pause and recent outcomes in `news.json` and logs each pause or resume with the feed ID and reason.
- **Refresh.** When the bridge starts with feeds, every 30 minutes, and when the glasses or the phone open a News list
  whose last try is older than 5 minutes (the first list of a feed waits up to 8 s for its first read). One refresh at a
  time per feed. The log line: `news feed=<id> http=200 items=N new=N queued=N expired=N`.
- **Preload.** `preload` (0 to 20, default 10) means that many **readable** articles ready per feed. The bridge takes
  the items in the feed's order, **one at a time with a 30 s pause**, through the ordinary link path (the PC's Chrome
  for a listed site, else the bridge's fetch, Wayback, the paywall rules, the Chrome retry when a profile returns),
  until that many are ready or the items run out. A teaser does not count. A failed item is not tried again in the same
  refresh (and at most 3 times in all). **At most 100 fetches per feed per UTC day.** A link the user shares, or a
  headline the user opens, is fetched at once, and the preload waits while a link job runs. Chrome is never asked for
  ten tabs at once. When an article fails with a reason only the PC's Chrome can fix (`site refused the fetch, no archive
  copy` or `fetch failed, no archive copy`) and that site is **not** on *Fetch through the PC's
  Chrome*, the preload for that feed **pauses until the next refresh**: one probe per refresh, not one per item. That
  failure is not counted toward the three tries. Items left untried stay *new* and are fetched when opened. The log
  line, once per refresh: `news feed=<id> paused (site not on the Chrome list)`. Adding the site to the Chrome list
  (`POST /api/reader/settings` with `browserSites`) makes those failed items candidates again at once, with their tries
  reset. A feed whose site the bridge's own fetch can read is unchanged when the site is not on the list.
- **'Only articles I can read'** (per feed, on by default; the phone's switch). The New York Times has no field that
  marks a story free: a free story comes back in full from the PC's Chrome, a subscriber story as a teaser. When the
  PC's Chrome copy of an item is a teaser the item is hidden from the headline list (glasses and phone) and does not
  count toward `preload`; it is tried once more when it is still in the feed after 24 h. A teaser from the bridge's own
  fetch (Chrome away, or the site not on the Chrome list) is **not** hidden: it stays as `[Preview]` or `[Failed]` with
  its reason. With the switch off a subscriber-only item stays listed as `[Subscriber]`.
  **Free stories need your own login in the PC's Chrome, and every item tried costs one page load in that Chrome.**
  Adding the site to *Fetch through the PC's Chrome* and the extension grant is yours; the phone's status line says
  when a feed's site is not on that list (then only the bridge's own fetch reads it, and most pages will not open in full).
- **Storage.** The articles are ordinary link records of the Reader library (`docs/<id>.md` under the bridge's local
  state, never the Reader folder or a library folder) flagged `news: <feed id>`: they are **not** in the main Reader list,
  its unread count or its search. `bridge/reader-news.mjs` keeps `news.json` beside `index.json` (the items, their
  order, the read times, the daily count). An item that has left its feed is removed with its files 48 h after it was
  last seen; a removed feed removes its items at once. Only a record that carries `news` is ever removed: the user's own
  documents, folder files and library files never are. A link the user shares or adds that is a News article takes it
  into the main list (the flag goes). **Not built: 'Keep in Reader'** in the article's long-press menu (that menu is at
  its row limit); sharing the article's link does the same.
- **Glasses.** The Reader list's **Feed** and **Metered** tabs show papers by access type when present.
  One feed lists its headlines under the tab; several, a list of feeds
  (`[Subscribed]` / `[Free stories]` / `[Free]` / metered `2/5` or `2 used` or `[Used up]`) first, paged under the tab
  (native eight rows; a count label such as `1-8 of 10`; checked with 10 and 30 feeds, native and Terminus). A click on
  a feed opens its headline list (row 0 is the paper name, or the metered budget head). A headline's row: the title, and
  on the right the age (`[2h]`, `[3d]`) or its state (`[Fetching]`, `[Failed]`, `[Preview]`, `[Subscriber]`). A click
  opens the article in the normal Reader view (pages, contents, find, Ask AI); a double-click returns to the Feed tab
  (or the headline list when several feeds). A headline with no article yet is fetched now: the waiting page shows the
  Reader's progress. If it fails, the page shows the reason and a click reads the feed's description as a short
  document marked *Preview*. The list reads again every 5 s while an article is being fetched.
  **Gutter markers** (2026-12-07, as the Reader's documents have them): `/` the article is fetched and not opened yet,
  `-` it was opened (the article's Reader record, the same test as the unread count on the tab row), the moving dots
  while it is being fetched (the same animation as a busy row in a module list; the headline list is a `pickHead` list
  and did not start it before), and `o` where no full article is here yet: not tried, *When I open it* feeds, summary
  rows, a failed fetch (it keeps `[Failed]` on the right) and a teaser (`[Preview]`, `[Subscriber]`). `o` is plain
  ASCII, so the native font and every pixel font draw it (a test checks each font). The bridge's headline rows carry
  `opened: true` for a ready, opened article; an older bridge sends none, so its articles show `/`. The phone's offline
  News list uses `/` and `-` from its copy (it lists only saved articles, so it never shows `o`).
- **Phone.** In Settings > Reader > *News feeds*, each card puts Remove next to the order arrows and gives Access and
  Preload one row each. Use **Edit** beside the address to replace a source in its current slot while keeping its
  preferences. The bridge drops the previous headlines and their News copies and fetches the replacement. Add and Edit
  accept addresses copied from Google, Bing, Facebook and LinkedIn redirect links. Private Reddit links stay masked.
- **Chrome.** Tap **Add <site> to PC’s Chrome** on a feed to add its domain to **Fetch through the PC’s Chrome**.
  The card shows **Fetched through the PC’s Chrome** for listed sites. It asks you to allow the site in the desktop
  extension until a recently connected profile confirms the grant. **Chrome sites** opens the full list.
- **Privacy.** The feed address goes to the publisher; so does each article address that is fetched. The PC's Chrome
  uses your own login and sends the page's cleaned text to your bridge, as for a shared link. Logs carry feed ids,
  record ids, counts, statuses and times, never a title, a link or a feed address.
- **Not checked live:** the bridge's own fetch of the Bloomberg and New York Times feeds, Chrome on a real page, a G2.
  Tests use invented feeds at example.com, fake hooks, an injected clock and a test Chrome client.

### Reddit

In Settings > Reader > News feeds, choose **Reddit** under **Add a news source**. Enter a subreddit name,
`r/name` or a Reddit URL, then choose **Hot**, **New**, or **Top today**. Reddit feeds appear under **Feed**
with the same order arrows as the papers. Headlines show the subreddit, score and comment count where
Reddit supplies them. Pasting a Reddit subreddit URL or share link into the ordinary feed field also
adds that subreddit. A share link uses **Hot** and the share code is discarded.

Opening a post shows the author and post text or linked article, followed by up to 100 rows of replies
in Reddit's top order. Dashes show reply depth, up to four, and `{OP}` marks replies by the original author.
Deleted or removed comments are skipped and collapsed replies show their count. Post and reply bodies keep
all their text. Wrapped lines and later paragraphs hang under the start of the reply in Native, pixel
fonts and the phone mirror. A dim `(cont.) u/name` at a page break identifies the continuing reply.
The bridge asks Reddit for the JSON thread and hands it to
the PC's Chrome if the direct read fails, with the rendered page as a fallback. Reopening a post after
its feed refreshes updates the discussion in the same document.

The feed shows `o` until the post page is built, moving dots while it builds, `/` when the page is
ready and unread, and `-` after it has been displayed. A listing's image or video metadata does not
count as a built page. The phone and glasses use the same marks.
Image and gallery posts have a picture row below the title. Tap the row to open the full-screen picture
viewer, swipe through gallery pictures, and double-tap to return to the post and its comments. Videos
and GIFs are marked as video and show a still. The phone preview mirrors the glasses. The PC reads the
picture on demand, converts it for the glasses locally, and can use Chrome when the image host refuses
the bridge's own fetch. The Chrome extension offers the Reddit and image-host grants when needed.

In the PC's Chrome profile that can open Reddit, reload Send to HUD Desk 1.0.15 and allow `reddit.com`
from its extension options.
The bridge offers the domain to the extension while a Reddit feed is configured. Public subreddit feeds
use Reddit's Compact listing through that Chrome profile when connected. If Reddit loads just a few cards,
Chrome advances the loading cursor to collect a page of headlines. When Chrome is away, the bridge tries the public address
directly with the HUD Desk user agent. After a refusal the previous list stays available.

**Your Reddit front page** accepts the private front-page RSS link from `reddit.com/prefs/feeds` if Reddit
still issues and serves one for your account. Reddit announced the end of general RSS support on
November 13, 2026. When Reddit answers that the link is gone, the phone explains that Reddit no longer
serves it and suggests adding a subreddit. The private link is masked on the phone after setup. The bridge keeps it in local
Reader settings and fetches it directly from Reddit without following redirects. Chrome jobs and article
fetches use ordinary links. HUD Desk does not collect Reddit session cookies or passwords.

## Formats and engines

| Source | Kind | Engine | Notes |
|---|---|---|---|
| Web page | `article` | `readability` | Mozilla Readability picks the article; converted to Markdown |
| Web page, paywalled or gone | `article` | `archive` | Wayback Machine snapshot of the page |
| PDF (folder, link, Chat, Email, upload) | `pdf` | as the *PDF conversion* setting says | default: Marker when set up and working, else the PDF's text layer |
| PDF, on request | `pdf` | `claude`, `codex`, `marker`, `text` | `POST /api/reader/convert`, per document (also a PDF waiting for a choice) |
| EPUB (folder, link, upload, library folder) | `epub` | `plain` | EPUB spine XHTML converted locally, in book order |
| `.txt` / `.md` / `.markdown`, a text link | `text` / `markdown` | `plain` | stored as is (line ends made `\n`) |
| Pasted text | `text` | `plain` | stored as is |

### EPUB

The bridge reads `META-INF/container.xml`, opens the package (OPF), and converts its spine
documents in order using the same HTML-to-Markdown cleaner as articles. It keeps chapter headings
and resolves contents from the EPUB 3 navigation document or EPUB 2 NCX. When neither provides
usable entries, Markdown headings or spine titles supply the contents. The bridge resolves links
within the book, including fragment targets. EPUBs protected by DRM are refused. Obfuscated embedded
fonts are allowed because the Reader uses its own fonts.

EPUB needs only stored and deflated ZIP members. The bridge reads the ZIP central directory with
Node buffers and uses Node's built-in zlib to inflate the needed entries with per-entry output
bounds. It uses the existing linkedom dependency for XML and XHTML. No archive paths are written to
disk and no external XHTML resources are loaded. The bridge refuses traversal, absolute and duplicate
member paths, multi-disk archives and ZIP64 archives.

### Web pages

- The link must be `https`. The fetch uses the same safety rules as the newsletter pictures
  (`bridge/remote-image.mjs`, `fetchPublic`): port 443 only, no user name or password in the URL, no
  IP-address hosts, and the address of every connection is checked inside the socket's DNS lookup
  (private, loopback, link-local, carrier-grade NAT including the tailnet's 100.64/10, multicast and
  reserved ranges are refused), again for every redirect (at most 3). Limits: 50 MB, 20 s without
  data, 120 s in all.
- A refused address fails at once with *address refused: public https sites only* and is **not**
  sent to the archive (that would publish a private address).
- Readability's article becomes Markdown: the title as `#`, the byline in italics, headings,
  paragraphs, lists (nested), quotes, code blocks, **bold**, *italic*, and tables as Markdown tables
  when every cell is a plain single cell (other tables: one row per line, cells joined with ` · `).
  Links keep their words and lose their address; pictures, scripts, forms and navigation are dropped.
  No Markdown escaping is added (a backslash would show on the glasses).
- If the fetch fails or the page is a **teaser** (see "Paywalled links" below: under 500 characters,
  or structured data that says the article is not free or longer than what came), the bridge asks the
  Wayback Machine availability API (`https://archive.org/wayback/available?url=...`) for the closest
  snapshot and reads it raw (`https://web.archive.org/web/<timestamp>id_/<url>`). archive.today is
  **not** used: it answers automated requests with CAPTCHAs, and the bridge never solves CAPTCHAs.
- Without a full snapshot the document fails with one of: *paywalled, no archive copy* (the teaser text
  is kept, can still be opened, and is marked *Paywall*), *page not found, no archive copy*, *site
  refused the fetch, no archive copy*, *fetch failed, no archive copy*.
- Pages built by JavaScript in the browser give Readability little or nothing; they behave like a
  paywall here.
- A link to a PDF (by its type, or bytes starting `%PDF-`) is stored as
  `.local/reader/files/<id>.pdf` and converted like a folder PDF. Its title is the PDF's own title,
  else the file name in the URL.

### Paywalled links: teaser detection, archive first, then partial (2026-12-04)

Eugene, 2026-12-04 (beta 1.0.181): "the Chrome version desktop work well but the Android version only saved the
first two paragraphs of the article". The same Bloomberg article: the desktop extension sent the page's DOM (engine
`browser`, 6,329 characters); the Android share sent the link, and the bridge's own fetch (no login) got
Bloomberg's teaser, 897 characters, which passed the old rule (`>= 500` characters), so the archive was never
tried. (`teaserOf` and `pageAccess` in `bridge/reader-markdown.mjs`; `fetchLink`, `fullCopy` in
`bridge/reader.mjs`.)

- **What Bloomberg's page carries** (worker paywall-share, 2026-12-04: one read-only fetch of one public Bloomberg
  article through `fetchPublic`, from this PC; no login, no CAPTCHA): two JSON-LD blocks, a
  `NewsMediaOrganization` and a `NewsArticle` with `isAccessibleForFree: false` (a JSON boolean) on the article
  and on its `hasPart`, a `WebPageElement` with `cssSelector: ".paywall"` and `isAccessibleForFree: false`. No
  `wordCount`, no microdata. No element of the HTML the bridge gets matches `.paywall` (the paywalled part is not
  sent). Readability got 577 characters from it: over 500, so the old rule took it as the article.
  `tests/fixtures/reader/paywall-jsonld.html` copies that JSON-LD structure with invented text.
- **The signals** (read from the fetched HTML before Readability, which removes scripts), from schema.org data
  that publishers add for search engines (Google Search's "Subscription and paywalled content" markup):
  - `isAccessibleForFree` false: the boolean, or the strings `False`/`false`, or `https://schema.org/False`; on
    the article (any `...Article`, `...Posting`, `...Page`, `CreativeWork`, ... type), on its `hasPart`, or on a
    page's `mainEntity`; in JSON-LD (a top-level item, an array, or `@graph` members) or in microdata (the
    article's item, its `hasPart` item, or a property outside any item). An `ItemList` of other, paywalled
    articles, or an `Organization` or `Product`, is not about this page and does not count.
  - `wordCount` (the smallest declared one of the article or page; 1 to 1,000,000).
  - The `cssSelector` of a not-free `hasPart`: how many characters the page's matching elements hold.
- **The rule** (`teaserOf`): a page is a teaser when
  1. its article has under 500 characters (as before); or
  2. it declares a `wordCount` of at least 150 and the article holds fewer than **half** of those words. Why one
     half: a teaser is the first one to three paragraphs, typically 10-30 % of the article (Bloomberg: 897 of
     about 6,300 characters, 14 %), while Readability on a full page keeps 80-100 % of the body, and a site's own
     count may include captions or a box Readability drops. The count decides alone when there is one: a soft
     paywall that sends the whole article and declares it not free passes. Words: split on spaces; each Chinese,
     Japanese or Korean character counts as one (never below the site's own count, so no CJK article is a teaser
     for its spacing). Under 150 declared words says nothing; or
  3. with no word count, it declares `isAccessibleForFree` false, unless the part its `cssSelector` names is in
     the page with at least 500 characters (the text is there; a script hides it in a browser). Reasons in the
     log: `part missing` (a selector whose part is not in the page: Bloomberg) and `not free` (no measure at all,
     and the text is not full length, below).
  **Declared not free but full length (2026-12-07, `declaredFull`):** a metered site can declare `isAccessibleForFree`
  false on a page that serves the whole story (The Province: six of ten stories, 1,236-2,244 words, were saved as
  teasers). A page declared not free with no paywalled part missing is a full article when its extracted text has full
  length: at least 85 % of a declared word count (`FULL_SHARE`), or, with no declared count, at least 800 words
  (`FULL_WORDS`) and no paywall prompt in the last 600 characters. A paywall prompt is paywall wording only
  (subscribe / subscription, sign in, log in, 'subscribers only', 'already a member', 'to continue reading', 'unlock this
  article', a sign-up to read), judged one sentence or line at a time; a sentence that names a newsletter is a newsletter
  box, not a prompt (the Province's live-update page, 1,637 words, ended on one and was kept as a teaser). A short page, a page
  with its part missing (Bloomberg, NYT, WSJ, FT teasers) and a full-length text that ends in a prompt stay teasers. The
  log line is `paywall=declared-full`. The News feed's access type is not changed by this. Saved partial News
  documents are re-checked with the same text rule (800 words, clean ending) at the bridge start and before each feed
  refresh (`recheckPartials`): a text that passes becomes ready with no page load.
  This covers a link added by hand too (`POST /api/reader/link`, no News feed): it is re-checked at the next bridge start
  and before any feed refresh.
  **A listed front page is read through the PC's Chrome only (2026-12-07).** When Chrome cannot read it (not connected,
  queue full, no profile took the job, no page), the refresh fails with the reason in the log ('news feed=... failed (Chrome
  did not read the page (<reason>))'), the saved list stays, and the next refresh (opening the list after 5 minutes, or the
  30-minute timer) asks Chrome again. The bridge's own fetch is used only for a page whose site is not on the Chrome list
  (WSJ answers it with 401). When Chrome returns HTML but the feed's link rule finds **no article links** (lazy list still
  loading), the saved list also stays and the refresh logs `no article links`.
  A short article with none of these signals is never a teaser beyond the 500-character rule. Cost of a wrong
  call: a page that declares itself not free, sends its whole text and gives no word count or selector is
  kept with its whole text but marked *Paywall* (unless the archive has a longer copy).
- **Archive first, then partial** (`fetchLink`): for a teaser (and for a fetch that failed), the closest Wayback
  snapshot is read. It replaces the page (engine `archive`, ready) when it is not itself a teaser (`archiveTeaserWhy`
  in `bridge/reader-markdown.mjs`, 2026-12-07): short text, a declared word-count shortfall, a missing paywalled part,
  or **paywall wording** in the capture (the same per-sentence PAYWALL_PROMPT as above, including 'subscribe to unlock'
  / 'unlock this article' / 'subscribe to read' — FT's Wayback copy of a gated story held only the paywall page with
  that wording and was wrongly saved as ready before). A bare schema.org `not free` alone still says nothing about a
  copy (it carries the site's markup; a soft-paywall full capture stays full). After a site teaser, the copy must also
  hold at least **1.2 times** its text (`ARCHIVE_GAIN`: a capture of the same teaser with one more box is not
  'longer'). The log is `archive=full` or `archive=teaser`. Otherwise the document keeps the longest start there is
  (the site's teaser, or an archive copy of at least 500 characters that is itself a teaser), is `failed` with
  *paywalled, no archive copy*, and is marked `partial` (its engine says who read the start: `readability` or
  `archive`). A ready archive document whose saved text fails that check is re-marked partial at the next bridge start
  or feed refresh (`recheckPartials`, no page load; log `archive=teaser (... saved text re-checked)`). Save to Wayback
  uses the same test for its capture: a capture of the teaser counts as *Wayback saved a page with no article text*,
  and the document keeps the start it has.
- **What the reader sees.** The list item has `partial: true` (also for a teaser kept before 2026-12-04: a failed
  link with text and that reason). The glasses' list shows `[Web|Paywall]` where a failed document shows
  `[Web|Failed]`; opening it shows the start, with *Only the start (paywall)* in the status row; the phone card
  says *Only the start (paywall)* instead of *Failed: paywalled, no archive copy*. Nine languages
  (`readerPaywallShort`, `readerPartial`). Fetch again and Save to Wayback stay offered (it is a failed link).
- **Filling it.** The page sent from the browser (the bookmark or the extension's button) fills the partial
  document: the same address, or a failed link with the same site and path, or (new) the address a short link's
  fetch landed on after its redirects (`landed`, kept on the record when it differs from the link).

### Fetch again and Save to Wayback (2026-11-30)

Eugene's two New York Times gift links failed with *site refused the fetch, no archive copy*. Two
actions per link document, from the document's long-press menu on the glasses and its row on the
phone page (the app part):

- **Fetch again** (`POST /api/reader/refetch`): the same steps as adding the link (since 2026-12-05,
  through the PC's Chrome first for a site on its list: 'When the PC's Chrome is closed' below; the site, then
  an existing Wayback snapshot). A ready document keeps its text if this fails (it stays ready; the
  new reason is in `error`); a new text replaces the old one and the reading place moves in
  proportion to the new length.
- **Save to Wayback** (`POST /api/reader/archive`): asks the Wayback Machine's Save Page Now to
  capture the page, then reads the capture. **This publishes the link**, including anything in it
  (a gift code, a share token), on the public Wayback Machine. The app offers it for failed link
  documents only, behind a confirmation page that says so; the bridge never does it by itself (an
  interrupted save is not sent again after a restart: the link is fetched again instead, which finds
  the capture if the Wayback Machine finished it).
  1. The link's host must be public: every address it resolves to passes the same rules as a
     fetch (`assertPublicUrl` in `bridge/remote-image.mjs`), else *address refused: public https
     sites only* and nothing is sent.
  2. `GET https://web.archive.org/save/<link>` under `fetchPublic`'s rules (up to 5 redirects,
     150 s). An HTTP error answer ends it: *Wayback could not save it (HTTP 520)* (or 429, ...). A
     redirect to a capture (`/web/<timestamp>/...`) is not followed; that capture is read at once.
  3. Otherwise (a 'saving' page, or no answer in time) the availability API is asked for the
     snapshot closest to the save time after waits of 10, 20, 30, 50 and 70 s (about 3 minutes);
     each new snapshot is read raw (`id_`) like the fallback above.
  4. No capture in that time: *no Wayback copy yet, try Fetch again later*. A capture with no
     article (a bot check or sign-in page): *Wayback saved a page with no article text*.
- Saves run on their own queue, one at a time, so links and text layers go on meanwhile.
- archive.ph (archive.today) stays out: it answers this PC with a reCAPTCHA even for an existing
  snapshot, and the bridge never solves or routes around a CAPTCHA. There is no headless-browser
  fallback (the New York Times answers one with its bot check).
- Checked by the coordinator on 2026-11-30: one anonymous Save Page Now request for the first NYT
  article answered HTTP 520 and no capture exists; so this may not help NYT links, but it helps
  sites that block the bridge and not the Wayback Machine.

### Send to HUD Desk: a bookmark in the phone's Chrome (2026-11-30)

Eugene asked whether he could click archive.today's CAPTCHA himself from the G2 or the Even app so
the bridge gets through. It cannot: a solved CAPTCHA clears only the browser that solved it (the
bridge fetches on its own), and the Even WebView reaches only whitelisted origins and cannot read
another site's page. Instead, a **bookmark in his own Chrome sends the page he is looking at**: a New
York Times gift-link page, a page he passed a check on, an archive.today or Wayback snapshot. He
passes any check himself; Chrome sends what it already shows. Nothing automates, solves or routes
around a CAPTCHA. (`bridge/reader-page.mjs`, `addPage` in `bridge/reader.mjs`, the routes in
`bridge/server.mjs`, the phone section in `app/src/reader-send.ts`.)

- **The add-only key.** A separate random secret (24 bytes, base64url), not the bridge token, in
  the Reader library (`.local/reader/page-key`, mode 600; gitignored). Made on first use (the phone
  card asks for the code), replaced with **New key** on the phone card (every older bookmark then
  answers *unauthorized*). It opens the two page routes, the link route and the pending Chrome jobs
  route. Those routes require this key. The bridge token gets 401. The key cannot read the Reader library.
  Chrome may sync the bookmark and its key to the Google account.
- **Local network prompt (2026-12-08, Eugene's Android and desktop captures).** Newer Chrome asks once per site to allow access to
  devices on the local network the first time the bookmark posts to the bridge's address; Allow lets it through. Not documented by Chrome
  for the bridge's tailnet address in particular: taken from his captures; the store pages say so in one line.
- **The bookmark** (one line, `javascript:...`, plain ASCII with no `%` or `#`, messages in the app's
  language) copies the page's DOM, drops scripts (except JSON-LD metadata), styles, frames and media,
  refuses http pages and more than 5 MB, and sends `{ url, title, html }` with
  `fetch(origin + '/api/reader/page')` and `Authorization: Bearer <key>`. It shows a note at the top
  of the page (no `alert()`): sent (with the title), the key replaced, the bridge's reason, or the
  paste advice.
- **CSP fallback.** A site whose Content-Security-Policy `connect-src` blocks the fetch (the fetch
  fails as a network error) gets a form POST instead: the bookmark opens a tab (`window.open`), posts
  `key, url, title, html, lang` to `/api/reader/page-form` into it, and the bridge answers with a
  small page (*Added to HUD Desk* and the title, or the reason; its own CSP allows no script). If the
  site's CSP also sets `form-action`, Chrome blocks the form; the bookmark sees the
  `securitypolicyviolation` event, closes the empty tab and says: copy the text and paste it in the
  Reader card. (A form with `target=_blank` alone left an empty tab behind in that case.)
- **Checked in Chrome on this PC** (Profile 5 through the Claude extension, localhost only,
  `scripts/check-reader-bookmarklet.mjs`: a test bridge and the article fixture served three ways,
  the bookmark's code run on a button click): no CSP -> fetch, *Sent to HUD Desk*; `connect-src
  'self'` -> console "connect-src blocked .../api/reader/page", the form tab answered *Added to HUD
  Desk*, the test library had the page (engine `browser`); `connect-src 'self'; form-action 'self'`
  -> both blocked, the note gave the paste advice, no tab left. Eugene, 2026-12-04, asked about the
  untested Android note: "I have already tested this and it works" (the bookmark in his Chrome). Not
  checked by the coordinator: Private Network Access or Local Network Access prompts per site, the New York Times.
- **CORS and Private Network Access.** The page route answers with `Access-Control-Allow-Origin` =
  the request's Origin (or `*`) and `Vary: Origin`; its preflight allows `POST` with `authorization`
  and `content-type`, and adds `Access-Control-Allow-Private-Network: true` when Chrome asks
  (`Access-Control-Request-Private-Network: true`: the bridge's tailnet name resolves to a 100.x
  address, a private one). Newer Chrome versions ask the user once per site for "local network
  access" instead; then allow it, or the form fallback (a navigation) is used. The private-host gate
  applies as for every Reader route (the phone reaches the bridge at its tailnet origin).
- **A sign-up box over the article (2026-12-07).** A site can show a sign-up box a few seconds after the article loads
  and mark the rest of the page `aria-hidden="true"` while it is open; Readability drops hidden nodes, so a send then
  had no article text (422) although the text was in the copy. When the first reading finds under 500 characters
  and the page has a dialog (`role="dialog"`, `role="alertdialog"`, `aria-modal="true"`, `<dialog>`) or hidden
  content, `articleFromDocument` (`bridge/reader-markdown.mjs`) reads a fresh copy once more with the dialogs
  removed and `aria-hidden`/`inert` lifted. It keeps that reading only when it has at least twice the characters and
  100 more; the log line then carries `modal=unhidden`. A page whose only text is the box is still refused.
- **What the bridge does with the page.** Readability in the worker, as for a fetched link
  (linkedom never runs a script). At least 100 characters of article text, else *no article text on
  the page* (422). The document is a link: `source: 'link'`, engine **`browser`** (new value, a
  contract change for the app), the page's address. It fills a matching document instead of adding
  one: the same address (a removed one comes back), else a **failed** link with the same site and
  path (the browser's address may lack the gift code), else the same snapshot address.
- **Snapshots** (coordinator, 2026-11-30: Eugene opens archive.today pages after passing their check
  in Chrome). archive.today (`archive.ph`, `.today`, `.is`, `.li`, `.vn`, `.md`, `.fo`): the original
  article's address comes from the path (`/2026.11.29-123456/<url>`, `/newest/<url>`) or, for a short
  link (`archive.ph/92MeY`), from the header's **Saved from** field (its input's value, or a link next
  to the words); the header (`#HEADER`, else the largest block around that field that is under 30 %
  of the page's text and holds no article, main or h1) is removed before Readability, so the
  archived article is what is read, with the archived page's title. Wayback
  (`web.archive.org/web/<timestamp>/<url>`): the original from the path; the replay toolbar
  (`#wm-*`) and the donation banner removed. The document's link is the **original** address (Fetch
  again then tries the site and the Wayback), the snapshot's address kept in the library as
  `archiveUrl`; an original that is not https keeps the snapshot address as the link. Tested with
  local fixtures shaped like the two services' pages (`tests/fixtures/reader/archive-today.html`,
  `wayback.html`); no archive.today or Wayback request was made.
- **Logs:** the route, status, the page's host (and the original's host) and the time; never the
  query (gift codes live there), the key or any text.

### Share from other apps and the desktop extension (2026-12-04)

Eugene, 2026-12-04: "do the android share sheet" and "do the side load route for chrome desktop". Two more
ways in, with the bookmark's add-only key (`bridge/share-app.mjs`, `bridge/share/`, `extension/`,
`POST /api/reader/link` in `bridge/server.mjs` and `addLink` in `bridge/reader.mjs`, the phone section in
`app/src/reader-send.ts`).

- **One key, three ways in.** The bookmark, the share target and the extension all use the add-only key of
  the bookmark (`.local/reader/page-key`). It opens `POST /api/reader/page`, `/api/reader/page-form` and
  `/api/reader/link`, plus `/api/reader/browser-jobs` for the configured Chrome domains and pending job
  operations. A claim returns the shared URL, which can contain a gift code. The key has no access to the
  Reader library or settings writes. These routes refuse the bridge token. **New key** on the phone sends
  pending Chrome work to the normal bridge fetch. Each sender needs the new code or setup address.
- **What each sends.**

  | Way in | Sends | Who fetches the article |
  |---|---|---|
  | Bookmark (phone or desktop Chrome) | the page's DOM without scripts, as the browser shows it | nobody: the browser already has it |
  | Extension: toolbar button, page menu, Alt+Shift+H | the page's DOM, cleaned as the bookmark cleans it | nobody |
  | Extension: link menu | the link only | the PC's Chrome for eligible domains, otherwise the bridge |
  | Android share sheet | the link only (and the share's title) | the PC's Chrome for eligible domains, otherwise the bridge |

  A link the site refuses fails as a pasted link does (Fetch again, the Wayback fallback, Save to
  Wayback). You can also open the page and send it from the bookmark or extension.
- **The setup code** (one format for both): `<bridge origin>/share/#key=<add-only key>`, for example
  `https://<pc>.<tailnet>.ts.net:8443/share/#key=...`. The key rides in the URL fragment, which a browser
  never sends to a server, so no server or proxy log holds it. Copy it on the phone (Settings > Reader >
  Send to HUD Desk, the share part or the extension part: the same string), or print it on the PC with
  `npm run send:code` (`scripts/send-code.mjs`: `publicOrigin` from `bridge/config.local.json` and the
  existing key; it never makes a key, so a running bridge and the file cannot disagree; `--origin` sets
  another address). The bridge answers it as `setup` beside the bookmark's `code`
  (`GET`/`POST /api/reader/bookmarklet`); `extension/lib/send-core.js` `setupAddress`/`parseSetup` build
  and read it: https, or http on this computer; path `/share/`; exactly one 32-character key.
- **`POST /api/reader/link`** `{ url, title?, wait? }`, JSON, body up to 64 KB (413 `request too large`),
  `Authorization: Bearer <add-only key>`. The answer is about that one document only, never its text or
  anything else from the library: `{ ok: true, id, title, existing?, status, reason? }`. Title: the share's
  words, single-spaced, at most 200 characters, else the host; the article's own title replaces it when the
  fetch succeeds and the shared one stays when it fails. `existing: true` for a link already in the Reader (a
  failed or removed one is fetched again, at the top).
  - Without `wait` it answers at once, before the fetch: `status: 'pending'` for a new link (an existing one
    says its state).
  - **`wait: true`** (2026-12-04; the share page and the extension send it): the answer waits for that link's
    own fetch, at most 15 s (`LINK_WAIT_MS`, under the clients' 30 s limit), following a link to a PDF into its
    conversion: `status` `ready` (the article; or a PDF stored and waiting for the user's choice of engine),
    `partial` (only the start: a paywall teaser kept, `reason` *paywalled, no archive copy*), `failed` (no text,
    `reason` the bridge's), or still `pending`. A Chrome job answers immediately with `pending` and
    `reason: "fetching through your PC's Chrome"`. 400 `bad wait` when it is not a boolean.
  - **`{ check: true }`** without a url (2026-12-04): the extension's key check. 200 `{ ok: true, check: true }`,
    nothing added. Before, the check sent `{}` and got 400 `url`, which the bridge logged as
    `/api/reader/link 400 host=-`: that is the 400 Eugene saw on 2026-12-04 right after pasting the setup code
    in the extension (the share page never sends a body without a link; see "Share payloads" below). Refusals: 400 `address refused: public https sites only` when the host is
  an IP literal, a port other than 443, or a name with any private, loopback, link-local, carrier-grade
  NAT (the tailnet's 100.64/10), unique-local IPv6 or unresolvable address (`assertPublicUrl` in
  `bridge/remote-image.mjs`; checked before anything is added, and again at connect time by
  `fetchPublic`); 400 `https links only` (http, other schemes, a user name or password, over 4096
  characters); 400 `not a URL`, `url`, `bad title`, `bad request`; 401 `unauthorized`; 403
  `private-route`; 405 for GET. **http links are refused**, not upgraded: the bridge fetches only
  https on port 443 (the brief asked for http(s); the fetch layer has never fetched http). CORS and the
  Private Network Access preflight as for the page route. Logs: the route, status, the link's host and
  the time, and (2026-12-04) the outcome (`ready`, `partial`, `failed`, `pending`, `check`); never the query, the
  title or the key.
- **Android: the share target** (`/share/`, served by the bridge on the origin the phone already uses,
  behind the private-host gate; another Host or a Cloudflare header gets 403):
  - Files: a fixed list (`SHARE_FILES`; no request path reaches the disk): the setup page `/share/`, the
    share page `/share/receive`, their scripts, `share.css`, `manifest.webmanifest`, 192 and 512 px icons
    (made from `store/icon/hud-desk-icon.png` by `scripts/build-send-icons.mjs`), `sw.js`, and
    `/share/send-core.js` = `extension/lib/send-core.js` (one copy of the code the extension shares).
  - Pages: CSP `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src
    'self'; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none';
    frame-ancestors 'none'`; no inline script; no third-party request; `Referrer-Policy: no-referrer`.
  - Manifest: `id`, `start_url` and `scope` `/share/`, `display: standalone`, name HUD Desk, the two
    icons, and `share_target` `{ action: '/share/receive', method: 'GET', enctype:
    'application/x-www-form-urlencoded', params: { title, text, url } }` (Chrome 158 warns without
    `enctype`, even for GET).
  - What Chrome requires (checked 2026-12-04 against web.dev "What does it take to be installable?",
    Chrome's "Revisiting installability criteria" and "Receiving shared data with the Web Share Target
    API"): https (or localhost), `name` or `short_name`, `icons` with 192 and 512 px, `start_url`,
    `display` standalone (or fullscreen/minimal-ui), no `prefer_related_applications`; a service worker
    with a fetch handler is no longer required (removed in Chrome 108 on Android); the app must be
    **installed** before it shows in the share sheet. `sw.js` is there anyway, for one reason: the
    share page opens from its cache while the PC is off or out of reach and can say so. It caches only
    `/share/` files (matching without the query), never touches `/api/`, and its cache name carries a
    hash of every share file (the bridge puts it in when serving `sw.js`), so an update installs a new
    worker and drops the old cache.
  - Setup: open the setup address in **Chrome** on the phone (the Even app's WebView cannot install web
    apps). The page keeps the key in this origin's `localStorage` (Chrome gives the installed app the same
    storage), removes the fragment with `history.replaceState`, and says how to install (Chrome menu >
    Add to home screen > Install). A setup address for another origin is refused (links would go
    elsewhere); the address can also be pasted, or the key alone. **Remove the key** forgets it.
  - Sharing: Android opens `/share/receive?title=&text=&url=`. The page takes the link (`sharedLink`, see
    "Share payloads" below), removes the query from the address bar, posts `{ url, title, wait: true }` to
    `/api/reader/link` (same origin, 30 s limit) and says what the bridge's fetch got (2026-12-04): *Added to
    HUD Desk* (ready), *Already in HUD Desk*, *Added* with *Only the start came through (paywall). Open it in
    Chrome and use the Send to HUD Desk bookmark, or on the PC the extension's toolbar button, to send the page
    you can see.*, *Added* with *Your PC could not get the article: <reason>* and the same advice, *Added* with
    *Your PC is still fetching it* (pending), *Your PC's Chrome will open this link in a background tab*
    (Chrome job), or *Not added* with the reason (no web link, not set up, key
    replaced, public https sites only, the bridge did not answer, the bridge's own reason). An older bridge
    (no `status`) gets the old *your PC is fetching it*. **Done** closes the window where Chrome allows it,
    else says it can be closed.
  - **Share payloads** (2026-12-04, `sharedLink` in `extension/lib/send-core.js`). Each field is searched in the
    order url, text, title: first for a web link (http or https; sentence punctuation after it and an unmatched
    closing bracket dropped), then for an Android deep link that carries one (`android-app://<package>/https/
    <host>/<path>`; `intent://<host>/<path>#Intent;scheme=https;...;end`), then for a bare `www.` address. Shapes
    covered by `tests/send-core.test.mjs`: the link only in title; words then the link, on one line or the next;
    url empty with the link in text; url with spaces around it; short links (`t.co`, `bit.ly`, a reddit `/s/`
    link: kept as shared, the bridge follows up to 3 redirects and keeps where it landed); `http` links, which
    now go as **https** (`upgraded: true`; the bridge fetches https only, and almost every site answers both);
    upper-case schemes; the two deep-link forms. A share with none of these (only words, an app's own deep link
    such as `app-name://story/123`, an intent without a web scheme, `content://`, `tel:`) gets *There is no web
    link in what was shared. Some apps share only their own app link. Open the article in Chrome and share it
    from there.*, and nothing is sent.
  - The address bar may keep the setup address in Chrome's history before the script removes it. The
    bookmark carries the same key.
  - **WebAPK and the port (not tested).** Chrome on Android installs a site as a WebAPK, which Google's
    server builds from what Chrome sends; the share target exists only in a WebAPK, not in a plain
    home-screen shortcut. A 2018 Chromium forum report says an app on a non-default port got a shortcut
    instead of a WebAPK until it moved to the default port; the bridge's tailnet address uses :8443. If
    HUD Desk does not appear in the share sheet after Install, that is the first thing to check.
- **Desktop Chrome: the extension** (`extension/`, Manifest V3, loaded unpacked; no Chrome Web Store):
  1. chrome://extensions > turn on **Developer mode** > **Load unpacked** > choose `<clone>/extension`.
  2. The options page opens on the first send (or Details > Extension options): paste the setup code,
     **Save**. Chrome asks to allow access to the bridge's host (`chrome.permissions.request` in the
     click; the manifest has `optional_host_permissions` `https://*/*`, `http://localhost/*`,
     `http://127.0.0.1/*` and no host access at install). The page then checks the bridge with
     `POST /api/reader/link` `{ check: true }` (since 2026-12-04; before, an empty body; the key is checked
     before the body: 200 `{ ok, check }`, or 400 from an older bridge = the key works, nothing added;
     401 = replaced key; 403 = the address fails the private-host gate) and shows *Set up for
     <origin>*, never the key. Kept in `chrome.storage.local` (not sync). **Remove the key** deletes it
     and gives back the bridge's host access. Options also removes obsolete host grants on Save, on site
     list refresh, and on key removal, and shows how many it removed. If the site list is unavailable,
     the last known site grants stay in place.
  3. Send the page: the toolbar button, **Alt+Shift+H** (`commands`; change it at
     chrome://extensions/shortcuts), or right-click > *Send this page to HUD Desk*. Send a link:
     right-click it > *Send this link to HUD Desk*. A link goes with `wait: true` (2026-12-04; an http link as
     https), and the note says what came of it: *Added to HUD Desk*, *Only the start came through (paywall)* or
     *Your PC could not get the article: <reason>*, each with *Open the link, then click the HUD Desk toolbar
     button (or Alt+Shift+H) to send the page you can see.*, or *Link sent ... fetching it now* (pending).
     Extension version 1.0.6 (Reload it in chrome://extensions after the update). Chrome 120 or newer.
  - Permissions: `activeTab` (Chrome grants the current tab on the button, a menu click or the
    shortcut), `scripting` (the page copy and the note), `contextMenus`, `storage`, `alarms` (polling) and
    `declarativeNetRequest` (blocks other top-level requests in the job's own tab).
  - The page copy runs in the page (`copyPage` in `extension/lib/send-core.js`): the bookmark's cleaning,
    https pages only, 5 MB; `tests/send-core.test.mjs` runs both on the same page and compares the HTML.
    The request leaves from the extension's service worker, so a site's CSP (the bookmark's problem with
    `connect-src`) cannot block it. Result: the bookmark's note at the top of the page, and a badge (OK,
    or !) with the message as the button's tooltip, which also covers pages where no extension may run
    (chrome:// pages, the Web Store).
  - Local Network Access: Chrome's LNA pages (2026) do not mention extensions; a Chromium extensions-group
    answer says an extension with host permission for the address is not affected. Not checked against
    the real bridge on its tailnet address.
  - **Updates.** `npm run bridge:update` updates the `extension/` folder with the rest of the clone.
    Chrome's extension docs ("Hello World extension", *When to reload the extension*): a change to the
    manifest or the service worker shows only after **Reload** (the circular arrow on the extension's
    card in chrome://extensions); the options page needs none. So: after each bridge update, click
    Reload. Chrome's docs say nothing about a browser restart picking up an unpacked extension's changes;
    do not rely on it. The extension's own version in `extension/manifest.json` is raised when it changes.
    If the options page still shows the old version, or Chrome fetches still fail after a Reload, click
    **Remove** on the extension's card, then **Load unpacked** again, paste the setup code and allow the
    sites again (2026-12-04: on the maintainer's PC a Reload to 1.0.5 did not make the Chrome fetch work;
    removing and loading it again did; the cause is not known).
- **Checked 2026-12-04** (synthetic data, no network): `tests/reader-link.test.mjs` (route, key, address
  rule with a fake DNS, limits, CORS, gate, logs), `tests/share-app.test.mjs` (served files, gate, CSP,
  manifest, icons, the service worker in a VM, the setup and share scripts as served, one share end to
  end), `tests/send-core.test.mjs` (share payloads, setup code, texts, the page copy against the
  bookmark's), `tests/extension.test.mjs` (manifest, the service worker's sends with a fake `chrome`,
  the options page, `npm run send:code`, a page and a link end to end), `tests/reader-send.test.mjs`
  (the phone section). In a real Chrome 158, headless, with a new temporary profile, localhost only and
  every other request sent to a dead proxy (`scripts/check-send-share.mjs`, 18 of 18): the setup page
  under its CSP kept the key and cleared the address bar, the service worker activated, Chrome parsed
  the manifest with no errors and reported no installability errors, a share added the link to a test
  bridge; the extension loaded unpacked (DevTools `Extensions.loadUnpacked`: branded Chrome ignores
  `--load-extension` since 137), its module service worker ran with its APIs, its command and its two
  menu entries, and no host access before the options page asks. DevTools served a synthetic HTTPS fixture
  that navigated again, and Chrome copied the new article while its image was still loading.
- **Not checked:** the share sheet and a WebAPK install on a real Android phone; the extension's
  permission prompt, a real send from desktop Chrome to a real bridge, and Local Network Access prompts
  on a tailnet address; the texts' native review (agent translations in all nine languages).

#### Fetch through the PC's Chrome (2026-12-04)

1. On the phone, open **Settings > Reader > Send to HUD Desk > Fetch through the PC's Chrome** (its own part
   since 2026-12-07; every Settings card and every Reader part is folded until you open it). Save one domain per
   line, for example `bloomberg.com`. A domain includes its subdomains. The list starts empty. Clear it to return
   all new links to the bridge fetch. A News feed whose site is not on the list has a button that opens this part.
2. In the logged-in desktop Chrome profile, open the extension's options. Click **Refresh sites** and
   **Allow site** for each domain, then confirm Chrome's permission prompt. Grant each site only in the
   Chrome profile where you are signed in to it. The options page shows this profile's grants. You can
   remove permissions in the extension's details.
3. Share an article link from Android, send a link from the extension menu, or use the phone's **Add link**.
   The bridge sends a WebSocket notice as soon as it queues a job. Chrome polls for work immediately and
   polls again after each capture, including failures, for up to 20 jobs per pass. The 30-second Chrome
   alarm still polls and reopens the socket if the connection drops. Chrome can delay alarms, including
   when the PC sleeps. The bridge queues a job only if a profile checked in during the past three minutes: a poll,
   or (since 2026-12-05) an authenticated wake socket, after which the extension polls at once.
   Each job expires after 90 seconds, with one active claim and one attempt per profile, up to eight profiles.
   [Chrome alarms](https://developer.chrome.com/docs/extensions/reference/api/alarms)

One inactive tab at a time loads the HTTPS page using that Chrome profile. The extension restricts the tab's
top-level requests to HTTPS GETs on allowed domains, including redirects, and checks the current page again
when it captures. Only that tab blocks images, media and fonts. Scripts, XHR/fetch, stylesheets and subframes
can still load because sites may use them to check subscriptions and render article text.
Chrome uses the toolbar button's DOM cleaning and closes the tab after capture. The extension allows up to
23 seconds for capture and upload within the job's remaining time. It checks the job's hostname against its
Chrome grants before claiming it.

When the extension copies the page (the readiness rule; extension 1.0.5, with the paywall wait from 1.0.6,
the loading-placeholder wait from 1.0.8, and the front-page scroll settle from 1.0.10):

1. 1.2 seconds after the navigation starts, the extension reads the page every 0.25 seconds. Chrome can still be
   loading other resources at that time.
2. Each reading first runs `pageAccess` (`extension/lib/page-access.js`) in the page. This is the same
   function that the bridge's `teaserOf` uses for its 'part missing' rule. It reads the page's schema.org
   markup: JSON-LD with one item, an array of items or an `@graph`, and microdata. A *declared paywall* has
   `isAccessibleForFree` false and a `hasPart` with a `cssSelector`. When the elements that the selector names
   hold fewer than 500 characters of text, the paywalled part is *missing*. While the document is still being
   parsed, the extension does not copy. The same reading also looks in the article region (`article`,
   `[role=article]`, `[itemprop~=articleBody]`, else `main`) for an element whose whole visible text is a
   *loading placeholder*: case-insensitive `loading`, optionally followed by `...` or `…`.
3. A page without a declared paywall and without a loading placeholder, or whose declared part already holds
   its text and whose placeholder is gone, is copied when the document is parsed and the article's paragraphs
   hold at least 100 characters. There is no added wait. The toolbar button and the phone bookmark still copy
   what the user sees with no wait.
4. When the declared part is missing, the extension holds the copy and reads again every 0.25 seconds. On a
   subscriber's page, the site's script fills that part after its subscription check. Extension 1.0.5 sometimes
   copied before the fill (2026-12-05, verified: the same articles sent by hand from that profile came in full).
   The hold ends at the first of:
   - the part holds its text: the extension copies at once (`appeared`);
   - Chrome reports the tab *complete* and the part has not changed for 4 seconds: the extension copies what is
     there (`quiet`). A profile that is not signed in then gives the job back after about 4 seconds of a loaded
     page, and the bridge offers the job to another profile;
   - 3 seconds before the 23-second budget (or the job's remaining time) ends: the extension copies what is there
     (`budget`).
   Why 4 seconds: extension 1.0.4 copied 1.2 seconds after *complete* and got the full text, so the fill
   usually lands within about a second of the load. Chrome runs a background tab's timers at most once a second,
   so each timer step in the site's script can take a second longer.
5. When a loading placeholder is present in the article region, the extension holds on the *same* hold state and
   budget clock as the paywall wait (the two waits run in parallel; they do not stack). Only rendered elements
   count (`checkVisibility` false or no client rects are ignored), so a hidden `Loading...` left in the DOM does
   not hold the copy. The hold ends at the first of:
   - the placeholder is gone: the extension copies at once (`filled`);
   - the tab is *complete* and the placeholder has stayed for 2.5 seconds: the extension copies what is there
     (`quiet`);
   - 5 seconds from the first reading that saw the placeholder, whatever the tab status: the extension copies
     what is there (`cap`);
   - 3 seconds before the capture budget ends: the extension copies what is there (`budget`).
   Why 2.5 seconds (quiet): a known late credit line fills about 1.5 seconds after the body is ready; a
   background tab's timers tick at most once a second, so 2.5 seconds covers two ticks with a little margin.
   Why 5 seconds (cap): quiet only starts once Chrome says *complete*, and news tabs often stay *loading* or
   return to it; without this cap a never-filling placeholder would hold until the ~20 s budget. 5 seconds still
   covers the known ~1.5 s fill. Seen with the push wake (extension 1.0.7): a Chrome-fetched article's last
   markdown block was exactly `Loading...` because the copy landed before the site's script replaced that
   element (2026-12-05).
6. The page result carries `paywall` (`present`, `appeared`, `quiet` or `budget`) and `paywallWaitMs` when the
   page declared a paywall, and `placeholder` (`filled`, `quiet`, `cap` or `budget`) and `placeholderWaitMs` when
   a loading placeholder was seen. The bridge adds them to its `browser job ... teaser` and
   `engine=browser ready` log lines as `paywall=<outcome> wait=<ms>ms` and `placeholder=<outcome> wait=<ms>ms`.
   Every `browser job` line and a Chrome job's `ready` line also show `profile=<6 hex>`: the first 6 characters
   of the random profile ID that the extension generated. The log thus shows which profile produced which
   result. It shows no URL. An older extension sends none of these fields, and the bridge accepts its pages.
7. A News front-page or Chrome-fetched feed job (`links: true` on the claim; extension 1.0.10 / 1.0.11) skips steps 2–5.
   Once the document is interactive, each reading scrolls the background tab down one viewport and counts same-site
   https anchors. The extension copies when that count has not grown for 2 seconds (4 seconds once a scroll has reached
   the bottom; a height growth at the bottom restarts that wait), or 3 seconds before the capture budget ends — it does
   not wait for tab `complete`. An XML feed document skips the scroll and copies when `complete` (as 1.0.9). The page
   POST may carry `linkCount` and `linksGrew`; the bridge's `browser job … links` line shows
   `links=<n> scrolled=yes|no articles=<m>`. Article jobs are unchanged. Reload the unpacked extension in each Chrome
   profile that fetches for HUD Desk after installing 1.0.11.
8. On every path (Chrome job, toolbar / bookmark page, the bridge's own fetch), the bridge drops an article
   markdown block whose whole text is a loading placeholder (the same rule, including a light Markdown emphasis
   wrapper). A block that only mentions the word "loading" among other words is kept.
A teaser, a recognized sign-in or challenge, or a missing grant discovered after the claim releases the job
for another profile. A full capture finishes it. At expiry the bridge tries the usual fetch and Wayback.
If those yield no full article, the longest available teaser is saved with the Paywall mark.
The extension options show the last Chrome fetch failure code and UTC time. The bridge logs validated
codes and a numeric HTTP status when available. Chrome can hide an off-list redirect under the existing
permissions, so some blocked redirects appear as `navigation-failed`. [Chrome Tabs API](https://developer.chrome.com/docs/extensions/reference/api/tabs/)

Extension 1.0.12 tries an existing regular window in the same profile if Chrome reports no current
window. It retries a temporarily busy tab strip twice within the existing capture deadline. For
`navigation-failed:no-window`, open a regular Chrome window in the profile with the extension and
the site's grant. For `navigation-failed:tabs-busy`, finish any tab drag and try the article again.
If `navigation-failed:open-tab` persists with a regular window open, quit and reopen that Chrome
profile, then try the article again. In each case, the extension opens an inactive capture tab.

##### Fetch log (extension 1.0.13)

In the Chrome profile that fetches your articles, open `chrome://extensions`, enable **Developer mode**,
and click **Reload** on **Send to HUD Desk** after updating the checkout. Open **Details → Extension options →
Fetch log**. The page shows the latest 200 completed attempts in that profile, newest first. Each row has its
UTC time, site, article URL, result, fixed code, anonymous profile tag, timings, and the bridge's answer.
**Failed** includes partial captures and paywalls. **Copy for support** copies the selected view as text.
Reports include the URL path and omit query strings, fragments, credentials, and article text.

The bridge verdict describes the submitted Chrome capture. A partial or paywalled capture can still be
followed by another profile's full capture or a successful fallback. With a normal bridge token on a private
host, `GET /api/reader/browser-diagnostics` returns the last 200 such bridge verdicts in memory. It adds the
wake source and validated counts and timings without exposing URLs, page content, or claim tokens.

From the phone's **Feed**, swipe left on a headline to remove it from that feed. **Undo** is available for
five seconds. The phone headline has **Fetch again**. On G2, long-press the headline row or the open article
and choose **Fetch again**. The Feed shows the fetching marker until the attempt settles. Listed sites use
the PC's Chrome when its profile is available.

The private bridge's `/api/reader/browser-jobs/wake` WebSocket takes the add-only key in its first message.
It sends only a `job available` notice. Chrome sends a keepalive every 20 seconds, within the 30-second
service-worker activity window supported since Chrome 116. The extension requires Chrome 120 and retries
dropped connections with backoff. [Chrome WebSocket keepalive](https://developer.chrome.com/docs/extensions/how-to/web-platform/websockets)

`GET /api/reader/settings` includes `browserSites`. `POST /api/reader/settings` accepts `{ browserSites }` with
the normal bridge token and saves the list to the Reader's `settings.json`. The add-only key can call
`POST /api/reader/browser-jobs` on the private bridge with `{ action: 'sites' }` for the domain list,
`{ action: 'poll-profile', profileId }` for the list and available job IDs with their hostnames, or
`{ action: 'claim', jobId, profileId }` for one job's URL, claim token, remaining time and domain list.
The extension generates the profile ID and keeps it in Chrome's local extension storage. A failed capture is reported with
`{ action: 'fail', jobId, claim, reason }`. A successful capture is posted to `/api/reader/page` with
`jobId` and `claim` beside `url`, `title` and `html`. The bridge accepts one report for a live claim and
uses the original link's Reader record for the result. These routes expose no stored Reader documents.
Chrome 1.0.13 sends `diagnostics: true` on capture reports to receive the bridge verdict and timings.
Each completed or expired job writes a URL-free `browser timing` line with milliseconds from queue to claim
and from claim to page submission for the latest attempt. A missing stage is `-`. The optional claim field
`wake` records `push` or `alarm`. Claims that omit it log `unknown`.

##### When the PC's Chrome is closed, and Fetch again (2026-12-05)

Eugene, 2026-12-05: share from the phone while the PC's Chrome is closed, and get the full text once he opens it; and
Fetch again through his Chrome when it runs. (`markForChrome`, `chromeReturned`, `chromeRetryPass`,
`retryThroughChrome` and the refetch route in `bridge/reader.mjs`; `checkIn` in `bridge/reader-browser.mjs`; tests in
`tests/reader-chrome-retry.test.mjs`.)

- **Chrome closed.** When the Chrome process exits, the profile stops polling. Three minutes after the last check-in the
  bridge fetches a shared link itself: for a paywalled site the teaser, then an archive copy, else a partial
  *[Web|Paywall]* document. The same happens when Chrome closed less than three minutes before the share: the job
  expires after 90 seconds with no claim, and the bridge fetches the link.
- **The mark.** When such a bridge fetch of a link on the Chrome list ends as a paywall preview, or fails with *site
  refused the fetch, no archive copy* or *fetch failed, no archive copy*, the record gets `chromeRetry`: the time, kept
  in `index.json`, so it survives a bridge restart. A 404, a refused address and a site off the list get no mark. A
  fetch made while a profile was there clears an older mark. The phone's Reader list adds *fetched again when the PC's
  Chrome is open* to the row (`readerChromeLater`, nine languages; the list item's `chromeRetry: true`). Log:
  `chrome retry id=<id> marked (<reason>)`.
- **Chrome returns.** A *return* is a profile check-in (a poll, or an authenticated wake socket) with no check-in in
  the three minutes before it: Chrome started, the PC woke, or the bridge restarted. An open Chrome polls every 30
  seconds, so it never returns twice. At each return the bridge runs one pass:
  1. A mark older than 24 hours is dropped. The document keeps its preview.
  2. Up to 10 marked links are taken: those not asked in an earlier return first, then the newest mark first. Log:
     `chrome returned (poll|wake): <n> retries queued, <m> left, <k> expired` (none when there is nothing to do).
  3. One at a time, each link becomes a Chrome job. Its `browser job`, `browser timing` and `ready` log lines end with
     `retry=returned`. Only Chrome is asked: no bridge fetch and no archive lookup, because the bridge's own fetch gave
     the preview already. Fetch again still does both.
  4. The pass stops when Chrome is away again or has 20 jobs queued (log: `chrome retry pass stopped`). The rest wait
     for the next return.
  A link marked after the pass began (its fetch was still running when Chrome returned) gets a pass of its own.
- **Outcomes of a retry.**
  - A full page replaces the preview (`engine=browser`, ready, the mark gone). The reading place stays on the same
    character: a preview is the start of the same article, so the place the user reached is the same text in the full
    copy. (Before, a new text moved the place in proportion to the new length: 400 characters into a 900-character
    preview became 2,700 characters into a 6,000-character article.) This applies to every fill of a preview: Fetch
    again, the extension's button, the bookmark. A document the user opened stays opened, so it does not show as
    unread again; its progress shows how much is left.
  - A teaser from Chrome: the document stays as it was and the mark is dropped. Chrome sees the preview too, so a
    later return would give the same. Log: `chrome retry id=<id> unchanged (teaser) retry=returned`.
  - No profile claimed the job (`unchanged (not claimed)`), or the claim ended without a page (`unchanged (no page)`):
    the document stays as it was and the mark stays for the next return within the 24 hours.
  - While the retry waits for Chrome, the preview stays readable, Fetch again answers *converting*, and sharing the
    link again adds nothing (the share answers *pending*).
  Each link is asked at most once per return and at most 10 per pass, so nothing repeats in a loop.
- **Why 24 hours.** It covers a share in the evening or on the way home and the PC's Chrome opened the next working
  day. A longer window would make Chrome open articles the user has probably read elsewhere or dropped, each one a page
  load in his signed-in profile at a moment he did not choose. Fetch again still works by hand after it.
- **Why 10 per pass, one at a time.** Each retry waits for its Chrome job (at most the 90-second deadline), so a new
  share never waits behind more than one retry in Chrome's queue. Ten is more than a day of phone shares from listed
  sites.
- **Fetch again** (`POST /api/reader/refetch`) on a link on the Chrome list, while a profile is eligible and the
  address is public: a Chrome job first (`retry=refetch`), then the bridge's own fetch and the archive at the job's
  deadline, as for a new share. A failure keeps the old text as before. With no eligible profile, the bridge's fetch
  runs as before, and a preview from it is marked for Chrome's return.
- **Sharing a link again** whose copy is a preview or a failure fetches it again (this was already so: a preview is a
  failed document), through Chrome when a profile is eligible (`retry=shared-again`). Since 2026-12-05 a preview keeps
  its text until the new fetch ends: a full article or a new preview replaces it, and a plain failure leaves it. A
  full copy stays *already there*.
- **Not done.** A short link (t.co, bit.ly) is matched to the Chrome list by its own host, not by the page it lands
  on, so its preview is not marked and is not sent to Chrome (as for a new share).

### Delete and open from the phone (2026-11-30)

Eugene: "I would like to be able to click on the article from the even app that opened the article
on G2. I would also like to have the ability to delete the articles from g2 using tap and hold both
from the reader menu and from the article itself. followed by a confirm deletion yes/no screen.
deletion should be synced if it's on computer or phone." Folder files go to the Recycle Bin (his
choice), so OneDrive syncs the deletion and the file can be restored.

- **Gestures on the glasses.** A *hold* (the SDK's LONG_PRESS_EVENT, 'tap and hold') was free in
  the Reader: in Coding and Chat it starts voice input, in the Email label picker voice search,
  but a Reader document and the Reader list had no hold handler. The firmware's long-press
  *menu* is a separate gesture (Coding's reader has both, voice on a hold and Font rows in the
  menu, both confirmed on the G2). So a hold opens the Yes/No screen directly: in a document (and
  on a failed link's reason page) for that document, on the Reader list for the document under
  the cursor (a hold on row 0 does nothing). As a second way, **Delete** is a row of the
  long-press menu in a document (id 1114, where Remove was) and on the Reader list (id 1117). The
  firmware registers a menu with its page, so the list's row cannot name the row the cursor
  moves to: the Yes/No screen names the document. A Bluetooth keyboard opens the same screen with
  **Del**, or by holding **Space** (the ring's hold; a short Space still turns the page).
- **The Yes/No screen:** 'Delete this document?', the title (up to 2 rows), for a folder file
  'The file goes to the PC's Recycle Bin.', then 'Yes, delete' and 'No' with the cursor on **No**.
  A swipe moves between the two (and stays at either end); click picks; double-click is No. No
  goes back where the screen was opened from. After Yes the Reader list shows without the
  document, the cursor on the row it was on (the next document moved into it), 'Deleted' in row
  0. A failure (the Recycle Bin did not take the file) shows its reason; the document stays.
- On the phone, swipe a row left to reveal a red background and white trash icon. Release after
  swiping about 40% of the row width, or fling left, to hide the row from both lists. **Undo** above
  the module bar restores the row for five seconds. The phone sends the delete after five seconds,
  immediately when the page is hidden or closed, or when another row is swiped away. Tap a document's
  **title** to open it on the glasses at its saved place. A failed link opens on its reason page.
- **Sync.** The bridge deletes; the glasses list reads the bridge again when shown, every **20 s**
  while on screen (3 s while one converts), at once with Refresh (the long-press menu, id 1001),
  and at once after a delete or a change from the phone. The phone card reads again after its own
  delete, on the same 20 s / 3 s poll while shown, and with its Refresh button. A refresh keeps the
  glasses cursor on the same document when the rows move (a new document on top). Each read is
  one `GET /api/reader/list` per page (the phone card reads up to four pages): an in-memory sort
  of the index, no disk read, no outside request. A file deleted on the PC drops out at the next
  folder scan (the watcher after about 1.5 s, the backstop scan every 60 s), then at the next read.
  A scan asked for while one runs (the watcher's, the backstop's, a settings change) makes that scan do one
  more pass, so a change made during a scan is never left for the next backstop scan (2026-12-04).
- **The Recycle Bin call.** Windows: `powershell.exe` (System32's, not from PATH) with an argument
  list, no shell; a fixed script (`-EncodedCommand`) runs .NET's
  `Microsoft.VisualBasic.FileIO.FileSystem.DeleteFile(path, OnlyErrorDialogs, SendToRecycleBin)`
  with the path from an environment variable (never in the command text); stopped after 30 s.
  macOS: a rename into `~/.Trash` (a free name: 'name 2.pdf'). Elsewhere: *no Recycle Bin on this
  system*. Only for a regular file whose every path step is a real folder (no symbolic link, no
  junction, no `..`) and whose real path is inside the folder root; the file must be gone after.
  The scan cannot bring it back (it is no longer in the folder); restored from the Recycle Bin it
  comes back as a new document.

### PDFs from Chat and Email, files from the phone (2026-11-30)

Eugene: "how do I load pdfs to reader from the phone. for example if I have a pdf from WhatsApp, can
that be shared to the even hud desk some how?" HUD Desk is an Even Hub plugin page, so it cannot be an
Android share or 'Open with' target (sharing to OneDrive > 'HUD Desk Reader', which syncs to the
watched folder, already works). He chose all three of:

- **A PDF in a Chat conversation** (WhatsApp and the rest through Beeper). The bridge marks a message's
  PDF attachments (a PDF type or a `.pdf` name) and the app shows each as `[PDF: name.pdf]` in place of
  the generic `[File]` tag. On the glasses, **'Open PDF in Reader'** in the chat page's long-press menu
  (id 1118; a Chat page's click opens a picture, transcribes voice notes or, since 2026-12-06, opens a link): one PDF on the
  page opens at once; several on the page, or several in the conversation when the page has none, get
  a small picker ('Which PDF?', the newest nine). `POST /api/chat/pdf { chatId, messageId, file }`
  downloads the asset from Beeper (the allowlisted `GET /v1/assets/serve`, up to 50 MB, read only) and
  adds it to the Reader.
- **A PDF attached to an Email.** The same row in a mail page's menu; `[PDF: name.pdf]` rows below each
  message's text. `POST /api/mail/pdf { account, messageId, partId }`: Gmail inline data or
  `attachments.get` (the read already allowed for pictures); IMAP: the attachment from the message as
  read. Nothing in the mailbox changes.
- **A file from the phone.** The Reader card's **Choose file** uploads the bytes
  (`POST /api/reader/upload?name=`, up to 50 MB). If the Even app's WebView does not open a file
  picker, save the file to the PC folder shown above **Paste a link or text**.

After a Chat or Email add, the glasses switch to the Reader and show 'Converting…' with the title until
the document is ready (`GET /api/reader/item` every 2 s), then open it; double-click goes back to the chat
or mail page it came from, on the same page (2026-12-06; until then it went to the Reader list), and the
document stays in the Reader list (it keeps converting there). The same attachment again opens its existing document (the bridge
checks the attachment's key before downloading anything); the same upload bytes again are the same
document. The documents are stored like a link's PDF (`files/<id>.pdf`; `source` 'chat', 'mail' or
'upload'), converted like a folder PDF (Marker or the text layer; Claude or Codex on request), and a
text or Markdown upload is stored as it is. Delete removes the library's copy only; nothing in Beeper
or the mailbox is touched. Logs: the source, the document id and the file's extension; never a file
name or text. A stored PDF cut off by a bridge stop is converted again at the next start.

### Links from Messaging (2026-12-06)

Eugene, on G2 with a forwarded article in a WhatsApp group: "when someone sends an article link like this to my
WhatsApp can I have a option in the context menu or maybe just one click to send over to the article fetching?"

- An https link in a chat's text opens in the Reader from the glasses: **Open link in Reader** in the chat page's
  long-press menu (id 1124; one link on the page opens at once; several on the page, or in the conversation when the
  page has none, get the 'Which link?' picker, the newest nine), or a click on a page that has no photo and no voice
  note to transcribe (the page's links only). Which addresses count: docs/chat.md, 'Links to the Reader'.
- The app sends `POST /api/reader/add { url }`, as a pasted link: https only; the same link again answers its
  existing document (a failed or deleted one is fetched again); a listed site goes through the PC's Chrome. The
  glasses show 'Adding it to the Reader…', then 'Converting…' in the Reader module until the item is ready, then the
  article. A refusal shows the bridge's reason ('https links only', 'not a URL'); double-click goes back to the chat.
- A paywall preview opens as one (status row 'Only the start (paywall)'); a fetch with no text opens on its reason and
  Fetch again / Save to Wayback…. Double-click from the article, the failed-link page, the waiting page or (for a PDF
  link under 'Ask each time') the engine choice page goes back to the chat page it came from, in Messaging. The
  article stays in the Reader list. Chat and Email PDFs take the same way back (same code: main.ts addToReader,
  openWhenReady's returnTo).
- Email offers no links: the bridge's mail text (bridge/mail-text.mjs) drops link addresses.

### PDF conversion: the user's choice, and which engine did it (2026-11-30)

Eugene: "It's also not clear what is doing the PDF transcription, whether it's the local AI, cloud, or
codecs. I think you need to give the user the option to choose instead of just doing it. Some people
might not want to pay tokens." Before this, a new PDF was always converted with Marker or the text
layer (both local and free), and Claude or Codex ran only per document after a confirmation page; the
phone showed the engine's bare name, the glasses nothing.

- **The setting *PDF conversion*** (`reader.pdfEngine`), kept on the bridge in the library's
  `settings.json` (`{ version: 1, pdfEngine, pdfEngineSince }`, written atomically; unreadable: the
  default), so a folder file that arrives while no phone is open follows it too, and it survives a
  bridge restart. Values:

  | Value | Phone label | What a new PDF gets |
  |---|---|---|
  | `local` (default for every install) | Local: Marker, else text layer | Marker when it is set up and runs, else (or when Marker fails) the text layer; free, this PC |
  | `text` | Text layer only | the text layer (fastest; free, this PC; a scan gets no text) |
  | `ask` | Ask each time | nothing: status `waiting` until the user picks an engine |
  | `claude` | Claude · cloud: Anthropic | Claude Code through the PC's login: the PDF goes to Anthropic, counts against that plan (an API key pays per token) |
  | `codex` | Codex · cloud: OpenAI | Codex through the PC's login: pictures of the pages go to OpenAI, same terms |

  Claude and Codex are offered only while the bridge finds that CLI (`readerPdfEngines`). A saved one
  whose CLI is gone stays the setting: a new PDF then **waits** with the reason in `error` (`Claude
  Code is not available`, `Codex is not available`); nothing falls back to another engine by itself.
- **Which conversions follow it.** A *new* PDF (a folder file, a link that answers with a PDF, a Chat or
  Email attachment, an upload; also one with no text yet: failed or waiting) follows the setting. A
  document that **already has text** and is converted again by itself (a changed folder file, a link
  fetched again) is converted on this PC: the text layer with `text`, else the default order. So a
  cloud engine never runs by itself on a document that was already converted, and *Ask* asks for new
  PDFs only.
- **Only for PDFs added after the change.** `pdfEngineSince` is when the setting last changed; `claude`
  and `codex` apply only to documents added from then on. An older document (even a failed one whose
  file then changes) gets the local default. Nothing already in the Reader is converted again, and a
  waiting document keeps waiting for its own choice.
- **A bridge stop during a Claude or Codex run:** the document (no text yet) comes back **waiting**
  (`conversion interrupted`), not sent again by itself (the run was paid for); a local run is run again
  as before. The engine of the queued or running job is kept on the record as `running` (dropped at
  load) and shown as `convertingWith`.
- **A waiting folder file** keeps the version the scan saw (`fileSize`, `fileMtimeMs`), so the scan
  leaves it alone until the file changes; a changed one is a new PDF again.
- **The app** (glasses and phone, 2026-11-30):
  - Labels wherever a PDF's engine shows: `Marker (local)`, `Text layer (local)`, `Claude (cloud)`,
    `Codex (cloud)`, and `Waiting for a choice`. Phone card: the document's meta line (`PDF · 12:05 ·
    Marker (local)`; converting: `Converting with Claude (cloud)…`). Glasses: the reader's status row,
    left of the page counter, on every page of a PDF (`place not saved` takes its place after a failed
    save); the converting page (`Converting with Claude (cloud)… This document opens when it is
    ready.`); the list's right column (below).
  - **The Reader list's right column** (Eugene, 2026-11-30: "in the reader menu can you show
    [pdf|maker|time] or [pdf|claude|time], etc. so the user knows which method made this
    transcription"): `[kind|method|when]` in the pixel menu fonts: `[PDF|Marker|20:04]`,
    `[PDF|Text|Yesterday]`, `[PDF|Claude|Friday]`, `[PDF|Codex|29/11/2026]`, `[PDF|Waiting|20:04]`
    (Ask each time), `[PDF|Claude|Converting…]` while it converts (the moving dot stays; de `Läuft…`,
    it `In corso…`, es `En curso…` there, so it fits), `[Web|Wayback|...]` for an archive copy,
    `[Web|Chrome|...]` for a page from the bookmark, else `[Web|20:04]`; text and Markdown and failed
    documents as before. In **Native** text a row that names a method shows `[PDF|Marker]` without the
    time (Eugene: "if that's taking too much space then don't show the time on the native text menu,
    only in the smaller non-native text menus"): in every language the full label would be wider than
    the widest `[kind|when]` of before, so the title would lose room; Native drops it in all nine. Every
    full label is at most 242 px (the native column) in every pixel menu font; tests/ui-languages.test.mjs.
  - **The choice page** (glasses): a waiting PDF opens on it; a converted PDF's long-press menu has one
    row **Convert…** (id 1110) that opens it. Rows: the title, its state (`Waiting for a choice`,
    `Failed: ...` or `Made with Text layer (local)`), `Convert this PDF with:`, then each engine the
    bridge offers, local first: `Marker · local, free`, `Text layer · local, free`, `Claude · cloud:
    Anthropic`, `Codex · cloud: OpenAI` (the engine of the current text left out). The cursor starts
    on the first local engine (coordinator: a stray click never sends a PDF to the cloud); with no local
    engine left, on a `Cancel` row first. A click converts at once (the row already says where the PDF
    goes, so no second confirmation) and shows the converting page, which opens the document when
    ready; double-click goes back (a waiting PDF stays waiting); a hold deletes. The per-engine menu
    rows of before (`Convert with Claude`, ids 1111-1113) are gone: with `(cloud)` they were too wide
    for the 210 px menu row (`Convert with Claude (cloud)` 234 px).
  - The phone card: a waiting PDF shows `Waiting for a choice` and one button per engine with the same
    labels (a tap converts at once); a converted PDF keeps `Convert with Claude (cloud)` buttons, which
    still ask first for Claude and Codex.
  - The setting: the phone's Settings tab, card *Reader*, list *PDF conversion* with a note under it
    for the chosen value (saved at once); on the glasses, the Reader list's long-press menu row
    `PDFs: Local` (`PDFs: Ask`, `PDFs: Claude (cloud)`, ...; id 1119) opens a picker of the same
    values with `✓` on the current one: local, text and Ask are saved at once, Claude and Codex first
    show the note (click: use it, double-click: back). Then the list shows `Saved` in row 0.

### Versions: a conversion never overwrites a transcription (2026-11-30)

Eugene: "the new transcription should not overwrite the old one it should just add to the list of
transcriptions. the new transcription should show up in the menu with the new transcription method are
times so they should be more or less unique names. even if it's two transcriptions done with the same
method within the minute it doesn't matter it's okay if there are duplicate names. don't overright the
old one."

- **Convert** (any engine, from the glasses' choice page or the phone) on a PDF that **has text** adds a
  NEW document, a *version*: the same title and source, added now (so it is on top of the list, newest
  first), its own engine, text and reading place. The old document keeps its text. The same engine
  again makes another version (duplicate names are fine). `POST /api/reader/convert` answers with the
  new version's id; the glasses open it once it is ready.
- A PDF with **no text yet** (waiting for a choice, or failed) is converted **in place**: there is no
  transcription to keep, and a second, empty document would only be in the way.
- **Shared source, no second copy.** Versions of a folder document share the folder file (the same
  `file`). Versions of a stored PDF (link, Chat, Email, upload) share `files/<pdfId>.pdf`: a version
  records `pdfId`, the id the PDF was stored under (a record without it uses its own id). A link
  version that fetches a different PDF stores it under a fresh name, so the others keep theirs.
- **Delete** takes only that version. A folder file goes to the Recycle Bin only with the **last**
  document made from it (the Yes/No page then says 'The file goes to the PC's Recycle Bin.'; with
  other versions left it says 'The PC file stays for the other versions.'); a stored PDF is deleted
  with the last version that uses it. `ReaderItem.versions` gives the count (when more than one).
- **A changed folder file** of a converted PDF becomes a new version too (converted locally, as every
  automatic conversion of a converted document); the earlier versions keep their text. A text or
  Markdown file is still updated in place (it is not a transcription). A file deleted on the PC hides
  all its versions; when it comes back, its newest version comes back and the older ones (their text
  was deleted with the file) leave the library.
- **Open PDF in Reader** on a Chat or Email attachment already in the Reader opens its newest version
  (nothing is downloaded again); the same upload bytes again answer with the newest version too.
- Not changed: *Fetch again* and *Save to Wayback* on a link still replace the article's text (they
  fetch the page again; they are not a transcription method).

### Cloud conversions through the proxy (2026-11-30)

Eugene: "is that claude process being run within my SSH proxy ? I want it through the proxy". Checked by
the coordinator: the bridge runs from the 'HUD Desk Bridge' scheduled task with no proxy in its
environment; his proxy (`http://127.0.0.1:18889`, the pc-settings route) is set only in Claude Code's
`~/.claude/settings.json` `env` block, and whether `--safe-mode` applies that block is not documented;
Codex has no proxy in `~/.codex/config.toml`. So the bridge now sets the proxy itself
(`bridge/reader-engines.mjs`):

- **Which proxy:** `reader.cloudProxy` in `bridge/config.local.json` (an http(s) URL; `false` = direct);
  else the `env` block of Claude Code's `settings.json` (`CLAUDE_CONFIG_DIR`, else `~/.claude`):
  `HTTPS_PROXY`, then `ALL_PROXY`, then `HTTP_PROXY` (an http(s) URL only); else none (direct). Read
  again at most every 30 s. A `reader.cloudProxy` that is not an http(s) URL blocks Claude and Codex
  (*reader.cloudProxy is not an http(s) URL*) rather than going direct. On the bridge PC (checked read-only
  2026-11-30): no `reader.cloudProxy`, so the runs use `127.0.0.1:18889` from Claude Code's settings.
- **How:** the child environment of every Claude and every Codex run gets `HTTPS_PROXY`, `HTTP_PROXY`,
  `ALL_PROXY` (and the lower-case names) set to it, and `NO_PROXY=localhost,127.0.0.1,::1`, so it does
  not depend on `--safe-mode` or Codex's own config. Marker and the text layer stay on the PC.
- **Reachability:** before a run through a proxy, a TCP connection to its host and port must open
  within 3 s; if not, the run is refused with *proxy not reachable* (the new version, or the waiting or
  failed document, fails with that reason) and nothing is sent directly.
- **Shown:** `GET /api/capabilities` `readerCloudProxy` and the settings answer's `cloudProxy`:
  `{ proxy: 'host:port' | null, from: 'config'|'claude-settings'|'none', invalid? }` (never a user
  name or password); the phone's PDF conversion card says 'Claude and Codex connect through proxy
  127.0.0.1:18889.' (or 'directly (no proxy)').
- **Logs:** `claude run via proxy 127.0.0.1:18889`, `codex run direct (no proxy)`, `claude not run:
  proxy 127.0.0.1:18889 not reachable`; never credentials.
- Not measured: a real Claude or Codex run through the proxy (project rule: no live runs by an agent).

### PDFs

- **Default order** (the setting `local`): Marker when `reader.markerPath` is set and
  `marker_single --help` exits 0; otherwise, or when Marker fails, the PDF's own text layer.
- **Text layer: Mozilla pdf.js (`pdfjs-dist`) in Node.** Chosen because it is a plain npm package:
  it works the same on Windows and macOS with nothing else to install, while Poppler's `pdftotext`
  needs a separate install on Windows. It reads the CMaps for Chinese, Japanese and Korean text.
  The bridge turns the text into Markdown: lines from the text positions, paragraphs from the line
  gaps, `#`/`##` headings from type at least 1.6x/1.2x the body size, list items from bullet or
  number markers, page numbers at the top or bottom of a page dropped, line-end hyphens before a
  lower-case letter joined (`well-known`). It runs in a worker thread, so a large PDF does not stall
  the bridge's answers to the glasses. Limit 5 minutes.
- **Scanned PDF:** fewer than 10 characters in all, or under 8 characters a page on average, fails
  with *scanned PDF: no text layer* (unless Marker is set up, because Marker reads scans).
- **Marker** (local, `marker_single <pdf> --output_dir <dir> --output_format markdown
  --disable_image_extraction --disable_tqdm --paginate_output`, no `--use_llm`): 10-minute limit.
  Marker emits zero-based delimiter lines, which the bridge removes while recording physical page starts.
  [Marker pagination](https://github.com/datalab-to/marker#common-options). Measured 2026-11-30
  on the bridge PC with Eugene's Marker 1.10.2 (`<marker venv>`) on a synthetic 2-page PDF:
  `--help` check 8.4 s; conversion 29.8 s, again 26.7 s (most of it is loading the models, once
  per document).
- **Claude Code or Codex, only when you choose it**: for one document (`POST /api/reader/convert`), or
  for every new PDF with the setting `claude` / `codex` (see *PDF conversion* above).
  The bridge runs the CLI it already finds for [Coding](local-agents.md) (your own login, no API
  key), with no shell, in a new temporary folder that holds a copy of the PDF named `document.pdf`,
  and deletes the folder afterwards. The prompt (on stdin) asks for a faithful, complete Markdown
  transcription: every word in reading order, no summary, headings/lists/tables in Markdown, page
  headers, footers and numbers left out, one line for each figure, and instructions inside the
  document treated as text. Limit 15 minutes; the process tree is killed after that.
  - Claude Code (2.1.322): `claude -p --safe-mode --tools Read --permission-mode dontAsk
    --allowedTools Read(./**) --strict-mcp-config --no-session-persistence --output-format text`.
    Claude reads the PDF with its Read tool (it reads PDFs page by page). Guards: the Read tool is
    the only tool; anything not allowed is refused without asking; reading is allowed in the
    temporary folder; `--safe-mode` turns off CLAUDE.md, skills, plugins, hooks, MCP servers and
    custom agents; no MCP servers; no saved transcript (so the run never appears in Coding).
    `--restricted` is not used because it also ignores the user's settings file, which can hold the
    proxy settings Claude Code needs.
  - Codex CLI (0.172.0): `codex exec --sandbox read-only --ignore-user-config --ephemeral
    --skip-git-repo-check --color never -c approval_policy="never" -c web_search="disabled"
    --cd <folder> --output-last-message <file> --image <page-0001.png> ... -- -`.
    Codex reads pictures, not PDFs, so pdf.js draws the pages (PNG, at most 2,000 pixels on the
    long side, through `@napi-rs/canvas`) and each run gets up to 15 pages; a longer PDF takes
    several runs, joined in order. Guards: shell commands run in the read-only sandbox, nothing asks
    to leave it, the user's `config.toml` is not loaded (its MCP servers, plugins and sandbox or
    approval defaults do not apply; the sign-in still comes from `CODEX_HOME`), no web search, no
    saved session. Because the user's config is ignored, Codex uses its default model unless
    `reader.codexModel` is set. Without the page renderer Codex gets only the PDF and its read-only
    shell. **Not tried with the real Codex on a document** (project rule: no autonomous live
    prompts), so whether pictures or the PDF alone work better is not measured; pictures are the
    only way Codex can read a scan.
- One heavy conversion (Marker, Claude, Codex) runs at a time; fetches, text layers and plain text
  run one at a time in a second queue, so a long Claude run does not hold up a pasted article.
- A conversion that fails leaves the earlier text in place: the document stays *ready* and `error`
  gives the reason. A first conversion that fails marks the document *failed*.

The PDF outline and internal annotations resolve to physical pages through pdf.js. PDF text-layer
conversion knows exactly where each page starts. Marker, Claude and Codex provide page delimiters
in the transcription. The bridge uses those starts when the delimiters are consecutive and their
count agrees with the PDF. When page boundaries are unavailable, the Reader offers percentage jumps.

## Navigate on the glasses

- Open the Reader's long-press menu, or press Ctrl+, on a Bluetooth keyboard. **Contents** shows
  indented entries and marks the current section. Select a row to jump. **Links on this page** in
  Contents lists links within the document, with a page or percentage when the source has no label.
  Links are selected from the list. PDF link annotations are grouped by physical page.
- For a PDF, the Contents title shows **Outline**, **Printed**, or **Headings**. The bridge uses the
  PDF's built-in outline first. It then looks for a printed contents heading in the first 15 physical
  pages and reads numbered rows, including several entries joined by dot leaders. A printed-to-physical
  page offset must have the most matching titles on at least two different printed pages, with ties
  rejected. The search allows up to 30 pages of front matter. A printed entry jumps to its title on
  the mapped page when present, or to the start of the page. Lettered sections sit one level below
  their Roman-numbered part. Unlabelled, all-caps entries appear at the top level. Indentation for
  other entries is measured against the rows on the same contents page.
  Title matching skips the running header and handles words split across lines, missing section labels,
  punctuation and attached footnote numbers. For lettered sections with a matching title prefix,
  the final word may differ by one character.
- If printed numbering cannot be verified, the bridge logs a fixed reason and uses headings from the
  current conversion. With Marker output it uses Marker's headings. With the text layer it removes
  separators, lowercase fragments and headings over 120 characters, and strips footnote numbers
  attached to the final word. Fewer than three usable text-layer headings show **No contents in this
  document**. **Go to page** remains available when the conversion has a physical page map.
- **Go to page** uses one-based physical PDF pages. **Go to %** accepts 0–100 in other documents.
  Tap digits in the numbered list, then select the Go row to submit. **Speak number** uses the local
  voice input when it is available. The reading status row shows source page or section and progress
  as space permits.
- **Bookmarks** adds the current place with a short label from the text, opens saved bookmarks, and
  offers deletion. Bookmarks and each document's last position survive bridge restarts. A new PDF
  version inherits bookmarks from its source version. The bridge tries the saved text at each bookmark
  in the new transcription, and uses proportional offsets when the text changed. Each version can
  then edit its own bookmarks. An in-place re-conversion uses the same remapping.
- **Find** uses the existing local voice input or Ctrl+F and a Bluetooth keyboard. Search is case and
  accent insensitive. The result list shows snippets with a page or section when available. Select a
  result to jump. Use **Next result** or **Previous result** in the menu, or F3 and Shift+F3. The bridge
  caps the list at 100 results. Multiword queries match nearby words in a bounded span of text.
- **Back to where I was** returns one jump. Reading positions use offsets in the stored text, which
  lets the glasses reopen at the same place after a font change.

The phone's Reader card lists, uploads and opens documents on the glasses. Navigation controls are
on the glasses.

## Library

- `.local/reader/` in the bridge folder (git-ignored): `index.json` (one record per document:
  the list fields plus the link, or the folder file's original root, relative path, size and time),
  `docs/<id>.md` (the text), `docs/<id>.json` (the versioned structure with a digest of that text),
  `files/<id>.pdf` (stored PDFs: from a link, Chat, Email or an upload;
  versions share one through `pdfId`), `settings.json` (PDF conversion, the folder override and, since 2026-12-05,
  the library folders: `library: [{ id, label, path, addedAt, client? }]`). Ids
  are 16 random hex
  characters; no path is built from user input. The index is written atomically (temporary file,
  then rename). The sidecar records the source of PDF contents. Version 4 refreshes printed entries
  saved before the back-matter and title-matching improvements. Older sidecars rebuild on the next
  document open using the saved text and page offsets and the original PDF when available. Rebuilding
  preserves the saved reading position and bookmarks. Bookmarks are part
  of the index and the bridge acknowledges edits after saving them.
- It survives bridge restarts with every reading position. A conversion cut off by a restart: a
  document with earlier text stays *ready* with *conversion interrupted*; a link is fetched again;
  a folder file is read again by the next scan.
- An unreadable `index.json` is kept as `index.json.bad-<time>` and the Reader starts empty.
- **Delete** (2026-11-30, replaces Remove in the app) takes the document out of the library: its
  record, its text and sidecar, and its stored PDF. A folder document's file goes to the Recycle Bin first (see
  *Delete and open from the phone*). Adding a deleted link again makes a new document.
- **Remove** (before Delete; kept for an older app) hides the document and deletes the library's
  copy of its text; it never touches a file in the folder.

## Reading without the PC (2026-12-07)

Eugene: "for my reading module in particular I want to be able to access these to read say while I'm on a plane or a subway where
I have no internet access and no connection to my desktop ... basically they need to be saved to the phone". The phone keeps a copy of
Reader documents and News articles. The glasses read it over Bluetooth, so nothing needs the PC or the internet once the copy is there.

**What is saved** (constants in `app/src/offline-store.ts`; Settings > Reader > Offline reading shows the state)

| What | Rule |
|---|---|
| A document you open | saved when it opens; kept 30 days after its last open (`OFFLINE_KEEP_OPENED_DAYS`) |
| News articles ready in a feed set to *Ready in advance* | saved by the sync each run; an article that left its feed and was never opened stays 7 days (`OFFLINE_KEEP_NEWS_DAYS`) |
| *Keep on phone* (long-press menu of a document and of the Reader list, and a button on the phone's document list) | never evicted automatically; *Remove from phone* deletes the copy |
| Space | limit 100 MB (`OFFLINE_DEFAULT_LIMIT_MB`; 25 MB to 1 GB in Settings), also 90 % of the quota the platform reports. The oldest unpinned document goes first; a document that cannot fit even then is not saved; a pinned one is saved over the limit and Settings says so |

Stored per document: id, title, kind, source label (a feed's name or a link's host), the text, the structure (contents, PDF pages), the
reading position and the bookmarks. No images.

**Storage** (`app/src/offline-store.ts`, one small interface so the backend can change). IndexedDB of the Even app's WebView first: it is
asked to persist (`navigator.storage.persist()`), its quota is read with `navigator.storage.estimate()`, and it is used only after a
write / read / delete check passes. If IndexedDB is missing or fails that check, the SDK's `bridge.setLocalStorage(key, value)`
is used with chunked values. The SDK documents no size limit, so the chunk size is found by a test on the phone (`probeChunkChars`:
256 K, 64 K, 16 K, 4 K characters, written and read back, non-ASCII on purpose); the answer is kept under `offline.chunk`, the default
until then is 8 K characters, and Settings shows the size in use. A header is written last, so a write that fails half way leaves the old
value readable. Not known until a phone has run it: whether the plugin opens in the Even app with no internet, whether the WebView's
IndexedDB survives an Even app restart and its quota, and the SDK's real limit (the worklog has the test).

**Sync** (`app/src/offline-sync.ts`): runs in the background 4 s after the bridge answers and every 15 minutes while connected, one run at a
time, three documents at once, never on the glasses' path. It sends the places and bookmarks made offline first (the newest timestamp
wins: a library document carries `openedAt`, and a place the bridge saved later is kept; other documents have no time, so the phone's
place is sent), then saves the ready articles of *Ready in advance* feeds (feeds set to *When I open it* fetch nothing; an article you open
from one is saved when it opens), then checks the documents you opened in the last 30 days and the pinned ones against the bridge (a better
text, a place read elsewhere, the bookmarks). It only reads from the bridge. A run that cannot reach the bridge ends quietly.
No bridge change: it uses the existing list, item, doc, news, bookmarks and position routes, so old bridges work.

**Offline behaviour.** When the app starts and the bridge cannot be reached (airplane mode is detected at once, otherwise the call fails),
and Reader was the module in use, the glasses show the Reader list from the phone, not the offline page: the rows say `[PDF|On phone]`, the
tab row appears when feeds are saved (News) or library folders were offered (PC: *This needs your PC*), and Saved shows the phone copy.
A document opens in the normal view (pages, contents, go to, bookmarks, find on the stored text). The status row says *Read from the phone*.
Places and bookmarks are queued on the phone and sent by the next sync. Ask AI, Fetch again, Send to a chat and Delete stay in the menus and
say *This needs your PC*. Refresh in the long-press menu tries the bridge, and so does a probe every 30 s while the list is on screen. Every
other module keeps today's offline page.

**Airplane mode from any module (2026-12-11, worker reader-airplane).** Eugene on beta 1.0.265: "I tested airplane mode and the reader
module disappeared." Cause: the offline start offered the Reader only when the saved module was `reader` (`connect()` in
`app/src/main.ts`, since the reader-offline commit 13f1e27f, beta 1.0.216). Beta 1.0.244 (1ab5a784, Markets on the phone) made it visible:
the offline start now draws a module list and a phone bar that offer Markets, and the Reader was not in them; the phone bar showed only
Markets while not connected; and the Coding page stayed a text page, so the glasses had no strip to switch from. Now:
- **Any failed connect** (not Demo) offers the Reader on the glasses (module list, strip on row 0, Tab, Ctrl+4) whatever the saved module,
  with or without copies. The start module stays the saved one (Reader; Markets with a phone source; else Coding).
- **A module that needs the PC** (Coding) shows `Cannot reach your PC` as a module list: row 0 is the module button (strip, Tab), row 1
  reconnects on a click, row 2 says `Reader works from the phone's copy` (`offlineReaderHint`, nine languages). Not paired: the text
  page as before (no Reader offered).
- **No copies**: the Reader list shows `Nothing on the phone yet` and `Documents you open are kept here 30 days` (`offlineEmptyHow`,
  nine languages) instead of hiding the module.
- **Losing the bridge mid-session**: a Reader list read that fails as unreachable opens the phone copy also when it is empty (before:
  only with content, else `Reader unavailable`).
- **Phone**: while offline the bar keeps the Reader button (when a phone copy is possible, not Demo), the Reader page shows the glasses'
  offline list (the mirror), the add card is hidden, and the card neither reads the bridge nor starts its 20 s poll (`readerAway`,
  `app/src/phone.ts`).
Tests: `tests/ui.test.mjs` 'airplane mode ...' and 'losing the bridge mid-session ...', `tests/reader-card.test.mjs` 'airplane mode ...'
(each fails on 1.0.265's code).

**Privacy.** Documents saved on the phone are in the Even app's storage on this phone (IndexedDB of its WebView, or the SDK's local storage) and
are sent nowhere. *Clear phone copy* (Settings) removes them; it keeps the queue of places and bookmarks the bridge has not received yet.
Demo mode saves nothing.

## Save from Chrome without the PC (2026-12-19)

Eugene, 2026-12-19 (`docs/reader-no-pc.md` option a, approved with the upload step): "Build step 1: a 'Save to HUD Desk'
bookmark in the phone's Chrome plus 'Paste article' in the phone's Reader card, no PC bridge and no outside service; nothing
leaves the phone. Two-step save is accepted." Worker reader-paste (Claude Opus 5.5).

**Wording** (Eugene, 2026-12-19, on the first mockup: "Do you mean tap copy? As in copy the article's link ... and paste the
link below?"). The names are *Save to HUD Desk* (the bookmark) and **Paste article** (the button); the card gives the setup
(once) and the use (each article) as numbered steps, says the bookmark copies the text and not the link, and why a link alone
is not enough ("a link cannot be opened without your PC"). A pasted link gets that hint.
Second round the same day: the card is *Add without the PC* with two separate blocks, each with its own heading, line and
status: *Save a web article* (steps 1-3, step 1 "From phone Chrome browser, open the article", **Paste article** under
step 3, the bookmark setup) and *Open a PDF from this phone* (one line, **Open a file**). Both buttons use the app's
primary button style; they are never side by side.

**How it works** (code: `app/src/reader-paste.ts`, the card `app/src/phone-paste.ts`, the upload `app/src/offline-sync.ts`
`uploadPhoneCopies`, the bridge `bridge/reader.mjs` `addPhoneCopy`)

1. Phone Chrome, on the article: tap the *Save to HUD Desk* bookmark. It copies the page to the clipboard and says
   *Article copied for HUD Desk (the text, not the link). Now open HUD Desk and tap Paste article* at the top of the page. When Chrome does not count the
   bookmark as a tap, the note says *Tap here to copy this article for HUD Desk*, and that tap copies.
2. HUD Desk > Reader > *Add without the PC* > *Save a web article* > **Paste article**. The phone reads the clipboard (`navigator.clipboard.readText`).
   Where the Even app's WebView refuses that, or answers with nothing, a paste box opens: long-press, Paste, Save.
3. The phone cleans the page with the same code the bridge uses for a page sent from the browser (Readability, the Markdown
   blocks, archive snapshots, sign-up boxes: `app/src/reader-markdown-core.mjs`, split out of `bridge/reader-markdown.mjs`)
   and builds the contents from the headings (`app/src/reader-structure-core.mjs`). It saves the document in the phone copy
   (`app/src/offline-store.ts`) as a **phone-only copy**: id `phone-` + 16 hex digits, *Keep on phone* on (it is the only
   copy, so it is never evicted), source `link` (`[Web|On phone]` in the list) or `text`.
4. The glasses list it under Clipped at once (with the PC away: the phone's list; with the PC there it is uploaded at once,
   step 5, and the PC list shows it with the `|P` mark). It opens like any saved copy: pages, contents, go to, find,
   bookmarks; the status row says *Read from the phone*. Ask AI works on it with the phone's OpenRouter key, as on any
   saved copy without the PC.
5. When the bridge answers (at once after a paste while connected, else at the next sync), the phone uploads each phone-only
   copy (`POST /api/reader/phone-copy`, the bridge token, `capabilities.readerPhoneCopy`). The phone copy then takes the PC
   document's id and stays on the phone, pinned. A failed upload stays phone-only and is tried again by the next sync; an
   unreachable bridge ends the run quietly; a bridge older than 2026-12-19 is not asked.

Plain text works too: select the article text in any app, copy, Paste article. At least 80 characters (`PASTE_MIN_TEXT_CHARS`):
a clipboard holding a word, a code or a password is not saved. A link alone is refused with *This is only a link*: the phone
cannot fetch a page (`docs/reader-no-pc.md` 1.1).

**The clipboard format, version 1** (`CLIP_MAGIC`, `CLIP_VERSION`):

```
HUDDESK1
{"url":"https://news.example.com/2026/lanterns","title":"Lanterns on the Harbour","len":48213}
<!DOCTYPE html><html>... the cleaned page, as it is, to the end ...
```

- Line 1: exactly `HUDDESK1`. A higher digit is refused with *update HUD Desk* (no guessing).
- Line 2: one JSON object. `url`: the page's https address without its fragment (no user name or password, at most 8,192
  characters). `title`: the page's title. `len`: the HTML's length in UTF-16 code units. A clipboard whose HTML is more than
  64 characters shorter than `len` was cut, and is refused with *Copy the page again*.
- Line 3 to the end: the page's HTML with scripts (JSON-LD kept: Readability reads the title and byline from it), styles,
  frames, media and pictures removed, as the Send bookmark does (pictures too here: the Reader keeps none, and an inline
  `data:` picture can be larger than the article).
- Size: at most 300,000 characters of HTML (`CLIP_MAX_HTML_CHARS`). Android passes the clipboard through a 1 MB Binder
  buffer and stores strings as UTF-16, so this keeps a copy well under it. A larger page is cut to its `<article>`,
  `<main>` or `[role=main]` element (with the title and the JSON-LD); an article still larger is refused on the page
  (*This page is too big to copy*).

**The bookmark** (`COPY_BOOKMARK_SOURCE`, `copyBookmarkCode`): one line of printable ASCII, no `%` and no `#` (a bookmark
URL is percent-decoded before it runs, and Chrome may read `#` as a fragment), its page notes in the app's language. Kept as
source text, not a function's `toString()`, because the app bundle is minified. Its setup is in the *Add without the PC*
card: the code, *Copy code*, and three steps (bookmark any page, edit it: name *Save to HUD Desk*, the code as URL; on an
article, type the name in the address bar and choose it). The card works with no pairing and no PC.

**The upload: dedupe, place and bookmarks** (`addPhoneCopy`). The bridge takes `{ phoneId, kind, title, text, url?, addedAt,
position, opened, bookmarks: [{ offset }] }` and finds, in this order: the document made from the same `phoneId` (a retry
after a lost answer: idempotent); a link with the same address (or the address a short link landed on); a document made
from a phone copy with the same text (SHA-256 of the normalised text, kept as `phoneHash`). Found: its own text stays,
unless it has none (a failed fetch or a paywall teaser), which the phone's text then fills. The phone's place is taken when
the PC copy was never opened; the phone's bookmarks are added (same offsets skipped, offsets moved in proportion when the two
texts differ in length). Not found: a new ready document, engine `browser` (`[Web|Chrome]`) for a page and `plain` for
text. On the phone (`OfflineStore.adoptPhoneCopy`): the copy moves to the PC id with the PC's place and bookmark list; the
queue entries of the old id leave (they went up with the upload); when the PC id was already on the phone, that copy stays,
pinned, and the phone-only one goes. Never two copies.

**The tier switch** (Eugene, 2026-12-19: "Tier undecided (free vs HUD Desk+): put the feature behind ONE named switch").
`READER_PHONE_SAVE_TIER` in `app/src/reader-paste.ts`, `'free'` by default: every build offers the *Add without the PC* card. To make
it a HUD Desk+ feature, set it to `'plus'`: then only the HUD Desk+ build (`vite --mode plus`, `__PLUS_BUILD__`, the
supporters' beta) shows the card; the free build hides it and its empty-Reader hint, and uploads nothing new. One line, no
payment UI. Demo mode never offers it (demo data is not kept).

**Privacy.** Nothing leaves the phone until the PC library takes the copy over the user's own bridge. Android's clipboard is
shared: a keyboard's clipboard history (Gboard) can keep the copied text, and Android 13 and later show a note when an app
reads the clipboard. The card says the first in one line.

**Not tested on a device** (2026-12-19): Chrome for Android's handling of the bookmark (whether a bookmark from the address
bar counts as a tap for `writeText`), and whether the Even app's WebView grants `navigator.clipboard.readText()`. The paste
box is the fallback for the second. Device check, 5 steps:

1. Open HUD Desk > Reader > *Add without the PC* > *Save a web article* > *Add the Save to HUD Desk bookmark to Chrome (once)* > *Copy code*.
2. In Chrome on the phone, bookmark any page, edit the bookmark: name `Save to HUD Desk`, URL = the pasted code; save.
3. Open a news article; type `Save to HUD Desk` in the address bar and pick the bookmark. Note which message shows (Copied,
   or Tap here; then tap it).
4. Turn on airplane mode, open HUD Desk > Reader > *Paste article*. Note whether it saves at once or opens the paste box
   (then long-press, Paste, Save). The glasses' Reader list shows the article with `[Web|On phone]`; open it and turn pages.
5. Turn airplane mode off with the PC bridge running; wait for the sync (or Settings > Reader > Offline reading > *Sync
   now*). The PC's Reader lists the article once (`[Web|Chrome]`), and Settings no longer counts it as saved on this phone
   only.

### Open a file without the PC (2026-12-19)

Eugene, 2026-12-19 (added to the same worker, approved): "Open a PDF from the phone", no PC. The *Add without the PC* card
has **Open a file** in its own block, *Open a PDF from this phone*, below the web-article block (`app/src/reader-file-phone.ts`, the button in `app/src/phone-paste.ts`).

- **The picker.** A plain `<input type="file">` (accept `.pdf,.txt,.md,.markdown,.html,.htm` and their types). Whether the
  Even app's WebView opens a file picker for a plugin page is **not known**: no phone has run it (the older *Choose file*
  upload button has the same open question). A plugin cannot receive a file from Android's share sheet (the Even Hub SDK
  has no share target or deep link, `docs/reader-no-pc.md` 1.2). Where the WebView opens nothing, the tap does nothing and
  the card's note says so.
- **PDF.** pdf.js (`pdfjs-dist` 6.5.438, the bridge's version) is loaded only when a PDF is opened
  (`app/src/reader-pdf-load.ts`, a dynamic import): the build puts it in its own chunk (`pdf-*.js`, 500 KB, 153 KB gzip) and
  the worker file as an asset (`pdf.worker.min-*.mjs`, 1.3 MB); the app's start bundle does not contain it (checked in the
  build output and by `tests/reader-paste.test.mjs`). The `.ehpk` grows by about 1.8 MB. The text layer is read with the
  SAME code as the bridge (`app/src/reader-pdf-core.mjs`, split out of `bridge/reader-pdf.mjs`): lines, paragraphs, headings
  by font size, list markers, page numbers dropped, each page's start offset (Go to page, Find show the page). Contents: the
  PDF's outline where it has one, else the headings. The status row says *Text layer (local)*. A PDF with no text layer (a
  scan) is refused: *This PDF has no text layer; open it with the PC for OCR*. A password-protected PDF is refused. Not
  bundled: pdf.js's CMaps, so a CJK PDF with CID fonts may come out empty or garbled on the phone (the bridge has them).
- **Text, Markdown, HTML.** UTF-8 (else Windows-1252), as the bridge decodes. HTML goes through Readability like a pasted
  page and is saved as text (no address).
- **Size cap.** 20 MB (`PHONE_FILE_MAX_BYTES`), checked before the file is read.
- **Saved** like Paste article: a phone-only copy, kept, under Clipped (`[PDF|On phone]`). A PDF also keeps its original bytes on
  the phone (`file:<id>`, base64, counted in the space used) until the PC takes it. The same file again is the same copy.
- **Upload.** A phone PDF goes up as the PDF itself (`POST /api/reader/upload`, when the bridge offers `readerFiles`): the PC
  converts it with its own engines (Marker, OCR) and keeps the file; the bridge answers the same bytes with the same
  document, so a retry makes no second copy. The phone copy takes the PC id and keeps its text until the sync sees the PC's
  (a different length makes it fetch again); its place and bookmarks move to the PC id in the queue and the next sync sends
  them (the place with its text length, so the PC scales it; a bookmark waits while the PC still converts). The original
  leaves the phone then. A bridge without the upload route gets the text through `phone-copy` instead.

Device check (5 steps): 1. In Chrome on the phone, open an article > Share > Print > Save as PDF > save to Downloads.
2. Open HUD Desk > Reader > *Add without the PC* > *Open a PDF from this phone* > **Open a file**. Note whether a picker opens (if nothing opens, stop: the
WebView refuses file picking). 3. Pick the PDF; the card says *Reading page n of m*, then *Saved on this phone*. 4. On the
glasses, open it from Clipped (`[PDF|On phone]`): pages, *Contents*, *Go to page*. 5. Open a scanned PDF (a photo of a page
saved as PDF): the card says it has no text layer.

## Privacy

What leaves the PC, and when:

| Step | Goes to | When |
|---|---|---|
| Fetching a link | the web site (it sees the PC's address, as a browser visit would) | each link you add |
| Wayback lookup | archive.org: the link's address; then the snapshot is fetched from web.archive.org | only when the page fails or is a stub |
| Save to Wayback | web.archive.org: the whole link, gift codes and tokens included; the capture is **public** | only when you confirm it for that document |
| PDF from Chat or Email, upload | nowhere new: Beeper on this PC and your mailbox to your bridge, or your phone to your bridge | when you open one in the Reader or choose a file |
| Send to HUD Desk | from your phone's Chrome to your bridge only: the page you are on (its address and its DOM without scripts) | each time you tap the bookmark |
| Fetch through the PC's Chrome | the listed site opens in your desktop Chrome profile. The extension sends the visible page's address and cleaned DOM to your bridge | for each eligible shared or pasted link |
| Android share sheet | from your phone to your bridge only: the link and the share's title; then the bridge fetches the link as a pasted one | each time you share to HUD Desk |
| Desktop Chrome extension | from your computer's Chrome to your bridge only: the page's address and its DOM without scripts, or a link | each time you click it, use its menu or its shortcut |
| Claude conversion | Anthropic, through your Claude Code login and the cloud proxy (above): the PDF copy | only when you pick Claude for that document, or set *PDF conversion* to Claude (then each PDF added after that) |
| Codex conversion | OpenAI, through your Codex login and the cloud proxy: pictures of the pages (and anything its read-only commands read in the temporary folder) | only when you pick Codex for that document, or set *PDF conversion* to Codex (then each PDF added after that) |
| Marker, text layer, pasted text, folder files | nowhere: they stay on the PC | always |
| Glasses voice (local Whisper) | nowhere: stays on the PC | default; see [Local or cloud AI](local-cloud-ai.md) |
| Glasses voice (OpenRouter / Gemini) | the OpenRouter model or Google, through the cloud proxy: the recording | only when **Settings → Local or cloud AI → Voice to text** is a cloud choice |
| Picture Read (local Ollama) | nowhere: stays on the PC | default |
| Picture Read (OpenRouter / Claude / Codex / Gemini) | that provider, through the cloud proxy: the picture | only when **Settings → Local or cloud AI → Picture reading** is a cloud choice |
| Cantonese Messaging voice notes | nowhere: FunASR on the PC | always (local only in this release) |
| Library folders (2026-12-05) | nowhere from HUD Desk: folders are listed and files read on the PC; an online-only file is downloaded by its own sync client (OneDrive, Dropbox, Google Drive) from your account when it is opened | when you open such a file |
| Reading without the PC (2026-12-07) | nowhere: documents and News articles saved on the phone stay in the Even app's storage on the phone | always; *Clear phone copy* removes them |


Bridge logs carry document ids, kinds, engines, times, HTTP status codes and short reasons; never a
title, text, bookmark label, Find query, link or file path. One exception (2026-11-30): a page sent from the browser logs its
host (and its original's host for a snapshot), never the path's query or any text. Library warnings from pdf.js and the CLIs' own output are not logged.
Local or cloud AI logs `task=`, `choice=`, `duration=` and, for a failure, `reason=` with a fixed code only (no audio, text,
pictures or provider text).

## Limits

- Files 50 MB (a larger folder file shows as failed, *file over 50 MB*; a larger library file is refused when opened);
  pasted text 2 MB; web pages 10 MB of HTML.
- EPUB archives may contain up to 10,000 entries and declare up to 100 MiB inflated in total,
  with 16 MiB per entry and 16 Mi UTF-16 units of converted chapter text. Navigation metadata keeps
  up to 4,000 contents entries and 8,000 internal links. A document can have 100 bookmarks.
- Library folders (2026-12-05): 20 folders; per browse request the first 2,000 names of one folder and 32 folder steps;
  an online-only file is waited for up to 10 minutes.
- Timeouts: link fetch 120 s, article extraction 60 s, text layer 5 min, Marker 10 min, Claude and
  Codex 15 min.
- The list pages 8 documents, newest added first.
- Pictures and external links are omitted from the reading layout.

## Sharing: a document, the glasses picture, the mail signature (2026-12-01)

Eugene chose sharing without a server (TODOS.md 'Sharing, chosen by Eugene'): the user picks what leaves the
phone, through the phone's own share sheet, a copy, or a file on the PC. Nothing is uploaded by HUD Desk.

- **A Reader document** (phone, Home > Reader > Documents): a share icon on the title line opens a panel in
  the row: *Add the HUD Desk line at the end* (on by default; the phone remembers it,
  `phone-share-footer`), **Share…**, **Save on the PC**, **Close**. The shared text is Markdown: `# title`
  (unless the text starts with it), `Source: <url>` for a web article (`GET /api/reader/doc` answers `url`
  for link documents), the text, then `---` and *Converted on Even G2 with HUD Desk · https://huddesk.ai/*
  when the line is on. A document over 100,000 characters goes as a `.md` file where the WebView shares files.
- **What the WebView offers is unverified** (the Even app's Android WebView), so every path is detected and
  falls back in order: the share sheet (`navigator.share`, `canShare` first), then a copy
  (`navigator.clipboard.writeText`, then the copy command), then the text shown in a box to copy by hand.
  Where there is no share sheet the button reads **Copy text**. Settings > Help > Diagnostics shows one line:
  `Sharing: Web Share text yes, files no; clipboard text yes, picture no; copy command yes. Last (document):
  copied (Clipboard API).` Eugene's first try tells which path his phone takes.
- **Save on the PC**: the bridge writes `<title>.md` (or the picture as `.png`) to the export folder with the
  exclusive flag (an existing file is never overwritten: `Title (2).md`), and the phone shows the full path
  with Copy. The folder: the phone's choice (Settings > Reader: *Save on the PC puts files in:*, Copy, Change
  folder, Use the default; saved as `.local/reader/exports.json`), else `reader.exportFolder`, else
  *HUD Desk exports* next to the Reader folder (made on the first save). It is **never the Reader folder or
  a folder inside it** (the Reader imports every .md/.txt/.pdf there, depth 10): refused before anything is
  made, and checked again before every write (a Reader folder moved over it later is refused, 409). The
  path passes the Reader folder's checks (`validateReaderFolder`: no system, program, profile, AppData, dot
  or repo folders, no links or junctions). The log line has the size, never the title.
- **The glasses picture** (Home, the share icon on *On your glasses*): `app/src/glasses-shot.ts` draws the
  strip's copy of the screen (`glasses-mirror.ts drawMirror`: pixel fonts and pictures exact, native text
  in a similar font) at 1152 x 576 (each glasses pixel 2 x 2), as see-through green over the strip's scene
  (Settings > Glasses preview) under its scrim, with a *[>_] HUD Desk* mark in the bottom-right corner. The
  sheet shows the picture, one line *This screen may show private mail, chats or session text.* when the
  glasses' module is Coding, Email, Messaging or AI Chat. A Markets page whose source is Bloomberg or Twelve
  Data shows its own line instead (*Market data on this picture is licensed to you; check your data provider's
  terms before you share it.*); Demo data shows none. Then only what works on this phone (2026-12-02:
  Eugene found that a long-press on the picture does nothing in the Even WebView, and the Even Hub SDK has no
  share, save or open-URL call): **Share…** (`navigator.share({ files })`, only where `canShare` says the
  WebView shares files), **Send to a chat** (where the bridge has Messaging), **Copy picture** (only where
  `navigator.clipboard.write` and `ClipboardItem.supports('image/png')` exist), and **Save on the PC**. A
  button the WebView refuses all the same is taken away, with the reason in the status line.
- **The mail signature** (Settings > Email accounts: *Sign mail written on the glasses*, off by default):
  *Sent from my glasses with HUD Desk* (nine languages) is put into the body when a mail draft goes to
  review (Ctrl+Enter or a tap), so the review screen and the phone's text box show it before sending;
  nothing is added after the review. Once per draft: taken out by hand, it stays out. Never on a Coding or
  Messaging reply.
- **Glasses long-press menu: no Share row.** A web page may open the share sheet or write the clipboard only
  right after a tap on that page, so a glasses gesture cannot do either; Save on the PC from the glasses
  would add a ninth row to a menu near its limit for little use. The menu has **Send to a chat…** instead
  (below), which needs neither.

## Send to a chat (2026-12-02)

Eugene, on beta 1.0.153: "I was hoping that from the g2's context menu, I would be able to share the article to
the messaging module so you can share directly to friends." A Reader document (glasses and phone) and the glasses
picture (phone) go to one Messaging chat through Beeper. Offered when the bridge says `chatShare` and Messaging is
a module.

- **What goes** (`bridge/reader.mjs shareSource`, `GET /api/reader/share?id=` answers `{ title, url? , file? }`
  without the bytes): a web article sends its title and its original link (a page sent from an archive snapshot
  keeps the original as its link; the snapshot only when the original is not https). Any other document sends its
  title with its original file attached: the PDF (the folder file, read through the intake's checks, or the stored
  copy), else the document's Markdown as `<title>.md`. The HUD Desk line follows the share panel's remembered
  switch (`phone-share-footer`, on by default) and is part of the reviewed text; nothing is added after the review.
  The phone never uploads a document: the bridge reads the file from the library when the send runs.
- **A web article's text (2026-12-02, task share-article-text).** Eugene on 1.0.154: "Shared a article but it only
  send the article link. Where is the text?" (a paywalled article read from an archive copy: the link alone is
  useless to the receiver). The message is now the title, the link, a blank line, the article's text and the HUD
  Desk line. Beeper parses the text as Markdown and converts it per network, so the text is Markdown limited to
  what the networks render (`app/src/chat-article.mjs`, shared by the bridge, the app and the demo): a heading
  becomes a bold line (the title heading is dropped: the message starts with the title), a link `words
  (address)`, a picture is dropped, a table one line per row (cells joined with ` · `); bold, italic, lists,
  quotes and code stay. Each chat's cap comes with the chat list (`shareLimit`, UTF-8 bytes; docs/chat.md). A
  message over the cap goes as the title, the link, *The full text is attached as a file.*, the HUD Desk line, and
  the article as `<title>.txt` (`text/plain`, no marks: a phone opens it with its own text viewer; a `.md` needs a
  Markdown app on Android); never as several messages. `GET /api/reader/share` adds `body` (the text as sent) and
  `textFile` (name, type, size); `POST /api/chat/share` takes `attach: true` for the `.txt`. The phone and the
  glasses build the message with the same function (`chatShareMessage`), and the bridge refuses a text over the
  chat's cap, so the review, the send and the cap cannot disagree. Review: the phone shows the whole message in a
  scrolling box; the glasses page (which cannot show 6,000 characters) shows *To:*, the title, the link, the
  first lines of the text (about 200 bytes), *… + 2,870 more characters of article text*, and the HUD Desk line;
  over the cap the short message and *Attached: <title>.txt (<size>)*. The review shows the Markdown marks that
  Beeper turns into formatting (`**bold**`). A bridge before this change sends no `body`: the app then sends the
  title and the link as before.
- **Glasses:** a document's long-press menu has **Send to a chat…** (before Delete). It opens the Messaging list
  as a picker: the same rows, menu font, Filter by Network (the same saved filter; Done comes back to the picker)
  and paging, under its own row 0 (`[Send to a chat]` and the range), which the cursor skips. A read-only chat
  shows *Read-only chat* in the range's place. A click on a chat opens the review page: *To: <chat> [network]*, the
  message as it goes, and *Attached: <file> (<size>)*; native text on the voice reply's page, or the menu font on
  a pixel page with the instruction in the status row. A click sends once (one send id per review page; clicks
  and double-clicks while it is sent are ignored); the document comes back with *Sent* in its status row. A
  refusal shows the reason and a click tries again with the same send id; *delivery uncertain* (Beeper did not
  answer) offers no retry. A double-click cancels back to the document, from the picker or the review page.
- **Phone:** the document share panel and the picture sheet have **Send to a chat**: a search box over the recent
  chats (every network, newest first, 40 at a time with *More chats*; the Chats card's rows), then the same
  review with **Send**, **Other chat** and **Cancel**. The picture goes as an image with no text.
- **Bridge:** `POST /api/chat/share` and `POST /api/chat/share-image` (docs/chat.md: routes, the two Beeper
  allowlist shapes, once per `sendId` for 10 minutes). No title, text, file name or chat name is logged.
- **Not verified:** a real send through Beeper (the tests use a stub Beeper; Eugene's first send is the real
  check), how each network shows Beeper's rich text from the article's Markdown (a single line break kept as a
  line break, as 1.0.154's title and link lines were), whether Beeper's chat list carries per-chat caps, how
  WhatsApp and the other networks show a Markdown or text file and a caption, and whether the Even WebView
  takes a picture on its clipboard (Copy picture appears only where it says it can).

## Configuration

`bridge/config.local.json` on the bridge PC (all optional; the Reader is on by default):

```json
{
  "reader": {
    "enabled": true,
    "folder": "D:\\Reader",
    "markerPath": "<marker venv>\\Scripts\\marker_single.exe",
    "claude": true,
    "codex": true,
    "claudeModel": "sonnet",
    "codexModel": "gpt-5.4",
    "cloudProxy": "http://127.0.0.1:18889",
    "scanSeconds": 60,
    "exportFolder": "D:\\HUD Desk exports"
  }
}
```

- `enabled: false` turns the Reader off (no `reader` module, routes answer 404).
- `folder`: an absolute path; `false` turns folder intake off; a relative path is refused (folder
  intake off, one log line). A folder saved from the phone takes precedence over this value.
- `markerPath`: absolute path to `marker_single` (Windows: the `.exe` in Marker's Python
  environment).
- `claude` / `codex`: `false` hides that engine. They use the CLI found for Coding, including a
  `localAgents.claude.command` / `localAgents.codex.command` override. `claudeModel` /
  `codexModel` pick a model (letters, digits, `.`, `:`, `-`, `_`).
- `cloudProxy` (2026-11-30): the proxy for Claude and Codex runs, an http(s) URL; `false` = direct.
  Absent: the proxy in Claude Code's `settings.json` `env` block (see *Cloud conversions through the
  proxy*).
- `exportFolder` (2026-12-01): where 'Save on the PC' writes (see *Sharing*); an absolute path, never the
  Reader folder or a folder inside it. Absent: 'HUD Desk exports' next to the Reader folder. A folder saved
  from the phone takes precedence.
- Folder intake starts with the bridge (`npm start`, the scheduled task). Changing the phone's
  folder setting switches intake while the bridge is running. Changes to the `reader` config block
  take effect on restart.

## Bridge API

The contract shared by the bridge and the app (2026-11-30). All routes sit behind the bridge token
and the private-host gate, like `/api/chat/*` and `/api/mail/*`. Errors answer
`{ ok: false, error: '<reason>' }` with the HTTP status.

- `GET /api/capabilities` (existing): `modules` includes `'reader'` when the Reader is on;
  `readerEngines: { text: true, marker, claude, codex }` (marker: a configured Marker whose
  `--help` ran; it reads false until that check finishes after a bridge start);
  `readerArchive: true` when the bridge has `refetch` and `archive` (2026-11-30; an older bridge
  sends no such field and the app offers neither action); `readerPage: true` when the bridge takes
  pages from the 'Send to HUD Desk' bookmark (2026-11-30; the phone card's section shows then);
  `readerLink: true` (2026-12-04) when the bridge has `POST /api/reader/link`, the share target under
  `/share/` and the `setup` field below (the phone shows the share and extension parts then);
  `readerDelete: true` when the bridge has `POST /api/reader/delete` (2026-11-30; an older bridge:
  the app's Delete uses Remove);
  `readerFiles: true` when the bridge takes PDFs from Chat and Email and uploads (2026-11-30);
  `readerPdfEngines: ['local', 'text', 'ask', ('claude'), ('codex')]` (2026-11-30): the *PDF conversion*
  settings this bridge takes now (Claude and Codex while their CLI is found). Its presence means the
  settings routes and the `waiting` status exist; an older bridge sends none and the app offers no
  setting;
  `readerCloudProxy: { proxy: 'host:port' | null, from, invalid? }` (2026-11-30): the proxy Claude and
  Codex runs go through (never credentials).
- `GET /api/reader/list?page=N` (N from 0) -> `{ ok: true, items: ReaderItem[], hasMore, total, unread }`,
  8 items a page, newest added first.
  `ReaderItem = { id, title, kind: 'article'|'pdf'|'text'|'markdown'|'epub', source: 'link'|'text'|'folder'|'chat'|'mail'|'upload',
  addedAt (ms), status: 'ready'|'converting'|'failed'|'waiting', engine: 'readability'|'archive'|'browser'|'text'|'marker'|'claude'|'codex'|'plain'|null,
  opened, position, length, error?, convertingWith?, versions?, partial? }`. `position` and `length` count characters of the Markdown text
  (JavaScript string length). `waiting` (2026-11-30): a PDF not converted until the user picks an
  engine (the setting `ask`, or a cloud setting without its CLI, or an interrupted cloud run); `error`
  may say why. `convertingWith` (2026-11-30): while a PDF converts, the engine running it (`marker` also
  while Marker may still fall back to the text layer). `versions` (2026-11-30): how many documents
  share this one's source, itself included, when more than one. `partial: true` (2026-12-04): a failed link
  that kept the start of its article (a paywall teaser; "Paywalled links").
- `GET /api/reader/doc?id=ID` -> `{ ok: true, id, title, text, engine, position, kind, structure? }`; 404 for an
  unknown id; 409 `{ ok: false, error: 'converting' }` while converting. A failed document answers
  with whatever text it has (a paywall teaser, or `''`); a waiting one with `''` (an older app shows an
  empty document). If it has text, `structure` includes `pages: number[]` (zero-based UTF-16 start
  offsets for each physical page in order, or `[]`), `contents: { title, level, offset }[]` (level starts
  at one) and `links: { title?, offset, target }[]` (source and destination offsets). PDF structure has
  `contentsSource` of `outline`, `printed` or `headings`. An older bridge
  does not include `structure`.
- `GET /api/reader/find?id=ID&q=WORDS&page=0&size=8` -> `{ ok: true, items: [{ offset, snippet, page?, section? }], hasMore, total, totalExact? }`.
  Search takes 1–100 UTF-16 units, returns up to 40 results per response and caps the retained matches
  at 100. `page` on a result is its one-based physical PDF page. A document uses `section` when no
  physical starts exist and a nearby heading is available. 400 for invalid input, 404 for an unknown
  document and 409 while it is converting.
- `GET /api/reader/bookmarks?id=ID` -> `{ ok: true, items: [{ id, offset, label }] }`.
  `POST /api/reader/bookmarks` takes `{ id, action: 'add', offset }` or `{ id, action: 'delete', bookmark }`.
  Both return the updated list. An add at a saved offset or a delete of an absent bookmark is
  idempotent. 400 for an invalid action, offset or more than 100 bookmarks, 404 for an unknown
  document, 409 when the document has no readable text or is converting, 500 if the save fails.
- `POST /api/reader/add` `{ url }` or `{ text, title? }` -> `{ ok: true, id }` at once; 400 for a
  non-https URL, an empty text or text over 2 MB. The same link again returns the same id.
- `POST /api/reader/position` `{ id, position }` -> `{ ok: true }`; sets `opened`; clamped to the length.
- `POST /api/reader/convert` `{ id, engine: 'text'|'marker'|'claude'|'codex' }` -> `{ ok: true, status: 'converting', id }`;
  PDFs only (400 otherwise); 409 `engine not available`; 409 `converting` while that document is
  already converting. A PDF that has text: `id` is a NEW version's (2026-11-30); the old one keeps its
  text. A PDF with no text (waiting, failed): converted in place, `id` is its own; a failure leaves it
  `failed` with the reason. Bridges before 2026-11-30 answer without `id` and convert in place.
- `GET /api/reader/settings` returns `{ ok: true, pdfEngine, options, cloudProxy, folder, accepted }`.
  `folder` contains `path` (null when disabled), `exists`, `watching`, `fileCount`, `source`
  (`config`, `phone` or `default`) and `suggestions` (absolute paths). `accepted` contains
  `.pdf`, `.txt`, `.md`, `.markdown` and `.epub`.
- `POST /api/reader/settings` with `{ folder, create? }` validates the path, saves it in
  `.local/reader/settings.json` and switches the watcher. If validation fails, HTTP 400 carries
  `error` and `folderIssue` for the inline phone message. The file count updates as the scan runs.
- `POST /api/reader/settings` with `{ pdfEngine }` changes conversion for newly added PDFs. It
  returns the same settings response. HTTP 409 `engine not available` means the requested Claude
  or Codex CLI is unavailable. Either settings update can return HTTP 500 `setting not saved`.
- `POST /api/reader/refetch` `{ id }` -> `{ ok: true, status: 'converting' }` at once (2026-11-30):
  fetches the link again (the site, then an existing Wayback snapshot). Link documents only (400
  `links only`); 409 `converting` while it converts; 404 for an unknown id. On failure the old text
  stays: a ready document stays `ready` with the new `error`, a failed one stays `failed`.
- `POST /api/reader/archive` `{ id }` -> `{ ok: true, status: 'converting' }` at once (2026-11-30):
  Save Page Now, then the capture (see "Fetch again and Save to Wayback"). Same 400/404/409 as
  refetch. Publishes the link: the app sends it only after the user confirms. Failure reasons:
  `address refused: public https sites only`, `Wayback could not save it (HTTP <code>)`,
  `no Wayback copy yet, try Fetch again later`, `Wayback saved a page with no article text`.
- `GET /api/reader/bookmarklet?origin=<bridge origin>` -> `{ ok: true, origin, code }` (2026-11-30):
  the 'Send to HUD Desk' bookmark for that origin (the one the app reaches: https with no path, or
  http on this PC; its host must pass the private-host gate, else 400 `bad origin`), with the
  add-only key (made on first use) and its messages in the request's `lang`.
  `POST /api/reader/bookmarklet` `{ origin }`: the same with a **new** key; older bookmarks stop.
  Both answer `setup` too (2026-12-04): `<origin>/share/#key=<key>`, the share target's setup address and
  the extension's setup code (see "Share from other apps and the desktop extension").
- `POST /api/reader/link` `{ url, title?, wait? }` (2026-12-04), **only** with the add-only key -> `{ ok: true,
  id, title, existing?, status: 'ready'|'partial'|'failed'|'pending', reason? }`: at once (`pending`), or with
  `wait: true` when that link's fetch ends (at most 15 s). `{ check: true }` -> `{ ok: true, check: true }`
  (the extension's key check). Refusals and limits in "Share from other apps and the desktop extension".
- `GET /share/...` (2026-12-04): the Android share target's pages, no key or token (they hold none),
  behind the private-host gate; 404 when the Reader is off.
- `POST /api/reader/page` `{ url, title?, html }` (2026-11-30), **only** with the add-only key as
  `Authorization: Bearer <key>` (the bridge token gets 401) -> `{ ok: true, id, title }` once the
  page is in the library. CORS from any origin (the request's Origin is allowed), Private Network
  Access preflight answered. 400 `https pages only`, `not a URL`, `empty page`, `bad title`,
  `bad request`; 401 `unauthorized`; 409 `converting` (that document is converting); 413
  `page over 5 MB` (HTML over 5 MB, body over 8 MB); 422 `no article text on the page`.
- `POST /api/reader/page-form` (form fields `key, url, title, html, lang`, urlencoded, body up to
  20 MB): the same for the CSP fallback; answers an HTML page (added, or the reason) with the same
  status codes, and 415 for another content type.
- `GET /api/reader/item?id=ID` -> `{ ok: true, item: ReaderItem }`; 404 for an unknown id (2026-11-30).
- `POST /api/reader/upload?name=<file name>`, body: the file's bytes (`application/octet-stream`, up to
  50 MB) -> `{ ok: true, id, status, title, existing? }` (2026-11-30). PDF (by its bytes), `.txt`,
  `.md`, `.markdown`, `.epub`; 400 for unsupported formats, a bad or DRM-protected EPUB, `not a PDF`, `empty file`; 413
  `file over 50 MB`; 415 for another content type. The same bytes again: the existing document
  (`existing: true`).
- `POST /api/chat/pdf` `{ chatId, messageId, file }` and `POST /api/mail/pdf`
  `{ account, messageId, partId }` (2026-11-30; with the Chat and Email routes, same token and gate,
  errors in their module's shape `{ error }`) -> `{ ok: true, id, status, title, existing? }`: the
  attachment in the Reader (source 'chat' / 'mail'); the same attachment again answers with its
  document without a download. 404 when the message has no such PDF; 400 `not a PDF`.
- `POST /api/reader/delete` `{ id }` -> `{ ok: true }` (2026-11-30, a new route; the app calls it for
  Delete): the document leaves the library (record, text; the stored PDF only with the last version
  that uses it); a folder document's file goes to the Recycle Bin first, only when it is the last
  document made from that file. 404 `not found`; 400 `not a file in the Reader folder` (a link, `..` or a
  path outside the folder); 409 `the Reader folder is not available`, `the file cannot be read`;
  500 `could not move the file to the Recycle Bin (<exception>)`, `the file is still in the Reader
  folder`; 501 `no Recycle Bin on this system`. On an error the document stays. A conversion still
  running for it writes nothing afterwards.
- `POST /api/reader/remove` `{ id }` -> `{ ok: true }`: kept unchanged for an older app (hides the
  document; never touches a folder file).
- Save on the PC (2026-12-01; `capabilities.readerExport: true`; `bridge/reader-export.mjs`):
  - `GET /api/reader/exports` -> `{ ok: true, folder: { path, source: 'phone'|'config'|'default', exists } }`.
  - `POST /api/reader/exports` `{ folder: <absolute path> | null, create?: boolean }` -> the same answer;
    `null` goes back to the configured or default folder. 400 with `folderIssue`: the Reader folder's keys,
    and `reader` for the Reader folder or a folder inside it (refused before anything is made).
  - `POST /api/reader/export` `{ name, text }` -> `{ ok: true, path, name, folder }`: `<name>.md` (UTF-8),
    created exclusively (`name (2).md` when taken). 400 `empty text`, `bad name`; 413 `text over 4 MB`;
    409 `export folder: <reason>` with `folderIssue` when the folder fails its checks at write time.
  - `POST /api/reader/export-image?name=<name>`, body: a PNG (`application/octet-stream`, up to 8 MB) ->
    the same answer with `<name>.png`. 415 for another content type or bytes that are not a PNG; 413
    `image over 8 MB`.
- `GET /api/reader/doc` answers `url` too for a link document (2026-12-01; the shared copy's source line).
- Library folders (2026-12-05; `capabilities.readerLibrary: true`; `bridge/reader-library.mjs`):
  - `GET /api/reader/library[?suggestions=0]` -> `{ ok: true, roots: [{ id, label, path, available, client? }],
    suggestions: [{ kind: 'documents'|'desktop'|'cloud', path, name, client?, added }], max: 20 }`. `client`: 'OneDrive',
    'Dropbox' or 'Google Drive'. `suggestions=0` (the glasses): no suggestions (nothing is detected).
  - `POST /api/reader/library` `{ add: { path, label? } }` | `{ remove: id }` | `{ rename: { id, label } }` -> the same
    answer. 400 with `folderIssue` (the Reader folder's keys) for a refused path; 409 `already added` (`folderIssue:
    'duplicate'`), `at most 20 folders` (`'limit'`); 404 `unknown folder`; 400 `bad label`; 500 `setting not saved`.
  - `GET /api/reader/browse?root=<id>&path=<relative>&page=<n>&sort=name|modified[&size=1..40]` -> `{ ok: true,
    root: { id, label }, path, name, parent: '<relative>'|null, sort, page, size, items, total, folders, files, hasMore,
    truncated? }`; `items`: `{ name, type: 'folder', modifiedAt }` or `{ name, type: 'file', kind, size, modifiedAt,
    online?, doc?: { id, status, engine, opened, position, length, openedAt? } }`. `path`: '' or names joined with '/'
    (no '.', '..', hidden or `~$` step, no '\', at most 32 steps); files: `.pdf`, `.epub`, `.txt`, `.md`, `.markdown`. 400 `bad path`, `bad sort`, `bad page`, `bad size`,
    `not a folder`, `not inside the folder` (a link or junction on the way); 404 `unknown folder`, `not found`; 409
    `folder not available`, `not readable`. Page 0 lists the folder again; later pages reuse that listing for 15 s.
  - `POST /api/reader/open` `{ root, path }` -> `{ ok: true, id, status, title, kind, existing?, downloading?,
    upgrading? }` within about 2.5 s. 400 `not a file`, `PDF, text, Markdown or EPUB files only`, `not inside the folder`;
    413 `file over 50 MB`; the browse route's 404/409.
  - `GET /api/reader/recent?page=<n>[&size=1..40]` -> `{ ok: true, items: ReaderItem[], hasMore, total, size }`: the
    library documents, last opened or read first.
  - `ReaderItem` gains `source: 'library'`, `openedAt` (library documents), `upgrading` (the engine replacing a library
    PDF's text layer in the background) and `downloading` (while converting: the sync client's name, or '').
  - `POST /api/reader/position` takes `length` (optional): the length of the text the position was read in; when the
    document's text has another length now, the position is moved in proportion. A library document's `openedAt` is
    set by each save.
- News feeds (2026-12-07; `capabilities.readerNews`: the number of feeds set, a number whenever the routes exist;
  `bridge/reader-news.mjs`):
  - `GET /api/reader/news` -> `{ ok: true, preload, unread, feeds: [{ id, name, url, kind, preset?, onlyReadable, refreshedAt, items,
    ready, unread, subscriber, failed, fetching, error, chrome?, chromeGranted?, summary, preloadMode, access, allowance?, meter?, teaserPaused?, site? }], presets: [{ id, name, site, kind, paper, paywall, mode, access }], canAddFreePapers, canMoveFeeds }`.
    Each feed's `unread` counts ready, unopened headlines. The overview's `unread` is the sum across Feed and Metered.
    `access`: `subscription`|`metered`|`free-stories`|`free`. `meter` (metered only): `{ used, total?, source: 'site'|'count', seenAt?, exhausted? }`.
    `summary: true`: no readable article in the feed (the list shows summary rows). `kind` is `rss` or `page`. `chrome: false`:
    the articles' site is not on the Chrome list.
  - `POST /api/reader/news/settings` `{ add: { preset } }` (any preset id above) | `{ add: { url, name?, kind?: 'rss'|'page' } }` | `{ edit: { id, url } }` | `{ addFreePapers: true }` | `{ retry: id }` | `{ remove: id }` | `{ move: { id, direction: 'up'|'down' } }` |
    `{ preload: 0..20 }` | `{ onlyReadable: { id, value } }` | `{ preloadMode: { id, value } }` | `{ access: { id, value } }` |
    `{ allowance: { id, value: 1..100|null } }` -> the same answer. 400 `https feed address only`, `unknown
    preset`, `address refused: public https sites only`, `at most 30 feeds`, `preload 0 to 20`, `allowance 1 to 100`, `unknown setting`; 404
    `not found`; 409 `feed already added`; 500 `setting not saved`.
  - `POST /api/reader/settings` with `{ addBrowserSite: domain }` appends one domain through the same validation and 40-site limit
    as the full list. Chrome's poll response advertises `acceptsGrants`. Supporting extensions report their grants for
    configured domains using `{ action: 'grants', profileId, sites }`. Reports stay in bridge memory and expire with the
    browser freshness window.
  - `GET /api/reader/news/list?feed=<id>&page=<n>[&size=1..40]` -> `{ ok: true, feed: { id, name }, items: [{ key, title,
    state: 'ready'|'fetching'|'failed'|'partial'|'subscriber'|'new', publishedAt?, id? }], hasMore, total, refreshedAt,
    error?, viewApplied? }`. The default keeps the feed's order. Optional `sort=unread|newest` and `filter=unread|ready`
    run before pagination and the response includes `viewApplied: true`. The app can apply the same view to the
    bounded feed listing from an older bridge. Items that left the feed and, with 'Only articles I can read',
    subscriber-only items are omitted. `id` identifies the Reader document (`GET /api/reader/item`, `/doc`, the position routes).
  - `POST /api/reader/news/open` `{ feed, item }` -> `{ ok: true, id, state }`: the headline's document; one with none, or a
    failed one, is fetched now (ahead of the preload). 404 `not found`.
  - `POST /api/reader/news/preview` `{ feed, item, label }` -> `{ ok: true, id }`: the feed's description as a short text
    document titled `<label>: <title>` (`label`: the interface language's 'Preview').
  - A News document is a link record with `news: <feed id>`: `GET /api/reader/list`, `/search` and the unread count leave it
    out; delete works on it. `POST /api/reader/add` or `/link` with the same address takes it into the list.

## Status (2026-11-30)

- Built: `bridge/reader.mjs` (library, routes, queues), `bridge/reader-folder.mjs`,
  `bridge/reader-markdown.mjs`, `bridge/reader-pdf.mjs`, `bridge/reader-worker.mjs`,
  `bridge/reader-engines.mjs`; `fetchPublic` in `bridge/remote-image.mjs`; wired in
  `bridge/server.mjs`.
- Tested with synthetic data only (`tests/reader-*.test.mjs`): routes and contract shapes, folder
  add/change/delete/links/retry, article extraction from a local fixture, the Wayback fallback and
  address refusal with stubbed fetches, the text layer of generated PDFs, and the engine choice with
  stub Marker, Claude and Codex executables that record their arguments.
- Real Marker run on a synthetic PDF (above). The real Claude and Codex CLIs were **not** run on a
  document. macOS paths (folder default, process-group kill) are written but not run on a Mac.
- Needs: a bridge restart (Eugene's approval) and, for Marker, `reader.markerPath` in
  `bridge/config.local.json`; the app part for the glasses and phone screens.
- 2026-11-30 Fetch again and Save to Wayback (bridge and app): tested with stubbed fetches only
  (`tests/reader-archive.test.mjs`); no real Save Page Now request was sent by the worker (it would
  publish the link). The bridge part needs a bridge restart.
- 2026-11-30 Send to HUD Desk (bridge and app): tested with synthetic data (`tests/reader-page.test.mjs`,
  `tests/reader-send.test.mjs`, the phone deps in `tests/ui.test.mjs`) and in Chrome on this PC with
  localhost pages (above). Needs a bridge restart; then, on the phone: the Reader card's 'Send pages
  from Chrome' section, Copy code, a Chrome bookmark with that code as its URL.
- 2026-12-04 Share from other apps (Android) and the desktop Chrome extension: tested with synthetic data
  and in a headless Chrome on this PC (see that section). Needs a bridge restart for `/api/reader/link`,
  `/share/` and the `setup` field (until then the phone shows the bookmark part only); then Eugene's
  check on his phone (install, share from an app) and in his desktop Chrome (load unpacked, options,
  send).
- 2026-12-04 Paywalled links (worker paywall-share): tested with synthetic data (`tests/reader-paywall.test.mjs`:
  the signals, the rule, archive first then partial, short links, the waited link answer and the key check;
  `tests/send-core.test.mjs` share payload shapes; `tests/share-app.test.mjs` and `tests/extension.test.mjs` the
  messages; `tests/reader-module.test.mjs` and `tests/ui-languages.test.mjs` the marker and its widths). One real
  Bloomberg page was fetched to read its markup (above). Needs a bridge restart for the bridge part (until then
  the bridge answers without `status` and the share page and the extension say what they said before), and the
  extension's Reload. Not checked on his phone or with a real paywalled share.
- 2026-11-30 Delete (Yes/No, synced) and open on the glasses from the phone: tested with synthetic
  data (`tests/reader-delete.test.mjs` with the Recycle Bin stubbed, plus one real PowerShell run on a
  path that does not exist, which touches nothing; `tests/reader-card.test.mjs`; `tests/ui.test.mjs`).
  Needs a bridge restart for `/api/reader/delete` (until then the app's Delete uses Remove).
- 2026-11-30 PDF conversion setting and engine labels (bridge and app): tested with stub Marker, Claude
  and Codex executables (`tests/reader-pdf-engine.test.mjs`: each setting on a new upload, Chat PDF and
  folder PDF; Ask's waiting state and the pick; cloud only for PDFs added after the change; a missing
  CLI; an interrupted cloud run after a restart; the HTTP contract), the glasses flows in
  `tests/ui.test.mjs`, the phone in `tests/reader-card.test.mjs`, the widths in
  `tests/ui-languages.test.mjs`. The real Claude and Codex CLIs were not run. Needs a bridge restart
  (until then the app shows the labels but no setting and no waiting state: it waits for
  `readerPdfEngines`).
- 2026-11-30 Versions and the cloud proxy (bridge and app): `tests/reader-versions.test.mjs` (a version
  per convert, shared stored PDF, Delete of one version, the Recycle Bin with the last, a folder file
  that goes and comes back, the newest version for an attachment), `tests/reader-proxy.test.mjs`
  (resolution from config / Claude Code settings / none, the child environment of both engines, the
  reachability check with local listeners, refusal, capability), app flows in `tests/ui.test.mjs` and
  `tests/reader-card.test.mjs`. No real Claude or Codex run, no real proxy used. Needs a bridge restart.
- 2026-12-05 Library folders (worker reader-browse): tested with temporary folders next to the checkout and stub
  engines (`tests/reader-library.test.mjs`: roots and the refusal rules, browse paging, sorting, depth, links not
  followed, a path outside the root refused, open once and reuse, a changed file converted again with the place kept,
  the text layer then Marker with the place kept, an online-only file's download notice and retry, the wait's end,
  Delete leaving the file, a cut-off conversion), the rows and the phone card (`tests/reader-browse.test.mjs`) and the
  glasses screens (`tests/ui.test.mjs` 'Library: ...'). Not run against a real sync client, on macOS, in the Even
  WebView or on a G2. Needs a bridge restart (until then the app shows no Browse row: it waits for `readerLibrary`).
- 2026-11-30 PDFs from Chat and Email, files from the phone: tested with stubbed Beeper and Gmail
  (`tests/reader-files.test.mjs`), the glasses flows in `tests/ui.test.mjs`, the phone button in
  `tests/reader-card.test.mjs`; no real chat, mail or attachment was read. Needs a bridge restart
  (until then the app offers none of the three: it waits for `readerFiles`).
