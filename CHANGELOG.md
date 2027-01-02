# HUD Desk changelog

What changed in each HUD Desk version, newest first. Betas reach testers first; a version marked
**public release** is the one published on Even Hub for everyone. Dates are the day the build was made (UTC).

This file is the one source: the README's "What's new", the website's changelog page and the app's
Settings > Help > What's new are generated from it (`npm run changelog`). To add a version, run
`node scripts/changelog-add.mjs <version> "<text>"`.

## 1.0.556 — 2027-01-02

- The Native and Scroll rows in the Fonts menu sit closer together, so one more font fits on the first page.

## 1.0.555 — 2027-01-02

- Native scroll now applies to Email and Reader only. Chats, bots and AI Chats turn pages, which is more reliable.

## 1.0.554 — 2027-01-02

- Updated HUD layouts and settings.

## 1.0.553 — 2027-01-01

- Native scroll reaches the end of long new chat messages, and keyboard arrows move one row or one page. Lists no longer cut off their last row. Fonts menu rows line up. The listening animation is smoother on more HUD styles.

## 1.0.552 — 2027-01-01

- A long new message in an open chat now opens at its first line, so you read it from the top. Short replies stay on the last page.

## 1.0.551 — 2027-01-01

- Live chat refresh now works with the phone locked or in another app, and starts when a chat has a message from the last 2 minutes, whoever sent it.

## 1.0.550 — 2027-01-01

- Open chats now check for new messages for 2 minutes after you send one, with Live shown in the bottom row. Photos look smoother on the glasses. The web reader hands a page to another browser when one has no open window.

## 1.0.549 — 2026-12-31

- Optional anonymous usage counts and error reports: off until you turn them on in Settings > Privacy.

## 1.0.548 — 2026-12-31

- Reliability improvements and small fixes.

## 1.0.547 — 2026-12-31

- Set up HUD Desk starts with your Premium status and a Get a supporter key button. The keyboard button sits in the header corner. Step-by-step setup guides open from each setup item.

## 1.0.546 — 2026-12-31

- News feeds settings are compact: one line per feed, tap to open. Calendar events can be changed and deleted after review. Following a Reddit user now loads their posts.

## 1.0.545 — 2026-12-31

- Voice note transcription frees its memory when idle. Reliability improvements.

## 1.0.544 — 2026-12-31

- HUD styles show the glasses battery in the bottom gauge by default. Reliability improvements.

## 1.0.543 — 2026-12-30

- Get a supporter key now opens the checkout in one tap.

## 1.0.542 — 2026-12-30

- Premium can now be bought in Settings > Supporter. Reader can follow a Reddit user's posts and new replies. HUD styles keep their day look with moderate Extra dimming.

## 1.0.541 — 2026-12-30

- Battery log counts time while the glasses screen sleeps and can copy its readings. Swiping between modules is faster. Native text scrolling now works in Messaging, Email and AI Chat.

## 1.0.540 — 2026-12-30

- Battery log now counts time while the glasses screen sleeps and shows how many readings it took. Reader native scrolling reaches the end of long articles. Power saver lists its linked settings in one card.

## 1.0.539 — 2026-12-30

- Free and trial users can leave a one-time tip from Settings > Supporter. Fixes and reliability improvements.

## 1.0.538 — 2026-12-30

- Long email drafts now page on the glasses while you edit and review them. New in Settings > Privacy: optional anonymous usage counts and error reports, off unless you turn them on. Update the PC bridge.

## 1.0.537 — 2026-12-30

- New font choice: Native text, scrolling. Reader articles, Email, Messaging and AI Chat scroll smoothly instead of turning pages. Coding keeps page turns.

## 1.0.536 — 2026-12-30

- Mail drafts: swipe left on the phone to delete a draft, with Undo; tap a draft to edit it on the phone or glasses, and send it after review. News articles that arrive as a preview now say how to get the full article. Update the PC bridge.

## 1.0.535 — 2026-12-30

- Your build: the assistant's reply screen on the glasses now updates as you type, with no full-screen redraw, and the / command list shows on one screen.

## 1.0.534 — 2026-12-29

- Your build: the assistant gets keyboard replies on the glasses, a slash menu like a terminal, question cards, and a tidier phone page. Power saver no longer hides page titles. HUD Desk folders can now live in one Documents\HUD Desk folder.

## 1.0.533 — 2026-12-29

- AI chat now reads long PDFs to the end. Filling a PDF form needs a clear request from you in your message. Your build: the assistant can save chat files and fill PDF forms in a folder you choose.

## 1.0.532 — 2026-12-29

- Safer assistant actions in your build: email drafts and chat sends now show a full review card (recipients, full text, files) before anything is written or sent. Fixes and reliability improvements.

## 1.0.531 — 2026-12-29

- New Power saver switch in Settings: turns down the features that use the most battery and puts everything back when you turn it off. AI chat can now read PDFs sent in your chats; Premium workspace chats can save chat files and fill in PDF forms.

## 1.0.530 — 2026-12-29

- Mail: choose several filters at once, such as Inbox and Drafts; hold a filter or press Shift+Enter to pick only that one. Faster on the glasses: the working spinner sends far less over Bluetooth, and switching modules answers at once.

## 1.0.529 — 2026-12-29

- Bots page keys work like Messaging: r replies, / opens commands, arrows, Enter, Esc and 1-9. Mail Drafts: delete a draft with e, # or Del, or from the ring menu; z undoes. Chats can now receive JPG and Office files. The working spinner no longer overlaps its label.

## 1.0.528 — 2026-12-28

- When Krakora offers numbered choices, you can now answer from a keyboard: press 1 to 9, or use the arrows and Enter. Esc cancels. Voice and the ring still work, even while Krakora is listening.

## 1.0.527 — 2026-12-28

- Mail has a Drafts filter right below Inbox. Ctrl+0 to Ctrl+8 now open every module in rail order, with Settings on Ctrl+8, and the Commands menu shows each shortcut. AI drafts also work with non-Gmail mailboxes. New FAQ on adding bots and AI chats.

## 1.0.526 — 2026-12-28

