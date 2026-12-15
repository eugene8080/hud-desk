# Voice commands: Hey Jarvis, Hey Even, and the keyboard-to-voice review

Generated: 2026-12-15

The glasses' **?** page has two pages. Page 1 lists the keys (`keysAll` in `app/src/i18n/*.ts`). Page 2 lists the
voice commands (`app/src/voice-commands.ts`). A swipe, **Right** / **PgDn** or a short **Space** turns to page 2;
**Left** / **PgUp** / **Shift+Space** turn back. **Hey Jarvis, commands** opens page 2 directly.

Every long-press menu (the HUD, each module list, readers, Markets) ends with **Keys and voice commands**
(`keysMenu`, at most 32 bytes in all nine languages; `withKeysMenu` in `app/src/main.ts`). It opens the same page;
back returns to the screen, or to the Ctrl+, list when it was picked there. A picker list, the **?** page itself and a
menu already at the firmware's ten items do not get it.

- **Hey Jarvis** rows come from the parser's own table (`WAKE_COMMANDS` and `WAKE_NUMBER_PHRASES` in
  `app/src/wake-word.ts`). Only the left-hand labels are translated (`voiceJarvisRows`). The phrases stay English:
  the matcher reads English words.
- **Hey Even** rows show only when the bridge advertises `capabilities.evenAgent` (a pilot key is configured;
  `bridge/even-agent.mjs`, [even-agent.md](even-agent.md)).
- `tests/voice-commands.test.mjs` fails when a parser command has no row, when a row's phrase does not match its
  command, or when a Hey Even phrase (page or help reply) is not one `evenIntent` recognises.

## Which tool for which job

Keyboard commands are surgical: one key, one exact action on the row or page in front of you. Hey Jarvis is a wake
word on the glasses: short, local, immediate, a fixed phrase per command, no free text. Hey Even is Even AI's
sentence-level agent: high-level steering questions, read-only today.

A keyboard action moves to Hey Jarvis when it is (1) a navigation verb or a whole-screen action, (2) expressible as a
short phrase no other command sounds like, and (3) safe on a false wake (reversible or harmless). An action moves to
Hey Even when the useful form is a question about state across a module ("what needs me"), not a step.

## Review of every keys-page entry

Decision: **K** keyboard-only, **J** Hey Jarvis (built in this change unless marked "had"), **E** Hey Even proposal.

| Keys-page entry | Keys | Decision | Reason |
|---|---|---|---|
| Row down, up | j k · Down Up | K | One row at a time is too fine for speech; Jarvis numbers the rows instead ("four"). |
| Page, talk | Space · hold Space | K | Talk is the hold itself; paging is covered by "next" / "previous". |
| Page down, up | Right Left · PgDn PgUp | J (had) | "next", "previous", and "page N" for a jump. |
| First, last page | Ctrl+Home · Ctrl+End | J (had, partly) | "page one" covers the first page. "last page" already means the previous page, so it is not reused for the end. |
| Open, back | o Enter · u Esc | J | Open: "N" / "select N" (had). Back: **"back"**, "go back" (new). |
| Module strip | Enter on row 0 | K | The strip is a visual picker; speech names the module directly ("email"). |
| Next / previous module | Tab / Shift+Tab | J | **"next module"**, **"previous module"** (new), from any screen. |
| HUD, Modules, Settings | Ctrl+0-5 · 6 | J (had, partly) | "back to hud" and each module by name (had). Ctrl+6 opens the phone's Settings, not a glasses page: keyboard only. |
| Delete in Reader / AI Chat | Del | K | Destructive; a false wake must not delete. |
| Compose | c | K | Needs typed text; dictation follows the hold, not the wake word. |
| Reply, reply all | r · a | K | As compose: a draft needs text. |
| Forward | f | K | As compose. |
| Archive, delete | e · # · Del | J (archive), K (delete) | **"archive"** (new) on an open mail only; undo is z. Delete stays on keys: harder to reverse. |
| Unread, read | Shift+U · Shift+I | K | Opening a mail marks it read; "mark unread" is a rare correction and a two-word phrase near others. Candidate if asked. |
| Star, undo | s · z | J (star), K (undo) | **"star"** (new) on an open mail toggles the star. Undo stays on keys: it is timed (MAIL_UNDO_MS) and context-bound. |
| Next box | Tab | K | Draft editing. |
| Review mail | Ctrl+Enter | K | Draft editing; review precedes a send. |
| Review reply | Enter | K | Draft editing. |
| Send, close | Enter · Esc | K | Sending must be deliberate. |
| Reply, command | r · / | K | Needs typed text or a picker choice. |
| Open picture, link | Enter | J (had) | The numbered targets cover it ("three"). |
| Next view (pictures) | Enter | K | Rare; tap is the natural control there. |
| Section, picture | swipe · j k | J (had) | "next" / "previous" move the picture or section. |
| Negative | n | K | Rare, visual toggle. |
| Menu | Ctrl+, | J | **"menu"**, "open menu" (new): the action list, whose rows the follow-up window then numbers. |
| Quick open | Ctrl+P | K | The query is free text. |
| Commands | Ctrl+Shift+P | K | A filtered list; "menu" covers the screen's own actions. |
| Recent | Ctrl+E · Ctrl+Tab | J | **"recent"**, "recent places" (new); its rows are then numbered. |
| Find, next | Ctrl+F · F3 | K | The query is free text. |
| Previous match | Shift+F3 · Shift+Enter | K | Follows a typed find. |
| Search content | Ctrl+F, Enter | K | The query is free text. |
| Refresh, new | Ctrl+R · Ctrl+N | J (had) | "refresh"; "new chat" for AI Chat. A new Coding session or mail draft needs more input. |
| Back, forward | Alt+Left · Alt+Right | K | History steps are rare; "back" covers the common case. |
| This page | ? | J | **"commands"**, "voice commands", "help" (new): opens page 2. |

## Hey Jarvis commands after this change

The eight additions of 2026-12-15 are **back**, **next module**, **previous module**, **menu**, **recent**,
**commands**, **archive** and **star**. `tests/wake-word.test.mjs` checks their aliases and near misses ("start",
"stars", "the menu", "archive this email" and "help me" match nothing). **archive** and **star** act only on an open
mail in Email, never on a list row: a spoken command must not act on a row the user did not open. Where a command does
not apply (archive outside an open mail, back on the HUD), Jarvis answers **Could not run command** and nothing changes.

## Hey Even: today, and proposals

Today the pilot answers: are you connected; catch me up on messages; anything from a name; what did a name and I last
say; any new email; emails from a name; and a follow-up "and from a name" within two minutes. An unrecognised
question gets a short list of example questions (`EVEN_EXAMPLES` in `bridge/even-agent.mjs`).

Proposals, NOT built (this change keeps the pilot read-only and adds no phrasings):

| Proposal | Kind | Source it would read | Note |
|---|---|---|---|
| "What needs me in Coding?" | read | Orca workspace statuses (Coding Board) | Lists sessions waiting on input. Good first steering question. |
| "How are markets?" | read | Markets module providers | Summary of the watch list; needs the Markets bridge. |
| "What's on my calendar?" | read | Google Calendar (AI Chat calendar) | Next events today. |
| "Summarise unread mail" | read | Gmail + an AI engine | Needs an AI engine; the pilot uses none today. |
| "Open Coding on the glasses" | glasses control | the app | Even's agent cannot reach the app today; would need a bridge-to-app push. |
| "Archive that" / "Reply yes" | write | Gmail, Beeper | Explicitly out of scope: writes need a confirm step designed first. |
