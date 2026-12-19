# AI Chat

Updated: 2026-12-18 UTC

## Glasses and phone

A click on row 0 opens the module strip: **Coding · Email · Messaging · Reader · AI Chat · Markets**, the modules the bridge offers in the phone bar's order; swipe to **AI Chat** and click (docs/session-list.md, 'Module strip'). Tab steps through them in the same order. The **Messaging** rename preserves the `chat` module ID, `/api/chat/*` routes, saved network filters, and translation settings.

AI Chat appears when the bridge reports an available engine or the phone has its own OpenRouter key or saved chats. Opening **AI Chat** lands on a list structured as:
- Row 0: module title (`[AI Chat]` or `[AI Chat {N}]`)
- Row 1: **Select models** with the active default engine and model on the right (opens the Engine → Model → Effort picker; saving updates the shared phone default)
- Row 2: **New chat** (cursor starts here — one click starts the chat with the current selection, no further menus)
- Row 3+: recent chats below.

Model selection lives at the module level (glasses **Select models** and the phone's **New chats use** / Settings cards); launching an individual chat never adds an engine/model/effort step. If the saved default engine is unavailable (PC away, key removed, or engine offline), the app falls back to the first available engine in canonical order and shows a one-line notice on both the glasses and phone.

New replies from any engine open at their first row. As a streamed reply grows, the visible page stays in place and the page counter includes the new pages. Swipe down to read on. Earlier pages stay in place while you browse them. Reopen a chat to read its newest answer from the first row again. The phone's **On your glasses** preview follows the same page in Native and pixel fonts.

### G2 click path: before and after

Measured from opening the AI Chat module on the G2 to reaching the empty chat page ready for the first spoken (hold) or typed question:

- **Before (beta 1.0.308)**:
  1. Swipe down from row 0 (`[AI Chat]`) to row 1 (`New chat`) — 1 swipe.
  2. Click `New chat` → opens the **Engine** list (`Cancel` first unless Ollama is available) — **click 1**.
  3. Swipe to the desired engine (0 swipes for Ollama when available; 1–8 swipes otherwise) and click → opens the **Model** list — **click 2**.
  4. Swipe to the desired model (0+ swipes) and click → starts the chat for models without reasoning effort, or opens the **Effort** list for models with effort levels — **click 3**.
  5. *(Models with reasoning effort)* Swipe to the desired effort (0+ swipes) and click → opens the chat page — **click 4**.
  - **Total before**: **3 clicks** (+ 1+ swipes) without effort, or **4 clicks** (+ 1+ swipes) with effort (**2 clicks** + 1+ swipes on a legacy bridge without `aiChatEngine`).
- **After (one-click quick start)**:
  1. Opening AI Chat lands with the cursor directly on row 2, `New chat` (row 1 above is `Select models [Engine]`).
  2. Click `New chat` → creates the chat with the current selection (engine, model, effort, and transcriber for OpenRouter (phone)) and opens the chat page ready for voice or typing — **click 1**.
  - **Total after**: **1 click, 0 swipes** (regardless of engine or reasoning effort).
  - **Changing defaults**: swipe up 1 row to **Select models** on the glasses, or tap **New chats use** on the phone AI page (or **Use for new chats** in Settings → AI Chat).
  - **Per-chat override (optional)**: Long-press inside an open chat → **Engine: …** opens the same Engine → Model → Effort picker between turns.

### Phone default and engine order

Choose the default for new chats on the phone in either place (one source of truth, also shared with **Select models** on the glasses):
- **AI Chat page → Recent chats → New chats use**: shows the active default engine, model, and effort; tapping opens a sheet with Engine, Model, Transcription model (for OpenRouter (phone)), and Effort.
- **Settings → AI Chat**: each engine card shows a **Default** tag when active and a **Use for new chats** button (or **Used for new chats** mark) alongside its model, effort, transcriber, web search, and key controls.

The chosen default engine ID is saved on the phone (`ai-default-engine`); each engine's model, effort, and (for OpenRouter (phone)) transcriber remain stored in that engine's settings. When no default has been chosen yet, or when the saved default engine is unavailable, new chats use the first available engine in canonical order: Local (Ollama), Claude, Codex, Cursor, OpenRouter, OpenRouter (phone), and Google's two together at the bottom, Antigravity and Gemini. Since 2026-12-18 Claude and Codex are the former workspace engines with tool switches ([Engines and tool switches](#engines-and-tool-switches)); the plain sandboxed Claude and Codex are no longer listed. Phone Settings → AI Chat, the **New chats use** sheet, and the glasses Engine picker all use the same order. Each engine row identifies local use, the cloud plan, or the user's API key. A chat opens empty. A failure on the glasses always shows its reason: a code the app knows has its own sentence, any other message (a network error, an HTTP status) reads `AI chat failed: <reason>`.

### OpenRouter (phone)

Open **Settings → AI Chat → OpenRouter (phone)** to get an OpenRouter key or save, replace or remove one. This key lives in the phone app's storage and goes to `openrouter.ai` in the HTTPS Authorization header. Start **New chat** from the phone's Recent chats or the glasses, choose **OpenRouter (phone)** and type with the phone's reply box or a Bluetooth keyboard. The phone needs internet access. You can use it before pairing a PC.

The model picker includes OpenRouter's public text-chat catalog, fetched without a key. The default is **Gemini 3.1 Flash Lite** (`google/gemini-3.1-flash-lite`), a fast, low-cost model with text and audio inputs. GPT-5 Mini and Llama 3.3 70B Instruct Free also appear first when listed. Models that advertise reasoning offer **Effort**, including **Default**. The phone streams SSE replies when its WebView exposes the fetch stream API and accepts JSON replies in either mode. Calendar and web search are off.

Phone chats are marked **Phone** on the glasses and appear with bridge chats in Recent chats. The phone stores transcripts and any attached source text in IndexedDB. Removing the key leaves the stored chats readable. Pick another OpenRouter model inside a phone chat to continue it. Bridge chats use bridge engines. Storage holds up to 100 chats, 256 KiB per chat and 4 MiB total. Delete old chats to free room. **Ask AI…** uses an offline Reader copy or source text already loaded in the viewer. Opening an item whose text is unavailable on the phone needs the PC. The phone refuses source text over 48,000 characters or a turn that would carry over 48,000 characters of conversation. It saves the source snapshot when the chat is created.

Hold on G2 to record, then release to review the transcript before sending it. With a reachable PC bridge, its local Whisper supplies live captions about every 1.5 seconds and produces the final text by default. To use a cloud transcriber for the final text, choose it in **Transcription model** directly under **Model**. The PC still supplies live captions when connected, and the phone sends the full recording to the selected transcriber on release.

When the PC is away, **Default** prefers Whisper Large V3 Turbo, then Mistral Voxtral Mini Transcribe 3, then Qwen3 ASR 1.7B. A region rejection marks the model for seven days and retries with one other unmarked recommendation. **Chat model audio (when supported)** sends WAV audio directly to a compatible chat model on release. The transcript then shows **Voice message**. The phone keeps the answer and drops the recording. A rejected key, depleted credits, temporary rate limits and a failed phone connection each get their own message. Rate limits include the provider's `Retry-After` delay when available.

The OpenRouter (phone) **Model** and **Transcription model** pickers show prices and regional availability marks:
- Transcription pricing is fetched from `GET https://openrouter.ai/api/v1/models?output_modalities=transcription` and matched by model ID against `/audio/transcriptions/models`. Per-audio-second rows (`completion = 0`, `0 < prompt < 0.01`) display as `$/min` (for example Whisper Large V3 Turbo `0.00000333/s` → `$0.0002/min`); token-priced rows (`prompt > 0` and `completion > 0`, such as `openai/gpt-4o*-transcribe`, `google/gemini-*-transcribe`, and `qwen/qwen-audio-3.1-asr-*`) display per 1M tokens; free rows display **Free**. Microsoft Azure rows (`microsoft/mai-transcribe-*` `0.1`, `microsoft/azure-llm-speech` `0.36`) carry USD/hour rates on OpenRouter's model pages with no unit field in the API schema, so rows with `completion = 0` and `prompt >= 0.01` omit the price rather than risk displaying the wrong unit.
- Models hosted solely by OpenAI, Google or Anthropic (`openai/gpt-*`, `openai/o*`, `openai/whisper-1`, `google/*`, `anthropic/*`; excluding open-weight models such as `openai/whisper-large-v3*` and `openai/gpt-oss-*`) carry a static **Blocked in some regions** mark. A measured **Not in your region** mark from a real HTTP/SSE 403 takes precedence over the static mark. [OpenRouter chat and audio API](https://openrouter.ai/docs/api/api-reference/chat/send-chat-completion-request) · [OpenRouter transcription API](https://openrouter.ai/blog/tutorials/transcription-on-openrouter/)

**CORS checked 2026-12-11 UTC.** In Orca's Chromium browser on `https://example.org`, a keyless `GET /api/v1/models` returned a browser-readable HTTP 200 CORS response with 473 entries. JSON POSTs carrying an invented bearer credential returned browser-readable HTTP 401 CORS responses from `/api/v1/chat/completions` and `/api/v1/audio/transcriptions`. The matching unauthenticated OPTIONS checks returned HTTP 204 and the relevant headers were `Access-Control-Allow-Origin: *`, `Access-Control-Allow-Methods: GET,OPTIONS,PATCH,DELETE,POST,PUT`, and `Access-Control-Allow-Headers` including `Authorization` and `Content-Type`. The responses advertised `Retry-After` in `Access-Control-Expose-Headers`. The models response also included `Access-Control-Allow-Origin: *`. Successful completion and streaming were verified with invented data in the simulator. An authenticated Android device check is open.

**Ask AI…** in a Reader document, Email thread, or Messaging conversation starts a new chat immediately with the active default selection if the item has no chats. Since 2026-12-18 it is also in the long-press menus of the Messaging, Email, Reader and Coding lists, the HUD home and a Markets company page, and on **Ctrl+I** ([Ask AI entry](#ask-ai-entry-openaskai)). A new chat is a draft until its first question is sent ([Empty chats](#empty-chats-a-chat-starts-with-its-first-question)). If it has chats, choose **New chat** (starts immediately with the active default) or continue one of the existing chats, newest first. Chats created from a source start with Calendar off. Use **Calendar** in the glasses long-press menu to turn it on for that chat. The phone's **New chats** calendar setting applies to standalone chats. Double-click in a chat returns to the source reader or the AI Chat list, depending on where it opened.

AI Chat lists item and standalone chats together, newest activity first. A row has the item's title or the first question and a right column such as `[Claude · opus]`. Older bridges show the engine and time. The gutter carries Coding's marks (2026-12-02; Eugene: "maybe AI chat should have the unread message indicator as well as the / and - and processing indicators just like the coding page?"): the moving dot while a reply is being made, `/` when a reply (or a failed turn) finished after the chat was last opened, `-` read. Row 0 counts the unread chats of the whole list, `[AI Chat {2}]`. While a reply is being made the list reads again in place every 3 s, so the dot stops and `/` shows when it is done; nothing is polled otherwise. Opening a chat on the glasses (from the list, Ask AI or the phone's Recent chats) marks it read up to the turn it shows, and a reply that finishes while the chat is on screen counts read too; the phone's Recent chats show the same marks (a dot, `/` with a bold title, `-`) and read again every 3 s while a reply is being made. A bridge before these marks sends none: no marks, no count. **Open item** in the list's long-press menu opens the source. **Delete** asks Yes/No with No selected and deletes the AI chat only. On a Bluetooth keyboard, press **Del** on a chat row or inside a chat to open the same confirmation.

On the phone, swipe a Recent chats row left to reveal the red trash area. Swipe far enough or fling left to hide the chat on the phone and glasses. **Undo** above the module bar restores it within five seconds. The phone sends the delete when the timer ends, the page is hidden or closed, or you swipe away another row. An open chat closes to the AI Chat list when deletion succeeds.

The chat uses the Coding reader layout. Questions start with `/` and answers with `>`. Each new answer ends with the engine and model that wrote it. With **auto**, the bridge uses the model reported by the CLI during that turn, or shows `auto` when the CLI omits it. Auto long-document answers also say that the engine chose the model. Swipe by page. The status row shows the engine, model and Thinking spinner. Hold to dictate with the bridge's Whisper, release to review and click to send. Bluetooth keyboard **r** opens the reply draft, and the phone reply box sends to the open AI chat.

To switch an open chat on the glasses, long-press and choose **Engine**, then pick an engine and a model. The picker marks the current choice. On the phone, tap the engine and model beside the chat in **Recent chats**. The change takes effect on the next question, and a **Now** line records where the change happened. The chat keeps its existing answers, source and Calendar setting. Wait for any running answer to finish before switching. The new model's input budget applies to the history and source, including the existing long-document mode for Reader items.

Set the default model per engine in the phone's **Settings → AI Chat** card. Each provider has a section with its model, web switch, and applicable catalog and key controls. Every dropdown has an **Other…** option for a custom model ID. An existing preset outside the catalog appears in the picker with the catalog models available on the bridge. Changing the default in Settings affects the picker's starting choice.

When a model offers reasoning settings, select **Effort** after **Model** in the chat pickers or in phone Settings. The available levels depend on the model. **Default** uses the engine's usual behavior. For a model offered only as separate variants, **Default** keeps the saved variant when there is one, or uses the first variant in the catalog. The chat saves its own effort, and the answer byline and Engine menu show it. Older chats and settings use Default.

Antigravity groups the variants listed for the signed-in account. For example, **Gemini 4 Hydrogen** can have Low, Medium, High and Extra high variants. The bridge sends the exact catalog ID for the selected effort. Other Gemini models are available through the Gemini or OpenRouter engines. Cursor likewise groups variants when its CLI catalog names their efforts. Claude uses its CLI effort flag, Codex uses levels from its local model cache, OpenRouter uses its catalog's accepted `reasoning.effort` values, Gemini uses the documented thinking settings, and Ollama uses the installed model's thinking capabilities.

Ollama lists installed models. Claude offers the Sonnet, Opus and Haiku aliases. Codex starts with **Auto (Codex chooses)** followed by models from the local Codex cache. Account access may vary. The card marks models whose latest saved outcome is a model rejection. Cursor starts with **auto** and adds the signed-in CLI catalog after **Load Cursor models**. The bridge keeps that list until restart. The CLI listing can take up to 30 seconds, so the card loads it on request. **Load Gemini models** lists the text chat models visible to the Google AI Studio key.

### Gemini through Antigravity

Install the Antigravity CLI on the bridge PC. Run `agy` once under the account that runs the bridge and sign in with a personal Google account. The free plan works with its included quota. Google AI Pro and Ultra raise the limits. Google Workspace subscriptions do not include an Antigravity plan. [CLI installation](https://antigravity.google/docs/getting-started?tab=cli#download-and-install) · [Google account options](https://antigravity.google/docs/workspace).

Select **Antigravity** in the glasses picker. Its phone card starts with **Auto**, which uses the CLI default, followed by the models available to your signed-in account and **Other…**. The bridge checks sign-in via `agy models` and caches a successful list for one minute. When the minute ends the last list keeps answering while one refresh runs (stale-while-revalidate, 2026-12-08): a refresh that times out or fails keeps it and is logged (`antigravity: model list refresh failed (...)`); only a real sign-in failure (`authentication failed`) or never having had a list makes Antigravity unavailable ('Needs setup'). Before, each expiry raced a new CLI call against 7 s and the engine flipped to unavailable about once a minute. On Windows it finds `agy.exe` on PATH or in `%LOCALAPPDATA%\agy\bin`. If your sign-in expires, run `agy` again on the bridge PC. The **Gemini** engine in the same card uses a Google AI Studio key.

OpenRouter lists suggested chat models found in its public catalog. **More…** searches the full text-chat list by model name or ID. Free variants carry a **Free** label. Paid entries show the available USD input and output prices per million tokens. The bridge fetches the catalog through the configured cloud proxy without an API key and caches successful results in memory for 24 hours. If it cannot fetch the catalog, **Other…** still accepts a model ID. [OpenRouter model catalog](https://openrouter.ai/docs/api/api-reference/models/get-models).

Gemini lists eligible Gemini 4 models first, followed by the three `-latest` aliases and other available chat models. The picker excludes Gemini 1.x and 2.x, retired or rerouted IDs, previews with a stable equivalent of the same or newer version, and models dedicated to media, transcription, embeddings, robotics or computer use. Gemini `generateContent` support is required.

Gemini prices are Google's Standard text input/output rates in USD per million tokens, verified on November 30, 2026. Published increases use their effective date in UTC. The Gemini 3.1 Pro Preview rate changes above 200,000 input tokens. A floating alias shows a rate when Google's catalog explicitly identifies its priced model. The card shows paid-tier requirements and the Gemini 3+ Google Search rate of $14 per 1,000 searches after the shared monthly allowance of 5,000 on paid tiers. [Google pricing](https://aistudio.google.com/docs/pricing) · [Google model lifecycle](https://aistudio.google.com/docs/deprecations).

Each supported bridge engine has a **Web search** switch in the phone card. It defaults to on and applies to the next turn, including in existing chats. Ollama shows the switch when a compatible model and web key are available. On Gemini, a grounded turn that receives HTTP 429 `RESOURCE_EXHAUSTED` retries once without Google Search. The bridge's OpenRouter engine retries once without web search for 402 or 429 errors that identify the web plugin or credits. The retry disables the OpenRouter web plugin explicitly and drops any `:online` suffix for that request. The same configuration applies when the switch is off. A successful fallback adds a note at the start of the reply, and a failed fallback shows the plain request's reason.

Gemini web search and billing (checked 2026-11-30 on the bridge PC): a Google AI Studio key in a **Free tier** project answers plain chats, but a request with Google Search grounding gets HTTP 429 `RESOURCE_EXHAUSTED` ('You exceeded your current quota, please check your plan and billing details', with only a `google.rpc.Help` detail). Search grounding needs a project with billing set up in AI Studio (Tier 1 or higher). A Free tier project is never charged; it refuses requests over quota. With a Free tier key, turn Gemini's **Web search** switch off, or leave it on and the bridge answers without search after one refusal. [OpenRouter plugin settings](https://openrouter.ai/docs/guides/features/plugins/overview).

For Gemini, OpenRouter and Ollama web search, enter a key in the phone card or save a single line containing the key in `.local/gemini-key.txt`, `.local/openrouter-key.txt` or `.local/ollama-key.txt` on the bridge PC. A phone-entered key takes precedence. The card shows a fixed 12-dot mask and the active source. **Replace** takes a new key. **Remove key** deletes the phone-entered key and exposes any PC-file fallback. To remove a file key, delete its file on the PC. The bridge reads the file when needed. It sends neither the key nor its length to the phone. OpenRouter web search costs extra. Ollama's hosted web search requires ollama.com usage credits or a plan. On November 30, 2026, the API returned HTTP 402 for a free account with no credits. Ollama's documentation still lists a free account as the authentication requirement. [Ollama Web search documentation](https://docs.ollama.com/capabilities/web-search#authentication)

If an Ollama hosted web tool fails, the bridge retries the turn once with local inference and no web tools. The reply explains when usage credits were needed. The phone marks the active key as having no usage credits after HTTP 402. The marker lives in bridge memory and clears on a key change or successful web call.

### A saved model that is no longer installed

Added 2026-12-07 UTC. When the model saved in Settings > AI Chat is not in the engine's current catalog and the
catalog has models, the engine stays available. Applies to Ollama (`local`), Codex, Cursor and OpenRouter, whose
catalogs list every usable model; not to Claude (any alias works), Gemini (its list is a cache) or Antigravity.
`GET /api/ai/engines` then gives the default model (the preferred one if installed, else the first) as `model`
and the saved name as `missingModel`. The phone shows 'Saved model <name> is not installed; using <name>' on that
engine until the user picks a model. An empty catalog (Ollama stopped, nothing installed) still makes the engine
unavailable.

A chat whose own model has left the catalog answers its next turn on the engine's current model. The chat's model
changes to it, the new answer's model label names it, and the answer carries `replacedModel` (the gone name).
Earlier answers keep their own labels. The log line is `[ai] <engine> chat model missing, using <model>`.

## Engine invocation

- **Local (Ollama)** uses loopback HTTP at `127.0.0.1:11434`. `GET /api/tags` lists installed models and `POST /api/show` rejects remote aliases and checks the model's `tools` capability. A compatible model with an Ollama web API key gets only `web_search` and `web_fetch` in `POST /api/chat`. The bridge calls the hosted HTTPS API at `ollama.com/api/web_search` or `ollama.com/api/web_fetch` with the key and at most five tool calls per turn. Model inference stays on the PC. The picker says **no web** without a tool-capable model or key. Ollama 0.40.19 has signed-in experimental routes, but this integration uses the API-key route so it can apply the bridge proxy itself. Local inference, Messaging translation, and AI Readout/Labels share the GPU queue. [Ollama web search API](https://docs.ollama.com/capabilities/web-search).
- **Claude** (id `claude-workspace`, named Claude since 2026-12-18) starts the installed Claude Code CLI. With **Files** on it runs in the configured working folder; it requires Claude Code 2.1.248 or later for `--restricted`. The bridge allows Read, Glob, Grep, Write and Edit, plus WebSearch and WebFetch when **Web search** is on. Restricted mode confines the built-in file tools and removes command and code tools, including Bash, PowerShell and notebook execution, unless `--tools` names them: **Run code and skills** (below) names Bash, PowerShell (Windows) and Skill. The process uses `--session-id` for the first turn, `--resume` thereafter and `--output-format stream-json` for replies and tool status. The usual glasses flow shows short status lines such as **Searching the web** and **Writing Report.md**. [Claude Code CLI reference](https://code.claude.com/docs/en/cli-reference).
  With **Files** off it runs the old locked-down form (the runner id `claude`): `claude -p --safe-mode --tools WebSearch,WebFetch --allowedTools WebSearch,WebFetch --permission-mode dontAsk --strict-mcp-config --no-session-persistence --output-format text --model MODEL` in a private temporary working folder with the prompt on stdin, stateless (every turn gets the conversation); with **Web search** off `--tools` is empty.
- **Codex** (id `codex-workspace`, named Codex since 2026-12-18) starts the installed Codex CLI. With **Files** on: in the chat's working folder, `codex exec --json` for the first
  turn, `codex exec resume <thread id>` after it, the prompt on stdin. Flags and the reasons for them are in
  [Codex (workspace)](#codex-workspace-and-switching-mid-chat) below.
  With **Files** off (runner id `codex`): `codex exec --sandbox read-only --ignore-user-config --ephemeral --skip-git-repo-check --color never -c 'approval_policy="never"' -c 'web_search="live"' --cd TEMP --output-last-message TEMP/answer.txt` (`web_search="disabled"` with Web search off). It adds `--model MODEL` for an explicit preset and `-c` for each of `features.shell_tool=false`, `features.shell_snapshot=false`, `features.view_image=false`, `features.multi_agent=false`, `features.apps=false`, `features.plugins=false`, `features.hooks=false`, `features.skip_host_skill_discovery=true`, `mcp_servers={}` and `project_doc_max_bytes=0`. The final arguments are `-- -` and the prompt is on stdin. Reader PDF conversion keeps web search disabled.
- **Cursor** uses `node.exe index.js` from the installed Windows Cursor Agent with `-p --output-format text --mode ask --sandbox disabled --workspace TEMP --trust --model MODEL -- PROMPT`. The Windows CLI requires allowlist mode. On macOS and Linux the bridge uses `--sandbox enabled`. All three platforms use an isolated configuration and a pre-tool hook that permit web search/fetch and deny shell, file reads and writes, and MCP. With the auto preset, the bridge reads the answer and available model metadata from `stream-json`. The catalog uses a separate `--list-models` call when requested. A CLI failure logs recognized wording or status from its first stderr line. Other text is redacted so prompt fragments, paths and credentials stay out of the bridge log. [Cursor run modes](https://cursor.com/docs/agent/security/run-modes).
- **Antigravity** runs `agy --input-format stream-json --output-format stream-json --print-timeout 900s --sandbox` in a fresh empty workspace and adds `--model MODEL` for an explicit preset. The CLI uses the operating system's keyring for sign-in. The bridge writes its tool hook into a separate temporary home and sends one user message on stdin. It reads the final result event. The bridge uses plan mode and strict permissions that deny shell, file access, URL navigation and MCP. The hook permits only the CLI's built-in `search_web` tool when **Web search** is on and denies every tool when it is off. The bridge deletes the workspace and temporary home after the process exits. Google provider diagnostics are bounded and kept in the local bridge log. [Antigravity headless mode](https://antigravity.google/docs/cli/headless) · [Keyring sign-in](https://antigravity.google/docs/install#local-silent-keyring-sign-in) · [Antigravity tools and hooks](https://antigravity.google/docs/hooks?tab=cli).
- **OpenRouter** sends HTTPS `POST /api/v1/chat/completions` to `openrouter.ai` and authenticates with the saved bearer key. It disables prompt transforms and enables the web plugin `{id: "web"}`. A preset with the `:online` suffix uses that suffix alone. [OpenRouter web search](https://openrouter.ai/docs/guides/features/plugins/web-search).
- **Gemini** sends HTTPS `POST /v1beta/models/MODEL:generateContent` to `generativelanguage.googleapis.com` with the `x-goog-api-key` header. It requests text with only the `google_search` grounding tool. The catalog uses paginated `GET /v1beta/models` on the same host and filters for text chat models that advertise `generateContent`. Provider overload and rate limits are shown on the phone and glasses. [Google AI Studio API reference](https://aistudio.google.com/api-reference/models).

The bridge's cloud engines and hosted Ollama web calls use Reader's proxy resolution. `reader.cloudProxy` in `bridge/config.local.json` takes precedence, followed by the PC's AI route and then `HTTPS_PROXY`, `ALL_PROXY` or `HTTP_PROXY` in the Claude Code settings `env` block. An explicit `false` opts out of the proxy. A configured proxy must accept a TCP connection within three seconds or the bridge refuses the run. The CLI child receives uppercase and lowercase proxy variables and loopback bypass. The HTTPS API clients tunnel through that proxy. Cursor, Antigravity and Gemini model catalogs use that route too.

### Engines and tool switches

Eugene, 2026-12-18: "keep the (workspace) ones and remove the ones without workspace and have toggles to turn off the
tools." The picker, the engine list and Settings → AI Chat show one **Claude** and one **Codex**: the former Claude
(workspace) and Codex (workspace) engines under their plain names (ids unchanged: `claude-workspace`,
`codex-workspace`). The plain sandboxed engines (`claude`, `codex`) are no longer listed or probed; their ids stay as
the runners of a turn with Files off, for Pictures, and as aliases (below). The other engines (Ollama, Cursor,
OpenRouter, OpenRouter (phone), Antigravity, Gemini) are unchanged.

**The three switches**, for Claude and for Codex:

```
switch                what it allows                                      off
--------------------  --------------------------------------------------  ------------------------------------
Files                 read and write in the working folder (a session     the old locked-down engine: private
                      that resumes, the folder's CLAUDE.md / AGENTS.md)   temp folder, stateless, no files
Run code and skills   Python, shell commands and skills (scratch rules     document-only (needs Files: a turn
                      below)                                               with Files off runs it off)
Web search            the engine's own web search tool                    no web search
```

All three off is the old locked-down engine without web search; Files off with Web search on is exactly the old plain
Claude or Codex.

**Design: per engine, with a per-chat override.** Settings → AI Chat → Claude and → Codex each hold the switches for
new chats (`settings.tools[<id>]` for Files and Run code; Web search stays `settings.webSearch[<id>]`; an older shared
**Run code and skills** value is the fallback). A chat follows its engine's Settings on every turn, as Web search always
did, until it has its own switches: the glasses long-press menu in a Claude or Codex chat has **Tools**, a short list
of **Files: On/Off**, **Run code: On/Off**, **Web search: On/Off**; a click flips one for that chat only
(`POST /api/ai/chats/<id>/tools`), and from then on Settings no longer changes that chat. Chosen over per-chat only
because most chats should follow one setting, and over per-engine only because a migrated chat must keep its locked-down
tools whatever the Settings say. Changing the engine of a chat keeps its own switches.

**Migration (2026-12-18).**

- **Existing chats** on `claude` or `codex` move, when the bridge loads them, to `claude-workspace` or
  `codex-workspace` with their own switches `{files: false, code: false, web: <the old engine's Web search switch>}`,
  so what they can do does not widen; the record keeps `migratedFrom`. The next write of the chat stores it. Earlier
  answers keep their engine id (`claude`); the app labels both ids Claude (and both Codex ids Codex).
- **A saved default engine** of `claude` or `codex` (phone storage `ai-default-engine`) is kept as it is: the pickers
  mark the workspace engine as the default (`resolveAiDefault` returns `legacy`), and a new chat sends the old id with
  no model or effort, which the bridge turns into the workspace engine with that plain engine's preset model and effort
  and the same locked-down switches. Picking a default again saves the workspace id; its Settings switches then apply.
- **An older app** that sends `claude` or `codex` (create, engine switch, a settings patch keyed by the old id) gets the
  same mapping. Chats already on a workspace engine keep following Settings.
- A missing working folder no longer hides Claude or Codex (a chat with Files off needs none); the engine row carries
  `folderReady`, the phone says so under the Files switch, and a Files turn without the folder fails with
  `workspace folder unavailable`.

### Set up Claude (workspace)

Open **Settings → AI Chat → Claude (workspace)** and enter an existing **Working folder** on the bridge PC. Leave it blank to use `%OneDrive%\Documents Personal\HUD Desk Chat`. The bridge resolves personal OneDrive from `OneDriveConsumer`, falling back to `OneDrive`. Select **Claude (workspace)** in the ordinary new-chat or chat-engine picker. A chat keeps the folder from its first workspace turn, so changing Settings applies to future workspace sessions.

Put the document rules in the folder's `CLAUDE.md`. Claude Code reads them from its working directory. The workspace instructions limit work to Microsoft Office files, PDFs, TXT and Markdown and ask for short replies. The document-only rule is an instruction to the model. The CLI's file tools enforce the working-folder boundary and do not filter by extension. Plain text, such as TXT and Markdown, can be written directly. Office or PDF creation depends on the tools available for that format.

**Use my Claude connectors** is off by default. With it off, the CLI runs with strict MCP configuration and no connector tools. Turning it on lets Claude Code load its configured connectors and MCP servers, subject to CLI and account policy. The bridge answers connector permission requests automatically and denies requests to extend built-in tool permissions. Only enable this with trusted servers. Their access can extend beyond the working folder, including to other services or local actions exposed by a server. The switch applies to the next turn, including in existing chats.

### Run code and skills (Claude (workspace))

Eugene's choice on 2026-12-15: Claude (workspace) may run Python and his Claude skills, for example to fill in a PDF
form; what must not happen is scripts being saved into a synced folder such as OneDrive. **Settings → AI Chat →
Claude (workspace) → Run code and skills** is on by default. Off gives the document-only run described above.

**What runs.** With the switch on, `claudeWorkspaceArgs` (`bridge/ai-workspace.mjs`) adds Bash, PowerShell
(Windows only) and the Skill tool to `--tools` and `--allowedTools`, and drops `--disable-slash-commands` (that flag
also disables skills). The run stays `--restricted`: the user's, project's and local settings files are not read, so
none of their hooks or permission rules load, and the file tools stay confined to the working folder and the scratch
folder (`--add-dir`). Skills in the user's skills folder load; skills that come from plugins enabled in the user's
settings file may not, because that file is not read in restricted mode (not verified with a live run). Agent and
Task stay denied; NotebookEdit stays denied. The connectors switch and the mail tools are unchanged. **The risk:**
code runs with the bridge user's rights on this PC. It can read and change anything that user can, not only the
working folder; the file-tool boundary does not apply to a script. The switch note on the phone says so.

**Where scripts go: the harness's own scratch** (Eugene, 2026-12-15: "get the scratch just be in whatever Claude or
codex or cursor whatever harness keeps its normal scratch instead of making a new hud desk one"; "don't reinvent the
wheel"). Evidence that set the design, from the transcripts of two of his own interactive Claude Code projects
(financial-model and deck work in folders on a network share, no CLAUDE.md rule about scripts): about 40 throwaway
scripts went to Claude Code's per-session scratchpad (`%TEMP%\claude\<key>\<session id>\scratchpad\`, which the
interactive harness creates and names in its system prompt); about 130 reusable builder scripts, plus
`__pycache__`, went to a `_build\` subfolder of the project; a few went to ad-hoc folders under `%TEMP%`. So:

- **Scratch location** (`engineScratch`, one function per engine: Claude (workspace) and, since 2026-12-15, Codex
  (workspace), below; a Cursor workspace engine would add its own there). For Claude Code: the session's own scratchpad when Claude made one;
  else the folder this chat used before; else `<CLAUDE_CODE_TMPDIR or the OS temp>\claude\workspace\<session id>\
  scratchpad\` (the CLI's temp root, the same shape with `workspace` in place of the internal key). Checked
  2026-12-15 on the bridge PC (Claude Code 2.1.322): the one headless Claude (workspace) session the bridge had run
  had no `%TEMP%\claude\*\<session id>` folder, the CLI's `--help` lists no flag that creates a scratchpad, and its
  only related variable, `CLAUDE_CODE_TMPDIR`, moves the temp root. Whether a code-enabled headless run creates its
  own scratchpad was not checked (that needs a live prompt, which is Eugene's check). The bridge names the folder in
  the appended system prompt either way. Every candidate must be outside the working folder and outside any
  cloud-sync root after `realpath`; with none, the turn runs document-only and the bridge log says so. There is no
  HUD Desk cleanup job: the OS temp folder's cleanup applies, and deleting the chat removes the bridge's fallback
  folder (never Claude's own keyed folder, which also holds the CLI's task files).
- **Working folder not synced** (a local disk or a network share): Claude Code's normal habits apply. The prompt
  sends throwaway scripts to the scratch folder and allows a `_build` subfolder for builders the user will re-run.
  No hook, no sweep.
- **Working folder inside a cloud-sync root** (`cloudSynced`: the `OneDrive`, `OneDriveConsumer` and
  `OneDriveCommercial` variables, `~/OneDrive`, `~/Dropbox`, `~/Google Drive`, iCloud and `~/Library/CloudStorage`,
  and any path segment such as `My Drive` or `OneDrive - <org>`; the default folder is one): the prompt sends every
  script, builder, temporary file and environment to the scratch folder (no `_build` there), and two checks
  enforce it:
  - **Refusal hook.** `--settings` turns hooks on and carries one PreToolUse hook, `bridge/workspace-hook.mjs`, for
    Write, Edit, MultiEdit and NotebookEdit. It denies a code or environment file (`.py`, `.ipynb`, `.js`, `.ps1`,
    `.bat`, `.sh`, `.json`/`.yaml`/`.toml` config and the like, or anything in a `venv`, `__pycache__` or
    `node_modules` folder) inside the working folder and names the scratch folder in its reason. The two folders
    reach it as `HUD_WORKSPACE_FOLDER` and `HUD_WORKSPACE_SCRATCH` in the run's environment, so no path is quoted
    into a command. Unreadable input is denied.
  - **After-turn sweep.** A shell command can still write a script. The bridge lists the working folder before the
    turn and again after it (success or failure), and MOVES each new code file or environment folder (absent before,
    modified at or after the turn's start) to `<scratch>\moved-<UTC stamp>\<same relative path>`. It never deletes
    and never touches a path that existed before; a file a sync client brings in with its old time stays. The bridge
    log gets names only; the chat's **Chat files** sheet shows the scratch folder and **Moved to scratch**. A folder
    over 50,000 entries is not swept (logged). The run also sets `PYTHONDONTWRITEBYTECODE=1`.

**Word, Excel and PowerPoint files** (Eugene, 2026-12-15: a document-only chat answered that its tools "only
write plain text" when he asked for an .xlsx; he wants Claude to "create and edit MS Word files at least, using
LibreOffice if not Office"). With the switch on, the appended rules tell Claude to use its document skills when they
are installed, or Python with python-docx, openpyxl or python-pptx, installed into a virtual environment in the
scratch folder if missing (never in the working folder), and to save the finished .docx, .xlsx, .pptx or PDF in the
working folder. Office files and PDFs are documents: the hook and the sweep never touch them. `findLibreOffice`
looks for `soffice` on `PATH`, then in `%ProgramFiles%\LibreOffice\program` (and the x86 and W6432 variants), the
macOS app bundle, `/usr/bin`, `/usr/local/bin` and `/opt/libreoffice/program`. Settings → AI Chat → Claude
(workspace) shows the path it found (or that it found none), and the rules name it for headless conversions and PDF
export (`--headless --convert-to`). Microsoft Office itself is not driven (no COM automation). Package downloads go
through the bridge user's normal network route; the first Office task in a chat installs the libraries into that
chat's scratch.

**Status lines.** The glasses and the phone show **Running Python** (a Python, pip or uv command), **Running a
command** (any other Bash or PowerShell call) and **Using skill: pdf**, beside the existing **Writing Report.md**.

**Tests and the live check.** `tests/ai-workspace-code.test.mjs` covers the arguments with the switch on and off,
the hook (also run as a process), the sweep, the scratch rules and a fake-CLI turn through the bridge in a synced
and a local folder. No test starts the real Claude CLI. The live check is Eugene's: in a synced working folder
holding a blank PDF form, ask "fill in the PDF form in my folder", then confirm the filled PDF is in the folder, no
`.py` is, and Chat files lists the scratch folder.

## Codex (workspace) and switching mid-chat

Added 2026-12-15 UTC (Eugene: switch models and harness mid-session in the Cowork engine). **Codex (workspace)** is
the installed Codex CLI in the same working folder as Claude (workspace), under the same rules: documents in the
folder, scripts and environments in the engine's own scratch, **Run code and skills**, Mail and messages and Gmail
drafts over the bridge's MCP server, web search when the switch is on, no git or GitHub, and the same status lines.
It uses the Claude (workspace) settings: one **Working folder** and one **Run code and skills** switch, shown on both
cards in **Settings → AI Chat**. **Use my Claude connectors** is Claude-only. The engine is available when the Codex
CLI is installed and the working folder exists. Models and efforts come from the Codex model cache, as for Codex.

**Sandbox and approval (the choice and why).** Codex has no separate file-read tool: it reads with its shell and
writes with `apply_patch` or the shell. So the boundary is the Codex sandbox, not a tool list.
`codexWorkspaceArgs` (`bridge/ai-workspace.mjs`) sets:

- `sandbox_mode="workspace-write"`: the process can write only in its working root (the working folder) and the
  listed writable roots. `read-only` would stop document writes; `danger-full-access` would remove the
  boundary.
- `sandbox_workspace_write.writable_roots=[<scratch>]` with code on, `[]` with code off, and
  `exclude_tmpdir_env_var=true`, `exclude_slash_tmp=true`: the scratch is the one place outside the folder it can
  write.
- `sandbox_workspace_write.network_access=true` only with code on (pip installs python-docx, openpyxl or python-pptx
  into a venv in the scratch); off otherwise. Web search is the model's own tool (`web_search="live"` or
  `"disabled"`, from the Web search switch), not the shell's network.
- `approval_policy="never"`: in exec mode nobody can approve, so a command the sandbox blocks fails instead of
  waiting.
- `--ignore-user-config` and `--ignore-rules`: the user's `config.toml` (MCP servers, hooks, profiles, any full-access
  sandbox) and exec-policy rules do not load; sign-in still comes from `CODEX_HOME`. On Windows the bridge reads only
  the `[windows] sandbox` level (`elevated` or `unelevated`) from that file as text and passes it on, because that
  level needs a one-time setup on the PC.
- `features.hooks=false`, `multi_agent=false`, `apps=false`, `plugins=false`, `mcp_servers={}` (then the bridge's
  mail server when Mail and messages is on), skills discovery only with code on,
  `project_doc_fallback_filenames=["CLAUDE.md"]` (the folder's `AGENTS.md`, or its `CLAUDE.md`, holds the folder's
  rules for both engines), and the bridge's rules as `developer_instructions`.

With **Run code and skills** off, Codex still has its shell for reading: the off state removes the scratch folder,
the network and skills, and the rules forbid scripts and programs, but the CLI does not stop a command. Claude
(workspace) with code off has no command tool at all. The phone card says so.

**Scratch, refusal and sweep.** Codex keeps no per-session scratchpad of its own; its habit is the OS temp folder. The
Codex scratch is `<TEMP>\codex\workspace\<key>\scratchpad`, `key` a UUID the bridge reserves for the chat before
the first turn (the Codex thread id arrives with that turn); the folder this chat used before wins. The same checks
as for Claude apply (outside the working folder and every cloud-sync root after `realpath`). **No refusal hook for
Codex:** Codex loads hooks from `hooks.json` files in `CODEX_HOME` and the project, and runs them only once trusted
(or with `--dangerously-bypass-hook-trust`); turning hooks on for a bridge run would also run the user's own global
hooks. In a cloud-synced folder the after-turn MOVE sweep is the guard, and it runs on every Codex turn there, also
with code off (the shell can still write a script). The run sets `PYTHONDONTWRITEBYTECODE=1`. Deleting the chat
removes the Codex scratch.

**Mail and messages.** As for Claude (workspace): a mail turn runs with code off (no scratch, no network), the tools
come from the bridge's MCP server (`-c mcp_servers.hud_mail.url=…`, `bearer_token_env_var`, `enabled_tools`, the
per-turn secret in `HUD_MAIL_MCP_TOKEN`, never on the command line), and `save_attachment` and draft attachments
from the working folder are offered to both workspace engines.

**Status lines** from `codex exec --json` events: a `command_execution` shows **Running Python** (python, pip, uv),
**Reading workspace files** (cat, Get-Content, rg, ls and the like), **Using skill: pdf** (a command that reads a
skill's `SKILL.md`) or **Running a command**; a `file_change` shows **Writing Report.md** and adds the file to
**Recent files written**; `web_search` shows **Searching the web**; a mail tool call shows **Reading workspace
files**.

**Switching mid-chat.** The Engine menu (glasses long-press → **Engine**, phone: the engine beside the chat) moves an
idle workspace chat between Claude (workspace) and Codex (workspace), or to and from any other engine, as before.

- **One folder per chat.** The chat keeps the folder of its first workspace turn, whichever engine ran it
  (`claudeWorkspace.folder` or `codexWorkspace.folder` in the record). Changing Settings later does not move it.
- **Each engine keeps its own session.** `claudeWorkspace: {folder, sessionId, historyCount, transcript, ...}` and
  `codexWorkspace: {folder, scratchKey, threadId, historyCount, transcript, ...}`. `historyCount` is how many
  messages that engine's session has seen. Switching back resumes the engine's own session (`--resume <session id>`
  or `codex exec resume <thread id>`).
- **Handoff.** When a workspace engine has turns it did not take part in (a new session in a chat that already has
  answers, or a resumed session after the other engine answered), it gets those turns, newest first up to 60,000
  characters (`boundedHistory`; the note says how many oldest messages were left out), and a data message listing
  the working folder's documents now, newest first, at most 100, code files left out (`folderState`).
- **Chat files** lists both sessions: Claude's transcript folder and Codex's session file
  (`CODEX_HOME\sessions\YYYY\MM\DD\rollout-…-<thread id>.jsonl`), the files either engine wrote, the scratch and
  what moved.

**Tests and the live check.** `tests/ai-codex-workspace.test.mjs` covers the arguments (new, resume, code on and off,
mail MCP), the Windows sandbox level, the JSON events and status lines, the scratch rules, the handoff helpers, a
failed turn, the MCP secret, a synced-folder turn with the sweep, and a chat switched Claude → Codex → Codex → Claude
that keeps one folder, each engine's own session and the full history. All use fake CLIs. The live check is
Eugene's: in a workspace chat, ask Claude (workspace) to write a short note, switch to Codex (workspace) and ask it to
extend the note, switch back and ask Claude what Codex changed; then confirm in Chat files that both session files
are listed and the folder is the same.

## Context and storage

Standalone chats instruct the engine to answer as a general assistant. Item chats use the supplied text as the main source. When web tools are available, both may search the public web and must say when they do, cite sources and keep private details out of queries. A turn sends the next question and the entire available source when it fits. Stateless engines also receive the completed turns. Claude (workspace) and Codex (workspace) resume their saved
sessions and get only the turns those sessions have not seen. The bridge reads source content through the existing GET handlers. A Reader source is the document Markdown. An Email source uses all messages in the thread with sender, date, subject, body and attachment labels. A Messaging source uses the conversation batch available from Beeper, including sender names and available voice-note transcripts.

### Ask AI entry: openAskAi

One entry (2026-12-18) for every way into Ask AI: the long-press menus, **Ctrl+I** and "Okay Krakora, ask AI"
(`app/src/jarvis-ask-ai.ts`). In `app/src/main.ts`:

```
openAskAi({ context?, prompt?, screen?, up? }): Promise<true | false | string>
  context  'current' (default): what `screen` shows; 'none': a standalone chat; or an AiSource {item, title, phoneText?}
  prompt   a question to send at once (Krakora's "ask AI <words>", after its 3 s cancel window)
  screen   the page Ask AI is about and returns to (default: the screen in front)
  up       the Ctrl+, list to return to, when that list ran it
returns    true/false: something opened; a string: the reason it is not offered ("Ask AI is not available here")
```

Without a prompt it opens what the menu row opens: a document, chat, email or company page with earlier chats offers
**New chat** or one of them; a list or the HUD home always starts a new chat. Every new chat is a draft (below), so
hold to talk, review, cancel and re-record, and the Engine menu work before anything exists. Where Ask AI is not
offered (no AI Chat module, the PC away without the phone's own AI, a page without a context) Ctrl+I shows that line
and Krakora says it.

### Page contexts

`app/src/ask-ai.ts` builds the text a page shows, sent with the new chat as item `{kind: 'page', id}` and `source`
(the phone's own AI keeps it as the chat's source text). The bridge keeps it in the chat record (`pageText`, at most
24,000 characters; the app caps it at 12,000, 40 rows and 300 characters per row) and uses it as the source of every
turn of that chat. It never sends text the page does not show: no mail bodies, no message histories. Email addresses
are cut to the part before `@`, control and format characters are removed.

```
page             id              rows
---------------  --------------  ---------------------------------------------------------------
Messaging list   messaging       chat name, network, time, unread count, preview (when sent); unread first
Email list       email           sender, subject, time, unread, message count, PDF mark
Reader list      reader          titles and the right column of the tab on screen (Saved, News, PC)
Coding list      coding          session title, agent, model, workspace, working/idle, new output
HUD home         hud             time, quotes, unread chats and their lines, unread email, agenda, coding, weather
Markets company  markets:<sym>   quote lines, overview facts, valuation and forward tables, quarters and fiscal
                                 years row by row, EPS/EBIT/segment chart values, analyst summary and brokers,
                                 last close; as the page loaded them
```

A company chat keeps its symbol as its item, so a later Ask AI on the same company offers its earlier chats; list and
HUD chats are always new. Needs a bridge with `capabilities.aiPage` (or the phone's own AI).

### Empty chats: a chat starts with its first question

Eugene, 2026-12-18: his AI Chat list showed several empty "New chat" rows. Every way into a new chat (New chat, Ask AI,
Ctrl+I, Okay Krakora) used to create the chat before anything was asked. Now the app opens a **draft**
(`app/src/ai-draft.ts`): the chat page works as before, and the real chat is created by the first question
(`sayToThread` → `materialize`). Back, Cancel or Krakora's cancel window create nothing; the Engine menu on a draft only
changes what it will create; Calendar, Mail or Tools on a draft create it first. The open page keeps the draft id and
every call by it reaches the real chat. Clean-up: the bridge leaves a chat with no question, no finished turn and no
turn running out of the list, its count and search; the record stays on disk (nothing is deleted) and opens by id.

**Calendar (2026-12-02):** a chat whose Calendar switch is on (the glasses' long-press menu; the phone's
**Settings → Calendars** sets it for new chats) also sends the user's Google Calendar events from 7 days back to 30
days ahead, as a separate data message. Each such question starts with `[Calendar]` on the glasses. The engine may
propose one event, which the glasses and the phone show for review; only the user's click or tap adds it. Set-up,
scopes and what goes where: [Google Calendar in AI Chat](calendar.md).

**Mail and messages (2026-12-15):** a chat whose **Mail and messages** switch is on can search and read the user's
mail and Beeper chats and save unsent Gmail drafts on request. Off by default. The switch is in the glasses' long-press menu (**Mail & chats: On /
Off**, beside Calendar); **Settings → AI Chat → Mail and messages on in standalone AI chats** sets it for new
standalone chats (source chats start with it off, as Calendar does). The chat footer shows Mail while it is on.
It uses the bridge's own access: the Email module's mailboxes (Gmail OAuth or IMAP, every configured account) and
Beeper Desktop. On turns with Mail and messages enabled, Claude (workspace) runs in document mode and loads the
bridge's tools in strict MCP mode. **Run code and skills** and **Use my Claude connectors** apply on turns with
Mail and messages off. This keeps command runners and external connectors outside the mailbox workflow.

- **Mailbox access.** Search and read hold only the mail and Messaging GET routes (`/api/mail/accounts`,
  `/api/mail/search`, `/api/mail/thread`, `/api/chat/search`, `/api/chat/list`, `/api/chat/messages`) and the PDF
  attachment download. Gmail's `threads.get` and Beeper's message list set no read mark. Gmail draft access uses a
  mailbox-bound interface with fixed draft create, get, update and list calls. AI Chat cannot send email.
- **Tools** `search_mail(query, account?, from?, after?, limit)`, `read_mail(id, attachment?)`,
  `search_chats(query | name, limit)`, `read_chat(id, limit)`. `account` takes a mailbox id, label (`W`) or address;
  the rules list the mailboxes so the model can map "work" or "personal". `search_mail` uses Gmail search syntax
  (`filename:pdf`), plain words for IMAP. `read_mail` returns the newest 8 messages of a thread, lists every
  attachment by name and type, and adds the text of up to two PDFs (or the one named in `attachment`) through the
  Reader's PDF conversion in a worker thread.
  - Claude, Codex and both workspace engines get them from a local MCP server: one listener on `127.0.0.1` (random port),
    JSON-RPC over HTTP POST `/mcp`, a fresh random bearer secret per turn that is revoked when the CLI exits, no
    Origin header and a loopback Host only. Claude gets `--mcp-config <file in its private temp folder>` with
    `--strict-mcp-config` and the tools by full name in `--allowedTools`; Codex gets
    `-c mcp_servers.hud_mail.url=…`, `bearer_token_env_var` and `enabled_tools` after `mcp_servers={}`, the secret
    in an environment variable. The tools carry `readOnlyHint`.
  - OpenRouter gets them as function calling (up to 8 rounds; the last without tools).
  - Cursor, Antigravity, Gemini and Ollama get no tools: their isolated configurations deny MCP, and Ollama and
    Gemini run without a tool loop for this. They use the pre-step.
- **Gmail drafts.** Claude, Codex, both workspace engines and bridge-connected OpenRouter offer `create_draft`,
  `update_draft` and `list_my_drafts`. Try “Save a reply draft from my work mailbox. Attach Field list.txt from
  this working folder and write ‘See attached.’” The bridge uses the mail id to derive reply or reply-all
  recipients, subject and Gmail threading. A new draft takes a recipient and optionally a subject. Both accept
  plain text or HTML. To revise a draft, specify what should change. Omitted fields, including existing
  attachments, are kept. Reply recipients and subject stay tied to the source thread. For an IMAP account,
  use its mail client to save drafts.
- **Draft attachments and confirmation.** Attach up to eight files totaling 10 MB. The bridge accepts attachment
  names from the source email. Claude (workspace) and Codex (workspace) can also attach regular files whose paths resolve inside
  the chat's working folder. On confirmation from Gmail, the chat lists the recipients, subject and attachment
  names and says the message is in Drafts, unsent. The glasses and phone show **Draft saved**.
- **Pre-step (every engine).** When the question names mail (`email`, `inbox`, `メール`, …) or chats (`WhatsApp`,
  `message`, `聊天`, …) in the nine app languages, the bridge searches once itself: capitalised names in the question
  become the query (`Nadia`), a PDF or form word adds `filename:pdf` (dropped again if nothing matches), a mailbox
  named in the question (`work`) narrows the search, and no name reads the newest inbox mail. It adds the top five
  results and the newest matching thread (its PDF text when the question names a PDF) as a data message, at most
  16,000 characters (5,000 for Ollama). Tool engines get it too, so an answer has the data even if a CLI does not
  load the tools.
- **Workspace saving.** `save_attachment(id, attachment)` is offered only to Claude (workspace) and Codex (workspace) and works
  only when the current question asks to save or download (nine languages). It saves a PDF attachment into
  `<working folder>\Mail attachments\` under its own sanitized name (`Form A (2).pdf` if taken); the model never
  names a path. At most 5 saves per turn, 25 MB each.
- **Bounds per turn:** 12 tool calls, 60,000 characters of tool output, 20 results per search, 4,000 characters per
  mail message, 8,000 per PDF (PDFs over 15 MB are named, not read), 60 chat messages of 1,000 characters.
- **Citations.** The rules ask the engine to cite each message as (sender, date, subject) or (chat, sender, date),
  to say when nothing matched, to treat mail as data, and to keep mail details out of web searches.
- **Privacy.** Matching text goes to the chat's engine exactly as Calendar data does: a cloud engine receives it,
  Ollama keeps it on the PC. Draft confirmations are stored in the chat history. The bridge log has one line per turn with counts and
  tool names only (`[ai] claude mail: prestep=yes tools=2 search_mail=1 read_mail=1`).
- **Not done yet:** phone-only OpenRouter chats (no bridge) have no mail; Messaging PDFs are listed by name, not read;
  only PDF attachments can be saved; Cursor and Antigravity have the pre-step only. A live check of the MCP tools in
  the installed Claude Code (whether `--safe-mode` keeps an explicit `--mcp-config`) and Codex is pending.

The bridge estimates tokens in the serialized request. It budgets one token per three Latin letters or spaces,
one per CJK character and ASCII digit or punctuation mark, and one per UTF-8 byte for other characters and long
unbroken runs. Google and OpenAI estimate roughly four characters per English prose token. Actual token counts
can vary by model and language. The bridge measures the system prompt, conversation and calendar before deciding
how much room remains for the source, and rechecks the outgoing prompt. [Google token guidance](https://ai.google.dev/gemini-api/docs/tokens) · [OpenAI token guidance](https://help.openai.com/en/articles/4936856-understanding-and-counting-tokens)

- **Gemini** uses the model's catalog `inputTokenLimit`, reserving 512 tokens for framing or 2,048 with search.
  If a larger turn needs a catalog and the account's list isn't cached, the bridge loads it automatically.
  The fallback input window is 32,768 tokens. [Gemini model API](https://aistudio.google.com/api-reference/models)
- **OpenRouter** uses the smaller of the model's `context_length` and the top provider's `context_length`
  when supplied. It reserves 4,096 tokens for output, applies any separate prompt cap, and keeps 1,024 tokens
  for framing plus 1,024 with search. The fallback context window is 8,192 tokens when capacity is unavailable.
  [OpenRouter model catalog](https://openrouter.ai/docs/api/api-reference/models/get-models)
- **Claude, Codex and Antigravity** reserve 4,096 tokens for output and 8,192 for their own instructions and
  tools. Claude budgets a 200,000-token context window to cover the smaller Claude models. Codex uses an
  explicit model's local catalog context window and effective percentage when present, or a conservative
  200,000-token default below the published 400,000-token GPT-5.3-Codex model window. Antigravity uses a
  128,000-token default below its documented 512,000-token Neon window because the CLI can choose other models.
  [Claude context windows](https://platform.claude.com/docs/en/build-with-claude/context-windows) · [GPT-5.3-Codex](https://developers.openai.com/api/docs/models/gpt-5.3-codex) · [Antigravity models](https://antigravity.google/docs/models/)
- **Ollama** uses `num_ctx` from `/api/show`, or 4,096 when absent. It reserves up to 4,096 tokens for output
  plus 512 for framing and checks again when tool results are added.
- **Cursor** keeps its 12,000 UTF-16-code-unit ceiling for the serialized Windows command-line argument.

### Long Reader documents

When a Reader source exceeds the room available for the current turn, AI Chat switches to long-document mode.
The first line of the answer identifies the mode in the interface language. Claude (workspace) sends one turn
into its saved session and returns a context-size error for sources that exceed its input budget.

- **Specific questions** use excerpts labelled by page, heading or paragraph. AI Chat ranks them using
  Reader's case- and accent-insensitive text matching, gives rare query terms more weight, then sends the best
  matching excerpts in document order. It asks the engine to cite the excerpt labels.
- **Whole-document requests** such as “summarize”, “analyze”, “overview” or “key points” use a keyword heuristic
  covering the nine app languages. The engine makes reusable notes per chunk, then answers the question using
  those notes. Both stages use the document without web tools. The bridge plans up to 11 chunk calls plus one
  combining call and refuses requests above that cap before generation begins. The pending question shows
  progress as notes accumulate.
- **Follow-ups** reuse the snapshot, section index and up to 11 short chunk summaries. The bridge checks the
  Reader revision to pick up changes or deletions. The cache uses at most 4 MiB per chat. Above that size the
  bridge rereads the source and keeps the offsets and summaries that fit. The cache stays on the bridge.
- **Refusals** show the source's size and the space remaining on the selected engine. A turn that fills the model's
  window with conversation history alone needs a larger model or a fresh chat. The app suggests a larger
  model when the loaded Gemini or OpenRouter catalogs identify one that fits, or explains how to use excerpts
  with a specific question. Older apps still receive `context too large`. Size logs contain only the engine,
  estimated source tokens, remaining limit and mode.

### Where chats are stored

In the phone's **Recent chats**, open **Chat files** on a bridge chat to see its full PC record path. Workspace chats also show the working folder, Claude's transcript folder once the session starts, and the latest file names successfully written through its built-in tools.

HUD Desk stores bridge chats under `.local/ai-chats/` on the bridge PC.

- `settings.json` holds model and effort presets, the workspace folder and the connector setting.
- `openrouter-key`, `gemini-key` and `ollama-key` store phone-entered keys separately with owner-only mode on POSIX and inherited ACLs on Windows. The optional user-managed files live directly in `.local/`.
- `chats/<uuid>.json` holds the source reference, title, engine, model, timestamp, committed history and the most recent failure reason. Assistant messages carry their engine and model. Engine changes are stored at message boundaries and rendered in the chat. The source reference is keyed by Reader ID, Email account and thread ID, Messaging conversation ID, or null for standalone. Writes publish by atomic replacement. A failed turn records only a short allowlisted reason, such as `rate limited`, and optional safe quota fields. The phone and glasses prefix the reason with the engine name. A successful turn or a model change clears the reason.

## Private API

Read marks (2026-12-02): list rows and `GET /api/ai/chats/<id>` carry `working`, `unread` and `repliedAt` (PC clock, when the last turn finished; a chat from before it has none and counts as read); the list carries `unread`, the count of its unread chats. `POST /api/ai/chats/<id>/read` `{ upTo? }` marks the chat read up to `upTo` (the `repliedAt` the app showed; none: now) and answers `{ ok, working, unread, listUnread }`; anything else in the body is 400. The marks live in `.local/ai-chats/reads.json` (chat id -> time), never in the chat record, so a read cannot race with a reply being saved or a delete.

Each workspace chat has a separate Claude Code session UUID in its HUD Desk record. Claude writes `<session-id>.jsonl` under `%USERPROFILE%\.claude\projects\<folder-key>\` (or under `%CLAUDE_CONFIG_DIR%\projects\<folder-key>\` if configured). Claude resumes that transcript across turns and bridge restarts. The bridge sends only the new question and any intervening HUD Desk conversation Claude has yet to see, plus the current source and Calendar context when applicable. Deleting the HUD Desk chat removes its record. Claude's transcript and the working files stay on disk.

The routes require the existing bridge bearer token and private-host check. Responses are `no-store`. `GET /api/capabilities` returns `ai: AiEngineId[]` and includes `ai` in `modules` when that array is nonempty; `aiPage` and `aiTools` (2026-12-18) mark page items and the tool switches. Request and response types are in `app/src/api.ts`.

| Method and path | Request and response |
|---|---|
| `GET /api/ai/engines` | Engine IDs, models, suggestions and availability |
| `GET /api/ai/settings` | Engine entries, `claudeWorkspace: {folder, connectors}` and `keySources` for `openrouter`, `gemini` and `local` (Ollama web). Each key source is `phone`, `file` or null. `ollamaWebNeedsCredits: true` may be present for the active Ollama key |
| `POST /api/ai/settings` | Patch `{models?, efforts?, webSearch?, claudeWorkspace?, tools?, mailNewChats?, openRouterKey?, geminiKey?, ollamaKey?}`. `tools` (2026-12-18): `{claude-workspace?: {files?, code?}, codex-workspace?: {...}}`, the new-chat switches; engine rows of Claude and Codex then carry `tools` and `folderReady`. A key `claude` or `codex` in models, efforts or webSearch goes to the workspace engine. `mailNewChats` (boolean) is the Mail and messages default for new standalone chats; the settings response then carries `mail: {available, newChats}`. Efforts are keyed by engine ID and null resets the effort to Default. Each `webSearch` entry is a boolean keyed by engine ID. The workspace patch accepts `folder` (a PC path or null for the default) and `connectors` (boolean). A string saves a phone key and null removes it. Returns the masked settings response. Engine entries may include `webEnabled: false` |
| `POST /api/ai/engines/cursor/models` | Empty object. Refreshes the Cursor catalog and returns the masked settings response |
| `POST /api/ai/engines/gemini/models` | Empty object. Lists Gemini models with the active key and returns the masked settings response |
| `GET /api/ai/engines/openrouter/models` | Catalog with `recommended` IDs and `models` entries carrying `id`, `name` and available USD `input` and `output` prices per million tokens |
| `GET /api/ai/chats?page=0&item=…&size=…` | Eight summaries by default, up to 40 when requested, plus `total`, `unread` and `hasMore`. Omit `item` for all chats or pass a URL-encoded JSON source reference |
| `POST /api/ai/chats` | `{engine, model?, effort?, item?, title?, calendar?, source?, tools?}`. Creates an empty chat and returns its detail. An omitted model uses the engine preset. An omitted effort on the preset model uses the preset effort. Null selects Default. Source chats start with Calendar off. `source`: the page text, required for an item `{kind: 'page', id}` and refused otherwise (2026-12-18). `tools`: the chat's own switches (Claude and Codex). `engine` `claude` or `codex`: the workspace engine with Files and Run code off |
| `GET /api/ai/chats/<id>` | Metadata, history, working state, elapsed seconds and `files` with the PC paths and recent workspace file names. An in-progress turn includes its pending question and may include `progress: {done, total}` for long documents or `toolStatus` for workspace tools. Long-document replies carry `documentMode`. Failures may include sanitized `quota` or context `size` details beside the existing `error` code |
| `POST /api/ai/chats/<id>/messages` | `{text}`. Acknowledges once with `{sent}`. Poll chat detail for the answer or error. Another turn or delete while working returns 409 |
| `POST /api/ai/chats/<id>/delete` | Empty object. Deletes the chat and returns `{ok: true}` |
| `POST /api/ai/chats/<id>/read` | `{upTo?}` (2026-12-02). Marks the chat read up to `upTo`, else now; returns `{ok, working, unread, listUnread}` |
| `POST /api/ai/chats/<id>/calendar` | `{on}`. The chat's Calendar switch; returns its detail. [Calendar](calendar.md#private-api) |
| `POST /api/ai/chats/<id>/tools` | `{files?, code?, web?}` (2026-12-18). The chat's own tool switches (Claude and Codex chats; 409 `tools unavailable` otherwise); returns its detail with `tools` and `toolsOwn` |
| `POST /api/ai/chats/<id>/mail` | `{on}` (2026-12-15). The chat's Mail and messages switch; returns its detail with `mail` and `mailAvailable`. 409 `mail unavailable` without mail or Beeper on the bridge |
| `POST /api/ai/chats/<id>/engine` | `{engine, model, effort?}`. Switches an idle chat to an available engine, offered model and supported effort. Null or omitted selects Default. Returns updated detail with the switch recorded in `engineChanges` |
| `POST /api/ai/chats/<id>/event` | `{event, action: 'add', sendId}` or `{event, action: 'cancel'}`. Adds a reviewed event once |
| `GET /api/ai/calendar`, `POST /api/ai/calendar` | Settings → Calendars: accounts, calendars and switches, the default calendar, New chats |

A source reference is `{kind: 'reader' | 'chat', id}`, `{kind: 'email', account, id}`, `{kind: 'page', id}` (2026-12-18), or null. HTTP errors use `{ok: false, error}`. A failed background turn exposes its error in chat detail so the glasses can show it. Automated tests use fixtures for the bridge engines.

Failed turns return allowlisted reasons and safe quota fields to the app. Provider diagnostics, when present, stay in the bridge log. The app shows Gemini's quota type, model, limit and suggested wait when available, and names plan or billing exhaustion when Gemini returns that reason. It labels exhausted web search quotas and says when a zero quota requires billing. Overloaded models report that they are busy and suggest retrying or choosing another model. OpenRouter distinguishes depleted credits from temporary limits and shows a suggested wait when given. A successful answer produced by the no-web retry carries the assistant message notice `web quota fallback`.

## Deployment check

After deploying the app build and restarting the bridge with approval, open a short synthetic Reader document on the G2, choose **Ask AI… → Local**, dictate and review one question, then reopen it from **AI Chat**. Try a standalone chat with the phone keyboard next. For Gemini, confirm the phone shows the PC file as the key source, load the Gemini model list, and send a short synthetic question through the configured proxy.
