# Google Calendar in AI Chat

Updated: 2026-12-02 UTC

AI Chat can read the calendars of the Gmail accounts the bridge already has, and add one event that you
review first. Eugene asked for it on 2026-12-02 ("for ai chat, can you give that module access to the users logged
in calendars?"; his choices: read and add events, and a phone section to choose the calendars).

Code: `bridge/calendar.mjs` (Google, the event window, the proposal check, the add), `bridge/ai-chat.mjs` (the
chat's Calendar switch and the routes), `scripts/calendar-auth.mjs` (the consent), `app/src/ai-calendar.ts`,
`app/src/phone-calendar.ts` and the AI Chat part of `app/src/main.ts`. Tests: `tests/calendar.test.mjs`,
`tests/calendar-app.test.mjs`; Google is a stub in every test.

## Set-up

1. Connect the account's Gmail with Google sign-in first (`npm run mail:connect -- --account <id>`, see
   [Email set-up](email-providers.md)). IMAP accounts cannot have calendar access.
2. On the bridge PC, in the HUD Desk folder, run once per account:

   ```sh
   npm run calendar:connect -- --account <id>
   ```

   The command opens the system browser at Google's consent screen. Sign in as that account and tick both
   calendar boxes. Google's granular consent lets you untick one:
   - Without "see the list of calendars" or "view events" the command stops and saves nothing.
   - Without "create, change and delete events on calendars you own" the calendars are read only: AI Chat
     reads them and proposes no event.
3. The command checks that the signed-in account is the configured one (the primary calendar's ID is the
   account's address). It saves `.local/calendar/<id>.json`, owner-only, gitignored. A running bridge picks it
   up within a minute; the first time this feature is installed, the bridge needs one restart.
4. On the phone: **Settings → Calendars**. Choose which calendars AI Chat reads and where new events go.
   **New chats** controls the default for standalone chats. A chat created with **Ask AI…** from a Reader
   document, Email thread or Messaging conversation starts with Calendar off.
5. On the glasses, in an AI chat: long-press, then **Calendar: Off** to switch it on for that chat. Each
   question sent with the calendar starts with `[Calendar]` on the glasses.

`npm run calendar:connect -- --account <id> --disconnect` deletes the calendar token; Gmail stays connected.
Google keeps its grant until you remove the app at
[Google Account → Third-party connections](https://myaccount.google.com/permissions), which also stops Gmail in
HUD Desk.

The consent uses the Google client that issued the account's mail token (the shared HUD Desk client, or your
own `oauthClientFile`). The calendar grant is a token of its own: the mail token is read to find its client,
never written, so Email works the same with or without calendar access. Google's installed-app flow has no
incremental authorization ([Google, OAuth for installed apps](https://developers.google.com/identity/protocols/oauth2/native-app)),
so a wider copy of the mail token is not an option.

## Scopes

From [Google Calendar API scopes](https://developers.google.com/workspace/calendar/api/auth) (checked
2026-12-02). The bridge asks for the narrowest set that reads every calendar and adds to your own:

```
scope                               Google's meaning                       used for
----------------------------------  -------------------------------------  --------------------
calendar.calendarlist.readonly      See the list of Google calendars       calendarList.list
                                    you're subscribed to
calendar.events.readonly            View events on all your calendars      events.list
calendar.events.owned               See, create, change, and delete        events.insert
                                    events on Google calendars you own
```

- `calendar.events` ("View and edit events on all your calendars") was not chosen: it also writes to other
  people's shared calendars. `calendar.readonly` was not chosen: it also reads settings and sharing.
- No Google scope allows adding without changing or deleting. The bridge allows three requests only (an
  allowlist in `bridge/calendar.mjs`): list calendars, list events, insert one event built by the bridge.
  It never changes or deletes an event.
- Events go only to calendars with access role `owner`. A 403 on insert shows as "Google Calendar refused".

## Google's consent screen (shared client)

- The shared HUD Desk client is in production and unverified ([Email set-up](email-providers.md)). Gmail's
  `gmail.modify` is a restricted scope, so users already see Google's "unverified app" screen.
- Calendar scopes are sensitive ("Examples of sensitive scopes include reading events stored in Google
  Calendar", [Google, sensitive scope verification](https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification)).
  An unverified production app may ask for them. Google then shows the same unverified-app warning
  ([Google, unverified apps](https://support.google.com/cloud/answer/7454865)).
- The cap of 100 new users after the unverified-app screen covers the project's lifetime and cannot be reset
  ([Google, publishing status](https://support.google.com/cloud/answer/15549945)). A user who already passed
  that screen for Gmail is already counted.
- Scopes that are not on the consent screen's Data Access list also lead to the unverified-app screen;
  no Google page says they are refused.
- A project in **Testing** limits test users to 100 and ends their grants, refresh tokens included, after
  seven days. The bridge then shows "Calendar sign-in expired".
- **The Google Calendar API must be enabled** in the Cloud project of the client that signs in (APIs &
  Services → Library → Google Calendar API). If it is off, `calendar:connect` stops with that message and
  saves nothing; for a token saved before the API was turned off, Settings → Calendars shows the account as
  "API off". This was not checked for the shared client's project: checking it needs the project owner.
- A Google Workspace administrator can block third-party access to Calendar for a work account.

## What is sent where

```
from          to             what                                     when
------------  -------------  ---------------------------------------  ---------------------------
bridge PC     Google         calendar list; events of the calendars   a question in a chat with
                             switched on, in the window               Calendar on; Settings opened
bridge PC     Google         one event (title, start, end or dates,   Add on the glasses or phone
                             location, notes)
bridge PC     AI engine      the window's events as text, with each   a question in a chat with
                             calendar's name                          Calendar on
bridge PC     phone/glasses  calendar names, the proposed event,      private bridge routes
                             the accounts' states and addresses
```

- **AI engines.** Ollama stays on the PC. Claude, Codex, Cursor, Gemini and OpenRouter get the calendar text
  only in a chat whose engine you picked and whose Calendar switch is on: the same rule as a document's text
  ([AI Chat](ai-chat.md#context-and-storage)). The instructions tell the engine never to put calendar
  details in a web search.
- **Per event:** title, start and end (or the days), location, the calendar's name, and "tentative". Not
  sent: descriptions, attendees, conference details, or the event IDs. A link typed into the location
  field goes as the location.
- **Logs:** counts and timings only (`[calendar] events accounts=2 calendars=4 events=37 120ms`,
  `[calendar] add done 300ms`). No titles, times or calendar names are logged.
- **Saved on the bridge:** `.local/calendar/<id>.json` (the token), `.local/calendar/settings.json` (the
  switches, the default calendar, New chats). The calendar text is read fresh for each question, cached one
  minute in memory, and never saved in a chat file. A chat file keeps the proposed event and its state.

## The window, the cache, the time zones

- **Window:** 7 days back to 30 days ahead, whole days in the user's time zone. Questions are mostly
  today, this week, next week and "when did I last meet X"; 30 days ahead covers next-month planning. At about
  five events a day that is ~185 events, ~15 KB of text, inside every cloud budget (Codex, 96 KB, is the
  smallest). The bridge counts the bytes of a local Ollama prompt against the model's context, conservatively;
  a window like that needs a context of about 24k tokens or more. A smaller one gets "context too large".
- **Google requests:** `events.list` with `singleEvents=true` (recurring events as instances),
  `orderBy=startTime`, `timeMin`/`timeMax`, `timeZone`, 250 events a page, at most 4 pages a calendar
  ([events.list](https://developers.google.com/workspace/calendar/api/v3/reference/events/list)). At most 600
  events go to the engine; the text then says that more exist.
- **Cache:** the events for one minute (an add or a settings change clears it); the calendar list for five
  minutes.
- **Time zones:** the app sends the phone's time zone with each question. The calendar text gives the time
  now in that zone, says all times are in it, names the PC's zone when it differs, and names each calendar's
  own zone. The review pages show the event in the phone's zone, and the event's own zone when the AI set
  another one.

## Proposing and adding an event

The engine may end an answer with one block:

````
```hud-event
{"calendar":"C1","title":"Dentist","start":"2026-12-03T15:00","end":"2026-12-03T16:00","location":"","notes":""}
```
````

- `calendar` is a key from the calendar text (`C1`, `C2` ...), or left out for the default calendar.
- `start` / `end` are wall-clock times in the user's zone; `timeZone` (an IANA name) only for an event in
  another zone. For an all-day event: `date` and, for more days, `endDate` (the last day).
- The bridge takes the block out of the answer and checks it. It refuses, with the reason shown under the
  answer:
  - a date that does not exist, or one more than a year back or five years ahead;
  - an end before or at the start; longer than 14 days (timed) or 31 days (all-day);
  - an unknown calendar, or one that takes no events;
  - more than one block; a missing title; other fields.
- No end: one hour, shown on the review before anything is added.
- **Review:** the glasses open the review page once, when the answer arrives: the head, title, date, time,
  the calendar, place and notes.
  - A click adds the event; a double-click cancels it.
  - The long-press menu's **Review event** reopens a proposal that waits.
  - The phone shows the same review (Home → Add to calendar) with Add and Cancel.
  - Nothing is added without that click or tap.
- **Once:** the glasses and the phone share one send ID, and the same send ID within ten minutes gets the
  first answer. The Google event ID comes from the proposal's ID ('hd' and its hex digits). A repeated
  insert, after a lost answer or a restart, gets Google's 409 and counts as added, so an event is added at
  most once. A new add of an added event answers "Already added".

## Private API

Same bearer token and private-host gate as the other AI routes; `no-store`. `GET /api/capabilities` has
`aiCalendar: true` on a bridge with these routes.

```
route                                   body / answer
--------------------------------------  ---------------------------------------------------------------
GET  /api/ai/calendar                   { accounts: [{ id, short, address, state, canAdd, calendars,
                                        command? }], default, newChats, timeZone, windowDays }
POST /api/ai/calendar                   { shown?: { <account>: { <calendar id>: bool } },
                                        default?: { account, calendar } | null, newChats?: bool }
POST /api/ai/chats/<id>/calendar        { on: bool }; answers the chat detail
POST /api/ai/chats/<id>/event           { event, action: 'add', sendId } | { event, action: 'cancel' }
POST /api/ai/chats/<id>/messages        { text, timeZone? } (the phone's IANA zone)
```

- Account `state`: `connected`, `not connected`, `sign in again`, `api off`, `unavailable`.
- Chat detail: `calendar` (the switch); `calendarAvailable`; `pendingCalendar`; per message `calendar`
  (that question carried it), `event` (`status` `proposed` / `added` / `cancelled`), `eventError`.
- Errors: `calendar not connected`, `calendar sign-in expired`, `calendar api off`, `calendar unavailable`,
  `calendar busy`, `calendar refused`, `calendar read-only`, `unknown calendar`, `already added`,
  `event cancelled`, `adding`.

## Not in this feature

- No change or deletion of existing events, no invitations (attendees), no reminders other than the
  calendar's defaults.
- No calendars outside Google (iCloud, Outlook).
- No settings page on the glasses: the phone has the switches.
