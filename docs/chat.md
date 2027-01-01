# Messaging module

Updated: 2026-12-30 UTC

## Setup

Keep Beeper Desktop running on the bridge PC. In **Beeper Settings → Developers**, create an access token for HUD Desk and save the token as plain text in `.local/beeper-token.txt` in the bridge checkout. Use a dedicated token. Beeper Remote Access can stay off because the bridge connects to `http://127.0.0.1:23373`. [Beeper Desktop API](https://developers.beeper.com/desktop-api/)

Add these keys to the bridge checkout's gitignored `bridge/config.local.json`. If `privateHosts` already exists for Email, keep its allowed Tailscale Serve hostname.

```json
{
  "beeper": {
    "tokenFile": ".local/beeper-token.txt",
    "refreshSeconds": 120,
    "asrLanguage": "auto",
    "asrScript": "s2hk",
    "asrIdleMinutes": 10,
    "translationModel": "qwen3.8:27b"
  },
  "privateHosts": ["<Tailscale Serve hostname>"]
}
```

An empty `beeper` object uses the defaults above. Keep the token file under the gitignored `.local/` directory and restrict access using its file permissions. The bridge reads the config at startup and loads the token from the file when calling Beeper.

### Local speech and translation

Received audio uses FunASR SenseVoiceSmall on CUDA with a separate FSMN-VAD pass. VAD limits sections to 15 seconds. The bridge reuses one recognizer and one VAD model across languages and shares them with Cantonese and automatic watch dictation. The isolated Python helper exits after 10 minutes without transcription work by default, releasing its host and GPU allocations. Set `beeper.asrIdleMinutes` to a positive number up to 1,440 to change the timeout. The first note after idle starts the helper again and can take longer. The English Whisper setup in `scripts/setup-voice.ps1` still serves dictated replies.

The bridge keeps transient audio only for the current job. The in-memory transcript and translation caches each keep at most 2,048 entries and 4 MiB of serialized data. If a completed request leaves the helper at least 512 MiB above its warm-up baseline, the bridge returns the result and exits the helper before processing another note.

From a private connection with the bridge pairing token, `GET /api/chat/speech-diagnostics` reports `currentMB`, `peakMB`, and `modelLoaded`. The values are in MiB of private committed memory on Windows and resident memory on Linux and macOS. The bridge samples the helper after warm-up and each inference. The current value drops to zero on stop, and the sampled peak spans helper restarts until the bridge itself restarts.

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

**Unread first** (2026-12-02; Eugene: "an option in the filter menu to sort by unread both in the g2 and the app"). Filter by Network's first row is `Sort: [Recent] Unread first`, the current order in brackets; a click selects the other order, the cursor stays on the row, and the list starts again from its first page. The phone's Networks card has the same choice (Sort: Recent / Unread first). One saved setting (`chat-sort`, beside the network filter `chat-networks`) serves the glasses, the phone and both Forward to pickers (the phone's picker keeps listing every network, in this order). Unread first = the chats with unread messages first, newest first among them, then the read chats newest first. The bridge sorts before it pages (`?sort=unread`), so the pages, row 0's count and the network filter agree. A bridge without it (no `chatSort` in `GET /api/capabilities`) gets no `?sort=`, the row and the phone choice are hidden, and the saved choice is kept for the next bridge that sorts. Opening a chat marks it read, so it leaves the unread block; the cursor stays on its row number.

Each row follows WhatsApp Desktop (Eugene, 2026-11-29), for example `/ Riverly (in person){3}  [22:17|WhatsApp]`:

- `{3}` after the title is Beeper's count of unread messages. A chat that is marked unread with no count, and a read chat, show no braces.
- The right column is `[time|network]`. The time is by calendar day in the phone's time zone: today `22:17` (24-hour), the day before `Yesterday`, 2 to 7 days ago the weekday (`Monday`; 7 days ago is today's weekday), 8 or more days ago `22/11/2026` (DD/MM/YYYY). A timestamp after the current time counts as today.
- The phone's zone is read again each time the list is drawn (Eugene, 2026-11-29: "use the user phone's time zone instead. this should be dynamic as this app is public"). A phone that changes zone while the app runs shows the new zone at the next list redraw (refresh, page change or module switch), provided the WebView reports the new zone; that is not yet checked on a phone, and reopening the app picks it up in any case. There is no zone setting. Beta 1.0.113 used the bridge PC's zone; a bridge started with that version still sends a `timeZone` field, and the app ignores it.
- A long title is shortened with `…` and keeps `{N}` and the right column, also in the compact menu. A network name too long for the 248 px right column next to the time (`Google Messages`, `Facebook Messenger`) is shortened with `…`. WhatsApp, Signal, Telegram, Instagram and Messenger always fit.

The owner's own chat (2026-12-02; Eugene: "why does the G2 messaging module show me under my phone number instead of my name? ... in my actual WhatsApp it shows <his name> (you)"): Beeper titles WhatsApp's 'Message yourself' chat with the owner's phone number (the account's `displayText`) and marks no chat as a self-chat. What its local API returned (read-only GET /v1/accounts and /v1/chats, 2026-12-02; field names and booleans only, no values): accounts carry `user` { `id`, `fullName`, `phoneNumber`, `displayText`, `username`, `email`, `imgURL`, `isSelf` }; chats carry `type` ('single' or 'group') and `participants` { `items`, `hasMore`, `total` }, each participant { `id`, `fullName`, `phoneNumber`, `username`, `imgURL`, `isSelf`, `isAdmin`, `isPending`, `isNetworkBot`, `cannotMessage` }. The WhatsApp self-chat: 'single', one participant `isSelf` (an `id` only) and one whose `phoneNumber` is the owner's; Beeper's own 'Note to self': 'single', one `isSelf` participant. The bridge (`bridge/beeper.mjs` selfChatName) treats a single chat whose complete participant list is the owner only (`isSelf`, the owner's phone number or user id) as the owner's chat, on every network, and sends `selfName` (the owner's `fullName`, else `displayText`) when its title names the owner by an identifier or is empty; a self-chat with a name of its own ('Note to self') keeps it. The app writes `<name> (You)` in the menu language (`chatSelf`: Du, Vous, Tu, Tú, 自分, 나, 你; agent translations) on the glasses' list, Forward to on the glasses and the phone, the review's `To:` and the chat's own title. On 2026-12-02 the rule renamed exactly one of 1,040 chats (the WhatsApp self-chat); the 139 WhatsApp chats titled with someone else's number stay as they are.

The reader opens on the newest message. Pages fill from the newest row back, so the last page is full
and ends with the newest message, and the short page is the oldest one (Eugene, 2026-11-28: the last
page showed one message, sometimes the page before it too, then a full page). A newest message longer
than one page starts its own page so it reads from its first line. Email does not page this way: it pages forward and opens at the top of the newest message (docs/email.md; 1.0.98-1.0.99 filled Email back too, which opened a one-message mail on its last page, fixed in 1.0.100). Swipe up for earlier pages and swipe down on the last page to refresh. Beeper chats start live refresh after you send a reply, or when you open or refresh a chat whose newest message in either direction is less than two minutes old. While the chat is visible on connected, worn glasses and HUD Desk is in the foreground on the glasses, it checks every 5 seconds (15 seconds in Power saver), even with the phone page hidden. Krakora standby allows these checks. Each new message renews the window until two minutes after its message timestamp. After two quiet minutes it returns to manual refresh. The bottom row shows Live when space allows; without that marker the chat may be refreshed manually. When you are on the last page, live refresh and a swipe down to refresh open at the first new incoming message. If the new conversation text from that message onward fits on the last page, it stays there. Otherwise it starts a new page at that message’s first line, and you can swipe down through the rest. Messages sent by you alone open at the last page. A New hint appears while reading earlier pages and the current reading position is preserved. In Native scroll, a long new reply starts at its first wrapped row and continues in scrollable sections. The counter reaches 100% when the final row is in view. Keyboard Up/Down move one wrapped row, Left/Right move nine rows (one screen), and the phone preview offers the same row and screen movements by swiping vertically and horizontally. The Bots conversation view follows the same rules. Incoming messages found this way are marked read. Your messages begin with `/ ` and incoming messages begin with `> ` and the sender name. Opening an unread chat marks the whole chat read in Beeper once it is on screen (`POST /v1/chats/{chatID}/read`, empty body; Eugene, 2026-11-27). Beeper may send a read receipt to the other person where the network supports it. A failure shows `not marked read` in the status row and the chat stays unread. HTML line breaks in Beeper's text (`<br>`) show as line breaks.

Media uses `[Voice 0:12]`, `[Audio 0:12]`, `[Photo]`, `[Video]`, `[Sticker]`, `[File]` or `[Location]`. Duration appears when Beeper supplies it. Captions follow the tag.

**Page tap actions and status row (2026-12-11, Eugene's tap design).** The bottom status bar (native text, every pixel font, and the phone's 'On your glasses' preview) names what a tap on the visible page will do, in the menu language, and runs or lets the user pick among the page's actions:

1. **Nothing to do on the page:** shows the page counter and `[Tap&Hold for Input]` (on non-read-only chats), as before.
2. **One action available:** the status row names it (`[Tap for image]`, `[Tap to transcribe]`, `[Tap to translate]`, `[Tap for PDF]`, `[Tap for link]`) and a single tap runs it directly:
   - **Image:** opens the first photo on the page; when several photos are on the page, the image viewer pages to the others as before.
   - **Transcribe:** transcribes the visible page's untranscribed voice notes (`[Voice 0:12 · transcribing…]` → `[Voice 0:12] transcript`; `[Voice 0:12 · not transcribed]` on error). With `Translate: Off`, a voice note already in the target language stops there; a voice note in another language (as reported by FunASR) leaves `[Tap to translate]` on the bar so a second tap translates it. Because transcription reflows the chat, `[Tap to translate]` follows the notes just transcribed even if reflow moved them onto the next page.
   - **Translate (on demand, when `Translate: Off`):** translates the visible page's foreign messages (and any just-transcribed foreign voice notes) into the app language, adding translations in parentheses.
   - **PDF:** saves a PDF attachment from the open Beeper chat to Reader > Clipped. The action is available on any page of the chat when the loaded messages contain a PDF and the bridge offers Reader files. One PDF goes straight to Clipped. For several, the picker shows each file name, date and sender, newest first. Use PgUp/PgDn to change pages, or say the file name or its visible number with Krakora. **Added to Clipped** offers **Open**. Sending the same attachment again opens the existing document. Errors distinguish an unavailable download, a file over 50 MB and a file that does not contain a PDF.
   - **Link:** opens the visible page's https link in the Reader (several links on the page open the 'Which link?' picker).
3. **Two or more actions available:** the status row lists short action words in fixed order — `Image`, `Transcribe`, `Translate`, `PDF`, `Link` (localized across all nine languages). Tap opens the choice with the first action highlighted (`[Image] Transcribe`); swipe moves the highlight without turning pages; tap runs the highlighted action; double-tap cancels the choice without leaving the chat. Hold still closes the choice and starts voice dictation. If the highlighted words do not fit the row next to the page counter in a language or font, tap falls back to a small selectable list (using the same native picker layout as the long-press menus), where double-tap returns to the chat and hold closes the list to dictate.
4. **Working and failure states:** while transcribing or translating (`Transcribing…`, `Transcribing 2 of 3…`, `Translating…`), taps are ignored. On failure (`Transcription failed: <reason>`, `Translation failed: <reason>`, `Photo failed: <reason>`, `Link failed: <reason>`), the status bar appends `[Tap to retry]` (clipping only the reason when needed so `[Tap to retry]` stays visible) and a tap retries the failed action.

**Foreign-language detection (`app/src/chat-lang.mjs`).** A message counts as foreign when it is not in the translation target language (the Translate picker language when enabled, or the app's interface language when `Translate: Off`):
- **Voice notes:** uses the language tag FunASR reports after transcription (`sameLanguage(tag, target)`), falling back to transcript text detection when the tag is missing or `'und'`; `'mul'` counts as foreign.
- **Text messages:** deterministic script detection handles cross-script cases (Han, Hiragana/Katakana, Hangul, and other non-Latin scripts vs Latin). For Latin-script text (`en`, `fr`, `de`, `it`, `es`), `app/src/chat-lang.mjs` uses a lightweight local diacritic and function-word scorer instead of calling Ollama in the background — keeping `Translate: Off` strictly zero-network/zero-GPU until the user explicitly taps `[Tap to translate]`. The same shared helper runs on the bridge (`bridge/beeper.mjs` `shouldTranslateLine`) so unaccented foreign Latin messages are also sent to Ollama when translating to English. If Ollama decides a line needs no translation, the app records it as checked so `[Tap to translate]` clears.

**Long-press menus and Links to the Reader.**
- **Send to Reader** (id 1118) runs the same PDF action from the chat's long-press menu. Ask AI leads the menu when available.
- **Transcribe voice notes** (id 1125; shown whenever the open chat has any voice note without a transcript and `chatFeatures.transcribe` is true) transcribes untranscribed voice notes across all pages, newest first (capped at 24), independent of the page tap.
- **Open link in Reader** (id 1124; shown when the conversation has a link and the Reader module is on) takes the page's link, or the conversation's when the page has none (the picker shows the newest nine, each row the host without `www.` and then as much of the path as fits 48 bytes). The app reads the links from each message's own text (`app/src/chat.ts` `textLinks`), not from the wrapped page, so a link that wraps over two rows is one link; a translation that repeats the address adds no copy, and the same address twice in a chat is one entry at its newest place. It drops sentence punctuation after an address (`.`, `,`, `;`, `:`, `!`, `?`, quotes, `*`), a closing `)` `]` `}` that the address did not open, and the `#fragment`; it keeps the query, so a gift link keeps its code. An address ends at a space, `<`, `>`, `"`, a CJK character or CJK punctuation. Plain http links are not offered (the bridge adds https only). Every network Beeper connects is covered. The add is `POST /api/reader/add { url }` (docs/reader.md, 'Links from Messaging'). A link inside a Beeper HTML anchor whose text is not the address is not offered: the bridge keeps the anchor's text only (`bridge/chat-text.mjs`).

**Translation modes: automatic and on-demand (2026-12-11).** Use **Translate: Off** / **Translate: `<language>`** in the reader long-press menu (id 1108) or the **Translate** selector in the phone's Messaging Networks / Settings card. Clicking the menu row opens a picker with Off and the app's nine languages, each in its own name (`English`, `简体中文`, `繁體中文`, `Français`, `Deutsch`, `Italiano`, `日本語`, `한국어`, `Español`), with the current choice marked (`*`). One saved setting (`chat-translate`) is shared by the glasses and the phone (an old saved `true` reads as `en`).
- **`Translate: <language>` (automatic):** Messaging shows the original immediately and translates the conversation automatically in the background (and auto-translates new voice transcripts) into the chosen target language; no `Translate` tap action is offered on the status bar.
- **`Translate: Off` (on demand):** nothing is sent to Ollama automatically. Pages with foreign text or foreign transcribed voice notes offer `[Tap to translate]` (or `Translate` in the multi-action bar) to translate that page on demand into the app language. Turning `Translate` back to `Off` from a language hides automatic translations immediately.
- Older bridges that omit `chatTranslateTargets` from `GET /api/capabilities` offer Off and English only and receive no `target` field.

Hold to dictate using local Whisper. Release to review the text, click to send, or double-click to cancel. Double-click leaves the chat (when no action choice is open). The reader shows `sent` when Beeper accepts the submission and assigns a pending message ID. It shows `not sent` when the app receives no success response. A disconnect can hide an accepted send, so refresh the chat to check before submitting again. Neither the app nor the bridge automatically replays a send. [Beeper send response](https://developers.beeper.com/desktop-api-reference/resources/messages/methods/send/)
