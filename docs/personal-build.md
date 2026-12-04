# HUD Desk Personal: Dashboard Widget and glasses notifications

Updated: 2026-12-04

HUD Desk Personal is a second Even Hub app that is never public. It is the same glasses app as HUD Desk, plus a
Dashboard Widget and glasses notifications. Its Widget manifest points at your own bridge, so the bridge serves
the Widget's data and the notification queue. No other server is used.

Eugene chose this route on 2026-12-04 (TODOS.md, "Even platform: Widgets, notifications and unused SDK calls",
"Personal vs everyone"). The store and beta package (`com.eugene8080.orcaglass`) does not change: it has no
Widget, the same `min_app_version`, and no new network call unless its bridge turns the feature on.

## Parts

```
Part                     File                                What it does
-----------------------  ----------------------------------  ------------------------------------------
Feature switch           bridge/config.json                  widget.enabled, false by default
Bridge routes            bridge/widget.mjs                   key, display strings, SN binding, queue
Route wiring             bridge/server.mjs                   /api/widget, /api/notify, /api/widget/key
Next events              bridge/calendar.mjs                 upcoming(): AI Chat's calendars, cached
Key store                bridge/secrets.mjs                  createKeyFile(), WIDGET_KEY_FILE
Widget template          personal/widget/                    manifest, layout, fixture (placeholder)
Phone page key step      app/src/widget-key.ts               stores the key with setLocalStorage
Pack                     scripts/build-personal.mjs          npm run personal:pack
Tests                    tests/widget.test.mjs               routes, queue, files, pack, phone step
```

The template is outside `app/public`, so the store build (`app/dist`) never has a `widget/` folder.

## Turn it on (the bridge)

1. In `bridge/config.local.json` (yours, not tracked), add:

   ```json
   "widget": { "enabled": true }
   ```

   Optional keys: `queueSize` (default 50 notifications), `expiryMinutes` (default 120), `calendarMinutes`
   (default 10; 0 = no calendar notifications), and `notifyWithoutSn` (default false, see Notifications).
2. Restart the bridge (`npm run bridge:restart`). Each restart needs Eugene's approval.
3. Open the phone page of HUD Desk Personal once. It reads `capabilities.widget`, gets the key from
   `GET /api/widget/key` and stores it. The diagnostics line says "Dashboard widget: key saved on this phone".

With the switch off, `/api/widget`, `/api/notify` and `/api/widget/key` answer 404. The bridge then makes no key,
no device list and no queue, and the app makes no widget call.

## Pack

1. Give the bridge origin, the address the phone page uses (`https://<pc>.<tailnet>.ts.net:8443`), in one of two
   ways:
   - the environment variable `ORCA_GLASS_PERSONAL_ORIGIN`;
   - the gitignored file `.local/personal.json`: `{ "origin": "https://<pc>.<tailnet>.ts.net:8443" }`.

   The script stops with a clear message if neither is set, or if the value is not an https origin without a path.
2. Run `npm run personal:pack`. Add `-- --check` to also ask Even Hub whether the package id is free (no sign-in
   needed). Add `-- --no-build` to pack the current `app/dist` again.

What the script does:

1. Builds the app as `npm run beta:pack` does (tsc, then vite; no bridge or relay origin compiled in).
2. Copies `app/dist` to `.local/personal/dist` and adds `widget/` with the real endpoints:
   `data.endpoint` = `data.request.url` = `<origin>/api/widget`, `data.interval` = `interval.seconds` = 60, and
   `notify.endpoint` = `<origin>/api/notify`, `notify.interval` = 60.
3. Writes `.local/personal/app.json`: package id `com.eugene8080.huddeskpersonal`, name "HUD Desk Personal", and
   the version, SDK floor, permissions and languages of `app/app.json`. The network whitelist stays `[]`, as in the
   store app: evenhub-cli 0.3.1 packs the Widget without it.
4. Packs with evenhub-cli 0.3.x and `--sdk-ver` = `min_sdk_version` to
   `.local/personal/hud-desk-personal-<version>.ehpk`. Pack 0.3.x checks the Widget (view bounds, container counts,
   intervals of 60 s or more, https endpoints, bindings) and stops on an error.

The script never runs `evenhub create`, `upload`, `promote`, `testers` or `login`.

## Install

