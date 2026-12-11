# Messaging module

Updated: 2026-12-11 UTC

## Setup

Keep Beeper Desktop running on the bridge PC. In **Beeper Settings → Developers**, create an access token for Orca Glass and save the token as plain text in `.local/beeper-token.txt` in the bridge checkout. Use a dedicated token. Beeper Remote Access can stay off because the bridge connects to `http://127.0.0.1:23373`. [Beeper Desktop API](https://developers.beeper.com/desktop-api/)

Add these keys to the bridge checkout's gitignored `bridge/config.local.json`. If `privateHosts` already exists for Email, keep its allowed Tailscale Serve hostname.

```json
{
  "beeper": {
    "tokenFile": ".local/beeper-token.txt",
    "refreshSeconds": 120,
    "asrLanguage": "auto",
    "asrScript": "s2hk",
    "translationModel": "qwen3.8:27b"
  },
  "privateHosts": ["<Tailscale Serve hostname>"]
}
```

An empty `beeper` object uses the defaults above. Keep the token file under the gitignored `.local/` directory and restrict access using its file permissions. The bridge reads the config at startup and loads the token from the file when calling Beeper.

### Local speech and translation

Received audio uses FunASR SenseVoiceSmall on CUDA with a separate FSMN-VAD pass. VAD limits sections to 15 seconds. An isolated Python process loads both models on the first transcription or during watch warm-up. Messaging alone keeps the process for two minutes of inactivity. Authorized watch activity extends that window to ten minutes. The English Whisper setup in `scripts/setup-voice.ps1` still serves dictated replies.

- Set `beeper.asrPython` to the interpreter in an existing FunASR venv. For a venv in `.local/voice/venv`, the bridge resolves the interpreter automatically. Otherwise it tries `python` on PATH.
- Install FFmpeg using `winget install --id Gyan.FFmpeg --exact`. The bridge tries PATH first. Set `beeper.ffmpegPath` to the installed executable when the bridge's service environment cannot find it on PATH.
- Use `asrLanguage: "auto"` (default since 2026-12-11) for mixed languages so SenseVoiceSmall detects Mandarin, Cantonese, English, Japanese and Korean, `"yue"` to force Cantonese, or `"zh"` to force Mandarin. `asrScript: "s2hk"` applies OpenCC Hong Kong Traditional conversion to Chinese segments. Set it to `"none"` to display SenseVoice's native script. A Beeper-supplied transcript is shown as received. [SenseVoiceSmall](https://github.com/QwenAudio/SenseVoice)
- Keep Ollama running on `127.0.0.1:11434`. `ollama list` shows downloaded models. Set `beeper.translationModel` to a locally installed model if you use a different model from the default. The bridge checks model metadata before sending it text and declines cloud models.

#### Independent Windows venv

The verified configuration used Python 3.12 and CUDA 12.8 wheels on the RTX 5090. Install packages and provision models before enabling transcription.

```powershell
python -m venv .local/voice/venv
$chatPython = '.local/voice/venv/Scripts/python.exe'
& $chatPython -m pip install torch==2.11.0 torchaudio==2.11.0 --index-url https://download.pytorch.org/whl/cu128
& $chatPython -m pip install funasr==1.4.15 modelscope==1.40.1 opencc-python-reimplemented==0.1.7 soundfile==0.14.0
& $chatPython -c "import torch; assert torch.cuda.is_available()"
```

Copy the model directories from an existing ModelScope cache, or download them into `.local/voice/models` before starting the bridge.

```powershell
$modelScope = '.local/voice/venv/Scripts/modelscope.exe'
$senseVoice = '.local/voice/models/iic--SenseVoiceSmall'
$voiceActivity = '.local/voice/models/iic--speech_fsmn_vad_zh-cn-16k-common-pytorch'
& $modelScope download --model iic/SenseVoiceSmall --local_dir $senseVoice
& $modelScope download --model iic/speech_fsmn_vad_zh-cn-16k-common-pytorch --local_dir $voiceActivity
if ((Get-FileHash "$senseVoice/model.pt").Hash -ne '833CA2DCFDF8EC91BD4F31CFAC36D6124E0C459074D5E909AEC9CABE6204A3EA') { throw 'SenseVoice checksum mismatch' }
if ((Get-FileHash "$voiceActivity/model.pt").Hash -ne 'B3BE75BE477F0780277F3BAE0FE489F48718F585F3A6E45D7DD1FBB1A4255FC5') { throw 'FSMN-VAD checksum mismatch' }
```

The verified weights are 936,291,369 bytes for SenseVoice and 1,721,366 bytes for FSMN-VAD. The worker uses the configured `beeper.asrModelDir` and `beeper.asrVadDir` when set. Otherwise it checks the directories above, then the ModelScope `models/<model>/snapshots/master` cache under `MODELSCOPE_CACHE` or `~/.cache/modelscope`. It loads from disk without looking up a model on the network. [SenseVoice weights](https://modelscope.cn/models/iic/SenseVoiceSmall) · [FSMN-VAD weights](https://modelscope.cn/models/iic/speech_fsmn_vad_zh-cn-16k-common-pytorch)

## Use

Click row 0, swipe to **Messaging** in the module strip and click (docs/session-list.md, 'Module strip'), or select **Messaging** on the phone. The first row below it opens **Filter by Network**. Network checkboxes on the phone and the glasses share the same saved selection. On the glasses, **All networks** while it is on turns every network off (the list then shows no chats); with none or some on, it turns them all on. The glasses show up to eight chats per page in activity order, with `/` for unread and `-` for read. Row 0 (2026-11-30) reads `[Messaging {3}]  HUD Desk 1.0.x  1-8 of 56`: the unread chats of the selected networks on the button, in braces (2026-12-02), and on the right the chats on this page and how many match the network filter. That total is exact once the bridge has read every page of Beeper's chat list; until then, and with a bridge before 2026-11-30 (no total), row 0 shows `1-8 of many`.

**Unread first** (2026-12-02; Eugene: "an option in the filter menu to sort by unread both in the g2 and the app"). Filter by Network's first row is `Sort: [Recent] Unread first`, the current order in brackets; a click selects the other order, the cursor stays on the row, and the list starts again from its first page. The phone's Networks card has the same choice (Sort: Recent / Unread first). One saved setting (`chat-sort`, beside the network filter `chat-networks`) serves the glasses, the phone and both Send to a chat pickers (the phone's picker keeps listing every network, in this order). Unread first = the chats with unread messages first, newest first among them, then the read chats newest first. The bridge sorts before it pages (`?sort=unread`), so the pages, row 0's count and the network filter agree. A bridge without it (no `chatSort` in `GET /api/capabilities`) gets no `?sort=`, the row and the phone choice are hidden, and the saved choice is kept for the next bridge that sorts. Opening a chat marks it read, so it leaves the unread block; the cursor stays on its row number.

Each row follows WhatsApp Desktop (Eugene, 2026-11-29), for example `/ Riverly (in person){3}  [22:17|WhatsApp]`:

- `{3}` after the title is Beeper's count of unread messages. A chat that is marked unread with no count, and a read chat, show no braces.
- The right column is `[time|network]`. The time is by calendar day in the phone's time zone: today `22:17` (24-hour), the day before `Yesterday`, 2 to 7 days ago the weekday (`Monday`; 7 days ago is today's weekday), 8 or more days ago `22/11/2026` (DD/MM/YYYY). A timestamp after the current time counts as today.
- The phone's zone is read again each time the list is drawn (Eugene, 2026-11-29: "use the user phone's time zone instead. this should be dynamic as this app is public"). A phone that changes zone while the app runs shows the new zone at the next list redraw (refresh, page change or module switch), provided the WebView reports the new zone; that is not yet checked on a phone, and reopening the app picks it up in any case. There is no zone setting. Beta 1.0.113 used the bridge PC's zone; a bridge started with that version still sends a `timeZone` field, and the app ignores it.
- A long title is shortened with `…` and keeps `{N}` and the right column, also in the compact menu. A network name too long for the 248 px right column next to the time (`Google Messages`, `Facebook Messenger`) is shortened with `…`. WhatsApp, Signal, Telegram, Instagram and Messenger always fit.

The owner's own chat (2026-12-02; Eugene: "why does the G2 messaging module show me under my phone number instead of my name? ... in my actual WhatsApp it shows <his name> (you)"): Beeper titles WhatsApp's 'Message yourself' chat with the owner's phone number (the account's `displayText`) and marks no chat as a self-chat. What its local API returned (read-only GET /v1/accounts and /v1/chats, 2026-12-02; field names and booleans only, no values): accounts carry `user` { `id`, `fullName`, `phoneNumber`, `displayText`, `username`, `email`, `imgURL`, `isSelf` }; chats carry `type` ('single' or 'group') and `participants` { `items`, `hasMore`, `total` }, each participant { `id`, `fullName`, `phoneNumber`, `username`, `imgURL`, `isSelf`, `isAdmin`, `isPending`, `isNetworkBot`, `cannotMessage` }. The WhatsApp self-chat: 'single', one participant `isSelf` (an `id` only) and one whose `phoneNumber` is the owner's; Beeper's own 'Note to self': 'single', one `isSelf` participant. The bridge (`bridge/beeper.mjs` selfChatName) treats a single chat whose complete participant list is the owner only (`isSelf`, the owner's phone number or user id) as the owner's chat, on every network, and sends `selfName` (the owner's `fullName`, else `displayText`) when its title names the owner by an identifier or is empty; a self-chat with a name of its own ('Note to self') keeps it. The app writes `<name> (You)` in the menu language (`chatSelf`: Du, Vous, Tu, Tú, 自分, 나, 你; agent translations) on the glasses' list, Send to a chat on the glasses and the phone, the review's `To:` and the chat's own title. On 2026-12-02 the rule renamed exactly one of 1,040 chats (the WhatsApp self-chat); the 139 WhatsApp chats titled with someone else's number stay as they are.

The reader opens on the newest message. Pages fill from the newest row back, so the last page is full
and ends with the newest message, and the short page is the oldest one (Eugene, 2026-11-28: the last
page showed one message, sometimes the page before it too, then a full page). A newest message longer
than one page starts its own page so it reads from its first line. Email does not page this way: it pages forward and opens at the top of the newest message (docs/email.md; 1.0.98-1.0.99 filled Email back too, which opened a one-message mail on its last page, fixed in 1.0.100). Swipe up for earlier pages and swipe down on the last page to refresh. Your messages begin with `/ ` and incoming messages begin with `> ` and the sender name. Opening an unread chat marks the whole chat read in Beeper once it is on screen (`POST /v1/chats/{chatID}/read`, empty body; Eugene, 2026-11-27). Beeper may send a read receipt to the other person where the network supports it. A failure shows `not marked read` in the status row and the chat stays unread. HTML line breaks in Beeper's text (`<br>`) show as line breaks.

Media uses `[Voice 0:12]`, `[Audio 0:12]`, `[Photo]`, `[Video]`, `[Sticker]`, `[File]` or `[Location]`. Duration appears when Beeper supplies it. Captions follow the tag.

**Page tap actions and status row (2026-12-11, Eugene's tap design).** The bottom status bar (native text, every pixel font, and the phone's 'On your glasses' preview) names what a tap on the visible page will do, in the menu language, and runs or lets the user pick among the page's actions:

1. **Nothing to do on the page:** shows the page counter and `[Tap&Hold for Input]` (on non-read-only chats), as before.
2. **One action on the page:** the status row names it (`[Tap for image]`, `[Tap to transcribe]`, `[Tap to translate]`, `[Tap for link]`) and a single tap runs it directly:
   - **Image:** opens the first photo on the page; when several photos are on the page, the image viewer pages to the others as before.
   - **Transcribe:** transcribes the visible page's untranscribed voice notes (`[Voice 0:12 · transcribing…]` → `[Voice 0:12] transcript`; `[Voice 0:12 · not transcribed]` on error). With `Translate: Off`, a voice note already in the target language stops there; a voice note in another language (as reported by FunASR) leaves `[Tap to translate]` on the bar so a second tap translates it. Because transcription reflows the chat, `[Tap to translate]` follows the notes just transcribed even if reflow moved them onto the next page.
   - **Translate (on demand, when `Translate: Off`):** translates the visible page's foreign messages (and any just-transcribed foreign voice notes) into the app language, adding translations in parentheses.
   - **Link:** opens the visible page's https link in the Reader (several links on the page open the 'Which link?' picker).
3. **Two or more actions on the page (`image`, `transcribe`, `translate`, `link`):** the status row lists short action words in fixed order — `Image`, `Transcribe`, `Translate`, `Link` (localized across all nine languages). Tap opens the choice with the first action highlighted (`[Image] Transcribe`); swipe moves the highlight without turning pages; tap runs the highlighted action; double-tap cancels the choice without leaving the chat. Hold still closes the choice and starts voice dictation. If the highlighted words do not fit the row next to the page counter in a language or font, tap falls back to a small selectable list (using the same native picker layout as the long-press menus), where double-tap returns to the chat and hold closes the list to dictate.
4. **Working and failure states:** while transcribing or translating (`Transcribing…`, `Transcribing 2 of 3…`, `Translating…`), taps are ignored. On failure (`Transcription failed: <reason>`, `Translation failed: <reason>`, `Photo failed: <reason>`, `Link failed: <reason>`), the status bar appends `[Tap to retry]` (clipping only the reason when needed so `[Tap to retry]` stays visible) and a tap retries the failed action.

**Foreign-language detection (`app/src/chat-lang.mjs`).** A message counts as foreign when it is not in the translation target language (the Translate picker language when enabled, or the app's interface language when `Translate: Off`):
- **Voice notes:** uses the language tag FunASR reports after transcription (`sameLanguage(tag, target)`), falling back to transcript text detection when the tag is missing or `'und'`; `'mul'` counts as foreign.
- **Text messages:** deterministic script detection handles cross-script cases (Han, Hiragana/Katakana, Hangul, and other non-Latin scripts vs Latin). For Latin-script text (`en`, `fr`, `de`, `it`, `es`), `app/src/chat-lang.mjs` uses a lightweight local diacritic and function-word scorer instead of calling Ollama in the background — keeping `Translate: Off` strictly zero-network/zero-GPU until the user explicitly taps `[Tap to translate]`. The same shared helper runs on the bridge (`bridge/beeper.mjs` `shouldTranslateLine`) so unaccented foreign Latin messages are also sent to Ollama when translating to English. If Ollama decides a line needs no translation, the app records it as checked so `[Tap to translate]` clears.

**Long-press menus and Links to the Reader.**
- **Transcribe voice notes** (id 1125; shown whenever the open chat has any voice note without a transcript and `chatFeatures.transcribe` is true) transcribes untranscribed voice notes across all pages, newest first (capped at 24), independent of the page tap.
- **Open link in Reader** (id 1124; shown when the conversation has a link and the Reader module is on) takes the page's link, or the conversation's when the page has none (the picker shows the newest nine, each row the host without `www.` and then as much of the path as fits 48 bytes). The app reads the links from each message's own text (`app/src/chat.ts` `textLinks`), not from the wrapped page, so a link that wraps over two rows is one link; a translation that repeats the address adds no copy, and the same address twice in a chat is one entry at its newest place. It drops sentence punctuation after an address (`.`, `,`, `;`, `:`, `!`, `?`, quotes, `*`), a closing `)` `]` `}` that the address did not open, and the `#fragment`; it keeps the query, so a gift link keeps its code. An address ends at a space, `<`, `>`, `"`, a CJK character or CJK punctuation. Plain http links are not offered (the bridge adds https only). Every network Beeper connects is covered. The add is `POST /api/reader/add { url }` (docs/reader.md, 'Links from Messaging'). A link inside a Beeper HTML anchor whose text is not the address is not offered: the bridge keeps the anchor's text only (`bridge/chat-text.mjs`).

**Translation modes: automatic and on-demand (2026-12-11).** Use **Translate: Off** / **Translate: `<language>`** in the reader long-press menu (id 1108) or the **Translate** selector in the phone's Messaging Networks / Settings card. Clicking the menu row opens a picker with Off and the app's nine languages, each in its own name (`English`, `简体中文`, `繁體中文`, `Français`, `Deutsch`, `Italiano`, `日本語`, `한국어`, `Español`), with the current choice marked (`*`). One saved setting (`chat-translate`) is shared by the glasses and the phone (an old saved `true` reads as `en`).
- **`Translate: <language>` (automatic):** Messaging shows the original immediately and translates the conversation automatically in the background (and auto-translates new voice transcripts) into the chosen target language; no `Translate` tap action is offered on the status bar.
- **`Translate: Off` (on demand):** nothing is sent to Ollama automatically. Pages with foreign text or foreign transcribed voice notes offer `[Tap to translate]` (or `Translate` in the multi-action bar) to translate that page on demand into the app language. Turning `Translate` back to `Off` from a language hides automatic translations immediately.
- Older bridges that omit `chatTranslateTargets` from `GET /api/capabilities` offer Off and English only and receive no `target` field.

Hold to dictate using local Whisper. Release to review the text, click to send, or double-click to cancel. Double-click leaves the chat (when no action choice is open). The reader shows `sent` when Beeper accepts the submission and assigns a pending message ID. It shows `not sent` when the app receives no success response. A disconnect can hide an accepted send, so refresh the chat to check before submitting again. Neither the app nor the bridge automatically replays a send. [Beeper send response](https://developers.beeper.com/desktop-api-reference/resources/messages/methods/send/)

## Bridge routes

| Request | Response |
| --- | --- |
| `GET /api/capabilities` | Adds `chat` to `modules` when the Beeper block is configured, `chatShare: true` (2026-12-02: the two share routes below), `chatSort: ['recent', 'unread']` (2026-12-02: the orders `GET /api/chat/list` takes as `sort`), and `chatTranslateTargets` (2026-12-11: the nine app language tags `POST /api/chat/translate` accepts in `target`). |
| `GET /api/chat/networks` | Sorted network names from Beeper accounts. |
| `GET /api/chat/list?networks=&page=0` | `{ items, unread, hasMore, total, totalExact }` with eight chats per page. `total`: the chats matching the network filter; `totalExact` false while Beeper's chat list is still being read (or, with a network filter, before its accounts list is read), when `total` is the count so far. Each item has `id`, `title`, `date`, `unread`, `unreadCount` (an integer, 0 when Beeper sends none or an invalid value), `readOnly` and `network`, plus `hasPdf: true` when the chat's recent messages hold a PDF (2026-11-30; absent otherwise; rule below). Pass comma-separated network names or leave the filter empty for all networks. `sort=unread` (2026-12-02): the unread chats first, newest first among them, then the read chats; `sort=recent` or no `sort`: newest first; any other value is 400. Sorted before paging. While Beeper's list is still being read, an unread-first page is answered once more unread chats than its end are in (later chats are older); else at the cold wait, with `totalExact` false. |
| `shareLimit` on each `GET /api/chat/list` item (2026-12-02) | `{ text, caption }`: how long a shared text may be in that chat, in UTF-8 bytes (a text within the cap in bytes is within it under any count a network uses). Beeper's own per-chat figure first (`Chat.capabilities.maxTextLength` and `attachments['m.file'].maxCaptionLength` in the local spec 5.0.0; on 2026-12-02 Beeper sent none), then the network: WhatsApp 65,536, Signal 65,536, Slack 40,000, Instagram and Messenger 20,000, X 10,000, LinkedIn 8,000, Telegram 4,096 (captions 1,024), Discord 2,000, Beeper/Matrix 24,000; any other network (iMessage, Google Messages, unknown) 4,000. Sources in `app/src/chat-article.mjs`: each mautrix bridge's `MaxTextLength` (github.com/mautrix/<network> `pkg/connector/capabilities.go`), Discord's API docs, the Matrix spec's 65,536-byte event limit. |
| `GET /api/chat/messages?id=<chat-id>` | `{ messages }` with the latest Beeper message batch in chronological order. |
| `POST /api/chat/transcribe` with `{ chatId, messageId }` | `{ text, language }`. The language is the SenseVoice language tag, `mul` for mixed tags, or `und` when auto produces no recognized tag. |
| `POST /api/chat/translate` with `{ chatId, messageIds, target? }` | `{ items }` with translations identified by message ID. Optional `target` (one of `chatTranslateTargets`, default `'en'` for older apps) chooses the target language; cache keys include `target`. Each item can have `textLines` and `voice` translations. A null translation leaves the original as-is (including messages already in the target language). |
| `POST /api/chat/send` with `{"chatId":"<chat-id>","text":"<reply>"}` | `{"ok":true}` after Beeper accepts one text message. |
| `POST /api/chat/share` with `{ chatId, readerId, text, sendId }` | Send to a chat (2026-12-02): one message with a Reader document. `text` is the message as reviewed; the bridge attaches the document's file itself (`GET /api/reader/share` says which: none for a web article, else its PDF or its Markdown as `.md`). Since 2026-12-02 (task share-article-text) a web article's text goes in `text`, and `attach: true` (only `true`; the key is otherwise absent) sends the article as its `.txt` instead (`textFile`). `text` may be at most the chat's cap in UTF-8 bytes (`shareLimit.text`, or `shareLimit.caption` with a file; never over 65,536), else 413 `too long for this chat` and nothing is sent; `attach` for a document with no article text: 409 `nothing to share`. This route reads a body of up to `MAX_SHARE_BODY_BYTES` (bridge/beeper.mjs: 6 × 65,536 + 16 KB, the JSON of the longest accepted text with its worst escaping); a larger body is refused unread with 413 `too long for this chat`. The 413 goes out before the connection closes: the bridge then reads and discards the rest of the body (at most 64 MB or 10 s) and closes only after it, so the client reads the answer instead of a connection reset (2026-12-04; every early answer to a body works this way, bridge/server.mjs `respond`). Every other chat route reads up to 64 KB. `{"ok":true}` once Beeper answers with a pending message id. One send per `sendId` (10 minutes): a repeat returns the first answer and sends nothing; the same id for another chat is refused (409). A chat the list marks read-only: 409 `chat-read-only`. Beeper refused it: 502 `beeper-request`, and the same id may try again. Beeper did not answer the message request: 502 `delivery uncertain`, and that id is never sent again. |
| `POST /api/chat/share-image?chatId=&sendId=&name=` | The glasses picture to a chat (2026-12-02): the PNG's bytes as `application/octet-stream`, up to 8 MB (as Save on the PC takes it; 415 for anything but a PNG). Sent as an image with no text, once per `sendId`. |
| `POST /api/chat/pdf` with `{ chatId, messageId, file }` | A message's PDF attachment (its place among the message's `pdfs`, from 0) in the Reader: `{ ok, id, status, title, existing? }` (2026-11-30; docs/reader.md). Messages list PDF attachments as `pdfs: [{ name }]`; the app shows `[PDF: name.pdf]` and offers 'Open PDF in Reader' in the long-press menu; double-click from the document returns to the chat page (2026-12-06). |

The Messaging routes require the bridge bearer token and an allowed private Host. Cloudflare headers cause a 403, including on CORS preflights. Responses use `Cache-Control: no-store`. The bridge keeps account and chat list snapshots in memory, refreshes them in the background, and waits up to about three seconds for a cold list before serving available rows. The unread count can be partial during initial loading. Transient upstream read failures use bounded retries with back-off. Bridge logs include the route, status, count and elapsed time.

**PDF mark on list rows (2026-11-30).** Eugene: "it's not obvious that the emails or WhatsApp have pdf attachments? maybe that a pdf indicator to next to a session name on the email and chat menus". The app draws ` *PDF*` after the title and its unread count (`Sam Lee{3} *PDF*`; Eugene, same day: "should say Sam Lee *PDF*"; the asterisks are literal characters on the glasses, not Markdown; `titleSuffix`, kept whole when the title is shortened, native and pixel Menu fonts, plain ASCII in every language). "Recent" means either:

- the chat's last message, from Beeper's `preview` that every `GET /v1/chats` page already carries (a PDF attachment: `application/pdf` type or a `.pdf` file name, not a voice note), or
- the message batch the bridge last read for that chat (`GET /api/chat/messages`, i.e. when it was opened, transcribed or translated), remembered in memory for up to 2,048 chats and replaced on the next read of that chat.

Cost: no extra Beeper request; a list poll never reads a chat's messages. A PDF older than the last message in a chat not opened since the bridge started has no mark (a bridge restart forgets the opened chats). Whether Beeper's `preview` carries the attachments for real WhatsApp documents is not checked with real data.

## Beeper allowlist and beta limits

The bridge permits `GET /v1/accounts`, `GET /v1/chats`, `GET` or `POST /v1/chats/{chatID}/messages`, and `GET /v1/assets/serve?url=…`. The existing reply POST accepts only a non-empty `text` field. Send to a chat (2026-12-02) adds exactly two shapes: `POST /v1/assets/upload/base64` with `{ content, fileName, mimeType }` (base64 content up to 50 MB of file; `application/pdf`, `text/markdown`, `text/plain` (2026-12-02: a web article's `.txt`) or `image/png`; a file name with no path), and `POST /v1/chats/{chatID}/messages` with `{ attachment: { uploadID, fileName, mimeType } }` and an optional non-empty `text` up to 65,536 UTF-8 bytes (the largest network cap; each chat's own cap is checked before the request). Beeper parses `text` as Markdown: "Plain text and Markdown are accepted and converted to Beeper rich text for networks that support formatting" ([send message](https://developers.beeper.com/desktop-api-reference/resources/messages/methods/send); the local spec says the same), so a web article's text is sent as the Markdown the networks render (docs/reader.md, Send to a chat). Checked against Beeper Desktop's own spec (`GET /v1/spec`, API 5.0.0 on Beeper Desktop 4.3.366, read 2026-12-02) and the docs: [upload base64](https://developers.beeper.com/desktop-api-reference/resources/assets/methods/upload_base64), [send message](https://developers.beeper.com/desktop-api-reference/resources/messages/methods/send) (one attachment per message; attachments added in Desktop API v4.2.499, 2026-01-23). No real send was made in testing. The new asset read uses an `mxc://` or `localmxc://` URL from the requested message in the re-read chat. Other operations fail before reaching Beeper. [Beeper Desktop API reference](https://developers.beeper.com/desktop-api-reference/)

FFmpeg converts voice attachments to 16 kHz mono WAV. The bridge removes the temporary input and WAV after processing. Files up to 32 MiB and five minutes are supported. The app receives message metadata and text without asset URLs or paths. Transcripts and translations are cached in bridge memory per chat and message. The two new routes re-read the chat and only process the selected visible messages. Translation sends one local Ollama batch for messages loaded on open, then a batch for new transcripts after each click. Model inference stays on the bridge PC and logs do not contain chat content or asset identifiers.

The reader displays Beeper's latest message batch. Older server-side history, attachment playback, quoted-message replies, editing, and marking a chat unread are outside this beta. Chats Beeper marks read-only show the reader without voice reply.

The test suite and Even simulator fixture use synthetic Beeper data. The RTX 5090 smoke test used eSpeak NG-generated speech in Ogg/Opus, M4A/AAC, and MP3. Warm calls including decoding took 0.11–0.13 seconds per 1.3–2.3 second clip. Cold calls took 13–39 seconds. Forced Cantonese tagged 4/4 Cantonese clips correctly with 14 character edits over 29 reference characters. Forced Mandarin tagged 4/4 with 6 edits over 31 characters. Auto tagged only 1/4 of these short Cantonese clips as Cantonese. This small synthetic sample measures the pipeline and is insufficient to estimate real voice-note accuracy.

## Availability (2026-11-27)

`GET /api/capabilities` adds `chatFeatures: { transcribe, translate }`. `transcribe` is true when the
bridge finds ffmpeg and the Python interpreter (PATH, `beeper.ffmpegPath`, `beeper.asrPython` or
`.local/voice/venv`). `translate` is true when Ollama on `127.0.0.1:11434` answers `/api/show` for
`beeper.translationModel` with a local model (cached one minute). The app hides Translate (reader menu
and phone) and ignores reader clicks for transcription when a feature is false, and re-reads the
capabilities each time a chat opens. A bridge without the field offers both, as before.

Use **Ask AI…** in a conversation’s long-press menu to ask about its messages and available voice-note transcripts. [AI Chat setup](ai-chat.md) covers engine choice and chat history.
