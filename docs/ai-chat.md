# AI Chat

Updated: 2026-12-02 UTC

## Glasses and phone

Row 0 cycles **Coding → Email → Messaging → Reader → AI Chat**, skipping modules the bridge does not offer. The **Messaging** rename preserves the `chat` module ID, `/api/chat/*` routes, saved network filters, and translation settings.

AI Chat appears when the bridge reports an available engine. **New chat** opens the engine picker. Local is first and selected when available. Otherwise the picker starts on **Cancel**. Each engine row identifies local use, the cloud plan, or the user's API key. A chat opens empty.

**Ask AI…** in a Reader document, Email thread, or Messaging conversation opens the engine picker immediately if the item has no chats. If it has chats, choose **New chat** or continue one of the existing chats, newest first. Double-click in a chat returns to the source reader or the AI Chat list, depending on where it opened.

AI Chat lists item and standalone chats together, newest activity first. A row has the item's title or the first question and a right column such as `[Claude|14:20]`, using the phone's time zone. **Open item** in the list's long-press menu opens the source. **Delete** asks Yes/No with No selected and deletes the AI chat only.

The chat uses the Coding reader layout. Questions start with `/` and answers with `>`. Swipe by page. The status row shows the engine, model and Thinking spinner. Hold to dictate with the bridge's Whisper, release to review and click to send. Bluetooth keyboard **r** opens the reply draft, and the phone reply box sends to the open AI chat.

Set a model per engine in the phone's **Settings → AI Chat** card. Each provider has a section with its model, web switch, and applicable catalog and key controls. Every dropdown has an **Other…** option for a custom model ID. An existing preset outside the list appears there automatically. Presets apply to new chats. Existing chats keep their original model.

Ollama lists installed models. Claude offers the Sonnet, Opus and Haiku aliases. Codex starts with **Auto (Codex chooses)** followed by models from the local Codex cache. Account access may vary. The card marks models whose latest saved outcome is a model rejection. Cursor starts with **auto** and adds the signed-in CLI catalog after **Load Cursor models**. The bridge keeps that list until restart. The CLI listing can take up to 30 seconds, so the card loads it on request. **Load Gemini models** lists the text chat models visible to the Google AI Studio key.