The package id is new, so the coordinator creates the app once, after review:

```
evenhub create .local/personal/hud-desk-personal-<version>.ehpk --package-id com.eugene8080.huddeskpersonal \
  --name "HUD Desk Personal" --tagline "<one line>" --icon store/icon/hud-desk-icon.png
```

Use the same icon as HUD Desk (`store/icon/hud-desk-icon.png`, 24x24). The first build is Private. Checked
2026-12-04: the developer account does NOT see a new app's beta on the phone by itself. With the build on the
personal app's beta channel and no testers, Even app > My plugins > Beta listed only HUD Desk and Workout Glass.
Workout Glass reaches the phone because Eugene's phone account is its one Active tester. So install it as the
only tester of the personal app's beta:

1. `evenhub promote <version> --to beta --package-id com.eugene8080.huddeskpersonal`.
2. `evenhub testers add <phone account email> --package-id com.eugene8080.huddeskpersonal` (the address of the
   Even account on the phone; Workout Glass's tester list shows it). Status: Invited.
3. Eugene accepts the invitation email (status Active), then installs from Even app > My plugins > Beta.

Later versions: `evenhub upload` with the personal package. Even's docs say an installed Beta or store version of
the SAME app takes precedence over a Private build. HUD Desk Personal has its own id, so HUD Desk (store or beta)
stays installed beside it.

The personal app has its own phone storage. Pair it once with the pairing code, as for HUD Desk.

After the install, add the Widget to the Dashboard (five slots, shared with Even's own widgets). For
notifications, answer Enable when the installed Plugin page first asks. Later: Even app Settings, General,
Notifications, Glasses, Glasses notifications, Sources, Plugins, HUD Desk Personal.

## What the Widget shows

The Even app requests `GET /api/widget` every 60 seconds while it runs. The bridge returns display strings only.
A source that is not set up, fails or takes longer than 8 seconds shows `-`.

```
Field    View              Example                         Source
-------  ----------------  ------------------------------  ---------------------------
head     Card, Expanded    HUD Desk · 14:05                the time in the phone's zone
agents   Card, Expanded    Agents: 2 waiting, 1 running    Orca's session rows
inbox    Card, Expanded    Chats 3 · Mail 12               Messaging, Email row-0 count
next     Card              Next: 15:00 Design review       AI Chat's calendars
waiting  Expanded          Input: Fix the login page       up to 3 waiting sessions
events   Expanded          Fri 09:00 Team call             the next 3 timed events
```

- "Waiting" counts Orca's two attention classes (bridge/activity.mjs): a question or permission prompt
  (`needsYouAt`, shown as "Input:") and a turn that finished at most 30 minutes ago (`finishedAt`, "Done:").
  "Running" counts sessions that work now.
- Chats and Mail are the unread counts the phone lists show in row 0. Reading them marks nothing as read.
- Events: the calendars switched on in phone Settings > Calendars (as for AI Chat), timed events only, from AI
  Chat's 60-second cache. All-day events are left out.
- Nothing from a message or mail body, and no sender, is sent.
- Each field is at most 512 UTF-8 bytes, cut on a code-point boundary. The template's layout text is empty (the
  32-byte limit for initial text).
- Card 352x288, Expanded 576x288, text containers only, heights in lines of 28 pixels.

## Notifications

The Even app sends `POST /api/notify` every 60 seconds with `{ "receivedIds": [...] }`. Even documents a glasses
serial in `X-EvenHub-Device-SN`. On 2026-12-04 the installed beta 1.0.173 showed live Widget data, but the bridge
received no valid serial on notify and recorded no binding from the Widget.

- By default, only a bound serial gets a notification. A data request with a valid key binds the serial it
  carries. The bridge trims surrounding whitespace and keeps only a hash in `.local/widget/devices.json`.
- Set `widget.notifyWithoutSn` to `true` in `bridge/config.local.json` to let requests with a missing or invalid
  serial share one no-SN poller. It has its own acknowledgements and counts as a recipient from its first
  poll until the bridge restarts. A valid serial still needs a binding. The Widget data still requires its key.
- Each recipient gets its oldest unacknowledged event, or an empty response. An event leaves the queue once
  all recipients acknowledge it. Repeated and unknown ids do nothing. The response is
  `{ "notification": { "available": true, "id", "title", "description" } }`, or
  `{ "notification": { "available": false } }`. Always `Cache-Control: no-store`, never a redirect.
- Events in this version:
  - A session that goes from working to waiting for you: title = the session title, body = "Claude needs your
    input · <workspace>" or "Claude finished, waiting for you · <workspace>". The bridge does not have the
    question text in its session list, so the body does not quote it.
  - A timed calendar event that starts within 10 minutes: title = the event title, body = "Starts at 15:00". It
    expires at its start.
  - Nothing from chats or mail.
- A session that works again before delivery, or that closes, takes its notice out of the queue.
- Ids are stable per event (the session and the time its state began; the event title and start), so a replay
  is not queued twice.
- The queue holds at most 50 events (the oldest goes first); an event not delivered in 2 hours is dropped.
- The bridge looks at Orca and the calendar only when the Even app asks (a data request or a notify POST from a
  bound serial or the enabled no-SN poller). Nothing polls while the phone app is not running.
- **Even shows notifications only while no Plugin runs on the glasses.** While HUD Desk or HUD Desk Personal is
  open on the glasses, notices wait in the queue.
- Titles are cut to 100 characters and bodies to 1000 (Even's limits).

## What leaves the PC, and who sees it

- **Even's servers** receive the Private package when it is created or uploaded. Its `widget/manifest.json`
  carries the bridge hostname (`<pc>.<tailnet>.ts.net:8443`). That host is reachable only inside the tailnet.
  Even's servers do not receive the Widget data or the notifications: the Even app on the phone requests them
  from the bridge directly.
- **The phone's Even app** sends, to the bridge only:
  - on each data request, the widget key and the phone's time zone in the query;
  - on each notify POST, the acknowledged ids. Either request can carry the serial and plugin version headers.
- **The bridge** answers with counts, session titles, calendar event titles and times. Its log lines carry the
  status, path, short serial hash when available, sorted lowercase `x-evenhub-` header names, package version
  when supplied in numeric major.minor.patch form, and `sn invalid len=<n>` for a rejected serial header.
  The key, query, serial and titles stay out of the logs.

## Keys and access

- The widget key is a random 32-character key in `bridge/.widget-key` (mode 600, gitignored), separate from the
  pairing token. It opens `GET /api/widget` only. The pairing token never goes into a URL.
- `GET /api/widget/key` needs the pairing token. The key is compared in constant time.
- All three routes use the private-host gate of the mail and chat routes: only the tailnet host in
  `privateHosts`, and no Cloudflare tunnel.
- To replace the key: stop the bridge, delete `bridge/.widget-key`, start the bridge, and open the phone page of
  HUD Desk Personal once.
- A glasses serial is not a secret. The notify route relies on the tailnet: only devices in it reach the bridge.
- **With `widget.notifyWithoutSn` enabled, any client that can reach the bridge's private host can read and
  acknowledge notifications, including session titles, calendar event titles and times.** The private-host
  gate still applies.

## Checked, and what only the installed build can confirm

Checked on 2026-12-04 without a phone: the routes, the queue and the files (`tests/widget.test.mjs`), and a pack
of the personal package with an example origin (evenhub-cli 0.3.1: `ok`, no warnings). The simulator does not
preview Widgets, and QR preview cannot deliver notifications.

The installed beta 1.0.173 reached the bridge over the tailnet and displayed live Widget data on 2026-12-04.
Checks still open on the phone and G2:

1. Widget rendering details such as line breaks in `waiting` and `events`, line widths, and the `·` and `…` characters.
2. Whether requests with an unset optional `tz` still work.
3. Whether the serial header is absent or invalid on each route, using the new log notes.
4. Notification delivery with the fallback enabled: a "needs your input" notice on the glasses, the acknowledgement
   in the next POST, no notice while a Plugin runs.
5. `min_app_version`: evenhub-cli 0.3.1 stamped 2.2.10 (the SDK floor) on the package with a Widget. Even's docs
   say Widgets need Even App 2.5.0 or later; Eugene's phone has 2.5.0. Since 2026-12-04 the personal app.json pins
   2.5.0 (scripts/build-personal.mjs PERSONAL_MIN_APP_VERSION; the CLI keeps a stricter value); check that the
   pack's --json shows 2.5.0.
