# Chesly phone-side Messaging and Email

Updated: 2026-12-18

HUD Desk can read your connected chats and email directly from the phone through your own
[Chesly](https://chesly.app/) account and API key, with or without a PC bridge.

## Setup and billing

1. Connect your chat networks and/or email accounts in the Chesly app.
2. Start a Chesly API plan (one 7-day trial per user) and create a REST key at
   [web.chesly.app/api/keys](https://web.chesly.app/api/keys):
   - **Read** ($10/mo): read-only access to chats and email, event stream (2 open, 1-day history) and webhooks (5).
   - **Starter** ($20/mo): adds sending replies with a Full access key.
   - **Personal** ($49/mo) / **Pro** ($99/mo): higher limits and voice-note transcription minutes.
3. In HUD Desk on the phone, open **Settings → Messaging networks** (or **Settings → Email accounts**), select
   **Chesly (your key)**, and paste your key (`ck_live_...`).
4. One Chesly key stored on the phone powers both Messaging and Email. When a PC bridge is also paired, you can choose
   independently whether Messaging and Email use the PC bridge or Chesly.

Each user uses their own Chesly account, plan and key under the
[Chesly API Terms](https://chesly.app/api-terms) (no spam, no selling or sharing others' data, no reselling access, and
each connected network's own rules apply).

**Discount code (Chesly, 2026-12-18):** `HUDDESK` gives 20% off any Chesly API plan for the first year, monthly or
yearly, on top of the 7-day trial. The user enters it at checkout. It is `CHESLY_DISCOUNT_CODE` in
`app/src/chesly.ts`; Settings shows it in the line `cheslyDiscount` (nine languages) with the code in its own
selectable span (one tap selects it). Chesly's order of billing steps is not changed by HUD Desk.

## Security and privacy

- **Local key storage:** The key stays in local phone storage (`chesly-api-key`), is masked (`ck_live_****<last4>`) once
  saved, is never logged, is never sent to the PC bridge, and is only ever sent in `Authorization: Bearer` headers to
  `https://api.chesly.app` (loopback overrides exist only for dev/test harnesses).
- **Replies off by default:** Sending replies requires both a **Full access** key (Starter or higher) AND turning on
  **Allow replies** under Settings → Messaging networks. Every reply still goes through HUD Desk's review-before-send
  flow. Read-only keys and Read plans cannot mutate state; any `403 insufficient_scope` response is surfaced clearly as
  **Read-only key**. Mark-read (`POST /v1/chats/{id}/read`) is skipped in read-only mode so read-only usage stays
  strictly `GET`-only.

- **What Chesly keeps (its privacy policy, <https://chesly.app/privacy>; facts confirmed by Chesly 2026-12-18):**
  - Chesly is a third-party service run by Chesly, Inc. (Delaware, USA); its servers run on AWS in the US.
  - It stores a readable copy of the chats and email you connect; it is not end-to-end encrypted. Data is encrypted in
    transit and at rest. There is no third-party audit or certification yet.
  - API request logs hold metadata only (method, path, status, timing) and are kept 7 days.
  - The live event stream's log DOES hold message text; it is kept 3 days on the Read and Starter plans.
  - The most private option is Messaging through your own PC (Beeper Desktop via the HUD Desk bridge).
  The setup screen says this in nine languages (`cheslyPrivacyNote`, `cheslyPrivacyPc`) and offers the policy address
  through the Copy dialog (`cheslyPrivacyLink`, not a money link). Connect only accounts you are comfortable sharing
  with Chesly.
- **Key choice:** create a **Read only** key by default. Use a **Full access** key only if you want replies (and then also
  turn on Allow replies in HUD Desk).
- **Revoke:** delete the key at [web.chesly.app/api/keys](https://web.chesly.app/api/keys) (HUD Desk then shows Invalid
  Chesly key; also use Remove on the key field to forget it on the phone), and disconnect networks in the Chesly app.

## API contract and live updates

Implementation: `app/src/chesly.ts`, `app/src/phone-chesly.ts`, `app/src/chat.ts`, `app/src/mail.ts`, `app/src/main.ts`.
API reference: [agents.chesly.app/docs](https://agents.chesly.app/docs) (`Chesly-Version: 2026-11-01`). Checked 2026-12-17
against `agents.chesly.app/docs/api.md`, `events.md` and `errors.md`: every endpoint, query parameter (`sort`, `network`,
`networks`, `after`, `Last-Event-ID`) and error code (`too_many_streams`, `events_expired`, `insufficient_scope`) used here exists.

- **CORS:** `api.chesly.app` allows the Even app's local origin (`http://127.0.0.1:<port>`) and `localhost` for the G2
  simulator.
- **Messaging:** `GET /v1/accounts` (excluding `email`), `GET /v1/chats` (with `sort=recent|unread`, cursor pagination,
  unread counts and `is_marked_unread`), `GET /v1/chats/{id}/messages`, `GET /v1/media/{id}` (decoded on the phone to
  576×288 4-bit `GlassImage` for Fit/Zoom), `POST /v1/messages/{id}/transcript` (Personal/Pro full keys),
  `GET /v1/messages/search`, `POST /v1/chats/{id}/messages` (with `Idempotency-Key`), and `POST /v1/chats/{id}/read`.
- **Email (opt-in):** Passes `network=email` on `GET /v1/chats`, `GET /v1/catch_up`, `GET /v1/messages/search`, and
  `GET /v1/chats/{id}/messages` (`email` headers and attachments). Inbox listing and reading work without a PC; Gmail/IMAP
  bridge-only mutations (archive, trash, star, new compose) are disabled while Chesly is the Email source.
- **Live updates:** Connects to `GET /v1/events/stream` with `fetch()` (never `EventSource`, which cannot send
  `Authorization: Bearer`) and includes `email` in `networks` when an email account is connected so one stream covers
  both modules. Resumes with `Last-Event-ID`, deduplicates event IDs, pauses when hidden and reconnects on resume,
  recovers from `410 events_expired` via `GET /v1/catch_up`, and falls back to `GET /v1/events?after=` polling with
  exponential backoff on `429 too_many_streams` or repeated stream drops.
- **Event stream limits (Chesly, 2026-12-18):** one stream per user is fine; the Starter plan allows 2 open at once. A
  dropped stream frees its slot within 45 seconds. `Last-Event-ID` resume covers up to a day back. HUD Desk follows this:
  - A resume (visibility return, reconnect) aborts the old fetch (`AbortController`, `abortTransport()`) before the new
    one opens, so one app never holds two streams.
  - On `429 too_many_streams` it waits at least 45 s (`TOO_MANY_STREAMS_MIN_MS`, or longer if `Retry-After` says so),
    then polls `GET /v1/events?after=` instead of retrying the stream in a tight loop.
  - A cursor older than a day (`410 events_expired`) clears the cursor, calls `GET /v1/catch_up` and reconnects without
    `Last-Event-ID`.
  Tests: `tests/chesly.test.mjs` (the three `Chesly stream:` tests).
- **No-PC mode, HUD, and AI Chat:** With a Chesly key saved, Messaging and Email become available with no PC bridge
  (unpaired, offline, or No-PC test). The HUD home can read message previews, message unread counts, and mail unread
  counts directly from Chesly without a bridge. Phone OpenRouter AI Chat can also enable read-only **Mail & chats**
  context backed by Chesly `catch_up` and `messages/search`.
