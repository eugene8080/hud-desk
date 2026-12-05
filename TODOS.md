# Orca Glass TODOs
Updated: 2026-11-26

Current beta: **1.0.89** (Chat translation per line; Chat formatting as plain text). Public: **1.0.36**. Phone-off chats confirmed on G2 in 1.0.50. Narrower small fonts (5px and 6px) confirmed wrapping on G2 in 1.0.51; Departure Mono 7px wrap still pending. App brightness and the font list are pending a G2 check.
Workspace-filter preview approved, released and retired with merged worktree cleanup.
Future visual changes require preview approval before beta upload.
Completed/superseded release notes: [history](docs/todo-history.md).

## Open work

- [ ] **Reader library folders: browse and open on demand (2026-12-05).** Eugene: "can the even app have an option to
  add a folder on the PC or in a cloud location such as onedrive Dropbox, Google drive, where users store all of their
  reading material. and instead of loading all these documents you can just navigate around this directory before
  selecting the PDF or document you want to read." Worker reader-browse (Claude, branch eugene8080/reader-browse):
  library folders in the Reader's settings.json (phone: Settings > Reader > Library folders; suggestions Documents,
  Desktop, OneDrive, Dropbox, Google Drive), GET /api/reader/browse (one folder, lstat only, no links), POST
  /api/reader/open (a document on demand; PDF on the text layer first, then Marker/Claude/Codex per the setting in the
  background; online-only files show 'Downloading from <client>'), GET /api/reader/recent; glasses: the Reader list's
  first row 'Browse PC folders'; phone: Home > Reader 'Library' card. Bridge changed (BRIDGE_VERSION at release).
  Main (beta 1.0.195) merged into the branch 2026-12-05: an EPUB in a library folder opens through reader-navigate's
  EPUB conversion (Contents work), and Settings > Reader's types line says EPUB. Merged 2026-12-05, beta 1.0.196
  (bridge 1.0.196).
  Open until Eugene's G2 check: add a OneDrive or Google Drive folder, browse it, open an online-only PDF (the
  download message, then the text), read on, see Marker's text the next time it opens, and open an EPUB from it.
  [Library folders](docs/reader.md#library-folders-2026-12-05)
- [ ] **Reader: contents, pages, bookmarks, find, EPUB (2026-12-05).** Check on the G2 with a PDF and an
  EPUB. Open Contents, follow a chapter and a link, jump by page or percentage, use Back to where I was,
  save and delete a bookmark, run Find and return to the saved location after reopening. Include native and
  a small font, and voice input if enabled. Merged 2026-12-05, beta 1.0.195 (bridge 1.0.195).
  Reader-toc worker 2026-12-05 UTC: reopen the existing no-outline PDF on G2 after the next release, confirm
  Contents says Printed with part and chapter rows and that the jumps land on the intended physical pages.
  Check that lettered sections stay one level below their part, and that selecting a section jumps past
  the running header to the section title. Repeat after the Marker conversion.
  [Reader navigation](docs/reader.md#navigate-on-the-glasses)
- [ ] **Change a chat's engine; Ask AI without the calendar** (2026-12-05). On G2, open an AI chat, long-press
  **Engine**, select a different model and send a follow-up. Check the **Now** line, both answers' engine/model
  labels, and the new model in the list. Check Antigravity's grouped model and separate Effort picker in phone
  Settings and on G2. With **New chats** on, confirm a fresh Reader **Ask AI…** chat starts
  with Calendar off, and a fresh standalone chat starts with it on. Merged 2026-12-05, beta 1.0.194 (bridge
  1.0.194). Open until Eugene's G2 check.

- [x] **Bridge restart with two logon sessions (2026-12-05).** Problem: `npm run bridge:restart` for
  bridge 1.0.191 stopped the bridge and started the **HUD Desk Bridge** task (LastTaskResult 0), but with
  two logon sessions (one `Down`, one Active remote) the Interactive launch went to the Down session;
  no process appeared in the Active session and `/healthz` never answered until the coordinator started
  `scripts/start-windows.ps1` with the task's command in that session. Worker restart-session (Cursor):
  when the task-start health wait fails and nothing is listening/supervising, restart starts the task's
  exact command in the current session and reports `Started via: this session (...)`; glasses Coding
  errors use the module label and offline wording for network failures. Open until the coordinator's
  next live `npm run bridge:restart` with the two sessions still present (expect health after the
  this-session path, or `Started via: task` if the task lands in the Active session). Do not log off
  session 1 unless Eugene chooses to.
  DONE 2026-12-05 (main ddcdff1, beta 1.0.193): with both sessions, a piped `npm run bridge:restart` returned exit
  0 after 82 s ('Started via: this session (... session 1 Down, session 3 Active ...)', health 200 after 1.5 s);
  two earlier live tries found the 5.1 quoting bug and the inherited pipe, both fixed by the worker. Eugene ran
  `logoff 1`; session 1 stayed 'Down'.

- [ ] **AI Chat on large documents (2026-12-05).** On bridge 1.0.190, Gemini refused a Reader PDF
  converted to 659,339 characters and 661,039 UTF-8 bytes before sending it. The worker adds per-model
  token budgets, excerpt-based answers and a bounded whole-document mode. Open until a live check on
  that 27 MB PDF confirms that a large-window Gemini model takes the full text and that a smaller
  window gives a labelled answer from excerpts. Merged 2026-12-05, beta 1.0.192 (bridge 1.0.192).
  [AI Chat context and storage](docs/ai-chat.md#context-and-storage)
- [ ] **Previews completed when Chrome returns (2026-12-05).** Problem (Eugene, 2026-12-05): with Chrome closed on
  the PC, a subscriber article shared from the phone is saved as a preview and stays one; Fetch again never used
  Chrome. Worker chrome-retry (Claude, task_c75b091968b6, branch eugene8080/chrome-retry): Fetch again goes through
  Chrome when a profile is eligible (`retry=refetch`); a listed site's preview saved while Chrome was away is marked
  and asked of Chrome when a profile next checks in (24 h window, 10 per pass, once per return, `retry=returned`);
  sharing a preview again keeps its text until the new fetch ends (docs/reader.md 'When the PC's Chrome is closed,
  and Fetch again'). Merged 2026-12-05, beta 1.0.191 (bridge 1.0.191, restarted). Open until Eugene's live
  check: close Chrome on the PC for more than 3 minutes, share a subscriber article of a listed site from the phone
  (expect '[Web|Paywall]', the phone row '... · fetched again when the PC's Chrome is open', and the log line
  `chrome retry id=<id> marked`); open Chrome and expect `chrome returned (wake): 1 retries queued` and
  `engine=browser ready ... retry=returned` within about a minute, the article in full; also tap Fetch again on a
  preview with Chrome open and expect `retry=refetch`.

- [x] **Chrome fetch waits for loading placeholders (2026-12-05).** Problem: with bridge 1.0.189 and
  extension 1.0.7, a news article shared from Android arrived through the PC's Chrome (`wake=push`,
  claimed_to_page ~2 s, `paywall=present`) whose markdown's last block was exactly `Loading...`. The same
  page fully loaded on the phone shows an italic contributor credit in that place; the site's script fills
  that element after the body, and the push wake copied before it ran. Worker loading-placeholder (merged,
  beta 1.0.190, bridge 1.0.190 restarted): extension 1.0.8 holds the background-job copy while the article region has an element whose whole
  visible text is a loading placeholder (`loading` / `loading...` / `loading…`), until it fills, or 2.5 s of
  a complete tab (`quiet`), or 5 s from first sighting regardless of tab status (`cap`), or 3 s before the
  budget (same hold clock as the paywall wait). Hidden placeholders do not hold. The bridge drops any leftover
  placeholder block from article markdown on every path, and logs
  `placeholder=<filled|quiet|cap|budget> wait=<ms>ms`. Toolbar / bookmark copy unchanged. Open until Eugene's
  live check: load extension 1.0.8, share an article that used to end with `Loading...`, and expect the credit
  line (or no `Loading...` block) with `placeholder=filled` or the bridge drop.
  DONE 2026-12-05 ~07:20 UTC (bridge 1.0.190, extension 1.0.8): the same article shared again came in with no
  `Loading...` block (`placeholder=filled wait=3944ms`, ready 8.8 s), but the credit line itself is not in the
  markdown: the placeholder went away and the extraction (Readability or the page cleaning) drops the credit
  element. Cause not examined; Eugene, 2026-12-05: not a huge problem if that line is missing.

- [x] **Chrome fetch starts on a push (2026-12-05 UTC).** Extension 1.0.7 and the bridge now use a
  private WebSocket notice to start Chrome jobs, with the 30-second alarm as fallback. After release and
  extension reload, share one allowed link and then three together from Android. Check that the
  `browser timing` lines show `wake=push`, the first claim starts within seconds, and later claims follow
  the preceding capture without a 30-second gap. Keep this open through the owner's live timing check.
  DONE 2026-12-05 ~06:45 UTC (bridge 1.0.189, extension 1.0.7 in both profiles): one Android share, then three;
  all four `wake=push`, queued_to_claimed 6-7 ms, claimed_to_page 1.3-3.3 s, ready 1.4-3.4 s after the share
  (1.0.6 with the 30 s alarm: 21.5 s and 43.1 s); both profiles took jobs (two tags); all `paywall=present`, full
  text (1,211 to 4,730 characters). Was 9-53 s on the same day before the push wake.

- [x] **Chrome fetch waits for paywalled text (2026-12-05).** Problem: on 2026-12-05 the subscriber's Chrome profile
  sent teasers (624 and 670 characters) for two shared articles. The same articles sent with the toolbar button
  after the text showed came in full: extension 1.0.5 copied before the site's script filled the declared paywalled
  part (verified). Worker paywall-wait (Claude, task_0d4eccdbbfcb, branch eugene8080/paywall-wait), extension 1.0.6:
  the fetch tab runs the bridge's own schema.org reading (extension/lib/page-access.js). When a declared part is
  missing, the extension holds the copy until the part fills, or 4 s of a complete, unchanged tab, or 3 s before
  the 23 s budget ends. Pages without a declared paywall are copied as before. The bridge logs `profile=<6 hex>`
  and `paywall=<outcome> wait=<ms>ms` (docs/reader.md 'Fetch through the PC's Chrome'; docs/worklog.md
  2026-12-05). Merged 2026-12-05, beta 1.0.188 (bridge 1.0.188, restarted). Open until Eugene's
  live check: load extension 1.0.6 in both profiles (remove and re-add if a Reload does not take), share a paywalled
  article from Android, and expect it in full with the subscriber profile's line reading `paywall=appeared` or
  `paywall=present`.
  DONE 2026-12-05 06:26 UTC (bridge 1.0.188, extension 1.0.6): two new Android shares came in full (3,253 and
  9,633 characters), log `paywall=appeared wait=2220ms` (1.0.5 would have copied the teaser) and
  `paywall=present wait=0ms`. Both were taken by the second profile: the subscriber profile had lost its site grant
  when the extension was removed and re-added (granted again by him afterwards).

- [x] **Reliable test suite (2026-12-04).** Worker flaky-tests (Claude, task_2e0fcf980655, branch
  eugene8080/flaky-tests): the tests that failed only in loaded full runs now check orders of events with held fakes or
  an injected clock, not elapsed time; two product races fixed in bridge/ (an early 413 now reaches the client:
  bridge/server.mjs respond(); a folder scan asked for during a scan gets one more pass: bridge/reader.mjs scan()).
  Full runs before -> after: 10 of 14 failed -> 0 of 20 (docs/worklog.md 2026-12-04 'worker flaky-tests' has the
  per-test causes and rates). Merged 2026-12-04, beta 1.0.187 (bridge 1.0.187, restarted). Watch: reader-files / reader-page 'as whole files', the Hermes threshold and the
  setup-macos EPERM were not seen in the 14 runs before; if one comes back, its output goes into this item.
  Rule for new tests: assert the order of events (hold the slow fake, then check what answered), never a stopwatch
  bound, unless the test is a stated performance budget.

- [x] **Send to HUD Desk from Android's share sheet and a desktop Chrome extension (Eugene, 2026-12-04).**
  Worker capture-ready (Codex, task_9584050b1560): extension 1.0.5 captures interactive articles while Chrome
  is still loading and reports a fixed detail for navigation errors and timeouts. The bridge uses the article
  headline or Open Graph title and removes repeated intro blocks. After merge and bridge update, Reload the
  extension and verify that an Android subscriber share and a bookmark send show the article heading and text.
  Worker ext-cleanup (Codex, task_b96de8f0e646): extension 1.0.4 cleans up obsolete host grants and shows
  the last Chrome fetch failure code and UTC time. It also fixes session rule ID overflow at high Chrome tab IDs.
  After merge and bridge update, Reload and open the
  extension options in the Work profile, check the cleanup count, and share a subscriber article again.
  Worker job-claim (Codex, task_2236872cf607) built multi-profile Chrome fetch in extension 1.0.3. After merge,
  release and bridge restart, Reload the extension in both profiles, save the chosen domains on the phone
  and grant each site only in the Chrome profile signed in to it. Share a subscriber article from Android
  with both profiles running, then remove the site grant and check the bridge fallback.
  2026-12-04: desktop extension works on his PC (Bloomberg page sent in full); the Android share sheet gave only the
  teaser (link fetched without his login). Worker paywall-share (Claude, task_195abe609857) merged, beta 1.0.182;
  bridge restarted 2026-12-04; needs Reload of the extension (1.0.1) in his Work profile and his paywalled share check.
  Extension also installed in the dedicated profile (setup code: his paste). Worker pc-fetch (Codex,
  task_2d1967f547cf): listed subscription sites fetched through the PC's logged-in Chrome; merged, beta 1.0.183
  (bridge 1.0.183, extension 1.0.2). Needs: bridge restart, Reload of the extension in both profiles, his
  site list on the phone (bloomberg.com saved 2026-12-04) and each site's access grant in the extension options, a
  real Android share. Bridge restarted 2026-12-04. Worker job-claim (Codex): claim only with the site grant (two
  profiles), teaser from one copy does not end the job: merged, beta 1.0.184 (extension 1.0.3).
  Extension 1.0.4 (beta 1.0.185, 2026-12-04): rule-ID overflow fixed (every real capture had failed), stale
  grants removed, failure codes. Extension 1.0.5 (beta 1.0.186): DOM readiness instead of tab status,
  visible-headline titles, duplicate blocks dropped. DONE 2026-12-04 (bridge 1.0.187): after he removed and
  re-added the extension in his Work profile (a Reload alone did not work for him; cause not known), three
  Bloomberg shares from Android came back through his Chrome in full (11-53 s), titled by the visible headline,
  no repeated blocks. Not checked: two Chrome profiles at once, the bridge fallback after a grant is removed,
  the options page's removed-grants count.
  Worker send-share (Claude, task_a4f49cded621), merged 2026-12-04: POST /api/reader/link, the share
  target under /share/, extension/ (loaded unpacked), `npm run send:code`, the phone's Settings > Reader > Send to
  HUD Desk parts (docs/reader.md 'Share from other apps and the desktop extension'). Beta 1.0.181,
  bridge version 1.0.181; bridge restarted 2026-12-04 (share app answers). Then: his checks (he installs the extension himself): install from Chrome
  on the phone and share a link from an app (if HUD Desk is missing from the share sheet, suspect the :8443 port:
  WebAPK), load the extension unpacked, paste the setup code, send a page and a link; site/ and store/ texts (his
  approval).
  Paywalled links (Eugene, 2026-12-04: the Android share kept only two paragraphs of a Bloomberg article): worker
  paywall-share (Claude, task_195abe609857) on branch eugene8080/paywall-share: teaser detection from schema.org
  isAccessibleForFree / wordCount, archive first then a 'Paywall' partial document, the link route's waited answer
  for the share page and the extension, more share payload shapes, the extension's key check without a 400
  (docs/reader.md 'Paywalled links'). Then: merge, BRIDGE_VERSION, beta, bridge restart (his approval), Reload the
  extension (1.0.1); his check: share the same kind of paywalled article from the phone (expect 'Only the start came
  through' and '[Web|Paywall]'), then send the page with the bookmark and see it fill the same document.
- [ ] **Extra dimming (2026-12-04).** Beta 1.0.179 introduced the Off–14 scale in nine languages and kept the saved
  ink. The dimming-grid worker put all levels on one page and added the picker to the five module lists' long-press
  and Ctrl+, menus (merged 2026-12-04, beta 1.0.180). Check the picker, menu and native and pixel-font list dimming on G2, and check the
  phone Settings row against a previously saved level. The old label still appears in `site/index.html`, `store/gallery.html`,
  `design/style-lab/lab.js` and the stepper comment in `design/style-lab/phone.css`. Those edits await approval.
- [ ] **Bridge update notice for self-hosters (Eugene, 2026-12-04: 'yes dispatch it').** Worker bridge-update
  (Codex, task_8f0092a0490f; be2f57e + 7a85046, merged 2026-12-04, beta 1.0.175): bridge/version.mjs BRIDGE_VERSION 1.0.175 in
  capabilities, a phone Settings notice for an older bridge, `npm run bridge:update`, docs, the beta release
  guard; 7a85046 also fixes an AI engine cache race from startup-speed (a probe started before a settings
  change could store the old list). Worker notice-threads (Cursor, task_96da20de2782): Settings bar warn dot
  (`--warn`) while an update is available, notice line `--warn-text`, red still wins when the bridge is down;
  phone tests cover show/hide/demo/red-wins. Open: check the notice against an older bridge and that it clears
  after an update of a self-host clone; live Windows scheduled-task and macOS LaunchAgent update runs; Eugene's
  phone check of the warn dot.
- [x] **Slow cold start (Eugene, 2026-12-04: 'the startup screen is on for very long').** CONFIRMED on his G2
  2026-12-04 (1.0.178): startup 834 ms (h32 t0 c31 d789), Email open 470 ms (bridge 28 ms, 1 read; glasses
  441 ms). The rest is the glasses draw; no further work planned. Cold bridge calls on
  the serial startup path: threads ~1 s, capabilities 1.4-5.7 s (AI engine probe), Email home 2.3-2.6 s.
  Worker startup-speed (Cursor, task_949704972739), merged 2026-12-04, beta 1.0.174: app overlaps capabilities with health,
  skips threads when the start module is not Coding, diagOk carries h/t/c/d step ms; bridge capabilities
  concurrent + AI engine SWR (10 s) warmed at listen. Bridge restarted 2026-12-04 (his approval): capabilities
  still 1.3-1.5 s after a pause (another await). Email still 8-10 s per account on 1.0.174 (Eugene). Worker
  mail-warm (Claude, task_550fc0b9f334), merged 2026-12-04: summaries kept across order refreshes while Gmail's
  historyId is unchanged; idle label/search selections answer from kept ids (`stale`, the app reads again; 12
  idle kept per account, Inbox always kept and refreshed); mail lists + first 16 Inbox summaries warmed at
  listen; capabilities serves Orca, image-read, Chat-feature and proxy probes from kept values; Diagnostics keeps
  an 'Email open' line (total, bridge ms and reads, glasses draw ms). Beta 1.0.176; bridge restarted for it
  2026-12-04 (capabilities 34-68 ms; Email 7-31 ms once warm). Worker notice-threads (Cursor, task_96da20de2782):
  GET /api/threads starts the Orca listing and the process scan together; both SWR (kept while a refresh runs;
  process warmed at listen); excluded still from the Orca half being served. Fake timings (Orca 400 ms, process
  1.0 s): after a pause 5 ms (before sequential ~1.4 s; live was 2.3-2.8 s). Merged 2026-12-04, beta 1.0.177; bridge restarted 2026-12-04 (threads 17-78 ms after a pause). Needs:
  Eugene's G2 check of the 'Email open' and startup lines; live /api/threads after the restart. Not changed: no
  app-side first-page cache for Email as start module (the bridge warm at listen should cover it).
- [ ] **Even platform: Widgets, notifications and unused SDK calls (2026-12-04; Eugene asked whether Even's
  docs hub.evenrealities.com/docs/build/ and /docs/learn/claude-code hold anything useful).** Source: the
  public MIT repo even-realities/everything-evenhub (its Claude Code plugin is Markdown skills only).
  - Widgets (skill added 2026-11-28; Even App 2.5.0+, min_sdk 0.0.16, which we have): one Dashboard card
    (352x288, Expanded 576x288, at most 8 text and 4 image containers) in the same .ehpk, filled by the
    PHONE APP fetching `data.endpoint` every 60 s or more. The endpoint is one fixed HTTPS URL in the
    package; settings can fill only query parameters; no Authorization header. So the store build cannot
    point it at each user's own bridge. Routes: (a) a stateless redirect service run by Quiet Signal (GET
    follows up to 5 redirects; it would see the bridge host and a widget key, not the counts); (b) a
    personal build with Eugene's bridge address under a separate package id (a store/beta install of the
    same id takes precedence over a private build); (c) none. Untested: whether the phone app's native
    requests reach a tailnet host. The simulator does not preview Widgets. DECISION: Eugene.
  - Notifications: POST polling of a fixed `notify.endpoint` (no redirects), a queue keyed by the glasses
    serial; shown only while no plugin runs on the glasses; title 100 / body 1000 characters. Needs a
    server that answers itself, so for the store build it means a Quiet Signal queue holding notification
    text (against 'no server'; a privacy-policy change). Personal-build route as above. DECISION: Eugene.
  - [x] Built on the glasses-status-fixes branch: onDeviceStatusChanged/getDeviceInfo show connection and
    battery in phone Settings and slow the glasses reader poll from 1 s to 30 s only when known away.
    An off-head reading requires a prior worn reading in the session. Device status needs a G2 check
    because the simulator never sends it.
  - [x] Built on the glasses-status-fixes branch: foreground exit and phone hide clear a missed release
    and cancel pending voice input. Foreground enter repaints the open page.
  - [x] Built on the glasses-status-fixes branch: startup, rebuild and text upgrade failures log SDK
    validation reasons or record that the validator accepted the rejected payload.
  - Still open: pickImageFromAlbum/captureImageFromCamera (a photo into AI Chat or a chat) and timeouts
    on bridge calls. The docs' background snapshot/restore API is absent from SDK 0.0.16.
  - Testing: simulator `--aid` feeds a PC audio device as the glasses mic (end-to-end voice test); CLI 0.3.1
    (2026-12-04) adds only Widget checks; app/package.json uses it since the personal-widget branch.
  - Personal vs everyone (2026-12-04, Eugene asked for the comparison). Shared by both: a bridge route
    with counts as display strings, a widget-only read key (never the pairing token in a URL), the
    widget layout/manifest, evenhub-cli 0.3.x (its pack validates Widgets; its README: 'Private HTTPS
    hosts are valid'). Personal: a second package id (no hyphens), manifest generated at pack time from
    .local values (the tailnet host never in tracked files), `evenhub create` in Eugene's account, the
    build stays Private ('only its own developer sees it'); notifications served by the bridge itself
    (queue keyed by the glasses serial). Everyone, Widget: the store package plus a stateless forwarder
    Quiet Signal hosts (redirects only to https://*.ts.net:8443/api/widget, no logs), a privacy-policy,
    website and listing change, a new public review. Everyone, notifications: a stateful queue service
    holding notification text (or content-free text) keyed by glasses serial, bound through the Widget's
    data request; the policy's 'no developer collection' line changes. Open facts: whether the Even
    app's native requests reach a tailnet host; whether a Widget in the main package raises its
    min_app_version to 2.5.0. Answered 2026-12-04 (Eugene's screenshots): his Even app is 2.5.0 and his G2
    firmware 2.5.0.14, so his phone meets the Widget minimum. Eugene (2026-12-04) chose the PERSONAL route and
    approved both steps (evenhub-cli 0.3.1; the private app, created by the coordinator after review).
  - [ ] **HUD Desk Personal: MERGED to main 2026-12-04 (branch `eugene8080/personal-widget`, worker task
    task_a09fbf99ca98, Claude).** See [docs/personal-build.md](docs/personal-build.md). Bridge: `widget.enabled` (off by default),
    a read-only widget key (bridge/.widget-key), GET /api/widget (display strings), POST /api/notify (queue per
    bound glasses SN: agent 'needs your input' / 'finished', calendar 'starts in 10 min'). Widget template in
    personal/widget/; `npm run personal:pack` writes .local/personal/hud-desk-personal-<version>.ehpk (package id
    com.eugene8080.huddeskpersonal, free per `pack --check` on 2026-12-04). evenhub-cli is 0.3.1: the store package
    of 93c3594 packs byte-identical with 0.2.0 and 0.3.1; this branch's store package keeps min_app_version 2.2.10
    and no widget/. DONE 2026-12-04: beta 1.0.173; `widget.enabled` true in Eugene's bridge/config.local.json
    (not live until a restart); `npm run personal:pack` with his origin (min_app_version 2.5.0, warnings []);
    `evenhub create` (HUD Desk Personal, build 1.0.173 Private) and `promote 1.0.173 --to beta` for that app
    (tester: Eugene's phone account, invited 2026-12-04; a new app's beta is not shown without an Active
    tester). Bridge restarted 2026-12-04 (his approval; routes answer).
    WIDGET WORKS on his phone (2026-12-04: live counts and the next event over the tailnet). Notifications: the
    Even app polls /api/notify without a valid SN. The worker added header diagnostics and the default-off
    `widget.notifyWithoutSn` option: merged, on in his config.local.json, live after the 2026-12-04 restart
    (notify POST now answered as the no-SN poller). The header log shows the Even app sends
    x-evenhub-recipient-id, not x-evenhub-device-sn. NOTIFICATIONS WORK on his G2 (2026-12-04: two pop-ups,
    agent 'finished' notices). WIDGET PARKED 2026-12-04 (Eugene: 'let's get rid of the widget for now.
    better to focus efforts on the main app'). Pop-ups removed too (same day, his request): widget.enabled
    and notifyWithoutSn false in his config.local.json (routes 404 after the next restart); he uninstalls
    HUD Desk Personal on the phone; the private Even Hub app stays. Parked ideas: one item with its text (Card title + 2 lines, Expanded the
    full text: agent waiting for input, latest finished agent's last reply, newest chat, next meeting; a
    tap cannot open the app, per Even's docs); bind by recipient id and turn notifyWithoutSn off; Beeper
    notices; the card's empty line; why this coordinator session's turn end showed idle without
    finishedAt.
  - Fixes: RELEASED in beta 1.0.172 (worker glasses-status-fixes, Codex; 1bce751 + 65e012f). Status line
    CONFIRMED on his phone 2026-12-04 ('Glasses: connected · 59%'); 'in case' / 'not worn' not tested; the
    30 s pacing and the hold reset have nothing visible to check (he reports lag or a stuck hold if seen).
  NOT done: no install on Eugene's phone.
- [x] **Antigravity AI Chat (2026-12-03).** Beta 1.0.169, bridge part live. Eugene (2026-12-03): "I tested anti
  gravity and tested the calendar fetch it works".
- [x] **Swipe the phone's glasses preview (2026-12-03).** Beta 1.0.170. Eugene (2026-12-03): "swipe and dark works".

- [ ] **Send to a chat (Eugene, 2026-12-02, on beta 1.0.153).** BUILT on branch `eugene8080/share-to-chat` (worker
  share-to-chat, task task_5474cfc25c78), not merged: a Reader document from the glasses' long-press menu or the
  phone's share panel, and the glasses picture from the phone, to one Messaging chat through Beeper, reviewed first,
  sent once per send id; the picture sheet shows only options that work (no long-press hint; Copy picture only where
  the clipboard takes a PNG). See [Send to a chat](docs/reader.md#send-to-a-chat-2026-12-02). Open: merge, beta, a
  bridge restart (new routes and Beeper allowlist shapes), Eugene's first real send (no real Beeper send was made).

- [x] **Email after leaving Demo (2026-12-01):** Isolate Demo preferences, recover retired mailbox and
  label filters, and prune retired Messaging and Coding filters. Verified with synthetic bridge and
  controller fixtures. Coordinator owns the beta rollout and bridge restart.

- [ ] **Sharing, chosen by Eugene (2026-12-01; after beta 1.0.147; no server, the user chooses what to share).** RELEASED
  in beta 1.0.153 (2026-12-01; worker sharing, task task_ae982589d2d6, 61a2d7e merged): all three
  items; see [Sharing](docs/reader.md#sharing-a-document-the-glasses-picture-the-mail-signature-2026-12-01). Open: merge,
  beta, a bridge restart (Save on the PC routes), Eugene's first try on the phone (Settings > Help > Diagnostics shows
  which share path the Even WebView took: share sheet, clipboard, text box). Glasses long-press menu: no Share row (the
  share sheet and the clipboard need a tap on the phone page). Context:
  he asked whether converted Reader documents (today .local/reader/docs/<id>.md on the PC, never uploaded) could be
  shared with other users or with a 'transcribed by HUD Desk' note to promote the app. A hosted sharing network was
  declined for now (hosting, moderation, privacy policy, copyright of shared third-party documents).
  1. **Share/export a Reader document:** Markdown or text through the phone's share sheet (Web Share API in the Even
     WebView is unverified: fall back to copy text / save to a PC folder), with an optional footer 'Converted on Even G2
     with HUD Desk · https://eugene8080.github.io/hud-desk/' (on by default, one-tap off, remembered).
  2. **Share what my glasses see:** an image of the current glasses screen as see-through green over a scene with a
     small HUD Desk mark (builds on the Home glasses strip of 1.0.147).
  3. **Optional mail signature:** 'Sent from my glasses with HUD Desk' on replies composed on the glasses; off by
     default; nine languages.

- [ ] **Gmail sign-in (2026-11-30):** Verify a live sign-in after merging the shared HUD Desk OAuth
  flow and restart the bridge to load the new account. Existing mailboxes keep the client that issued
  their token. See [Email setup](docs/email-providers.md).

- [ ] **Queued by Eugene (2026-11-30, 'don't do this now but queue it for later'):**
  1. **Email: Gmail categories as filters.** DONE in beta 1.0.144 (bb6d5e9). Primary, Promotions, Social, Updates, Forums, as in the Gmail app's
     drawer (Gmail system labels CATEGORY_PERSONAL, CATEGORY_PROMOTIONS, CATEGORY_SOCIAL, CATEGORY_UPDATES,
     CATEGORY_FORUMS), in the glasses Filter by Label picker and the phone, with their unread counts. IMAP
     mailboxes have no categories: hide the rows there.
  2. **Email: Yahoo and Outlook.** Guided Yahoo, AOL, iCloud, Fastmail and custom IMAP setup is implemented.
     Yahoo compatibility is covered by synthetic fixtures. The live Yahoo account check is pending:
     2026-12-01 Eugene's first run was refused (AUTHENTICATIONFAILED) and his Yahoo Security page offers no
     'Create app password' (2-step verification off; Yahoo limits the option to eligible accounts and browsers).
     Waits on Eugene: turn on 2-step verification / a recognized browser, then retry. Fallback: 'Sign in with
     Yahoo' over IMAP XOAUTH2 (Yahoo lists AUTH=XOAUTH2) needs Yahoo's commercial mail-access review
     (mail-r/mail-w scopes, form at senders.yahooinc.com/developer/developer-access): Eugene's call, not started.
     Outlook.com / Microsoft 365: SKIPPED for now (Eugene, 2026-12-01). Graph chosen; the app registration needs a
     directory, which needs an Azure subscription (quietsignal.app@outlook.com exists; nothing registered).
  3. **Phone Settings: choose the AI for the other AI features.** Today Messaging translation, AI Readout and AI
     Labels always use the local Ollama model (translationModel / visionModel). Add a choice per feature between
     the local model and the engines that already have keys or logins (Gemini, OpenRouter; Claude, Codex, Cursor
     where they can take a picture), through the cloud proxy, with the same 'cloud only when chosen' wording.
     Other AI already in the app: PDF conversion (has its own engine setting: Marker, text layer, Claude,
     Codex), AI Chat (engine per chat), voice input (Whisper, local) and Cantonese voice notes (FunASR, local):
     ask Eugene whether those should join the same setting.

- [ ] **Node 24.15.0 crashes on Windows: update Node on both PCs (2026-12-05).** Cause of the file-level 'test
  failed' with no subtest named (tests/local-agents.test.mjs 2026-11-27, tests/chat-share.test.mjs 2026-12-05, and
  in worker flaky-tests-2's runs reader-chrome-retry, reader-archive, hermes, list-pdf, reader-routes): the test
  file's process ends with exit code 0xC0000409 (fail-fast), no output and no event-log entry. A 15-line script with no project code (a local HTTP
  server, 10 POSTs each on a new connection, close) does the same in 16 of 3,840 runs on Node 24.15.0 (2 of 600 when
  run one at a time); the client side crashes, a long-running server did not (about 38,000 requests). Node 24.16.0,
  24.23.0 and 22.23.5: 0 of 3,840 each. 24.16.0 moved libuv 1.51.0 -> 1.52.1. Not a test race; nothing in the tests
  can prevent it. The bridge's 2026-12-02 crash at boot (0xC0000409, cause unknown) is probably the same defect.
  Waits on Eugene/the coordinator: install the current 24.x (24.23.0 on 2026-12-05) with nvm-windows on the bridge PC
  and the laptop, then `npm run bridge:restart` so the bridge runs on it. Details: docs/worklog.md 2026-12-05 'worker
  flaky-tests-2'.

- [ ] **Email row overlap (2026-11-27):** in the store fixture, 'Field Notes Daily - Morning briefing:
  picture of the week' runs into its time '23:05' with no gap (simulator, beta 1.0.95). The title
  fit should leave the label gap. Not investigated yet.

- [ ] **Launch posts (2026-11-27):** drafts for r/EvenRealities, Even Discord, r/ClaudeAI,
  r/beeper, Show HN, X, a note to Even and a 45 s video script in
  [store/launch-posts.md](store/launch-posts.md). Gate before posting: Even approves 1.0.94;
  setup run on a second PC; demo clip recorded from the store fixture. Done 2026-11-27: branch
  renamed `main` (GitHub default), Issues enabled. Eugene posts from his own accounts.

- [ ] **Windows self-host setup (2026-11-27):** one-command setup and eho3 pairing
  implemented. See [docs/self-host.md](docs/self-host.md). Real installation on a
  separate PC and phone pairing with a build that supports eho3 remain to be checked.

- [ ] **Public relay for self-hosters (2026-11-27):** implementation and local checks in
  `docs/relay.md`. A relay host and origin remain to be chosen. A release needs the exact
  origin in the network manifest and a packaged WebView check on a phone.

- [x] **Coding without Orca (2026-11-27):** discover plain Claude Code and Codex CLI sessions,
  read their saved conversations, and resume closed sessions for reviewed replies.
  See [configuration and reply checks](docs/local-agents.md). Fake CLIs verify the resume path.

- [ ] **HUD Desk listing (2026-11-27, beta 1.0.91):** done: rename, tagline, icon, description,
  screenshots, Usage bars, bridge restart (task 'HUD Desk Bridge'), repo eugene8080/hud-desk,
  privacy text, Japanese text. Portal privacy attachment stays as it is (Eugene, 2026-11-27: "no
  update to privacy statement needed"). Eugene 2026-11-27: Usage bars confirmed on G2; he submitted the
  listing for review himself (public build pending Even's review). Open: Japanese text needs a native reader.
  Public release only on his request.
- [ ] **Super app: Coding, Email, Chat, Reader in one app -- Chat live since the 2026-11-27 reboot:**
  2026-11-27 beta 1.0.67: mailbox toggle + no blank chat rows; G2 check pending. Eugene confirmed
  the Email loading screen and Chat. Next: Chat voice messages (show, click to transcribe, optional
  translation to English 'original (English)'), local Whisper multilingual + Ollama. Dispatched
  2026-11-27 to Codex worker ctx_137af82cfd06 (task_5245b1c8f2ee, worktree chat-voice, run
  run_5b2c33f58055); no real message transcribed by agents; production bridge not restarted.
  2026-11-27 reboot restarted the bridge: Chat offered and read live (counts only). Bridge fix for the
  over-eager mail loading flag (unread scan excluded) needs an approved restart. G2 checks pending:
  Chat list/reader and the first real voice reply (Eugene's own), Email loading dot.
  2026-11-27 beta 1.0.66: Eugene picked Dots 1/2 (now the only style) and confirmed the first Email
  open fills (1.0.65). G2 check of the Email loading dot pending. Beeper token in
  .local/beeper-token.txt + beeper block in config.local.json: needs an approved bridge restart, which
  also makes the bridge's loading flag live. Glasses 'connection lost' screen: firmware, not fixable
  in the app with SDK 0.0.16 (an SDK request to Even is possible, not filed).
  2026-11-26 Chat built (merged 4e7f417). Waits on Eugene: Beeper token in .local/beeper-token.txt,
  then the coordinator adds the `beeper` block and restarts the bridge (ask) for a read-only check.
  2026-11-26 beta 1.0.63: pick a reader Background on G2 (Compare backgrounds), then remove the
  other options. Consent done, bridge restarted (supervisor 43672, server 52048); both mailboxes read
  live. G2 check of 1.0.62 pending. Workers: reader highlight + font removal, Chat (Beeper token
  from Eugene needed), global Cursor tab names (pc-settings). Open question from Eugene: Email when
  the bridge PC is off (options in the 2026-11-26 reply; no decision yet).
  2026-11-26 Eugene: voice works on G2 (1.0.61). Beta 1.0.62: [Coding]/[Email] row 0, address
  headings, Filter by email address (phone + glasses picker), account letters. Personal account in
  config; waits on Eugene's consent (scripts/mail-auth.mjs --account personal) and a bridge restart
  (ask). Next: Chat (needs an Orca Glass Beeper token minted by Eugene).
  2026-11-26 beta 1.0.61: phone module switch + Filter by Label, glasses voice label search,
  cached-rows switching (679f1aa, merged a631660). Bridge restarted (supervisor 70236, server
  80148); reflow/history fix live. Pending: Eugene's G2 check of voice search and switch time.
  2026-11-26 Eugene on G2: live mark-read works; layout works; Coding switch ~2 s, Email ~1 s;
  email rows ended early. Bridge fix 62d1e31 (reflow hard-wrapped plain text, cut Outlook/
  wrote: quoted history) waits on a bridge restart (ask Eugene). App worker
  ctx_d8670365bba1 building: phone module switch + Filter by Label, voice search in the label
  picker, cached-rows switching. Then beta 1.0.61. Future: Filter by email address on the
  phone. `store/features.md` is the Even Hub paste source; `store/description.ja.txt` stale.
  2026-11-26 beta 1.0.60 uploaded/promoted (206,235 bytes). Bridge restarted with Eugene's
  approval (supervisor 78988, server 17624); work-account consent done; live read-only
  check: modules coding+email, labels and first Inbox page load, cf-ray and loopback Host
  both 403. Built by two Codex workers (bridge c76b828, app b269735), merged fe10bb9.
  Open: (1) Eugene's G2 check: switch to Email on row 0, pick labels, read a long
  newsletter; (2) live mark-read on a thread Eugene names, then confirm in Gmail web that
  it is read and no label changed; (3) the first list after a bridge restart can be empty
  for a few seconds (3 s cold-start rule) -- check how the glasses show it; (4) after G2
  confirmation, tell Eugene the messenger-glass Gmail facade can go back to Beeper-only
  (messenger-glass TODOS #14). E2/C/R not started. See `docs/email.md`.
  2026-11-27 self-host Email: Gmail API with a user-owned Google project, or IMAP/SMTP with an app
  password. Bridge routes verified with fake transports. Live provider and OAuth checks are pending.
  Setup and provider differences are in `docs/email-providers.md`.

- [ ] **Quick Tunnel fixed metrics port -- next restart verification:**
  2026-11-10 pin `tunnel/quick.yml` to loopback 127.0.0.1:20261, outside the
  default 20241..20245 range and PMS's 20251. All launch paths share this config.
  Live tunnel intentionally retained: the prototype app-loading QR is static
  and is not automatically regenerated. Apply at the next planned tunnel restart
  or reboot, then check 20261/ready and regenerate the private prototype QR if
  needed. See `docs/windows-android.md` for launch audit and restart safety.
  Verified: cloudflared's config-driven `tunnel ready` targets 20261 (expected
  connection refusal until restart); 158 Node tests plus 16 Python helper tests,
  app build and doctor pass. PMS PID 50832 unchanged before/after, 20251/ready
  HTTP 200 with readyConnections=4; Orca Glass PID 22564 unchanged on 20241.
  No tunnel/bridge restart, PMS changes, QR regeneration or beta release: this
  changes only the tunnel configuration, not the app package.

- [ ] **Japanese and macOS support -- J1 (UI) and J3 (fonts) in beta 1.0.48; J2 voice code in tree; J4 listing; macOS source+CI done, hardware open:** user 2026-11-10 chose "Both,
  Japanese first". Plan and progress: docs/i18n-mac-plan.md, paths in docs/macos.md.
  macOS stages 1-3 committed 2026-11-10 (platform layer, launchd/setup scripts, GitHub
  Actions). Verified on Windows CI paths + 158 tests; macOS job runs tests, build and
  healthz smoke only. Not verified: Mac Orca/G2/mic, LaunchAgent, J2 on glasses, J4.

- [ ] **Small text in the reader (pixel / mono image tiles) -- G2 check pending:**
  2026-11-09 G2 1.0.40: fonts fine, 1px frame good, all checkerboards blotchy, tiles draw
  one by one on page turn, scanner confirmed good. Page-turn ms from Settings log pending.
  2026-11-09 beta1.0.39 uploaded/promoted (75,794 bytes). Revision: whole screen incl. status row as four 288x144 tiles;
  Spleen 6x12 / 8x16 / JetBrains Mono (FreeType mono bitmap) menu names; display test
  pattern for the 640x350-panel vs 576x288-canvas question. 136 tests; simulator verified.
  2026-11-09 user approved; beta1.0.38 uploaded/promoted (94,654 bytes; fonts add ~40KB).
  user 2026-11-09 asked for more text per page at about half size, switchable from the
  long-press menu, JetBrains Mono plus a monospace pixel font, status row smaller only
  if it uses no tiles and keeps an animated spinner. Built for the reader: Spleen 6x12
  and JetBrains Mono 10px (each on its own whole-pixel grid) as four image tiles; status row stays native (cannot shrink;
  spinner native ASCII because the four tiles use all image slots). 136 tests/build pass.
  Simulator verified (captures in .local/), preview LEFT OPEN. Pending: approval, beta,
  G2 legibility and page-turn speed. Voice review/Usage not converted yet. See
  docs/session-reader.md.

- [ ] **Phone page: Filter by Agent, Filter by Workspace, Usage -- phone/G2 check pending:**
  2026-11-06 user approved preview; beta1.0.37 uploaded/promoted (54,819 bytes), public
  1.0.36 Published. 135 tests pass; prototype dist restored; no bridge restart.
  user 2026-11-06 asked for a more usable phone page after reviewing OcuClaw's phone app
  (YouTube screenshots); dark theme kept. Built: Home (collapsible connection bar,
  Filters, Usage with Computer/Phone/Absolute and bars, reply box) and Settings (setup,
  log). Filters share the glasses' saved selections and redraw each other; shared helpers
  in app/src/filters.ts. 135 tests/build pass. Phone preview (scripts/phone-preview.mjs,
  Orca tab Phone Preview, http://127.0.0.1:8796/?code=demo) LEFT OPEN; headless captures
  checked (demo, Hermes/Absolute, unpaired). App-only: beta upload after approval, no
  bridge restart.

- [ ] **Hermes questions (clarify): answer from the glasses -- first real answer pending:**
  user 2026-11-05 asked to build it after answering the AMC questions in Telegram.
  Built 2026-11-05: an open single-select question is the reader's choice menu (Click
  for choices or say the option number, then confirm); the bridge answers with
  clarify.respond using the exact choice text, only if the gateway's open prompt still
  has the same id. Open-ended questions take a spoken reply; multi-select and approvals
  stay in Telegram/Desktop. 134 Node + 16 Python synthetic tests pass. Bridge restarted
  2026-11-05 (supervisor72872, server71132, whisper71672 --vad), local/stableHTTPS
  healthz ok; live read-only check lists 11 Hermes sessions, no question open. No app/
  beta change. Pending: the user's first real answer from the G2. See docs/hermes-bridge.md.

- [ ] **Separate Hermes and Orca filters; Hermes picker Bots / Sessions / Scheduled jobs;
  new Filter by Agent page -- G2 confirmation:** user approved; beta1.0.36 uploaded/promoted
  (51,971 bytes), public remains1.0.23; bridge restarted (supervisor55704, server80588,
  whisper10560 --vad), local/stableHTTPS healthz ok. user 2026-11-05: on 1.0.35 Hermes mode still mixed Orca items. Now Filter by
  Agent is a text page '<-, Hermes Agent, divider (not selectable), All Orca Sessions,
  Claude, Codex, other Orca agents'. Hermes Agent shows only Hermes sessions and opens
  the Hermes workspace page (selection saved as view-hermes-workspaces); every other
  choice shows only Orca sessions and opens the Orca page (view-workspaces). 132 tests
  pass; simulator verified agent page, divider skip, Hermes list, Orca list and Orca
  page. Earlier picker detail:   (beta AND bridge restart), then G2:** user request 2026-11-05, matching Hermes Desktop
  (7 bots, 2 sessions, 2 scheduled jobs). Bridge: each Hermes session joins one group
  -- Desktop chat = its own Session, cron run = its job (run title starts with the job
  name, same profile), anything else = its profile's Bot. Bot name = profile.yaml
  ui_meta.title; jobs = <profile>/cron/jobs.json; listWorkspaces appends every bot and
  job (marked hermes) so bots/jobs without sessions still show. Session list label is
  now the bot name, e.g. [Grand Master Bot/Hermes]. Picker: Hermes mode shows only these
  sections (recency order); Orca mode no longer lists Hermes groups. Read-only live check:
  7 bots, 2 sessions, 2 jobs (FEHD has no run yet), exactly as Desktop. Old saved
  'hermes-profile:' selections show under 'Other selections' to clear. 132 tests pass;
  simulator verified both pages. Preview OPEN on page 2. Not released.

- [ ] **Hermes — G2 confirmation:** PR #2 merged as5a48a6f; beta1.0.28 live
  (49,867 bytes), bridge restarted and stableHTTPS lists15 Hermes sessions.
 113 tests/build/doctor and synthetic native interaction checks pass. Worktree
  and local/origin feature branches deleted after merge; preview captures kept
  in main .local/hermes-merged-preview. Physical reading and a real user-confirmed
  Hermes reply remain unverified; no autonomous live prompt/resume/reply sent.
  See [implementation](docs/hermes-bridge.md) and [review](docs/hermes-pr-review.md).
- [ ] **Public listing screenshots — user uploading:** 2026-11-05 portal confirms
  public1.0.36 Live. Eight fresh native1.0.36 screenshots, fictional data, are ready
  in store/screenshots; gallery/listing updated. User takes over portal upload;
  new set not saved by agent. Await persisted screenshot confirmation. Private-PC
  limitation remains, self-service setup and generated-policy issues remain open.
  See [listing status](store/listing.md).
- [ ] **Monitor native popup request:** [GitHub #44](https://github.com/even-realities/everything-evenhub/issues/44)
  and [Discord thread](https://discord.com/channels/1301124787740868620/1484753075590664332/threads/1567124600658202754).
  Await maintainer response/API guidance. Primary use case: hold-to-talk with more
  visible transcription rows; closing Send/Cancel must not move/reset session text.
- [ ] **Monitor scroll-to-bottom / auto-follow request:** [GitHub #45](https://github.com/even-realities/everything-evenhub/issues/45)
  and [Discord thread](https://discord.com/channels/1301124787740868620/1484753075590664332/threads/1567124754475909202).
  Await maintainer response/API guidance for following newest LLM output while
  preserving the user's position when reading older text.

- [ ] **Main-response-only filtering:** tool records/internal reasoning and terminal
  footer chrome are filtered, but public assistant progress commentary remains.
  Final-only filtering was requested earlier and is not implemented.2026-11-04
  user now requests some progress; a compact live activity line is prepared, while
  broader assistant-commentary condensation remains open. See
  [reader details](docs/session-reader.md).

## Optional verification / known limitations

- [ ] **Automatic startup after a real reboot:** sign-in task and manual task
  launch verified; no real reboot/recovery check recorded. This is a verification
  gap, not a current startup failure. Orca must be running.
- [ ] **Idle title retention:** fix and synthetic idle/incarnation tests passed;
  no explicit long-idle G2 confirmation recorded. Monitor for recurrence of
  "Codex ready" replacing the session name; no new failure reported.
- **Other provider conversations:** list/filter discovers Pi, Cursor and OpenCode,
  but safe terminal conversation parsing currently recognizes Codex/Claude only.
  Unknown formats cannot be claimed as fully supported readers. Claude live
  testing remains prohibited without explicit authorization.

## Completed / confirmed

- [x] Workspace picker without title, ten rows, Recent workspaces first, cursor skips
  headings -- user confirms beta1.0.35 on G2, 2026-11-05. (Its Hermes-only list did not
  meet the need; superseded by the separate Hermes/Orca pages row in Open work.)
- [x] Silent hold no longer transcribed as 'you' (Whisper Silero VAD) — user confirms
  on G2 'Could not hear anything' for silence and normal transcription, 2026-11-05.
- [x] Swipe down on the last page refreshes the reader (beta1.0.32) — user confirmed
  done, 2026-11-05.
- [x] Usage reset-time modes Computer/Phone/Absolute (beta1.0.27) — user confirmed
  done, 2026-11-05.
- [x] Swipe-only menu paging, no Previous/Next rows (beta1.0.26) — user confirmed
  done, 2026-11-05.
- [x] Claude five-hour/weekly and Cursor monthly usage (beta1.0.23) — user confirmed
  done, 2026-11-05.
- [x] Open a session at the top of the latest response — user confirms beta1.0.33
  works on G2, 2026-11-05.
- [x] Typed '❯ 1) / 2)' message no longer shown as Claude choices (bridge/choices.mjs
  rejects menus with later reply/prompt/input footer) — user confirms on G2 using
  this Claude session, 2026-11-04.
- [x] Reader without title row, seven chat rows, two-digit Page X of Y fits (6px
  right slack) — user confirms beta1.0.31 works on G2,2026-11-04.
- [x] Full-width text with measured firmware glyph widths (reader wrap552/560px,
  list titles to their label, flush-right labels) — confirmed with beta1.0.31 on G2,
  2026-11-04. See [reader details](docs/session-reader.md).
- [x] Even Hub description and repository README refreshed for beta1.0.27,
  with public1.0.23 distinction; saved portal text verified after reload2026-11-04.
  Hermes branch health/status checked without submitting agent input.
- [x] Workspace multi-filter and [workspace/Agent] session labels â€” user confirms
  beta1.0.25 works on G2,2026-11-04. Follow-up removes paging rows; tracked above.
- [x] Claude saved chat / blank-reader recovery, concise working progress and
  numbered-input feature group â€” user confirms beta1.0.24 works on G2,2026-11-04.
  Overall release accepted; native/voice/stale-question edge cases also covered by
 91 synthetic tests and simulator checks. See [reader details](docs/session-reader.md).
- [x] Full-width session reader â€” user confirmed on G2, beta1.0.22,2026-11-03.
  Native wrapping uses560px body at x8, padding0; fixed50-character wrapping removed.
- [x] Remaining native-menu checks â€” Display off/Brightness/Close, moving dot,
  and no displaced slash when a working session is selected; user marks the
  remaining G2 checklist done2026-11-03. No further checks pending for these items.
- [x] Three contextual actions (Refresh sessions, New Session, Usage) work on G2
  â€” user confirmed2026-11-03 for beta1.0.21.
- [x] Bold vertical bar is gone â€” user confirmed resolved2026-11-03; exact cause
  not established. No further scrollbar-removal work required for this report.
- [x] Compact native-text session menu trial â€” user marks done2026-11-03.
- [x] Menu compatibility diagnosis and smaller markers â€” user marks done2026-11-03.
- [x] Phone Failed to fetch follow-up â€” user marks resolved2026-11-03.
- [x] Android/G2 startup/load rejection recovery; menu speed and stationary text.
- [x] Count/filter/provider alignment, no blank title row, plain cmd.exe excluded.
- [x] Three-row transcription, native footer text, voice completion/chat retention.
- [x] Terminal UI chrome/merged-space fixes; Working/Waiting and reader animation.
- [x] Dynamic agent filtering, English-only fork and /images ignore.
- [x] Codex usage restored; user confirmed working in the conversation.
- [x] Orca-workspace terminal policy and simulator placement.
- [x] Private beta installation/update flow established; current1.0.23 uploaded.

## Deferred / closed scope

- [Even SDK requests](docs/sdk-feature-requests.md): native scroll controls/offset
  preservation, voice overlay/STT, contextual submenus, text controls and optional
  scrollbar visibility. Main popup/auto-follow requests filed with user authorization
  as GitHub #44/#45 and separate Discord threads; links/status in that document.
- Six-row overlay and app-managed Click paging cancelled; separate review screen
  removed. Single Click in a session stays no-op except voice review Send.
- Native Even AI router abandoned in favour of custom Orca Glass UI. Old native
  Terminal pairing/QR trials are historical, not active blockers for this beta.
- Direct mobile-protocol transport deferred; public marketplace preparation is
  now requested (profile/assets only), with the release work listed above.
- Historical numbered-choice trials are not a current task; do not submit agent
  input for verification without authorization.
