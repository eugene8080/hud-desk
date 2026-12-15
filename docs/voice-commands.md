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
| Open, back | o Enter · u Esc | J | Open: "number N" / "N" / "select N" (had). Back: **"back"**, "go back" (new). |
| Module strip | Enter on row 0 | K | The strip is a visual picker; speech names the module directly ("email"). |
| Next / previous module | Tab / Shift+Tab | J | **"next module"**, **"previous module"** (new), from any screen. |
| HUD, Modules, Settings | Ctrl+0-5 · 6 | J (had, partly) | "go home" (new form; "back to hud" still works) and each module by name (had). Ctrl+6 opens the phone's Settings, not a glasses page: keyboard only. |
| Delete in Reader / AI Chat | Del | K | Destructive; a false wake must not delete. |
| Compose | c | K | Needs typed text; dictation follows the hold, not the wake word. |
| Reply, reply all | r · a | K | As compose: a draft needs text. |
| Forward | f | K | As compose. |
| Archive, delete | e · # · Del | J (archive), K (delete) | **"archive mail"**, "archive" (new) on an open mail only; undo is z. Delete stays on keys: harder to reverse. |
| Unread, read | Shift+U · Shift+I | K | Opening a mail marks it read; "mark unread" is a rare correction and a two-word phrase near others. Candidate if asked. |
| Star, undo | s · z | J (star), K (undo) | **"star this mail"**, "star" (new) on an open mail toggles the star. Undo stays on keys: it is timed (MAIL_UNDO_MS) and context-bound. |
| Next box | Tab | K | Draft editing. |
| Review mail | Ctrl+Enter | K | Draft editing; review precedes a send. |
| Review reply | Enter | K | Draft editing. |
| Send, close | Enter · Esc | K | Sending must be deliberate. |
| Reply, command | r · / | K | Needs typed text or a picker choice. |
| Open picture, link | Enter | J (had) | The numbered targets cover it ("three"). |
| Next view (pictures) | Enter | K | Rare; tap is the natural control there. |
| Section, picture | swipe · j k | J (had) | "next" / "previous" move the picture or section. |
| Negative | n | K | Rare, visual toggle. |
| Menu | Ctrl+, | J | **"open menu"**, "menu" (new): the action list, whose rows the follow-up window then numbers. |
| Quick open | Ctrl+P | K | The query is free text. |
| Commands | Ctrl+Shift+P | K | A filtered list; "menu" covers the screen's own actions. |
| Recent | Ctrl+E · Ctrl+Tab | J | **"recent"**, "recent places" (new); its rows are then numbered. |
| Find, next | Ctrl+F · F3 | K | The query is free text. |
| Previous match | Shift+F3 · Shift+Enter | K | Follows a typed find. |
| Search content | Ctrl+F, Enter | K | The query is free text. |
| Refresh, new | Ctrl+R · Ctrl+N | J (had) | "refresh page", "refresh"; "new chat" for AI Chat. A new Coding session or mail draft needs more input. |
| Back, forward | Alt+Left · Alt+Right | K | History steps are rare; "back" covers the common case. |
| This page | ? | J | **"voice commands"**, "commands", "help" (new): opens page 2. |

## Short or longer phrases (measured 2026-12-15)

Eugene (2026-12-15): "sometimes voice recognition recognizes two three-word commands better than single word
commands; if I just say next sometimes it doesn't pick it up as well as next page". Checked against published work and
measured on this pipeline.

### What the literature says