- The phone AI Chat page now shows the same list as your glasses, and Markets follows the ticker you open on the G2. Replies say which chat they go to before you send. On Bots, the Add row is simpler and the top row is tidier.

## 1.0.525 — 2026-12-28

- Krakora's text on module pages is larger and the same size everywhere. Home screens keep their own style.

## 1.0.524 — 2026-12-28

- The phone app gets a Bots page and button, in the same order as the glasses, and the two stay in sync. The ring moves through the page first, then onto Krakora's Menu. Messages to slow chats such as Muse no longer show as failed.

## 1.0.523 — 2026-12-28

- Pick chats such as Meta AI to show on the AI Chat page. The ring and glasses keep working while Krakora listens. The Add bot list marks likely bots as Suggested.

## 1.0.522 — 2026-12-28

- New Bots page on the glasses: mark any chat as a bot (Muse, Hermes and others) and talk to it with hold-to-dictate. Quick settings moved to the phone. Screen timeout now offers 5 min instead of 30 s.

## 1.0.521 — 2026-12-28

- Dictating on an app page now ends on the usual review list: send, keep dictating, edit or cancel. Assistant chats can search the web when web search is on in Settings.

## 1.0.520 — 2026-12-27

- Dictation on the glasses always works the same way: tap and hold to talk, let go to stop. Coding repo pages show one row per session with its worktree and agent. The phone preview shows highlighted rows. Chats that search your mail and messages answer properly again. Update the PC bridge.

## 1.0.519 — 2026-12-27

- A long press on a chat thread page on the glasses starts dictation again, so you can keep chatting.

## 1.0.518 — 2026-12-27

- AI Chat no longer shows a duplicate chat row for a built-in assistant's working conversation. Update the PC bridge.

## 1.0.517 — 2026-12-27

- Dictation runs up to 10 minutes and ends with Send, Continue dictation, Edit or Cancel. Coding lists Grok Build, Cursor and Antigravity sessions started outside Orca. Weather uses your free OpenWeather key. Settings are tidier. Quick replies are gone. Update the PC bridge.

## 1.0.516 — 2026-12-26

- Behind-the-scenes groundwork. No change for HUD Desk users.

## 1.0.515 — 2026-12-26

- Fix: when AI Chat sends a file to your WhatsApp, it now tells you whether it was sent, failed or is still unconfirmed, instead of only queued. Update the PC bridge.

## 1.0.514 — 2026-12-26

- Gmail requests are now paced so a busy moment no longer locks your mailbox out for a while, and opening Email goes first. Update the PC bridge.

## 1.0.513 — 2026-12-26

- The keyboard button now stays fixed in the top right corner. Coding groups every repo's sessions together, with one View menu for grouping, sorting and filters, and no more duplicate sessions. Gmail waits and tells you when it will retry if Google limits requests. Update the PC bridge.

## 1.0.512 — 2026-12-26

- Settings > AI Chat: search models as you type, clearer engine names in a better order, and a new Grok Build engine for your PC. The floating keyboard button no longer narrows the page and stays red while the keyboard is off. Update the PC bridge.

## 1.0.511 — 2026-12-26

- New installs now open in Demo with every module filled in, then a guided setup in Settings: one step at a time, easiest first, with a test and fixes when you connect your PC. Each module keeps its sample data until you set it up.

## 1.0.510 — 2026-12-26

- The keyboard button now stays at the top right while you scroll, so you can switch the Bluetooth keyboard on or off from anywhere on the page.

## 1.0.509 — 2026-12-25

- Free tastes: on the free version you get 10 Ask AI uses a month and 50 Krakora voice commands a day. Settings > Supporter shows what is left. Premium, trial and early installers have no limits.

## 1.0.508 — 2026-12-25

- New: Settings > Supporter shows your access. If you installed before this update, every feature stays free until 30 June 2027. New installs get a 14-day Premium trial, then the free version. Company pages: the first page is free for everyone. Live dictation and message translation are free.

## 1.0.507 — 2026-12-25

- Behind-the-scenes groundwork. No change for HUD Desk users.

## 1.0.506 — 2026-12-25

- PC bridge maintenance and tidier internals. Update the PC bridge.

## 1.0.505 — 2026-12-25

- Assistant groundwork on the PC bridge is updated: Telegram levels, names-only previews, Pin and Mute per sender, and replies drafted ahead. It stays off until its setup arrives in a later beta. Update the PC bridge.

## 1.0.504 — 2026-12-25

- Groundwork for an assistant, a daily brief of what needs you, is now in the PC bridge. It stays switched off until its setup arrives in a later beta. Update the PC bridge.

## 1.0.503 — 2026-12-25

- Krakora now shows in the bottom row of every page instead of a box, so it never covers the page; the HUD home keeps its panel. On Compare fonts, say next or previous page, and page 2 no longer repeats Native.

## 1.0.502 — 2026-12-25

- Krakora's phone Understanding (TypeSafe Jev on OpenRouter) answers again: it ran out of room before replying, so missed phrases always came back as not a command.

## 1.0.501 — 2026-12-25

- Long-press in an article opens its chat and starts dictation in one go; going back opens the chat at its last page, and each article keeps one chat. New chat and Branch chat are in every AI chat.

## 1.0.500 — 2026-12-25

- Opening a project in Coding now puts the pointer on its main session, and sessions in other worktrees show their own names instead of Terminal 1. Update the PC bridge.

## 1.0.499 — 2026-12-25

- Long-press while reading to ask AI about the article; asking again returns to that chat, with New chat and Branch chat. A Reader hold never deletes. Send to a chat is now Forward to. Simpler voice settings, reliable Krakora sounds. Update the PC bridge.

## 1.0.498 — 2026-12-25

- Long Coding sessions now page back through the whole conversation instead of the last screen or two. Screenshots leave out the Krakora popup and menus. Update the PC bridge.

## 1.0.497 — 2026-12-25

- Coder, Day Planner and Everything are refreshed: Coder gets a group of six usage gauges, Day Planner returns to its earlier layout, Everything drops the mail gauge. The older Compact HUDs are gone. Krakora can use an optional AI to understand phrases it misses (off by default).

## 1.0.496 — 2026-12-25

