# HUD Desk setup guide

Updated: 2026-12-30

Set up HUD Desk module by module in dependency order. Start with the bridge on your computer and pairing over Tailscale, then turn on each module as you need it.

> **Recommended order:**
> 1. [Bridge and pairing](#bridge)
> 2. [Coding](#coding)
> 3. [Mail](#mail)
> 4. [Messaging](#messaging)
> 5. [Bots](#bots) *(needs Messaging)*
> 6. [Reader](#reader)
> 7. [AI Chat](#ai-chat)
> 8. [Markets](#markets)
>
> Optional extras: [HUD weather](#weather) and [Google Calendar](#calendar) *(needs Gmail in Mail)*.

## Why this order {#overview}

Every new install starts in **Demo** with sample data so you can explore the glasses right away. You do not have to set up every module in one sitting — each module switches from sample data to live data as soon as you finish it.

Following this order avoids rework:

- **Bridge and pairing** connects your Windows 11 PC or Mac to your phone over Tailscale so every PC module works both at home and away from home.
- **Coding** appears automatically once the bridge runs — no extra bridge configuration required.
- **Mail** connects your mailboxes first so both **Google Calendar** and **AI Chat** can draw on your email when you want them to.
- **Messaging** connects Beeper Desktop on your PC and must work before **Bots**, because Bots are Beeper chats you mark as bots.
- **Bots** pulls your AI assistant chats out of Messaging into their own dedicated **Bots** slot on the glasses and phone.
- **Reader** adds your synced PDF/books folder, a local PDF-to-Markdown converter, news feeds, and subreddits.
- **AI Chat** brings together your PC engines (Claude Code, Codex, Antigravity, Cursor, Grok Build, and local Ollama) plus OpenRouter on the phone, and can search the Mail, Messaging, Reader, News, and Markets sources you just set up.
- **Markets** works from your phone alone with free public keys (Twelve Data and Financial Modeling Prep), or through your PC bridge with Bloomberg — so you can add it last or even before setting up a PC.

> **No PC yet?** You can use **HUD home**, **HUD weather**, **Reader** (pasted articles and text-layer PDFs), **AI Chat** with an OpenRouter key on your phone, and **Markets** with free Twelve Data or FMP keys without installing the bridge. See [HUD Desk without a PC bridge](no-pc.md).

---

## 1. Bridge and pairing {#bridge}

**Recommended setup:** Run the bridge on a Windows 11 PC (or Mac) that stays awake and signed in, pair it with your phone using the `eho3.` pairing code, and keep **Tailscale** connected on both devices so HUD Desk works away from home.

### What you need

- Even Realities G2 glasses paired with the **Even Realities** app on your phone (tested on Android; iPhone untested)
- **HUD Desk** installed from [Even Hub](https://hub.evenrealities.com/catalogue/com.eugene8080.orcaglass)
- A Windows 11 PC or macOS Mac (setup asks before installing Node.js 22+ and Tailscale)
- A free [Tailscale](https://tailscale.com/) account (the same account on both PC and phone)

### Steps

#### On your PC

1. Download the [HUD Desk bridge ZIP](https://github.com/eugene8080/hud-desk/releases/latest/download/hud-desk-bridge.zip) and extract it to a folder you will keep in place (for example `hud-desk`).
2. Run the setup script from that extracted folder:
   - **Windows** — open **Windows PowerShell as Administrator** in the folder and run (add `-Voice` on Windows x64 for local Whisper voice dictation):

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/setup-windows.ps1
```

   - **macOS** — open **Terminal** in the folder and run (add `--voice` for local voice dictation):

```bash
bash scripts/setup-macos.sh
```

3. Approve installing Node.js 22+ and Tailscale when asked, sign in to Tailscale, and enable MagicDNS and HTTPS certificates for your tailnet if Tailscale prompts you.
4. Let setup register the login startup service (**HUD Desk Bridge** scheduled task on Windows, LaunchAgent on macOS), configure Tailscale Serve, and print your `eho3.` pairing code.

#### On your phone

5. Install **Tailscale** on your phone, sign in with the **same Tailscale account** as your PC, and turn it on.
6. Open **HUD Desk** in the Even Realities app and go to **Settings > Set up HUD Desk > Connect your PC** (or tap the connection bar in **Settings > Connect to computer**).
7. Copy your `eho3.` pairing code from the PC — or open **Start > HUD Desk - pairing code** on Windows (`HUD Desk - pairing code.command` on macOS) and scan the QR code with your phone camera or Google Lens.
8. Paste the whole `eho3.` code into **Pairing code**, leave **Bridge address** blank (the code already carries your PC's private Tailscale address), and tap **Connect and test** (or **Save**).

#### On your glasses

9. Put on your G2 glasses and check the HUD home. Once paired, live modules appear on the rail (`CODE MAIL MSG READ AI MKTS BOTS`) and replace sample data as each module connects.

### How to check it works

- In **Settings > Set up HUD Desk > Connect your PC**, all five checks pass: **Pairing code read**, **PC address found**, **Bridge answers**, **Bridge version and modules**, and **Glasses connected**.
- **Settings** shows **Connected to your PC** with no bridge update warning.
- Opening your bridge's Tailscale HTTPS address plus `/healthz` in your phone's browser (with Tailscale on) returns `{"ok":true}`.

### Common problems

- **Phone cannot reach the bridge:** Confirm Tailscale is connected on both PC and phone under the same account, your PC is awake and signed in, and **Advanced: bridge address override** is blank. On work or hotel Wi-Fi, a firewall can block Tailscale — try mobile data.
- **"This code is from an older bridge" (`eho1.`):** Open **HUD Desk - pairing code** (or run `npm run pair` in a normal PowerShell or Terminal window — no administrator needed) to get a fresh `eho3.` code.
- **Tailscale Serve port busy:** Setup tries HTTPS ports `8443`, `8444`, and `10000`. Run `tailscale serve status` and free one if all three are taken.
- **Bridge stopped or needs a restart:** Run `npm run bridge:restart` in the bridge folder on Windows (or `launchctl kickstart -k "gui/$(id -u)/com.quietsignal.orca-glass.bridge"` on macOS). See the full [Windows](self-host.md) and [macOS](self-host-macos.md) guides.

---

## 2. Coding {#coding}

**Recommended setup:** Install and sign in to your coding agents on the bridge PC (Claude Code, Codex CLI, and others) — the bridge discovers their sessions automatically with no extra configuration. Add **Orca** optionally for managed panes, **New Session** from the glasses, and interactive choice menus.

### What you need

- A paired PC bridge from [Step 1](#bridge)
- At least one coding agent CLI installed on the bridge PC (**Claude Code**, **Codex CLI**, or **Orca** with Cursor, OpenCode, Pi, OpenClaude, or Hermes)

### Steps

#### On your PC

1. Install and sign in to **Claude Code** and/or **Codex CLI** on the bridge PC. Claude Code sessions work from a terminal or from the Claude Code extension side panel in VS Code, Antigravity, Cursor, or Windsurf.
2. Start at least one coding session on the PC so a saved transcript exists.
3. *(Optional)* Install **Orca** on the PC if you want live pane grouping, **New Session** from the glasses, numbered terminal choice menus, or additional agents (Cursor, OpenCode, Pi, OpenClaude, Hermes).

#### On your phone

4. Open the **Coding** tab (first icon on the bottom bar) or tap **Check again** in **Settings > Set up HUD Desk > Coding**. Local agent discovery (`localAgents`) is enabled by default — nothing extra to edit.

#### On your glasses

5. Open **Coding** (`CODE`) from the HUD home or module strip (or say `"Coding"`).
6. Swipe to a session and click to read its turns (`/` for your prompts, `>` for agent replies).
7. To reply to a plain CLI or IDE session, close its open terminal or editor panel on the PC first, then hold on the glasses to dictate (or type in the phone's **Reply** card), review the text, and click **Send**.

### How to check it works

- **Coding** appears on the phone bar and G2 rail (`CODE`) showing recent sessions as `[repo/Agent]` (or `[repo/worktree/Agent]`).
- Opening a session loads the conversation history and shows the active model.

### Common problems

- **No sessions listed:** Start at least one Claude Code or Codex session on the bridge PC and refresh. Check that `localAgents` is not set to `enabled: false` in `bridge/config.local.json`.
- **Session is read-only when replying:** For plain (non-Orca) CLI or IDE sessions, close the open terminal or editor panel and wait 30 seconds after the last transcript write so the bridge can safely resume the session.
- **CLI not found for replies:** Make sure `claude` or `codex` is on your PC's `PATH`, or set `localAgents.<provider>.command` in `bridge/config.local.json`. See [Coding with Claude Code and Codex CLI](local-agents.md).

---

## 3. Mail {#mail}

**Recommended setup:** Connect your mailboxes on the bridge (for example, one work account and one personal account), set a focused inbox window (such as 14 days) so lists stay fast, and enable mail access for AI Chat so new AI chats can search your mail or start directly from a thread.

### What you need

- A paired PC bridge from [Step 1](#bridge)
- One or more email accounts: **Gmail** (Google sign-in or your own Google Cloud Desktop OAuth client) or any **IMAP/SMTP** provider that supports app passwords (Yahoo, AOL, iCloud, Fastmail, or custom IMAP)

### Steps

#### On your PC

1. Open a terminal in the bridge folder and connect your first mailbox (for example `work`):

```powershell
npm run mail:connect -- --account work
```

   For Gmail, sign in when your browser opens. If Google shows **Google hasn't verified this app**, choose **Advanced**, then **Go to HUD Desk**, and grant Gmail access.
2. Repeat with a second short name for a second mailbox (for example `personal`):

```powershell
npm run mail:connect -- --account personal
```

   For Yahoo, AOL, iCloud, Fastmail, or another IMAP server, pass `--provider yahoo|aol|icloud|fastmail|imap` and enter your mailbox address and app password when prompted.
3. *(Recommended)* Open `bridge/config.local.json` and tune `mail.windowDays` to a focused window (for example `14` days instead of the `30`-day default) so multi-account lists load quickly. Confirm `privateHosts` includes your bridge's Tailscale hostname.
4. Restart the bridge so it loads the new accounts (`npm run bridge:restart` on Windows).

#### On your phone

5. Open **Email** (second icon on the bottom bar) and pick which accounts and labels or folders to show in your list (you can select multiple labels together).
6. *(Recommended for AI Chat)* In **Settings > AI Chat**, turn on **My data on in standalone AI chats** and keep **Email** enabled under **My data sources** if you want new AI chats to search your mail and create unsent Gmail drafts on request. You can also start an AI chat from any individual email thread with **Ask AI…**.

#### On your glasses

7. Open **Email** (`MAIL`) from the HUD home or module strip (or say `"Email"`).
8. Swipe through threads (`/` unread, `-` read, `*PDF*` marks PDF attachments), click to read, and long-press to **Reply**, **Archive**, **Mark read/unread**, **Open PDF in Reader**, or **Ask AI…**.

### How to check it works

- **Settings > Email accounts** shows each mailbox as connected.
- **Email** on the phone and glasses displays recent threads from both accounts and updates unread counts when you open a thread.

### Common problems

- **Google blocks sign-in or hits the 100-user unverified cap:** Google Workspace admins can block third-party apps, and the shared public client has a 100-user lifetime limit. Create your own Desktop OAuth client in Google Cloud Console (set **Audience** to **In production**, because **Testing** tokens expire after 7 days) or connect via IMAP with a Google app password. See [Email for self-hosters](email-providers.md).
- **Bridge returns `private-route` (HTTP 403):** Add your bridge's exact Tailscale HTTPS hostname to `privateHosts` in `bridge/config.local.json` and restart the bridge.
- **Outlook.com / Microsoft 365:** Microsoft requires OAuth 2.0 rather than IMAP app passwords, so password-based IMAP setup does not work on accounts that require Modern Auth.
- **AI Chat cannot see my mail:** Confirm **Email** is enabled under **Settings > AI Chat > My data sources**, or toggle **My data: On** in the chat's long-press menu.

---

## 4. Messaging {#messaging}

**Recommended setup:** Run **Beeper Desktop** on the bridge PC with a dedicated local API token, plus local voice-note transcription (**FunASR SenseVoiceSmall** + **FFmpeg**) and local translation (**Ollama**). **Complete Messaging before setting up Bots.**

### What you need

- A paired PC bridge from [Step 1](#bridge)
- **Beeper Desktop** installed, signed in, and running on the same PC with your chat networks connected (WhatsApp, Telegram, Signal, etc.)
- *(Recommended for voice notes and translation)* **FFmpeg**, Python 3.12 with FunASR SenseVoiceSmall in `.local/voice/venv`, and **Ollama** running locally with an installed model

### Steps

#### On your PC — Beeper Desktop

1. Install **Beeper Desktop** on the bridge PC, sign in, and connect your messaging apps (WhatsApp, Telegram, Signal, and others). Leave Beeper Desktop running on the bridge PC.
2. In **Beeper Settings > Developers**, create a dedicated access token for HUD Desk. Leave Beeper Remote Access off — the bridge connects locally on `http://localhost:23373`.
3. Save only the token as plain text in `.local/beeper-token.txt` inside the bridge folder, and add a `beeper` block to `bridge/config.local.json` (keeping your existing `privateHosts`):

```json
{
  "beeper": {
    "tokenFile": ".local/beeper-token.txt",
    "refreshSeconds": 120,
    "asrLanguage": "auto",
    "asrScript": "s2hk",
    "translationModel": "qwen3.8:27b"
  }
}
```

#### On your PC — Local voice notes and translation (recommended)

4. Install **FFmpeg** (`winget install --id Gyan.FFmpeg --exact` on Windows, or `brew install ffmpeg` on macOS).
5. Create `.local/voice/venv` and install PyTorch (CUDA wheels on NVIDIA GPUs), `funasr`, `modelscope`, `opencc-python-reimplemented`, and `soundfile`, then download `iic/SenseVoiceSmall` and `iic/speech_fsmn_vad_zh-cn-16k-common-pytorch` into `.local/voice/models/` (exact commands and checksums are in [Messaging module](chat.md)).
6. Install **Ollama**, keep it running locally on `localhost:11434`, pull a local model (`ollama list` shows what is installed), and set `beeper.translationModel` to that exact local model name.
7. Restart the bridge (`npm run bridge:restart` on Windows).

#### On your phone

8. Open **Messaging** (third icon on the bottom bar). Pick which networks to display, choose **Sort: Recent** or **Unread first**, and choose **Translate** (**Off** for tap-to-translate on demand, or pick a target language for automatic translation).

#### On your glasses

9. Open **Messaging** (`MSG`) from the HUD home or module strip (or say `"Messaging"`).
10. Click a chat to open on the newest message. Tap `[Tap to transcribe]` on a voice note or `[Tap to translate]` on foreign text; hold to dictate a reply, review it, and click **Send**.

### How to check it works

- **Messaging** lists your recent Beeper chats with unread counts `{N}` and `[time|Network]`.
- Opening a chat with a voice note offers `[Tap to transcribe]` on the bottom bar (confirming FFmpeg + FunASR work), and a foreign-language chat offers `[Tap to translate]` (confirming local Ollama works).

### Common problems

- **Messaging module does not appear:** Check that Beeper Desktop is running on the bridge PC, `.local/beeper-token.txt` contains only the token, and `bridge/config.local.json` has both `beeper` and `privateHosts`. Restart the bridge.
- **Voice notes do not offer Transcribe:** Verify `ffmpeg` is on `PATH` (or set `beeper.ffmpegPath`) and `.local/voice/venv` exists (or set `beeper.asrPython`).
- **Translate is hidden or fails:** Verify Ollama is running locally (`localhost:11434`) and `beeper.translationModel` names a **local** model — the bridge refuses cloud Ollama aliases for chat translation.
- **Read receipts:** Opening an unread chat marks it read in Beeper, which may send a read receipt on networks that support it.

---

## 5. Bots {#bots}

> **Dependency:** Set up [Messaging](#messaging) first. Bots are AI assistant chats that already live in Beeper Desktop; marking them as bots gives them their own **Bots** slot on the glasses and phone while keeping them in Messaging too.

**Recommended setup:** Connect your AI assistant bots on their chat networks (such as Telegram or WhatsApp) in Beeper Desktop, send each bot one message so the chat exists, and mark those chats as bots from **Messaging > Chats** or **Settings > Bots**.

| Kind of chat | Examples | Where it goes |
| --- | --- | --- |
| **Bot** — an assistant with its own account in a messaging app | Hermes Agent, Muse, Instinct | **Bots** — add in **Settings > Bots** or long-press > **Mark as bot** |
| **AI chat** — a built-in assistant supplied by the messaging app itself | Meta AI in WhatsApp | **AI Chat** — add in **Settings > AI Chat > AI chats** or long-press > **Show in AI Chat** |
| **Person or group** | A friend, family group, or work group | **Messaging** only — do not add to Bots or AI Chat |

A chat can be in **Bots** or in **AI chats**, never both — adding it to one list removes it from the other.

### What you need

- Working [Messaging](#messaging) (Beeper Desktop connected to the bridge)
- At least one AI bot chat on a messaging network connected to Beeper Desktop

### Steps

#### In your messaging app and Beeper

1. Confirm the bot's messaging app (for example Telegram or WhatsApp) is connected in **Beeper Desktop**.
2. Open the bot's own chat in that messaging app and send it one message (for example `"hi"`) so the chat exists. If the bot replies with a link to connect your account on its website, finish that step first.
3. Open **Messaging** on your phone and confirm the bot's chat appears in your chat list.

#### On your phone (pick either way)

4. **From Messaging (fastest):** Open **Messaging > Chats**, **long-press** the bot's chat row, and tap **Mark as bot**.
5. **From Settings:** Open **Settings > Bots**, make sure **Show Bots module on glasses** is on, search under **Mark a chat as a bot** (Beeper-flagged automated accounts appear first with a **Suggested** tag), and tap **+ Bot**.

#### On your glasses

6. Open **Bots** (`BOTS`, slot 7 on the HUD rail and module strip — or say `"Bots"`). You can also add directly on the glasses: swipe to `* + Add bot [From Chats]`, click it, and pick the bot (`[Suggested]` rows come first).
7. Click a bot row to read its latest reply. On the last page, click `[Reply]` (or hold anywhere) to dictate, review on `[Send]  Continue dictation  Edit  Cancel`, and click `[Send]`. Or type in the phone's **Bots > Reply** card — phone and glasses stay in sync.

### How to check it works

- **Bots** appears on the phone's bottom bar (between AI Chat and Settings) and on the glasses rail (`BOTS`).
- Your bots appear under **Settings > Bots > Your bots** with their network and last reply time, and replying sends to `<Bot Name> (Bots)`.

### Common problems

- **Bot chat is not in the list:** Make sure its network is connected in Beeper Desktop, send the bot one message, then search again (or tap **More chats**). Typing a name that is not found lets you add a dimmed **Not connected** placeholder until Beeper sees it.
- **No Bots page on glasses or phone:** Turn on **Settings > Bots > Show Bots module on glasses**.
- **Added Meta AI to Bots by mistake:** Add it in **Settings > AI Chat > AI chats** instead; HUD Desk automatically removes it from Bots.
- **Assistant only exists in its own standalone app or Slack threads:** Bots only works with standalone chats that Beeper Desktop lists as their own chat. See the [FAQ: bots and AI chats](https://huddesk.ai/faq/#bots-and-ai-chats) for full details and removal steps.

---

## 6. Reader {#reader}

**Recommended setup:** Add your synced PDF/books folder on the PC as a **Browse only** **PC Library** folder, install a local PDF-to-Markdown converter (**Marker**) for crisp Markdown and scanned PDFs, and subscribe to your **News feeds** and **Subreddits**.

### What you need

- **Phone alone:** Ready immediately for pasted articles and text-layer PDFs (up to 20 MB).
- **Full PC setup:** A paired PC bridge from [Step 1](#bridge), a synced folder of PDFs/EPUBs (OneDrive, Google Drive, Dropbox, or local Documents), optionally **Marker** (`marker_single`) for local PDF-to-Markdown conversion, and optionally the **Send to HUD Desk** browser bookmark or Chrome extension.

### Steps

#### On your PC and phone — Synced PDF/books folder

1. **Auto-import inbox:** Drop `.pdf`, `.epub`, `.txt`, `.md`, or `.markdown` files into your PC's default `Documents\HUD Desk\Reader` folder (`~/Documents/HUD Desk/Reader` on macOS) to import them automatically into **Clipped**.
2. **Browse-only library (recommended for books and large PDF folders):** On the phone, open **Settings > Reader > PC files**, tap **Add folder**, and pick a synced folder (OneDrive, Dropbox, Google Drive, or local Documents) as **Browse only**. It appears in **PC Library** read-only, and files convert only when you open them.

#### On your PC — Local PDF-to-Markdown converter (Marker, recommended)

3. Install **Marker** (`marker-pdf`) in a Python virtual environment on your bridge PC, then set `reader.markerPath` in `bridge/config.local.json` to the `marker_single` executable and restart the bridge.
4. On the phone, open **Settings > Reader > PDF conversion** and keep **Local: Marker, else text layer** selected (the default). PDFs open immediately on the fast text layer while Marker upgrades the Markdown in the background, and Marker also converts scanned PDFs.

#### On your phone — News feeds, Subreddits, and sharing

5. Open **Settings > Reader > News feeds**. Four free starter papers (BBC, CBC, The Guardian, CNN) are preloaded; remove any you do not want.
6. Tap **Add a news source** to add RSS/news feeds, or choose **Reddit** to add a subreddit (`r/name`, sorted by **Hot**, **New**, or **Top today**) or **Follow a Reddit user** (optionally filtered to a subreddit).
7. *(Optional)* Open **Settings > Reader > Send pages to HUD Desk** to copy your setup code and install the phone Chrome bookmark, Android share sheet, iPhone Shortcut, or desktop Chrome extension (`extension/` in the bridge folder — also helps fetch Reddit and news sites through your PC's Chrome).

#### On your glasses

8. Open **Reader** (`READ`) from the HUD home or module strip (or say `"Open Reader"`).
9. Click row 1 (`[Feed]  Metered  Clipped  PC Library`) to switch tabs, open a book, article, or Reddit thread, and swipe to read. Select **Keep on phone** on anything you want to read offline.

### How to check it works

- **Reader > PC Library** browses your synced folder and subfolders (online-only files show `[Online]` and download only when opened).
- Opening a PDF shows `Marker (local)` once converted (or `Text layer (local)` if Marker is not installed).
- **Feed** displays fresh headlines from your papers and subreddits.

### Common problems

- **Folder rejected when adding:** The bridge refuses drive roots, system and program folders, profile roots, AppData, dot-folders, symbolic links/junctions, and the HUD Desk folder itself. Pick a real subfolder (such as a books folder inside OneDrive or Documents).
- **Scanned PDF says "scanned PDF: no text layer":** Install Marker locally, or choose **Convert…** with Claude or Codex on that document.
- **Online-only cloud file takes a moment to open:** Opening it triggers your sync client download (waits up to 60 seconds per try). Wait for *Downloading…* to finish.
- **Reddit feed shows few posts or fails to fetch:** Load the **Send to HUD Desk** extension in your PC's Chrome profile and grant `reddit.com` access when offered. See [Reader documentation](reader.md).

---

## 7. AI Chat {#ai-chat}

**Recommended setup:** Connect multiple engines on the bridge PC (**Claude Code**, **Codex**, **Antigravity**, **Cursor**, and a local model via **Ollama**) plus **OpenRouter (Phone)** for away-from-PC use; enable **Web search** on the engine(s) you use for live web lookups; and configure **Claude** with a working folder and (if you trust your MCP servers) **Use my Claude connectors**.

### What you need

- **Phone alone (optional, works without a PC):** An [OpenRouter](https://openrouter.ai/) API key saved on your phone
- **PC engines (with paired bridge):** Any mix of **Claude Code** (`claude`), **Codex CLI** (`codex`), **Antigravity CLI** (`agy` with a personal Google account), **Cursor Agent**, **Grok Build** (`grok`), **Ollama** (local models on `localhost:11434`), **OpenRouter (PC bridge)** key, or **Google AI Studio** (`gemini`) key

### Steps

#### On your phone — OpenRouter (works with or without a PC)

1. Open **Settings > AI Chat > OpenRouter (Phone)**, save your OpenRouter API key, and choose a model (default is Gemini 3.1 Flash Lite).
2. *(Optional for voice without a PC)* Open **Settings > Voice > Phone chats** and choose a cloud speech-to-text model (or **Default**).

#### On your PC — Sign in to your engines

3. Install and sign in to each CLI you want under the same user account that runs the bridge:
   - **Anthropic – Claude Code:** `claude`
   - **OpenAI – Codex:** `codex`
   - **Google – Antigravity:** install the CLI and run `agy` once to sign in with a personal Google account
   - **SpaceX – Cursor:** sign in to Cursor Agent (then tap **Load Cursor models** in phone Settings)
   - **SpaceX – Grok Build:** install and run `grok login`
4. For private local models on your PC, install **Ollama**, keep it running on `localhost:11434`, and pull at least one model (`ollama pull <model>`).
5. Restart the bridge (or tap **Check again** in **Settings > Set up HUD Desk > AI Chat on your plan**) after installing a new CLI so the bridge detects it.

#### On your phone — Defaults, web search, Claude workspace, and connectors

6. Open **Settings > AI Chat** (or tap **New chats use** on the **AI Chat** page), pick your default **Engine**, **Model**, and **Effort**, and tap **Use for new chats**.
7. Turn **Web search** on for the engine(s) you want searching the live web.
8. Under **Anthropic – Claude Code**, set a **Working folder** (or leave blank for `Documents\HUD Desk\Chat`), choose **Files** and **Run code and skills**, and optionally enable **Use my Claude connectors** so Claude Code can use your configured MCP connectors (enable only with trusted servers).
9. *(Optional)* Turn on **My data on in standalone AI chats** and review **My data sources** (Email, Messaging, News feeds, Reader, Markets) so standalone chats can search your own data. To add a messaging-app AI chat such as Meta AI, open **Settings > AI Chat > AI chats** and add it there.

#### On your glasses

10. Open **AI Chat** (`AI`) from the HUD home or module strip (or say `"AI Chat"`).
11. The cursor starts on **New chat** — click once to start immediately with your default engine, hold to ask by voice, release to review, and click **Send**.
12. Long-press inside any chat to switch **Engine**, toggle **Tools** (Files, Run code, Web search), **My data**, or **Calendar**. You can also long-press any Email thread, Messaging chat, Reader document, or Markets ticker and choose **Ask AI…**.

### How to check it works

- **Settings > AI Chat** lists each connected engine without **Needs setup** and shows its model catalog.
- Clicking **New chat** on the glasses and asking a short question returns an answer labelled with the engine and model.

### Common problems

- **Engine shows "Needs setup":** Sign in to that CLI on the bridge PC under the same OS user that runs the bridge (for Antigravity, run `agy` again if sign-in expired; for Ollama, confirm `ollama list` shows at least one local model).
- **Gemini web search fails with HTTP 429:** Google AI Studio free-tier projects do not include Google Search grounding. Turn **Web search** off on Gemini, or enable billing in AI Studio.
- **Ollama web search fails with HTTP 402:** Hosted Ollama web search needs ollama.com usage credits; without credits the bridge falls back to local inference with web search off.
- **Claude connectors do not run while My data is on:** Turns with **My data** on run in strict bridge-tool mode by design; **Use my Claude connectors** and **Run code and skills** apply on turns with **My data** off. See [AI Chat documentation](ai-chat.md).

---

## 8. Markets {#markets}

**Recommended setup:** Start with **FMP + Twelve Data (Rec.)** on your phone using free public keys so live quotes and charts work anywhere (even without a PC). If you have a Bloomberg Terminal on your bridge PC, you can also select **Bloomberg via PC**.

### What you need

- **Phone alone (recommended):** Free API keys from **Financial Modeling Prep (FMP)** and/or **Twelve Data**
- **Optional PC source:** A **Bloomberg Terminal** running and logged in on the bridge PC with Python `blpapi` installed

### Steps

#### On your phone

1. Open **Settings > Markets**.
2. Choose your **Data source**: **FMP + Twelve Data (Rec.)** (default), **FMP**, **Twelve Data**, or **Bloomberg via PC** (shown when advertised by your bridge).
3. Under **FMP** and **Twelve Data**, tap **Open here** (or **Copy link** to open in your phone browser), create a free account, paste your API key into **API key**, and save.
4. *(Optional)* Choose **Mark a ticker new after a move of** (`0.5%`, `1%`, `2%`, or `5%`; default `1%`).
5. Open the **Markets** tab on the bottom bar to add, reorder, or remove tickers in your watchlist.

#### On your glasses

6. Open **Markets** (`MKTS`) from the HUD home or module strip (or say `"Markets"`).
7. Swipe through your watchlist (`/` moved past your threshold since last open, `-` within threshold, `?` missing or rate-limited) and click a ticker to see its chart and quote pages.
8. Long-press on the watchlist to switch **Data: `<source>`** or **Refresh**.

### How to check it works

- **Markets** shows live prices with the provider name and timestamp in row 0 (no `DEMO` marker), and clicking a ticker draws its chart and quote.
- HUD home market fields populate from the same source.

### Common problems

- **"Add your FMP/Twelve Data key in Settings":** Save at least one API key for your selected phone data source in **Settings > Markets**.
- **Daily or per-minute limit banner:** Free keys have provider limits (Twelve Data Basic: 8 credits/min and 800/day; FMP Free: 250 calls/day). Wait for the cooldown or shorten your watchlist.
- **US index shows a 3-month daily chart plus an ETF page:** Free Twelve Data and FMP plans do not serve 5-minute cash-index bars, so HUD Desk shows a 3-month daily chart followed by a free ETF intraday stand-in (`SPY`, `QQQ`, or `DIA`).
- **Bloomberg shows "not running" or "No Python with blpapi":** Keep the Bloomberg Terminal open and logged in on the bridge PC with a Python environment that has `blpapi` installed.
- Markets is read-only and for information only — no trading and not investment advice. See [Markets documentation](markets.md).

---

## Optional extras {#extras}

### HUD weather {#weather}

Display temperature, conditions, humidity, wind, rain, and sunrise/sunset on your HUD home — works from the phone alone without a PC.

1. Create a free API key at [OpenWeather](https://openweathermap.org/api).
2. On your phone, open **Settings > HUD home > Advanced > Weather**.
3. Paste your OpenWeather API key and enter a place name (or allow phone location).
4. **Check it works:** Open the HUD home on your glasses — weather fields show live figures instead of dashes. New OpenWeather keys can take a few minutes to activate.

### Google Calendar {#calendar}

Show your next meeting on the HUD home and let AI Chat read your schedule or draft new calendar events (requires a Gmail account already connected in [Step 3: Mail](#mail); IMAP accounts cannot link Calendar).

1. On your bridge PC, run:

```powershell
npm run calendar:connect -- --account work
```

   Replace `work` with the Gmail account name you used in Mail. Sign in when your browser opens and tick both calendar permissions (view events, and optionally create events on calendars you own).
2. Restart the bridge the first time you enable Calendar.
3. On your phone, open **Settings > Calendars**, pick which calendars to read and where new events go, and toggle **New chats** if you want standalone AI chats to include your calendar by default.
4. **Check it works:** Your next meeting appears on the HUD home (or **No meetings** when clear), and inside an AI chat you can long-press and toggle **Calendar: On**.
5. **Common problems:** *"Calendar sign-in expired"* after 7 days means a custom Google Cloud project is still in **Testing** instead of **In production**; *"API off"* means the **Google Calendar API** needs to be enabled in Google Cloud Console. See [Google Calendar in AI Chat](calendar.md).
