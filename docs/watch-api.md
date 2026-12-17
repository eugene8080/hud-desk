# HUD Watch bridge API v1

Updated: 2026-12-16 UTC

The HUD Desk bridge serves smaller JSON responses for the Garmin Connect IQ app at `https://<pc>.<tailnet>.ts.net:8443`. On the watch, Garmin Connect sends requests from the phone over Tailscale. The simulator sends them from the PC. Every `/api/watch/*` request on the main bridge, including CORS preflight, must pass the bridge's configured private-host gate. The public relay does not serve these routes. A request that carries `Tailscale-Funnel-Request` (any value) is outside the gate (`403 private-route`), like `cf-ray` today, so a misconfigured Funnel on the private port cannot open mail, chat, coding or the watch routes.

## Garmin watch (HUD Watch)

HUD Watch brings coding approvals and Beeper messages to supported Garmin watches. The app is coming to the Connect IQ store.

1. Set up the HUD Desk bridge on [Windows](self-host.md) or [macOS](self-host-macos.md). Connect the phone running Garmin Connect to the private network that can reach the bridge. With Tailscale, connect the phone to the same tailnet and give it access to the bridge.
2. On the bridge PC, open the HUD Desk folder used by the running bridge. The documented self-host setup runs the bridge from that folder. `npm run watch:key` also works from an extracted source archive with `package.json`, `scripts/watch-key.mjs` and `bridge/watch-key.mjs`. The command writes to that folder's `.local/`, so use the running bridge's own folder. The Even Hub app package only contains the phone app.
3. Run `npm run watch:key -- new`. It prints the key once and rotates the single active watch key. Update any watch paired with the previous key.
4. Enter the private HTTPS origin, for example `https://<pc>.<tailnet>.ts.net:8443`, and the new key in HUD Watch settings.

Run `npm run watch:key -- status` to check whether a key is configured and `npm run watch:key -- revoke` to remove it. Both commands run from the bridge folder. Rotation and revocation take effect without a bridge restart.

## Authentication

Send the watch key as `Authorization: Bearer <watch key>`. The bridge stores only its SHA-256 digest in its untracked `.local/` directory.

The watch key authorizes only `/api/watch/*`. Other authenticated endpoints handle it like an invalid credential. The bridge pairing token also authorizes watch requests. A private-host request with a missing or invalid credential gets HTTP 401 `unauthorized`. A request outside the private-host gate gets HTTP 403 `private-route`. Private-host CORS preflight returns HTTP 204 without a bearer.

One route takes no bearer: `GET` / `HEAD` `/api/watch/img/<token>`, the photo link. A client using Connect IQ's `Communications.makeImageRequest` first gets a one-time link with its key (`POST /api/watch/chat/photo`). The token in that link authenticates the image fetch. On the main bridge the private-host gate applies to the link as to every other watch route. When the optional public image listener is on, Garmin's internet image servers fetch an absolute HTTPS URL on that listener instead (see Chat photos below); that listener has no private-host gate, no bearer check and no other routes.

## Transport and limits

Responses are UTF-8 `application/json`. Errors use the HTTP status and `{ "ok": false, "error": "<code>" }`. JSON POST bodies are UTF-8 objects up to 8,192 bytes. Oversize uploads get 413 `too-large`. Malformed JSON and invalid fields get 400 `bad-request`. Unknown method and path combinations get 404 `not-found`.

Summary JSON is at most 160 bytes. An inline PNG answer from `POST /api/watch/chat/photo` is at most 33,024 bytes, including JSON fields. The photo link answers a JPEG of at most 61,440 bytes. Every other JSON answer is at most 8,192 bytes. Display text has its terminal escapes, controls and Markdown formatting removed, and whitespace runs collapse. Field limits count Unicode code points and include a trailing `…` when clipped. The byte budget can shorten display text further or reduce the number of rows. Keep handles, IDs and choice values verbatim when sending them back to the bridge.

## Status

### `GET /api/watch/hello`

```json
{
  "ok": true, "v": 1, "bridge": "<BRIDGE_VERSION>", "coding": true, "chat": true,
  "chatReply": true, "chatReact": true, "publicPhotos": false, "inlinePhotos": true,
  "voiceNotes": true, "transcribe": true, "langs": ["en", "yue", "auto"]
}
```

`coding` reports Orca listing availability, `chat` reports Beeper account access, and `transcribe` is true when at least one language is available. `langs` lists the configured speech paths that pass setup checks. FunASR checks its models when it starts, so an inference failure can still return 503.

`chatReply` and `chatReact` indicate that the configured Beeper module supports the corresponding watch routes. Show each action only when its flag and `chat` are true. Older bridges omit both flags.