- Krakora's phone Understanding (TypeSafe Jev on OpenRouter) answers again: it had been running out of room before replying, so unmatched phrases always came back as not a command.

## 1.0.495 — 2026-12-25

- The Coding session list now matches Orca and shows each session by its own name. On a Mac, select text or copy it and send it to the Reader from the Services menu; the iPhone shortcut takes text too. Update the PC bridge.

## 1.0.494 — 2026-12-25

- The Messaging module now shows as MSG on the HUD, and Krakora opens it when you say messages, messaging or MSG. AI chat still opens AI Chat.

## 1.0.493 — 2026-12-24

- Screenshots now come out black on white by default, ready for email and documents. In Settings you can switch to the glasses look or the HUD over your preview scene.

## 1.0.492 — 2026-12-24

- Say 'Krakora, archive' to archive the open or selected email. Krakora also understands everyday phrases like 'open my emails', 'go to coding' or 'show me messaging' for every module.

## 1.0.491 — 2026-12-24

- Take a screenshot of your glasses with Ctrl+Shift+S, the Actions menu, or by saying 'take screenshot', then send it to your WhatsApp or as an email draft. A copy is always saved on your PC.

## 1.0.490 — 2026-12-24

- While you dictate, the glasses now follow your words onto the next page. Three new Compact HUD layouts and shorter layout names. Pi, OpenClaude and OpenCode sessions show and answer properly in Coding again.

## 1.0.489 — 2026-12-24

- Long dictation now sends everything you said, and the review screen pages back and forth by swipe. Say 'open 2' to pick a row. Cursor CLI sessions read cleanly with answerable choices; Grok Build replies show again. Chat PDFs can go to Reader. Dogi fonts removed.

## 1.0.488 — 2026-12-24

- Krakora pops up faster in one corner. Coding shows each coordinator once with its workers and short tags CC, CX, AGY, CU. Markets puts FMP first. Mail adds Compose and page keys; Ctrl+PgUp/PgDn or Tab switch modules; AI Chat drops Select models.

## 1.0.487 — 2026-12-24

- Simpler Voice settings: Krakora and dictation each have one Speech to text list, streaming or not, with each choice's key under it. Clean dictation and Gemini voice are gone. Cantonese voice notes moved to Messaging, Calendars to Chat; Add a mailbox is in Email.

## 1.0.486 — 2026-12-24

- Saying Krakora on its own during the command countdown now restarts it, also when the word is heard as a near miss like Cricora or Corkora.

## 1.0.485 — 2026-12-24

- Settings > Markets explains the two ways to get an FMP key: open it here in the Even app, or copy the link for your browser, both with 20% off paid plans. The page the link opens now matches the huddesk.ai look.

## 1.0.484 — 2026-12-23

- Stocks opened with Krakora appear at once instead of after the command countdown. Ask AI is first in every menu and Extra dimming sits next to Brightness. huddesk.ai shows the Quiet Signal logo.

## 1.0.483 — 2026-12-23

- New installs start in the Nord colour theme with the office background; your own theme and background choices stay as they are.

## 1.0.482 — 2026-12-23

- Ask AI PDFs get a fine Nord orange rule under the cover and page headers, with a few matching accents.

## 1.0.481 — 2026-12-23

- Ask AI PDFs now use the Nord look: a calm navy cover band, clean charts and Plus Jakarta Sans type.

## 1.0.480 — 2026-12-23

- Ask AI PDFs have a new look: a clean research layout in the huddesk.ai Tokyo Night colours, with key-figure chips, numbered sections and sources.

## 1.0.479 — 2026-12-23

- Krakora works on every glasses screen: say a row's name or number in any list, including fonts. Say Krakora again to restart the countdown. The Local model Understanding option is removed.

## 1.0.478 — 2026-12-23

- Ask AI documents: proper line and column charts with source lines, compact tables, and documents that fit the page count you ask for. huddesk.ai has pricing, terms, refund and privacy pages.

## 1.0.477 — 2026-12-23

- Krakora has its own voice engine (PC GPU by default), a sound when it starts listening and when it heard you, and live words with streaming voice. Understanding is off by default. Voice settings are shorter; test recordings moved to Diagnostics.

## 1.0.476 — 2026-12-23

- Settings: one Voice card for Krakora, voice to text and dictation cleanup. Optional streaming voice (ElevenLabs), ready ~0.3 s after you stop. Choice rows work like Reader tabs. Get 20% off FMP through HUD Desk's link.

## 1.0.475 — 2026-12-23

- Krakora understands commands much better: it now uses the same speech model as dictation. New on the glasses: Quick settings (CFG in the menu); the glasses no longer freeze while phone Settings is open. More speech models, spoken edits like 'scratch that', more plan usage.

## 1.0.474 — 2026-12-23

- Coding: Orca workers sit under their main chat and show when they need you. Sessions and Sort work like Reader tabs. Settings: Chat and AI settings, model lists on one line. New speech model MAI-Transcribe 2 (update the bridge on your PC).

## 1.0.473 — 2026-12-22

- New HUD layouts: Coder, Day Planner and Everything are redrawn compact and pushed to the edges, so the middle of your view stays clear. The style list now uses short names: Investor, Coder, Day Planner, Everything, Clear View.

## 1.0.472 — 2026-12-22

- My HUDs: keep your own HUD designs, import one from a file or a share link, and share yours. Make them in the HUD editor (huddesk.ai), which now exports ready-to-share designs.

## 1.0.471 — 2026-12-22

- Behind the scenes: groundwork for a single HUD Desk app. Nothing changes in how you use it. The HUD editor now has sliders for every position and size, also on phones.

## 1.0.470 — 2026-12-22

- If HUD Desk cannot reach your computer after an Even app update, Settings now tells you to reinstall the HUD Desk bridge, with a link to download it.

## 1.0.469 — 2026-12-22

- Important: the Even app 2.5.1 update stops older HUD Desk bridges from connecting (Offline, Failed to fetch). Reinstall the HUD Desk bridge on your computer from huddesk.ai (Setup), then force-stop the Even app once and open HUD Desk again.

## 1.0.468 — 2026-12-22