- Short words are recognised worse. Goldwater, Jurafsky and Manning found higher word error rates for short and
  infrequent words, for words at the start of a turn and for doubly confusable pairs; speaker differences add large
  variance ([Speech Communication 52(3), 2010](https://nlp.stanford.edu/~manning/papers/goldwater10.pdf)). A Jarvis
  command is a whole turn of one or two words, the hardest case on all three counts.
- Whisper does worse on very short input. An analysis of Whisper hallucinations reports more of them for short audio
  (about 0.7 s or less) and for non-speech, mostly a small set of stock phrases such as "Thank you"
  ([arXiv 2501.11378](https://arxiv.org/abs/2501.11378)). A one-word command after the wake word is about that long.
- Keyword detectors want more sound. Picovoice advises against wake phrases under six phonemes ("harder to detect and
  more likely to produce false positives") and suggests lengthening a short word with "Hey" or "OK"
  ([Picovoice, choosing a wake word](https://picovoice.ai/docs/tips/choosing-a-wake-word/)). "Stop" has four
  phonemes, "stop listening" eleven.
- Voice UI guidance asks for distinct phrases. Amazon's Alexa guidance treats sample phrases as recognition hints,
  includes one-word forms alongside longer ones, and requires each phrase to be unique across intents
  ([Alexa: design the custom intents](https://developer.amazon.com/en-US/docs/alexa/interaction-model-design/design-the-custom-intents-for-your-skill.html),
  [sample utterances](https://developer.amazon.com/en-US/docs/alexa/custom-skills/best-practices-for-sample-utterances-and-custom-slot-type-values.html)).
  That is the shape used here: the longer form shown, the one-word form still accepted, no phrase shared.
- The evidence is not one-sided: for some models longer test utterances carry more word errors simply because they have
  more words. For a fixed command grammar matched as a whole phrase, the extra words act as context, which is what the
  measurement below shows.

### Measured on this pipeline

Method (`scripts/voice-command-samples.ps1`, `scripts/benchmark-voice-command-forms.mjs`,
`scripts/rescore-voice-command-forms.mjs`; forms in `scripts/voice-command-forms*.json`): every phrase spoken by four
local Windows voices (Zira US, Hazel, Susan and George UK) at three rates, 16 kHz mono, each clip clean and with light
Gaussian noise 15 dB below the speech level: 24 clips per phrase, 816 in all. Each clip, with 250 ms of silence before
and the bridge's 480 ms endpoint after, went through the bridge's private `POST /api/transcribe` (local Whisper
`ggml-base.en` on the CPU, the default) and then the app's `matchWakeCommand`. A clip counts when the transcript
matches the same command the written phrase does. Results with the final grammar (clean + noisy of 24, noisy of 12):

```
one-word       ok  noisy   longer form       ok  noisy   shown now
-----------  ----  -----   ---------------  ----  -----  ---------------
next           24     12   next page          24     12  next
previous       24     12   previous page      24     12  previous
recent         24     12   recent places      24     12  recent
messaging      24     12   open messaging     24     12  messaging
back           22     11   go back            23     11  back
coding         23     11   open coding        24     12  coding
markets        23     11   open markets       24     12  markets
email          23     11   open email         21      9  email
archive        22     10   archive mail       24     12  archive mail
menu           20      8   open menu          24     12  open menu
refresh        19      7   refresh page       24     12  refresh page
reader         16      6   open reader        23     11  open reader
commands       14      5   voice commands     22     10  voice commands
stop           11      3   stop listening     24     12  stop listening
four            9      2   number four        24     12  number <N>
                           select four        19      7
hud             5      2   back to hud         7      2  go home
                           go home            22     10
                           home screen        22     10
star            4      1   star this mail     20      8  star this mail
                           star mail           0      0
                           add star            0      0
                           mark starred        0      0
```

All one-word forms: 307 of 408 (75%); their first longer forms: 358 of 408 (88%).

Findings:
- **Next** and **next page** both scored 24 of 24, as did previous, recent and messaging. On generated speech Eugene's
  "next" example is not confirmed; real voices, a real room and the wake capture's timing can still differ, so both
  forms stay accepted.
- Where a word is short and has common look-alikes, the longer form wins clearly: "stop" was heard as "Don't", "off"
  or "job"; "commands" as "Come on"; "menu" as "many"; "reader" as "Rita"; a bare "four" as "full" or "pool".
- **HUD** fails in every form that contains it: Whisper writes "heart" or "hard" ("back to heart" or "back to hard" in 16 of 24).
  **Go home** and **home screen** reach 22 of 24; "go home" is shown.
- **Star** is heard as "stop", "off" or "start" in every form. "star this mail" is heard as "Start this mail" most of
  the time it fails, so "start this mail" and "star this male" are accepted as its mishearings (as the number words
  accept "to" and "for"); with them it reaches 20 of 24. A mishearing of a bare "star" as "stop" only closes the
  listening window, it never acts.

Changed in `app/src/wake-word.ts` (the first alias is what the '?' page and the phone card show; every older form is
still accepted): stop → **stop listening**, refresh → **refresh page**, menu → **open menu**, commands → **voice
commands**, reader → **open reader**, archive → **archive mail**, back to hud → **go home** (new; also **home screen**),
star → **star this mail** (new, with its two mishearings), and the number row shows **number &lt;N&gt; · &lt;N&gt;**.
Kept: next, previous, back, recent, coding, email, messaging, markets, ai chat, new chat, next / previous module, where
the longer form did not win by two clips or more. "star mail", "add star" and "mark starred" were tried and dropped.
All shown phrases remain distinct: no two differ by a single edit of a word of five letters or more, the matcher's
tolerance.

Limits: generated voices, not Eugene's voice or the G2 microphone; one recogniser (base.en on the CPU; a cloud or GPU
model may differ); no endpoint timing from the live wake capture. Repeat on a real recording before drawing more from
small differences (one or two clips).

## Hey Jarvis commands after this change

The eight additions of 2026-12-15 are **back**, **next module**, **previous module**, **open menu**, **recent**,
**voice commands**, **archive mail** and **star this mail** (shown forms; the one-word forms work too). `tests/wake-word.test.mjs` checks their aliases and near misses ("start",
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