- `publicPhotos` is true when Beeper and FFmpeg are available and the dedicated public image listener has started with a valid HTTPS origin. The bridge issues absolute, short-lived image URLs in this mode. The watch accepts those URLs on the configured bridge hostname. Funnel must be routed to the image listener for Garmin's servers to reach it.
- `inlinePhotos` is true when Beeper and FFmpeg are available for delivering PNGs in the authenticated photo response. Inline delivery works through the private bridge.
- `voiceNotes` is true when Beeper is available and its FunASR voice-note transcription passes setup checks. It is separate from the languages available for watch microphone dictation.

The bridge sends all three photo and voice-note fields as booleans. On older bridges that omit them, HUD Watch defaults `publicPhotos` to false, infers `inlinePhotos` from bridge version 1.0.313 or later, and infers `voiceNotes` from `auto` or `yue` in `langs`. An explicit false overrides the fallback.

### `GET /api/watch/summary`

```json
{ "v": 1, "ask": 2, "work": 1, "unread": 5, "at": 1765200000 }
```

`ask` counts Coding sessions flagged by Orca as needing attention, `work` counts working sessions, and `unread` counts unread Beeper chats across networks. `at` is the start time of the data refresh in Unix epoch seconds. The bridge shares a refresh across simultaneous requests and serves the completed snapshot for up to 30 seconds. A missing or expired snapshot gets up to 2.7 seconds to refresh. If the sources fail or exceed that deadline, the bridge returns `{ "v": 1, "ask": 0, "work": 0, "unread": 0, "at": 0, "stale": true }`. Treat those zeroes as unavailable data. When Beeper is unconfigured, a successful Coding refresh reports zero unread chats.

## Coding

### `GET /api/watch/coding`

```json
{ "items": [{ "h": "<handle>", "t": "<title>", "s": "ask", "a": "claude", "age": 12 }] }
```

At most 12 items, ordered by `ask` first and then newest activity. Titles are up to 40 characters. States are `ask`, `work` and `idle`. Agents are `claude`, `codex`, `cursor` and `other`. `age` is seconds since the latest recorded activity, or zero if the source has no time.

### `GET /api/watch/coding/thread?h=<handle>[&n=<1-40>][&before=<cursor>]`

```json
{
  "h": "<handle>", "t": "<title>", "s": "ask",
  "lines": ["Check the cursor", "Still me", "The cursor stays put", "while new lines append"],
  "who": "UuAa", "join": "----",
  "older": "<opaque cursor or null>",
  "menu": { "id": "<menu id>", "q": "<question>", "opts": [{ "v": "1", "label": "<choice label>" }] },
  "replies": ["<quick reply label>"]
}
```