- Cleaner HUD: the busy styles that covered your view are gone. Vector Ledger now comes in six layouts (Investor, Coder, Day Planner, Everything, Clear View), plus Capital Maven.
- Markets: ten stock pages with price, 52-week history, stats, analysts, earnings, financials, valuation and company model.

## 1.0.467 — 2026-12-22

- Store update from the public 1.0.300: cleaner HUD (the busy styles that covered your view are gone; Vector Ledger now comes in six layouts) and new Markets stock pages with price, ranges, stats, analysts, earnings and financials.

## 1.0.466 — 2026-12-22

- Markets quote pages (valuation, estimates, earnings, segments, analysts) are now Premium. HUD Desk keeps the watchlist, intraday charts, spoken lookup and Ask AI.

## 1.0.465 — 2026-12-22

- Krakora now listens on your phone, so the choice box appears almost at once, also on mobile data. Commands like one, two, dictate and menu are recognised faster and more reliably.
- Dictation no longer gets stuck on Listening when the phone screen turns off.
- Settings: cloud vocabulary hints are now a normal switch under Audio model.

## 1.0.464 — 2026-12-21

- Settings: new card order (Connect to computer first, then Glasses preview and the tinted module cards). My data has a switch per source, including Bloomberg and FMP.
- Voice to text: no more Prefer row, the cloud list shows speech-to-text models, and new Clean dictation (off by default) tidies dictated messages, showing your raw text first.

## 1.0.463 — 2026-12-21

- AI Chat can now make Word, Excel, PowerPoint and PDF files, also with My data on, and send a note or file to you: your own email, your WhatsApp self-chat, or your own Telegram bot (set it up in Settings > AI Chat > Send to me). It never sends to anyone else.

## 1.0.462 — 2026-12-21

- Ask AI on a Markets quote page now gets the day's numbers (last price, previous close, change, open, high, low, volume) and an intraday summary, and can look up quotes, intraday and daily prices from your Markets source. A live price is no longer shown as the last close.

## 1.0.461 — 2026-12-21

- Ask AI: while a chat waits for your question, the bottom line now shows the hold-to-talk hint next to Krakora. It hides while the AI is answering.

## 1.0.460 — 2026-12-21

- Ask AI: when you open a new Ask AI chat from a menu, the HUD home, a Markets quote page or Ctrl+I, you can now choose the engine, model, effort and My data before it starts. It remembers your last choice, and Start is selected first. A spoken question still starts at once.

## 1.0.459 — 2026-12-21

- Ask AI: when you open a new Ask AI chat from a menu, the HUD home, a Markets quote page or Ctrl+I, you can now choose the engine, model, effort and My data before it starts. It remembers your last choice, and Start is selected first. A spoken question still starts at once.

## 1.0.458 — 2026-12-21

- Maintenance release.

## 1.0.457 — 2026-12-21

- Faster dictation: your recording is no longer sent twice after the live preview, so the text appears sooner. Voice hint words now stay out of web addresses and logs.

## 1.0.456 — 2026-12-21

- Cancel Krakora at any moment: double-tap the ring or the glasses, press Esc, or say cancel, stop or never mind, even at the end of a sentence. Nothing is sent or switched, and the glasses show Cancelled.

## 1.0.455 — 2026-12-21

- AI Chat can now use your own data: news feeds, saved articles and documents (such as broker research PDFs), your PC library, mail and chats. One My data switch in AI Chat, on every AI engine.

## 1.0.454 — 2026-12-21

- Settings now work when your glasses are off or out of battery, including Send pages and the iPhone and iPad shortcut steps. You can dictate replies to Orca chat sessions when they are waiting for you.
- Krakora understands 'main menu', 'back to main', 'voice menu' and 'voice controls', and can detect which language you speak. New: Settings > Voice > Record test sentences, to help improve dictation.

## 1.0.453 — 2026-12-20

- iPhone and iPad: send articles to the Reader from the share sheet with an Apple Shortcut. Settings > Reader > Send pages to HUD Desk has the steps and copy buttons.

## 1.0.452 — 2026-12-20

- Answering a Claude Code question now takes one tap per answer and one to submit. Say Krakora: the popup names each page's real actions, adds Dictate, and saying a number or word runs it.

## 1.0.451 — 2026-12-20

- Say Krakora, fonts to open the font page. Headings inside every Settings card and module page now share one clear style, never smaller than the text below them.

## 1.0.450 — 2026-12-20

- Tidier Reader settings: one PC files list shows which folder imports new files and which you browse, the send setup code shows once, and Fetch through the PC's Chrome moved to News feeds. Add to Reader has a shortcut at the top of the Reader page.

## 1.0.449 — 2026-12-20

- Fixed: the Send to HUD Desk bookmark was too long for Chrome on Android, which cut it off when pasted. It is now shorter in every language. If you added it before, delete it and add it again from Reader > Add to Reader.

## 1.0.448 — 2026-12-20

- Saving articles without the PC is simpler: one Send to HUD Desk bookmark in your phone's Chrome, and one Add to Reader card on the phone to paste an article or open a file. Markets key sign-up links now open through huddesk.ai.

## 1.0.447 — 2026-12-19

- Reader without the PC: save web articles from your phone's Chrome with the Save to HUD Desk bookmark and Paste article, or open a PDF from your phone. They read on your glasses, offline too, and join your PC library when it is back.

## 1.0.446 — 2026-12-19

