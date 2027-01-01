# HUD Desk setup guide

Updated: 2027-01-01

Choose how you want to start — you can try HUD Desk on your phone in five minutes without a computer, or set up the full desk on your Windows 11 PC or Mac in dependency order.

> **Choose your setup path:**
> - **Path A — Phone only (5 minutes, no PC):** Install HUD Desk from [Even Hub](https://hub.evenrealities.com/catalogue/com.eugene8080.orcaglass), explore **Demo mode**, then optionally add [HUD weather](#weather), [Markets](#markets) (free Twelve Data / FMP keys), [phone AI Chat](#ai-chat) (OpenRouter key), and [offline Reader](#reader). See [HUD Desk without a PC bridge](no-pc.md).
> - **Path B — Full desk with your Windows 11 PC or Mac:** Follow Steps 1–8 below in order. Each module switches from Demo sample data to live data as soon as you finish it.

> **Recommended full-desk order:**
> 1. [Bridge and pairing](#bridge)
> 2. [Coding](#coding)
> 3. [Mail](#mail)
> 4. [Messaging](#messaging)
> 5. [Bots](#bots) *(needs Messaging)*
> 6. [Reader](#reader)
> 7. [AI Chat](#ai-chat)
> 8. [Markets](#markets)
>
> Optional extras: [HUD weather](#weather), [Google Calendar](#calendar) *(Premium · needs Gmail in Mail)*, [Supporter key](#supporter-key), [Krakora voice commands](#krakora), and [Bluetooth keyboard](#keyboard).

## Before Step 1: install & Demo mode {#overview}

1. Open the **Even Realities** app on your phone (paired with Even Realities G2 glasses; tested on Android, iPhone untested), go to **Even Hub**, and install **HUD Desk** (free).
2. On first launch, HUD Desk opens in **Demo mode** with sample data in every module so you can explore the glasses right away.
3. Open **Settings > Set up HUD Desk** on your phone to track your setup progress and use the built-in 5-point PC connection tester.

Following Steps 1–8 in order avoids rework:

- **Bridge and pairing** links your Windows 11 PC or Mac to your phone over Tailscale so every PC module works at home and away.
- **Coding** appears automatically once the bridge runs — no extra bridge configuration required.
- **Mail** connects your mailboxes first so both **Google Calendar** and **AI Chat** can draw on your email when you want them to.
- **Messaging** connects Beeper Desktop on your PC and must work before **Bots**, because Bots are Beeper chats you mark as bots.
- **Bots** pulls your AI assistant chats out of Messaging into their own dedicated **Bots** slot on the glasses and phone.
- **Reader** adds your synced PDF/books folder, optional local PDF conversion, news feeds, and Reddit feeds.
- **AI Chat** brings together your PC engines (Claude Code, Codex, Antigravity, Cursor, Grok Build, and local Ollama) plus OpenRouter on the phone, and can search Mail, Messaging, Reader, News, and Markets.
- **Markets** works from your phone alone with free public keys (Twelve Data and Financial Modeling Prep), or through your PC bridge with Bloomberg **(Premium)** — so you can add it first or last.

---

## 1. Bridge and pairing {#bridge}

The **bridge** is a small local program that runs on your own Windows PC or Mac so your glasses can read your coding sessions, mail, chats, and files privately — nothing passes through Quiet Signal servers. **Tailscale** creates a private encrypted link (**tailnet**) between your PC and phone so it works away from home.

### What you need

- Even Realities G2 glasses paired with the **Even Realities** app on your phone (tested on Android; iPhone untested)
- **HUD Desk** installed from [Even Hub](https://hub.evenrealities.com/catalogue/com.eugene8080.orcaglass)
- A Windows 11 PC or macOS Mac that stays awake and signed in (setup asks before installing Node.js 22+ and Tailscale)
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

3. Approve installing Node.js 22+ and Tailscale when asked, sign in to Tailscale, and enable **MagicDNS** and **HTTPS certificates** for your tailnet if Tailscale prompts you.
4. Let setup register the login startup service (**HUD Desk Bridge** scheduled task on Windows, LaunchAgent on macOS), configure Tailscale Serve, and print your `eho3.` pairing code (a private token that carries your bridge's Tailscale address).

#### On your phone

5. Install **Tailscale** on your phone, sign in with the **same Tailscale account** as your PC, and turn it on.
6. Open **HUD Desk** in the Even Realities app and go to **Settings > Set up HUD Desk > Connect your PC** (or tap the connection bar in **Settings > Connect to computer**).
7. Copy your `eho3.` pairing code from the PC — or open **Start > HUD Desk - pairing code** on Windows (`HUD Desk - pairing code.command` on macOS) and scan the QR code with your phone camera or Google Lens.
8. Paste the whole `eho3.` code into **Pairing code**, leave **Bridge address** blank (the code already carries your PC's private Tailscale address), and tap **Connect and test** (or **Save**).

#### On your glasses

9. Put on your G2 glasses and check the HUD home. Once paired, live modules appear on the rail (`CODE MAIL MSG READ AI MKTS BOTS`) and replace sample data as each module connects.

### Update or restart the bridge {#bridge-restart}

When phone **Settings** shows a bridge update banner, or after editing `bridge/config.local.json`, run the matching command in your extracted bridge folder:

- **Update the bridge (Windows or macOS):**

```sh
npm run bridge:update
```

- **Restart the bridge on Windows (PowerShell):**

```powershell
npm run bridge:restart
```

- **Restart the bridge on macOS (Terminal):**

```bash
launchctl kickstart -k "gui/$(id -u)/com.quietsignal.orca-glass.bridge"
```

### How to check it works

- In **Settings > Set up HUD Desk > Connect your PC**, all five checks pass: **Pairing code read**, **PC address found**, **Bridge answers**, **Bridge version and modules**, and **Glasses connected**.
- **Settings** shows **Connected to your PC** with no bridge update warning.
- Opening your bridge's Tailscale HTTPS address plus `/healthz` in your phone's browser (with Tailscale on) returns `{"ok":true}`.

### Common problems

- **Phone cannot reach the bridge:** Confirm Tailscale is connected on both PC and phone under the same account, your PC is awake and signed in, and **Advanced: bridge address override** is blank. On work or hotel Wi-Fi, a firewall can block Tailscale — try mobile data.
- **"This code is from an older bridge" (`eho1.`):** Open **HUD Desk - pairing code** (or run `npm run pair` in a normal PowerShell or Terminal window — no administrator needed) to get a fresh `eho3.` code.
- **Tailscale Serve port busy:** Setup tries HTTPS ports `8443`, `8444`, and `10000`. Run `tailscale serve status` and free one if all three are taken.
- **Bridge stopped or needs a restart:** Follow [Update or restart the bridge](#bridge-restart) above, or see the full [Windows](self-host.md) and [macOS](self-host-macos.md) guides.

---

## 2. Coding {#coding}

**Recommended setup:** You only need one coding agent installed on the bridge PC (for example **Claude Code** or **Codex CLI**) — the bridge discovers saved sessions automatically with no extra configuration. Add **Orca** (optional multi-agent desktop IDE) if you want live pane grouping, **New Session** from the glasses, interactive choice menus, and extra agents.

### What you need

- A paired PC bridge from [Step 1](#bridge)
- At least one coding agent installed on the bridge PC (**Claude Code**, **Codex CLI**, or **Orca** with Cursor, OpenCode, Pi, OpenClaude, or Hermes)

### Steps

#### On your PC

1. Install and sign in to **Claude Code** and/or **Codex CLI** on the bridge PC. Claude Code sessions work from a terminal or from the Claude Code extension side panel in VS Code, Antigravity, Cursor, or Windsurf.
2. Start at least one coding session on the PC so a saved transcript exists.
3. *(Optional)* Install **Orca** (multi-agent desktop IDE) on the PC if you want live pane grouping, **New Session** from the glasses, numbered terminal choice menus, or additional agents (Cursor, OpenCode, Pi, OpenClaude, Hermes).

#### On your phone

4. Open the **Coding** tab (first icon on the bottom bar) or tap **Check again** in **Settings > Set up HUD Desk > Coding**. Local agent discovery (`localAgents`) is enabled by default — nothing extra to edit.

#### On your glasses

5. Open **Coding** (`CODE`) from the HUD home or module strip (or say `"Coding"`).
6. Swipe to a session and click to read its turns (`/` for your prompts, `>` for agent replies).
7. To reply to a plain CLI or IDE session, close its open terminal or editor panel on the PC first (closing the open terminal prevents two sessions from writing to the same transcript at once), then hold on the glasses to dictate (or type in the phone's **Reply** card), review the text, and click **Send**.

### How to check it works

- **Coding** appears on the phone bar and G2 rail (`CODE`) showing recent sessions as `[repo/Agent]` (or `[repo/worktree/Agent]`).
- Opening a session loads the conversation history and shows the active model.

### Common problems

- **No sessions listed:** Start at least one Claude Code or Codex session on the bridge PC and refresh. Check that `localAgents` is not set to `enabled: false` in `bridge/config.local.json`.
- **Session is read-only when replying:** For plain (non-Orca) CLI or IDE sessions, close the open terminal or editor panel and wait 30 seconds after the last transcript write so the bridge can safely resume the session.
- **CLI not found for replies:** Make sure `claude` or `codex` is on your PC's `PATH`, or set `localAgents.<provider>.command` in `bridge/config.local.json`. See [Coding with Claude Code and Codex CLI](local-agents.md).

### Choose Even Terminal or HUD Desk for Orca on Windows {#orca-even-terminal}

- **Even Terminal** opens the wrapped Claude Code or Codex session in Even Realities' own **Terminal** app on the G2. Set up and pair the [official Even Terminal host](https://www.npmjs.com/package/@evenrealities/even-terminal) first.
- **HUD Desk** shows your sessions in **Coding** on the G2. A plain Orca launch works with the paired HUD Desk bridge. You can read turns and send replies to a recognized live Orca pane. Even Terminal's remote Codex sessions can depend on Orca recognizing the pane to appear in Coding. Saved sessions found by transcript alone follow the [local reply rules](local-agents.md).

1. Check that `where.exe even-terminal.cmd` finds the Even Terminal CLI in an Orca terminal. Keep the paired Even Terminal host running.
2. Create a folder named `orca-launchers` in your Windows home folder. Save the following two files in it, using the `.cmd` extension.

   `claude-even-terminal.cmd`

   ```cmd
   @echo off
   call even-terminal.cmd claude %*
   exit /b %errorlevel%
   ```

   `codex-even-terminal.cmd`

   ```cmd
   @echo off
   call even-terminal.cmd codex %*
   exit /b %errorlevel%
   ```

3. In Orca, open **Settings → Agents**. Open **Claude** or **Codex**, copy its current **Command** somewhere safe, then enter the full path to the matching `.cmd` file. Use the expanded path on your PC and put it in double quotes if it contains spaces. Press Enter to apply it.
4. Start a new agent in Orca using **CLI**. From a terminal, `orca agent launch --agent codex --surface terminal` selects the CLI for that launch. Use `--agent claude` for Claude Code. The launcher is for the CLI surface.
5. To return to plain launch, restore your previous plain **Command**, or click **Reset** beside **Command** to use Orca's default. Start a new CLI session and open it in HUD Desk **Coding**.

> Do not resume the same session in Even Terminal and HUD Desk at the same time. End the current run before resuming that session through another route. [Even Terminal session notes](native-terminal.md#runtime)

---

## 3. Mail {#mail}

**Recommended setup:** Connect your mailboxes on the bridge (for example, one work account and one personal account), and optionally enable mail access for AI Chat so standalone AI chats can search your mail or start from a thread.

### What you need

- A paired PC bridge from [Step 1](#bridge)
- One or more email accounts: **Gmail** (Google sign-in or your own Google Cloud Desktop OAuth client) or any **IMAP/SMTP** provider that supports app passwords (Yahoo, AOL, iCloud, Fastmail, or custom IMAP)
- **Note:** Outlook.com and Microsoft 365 accounts that require OAuth 2.0 (Modern Auth) are not supported via IMAP app passwords.

### Steps

#### On your PC

1. Open a terminal in the bridge folder and connect your first Gmail mailbox (for example `work`):

```powershell
npm run mail:connect -- --account work
```

   Sign in when your browser opens. If Google shows **Google hasn't verified this app**, choose **Advanced**, then **Go to HUD Desk**, and grant Gmail access.
2. Repeat with a second short name for another mailbox. For Yahoo, AOL, iCloud, Fastmail, or custom IMAP, pass `--provider` and enter your mailbox address and app password when prompted:

```powershell
npm run mail:connect -- --account personal --provider icloud
```

3. *(Optional)* In `bridge/config.local.json`, set `mail.windowDays` to a focused window (for example `14` days instead of the `30`-day default) so multi-account lists load quickly. Confirm `privateHosts` includes your bridge's Tailscale hostname.
4. [Restart the bridge](#bridge-restart) so it loads the new accounts.

#### On your phone

5. Open **Email** (second icon on the bottom bar) and pick which accounts and labels or folders to show in your list (you can select multiple labels together).
6. *(Optional, for AI Chat)* In **Settings > AI Chat**, turn on **My data on in standalone AI chats** and keep **Email** enabled under **My data sources** if you want new AI chats to search your mail and create unsent Gmail drafts on request. You can also start an AI chat from any individual email thread with **Ask AI…** (Free includes 10 Ask AI requests/month; unlimited in **Premium**).

#### On your glasses

7. Open **Email** (`MAIL`) from the HUD home or module strip (or say `"Email"`).
8. Swipe through threads (`/` unread, `-` read, `*PDF*` marks PDF attachments), click to read, and long-press to **Reply**, **Archive**, **Mark read/unread**, **Open PDF in Reader**, or **Ask AI…**.

### How to check it works

- **Settings > Email accounts** shows each mailbox as connected.
- **Email** on the phone and glasses displays recent threads from your accounts and updates unread counts when you open a thread.

### Common problems

- **Google blocks sign-in or hits the 100-user unverified cap:** Google Workspace admins can block third-party apps, and the shared public client has a 100-user lifetime limit. Create your own Desktop OAuth client in Google Cloud Console (set **Audience** to **In production**, because **Testing** tokens expire after 7 days) or connect via IMAP with a Google app password. See [Email for self-hosters](email-providers.md).
- **Bridge returns `private-route` (HTTP 403):** Add your bridge's exact Tailscale HTTPS hostname to `privateHosts` in `bridge/config.local.json` and [restart the bridge](#bridge-restart).
- **AI Chat cannot see my mail:** Confirm **Email** is enabled under **Settings > AI Chat > My data sources**, or toggle **My data: On** in the chat's long-press menu.

---

## 4. Messaging {#messaging}

**Recommended setup:** Start with **Part A** (~5 minutes) to connect **Beeper Desktop** so your WhatsApp, Signal, Telegram, and other chats appear on your glasses. Add **Part B** later if you want local voice-note transcription **(Premium — 14-day free trial)** or local message translation. **Complete Part A before setting up Bots.**

### What you need

- A paired PC bridge from [Step 1](#bridge)
- **Beeper Desktop** installed, signed in, and running on the same PC with your chat networks connected (WhatsApp, Telegram, Signal, etc.)
- *(Optional, Part B only)* **FFmpeg** + Python 3.12 with FunASR SenseVoiceSmall for local voice-note transcription **(Premium)**, and **Ollama** for local message translation **(Free)**

### Steps

#### Part A (Required, ~5 min) — Connect Beeper Desktop

1. Install **Beeper Desktop** on the bridge PC, sign in, and connect your messaging apps (WhatsApp, Telegram, Signal, and others). Leave Beeper Desktop running on the bridge PC.
2. In **Beeper Settings > Developers**, create a dedicated access token for HUD Desk. Leave Beeper Remote Access off — the bridge connects locally on `http://localhost:23373`.
3. Save only the token as plain text in `.local/beeper-token.txt` inside the bridge folder, and add a `beeper` block to `bridge/config.local.json` (keeping your existing `privateHosts`):

```json
{
  "beeper": {
    "tokenFile": ".local/beeper-token.txt",
    "refreshSeconds": 120
  }
}
```

4. [Restart the bridge](#bridge-restart).
5. On your phone, open **Messaging** (third icon on the bottom bar), pick which networks to show, and choose **Sort: Recent** or **Unread first**.
6. On your glasses, open **Messaging** (`MSG`) from the HUD home or module strip (or say `"Messaging"`), click a chat to read from the newest message, and hold to dictate a reviewed reply.

#### Part B (Optional, advanced) — Voice-note transcription (Premium) & local translation

7. **Voice-note transcription (Premium — 14-day free trial):** Install **FFmpeg** (`winget install --id Gyan.FFmpeg --exact` on Windows, or `brew install ffmpeg` on macOS), create `.local/voice/venv` with PyTorch, `funasr`, `modelscope`, `opencc-python-reimplemented`, and `soundfile`, and download `iic/SenseVoiceSmall` + `iic/speech_fsmn_vad_zh-cn-16k-common-pytorch` into `.local/voice/models/` (exact commands are in [Messaging module](chat.md)).
8. **Local message translation (Free):** Install **Ollama**, keep it running locally on `localhost:11434`, and pull a local model that fits your PC (for example `ollama pull qwen2.5:7b`; larger models such as 27B also work on high-VRAM GPUs).
9. Add the optional keys inside `"beeper"` in `bridge/config.local.json` and [restart the bridge](#bridge-restart):

```json
{
  "beeper": {
    "tokenFile": ".local/beeper-token.txt",
    "refreshSeconds": 120,
    "asrLanguage": "auto",
    "asrScript": "s2hk",
    "translationModel": "qwen2.5:7b"
  }
}
```

   *(Note: `asrScript` is optional — `s2hk` converts Simplified Chinese to Hong Kong Traditional Chinese; omit it for default output.)*

### How to check it works

- **Messaging** lists your recent Beeper chats with unread counts `{N}` and `[time|Network]`.
- If you configured Part B, opening a chat with a voice note offers `[Tap to transcribe]` on the bottom bar and a foreign-language chat offers `[Tap to translate]`.

### Common problems

- **Messaging module does not appear:** Check that Beeper Desktop is running on the bridge PC, `.local/beeper-token.txt` contains only the token, and `bridge/config.local.json` has both `beeper` and `privateHosts`. [Restart the bridge](#bridge-restart).
- **Voice notes do not offer Transcribe:** Verify `ffmpeg` is on `PATH` (or set `beeper.ffmpegPath`), `.local/voice/venv` exists (or set `beeper.asrPython`), and your trial or Premium supporter key is active.
- **Translate is hidden or fails:** Verify Ollama is running locally (`localhost:11434`) and `beeper.translationModel` names a **local** model — the bridge refuses cloud Ollama aliases for chat translation.
- **Read receipts:** Opening an unread chat marks it read in Beeper, which may send a read receipt on networks that support it.

---

## 5. Bots {#bots}

> **Dependency:** Set up [Messaging](#messaging) (Part A) first. Bots are AI assistant chats that already live in Beeper Desktop; marking them as bots gives them their own **Bots** slot on the glasses and phone while keeping them in Messaging too. *(Free · currently in the beta build.)*

**Recommended setup:** Connect your AI assistant bots on their chat networks (such as Telegram or WhatsApp) in Beeper Desktop, send each bot one message so the chat exists, and mark those chats as bots from **Messaging > Chats** or **Settings > Bots**.

| Kind of chat | Examples | Where it goes |
| --- | --- | --- |
| **Bot** — an assistant with its own account in a messaging app | Hermes Agent, Muse, Instinct | **Bots** — add in **Settings > Bots** or long-press > **Mark as bot** |
| **AI chat** — a built-in assistant supplied by the messaging app itself | Meta AI in WhatsApp | **AI Chat** — add in **Settings > AI Chat > AI chats** or long-press > **Show in AI Chat** |
| **Person or group** | A friend, family group, or work group | **Messaging** only — do not add to Bots or AI Chat |

A chat can be in **Bots** or in **AI chats**, never both — adding it to one list removes it from the other. Both pickers show **Suggested** next to chats that Beeper flags as automated accounts, as a hint only (Meta AI still belongs in **AI Chat**, not Bots).

### What you need

- Working [Messaging](#messaging) (Beeper Desktop connected to the bridge)
- At least one AI bot chat on a messaging network connected to Beeper Desktop

### Steps

#### In your messaging app and Beeper

1. Confirm the bot's messaging app (for example Telegram or WhatsApp) is connected in **Beeper Desktop**.
2. Open the bot's own chat in that messaging app and send it one message (for example `"hi"`) so the chat exists. If the bot replies with a link to connect your account on its website, finish that step first.
3. Open **Messaging** on your phone and confirm the bot's chat appears in your chat list.

#### Add a bot (pick any way)

4. **From Messaging (fastest):** Open **Messaging > Chats**, **long-press** the bot's chat row, and tap **Mark as bot**.
5. **From Settings:** Open **Settings > Bots**, make sure **Show Bots module on glasses** is on, search under **Mark a chat as a bot** (**Suggested** chats appear first), and tap **+ Bot**.
6. **On the glasses:** Open **Bots** (`BOTS`, slot 7 on the HUD rail and module strip — or say `"Bots"`), swipe to `+ Add bot [From Chats]`, click it, and pick the bot.

#### Add an AI chat (such as Meta AI)

7. Open **Settings > AI Chat > AI chats**, search for the chat (for example `"Meta AI"`), and tap **+ Add** — or long-press the chat in **Messaging > Chats** and tap **Show in AI Chat**. Up to five AI chat rows appear below **New chat** on the glasses' **AI Chat** list.

#### Read, reply, or remove

8. On the glasses, bot rows show unread markers and network tags:

```text
/ Muse {2}                     [10:42|WhatsApp]
- Atlas                         [Yesterday|Telegram]
```

   Click a row to read from the newest reply. On the last page, click `[Reply]` (or hold anywhere) to dictate, review on `[Send]  Continue dictation  Edit  Cancel`, and click `[Send]`. Or type in the phone's **Reply** card — nothing is sent until you tap **Send**.
9. **To remove a bot or AI chat** (this never deletes the chat from Messaging or your chat app): open **Settings > Bots > Your bots** (or **Settings > AI Chat > AI chats**) and tap **Remove**, or long-press the chat in Messaging, or hold the row in the glasses' **Bots** list and choose **Remove bot**.

### How to check it works

- **Bots** appears on the phone's bottom bar (between Markets and Settings) and on the glasses rail (`BOTS`).
- Your bots appear under **Settings > Bots > Your bots** with their network and last reply time, and replying sends to `<Bot Name> (Bots)`.

### Common problems

- **Bot chat is not in the list:** Make sure its network is connected in Beeper Desktop, send the bot one message, then search again (or tap **More chats**). Typing a name that is not found lets you add a dimmed **Not connected** placeholder until Beeper sees it.
- **No Bots page on glasses or phone:** Turn on **Settings > Bots > Show Bots module on glasses** (requires a beta build).
- **Added Meta AI to Bots by mistake:** Add it in **Settings > AI Chat > AI chats** instead; HUD Desk automatically removes it from Bots.
- **Bot row still shows an old name after renaming:** Wait for the next list refresh — it updates automatically.
- **Assistant only exists in its own standalone app or Slack threads:** Bots only works with standalone chats that Beeper Desktop lists as their own chat. See the [Bots & AI chats FAQ](https://huddesk.ai/faq/#bots-and-ai-chats).

---

## 6. Reader {#reader}

**Recommended setup:** Add your synced PDF/books folder on the PC as a **Browse only** **PC Library** folder, subscribe to your **News feeds** and **Subreddits**, and optionally add the **Send to HUD Desk** Chrome extension or local **Marker** converter for scanned PDFs.

### What you need

- **Phone alone:** Ready immediately for pasted articles and text-layer PDFs (up to 20 MB).
- **Full PC setup:** A paired PC bridge from [Step 1](#bridge), a synced folder of PDFs/EPUBs (OneDrive, Google Drive, Dropbox, or local Documents), optionally the **Send to HUD Desk** browser bookmark or Chrome extension, and optionally **Marker** (`marker_single`) only if you need scanned PDFs or complex layouts.

### Steps

#### On your PC and phone — Synced PDF/books folder

1. **Auto-import inbox:** Drop `.pdf`, `.epub`, `.txt`, `.md`, or `.markdown` files into your PC's default `Documents\HUD Desk\Reader` folder (`~/Documents/HUD Desk/Reader` on macOS) to import them automatically into **Clipped**.
2. **Browse-only library (recommended for books and large PDF folders):** On the phone, open **Settings > Reader > PC files**, tap **Add folder**, and pick a synced folder (OneDrive, Dropbox, Google Drive, or local Documents) as **Browse only**. It appears in **PC Library** read-only, and files convert only when you open them.

#### On your phone — News feeds, Subreddits, and sharing

3. Open **Settings > Reader > News feeds**. Four free starter papers (BBC, CBC, The Guardian, CNN) are preloaded; remove any you do not want.
4. Tap **Add a news source** to add RSS/news feeds, or choose **Reddit** to add a subreddit (`r/name`, sorted by **Hot**, **New**, or **Top today**) or **Follow a Reddit user** (optionally filtered to a subreddit).
5. *(Optional)* Open **Settings > Reader > Send pages to HUD Desk** to copy your setup code and install the phone Chrome bookmark, Android share sheet, iPhone Shortcut, or desktop Chrome extension:
   - Open `chrome://extensions` in Chrome on your PC.
   - Turn on **Developer mode** (top right).
   - Click **Load unpacked**, select the `extension/` folder inside your extracted bridge folder, then paste your setup code into the extension popup.

#### On your PC — Marker for scanned PDFs (optional)

6. *(Optional — text-layer PDFs work immediately with no Python.)* If you read scanned PDFs or complex multi-column layouts, install **Marker** (`marker-pdf`) in a Python virtual environment on your bridge PC, set `reader.markerPath` in `bridge/config.local.json` to `marker_single`, and [restart the bridge](#bridge-restart). Keep **Settings > Reader > PDF conversion** on **Local: Marker, else text layer**.

#### On your glasses

7. Open **Reader** (`READ`) from the HUD home or module strip (or say `"Open Reader"`).
8. Click row 1 (`[Feed]  Metered  Clipped  PC Library`) to switch tabs, open a book, article, or Reddit thread, and swipe to read. Select **Keep on phone** on anything you want to read offline.

### How to check it works

- **Reader > PC Library** browses your synced folder and subfolders (online-only files show `[Online]` and download only when opened).
- Opening a PDF shows `Text layer (local)` immediately (or `Marker (local)` if Marker is installed).
- **Feed** displays fresh headlines from your papers and subreddits.

### Common problems

- **Folder rejected when adding:** The bridge refuses drive roots, system and program folders, profile roots, AppData, dot-folders, symbolic links/junctions, and the HUD Desk folder itself. Pick a real subfolder (such as a books folder inside OneDrive or Documents).
- **Scanned PDF says "scanned PDF: no text layer":** Install Marker locally, or choose **Convert…** with Claude or Codex on that document.
- **Online-only cloud file takes a moment to open:** Opening it triggers your sync client download (waits up to 60 seconds per try). Wait for *Downloading…* to finish.
- **Reddit feed shows few posts or fails to fetch:** Load the **Send to HUD Desk** extension in your PC's Chrome profile and grant `reddit.com` access when offered. See [Reader documentation](reader.md).

---

## 7. AI Chat {#ai-chat}

**Recommended setup:** Connect your choice of engines on the bridge PC (**Claude Code**, **Codex**, **Antigravity**, **Cursor**, **Grok Build**, and local **Ollama**) plus **OpenRouter (Phone)** for away-from-PC use. **Free** includes standalone AI Chat and 10 Ask AI requests/month; **Premium (14-day free trial)** unlocks unlimited Ask AI, **Web search**, **AI file tools** (create PDF/Word/Excel/PowerPoint files, save chat attachments & fill PDF forms, Claude workspace folders), and **Google Calendar**.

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
   - **Cursor:** sign in to Cursor Agent (then tap **Load Cursor models** in phone Settings)
   - **Grok Build:** install and run `grok login`
4. For private local models on your PC, install **Ollama**, keep it running on `localhost:11434`, and pull at least one model (`ollama pull <model>`).
5. [Restart the bridge](#bridge-restart) (or tap **Check again** in **Settings > Set up HUD Desk > AI Chat on your plan**) after installing a new CLI so the bridge detects it.

#### On your phone — Defaults, web search, workspace files, and connectors

6. Open **Settings > AI Chat** (or tap **New chats use** on the **AI Chat** page), pick your default **Engine**, **Model**, and **Effort**, and tap **Use for new chats**.
7. *(Premium — 14-day free trial)* Turn **Web search** on for the engine(s) you want searching the live web.
8. *(Premium — 14-day free trial for workspace files & forms)* Under **Anthropic – Claude Code**, set a **Working folder** (or leave blank for `Documents\HUD Desk\Chat`), choose **Files** and **Run code and skills**, and optionally enable **Use my Claude connectors** so Claude Code can use your configured MCP connectors (enable only with trusted servers).
9. *(Optional)* Turn on **My data on in standalone AI chats** and review **My data sources** (Email, Messaging, News feeds, Reader, Markets) so standalone chats can search your own data. To add a messaging-app AI chat such as Meta AI, open **Settings > AI Chat > AI chats** and add it there.

#### On your glasses

10. Open **AI Chat** (`AI`) from the HUD home or module strip (or say `"AI Chat"`).
11. The cursor starts on **New chat** — click once to start immediately with your default engine, hold to ask by voice, release to review, and click **Send**.
12. Long-press inside any chat to switch **Engine**, toggle **Tools** (Files, Run code, Web search), **My data**, or **Calendar**. You can also long-press any Email thread, Messaging chat, Reader document, or Markets ticker and choose **Ask AI…** (10/month Free; unlimited in **Premium**).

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

**Recommended setup:** Start with **FMP + Twelve Data (Rec.)** on your phone using free public keys so live quotes, intraday charts, and the first company page work anywhere (even without a PC). **Premium (14-day free trial)** unlocks **Bloomberg via PC** and extra stock company screens (estimates, ratings history, segments and further pages).

### What you need

- **Phone alone (Free, recommended):** Free API keys from **Financial Modeling Prep (FMP)** and/or **Twelve Data**
- **Optional PC source (Premium — 14-day free trial):** A **Bloomberg Terminal** running and logged in on the bridge PC with Python `blpapi` installed

### Steps

#### On your phone

1. Open **Settings > Markets**.
2. Choose your **Data source**: **FMP + Twelve Data (Rec.)** (default), **FMP**, **Twelve Data**, or **Bloomberg via PC** *(Premium, shown when advertised by your bridge)*.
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

Display temperature, conditions, humidity, wind, rain, and sunrise/sunset on your HUD home — works from the phone alone without a PC (**Free**).

1. Create a free API key at [OpenWeather](https://openweathermap.org/api).
2. On your phone, open **Settings > HUD home > Advanced > Weather**.
3. Paste your OpenWeather API key and enter a place name (or allow phone location).
4. **Check it works:** Open the HUD home on your glasses — weather fields show live figures instead of dashes. New OpenWeather keys can take a few minutes to activate.

### Google Calendar {#calendar}

*(Premium — 14-day free trial · needs a Gmail account connected in [Step 3: Mail](#mail); IMAP accounts cannot link Calendar.)*

Show your next meeting on the HUD home and let AI Chat read your schedule or add, edit, and delete events on calendars you own after you review each change on the glasses or phone.

1. On your bridge PC, run:

```powershell
npm run calendar:connect -- --account work
```

   Replace `work` with the Gmail account name you used in Mail. Sign in when your browser opens and tick the calendar permissions.
2. [Restart the bridge](#bridge-restart) the first time you enable Calendar.
3. On your phone, open **Settings > Calendars**, pick which calendars to read and where new events go, and toggle **New chats** if you want standalone AI chats to include your calendar by default.
4. **Check it works:** Your next meeting appears on the HUD home (or **No meetings** when clear), and inside an AI chat you can long-press and toggle **Calendar: On**.
5. **Common problems:** *"Calendar sign-in expired"* after 7 days means a custom Google Cloud project is still in **Testing** instead of **In production**; *"API off"* means the **Google Calendar API** needs to be enabled in Google Cloud Console. See [Google Calendar in AI Chat](calendar.md).

### Supporter key (Premium activation) {#supporter-key}

New installs include a **14-day Premium trial** automatically with no key needed (and early installers keep Premium until 30 June 2027). When you buy Premium (US$5 a month or US$50 a year) via [Pricing](https://huddesk.ai/pricing/) or **Settings > Supporter**:

1. Watch for your one-time claim code by email from `keys@mail.quietsignalapps.com`.
2. While your phone is online, open **Settings > Supporter key > Enter supporter key**, paste the code, and save.
3. HUD Desk refreshes access daily when online and works offline for up to 7 days within your active period. Manage or cancel anytime in the [Polar customer portal](https://polar.sh/quiet-signal/portal).

### Krakora voice commands {#krakora}

**Krakora** is HUD Desk's built-in wake-word voice controller (**Free** includes 50 acted-on commands/day; **Premium** unlocks unlimited commands, AI Understanding for missed phrases, and Rewrite after speaking / Edit by voice).

1. Make sure your PC bridge was set up with `-Voice` (Windows) or `--voice` (macOS) for local Whisper transcription, or configure a cloud speech engine under **Settings > Voice**.
2. Turn on wake-word listening in **Settings > Voice > Krakora**.
3. Say `"Coding"`, `"Email"`, `"Messaging"`, `"Open Reader"`, `"AI Chat"`, `"Markets"`, or `"Bots"` to jump straight to a module, `"go home"` to return to the HUD, or `"voice commands"` for the full list. End with `"cancel"` or double-tap the ring/temple to abort.

### Bluetooth keyboard {#keyboard}

Pair any Bluetooth keyboard with your phone to drive the glasses and type replies without touching the phone screen (**Free**).

1. Pair your keyboard in Android/iOS Bluetooth settings, then open HUD Desk in the Even Realities app.
2. Tap the **keyboard badge** in the top-right corner of the HUD Desk header so keystrokes route to the glasses (tap **Black screen** beside it to pocket your phone while keeping keys active).
3. Use `Ctrl+0` for HUD home, `Ctrl+1` to `Ctrl+7` for modules, `Ctrl+8` for phone Settings, `Ctrl+F` to search, and `?` on any page to see every shortcut.
