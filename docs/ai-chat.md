# AI Chat

Updated: 2026-11-30 UTC

## Glasses and phone

Row 0 cycles **Coding → Email → Messaging → Reader → AI Chat**, skipping modules the bridge does not offer. The **Messaging** rename preserves the `chat` module ID, `/api/chat/*` routes, saved network filters, and translation settings.

AI Chat appears when the bridge reports an available engine. **New chat** opens the engine picker. Local is first and selected when available. Otherwise the picker starts on **Cancel**. Each engine row identifies local use, the cloud plan, or the user's API key. A chat opens empty.

**Ask AI…** in a Reader document, Email thread, or Messaging conversation opens the engine picker immediately if the item has no chats. If it has chats, choose **New chat** or continue one of the existing chats, newest first. Double-click in a chat returns to the source reader or the AI Chat list, depending on where it opened.

AI Chat lists item and standalone chats together, newest activity first. A row has the item's title or the first question and a right column such as `[Claude|14:20]`, using the phone's time zone. **Open item** in the list's long-press menu opens the source. **Delete** asks Yes/No with No selected and deletes the AI chat only.

The chat uses the Coding reader layout. Questions start with `/` and answers with `>`. Swipe by page. The status row shows the engine, model and Thinking spinner. Hold to dictate with the bridge's Whisper, release to review and click to send. Bluetooth keyboard **r** opens the reply draft, and the phone reply box sends to the open AI chat.

Set a model per engine in the phone's **Settings → AI Chat** card. A preset applies to new chats. Existing chats keep their original model. Ollama lists installed local models. Claude suggests sonnet, opus and haiku and accepts a CLI model ID. Codex suggests IDs in its local models cache. **Load Cursor models** asks the signed-in Cursor CLI for its available model IDs. OpenRouter takes a model ID. **Load Gemini models** lists the text chat models visible to the Google AI Studio key. Gemini defaults to `gemini-flash-latest` before a catalog or preset is available.

For Gemini and OpenRouter, enter a key in the phone card or save a single line containing the key in `.local/gemini-key.txt` or `.local/openrouter-key.txt` on the bridge PC. A phone-entered key takes precedence. The card identifies the active source as the phone or a PC file. **Remove key** deletes the phone-entered key. If there is a PC file, the bridge then uses that key. The bridge reads the file each time it needs the key, so replacing it takes effect on the next request.

## Engine invocation