- The HUD Desk website is now huddesk.ai. Links in the app (help, what's new, data sign-up links) point there; old links still work.

## 1.0.445 — 2026-12-19

- The wake word is now just Krakora (saying Okay Krakora still works). It no longer starts the phone's own assistant.

## 1.0.444 — 2026-12-19

- New wake word: say Okay Krakora instead of Hey Jarvis. It runs on our own voice model. The assistant name is one setting in Settings, Voice. Advanced: load your own wake-word model file. The voice commands page is one section.

## 1.0.443 — 2026-12-19

- Keyboard button: just two states. Red means keyboard off, tap to connect; a green outline means keyboard on. It turns green as soon as you tap it, and typing in a reply now counts as the keyboard working.

## 1.0.442 — 2026-12-19

- Keyboard button: solid red when the keys are not reaching the app, a green outline when they are, in every colour theme. Typing no longer turns it red. The old default colour theme is back as HUD Desk Classic.

## 1.0.441 — 2026-12-19

- Coding: when a session's reply ends with a numbered list of options, you can pick one with the ring, a number key or by saying the number, on the glasses and the phone.

## 1.0.440 — 2026-12-18

- AI Chat: one Claude and one Codex, with switches for files, running code and web search. A chat is only created when you ask something. Ask AI is now in the Messaging, Email, Reader and Coding menus, on the HUD home and on a Markets quote page. Ctrl+I opens Ask AI.

## 1.0.439 — 2026-12-18

- Fixes: the Jarvis status no longer cuts off in larger fonts, Coding status lines shorten cleanly, number keys pick Claude's questions, and Coding replies no longer show Markdown symbols.

## 1.0.438 — 2026-12-18

- Usage now includes Cursor and Gemini (Antigravity), on the Coding Usage page and in Hey Jarvis.

## 1.0.437 — 2026-12-18

- Hey Jarvis answers personal questions without AI: Claude usage, catch me up, email from a name, latest from a name. Say 'ask AI' to open Ask AI, or 'ask AI' plus your question to send it.

## 1.0.436 — 2026-12-18

- Dogi fonts have more space between lines. Command menus show every row. Number keys and the ring now pick choices in the Jarvis popup.

## 1.0.435 — 2026-12-18

- New small 8-pixel fonts: Dogi and Dogi Pixel. Pony is removed (it switches to Helv 17). Ctrl+Shift+F opens the font page.

## 1.0.434 — 2026-12-18

- Some fonts and themes have new names: Helv, Sans Serif 20, Pony and Code Dark Modern.

## 1.0.433 — 2026-12-18

- Chats you read now stay read straight away, and the HUD unread count drops at once. Colour themes have new names: Terminal Amber, Terminal Navy, Noir Gold, Neon Magenta and Editor Dark.

## 1.0.432 — 2026-12-18

- HUD home menu: switch names between full names and initials.

## 1.0.431 — 2026-12-18

- Messaging search: clear a search from the glasses or the phone, the phone shows the Filter row, and going back from a voice search returns to your chats.

## 1.0.430 — 2026-12-18

- Coding now lists Claude Code sessions from the editor extension's side panel (VS Code, Cursor, Antigravity), tagged IDE. Update the PC bridge to get them.

## 1.0.429 — 2026-12-18

- 'Act as if there is no PC bridge' now switches each module to its no-PC provider (Chesly, Twelve Data/FMP, OpenRouter) and restores your previous sources when you turn it off.

## 1.0.428 — 2026-12-18

- Messaging has a Search row at the top: type with Ctrl+F on a keyboard, or tap and hold to say a name. Similar names show as a numbered list to pick from, and you can spell a name out.

## 1.0.427 — 2026-12-18

- Markets: the extra Charts button is gone. The update banner text is centred.

## 1.0.426 — 2026-12-18

- Chesly: reply all to emails from the glasses, unread counts and messages on the HUD home, and tidier Chesly settings that show which source each module uses.

## 1.0.425 — 2026-12-18

- Pairing is easier: a Start menu shortcut shows the code and a QR code.

## 1.0.424 — 2026-12-18

- Pairing is simpler: one pairing code field, clearer messages, and exact PC steps in the setup guide.

## 1.0.423 — 2026-12-18

- Messaging with Chesly: code HUDDESK gives 20% off a Chesly API plan for the first year, plus clearer privacy facts.

## 1.0.422 — 2026-12-17

- Markets on the glasses credits FMP when FMP supplies the data.

## 1.0.421 — 2026-12-17

- Markets: easier key sign-up, with a link you can open in Chrome.

## 1.0.420 — 2026-12-17

- Messaging and Email without a PC: connect your own Chesly account.

## 1.0.419 — 2026-12-17

- Settings > Help: Support HUD Desk.

## 1.0.418 — 2026-12-17

- Markets opens instantly for your watchlist: its history is cached on your PC or phone and only new data is fetched.

## 1.0.417 — 2026-12-17

- New look: a cleaner, more compact design, and 8 colour themes to choose from in Settings > Appearance.

## 1.0.416 — 2026-12-17

- Markets share in two taps: pick where to send and it goes.

## 1.0.415 — 2026-12-17

- Sign-up links open with one tap, and HUD Desk reopens where you left it.

## 1.0.414 — 2026-12-17

- Markets share: a tighter page layout, with tables and charts side by side.

## 1.0.413 — 2026-12-17

- Markets share: page images arrive in WhatsApp as one album of A4 pages.

## 1.0.412 — 2026-12-17

- Markets share: the Images choice now sends page images, and text tables line up in email.

## 1.0.411 — 2026-12-17

- Markets share: one PDF (or page images, or text) in one message, to any of your connected mailboxes or your WhatsApp.
- HUD home: show chat and coding names as initials to fit more of each message.

## 1.0.410 — 2026-12-17

- The full changelog opens inside the app, and links that would leave the app show the address to copy instead.

## 1.0.409 — 2026-12-17

- HUD home: messages and Coding update within seconds instead of once a minute.

## 1.0.408 — 2026-12-17

- Hey Jarvis understands commands better when speech is misheard, such as "AI chet" for AI Chat.

## 1.0.407 — 2026-12-17

- Maintenance release.

## 1.0.406 — 2026-12-17

- Fixes and polish.

## 1.0.405 — 2026-12-17

- Fixes and polish. Sound effects play more reliably.

## 1.0.404 — 2026-12-17

- Fixes and polish. HUD Desk now asks for camera and photo access, used only when you tap to take or pick a photo.

## 1.0.403 — 2026-12-16

- Fixes and polish.

## 1.0.401–1.0.402 — 2026-12-16

- Fixes and polish.

## 1.0.400 — 2026-12-16

- Fixes and polish.

## 1.0.399 — 2026-12-16

- Fixes and polish.

## 1.0.398 — 2026-12-16

- Fixes and polish.

## 1.0.397 — 2026-12-16

- New: a running changelog. Settings > Help > What's new lists recent versions, the phone shows a short note after each update, and the full history is on the website.
- Fixed: AI Readout and AI Labels on Messaging pictures failed with every engine (bad request). The local model is now picked by its picture-reading ability.

## 1.0.396 — 2026-12-16

- Fixes and polish.

## 1.0.395 — 2026-12-16

- Hey Jarvis waits for you to start speaking: choose 3, 5, 10 or 15 s under Settings > Hey Jarvis > Wait for a command (default 5 s), counted from when the cue appears.
- Long commands are no longer cut short when you start late.

## 1.0.394 — 2026-12-16

- Hey Jarvis has a new look: a centred box on every screen shows what it heard and the result, without covering or erasing the page.
- On the HUD home, the Jarvis panel shows its state and your newest words on separate rows.

## 1.0.393 — 2026-12-16

- Fixed: Hey Jarvis could stay on 'Even app is hidden' after an app update.

## 1.0.392 — 2026-12-16

- Jarvis notices the end of a command more reliably, and a wake word with nothing after it ends after 1.5 seconds.
- Saying the wake word again while Jarvis listens now gets a reply.

## 1.0.391 — 2026-12-16

- New glasses screen timeout (Settings > Glasses display): the glasses show a blank page after the time you choose, and the next touch brings the page back without acting on it. The default is Never.

## 1.0.390 — 2026-12-16

- Jarvis understands looser wording through TypeSafe Jev or a local model on your PC.
- Removed: the OpenRouter nano option for Jarvis Understanding (a saved choice becomes Off).

## 1.0.389 — 2026-12-16

- Hey Jarvis is now for navigation only: open modules, pages and rows by voice. Anything else gets 'Not a navigation command'.
- Removed: stock lookup and price questions by voice, and sending a spoken question to AI Chat.
- Shorter listening window, and clearer labels while Jarvis waits.

## 1.0.388 — 2026-12-16

- Hey Jarvis accepts longer commands, tells you which source answered, and stops with a spoken exit word.
- AI Chat starts from a voice command only when you ask for it or confirm.

## 1.0.387 — 2026-12-16

- Markets lookup finds securities in every asset class (stocks, indexes, currencies, commodities and more).

## 1.0.386 — 2026-12-16

- Spoken stock lookups open the company's primary listing.

## 1.0.385 — 2026-12-16

- Voice-to-text through OpenRouter uses its own audio model.

## 1.0.384 — 2026-12-16

- The glasses show how sure Jarvis Understanding was of a command.
- TypeSafe Jev can use your AI Chat OpenRouter key, and a spoken lookup opens the quote and chart.

## 1.0.383 — 2026-12-16

- Fixes and polish.

## 1.0.382 — 2026-12-15

- The HUD shows '[Hey Jarvis] to wake' captions, and the HUD style list has two columns.

## 1.0.381 — 2026-12-15

- Spoken stock lookups match by sound, try your sources in order and offer a choice when the name is unclear.

## 1.0.380 — 2026-12-15

- New AI Chat engine Codex (workspace), and a workspace chat can switch between Claude and Codex.

## 1.0.379 — 2026-12-15

- Spoken stock lookups work with Bloomberg.

## 1.0.378 — 2026-12-15

- Fixes and polish.

## 1.0.377 — 2026-12-15

- Jarvis Understanding can use TypeSafe Jev through your PC.

## 1.0.376 — 2026-12-15

- Jarvis Understanding: Hey Jarvis follows loosely worded commands, not only the exact phrases.
- Open a stock by saying its name or ticker, and spoken numbers are recognised more often.

## 1.0.375 — 2026-12-15

- AI Chat can write email drafts for you. It never sends them.

## 1.0.374 — 2026-12-15

- Reader Feed: sort and filter your papers on the phone and on the glasses.
- Claude (workspace) in AI Chat can run Python and your skills, and makes Office files.

## 1.0.373 — 2026-12-15

- Head motion recovers on its own, and the phone header shows the keyboard status.

## 1.0.372 — 2026-12-15

- Reader Feed shows an unread count for each paper, with more compact rows on the phone.

## 1.0.371 — 2026-12-15

- Fixes and polish.

## 1.0.370 — 2026-12-15

- Maintenance release.

## 1.0.369 — 2026-12-15

- New voice commands page: the '?' page lists what you can say, and every long-press menu links to it.
- AI Chat's Recent chats take one line each.

## 1.0.368 — 2026-12-15

- AI Chat can read your mail and messages (read-only) when you ask about them.

## 1.0.367 — 2026-12-15

- Jarvis stays hidden while the module strip is open.

## 1.0.366 — 2026-12-15

- HUD Watch (Garmin): chat photos open again instantly.

## 1.0.365 — 2026-12-15

- The opening animation now shows on the G2.

## 1.0.364 — 2026-12-15

- New Coding Board: your Orca workspaces as columns (open, in progress, in review, done) on the glasses and the phone, and you can move a workspace between them.

## 1.0.362–1.0.363 — 2026-12-15

- HUD Watch (Garmin): more reactions for messages.

## 1.0.361 — 2026-12-15

- Choose a HUD style in Settings > HUD home.

## 1.0.360 — 2026-12-15

- HUD Watch (Garmin): reply to a message with a quote, or react to it.

## 1.0.359 — 2026-12-15

- The HUD style list offers Vector Ledger and Capital Maven.

## 1.0.358 — 2026-12-15

- New AI Chat engine Claude (workspace): Claude works on the files in a folder you choose on your PC.

## 1.0.357 — 2026-12-15

- The HUD style list offers Vector Ledger only (other saved styles fall back to it).

## 1.0.356 — 2026-12-15

- Head motion moves only the side elements of the HUD, follows full head roll, and Calibrate sits next to its switch.

## 1.0.355 — 2026-12-15

- Fixed: the head-motion HUD, with its status shown under the switch.

## 1.0.352–1.0.354 — 2026-12-14

- New head motion test in Settings > Help > Advanced > Diagnostics.

## 1.0.351 — 2026-12-14

- Test: use HUD Desk as a custom agent for 'Hey Even' (read-only), in Settings > Help > Advanced.

## 1.0.350 — 2026-12-14

- Fixes and polish.

## 1.0.349 — 2026-12-14

- HUD home: a temperature and conditions field, and a weather group.

## 1.0.347–1.0.348 — 2026-12-14

- Jarvis has a fixed spot on the HUD home in every style.

## 1.0.346 — 2026-12-14

- New opening animation while the app connects (Settings > Glasses display > Opening animation).

## 1.0.345 — 2026-12-14

- Vector Ledger: a spinning iris shows when Jarvis listens.

## 1.0.344 — 2026-12-14

- Fixes and polish.

## 1.0.343 — 2026-12-14

- Usage labels on the HUD show their reset period in every style.

## 1.0.342 — 2026-12-14

- Deep dimming keeps the HUD crisp.
- Removed: the Fast HUD trial.

## 1.0.341 — 2026-12-14

- Clean outlines with deep dimming and Night mode, and Jarvis follows the HUD theme.

## 1.0.340 — 2026-12-14

- Vector Ledger: Jarvis appears in the message rows, with an opening animation.

## 1.0.339 — 2026-12-14

- New battery log in Diagnostics, to measure battery use while Jarvis listens.

## 1.0.338 — 2026-12-14

- Trial: a faster-drawing Vector Ledger HUD.

## 1.0.337 — 2026-12-14

- New G2 display speed test in Diagnostics.

## 1.0.335–1.0.336 — 2026-12-14

- Jarvis has fixed places on every page and themed captions on the HUD, with no flashing.

## 1.0.334 — 2026-12-14

- Coding also reads sessions from Antigravity, OpenCode, Pi, OpenClaude, Grok Build and Hermes.

## 1.0.333 — 2026-12-14

- Reddit feeds follow the subreddit's own name (for example r/EvenRealities).

## 1.0.332 — 2026-12-14

- Reddit comments indent under the user name, and more Reddit pages open.

## 1.0.331 — 2026-12-14

- Every phone card folds and starts closed.
- When the glasses open on the HUD, the phone opens Settings with the glasses preview.

## 1.0.330 — 2026-12-14

- Reader Feed: a Suggested feeds section, and Reddit keeps working when its pages change.

## 1.0.329 — 2026-12-14

- Reddit: full comment threads with indents, and read marks.

## 1.0.328 — 2026-12-14

- More compact Settings and module pages on the phone.

## 1.0.327 — 2026-12-14

- Reddit comment threads, compact News cards and one-tap Chrome sign-in for papers.

## 1.0.326 — 2026-12-14

- Reddit: full lists, pictures and share links.

## 1.0.325 — 2026-12-13

- After a command, Jarvis keeps listening briefly for a follow-up.
- Fixed: the corner bar.

## 1.0.324 — 2026-12-13

- Reddit in the Reader Feed: add a subreddit like a paper.

## 1.0.323 — 2026-12-13

- Jarvis shows what it hears as you speak, and takes short commands like 'next', 'coding' or 'email'.
- Say 'page 12' or '40 percent' to jump in long pages.

## 1.0.322 — 2026-12-13

- Reorder your papers with arrows. A fresh install starts with four free papers.

## 1.0.321 — 2026-12-13

- Hey Jarvis says in red why it paused, and reconnects reliably.

## 1.0.320 — 2026-12-13

- Hey Jarvis numbers what you can pick on screen, has its own Settings card and is faster.

## 1.0.319 — 2026-12-13

- HUD style comes first in Settings, and the Settings preview takes gestures.

## 1.0.318 — 2026-12-13

- Reader: click, swipe, click to change tabs; Add free papers sits at the top.

## 1.0.317 — 2026-12-13

- HUD text size Large and Larger make only the text bigger.

## 1.0.316 — 2026-12-13

- Reader tabs: Feed, Metered, Clipped and PC Library. Feeds that only give teasers pause.

## 1.0.315 — 2026-12-13

- Test: Hey Jarvis, hands-free voice commands through your PC.

## 1.0.314 — 2026-12-13

- HUD home: a text size for small text, and a Night mode.

## 1.0.313 — 2026-12-13

- HUD Watch (Garmin): chat photos inline.

## 1.0.312 — 2026-12-13

- Start on the HUD only chooses the opening screen.

## 1.0.311 — 2026-12-13

- HUD rail swipes wrap around at the ends.

## 1.0.310 — 2026-12-13

- AI Chat answers open at their first row.

## 1.0.309 — 2026-12-13

- One-click New chat, with a Select models option.
- Markets shows demo data until you save a key.

## 1.0.307–1.0.308 — 2026-12-13

- Phone voice-to-text uses Whisper Large V3 Turbo by default; choose it under Model.

## 1.0.306 — 2026-12-12

- Phone AI Chat: voice through your PC, web search and read-only Calendar.

## 1.0.305 — 2026-12-12

- Saved keys show as saved, and phone AI Chat errors give the reason.

## 1.0.304 — 2026-12-12

- AI Chat on the phone with your own OpenRouter key, no PC needed.

## 1.0.303 — 2026-12-12

- HUD Watch (Garmin): pinned chats first.

## 1.0.302 — 2026-12-12

- Reader Back keeps your place in the headlines, the paper and the PC folder.

## 1.0.301 — 2026-12-12

- Fixed: Coding replies open at their first row again.

## 1.0.300 — 2026-12-12 — public release

Published on Even Hub on 2026-12-15. New since 1.0.233:

- HUD home adds a start screen with customizable time, weather, markets, messages, coding and AI usage.
- Markets adds a watchlist and intraday charts. Use Twelve Data and FMP keys on the phone, or Bloomberg through your PC.
- Extra dimming everywhere.

## 1.0.299 — 2026-12-12

- Updated HUD layouts and settings.

## 1.0.298 — 2026-12-12

- Reader: Fetch again on the phone and the glasses, and swipe-to-delete in the Feed works again.

## 1.0.297 — 2026-12-12

- Updated HUD layouts and settings.

## 1.0.296 — 2026-12-12

- Updated HUD layouts and settings.

## 1.0.295 — 2026-12-12

- New HUD style Capital Maven; Vector Ledger lists show seven rows.

## 1.0.294 — 2026-12-12

- Updated HUD layouts and settings.

## 1.0.293 — 2026-12-12

- Fixes and polish.

## 1.0.292 — 2026-12-12

- HUD home: the newest coding messages, in every style.

## 1.0.291 — 2026-12-12

- Updated HUD layouts and settings.

## 1.0.290 — 2026-12-12

- Settings > HUD home > Advanced: field pickers grouped by box and numbered.

## 1.0.288–1.0.289 — 2026-12-12

- Updated HUD layouts and settings.

## 1.0.287 — 2026-12-12

- Clearer wording in phone Settings, in all nine languages.

## 1.0.284–1.0.286 — 2026-12-12

- Updated HUD layouts and settings.

## 1.0.283 — 2026-12-12

- Extra dimming works everywhere: HUD home, every module, menus, Settings and pictures.
- Switch the HUD style from the HUD's long-press menu.

## 1.0.282 — 2026-12-11

- HUD style fixes, and Extra dimming in every Reader view.

## 1.0.281 — 2026-12-11

- Updated HUD layouts and settings.

## 1.0.280 — 2026-12-11

- Choose a HUD style in Settings > HUD home.

## 1.0.279 — 2026-12-11

- HUD design update: no glow, brighter lists, a larger rail.

## 1.0.278 — 2026-12-11

- Shift+Tab goes to the previous module (L and R on a small game controller).

## 1.0.277 — 2026-12-11

- HUD home: the fourth list line fits.

## 1.0.276 — 2026-12-11

- Choose what the HUD home shows in Settings > HUD home. Weather can use your phone's location.

## 1.0.275 — 2026-12-11

- New HUD home: the start screen. Double-click in a module to go back to it; double-click on it to close the app.

## 1.0.274 — 2026-12-11

- Fixes and polish.

## 1.0.273 — 2026-12-11

- Maintenance release.

## 1.0.272 — 2026-12-11

- Fixes and polish.

## 1.0.271 — 2026-12-11

- Markets opens at once from saved data and refreshes in the background; one watchlist on the phone.

## 1.0.270 — 2026-12-11

- Fixes and polish.

## 1.0.269 — 2026-12-11

- Markets settings redesigned, and index charts on free keys.
- Coding Usage shows Cursor and more providers.

## 1.0.268 — 2026-12-11

- Answer Claude Code's question dialogs from the glasses.

## 1.0.267 — 2026-12-11

- HUD Watch (Garmin): long dictations upload in parts.

## 1.0.266 — 2026-12-11

- Fixed: the Reader works in airplane mode again.

## 1.0.265 — 2026-12-11

- Markets: use Twelve Data and FMP together.

## 1.0.264 — 2026-12-11

- Fixes and polish.

## 1.0.263 — 2026-12-11

- Messaging: tap hints, a choice bar when a message has several actions, translation on demand and retry.

## 1.0.261–1.0.262 — 2026-12-11

- HUD Watch (Garmin): dictation is ready at once.

## 1.0.260 — 2026-12-11

- Coding Usage shows Antigravity.

## 1.0.259 — 2026-12-11

- Messaging: voice notes become text with a click, and translate into nine languages.
- Every ticker opens on its intraday chart.

## 1.0.258 — 2026-12-11

- Labelled axes on every Markets chart, on the glasses and the phone.

## 1.0.257 — 2026-12-11

- Coding reads the same as Orca's chat view, also for narrow panes.

## 1.0.255–1.0.256 — 2026-12-11

- HUD Watch (Garmin): dictation no longer times out, and failed sends say why.

## 1.0.254 — 2026-12-11

- Fixed: voice replies work again; the bridge says what is missing when voice cannot start.

## 1.0.253 — 2026-12-11

- Markets: FMP as a phone source.

## 1.0.252 — 2026-12-10

- Markets watchlist marks: reading, no price, moved past your threshold, seen.

## 1.0.251 — 2026-12-10

- Markets shows your Twelve Data credits and when they reset.

## 1.0.250 — 2026-12-10

- Markets: Bloomberg intraday charts on every security page.

## 1.0.249 — 2026-12-10

- The phone's glasses preview works like the ring: tap, double-tap, hold and swipe.
- Every Markets security page shows an intraday chart.

## 1.0.248 — 2026-12-10

- Markets quote pages open reliably and fit one screen.

## 1.0.247 — 2026-12-10

- Markets reads prices only when you open or refresh.

## 1.0.246 — 2026-12-10

- Markets quote pages on the glasses and the phone. Tap a ticker on the phone to open it on the glasses.

## 1.0.245 — 2026-12-10

- The phone bar shows icons only.

## 1.0.244 — 2026-12-10

- Markets without a PC: Twelve Data with your own free key.

## 1.0.243 — 2026-12-10

- Module strip: click the module button on row 0, swipe to a module and click to switch.

## 1.0.242 — 2026-12-10

- Markets estimates are shown in the price currency.

## 1.0.241 — 2026-12-10

- New Markets module: a watchlist and security pages on the glasses, a phone card and demo data.

## 1.0.240 — 2026-12-10

- Coding pages load much faster.

## 1.0.238–1.0.239 — 2026-12-10

- Hermes Agent sits last in Filter by Agent and is part of All agents.
- HUD Watch (Garmin): sharper photo zoom.

## 1.0.234–1.0.237 — 2026-12-09

- New HUD Watch (Garmin) support on the bridge: coding threads, messages with photos and dictation on your watch.

## 1.0.233 — 2026-12-08 — public release

Published on Even Hub on 2026-12-11. New since 1.0.199:

- The Reader has three tabs. Clipped: the articles you send. Feed (new): your newspapers as headline lists, free stories first, your monthly allowance shown, markers for fetched and read; add any paper by RSS or front page. PC Library: your PC's folders.
- Copies on your phone read offline, and the phone's Reader card follows the glasses.
- Settings fold into cards; choose local or cloud AI per task. Ctrl+6 opens Settings.

## Older versions

Older versions: see the releases on GitHub (https://github.com/eugene8080/hud-desk/releases).
