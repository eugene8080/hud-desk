# HUD Desk

**Read your agent sessions, email and chats on G2. Talk, type on a Bluetooth keyboard, open pictures.**

HUD Desk (formerly Orca Glass, renamed 2026-11-27) connects Even Realities G2 glasses to the Claude Code and Codex sessions on your Windows PC or Mac (with or without Orca), to Gmail or any IMAP/SMTP mailbox, and to Beeper chats. Click the module name at the top left of a list on the glasses and the top row lists every module the bridge offers (Coding, Email, Messaging, Reader, AI Chat, Markets, in the phone bar's order); swipe to one and click to switch. The bridge on your PC handles mail, messages, speech and local models. AI Chat can also use a cloud engine you choose.

This is Eugene's Windows/Android fork of [2ero20ne's Orca Glass](https://github.com/2ero20ne/orca-glass), licensed under MIT. It is developed and tested with the Even Realities app on Android; the Even Hub app has no Android-specific code, but it has not been tried on an iPhone. The plugin ID stays `com.eugene8080.orcaglass`.

## Availability

As of 2026-12-15 the Even Hub **public build is 1.0.300** ( install it from [Even Hub](https://hub.evenrealities.com/catalogue/com.eugene8080.orcaglass)) and the **beta is 1.0.442**. Each public version is also on [GitHub Releases](https://github.com/eugene8080/hud-desk/releases) with its notes and the exact package Even Hub serves.

**Newer builds:** betas come out often and go to Even Hub's Testing group. To join, email quietsignal.apps@gmail.com with the email address of your Even Realities account; the beta then appears in the Even app under Me > Beta tester. Even Hub's "Upload a build" adds versions to an app in your own developer account, so to run your own copy, build it from source under your own package ID.

Watch it: [4-minute tour](https://www.youtube.com/watch?v=HtZRN_1xOh0) · [57-second short](https://youtube.com/shorts/ftVVKovQjOQ).

See [current work](TODOS.md), [beta setup and release history](docs/beta-install.md) and the [feature list](store/features.md).

## What's new

<!-- changelog:start -->
### 1.0.442 (2026-12-19)

- Keyboard button: solid red when the keys are not reaching the app, a green outline when they are, in every colour theme. Typing no longer turns it red. The old default colour theme is back as HUD Desk Classic.

### 1.0.441 (2026-12-19)

- Coding: when a session's reply ends with a numbered list of options, you can pick one with the ring, a number key or by saying the number, on the glasses and the phone.

### 1.0.440 (2026-12-18)

- AI Chat: one Claude and one Codex, with switches for files, running code and web search. A chat is only created when you ask something. Ask AI is now in the Messaging, Email, Reader and Coding menus, on the HUD home and on a Markets company page. Ctrl+I opens Ask AI.

Every version: [CHANGELOG.md](CHANGELOG.md) and the [changelog on the website](https://eugene8080.github.io/hud-desk/changelog.html).
<!-- changelog:end -->

## Set up on your PC

Run the one-command setup, then paste the pairing code into HUD Desk on your phone. The bridge runs on your computer and connects through your private Tailscale network; the phone needs Tailscale too. Use a phone build that supports address-carrying pairing codes (1.0.94 or later). To show the code again, open **HUD Desk - pairing code** from the Start menu (setup also puts it on the Desktop; on macOS it is a `.command` file in `~/Applications` and on the Desktop). It runs `npm run pair` in the right folder in a normal window (not as administrator), copies the code and prints a QR code: point the phone camera or Google Lens at it to copy the code onto the phone. By hand: in PowerShell, `cd` to the `hud-desk` folder that setup created (`npm run pair:where` prints it from inside that folder) and run `npm run pair`. Paste the code into the one Pairing code field. A valid code starts with `eho2.` or `eho3.`. Setup needs PowerShell as administrator; pairing does not. If `npm run pair` prints no code, it says what is missing (Tailscale, or running setup again). See [pairing troubleshooting](docs/self-host.md#pairing-troubleshooting). [Windows setup](docs/self-host.md) · [macOS setup](docs/self-host-macos.md) (not yet run on a real Mac)

Run `npm run bridge:update` in the HUD Desk folder when phone Settings shows a bridge update. [Windows update](docs/self-host.md#update-the-bridge) · [macOS update](docs/self-host-macos.md#update-the-bridge)

## Garmin watch (HUD Watch)

HUD Watch brings coding approvals and Beeper messages to supported Garmin watches. The app is coming to the Connect IQ store.

In HUD Watch settings, enter the private HTTPS address of your HUD Desk bridge, for example `https://<pc>.<tailnet>.ts.net:8443`, and make sure the phone running Garmin Connect can reach it. For a Tailscale setup, connect that phone to the same tailnet with access to the bridge.

On the bridge PC, run `npm run watch:key -- new` from the folder that runs HUD Desk and copy the printed key into HUD Watch. This rotates the single active watch key. Update any watch paired with the previous key. Run `npm run watch:key -- status` to check whether a key is configured and `npm run watch:key -- revoke` to remove it. See the [HUD Watch setup and API](docs/watch-api.md#garmin-watch-hud-watch).

## Features

**Coding (Claude Code and Codex, with or without Orca)**
- [Claude Code terminal and editor-panel sessions, plus Codex CLI](docs/local-agents.md) without Orca; through Orca also Cursor, OpenCode, Pi, OpenClaude and Hermes Agent, with model and status. Orca chat sessions are listed read-only (the Orca CLI cannot send to a chat).
- Filter by Agent or by workspace. All agents includes Hermes and offers Orca workspaces and Hermes groups in the same picker. Rows show `[workspace/Agent]`. Usage for Codex, Claude and Cursor drawn as bars, with reset times.
- Book-style reader: whole-page swipes, `/` your turns, `>` replies, one status row with model, activity animation, timer and page.
- Hold to talk, review the transcript, then click to send. Voice uses local Whisper by default, with cloud options in Settings. Numbered prompts open as choices.

**Email (Gmail, or any IMAP/SMTP account: [setup](docs/email-providers.md))**
- One mailbox at a time (work or personal), Filter by Label with voice or typed search. Opening a thread marks it read.
- With a Bluetooth keyboard: compose, reply, reply all, forward, archive, delete, star and undo with Gmail's keys. Hold Space for talk and long-press menus (same as the ring); a short Space still turns the page. Drafts show on the glasses; review, then send.
- Pictures in mail, including newsletter images fetched over HTTPS when you open them (ad and tracking images skipped).

**Messaging (Beeper Desktop: WhatsApp, Signal, Telegram and more)**
- Rows show the day and the app, e.g. `[27Nov/Signal]`; Filter by Network. Conversation formatting (lists, quotes, line breaks) shown as plain text.
- Voice notes transcribed on the PC (FunASR, tuned for Cantonese). Translate puts English on the row under each foreign line, through a local Ollama model.
- Photos open on the glasses. A link someone sends (a forwarded article) opens in the Reader: click its page, or 'Open link in Reader' in the long-press menu; double-click returns to the chat.

**[AI Chat](docs/ai-chat.md)**
- Start a standalone chat or ask about a Reader document, email thread or Messaging conversation. Choose local Ollama, Claude, Codex, Cursor, OpenRouter, Antigravity (Gemini on your Google account) or Gemini (Google AI Studio key). Ask by voice or type on the phone. Chat history stays on the bridge PC.

**Pictures**
- AI Labels: the local AI reads every printed line of a chart, infographic or screenshot and HUD Desk draws it back in place in Scientifica 5x11, so titles, ticks and notes become readable. [How it works](docs/pictures.md)
- Original Picture tuned for the G2's 16 green levels (flat tones for charts and screenshots, thin edges and dithering for photos), Zoom in sections, and AI Readout with the picture-reading engine selected in Settings.

**Phone: control the glasses from the preview**
- The 'On your glasses' preview on the phone page is a ring you can see: tap = click, double-tap = back, swipe up or down = the ring's swipes, swipe left or right = whole pages. A tap on a list row moves the cursor to that row, then opens it; a tap on the top row opens the module strip. Hold = the long-press menu: an app cannot open the glasses' own long-press popup, so the phone shows the same actions as a list on the glasses (as `Ctrl+,`). Where a hold talks (a Coding, Messaging or AI Chat conversation, the Email label search) a hold on the preview talks, until you lift your finger. A double-tap on a module list does nothing: the phone never closes the app.

**Keyboard**
- Tap **Keyboard** in the phone header, then press a key. A solid red button means HUD Desk is waiting for a key. A green outline means a key reached the app. The button returns to red when the phone locks, the page goes to the background, or the WebView loses focus. It shows key delivery to HUD Desk. Android manages physical Bluetooth pairing. Keep the screen on during keyboard use in **Settings > Bluetooth keyboard**.
- Gmail-style keys everywhere; VS Code-style `Ctrl+P`, `Ctrl+Shift+P`, `Ctrl+Shift+F` (the font page of the screen in front, as Word and Excel open Font), `Ctrl+Tab`, `Ctrl+F`, `Ctrl+,`, `Ctrl+I` (Ask AI for the screen in front); `Ctrl+1` to `Ctrl+5` choose the modules; `Tab` / `Shift+Tab` switch to the next / previous module on a list or move the ball on the HUD (`Enter` opens); `Enter` on the top row opens the module strip (`Left` / `Right` move, `Enter` picks, `Esc` closes); `Ctrl+6` shows the phone's Settings page (again: the module page); `?` shows every key on the glasses.
- On every module list `Ctrl+F` finds rows as you type (`F3` / `Shift+F3` next and previous), and `Enter` searches the content: Gmail's own search, Beeper's message search, the Reader's documents, the AI chats and the Coding transcripts ([how it works](docs/search.md)).

**Reader: articles, PDFs and notes ([how it works](docs/reader.md))**
- Paste a link or a text on the phone page, or drop `.pdf`, `.txt` and `.md` files into the `HUD Desk Reader` folder in Documents on your PC. The PC turns each one into Markdown and keeps the library and your reading position. Tap a title on the phone to open it on the glasses; hold or press Del on the glasses to delete a document or its row after a Yes/No screen. Swipe a Reader or AI Chat row left on the phone to delete it with five seconds to Undo. A folder file goes to the PC's Recycle Bin when its last version is deleted. A PDF in a chat or a mail opens in the Reader from the glasses' menu ('Open PDF in Reader'), as does an https link in a chat ('Open link in Reader'), and the phone's Reader card can upload a file. **News feeds** (Settings > Reader > News feeds: presets such as Bloomberg, BBC, CBC, The Guardian, WSJ, CNN's front page, or any RSS/Atom address or a site's front page, up to 30; without a subscription you still get headlines, summaries and any free stories): the Reader list's Feed tab lists the headlines (Clipped / Feed / PC Library tabs; a row with a copy on the phone ends with |P, and the long-press row 'Only on phone' filters a tab to those), and the full articles are preloaded on the PC (10 by default, one every 30 s, through the PC's Chrome for a listed site and your own login); a front-page source is one extra Chrome page load per refresh when its site is on that list; free-story feeds can hide the articles you cannot read. **Reading without the PC**: documents you open, News articles ready in advance and documents you pin with *Keep on phone* are saved on the phone (100 MB limit, Settings > Reader > Offline reading), so on a plane or a subway the Reader still lists and opens them, with your place kept and sent to the PC when it is back.
- Web articles through Mozilla Readability, with a Wayback Machine copy when a page is paywalled or gone. A link the site refuses offers Fetch again, and Save to Wayback, which publishes the link (gift codes included) on the public Wayback Machine, so it asks first. A bookmark in your phone's Chrome sends the page you are reading (a gift link, a page you passed a check on, an archive.today or Wayback snapshot) to the Reader: your browser sends what it already shows, with a key that can only add pages. The same key works from Android's share sheet (a small web app your bridge serves; share a link from any app) and from a desktop Chrome extension you load from the clone's `extension` folder ([how](docs/reader.md#share-from-other-apps-and-the-desktop-extension-2026-12-04)). PDFs through their own text layer, or Marker when it is set up; for a scan or a hard layout, pick Claude Code or Codex for that one document (your own login, read-only, only when you ask).

**Display**
- Native text or pixel fonts (Departure, Misc Fixed, Terminus, GohuFont, Scientifica 5x11 at 114 columns) with Hong Kong Chinese and Japanese glyphs; aligned Markdown tables; dim replies by default, or backgrounds for your turns (lines, dots, Tube scanlines, 1px frame, left bar, underline). Choose fonts and backgrounds on their comparison pages. Set the glasses' brightness in the Even app. Extra dimming (Off or 1–14) darkens HUD Desk's text further.
- **Settings > Glasses display > Glasses screen timeout** blanks the G2 after 30 s, 1 min, 10 min, 30 min or 1 hr without input. The default is Never. A ring gesture, temple touch or keyboard key restores the same page without acting on that input. Hey Jarvis stays available and runs the spoken command after the display wakes. Background data continues to refresh while glasses writes pause.
- Interface in the nine languages of Even's own app: English, 简体中文, 繁體中文, Français, Deutsch, Italiano, 日本語, 한국어, Español. It follows the phone's language until you pick one in the phone app's Settings. The translations other than English are agent-made and wait for native review.

Other agents may appear in the session list and filters, but discovery does not guarantee full reader support. Tool output, internal reasoning and terminal chrome are filtered. New-session creation remains Codex-only.

### Markets

Watchlist, intraday charts, quote detail and company views (valuation, forward multiples, quarterly EPS surprises, fiscal years, LTM and product-segment revenue) on the glasses and phone. Sources: Bloomberg through the PC bridge, Financial Modeling Prep (FMP) or Twelve Data directly from the phone with your own API key (no PC required), or Demo data. The gutter shows a moving dot while reading, `?` for a missing, failed or plan-limited quote, `/` when the price has moved enough since you opened the ticker, and `-` otherwise. Set the threshold in the phone's Markets settings. See [Markets](docs/markets.md).

### Hermes support (beta 1.0.28)

Browse live and saved sessions from the existing authenticated local Hermes gateway.
Sessions group as Hermes regardless of model. Verified Orca ownership supplies the
workspace; other sessions appear under `Hermes: <profile>`. Saved reading filters
hidden scaffolding, tools and reasoning. Reviewed voice replies target the exact
captured profile/session and reject stale ownership. The bridge does not start
Hermes or create sessions. Physical G2 and a real user-confirmed Hermes reply
still need verification. See [implementation](docs/hermes-bridge.md).

## Screenshots

Native 576 × 288 simulator captures of beta 1.0.143 (screens without the version line: 1.0.142, unchanged in 1.0.143) with invented sample data (the store fixture, `scripts/store-preview.mjs`). The chart is invented data drawn by `scripts/make-store-chart.py`; the picture is a Mandelbrot set drawn by ffmpeg; their AI Readouts and AI Labels are the local vision model's real answers. AI Chat answers are invented and cite example domains. See the [gallery](store/gallery.html); the eight portal images are in `store/screenshots/portal/`.

| **Coding sessions** | **Architecture map** | **Reader: Scientifica 5x11** |
| --- | --- | --- |
| ![Coding sessions](store/screenshots/01-coding-list.png) | ![Architecture map](store/screenshots/02-architecture.png) | ![Reader: Scientifica 5x11](store/screenshots/03-coding-dense.png) |
| **Live coding** | **Reader: native text** | **Voice review** |
| ![Live coding](store/screenshots/04-live-diff.png) | ![Reader: native text](store/screenshots/05-coding-native.png) | ![Voice review](store/screenshots/06-voice.png) |
| **Email** | **Email with pictures** | **Messaging** |
| ![Email](store/screenshots/07-email.png) | ![Email with pictures](store/screenshots/08-email-pictures.png) | ![Messaging](store/screenshots/09-messaging.png) |
| **Filter by Network** | **Message translation** | **Reader** |
| ![Filter by Network](store/screenshots/10-messaging-networks.png) | ![Message translation](store/screenshots/11-messaging-translate.png) | ![Reader](store/screenshots/12-reader-list.png) |
| **Reader: a PDF table fitted** | **AI Chat** | **AI Chat: pick an engine** |
| ![Reader: a PDF table fitted](store/screenshots/13-reader-table.png) | ![AI Chat](store/screenshots/14-ai-chat-list.png) | ![AI Chat: pick an engine](store/screenshots/15-ai-chat-engines.png) |
| **AI Chat: web search answer** | **AI Chat about a document** | **Chart on the G2** |
| ![AI Chat: web search answer](store/screenshots/16-ai-chat-answer.png) | ![AI Chat about a document](store/screenshots/17-ai-chat-document.png) | ![Chart on the G2](store/screenshots/18-chart-picture.png) |
| **Chart: AI Readout** | **Chart: AI Labels** | **Original Picture** |
| ![Chart: AI Readout](store/screenshots/19-chart-readout.png) | ![Chart: AI Labels](store/screenshots/20-chart-labels.png) | ![Original Picture](store/screenshots/21-picture.png) |
| **AI Readout** | **Usage bars** | **Keyboard keys** |
| ![AI Readout](store/screenshots/22-picture-readout.png) | ![Usage bars](store/screenshots/23-usage.png) | ![Keyboard keys](store/screenshots/24-keys.png) |
| **Compare backgrounds** | **Compare fonts** | **Phone: AI Chat settings** |
| ![Compare backgrounds](store/screenshots/25-backgrounds.png) | ![Compare fonts](store/screenshots/26-compare-fonts.png) | ![Phone: AI Chat settings](store/screenshots/phone-ai-chat.png) |

The simulator omits OS contextual entries. See [store listing notes](store/listing.md).

## Development

Requirements: Node.js 22+. The development build's Coding module supports Orca or [plain Claude Code and Codex CLI sessions](docs/local-agents.md). Local voice input uses Whisper. Email needs a Gmail OAuth client ([docs/email.md](docs/email.md)). Messaging needs Beeper Desktop with its API on ([docs/chat.md](docs/chat.md)). Pictures and voice notes need ffmpeg. Translation uses Ollama, and local AI Readout and AI Labels need an Ollama vision model. See [Local or cloud AI](docs/local-cloud-ai.md) for voice, picture and PDF engine choices. Windows is the primary verified environment. macOS setup is documented separately. The installed beta and earlier Quick Tunnel prototype use different network routes.

**Windows**

```powershell
npm --prefix app ci
npm test
npm --prefix app run build
npm run doctor
```

Voice: `pwsh -File scripts/setup-voice.ps1` (add `-Multilingual` for Japanese UI voice).

**macOS**

```bash
npm ci --prefix app
npm test
npm --prefix app run build
npm run doctor
```

Voice: `bash scripts/setup-voice.sh` (add `--multilingual` for Japanese). Startup: `bash scripts/install-macos-startup.sh install`. Details: [docs/macos.md](docs/macos.md).

Run development servers and the simulator in named terminals inside this repo's Orca workspace (PowerShell on Windows). See [project instructions](CLAUDE.md), [voice implementation](docs/voice-input.md), [reader behavior](docs/session-reader.md) and [session-list behavior](docs/session-list.md).

Pairing codes are credentials: keep them, authenticated QR files and local runtime settings out of Git and screenshots. Audio travels through the phone to the configured PC for local transcription. A confirmed reply is sent to the selected desktop agent, whose own provider/data policies then apply. Earlier prototype routes use Cloudflare and ntfy; the personal installed beta uses the configured Tailscale connection.

## License

[MIT](LICENSE). Original copyright: **Copyright (c) 2026 2ero20ne**.
Production builds include the full original notice in `LICENSE.txt` and project
links in `ATTRIBUTION.txt`. This independent fork does not imply upstream endorsement.

HUD Desk adapts three MIT-licensed colour themes. See [third-party theme credits](docs/third-party-themes.md).

The small-text reader uses Fusion Pixel Font 12px monospaced for the shared CJK glyph table (12,248 glyphs), with public-domain Shinonome fallbacks. The zh_HK variant gives the base set (JIS level 1 and kana, Big5 level 1, common Cantonese, CJK punctuation, full-width forms; Hong Kong forms); the ko variant adds the 2,350 Hangul syllables of KS X 1001 and the Hangul Compatibility Jamo; the zh_hans variant adds the GB2312 Hanzi the base lacks (a character in both keeps its Hong Kong form). 36 rare GB2312 level-2 Hanzi are in no variant of the release and are drawn by the phone's own font. The build includes the fonts' notices in `FONT-LICENSES.txt`. The verified zh_HK BDF has SHA-256 `994fddade92110721113e56e23be2e01a356d8ed6f1b261f41ce3d8d7d2c255c`; `scripts/build-fine-fonts.py` pins every variant. To rebuild just the wide table, unpack `fusion-pixel-font-12px-monospaced-bdf-v2026.11.10.zip` into one folder and run `python scripts/build-fine-fonts.py --wide-only --fusion <folder>/fusion-pixel-12px-monospaced-zh_hk.bdf --shinonome <Shinonome BDF directory>` (the ko and zh_hans BDFs are read from the same folder), or `--wide-extend --fusion <zh_HK BDF>` to add the Korean and Simplified sets to the table already in `app/src/fonts/glyphs.ts` without Shinonome. [Fusion Pixel Font v2026.11.10](https://github.com/TakWolf/fusion-pixel-font/releases/tag/2026.11.10)
