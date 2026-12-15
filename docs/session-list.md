# Session list

## Orca workspace board (2026-12-15, unreleased)

- On glasses, choose **Board** at the top of Coding. The header shows the current lane and its card count.
  Swipe left or right in the phone's glasses preview, use Left or Right on a keyboard, or select the lane
  header to open a picker with the ring. Up and down move through cards and page within a long lane.
  A click shows that workspace's Coding sessions with the same session rows and sorting as Coding.
  A hold on a card opens **Move to…**. The glasses use the selected Coding menu font.
- On the phone, choose **Coding → Board**, pick a lane, then tap a workspace to open its sessions on the
  glasses. Pick a destination from the card's **Move** control. Refresh reads the current board.
  Pinned workspaces appear first in their own strip and retain their pin when the status changes.
- The paired bridge advertises `codingBoard`. `GET /api/coding/board` returns `{ lanes }` in Orca's
  configured order, including empty lanes. A lane has `id`, `label`, `movable` and `cards`. The Pinned
  strip uses a null ID. Cards include their workspace ID and selector, project, name, branch, status, pin
  and unread flags, last activity, session activity, and linked GitHub PR number.
- The local Windows Orca pipe exposes lane labels and order through `ui.get`, alongside `worktree.list`
  and `repo.list` for card metadata. The bridge reuses the Coding session snapshot for agent state.
  CLI-only reads still show cards and observed status IDs, with the default lane order and moves disabled
  when the lane configuration can't be read.
- `POST /api/coding/board/move` accepts only `{ id, status }`, where `id` is a visible workspace ID and
  `status` is a configured lane ID. The bridge checks the current configuration and workspace first,
  then sends a status-only update to Orca. A successful response invalidates the board cache.
  An unconfirmed write returns HTTP 409 and is never replayed automatically.

## The phone's preview as the ring (2026-12-10, unreleased)

Eugene: "can you make it so that my tap and swipe and tap. Hold and all of the actions, on the ring are replicated.
on the on your glasses screen on the app. This is not just for this markets menu but all the other modules as well
... if I tap and hold it should bring up the context menu if I double tap, it should also go back ... the glasses is
mainly for viewing." Worker preview-gestures.

- `app/src/preview-gestures.ts` recognises one gesture from the pointer events on both preview canvases
  (`#glasses-canvas` on module pages and `#glasses-settings-canvas` in Settings > Glasses preview); `main.ts`
  previewGesture sends it down the ring's path (glassEvent -> onEvent), so every screen of every module (including the
  HUD home rail and menu) answers as it answers the ring and the keyboard.
- Gestures and timing (CSS px and ms; one finger, a second finger ends the gesture):

  ```text
  gesture         recognised as                              sent to the glasses
  --------------  -----------------------------------------  ---------------------------------
  tap             up within 10 px, before 400 ms; sent       CLICK (a list row: cursor there,
                  280 ms after the lift if no second tap     then CLICK)
  double-tap      a second tap within 280 ms, 40 px          DOUBLE_CLICK (back)
  hold            still for 400 ms (as hold Space)           the long-press menu, or LONG_PRESS
  release         the lift after a hold                      LONG_PRESS_RELEASE (after LONG_PRESS)
  swipe up/down   past 10 px before 400 ms; 40 px, or a      SCROLL_TOP / SCROLL_BOTTOM
                  24 px fling at 0.6 px/ms (larger axis)
  swipe left/rt   the same, horizontal                       whole page (left = next); strip open:
                                                             next / previous module
  ```

