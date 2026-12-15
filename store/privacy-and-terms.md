# HUD Desk
## Privacy Policy
Updated 13 December 2026 | Developer: Quiet Signal

HUD Desk was called Orca Glass until 27 November 2026.

### No developer collection of app data
HUD Desk connects your glasses and phone to a companion bridge on a PC you control. Quiet Signal does not receive, collect, store, sell or share your microphone recordings, transcripts, conversations, prompts, emails, chat messages, documents, AI chats, pictures, session details or account-usage data through the app. The app has no Quiet Signal analytics, advertising or tracking service. Processing on your devices, and by services you choose under your own accounts, is not collection by Quiet Signal.

### How your data is processed
**Coding.** Session titles, conversation text, activity and available usage information travel from your PC to the app for display. The bridge uses your local agent sessions and their permissions.

**Voice.** When you start voice input for a PC bridge feature, microphone audio travels from the glasses through the Even Realities app to your PC bridge. Whisper transcribes it on your PC by default. If you select OpenRouter or Gemini under Settings → Local or cloud AI, the bridge sends the recording to that provider for transcription, under your API key. You review the transcript before it is sent; cancelling sends nothing.

**Email.** If you connect a Gmail account, the bridge on your PC reads your mailbox through the Gmail API with the permission you grant (gmail.modify) and stores that authorisation on your PC; an IMAP/SMTP account works the same way with credentials kept on your PC. Opening a thread marks it read. Archive, delete, star, unread and undo change your mailbox only when you choose them. A message is sent only after you review it and confirm. Pictures in an email open only when you open them; a picture hosted on the sender's server is then fetched from that server by your PC, so the sender may see that it was opened.

**Messaging.** If you connect Beeper Desktop, the bridge reads your chats through Beeper Desktop's local API on your PC. Opening an unread chat marks it read. A reply is sent only after you review and confirm it. Voice notes you choose to transcribe, and translations, are processed on your PC.

**Pictures.** AI Readout (a picture in an email or a chat, read out as text) uses the picture-reading engine selected under Settings → Local or cloud AI. By default that is Ollama vision on your PC. If you select Claude, Codex, OpenRouter or Gemini, the bridge sends each picture it reads to that provider under your account or API key. AI Labels uses Ollama vision on your PC.

**Reader.** On first install, News includes four free papers from BBC, CBC, The Guardian and CNN. Your PC fetches their public pages. You can remove the papers in Settings > Reader > News feeds. Your PC also fetches links and feeds you add and their articles, so the sites see your PC's internet address. If a site refuses, the bridge may read a public archive copy. "Save to Wayback" asks the Internet Archive to save a link, which makes that capture public; it runs only after you confirm. Files are read from the folders you choose on your PC; a file stored only online is downloaded by its own sync client (for example OneDrive, Dropbox or Google Drive) when you open it. PDFs are converted on your PC (Marker or the PDF text layer) unless you choose Claude or Codex for a document, or for every new PDF in Settings; the document is then processed by that provider under your own account. The "Send to HUD Desk" bookmark, the Android share sheet and the HUD Desk extension for desktop Chrome send the page you are viewing, or a link, to your PC with a key that can only add pages. For sites you list under "Fetch through the PC's Chrome", the extension opens the link in Chrome on your PC, signed in as that Chrome profile is, and sends the page to your bridge. The phone keeps copies of the documents you open and of preloaded News articles in the Even app's storage on the phone, so you can read them without your PC; these copies are sent nowhere.

**Reddit in Reader.** Your PC fetches the Reddit pages you add, through your PC’s Chrome where needed. If you add a private Reddit RSS link, the bridge stores the link on your PC, sends it only to Reddit when fetching the feed, and displays a masked address on your phone. HUD Desk does not collect Reddit passwords or session cookies.

**AI Chat on the PC bridge.** You choose the engine for each chat. The local engine (Ollama) runs on your PC. If you choose Claude, Codex, Cursor, Antigravity, Gemini or OpenRouter, your question, the chat so far and the text of the item you ask about (a document, an email thread or a chat) are sent to that provider under your account or API key. With web search on, the engine may search the web; for the local engine, search queries and fetched pages go through Ollama's web search service with your Ollama key. Keys for these bridge engines are stored on your PC.

