# IRIS and OcuClaw vs HUD Desk: feature gap and pricing analysis

Generated: 2026-12-15 UTC

## Scope and sources

This research compares **IRIS** (`eveniris.com`, Even Hub `com.irispublic.assistant`, v2.1.616, by Sufi Plugins, LLC — also the maker of Navigaze) and **OcuClaw** (`ocuclaw.com`, v2.2.1, open agent client for OpenClaw and Hermes Agent) against **HUD Desk** (beta `1.0.356` / public `1.0.233`, self-hosted PC bridge + phone WebView).

Evidence inspected on 2026-12-15 UTC:
- All 25 phone screenshots captured by Eugene (`%OneDrive%\Documents Personal\HUD Desk exports\IRIS screenshots\`): Navigaze cross-promo banner (1), IRIS Even Hub listing & release notes (2–3), IRIS first-run onboarding (4), OcuClaw Jev/TypeSafe settings modal (5), OcuClaw Home "Things to try" starter sheet (6), OcuClaw Buy Me a Coffee supporter page (7–9), IRIS Pro trial/pricing/checkout disclosure (10–12), and the full IRIS Free vs Pro comparison table (13–25).
- Public product pages: [eveniris.com](https://www.eveniris.com/), [eveniris.com/discover](https://www.eveniris.com/discover), [eveniris.com/chesly](https://www.eveniris.com/chesly), [ocuclaw.com](https://ocuclaw.com/), [ocuclaw.com/features](https://ocuclaw.com/features), and [ocuclaw.com/timeline](https://ocuclaw.com/timeline).
- HUD Desk documentation and source inventory: [README](../README.md), [store/features.md](../store/features.md), [ai-chat.md](ai-chat.md), [wake-word.md](wake-word.md), [even-agent.md](even-agent.md), [session-list.md](session-list.md), [reader.md](reader.md), [markets.md](markets.md), [no-pc.md](no-pc.md), [even-ai-agent-and-chesly.md](even-ai-agent-and-chesly.md), [premium-styles-research.md](premium-styles-research.md), and [cloud-plan.md](cloud-plan.md).

Where behaviour is inferred from UI screens or public summaries rather than verified live, it is explicitly marked as **Inference**. No images or full copy from other apps are copied into this repository.

---

## Executive summary

The three apps occupy distinct lanes on Even Realities G2:
- **IRIS** is a zero-PC, cloud-backed **personal & meeting assistant** built around always-on listening, real-time conversational cues, post-meeting memory/summaries, bidirectional ChatGPT/Claude sync, and a wide suite of SaaS connectors.
- **OcuClaw** is an **agent-native wearable client** for self-hosted OpenClaw and Hermes Agent instances, differentiated by dynamic agent-generated interfaces (**LiveUI V2** and vibe-coded mini-app cards), silent ring typing, multi-agent Kanban/Bot Screen control, and playful animated UX (**Speck**).
- **HUD Desk** is a **multi-module productivity workstation** ("your whole desk on G2") that already leads both competitors in dense typography (15+ pixel fonts with CJK/Hangul), multi-style procedural HUD watch faces (9 styles + Sodium Haze head-motion wings), native Gmail/IMAP triage, local Beeper messaging with Cantonese voice-note transcription, long-form Reader (News, PDFs, EPUBs, offline cache), Markets (watchlist, intraday charts, fundamentals), multi-engine AI Chat (8 engines), and full Bluetooth keyboard support.

HUD Desk's biggest gaps relative to IRIS and OcuClaw are not core modules — they are **(1) hands-free entry outside the app** (full "Hey Even" assistant beyond our read-only pilot), **(2) voice-free ring input** (Silent Input when no Bluetooth keyboard is handy), **(3) proactive/situational intelligence** (Modes, saved prompts, morning/pre-meeting briefings, to-dos), **(4) personal knowledge & AI chat bridges** (MCP + ChatGPT/Claude sync), and **(5) zero-friction onboarding & optional no-PC voice**.

---

## 1. Feature-by-feature comparison

Status key: **Have** (shipped and functional) · **Partial** (limited scope, pilot, or indirect via another layer) · **Missing** (not built).

### 1.1 Assistant and voice

| Capability | IRIS | OcuClaw | HUD Desk | Notes |
| --- | --- | --- | --- | --- |
| Push-to-talk dictation & voice replies | **Have** | **Have** | **Have** | HUD Desk uses hold-to-talk with review-before-send (local Whisper or cloud STT). |
| Zero-key on-phone STT (no PC, no API key) | **Partial** | **Have** | **Missing** | OcuClaw bundles on-device STT on Android/iOS; IRIS includes hosted STT on Pro and an offline captions model on Free. HUD Desk requires PC Whisper or user's OpenRouter/Gemini key. |
| In-app wake-word hands-free navigation | **Missing** | **Missing** | **Have** | HUD Desk ships "Hey Jarvis" (PC-side OpenWakeWord, numbered targets, follow-up window). |
| Native `"Hey Even"` Custom Agent integration | **Have** (Pro) | **Have** | **Partial** | IRIS Pro captures to-dos/reminders/calendar and reads/replies via Chesly (no PC); OcuClaw routes into active/persistent/new agent sessions; HUD Desk has a private read-only English pilot on PC for Beeper & Gmail only. |
| Spoken replies on phone / headphones (TTS) | **Have** (Pro beta) | **Have** | **Missing** | IRIS has "IRIS speaks" (beta); OcuClaw has 37 on-phone voices + live voice calls on OpenClaw. |
| Silent ring typing (no voice, no BT keyboard) | **Have** (Pro) | **Have** | **Missing** | Three-way swipe/tap predictive typing on the R1 ring (created by OcuClaw, licensed by IRIS). HUD Desk relies on a Bluetooth keyboard or phone input. |
| Multi-engine / multi-model AI Chat | **Partial** | **Have** | **Have** | HUD Desk supports 8 engines (Ollama, Claude, Codex, Cursor, OpenRouter PC & phone, Antigravity, Gemini) with per-chat switching, reasoning effort, and web search. |

### 1.2 Modes and live cues

| Capability | IRIS | OcuClaw | HUD Desk | Notes |
| --- | --- | --- | --- | --- |
| Live ambient room captions (unsaved) | **Have** (Free) | **Missing** | **Missing** | IRIS includes unsaved live captions with speaker labels and auto-clear on every plan. |
| Real-time conversational cues, answers & fact-checks | **Have** | **Missing** | **Missing** | IRIS's flagship loop: listens to meetings/calls and surfaces answers, jargon definitions, and name cards on the lens. |
| Situational Modes (prompt profiles, doc attachments, privacy flags) | **Have** | **Partial** | **Missing** | IRIS has per-situation Modes (5 docs/mode; Pro adds natural-language mode creation, "Don't keep conversations", and isolated memory). OcuClaw has Saved Prompts (up to 30) and Skills. |
| Computer-call dual-side audio & desktop live cues | **Have** (Pro) | **Missing** | **Missing** | IRIS captures Chrome/Edge tab audio (Meet/Zoom/Teams web) plus a Windows Store "Live Cues" app for desktop call audio. |
| Meeting recording, speaker voiceprints & templated summaries | **Have** | **Missing** | **Missing** | IRIS offers 2 summary templates on Free, 19+ custom templates, audio playback, speaker fix-up, and PDF/Word export on Pro. |
| People memory & automatic pre-meeting briefs | **Have** (Pro briefs) | **Partial** | **Missing** | IRIS builds per-person dossiers and pushes pre-meeting cards 10 min before calendar events; OcuClaw exposes agent memory via a 3D Star Map. |
| Live ambient speech translation on lens | **Have** (Pro beta) | **Missing** | **Partial** | IRIS translates live speech across 40+ languages; HUD Desk translates Messaging text and voice notes (9 languages via local Ollama), not ambient room speech. |
| Slides, voice-following teleprompter & audience Q&A | **Have** (Pro) | **Missing** | **Missing** | IRIS links Google Slides/Canva/PowerPoint, runs a voice-paced teleprompter, and hosts QR-joined audience Q&A queues. |
| Snap phone photo / desktop screenshot to AI on lens | **Have** (Pro) | **Have** | **Partial** | HUD Desk has AI Readout & AI Labels for pictures already inside Email/Messaging/Coding, but no phone camera snap-to-ask or desktop screenshot push. |

### 1.3 Chat sync from ChatGPT / Claude via Chrome & MCP

| Capability | IRIS | OcuClaw | HUD Desk | Notes |
| --- | --- | --- | --- | --- |
| Chrome extension auto-sync of ChatGPT & Claude chats, Projects & files | **Have** (Pro) | **Missing** | **Missing** | IRIS Pro syncs chats, Projects, project files, and memories from signed-in Chrome tabs every 6 hours into its knowledge base and can convert a Project into a Mode. HUD Desk's Chrome extension currently clips web articles only. |
| Bidirectional MCP ("Ask ChatGPT / Claude about your glasses data") | **Have** (Pro) | **Partial** | **Missing** | IRIS exposes `iris.eveniris.com/mcp` for ChatGPT (`@iris`) and Claude web/desktop/mobile to query sessions, people, and to-dos and send scripts/chats back. OcuClaw consumes MCP tools on the host rather than exposing a cloud MCP to ChatGPT/Claude web. |

### 1.4 Connectors: Obsidian, Google Drive, calendar, to-do & ecosystem

| Capability | IRIS | OcuClaw | HUD Desk | Notes |
| --- | --- | --- | --- | --- |
| Obsidian vault sync (read & write) | **Have** (Pro) | **Partial** | **Partial** | IRIS syncs vaults via REST, GitHub, WebDAV, or local and writes session notes; HUD Desk's Reader PC Library can browse a local Obsidian folder read-only as Markdown; OcuClaw relies on host agent tools. |
| Google Drive & OneDrive integration | **Have** | **Partial** | **Partial** | IRIS exports Google Docs (Free & Pro in table) and OneDrive Word files (Pro) plus indexes spreadsheets/PDFs ("Your files"); HUD Desk browses local OneDrive/Google Drive/Dropbox sync folders read-only via PC Library. |
| Calendar (Google + Outlook/M365) & glasses calendar UI | **Have** (Pro) | **Partial** | **Partial** | IRIS supports Google + Outlook/M365 with Day/Week/Month views on the glasses; HUD Desk connects Google Calendar in AI Chat and HUD next-meeting slots (PC OAuth), with no Outlook or dedicated glasses calendar view. |
| To-dos & timed reminders (Google Tasks / Todoist two-way) | **Have** (Pro) | **Partial** | **Missing** | IRIS has native categorized to-dos, two-way Google Tasks/Todoist sync, and timed reminders; OcuClaw has Saved Tasks/checklists and Scheduled Tasks. |
| Bookmarks / read-later sync (Raindrop, Karakeep) | **Have** | **Partial** | **Partial** | IRIS searches Raindrop (Free) and Karakeep (Pro) read-only; HUD Desk has its own Reader Clipped inbox, Android share sheet, Chrome extension, and RSS/News feeds. |
| Smart home & vehicle control (Home Assistant, Tesla/Tessie) | **Have** (Pro) | **Partial** | **Missing** | IRIS supports voice control with confirmation for locks/doors/start; OcuClaw can reach these via host agent skills/MCP. |
| Personal memory store & cloud backup (Hindsight, Cloud backup) | **Have** (Pro backup) | **Partial** | **Missing** | IRIS has an editable "What I know about you" page (Free) plus Hindsight export and Cloud backup (Pro). HUD Desk stores state locally on PC and phone IndexedDB. |

### 1.5 Own agent, coding & automation

| Capability | IRIS | OcuClaw | HUD Desk | Notes |
| --- | --- | --- | --- | --- |
| Connect own AI agent / coding agents | **Have** (Pro) | **Have** | **Have** | IRIS Pro connects Hermes, OpenClaw, or any OpenAI-compatible model; OcuClaw deeply integrates OpenClaw & Hermes; HUD Desk Coding covers Orca panes/chats, Claude Code, Codex, Cursor, OpenCode, Pi, OpenClaude, and Hermes. |
| Agent pushes dynamic UI / mini-apps / games to lens | **Partial** (Pro) | **Have** | **Missing** | OcuClaw's LiveUI V2 streams interactive lists/tables/charts/tabs and lets agents vibe-code, self-test, and save persistent mini-app cards/games; IRIS Pro has "Agent writes to lens" for text/cards. |
| Tool / exec approval prompts on lens | **Have** (Pro) | **Have** | **Partial** | OcuClaw shows plain-English exec approval cards with risk labels (Allow Once/Always/Deny) and cross-app waiting prompts; IRIS Pro has "Approve on lens"; HUD Desk handles numbered Coding choices and draft-send reviews, not general exec-approval queues. |
| Multi-agent Kanban board & remote Bot Screen | **Missing** | **Have** | **Partial** | OcuClaw has a Hermes Kanban board and live Bot Screen with head-pointer or Jev voice-aim takeover; HUD Desk has multi-workspace Coding lists sorted by Agent Activity, no Kanban or screen view. |
| Scheduled briefings & recurring agent tasks | **Have** (Pro) | **Have** | **Missing** | OcuClaw has Scheduled Tasks/Blueprints feeding cards with auto-repair; IRIS has automatic morning and pre-meeting briefs. |
| One-tap saved terminal commands / agent skills menu | **Have** (Pro) | **Have** | **Partial** | IRIS Pro has saved one-tap Terminal buttons; OcuClaw has a glasses Skills picker; HUD Desk exposes Coding `/` slash commands on Bluetooth keyboard only. |

### 1.6 Messaging and email

| Capability | IRIS | OcuClaw | HUD Desk | Notes |
| --- | --- | --- | --- | --- |
| Unified messaging read & voice reply | **Have** (Pro + Chesly) | **Partial** | **Have** | IRIS Pro uses Chesly (separate paid plan) for hands-free catch-up & confirmed voice replies with no PC; HUD Desk uses local Beeper Desktop (full lists, photos, links to Reader, Cantonese voice-note STT, Ollama translation, voice/KB replies; needs PC). |
| Email triage, search, compose & reply | **Partial** (Pro + Chesly) | **Partial** | **Have** | HUD Desk has full Gmail/IMAP multi-account inbox, labels, voice/KB search, compose/reply/reply-all/forward, archive/delete/star/undo, newsletter images, and PDF handoff. IRIS Pro + Chesly supports read, digest, and voice reply-all. |
| No-PC messaging & email option | **Have** (Pro + Chesly) | **Partial** | **Missing** | Evaluated in [even-ai-agent-and-chesly.md](even-ai-agent-and-chesly.md); deferred pending vendor terms and Even §4.2 clarification. |

### 1.7 Glasses UI, HUD, reading, markets & animation

| Capability | IRIS | OcuClaw | HUD Desk | Notes |
| --- | --- | --- | --- | --- |
| Customizable always-ready HUD watch faces | **Partial** (Pro beta) | **Partial** | **Have** | HUD Desk has 9 procedural HUD styles, 19–21 swappable complications, Day/Night/Extra dimming 1–14, and clear optical centre. IRIS has a simpler Pro "Lens hub" tile launcher. |
| Head-motion / IMU glasses features | **Missing** | **Have** | **Have** | HUD Desk has Sodium Haze artificial-horizon pitch + full-circle roll wings with 9-step calibration; OcuClaw uses head tilt for Speck, 3D model rotation, and Bot Screen pointer. |
| Expressive animations & live presence | **Partial** | **Have** | **Have** | OcuClaw has Speck (Alive engine), gliding LiveUI gauges, and CRT/Glitch transitions; HUD Desk has Wireframe Resolve boot animation, spinning Frosted Iris Jarvis, and Smoked Twin ~8 fps fast band. |
| Long-form Reader (News, PDFs, EPUBs, offline cache, custom pixel fonts) | **Partial** | **Partial** | **Have** | HUD Desk's core advantage: 15+ pixel fonts with CJK/Hangul, fitted Markdown tables, News feeds, Marker/AI PDF conversion, EPUBs, offline phone cache, and AI Labels on charts. |
| Financial Markets (watchlist, intraday charts, fundamentals) | **Missing** | **Missing** | **Have** | Unique to HUD Desk (Bloomberg via PC, or Twelve Data / FMP directly from phone with no PC). |
| Bluetooth keyboard workstation shortcuts & pocket Black screen | **Missing** | **Missing** | **Have** | Unique to HUD Desk (VS Code & Gmail keys, wake lock, OLED pocket Black screen). |
| Video playback & interactive 3D model viewer on lens | **Missing** | **Have** | **Missing** | OcuClaw v2.2 plays YouTube/X/Instagram video (audio on phone, subtitles on lens) and rotates 3D models via head/phone. |

### 1.8 Pricing, onboarding and settings

| Capability | IRIS | OcuClaw | HUD Desk | Notes |
| --- | --- | --- | --- | --- |
| Zero-setup trial before keys/pairing | **Have** (3 sessions) | **Partial** (tour) | **Partial** (Demo) | IRIS gives 3 full live sessions with hosted AI before requiring keys or payment; HUD Desk has offline Demo mode with invented data. |
| Guided first-run onboarding & "Things to try" starters | **Have** | **Have** | **Partial** | IRIS shows a simulated lens preview + 3-step guide + built-in self-manual; OcuClaw has a welcome tour, 6 one-tap starter prompts, 6-digit pairing code, and per-setting help popups. |
| Live interactive phone preview mirroring ring gestures | **Missing** | **Partial** | **Have** | HUD Desk's "On your glasses" canvas mirrors tap, double-tap, hold, and swipes with visual feedback. |
| Multi-language UI | **Partial** (EN UI) | **Partial** (5 langs) | **Have** (9 langs) | HUD Desk covers all 9 Even Hub languages across phone and glasses (agent-translated pending native review). |
| Paid tier / monetization active | **Have** ($14.99/mo) | **Have** (~$14/mo tip) | **Missing** | Researched in [premium-styles-research.md](premium-styles-research.md) and [cloud-plan.md](cloud-plan.md). |

---

## 2. Deep dive on every gap HUD Desk lacks

### Deep dive A: IRIS Pro "Your tools" — Chrome sync of ChatGPT & Claude + bidirectional MCP

- **What it is:** A two-way bridge between desktop AI workspaces and the glasses. In one direction, a Chrome/Edge extension automatically syncs the user's ChatGPT and Claude chats, Projects, project files, and memories into IRIS's searchable knowledge base (every 6 hours or when opening `chatgpt.com`/`claude.ai`), and lets a synced Project become an IRIS Mode. In the other direction, IRIS hosts an authenticated MCP server (`iris.eveniris.com/mcp`) so ChatGPT (`@iris`) and Claude (web, desktop, and mobile) can query IRIS's stored conversations, people, and to-dos — and push formatted scripts or chats back to the glasses.
- **How IRIS appears to do it:** Observed from Screenshot #2, Screenshots #23–24, and `eveniris.com/discover`: setup requires installing the IRIS Chrome extension while signed in to ChatGPT/Claude and toggling which items to sync; outbound access uses standard MCP over HTTPS with OAuth + the user's IRIS licence key. **Inference:** Because neither OpenAI nor Anthropic offers a consumer REST API for personal web chat histories or Projects, the extension almost certainly reads the signed-in browser session (internal web API calls or DOM scraping using existing browser cookies), filters selected items, and pushes normalized text/files to IRIS's cloud backend for semantic/keyword indexing.
- **How HUD Desk could do it with our architecture:**
  - *Inbound (Chrome → HUD Desk):* HUD Desk **already ships a sideloaded desktop Chrome extension** (`extension/`, v1.0.17) that polls authenticated jobs from the PC bridge inside the user's signed-in Chrome profiles (`docs/reader.md`). We can add an opt-in "Sync AI chats" feature to `extension/` that captures selected ChatGPT/Claude conversations and project notes locally and posts them to a private bridge store (`.local/knowledge/`), indexed with the same excerpt ranker already built for long Reader documents (`bridge/ai-chat.mjs`). Everything stays on the user's PC with zero cloud exposure.
  - *Outbound (HUD Desk → Claude / Codex / ChatGPT):* Add a **local MCP server** backed by the PC bridge (`bridge/mcp.mjs`, stdio + local HTTP) exposing read-only tools for HUD Desk's own crown jewels — recent Beeper messages, Gmail threads, Reader documents/News, Coding session summaries, and Google Calendar. Claude Desktop, Claude Code, Codex, and Cursor on the user's PC connect immediately with zero hosted server, and users who want remote ChatGPT/Claude web access later can bridge it via Tailscale or a future Cloud tier.
- **Effort & value:** Local HUD Desk MCP server: **S** / **High**; Chrome ChatGPT/Claude sync via `extension/`: **M** (ongoing DOM/endpoint maintenance risk) / **High**.

### Deep dive B: Situational Modes, live conversational cues, captions & meeting memory

- **What it is:** Continuous listening during live in-person meetings or computer calls (Meet/Zoom/Teams) that puts real-time captions, short answers, web fact-checks, and entity name cards on the lens, governed by switchable **Modes** (custom system prompt + up to 5 reference docs + cue filters + "Don't keep" / isolated-memory privacy toggles), followed by speaker-tagged transcripts, templated summaries, action items, and per-person dossiers.
- **How IRIS appears to do it:** Observed from Screenshots #3–4, #14–21, and `eveniris.com/discover`: users pick a Mode on Home, start listening (or attach Chrome tab audio / Windows Live Cues app), see captions at the bottom and brief answers at the top (Screenshot #4), and review summaries/memories afterward. **Inference:** A streaming speech-to-text pipeline feeds a rolling transcript buffer to a fast low-latency LLM every few seconds; a lightweight trigger decides whether a question, jargon term, or person was mentioned, optionally calls web search (Tavily/SearXNG on Free, bundled on Pro), and pushes a concise 2–3 line cue card to the lens while accumulating a post-session summary job.
- **How HUD Desk could do it with our architecture:** Split into two independent stages:
  1. **AI Chat Modes & Saved Prompts (without continuous listening):** Add reusable Mode presets to `bridge/ai-chat.mjs` and phone Settings — name, system prompt, optional attached Reader/Obsidian docs, Web Search and Calendar toggles, and an "Ephemeral (don't save)" switch — selectable from a single glasses picker or one-tap quick action. Works across all 8 AI engines and OpenRouter (phone). **Effort: S · Value: High.**
  2. **Meeting Companion / Live Cues module:** Reuse the authenticated 16 kHz PCM stream HUD Desk already sends from G2 to the PC bridge (`bridge/wake-word.mjs`), add continuous chunked transcription (local GPU Whisper/FunASR or cloud streaming STT) + optional Windows loopback audio capture on the PC bridge (which covers native Zoom/Teams desktop apps that IRIS's Chrome extension misses), run a fast cue trigger on local Ollama or Gemini Flash Lite, and save finished transcripts/summaries straight into HUD Desk Reader or an Obsidian folder. *Product caveat:* Even's built-in **Conversate** already covers free basic captions/cues, and continuous G2 mic streaming has a meaningful battery penalty (measurable via HUD Desk's existing Battery Log). **Effort: L · Value: Medium–High** (high for meeting-heavy wearers; lower urgency than assistant/input gaps while Conversate exists).

### Deep dive C: Full `"Hey Even"` Custom Agent integration

- **What it is:** Making the app the glasses' native `"Hey Even"` voice assistant even when the plugin is closed. IRIS Pro uses `"Hey Even"` for quick capture (to-dos, notes, timed reminders, calendar events), answering from memory, and reading/replying to messages & email via Chesly with spoken confirmation. OcuClaw routes `"Hey Even"` directly into the user's active, persistent, or new OpenClaw/Hermes session and can read answers aloud on the phone.
- **How IRIS and OcuClaw appear to do it:** Observed from Screenshots #2, #22, `eveniris.com/chesly`, `ocuclaw.com/timeline`, and verified against Even's Custom Agent wire contract in [even-ai-agent-and-chesly.md](even-ai-agent-and-chesly.md): Even's native app sends stateless `POST /v1/chat/completions` requests with a bearer token and returns `choices[0].message.content`. **Inference:** Both apps maintain server/host-side conversation state keyed by the bearer token so follow-up turns ("yes, send it", "and from Sam?") resolve cleanly inside Even's ~25–30 s response budget; IRIS maps `"reply to this"` to the latest incoming Chesly message because Even's webhook payload does not carry a notification ID.
- **How HUD Desk could do it with our architecture:** HUD Desk **already ships a private read-only pilot** (`bridge/even-agent.mjs`, beta `1.0.351`) over Tailscale HTTPS with revocable hashed tokens (`npm run even-agent:key`). Today it only matches fixed English regexes for Beeper unread summaries and Gmail subjects. Upgrading `bridge/even-agent.mjs` to use a fast configured AI Chat engine (Ollama / Flash Lite / Haiku) with strictly allowlisted, bounded tools unlocks every HUD Desk module while the app is closed:
  - Read: Beeper catch-up, Gmail search, Google Calendar agenda, Markets quote check, Coding status ("which agent needs me?"), Reader/knowledge Q&A, and general AI Chat.
  - Write (strictly confirmed two-turn draft with recipient/body echo, expiry, and atomic idempotency per [even-ai-agent-and-chesly.md](even-ai-agent-and-chesly.md)): Beeper/Gmail replies, Google Calendar event creation, and quick to-do/note capture.
- **Effort & value:** **M** (cross-module read + LLM routing is **S–M**; safe confirmed writes add **S–M**) · **Very High** (works with HUD Desk closed and avoids Hey Jarvis's 32 kB/s continuous audio battery drain).

### Other gaps HUD Desk lacks

| Gap | What it is | How IRIS / OcuClaw appear to do it | How HUD Desk could do it | Effort | Value |
| --- | --- | --- | --- | --- | --- |
| **Silent ring typing** ("Silent Input" / "Type on the ring") | Compose queries or replies silently with 3-way swipe/tap on the R1 ring (Up = A–I, Tap = J–R, Down = S–Z) with contextual word ranking and review-before-send. | OcuClaw built a compact local n-gram/word model on the phone + optional TypeSafe **Jev** API (~$0.00006/msg) for next-word ranking and whole-reply suggestions; IRIS licensed OcuClaw's Silent Input for Pro (`eveniris.com/discover`). | Implement a 100% phone-local 3-way T9-style predictive word picker using public CC0/CC-BY frequency lists (no cloud key needed) + optional fast-LLM reply suggestions from the open chat/email thread, wired into Coding, Messaging, Email, and AI Chat drafts. | **M** | **High** |
| **Scheduled briefings, reminders & to-dos** | Automatic morning brief (calendar, priorities, unread digest), pre-meeting cards, timed reminders, and voice/ring-managed to-dos synced to Google Tasks or Todoist. | IRIS Pro runs cloud schedules + two-way Google Tasks/Todoist sync + email fallback when glasses are closed; OcuClaw runs host-side Scheduled Tasks/Blueprints feeding LiveUI cards. | Add a bridge scheduler (`bridge/briefing.mjs`) that compiles a morning & pre-meeting brief from data HUD Desk *already fetches* (Google Calendar, Email, Beeper, Markets, Weather, News), plus a lightweight To-dos module/slot synced to local Markdown or Google Tasks/Todoist APIs. | **M** | **High** |
| **Zero-key on-phone STT & optional phone TTS ("Read aloud")** | Voice input without a PC or paid STT API key, plus optional spoken playback of replies on the phone or Bluetooth earbuds. | OcuClaw downloads an on-device STT model on Android/iOS (using Android GPU when available) and uses 37 on-phone TTS voices; IRIS Pro hosts STT/TTS in its cloud. | **TTS:** Add an opt-in "Read replies aloud" toggle using browser `speechSynthesis` (or local PC/OpenRouter TTS) — **S**. **On-phone STT:** Bundle or lazy-download a small quantized Whisper WebGPU/WASM model in phone IndexedDB as a no-PC fallback — **M–L** (needs Android/iOS WebView memory QA). | **S** (TTS) / **M–L** (on-phone STT) | **Medium–High** |
| **Dedicated glasses Calendar screen & Outlook/M365 support** | Day, Week, and Month views rendered directly on G2, plus read-only Outlook/Microsoft 365 work calendar support. | IRIS Pro renders Day/Week/Month layouts on the lens and connects Outlook via Microsoft OAuth alongside Google Calendar. | HUD Desk already fetches Google Calendar events on the bridge (`docs/ai-chat.md`). Add a compact glasses Calendar view (reachable from the HUD clock/next-meeting slot or module strip) and optional Microsoft Graph / ICS feed reader on the bridge. | **S–M** | **Medium–High** |
| **Structured Coding approval cards & Kanban / agent board** | Plain-English exec approval cards (Allow Once / Allow Always / Deny) with risk badges, cross-app "waiting on you" interrupts, and multi-agent Kanban lanes. | OcuClaw integrates natively with OpenClaw/Hermes approval webhooks and Hermes Kanban lanes, plus a live Bot Screen with head-pointer or Jev voice-click takeover. | HUD Desk Coding already reads Orca worktree states (`needsYouAt`) and numbered choices. Extend `bridge/orca.mjs` + Coding UI with explicit approval action cards (approve/deny with plain summary) and an optional "Needs you" board filter across Orca/Hermes tasks. Skip Bot Screen takeover unless Orca exposes a clean frame stream. | **M** | **High** (for Coding users) |
| **Dynamic agent-generated UIs (LiveUI & vibe-coded mini-app cards)** | Agent outputs structured interactive lists, sortable tables, checklists, charts, or persistent small apps/games rendered on G2 and saved to a Library. | OcuClaw defines a JSON/component LiveUI schema streamed from OpenClaw/Hermes, with optional TypeSafe Jev pre-routing to skip extra LLM turns and self-testing card generation. **Inference:** The phone renders a sandboxed declarative widget tree onto G2 SDK containers. | Rather than a full game-builder runtime, add a small set of **structured AI Chat reply blocks** (interactive checklist, table, or multi-choice card) so AI Chat and Coding agents can return tappable lists/checklists inside existing screens. | **M** (structured blocks) / **L** (full card apps) | **Medium** |
| **Obsidian write-back, Raindrop/Karakeep & smart home/car connectors** | Full Obsidian vault search + note creation; Raindrop/Karakeep bookmark search; Home Assistant and Tesla/Tessie voice control. | IRIS Pro connects Obsidian (REST/GitHub/WebDAV/local), Karakeep, Home Assistant (long-lived token), and Tessie (API token) with confirmation prompts for locks/doors/start. | **Obsidian:** Extend Reader PC Library with optional vault-wide search + "Save AI answer/summary to vault" write-back on the PC bridge (**S**). **Home Assistant:** Simple optional bridge tool for AI Chat / Hey Even with mandatory confirmation (**S**). **Raindrop/Karakeep/Tesla:** Low incremental reach vs Reader/News; add only on user demand (**S** each). | **S** each | **Medium** (Obsidian, HA) / **Low** (Tesla) |
| **Guided onboarding, "Things to try" starters & built-in self-help** | First-launch visual lens preview, 3-step quick start, one-tap demo prompts that immediately demonstrate value on the glasses, 6-digit pairing code, and an "ask about the app" manual. | IRIS shows a simulated green lens screen, "Your first five minutes", 3 free full sessions, and an embedded manual ("She knows herself"); OcuClaw shows a welcome tour, 6 starter prompts (Screenshot #6), per-setting help popups, and a 6-digit pairing code. | Add a compact first-run card in Demo / unpaired mode with 4–5 one-tap "Try on glasses" actions (switch HUD style, open sample Market chart, open sample Reader PDF, run sample Ask AI) + contextual help icons on complex Settings cards + a local FAQ prompt in AI Chat. | **S** | **High** |
| **No-PC Messaging & Email (Chesly)** | Read and reply to WhatsApp/Signal/Telegram/email without a PC bridge. | IRIS Pro accepts a user's Chesly Full Access key (separate $20+/mo Chesly Starter+ plan, 20% off with code `IRIS`). | Already analysed in [even-ai-agent-and-chesly.md](even-ai-agent-and-chesly.md): keep deferred until Chesly confirms public-client OAuth/CORS/redistribution terms and Even clarifies §4.2 on messaging bearer keys. | **M–L** | **Medium** (double-subscription friction) |
| **Video playback, 3D model viewer & Presentation/Teleprompter/Q&A** | Stream YouTube/X video on lens (phone audio), rotate Thingiverse/Sketchfab 3D models by head, or run slide notes / voice teleprompter / QR audience Q&A. | OcuClaw v2.2 converts video frames/3D meshes to G2 monochrome tiles on host/phone; IRIS Pro links Google Slides/Canva/PowerPoint and hosts `eveniris.com/join` Q&A rooms. | Outside HUD Desk's core desk-workstation focus; a lightweight Reader "Teleprompter / auto-scroll" mode is **S–M** if requested, while video streaming and 3D viewers are **L** with low daily utility. | **M–L** | **Low–Medium** |

---

## 3. Pricing and Pro gating reference for HUD Desk's premium plan

### 3.1 Observed pricing and gating

| Dimension | IRIS (Screenshots #1, #2, #4, #10–25 & `eveniris.com`) | OcuClaw (Screenshots #5, #7–9 & `ocuclaw.com`) |
| --- | --- | --- |
| **Core install** | Free on Even Hub (`In-app purchases` tag shown on catalogue screen). | Free & open-source on Even Hub. |
| **Trial / Free tier** | **3 full-featured sessions free** (zero keys, zero card), then unlimited **BYOK Free tier**: user pays own AI/STT/search keys; live captions always free; basic cues, summaries (2 templates), memory, plain-text export, Google Drive export, and Raindrop included. | **100% of app features are free** (user self-hosts OpenClaw/Hermes, pays own LLM/STT, optional TypeSafe Jev key at ~$0.00006/msg). |
| **Paid plans** | **IRIS Pro:** **$14.99/mo** or **$149.99/yr** ($12.50/mo, save 17% / 2 months free); 10% student/teacher discount on monthly.<br>**Bundle (IRIS + Navigaze Pro):** **$17.99/mo** or **$179.99/yr** (Navigaze Pro alone is $4.99/mo or $49.99/yr). | **Buy Me a Coffee Monthly Supporter:** **HK$110/mo (~US$14/mo)**, plus custom one-time tips. Visible traction in Screenshots #7–9: **20 total supporters, 10 monthly members** (~US$140/mo recurring). Plus Even Realities & Cloudways affiliate referrals. |
| **Checkout & fulfilment** | External browser checkout via **PayPal** (with explicit guest Debit/Credit card note) at `eveniris.com/start` + **Copy link** button inside the WebView. **3-day free trial** with sticky Purchase summary (exact first-charge date, `$0` today, auto-renewal notice) and **14-day full refund** on first charge or annual renewal. Emailed **`iris_...` licence key** pasted in-app, plus **"Lost your key? Email it to me"** and promo-code entry. | Buy Me a Coffee web page opened from the app; perks delivered via Discord role (priority support, early beta builds, feature voting). No in-app licence key or feature gate. |
| **Usage cap** | No daily session/hour cap; monthly **fair-use cost ceiling** (AI pauses until the 1st if hit). | User pays their own providers directly. |
| **What sits behind Pro** | **(1) Managed infrastructure:** included AI, STT, web search, cloud backup, web app (`eveniris.com/web`), Windows Live Cues app.<br>**(2) Power & ecosystem workflows:** ChatGPT/Claude Chrome sync & MCP, `"Hey Even"`, Chesly messaging/email, Obsidian, OneDrive, Outlook Calendar, Google Tasks/Todoist, Home Assistant/Tesla, Own Agent/Terminal/Approve on lens, Lens Hub, Calendar on lens, Teleprompter/Slides/Q&A, Computer audio, Translate (beta), Type on ring, 19+ summary templates, PDF/Word export, session recordings, private/ephemeral modes, narrow cue/caption widths. | Nothing — strictly voluntary community patronage. |
| **Growth / distribution funnel** | Cross-promotion banner inside sibling app **Navigaze** (Screenshot #1: *"From the makers of Navigaze: IRIS, your assistant on the glasses. 3 days free."*), plus 20% partner code (`IRIS`) for Chesly. | Even Realities Developer Series feature, Cloudways partnership case study, Discord beta community, ClawHub/npm plugin distribution. |

### 3.2 Practical lessons for HUD Desk's premium plan

1. **Voluntary patronage alone will not fund active development.** Even with an official Even Realities developer spotlight and a large Discord community, OcuClaw's public Buy Me a Coffee page shows only 10 monthly members (~$140/mo). Keep tips optional, not primary.
2. **IRIS validates the exact off-store licence pattern HUD Desk is considering.** Consistent with [premium-styles-research.md](premium-styles-research.md), IRIS ships free on Even Hub, opens external web checkout (with a "Copy link" escape hatch for WebViews), redeems an emailed licence key in Settings, provides key recovery by email, and discloses trial/refund terms clearly on a sticky purchase card.
3. **Give users a zero-key taste before asking for setup or money.** IRIS's *"3 sessions with everything on"* before BYOK or trial removes first-run abandonment. If HUD Desk launches a hosted Cloud tier ([cloud-plan.md](cloud-plan.md)), a small free trial allowance (e.g. 3 days or 20 hosted AI/voice turns without an OpenRouter key) will convert far better than an immediate API-key wall.
4. **Separate self-hoster cosmetics from no-PC convenience.** Self-hosters already running a PC bridge, Tailscale, and their own AI subscriptions will resist paying $15/mo for features they already self-host, but *will* buy a clean **one-time premium HUD style pack** ($9–$19, aligned with the 2026-12-15 plan to keep Vector Ledger free and unlock additional styles with an emailed key per [premium-styles-research.md](premium-styles-research.md)). Conversely, no-PC users will pay a **monthly Cloud subscription** (~$7.99–$12.99/mo, undercutting IRIS's $14.99/mo with strong unit margins per [cloud-plan.md](cloud-plan.md)) for zero-key AI Chat, hosted voice, background News/Reader sync, Calendar, and hosted `"Hey Even"`.
5. **Cross-promote between sibling apps.** Navigaze's dismissible banner promoting IRIS (and the $17.99/mo bundle) is a clean pattern if Quiet Signal ships standalone sibling apps (such as HUD Markets alongside HUD Desk).

---

## 4. Top 5 things to build next (ranked)

1. **Upgrade `"Hey Even"` (`bridge/even-agent.mjs`) from a read-only regex pilot to a full cross-module voice assistant (AI Chat, Calendar, Coding status, Markets, Reader + confirmed Beeper/Gmail replies)** — Unlocks hands-free access to every HUD Desk module while the app is closed, without Hey Jarvis's continuous audio-stream battery drain.
2. **Add Silent Ring Typing (3-way swipe/tap predictive input on G2/R1) across drafts and AI prompts** — Closes the largest daily-wear input gap versus both IRIS and OcuClaw so users can reply quietly in meetings or transit without pulling out a phone or Bluetooth keyboard.
3. **Add AI Chat Modes, Saved Prompts, and Scheduled Briefings (Morning Brief, Pre-Meeting Brief, and To-Dos)** — Combines data HUD Desk already fetches (Calendar, Email, Beeper, Markets, Weather, News) into high-value proactive routines and situational modes with modest bridge-only effort.
4. **Ship a Local HUD Desk MCP Server on the PC bridge (+ optional Chrome ChatGPT/Claude chat sync in `extension/`)** — Matches IRIS Pro's headline `"Your tools"` workflow with full local privacy, letting Claude Desktop/Code/Codex query your HUD Desk mail, chats, Reader library, and sessions while making synced web chats searchable on G2.
5. **Add a Guided First-Run Experience ("Things to try" one-tap starters, visual lens preview, and contextual Settings help) + Glasses Calendar & Coding Approval Cards** — Cuts onboarding friction for new Even Hub installs ahead of paid packs/Cloud while strengthening HUD Desk's differentiation for daily utility and developer users.

## 5. OcuClaw phone app, from Eugene's screen recording (2026-12-15)

Source: a 6-minute recording of OcuClaw v2.2 in the Even app on his phone, indexed with the Eyes skill (frames
sampled every few seconds; the recording itself stays outside the repo). OcuClaw is a phone and glasses client for
the user's own Hermes Agent running on their own computer (a gateway on the PC, reachable locally or over
Tailscale); it does not host the agent.

- **Chat:** sessions as tabs, one per agent profile; per-chat model picker covering local Ollama models, Cursor,
  OpenRouter, Anthropic and OpenAI models through Hermes; a thinking-level slider and Fast mode; show reasoning and
  tool detail; voice input; attach photo; a session list with search, pinned, and sessions from other surfaces
  (Desktop, terminal) with an Even AI tab.
- **Agent settings (Hermes):** personality, model, tool access (web search, files, terminal), health and usage,
  approvals (smart command approvals with an explainer model, time to answer, deny unattended scheduled jobs,
  one-shot runs and webhook runs, remembered grants, blocked commands), 65 installed skills (Office files, PDF,
  Obsidian, research, coding delegation to Claude Code / OpenCode), asks-other-agents, scheduled jobs, machines and
  profiles.
- **Waiting on you:** prompts from other surfaces (Desktop, terminal, Telegram) appear on the glasses, and
  approvals and questions can be answered from the glasses.
- **LiveUI cards:** the agent builds small glasses apps on request from templates: quick tools (interval timer,
  scorekeeper, tip splitter, tally counter), games (snake, trivia, a 3D dungeon crawl, tower stack, marble tilt),
  lists and steps (packing list, recipe steps, flashcards, gym sets), live and nearby (weather, next train, sunset
  countdown); plan shown on the glasses, confirm, then saved to a library. Also Tasks.
- **Task board:** Kanban lanes (Triage, Ready, Running, Needs you, Failed) with a worker assignment; Hermes only
  starts a card once it is moved to Ready.
- **Other modules:** Display, Shortcuts, Voice, Even AI integration, Video player, 3D model viewer.
- **Onboarding:** Help with how-to, "Things to try" starters (get to know me, make a task, build me an app or game,
  3D viewer, video), optional setup (voice, Even AI, a TypeSafe key), Discord, and a Buy-me-a-coffee link.

Implications for HUD Desk: OcuClaw validates the self-hosted agent model (no hosting needed), and its strongest
ideas for us are glasses-side approvals for agent prompts (Coding already shows Claude Code's question dialog),
agent-built mini apps (LiveUI), a task board for agent work, and guided starters on first run.
