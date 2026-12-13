# HUD Desk Cloud: hosted service plan

Updated: 2026-12-13 UTC  
Status: Written plan only. No code, server, billing account, or public announcement exists yet.

## Goal and core concern

Many Even Realities G2 owners will not install a PC bridge, set up Tailscale, or register developer API keys. They want to install a plugin, pay one monthly fee, and use it right away.

The main strategic risk is optics:

> "I'm not sure if two should be a separate sibling app because I'm not sure the Optics of having a paid service that is inferior to the self-hosted services going to sit well with users."

A hosted tier cannot replicate everything the PC bridge does (local coding agents, local Beeper Desktop chats, or local PC folders). This plan examines what a hosted service can include, what it costs to run, how to collect payments outside Even Hub, how to position it honestly, what privacy and legal duties it adds, and how to test demand in small stages.

---

## Market and current-app baseline

### Even Hub ecosystem (checked 2026-12-12; re-checked 2026-12-13)

Even Hub has no built-in store billing ("No paid distribution yet", Even developer FAQ cited at [hinty.eu/blog/even-hub-apps](https://hinty.eu/blog/even-hub-apps), checked 2026-12-12 and 2026-12-13). Every paid G2 plugin distributes for free on Even Hub and sells subscriptions or passes on its own website.

| App / Plugin | Free tier | Paid tier(s) | Payment / refund notes | Checked |
| --- | --- | --- | --- | --- |
| **IRIS** ([eveniris.com](https://eveniris.com/)) | 3 sessions with all features, then user's own AI and speech keys (live captions free) | Pro: **$14.99/mo** or **$149.99/yr** (10% student/teacher discount on monthly) | 3-day free trial; PayPal (guest card allowed); 14-day full refund on first charge or annual renewal; monthly fair-use cap | 2026-12-12; re-checked 2026-12-13 |
| **Navigaze** | Free base version | Pro: **$4.99/mo** (~$49.99/yr promos) | External web billing | 2026-12-12; re-checked 2026-12-13 |
| **Hinty** ([hinty.eu](https://hinty.eu/)) | 5 min/mo live hints, 1 PDF | Pass: **$9.99 once** (2 hr); Standard **$9.99/mo** (3 hr); Premium **$19.99/mo** (10 hr, 20 PDFs); Super **$39.99/mo** (30 hr) | Web prices (higher via iOS in-app purchase) | 2026-12-12; re-checked 2026-12-13 |
| **OcuClaw** | Free plugin for user's own OpenClaw / Hermes agent (user pays own LLM, STT, relay) | Optional **$14/mo** Supporter tier (Buy Me a Coffee) | Perks: Discord role, priority support, early betas, feature voting | 2026-12-12; re-checked 2026-12-13 |

### HUD Desk today (beta 1.0.306, 2026-12-13)

- **Works on the phone today (no PC):**
  - **HUD home:** seven styles, clock, exchange countdowns, and weather via Open-Meteo (`open-meteo.com`).
  - **Markets:** watchlists, intraday charts, and company pages using the user's own free Twelve Data and/or Financial Modeling Prep (FMP) keys, plus Demo mode.
  - **AI Chat (`OpenRouter (phone)`):** `app/src/ai-phone.ts` using the user's own OpenRouter key, default `google/gemini-3.1-flash-lite`, optional OpenRouter web search (`plugins: [{ id: 'web' }]`), and cloud voice defaulting to Whisper Large V3 Turbo (`openai/whisper-large-v3-turbo`, ~$0.0002/min on DeepInfra, working from Hong Kong where direct OpenAI and Google endpoints return HTTP 403), followed by Mistral Voxtral Mini Transcribe 3 and Qwen3 ASR 1.7B.
  - **Reader (offline copies):** articles and documents already opened or preloaded on the phone.
- **Requires the PC bridge today:** Coding (Orca, plain Claude Code / Codex, Hermes on the user's PC), Email (Gmail / IMAP), Messaging (Beeper Desktop local API), Google Calendar (OAuth tokens on the PC; phone AI Chat reads Calendar only when the bridge is reachable), News & Reader web fetching (including signed-in sites via desktop Chrome), PC Library folders, and local Whisper / FunASR / Ollama vision / Marker PDF conversion.

---

## 1. What a hosted tier can contain

### Module-by-module feasibility

| Module | Works on phone today (no PC) | Hostable in HUD Desk Cloud? | Reason, blocker, or condition |
| --- | --- | --- | --- |
| **HUD home** | Yes (clock, Open-Meteo weather, phone Markets) | **Yes** | Runs on the phone. Cloud can supply hosted News counts, Calendar next meeting (Stage 3), and Cloud usage bars. |
| **AI Chat (text, voice, web search)** | Partial (user's own OpenRouter key) | **Yes (Core)** | Our server proxies OpenRouter (chat + web search) and DeepInfra Whisper STT under Quiet Signal's account. Removes all API-key setup and credit top-ups. |
| **Reader — Clipped & News** | Offline copies only | **Yes (Core differentiator)** | Our server fetches RSS/Atom feeds and public web articles on a schedule with Mozilla Readability and syncs reading state. **Limit:** cannot open paywalled sites through the user's signed-in PC Chrome; users must share full text from their phone browser or use subscriber RSS feeds. Text-layer PDF extraction (`pdfjs-dist`) is cheap; heavy OCR/Marker needs GPU servers and should stay capped or PC-only. |
| **Reader — PC Library** | No | **Partial (Cloud Library)** | Our server cannot read folders on a user's PC. Replace it with a hosted Cloud Library (upload PDF, Markdown, or `.txt` from the phone or web). |
| **Google Calendar** | No | **Yes (Stage 3)** | Google Calendar scopes (`calendar.calendarlist.readonly`, `calendar.events.readonly`, `calendar.events.owned`) are **Sensitive**, not Restricted (checked 2026-12-13). They require Google's one-time OAuth app verification ($0 lab fee: domain ownership, privacy policy, demo video), **not** an annual CASA third-party audit. |
| **Markets** | Yes (user's own keys) | **Keep BYOK until high scale** | Twelve Data and FMP forbid showing data to third-party app users under Free or personal keys (see Section 2). Commercial display costs $499+/mo (Twelve Data Venture) plus an FMP Enterprise contract and non-US exchange approvals. Keep phone-side user keys in early stages. |
| **Email (Gmail / IMAP)** | No | **No (deferred)** | Gmail `gmail.modify` and `gmail.readonly` are **Restricted** scopes. Reading mail on our server requires Google restricted-scope verification plus an **annual CASA third-party security assessment** ($500–$1,000+/yr lab fee for Tier 2 / AL1; $3,000–$5,400+/yr for Tier 3 / AL2, plus remediation work, checked 2026-12-13). Holding user IMAP passwords on a central server also carries high breach liability. |
| **Messaging (Beeper)** | No | **No** | Beeper Desktop exposes a local API on the user's PC only; no public hosted Beeper cloud API exists (`docs/growth-options.md`). Hosting unofficial WhatsApp/Signal/iMessage bridges violates network terms (WhatsApp bans unofficial clients) and creates high legal and privacy risk. |
| **Coding (Orca, Claude Code, Codex, Hermes)** | No | **No** | Coding agents run on the user's own machine against local repos, files, and CLI logins. No hosted server can control a local PC without a bridge on that PC. |

### What HUD Desk Cloud can add that self-hosting lacks or makes hard

Self-hosting gives deeper local integrations, but Cloud adds real conveniences that self-hosting cannot match easily:

1. **No PC to install, configure, or keep awake.** Works anywhere from the phone alone, including for users who have only a phone, a locked work laptop, or a laptop that sleeps in a bag.
2. **Zero API keys or developer billing.** One subscription replaces OpenRouter accounts, credit-card top-ups, model-quota errors, and STT provider setup.
3. **24/7 background News fetching and preloading.** The server fetches RSS/Atom feeds and public articles while the phone is offline, so fresh issues are ready to read on a flight or commute.
4. **Synced Cloud Reader library.** Clip links from Android share sheets or upload PDFs/Markdown from any browser, with reading position and bookmarks synced without a home PC running.
5. **Managed voice and web search out of the box.** Fast Whisper Large V3 Turbo transcription and cited web search work immediately without configuring local Whisper models or extra Ollama/OpenRouter keys.
6. **One-tap Google Calendar (Stage 3).** Phone sign-in instead of running `npm run calendar:connect` in a PC terminal.
7. **Automatic fallback for self-hosters.** A user who runs the free PC bridge at home can still use Cloud AI, voice, News, and Reader automatically whenever their PC is off or unreachable.

---

## 2. Running cost per active user per month

All unit prices below were checked on **2026-12-13 UTC**.

### Unit cost inputs

#### AI Chat models (2 defaults on OpenRouter)

Both default models are already recommended in `app/src/ai-phone.ts` (lines 7 and 32). OpenRouter passes through upstream token rates with 0% token markup, plus a **5.5% credit-purchase fee** on the Standard plan (8% on Business; [openrouter.ai](https://openrouter.ai/), checked 2026-12-13).

| Role | OpenRouter model ID | Input / 1M tokens | Output / 1M tokens | Est. cost per typical turn (3,000 in / 500 out, incl. 5.5% OR fee) |
| --- | --- | --- | --- | --- |
| **Default fast model** | `google/gemini-3.1-flash-lite` | $0.25 | $1.50 | $0.00158 |
| **Step-up model** | `openai/gpt-5-mini` | $0.25 | $2.00 | $0.00185 |
| **70 / 30 blended default** | 70% Flash Lite / 30% GPT-5 Mini | $0.25 | $1.65 | **$0.00166** |

- **Web search (`openrouter:web_search` / `plugins: [{ id: 'web' }]`):** billed separately on top of tokens. Exa costs **$0.007–$0.015/request** (10 results); Perplexity costs **$0.005/request**; Parallel costs **$0.001–$0.005/request** ([openrouter.ai/docs/features/web-search](https://openrouter.ai/docs/features/web-search), checked 2026-12-13). Budget **$0.010/search** ($0.01055 with OpenRouter's 5.5% fee).

#### Voice transcription (STT)

| Provider / model | Rate (checked 2026-12-13) | 60 min/mo | 300 min/mo | Notes |
| --- | --- | --- | --- | --- |
| **Whisper Large V3 Turbo** (DeepInfra / OpenRouter) | **$0.0002 / min** ($0.012/hr) | $0.012 | $0.060 | Primary choice. Very cheap and works from Hong Kong where OpenAI/Google endpoints return 403. |
| **`openai/gpt-4o-mini-transcribe`** (OpenRouter fallback) | $1.25/1M in, $5.00/1M out (~$0.003/min typical) | ~$0.18 | ~$0.90 | ~15x costlier; scheduled for OpenAI deprecation in early 2027. Keep as secondary fallback only. |

#### Markets data: commercial and redistribution terms

**Can Quiet Signal resell Twelve Data or FMP quotes under our own server key?** **No** on any Free or individual plan, and **not profitably** at small subscriber counts on commercial plans.

| Provider | What the terms allow (checked 2026-12-13) | Commercial display cost | Source |
| --- | --- | --- | --- |
| **Twelve Data** | Free (Basic) is evaluation only. Individual plans (Grow, Pro, Ultra) are strictly for personal or internal use — showing data to external app users is prohibited. Raw data redistribution requires a separate custom agreement. Commercial display requires mandatory attribution ("Data provided by Twelve Data"). Non-US exchanges (such as HKEX or LSE) often require extra exchange approvals and fees. | **Business Venture** starts around **$499/month**; **Enterprise** from **$1,099/month** (plus exchange add-ons). | [twelvedata.com/terms](https://twelvedata.com/terms) · [twelvedata.com/pricing](https://twelvedata.com/pricing) |
| **Financial Modeling Prep (FMP)** | Free, Starter, Premium, and Ultimate are strictly for personal, non-commercial use. Displaying, publishing, or redistributing data to third parties (paid or free) is prohibited without a written **Data Display and Licensing Agreement**. | **Enterprise only** (custom quote; no public price). | [financialmodelingprep.com/terms-of-service](https://financialmodelingprep.com/terms-of-service) · [site.financialmodelingprep.com/pricing-plans](https://site.financialmodelingprep.com/pricing-plans) |

**Economic impact:** Twelve Data Venture alone ($499/mo) adds **$9.98/user/mo** at 50 subscribers, **$2.00/user/mo** at 250 subscribers, and **$1.00/user/mo** at 500 subscribers — before FMP Enterprise or non-US exchange fees. **Decision:** keep Markets on the user's own free phone keys ($0.00 cost to Quiet Signal) until paying scale clearly exceeds 500+ subscribers.

#### Server and storage (checked 2026-12-13)

- **Serverless stack (recommended for Stage 1–2):** Cloudflare Workers Paid (**$5/mo**, includes 10M requests and 30M CPU ms, $0 egress), Cloudflare D1 SQLite (included in Workers Paid: 25B reads, 50M writes, 5 GB storage), and Cloudflare R2 object storage (**$0.015–$0.0185/GB-mo**, **$0 egress**).
- **Container / VPS alternatives:** Fly.io (~$4–$7/mo for a 512 MB–1 GB always-on machine + $0.15/GB-mo volume + $0.02–$0.04/GB egress) or Hetzner Cloud VPS (~€5–€6/mo ≈ $6/mo with 20 TB traffic).
- **Total base infrastructure** (compute + database + backups + domain + transactional email): **$15–$25/mo** for the first 100–300 active users, or **$0.20–$0.40/user/mo** amortized at 100 users (falling under $0.10/user/mo at 500 users).

### Monthly running cost per active user (Markets kept BYOK)

Assumptions: 70% `google/gemini-3.1-flash-lite` / 30% `openai/gpt-5-mini`, OpenRouter 5.5% credit fee included, web search at $0.01055/search, Whisper Large V3 Turbo at $0.0002/min, fixed infra amortized across 100 active users.

| Usage profile | Monthly usage assumptions | AI tokens | Web search | Voice STT | Server & storage | Markets (BYOK) | **Total direct cost / mo** |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Light** | 50 turns (2.5k in / 500 out), 10 searches, 15 voice min, 50 MB | $0.08 | $0.11 | $0.003 | $0.20 | $0.00 | **$0.39** |
| **Typical** | 300 turns (3k in / 500 out), 60 searches, 60 voice min, 150 MB | $0.50 | $0.63 | $0.01 | $0.25 | $0.00 | **$1.39** |
| **Heavy** | 1,500 turns (5k in / 700 out), 250 searches, 300 voice min, 500 MB | $3.81 | $2.64 | $0.06 | $0.40 | $0.00 | **$6.91** |

> **Cost-control rule (mandatory):** Without a per-user ceiling, one user running expensive frontier reasoning models or looping web searches can burn $30–$100 in a single month. Enforce a **monthly fair-use budget** on the server (for example, **$4.00–$4.50 raw OpenRouter spend** on a $9.99 plan, matching IRIS Pro's fair-use model). When a user nears the cap, warn them clearly in Settings and step down to `google/gemini-3.1-flash-lite` without web search, or let them switch to their own OpenRouter key for the rest of the cycle.

### Price points and gross margin (after Paddle 5% + $0.50 fee)

| Retail price | Paddle fee (5% + $0.50) | Net revenue | Margin: Light ($0.39) | Margin: Typical ($1.39) | Margin: Heavy ($6.91 uncapped) | Fit |
| --- | --- | --- | --- | --- | --- | --- |
| **$4.99 / mo** | $0.75 (15.0%) | $4.24 | +$3.85 | +$2.85 | -$2.67 (needs $2.00 cap) | Small Stage 1 "AI + Voice Lite" add-on only. High fee share. |
| **$7.99 / mo** | $0.90 (11.3%) | $7.09 | +$6.70 | +$5.70 | +$0.18 (+$2.41 with $4.00 raw cap) | Strong Stage 1 launch price (AI + Voice + Web search). |
| **$9.99 / mo** | $1.00 (10.0%) | $8.99 | +$8.60 | +$7.60 (85%) | +$2.08 (+$3.78 with $4.50 raw cap) | **Recommended main tier** once hosted News & Cloud Reader ship. 33% cheaper than IRIS Pro ($14.99). |
| **$89 / yr** ($7.42/mo) | $4.95/yr (5.6%) | $7.00 / mo | +$6.61 | +$5.61 (80%) | +$0.09 (+$1.79 with $4.50 raw cap) | Annual option for the $9.99/mo plan; cuts payment fees nearly in half. |
| **$14.99 / mo** | $1.25 (8.3%) | $13.74 | +$13.35 | +$12.35 (90%) | +$6.83 | Matches IRIS Pro. Save for a larger tier (higher AI cap, Calendar, or eventual licensed Markets). |

---

## 3. Payments outside Even Hub

Because Even Hub has no paid distribution, checkout must happen on Quiet Signal's own website. G2 users live across the US (>50%), Europe, the UK, Japan, South Korea, Taiwan, and the Middle East (`docs/growth-options.md`). Selling digital subscriptions across those regions triggers VAT, GST, and US state sales tax obligations.

### Payment processor vs Merchant of Record (checked 2026-12-13)

| Provider | Model | Published fee | Tax & VAT compliance | Refund / dispute burden | Status & notes |
| --- | --- | --- | --- | --- | --- |
| **Paddle** ([paddle.com/pricing](https://www.paddle.com/pricing)) | Merchant of Record (MoR) | **5% + $0.50** per transaction (no monthly fee; FX margins may apply) | Handles VAT, GST, and sales tax registration, collection, and filing in 200+ countries | Paddle handles buyer billing support, invoices, refunds, and chargebacks | Supports cards, Apple Pay, Google Pay, PayPal. No built-in licence-key generator (trivial to build in our backend via Paddle webhooks). |
| **Lemon Squeezy** | Merchant of Record (MoR) | 5% + $0.50 (+ international/sub surcharges) | Was MoR | Winding down | **Do not use.** Closed new store sign-ups on **2026-11-16** and stops all processing/renewals on **2027-03-31** as Stripe consolidates it into Stripe Managed Payments (checked 2026-12-13). |
| **Stripe Managed Payments** | Merchant of Record (MoR) | **3.5% + standard Stripe** (~6.4% + $0.30 US domestic) | Handles indirect tax in 80+ countries | Stripe handles disputes and tax | Higher fee and narrower country/PayPal coverage than Paddle today. |
| **Polar.sh** | Merchant of Record (MoR) | **5% + $0.50** Starter (+ ~1.5% international card fee; Pro $20/mo lowers rate to 3.8% + $0.40) | Handles global sales tax/VAT | $15 dispute fee | Built-in basic licence keys; good developer API, but smaller than Paddle and adds cross-border surcharges. |
| **Stripe (Standard)** | Payment processor | **2.9% + $0.30** US domestic (+0.7% Billing, +1.5% intl, +Stripe Tax -> ~4.5%–6% + $0.30) | **You are liable** to register, file, and remit tax in every region where you cross thresholds | You handle disputes ($15 fee) and buyer billing emails | Too much tax paperwork for a solo developer selling globally. |
| **PayPal (Direct)** | Payment processor | **~3.49% + $0.49** domestic (higher cross-border) | **You are liable** for all global tax filings | Weak SaaS dunning; guest card checkouts cannot self-cancel in PayPal (known IRIS friction) | Avoid as primary billing stack; use Paddle so PayPal is included under MoR protection. |

### How HUD Desk learns a user is paid

| Method | How it works inside Even's phone WebView | Pros | Cons |
| --- | --- | --- | --- |
| **Licence key** (`hd_cloud_...`) | User buys on website -> receives one key -> pastes into Settings > HUD Desk Cloud (reuses the existing saved-key UI from `app/src/phone-key-field.ts`). Server validates key against Paddle webhook state. | Fast to build; zero password storage; no WebView OAuth redirect bugs; feels familiar to existing HUD Desk users. | Harder to share synced Reader docs across two phones unless tied to a server account; needs a 2–3 device cap to stop key sharing. |
| **Account sign-in (6-digit email code)** | User enters email in Settings -> receives 6-digit code -> types code -> phone stores a revocable session token. | Clean UX for synced Cloud Reader, News feeds, and Google Calendar; easy multi-device sync; avoids external-browser redirect traps in WebViews. | Needs a small auth table and transactional email sender (for example Resend or Postmark). |

### Recommendation

1. **Use Paddle as Merchant of Record.** Paying 5% + $0.50 eliminates VAT/GST/sales-tax registration across the US, EU, UK, Japan, South Korea, and Taiwan, includes PayPal and Apple/Google Pay automatically, and avoids Lemon Squeezy's March 2027 shutdown.
2. **Offer a 14-day full refund on the first charge (and annual renewals)**, matching IRIS and satisfying EU/UK digital consumer withdrawal rules without friction. Skip a card-upfront free trial in Stage 1 (high abuse risk on LLM keys) or offer a tiny free credit allowance (for example 10–15 free turns) before asking for a card.
3. **Start with a licence key backed by a server customer record in Stage 1** (reusing HUD Desk's saved-key UI), then **add 6-digit email-code sign-in in Stage 2** when Cloud Reader and News sync arrive. Keep in-app copy factual ("Sign in to HUD Desk Cloud" / "Manage your subscription at `<domain>`") rather than a hard paywall banner.

---

## 4. Positioning: one app, sibling app, or add-on?

The core question is how to avoid the optics of a **paid service that has fewer modules than the free self-hosted version**.

### Comparison of the three options

| Axis | Option A: One app (`HUD Desk`, Cloud is a mode) | Option B: Sibling app (separate Even Hub listing, e.g. `HUD Desk Go` / `HUD Desk Cloud`) | Option C: Hosted as a small add-on inside `HUD Desk` ("Managed AI & Voice") |
| --- | --- | --- | --- |
| **How it reads to users** | **Risky if framed as Free vs Pro** ("why do I pay for fewer modules?"). **Good if framed by what you bring** (self-host = your PC + keys; Cloud = no PC, no keys). Cloud-only buyers may still wonder why Coding/Email/Messaging appear on the store page. | **Cleanest store page for non-PC users:** listing only shows HUD home, AI Chat, News/Reader, and Markets, so paid never looks like a cut-down copy. **Downside:** splits reviews, install count, and brand trust; hybrid users must install two plugins. | **Best optics:** nobody views paying $5–$8/mo to skip API keys as "inferior" to self-hosting. Matches trusted open-source models (Obsidian Sync, Bitwarden, Home Assistant Cloud). Narrower reach until News/Reader join. |
| **Even Hub store review risk** | One existing approved listing (`com.eugene8080.orcaglass`). Adding an optional Cloud key/sign-in card in Settings is low friction. Risk: a review hold on billing wording pauses self-host updates too. | Needs a brand-new Even Hub review and package ID. Reviewers may ask why two plugins share the same UI/HUD styles. Isolates review risk from main `HUD Desk`. | Lowest review risk: one small Settings option inside an app that already works 100% free without paying. |
| **Support load** | One guide and one upgrade path (Cloud -> PC bridge, or both together). Some questions from Cloud users asking why Email/Beeper need a PC. | **Doubled:** two store listings, two screenshot sets, two 9-language release notes, and users installing the wrong app ("I bought Cloud, where is Claude Code?"). | Lowest support load; narrow, clear promise. |
| **Code & release cost** | **Lowest:** one build, one `.ehpk`, one release loop. | **Moderate code cost, double release cost.** The repo already proves shared-code multi-packaging works (`docs/personal-build.md` via `scripts/build-personal.mjs` and `npm run markets:pack` via `scripts/build-markets.mjs` + `app/app.markets.json`), so engineering cost is low — **but** every release, store update, and QA pass runs twice. | **Lowest:** shares `app/src/ai-phone.ts` and `app/src/phone-key-field.ts` with minimal UI change. |

### How to make the framing honest (eliminating the "inferior paid tier" problem)

1. **Never call it "Pro".** "Pro" tells users it should have *more* features than "Free". Call it **HUD Desk Cloud (No PC needed)** or **Managed Cloud**.
2. **Price the convenience and bills, not locked features.** State plainly: *"HUD Desk is free and open source if you run the PC bridge and bring your own keys. HUD Desk Cloud pays your AI, voice, and web-search bills and runs the News/Reader server so you never need a PC or API keys."*
3. **Name what the PC adds, not what Cloud lacks.**
   - Avoid: *"Cloud does not include Coding, Email, or Messaging."*
   - Use: *"Works on your phone anywhere: HUD home, AI Chat, Voice, Web search, News, Reader, and Markets. Connect the free open-source PC bridge anytime to add local Coding agents, Gmail, Beeper chats, and PC folders."*
4. **Keep self-hosting and BYOK 100% free and unrestricted.** Never paywall a feature that already runs free on the user's PC or phone keys.
5. **Make Cloud additive for PC users too.** When a subscriber's PC is asleep or off the tailnet, HUD Desk falls back to Cloud automatically for AI Chat, voice, News, and Reader. Now Cloud adds value even to self-hosters.

### Recommendation

**Choose Option C growing into Option A — keep one Even Hub app (`HUD Desk`), and launch Cloud as an optional "No-PC / Managed Cloud" mode inside Settings rather than a separate sibling app.**

- One listing preserves all installs, reviews, and release speed.
- Starting with the narrow, honest add-on framing (Managed AI + Voice + Web search, then Hosted News + Cloud Reader) avoids any "paid is worse than free" reaction.
- Keep **Option B** (a dedicated `HUD Desk Go` sibling listing built with the `markets:pack` pattern) as a **Stage 3 fallback** only if store feedback shows non-PC buyers are confused by the PC-bridge modules on the main listing, or if Even Hub later introduces native paid app distribution.

---

## 5. Privacy and legal

Today, `store/privacy-and-terms.md` states: *"Quiet Signal does not receive, collect, store, sell or share your ... app data."* Launching HUD Desk Cloud changes Quiet Signal's legal role for Cloud subscribers from **zero-collection open-source tool author** to **data controller / hosted service operator**. Self-hosters and BYOK users must stay completely untouched by this change.

### User data held by Quiet Signal (by stage)

| Stage | Data stored on Quiet Signal servers | Data passing through (not stored) | Retention rule |
| --- | --- | --- | --- |
| **Self-host / BYOK (unchanged)** | None | None | Zero collection (unchanged) |
| **Stage 1: Managed AI & Voice** | Email address, Paddle customer/subscription ID, plan status, hashed licence key/token, monthly token/search/voice counters | Prompts, chat turns, attached Ask-AI excerpts, short voice clips (proxied to OpenRouter / DeepInfra) | **Zero retention of prompts or audio on our server.** Chat history stays in the phone's local storage (`app/src/ai-phone.ts`). Request logs keep only timestamp, hashed user ID, model ID, token count, and status code. Billing records kept per tax law (via Paddle). |
| **Stage 2: Hosted News & Cloud Reader** | RSS/Atom feed URLs, clipped web URLs, extracted article text, uploaded PDFs/Markdown, reading positions, bookmarks | Outbound fetches to public news/article sites | Stored encrypted at rest until the user deletes the item or deletes their account. |
| **Stage 3: Hosted Google Calendar** | Encrypted Google OAuth refresh token, chosen calendar IDs and settings | Calendar event titles, times, places (read on demand, brief in-memory cache only) | Never write calendar events to disk. Comply with Google API Services User Data Policy ([Limited Use](https://developers.google.com/terms/api-services-user-data-policy)): no ads, no resale, no AI model training. |

### Privacy policy and Terms updates (`store/privacy-and-terms.md` and `site/privacy.html`)

- **Keep two clearly separated sections** in `store/privacy-and-terms.md` (and regenerate `site/privacy.html` via `npm run site:privacy`):
  1. *Self-hosted and own-key modes* — preserves the exact zero-collection guarantee.
  2. *HUD Desk Cloud (optional paid service)* — lists exact stored fields, zero-retention proxy rule, data retention windows, and every subprocessor (**Paddle**, **OpenRouter** and its routed model/STT providers, hosting provider such as **Cloudflare / Fly.io / Hetzner**, and transactional email provider when sign-in is added).
- **Update Terms of Use:** add paid subscription terms, fair-use monthly allowance and throttling rules, acceptable use (no reselling or automated scraping through Cloud keys), 14-day refund policy, cancellation steps, and an explicit "no uninterrupted availability / no SLA" clause alongside the MIT License notice for the open-source client/bridge.
- **Keep `app/app.json` permissions accurate:** when Cloud ships, update the `network` permission description to mention the HUD Desk Cloud endpoint (only contacted when the user signs in or saves a Cloud key).

### Account deletion and user rights

G2 users live in GDPR (EU/UK), CCPA (California), APPI (Japan), and PIPA (South Korea) jurisdictions.

- Provide a self-serve **"Delete my Cloud account and data"** button on the Cloud web portal and inside phone Settings.
- Deletion must immediately revoke all keys/session tokens and Google OAuth tokens, purge stored Reader documents, feeds, and usage rows within 24 hours, and cancel (or link directly to cancel) the Paddle subscription. Only statutory tax/invoice records held by Paddle remain.
- Provide a one-click **Export my data** download (JSON + Markdown archive of feeds and Cloud Reader documents) for Stage 2+.

### Where servers run

| Hosting region | Latency & UX | Compliance & legal notes |
| --- | --- | --- |
| **US East (e.g. Cloudflare global edge + US backend, or Fly.io `iad`)** | Fastest for >50% of G2 users (US) and lowest hop to OpenRouter and DeepInfra APIs. | Standard for US/global SaaS; requires clear international-transfer disclosure (and SCCs via Cloudflare/Paddle) in the privacy policy for EU/UK users. |
| **EU (Frankfurt / Germany, e.g. Hetzner or Cloudflare EU localization)** | Cleanest GDPR data-residency story for EU/UK users; adds ~80–120 ms for US/Asia (small vs 2–5 s AI turns). | Keeps stored Cloud Reader docs and Calendar tokens inside the EEA. |

- **Recommendation:** run stateless Stage 1 edge proxying globally on Cloudflare Workers (fast everywhere), and store Stage 2–3 user data (Reader library, tokens) in **EU (Frankfurt)** or **US East** with Cloudflare/hosting DPAs in place.
- **Regional model-access note (Hong Kong and other restricted regions):** routing through a US/EU server technically avoids direct Hong Kong HTTP 403 blocks from OpenAI/Google, **but** upstream AI providers still restrict offering their models to users in unsupported territories under their Terms of Service. Do **not** market HUD Desk Cloud as a geo-block bypass; default to providers/models permitted for the user's region (such as DeepInfra Whisper + globally permitted open models where required) and review provider geo-terms before promoting in restricted jurisdictions.

---

## 6. Staged plan and decision gates

Build only what is needed to prove demand before committing to ongoing server operations or compliance costs.

| Stage | Goal | What gets built | Est. cost / effort | Go / no-go metric | Decisions required from the maintainer |
| --- | --- | --- | --- | --- | --- |
| **Stage 0: Demand test (Waitlist)** | Measure whether non-PC G2 owners want to pay before writing backend code. | Add a short "HUD Desk Cloud waitlist" block to `site/index.html` (and optionally a quiet link in unpaired Settings) asking what users want without a PC and whether **$9.99/mo** fits. | **$0/mo** infra; 1–2 days | **>= 50 signups** in 30 days with **>= 20** willing to pay $7.99–$9.99/mo. Stop or rethink if < 15 signups. | 1. Approve waitlist copy and price anchor ($7.99 vs $9.99/mo).<br>2. Decide website-only vs website + unpaired Settings link.<br>3. Set the go/no-go signup threshold. |
| **Stage 1: Managed AI & Voice MVP** | Ship the smallest useful paid service with zero prompt storage. | Stateless Cloudflare Worker + D1 + Paddle webhook. Issues a HUD Desk Cloud licence key. Proxies OpenRouter (`gemini-3.1-flash-lite`, `gpt-5-mini`, web search) + DeepInfra Whisper STT with a **$4.00/mo raw spend fair-use cap**. One new "HUD Desk Cloud" card in Settings next to OpenRouter (phone). Update privacy policy & terms. | **~$10–$20/mo** fixed infra; 1–2 weeks | **25–50 paying users**, < 15% monthly churn, average raw API cost < $2.50/user/mo. | 1. Complete Paddle onboarding under Quiet Signal.<br>2. Approve privacy policy and terms update.<br>3. Pick launch price ($7.99/mo intro vs $9.99/mo) and monthly fair-use cap.<br>4. Confirm one-app mode (Option A/C) over a sibling app. |
| **Stage 2: Hosted News & Cloud Reader** | Differentiate sharply from IRIS ($14.99) and give real value even to PC owners. | Add 6-digit email-code sign-in, scheduled RSS/Atom + public Readability article fetcher, Cloudflare R2 storage (250–500 MB/user cap), phone/web upload of PDF/Markdown/URLs, synced reading position, self-serve export & account deletion. | **~$20–$40/mo** fixed infra; 2–3 weeks | **100+ paying users** (net revenue ~$800–$900/mo); positive feedback on Cloud Reader & News without a PC. | 1. Set per-user storage cap (e.g. 250 MB) and PDF rule (`pdfjs-dist` text layer only vs capped cloud conversion).<br>2. Choose primary storage region (US East vs EU Frankfurt).<br>3. Confirm pricing stays **$9.99/mo ($89/yr)** or adds a $14.99 tier. |
| **Stage 3: Hosted Calendar & Scale Decisions** | Add high-value personal context without CASA costs; revisit high-fixed-cost features only when scale pays for them. | Submit Google OAuth **Sensitive** scope verification for Calendar ($0 lab fee; domain + privacy + demo video). Add one-tap Calendar sign-in for Cloud AI Chat and HUD home. | **~$40–$80/mo** infra; 1–2 weeks + Google review wait | **500+ paying users** before considering licensed Markets ($499+/mo Twelve Data Venture + FMP Enterprise) or Gmail (annual CASA audit $1,000–$5,000+/yr). | 1. Submit Google OAuth verification for Calendar under Quiet Signal's domain.<br>2. Re-evaluate whether a dedicated sibling listing (`HUD Desk Go`) is warranted.<br>3. Request Twelve Data / FMP commercial quotes only when paying scale covers them comfortably. |

### Explicitly out of scope for HUD Desk Cloud

- **Coding agents (Orca, Claude Code, Codex, Hermes):** stay on the free PC bridge.
- **Messaging (Beeper / WhatsApp / Signal / iMessage):** stays on the free PC bridge.
- **Hosted Gmail in Stages 0–2:** blocked by annual CASA third-party audit cost and mailbox breach liability; stays on the free PC bridge unless high subscriber revenue justifies it later.
- **Resold Markets quotes in Stages 0–2:** blocked by Twelve Data ($499+/mo Venture) and FMP (custom Enterprise) commercial display terms; stays free phone-side BYOK (user's own keys).