Returns up to `n` nonempty conversation lines, oldest first. `n` defaults to 12 when omitted (old watches that send no `n` keep today's page size). Values outside 1–40, or a non-integer, get 400 `bad-request`.

`who` and `join` are strings with exactly one character per entry of `lines`, in the same order (both have `lines.length` characters, at most 40). The example above is a user message of two source lines and an agent message of two source lines. The `/ ` and `> ` prefixes are not part of `lines`; the role is only in `who`.

- `who`: `U` is the first display line of a user message and `u` is any later line of that message (a later source line, or a wrap of one). `A` and `a` are the same for an agent message. `?` is a line with no role prefix, including live screen text that is not in the formatted form, and every wrap of such a line.
- `join`: `-` is a new source line. Every `U` and every `A` line is `-`. `+` is this bridge's wrap of the previous display line at a space (the watch joins with a space). `=` is a hard split inside a word (the watch joins with nothing).

A page that continues a message from the older page keeps that role on its top line (`u` or `a`, not a new `U` or `A`). A Markdown quote whose formatted line is a continuation (`> ` only after the two-space indent) stays in the current message.

Each source line longer than 80 characters is wrapped into several display lines of at most 80 at word boundaries; a single word longer than 80 is hard-split. Conversation text is not clipped by the per-line limit. Under the 8,192-byte answer budget the bridge drops whole lines from the old end of the page (never mid-JSON) and drops the same number of characters from the front of `who` and `join`. Both strings count toward that budget.

`older` is an opaque cursor for the next older page, or `null` when nothing older is available. Pass it as `before=<cursor>` to receive the `n` lines just before that point, oldest first, with a new `older`. Cursors stay valid while new output is appended at the end, and for the same text across repeated requests. A `/clear`, compaction, restarted session, or a mismatch between screen text and saved history that invalidates the anchor returns 409 `cursor-expired` (reload the newest page). A cursor saved before `who` and `join` were added can also return 409 once: cleaning now runs per message, so anchors into the old cleaned text can miss. Reload the newest page; cursors taken after that stay valid. A malformed cursor returns 400 `bad-request`.

Line source: the live screen text when present; when a terminal menu hides screen text, the saved history (or limited scrollback) from `GET /api/history`. Both can carry the same `/ `, `> ` and two-space prefixes (the terminal reader and the saved transcript use one formatter); roles are read from those prefixes before cleaning. When the saved history ends with the screen text, pages continue into that older history rather than stopping at the start of the screen. `older` is `null` only after the oldest line of that combined source. A paged answer carries the same current `menu` and `replies` as the newest page so the watch can still answer from any page.

The title has the same limit as the Coding list. The menu is `null` when closed. An open menu sets `s` to `ask`, with up to 200 characters for the question and nine options in menu order. Option and reply labels have up to 60 characters. Replies are the labels from `GET /api/replies`, in its original order.

The bridge reads the listing, live screen and saved history concurrently. For Windows Orca terminals with a verifiable revision, it keeps built conversation lines for up to four sessions in memory, expiring each 60 seconds after last use. An older page reuses them after checking the live terminal incarnation, output and saved transcript revision. The newest page reads the live screen again. The route log adds numeric `list`, `thread`, `history`, `build`, and `revision` timings in milliseconds and a `cache` hit flag (0 or 1).

### `POST /api/watch/coding/choice`

Send `{ "h": "<handle>", "menuId": "<id>", "v": "<value>" }`. The response is `{ "ok": true, "sent": "<label>" }`. A stale menu ID gets 409 `menu-changed`. Reload the thread to get the current choices. An invalid option for the current menu gets 400 `unknown-choice`.

### `POST /api/watch/coding/reply`

Send `{ "h": "<handle>", "i": 0 }` with the zero-based quick reply index. The response is `{ "ok": true, "sent": "<label>" }`. An open menu gets 409 `menu-open`.

### `POST /api/watch/coding/say`

Send `{ "h": "<handle>", "text": "<message>" }`. The trimmed text must contain 1 to 2,000 UTF-16 code units. The response is `{ "ok": true }`. An open menu gets 409 `menu-open`.

Coding detail and writes require a handle in the bridge's session list and return 404 `session-not-found` for an unknown handle. Known refusals and transport failures return the explicit codes in [Error codes](#error-codes) below (an additive v1 change; old watch builds still see a non-200 and keep working). Delivery or read errors outside those named cases return 500 `internal` and log a filtered reason line. After `502 send-uncertain` or any uncertain write, the watch must not resend automatically: reload the thread first.

## Messaging

### `GET /api/watch/chats[?net=whatsapp]`

```json
{ "items": [{ "id": "<chat id>", "name": "<chat name>", "net": "whatsapp", "unread": 3, "last": "<preview>", "at": 1765200000, "pinned": true }] }
```

The optional `net` filter takes one Beeper network name, case-insensitively. The bridge filters first, then sorts pinned chats ahead of other chats. Within each group it sorts unread first, then newest first. The response has at most 20 chats. Only pinned chats carry `pinned: true`.

The bridge uses its shared [Beeper chat-list scan](https://developers.beeper.com/desktop-api-reference/resources/chats/methods/list/), following older cursors with up to 200 chats per page because the list has no pinned-only filter. The watch uses a completed snapshot and waits up to three seconds for the first one. If the scan is still incomplete, the route returns `503 beeper-stale` and the shared scan can finish in the background for the next request.

Returned network names are lower-case. The name has up to 32 characters and the preview up to 80. When Beeper supplies no preview text, `last` can be a media tag or an empty string. `unread` is the number of unread messages, with a minimum of one for a manually marked unread chat. `at` uses Unix epoch seconds.

### `GET /api/watch/chat?id=<chat id>`

```json
{ "id": "<chat id>", "name": "<chat name>", "chatReply": true, "chatReact": true, "msgs": [
  { "id": "<message id>", "me": false, "from": "<sender>", "text": null, "voice": true, "at": 1765200000 },
  { "id": "<message id>", "me": false, "from": "<sender>", "text": "[photo]", "voice": false, "photo": true, "at": 1765200060 }
] }
```

Returns up to 12 recent messages with IDs, oldest first. Chat names are up to 32 characters and can be empty until the Beeper list has a title. Sender names are up to 24 characters and text up to 400. For voice notes, text holds the cached transcript or `null`. Other media without a caption use a tag such as `[photo]`. `at` uses Unix epoch seconds.

`chatReply` and `chatReact` use the same capability checks as `/api/watch/hello`. Each field is `true` when supported and is otherwise omitted. The watch can use these fields to show actions without another request. Older bridges omit both fields.

`photo` is `true` when the message has an image the bridge can fetch: the same image the glasses show for a chat message (Beeper attachment type `img` or an `image/*` MIME type). Pass the message to `POST /api/watch/chat/photo`. On every other message the field is absent. The text does not change: a photo with a caption keeps the caption, and a photo without one keeps `[photo]`. The field is also absent on a message whose image the bridge's decoder refused (`502 image-failed` below) since the bridge last started.

Stickers and GIFs either work or are not flagged, with one exception. A still sticker, a still WebP and a GIF sent as an image file are flagged and work; a GIF shows its first frame. An animated WebP (most animated WhatsApp stickers) shows its first frame when the bridge's FFmpeg has the `webp_anim` demuxer (FFmpeg 9.1 has it). That is the exception: with an FFmpeg without that demuxer, the message is flagged, its first photo request answers `502 image-failed`, and the flag is absent after that. An attachment that is not an image is never flagged: a video (WhatsApp sends a GIF as an MP4 video), a Telegram animated sticker (TGS, Lottie JSON) or a video sticker (WebM). Should Beeper label one of those as an image, it works when FFmpeg decodes its first frame; otherwise it gets one `502 image-failed` and then no flag.

### `POST /api/watch/chat/photo`

Send `{ "id": "<chat id>", "msg": "<message id>" }`. The response is:

```json
{ "url": "/api/watch/img/<token>", "w": 454, "h": 303, "src": { "w": 3000, "h": 2000 } }
```

or, when the public image listener is configured and started:

```json
{ "url": "https://<pc>.<tailnet>.ts.net/api/watch/img/<token>", "w": 454, "h": 303, "src": { "w": 3000, "h": 2000 } }
```

The bridge reads the image from Beeper (read only) and prepares the image before answering. `w` and `h` are the dimensions of the encoded image in pixels. `src` gives the source dimensions after EXIF rotation, as measured by FFmpeg. `url` is a path on the same origin as the request when the public listener is off (prefix it with the bridge origin the watch uses for its other requests). When the public listener is on, `url` is an absolute HTTPS URL on that listener's configured origin.

#### Inline PNG

To decode the PNG on the watch, send `{ "id": "<chat id>", "msg": "<message id>", "png": 454 }`. The `png` field accepts the numbers `454` and `320`. The authenticated response has this shape:

```json
{ "png": "<base64 PNG>", "w": 454, "h": 303, "src": { "w": 3000, "h": 2000 } }
```

The PNG fits within the requested square, keeps its aspect ratio, and never enlarges. The bridge tries palettes of 256, 128, 64 and 32 colours with ordered dithering. If the PNG is still over 24,576 bytes, the bridge keeps the 32-colour palette and shrinks the longer side by about 10% per attempt down to 160 pixels. If the smallest attempt still exceeds the cap, the route returns `502 image-failed`. The `png` string uses standard base64 without line breaks and is at most 32,768 characters. This mode delivers the image in the POST response and issues no link.

#### Crop (zoom and pan, 2026-12-10)

To show part of the picture sharply, add `crop`, a rectangle in source pixels after EXIF rotation (the same space as `src`):

```json
{ "id": "<chat id>", "msg": "<message id>", "crop": { "x": 1000, "y": 500, "w": 800, "h": 600 } }
```

The answer adds `crop` to either response shape. For a link request:

```json
{ "url": "/api/watch/img/<token>", "w": 454, "h": 341, "src": { "w": 4000, "h": 3000 }, "crop": { "x": 1000, "y": 500, "w": 800, "h": 600 } }
```

- `x`, `y`, `w` and `h` are integers. `crop` present but not a plain object (including `null`), any of the four missing or not a finite integer (`1.5`, `"10"`, a number JSON reads as infinite such as `1e400`), or `w` or `h` below 1: 400 `bad-request`, before the bridge reads anything from Beeper.
- The bridge clamps the rectangle to the picture: a negative `x` or `y` moves that edge to 0, and a rectangle past the right or bottom edge stops there. The `crop` in the answer is the clamped rectangle the bridge used. Example: `{ "x": -100, "y": 2900, "w": 300, "h": 300 }` on a 4000 x 3000 picture answers `"crop": { "x": 0, "y": 2900, "w": 200, "h": 100 }`. Nothing left after clamping (for example `x` at or past `src.w`, or `x + w` at or below 0): 400 `bad-request`; the message keeps its `photo` flag.
- The image is that region, fitted to the requested inline size or to 454 x 454 for a link, with its aspect ratio kept. A 200 x 200 crop stays at 200 x 200 if it fits the byte limit for the chosen mode. The PNG reduces its palette first, and the link JPEG reduces its compression quality first. Both can then reduce dimensions.
- Typical use: open the photo without `crop`, read `src`, then ask for the rectangle in view at each zoom or pan step.
- Both modes use the watch key. A crop the decoder refuses, or one that cannot fit the byte limit, returns `502 image-failed` and removes the message's `photo` flag.
- Without `crop` the answer has no `crop` field.

The bridge keeps each downloaded picture in memory, keyed by chat and message, until 5 minutes after its last use (a request with or without `crop` is a use). At most 4 pictures and 64 MB in total are kept; the least recently used goes first. Another request for a kept picture does not read Beeper. A failed download is not kept, and a picture whose conversion fails with `image-failed` is dropped. The pictures are never written to disk and are gone after a bridge restart.

Each kept source holds up to four successfully encoded variants in memory, evicting the least recently used first. Format, requested side, byte limit and the clamped crop identify each variant. Concurrent opens of the same variant reuse the first successful conversion while the source is kept. Every legacy JPEG response still issues a fresh link. The route log records `cache=hit` or `cache=miss` and milliseconds spent retrieving the source, waiting in the conversion queue and converting, when those stages run.

Why absolute: Connect IQ's `Communications.makeImageRequest` is not fetched by the phone. Garmin's image servers on the internet fetch the URL, convert it and forward it through Garmin Connect. A tailnet-only bridge (`tailscale serve` to the main port) is unreachable to them, so every opened photo needs a public entry point for this route only.

- 400 `bad-request`: a missing or invalid `id` or `msg`, a `png` value other than the numbers `454` and `320`, any `jpeg` field, a malformed `crop`, or a `crop` with nothing left after clamping (see Crop above).
- 404 `photo-unavailable`: the message has no image, or the chat has no message with that ID.
- 503 `images-unavailable`: the bridge has no FFmpeg. The bridge checks this before it downloads anything.
- 502 `image-failed`: the decoder refused the picture (for example, a format it does not support or corrupt data), or no size fits the byte limit.
- 503 `chat-unavailable`: Beeper is not configured.
- Beeper errors while reading the image (for example `502 beeper-response` for an asset over 25 MB) keep their status and code.

The bridge prepares a new image on each call and converts one photo at a time. Each conversion decodes the source picture again. The first request for a picture also downloads it and measures its size. In link mode, FFmpeg 9.1 measurements on 2026-12-10 with kept 4000 x 3000 JPEGs were about 180–240 ms for a 6.2 MB source and 125–135 ms for a 1.1 MB source, with or without `crop`.

### `GET` / `HEAD` `/api/watch/img/<token>`

No `Authorization` header. A successful `GET` answers `image/jpeg` with `content-length`, `cache-control: no-store` and `x-content-type-options: nosniff`. `HEAD` returns the same headers and no body, and does not spend a fetch. The JPEG:

- fits in 454 x 454 pixels, keeps the aspect ratio, and is never enlarged (with `crop`: the cropped region);
- is at most 61,440 bytes (60 KB): the JPEG quality goes down first, then the size, until it fits;
- is a baseline JPEG with one plain JFIF header and no EXIF, GPS, XMP, ICC or comment segment;
- is upright when FFmpeg applies the source's EXIF orientation while it decodes (FFmpeg 9.1 does; older builds may not);
- shows transparent parts (for example, a sticker) as black.

The token is 128 random bits in base64url (22 characters). It is bound to one prepared JPEG and is valid for 60 seconds from the photo answer, for at most 3 `GET` fetches. The bridge keeps tokens in memory only, so a bridge restart ends them. At most 8 are live at once; a ninth photo request drops the oldest. On the main bridge, a request outside the private-host gate gets 403 `private-route` and does not use a fetch. An unknown, expired or used-up token, or a method other than `GET` / `HEAD`, gets 404 `not-found`.

### Public image listener (off by default)

Chat photos that Garmin's servers must fetch need a second bridge listener. Set in the bridge config (usually `config.local.json`):

```json
"watch": {
  "publicImages": {
    "port": 8789,
    "origin": "https://<pc>.<tailnet>.ts.net"
  }
}
```

When that block is present and valid, the bridge binds a second `node:http` server to `127.0.0.1` only on `port`. It answers only `GET` and `HEAD` of `/api/watch/img/<token>` (query string ignored). Every other method or path gets 404 with no detail. It never reaches any other route, the pairing token, the watch key or the private-host gate. Short timeouts (headers about 10 s, request about 15 s), no request body read, no CORS headers. At most about 60 requests per minute; past that the listener answers 429 without touching any token. A bind failure (port in use) logs one line and leaves the main bridge running.

Point Tailscale Funnel at this listener, not at the main bridge port:

```sh
tailscale funnel --bg --https=443 http://127.0.0.1:<port>
```

Use the standard HTTPS port 443. On 2026-12-09, with Funnel on port 10000, a photo the watch opened never reached
the listener: Garmin's image servers made no request at all, so they appear not to fetch from other ports. The
origin then has no port. Port 443 is free on a bridge PC set up with `scripts/setup-windows.ps1` or
`scripts/setup-macos.sh`, which use 8443, 8444 or 10000 for the private bridge.

That gives the PC a public entry point for this listener only. Every photo the watch opens then passes through Garmin's servers. Leave `watch.publicImages` unset to keep the listener off.

### `POST /api/watch/chat/transcribe`

Send `{ "id": "<chat id>", "msg": "<message id>" }`. The response includes `text` (up to 1,000 characters) and, when known, `"engine": "FunASR"`. This uses the same cached transcript or FunASR worker as `POST /api/chat/transcribe`. New bridge transcripts keep the engine in the bridge's in-memory cache. Beeper-supplied transcripts have no recorded engine, so the field is omitted.

### `POST /api/watch/chat/send`

Send `{ "id": "<chat id>", "text": "<message>" }`. The trimmed text must contain 1 to 2,000 UTF-16 code units. The response is `{ "ok": true }`.

### `POST /api/watch/chat/reply`

Send `{ "id": "<chat id>", "msg": "<message id>", "text": "<reply>" }` to quote the selected message. Use the IDs from the chat response verbatim and the same trimmed text limit as `chat/send`. The bridge sends `{ "text": "<reply>", "replyToMessageID": "<message id>" }` to Beeper's `POST /v1/chats/{chatID}/messages`. The response is `{ "ok": true }` once Beeper returns a pending message ID. Keep the reply action on this route so it always carries the quote.

### `POST /api/watch/chat/react`

Send `{ "id": "<chat id>", "msg": "<message id>", "key": "👍" }`. The allowed keys in picker order are 👍 🙏 🙂 😄 😂 😉 😞 😢 👆 ❤️ ✅ (👆 is U+1F446 with no variation selector; ❤️ is U+2764 U+FE0F; ✅ is U+2705). Any other key returns 400 `bad-request`. The bridge sends `{ "reactionKey": "<key>" }` to Beeper's `POST /v1/chats/{chatID}/messages/{messageID}/reactions`. The response is `{ "ok": true }` once Beeper confirms it queued the reaction.

### `POST /api/watch/chat/read`

Send `{ "id": "<chat id>" }`. The response is `{ "ok": true }`.

An unconfigured Beeper module returns 503 `chat-unavailable`. Beeper request and voice-note errors keep their status and code within the watch error envelope.

## Dictation

### `POST /api/watch/transcribe?lang=en|yue|auto&fmt=ogg|wav`

Send the recording as `application/octet-stream`, up to 1,048,576 bytes and 60 seconds. `fmt` is required. `ogg` accepts Ogg Opus and `wav` accepts RIFF/WAVE with integer linear PCM. A time-limited FFmpeg process reads from stdin and outputs 16 kHz mono signed 16-bit little-endian PCM. The decoder enforces the format and codec allowlists.

- `en` is the default. It uses the same dictation engine as `POST /api/transcribe`, selected in the phone's **Local or cloud AI** setting. The returned language is `en`.
- `yue` uses the local Chat FunASR worker with the Cantonese language hint and the configured Chat script conversion.
- `auto` uses the same FunASR worker with language detection. FunASR returns a language tag, `mul` for multiple languages, or `und` when it cannot identify one. For `yue`, a detected tag can also take precedence over the hint.

By default, the bridge loads FunASR in the background and keeps it in memory while a watch key is configured. This uses about 1.4 GB of resident memory on the bridge PC. The bridge picks up watch key setup and revocation while it is running. Set `"speechResident": false` inside the `watch` object in `bridge/config.local.json` to restore the 10-minute watch idle timeout. Authorized watch requests also warm FunASR in the background, except for the public photo link. Messaging voice notes alone use a two-minute idle timeout.

The worker runs one silent inference pass before it reports ready, so a successful warm-up moves the first transcription's CUDA initialization into startup.

After a failed FunASR start, background warm-up waits 10 minutes before trying again. In resident mode the bridge schedules that retry automatically after a startup failure, worker exit, or inference failure. Transcription requests can still start a worker immediately.

If dictation reaches FunASR while it is cold or still loading, the bridge waits and then transcribes the recording. Loading can outlast the phone's Garmin Connect request timeout, so the watch may show a connection failure even if the bridge finishes successfully. English dictation using local Whisper can wait up to five seconds for the shared engine to become free before returning 503.

The response is `{ "text": "<transcript>", "lang": "<detected or requested language>", "ms": 123, "bytes": 40960, "engine": "FunASR" }`. `ms` measures elapsed time from decode through transcription, including any wait for the engine. `bytes` is the length of the received recording or the joined recording. Refusals also include `bytes` when the length is known. If a request was refused before the body was read, the length can come from its Content-Length header. Older watch builds can ignore `bytes`.

`engine` is an optional display string of up to 24 characters. It identifies the engine that produced the text. The watch adds the `PC bridge:` prefix. Older watch builds can ignore the field.

- `FunASR` for `yue` or `auto`.
- `Whisper` for the CPU path, including a GPU-configured Whisper worker that falls back to CPU.
- `Whisper GPU` for the local GPU path, which normally uses large-v3-turbo.
- `Gemini (cloud)` or `OpenRouter (cloud)` for the corresponding cloud voice path.

The field is omitted when there is no transcript or when a GPU-enabled Whisper build does not identify the backend it used in its startup diagnostics. Errors are 413 `too-large` for the byte or duration limit, 415 `bad-audio` for an invalid media type, format or recording, 400 `lang-unsupported` for other languages, and 503 `voice-unavailable` when the requested engine or FFmpeg is unavailable or inference fails.

### `POST /api/watch/transcribe/part?upload=<id>&part=<n>`

Use the same watch authorization, private host, and `application/octet-stream` media type. Use an upload ID of 8 to 32 characters from `[A-Za-z0-9_-]` and a zero-based decimal part number from 0 through 63. Send 1 through 65,536 bytes per request. The response is `{ "ok": true, "bytes": 32768 }`, where `bytes` is the running sum for this upload. Sending the same index again replaces the stored part. This endpoint stores the body in memory and returns before any decode or transcription.

The bridge holds up to four open uploads. A fifth evicts the upload whose last part arrived earliest. An upload expires 120 seconds after its last stored part. Invalid query fields or an empty part return 400 `bad-request`. A wrong media type returns 415 `bad-audio`. An announced or received part over 65,536 bytes returns 413 `too-large`. An update that would raise the stored sum above 1,048,576 bytes returns 413 `too-large` and discards the upload. An older bridge returns 404 for this route.

### Finish an upload with `POST /api/watch/transcribe`

Add `upload=<id>&parts=<m>&total=<B>` alongside `lang` and `fmt`. Supply all three upload fields together. `parts` is the decimal part count from 2 through 64, and `total` is the decimal recording length from 1 through 1,048,576 bytes. Invalid or missing upload fields return 400 `bad-request`. Send the last part (index `m-1`) as the body. The bridge joins the stored parts at indices 0 through `m-2`, in order, followed by the body.

A missing part, unknown or expired upload, or mismatch with `total` returns 409. For example, `{"ok":false,"error":"upload-incomplete","bytes":22}` reports the length of the available parts and the final body. An unknown or expired upload reports zero bytes. Stored parts stay available until expiry so the watch can resend missing parts and retry the final request. A completed join goes through the same format, byte and duration limits and engine selection as a single request. Once a valid final request identifies all required parts, any answer other than 409 discards the upload.

### Dictation logs

The part route logs `[watch] /api/watch/transcribe/part <status> part=<n> bytes=<part bytes> total=<stored bytes> <ms>ms`. For a refusal, `part=-1` indicates no validated index and `bytes=0` is used if the part length is unavailable.

Transcription logs decode, worker startup and inference milliseconds. `bytes=` records the received or joined size when known. A joined transcription adds `parts=<m>`. `seconds=` is the decoded 16 kHz mono 16-bit PCM length divided by 32,000 and rounded to one decimal. It is omitted when decode fails. The engine follows when known, for example `engine=FunASR`. These logs omit upload IDs, transcripts and audio.

## Error codes

All watch errors use the HTTP status and `{ "ok": false, "error": "<code>" }`. Dictation errors also report `bytes` when known. Adding explicit Coding refusal and transport codes is an additive v1 change: older watch builds still receive a non-200 response and keep working.

### Coding write and read errors

| Status | Code | Cause | Suggested watch wording | Retry policy |
| --- | --- | --- | --- | --- |
| 400 | `bad-request` | Malformed JSON or invalid fields (`h`, `text`, `i`, `n`, `before`). | Invalid request | Do not retry unchanged. |
| 400 | `unknown-choice` | Choice value `v` is not in the current menu. | Choice unavailable | Do not retry; reload thread. |
| 404 | `session-not-found` | Handle is no longer in the bridge's session list. | Session closed | Do not retry; reload list. |
| 409 | `menu-open` | An interactive choice menu is open (`coding/say`, `coding/reply`). | Question open — pick a choice | Do not retry as text; reload thread and answer the menu. |
| 409 | `menu-changed` | Menu ID no longer matches the open menu (`coding/choice`). | Choices changed | Do not retry; reload thread. |
| 409 | `cursor-expired` | Paging anchor no longer matches (`coding/thread`). | Reloading thread | Safe to reload newest page without `before`. |
| 409 | `terminal-closed` | Orca terminal is disconnected or orphaned. | Terminal closed | Do not retry; reload list. |
| 409 | `read-only` | Session cannot accept input now: read-only local CLI session (or another local send for that agent is already in flight), read-only Orca chat, or a Hermes terminal instead of its verified gateway session. | Session is read-only | Do not auto-retry; user may retry later once the session is writable. |
| 502 | `send-uncertain` | Local CLI resume or Hermes delivery did not complete cleanly; the text may already have been taken. | Send uncertain — check thread | **Must not resend automatically.** Reload the thread before sending again. |
| 503 | `orca-unavailable` | Orca CLI or `orca terminal send` failed or Orca is unavailable. | Orca unavailable | Safe for the user to retry manually after checking Orca (do not auto-replay writes blindly if Orca may have accepted input). |
| 500 | `internal` | Unexpected bridge error (reason logged on the bridge). | Bridge error | Do not auto-retry writes; check thread or bridge log. |

### Transport, Chat, Photo and Dictation errors

- Auth & gate: `401 unauthorized`, `403 private-route`, `404 not-found`, `413 too-large`, `502 response-too-large`.
- Chat & photos: `404 photo-unavailable`, `502 image-failed`, `503 chat-unavailable`, `503 images-unavailable`, plus Beeper error statuses and codes (such as `409 chat-read-only`, `502 beeper-response`, `502 beeper-network`, `503 beeper-stale`).
- Chat replies and reactions: `409 chat-read-only` when the cached chat is read-only, `502 send-uncertain` when Beeper may have queued the write without a usable acknowledgement, and `503 chat-unavailable` when the Beeper module is unconfigured. Reload the chat before attempting another write after `send-uncertain`. The bridge and watch must never retry it automatically.
- Dictation: `400 lang-unsupported`, `413 too-large`, `415 bad-audio`, `503 voice-unavailable`.

## Logs and fixtures

The watch HTTP log records the matched route, HTTP status, result count and elapsed time. It omits headers, queries, request bodies, chat names, message text and transcripts. Answers with HTTP status >= 500 add one line `[watch] <route> <status> error=<code> reason=<message>` with the error's message cut to 200 characters and filtered through the same printable allowlist as `POST /api/diag/page` (every other character becomes `?`). The part route is the sole exception and emits only its numeric log line. The photo link is a credential for 60 seconds. Its log line on the main bridge names `/api/watch/img/*`, never the token, and records the number of JPEG bytes served (`bytes=`) instead of a count. The public listener logs `[watch] public /api/watch/img/* <status> <GET|HEAD> bytes=<n> <ms>ms ua=<User-Agent, printable ASCII, at most 60 characters>`; never the token, never the path of a refused request, never an IP. Refused-request lines are capped at about 10 per minute, then one line with the count. Nothing else about a picture is logged.

The bridge tests exercise its HTTP routes with synthetic Coding and Beeper fixtures. The dictation tests generate Ogg Opus and PCM WAV through FFmpeg and substitute the inference engines. The photo tests generate their pictures with FFmpeg (a large noise JPEG with EXIF and a comment added, a translucent PNG, an animated GIF, a four-colour quadrant JPEG, the same with an EXIF orientation 6 added), or substitute the conversion. The watch app can use its own fixture server in the simulator.

## Changes from draft v0

- The hello language list reflects currently available speech paths and includes `auto` when FunASR is available. English follows the shared dictation setting, while Cantonese and automatic detection use the existing local Chat FunASR worker.
- Summary defines an explicit unavailable snapshot (`at: 0`, zero counts, `stale: true`) when no sample younger than 30 seconds can be served. The refresh deadline is 2.7 seconds.
- The API defines fallbacks for unavailable activity times, chat titles and previews, and counts a manually marked unread chat as one in its list row. Chat network names and filtering are case-insensitive. Messages without a usable ID are omitted.
- The contract now specifies zero-based replies, the additional label limits, byte-budget clipping, the UTF-16 input limit for outgoing text, and error codes for invalid fields, unavailable modules and unknown sessions. Dictation defaults to English when `lang` is omitted.
- Coding thread lines wrap at 80 characters instead of clipping; `n` (1–40, default 12) and `before`/`older` page backward through screen text and extending saved history; invalid cursors are 400, expired cursors are 409 `cursor-expired`.
- Chat photos (2026-12-08): the `photo` flag on chat messages, `POST /api/watch/chat/photo`, and the header-free one-time link `GET /api/watch/img/<token>`.
- Public image listener (2026-12-09): optional Funnel-facing listener for `GET`/`HEAD` `/api/watch/img/<token>` only; absolute `url` when on; `HEAD` does not spend a fetch; private-host gate refuses `Tailscale-Funnel-Request`.
- Coding thread roles (2026-12-10): `who` and `join` sit beside `lines`. A cursor from before this change can 409 once because per-message cleaning moves the anchors; reload the newest page.
- Photo zoom (2026-12-10): `src` in every `POST /api/watch/chat/photo` answer; optional `crop` (source pixels after EXIF rotation, clamped, 400 when malformed or empty, never enlarged) answered with the clamped `crop`; downloaded pictures kept in memory 5 minutes after the last use (at most 4 and 64 MB).
- Explicit Coding write/read error codes and >= 500 reason logging (2026-12-11, additive v1): `409 terminal-closed`, `409 read-only`, `502 send-uncertain` (must not auto-resend), `503 orca-unavailable`. Watch reason logs use the `/api/diag/page` character allowlist and a 200-character cap.
- Dictation uploads (2026-12-11, additive v1) add the part route, the final upload query fields and `bytes` on transcribe responses where the recording length is known.
- Inline chat photos (2026-12-13, additive v1) accept `png: 454` or `png: 320` to deliver an indexed PNG in the authenticated POST response.
- Quoted chat replies and reactions (2026-12-15, additive v1) add the `chatReply` and `chatReact` flags to hello and chat detail, and separate authenticated POST routes.
