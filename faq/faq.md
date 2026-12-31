# HUD Desk FAQ

Updated: 2026-12-31

Quick answers about HUD Desk for Even Realities G2 smart glasses. Looking for step-by-step instructions? Follow the [Setup guide](https://huddesk.ai/setup/).

## Compatibility & PC {#compatibility}

### Do I need a PC to use HUD Desk? {#do-i-need-a-pc}

No. The HUD dashboard, weather, Markets (with free Twelve Data or FMP keys), offline Reader, Demo mode, and phone OpenRouter AI Chat all work without a PC. Add the free Windows 11 or macOS companion bridge over Tailscale whenever you want Coding, Email, Messaging, Bots, or synced PDF folders. [Set up the PC companion](https://huddesk.ai/setup/#bridge).

### Which glasses and phones work? {#glasses-and-phones}

HUD Desk is built for Even Realities G2 smart glasses inside the official Even Realities phone app. Android is tested daily; iPhone is currently untested.

### Which languages are supported? {#languages}

HUD Desk menus follow your phone language in nine languages: English, Simplified Chinese, Traditional Chinese, French, German, Italian, Japanese, Korean, and Spanish. You can switch languages anytime in phone Settings.

### What happened to Orca Glass — and how do I join the beta? {#orca-glass-beta}

Orca Glass was renamed to HUD Desk on 27 November 2026 (its Even Hub package ID is unchanged). To join the Even Hub beta for early features such as Bots, email quietsignal.apps@gmail.com with your Even Realities account email.

## Pricing & Keys {#pricing}

### What does HUD Desk cost, and what is in Free vs. Premium? {#cost}

HUD Desk is free on Even Hub (including 7 HUD layouts, all apps, the PC companion bridge, 10 Ask AI requests/month, and 50 Krakora voice commands/day). Optional Premium is US$5 a month or US$50 a year after a 14-day free trial (early installers keep Premium until 30 June 2027), unlocking unlimited Ask AI and Krakora, AI dictation rewrite and voice editing, AI file tools, web search, Google Calendar, voice-note transcription, Bloomberg via PC, extra stock company screens, more HUD styles, and HUD Watch. [Compare plans](https://huddesk.ai/pricing/).

### How do I activate my supporter key (or move to a new phone)? {#supporter-key}

After checkout through Polar, your one-time claim code arrives by email from keys@mail.quietsignalapps.com. Enter it while online under **Settings > Supporter key > Enter supporter key** (offline access continues for up to 7 days); if you replace your phone, email quietsignal.apps@gmail.com for a fresh claim code.

### Can I cancel or get a refund? {#cancel-refund}

Cancel anytime in the [Polar customer portal](https://polar.sh/quiet-signal/portal) to keep Premium through the end of your paid period. Refunds are available within 14 days of purchase through Polar (via the portal or your receipt); refunded keys revert to Free at the next online check while keeping your settings. [Refund policy](https://huddesk.ai/refunds/).

### Do connected services cost extra? {#third-party-costs}

HUD Desk does not mark up third-party services. OpenWeather, Twelve Data, and Financial Modeling Prep offer free API keys, while cloud AI engines (OpenRouter, Claude, Codex, Cursor, Gemini, Grok) and Bloomberg run under your own accounts and plans.

## Voice & Krakora {#faq-voice}

### What is Krakora, and how do I cancel a command? {#krakora}

Krakora is HUD Desk's built-in wake-word voice controller for navigating your glasses hands-free (Free includes 50 commands/day; Premium is unlimited and adds AI Understanding for missed phrases). End a spoken phrase with "cancel", "stop", or "never mind" to discard it, or double-tap the ring or temple (or press Esc) while it is thinking.

### How do I dictate a reply? {#dictate-reply}

Inside any conversation, press and hold the ring or G2 temple to speak, then release to review your words on the glasses. Click once to send or double-tap to cancel — nothing is sent without review.

### What voice commands work on the HUD home? {#hud-voice-commands}

Say "Coding", "Email", "Messaging", "Open Reader", "AI Chat", "Markets", or "Bots" to open an app. Say "go home", "back to HUD", or "main menu" to return, or say "voice commands" to view the full list.

### Does my voice audio leave my PC? {#voice-engine}

With the PC companion, local Whisper transcribes your voice on your own computer by default — nothing is sent to the cloud unless you choose a cloud transcription engine in Settings. If you use phone-only OpenRouter AI Chat by voice, your phone sends that audio directly to OpenRouter under your own key.

## Bots & AI chats {#bots-and-ai-chats}

### What is the difference between a Bot and an AI chat? {#bot-or-ai-chat}

A **Bot** is an assistant with its own messaging account (such as Hermes Agent or Muse on Telegram or WhatsApp) and belongs in **Bots**. An **AI chat** is a built-in assistant supplied by the chat app itself (such as Meta AI in WhatsApp) and belongs in **AI Chat**. People and group chats stay in Messaging. [Step-by-step setup](https://huddesk.ai/setup/#bots).

### What if I added Meta AI to Bots by mistake, or want to remove a bot? {#remove}

Add it to the right list (**Settings > AI Chat > AI chats** or **Settings > Bots**) and HUD Desk moves it automatically. Removing a bot or AI chat only removes it from that tab — your conversation stays intact in Messaging and in your chat app. [Removal steps](https://huddesk.ai/setup/#bots).

### Why isn't my bot showing up (or why is there no Bots page)? {#add-a-bot}

First turn on **Settings > Bots > Show Bots module on glasses** (Bots is currently in the beta build). Then confirm the bot's chat network is connected in Beeper Desktop and send the bot one message ("hi") so the chat exists before searching again. [Bot setup & troubleshooting](https://huddesk.ai/setup/#bots).

### Can I add standalone AI apps or Slack thread bots? {#standalone-bots}

Not yet. Bots and AI chats work only with standalone conversations that Beeper Desktop lists as their own chat.

## Privacy & Data {#privacy}

### Does Quiet Signal see my emails, chats, voice, or files? {#privacy-data}

No. Your PC companion runs on your own machine over your private Tailscale network, and cloud AI or market APIs only run under keys you add yourself. Optional anonymous usage counts and crash reports are off by default, and there are no ads. [Read the Privacy Policy](https://huddesk.ai/privacy/).

### What data does Quiet Signal keep when I buy Premium? {#premium-data}

Polar processes payments and taxes as merchant of record; Quiet Signal never sees your payment card details. Quiet Signal's Cloudflare key server stores only your key status, grant dates, Polar order ID, and checkout email — never your app content. [Privacy Policy: Premium orders](https://huddesk.ai/privacy/#premium-orders-and-supporter-keys).
