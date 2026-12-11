# Orca Glass TODO history

## Closed 2026-12-11 (moved from TODOS.md by the coordinator)

- [x] **Reader in airplane mode (worker reader-airplane, 2026-12-11; beta 1.0.266): Eugene's airplane test.** Eugene on
  1.0.265: "I tested airplane mode and the reader module disappeared." With the fix: turn airplane mode on, start HUD Desk
  from Coding (or any module), and check that (1) the glasses' Coding page reads 'Cannot reach your PC' / 'Reader works
  from the phone's copy', (2) a click on row 0 opens the strip with Reader in it, Tab and Ctrl+4 reach it too, (3) the
  Reader lists the documents opened in the last 30 days with `[PDF|On phone]` and one opens, (4) the phone bar shows the
  Reader button and its page lists the same copies. docs/reader.md 'Reading without the PC'.
  Closed 2026-12-11: Eugene, "confirmed 1.0.266 reader works in airplane mode".
- [x] **Coding in Orca's chat view (worker coding-chat-wrap, 2026-12-11; beta 1.0.257).** Narrow hidden panes read
  from the transcript or Orca's agent read; narrow screens rejoin at their own width. Closed 2026-12-11: Eugene,
  "viewing orca chat view works". Known gaps stay as written in docs/session-reader.md 'Orca chat view: narrow panes
  and hard wraps' (an unbound Codex pane reads its rejoined screen; choice menus parse the narrow screen).

## Closed 2026-12-07 (moved from TODOS.md by the coordinator)