**AI Chat with OpenRouter (phone).** If you choose this engine, HUD Desk stores the OpenRouter API key and chat history on your phone. When you send a message, the phone sends the text, conversation history and any source text you attach through Ask AI directly to OpenRouter under your API key. If you use voice, the phone sends your recording directly to OpenRouter for the audio-capable chat model or the transcription model you configured. With transcription, the reviewed text goes to the chat model when you send it. OpenRouter's terms, privacy policy and your account settings apply. Model providers have their own data practices. Any OpenRouter charges apply to your account. You can remove the key in Settings and delete saved conversations from Recent chats.
OpenRouter Privacy Policy (https://openrouter.ai/privacy) · OpenRouter Terms of Service (https://openrouter.ai/terms)

**Google Calendar.** If you connect Google Calendar for AI Chat, the bridge on your PC asks Google for three scopes: see the list of calendars you are subscribed to (calendar.calendarlist.readonly), view events on your calendars (calendar.events.readonly), and create events on calendars you own (calendar.events.owned). Tokens stay in the PC's .local folder. The bridge reads only the calendars you choose in Settings → Calendars, and only when Calendar is on for that chat. For each question with Calendar on, it sends the event titles, times, places and calendar names of that window (7 days back, 30 days ahead) to the AI engine you picked for the chat; descriptions, attendees and conference details are not sent. An event is added only after you approve it on the review page on the glasses or phone, and only to a calendar you own. Disconnect by removing HUD Desk under Google Account → Third-party connections, or by deleting the account's calendar token file on the PC (`npm run calendar:connect -- --account <id> --disconnect`).

**Mail and messages in AI Chat (draft, 2026-12-15).** Off by default. When you turn on Mail and messages for an AI chat (per chat on the glasses, or for new chats in Settings → AI Chat), the bridge on your PC searches and reads your mail (the accounts the Email module uses) and your Beeper chats for that chat's questions, read only: it does not send, archive, label, delete or mark anything read. The matching messages, their senders, dates and subjects, attachment names and the text of PDF attachments it reads are sent to the AI engine you picked for that chat, as Calendar data is: a cloud engine (Anthropic, OpenAI, Cursor, Google or OpenRouter) receives them; Ollama keeps them on your PC. Each search is bounded in the number of messages and characters. Claude (workspace) can save a PDF attachment into its working folder only when you ask it to. The bridge does not store the results or log message content.

**Markets.** You choose the market data source in Settings → Markets. With Bloomberg, the bridge on your PC reads prices, intraday bars and company fundamentals from your local Bloomberg Terminal (Desktop API) and stores the Bloomberg watchlist on your PC. With Twelve Data or Financial Modeling Prep (FMP), the phone sends your API key and the ticker symbols you view directly to Twelve Data (`api.twelvedata.com`) or Financial Modeling Prep (`financialmodelingprep.com`) under your own account (Twelve Data key in the Authorization header; FMP key in the `apikey` query parameter). Your Twelve Data and FMP keys, phone watchlists, local rate-limit counters and price baselines stay in the Even app's local storage on your phone and are never sent to Quiet Signal. Demo data uses invented companies and prices on the phone and sends nothing over the network.

**Weather on the HUD home.** Only if you choose a weather complication (temperature, conditions, wind, rain, humidity, sunrise or sunset), the app on your phone asks Open-Meteo (open-meteo.com) for the forecast at a place: your phone's location, rounded to two decimals (about 1 km) on the phone before it is sent, or a place you type in Settings → HUD home, whose name goes to Open-Meteo's place search. HUD Desk asks for your phone's location only when you pick a weather complication or press 'Use my location', keeps the rounded place on your phone, and never sends it to your PC bridge or to us. Open-Meteo sees your phone's internet address with each request, under its own terms and privacy policy. Without a location or a typed place, no weather request is made.

Microphone access enables voice input. Network access connects to the PC bridge over your Tailscale network. Location access is used only for the weather complication described above; HUD Desk does not request push-notification or direct Bluetooth access, and does not track your location. The Even Realities app manages the glasses connection under its own permissions and privacy policy.

### Your devices, accounts and service providers
Your Tailscale connection, email accounts, Google Calendar (when you connect it), Beeper account, AI providers (for example Anthropic, OpenAI, Cursor, Google, OpenRouter and Ollama), market data providers (Bloomberg, Twelve Data and Financial Modeling Prep) and the Internet Archive are used under your own accounts and choices. A confirmed instruction may be processed by the AI provider used by your selected agent or AI Chat engine; email goes through your mail provider, calendar data through Google, chat messages through the networks Beeper connects to, and market ticker queries through the market data provider you choose. This is your use of those services, not Quiet Signal collecting your content and sharing it. Those services and Even Realities have their own policies, retention settings and terms, and some of them charge for use.

### Storage and your controls
Pairing credentials, display preferences and phone-side Markets keys (Twelve Data, FMP), watchlists and call counters are stored through the Even app's local storage. Mail authorisations, calendar tokens, the Beeper token, bridge AI keys, Reader documents and bridge AI chats stay on your PC; copies of Reader documents for reading without the PC stay in the Even app's storage on your phone. Audio is buffered for transcription; the bridge does not intentionally save recordings or log transcripts, email, chat, document, calendar or AI chat content. Your agents, mail provider, Google, Beeper, AI providers, market data providers and your PC may retain content and logs according to their own configuration. Quiet Signal has no central copy of this app data to retrieve or erase.

You can stop processing by closing the app or stopping the bridge, revoke microphone access, revoke mail and calendar permissions with Google (or delete the calendar token file on the PC), revoke the Beeper token in Beeper Desktop, remove AI keys on the phone page or from your PC, remove Twelve Data or FMP keys under Settings → Markets (Remove key), delete Reader documents and AI chats from the app, remove the phone's copies under Settings → Reader → Offline reading (Clear phone copy), and manage local histories and provider records through their own controls. Uninstalling HUD Desk does not necessarily delete PC histories or records held by your providers.

### This website
The HUD Desk website counts visits with GoatCounter. For each page view it records the page, the site or link that sent you, your browser and system, screen size, language and country. It sets no cookies and does not keep your IP address. Quiet Signal uses the totals to see which pages and posts bring visitors. The app sends nothing to GoatCounter. GitHub hosts the website under its own privacy policy. The video on the home page comes from YouTube (youtube-nocookie.com) and loads only after you press play; from then on YouTube's privacy policy applies.

### Support and privacy enquiries
If you choose to email quietsignal.apps@gmail.com, Quiet Signal receives your email address and whatever you include, through Gmail. This voluntary support correspondence is separate from app operation. We use it to answer your request and keep necessary support records, not for marketing. Do not send credentials or private conversations. You can request access, correction or deletion of support correspondence at the same address, subject to applicable retention requirements. We publish an updated policy when these practices change.

---

## Terms of Use
Updated 3 December 2026 | Developer: Quiet Signal

### Scope and requirements
HUD Desk (formerly Orca Glass) is an independent fork of Orca Glass by 2ero20ne. It is a companion interface for coding agents, email, messaging, documents and AI chats on your PC, not an LLM, email, calendar or messaging service. You supply compatible glasses, the Even Realities app, a PC running the HUD Desk bridge (set up with one command on Windows or macOS), Tailscale, network connectivity and any accounts you choose to connect (agents such as Claude Code, Codex or Orca; Gmail or an IMAP account; Google Calendar for AI Chat; Beeper; AI providers). You pair your phone with your own bridge using a pairing code.

### Your control and responsibilities
Use only devices, workspaces, accounts, mailboxes, chats, documents and content you are authorised to access. Protect your pairing code and API keys, and review the selected session, message and recipients before sending. Instructions sent to an agent may cause actions on your PC or through your accounts; your agent's permissions and approval settings govern them. Cloud AI engines and web search may charge you under your provider's terms. You remain responsible for configuring them and for complying with the terms of services you use.

Speech recognition, translation, picture readouts, document conversion and AI output can be wrong. Review output and proposed actions before relying on them. Features and compatibility may change with updates to the glasses, Even SDK, agents, mail providers, Beeper or AI providers. No uninterrupted availability or support response time is promised.

### Open-source licence and attribution
The software is distributed under the MIT License. The original copyright notice is Copyright (c) 2026 2ero20ne. Preserve the applicable copyright and licence notices when redistributing copies or substantial portions. Nothing in these terms removes or restricts rights granted by the MIT License, including rights to use, copy, modify and distribute the software. Other components retain their respective licences. Quiet Signal is the name used by this fork's developer; it does not imply endorsement by the original author or Even Realities.

Source and full licence:
https://github.com/eugene8080/hud-desk

Original project:
https://github.com/2ero20ne/orca-glass

### Warranty and liability
The software is supplied "as is", under the warranty disclaimer and liability provisions in its MIT License. Nothing in this document excludes rights or liabilities that applicable law does not allow to be excluded.

### Other services and updates
Even Realities, Tailscale, your mail provider, Google Calendar, Beeper, the Internet Archive, market data providers (Bloomberg, Twelve Data, Financial Modeling Prep) and any agents or AI providers you use operate under their own terms. This document does not replace those terms. A revised version will carry a new update date. Updates do not revoke the rights already granted under the MIT License.

### Contact
Quiet Signal | quietsignal.apps@gmail.com
