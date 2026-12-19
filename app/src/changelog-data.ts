// Generated from CHANGELOG.md by scripts/changelog.mjs. Do not edit by hand: edit CHANGELOG.md and run npm run changelog.
// Settings > Help > What's new draws these entries (app/src/whats-new.ts); the text stays English in every language.
export type ChangelogEntry = {
  version: string;
  date: string;
  publicRelease: boolean;
  paragraphs: string[];
  items: string[];
};

export const RECENT_CHANGELOG_COUNT = 10;

export const CHANGELOG: readonly ChangelogEntry[] = [
  {
    "version": "1.0.447",
    "date": "2026-12-19",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Reader without the PC: save web articles from your phone's Chrome with the Save to HUD Desk bookmark and Paste article, or open a PDF from your phone. They read on your glasses, offline too, and join your PC library when it is back."
    ]
  },
  {
    "version": "1.0.446",
    "date": "2026-12-19",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "The HUD Desk website is now huddesk.ai. Links in the app (help, what's new, data sign-up links) point there; old links still work."
    ]
  },
  {
    "version": "1.0.445",
    "date": "2026-12-19",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "The wake word is now just Krakora (saying Okay Krakora still works). It no longer starts the phone's own assistant."
    ]
  },
  {
    "version": "1.0.444",
    "date": "2026-12-19",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "New wake word: say Okay Krakora instead of Hey Jarvis. It runs on our own voice model. The assistant name is one setting in Settings, Voice. Advanced: load your own wake-word model file. The voice commands page is one section."
    ]
  },
  {
    "version": "1.0.443",
    "date": "2026-12-19",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Keyboard button: just two states. Red means keyboard off, tap to connect; a green outline means keyboard on. It turns green as soon as you tap it, and typing in a reply now counts as the keyboard working."
    ]
  },
  {
    "version": "1.0.442",
    "date": "2026-12-19",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Keyboard button: solid red when the keys are not reaching the app, a green outline when they are, in every colour theme. Typing no longer turns it red. The old default colour theme is back as HUD Desk Classic."
    ]
  },
  {
    "version": "1.0.441",
    "date": "2026-12-19",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Coding: when a session's reply ends with a numbered list of options, you can pick one with the ring, a number key or by saying the number, on the glasses and the phone."
    ]
  },
  {
    "version": "1.0.440",
    "date": "2026-12-18",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "AI Chat: one Claude and one Codex, with switches for files, running code and web search. A chat is only created when you ask something. Ask AI is now in the Messaging, Email, Reader and Coding menus, on the HUD home and on a Markets company page. Ctrl+I opens Ask AI."
    ]
  },
  {
    "version": "1.0.439",
    "date": "2026-12-18",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Fixes: the Jarvis status no longer cuts off in larger fonts, Coding status lines shorten cleanly, number keys pick Claude's questions, and Coding replies no longer show Markdown symbols."
    ]
  },
  {
    "version": "1.0.438",
    "date": "2026-12-18",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Usage now includes Cursor and Gemini (Antigravity), on the Coding Usage page and in Hey Jarvis."
    ]
  },
  {
    "version": "1.0.437",
    "date": "2026-12-18",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Hey Jarvis answers personal questions without AI: Claude usage, catch me up, email from a name, latest from a name. Say 'ask AI' to open Ask AI, or 'ask AI' plus your question to send it."
    ]
  },
  {
    "version": "1.0.436",
    "date": "2026-12-18",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Dogi fonts have more space between lines. Command menus show every row. Number keys and the ring now pick choices in the Jarvis popup."
    ]
  },
  {
    "version": "1.0.435",
    "date": "2026-12-18",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "New small 8-pixel fonts: Dogi and Dogi Pixel. Pony is removed (it switches to Helv 17). Ctrl+Shift+F opens the font page."
    ]
  },
  {
    "version": "1.0.434",
    "date": "2026-12-18",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Some fonts and themes have new names: Helv, Sans Serif 20, Pony and Code Dark Modern."
    ]
  },
  {
    "version": "1.0.433",
    "date": "2026-12-18",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Chats you read now stay read straight away, and the HUD unread count drops at once. Colour themes have new names: Terminal Amber, Terminal Navy, Noir Gold, Neon Magenta and Editor Dark."
    ]
  },
  {
    "version": "1.0.432",
    "date": "2026-12-18",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "HUD home menu: switch names between full names and initials."
    ]
  },
  {
    "version": "1.0.431",
    "date": "2026-12-18",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Messaging search: clear a search from the glasses or the phone, the phone shows the Filter row, and going back from a voice search returns to your chats."
    ]
  },
  {
    "version": "1.0.430",
    "date": "2026-12-18",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Coding now lists Claude Code sessions from the editor extension's side panel (VS Code, Cursor, Antigravity), tagged IDE. Update the PC bridge to get them."
    ]
  },
  {
    "version": "1.0.429",
    "date": "2026-12-18",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "'Act as if there is no PC bridge' now switches each module to its no-PC provider (Chesly, Twelve Data/FMP, OpenRouter) and restores your previous sources when you turn it off."
    ]
  },
  {
    "version": "1.0.428",
    "date": "2026-12-18",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Messaging has a Search row at the top: type with Ctrl+F on a keyboard, or tap and hold to say a name. Similar names show as a numbered list to pick from, and you can spell a name out."
    ]
  },
  {
    "version": "1.0.427",
    "date": "2026-12-18",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Markets: the extra Charts button is gone. The update banner text is centred."
    ]
  },
  {
    "version": "1.0.426",
    "date": "2026-12-18",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Chesly: reply all to emails from the glasses, unread counts and messages on the HUD home, and tidier Chesly settings that show which source each module uses."
    ]
  },
  {
    "version": "1.0.425",
    "date": "2026-12-18",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Shared company analysis: one consistent small type size, clearer table spacing, and a divider between the last year and LTM in charts. Pairing is easier: a Start menu shortcut shows the code and a QR code."
    ]
  },
  {
    "version": "1.0.424",
    "date": "2026-12-18",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Pairing is simpler: one pairing code field, clearer messages, and exact PC steps in the setup guide."
    ]
  },
  {
    "version": "1.0.423",
    "date": "2026-12-18",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Messaging with Chesly: code HUDDESK gives 20% off a Chesly API plan for the first year, plus clearer privacy facts."
    ]
  },
  {
    "version": "1.0.422",
    "date": "2026-12-17",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Markets on the glasses credits FMP when FMP supplies the data."
    ]
  },
  {
    "version": "1.0.421",
    "date": "2026-12-17",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Markets: easier key sign-up, with a link you can open in Chrome."
    ]
  },
  {
    "version": "1.0.420",
    "date": "2026-12-17",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Messaging and Email without a PC: connect your own Chesly account."
    ]
  },
  {
    "version": "1.0.419",
    "date": "2026-12-17",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Settings > Help: Support HUD Desk, with HUD Desk+ for supporters."
    ]
  },
  {
    "version": "1.0.418",
    "date": "2026-12-17",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Markets opens instantly for your watchlist: its history is cached on your PC or phone and only new data is fetched."
    ]
  },
  {
    "version": "1.0.417",
    "date": "2026-12-17",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "New look: a cleaner, more compact design, and 8 colour themes to choose from in Settings > Appearance."
    ]
  },
  {
    "version": "1.0.416",
    "date": "2026-12-17",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Markets share in two taps: pick where to send and it goes."
    ]
  },
  {
    "version": "1.0.415",
    "date": "2026-12-17",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Sign-up links open with one tap, and HUD Desk reopens where you left it."
    ]
  },
  {
    "version": "1.0.414",
    "date": "2026-12-17",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Markets share: a tighter page layout, with tables and charts side by side."
    ]
  },
  {
    "version": "1.0.413",
    "date": "2026-12-17",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Markets share: page images arrive in WhatsApp as one album of A4 pages."
    ]
  },
  {
    "version": "1.0.412",
    "date": "2026-12-17",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Markets share: the Images choice now sends page images, and text tables line up in email."
    ]
  },
  {
    "version": "1.0.411",
    "date": "2026-12-17",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Markets share: one PDF (or page images, or text) in one message, to any of your connected mailboxes or your WhatsApp.",
      "HUD home: show chat and coding names as initials to fit more of each message."
    ]
  },
  {
    "version": "1.0.410",
    "date": "2026-12-17",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "The full changelog opens inside the app, and links that would leave the app show the address to copy instead."
    ]
  },
  {
    "version": "1.0.409",
    "date": "2026-12-17",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "HUD home: messages and Coding update within seconds instead of once a minute."
    ]
  },
  {
    "version": "1.0.408",
    "date": "2026-12-17",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Hey Jarvis understands commands better when speech is misheard, such as \"AI chet\" for AI Chat."
    ]
  },
  {
    "version": "1.0.407",
    "date": "2026-12-17",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Markets: share a company analysis to your own WhatsApp or email, from the phone or the glasses."
    ]
  },
  {
    "version": "1.0.406",
    "date": "2026-12-17",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Fixes and polish."
    ]
  },
  {
    "version": "1.0.405",
    "date": "2026-12-17",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Fixes and polish. Sound effects play more reliably."
    ]
  },
  {
    "version": "1.0.404",
    "date": "2026-12-17",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Fixes and polish. HUD Desk now asks for camera and photo access, used only when you tap to take or pick a photo."
    ]
  },
  {
    "version": "1.0.403",
    "date": "2026-12-16",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Fixes and polish."
    ]
  },
  {
    "version": "1.0.401–1.0.402",
    "date": "2026-12-16",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Fixes and polish."
    ]
  },
  {
    "version": "1.0.400",
    "date": "2026-12-16",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Fixes and polish."
    ]
  },
  {
    "version": "1.0.399",
    "date": "2026-12-16",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Fixes and polish."
    ]
  },
  {
    "version": "1.0.398",
    "date": "2026-12-16",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Fixes and polish."
    ]
  },
  {
    "version": "1.0.397",
    "date": "2026-12-16",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "New: a running changelog. Settings > Help > What's new lists recent versions, the phone shows a short note after each update, and the full history is on the website.",
      "Fixed: AI Readout and AI Labels on Messaging pictures failed with every engine (bad request). The local model is now picked by its picture-reading ability."
    ]
  },
  {
    "version": "1.0.396",
    "date": "2026-12-16",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Fixes and polish."
    ]
  },
  {
    "version": "1.0.395",
    "date": "2026-12-16",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Hey Jarvis waits for you to start speaking: choose 3, 5, 10 or 15 s under Settings > Hey Jarvis > Wait for a command (default 5 s), counted from when the cue appears.",
      "Long commands are no longer cut short when you start late."
    ]
  },
  {
    "version": "1.0.394",
    "date": "2026-12-16",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Hey Jarvis has a new look: a centred box on every screen shows what it heard and the result, without covering or erasing the page.",
      "On the HUD home, the Jarvis panel shows its state and your newest words on separate rows."
    ]
  },
  {
    "version": "1.0.393",
    "date": "2026-12-16",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Fixed: Hey Jarvis could stay on 'Even app is hidden' after an app update."
    ]
  },
  {
    "version": "1.0.392",
    "date": "2026-12-16",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Jarvis notices the end of a command more reliably, and a wake word with nothing after it ends after 1.5 seconds.",
      "Saying the wake word again while Jarvis listens now gets a reply."
    ]
  },
  {
    "version": "1.0.391",
    "date": "2026-12-16",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "New glasses screen timeout (Settings > Glasses display): the glasses show a blank page after the time you choose, and the next touch brings the page back without acting on it. The default is Never."
    ]
  },
  {
    "version": "1.0.390",
    "date": "2026-12-16",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Jarvis understands looser wording through TypeSafe Jev or a local model on your PC.",
      "Removed: the OpenRouter nano option for Jarvis Understanding (a saved choice becomes Off)."
    ]
  },
  {
    "version": "1.0.389",
    "date": "2026-12-16",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Hey Jarvis is now for navigation only: open modules, pages and rows by voice. Anything else gets 'Not a navigation command'.",
      "Removed: stock lookup and price questions by voice, and sending a spoken question to AI Chat.",
      "Shorter listening window, and clearer labels while Jarvis waits."
    ]
  },
  {
    "version": "1.0.388",
    "date": "2026-12-16",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Hey Jarvis accepts longer commands, tells you which source answered, and stops with a spoken exit word.",
      "AI Chat starts from a voice command only when you ask for it or confirm."
    ]
  },
  {
    "version": "1.0.387",
    "date": "2026-12-16",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Markets lookup finds securities in every asset class (stocks, indexes, currencies, commodities and more)."
    ]
  },
  {
    "version": "1.0.386",
    "date": "2026-12-16",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Spoken stock lookups open the company's primary listing."
    ]
  },
  {
    "version": "1.0.385",
    "date": "2026-12-16",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Voice-to-text through OpenRouter uses its own audio model."
    ]
  },
  {
    "version": "1.0.384",
    "date": "2026-12-16",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "The glasses show how sure Jarvis Understanding was of a command.",
      "TypeSafe Jev can use your AI Chat OpenRouter key, and a spoken lookup opens the full company page."
    ]
  },
  {
    "version": "1.0.383",
    "date": "2026-12-16",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Fixes and polish."
    ]
  },
  {
    "version": "1.0.382",
    "date": "2026-12-15",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "The HUD shows '[Hey Jarvis] to wake' captions, and the HUD style list has two columns."
    ]
  },
  {
    "version": "1.0.381",
    "date": "2026-12-15",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Spoken stock lookups match by sound, try your sources in order and offer a choice when the name is unclear."
    ]
  },
  {
    "version": "1.0.380",
    "date": "2026-12-15",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "New AI Chat engine Codex (workspace), and a workspace chat can switch between Claude and Codex."
    ]
  },
  {
    "version": "1.0.379",
    "date": "2026-12-15",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Spoken stock lookups work with Bloomberg."
    ]
  },
  {
    "version": "1.0.378",
    "date": "2026-12-15",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Fixes and polish."
    ]
  },
  {
    "version": "1.0.377",
    "date": "2026-12-15",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Jarvis Understanding can use TypeSafe Jev through your PC."
    ]
  },
  {
    "version": "1.0.376",
    "date": "2026-12-15",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Jarvis Understanding: Hey Jarvis follows loosely worded commands, not only the exact phrases.",
      "Open a stock by saying its name or ticker, and spoken numbers are recognised more often."
    ]
  },
  {
    "version": "1.0.375",
    "date": "2026-12-15",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "AI Chat can write email drafts for you. It never sends them."
    ]
  },
  {
    "version": "1.0.374",
    "date": "2026-12-15",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Reader Feed: sort and filter your papers on the phone and on the glasses.",
      "Claude (workspace) in AI Chat can run Python and your skills, and makes Office files."
    ]
  },
  {
    "version": "1.0.373",
    "date": "2026-12-15",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Head motion recovers on its own, and the phone header shows the keyboard status."
    ]
  },
  {
    "version": "1.0.372",
    "date": "2026-12-15",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Reader Feed shows an unread count for each paper, with more compact rows on the phone."
    ]
  },
  {
    "version": "1.0.371",
    "date": "2026-12-15",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Fixes and polish."
    ]
  },
  {
    "version": "1.0.370",
    "date": "2026-12-15",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Markets: a new analyst page for each company."
    ]
  },
  {
    "version": "1.0.369",
    "date": "2026-12-15",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "New voice commands page: the '?' page lists what you can say, and every long-press menu links to it.",
      "AI Chat's Recent chats take one line each."
    ]
  },
  {
    "version": "1.0.368",
    "date": "2026-12-15",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "AI Chat can read your mail and messages (read-only) when you ask about them."
    ]
  },
  {
    "version": "1.0.367",
    "date": "2026-12-15",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Jarvis stays hidden while the module strip is open."
    ]
  },
  {
    "version": "1.0.366",
    "date": "2026-12-15",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "HUD Watch (Garmin): chat photos open again instantly."
    ]
  },
  {
    "version": "1.0.365",
    "date": "2026-12-15",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "The opening animation now shows on the G2."
    ]
  },
  {
    "version": "1.0.364",
    "date": "2026-12-15",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "New Coding Board: your Orca workspaces as columns (open, in progress, in review, done) on the glasses and the phone, and you can move a workspace between them."
    ]
  },
  {
    "version": "1.0.362–1.0.363",
    "date": "2026-12-15",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "HUD Watch (Garmin): more reactions for messages."
    ]
  },
  {
    "version": "1.0.361",
    "date": "2026-12-15",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "All seven HUD styles are back in the HUD style list."
    ]
  },
  {
    "version": "1.0.360",
    "date": "2026-12-15",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "HUD Watch (Garmin): reply to a message with a quote, or react to it."
    ]
  },
  {
    "version": "1.0.359",
    "date": "2026-12-15",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "The HUD style list offers Vector Ledger and Capital Maven."
    ]
  },
  {
    "version": "1.0.358",
    "date": "2026-12-15",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "New AI Chat engine Claude (workspace): Claude works on the files in a folder you choose on your PC."
    ]
  },
  {
    "version": "1.0.357",
    "date": "2026-12-15",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "The HUD style list offers Vector Ledger only (other saved styles fall back to it)."
    ]
  },
  {
    "version": "1.0.356",
    "date": "2026-12-15",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Head motion moves only the side elements of the HUD, follows full head roll, and Calibrate sits next to its switch."
    ]
  },
  {
    "version": "1.0.355",
    "date": "2026-12-15",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Fixed: the head-motion HUD, with its status shown under the switch."
    ]
  },
  {
    "version": "1.0.352–1.0.354",
    "date": "2026-12-14",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "New head motion test in Settings > Help > Advanced > Diagnostics."
    ]
  },
  {
    "version": "1.0.351",
    "date": "2026-12-14",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Test: use HUD Desk as a custom agent for 'Hey Even' (read-only), in Settings > Help > Advanced."
    ]
  },
  {
    "version": "1.0.350",
    "date": "2026-12-14",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Fixes and polish."
    ]
  },
  {
    "version": "1.0.349",
    "date": "2026-12-14",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "HUD home: a temperature and conditions field, and a weather group."
    ]
  },
  {
    "version": "1.0.347–1.0.348",
    "date": "2026-12-14",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Jarvis has a fixed spot on the HUD home in every style."
    ]
  },
  {
    "version": "1.0.346",
    "date": "2026-12-14",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "New opening animation while the app connects (Settings > Glasses display > Opening animation)."
    ]
  },
  {
    "version": "1.0.345",
    "date": "2026-12-14",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Vector Ledger: a spinning iris shows when Jarvis listens."
    ]
  },
  {
    "version": "1.0.344",
    "date": "2026-12-14",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Fixes and polish."
    ]
  },
  {
    "version": "1.0.343",
    "date": "2026-12-14",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Usage labels on the HUD show their reset period in every style."
    ]
  },
  {
    "version": "1.0.342",
    "date": "2026-12-14",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Deep dimming keeps the HUD crisp.",
      "Removed: the Fast HUD trial."
    ]
  },
  {
    "version": "1.0.341",
    "date": "2026-12-14",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Clean outlines with deep dimming and Night mode, and Jarvis follows the HUD theme."
    ]
  },
  {
    "version": "1.0.340",
    "date": "2026-12-14",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Vector Ledger: Jarvis appears in the message rows, with an opening animation."
    ]
  },
  {
    "version": "1.0.339",
    "date": "2026-12-14",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "New battery log in Diagnostics, to measure battery use while Jarvis listens."
    ]
  },
  {
    "version": "1.0.338",
    "date": "2026-12-14",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Trial: a faster-drawing Vector Ledger HUD."
    ]
  },
  {
    "version": "1.0.337",
    "date": "2026-12-14",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "New G2 display speed test in Diagnostics."
    ]
  },
  {
    "version": "1.0.335–1.0.336",
    "date": "2026-12-14",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Jarvis has fixed places on every page and themed captions on the HUD, with no flashing."
    ]
  },
  {
    "version": "1.0.334",
    "date": "2026-12-14",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Coding also reads sessions from Antigravity, OpenCode, Pi, OpenClaude, Grok Build and Hermes."
    ]
  },
  {
    "version": "1.0.333",
    "date": "2026-12-14",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Reddit feeds follow the subreddit's own name (for example r/EvenRealities)."
    ]
  },
  {
    "version": "1.0.332",
    "date": "2026-12-14",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Reddit comments indent under the user name, and more Reddit pages open."
    ]
  },
  {
    "version": "1.0.331",
    "date": "2026-12-14",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Every phone card folds and starts closed.",
      "When the glasses open on the HUD, the phone opens Settings with the glasses preview."
    ]
  },
  {
    "version": "1.0.330",
    "date": "2026-12-14",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Reader Feed: a Suggested feeds section, and Reddit keeps working when its pages change."
    ]
  },
  {
    "version": "1.0.329",
    "date": "2026-12-14",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Reddit: full comment threads with indents, and read marks."
    ]
  },
  {
    "version": "1.0.328",
    "date": "2026-12-14",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "More compact Settings and module pages on the phone."
    ]
  },
  {
    "version": "1.0.327",
    "date": "2026-12-14",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Reddit comment threads, compact News cards and one-tap Chrome sign-in for papers."
    ]
  },
  {
    "version": "1.0.326",
    "date": "2026-12-14",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Reddit: full lists, pictures and share links."
    ]
  },
  {
    "version": "1.0.325",
    "date": "2026-12-13",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "After a command, Jarvis keeps listening briefly for a follow-up.",
      "Fixed: the corner bar."
    ]
  },
  {
    "version": "1.0.324",
    "date": "2026-12-13",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Reddit in the Reader Feed: add a subreddit like a paper."
    ]
  },
  {
    "version": "1.0.323",
    "date": "2026-12-13",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Jarvis shows what it hears as you speak, and takes short commands like 'next', 'coding' or 'email'.",
      "Say 'page 12' or '40 percent' to jump in long pages."
    ]
  },
  {
    "version": "1.0.322",
    "date": "2026-12-13",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Reorder your papers with arrows. A fresh install starts with four free papers."
    ]
  },
  {
    "version": "1.0.321",
    "date": "2026-12-13",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Hey Jarvis says in red why it paused, and reconnects reliably."
    ]
  },
  {
    "version": "1.0.320",
    "date": "2026-12-13",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Hey Jarvis numbers what you can pick on screen, has its own Settings card and is faster."
    ]
  },
  {
    "version": "1.0.319",
    "date": "2026-12-13",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "HUD style comes first in Settings, and the Settings preview takes gestures."
    ]
  },
  {
    "version": "1.0.318",
    "date": "2026-12-13",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Reader: click, swipe, click to change tabs; Add free papers sits at the top."
    ]
  },
  {
    "version": "1.0.317",
    "date": "2026-12-13",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "HUD text size Large and Larger make only the text bigger."
    ]
  },
  {
    "version": "1.0.316",
    "date": "2026-12-13",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Reader tabs: Feed, Metered, Clipped and PC Library. Feeds that only give teasers pause."
    ]
  },
  {
    "version": "1.0.315",
    "date": "2026-12-13",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Test: Hey Jarvis, hands-free voice commands through your PC."
    ]
  },
  {
    "version": "1.0.314",
    "date": "2026-12-13",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "HUD home: a text size for small text, and a Night mode."
    ]
  },
  {
    "version": "1.0.313",
    "date": "2026-12-13",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "HUD Watch (Garmin): chat photos inline."
    ]
  },
  {
    "version": "1.0.312",
    "date": "2026-12-13",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Start on the HUD only chooses the opening screen."
    ]
  },
  {
    "version": "1.0.311",
    "date": "2026-12-13",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "HUD rail swipes wrap around at the ends."
    ]
  },
  {
    "version": "1.0.310",
    "date": "2026-12-13",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "AI Chat answers open at their first row."
    ]
  },
  {
    "version": "1.0.309",
    "date": "2026-12-13",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "One-click New chat, with a Select models option.",
      "Markets shows demo data until you save a key."
    ]
  },
  {
    "version": "1.0.307–1.0.308",
    "date": "2026-12-13",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Phone voice-to-text uses Whisper Large V3 Turbo by default; choose it under Model."
    ]
  },
  {
    "version": "1.0.306",
    "date": "2026-12-12",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Phone AI Chat: voice through your PC, web search and read-only Calendar."
    ]
  },
  {
    "version": "1.0.305",
    "date": "2026-12-12",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Saved keys show as saved, and phone AI Chat errors give the reason."
    ]
  },
  {
    "version": "1.0.304",
    "date": "2026-12-12",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "AI Chat on the phone with your own OpenRouter key, no PC needed."
    ]
  },
  {
    "version": "1.0.303",
    "date": "2026-12-12",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "HUD Watch (Garmin): pinned chats first."
    ]
  },
  {
    "version": "1.0.302",
    "date": "2026-12-12",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Reader Back keeps your place in the headlines, the paper and the PC folder."
    ]
  },
  {
    "version": "1.0.301",
    "date": "2026-12-12",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Fixed: Coding replies open at their first row again."
    ]
  },
  {
    "version": "1.0.300",
    "date": "2026-12-12",
    "publicRelease": true,
    "paragraphs": [
      "Published on Even Hub on 2026-12-15. New since 1.0.233:"
    ],
    "items": [
      "HUD home (new): a start screen with time, weather, markets, messages, coding and AI usage, in seven styles (Vector Ledger, Capital Maven, Archival Index and more), with every field swappable.",
      "Markets (new): watchlist, intraday charts, company pages with estimates, beats, segments and analyst ratings. Use free Twelve Data and FMP keys on the phone, or Bloomberg through your PC.",
      "Extra dimming everywhere."
    ]
  },
  {
    "version": "1.0.299",
    "date": "2026-12-12",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Archival Index style (renamed), and the clock no longer clips."
    ]
  },
  {
    "version": "1.0.298",
    "date": "2026-12-12",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Reader: Fetch again on the phone and the glasses, and swipe-to-delete in the Feed works again."
    ]
  },
  {
    "version": "1.0.297",
    "date": "2026-12-12",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "HUD home: a price-and-change field, five stock rows in Prism Chassis, and Settings groups named like the boxes you see."
    ]
  },
  {
    "version": "1.0.296",
    "date": "2026-12-12",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Prism Chassis: flat panel fills."
    ]
  },
  {
    "version": "1.0.295",
    "date": "2026-12-12",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "New HUD style Capital Maven; Vector Ledger lists show seven rows."
    ]
  },
  {
    "version": "1.0.294",
    "date": "2026-12-12",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Smoked Optics and Veil Meridian: more rows and a joined rail."
    ]
  },
  {
    "version": "1.0.293",
    "date": "2026-12-12",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Fixes and polish."
    ]
  },
  {
    "version": "1.0.292",
    "date": "2026-12-12",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "HUD home: the newest coding messages, in every style."
    ]
  },
  {
    "version": "1.0.291",
    "date": "2026-12-12",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Prism Chassis in true perspective."
    ]
  },
  {
    "version": "1.0.290",
    "date": "2026-12-12",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Settings > HUD home > Advanced: field pickers grouped by box and numbered."
    ]
  },
  {
    "version": "1.0.288–1.0.289",
    "date": "2026-12-12",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Veil Meridian and Prism Chassis refined; no glow where it blurred the text."
    ]
  },
  {
    "version": "1.0.287",
    "date": "2026-12-12",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Clearer wording in phone Settings, in all nine languages."
    ]
  },
  {
    "version": "1.0.284–1.0.286",
    "date": "2026-12-12",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "HUD styles redrawn at one scale, with readable small text. Phosphor Strata and Veil Meridian updated."
    ]
  },
  {
    "version": "1.0.283",
    "date": "2026-12-12",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Extra dimming works everywhere: HUD home, every module, menus, Settings and pictures.",
      "Switch the HUD style from the HUD's long-press menu."
    ]
  },
  {
    "version": "1.0.282",
    "date": "2026-12-11",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "HUD style fixes, and Extra dimming in every Reader view."
    ]
  },
  {
    "version": "1.0.281",
    "date": "2026-12-11",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "New Rain Archive style, and compact HUD rows in Settings."
    ]
  },
  {
    "version": "1.0.280",
    "date": "2026-12-11",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Seven HUD styles to choose in Settings > HUD home > HUD style."
    ]
  },
  {
    "version": "1.0.279",
    "date": "2026-12-11",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "HUD design update: no glow, brighter lists, a larger rail."
    ]
  },
  {
    "version": "1.0.278",
    "date": "2026-12-11",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Shift+Tab goes to the previous module (L and R on a small game controller)."
    ]
  },
  {
    "version": "1.0.277",
    "date": "2026-12-11",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "HUD home: the fourth list line fits."
    ]
  },
  {
    "version": "1.0.276",
    "date": "2026-12-11",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Choose what the HUD home shows in Settings > HUD home. Weather can use your phone's location."
    ]
  },
  {
    "version": "1.0.275",
    "date": "2026-12-11",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "New HUD home: the start screen. Double-click in a module to go back to it; double-click on it to close the app."
    ]
  },
  {
    "version": "1.0.274",
    "date": "2026-12-11",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Fixes and polish."
    ]
  },
  {
    "version": "1.0.273",
    "date": "2026-12-11",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Markets: an analyst page, a broker page and forward analyst counts."
    ]
  },
  {
    "version": "1.0.272",
    "date": "2026-12-11",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Fixes and polish."
    ]
  },
  {
    "version": "1.0.271",
    "date": "2026-12-11",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Markets opens at once from saved data and refreshes in the background; one watchlist on the phone."
    ]
  },
  {
    "version": "1.0.270",
    "date": "2026-12-11",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Fixes and polish."
    ]
  },
  {
    "version": "1.0.269",
    "date": "2026-12-11",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Markets settings redesigned, and index charts on free keys.",
      "Coding Usage shows Cursor and more providers."
    ]
  },
  {
    "version": "1.0.268",
    "date": "2026-12-11",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Answer Claude Code's question dialogs from the glasses."
    ]
  },
  {
    "version": "1.0.267",
    "date": "2026-12-11",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "HUD Watch (Garmin): long dictations upload in parts."
    ]
  },
  {
    "version": "1.0.266",
    "date": "2026-12-11",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Fixed: the Reader works in airplane mode again."
    ]
  },
  {
    "version": "1.0.265",
    "date": "2026-12-11",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Markets: use Twelve Data and FMP together."
    ]
  },
  {
    "version": "1.0.264",
    "date": "2026-12-11",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Fixes and polish."
    ]
  },
  {
    "version": "1.0.263",
    "date": "2026-12-11",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Messaging: tap hints, a choice bar when a message has several actions, translation on demand and retry."
    ]
  },
  {
    "version": "1.0.261–1.0.262",
    "date": "2026-12-11",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "HUD Watch (Garmin): dictation is ready at once."
    ]
  },
  {
    "version": "1.0.260",
    "date": "2026-12-11",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Coding Usage shows Antigravity."
    ]
  },
  {
    "version": "1.0.259",
    "date": "2026-12-11",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Messaging: voice notes become text with a click, and translate into nine languages.",
      "Every ticker opens on its intraday chart."
    ]
  },
  {
    "version": "1.0.258",
    "date": "2026-12-11",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Labelled axes on every Markets chart, on the glasses and the phone."
    ]
  },
  {
    "version": "1.0.257",
    "date": "2026-12-11",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Coding reads the same as Orca's chat view, also for narrow panes."
    ]
  },
  {
    "version": "1.0.255–1.0.256",
    "date": "2026-12-11",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "HUD Watch (Garmin): dictation no longer times out, and failed sends say why."
    ]
  },
  {
    "version": "1.0.254",
    "date": "2026-12-11",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Fixed: voice replies work again; the bridge says what is missing when voice cannot start."
    ]
  },
  {
    "version": "1.0.253",
    "date": "2026-12-11",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Markets: FMP as a phone source."
    ]
  },
  {
    "version": "1.0.252",
    "date": "2026-12-10",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Markets watchlist marks: reading, no price, moved past your threshold, seen."
    ]
  },
  {
    "version": "1.0.251",
    "date": "2026-12-10",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Markets shows your Twelve Data credits and when they reset."
    ]
  },
  {
    "version": "1.0.250",
    "date": "2026-12-10",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Markets: Bloomberg intraday charts on every security page."
    ]
  },
  {
    "version": "1.0.249",
    "date": "2026-12-10",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "The phone's glasses preview works like the ring: tap, double-tap, hold and swipe.",
      "Every Markets security page shows an intraday chart."
    ]
  },
  {
    "version": "1.0.248",
    "date": "2026-12-10",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Markets company pages open reliably and fit one screen."
    ]
  },
  {
    "version": "1.0.247",
    "date": "2026-12-10",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Markets reads prices only when you open or refresh."
    ]
  },
  {
    "version": "1.0.246",
    "date": "2026-12-10",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Markets company pages on the glasses and the phone. Tap a ticker on the phone to open it on the glasses."
    ]
  },
  {
    "version": "1.0.245",
    "date": "2026-12-10",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "The phone bar shows icons only."
    ]
  },
  {
    "version": "1.0.244",
    "date": "2026-12-10",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Markets without a PC: Twelve Data with your own free key."
    ]
  },
  {
    "version": "1.0.243",
    "date": "2026-12-10",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Module strip: click the module button on row 0, swipe to a module and click to switch."
    ]
  },
  {
    "version": "1.0.242",
    "date": "2026-12-10",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Markets estimates are shown in the price currency."
    ]
  },
  {
    "version": "1.0.241",
    "date": "2026-12-10",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "New Markets module: a watchlist and security pages on the glasses, a phone card and demo data."
    ]
  },
  {
    "version": "1.0.240",
    "date": "2026-12-10",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Coding pages load much faster."
    ]
  },
  {
    "version": "1.0.238–1.0.239",
    "date": "2026-12-10",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Hermes Agent sits last in Filter by Agent and is part of All agents.",
      "HUD Watch (Garmin): sharper photo zoom."
    ]
  },
  {
    "version": "1.0.234–1.0.237",
    "date": "2026-12-09",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "New HUD Watch (Garmin) support on the bridge: coding threads, messages with photos and dictation on your watch."
    ]
  },
  {
    "version": "1.0.233",
    "date": "2026-12-08",
    "publicRelease": true,
    "paragraphs": [
      "Published on Even Hub on 2026-12-11. New since 1.0.199:"
    ],
    "items": [
      "The Reader has three tabs. Clipped: the articles you send. Feed (new): your newspapers as headline lists, free stories first, your monthly allowance shown, markers for fetched and read; add any paper by RSS or front page. PC Library: your PC's folders.",
      "Copies on your phone read offline, and the phone's Reader card follows the glasses.",
      "Settings fold into cards; choose local or cloud AI per task. Ctrl+6 opens Settings."
    ]
  }
];