- **Local (Ollama)** uses loopback HTTP at `127.0.0.1:11434`. `GET /api/tags` lists installed models and `POST /api/show` rejects remote aliases. `POST /api/chat` sends a complete conversation with `stream: false`, `think: false`, and no tools. Local AI Chat, Messaging translation, and AI Readout/Labels share one bridge GPU queue.
- **Claude** uses the native Claude Code CLI already located by the bridge. In a private temporary working folder it runs `claude -p --safe-mode --tools "" --permission-mode dontAsk --strict-mcp-config --no-session-persistence --output-format text --model MODEL`, with the prompt on stdin.
- **Codex** runs `codex exec --sandbox read-only --ignore-user-config --ephemeral --skip-git-repo-check --color never -c 'approval_policy="never"' -c 'web_search="disabled"' --cd TEMP --output-last-message TEMP/answer.txt --model MODEL`. It adds `-c` for each of `features.shell_tool=false`, `features.shell_snapshot=false`, `features.view_image=false`, `features.multi_agent=false`, `features.apps=false`, `features.plugins=false`, `features.hooks=false`, `features.skip_host_skill_discovery=true`, `mcp_servers={}` and `project_doc_max_bytes=0`. The final arguments are `-- -` and the prompt is on stdin.
- **Cursor** uses the installed Cursor Agent. On Windows it finds the versioned `node.exe index.js` used by the Cursor PowerShell launcher and invokes it directly. It uses `-p --output-format text --mode ask --sandbox enabled --workspace TEMP --trust --model MODEL -- PROMPT`. The private folder holds temporary Cursor config and data, denies shell, reads, writes, web fetching and MCP, and has a pre-tool denial hook. It starts a fresh session on each call. The model catalog uses a separate `--list-models` call only when requested. Cursor's local login is required. The tool guards were checked with synthetic tests and the installed CLI help. Live behavior on Windows still needs a user-run check.
- **OpenRouter** sends HTTPS `POST /api/v1/chat/completions` to `openrouter.ai`, authenticates with the saved bearer key, omits tools and disables prompt transforms. It uses TLS inside an HTTP CONNECT tunnel when a proxy is set. Provider error bodies, keys and proxy credentials are excluded from bridge logs.
- **Gemini** sends HTTPS `POST /v1beta/models/MODEL:generateContent` to `generativelanguage.googleapis.com` with the `x-goog-api-key` header. It requests text and omits tools. The catalog uses paginated `GET /v1beta/models` on the same host and filters for text chat models that advertise `generateContent`. [Google AI Studio API reference](https://aistudio.google.com/api-reference/models).

All five cloud engines use Reader's proxy resolution. `reader.cloudProxy` in `bridge/config.local.json` takes precedence, then `HTTPS_PROXY`, `ALL_PROXY` or `HTTP_PROXY` in the Claude Code settings `env` block. An explicit `false` opts out of the proxy. A configured proxy must accept a TCP connection within three seconds or the bridge refuses the run. The CLI child receives uppercase and lowercase proxy variables and loopback bypass. OpenRouter and Gemini tunnel HTTPS through the same proxy. Cursor and Gemini model catalogs use that route too.

## Context and storage

Every turn sends the entire available source and all completed turns plus the next question. The source is read when the question is asked. A Reader chat uses the whole document Markdown. An Email chat uses all messages in the thread with sender, date, subject, body and attachment labels. A Messaging chat uses the conversation batch available from Beeper, including sender names and any voice-note transcripts already available to the bridge. Standalone chats carry no source. The bridge reads source content through the existing GET handlers.

The bridge rejects over-budget requests and the glasses ask the user to choose a larger context window. Ollama uses the model's `num_ctx` from `/api/show`, or 4096 when absent, reserving up to 4096 tokens for output plus 512 for framing. The bridge conservatively checks UTF-8 bytes against the remaining input budget. The cloud input limits are 160,000 bytes for Claude, 96,000 each for Codex and OpenRouter, and 240,000 for Gemini or the catalog's smaller input limit minus 512. Cursor accepts up to 12,000 UTF-16 code units of serialized prompt because its public print interface takes the prompt in Windows process arguments. All turns include complete input within their budget.

Files are under `.local/ai-chats/` on the bridge PC.

- `settings.json` holds model presets.
- `openrouter-key` and `gemini-key` store phone-entered keys separately with owner-only mode on POSIX and inherited ACLs on Windows. The optional user-managed files live directly in `.local/`.
- `chats/<uuid>.json` holds the source reference, title, engine, model, timestamp and committed question/answer history. The ID is a UUID, and the source reference is keyed by Reader ID, Email account and thread ID, Messaging conversation ID, or null for standalone. Writes publish by atomic replacement. A pending question and a failed turn are held in memory, and completed turns survive a bridge restart.

## Private API

The routes require the existing bridge bearer token and private-host check. Responses are `no-store`. `GET /api/capabilities` returns `ai: AiEngineId[]` and includes `ai` in `modules` when that array is nonempty. Request and response types are in `app/src/api.ts`.

| Method and path | Request and response |
|---|---|
| `GET /api/ai/engines` | Engine IDs, models, suggestions and availability |
| `GET /api/ai/settings` | Engine entries and `keySources` for OpenRouter and Gemini. Each value is `phone`, `file` or null |
| `POST /api/ai/settings` | Patch `{models?, openRouterKey?, geminiKey?}`. A string saves a phone key and null removes it. Returns the masked settings response |
| `POST /api/ai/engines/cursor/models` | Empty object. Refreshes the Cursor catalog and returns the masked settings response |
| `POST /api/ai/engines/gemini/models` | Empty object. Lists Gemini models with the active key and returns the masked settings response |
| `GET /api/ai/chats?page=0&item=…` | Eight summaries per page, `total` and `hasMore`. Omit `item` for all chats. Otherwise pass a URL-encoded JSON source reference |
| `POST /api/ai/chats` | `{engine, item?, title?}`. Creates an empty chat and returns its detail |
| `GET /api/ai/chats/<id>` | Metadata, history, working state and elapsed seconds. Pending or failed turns include their question |
| `POST /api/ai/chats/<id>/messages` | `{text}`. Acknowledges once with `{sent}`. Poll chat detail for the answer or error. Another turn or delete while working returns 409 |
| `POST /api/ai/chats/<id>/delete` | Empty object. Deletes the chat and returns `{ok: true}` |

A source reference is `{kind: 'reader' | 'chat', id}`, `{kind: 'email', account, id}`, or null. HTTP errors use `{ok: false, error}`. A failed background turn exposes its error in chat detail so the glasses can show it. All six engines are stubbed in automated tests.

## Deployment check

After deploying the app build and restarting the bridge with approval, open a short synthetic Reader document on the G2, choose **Ask AI… → Local**, dictate and review one question, then reopen it from **AI Chat**. Try a standalone chat with the phone keyboard next. For Gemini, confirm the phone shows the PC file as the key source, load the Gemini model list, and send a short synthetic question through the configured proxy.