- [x] **Ctrl+6 = phone Settings (Eugene, 2026-12-07: "keyboard : ctrl + 6 should be settings. we stop at Ctrl +
  5").** Worker ctrl6-settings (Cursor; app only; merged, beta 1.0.208): Ctrl+6 shows the phone's Settings page
  (the bar's Settings button; the glasses stay); Ctrl+6 again shows the module page; Ctrl+1..5 keep the phone
  on Settings (his 2026-12-03 rule). The ? page row 'Modules, Settings' in nine languages. Waits on Eugene's
  phone check. Not done: site/index.html and the store gallery still say Ctrl+1-5 (a site push needs his OK).
  Closed 2026-12-07: Eugene checked all three points on beta 1.0.208 ("yes all three work"). The
  site and store gallery still say Ctrl+1-5.

- [x] **Keyboard button red when keys stop (Eugene, 2026-12-07: "the even app's keyboard button needs to be a
  very obvious warning color when the keyboard is not connected"; he chose option 1, red fill, "only on a phone
  that has used a keyboard"; after 1.0.206 stayed grey for him: "it just needs to be red even if 'never
  connected'").** Workers key-warning (Cursor, beta 1.0.206) and key-red-always (Claude, beta 1.0.207); app
  only: red fill whenever keys are not arriving, on every phone from the first start; green dashed outline
  after the tap; green while keys arrive;
  Settings > Bluetooth keyboard 'Red keyboard button when keys stop' (on by default). Waits on Eugene's phone
  check: red at app start and after a screen lock, dashed after the tap, green on the first key, the switch
  off gives grey, both themes.
  Closed 2026-12-07: Eugene checked all six points on beta 1.0.207 ("all 6 work").

## Closed 2026-12-05 (moved from TODOS.md by the coordinator)

Each item is as it stood in TODOS.md on 2026-12-05, followed by the reason it closed. Items closed as
superseded were not confirmed on the G2.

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
  CLOSED 2026-12-05 UTC (coordinator cleanup): done 2026-12-05 (beta 1.0.193): see its DONE line.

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
  CLOSED 2026-12-05 UTC (coordinator cleanup): done, live-checked 2026-12-05: see its DONE line.

- [x] **Chrome fetch starts on a push (2026-12-05 UTC).** Extension 1.0.7 and the bridge now use a
  private WebSocket notice to start Chrome jobs, with the 30-second alarm as fallback. After release and
  extension reload, share one allowed link and then three together from Android. Check that the
  `browser timing` lines show `wake=push`, the first claim starts within seconds, and later claims follow
  the preceding capture without a 30-second gap. Keep this open through the owner's live timing check.
  DONE 2026-12-05 ~06:45 UTC (bridge 1.0.189, extension 1.0.7 in both profiles): one Android share, then three;
  all four `wake=push`, queued_to_claimed 6-7 ms, claimed_to_page 1.3-3.3 s, ready 1.4-3.4 s after the share
  (1.0.6 with the 30 s alarm: 21.5 s and 43.1 s); both profiles took jobs (two tags); all `paywall=present`, full
  text (1,211 to 4,730 characters). Was 9-53 s on the same day before the push wake.
  CLOSED 2026-12-05 UTC (coordinator cleanup): done, live-checked 2026-12-05: see its DONE line.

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
  CLOSED 2026-12-05 UTC (coordinator cleanup): done, live-checked 2026-12-05: see its DONE line.

- [x] **Reliable test suite (2026-12-04).** Worker flaky-tests (Claude, task_2e0fcf980655, branch
  eugene8080/flaky-tests): the tests that failed only in loaded full runs now check orders of events with held fakes or
  an injected clock, not elapsed time; two product races fixed in bridge/ (an early 413 now reaches the client:
  bridge/server.mjs respond(); a folder scan asked for during a scan gets one more pass: bridge/reader.mjs scan()).
  Full runs before -> after: 10 of 14 failed -> 0 of 20 (docs/worklog.md 2026-12-04 'worker flaky-tests' has the
  per-test causes and rates). Merged 2026-12-04, beta 1.0.187 (bridge 1.0.187, restarted). Watch: reader-files / reader-page 'as whole files', the Hermes threshold and the
  setup-macos EPERM were not seen in the 14 runs before; if one comes back, its output goes into this item.
  Rule for new tests: assert the order of events (hold the slow fake, then check what answered), never a stopwatch
  bound, unless the test is a stated performance budget.
  CLOSED 2026-12-05 UTC (coordinator cleanup): done 2026-12-04; its watch list and the rule for new tests moved to the open item 'Load-only test failures (2026-12-05)'.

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
  CLOSED 2026-12-05 UTC (coordinator cleanup): done 2026-12-04 (Android shares arrive in full through the PC's Chrome); its 'not checked: two Chrome profiles at once' was seen live 2026-12-05 (both profiles took jobs); each later Chrome fetch change had its own item, all closed 2026-12-05.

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
  CLOSED 2026-12-05 UTC (coordinator cleanup): confirmed on his G2 2026-12-04 (startup 834 ms, Email open 470 ms).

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
  CLOSED 2026-12-05 UTC (coordinator cleanup): Widget and notifications built, worked on his phone and G2, then parked by Eugene 2026-12-04; the still-open SDK calls moved to the open item 'Even platform: unused SDK calls'.

- [x] **Antigravity AI Chat (2026-12-03).** Beta 1.0.169, bridge part live. Eugene (2026-12-03): "I tested anti
  gravity and tested the calendar fetch it works".
  CLOSED 2026-12-05 UTC (coordinator cleanup): confirmed by Eugene 2026-12-03.

- [x] **Swipe the phone's glasses preview (2026-12-03).** Beta 1.0.170. Eugene (2026-12-03): "swipe and dark works".
  CLOSED 2026-12-05 UTC (coordinator cleanup): confirmed by Eugene 2026-12-03.

- [ ] **Send to a chat (Eugene, 2026-12-02, on beta 1.0.153).** BUILT on branch `eugene8080/share-to-chat` (worker
  share-to-chat, task task_5474cfc25c78), not merged: a Reader document from the glasses' long-press menu or the
  phone's share panel, and the glasses picture from the phone, to one Messaging chat through Beeper, reviewed first,
  sent once per send id; the picture sheet shows only options that work (no long-press hint; Copy picture only where
  the clipboard takes a PNG). See [Send to a chat](docs/reader.md#send-to-a-chat-2026-12-02). Open: merge, beta, a
  bridge restart (new routes and Beeper allowlist shapes), Eugene's first real send (no real Beeper send was made).
  CLOSED 2026-12-05 UTC (coordinator cleanup): merged 2026-12-02 (6f6abc7, beta 1.0.154); Eugene's first real send 2026-12-02; a web article's text added in beta 1.0.155 (1fc690f).

- [x] **Email after leaving Demo (2026-12-01):** Isolate Demo preferences, recover retired mailbox and
  label filters, and prune retired Messaging and Coding filters. Verified with synthetic bridge and
  controller fixtures. Coordinator owns the beta rollout and bridge restart.
  CLOSED 2026-12-05 UTC (coordinator cleanup): ticked; released.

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
  CLOSED 2026-12-05 UTC (coordinator cleanup): released in beta 1.0.153; Eugene's first try 2026-12-02 (Save on the PC worked, the picture sheet offered no Share); share-to-chat (beta 1.0.154) shows only the options that work.

- [ ] **Gmail sign-in (2026-11-30):** Verify a live sign-in after merging the shared HUD Desk OAuth
  flow and restart the bridge to load the new account. Existing mailboxes keep the client that issued
  their token. See [Email setup](docs/email-providers.md).
  CLOSED 2026-12-05 UTC (coordinator cleanup): done 2026-12-03: `npm run mail:connect` for both accounts with the shared HUD Desk client, both mailboxes read (docs/worklog.md 2026-12-03 'Google project move done').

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
  CLOSED 2026-12-05 UTC (coordinator cleanup): item 1 done (beta 1.0.144); item 2 moved to 'Email: Yahoo live check'; item 3 moved to 'Local or cloud AI in phone Settings' (worker ai-local-cloud).

- [ ] **Intermittent test (2026-11-27):** `tests/local-agents.test.mjs` fails about one full
  `npm test` run in three with a file-level 'test failed' (no subtest named); it passes 6/6 when run
  alone. Likely an async leak or timing under parallel load. Not investigated yet.
  2026-12-04 (task flaky-tests): not seen in 34 full runs (14 before and 20 after that task's fixes, incl. CPU load
  and --test-concurrency=64); left open, unchanged.
  CLOSED 2026-12-05 UTC (coordinator cleanup): not seen in 34 full runs on 2026-12-04; watched under the open item 'Load-only test failures (2026-12-05)'.

- [x] **Coding without Orca (2026-11-27):** discover plain Claude Code and Codex CLI sessions,
  read their saved conversations, and resume closed sessions for reviewed replies.
  See [configuration and reply checks](docs/local-agents.md). Fake CLIs verify the resume path.
  CLOSED 2026-12-05 UTC (coordinator cleanup): ticked; released.

- [ ] **HUD Desk listing (2026-11-27, beta 1.0.91):** done: rename, tagline, icon, description,
  screenshots, Usage bars, bridge restart (task 'HUD Desk Bridge'), repo eugene8080/hud-desk,
  privacy text, Japanese text. Portal privacy attachment stays as it is (Eugene, 2026-11-27: "no
  update to privacy statement needed"). Eugene 2026-11-27: Usage bars confirmed on G2; he submitted the
  listing for review himself (public build pending Even's review). Open: Japanese text needs a native reader.
  Public release only on his request.
  CLOSED 2026-12-05 UTC (coordinator cleanup): public builds approved since (public 1.0.171 published 2026-12-04); the Japanese text check moved to 'Japanese and macOS support'.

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
  CLOSED 2026-12-05 UTC (coordinator cleanup): all four modules live and used on his G2 (Chat voice messages merged in beta 1.0.69 on 2026-11-27; Email open 470 ms on his G2 2026-12-04). The open question moved to 'Email when the bridge PC is off'. Step (4), telling Eugene that the messenger-glass Gmail facade can go back to Beeper-only, was done in chat 2026-12-05.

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
  CLOSED 2026-12-05 UTC (coordinator cleanup): obsolete: beta 1.0.73 (2026-11-27) removed the Quick Tunnel (Tailscale only); the bridge restart that day ran no tunnel or cloudflared process.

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
  CLOSED 2026-12-05 UTC (coordinator cleanup): superseded: the font set was reworked from 2026-11-10 (Eugene removed Spleen and JetBrains Mono); the current font checks are in CLAUDE.md 'Waiting on Eugene'. Closed as superseded, not as confirmed.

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
  CLOSED 2026-12-05 UTC (coordinator cleanup): superseded: the phone page was rebuilt several times after beta 1.0.37; Usage bars confirmed on his G2 2026-11-27. Closed as superseded, not as confirmed.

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
  CLOSED 2026-12-05 UTC (coordinator cleanup): moved to 'Hermes on the G2' under Optional verification.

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
  CLOSED 2026-12-05 UTC (coordinator cleanup): moved to 'Hermes on the G2' under Optional verification.

- [ ] **Hermes — G2 confirmation:** PR #2 merged as5a48a6f; beta1.0.28 live
  (49,867 bytes), bridge restarted and stableHTTPS lists15 Hermes sessions.
 113 tests/build/doctor and synthetic native interaction checks pass. Worktree
  and local/origin feature branches deleted after merge; preview captures kept
  in main .local/hermes-merged-preview. Physical reading and a real user-confirmed
  Hermes reply remain unverified; no autonomous live prompt/resume/reply sent.
  See [implementation](docs/hermes-bridge.md) and [review](docs/hermes-pr-review.md).
  CLOSED 2026-12-05 UTC (coordinator cleanup): moved to 'Hermes on the G2' under Optional verification.

- [ ] **Public listing screenshots — user uploading:** 2026-11-05 portal confirms
  public1.0.36 Live. Eight fresh native1.0.36 screenshots, fictional data, are ready
  in store/screenshots; gallery/listing updated. User takes over portal upload;
  new set not saved by agent. Await persisted screenshot confirmation. Private-PC
  limitation remains, self-service setup and generated-policy issues remain open.
  See [listing status](store/listing.md).
  CLOSED 2026-12-05 UTC (coordinator cleanup): superseded: public 1.0.171 published 2026-12-04 with the current listing (store/listing.md); the portal's screenshots were not re-checked by an agent.

- [ ] **Monitor native popup request:** [GitHub #44](https://github.com/even-realities/everything-evenhub/issues/44)
  and [Discord thread](https://discord.com/channels/1301124787740868620/1484753075590664332/threads/1567124600658202754).
  Await maintainer response/API guidance. Primary use case: hold-to-talk with more
  visible transcription rows; closing Send/Cancel must not move/reset session text.
  CLOSED 2026-12-05 UTC (coordinator cleanup): closed by Even 2026-12-04 on GitHub #44: outside their planned SDK scope.

- [ ] **Monitor scroll-to-bottom / auto-follow request:** [GitHub #45](https://github.com/even-realities/everything-evenhub/issues/45)
  and [Discord thread](https://discord.com/channels/1301124787740868620/1484753075590664332/threads/1567124754475909202).
  Await maintainer response/API guidance for following newest LLM output while
  preserving the user's position when reading older text.
  CLOSED 2026-12-05 UTC (coordinator cleanup): moved to 'Even SDK request: scroll-to-bottom and auto-follow' with Even's 2026-12-04 acknowledgement.

- [ ] **Idle title retention:** fix and synthetic idle/incarnation tests passed;
  no explicit long-idle G2 confirmation recorded. Monitor for recurrence of
  "Codex ready" replacing the session name; no new failure reported.
  CLOSED 2026-12-05 UTC (coordinator cleanup): no recurrence reported from 2026-11-04 to 2026-12-05.

## G2 confirmation — 2026-11-05

User reports "yes everything works". Current checked-in release is1.0.34,
following Claude's nine-chat-row/status-row/full-screen voice release. Record
this as overall G2 acceptance of the current reader feature group, including
book-style paging and nested-list display. Close the1.0.34 release-check row
and the superseded1.0.29 book-reader row. This is not an individual edge-case
certification or confirmation of unrelated usage/Hermes checks. Earlier dated
implementation details remain historical. No runtime change or new release.

Archived: 2026-11-03

This is the historical implementation log, not the active task list. Older pending
labels describe evidence at that time; they do not reopen superseded, cancelled,
or subsequently confirmed work. Use [current TODOs](../TODOS.md) for current status.
The compact native-text session menu trial was marked done by the user at cleanup.

# Orca Glass work
Updated: 2026-11-03

## Current hardware checks

This list supersedes older pending statuses in the dated history below.

- **Plain-shell exclusion:** confirmed2026-11-03; user reports cmd.exe is gone
  from the G2 sessions list after Refresh. Header gap removal hardware-confirmed2026-11-03: user reports no blank row.

- **Move list actions into contextual menu:** beta1.0.21 uploaded; G2 check pending.
  Refresh sessions, New Session, Usage are first-level contextual actions only on
  session list. Filter by Agent remains in list.7 first-page/6 later session rows.
  75 tests/build pass; native simulator routes all three, no agent launched. Popup
  left open; user requested upload2026-11-03, beta channel1.0.21 verified. OS entries need G2 check.
- **Marker wrap when working row selected:** beta1.0.21 uploaded; G2 check pending. Arrow/separator plus dot caused native wrap and displaced later slashes.
  Separator removed, gutter32px, titles unchanged. Simulator checks all three dot
  frames: following idle row stationary.74 tests/build pass. Preview left open;
  beta1.0.21 includes fix after explicit user upload request.
- **Unified title alignment1.0.20:** simulator approved; G2 check pending. Working
  names gain one space; action rows lose two so all match idle names.74 tests/build
  pass, native simulator labels stationary. User approved simulator2026-11-03; beta1.0.20 uploaded/promoted
  and channel verified (46,434 bytes). Preview remains open. Refresh sessions retained.
- **Bold vertical bar:** investigation pending location confirmation. Likely native
  reader scrollbar; SDK exposes no hide control. No reader/scrolling change made.
- **Session-list animation: native dot implemented; G2 check pending.** Beta1.0.19
  uses one middle-height native dot moving across three positions, with no list
  images. Marker/cursor updates leave title/right columns unchanged. All session
  names move two spaces left; working rows omit one extra space. Smaller ◊ Usage
  icon sits in its own marker column; Usage title aligns with other actions.
  74 tests/build/doctor pass; native simulator labels stationary during animation
  and swipe, navigation verified. G2 visual confirmation remains pending.
  Count/filter alignment and title gap remain hardware-confirmed on1.0.17.
- **Filter placement/alignment:** first main-list row, selected provider beside
  it; Refresh below; contextual menu has only system controls. Placement/removal
  confirmed2026-11-03. Agent tags ([Codex]/[Claude]/[Pi]) right alignment also
  confirmed2026-11-03 in the one-at-a-time checklist. Connected count is on the
  same header row as name/version and **right alignment is confirmed** by the
  user2026-11-03 on the1.0.17 aligned static fallback. This supersedes the
  earlier compact-mode alignment failure.
  Selected filter ([All sessions]/[Codex]) is on the correct Filter by Agent
  row and **right alignment is confirmed** by user2026-11-03 on1.0.17. This
  supersedes the earlier compact-mode failure; provider tags remain confirmed aligned.
- **Native footer text:** confirmed fixed2026-11-03.
- **Terminal UI chrome:** confirmed fixed2026-11-03. Public progress commentary
  still remains; final-only filtering is separate work.
- **Voice completion:** confirmed fixed2026-11-03.

Already confirmed: Android/G2 startup recovery, menu speed, stationary menu text
on swipes, full three-row transcription, terminal spacing fix, earlier filtering/
provider discovery and reader status/spinner visibility. Do not request repeat
tests of cancelled six-row overlay, Click paging or old review-page designs.

## Implementation and verification history

| Task | Status | Evidence / remaining work |
| --- | --- | --- |
| Menu compatibility diagnosis and smaller markers | Done; user confirmed | 2026-11-03: user explicitly marks this task done. Aligned native-text menu replaces rejected image-marker layout; compact recovery retained. This closes the compatibility/small-marker task without asserting the historical image rejection cause. |
| Orca-workspace terminal policy and simulator move | Completed | 2026-11-03: repo rule added to CLAUDE.md/AGENTS.md. Standalone simulator task and old cmd tab stopped; named pwsh Vite/Simulator tabs created in current Orca worktree. HTTP5173/automation9899 healthy; one desktop-session simulator. Preview pairing pending; no demo substituted. |
| Phone Failed to fetch follow-up | Resolved; user confirmed | 2026-11-03: user explicitly confirms this follow-up is resolved. Earlier PC local/tailnet HTTP200, phone healthz ok:true and successful G2 launch supported recovery. Exact historical transient cause remains unproven. |
| Plain shell exclusion and title gap | Shell exclusion hardware-confirmed; gap source prepared | 2026-11-03: user confirms cmd.exe is gone from G2 list after Refresh. Agent identity/type filter preserves all provider names. Gap change starts menu at y28, simulator verified but not yet uploaded.72 tests/build.1.0.17 pending spinner diagnosis. |
| Startup recovery1.0.15 | Hardware confirmed | 2026-11-03: user confirms version1.0.15 appears and both Android/G2 open. Compatibility mode remains unconfirmed;1.0.16 adds persistent layout indicator. |
| Filter list row, full transcription area and native footer text | Simulator verified; G2 pending | 2026-11-03: Filter first row with selected provider, Refresh second; OS-only contextual menu. Draft/provisional captions use all three rows; native timer/hint replace raster text. Live menu activity polling and marker layering corrected.71 tests/build; three-row review, no body reset and native timer verified in simulator. |
| Recover from persistent G2 page rejection | Resolved; hardware confirmed | 2026-11-03: user explicitly confirms recovery after native bootstrap/fallback changes. No further recovery work required by current evidence. |
| Host shutdown/load failure and ongoing G2 rejection | Resolved; hardware confirmed | 2026-11-03: user explicitly confirms host shutdown/load failure and ongoing G2 rejection recovered. Earlier force-stop alone did not fix page rejection; recovery is now confirmed. Exact original cause remains unproven. |
| G2 startup invalid1 regression | Resolved by current recovery flow | 2026-11-03: user confirms G2 rejection recovered. Does not prove1.0.14 container/layer hypothesis; current native bootstrap/fallback retained. |
| Stabilize menu and restore aligned columns/status markers | Swipe stability hardware-confirmed; remaining visual checks separate | 2026-11-03: user confirms menu text does not shift up/down during swipes. This report does not newly verify alignment or spinner. |
| Three-row native input area | Hardware confirmed | 2026-11-03: user confirms input fills three text rows after instruction heading removal. Native review uses all three rows for transcription. |
| Filter agent terminal UI chrome | Implemented; hardware check pending | 2026-11-03: trailing composer/status/shortcut chrome stripped for Codex and recognized Claude/generic patterns. Actual Codex pattern read, synthetic Claude tests only. Genuine quoted messages preserved. Unknown conversation parser formats remain unavailable; commentary filtering unchanged. |
| Compact native-text session menu trial | Done; user confirmed | 2026-11-03: user explicitly marks the compact native-text session menu trial done. Native-text menu is the accepted approach; historical simulator-only pending status is superseded. |
| Investigate Books dense/fast menus | Comparison complete; exact Books source unavailable | 2026-11-02: author notes document native-text custom menus and per-call overhead. Our1.0.10 selection always sent4 images because navigation omitted pixel cache; serial uncoalesced queue could backlog. Compact native text is viable but not verified Books implementation. Optional app/source link requested. No behavior/beta change. See docs/books-rendering-investigation.md. |
| Restore native session list speed | Simulator verified; G2 pending | 2026-11-02: user rejects image list as slow.1.0.11 restores native header/list/capture/scroll, no list images or animation timer. Version/count/filter/providers inline; / idle, * active, ? unknown snapshots.15 terminals/page.62 tests/build pass; native simulator selection works. Reader/voice unchanged. |
| Session list layout and activity markers | Simulator verified; G2 pending | 2026-11-02: manifest version/count header, * Refresh and right-aligned current filter, / idle, animated Braille busy, right-aligned provider tags. Four terminals/page with highlight/up/down/click and explicit paging. Animates image tiles without native rebuild. Activity uses exact Orca pane, not titles.62 tests/build/doctor; simulator navigation/filter/spinner diff verified. |
| English-only fork and reference-image ignore | Implemented | 2026-11-02: /images/ ignored; English-only app manifest/UI/demo/templates/server/STT; legacy Japanese/auto preferences resolve English and controls removed. README/store/voice docs updated; historical Japanese README marked upstream-only. Existing app screenshot left untracked. |
| Six-row voice overlay | Cancelled by user | 2026-11-02: user says never mind, do not implement six-row overlay. Failed trial reverted; retain1.0.9 layout, existing menu and no-op Click. No layout decision remains pending. |
| Main-response filtering review | Existing filter is not final-only | 2026-11-02: user reports verbose tool/thinking text. Structured history excludes tool/internal analysis records but retains commentary and final_answer/unphased assistant messages. Terminal fallback heuristics cannot reliably separate progress from final answer. No filter code change made for informational question. |
| Bordered voice overlay preserving chat | Simulator verified; G2 trial pending | 2026-11-02: precreated two-tile footer border; no rebuild/body write during capture/review/cancel/send; chat text crop identical, one complete fake send.59 tests/build pass. No optical depth or independent draft scrolling claimed. |
| Sequential contextual menu and click scroll | Public SDK capability blocked | 2026-11-02: menu replacement supported but no programmatic open; OS entries always remain. No native scroll/End/Page Down command in public bridge. No unsupported commands or text replacement workaround added. Single worktree recommended for shared reader code. |
| Filter by Agent behavior and provider discovery | Hardware confirmed | 2026-11-02: user confirms filtering works on G2; Pi and Cursor appear alongside Claude and Codex. Near-field submenu depth and provider conversation parsing remain separate from this check. |
| Filter by Agent label | Hardware confirmed | 2026-11-02: user confirms the renamed menu label on physical G2. Near-field submenu request remains separate and unresolved. |
| Session click and G2 frame/slash corrections | Hardware confirmed for click/frame/divider/slash/hint | 2026-11-02: user confirms on G2 that session click does nothing, frame/divider are present, slash precedes Waiting input, and input hint is visible.58 tests/build previously passed. This report does not newly validate spinner/timer/filter label or voice send. |
| Framed reader, animated status and provider timer | G2 spinner/labels/dots/timer visibility confirmed | 2026-11-02: user confirms Braille spinner, animated thinking/pondering labels, . / .. / ... dots and response timer present on G2. Earlier confirmed frame/divider/slash/hint. Exact cadence/timer numerical accuracy and tool/thinking filtering are not newly verified by this report.62 tests/build/doctor previously passed for implementation;58 current tests after click-menu removal. See docs/session-reader.md. |
| Filter Agents rename and near-field choices | Rename prepared; supported-layout choice pending | 2026-11-02: user confirms1.0.6 native menu all system entries intact. Renamed labels to Filter Agents in source/tests;56 tests/build pass. LatestSDK0.0.16 has first-level menu actions only, auto-closes selection, no nested popup/open-menu/depth control. Asked direct agent choices in native Menu vs renamed normal-distance page. No new beta uploaded. |
| Phone cannot see beta1.0.6 update | Resolved; user confirmed phone updated to1.0.8 | 2026-11-02: user confirms phone listing showed1.0.6 and now updated to1.0.8. Earlier availability report is resolved; historical CLI tester-roster Invited discrepancy is not explained by this confirmation. No reinstall or invitation change needed. |
| Native system entries missing report | Open; physical G2 scope pending | 2026-11-02: user supplied Windows simulator screenshots showing only View options and says1.0.5 had Display off/Brightness/Close. Confirmed1.0.5 omitted menuObject;1.0.6 declares only View options per published additive contract. Asked whether physical G2 is also affected; no answer yet. No code change/new beta/fake system controls. Complete native menu not verified; custom action/filter only had simulator coverage. |
| Native Menu and session View options | Beta1.0.6 live; G2 check pending | 2026-11-02: View options > custom native action only on session list, persisted provider selection with ✓; dynamic providers from connected Orca sessions plus Claude/Codex/All Sessions. Reader keeps OS-only menu. Display off/Brightness/Close remain native; OS controls ordering/close wording. App name Orca Glass in manifest/portal.56 tests/build/doctor; simulator menu/filter/reader-context verified. Beta1.0.6 (46,466 bytes) channel verified. Exact close toast cannot be customized. See docs/context-menu.md. |
| Preserve spaces at terminal row boundaries | Hardware confirmed | 2026-11-02: user confirms spacing fixed on G2, no more restartedor. Original fix removed guessed row concatenation and preserves row newlines/internal spaces.53 tests/doctor passed when implemented; hardware verification now complete. |
| G2 Working transition and auto-refresh follow-up | Status user verified; text symptom open | 2026-11-02: user first reported Waiting stayed fixed and text needed Resume latest output, then corrected that Working is visible. Working and Waiting now both reported on G2. Code intentionally pauses body updates after scroll/cancel while status polling continues; no evidence yet whether stale text occurred without that pause. No code/beta change. |
| G2 status display confirmation | User verified | 2026-11-02: after close/reopen guidance, user reports footer now says Waiting for input. Earlier user confirmed bottom review/chat position stable. No new beta or code change needed. Actual cause of earlier stale/unavailable display is not proven; working→waiting transition on G2 has not yet been explicitly confirmed. |
| G2 status still unavailable after1.0.5 | Open; phone version/diagnostic confirmation pending | 2026-11-02: user confirms bottom review/chat stable, footer unavailable. Added credential-free activity tracing; phone origin127.0.0.1:44253 requests selected e4c9a8 and receives working repeatedly. Downloaded beta1.0.5 SHA256 matches tested package. Asked installed version; not yet confirmed. Real-client simulator launch attempt rejected blocked by policy; not run. No new beta or layout changes. |
| Status fix and restore bottom review | Beta1.0.5 live; G2 retest pending | 2026-11-02: user chose smooth native scrolling and removal of separate review screen. Restored bottom-panel draft; no full-page fallback. Status initial fetch and valid native text payload retained. Desktop simulator: Working↔Waiting and live reply rendered; reader pixels identical through record/review/cancel/send; no native rebuild/body rewrite, one full fake send.50 tests/build/doctor pass. Beta1.0.5 (46,075 bytes) channel verified. No G2 check or real agent input. |
| Desktop simulator interaction results | Status/live reply pass; review focus fails | 2026-11-02: SSH instance was session0; manual interactive task launched official sim in session1 on9899. Reproduced rejected status update with layout fields; removed fields and visually verified Working→Waiting. Live reply after history-source fallback rendered. Bottom draft review still scrolls underlying native chat; normal interior scroll emits no app gesture. Asked user: app-controlled line scrolling vs native chat/phone draft review. No new beta. See docs/simulator-check.md. |
| Diagnose simulator startup after manual launch | Automation alive; app WebView absent | 2026-11-02: user opened simulator. Ping/fixture200; glasses framebuffer black, WebView screenshot main window not found, console empty, injected click no active event container. WebView2 runtime installed. No simulator interaction tests passed; asked user what visible window shows. No beta upload. See docs/simulator-check.md. |
| Repair beta1.0.4 regression; simulator before beta | Candidate1.0.5; simulator launch pending user | 2026-11-02: user reported unavailable status and dedicated-review chat reset. Restored bottom review with no rebuild/fallback; initial activity fetched before render, request failures diagnosed. Native review gestures may still move underlying chat: simulator verification required before upload. Automatic launch rejected blocked by policy; user asked to run npm run sim:check. Installed beta remains1.0.4. See docs/simulator-check.md. |
| Live reader recovery and focused transcript review | Beta1.0.4 live; G2 retest pending | 2026-11-02: live history endpoint returned terminal-buffer after saved binding disappeared; UI had ignored this source forever. Now falls back to live screen and checks/retries upload acknowledgments. Dedicated review screen owns scrolling through complete transcript; click sends once/double cancels, returns selected chat block (native scroll offset unpreservable). 50 tests/build/doctor pass; beta1.0.4 (46,426 bytes) uploaded/promoted, channel verified. Includes bottom status. No G2/phone test or agent input. |
| Bottom-area working/waiting status | Beta1.0.3 live; hardware pending | 2026-11-02: exact workspace/pane activity endpoint maps observed state; reader bottom shows Working/Waiting/Needs attention/Status unavailable. Status continues while text paused; recording/review takes precedence; cancel restores status without resuming text. 47 tests/build/doctor pass incl late-poll/voice guards. HTTPS working/waiting verified. Beta1.0.3 uploaded/promoted (46,020 bytes); phone update/G2 check pending. No inference, terminal input or Claude tests. |
| Restore Codex usage on glasses | Live; phone display pending | 2026-11-02: Orca usage returned OpenAI403. Same read-only endpoint via selected PcSettings proxy returned200; egress matched configured IP. Added scoped Node proxy fallback using existing local Codex login, 60s cache and sanitized errors. Installed beta HTTPS usage now status=ok, weekly44%, reset2d17h; absent5h window stays absent. 44 tests/build/doctor pass. No global/Orca proxy change, inference, Claude test or beta reinstall. |
| Prevent idle session-name regression | Live; real idle phone check pending | 2026-11-02: user confirmed tab title also becomes Codex ready after idle. Prefer recorded conversationName joined by exact workspace/pane; retain last meaningful title in memory per incarnation during metadata gaps. 42 tests including idle reset/name gap/rename/incarnation isolation pass; build/doctor passed before cache-only addition. Scheduled bridge restarted; HTTPS names verified. No actual idle transition or phone verification, input or beta reinstall. |
| Keep session names when Codex is idle | Live; phone refresh pending | 2026-11-02: program title became Codex ready. Resolve display names from exact workspace/tab visual-layout identity, preferring explicit pane names; retain descriptive worker program titles over generated worker-task IDs. Restarted scheduled bridge; HTTPS returns orca-glass beta and Audit Orca VPN preflight checks. 40 tests/build/doctor pass. No phone verification, terminal input or beta reinstall. |
| Show all existing local providers | Live; phone refresh pending | 2026-11-02: removed Codex-only list/read/history/reply restriction at user request; connected/orphan checks remain. Restarted scheduled bridge. HTTPS lists three terminals including OpenCode child; OpenCode screen/history HTTP200 with text. 38 tests/build/doctor pass before doctor copy adjustment. No terminal input, Claude test, new-provider launch or beta update. Usage403 remains a separate Orca proxy issue. |
| Windows bridge automatic startup | Configured; task launch verified | 2026-11-02: the bridge PC eugen sign-in task Orca Glass Bridge starts hidden supervisor; battery allowed, unlimited runtime, one-minute failure retries. Replaced inspected manual runtime and verified Running, authenticated local/HTTPS capabilities200 and HTTPS sessions200 (two Codex sessions). No real reboot or recovery-timing test. Starts at user sign-in; Orca must run. See docs/beta-install.md. |
| Install personal beta | Beta live; invitation acceptance/phone install pending | 2026-11-02: registered com.eugene8080.orcaglass as <personal Gmail>; uploaded1.0.2 (45,776 bytes), promoted to beta, server channel verified. Self-invitation sent; tester status Invited. User must accept email and install via Me → Beta tester with phone Tailscale connected. Stable tailnet-only HTTPS8443; existing443 Funnel untouched. 38 tests/build/pack/doctor pass. No public publication or phone/G2 verification. See docs/beta-install.md. |
| Restore prototype QR connection | PC verified; phone rescan pending | 2026-11-02: custom supervisor was absent, port8787 had no listener, and old Quick Tunnel hostname no longer resolved. Restarted hidden supervisor and regenerated private QR. Local/public health, public app and authenticated capabilities returned HTTP200. Opened private pairing page. Quick Tunnel URL changes on restart; old QR must be replaced. No application code changed or phone/G2 verification performed. |
| Resume live replies after voice send | Implemented; G2 retest pending | 2026-11-01: successful Send resumes polling without rebuilding chat; Cancel retains paused reading position. Existing source/identity guards retained. 36 tests/build pass, including new response visible after send. |
| Separate voice area from chat | Implemented; G2 retest pending | 2026-11-01: transparent foreground text overlapped chat on hardware. Reserve bottom 576x72 for voice, reduce reader height to 168 with 8px gap. No rebuild on capture/review/dismiss; reserved area remains empty when inactive. 36 tests/build pass. |
| Hold regression after foreground panel | Repair candidate live; G2 retest pending | 2026-11-01: dim-space panel initialization, explicit visibility, rejected-panel fallback to standard recording screen, hold-stage phone diagnostics. Exact native failure unknown. 36 mocked tests/build pass. |
| Quarter-screen voice foreground panel | Implemented; G2 check pending | 2026-11-01: pre-created layered panel; recording/review/Send/Cancel never rebuild or rewrite chat. Polling stays paused until Resume latest output. 35 tests/build pass; native SDK validates layer ordering. Transparency and visual stacking need hardware confirmation. |
| Voice Send/Cancel review; automatic scroll investigation | Voice implemented; auto-scroll unresolved | 2026-11-01: hold release transcribes then click sends / double-click cancels. 34 tests/build pass. Installed SDK and official reference provide no programmatic scrolling command. Working reader unchanged; no ticket submitted per user. |
| Restore working reader upload size | PC validated; G2 retest pending | 2026-11-01: hardware rejected larger upload. Restored 900-byte intact blocks; retained native scrolling without gesture-triggered replacement. Same URL/QR. 33 tests and build pass. |
| Larger intact reader blocks | PC validated; G2 retest pending | 2026-11-01: supersedes rejected bottom-first windows. Up to 2,000 UTF-8 bytes per block; swipe never replaces text; explicit Earlier/Later switches intact blocks. Latest block filled from end. 32 tests/build pass. Native Terminal full-history parity remains open. |
| Direct hold and bottom-first earlier text | Implemented; hardware retest pending | 2026-11-01: approved controls replace Reply/instruction menus. Hold directly from chat ignores old tap setting. Earlier sections show bottom window first; further up visits every remaining window. 32 tests/build pass. Static update; existing custom QR stays valid. |
| Reconnect native Even Terminal | PC verified; phone check pending | 2026-11-01: existing selected-proxy launcher started host46304 and Codex app-server37820. Both inherit localhost18889 proxy/narrow bypass. Original pairing config hash unchanged; authenticated Codex info/session-list return HTTP200 via Tailscale. No Claude or inference tests. |
| Saved Codex history and automatic scroll continuation | Implemented; hardware pending | 2026-11-01: exact Orca pane/incarnation mapping yields 163 messages / 62,273 characters for this session; unmapped adjacent terminal safely falls back. Read-only incremental JSONL parser excludes tools/reasoning/instructions. SDK text-boundary events load adjacent sections. 29 tests/build pass. |
| Earlier text display repair | Implemented; G2 retest pending | 2026-11-01: Eugene confirmed smooth firmware scrolling but Earlier text did nothing. Navigation now rebuilds an empty reader then explicitly uploads the selected section, bounds sections to 900 UTF-8 bytes, and checks native acknowledgments. 25 tests/build pass; exact hardware failure cause not proven. Static app updated, same tunnel/QR. |
| Warm Whisper previews and native overflow scrolling | Implemented; hardware pending | 2026-11-01: warm CPU decodes about 0.5 seconds for public 3/6/11-second clips. Serialized previews every 1.5 seconds; hold release sends, tap reviews. Intact text uses firmware scrolling; click opens reading controls. Supersedes line-step rendering. Native voice navigation was rejected. |
| Native Codex routing and incremental scrolling | Implemented; hardware check pending | 2026-11-01: native echo confirmed by Eugene. Same endpoint now routes after explicit voice session selection; mocked send/dedup/menu/incarnation tests pass. Custom reader moves one line per scroll, no page counters. Twenty tests/build pass. |
| Hold release transcription | Implemented | 2026-11-01: user confirmed hold capture works; release now transcribes immediately. Final send/cancel remains. Fourteen tests/build pass; reload app. |
| Text scrolling | Implemented; hardware pending | 2026-11-01: page counters, scroll up/down, preserve reading position, retained terminal history endpoint (up to 1,000 rows). Full archived Codex transcript is not implemented. Fourteen tests/build pass. |
| Native Even AI voice route | Echo prototype; hardware pending | User prefers built-in live captions/release-to-send. Official custom-agent endpoint confirmed. Separate Tailscale echo-only server on 8788; private settings page generated. Twelve automated tests pass. No routing into Codex yet. See docs/native-ai-voice.md. |
| Recording mode / status correction | Implemented; hold hardware pending | 2026-11-01: truthful connected-terminal header; persisted tap/hold setting. Hold release waits for click-to-transcribe or double-click discard. Ten automated checks and build pass; reload phone app for hardware test. |
| First G2 voice test | Passed | Eugene confirmed session list, accurate transcription and about 2–3 seconds delay. Test sentence reached this Codex conversation. No Claude interaction. |
| Live Orca workflow | Running; hardware pending | 2026-11-01 custom supervisor started; local/HTTPS health and capabilities passed, nine Codex terminals. Private custom pairing QR generated. Seven automated tests, build and doctor passed. Await Android/G2 scan. |
| G2 speech transcription | Local engine verified; hardware pending | Reused upstream PCM → whisper.cpp → review → Orca text. Windows b5454/base.en installed under ignored .local/voice, downloads hash verified; public JFK fixture passed through bridge transcribe. Real G2 capture/send still unverified. See docs/voice-input.md. |
| Native Even Terminal / Codex | Awaiting phone check | 0.10.5 installed and running over Tailscale on 3456; PC-side Codex info and session listing passed. Pairing QR generated. See docs/native-terminal.md. |
| Windows fork bridge | Alternative retained, stopped | Windows paths, discovery, pairing ported. Build, doctor, three menu tests, authenticated live Codex read and unauthenticated 401 passed. Public tunnel validation was not completed; initial failures were 1033/404, then isolated config and HTTP/2 were added. |
| Actual numbered choices | Awaiting hardware check | Native package source supports structured Codex questions/approvals. Fork has synthetic Codex fixtures only. Neither path has a live option selection verified. |
| Claude testing | Prohibited | Explicit user instruction, 2026-10-29. Await explicit authorization. |
| Direct mobile protocol transport | Deferred | Existing bridge is the first implementation. Requires an Even WebView transport prototype. |
| Public store release | Not requested | Private development QR first; no public submission. |
