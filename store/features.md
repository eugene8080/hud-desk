# HUD Desk features (paste source for Even Hub)

Formerly Orca Glass (renamed 2026-11-27; the plugin ID stays com.eugene8080.orcaglass).

Updated: 2026-12-11. Current beta: **1.0.300**. Public: **1.0.233** (Even Hub `ls` 2026-12-11: Published, channel public; GitHub release v1.0.233). Contest entry: Daily Utility, Routines, version 1.0.233.

Open this file when you update a release in Even Hub:

- **Description** (Store listing > Description > Edit): paste the block under "Paste: store
  description". Portal limit 2,000 characters. `store/description.txt` holds the same text; a test
  (`tests/store-features.test.mjs`) fails if the two differ or the block is over the limit.
  Category: Productivity (Eugene, 2026-11-30; was AI). The editor's other fields: Tags (5 at most:
  claude, codex, email, chat, message since 2026-12-02; before: orca, claude, codex, email, chat).
  Purpose (Eugene, 2026-12-02): "this is just a description to get them excited"; the website
  (https://eugene8080.github.io/hud-desk/) carries the full feature list, so the description sells and
  links there instead of listing every feature.
- **Other languages:** the listing has one description and one tagline; the Even Hub description
  editor has no language choice (Eugene in the portal, 2026-11-30). The translated descriptions and
  taglines made that day were deleted at his request (they are in git at 33f23ba). Only the review
  release notes are asked for per language: section "Paste: review release notes", one per
  `supported_languages` entry in app/app.json (a test checks it).
- **Changelog** (the build's release note): paste the block under "Paste: what's new". Limit 500
  characters (`npm run beta:update` refuses longer text).

Rule for every agent: each beta release updates this file in the release commit: the feature list,
"Paste: what's new", and the description block when a listed feature changed. See `CLAUDE.md`,
"Release policy".

## Feature list (beta 1.0.89)

### All modules

- Row 0 of every module list shows the module as a button ([Coding], [Email {388}]), the title
  "HUD Desk <version>" in the centre and the page's range on the right. A click on the button opens the module
  strip: row 0 then lists every module the bridge offers in the phone bar's order (Coding, Email, Messaging,
  Reader, AI Chat, Markets) with the one on screen in brackets; swipe to another and click to switch to it, or
  click the same one or double-click to close the strip. Names are shortened only where a language's full names
  do not fit the row. Tab still steps to the next module.
  The app reopens in the last module. A module opened before shows its last rows at once and
  refreshes in place.
- Phone page (in the Even app): a bar pinned to the foot of every page with an icon for each module (Coding,
  Email, Messaging, Reader, AI Chat, Markets; those the bridge offers) and a gear for Settings. No names are
  drawn; a long press names the button, and the page on screen is a filled pill behind its icon. A module button shows that module's
  cards and switches the glasses to it, linked both ways with row 0; Settings changes nothing on the
  glasses. The connection to the PC is the first card in Settings; the app opens there while the phone is
  not paired, and Settings carries a red dot while the PC is not connected. Coding's Filters, Email's
  Mailbox and Reader's Add to Reader cards collapse (closed by default, remembered on the phone).
- The phone's 'On your glasses' preview controls the glasses in every module, as the ring does: tap = click,
  double-tap = back, swipe up or down = the ring's swipes (the cursor, or the page on a text page), swipe left or
  right = whole pages (the next or previous module while the module strip is open). A tap on a list row moves the
  cursor to that row, then opens it, in native text and every pixel font; a tap on the top row opens the module
  strip. Hold = the long-press menu: an app cannot open the glasses' own long-press popup, so the phone shows the
  same actions as a list on the glasses (Ctrl+, on a keyboard). Where a hold talks (a Coding, Messaging or
  AI Chat conversation, the Email label search) a hold on the preview talks until the finger lifts. A double-tap on a
  module list does nothing (the phone never closes the app). A ripple, a held ring, a row flash or an arrow shows
  each gesture; the hint under the preview reads 'Tap, double-tap, hold or swipe here to control your glasses'.
  The page does not scroll, zoom or select on the preview; it scrolls everywhere else.
- Reader shared by every module: nine text rows, whole-page swipes with `Pg X/Y` in the status row,
  hanging indents on wrapped lines, one Font list (Native ~10x27; single-pixel proportional pixel
  fonts that wrap by pixel width like Native text: Galmuri14, Helvetica 17 and Cronyx 17, and on
  trial since 1.0.105 Sony 8x16 (monospace), MS Sans Serif 20, Roboto 8x19 (Roboto Mono ExtraLight),
  Ark Pixel 16, Galmuri11 and Helvetica 14, and since 1.0.106 Blex 8x19 (IBM Plex Mono ExtraLight,
  strokes drawn 1 px); then the monospace pixel fonts UW ttyp0 8x15, Misc Fixed 7x14, Departure
  7x14, Misc Fixed 6x13, Terminus 6x12, GohuFont 6x11, Scientifica 5x11; Compare fonts screen,
  where every monospace font's name ends in 'mono'), App
  Brightness 15 down to 1. Both lists wrap at the ends.
- With a pixel font, the user's turns sit on a dim background so they stand out. The reader's
  long-press menu's Background row opens Compare backgrounds, where you choose: Halo On/Off, None,
  Dim replies (the default: no background, the other side's text dimmer; Email shows None), Ink
  5/16, 1/4 and 1/8, Lines 1/6 and 1/8 (dotted), Dots 1/6, 1/8 and 1/16, Tube 1/4, 1/8 and 1/2,
  1px frame, and two terminal-style marks that light nothing behind the letters: Left bar (a quote
  bar in place of the '/') and Underline. The patterns light their pixels at the dimmest grey the
  glasses show, so since 1.0.114 each lights half as many pixels as before to look dimmer.
  Halo (on by default, 2 px) keeps the background dark next to every letter. Font and Background open their comparison
  pages directly: swipe moves the '>' mark, click uses it (on the Halo row: toggles it), double-click
  goes back unchanged. Compare fonts lists Native text first, then the pixel fonts large to small
  on two pages (Native stays at the top of both), every font name starting at Native's left edge
  and every sample sentence in one column. Markdown tables line up in every pixel font (padded
  to the pixel in the proportional ones). A table wider than the page is fitted (1.0.131): cells
  wrap inside their columns, then tighter separators, and with too many columns each row becomes
  'Header: value' lines; in every reader (Reader, Email, Chat, Coding) and every font. The keys page, Usage and Compare backgrounds draw in a
  monospace font (UW ttyp0 8x15 or smaller) when the reader uses a proportional one. Native text is labelled with its measured size,
  ~10x27: letters about 10 px wide on average (proportional, 4-17 px), lines 27 px apart.
- Images: [Photo N] in Chat; [Image N: name] in a mail where the picture appears, including pictures a
  newsletter links to (fetched from the sender's server only when opened, https and public addresses
  only; tracking pixels, icons and ad servers skipped); [Image N] where a picture was pasted
  into a Claude or Codex session. A click on the page opens its first picture. A click cycles the
  views: Original Picture (whole; a chart or screenshot in four flat tones, a photo as thin bright outlines over a
  dot pattern, as G2oom draws its scenes; a mostly white picture in negative), Zoom (at least twice
  the size, in sections; a tall screenshot fills the width), AI Readout (the selected picture-reading engine describes it as text: chart values, screen text, or
  what a photo shows; its pages have no divider and "AI Readout 1/2" in the caption box) and AI
  Labels (when Ollama vision is selected: the local AI reads every printed line of a chart,
  infographic or screenshot (title, legend, ticks, notes, source) and HUD Desk draws it back where it
  was printed, in Scientifica 5x11 with a 1 px dark halo, over the picture with its own tiny text
  cleared; positions come from the picture's own pixels, lines the AI misread or that match no
  printed text are left as printed; tick labels that would collide are thinned; a photo the AI
  finds no text in skips it; charts only before 1.0.101). A picture is read in the background from
  the moment it opens (AI Readout first, then AI Labels, one model call at a time), so both are
  usually ready when clicked; leaving the picture or the viewer stops that reading. Swipe moves through sections or text pages, then pictures; n toggles negative; a caption
  shows the view and position; double-click goes back.
  Tube 1/2 draws CRT scanlines on every third pixel row across the whole screen, over a half-lit
  band behind your turns; Tube 1/4 and 1/8 scan your turns only, over a quarter- and eighth-lit band.
  The 1px frame puts consecutive messages of yours in one frame.
  Native text has no background option in the SDK.
- Keeps loading with the phone screen off.
- Row 0 of every module list (1.0.124): the module and its unread count in braces on the left ('[Email {388}]',
  '[Coding {4}]'; no count when nothing is unread), 'HUD Desk <version>' centred, and the items on this
  page with the total on the right ('1-8 of 593', numbers in the menu language's format). Email's total
  is the threads of the last 30 days (the window the list pages through), Chat's all chats once Beeper's
  list is read; while counting or with an older bridge, '1-8 of many' (1.0.126). Coding counts only the
  sessions the Sessions setting shows.
- List font (1.0.120): the module lists (Coding, Email, Chat, Reader) and their pickers can use any
  reader font instead of Native text, chosen with 'Font: <name>' at the end of every list's
  long-press menu (Compare fonts), or 'Menu font' on the phone's Settings card beside 'Reader font'
  (1.0.124); separate from the reader's font, Native by default. More rows fit
  (Native 10, Terminus 6x12 22, Scientifica 5x11 24 rows). Since 1.0.135 every module fills them:
  Coding 7/19/21, Messaging 8/20/22, Reader 8/21/23, Email 8/20/22 (7/19/21 with a mailbox switch),
  AI Chat 8/20/22 items a page in Native/Terminus/Scientifica (the bridge serves 1-40). A cursor move
  redraws one picture tile (two across the middle), so it is slower than Native text (simulator
  about 11 ms against 3 ms; on G2 estimated about 2x); the busy dot steps every second in pixel lists.
- Menus in English, 简体中文, 繁體中文, Français, Deutsch, Italiano, 日本語, 한국어 and Español, the
  languages of Even's own app (1.0.118). The phone's Settings > Language starts with Automatic
  (follows the phone's language); a saved English or Japanese stays. Chat days and Usage times
  follow the language. Every language but English is the agent's translation, pending native
  review; bridge messages and voice input stay English. Chinese (Traditional and Simplified),
  Japanese and Korean draw in every pixel font from one shared 12x12 table (Fusion Pixel 12: Hong Kong
  Traditional forms, GB2312 Simplified and the 2,350 common Hangul syllables; Korean and
  Simplified since 1.0.117).
- Phone Settings > Local or cloud AI (1.0.200) chooses where voice to text, picture reading (AI Readout)
  and PDF conversion run. Voice uses Whisper on the PC's CPU (default) or GPU (a larger model, placed on
  the PC by hand; no in-app download yet), OpenRouter or Gemini; picture reading: Ollama vision (default),
  OpenRouter, Claude, Codex or Gemini (Gemini last in each row since 2026-12-06); PDF conversion: the Reader setting; Cantonese voice notes stay local (FunASR).
  Cloud rows use the engine's model from AI Chat (OpenRouter only when its catalog lists audio or image input)
  and go through the cloud proxy. Prefer local / Prefer cloud / Mixed, a GPU status line. No silent fallback:
  a failed cloud call shows an error. Bridge version 1.0.200.
- Bridge on Windows; macOS bridge scripts exist but are not verified on a real Mac.

### Coding (Orca and Hermes agents)

- Sessions: All / Orca Panes / Unattached (1.0.121; named Orca / Outside Orca until 2026-12-01), the
  first row of Filter by Agent and Filter by Workspace and a three-way control on the phone's Filters
  card: Orca Panes = Orca terminals and chats; Unattached = plain Claude Code / Codex sessions found on
  the PC and Hermes. The Coding list, its count and the agent/workspace choices follow it. On the
  glasses the row shows all three with brackets on the current one: 'Sessions: All [Orca Panes]
  Unattached' (zh/ja/ko 'independent': 独立 / 獨立 / 독립). Filter by Agent's first agent row is
  'All agents', including Hermes. The named choices begin with Claude and Codex and end with
  Hermes Agent when offered.
- Sessions from Claude, Codex, Cursor, OpenCode, OpenCode 2, Pi, OpenClaude and Hermes Agent
  (bots, sessions, scheduled jobs), with repo, worktree and agent labels ('[orca-glass/phone-lists/
  Claude]' for a session in a child worktree, Orca or not) and the model name. Long saved
  transcripts (over 64 MiB, e.g. with many pasted pictures) show their latest messages.
- Filter by Agent and Filter by Workspace (multi-select), on the glasses and the phone page.
  All agents lists Orca workspaces followed by Hermes Bots, Sessions and Scheduled jobs.
- Read marks as in Email and Chat (1.0.95): '/' unread, '-' read, the moving dot while working.
  Orca sessions use Orca's own unread flag (its bell); other sessions turn '/' on new output since
  they were last opened on the glasses. Opening marks a session read on the glasses only: Orca's
  bell stays until the session is viewed in Orca (its CLI clears unread per worktree only).
- Reader opens at the start of the latest reply; swipe down on the last page to refresh. Status row
  shows working or waiting, the model, a spinner and the response timer. Markdown tables line up in
  small fonts.
- Hold for a full-screen voice page with your selected transcription engine. Release to review, click to
  send, double-click to cancel. Local Whisper has silence detection.
- Numbered choices: click opens the current question's choices; answer single-select Hermes
  clarify questions.
- Usage for Codex, Claude and Cursor with reset times in Computer, Phone or Absolute mode (the phone's
  Usage card: refresh left of its fold arrow).
- Slash commands with a Bluetooth keyboard: '/' lists the session's commands on the glasses (see
  Bluetooth keyboard).

### Email (Gmail; only when the bridge has a mail set-up)

- Opening a thread marks it read in Gmail. With a Bluetooth keyboard: compose, reply, reply all and
  forward (plain text; a forward leaves out attachments), archive, delete (to Trash), mark unread or
  read, star, and undo (z) for a minute. Drafts show on the glasses; the bridge sends each draft once.
- Threads newest first, eight a page (seven with two mailboxes), sender and subject, time today or date, `/` for unread
  and `-` for read in the gutter, unread count on row 0. While a page loads, a moving dot shows
  Email is working (Loading email…, then Loading more… until the page is complete).
- Several Gmail accounts, one on screen at a time. With two or more, the row under row 0 shows the
  mailbox address and a click switches to the next one; the phone page has a choice per address.
  Each mailbox keeps its own label picks. A newly added mailbox starts with its Inbox.
- Filter by Label on the glasses and the phone page (shared picks): the labels of the mailbox on
  screen with unread counts, several at once. Gmail API accounts also offer available categories
  after Inbox (Primary, Promotions, Social, Updates, Forums). Type to search on the phone or hold
  to search by voice on the glasses. Labels must match every word. Double-click clears the search.
- Threads read oldest to newest and open at the top of the newest message, which starts its own page
  (a one-message mail opens on page 1); quoted reply history is
  removed and hard-wrapped plain text is reflowed to the glasses' width.
- Mail routes answer only over the private Tailscale address, never through the public tunnel.

### Messaging (Beeper; only when the bridge has a Beeper set-up; named Chat before 1.0.134)

- Chats from the networks Beeper Desktop connects (WhatsApp, Signal, Telegram, ...), eight a page,
  most recent first, `/` unread and `-` read, unread chats counted on row 0. Each row as in WhatsApp
  Desktop (1.0.113): the unread count after the name, then the time today, Yesterday, the weekday up
  to a week back, else the date, with the chat app: `Riverly{3} [22:17|WhatsApp]`, in the phone's time zone (1.0.115).
- Filter by Network on the glasses and the phone page (shared picks). On the glasses, All networks
  while on turns every network off; with none or some on it turns them all on (1.0.116).
- Reader opens on the newest message: pages fill back from it, so the last page is full and the short
  page is the oldest (1.0.98); a newest message longer than a page starts its own page; your messages start `/ `, others `> ` with the sender, with
  no blank row between messages and line breaks kept.
- Voice notes and other media show as tags (`[Voice 0:12]`, `[Photo]`, ...). A click transcribes
  the voice notes on the page on screen, on the PC (FunASR SenseVoice, auto-detecting Mandarin,
  Cantonese, English, Japanese and Korean, with HK Traditional conversion for Chinese). 'Transcribe
  voice notes' in the long-press menu transcribes untranscribed voice notes across all pages
  (newest first, up to 24).
- A click on a page does one thing, in this order: transcribes its untranscribed voice notes; else
  opens its photo; else opens its https link in the Reader (several: a 'Which link?' picker). 'Open
  link in Reader' in the long-press menu does the same for the page's link, or the conversation's
  when the page has none. The status row shows what a click will do, progress while transcribing or
  translating, or any failure reason.
- Translate: Off / `<language>` (reader menu picker and phone selector, off by default) translates
  messages and voice transcripts into any of the app's nine languages in brackets using a local
  Ollama model (older bridges offer English only).
- Each of these is offered only when the bridge PC has its engine: without FunASR and ffmpeg a
  click does not transcribe; without Ollama and the model, Translate is hidden.
- Voice reply as in Coding: hold, release to review, click to send, double-click to cancel. A send
  is never repeated automatically. Opening an unread chat marks it read in Beeper.

### Reader (documents; on unless bridge/config.local.json has reader.enabled false)

- Add documents by pasting a link or text on the phone page (Add to Reader, below Documents), or by dropping PDF, .txt
  and .md files in the PC folder the bridge watches (default Documents\HUD Desk Reader; reader.folder
  overrides). The bridge never writes there; Delete moves a folder file to the Recycle Bin (1.0.127).
- Web pages keep only the article (Mozilla Readability; an article behind a sign-up box is read with the box
  removed, 1.0.205); a paywalled or missing page falls back to a
  Wayback Machine copy when there is one. 'Fetch again' (glasses menu and phone card) retries a link;
  'Save to Wayback…' asks the Wayback Machine to capture a failed link, after a confirmation page
  (it publishes the link, gift codes included); a failed link opens on its reason and these two
  choices (1.0.123). archive.today is not used: it shows automated clients a CAPTCHA.
- PDF conversion setting (1.0.132; phone Settings, and 'PDFs: <setting>' in the glasses menu): Local
  (Marker, else the PDF's own text; the default, free), PDF text only, Ask each time, Claude, Codex
  (cloud, through the PC's login, counting against that plan; only for PDFs added after the choice).
  Every PDF says what converted it: 'Marker (local)', 'Text layer (local)', 'Claude (cloud)',
  'Codex (cloud)', or 'Waiting for a choice'. One 'Convert…' row opens a choice page (local first,
  the cursor on a local engine); the same page answers 'Ask each time'.
- 1.0.133: the Reader list shows the method: '[PDF|Marker|09:04]' in pixel Menu fonts, '[PDF|Marker]'
  in Native (no room for the time). Converting again adds a new version next to the old one instead of
  replacing it (versions share the source PDF; Delete takes one version; a folder file goes to the
  Recycle Bin only with the last). Claude and Codex conversions go through the proxy set for the
  bridge (reader.cloudProxy, else the proxy in Claude Code's settings), checked before each run; when
  it does not answer, the PDF waits ('proxy not reachable') and is never sent directly.
- On the glasses, press Del on a document or its list row to open the Yes/No screen (No first).
  Holding on the document or row, or choosing Delete from the long-press menu, opens the same screen.
  On the phone, swipe a row left to reveal a red trash icon. Swipe far enough or fling left to hide
  the row on both screens. Undo above the module bar brings it back within five seconds. The bridge
  deletes when that time runs out, when another row is swiped away, or when the phone app is hidden
  or closed. A folder file goes to the Recycle Bin with its last version. Tap a title to open it on
  the glasses. The Reader list and phone card refresh every 20 s (3 s while converting) and on Refresh.
- PDFs from Chat and Email (1.0.128): a PDF attachment shows as '[PDF: name.pdf]'; 'Open PDF in
  Reader' in the long-press menu (a picker when the page has several) downloads it read-only from
  Beeper or the mailbox, converts it and opens it in the Reader; a repeat opens the same document.
  Email and Chat list rows with a PDF show ' *PDF*' after the name and unread count (1.0.129;
  '*PDF*' since 1.0.130): 'Sam Lee{3} *PDF*'.
  The phone's Reader card has 'Choose file' (PDF, .txt, .md, up to 50 MB) where the Even app allows a
  file picker.
- Links from Messaging: an https link in any chat (a forwarded article, a gift link with its code)
  opens in the Reader from the glasses: 'Open link in Reader' in the long-press menu, or a click on a
  page with no photo or voice note to transcribe. Several get a picker, newest nine, each row the
  site and then its path. The PC fetches it as a pasted link ('Converting…', then the article; a
  listed site through the PC's Chrome). Double-click returns to the chat page it came from; the
  article stays in the Reader. A PDF from Chat or Email returns to its chat or mail the same way.
- Send to HUD Desk (1.0.125): a bookmark in the phone's Chrome (code and steps on the phone's Reader
  card, 'Send pages from Chrome') sends the page being shown to the Reader, where the bridge keeps the
  article: a gift-link page, a page behind a check the user passed, an archive.today or Wayback snapshot
  (stored under the original article's URL). It uses its own add-only key ('New key' replaces it);
  when a site's security settings block it, a new tab adds it, or the user is told to paste the text.
- PDFs: Marker when the PC has it, else the PDF's own text layer (pdf.js); a scanned PDF without
  Marker says so. Per document, on request and after a confirmation page: Claude or Codex through the
  user's own CLI login on the PC (read-only), which sends that PDF to Anthropic or OpenAI.
- Eight documents a page, newest first, `/` unread and `-` opened, `[kind|when]` on the right. A
  document opens where it was left, in any font. The long-press menu can convert it with another engine.

### AI Chat (1.0.134)

- 'Ask AI…' in the long-press menu of a Reader document, an Email thread and a Messaging conversation;
  the AI Chat module (fifth on row 0) lists every AI chat (from an item, or standalone via 'New chat').
- Press Del on a chat row or in an open chat for the Yes/No confirmation. On the phone's Recent
  chats card, swipe left to delete with the same five-second Undo as Reader. If the chat is open
  on the glasses when deletion succeeds, the glasses go back to the AI Chat list.
- Engines picked per chat on the glasses, local first: Local (Ollama), Claude, Codex, Cursor, OpenRouter (the
  user's API key), then Google's two at the bottom: Antigravity (Gemini through a personal Google login) and Gemini
  (the user's API key); keys entered on the phone or in a key file
  on the PC; models preset on the phone's AI chat card. Since 1.0.136: read-only web search and fetch
  (Claude WebSearch/WebFetch, Codex live web search, Gemini Google Search, Antigravity Google Search, Cursor web, OpenRouter web
  plugin at extra cost, Local via Ollama's hosted web search with an Ollama API key); no shell, files or
  sending. A new chat uses general instructions; a chat about an item uses its text as the main source.
  A failed turn shows the engine and the reason ('AI chat failed'). Codex defaults to 'auto'. Stored
  keys show as twelve dots with their source (phone or PC file), Replace and Remove. A chat opens on
  the page where the latest answer begins, and moves there once when a new answer arrives (1.0.137).
  A refused turn names the limit (1.0.138): Gemini's quota (free tier, per minute/day, model, limit,
  billing needed, web search quota, retry delay) and OpenRouter's out-of-credits vs rate limit.
  Every engine's model is a dropdown on the phone with 'Other…' for any id (1.0.139): Claude aliases,
  Codex 'auto' plus its local cache (models the account rejected are marked), Cursor's loaded list,
  OpenRouter's recommended chat models checked against its public catalog with prices and a search
  (cached a day, through the proxy), Ollama's and Gemini's lists. Antigravity starts with Auto and shows
  the signed-in account's available models.
  A Web search switch per engine on the phone (1.0.140, on by default). When Gemini or OpenRouter
  refuses the web search part for quota or credits, the turn is retried once without it and the
  answer says so ('no web: search quota used up'); 'quota used up (plan or billing)' and 'model busy'
  are told apart. 1.0.141: the phone's AI Chat card is one section per provider (name on the left; model,
  Web search, its Load button, notes and its API key on the right). Gemini's list shows Google's published
  per-token prices (aistudio.google.com/docs/pricing, as of 2026-11-30, with the dated price changes) and
  hides retired, superseded preview and media/embedding models; Search grounding's price is shown once.
  1.0.142: when Ollama's hosted web search fails (no usage credits, key refused, busy, network), a Local
  chat answers once without web search and says why, instead of failing; the phone's Ollama section says
  web search uses ollama.com usage credits.
  1.0.143: the app package names no bridge address (empty network whitelist, no built-in default); each
  phone uses the address in its pairing code or the Bridge address field.
  1.0.145: Native text pages stay still on a page turn (a blank layer takes the swipe; each page fits a
  540 px row budget, table rows and line separators counted; one body write per turn).
  1.0.146: the phone page has its own design (D Lens, chosen in design/style-lab): one type scale, 44 px
  targets, segmented controls, HD Mono (IBM Plex Mono subset, OFL), Lens green accents, and a Light / Dark /
  System appearance setting (default System; dark when the WebView reports no preference).
  1.0.147: Demo mode is a switch that keeps the pairing (restored when it is turned off); the phone page matches
  the design: live 'On your glasses' strip over a scene (pixel fonts exact, native text approximate), module
  icons, green value chips, collapsible AI Chat providers, Email accounts, Messaging networks, Help, recent AI
  chats, 'Where is my code?' pairing help, and Reader document actions in one row.
  1.0.148: Demo mode keeps its own settings (the user's filters are never changed by the demo); a mailbox or
  label that no longer exists is dropped from the Email filter (bridge skips unknown ids; the app resets to
  Inbox with a note); the same pruning for Messaging networks and Coding filters.
  1.0.149: the phone's Reader card and Settings > Reader show the PC folder the Reader watches (copyable), the
  accepted types and file count, and change it (suggestions, any path, optional create; the bridge refuses
  roots, system, profile, AppData/Library, dot-folders, the repo and links); the glasses mirror lays out the
  right-hand column like the glasses.
  1.0.150: guided IMAP connect on the PC (npm run mail:connect -- --provider yahoo|aol|icloud|fastmail|imap:
  hidden app-password prompt, login and SMTP checks, private password file, config merge), a mailbox step in
  both setup scripts, an 'Add a mailbox' row on the phone's Email accounts card, Yahoo folder names handled.
  1.0.151: the phone page lists the rows of the glasses' current Coding, Email and Messaging page (same
  filter, page, order, marks and cursor row) and a tap opens that row on the glasses; Sessions, Usage,
  Mail, Labels, Chats and Networks cards collapse (remembered, open by default), and the phone can
  delete recent AI chats.
  1.0.152: Sessions filter named All / Orca Panes / Unattached and 'All agents' (glasses and phone, nine
  languages); session rows from a child worktree show '[repo/worktree/Agent]'; no radio bubble on list
  dividers in the phone's pickers; transcripts over 64 MiB show their latest messages instead of the
  terminal screen; the phone's glasses strip draws row 0's range.
  1.0.153: sharing without a server: a Reader document as Markdown through the phone's share sheet, copied,
  or saved on the PC ('HUD Desk exports' next to the Reader folder, never inside it), with an optional
  'Converted on Even G2 with HUD Desk' line (on by default); a picture of the glasses screen with a HUD Desk
  mark (warning on screens with mail, chats or session text); an optional 'Sent from my glasses with HUD
  Desk' mail signature (off by default, shown on the review screen).
  1.0.154: Send to a chat: from a Reader document's menu on the glasses, or the phone's document panel and
  glasses-picture sheet, pick a Messaging chat, review the exact message, send once (a web article sends its
  title and link; other documents attach the PDF or Markdown; the picture goes as an image); the picture
  sheet offers only what the phone supports (Share, Copy picture, Save on the PC).
  1.0.155: a web article sent to a chat carries its text after the title and link (headings bold,
  links as words and address, no pictures), up to each chat app's message length; a longer article
  goes as a .txt file with the title and link; the glasses review shows the first lines and how many
  characters follow, the phone review the whole message.
  1.0.156: sort choices, one saved setting for the glasses and the phone: Messaging 'Unread first' (on
  Filter by Network and the phone's Networks card; the bridge sorts before paging) and Coding 'Agent
  activity' (sessions waiting for you, then finished ones you have not read, then working ones, then the
  rest; on the long-press menu, Filter by Agent and the phone's Filters card).
  1.0.157: the phone's Menu font list names the native font 'Native ~10x27 (Fastest)': pixel fonts make
  the glasses menus slower.
  1.0.158: unread counts in braces on every module's top row ('[Messaging {4}]'); AI Chat rows show
  Coding's marks (moving dot while a reply is made, '/' finished and not opened, '-' read) and an
  unread count, read when opened; your own chat (WhatsApp 'Message yourself') shows your name with
  '(You)' instead of your number.
  1.0.159: AI Chat with Google Calendar: a per-chat Calendar switch (long-press) sends the next 30 days
  and the last 7 of the chosen calendars with each question ('[Calendar]' marks it); the AI can propose
  one event, which opens a review page (click adds it once, double-click cancels; the phone has Add /
  Cancel); only calendars you own take new events. Phone Settings > Calendars chooses the calendars,
  the default calendar and 'Calendar on in new AI chats'. One-time 'npm run calendar:connect' on the PC.
  1.0.160: the Bluetooth keyboard keeps the phone's screen on while keys arrive (until 10 minutes after
  the last key; Settings > Bluetooth keyboard switch, on by default; the hint shows wake lock, video or
  not available), and a Black screen for the pocket (touches ignored, hold 1 s to leave, keys still
  drive the glasses). A lock with the power button still stops the keys (Android's rule).
  1.0.161: Ctrl+F on every module list finds rows as you type, F3 / Shift+F3 next and previous; Enter
  searches the content (Gmail search of the whole mailbox, IMAP text search, Beeper message search, Reader
  documents, AI chats, Coding transcripts) under 'Search:' with the matched words in the last row; a
  result opens on its first match. Find marks every match on the page (pixel fonts: a lit box; native:
  '▷match◁'); the ? page names Shift+F3. Needs the updated bridge for Enter.
  1.0.162: the phone page has one bar at the bottom of every page (the modules, then Settings; Home /
  Settings left the header); 'Connected to your PC' is the first Settings card (the app opens on Settings
  when not paired; a red dot on Settings when offline); Filters, Mailbox and Add to Reader fold (closed by
  default, remembered; Add to Reader below Documents); Black screen beside the keyboard button; after an
  unlock 'Tap anywhere to reconnect the keyboard', and the first tap brings the keys back.
  1.0.163: the Bluetooth keyboard types into the draft the glasses show whatever page the phone shows (the
  phone switches to the draft's box; r, c, a, f work from Settings); Coding, Messaging and AI Chat have one
  reply draft in two views (a tap on the phone's reply box opens the glasses' reply page, every letter
  shows on both); '/' in a Coding session opens a picker of the agent's slash commands (Orca terminals
  running Claude Code or Codex: built-ins, your commands, skills, Codex prompts); the Usage refresh button
  sits left of its arrow; Settings lost its second Black screen button. Needs the updated bridge for '/'.
  1.0.164: Del on the Bluetooth keyboard deletes after a Yes/No screen (No selected) in AI Chat and Reader,
  sends an Email thread to Trash as '#' does ('z' undoes), and does nothing in Messaging and Coding. On the
  phone, Reader and AI Chat rows lose their trash buttons: swipe a row left to reveal a red trash area and
  delete it, with Undo for 5 seconds above the module bar (the delete is sent when the 5 s end, or at once
  if the page closes).
  1.0.165: when Google refuses Gemini for the PC's location (HTTP 400 FAILED_PRECONDITION), AI Chat says
  'Gemini: Google refuses this location' instead of 'Request rejected'; Google's own reason goes to the
  bridge log only. AI Chat's cloud engines take the proxy from the PC's AI route (PcSettings) first.
  1.0.166: Settings > Glasses preview shows Office, Cafe, Street and Dark as thumbnails with a live preview
  of the glasses under them; the scene pictures can be replaced by WebP, JPEG, PNG or SVG files, and
  `npm run scenes:check` measures each one and sets its dark tint (docs/scenes.md: 2:1, 1200x600); the PC
  setup installs the bridge's runtime packages only.
  1.0.167: the Office scene behind the phone's glasses preview is a new picture (a bright office by the
  sea, softened, 1200x600 WebP, 17.6 KB; dark tint 0.604).
  1.0.168: new Cafe (a café by a rainy window, 30 KB, tint 0.522) and Street (a busy city sidewalk, 34 KB,
  tint 0.546) pictures, softened like Office; all three scenes are now photo-style pictures.
  1.0.169: AI Chat engine Antigravity: Google's Gemini models through your own Google sign-in in the
  Antigravity CLI (`agy`, signed in once on the PC; personal Google accounts), no API key; each answer runs
  in an empty temporary folder with every tool denied except web search when the chat's web switch is on;
  Calendar works as with the other engines; up to 96,000 characters per turn. Needs the updated bridge.
  1.0.170: swipe the 'On your glasses' preview on a module page left for the next page and right for the
  previous one, as the keyboard's page keys do on whatever the glasses show (an arrow cue on the strip;
  'Swipe to turn pages' under it); the Dark scene is a dim neon street at night (13 KB).
  1.0.171: the same app as 1.0.170, uploaded with a 'new since 1.0.145' changelog for the public
  submission (the portal takes the build's own upload note as the public what's new).
  1.0.172: Settings shows the glasses' connection and battery (and 'in case' / 'not worn' when the
  glasses report it); live chat updates on the glasses slow to every 30 s while they are in the case,
  disconnected, or off the head after a worn reading in the same session (the phone's reply and Calendar
  controls keep their 1 s updates); leaving the glasses app or hiding the phone page clears a hold whose
  release was lost (a recording in progress is discarded, nothing is sent); Diagnostics keeps the SDK's
  reason when the glasses reject a page.
  1.0.173: no visible change in this package. When the paired bridge has `widget.enabled` on
  (docs/personal-build.md), the phone page stores the bridge's read-only widget key and the phone's time
  zone in the Even app's storage for HUD Desk Personal's Dashboard Widget; with it off (the default) the
  app makes no widget call. evenhub-cli 0.3.1 packs this package byte-identical to 0.2.0.
  1.0.174: faster start: the app requests the bridge's capabilities alongside its health check and
  fetches the Coding session list at startup only when Coding is the start module; the bridge answers
  capabilities from a cached AI engine list (refreshed in the background, warmed at bridge start) and runs
  its other checks together. Diagnostics' startup line adds the ms of each step (health, threads,
  capabilities, first page).
  1.0.175: the bridge reports its version (bridge/version.mjs); when it is older than the app knows (or
  sends none), phone Settings shows 'Bridge update available' with the command; `npm run bridge:update`
  fast-forwards a clean self-host clone, installs changed dependencies and restarts the bridge (Windows,
  macOS). A settings change while the bridge refreshes its AI engine list can no longer be replaced by
  the older list.
  1.0.176: Email caches stay warm on the bridge: a thread's preview is kept while Gmail's historyId is
  unchanged (before, every 2-minute reload dropped them all); an idle label or search answers at once from
  its kept list and reloads in the background; each account's lists and first Inbox previews load when the
  bridge starts; capabilities answers from kept probe results. Diagnostics keeps an 'Email open' line
  (total, bridge time and reads, glasses draw time). Bridge version 1.0.176.
  1.0.177: while a bridge update is available, a warning-colour dot on the phone's Settings button (the red
  bridge-down dot wins) and the Settings notice in the warning text colour; the button's accessible name says
  so. The bridge's Coding list starts the Orca listing and the running-session scan together and answers
  from kept results (at most a few seconds old) while one refresh runs. Bridge version 1.0.177.
  1.0.178: the same app as 1.0.177, uploaded with a 'new since 1.0.171' changelog for the public submission
  (the portal takes the build's own upload note as the public what's new). Bridge version stays 1.0.177.
  1.0.179: App Brightness renamed Extra dimming (glasses long-press menu after Background, with a titled
  picker Off, 1-14; phone Glasses display row with + for more dimming and a note that the glasses' own
  brightness is set in the Even app). Display only: the saved level and rendering are unchanged.
  1.0.180: the Extra dimming picker shows Off-7 and 8-14 in two columns on one page (a drawn check mark on the
  saved level); every module list's long-press menu (and Ctrl+,) has Extra dimming beside the font item;
  native module lists now take the dimming too (pixel-font lists already did).
  1.0.181: Send to HUD Desk from Android's share sheet (an installable share app the bridge serves under
  /share/; it sends the link, the bridge fetches it) and from a sideloaded desktop Chrome extension
  (extension/: toolbar button, Send page / Send link, Alt+Shift+H); both use the add-only key through POST
  /api/reader/link (public https addresses only). Phone Settings > Reader > Send to HUD Desk shows both.
  Bridge version 1.0.181.
  1.0.182: paywall teasers from a fetched link are recognised (schema.org isAccessibleForFree false without the
  paywalled part in the page, or a declared wordCount far above the text); the bridge tries an archive copy,
  else keeps the start marked Paywall ([Web|Paywall] on the glasses, a Paywall marker on the phone). The share
  app and the extension's Send this link wait up to 15 s for the result and say when only the start came
  through, with how to send the page instead. Extension 1.0.1 (Reload it in chrome://extensions). Bridge
  version 1.0.182.
  1.0.183: Fetch through the PC's Chrome: a domain list on the phone (empty by default); a shared or added link
  on a listed site becomes a job the desktop extension (1.0.2) claims within about 30 s, opens in an inactive
  tab limited to the listed sites, captures as the toolbar button does and sends to the Reader; no claim within
  90 s, no access or a failed capture falls back to the bridge's own fetch. The add-only key may list, claim and
  report these jobs only. Bridge version 1.0.183.
  1.0.184: several extension copies (Chrome profiles): polling lists each job's host, a copy claims only jobs for
  sites it holds a grant for, each copy once per job (at most eight); a teaser releases the job for another copy
  until the 90 s deadline, which keeps the longest teaser; the options page shows this copy's site grants.
  Extension 1.0.3. Bridge version 1.0.184.
  1.0.185: extension 1.0.4: declarativeNetRequest rule IDs are small free numbers instead of tabId * 2 (tab IDs
  near 2^31 in a long-running Chrome overflowed Chrome's limit, every capture failed); host grants other than the
  bridge and the listed sites are removed after Save, after the site list loads and on Remove the key; a failed
  job reports a specific code (no-host-access, navigation-blocked, load-timeout, login-or-challenge, rule-failed,
  script-failed, page-too-large, post-failed), logged by the bridge and shown on the options page. Bridge
  version 1.0.185.
  1.0.186: a Reader article's title is its visible headline (the article's h1, else og:title), not the page's
  SEO title or the share sheet's title, on the Chrome capture, the bookmark and the bridge's own fetch; adjacent
  duplicate blocks and repeated short intro blocks are dropped; extension 1.0.5 captures once the article is in
  the DOM within the job's deadline instead of failing when the tab returns to 'loading'. Bridge version 1.0.186.
  1.0.187: an answer given before a request body is in (413, 401) is written in full and the rest of the body
  discarded (bounded) before the connection closes, so clients see the answer instead of a reset; a folder scan
  asked for while one runs gets one more pass. Test suite: load-only failures replaced by order checks (0 of 20
  full runs failed, was 10 of 14). Bridge version 1.0.187.
  1.0.188: extension 1.0.6 reads the page's schema.org paywall markup in the fetch tab (the bridge's own rule,
  extension/lib/page-access.js) and holds the copy while a declared paywalled part is missing: until it fills,
  or 4 s of a complete, unchanged tab, or 3 s before the capture budget ends; pages without a declared paywall
  are copied as early as before. The bridge logs the claiming profile's anonymous tag and how the wait ended.
  Bridge version 1.0.188.
  1.0.189: extension 1.0.7 keeps a WebSocket to the bridge (key in the first message, never in the URL; per-key
  and total connection caps; 'job available' notices only, no URLs) and claims a job on the notice, with the
  30-second alarm as fallback; it takes queued jobs back to back (up to 20 per pass) and blocks images, media
  and fonts in the fetch tab only. The bridge logs queued-to-claimed and claimed-to-page times and the wake
  source per job. Bridge version 1.0.189.
  1.0.190: extension 1.0.8 holds a background job's copy while the article region shows a visible element whose
  whole text is a loading placeholder ('loading', 'loading...', 'loading…'): until it fills, or 2.5 s of a
  complete tab, or 5 s from first sighting whatever the tab status, or 3 s before the budget (one clock with the
  paywall wait); the bridge drops a leftover placeholder block from article markdown on every path and logs
  how the wait ended. Bridge version 1.0.190.
  1.0.191: a listed site's link whose bridge fetch gave a paywall preview (or the site refused or failed it, no
  archive copy) while no Chrome profile had checked in is marked and asked of the PC's Chrome when a profile
  next checks in (poll or wake socket): 24 h window, 10 per pass, once per return, Chrome only, the reading
  place kept by character; Fetch again and sharing a preview again go through Chrome when a profile is
  eligible; the phone's Reader row says such a preview is fetched again when the PC's Chrome is open.
  Bridge version 1.0.191.
  1.0.192: AI Chat sizes a source in estimated tokens (about three Latin characters per token, one per CJK
  character) against each model's known input window (Gemini's model limit, OpenRouter's catalog per model, a
  documented window for the Claude, Codex and Antigravity CLIs) instead of counting UTF-8 bytes as tokens; a
  source that still does not fit answers from labelled excerpts ranked against the question, or, for a
  whole-document request, from chunk notes combined in a final call (at most 12 calls), cached per chat; a
  refusal carries the sizes. Bridge version 1.0.192.
  1.0.193: the glasses' error screens show the translated 'Cannot reach your PC' text for a network failure
  (fetch TypeError, timeout, bridge not connected) instead of 'Error: Failed to fetch'; the Coding module's
  error title is its own name (was the old project name). scripts/restart-bridge.ps1: when the sign-in task
  starts but /healthz never answers and nothing listens or supervises (an Interactive task launched into
  another logon session), it starts the task's exact command in the current session, without handle
  inheritance, and reports why. Bridge unchanged (1.0.192).
  1.0.194: POST /api/ai/chats/<id>/engine { engine, model, effort } switches a chat between turns (refused while
  it thinks; only engines, models and efforts the bridge offers); the glasses' long-press Engine row and the
  phone's Recent chats use it; a 'Now:' line marks the switch; each answer stores and shows its engine, model
  and effort ('auto' when the CLI does not say); model and effort are separate pickers in Settings and both chat
  pickers (Antigravity's listed variants grouped, the exact listed ID sent); Reader, Email and Messaging Ask AI
  chats start with Calendar off. Bridge version 1.0.194.
  1.0.195: a structure sidecar per Reader document (PDF pages and outline, EPUB nav, else Markdown headings; kept in
  step when a conversion replaces the text); on the glasses' long-press menu: Contents (jump to an entry), Go to
  page or percentage, Bookmarks (add, list, jump, delete; stored on the bridge), Find in the document (results
  with snippets), Back to where I was; internal links followed; EPUB import (in-memory ZIP reading with entry,
  size and path limits; DRM-protected books refused). Bridge version 1.0.195.
  1.0.196: Reader library folders (bridge/reader-library.mjs): folders the user adds (suggestions: Documents,
  Desktop, OneDrive, Dropbox, Google Drive for desktop), the Reader folder's safety rules, read-only; GET
  /api/reader/browse lists one folder by lstat (no links or junctions followed, no contents read); POST
  /api/reader/open converts on demand (a PDF on the text layer first, then the PDF setting's engine in the
  background, the place kept; online-only files show 'Downloading from <client>'); GET /api/reader/recent;
  glasses 'Browse PC folders' and Recent; phone Library card and Settings > Reader > Library folders; the
  folder types line says EPUB. Bridge version 1.0.196.
  1.0.197: a PDF without an outline gets Contents from its printed table of contents (first 15 pages: a contents
  heading, entries ending in page numbers with or without dot leaders, run-together lines split), the printed
  page offset verified against chapter titles on the pages; else filtered headings (separators, lower-case
  fragments and glued footnote numbers dropped; under 3 -> 'No contents'); the source (outline, printed,
  headings) shown on the glasses; older sidecars rebuilt on open. Bridge version 1.0.197.
  1.0.198: printed contents keep lettered sections one level under their roman-numbered part (by label, not by
  the text layer's line split); a target is the section title found on its page after the running header
  (case, spacing, punctuation, wraps and glued footnote markers normalized), else the page start; sidecar
  version 3 refreshes printed contents on open. Bridge version 1.0.198.
  1.0.199: printed contents levels from labels first (roman part 1, letter 2, unlabelled all-caps 1), indentation
  compared only within one contents page (a two-page contents with shifted x); 'I.' after 'H.' is a section; a
  title whose last word has one damaged character (plus glued footnote digits) still matches; sidecar version
  refreshes on open. Bridge version 1.0.199.
  Cloud engines go through the bridge's cloud proxy, checked before each turn. A text too long for the
  chosen model is refused with a message, never cut silently. Chats are stored on the PC with their
  item and continue later.

### HUD home (2026-12-11)

- HUD Desk opens on a HUD home page, one drawn picture with the centre of the view kept clear (design v1,
  docs/hud-home/designs/v1.2-investor.json since 2026-12-11: v1 with the lists 9 px up, no glow, the lists brighter): the clock, countdowns to the NYSE open and the HKEX close, dials for the
  S&P 500, Nasdaq 100 and Hang Seng moves, two watchlist tickers with price and change, the newest messages, today's
  next events from your Google Calendar and a Claude 5-hour usage meter. It redraws every minute and when data
  changes; market data follows the Markets source and its limits; missing data draws dim.
- The module rail along the top: swipe moves the ball, click opens that module. A double-click at a module's top
  level returns to the HUD; a double-click on the HUD closes the app. Keyboard: Ctrl+0 or Esc shows the HUD.
- Settings > HUD home: off opens HUD Desk on the module list, as before.
- Settings > HUD home > HUD style: seven looks for the HUD home, each with its own complications: Vector
  Ledger (terminal / aviation), Capital Maven (24-hour global market-hours clock), Archival Index (formerly Rain
  Archive; clear glass, broken margins, numbered index rail), Smoked Optics, Phosphor Strata, Veil Meridian and
  Prism Chassis.
- Settings > HUD home lists every complication by position and lets you change it, the same choices for every
  design: clock, date, next meeting; weather (Open-Meteo; your phone's location rounded to about 1 km, asked only
  when you pick weather, or a place you type; C/F); glasses and phone battery; price and move of any watchlist
  security; 16 index moves (marked where your data source cannot give them); open and close countdowns for 15
  exchanges in their own time zones, with lunch breaks; every usage meter; unread Messaging and Email; Coding
  sessions waiting. Changes show on the glasses at once and stay on the phone; Reset to v1.2 undoes them; the HUD's
  long-press menu has Edit on phone.
- Complications (worker hud-complications, not yet released): Settings > HUD home lists every place on the HUD
  (mirror partners side by side) and lets you choose what it shows from the standard complications that suit it:
  time and date, next meeting, weather (temperature, feels like, humidity, conditions, wind, chance of rain,
  sunrise / sunset; Open-Meteo with your location rounded to about 1 km, or a place you type; C or F), glasses and
  phone battery, every LLM usage meter of the Coding Usage page, unread Messaging and Email, Coding sessions waiting
  for you, any security of your Markets watchlist (price, change) or a symbol you type (checked with your source),
  index moves (16 indices from the S&P 500 to KOSPI) and the open / close countdown of 15 exchanges. Changes reach
  the glasses at once; 'Reset to v1.2' restores the design. The HUD's hold menu has 'Edit on phone'. Chinese, Japanese
  and Korean text draws in the app's pixel fonts; emoji are left out.

### Markets (2026-12-10)

- A watchlist on the glasses: one row per ticker with its name, last price and the day's signed % change. The
  gutter shows a moving dot while reading, '?' for missing, failed or limited quotes, '/' for a move at or above the
  threshold since you opened the ticker, and '-' for smaller moves and the first quote. The phone shows the same marks.
  Settings > Markets lets you choose 0.5%, 1%, 2% or 5%, with 1% as the default. Row 0 shows the data source and the data time ('Bloomberg
  08:00'). When a read fails, '(old)' marks the last prices. Bloomberg shows nine tickers per
  page in native text and more in a pixel font. Swipe past the end for the next page. The glasses read prices on open
  and when you choose Refresh. Returning from a ticker keeps the watchlist and its data time.
- Every ticker page uses the picture layout. The intraday line shows the latest session against the previous
  close when available. It opens with the quote facts on indices and sits after the overview on company
  tickers. The phone shows the same chart. Bloomberg requires a bridge that offers intraday data. Twelve Data
  uses one credit for the line, and Demo data uses invented bars.
- Company view: click a Bloomberg, FMP or Demo data company ticker for the screens a professional investor keeps for a
  company, as pages you swipe through: an overview (next earnings, fiscal year-end month, last fiscal year,
  currency; shares x price = market cap, net cash or net debt, = TEV; forward EPS and P/E for the next twelve months
  and six calendar years, with the analyst count when Bloomberg gives one); quarterly EPS for eight quarters
  (estimate, actual, beat or (miss)); fiscal years (revenue, EBIT and EPS, actual or estimate, and the last twelve
  months); and four charts: EPS, GAAP EBIT, revenue by segment and EBIT by segment. Amounts are in millions with
  losses in brackets, '(3,505)'; EPS with the currency's mark, '$4.90'; multiples as '13.5x'. The charts are drawn
  for the green display: values on every bar, losses below the zero line, estimates hollow, segments told apart by
  fill. The first pages tell you where to swipe for charts, and the phone panel has a Charts shortcut.
  Every page names the source, data time and delay. Tap or choose Refresh to read again. Double-tap goes
  back to the watchlist. The long-press menu also offers Price and consensus, font, extra dimming and background.
- Price and consensus (the long-press menu of the company view, or a click on an index): price, change, last trade
  time and market cap, then the consensus estimates (Bloomberg BEst) for the current and the next fiscal year: EPS,
  P/E, revenue, EBITDA, EV/EBITDA; the 12-month target price with its upside; the analysts' buy / hold / sell counts
  and average rating; the next earnings date; and the source, data time and delay note. Tap or choose Refresh
  to read again. Double-tap goes back.
- Bloomberg through the PC: the Bloomberg Terminal on the bridge PC (Desktop API, read-only reference data). Real-time
  or delayed by exchange, as the Terminal's entitlements allow. When the Terminal is closed or not logged in, the
  glasses show the reason. Open Markets or choose Refresh to try again.
- Twelve Data on the phone: add your own key under Settings → Markets (your own Twelve Data account; its terms apply
  to your key). See quotes on the glasses without a PC, with previous close, open/high/low, volume and the 52-week
  range when supplied. Quotes only: no consensus or company pages. The source, quote time and exchange- and
  plan-dependent delay appear once, at the foot of the page. Basic allows eight requests per minute and 800 per day.
- Financial Modeling Prep (FMP) on the phone: add your own key under Settings → Markets (your own FMP account; its terms
  apply to your key). Fills the watchlist, intraday 5-minute chart, Price & consensus detail and company view
  (valuation, forward multiples with analyst counts, quarterly EPS surprises, five reported fiscal years and estimates,
  LTM and revenue by product segment) without Bloomberg or a PC. Indices (`^GSPC`, `^IXIC`, `^DJI`) show quote and
  intraday only. Free allows 250 calls a day across ~87 symbols (end-of-day); symbols or sections outside your FMP plan
  show 'Not in your FMP plan' while the rest of the page stays visible. From 80% of the day's calls, the watchlist's
  source line shows how many are used and when they reset.
- Data source (Settings → Markets, and the glasses' Data source picker): Twelve Data + FMP (recommended: quotes and
  intraday charts from Twelve Data, company pages and consensus from FMP, each the other's fallback), FMP or Twelve
  Data, with only the keys that choice needs and a 'Get a free key' link for each; Bloomberg when your PC's bridge
  offers it. One watchlist; every page names its source. Demo data comes from Demo mode.
- Index charts on free keys: an index opens on its own 3-month daily chart (FMP end-of-day), then 'Today via' a
  matching ETF (SPY for the S&P 500, QQQ for the Nasdaq 100, DIA for the Dow) from Twelve Data.
- Saved data: Markets opens at once on the data it last read (FMP and Twelve Data kept on the phone, Bloomberg on
  the PC), with its data time, and refreshes in the background; Refresh reads now. A company page opened again
  the same day costs no FMP calls.
- Analyst ratings (Bloomberg): an ANR-style page, second to last: the consensus rating with its 4-week change, Buy /
  Hold / Sell shares and counts, the 12-month target with targets over analysts, return potential and LTM return,
  beside a 2-year weekly chart of the Buy / Hold / Sell mix with the target and price lines and their spread (6M / 1Y /
  2Y / 5Y in the long-press menu; chips on the phone). The last page lists the brokers, newest first: firm, rating,
  target, date. FMP shows the summary (and the rating history where its plan allows); Demo shows invented brokers.
- Forward multiples carry analyst counts on NTM and the calendar years (Bloomberg's count for the fiscal year that
  covers most of each).
- Long-press menu: Refresh, the data source, the menu font and Extra dimming.
- Phone: Markets' card lists the watchlist with each price and change as the glasses show them; Up / Down / Remove per
  ticker and an Add field ('IBM US Equity', '700 HK Equity', 'SPX Index'; without a yellow key, Equity is added).
  Bloomberg keeps up to 30 tickers on the PC. The three phone sources share one watchlist of up to 30 tickers on the
  phone. The glasses show the selected source's watchlist. Tap a ticker and the glasses open it (switching to Markets first); under the row the
  phone shows the same company view (Bloomberg, FMP or Demo), with charts and a numbers table per segment chart, or the quote for Twelve Data and indices.
- No trading: Markets reads prices and estimates only.
- Demo mode: invented companies and prices labelled 'Demo data', each with a full company view (a profitable grower
  and a loss-maker with losing segments among them), so the company view can be seen without Bloomberg.

### Bluetooth keyboard (paired with the phone, while HUD Desk is open in the Even app)

- Gmail's PC shortcuts in every module: j/k or Up/Down move (in a reader j/k open the next or
  previous row of its list and Up/Down turn pages), o or Enter opens, u or Esc goes back (never closes
  the app), Space and Shift+Space (or Left/Right, PageUp/PageDown) turn pages, hold Space is the
  ring's hold (talk / long-press menus; release ends it), Tab switches module, ? shows the keys on
  the glasses, one row per action with its keys on the right.
- Email: c compose, r reply, a reply all, f forward, e archive, # or Del moves to Trash, Shift+U
  marks unread, Shift+I marks read, s stars, and z undoes. Coding, Messaging and AI Chat: r types a reply.
- Reader and AI Chat: Del opens Yes/No for the selected list row or the open item. Del leaves
  Messaging conversations and Coding sessions alone.
- '/' in a Coding session (Claude Code or Codex in an Orca pane) opens the reply with '/' typed and
  lists that session's slash commands on the glasses: the agent's own (a list per CLI version) and
  yours (.claude/commands, skills you can type, Codex prompts as /prompts:name), each with its short
  description. The letters after '/' filter the list; Up/Down move; Tab or Enter puts '/command ' in
  the reply for its arguments; Esc closes the list and keeps the text. Then the usual review and one
  send. Not offered where the reply would arrive as plain text (a resumed CLI session, Hermes) or
  with an older bridge. The bridge lists command names and front-matter descriptions only.
- The keyboard follows the glasses: keys always act on what the glasses show. A draft open on the
  glasses takes your typing even while the phone shows Settings or another card: the phone shows the
  module page again with the draft's box, and no letter is lost. r, c, a and f work from Settings too.
  A text field you tapped on the phone (a Settings field, a search box) keeps its keys. A module
  switch from the keyboard (Tab, Ctrl+1..6) moves a phone module page along; Settings stays.
  Ctrl+6 shows the phone's Settings page (the bar's Settings button); Ctrl+6 again shows the
  module page. The glasses stay where they are.
- A reply is one draft in two views: a tap on the phone's reply box (Coding, Messaging, AI Chat)
  opens the reply page on the glasses with the box's text, and every change shows on both. Leaving
  the empty box (or Esc) closes the page; with text the draft is kept. The phone's Review and Send
  are the glasses' review and send: one send.
- Drafts open on the glasses and are typed in the phone page's boxes (Tab moves between To, Cc,
  Subject and message). Mail: Enter is a new line, Ctrl+Enter reviews; a reply: Enter reviews,
  Shift+Enter is a new line. Enter on the review sends once; Esc edits; Esc while typing closes and
  keeps the draft.
- Typing in the Email label picker searches labels. Hold Space (or the glasses' tap-and-hold) talks
  and opens long-press menus; Space in a text box or draft still types a space.
- IDE keys (VS Code style): Ctrl+, the long-press menu's actions, Ctrl+P quick open (type to filter
  sessions, chats or mail), Ctrl+Shift+P command palette, Ctrl+Tab recent conversations (release
  Ctrl to open), Ctrl+F find in the conversation (Enter or F3 next), Ctrl+1/2/3/4/5 modules,
  Ctrl+6 the phone's Settings page,
  Ctrl+Home/End first and last page, Ctrl+R refresh, Ctrl+N new session or mail, Alt+Left/Right
  back and forward. Ctrl+E is the recent list without holding Ctrl. The ? page shows every key in
  two columns in the pixel font. An "Enable BT keyboard" button at the top of the phone page connects
  the keyboard with one press and shows whether keys arrive: a red fill while keys are not arriving (Settings > Bluetooth
  keyboard: "Red keyboard button when keys stop", on by default; off gives quiet grey), a green dashed
  outline after the press until a key arrives, and green while keys arrive. Pages opened from Ctrl+, or Ctrl+Shift+P
  go back one layer, to that menu.
- The phone's screen stays on while keys arrive, until 10 minutes after the last key, so the keyboard
  keeps working while the phone lies on the desk or sits in a pocket (Settings > Bluetooth keyboard:
  "Keep the phone awake for the keyboard", on by default). The keyboard hint and the Settings card say
  how the screen is kept on: wake lock, video, or not available. Locking the phone with its power
  button still stops the keys: Android gives a locked phone's keys to its lock screen, not to an app,
  and no app can show over the lock screen. After the unlock the phone page says "Tap anywhere to
  reconnect the keyboard": the first tap anywhere gives the keys back (as the keyboard button does).
- Black screen (a button in the header beside the keyboard button while the keyboard is in use):
  the phone page turns black (an OLED screen is then nearly off) and ignores touches, for the pocket.
  Keys still drive the glasses, Esc included. Hold one finger still for 1 s to leave.
- Find and search on the Coding, Email, Messaging, Reader and AI Chat lists: Ctrl+F shows the query in
  row 0 and each typed letter moves the cursor to the first row whose title holds it (case and
  accents ignored); F3 and Shift+F3 go to the next and previous match across pages, round the list.
  Enter searches the content and lists the matches under 'Search:' with the matched words in the last
  row: Email uses Gmail's search of the whole mailbox (IMAP: text search), Messaging Beeper's message
  search, Reader the documents' text, AI Chat the stored chats, Coding the transcripts of the listed
  sessions. A result opens on its first page with the words, and F3 goes on. Esc goes back.
- Find in a conversation or document marks every match on the page: a lit box with the letters cut
  out in the pixel fonts (it reads on every turn background), '▷match◁' in the native font. Shift+F3
  goes to the previous match; Esc removes the marks.
- Reading without the PC: the phone saves the documents you open (30 days), News articles ready in advance and documents you pin with
  'Keep on phone' (never removed automatically), up to 100 MB (Settings > Reader > Offline reading: storage, space, last sync, limit,
  Clear phone copy). With no connection to the PC the Reader opens on that copy: its list ('On phone'), saved News, pages, contents and
  find; your place and bookmarks are sent when the PC is back. Ask AI, Fetch again, Send to a chat and Delete need the PC. The copy stays
  in the Even app's storage on your phone and is sent nowhere.
- News feeds in the Reader (bridge/reader-news.mjs): Settings > Reader > News feeds adds a preset (Bloomberg, New York Times,
  BBC News, CBC, The Guardian, The Economist, Financial Times, Washington Post world/politics/U.S. and front page, South China
  Morning Post, The Province and its front page, CNN front page, the Wall Street Journal's five feeds and front page; the
  phone's add select groups them by newspaper) or any https RSS 2.0 / Atom address or a site's front page, up to 30
  (none by default; with none the bridge makes no request). A feed the bridge cannot fetch (403) is read through the PC's
  Chrome when its site is on that list. Per feed, articles are ready in advance or fetched only when you open a headline (the default
  for metered sites such as the Washington Post). A feed with no article you can read lists its headlines as summaries (a click shows
  the feed's description), and the preload stops early rather than loading pages a login cannot read. A front page is read through the PC's Chrome when its site is on
  that list (one Chrome page load per refresh; no Reader document for the home page), else with the bridge's own fetch; article
  links come in page order, at most 40. The bridge reads each feed at start, every 30 minutes and when a News list opens (older
  than 5 minutes), keeps the feed's order, and preloads the full articles (10 readable by default, one at a time with a 30 s pause,
  at most 100 fetches per feed per UTC day) through the Reader's link path: the PC's Chrome for a listed site with the user's own
  login, then the bridge's fetch, Wayback and the paywall rules. 'Only articles I can read' hides articles that only subscribers can read.
  The Reader list's News row opens the headlines (age or Fetching / Failed / Preview / Subscriber on the right); a click
  opens the article in the Reader view, a headline without one is fetched now, a failed one offers the feed's short
  preview. The articles stay out of the main Reader list and expire 48 h after they leave the feed. Capability readerNews.

### Not yet built

- Sign-in for other people's own Google accounts (each user runs the bridge with a mail set-up on
  their own PC today). EPUB in the Reader.

## Paste: store description

<!-- description:start -->
Your whole desk on your glasses

HUD Desk (formerly Orca Glass) is a super app that puts six apps on G2: Coding, Email, Messaging, Reader, AI Chat and Markets, powered by your own Windows PC or Mac

HUD home: time, weather, markets, messages and AI usage at a glance, in seven styles

Markets: a watchlist, the intraday chart and company pages (valuation, estimates, earnings, segments). Bloomberg blpapi through your PC, or free Twelve Data and FMP keys without a PC

Coding: watch Claude, Codex and agents work live. Answer by voice or keyboard. Support for Orca ADE

Email: Gmail or any IMAP account. Search by voice; pair a keyboard to reply and send

Messaging: WhatsApp, Signal, Telegram and more. AI turns voice notes into text, so you can read them silently, and translates messages into any of the app's nine languages

Reader: three tabs: Clipped (share from: phone, desktop Chrome extension, and PDFs), Feed (news subscriptions, and free front page stories) and PC Library (browse your PC's folders). PDFs and EPUB books get contents, page jumps, bookmarks and find; AI converts the PDFs. Offline reading support

AI Chat: chat with Claude, Codex, Cursor, Gemini, Qwen and more, or use Ask AI on the email, chat or document you are reading. It can search the web, and check or add events in your Google Calendar

Pictures: zoom in; AI describes them or sharpens small text. Menus in nine languages

Animated menus and pixel fonts optimized for the G2. A Bluetooth keyboard with VSCode, Gmail shortcuts for Desktop experience

Try the demo without a PC.

Needs G2, the Even Realities app (Android tested, iPhone untested), Tailscale on your phone and PC bridge. Some features require 3rd party API, other features work without APIs

4-minute tour: https://youtu.be/HtZRN_1xOh0
In daily life: https://youtu.be/OzjeC5L65EA

https://eugene8080.github.io/hud-desk/
https://github.com/eugene8080/hud-desk
Fork of: https://github.com/2ero20ne/orca-glass under MIT License
<!-- description:end -->

Portal tags (Eugene, 2026-12-11, 5 of 5): claude, email, chat, news, stocks. The description above is his portal edit of 2026-12-11, evening (Markets after the intro, 'Bloomberg blpapi'); the two video lines are kept from his 'Tour + lifestyle' choice (his paste had none).

## Paste: review release notes (next public submission; rewritten at 1.0.165)

Even Hub asks for release notes for each language in app/app.json supported_languages when a build
is submitted for review (docs/ship/app-submission, 'Release notes': 1-3 lines per locale, what changed
for the user). Written while the public build was 1.0.145, so these describe what is new since then; they went
public with 1.0.171 on 2026-12-04. Rewrite them for the next submission.
Agent translations (Claude Opus 5.5, 2026-12-03), not reviewed by native speakers. 'zh' is one field for
both scripts: Simplified first line, Traditional second. Pasting the English note into every language field
is also fine if the portal accepts it (Eugene's choice at submission).

en:

```
New since 1.0.145: AI Chat reads your Google Calendar and adds events you approve; Gemini through your Google sign-in (Antigravity). Ctrl+F finds and searches mail, chats, documents and sessions. Redesigned phone page: bottom bar, Light/Dark, a live glasses preview you can swipe. The Bluetooth keyboard types into what G2 shows and keeps the phone awake; '/' agent commands; Del deletes. Send articles with their text to a chat; unread counts on every module; swipe to delete with Undo.
```

zh:

```
1.0.145 以来新增：AI 对话可读取你的 Google 日历，并添加经你确认的日程。Ctrl+F 可查找并搜索邮件、聊天、文档和会话。手机页面全新设计，底部导航栏，支持浅色/深色。蓝牙键盘：输入到 G2 当前显示的内容，保持手机常亮，'/' 智能体命令，Del 删除。可将文章连同正文发送到聊天；各模块显示未读数；左滑删除并可撤销。
自 1.0.145 起新增：AI 對話可讀取你的 Google 日曆，並新增經你確認的行程。Ctrl+F 可尋找並搜尋郵件、聊天、文件和工作階段。手機頁面全新設計，底部導覽列，支援淺色/深色。藍牙鍵盤：輸入到 G2 目前顯示的內容，保持手機螢幕常亮，'/' 代理指令，Del 刪除。可將文章連同內文傳送到聊天；各模組顯示未讀數；左滑刪除並可復原。
```

fr:

```
Nouveau depuis 1.0.145 : le Chat IA lit votre agenda Google et ajoute les événements que vous validez. Ctrl+F trouve et recherche dans les e-mails, discussions, documents et sessions. Page téléphone repensée avec une barre en bas et thème clair/sombre. Clavier Bluetooth : tape dans ce que G2 affiche, garde le téléphone allumé, commandes « / » des agents, Suppr pour supprimer. Envoi d'articles avec leur texte dans une discussion ; non-lus sur chaque module ; balayer pour supprimer, avec Annuler.
```

de:

```
Neu seit 1.0.145: KI-Chat liest deinen Google Kalender und trägt Termine ein, die du bestätigst. Strg+F findet und durchsucht Mails, Chats, Dokumente und Sitzungen. Neu gestaltete Handyseite mit Leiste unten und Hell/Dunkel. Bluetooth-Tastatur: tippt in das, was G2 zeigt, hält das Handy wach, „/“-Befehle der Agenten, Entf zum Löschen. Artikel mit Text in einen Chat senden; Ungelesene in jedem Modul; zum Löschen wischen, mit Rückgängig.
```

it:

```
Novità dalla 1.0.145: la Chat IA legge il tuo Google Calendar e aggiunge gli eventi che approvi. Ctrl+F trova e cerca in email, chat, documenti e sessioni. Pagina del telefono ridisegnata con barra in basso e tema chiaro/scuro. Tastiera Bluetooth: scrive in ciò che mostra G2, tiene acceso il telefono, comandi «/» degli agenti, Canc per eliminare. Invio di articoli con il testo in una chat; non letti in ogni modulo; scorri per eliminare, con Annulla.
```

ja:

```
1.0.145 からの新機能: AIチャットが Google カレンダーを読み、承認した予定を追加。Ctrl+F でメール、チャット、ドキュメント、セッションを検索。スマホ画面を一新（下部バー、ライト/ダーク）。Bluetooth キーボード: G2 に表示中の画面へ入力、スマホをスリープさせない、エージェントの「/」コマンド、Del で削除。記事を本文ごとチャットへ送信、各モジュールに未読数、スワイプで削除（元に戻す可）。
```

ko:

```
1.0.145 이후 새 기능: AI 채팅이 Google 캘린더를 읽고 승인한 일정을 추가합니다. Ctrl+F로 메일, 채팅, 문서, 세션을 찾고 검색합니다. 하단 바와 라이트/다크 모드로 휴대폰 화면을 새로 디자인했습니다. 블루투스 키보드: G2에 표시된 화면에 입력, 휴대폰 화면 켜짐 유지, 에이전트 '/' 명령, Del로 삭제. 기사를 본문과 함께 채팅으로 보내기, 모든 모듈에 읽지 않음 수, 스와이프 삭제와 실행 취소.
```

es:

```
Novedades desde 1.0.145: el Chat IA lee tu Google Calendar y añade los eventos que apruebes. Ctrl+F busca en correos, chats, documentos y sesiones. Página del teléfono rediseñada con barra inferior y modo claro/oscuro. Teclado Bluetooth: escribe en lo que muestra G2, mantiene el teléfono encendido, comandos «/» de los agentes, Supr para borrar. Envía artículos con su texto a un chat; no leídos en cada módulo; desliza para borrar, con Deshacer.
```

## Paste: what's new

<!-- whatsnew:start -->
1.0.300: new since 1.0.233: HUD home (new): a start screen with time, weather, markets, messages, coding and AI usage, in seven styles (Vector Ledger, Capital Maven, Archival Index and more), every field swappable. Markets (new): watchlist, intraday charts, company pages with estimates, beats, segments and analyst ratings; free Twelve Data and FMP keys on the phone or Bloomberg through your PC. Extra dimming everywhere.
<!-- whatsnew:end -->