- **Hold.** An app cannot open the firmware's long-press popup (SDK 0.0.16), and the ring's LONG_PRESS reaches only
  the screen's own hold (talk, a Reader Delete, the label search). So a hold on the preview opens the screen's
  long-press actions as a list on the glasses (showActionMenu, the Ctrl+, list; its system rows Display off,
  Brightness and Close are the firmware's and not in it). Two exceptions send the ring's LONG_PRESS, then
  LONG_PRESS_RELEASE on the lift: a page where a hold talks (a Coding, Messaging or AI Chat conversation: a reader
  with `hold`), and a screen with no long-press actions (the Email label picker, whose hold is the voice search). A
  Reader document's hold (Delete) gives way to the menu, which has Delete.
- **Double-tap** on a module list shows the HUD home, as the ring's double-click (2026-12-11). Where the ring's
  double-click closes the app (the HUD itself, and a module list with Settings > HUD home off) a double-tap does
  nothing: the phone never closes the app (as Esc on a keyboard). On the open module strip it closes the strip.
- **Row taps.** A tap maps to the row the preview draws under the finger (the preview is the glasses' own layout).
  Native text, aligned (module lists, pickers with a row 0): row 0 is y 0-27, row i >= 1 is y 28 + 27(i-1) to
  28 + 27i (MENU_LEFT, `glasses-mirror.ts` NATIVE_LINE). The compact menu and native pickers: 27 px rows from the
  body's top (y 4 for a picker); Extra dimming's two columns (Off-7 left, 8-14 right). Pixel fonts: rows
  `fineListLayout(font).line` apart from `top` (Terminus 6x12: 12 px rows from y 12; row 0 is the head). A firmware
  list (New Session's steps, a Coding choice menu): 27 px rows from y 40, sent as the firmware's own list click with
  that index. The cursor moves to the row first (the module's kept cursor and the phone's cards follow), then the
  click opens it; a heading or Extra dimming's title row does nothing; a tap off the rows is a plain CLICK. On the
  open module strip a tap on row 0 is the strip's click; a tap on a list row closes the strip and opens the row.
- **Size on the phone.** The preview is drawn about 320 CSS px wide on a 360 px phone (0.56 of the glasses' 576),
  so a native row is about 15 CSS px tall and a Terminus row about 7. The row flash shows which row a tap chose; the
  phone's list cards keep their 44 px rows.
- **Feedback:** a ripple where a tap or double-tap landed, a green ring while a hold lasts, a flash over the row a
  tap chose, the arrow cue (since 1.0.170) for a swipe that changed the screen (always for up and down). The layer
  `.lens-touch` takes no touches.
- **The page:** `#glasses-canvas` and `#glasses-settings-canvas` both have `touch-action: none` and no selection,
  callout or long-press menu, so the phone page does not scroll or zoom on either preview screen; it scrolls everywhere
  else (including the rest of Settings > Glasses preview). The phone's swipe-to-delete rows (Reader, AI Chat) are
  cards, not the preview, and are unchanged.
- Hint under the preview: 'Tap, double-tap, hold or swipe here to control your glasses' (glassesControlHint, nine
  languages; two lines at most at 360 and 412 px, tests/phone-style.test.mjs).
- Tests: tests/preview-gestures.test.mjs (recognition with a fake clock), tests/ui.test.mjs 'phone preview ...'
  (row taps in native text and Terminus, double-tap, hold menu and hold-to-talk, swipes, the module strip, a text
  page, the Settings sample).
- Not done: Eugene's phone and G2 check; a tap on a module's name in the open strip (row 0 picks the bracketed one,
  as a click does).

## Row 0: the unread count in braces (2026-12-02, unreleased)

Eugene: "for each of the modules for the unread messages it should be in a {} ie. [Messaging {4}]." Worker
module-badges.

- Row 0's button writes the unread count in braces after the module name: `[Messaging {4}]`, `[Email {12}]`,
  `[Coding {2}]`, `[Reader {3}]`, `[AI Chat {1}]`; `[Email]` when nothing is unread or the count is not known yet.
  The same mark as a Messaging row's `{3}` (unread messages of that chat). `app/src/session-list.ts`
  moduleButton / unreadBraces; the pixel-font row 0 and the phone's 'On your glasses' strip draw the same words.
- Only unread counts get braces. What each module counts (checked in the code on 2026-12-02): Coding the sessions
  of the list marked `/` (finished, output not yet read; all pages); Email the unread threads of the label filter
  (bridge/mail.mjs); Messaging the chats with unread messages in the network filter (bridge/beeper.mjs, chats, not
  messages); Reader the documents never opened (bridge/reader.mjs); AI Chat (new, docs/ai-chat.md) the chats with
  a reply finished but not opened. The right label `1-8 of 56` is a position and a total and stays as it was.
- The phone's bottom bar shows icons only, no count and no visible name (2026-12-10). The name is the button's
  accessible name and its long-press hint.
- Fit: every everyday row 0 keeps button, version and range in all nine languages (tests/ui-languages.test.mjs).
  The braces add 16 px; Japanese `[コーディング {99}]` would pass the room left of the version (about 190 of
  187 px), so the Japanese module name is now `コード` ('Code', as French `Code`; an agent translation).
  German, the widest Latin labels, keeps the version with `[Nachrichten {999}]` and `[E-Mail {9.999+}]`.

## Sort: Recent / Agent activity (2026-12-02, unreleased)

Eugene: "in orca I'm able to sort by 'agent activity' practically speaking them means that when a agent by their
needs my attention or is recently finished it goes to the top. can you add that sorting option to the context menu
on the G2 as well as to the phone app". Worker sort-options.

- Orca's own rule, read read-only from Orca 1.4's installed bundle (`app.asar.unpacked/out/renderer/assets`):
  Workspace options > Sort by > Agent Activity is `ui.sortBy` `smart` ("Agents that need attention, then most
  recent activity."; the other values are `name`, `recent`, `repo`, `manual`). Each workspace takes the most
  urgent class of its agents (`{ cls, attentionTimestamp }`, default `{ cls: 5, attentionTimestamp: 0 }`): 1 an
  agent blocked or waiting (a permission prompt or a question) or a terminal title showing a permission prompt,
  timed from when that state began (`stateStartedAt`); 2 a turn finished (`done`, not cancelled or superseded) at
  most 30 min ago, timed from the finish; 3 working, timed from the turn's start; 4 a stale status on a live
  terminal ('unverifiable'); 5 the rest. A hook status counts only while updated in the last 30 min (18e5 ms).
  `compareSmart`: class, then the newer class time, then the newer activity (`lastActivityAt`; a new workspace's
  `createdAt` for 5 min), then the name. Quoted in `bridge/activity.mjs` and `app/src/sort.ts`.
- HUD Desk's rule (sessions, not workspaces; `app/src/sort.ts` agentActivityOrder): 1 needs you (`needsYouAt`:
  Orca's class 1 from the hook status), 2 finished at most 30 min ago and unread on the glasses (`finishedAt` and
  the `/` mark), 3 working (the moving dot), 4 the rest; within a class the newer class time, then the newer
  output (`lastOutputAt`, Recent's own time), then the Recent order. With nothing in classes 1-3 it is the Recent
  order. The bridge (`bridge/activity.mjs` agentAttention) sets `needsYouAt` / `finishedAt` on Orca panes and
  chats from `orca worktree ps` (`state`, `stateStartedAt`, `updatedAt`, `interrupted`, `mainAgent.outcome`) on
  the PC's clock at listing time, so the phone's clock never enters.
- Where it differs from Orca: sessions, not workspaces; a finished session you have read drops to the rest (Orca
  keeps it up for 30 min; the brief asked for "recently finished ones he has not looked at"); working sessions by
  their last output, not their turn's start; no class for a stale status; a permission prompt seen only in a
  terminal title (no hook status) is not known; plain CLI and Hermes sessions have no hook status, so only
  working and the rest apply to them.
- Glasses: the Coding list's long-press menu (Eugene's "context menu") has `Sort: Recent` / `Sort: Agent
  activity` (id 1005, before `Font:`); a click selects the other order. Filter by Agent has `Sort: [Recent] Agent
  activity` under the Sessions toggle; a click selects the other order, the cursor stays on it. Both only while
  the bridge sends the times (`codingSort: ['recent', 'activity']` in `GET /api/capabilities`); otherwise the
  list is Recent and the saved choice is kept.
- Phone: Filters card, Sort: Recent | Agent activity, with a one-line note under Agent activity.
- One saved setting, `coding-sort` (`recent` default, `activity`), next to `view-origin`.
- The order never changes under the cursor: the list is sorted when it is read (opened, refreshed, a return from a
  session or a picker, a page turn); the 3 s poll redraws marks and dots only. A read with no page or row asked
  for keeps the selected session selected (the one just left, else the one under the cursor), moving to its
  page; a change of order from the long-press menu or the phone keeps the session under the cursor. A page turn
  shows that page from its top, as before.
- Strings (nine languages, agent translations): `sortToggle`, `sortLabel`, `sortRecent`, `sortActivity`,
  `sortActivityMenu` (the long-press row's shorter name where `Agent activity` is too wide: de Aktivität, ja 活動,
  es Actividad), `sortActivityNote`. Widest Filter by Agent row: es 361 px of 544; long-press rows within 210 px
  and 32 bytes; every pixel font draws the rows whole (`tests/ui-languages.test.mjs`).
- Not done: G2 and phone check; a bridge restart is needed for the times (the app hides the option until then).

## Orca Panes / Unattached, All agents, repo and worktree labels (2026-12-01, unreleased)

Worker session-filters. Eugene's requests, 2026-12-01:

- "would it be more accurate on the app and g2 to call it All, Orca Panes, Unattached?" The Sessions
  setting's choices are renamed; the meaning and the saved values (`view-origin`: `all`, `orca`,
  `outside`) are unchanged. Orca Panes = Orca terminal panes and Orca chats; Unattached = plain CLI
  sessions (`local:`) and Hermes. Glasses row `Sessions: All [Orca Panes] Unattached`; Filter by
  Agent's right label `[Orca Panes]`, `[Unattached · Claude]`; phone Filters card All | Orca Panes |
  Unattached. Nine languages (agent translations): de Orca-Bereiche / Ungebunden, fr Volets Orca /
  Détachées, it Pannelli Orca / Autonome, es Paneles Orca / Autónomas, ja Orca ペイン / 独立, ko
  Orca 패널 / 독립, zh-Hans Orca 窗格 / 独立, zh-Hant Orca 窗格 / 獨立. The CJK word for Unattached
  ('independent') also reads alone in the right label (`[独立 · Claude]`). Japanese writes All as 全て
  on this row (with すべて the row is 50 bytes, over the compact row's 48). Widest native row: de
  398 px of 544; most bytes: ja 47 of 48; every pixel font draws every row whole
  (`tests/ui-languages.test.mjs`). Phone segmented control at 360 px: widest de, about 301 of 310 px.
- "for the selection for agents it should say all agents instead of all coding sessions." One key
  `allAgents` (it was `allOrcaSessions` and `allOrcaSessionsRow`): the glasses' Filter by Agent row,
  its right label `[All agents]`, the phone's Agent list.
- "sometimes there are selection bubbles where there is no option": Android's picker in the Even
  WebView draws a radio button for every `<option>`. The Agent list's `──────────` divider (a disabled
  option between Hermes Agent and the other agents) is gone, as on the glasses; the AI model lists'
  placeholders ('Choose a model', 'No matching models') are no longer options: with no model chosen
  the row shows the placeholder (`pick-rows.ts` pickText, `data-placeholder`) and a search that finds
  nothing shows a note. Test: no option of any phone select is disabled, empty, a divider or a
  placeholder (`tests/reader-card.test.mjs`).
- "when I click on outside orca, its showing the work tree name like phone-lists instead of the repo
  name ... shouldn't it show the repo name and embedded worktree name?" Coding rows' right label is
  `[repo/Agent]` in a main checkout and `[repo/worktree/Agent]` in a child worktree, for Orca rows and
  unattached rows alike (`Thread.workspaceName` = repo, new `Thread.worktreeName`). Too wide for the
  248 px native column (less 6 px slack): the worktree is shortened first, down to one character and
  `...`, then the repo; the agent never is (`text.ts` fitLabel). Three full stops, not `…`: Sony 8x16
  and Cronyx 17 have no `…`. Native text fits little: `[orca-glass/phon.../Claude]`; a pixel font
  fits the same parts in its own widths (`SessionColumns.rightFit`), e.g. Terminus 6x12 draws
  `[orca-glass/phone-lists/Claude]` whole.
  The bridge names an unattached session's folder (`bridge/workspace-label.mjs` localWorkspace): one
  of Orca's worktrees contains it -> Orca's names and Orca's worktree ID (the Workspace picker then
  lists it under the same entry as that worktree's Orca panes); the folder exists -> git's own
  pointers, read as files (a linked worktree's `.git` file and its `commondir`); the folder is gone
  (a retired worktree) -> Orca's removal record (`orca-worktree-removals.json`), else Orca's
  workspaces folder (`orca-data.json` settings.workspaceDir, nested by repo) or the layout the live
  child worktrees show, `<folder>/<repo>/<worktree>`; else the folder's name as before. A folder
  outside Orca's worktrees keeps a `local:` ID (the worktree's or checkout's root; the same hash as
  before, so a saved selection of a session started at the root still matches). The picker's names
  are unchanged: `orca-glass` for a main checkout, `orca-glass / phone-lists` for a child worktree.
  Needs a bridge restart.
- Coordinator, same day: the phone's 'On your glasses' strip left out row 0's range ('1-7 of 7'). Its
  native text is padded with spaces measured for the glasses' font (5 px a space; 9 px in the phone's
  font), so the range wrapped out of its 28 px row. The strip now draws row 0 from its words
  (`glasses-mirror.ts` rowZeroLayout): the button left, the version centred or left out when it would
  touch either side, the range ending 6 px inside the right edge; checked for every module, unread
  count, range and language.
- Not done: G2 and phone check; a live check of the labels and of large transcripts (bridge restart).

## Row 0: unread left, range right; Menu font on the phone (2026-11-30, unreleased)

Eugene: "for the code and email, chat, reader, menu I would like it to show at the right top corner
the group of sessions/emails currently shown i.e. 1-10 of 56. you don't need to show "sessions" at the right to
or # of unread at right top. put the number of unread at the left left next to
email/chat/sessions/reader. ie the email menu would read [Email 388]  HUD Desk 1.0.120.  1-10 of
16,454." Worker row0-range.

- Row 0 of every module list: `[<Module> <unread>]` left (`[Email 388]`, `[Messaging 3]`, `[Reader 2]`,
  `[Coding 4]`; `[Email]` when nothing is unread), `HUD Desk <version>` centred, and on the right the
  items on this page and how many the list holds, `1-8 of 56` (`app/src/session-list.ts` moduleButton,
  rangeLabel). Items are the module's rows, not the Filter rows above them. 'N sessions' and
  'N unread' are gone from the right; a toast still takes the right side for four seconds.
- Unread: Coding counts the sessions of the list marked `/` (all pages; the 3 s activity poll counts
  again and rewrites row 0); Email the unread threads of the label filter; Messaging the unread chats of
  the network filter; Reader the documents never opened. More than 9,999 shows as `9,999+`.
- Totals: Coding the sessions of the list (`codingThreads`: the Sessions setting, then the agent and
  workspace filters); Reader the bridge's `total`; Email and Messaging the bridge's new `total` and
  `totalExact` (docs/email.md: the threads of the last `mail.windowDays` days; docs/chat.md: the chats
  of the network filter). When the bridge cannot give the total, still counting (`totalExact`
  false) or a bridge without `total`: `1-8 of many` (Eugene, 2026-11-30, asked and chose; it was
  `1-8 of 120+` or `1-8`). An empty list: nothing.
- Numbers as the interface language writes them (`formatCount`, Intl.NumberFormat): `16,454`,
  German and Italian and Spanish `16.454`, French `16 454` (Intl's U+202F becomes a plain space, which
  every font draws). Patterns per language (`rangeOf`, `rangeOfMany`): `1-10 of 56` / `1-10 of many`,
  `1-10 von 56` / `von vielen`, `1-10 sur 56` / `sur plusieurs`, `1-10 di 56` / `di molti`,
  `1-10 de 56` / `de muchos`, `1-10 / 56` / `1-10 / 多数` (ja), `56개 중 1-10` / `다수 중 1-10` (ko),
  `1-10，共 56` / `1-10，共多项` (zh-Hans; zh-Hant `共多項`); agent translations. An ASCII hyphen,
  as Eugene wrote it, so every pixel font has it. `of many` fits beside the version in every language
  up to page 10 (widest French `64-70 sur plusieurs`, 175 of 204 px); past item ~1,000 French, German
  and Spanish drop the version (`994-1 000 sur plusieurs`, 211 px).
- Fit (`tests/ui-languages.test.mjs`, native widths): everyday rows (up to 99 unread sessions, 9,999+
  mails, 999 chats or documents; the first pages of a list of up to 99,999) keep all three parts in
  every language; widest button `[コーディング 99]` 174 px of 187, widest range
  `1,200개 중 987-993` 181 px of 204. Past that (a deep page of a long list, `9.991-9.999 von 9.999`)
  the version is left out and button and range never meet, as the pixel-font row 0 already did.
- Fonts stay separate (Eugene, 2026-11-30, cancelling a one-font plan in the same brief: "I think we
  need to go back to separating the fonts for the menus versus the reader pages ... because I do want
  the menu pages to be faster. but this time make sure that the font selection is also available on
  the even app settings"): the menu font (`list-text`, below) and the reader font (`reader-text`).
  The phone's Settings card (Glasses reader) now has `Menu font` beside `Reader font` (it was `Font`),
  the same list (Native first). Menu font saves `list-text`, as the lists' `Font:` row does, and draws
  an open module list on the glasses again at once (a menu-font Compare fonts page moves its '>'); a
  font chosen on the glasses redraws the phone's select. The glasses menus keep `Font: <name>` (with
  `Menu`/`Reader` in front it would pass the 210 px menu row in several languages): in a list's menu
  it is the menu font, in the reader's menu the reader font. Labels in nine languages (agent
  translations): Menu font / Reader font, Menü-Font / Lese-Font, Police des menus / Police du lecteur,
  メニューのフォント / リーダーのフォント, 메뉴 글꼴 / 리더 글꼴, 菜单字体 / 阅读字体, ...
- Not done: G2 and phone check; the phone page shows no range; a filter picker (Filter by Agent,
  Workspace, Label, Network) on the glasses takes a phone menu-font change at its next redraw.

## Sessions: All, Orca, Outside Orca (2026-11-30; renamed Orca Panes / Unattached on 2026-12-01, above)

Eugene: "in filter by session or filter by workspace, we need a toggle to show only orca sessions or
sessions outside orca. because there are a lot of background sessions I cannot see that our clogging
up the sessions list". Worker session-source.

- Setting: `view-origin` in the Even app's storage: `all` (the default; also any unknown value),
  `orca` or `outside`. Shared with the phone page (Filters card, Sessions: All | Orca | Outside Orca).
- Origin of a row, from its bridge handle (`app/src/filters.ts` sessionSource): `local:` = a plain
  Claude Code / Codex session outside Orca (`bridge/local-agents.mjs`), `hermes:` = Hermes
  (`bridge/hermes.mjs`), `chat:` = an Orca chat (`bridge/orca-chats.mjs`), anything else = an Orca
  terminal pane. Orca = panes and chats; Outside Orca = plain CLI sessions and Hermes. Hermes is its
  own app and Filter by Agent already keeps it apart (Hermes Agent lists only Hermes), so it is not a
  fourth choice. A Hermes session running in an Orca pane still has a `hermes:` handle (the gateway's
  row replaces the pane's) and counts as outside.
- Glasses: row 0 of every page of Filter by Agent and Filter by Workspace names all three choices,
  the current one in square brackets: `Sessions: All [Orca] Outside Orca` (Eugene, 2026-11-30: "show
  sessions in a row like Sessions : All [Orca] Outside Orca with the square brackets indicating the
  selection"; `filters.ts` originToggleRow). A click cycles All -> Orca -> Outside Orca; the cursor
  stays on it and the rows below are listed again. Widest state per language, native: ja 343 px of
  544, 45 of the 48 bytes a native picker row keeps; every pixel font draws it whole (at most 55 % of
  the row, es in Galmuri14). Chinese and Japanese say 非 Orca and Korean 비 Orca ("not Orca") for
  Outside Orca, so the row never reads `Orca Orca 以外` (coordinator, 2026-11-30); the word keeps
  the name Orca, which the language test requires, and also reads alone in the right label. Under Orca or Outside Orca the pickers offer only the agents and workspaces with sessions
  there; a saved agent or workspace without stays listed (the agent ticked, the workspace under
  Unavailable) so it can be seen and cleared. Filter by Workspace still opens on Done (now row 1).
- Coding list: the setting, then the agent and workspace filters (`codingThreads`). Row 0 counts the
  sessions under the setting (superseded by row0-range: row 0's range and unread count the list's
  sessions, i.e. after the agent and workspace filters too). Filter by Agent's right label: `[Orca]`, `[Orca · Claude]`,
  `[Outside Orca]`, `[Outside Orca · Claude]` (`session-list.ts` originAgentLabel: the setting whole,
  an unknown agent id shortened with '…' to fit the 242 px column).
- Live counts, read-only through the bridge, 2026-11-30 UTC: 57 rows = Orca panes 14, Orca chat 1,
  plain CLI outside Orca 30, Hermes 12. Coding list with All Coding Sessions: All 45, Orca 15,
  Outside Orca 30 (Hermes Agent: 12 under All and Outside Orca, 0 under Orca).
- Not done: the Ctrl+P finder still lists every session; a G2 and phone check.

## List font (2026-11-30, beta 1.0.120; the phone's Menu font, above)

Eugene: "the main menu also gets the same option of fonts as the sessions themselves, not just the
Native font ... add the font selection to the main menu's context menu too". Worker list-fonts.

- Setting: `list-text` in the Even app's storage, `native` (the default) or a reader font id. It is
  separate from the reader font (`reader-text`): a pixel reader font does not switch the lists, and
  users who already read in a pixel font keep native lists after the update. A removed font moves to
  its replacement, as the reader font does.
- Choosing: every module list's long-press menu ends with `Font: <name>` (menu id 1004, the reader
  menu's label, widest 208 px in French against the 210 px row). It opens Compare fonts with the '>'
  on the list font; a click uses the font and shows the list in it, a double-click goes back.
- Drawn in the font: the Coding, Email and Messaging lists and the Filter by Agent, Workspace, Label and
  Network pickers. Not the Extra dimming list, the Ctrl+, / Ctrl+P lists or the new-session pickers.
- Layout (`app/src/fine-text.ts` fineListLayout, fineListBase, fineListTiles): the reader's four
  288x144 tiles over one blank text container that takes the swipes. Rows are laid out outwards from
  y 144, so no row crosses from the top tiles into the bottom ones. Rows on screen: native 10,
  Terminus 6x12 22, Scientifica 5x11 24, every pixel font at least 12. Coding sessions per page:
  7, 19, 21. Email asks the bridge for up to 20 threads a page. Messaging stays at 8 a page: the bridge
  fixes that (`bridge/beeper.mjs` PAGE_SIZE). Right labels and the count end on one pixel column.
- Writes: a cursor move sends the one tile that changed (two when it crosses y 144), the cursor's
  tile first. Swipes that arrive during a write are drawn together in the next one, and the rest of
  an older drawing is dropped, not sent. A page turn keeps the mounted page (no rebuild) and sends the
  tiles that changed. The busy dot steps every 1 s in pixel lists (`PIXEL_LIST_DOT_MS`; native 500
  ms); 0 there makes it a still dot with no writes.
- Simulator (official, 2026-11-30, `scripts/check-list-fonts-simulator.mjs`, 20 swipes each, swipe
  arrival to write accepted, median/worst ms): native 2.8/5.6 slow, 2.6/3.3 fast; Terminus 6x12
  11.0/20.2 and 10.7/20.8; Scientifica 5x11 11.3/23.4 and 10.4/20.9. About 2 ms of a pixel move is
  the app's drawing; the rest is the simulator's image write. A burst of 20 swipes: 3 writes in every
  font. Page turn: native 8.3 ms (rebuild), pixel fonts 47 ms (4 tiles). On the G2 the published
  host-call timings (`docs/books-rendering-investigation.md`, about 83 ms per text update, 185 ms
  per tile) put a pixel move at about 2.2x native. Not checked on the G2.

## Read marks (2026-11-27, beta 1.0.95)

Markets uses the same gutter marks. A moving dot means a quote is being read. `?` means the read failed, was
limited or returned no price. `/` means the price moved by at least the threshold since you opened the ticker.
`-` means the move is below the threshold or this is the first usable price. The phone mirrors these marks
and lets you set the threshold under Settings > Markets. See [Markets](markets.md).

Eugene: Orca shows a bell for unread sessions and a dot for read ones; Coding should use `/` for
unread and `-` for read, like Email and Messaging. Marks now: `/` unread, `-` read, the moving dot while
working, `?` unknown. Logic: `app/src/coding-read.ts`.

- Orca rows (terminals and Orca chats) carry Orca's own read state from `orca worktree ps`
  (agent `activity.unread`, the sidebar bell, and `activity.sortAt`); `bridge/activity.mjs`
  `orcaReadState` passes them as `unread` and `activityAt`. A chat's row in `orca agent list` has
  no read state, so the bridge takes it from the same session ID in `orca worktree ps`.
- Other rows (plain Claude Code and Codex CLI, Hermes) have no read state anywhere. A row is
  unread when its last write (`lastOutputAt`) is newer than the stamp recorded when it was last
  opened on the glasses. Rows seen for the first time start read, so a first install does not mark
  every old session unread.
- Opening a session records its activity stamp (`coding-seen` in the Even app's storage, at most
  300 entries). Going back to the list records the stamp again, so output produced while it was
  on screen counts as read. All stamps are PC-clock values, never the phone's clock.
- Opening a session on the glasses does not clear Orca's bell. Orca 1.4.277's CLI can clear unread
  for a whole worktree (`orca worktree set --read`), not for one session.
- Limits: a plain CLI session you use at the PC also turns `/` on the glasses, because the bridge
  cannot see that you read it there. Leaving a reader for another module and returning to Coding
  later records the stamp at that later time.
- Live check 2026-11-27 (counts only, new bridge code run read-only against Orca): 22 Orca and
  Hermes rows; idle with the bell 2, idle without 6, working 1, unknown 1, Hermes without a flag 12.
  The bell part needs a bridge restart; until then Orca rows use the new-output rule.

## Module selector (2026-11-26, unreleased)

Row 0 selects the module. The module name is at the left, `Orca-glass <version>`
is centered using measured native text widths, and the active module's count
is at the right. The aligned page uses six text containers. Coding's two
filter rows and seven session slots start at row 1.

Click row 0 to open the module strip. `Tab` and `Shift+Tab` go to the next and previous offered module in the
strip's order, wrapping at both ends. The name updates immediately and the keyboard switch loads the list
after 400 ms. Bridges with no `modules` field offer Coding. The last module is stored on the phone.
Each module retains its page, cursor and filters when switching. Swipe up from
row 1 to row 0, then swipe up again to reach the previous page if there is one.
Double-click from the list goes to the HUD home (2026-12-11), where a double-click closes the app; with Settings >
HUD home off the list's double-click closes the app as before. Coding's firmware menu offers
Refresh sessions, New Session and Usage.

On 2026-11-26, 168 tests and the app build passed. The isolated Even simulator
automation confirmed the six-container Coding home, cursor at row 0, and
Coding-only behavior with a legacy capabilities response. The simulator's
glasses screenshot endpoint returned solid green, so the layout was checked
from container positions and content in the automation log. Physical G2
verification is pending.

## HUD home: start screen and the way back (2026-12-11)

Eugene, 2026-12-11: the HUD home is the screen HUD Desk opens on, with a setting to start on the module list instead;
"when you double click in your modules you end up exiting back to the main HUD". Design, data and drawing:
docs/hud-home/README.md 'Glasses build v1'.

- **Start:** the HUD, in Demo mode too. Phone Settings > HUD home > 'Open HUD Desk on the HUD' off: the module list
  (the saved module, as before). The choice is saved on the phone ('hud-start') and used at the next start. A start
  on the HUD does not wait for the Coding sessions.
- **On the HUD:** a swipe moves the ball along the module rail (it stops at the first and the last module); a click
  (or `Enter`) opens the module under it at its kept page and row; `Tab` / `Shift+Tab` move the ball to the next /
  previous module and wrap;
  `Ctrl+1..5` open a module directly (also the one open last). A double-click ON THE HUD closes the app, as a module
  list's double-click did before the HUD (coordinator review, 2026-12-11: the glasses keep a way out). `Esc`,
  `Backspace` and `u` do nothing there: the keyboard never closes the app.
- **Back to the HUD:** a double-click on any page without a way back (a module's list), `Esc`, `Backspace` or `u` on
  a list, `Ctrl+0` from anywhere. An open module strip still closes first (its own double-click and `Esc`).
- **Settings > HUD home off** (start on the module list): a module list's double-click closes the app, as before the
  HUD; `Esc` and `Ctrl+0` still show the HUD, and the HUD's double-click closes the app.

## Module strip (2026-12-10)

Eugene, 2026-12-10: "i want to click the module at the top left of each page. then when that happens, the entire
top row clears of 'HUD Desk {version} {page of page}' and instead shows the same row of modules in the phone app in
the same order ... Settings is skipped when then the user SWIPES left and right and clicks once to select the new
module. if the text does not fit the top row, we can do short form too."

- **Open:** a click on row 0 of any module list (or `Enter` there). Row 0 loses its button, version and range (or
  Find's label) and shows every module the bridge offers in the phone bar's order, Coding, Email, Messaging, Reader,
  AI Chat, Markets, with the one on screen in brackets: ` Coding  [Email]  Messaging   Reader   AI Chat   Markets `.
  Settings is a phone page, never in the strip. The rows under row 0 do not change. With one module offered, a click
  on row 0 does nothing.
- **Move:** a swipe forward moves the brackets one module right, a swipe back one left; both wrap at the ends. The
  list's cursor stays on row 0 and nothing is read from the bridge. Keys: `Right`, `Down`, `j`, `PgDn` right;
  `Left`, `Up`, `k`, `PgUp` left.
- **Pick:** a click (or `Enter`) on another module switches to it as the phone bar does: its button at once, then
  its list at its kept page and row. A click on the module already on screen, a double-click, `Esc`, `Backspace` or
  `u` closes the strip and row 0 is as before. A double-click in the strip never closes the app.
- **Closed by** the phone choosing a module (the one on screen too), `Tab` / `Shift+Tab` (next / previous module),
  `Ctrl+1..5`, any other key (which then does its usual job), and any other page replacing the list. A repaint of
  the same page (the glasses back in the foreground) and a refresh of the list in place keep it open.
- **Text:** the module under the brackets is `[Name]`; every other one has a space in each bracket's place, so the
  names keep their places when the brackets move (a bracket is 7 px in the glasses' font, a space 5 px). No unread
  counts: the phone bar shows none, a count changing while the strip is open would move the names after it, and the
  module's own row 0 shows its count once it is on screen.
- **Fit:** full names when the whole strip fits row 0: native text in the head container (548 px less 6 px slack,
  measured with the firmware's advances), a pixel font from the button's x to the right column's end in its own
  widths. Otherwise the full name whose short form saves the most is shortened first, one at a time, until it fits
  (i18n keys `moduleCodingShort` .. `moduleMarketsShort`, English `Code Mail Msg Read AI Mkt`). Measured on
  2026-12-10: every pixel font fits all six full names in all nine languages; native Japanese is 611 px with full
  names, so it shows `AI` for AI Chat (527 px). tests/ui-languages.test.mjs checks every language, font, module set
  and cursor position.
- **How the swipes reach the app:** a module list is never a firmware list. Native text, the compact menu and the
  pixel fonts all take swipes in one blank, full-screen event-capturing text container (`menu-input`,
  `fine-input`) and draw the cursor themselves, so the strip takes `SCROLL_TOP` / `SCROLL_BOTTOM` before the list's
  cursor code and no page is rebuilt: native text rewrites the head container (and the right label when it opens or
  closes), the compact menu its body text, a pixel font the top tiles that changed.
- **Other pages:** documents, chats, AI chats and the Markets detail page are text pages with no module name at the
  top and no clickable row 0; the picker lists with their own head (News feeds, a feed, Browse, Recent, Search,
  Share to a chat, the `/` picker) never put the cursor on it. None of them has the strip.

## Earlier changes

Updated: 2026-11-03

Unreleased1.0.17: first menu row starts y28 directly after28px header. Cursor,
right column and marker strip origin move together. Agent list excludes ordinary
shells with no detected agentIdentity or exact-pane agentType, including observed
cmd.exe pane, without a provider allowlist. Live metadata yields four agents
(two Codex, Claude, Pi) and excludes the shell. Native simulator gap verified;
72 tests/build pass. No beta upload while spinner mode diagnosis is pending.
User confirms Filter placement/contextual removal; alignment not yet checked.

2026-11-03 hardware confirmation: User confirms menu text remains stable during up/down swipes on physical G2. Startup/load and screen rejection recovery also confirmed. Spinner/alignment/filter placement are separate checks.

Version1.0.16: Filter by Agent is the first main-list row; its right column shows
All sessions or selected provider. Refresh is second, followed by New Session,
Usage and terminals. Filter is removed from contextual menu; OS controls remain.
First page has up to4 terminals, later pages up to3 so neither page exceeds9 rows.
Activity polls every3s independently of navigation. Marker strips render static
icons and animated Braille above the native title gutter; title text stays native
and stationary. Polling/animation stop on page change or system exit. Persistent
phone label distinguishes Aligned native text from Compact compatibility mode.
The user confirmed1.0.15 opens on both phone and G2;1.0.16 rendering pending.

Version1.0.15 recovery: user still gets rejected-screen status after force-stop.
Initial startup now uses the known small two-text shape, then attempts aligned
menu through rebuild. If rejected, it rebuilds a three-text compact menu with a
separate blank input capture. This keeps text stationary while cursor updates
the compact body; labels are inline and marker images are disabled in fallback.
Successful fallback is retained for subsequent menus during that app run. Phone
Status identifies fallback activation and phone heading shows installed version.
The cursor container is24px wide (previously16), removing a possible firmware
size constraint; exact original hardware rejection cause remains unconfirmed.
68 tests/build pass. Isolated simulator explicitly rejected aligned rebuilds;
fallback native rendering, selection and entry into reader passed. Hardware
acceptance is pending. Do not describe fallback as satisfying right alignment
or animated list Braille, which remain conditional on aligned-layout acceptance.

Version1.0.14 compatibility repair follows G2 startup rejection in1.0.13.
The menu now has six native text containers plus two narrow image strips,
IDs1..8 and layers0..7. Marker text is merged into title text, above the image
strips; capture and selection cursor stay separate. The prior page declared
nine containers and included layer9. Firmware rejection cause is not proven;
this removes both count/range compatibility risks.67 tests/build pass and native
simulator menu/reader navigation works. G2 validation remains pending.

The one-shot startup call is marked consumed before awaiting its result.
If rejected, the error/reconnect path uses rebuild rather than repeating create.

2026-11-03 version1.0.13 supersedes the moving-block1.0.12 trial. A dedicated
blank native text container captures gestures. Static native title/marker/right
columns never receive cursor updates; a separate cursor column alone changes.
Header is Orca-glass VERSION with a right-hand connected count. Refresh has *
and the current filter on its right; session providers occupy a right column,
idle entries use / and active entries have animated Braille. Native text has
no alignment flag, so right columns use measured proportional-width space
padding; actual G2 alignment requires checking. Only Braille dots use images:
two20px-wide strips, serial guarded updates every500ms, no image labels/menus.
All row/title/agent text remains native. The native simulator title/right crop
is pixel-identical after a swipe. User verified1.0.12 speed;1.0.13 hardware speed,
stability and alignment remain pending.

Version1.0.12 is an authorized compact native-text trial. The sessions page uses
one multiline native text container with a `>` selection cursor, following the
pattern described in Nick Ustinov's public UI notes. Four terminals/page and
Previous/Next actions yield at most9 compact lines. Swipe moves selection using
one textContainerUpgrade; rapid moves coalesce to the latest index. Click and
Filter navigation wait for pending writes to finish. No list images or animation
timers. The filter page still uses the native list; reader/voice unchanged.
Titles truncate inside48 bytes while preserving the provider/handle suffix.
63 tests/build pass, including one update per move and rapid-swipe coalescing.
Official simulator compact layout/cursor/session/filter checks passed. G2 speed
check pending; no claim that Books' exact implementation has been reproduced.

The following1.0.11 details are historical and superseded for the session menu.

Version1.0.11 restores native text/list controls after the user reported that
1.0.10 custom image rendering was too slow. No session-list images or animation
/polling timers remain. Firmware owns selection and scrolling. Up to15 terminals
per page; Previous/Next actions keep all terminals reachable.

Header: `Orca-glass VERSION · COUNT connected terminals`, using manifest version.
Refresh: `* Refresh sessions [All sessions]` or selected provider. Session rows
contain status, title, six-character handle suffix and `[Agent]`. Native text has
no independent right-aligned columns; labels are inline. Titles truncate within
63 bytes while preserving handle/provider suffix.

Status: `/` idle, `*` working, `?` unknown, based on exact Orca worktree/pane
activity, updated by Refresh. The image-based Braille list animation was removed;
the separate reader footer spinner is unchanged.

62 tests/build pass, including no list images/timers, native capture/selection,
pagination and long Unicode title suffix retention. Native simulator shows list
and opens selected session. G2 speed confirmation pending. English-only settings
and root /images ignore remain.

## Workspace picker: no title, Recent workspaces first (2026-11-05, beta 1.0.35)

The picker drops its title row and shows ten 27px rows from y4. Page 1: `Done`,
`[x] All workspaces`, a `Recent workspaces` heading with the four most recently
active workspaces, an `Other workspaces` heading and alphabetical rows to fill the
page. Later pages show `Done`, `All workspaces` and eight more alphabetical rows.
Recency is Orca's worktree `lastActivityAt` (passed through `listWorkspaces`) or a
newer `lastOutputAt` of a session in that workspace. Headings are flush left, carry
no cursor column and are skipped by swipes; a recent workspace is not repeated in
the alphabetical list.

With the agent filter set to Hermes, which is not part of Orca, the picker lists only
the workspaces of Hermes sessions (the Orca workspace of a Hermes pane, or a Hermes
profile group) instead of the Orca catalogue. Earlier selections remain visible so
they can be cleared.

## All agents and workspace filters (2026-12-10)

The glasses and phone list **All agents**, **Claude**, **Codex**, other discovered
agents such as **Cursor**, then **Hermes Agent**. All agents includes Hermes.
Each named agent shows its own sessions. Under Orca Panes, Hermes Agent appears
only when it is the saved agent choice. Under Unattached, it also appears when
there are Hermes sessions.

All agents shows the Orca workspace sections first, followed by Hermes Bots,
Sessions and Scheduled jobs. A named Orca agent opens the Orca workspace sections
and Hermes Agent opens the Hermes sections. The two existing saved preferences
apply independently in All agents. A saved `view-workspaces` selection limits
Orca and other non-Hermes rows, and a saved `view-hermes-workspaces` selection
limits Hermes rows. Each group defaults to All. This preserves existing picks
and includes all Hermes sessions for users who had only saved Orca workspaces.
Picking a workspace changes its group's preference. All workspaces clears both
preferences from All agents or just the active group's preference from a named
agent.
