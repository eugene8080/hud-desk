# AI Chat about a Reader document, an Email thread or a Chat conversation

Status: DESIGN DRAFT, 2026-11-30 UTC (worker task_47094d61ec0f, branch eugene8080/ai-chat). No code yet:
the worker reached its usage limit after the survey below. Nothing in the app or bridge reads this file.

## Decisions (Eugene, 2026-11-30, from the brief)

1. The user picks the engine each time on a choice page: Local (Ollama), Claude, Codex, Cursor, OpenRouter;
   'local, free' or 'cloud: <provider>, your plan / your key'; cursor on Local. Model per engine is preset on
   the phone (Settings, 'AI chat' card). Only engines the bridge can run are offered.
2. Chats are stored with their item on the PC (.local/ai-chats/); 'Ask AI…' offers 'Continue: Claude, 14:20'
   rows (newest first) and 'New chat'. Not in Orca, not in the Coding list.
3. 'Ask AI…' in the long-press menu of a Reader document, an Email thread reader and a Chat reader.
4. A chat opens empty; the user asks first.

## Survey findings (facts checked 2026-11-30)

- Cloud proxy: NOT on origin/main yet. The pdf-engine worker has it uncommitted in
  C:/Users/eugen/orca/workspaces/orca-glass/pdf-engine/bridge/reader-engines.mjs, exporting
  `proxyFromUrl`, `resolveCloudProxy({ configured, settingsFile })`, `proxyEnv(proxy)`,
  `proxyReachable({ host, port })`, and `engines.cloudProxy()`. Build the AI engines on those exports.
- Node 24.15: no `proxyEnv` on http.Agent. OpenRouter through the proxy needs an HTTP CONNECT tunnel
  (node:http CONNECT, then tls.connect, then https.request with createConnection).
- Claude Code 2.1.322 help: `--tools ""` disables every built-in tool; models 'fable', 'opus', 'sonnet'
  (and 'haiku') or a full name. Use `-p --safe-mode --tools "" --permission-mode dontAsk --strict-mcp-config
  --no-session-persistence --output-format text [--model M]`, prompt on stdin, temp cwd.
- Codex 0.172.0: no models command; `$CODEX_HOME/models_cache.json` lists models (`slug`, `display_name`,
  `visibility: 'list'`). Do not expose its `identity` field. Run like reader-engines.mjs codexArgs
  (read-only sandbox, --ignore-user-config, --ephemeral, approval never, web search off) without --image.
- Cursor agent 2026.11.22: `cursor-agent.ps1` only picks the newest `versions/<YYYY.MM.DD-hash>/` and runs
  its `node.exe index.js`; run those two directly (no PowerShell). Flags: `-p --output-format text
  --mode ask --sandbox enabled --workspace <temp>`; `--trust` only for the private temp folder; never
  `--force`, `--yolo`, `--approve-mcps`. The prompt is argv only (32 KB Windows limit), so the item text
  and history go in files in the temp workspace. `--list-models` lists models (a network call: proxy).
- Ollama: GET /api/tags for models; /api/show `parameters` carries num_ctx for the ctx32k/64k/128k
  variants (else Ollama's default 4096). GPU queue: image.mjs `modelQueue()` (not exported per instance;
  expose it from createImaging). Translation (chat-translate.mjs) runs outside that queue today.
- Item text, bridge side (GET only, nothing marked read): Reader `reader.routes['GET /api/reader/doc']`
  (no mutation); Email `mail.routes['GET /api/mail/thread']` (open() does not mark read; format like the
  app's mailReaderText: From/Date/Subject, blank line, text; `[[img:N]]` -> [Image N]); Chat
  `chat.routes['GET /api/chat/messages']` (from, own, date, text, media, voice.transcript).
- Private routes: add module 'ai' to bridge/server.mjs handle() -> handlePrivate (token + private-host gate),
  errors `{ ok: false, error }` like the Reader.

## Planned app reuse

- The chat screen is the Coding reader: a Thread `{ handle: 'ai:<chatId>', agent: 'ai', title, model }` as
  `reader.coding`. app/src/api.ts maps `thread`, `history`, `activity` and `say` for `ai:` handles onto
  /api/ai/chats/<id> (activity 'working' while the bridge answers), so the status row (engine + model,
  spinner), polling, hold-to-talk (record({ thread })), 'r' (startReplyDraft) and the phone reply box
  (setReplyTarget) work unchanged. Do not call setCodingSeen or visit(module 'coding') for it.
- Pages: the text picker as in showConvertChoice (app/src/main.ts): chat list (lead rows, 'New chat',
  'Continue: …'), then the engine page (Cancel row first when no local engine).

## Planned contract

GET /api/ai/engines, GET /api/ai/settings, POST /api/ai/settings (presets, OpenRouter key set/remove),
GET /api/ai/chats?item=<kind:...>, POST /api/ai/chats, GET /api/ai/chats/<id>, POST /api/ai/chats/<id>/messages.
Store: .local/ai-chats/settings.json, .local/ai-chats/openrouter-key (mode 0600, never logged or returned),
.local/ai-chats/chats/<id>.json.

## Not done

All code, tests, the phone card, the nine-language strings, and the merge of the cloud proxy.