OpenRouter lists suggested chat models found in its public catalog. **More…** searches the full text-chat list by model name or ID. Free variants carry a **Free** label. Paid entries show the available USD input and output prices per million tokens. The bridge fetches the catalog through the configured cloud proxy without an API key and caches successful results in memory for 24 hours. If it cannot fetch the catalog, **Other…** still accepts a model ID. [OpenRouter model catalog](https://openrouter.ai/docs/api/api-reference/models/get-models).

Gemini lists eligible Gemini 4 models first, followed by the three `-latest` aliases and other available chat models. The picker excludes Gemini 1.x and 2.x, retired or rerouted IDs, previews with a stable equivalent of the same or newer version, and models dedicated to media, transcription, embeddings, robotics or computer use. Gemini `generateContent` support is required.

Gemini prices are Google's Standard text input/output rates in USD per million tokens, verified on November 30, 2026. Published increases use their effective date in UTC. The Gemini 3.1 Pro Preview rate changes above 200,000 input tokens. A floating alias shows a rate when Google's catalog explicitly identifies its priced model. The card shows paid-tier requirements and the Gemini 3+ Google Search rate of $14 per 1,000 searches after the shared monthly allowance of 5,000 on paid tiers. [Google pricing](https://aistudio.google.com/docs/pricing) · [Google model lifecycle](https://aistudio.google.com/docs/deprecations).

Each engine has a **Web search** switch in the phone card. It defaults to on and applies to the next turn, including in existing chats. Ollama shows the switch when a compatible model and web key are available. On Gemini, a grounded turn that receives HTTP 429 `RESOURCE_EXHAUSTED` retries once without Google Search. OpenRouter retries once without web search for 402 or 429 errors that identify the web plugin or credits. The retry disables the OpenRouter web plugin explicitly and drops any `:online` suffix for that request. The same configuration applies when the switch is off. A successful fallback adds a note at the start of the reply, and a failed fallback shows the plain request's reason.

Gemini web search and billing (checked 2026-11-30 on the bridge PC): a Google AI Studio key in a **Free tier** project answers plain chats, but a request with Google Search grounding gets HTTP 429 `RESOURCE_EXHAUSTED` ('You exceeded your current quota, please check your plan and billing details', with only a `google.rpc.Help` detail). Search grounding needs a project with billing set up in AI Studio (Tier 1 or higher). A Free tier project is never charged; it refuses requests over quota. With a Free tier key, turn Gemini's **Web search** switch off, or leave it on and the bridge answers without search after one refusal. [OpenRouter plugin settings](https://openrouter.ai/docs/guides/features/plugins/overview).

For Gemini, OpenRouter and Ollama web search, enter a key in the phone card or save a single line containing the key in `.local/gemini-key.txt`, `.local/openrouter-key.txt` or `.local/ollama-key.txt` on the bridge PC. A phone-entered key takes precedence. The card shows a fixed 12-dot mask and the active source. **Replace** takes a new key. **Remove key** deletes the phone-entered key and exposes any PC-file fallback. To remove a file key, delete its file on the PC. The bridge reads the file when needed. It sends neither the key nor its length to the phone. OpenRouter web search costs extra. Ollama's hosted web search requires ollama.com usage credits or a plan. On November 30, 2026, the API returned HTTP 402 for a free account with no credits. Ollama's documentation still lists a free account as the authentication requirement. [Ollama Web search documentation](https://docs.ollama.com/capabilities/web-search#authentication)

If an Ollama hosted web tool fails, the bridge retries the turn once with local inference and no web tools. The reply explains when usage credits were needed. The phone marks the active key as having no usage credits after HTTP 402. The marker lives in bridge memory and clears on a key change or successful web call.

## Engine invocation

- **Local (Ollama)** uses loopback HTTP at `127.0.0.1:11434`. `GET /api/tags` lists installed models and `POST /api/show` rejects remote aliases and checks the model's `tools` capability. A compatible model with an Ollama web API key gets only `web_search` and `web_fetch` in `POST /api/chat`. The bridge calls the hosted HTTPS API at `ollama.com/api/web_search` or `ollama.com/api/web_fetch` with the key and at most five tool calls per turn. Model inference stays on the PC. The picker says **no web** without a tool-capable model or key. Ollama 0.40.19 has signed-in experimental routes, but this integration uses the API-key route so it can apply the bridge proxy itself. Local inference, Messaging translation, and AI Readout/Labels share the GPU queue. [Ollama web search API](https://docs.ollama.com/capabilities/web-search).
- **Claude** uses `claude -p --safe-mode --tools WebSearch,WebFetch --allowedTools WebSearch,WebFetch --permission-mode dontAsk --strict-mcp-config --no-session-persistence --output-format text --model MODEL` in a private temporary working folder with the prompt on stdin.
- **Codex** runs `codex exec --sandbox read-only --ignore-user-config --ephemeral --skip-git-repo-check --color never -c 'approval_policy="never"' -c 'web_search="live"' --cd TEMP --output-last-message TEMP/answer.txt`. It adds `--model MODEL` for an explicit preset and `-c` for each of `features.shell_tool=false`, `features.shell_snapshot=false`, `features.view_image=false`, `features.multi_agent=false`, `features.apps=false`, `features.plugins=false`, `features.hooks=false`, `features.skip_host_skill_discovery=true`, `mcp_servers={}` and `project_doc_max_bytes=0`. The final arguments are `-- -` and the prompt is on stdin. Reader PDF conversion keeps web search disabled.
- **Cursor** uses `node.exe index.js` from the installed Windows Cursor Agent with `-p --output-format text --mode ask --sandbox disabled --workspace TEMP --trust --model MODEL -- PROMPT`. The Windows CLI requires allowlist mode. On macOS and Linux the bridge uses `--sandbox enabled`. All three platforms use an isolated configuration and a pre-tool hook that permit web search/fetch and deny shell, file reads and writes, and MCP. The catalog uses a separate `--list-models` call when requested. A CLI failure logs recognized wording or status from its first stderr line. Other text is redacted so prompt fragments, paths and credentials stay out of the bridge log. [Cursor run modes](https://cursor.com/docs/agent/security/run-modes).
- **OpenRouter** sends HTTPS `POST /api/v1/chat/completions` to `openrouter.ai` and authenticates with the saved bearer key. It disables prompt transforms and enables the web plugin `{id: "web"}`. A preset with the `:online` suffix uses that suffix alone. [OpenRouter web search](https://openrouter.ai/docs/guides/features/plugins/web-search).
- **Gemini** sends HTTPS `POST /v1beta/models/MODEL:generateContent` to `generativelanguage.googleapis.com` with the `x-goog-api-key` header. It requests text with only the `google_search` grounding tool. The catalog uses paginated `GET /v1beta/models` on the same host and filters for text chat models that advertise `generateContent`. Provider overload and rate limits are shown on the phone and glasses. [Google AI Studio API reference](https://aistudio.google.com/api-reference/models).

The five cloud engines and hosted Ollama web calls use Reader's proxy resolution. `reader.cloudProxy` in `bridge/config.local.json` takes precedence, then `HTTPS_PROXY`, `ALL_PROXY` or `HTTP_PROXY` in the Claude Code settings `env` block. An explicit `false` opts out of the proxy. A configured proxy must accept a TCP connection within three seconds or the bridge refuses the run. The CLI child receives uppercase and lowercase proxy variables and loopback bypass. The HTTPS API clients tunnel through that proxy. Cursor and Gemini model catalogs use that route too.

## Context and storage

Standalone chats instruct the engine to answer as a general assistant. Item chats use the supplied text as the main source. When web tools are available, both may search the public web and must say when they do, cite sources and keep private details out of queries. Every turn sends the entire available source and all completed turns plus the next question. The bridge reads source content through the existing GET handlers. A Reader chat uses the whole document Markdown. An Email chat uses all messages in the thread with sender, date, subject, body and attachment labels. A Messaging chat uses the conversation batch available from Beeper, including sender names and available voice-note transcripts.

**Calendar (2026-12-02):** a chat whose Calendar switch is on (the glasses' long-press menu; the phone's
**Settings → Calendars** sets it for new chats) also sends the user's Google Calendar events from 7 days back to 30
days ahead, as a separate data message. Each such question starts with `[Calendar]` on the glasses. The engine may
propose one event, which the glasses and the phone show for review; only the user's click or tap adds it. Set-up,
scopes and what goes where: [Google Calendar in AI Chat](calendar.md).

The bridge rejects over-budget requests and the glasses ask the user to choose a larger context window. Ollama uses the model's `num_ctx` from `/api/show`, or 4096 when absent, reserving up to 4096 tokens for output plus 512 for framing. The bridge conservatively checks UTF-8 bytes against the remaining input budget. The cloud input limits are 160,000 bytes for Claude, 96,000 each for Codex and OpenRouter, and 240,000 for Gemini or the catalog's smaller input limit minus 512. Cursor accepts up to 12,000 UTF-16 code units of serialized prompt because its public print interface takes the prompt in Windows process arguments. All turns include complete input within their budget.

Files are under `.local/ai-chats/` on the bridge PC.

- `settings.json` holds model presets.
- `openrouter-key`, `gemini-key` and `ollama-key` store phone-entered keys separately with owner-only mode on POSIX and inherited ACLs on Windows. The optional user-managed files live directly in `.local/`.
- `chats/<uuid>.json` holds the source reference, title, engine, model, timestamp, committed history and the most recent failure reason. The source reference is keyed by Reader ID, Email account and thread ID, Messaging conversation ID, or null for standalone. Writes publish by atomic replacement. A failed turn records only a short allowlisted reason, such as `rate limited`. Provider bodies, failed questions and keys are excluded from failure records and logs. The phone and glasses prefix the reason with the engine name. A successful turn clears the reason.

## Private API

The routes require the existing bridge bearer token and private-host check. Responses are `no-store`. `GET /api/capabilities` returns `ai: AiEngineId[]` and includes `ai` in `modules` when that array is nonempty. Request and response types are in `app/src/api.ts`.

| Method and path | Request and response |
|---|---|
| `GET /api/ai/engines` | Engine IDs, models, suggestions and availability |
| `GET /api/ai/settings` | Engine entries and `keySources` for `openrouter`, `gemini` and `local` (Ollama web). Each source is `phone`, `file` or null. `ollamaWebNeedsCredits: true` may be present for the active Ollama key |
| `POST /api/ai/settings` | Patch `{models?, webSearch?, openRouterKey?, geminiKey?, ollamaKey?}`. Each `webSearch` entry is a boolean keyed by engine ID. A string saves a phone key and null removes it. Returns the masked settings response. Engine entries may include `webEnabled: false` |
| `POST /api/ai/engines/cursor/models` | Empty object. Refreshes the Cursor catalog and returns the masked settings response |
| `POST /api/ai/engines/gemini/models` | Empty object. Lists Gemini models with the active key and returns the masked settings response |
| `GET /api/ai/engines/openrouter/models` | Catalog with `recommended` IDs and `models` entries carrying `id`, `name` and available USD `input` and `output` prices per million tokens |
| `GET /api/ai/chats?page=0&item=…&size=…` | Eight summaries by default, up to 40 when requested, plus `total` and `hasMore`. Omit `item` for all chats or pass a URL-encoded JSON source reference |
| `POST /api/ai/chats` | `{engine, item?, title?}`. Creates an empty chat and returns its detail |
| `GET /api/ai/chats/<id>` | Metadata, history, working state and elapsed seconds. An in-progress turn includes its pending question. A failed turn returns an allowlisted `error` plus optional sanitized `quota` details |
| `POST /api/ai/chats/<id>/messages` | `{text}`. Acknowledges once with `{sent}`. Poll chat detail for the answer or error. Another turn or delete while working returns 409 |
| `POST /api/ai/chats/<id>/delete` | Empty object. Deletes the chat and returns `{ok: true}` |
| `POST /api/ai/chats/<id>/calendar` | `{on}`. The chat's Calendar switch; returns its detail. [Calendar](calendar.md#private-api) |
| `POST /api/ai/chats/<id>/event` | `{event, action: 'add', sendId}` or `{event, action: 'cancel'}`. Adds a reviewed event once |
| `GET /api/ai/calendar`, `POST /api/ai/calendar` | Settings → Calendars: accounts, calendars and switches, the default calendar, New chats |

A source reference is `{kind: 'reader' | 'chat', id}`, `{kind: 'email', account, id}`, or null. HTTP errors use `{ok: false, error}`. A failed background turn exposes its error in chat detail so the glasses can show it. All six engines are stubbed in automated tests.

Failed turns save and log only allowlisted reasons and safe quota fields. The app shows Gemini's quota type, model, limit and suggested wait when available, and names plan or billing exhaustion when Gemini returns that reason. It labels exhausted web search quotas and says when a zero quota requires billing. Overloaded models report that they are busy and suggest retrying or choosing another model. OpenRouter distinguishes depleted credits from temporary limits and shows a suggested wait when given. The bridge discards the failed question and raw provider response. A successful answer produced by the no-web retry carries the assistant message notice `web quota fallback`.

## Deployment check

After deploying the app build and restarting the bridge with approval, open a short synthetic Reader document on the G2, choose **Ask AI… → Local**, dictate and review one question, then reopen it from **AI Chat**. Try a standalone chat with the phone keyboard next. For Gemini, confirm the phone shows the PC file as the key source, load the Gemini model list, and send a short synthetic question through the configured proxy.
