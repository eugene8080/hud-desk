# Voice commands: Okay Krakora, Hey Even, and the keyboard-to-voice review

> **Okay Krakora does navigation and personal answers, with no AI** (navigation only since 2026-12-16, phase 2 of
> [jarvis-navigation.md](jarvis-navigation.md); four personal answers added 2026-12-18, see
> [Personal answers](#personal-answers-2026-12-18)). Stock lookup, price questions, archive / star mail, new chat
> and "ask Claude …" were removed; the one way into AI is the exact prefix **"ask AI"**
> ([Ask AI by voice](#ask-ai-by-voice-2026-12-18)), which opens the screen's own Ask AI. Anything that is neither a
> navigation command, a personal answer nor "ask AI" answers **Not a navigation command** and sends nothing anywhere. Sections marked *history* describe 1.0.388
> and earlier and are kept for their measurements.

Generated: 2026-12-16 (Speech errors section: 2026-12-18; Personal answers: 2026-12-18; name setting and one voice
section: 2026-12-18)

> **The name is a setting** (2026-12-18). The wake phrase is **Okay Krakora** with the built-in model, and the
> assistant's display name is **Krakora**; both come from one setting (`app/src/assistant-name.ts`, Settings →
> Voice). This page writes the defaults. The phrases spoken after the wake phrase are the same whatever the name.
> "Hey Jarvis" was the wake phrase until this change; it still works in front of a command as a migration aid, but no
> model listens for it. See [wake-word.md](wake-word.md).

The glasses' **?** page has two pages. Page 1 lists the keys (`keysAll` in `app/src/i18n/*.ts`). Page 2 lists the
voice commands (`app/src/voice-commands.ts`). A swipe, **Right** / **PgDn** or a short **Space** turns to page 2;
**Left** / **PgUp** / **Shift+Space** turn back. **Okay Krakora, commands** opens page 2 directly.

Every long-press menu (the HUD, each module list, readers, Markets) ends with **Keys and voice commands**
(`keysMenu`, at most 32 bytes in all nine languages; `withKeysMenu` in `app/src/main.ts`). It opens the same page;
back returns to the screen, or to the Ctrl+, list when it was picked there. A picker list, the **?** page itself and a
menu already at the firmware's ten items do not get it.

- **Okay Krakora** rows come from the parser's own table (`WAKE_COMMANDS` and `WAKE_NUMBER_PHRASES` in
  `app/src/wake-word.ts`). Only the left-hand labels are translated (`voiceJarvisRows`). The phrases stay English:
  the matcher reads English words.
- Page 2 is ONE section headed by the wake phrase (Eugene, 2026-12-18: "why are there 2 jarvis sections"), with two
  sub-labels: **Go to** (navigation and Ask AI) and **Answers** (usage, catch me up, email from, latest from). A
  sub-label is a `## ` row in `renderKeysPage` (`app/src/fine-text.ts`), drawn dimmer with no rule.
- **Hey Even** rows are never shown (Eugene, 2026-12-18). The pilot itself (`bridge/even-agent.mjs`,
  [even-agent.md](even-agent.md)) is unchanged and off unless a key is set.
- `tests/voice-commands.test.mjs` fails when a parser command has no row, when a row's phrase does not match its
  command, or when an `EVEN_PHRASES` entry is not one `evenIntent` recognises.

## Which tool for which job

Keyboard commands act on the row or page in front of you. Okay Krakora moves between screens: exact phrases run at
once, and Understanding (when on) maps a paraphrase of a navigation command to that command. Hey Even is Even AI's
sentence-level agent for read-only questions. Stocks: the ring and the phone (Markets search). Mail actions: the ring.
AI questions: AI Chat, opened by voice ("ai chat") and asked there.

## Understanding

**Settings → Voice: Okay Krakora → Understanding** defaults to **Local model (PC)**. The app checks its existing whole-phrase
grammar first. On a miss it sends the transcript, module, page kind and available command choices to the selected
provider. Choices use the same IDs as the help list and are filtered against the mounted screen. Numbered actions
refer to visible targets. A page or percentage choice requires a spoken number in range. Private row titles are
excluded. For example, “take me back to where I saw my holdings” can open Markets when that module is offered.

The choices are the navigation commands that apply on the current screen plus **NOT_NAVIGATION** (questions,
lookups, stocks and prices, mail actions, requests for an AI, unclear or incidental speech, several commands). The
providers are classifiers over this closed list: they return two IDs and two scores, never text.

The app checks the two highest-ranked IDs and their scores before acting. Ollama and Jev Router use
constrained JSON with model-reported scores. For TypeSafe Jev through the PC, the bridge converts the two highest
Choice probabilities to the same 0–100 scale. Automatic navigation requires a score of at least 87 for PC Jev,
88 for Ollama, or 94 for Jev Router, with a margin of at least 30 in each case. An inferred page or percentage
choice must agree with the unit explicitly spoken.
Close actionable scores (top score at least 42 and margin at most 20) open a two-choice picker. Inferred numbered
selections and inferred actions during a follow-up window require confirmation even at a high score. Use the ring to
select a row or say its selection number. A double-click cancels. The picker expires in 12 seconds. NOT_NAVIGATION, a
low score, an invalid result, a timeout or any other error answer **Not a navigation command** (`wakeNotNavigation`,
nine languages) on one line and end the command; nothing is sent to AI Chat, a Claude or Codex session or Markets.
The 1.0.388 setting **Send unmatched questions to AI Chat** was removed; a stored value is ignored.

Since phase 3 (2026-12-16) the glasses show no score: a navigation closes the Krakora popup (the new page replaces it)
and **Not a navigation command** shows in the popup without one. The confirmation picker shows each offered choice's score. **Last result** in the Voice card shows the latest
unmatched utterance checked during the current app session, the provider and time, and the top two choices with
scores or a short reason why classification was unavailable. The phone keeps that line in memory.

| Provider | Where Understanding runs | Key |
| --- | --- | --- |
| **Local model (PC)** | On the paired PC in loopback Ollama. Uses the smallest installed completion model by default. | None |
| **TypeSafe Jev (through your PC)** | The paired bridge sends unmatched transcripts, screen context and available command choices to TypeSafe. | Paste a TypeSafe key into the Voice card and choose **Save on PC**. The phone shows **Saved on PC** with **Replace** and **Remove key**. |
| **TypeSafe Jev (OpenRouter, phone)** | The phone uses `typesafe/jev-router` on OpenRouter for unmatched transcripts and command choices, including when the PC bridge is absent. | **AI Chat → On this phone** |
| **Off** | Built-in phrases and visible-number correction remain available. | None |

A saved **OpenRouter (phone)** Understanding setting changes to **Off** when the app starts.

Set `HUD_DESK_VOICE_INTENT_MODEL` on the bridge to choose another installed Ollama model. The separate
transcription setting controls where the audio goes. With no PC bridge, **Speak a command** can send audio to
the configured OpenRouter transcription model. Passive wake detection uses the bridge.

TypeSafe Jev through the PC is offered on a compatible directly paired PC. The bridge stores the credential in its
private local folder and exposes only a saved status and call count to the phone. It uses bearer authentication and sends
one Choice question with up to 255 options to `POST https://api.typesafe.ai/v1/systemone` using `jev-latest`.
The bridge validates the returned choice and probability distribution. The Settings card counts outbound
attempts since bridge start, including failed attempts. A seven-second timeout or invalid response leaves
Krakora on the built-in command path. A missing key makes no call. TypeSafe lists $0.042 per million input
tokens with free output as of 2026-12-15. [TypeSafe API](https://docs.typesafe.ai/api/system-one) ·
[Choice](https://docs.typesafe.ai/primitives/choice) · [Pricing](https://typesafe.ai/pricing)

TypeSafe Jev on the phone uses the saved AI Chat OpenRouter key directly from phone storage. The key goes only to OpenRouter.
With no key, a timeout or an invalid response, Krakora uses the built-in command path. Jev Router selects the serving
model for each request and the cost varies with that model. [Jev Router model and pricing](https://openrouter.ai/typesafe/jev-router)

### Classifier measurement

`node scripts/benchmark-voice-intent.mjs` replays the 83 invented loose utterances in
`tests/fixtures/voice-intent.json` after transcription. Since 2026-12-16 the archive, star, AI Chat and unclear rows
expect NOT_NAVIGATION; the figures below are from before that relabelling (history) and were not re-run. The PC's
existing `qwen3.8-27b-ctx32k` ranked 70/83
correctly. It ran 46 correct actions, offered six confirmations containing the correct choice and retried 31
times, including two cold-load timeouts. There were zero wrong automatic actions in this fixture. Median classifier
latency was 502 ms, p95 was 704 ms and the first request reached the 10,064 ms timeout. The sample measures
decision latency and false actions on invented transcripts. It does not establish a population false-action rate.
Jev Router was checked with a strict-schema fixture response. The runner accepts `--openrouter` with an explicitly
configured `OPENROUTER_API_KEY` to run the paid replay on `typesafe/jev-router`. Live latency and accuracy remain open.
PC Jev's request, ranking, credential controls, call counting and error paths were checked against a fake HTTP
server before the live paraphrase measurement below.

#### Navigation paraphrases (2026-12-16)

The [160-utterance fixture](../tests/fixtures/jarvis-paraphrases.json) contains 120 invented navigation paraphrases
across all 20 supported command types and 40 other utterances. Both providers received the same fixture contexts
and transcript text so this measures classification, including where the app's grammar would already match a phrase.
PC Jev used the running bridge's saved credential, and local Ollama used `qwen3.8-27b-ctx32k:latest`. Only the fixture
utterances and synthetic screen context were sent. Retry includes the expected rejection of non-navigation speech.

| Provider | Descriptions and decision policy | Correct runs | Retry | Confirm | Wrong runs | Median ms |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| PC Jev | Prior labels, score ≥94 | 49 | 102 | 9 | 0 | 230 |
| PC Jev | Expanded labels, score ≥94 | 60 | 93 | 7 | 0 | 231 |
| PC Jev | Expanded labels, score ≥87 and unit check | 79 | 74 | 7 | 0 | 231 |
| Ollama | Prior labels, score ≥94 | 84 | 70 | 6 | 0 | 513 |
| Ollama | Expanded labels, score ≥94 | 93 | 60 | 6 | 1 | 547 |
| Ollama | Expanded labels, score ≥88 and unit check | 94 | 60 | 6 | 0 | 547 |

The final rows replay the recorded provider scores through the app decision policy. The old PC Jev labels
retried “command list,” “keyboard shortcuts,” and “command menu.” With the new help-page description PC Jev
ranked the right command at 98, 96, and 90 respectively, and Ollama ranked it at 98, 96, and 98. Ollama also
gave `percent_100` a score of 98 for “jump to page one hundred.” The unit check rejects that action. Sweeping
the score cutoff with the 30-point margin and the unit check gave the most correct automatic actions with zero
wrong actions at 87 for PC Jev and 88 for Ollama. Every confirmation in the final rows included the expected
command. These are in-fixture results for one Ollama model and one run per description set.

Run `node scripts/benchmark-voice-intent.mjs --paraphrases` for Ollama or add `--jev` for the running local bridge.
The Jev run takes the bridge's configured private host in `HUD_BENCHMARK_BRIDGE_HOST` and the path to its pairing
token file in `HUD_BENCHMARK_BRIDGE_TOKEN_FILE`. It connects over loopback and reads only the bridge's key status
before classification. `--legacy-labels` sends the original choice labels and `--legacy-threshold` applies the old
94-point cutoff. Both flags use the current unit check.

## Speech errors (2026-12-18)

Eugene, 2026-12-18: "when I voice ... ai chat I might hear chet or check instead of chat. and Jev does not assign a high
probability that that might be chat. so it's really more of a voice to text problem ... is jev even the right tool for
the job?" Jev, Ollama and OpenRouter Understanding are text classifiers: they judge what a sentence means and assume the
words are right. A sound error ("ai chet") is a transcription error, so it is repaired before Understanding, the same
way for every choice (PC Jev, phone Jev, the local model, Off). Jev stays for paraphrases ("take me back to where I
saw my holdings"), which the grammar and the funnel cannot know.

The layers, in the order a command goes through them:

1. **Transcriber prompt.** Every command utterance after the wake word, the first one too, goes to the transcriber
   with a short vocabulary prompt: the command phrases valid on the current screen and the visible row numbers
   (`wakeVocabulary` in `app/src/wake-word.ts`, `Glasses commands: coding, email, messaging, ai chat, ...`). Before a screen
   is mounted the prompt names the module commands (`WAKE_DEFAULT_COMMANDS` in `app/src/main.ts`). The prompt goes to the
   local Whisper server, the cloud engines (`bridge/local-cloud-dispatch.mjs`, "Possible vocabulary, only when heard")
   and the phone's OpenRouter transcription. Free dictation (AI Chat message text, mail replies) never gets it. The command part stays
   short (about 150 characters with ten commands): a long Whisper prompt makes the model write words nobody said.
2. **Whole-phrase grammar** (`matchWakeCommand`): exact phrases, one edit in a word of five letters or more.
3. **Funnel** (`app/src/voice-funnel.ts`), only when the grammar missed and the transcript is at most five words with no
   digits:
   * **Alias table** (`MISHEARING_ALIASES`): a heard word in a command slot becomes the command word, and the result
     must be exactly one of that command's accepted phrases. "open ai chet", "ai check", "open ai jet" give
     "open ai chat". "check my mail" has no such phrase and is left alone, as is any sentence that only mentions a command
     word. `star` and `stop` are not aliases of each other: "star this mail" heard as "stop" closed the session.
   * **Sound key** (`soundKey`, the Markets voice directory's approach with ch/sh/j merged and voiced stops merged with
     voiceless ones): the phrase and every accepted phrase valid on this screen become consonant skeletons ("chat",
     "chet", "chad", "shat", "jet" are all `Xt`). A command wins with an exact key match and no other command at that
     distance, or one edit when the key has at least five letters and no other command is within one edit. "Open
     masseging" opens Messaging; "ai chuck" matches nothing and falls through.
   * The funnel runs only the module commands, home, menu, recent, commands, next / previous module and refresh. It never
     runs stop, back, next, previous, page, percent or the power level commands, and only a command valid on the mounted
     screen. A sure match runs like a grammar match (`Wake word funnel alias -> ai` in the bridge's timing log). In the
     follow-up window, where chatter is likely, a funnel match is context only, never a run.
4. **Understanding.** When the funnel found a candidate but did not run it, Understanding gets the original words plus
   the candidate: `open AI chet (likely: open ai chat)`. Page numbers and the page / percent unit are still read from the
   original words.

### Learning from use

When a command misses and, within 10 seconds, the user says it again and it matches, or opens that module by hand, the
phone reports `heard -> meant` to the PC bridge (`POST /api/voice-mishearing`). The bridge appends one line of text
(`heard`, `meant`, `via`, time) to `bridge/.voice-mishearings.jsonl`: gitignored, no audio, only phrases of at most six
words, nothing that contains an address, link or long number, at most 64 KB (the oldest lines go first). The words
are on the PC only. `node scripts/voice-mishearings.mjs` summarises the file (`--min <n>`, default 2) and prints
proposed `MISHEARING_ALIASES` rows for pairs the grammar and funnel still miss. A person reads the proposals and adds the
accepted ones by hand; nothing is ever added automatically.

### Measurement (2026-12-18, invented transcripts)

`tests/fixtures/voice-intent.json` has 115 rows: the 83 earlier paraphrase and negative rows, and 32 new ones (16
mishearings of command words, 16 sentences that only contain a command-sounding word: "check my mail", "what did Chad
say", "cody is coding"). Every row misses the grammar by construction (`tests/voice-intent.test.mjs`). The new
mishearings that the grammar's one-edit rule already catches ("massaging", "open market", "open mail") are not rows.
`node scripts/benchmark-voice-intent.mjs --offline` is the grammar alone; add `--funnel` for the funnel.

| Stage                       | Rows run | Correct | False actions | Mishearing rows fixed |
|-----------------------------|---------:|--------:|--------------:|----------------------:|
| Grammar alone               |        0 |       0 |             0 |                0 of 16 |
| Grammar plus funnel         |       15 |      15 |             0 |               15 of 16 |

Left over: "go to chad" (Messaging or AI Chat is not knowable from "chat" alone). The 83 earlier rows and the 16 negatives
produce no funnel run. Not measured with a provider: Understanding still decides the other rows, and its numbers in
"Classifier measurement" are unchanged.

To check on the glasses: say "Okay Krakora" and then "AI chat" a few times, "open messaging", "open email" and "check my
mail" (it must stay **Not a navigation command**). Mishearings of AI chat as "chet" or "check" should now open AI Chat;
the bridge timing log shows `Wake word funnel alias -> ai` for them.

## Personal answers (2026-12-18)

Eugene, 2026-12-18: "Yes add" four answers to Okay Krakora, with **no AI and no tokens**: fixed phrases, data the app
already reads, and fixed-wording answers. Code: `app/src/jarvis-answers.ts` (grammar, name matching, answer rows),
`runJarvisAnswer` / `showJarvisAnswer` in `app/src/main.ts`. Tests: `tests/jarvis-answers.test.mjs` and the
`Jarvis answers:` tests in `tests/ui.test.mjs`.

| Answer | Phrases (English, as every Krakora phrase) | What it shows | Data |
| --- | --- | --- | --- |
| Usage | Claude usage, Codex usage, Cursor usage, Gemini usage, Antigravity usage, my usage, how much usage left, how much is left on Cursor | One row per available window, such as `Monthly 27.2% used · resets Tue 8:00 AM` or `Gemini week 67.5% left`. “Gemini usage” shows the Gemini pools. “Antigravity usage” includes the Claude + GPT pool. “My usage” lists every provider with data. Asking how much is left reports remaining quota for each provider. | `GET /api/usage` (the usage dials and the Usage page). Reset times follow the Usage page's selected mode. Without the PC bridge, the last read of this app session appears under `Saved 14:05 · PC not connected`. With no prior read, the answer says `Usage needs the PC bridge`. |
| Catch me up | catch me up, catch up, catch me up on everything, what did I miss | `Chats · 5 unread`, the newest three unread chats (`title: newest message`, time), `Email · 12 unread`, the newest three unread threads (`sender: subject`, time). One row each. | The Messaging and Email modules of the active source (PC bridge or Chesly), as the HUD tiles read them. A module that is not set up: `Messaging is not connected` / `Email is not connected`. |
| Email from &lt;name&gt; | email from &lt;name&gt;, emails / mail from &lt;name&gt;, any email from &lt;name&gt;, show me the latest mail from &lt;name&gt; | The sender's newest three threads: subject, time, `/` in the gutter when unread. | The senders of the newest Inbox threads (two list pages) plus the email search (Ctrl+F's search: Gmail, IMAP or Chesly) for the spoken name, grouped by address and matched by name. A sender found under another spelling is searched again under its own name. |
| Latest from &lt;name&gt; | latest from &lt;name&gt;, the latest / last message from &lt;name&gt;, what did &lt;name&gt; say | Who said it (`You` for your own message) and when, then the message text wrapped onto as many rows as it needs (at most 12, then pages). | The Messaging search pool (up to 400 chats, kept 30 s) and that chat's messages. Reading them does not mark the chat read. |

Rules:

- **Grammar first.** `matchJarvisAnswer` runs after the navigation grammar (`matchWakeCommand`) missed and before the
  number correction, the funnel and Understanding. The navigation grammar is unchanged: it never returns an answer.
- **Mishearings.** The key words are repaired by the funnel's `ANSWER_MISHEARINGS` (`app/src/voice-funnel.ts`): "cloud
  usage", "codecs usage", "ketch me up", "male from Sam", "lettest from Ben", "e mail form Dana". Only the words before
  the name are repaired, never the name ("latest from Cloud Nine" keeps Cloud).
- **Names** use the Messaging search's matcher (`app/src/chat-search.ts`: phonetic key and edit distance per word,
  0.70 minimum, close = within 0.15 of the best). One clear match answers at once; several close ones give a numbered
  choice (at most five, `+N more: say more of the name`) picked by tap, by the number key 1-9, or by saying the
  number while Krakora listens. Spelled-out names work as in the search: "latest from Eiden spelled E I D E N", "email
  from E-I-D-E-N", "... veronika with a K". No match: `No chat matches <name>` / `No email from <name>`.
- **Understanding** (the closed-list classifier) gets two more choices, `answer_usage` and `answer_catch_up`, so a
  paraphrase ("how am I doing on my limits") can reach them. Never a name answer: a classifier cannot fill a name, and
  no text-generating model is ever used. The benchmark scripts do not offer these choices, so the measurements above
  are unchanged; they were not re-run with them.
- **Display.** A Krakora answer page in the list font (native or pixel): row 0 `JARVIS · <answer>` where it fits beside
  the Krakora standby slot, otherwise row 0 `JARVIS` and the answer's title as the first row, so a name is never cut.
  Rows are wrapped to the row width in that font (tested in the narrowest pixel list font in all nine languages);
  longer answers turn pages with a swipe (`1/2` in row 0's right). A tap on a row (or its number) opens that chat,
  email or, for usage, the Usage page; back from it returns to the answer, and a double tap on the answer returns to the
  page Krakora was called from. The popup shows `Looking it up…` while the data is read (at most 10 s per read).
- **Privacy.** The timing line and the bridge log name only the kind (`answer latest from`), never the name.
- Labels and answer text are in nine languages (translations by the worker, not native-reviewed). The `?` voice page
  has an **Answers** sub-label; the phone's Voice card lists the phrases.

Not done: no live check on glasses or against a real Beeper, Gmail or Chesly account (fixtures only); the usage
fallback does not survive an app restart; "anything from &lt;name&gt;" (mail or chat) is not a phrase, as it is ambiguous.

## Ask AI by voice (2026-12-18)

Eugene approved, 2026-12-18, after the personal answers: Ask AI is "the precise instrument", so Krakora opens it rather
than replacing it. Code: `app/src/jarvis-ask-ai.ts` (grammar), `runAskAiByVoice` / `confirmAskAiPrompt` in
`app/src/main.ts`. Tests: the `ask AI` test in `tests/jarvis-answers.test.mjs`, the `Jarvis ask AI` tests in
`tests/ui.test.mjs`.

- **"ask AI"** (also "open Ask AI"): navigation. Opens the screen's Ask AI exactly as the long-press menu's **Ask AI…**
  does: a new chat about the page, or **New chat** and the earlier chats about it. Tap and hold to talk, cancel and
  re-record, and the model choice are Ask AI's own.
- **"ask AI &lt;words&gt;"**, **"ask AI to &lt;words&gt;"**, "ask AI: &lt;words&gt;": one voice prompt. A Krakora page shows the words
  (`JARVIS · Ask AI`, the prompt in quotes, `Sends in 3 s · double tap cancels`, **Send now**, **Cancel**). After 3 s the
  words go to a new Ask AI chat about the page, with the default model, as typed text. **Send now** sends at once;
  **Cancel**, a double tap or "Okay Krakora, cancel" return to the page and send nothing. Decision: a cancel window
  rather than a confirm tap, because the words follow a fixed prefix said on purpose; the window covers a mishearing.
  The prompt keeps the words as heard (case and punctuation), at most 500 characters.
- **The prefix must match exactly**: "ask AI", "ask the AI", and Whisper's spellings of it ("Ask A.I.", "ask a eye",
  "ask hey I", "asked AI"; `ASK_AI_PREFIXES` in `app/src/voice-funnel.ts`). Understanding has no Ask AI choice: a
  classifier never guesses into AI. "ask Claude what time it is" is still **Not a navigation command**.
- **Where:** every page whose long-press menu has Ask AI… (since 2026-12-18 also the Messaging, Email, Reader and Coding
  lists, the HUD home and a Markets company page), with the AI Chat module on and the PC bridge reachable or the
  phone's own AI set up. Anywhere else: **Ask AI is not available here** (`wakeAskAiUnavailable`, nine languages).
- The timing line says `ask ai` or `ask ai prompt`, never the words.
- Voice, Ctrl+I and the menus share one entry, `openAskAi({ context, prompt })` in `app/src/main.ts`
  ([docs/ai-chat.md, Ask AI entry](ai-chat.md#ask-ai-entry-openaskai)). The new chat is a draft until the prompt is
  sent, so a cancel inside the 3 s window creates no chat.

## Stocks by voice (removed 2026-12-16)

Krakora no longer opens stocks or answers price questions (Eugene, 2026-12-16: "not even to open stock pages").
"Stock chart for Google on Bloomberg", "what is the price of bitcoin", "look up nvidia" and "find a stock" answer
**Not a navigation command**. Say **markets** to open the watchlist, then pick a row with the ring or by its number,
or search on the phone. The lookup code (`app/src/markets-lookup.ts`, provider searches, asset classes) stays for
typed search in Markets ([markets.md](markets.md)). The spoken lookup's parse rules, listing understanding and
measurements are in this file's git history (before commit `7c676f4c`).

## What the glasses show (since 2026-12-16)

Idle, the wake detector is waiting: **Standby · say Okay Krakora**, or **Krakora standby** where that does not fit, in
each surface's small standby slot. The idle label never says "listening": people read "Jarvis listening" as "speak
now" and said a navigation word without the wake word (Eugene, 2026-12-16).

After the wake word (phase 3 of [jarvis-navigation.md](jarvis-navigation.md), 2026-12-16):

- **Every surface except the HUD: a centred popup**, a bordered box over the page (276 x 96 px at x 150, y 96). Line 1
  is **JARVIS · Say a command**, then **JARVIS** with the words heard so far on lines 2 and 3: the newest words, with a
  left ellipsis when older words no longer fit, so a long sentence always shows what Krakora heard last. With
  Understanding running, line 1 reads **JARVIS · Understanding…**. A result replaces the words: **Not a navigation
  command**, **Could not run command**, or a note such as **Page 5 (last page)**; it shows for 1.5 s, then the popup
  closes. A command that opens another page closes the popup at once (the new page replaces it); a command that stays
  on the page closes it too. Numbered rows stay visible to the left of the box. Say a displayed number or press its
  number key (1–9). When the popup itself offers actions, a ring swipe moves the `>` marker and a tap picks that
  action. **More actions** appears during the command prompt on pages that have an action menu.
- **The HUD: each style's Krakora panel**, row 1 **JARVIS** and the state (LIVE, Understanding…, the follow-up seconds),
  row 2 the newest words with a left ellipsis; a result takes the panel. Prism Chassis shows the same on its one-line
  dock.
- **Follow-up window** (no wake word needed): **Next command? 8s** in the standby slot; words spoken in the window open
  the popup.

Pixel pages paint the popup into their own image tiles and resend the tiles underneath to close it. Native-text pages
show it with a black image behind a text box (both mounted, unwritten, with the page) and are rebuilt at the same
position and selection to close it. Screenshots: [jarvis-display/](jarvis-display/).
## Capture since 2026-12-16 (navigation only)

Commands are one to three words, so capture is short (`bridge/wake-word.mjs` createEndpoint, `app/src/wake-word.ts`):

- **End of speech:** 440 ms of silence (22 VAD frames of 20 ms), for every command.
- **Longest command:** 2.5 s from the speech onset (`COMMAND_MS`, bridge `MAX_CAPTURE_FRAMES` 125; the bridge ends
  the command there, end `cap`). Until 1.0.394 it counted from the wake word, which cut a late start short (1.0.393:
  onset at 1.4 s, cut at 2.4 s). A bridge or app of 1.0.394 or older keeps the count from the wake.
- **No hold:** the unfinished-phrase hold (`WAKE_HOLD_MS`, `wakeNeedsMore`) and the bridge's `resume` flag were
  removed; no navigation command has a pause inside it. An end that an older bridge still marks `resume` runs at once.
- **Follow-up reply:** keeps 400 ms before the detected onset, as before.
- **Speech level (2026-12-16, after the 1.0.389 G2 log):** a frame is speech at 3 x the room's noise floor (onset,
  3 frames) and stays speech down to 2 x; the floor is the 20th percentile of the last 2 s of frame levels, fed by the
  listening audio before the wake, so a capture starts from the room level just before it, and paused from a speech
  onset to its end, so a command is measured against the room before it and never against itself. Until then the estimate
  started at 25 RMS and learned only from frames under the threshold, so a room level of 90 RMS or more (the G2) held
  it there: no command ever ended on silence (0 of 90 timing lines had `speechEnd`), and room noise opened follow-up
  "replies" (all 39 empty transcripts were follow-ups).
- **Wait for a command (setting, Voice card, 2026-12-16):** 3 s, **5 s** (default), 10 s or 15 s, counted from the
  moment the "say a command" cue is shown on the glasses; if the cue paint is skipped, from the wake plus the last
  measured cue delay. No onset by then ends the capture at once with no audio (`noSpeech`, timing line
  `audio=0ms words=0`) and goes back to standby with nothing shown; a transcript with no words after a wake does the
  same. The app sends the deadline with each capture packet (`wait`, a byte offset in its command buffer, 0 until the
  cue shows); a bridge that supports it says `capabilities.wakeWait`. Safety cap in the app: cue + wait + 2.5 s.
  Why (Eugene, beta 1.0.393: "it only listens for about 2 seconds then goes back to stand by"): 1.0.392 gave 1.5 s
  from the wake word; the cue took 120-895 ms and he waits for it, so 8 of 9 wakes in the log ended `no-speech` at
  1.52 s with no speech at all (peak 480-618 against a floor of 320-438). Without `wakeWait` (an older bridge) the
  1.5 s from the wake still applies.
- **Follow-up window:** unchanged: it waits for its own countdown, and a reply is capped 2.5 s after its onset.
- **Repeated wake word:** a transcript that is only the wake word ("Okay Krakora.", "Krakora?", "OK Krakora", "Okay Krakora,
  okay Krakora", Whisper's near spellings; the old "Hey Jarvis." too, as a migration aid) is command `ack`: a random acknowledgement (`wakeAcks`: "Yes?", "I'm here",
  "Ready and waiting", "At your service", "More work, master?", "Still here", "Go ahead", "All ears", "Listening, sir",
  "Standing by"; never the same twice in a row) and a fresh command window with the follow-up countdown, 8 s when the
  follow-up window is Off. No Understanding call. "Okay Krakora, coding" runs coding (the wake word is removed first).

**Capture levels.** The bridge logs one line per command capture and per follow-up window: levels only, never audio
or words (frame RMS of 16-bit PCM, full scale 32767):

```
[wake-word] capture session=3 kind=wake end=silence floor=212>240 peak=2810 onset=300ms speech=340ms heard=1120ms
```

kind: `wake` (after the wake word) or `follow` (follow-up window); end: `silence` (440 ms end), `no-speech` (no onset
by the wait), `cap` (2.5 s after the onset) or `closed` (the app ended it: a follow-up window that ran out, or the
safety cap); wait (paced wake captures only): the no-onset deadline from the capture start, `pending` before the cue;
floor: the room level when the capture began > when the line was written; peak: the loudest 20 ms; onset: where
speech began after the start; speech: onset to the last speech frame; heard: audio the bridge examined. With
`HUD_DESK_WAKE_LEVELS=1` in the bridge's environment the line ends with `levels=`: the loudest frame of each 80 ms,
in order, so a G2 trace shows the room level, the command and whether the end was reachable (speech must reach
3 x floor; the end needs 440 ms below 2 x floor).

The phone and the bridge log still get one timing line per command (`wakeTimingLine`); the `hold`, `lookup`,
`stockUnderstand` and `open` stages are gone:

```
Okay Krakora next-module total=2102ms cue=310ms capture=1400ms speechEnd=900ms endpoint=500ms
  audio=1300ms transcribe=402ms match=0ms page=300ms understand=420ms heard=[Next module.]
```

Measured on synthetic PCM only (`tests/wake-capture.test.mjs`, `tests/fixtures/wake-pcm.mjs`: room noise 20-400
RMS, speech 1500-3000 RMS): short commands end 410-490 ms after speech, a silent wake at 1.52 s; the 1.0.389 detector
ran to the 2.5 s cap at room levels of 120 RMS and more. Not yet measured on Eugene's G2 recordings (phase 4 of
[jarvis-navigation.md](jarvis-navigation.md)); the capture level line above is the evidence to collect.

## Long commands (2026-12-16)

*History: beta 1.0.388. Replaced the same day by navigation only; see "Capture since 2026-12-16" above. The exit
words and the 3 s wait for a back that loads its page still apply.*

Eugene (2026-12-16, beta 1.0.386): "simple commands like coding markets reader, 1, 2, 3 etc works. but 'stock chart for
google on bloomberg' sometimes it takes 5-6 tries" and "when i enter the voice commands menu with jarvis, there doesn't
seem to be a way to exit from there with a voice command?". The bridge log of that session had two commands cut at
"Open the stock chart for..." and "Open the stock page for", and a reply to "Which company?" heard as "Book."
(evidence table: [worklog.md](worklog.md), 2026-12-16 jarvis-speed).

How a command is captured now (`bridge/wake-word.mjs` createEndpoint, `app/src/wake-word.ts`):

- **End of speech.** 480 ms of silence ends a command, as before. Once the speech has lasted 1.2 s, 640 ms is needed:
  long commands have pauses between their phrases.
- **Unfinished phrases are held.** When the transcript at the end stops on a word a command does not end on (for, of,
  on, from, with, the, chart, page, price, quote, stock, open, …) or on Whisper's trailing "...", the app keeps
  listening for up to 1.2 s more (`wakeNeedsMore`, `WAKE_HOLD_MS`). The glasses show what was heard so far. If
  speech starts again, the end moves; if not, the command runs as heard ("Open the stock chart for" asks "Which
  company?"). A complete command, a number or one word alone is never held. The transcript of the held audio is
  reused, so the hold adds no transcription. Only a bridge that answers `resume` (1.0.388 and later) is held.
- **Longest command 7 s** (was 4 s), counted from the wake word. Silence still ends short commands at once.
- **A reply after "Which company?"** keeps 400 ms before the detected onset (was 160 ms): a soft first sound (the f
  of "Facebook") comes before the onset the detector needs.

What Krakora reads in a lookup (`app/src/markets-lookup.ts` parseMarketLookup):

- A spoken source at the end is a provider choice, never part of the name: "on", "from", "with", "using", "via",
  "in" or "through" before Bloomberg, Twelve Data or FMP ("using the Bloomberg terminal", "with Twelve Data", "via
  F M P"), also as Whisper spells them (Blumberg, 12 data). A source cut off after its preposition ("Stock chart for
  Google on...") leaves the name clean. "for ON" and "of IN" stay tickers. A named source that is not set up still
  answers "… is not set up."
- Lead-ins: "I want (to see) …", "I'd like …", "Can I see …", "Can you show me …", "Give me …", "Get me …",
  "Tell me …", "What is / what's (the current) price of …".
- Questions about one instrument: "how is gold doing", "how's Tesla trading", "what's bitcoin trading at", "how much is
  ether (worth)" (one to three words; pronouns, app screens, "the market", weather and time are not instruments).
- "Open the reader", "go to markets": "open the X" and "go to X" read as "open X".

On the glasses: the transcript and **Looking up on Bloomberg…** while the providers search, the transcript and
**Understanding…** while the Understanding provider decides (`wakeStockLooking`, `wakeIntentThinking`, nine
languages), then the result as before.

Leaving a page by voice: **back**, **go back**, **exit**, **close**, **cancel** (also "close this", "exit this", "go
out"). The voice commands page shows "back · exit". On the voice commands page opened from a module list, a spoken
back now waits for the list to load (it answered "Could not run command" while the list was still loading); any back
handler that loads its page after returning gets up to 3 s. `scripts/check-voice-exit-simulator.mjs` checks exit,
close and go back from page 2 on the G2 simulator.

**Timing line.** Every spoken command writes one line to the bridge log (`[app] Wake …`) and to the phone's
diagnostics (`wakeTimingLine`). The phone's copy ends with the transcript; the bridge log's copy ends with the word count
(`words=6`), as the bridge does not log transcripts (store/privacy-and-terms.md):

```
Okay Krakora stock-lookup total=9002ms cue=310ms capture=3400ms speechEnd=2700ms endpoint=700ms hold=1250ms
  audio=3300ms transcribe=402ms match=0ms page=5200ms lookup=2100ms stockUnderstand=900ms open=2000ms
  heard=[Stock chart for Google on Bloomberg.]
```

total is wake word heard to command done (capture + transcribe + match + page). cue: the numbered page shown;
capture: wake word to end of capture; speechEnd: speech length; endpoint: silence waited; hold: time held for an
unfinished phrase; audio: audio sent to speech-to-text; transcribe: speech-to-text after capture (0 when the preview
was reused); page: the whole command after the transcript, split into understand (Understanding of an unmatched
command), lookup (provider searches), stockUnderstand (Understanding of the candidates) and open (opening the
security). The phone's transcript is at most 120 characters; there are no keys or provider data in either copy.

## Spoken number corrections

Command capture supplies the transcriber with the visible number words and valid command phrases (since
2026-12-16 no stock names, tickers or "stock chart" words). Document and mail labels stay out of the prompt. On a miss, a whole-utterance alias
like “end” or “number end” can suggest 10 only when target 10 is visible. The prompt requires an explicit ring
or voice selection. “Stop listening” still ends the session. The same alias can annotate a visible choice in the
intent provider's candidate list. The transcriber hint reaches Whisper, the bridge's cloud audio chat models (Gemini and OpenRouter — OpenRouter voice uses its own audio-capable model setting under **Settings → Local or cloud AI → Voice to text**, defaulting to `google/gemini-3.5-flash-lite` at $0.30/M audio input, $0.30/M text input, $2.50/M output checked 2026-12-16 UTC, independent of AI Chat's chat model, while reusing AI Chat's OpenRouter key on the PC) and OpenRouter transcription endpoints that support provider-specific prompts.

### Number recognition measurement

Four Windows voices at three rates spoke each number from one to twelve, both alone and after “number.”
Each recording was tested clean and with 15 dB noise. The 576 generated clips went through local CPU Whisper
base.en on the same PCM twice, first with an empty prompt and then with the current vocabulary and 12 visible
targets. The experiment used `scripts/voice-command-samples.ps1 -Output .local/voice-numbers/audio -Forms voice-number-forms.json`
and `node scripts/benchmark-voice-command-forms.mjs voice-number-forms.json --compare-number-prompts`.

| Spoken form | Exact without prompt | Exact with prompt | Correct alias confirmations without / with prompt |
| --- | ---: | ---: | ---: |
| Bare number | 224/288 | 244/288 | 15 / 0 |
| “Number N” | 288/288 | 288/288 | 0 / 0 |
| “Ten” alone | 22/24 | 22/24 | 0 / 0 |
| “Number ten” | 24/24 | 24/24 | 0 / 0 |

The prompted run resolved 20 additional bare numbers exactly overall. The largest gains were five (14→24)
and four (4→14). Twelve dropped from 20 to 14. The previous parser would have automatically accepted 12 additional
unprompted bare clips through its old speech-to-text aliases, for 236/288 total correct actions. The current policy
offers a confirmation for all 15 cases it recognises by alias. There were zero wrong numbered selections and zero incorrect
alias confirmations in the sample. These Windows voices did not produce “end” for ten. The G2 simulator injected
“Number end,” displayed a confirmation for target 10 and accepted “Ten” before opening it.

`node scripts/benchmark-voice-intent.mjs --number-misses` fed the 34 nonempty prompted misses that passed
neither the exact parser nor the alias check to the local classifier with 12 visible targets. It offered
19 correct number confirmations and asked for a retry 15 times. It ran zero automatic actions. Median intent
latency was 510 ms and p95 was 747 ms. The first request, which loaded the model, took 8,151 ms.

A keyboard action moves to Okay Krakora when it is (1) a navigation verb or a whole-screen action, (2) expressible as a
short phrase no other command sounds like, and (3) safe on a false wake (reversible or harmless). An action moves to
Hey Even when the useful form is a question about state across a module ("what needs me"), not a step.

## Review of every keys-page entry

Decision: **K** keyboard-only, **J** Okay Krakora (built in this change unless marked "had"), **E** Hey Even proposal.

| Keys-page entry | Keys | Decision | Reason |
|---|---|---|---|
| Row down, up | j k · Down Up | K | One row at a time is too fine for speech; Krakora numbers the rows instead ("four"). |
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
| Archive, delete | e · # · Del | K | "archive mail" was a Krakora command from 2026-12-15 to 2026-12-16; removed with navigation only: the ring archives. Delete stays on keys: harder to reverse. |
| Unread, read | Shift+U · Shift+I | K | Opening a mail marks it read; "mark unread" is a rare correction and a two-word phrase near others. Candidate if asked. |
| Star, undo | s · z | K | "star this mail" was a Krakora command from 2026-12-15 to 2026-12-16; removed with navigation only: the ring stars. Undo stays on keys: it is timed (MAIL_UNDO_MS) and context-bound. |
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
| Menu, Quick open (one row on the ? page) | Ctrl+, · Ctrl+P | see the two rows above | Merged on 2026-12-18 so the page keeps fitting Departure 7x14. |
| Font page | Ctrl+Shift+F | K | Opens the font page of the screen in front (2026-12-18); "menu" then the Font row reaches the same page by voice. |
| Commands | Ctrl+Shift+P | K | A filtered list; "menu" covers the screen's own actions. |
| Recent | Ctrl+E · Ctrl+Tab | J | **"recent"**, "recent places" (new); its rows are then numbered. |
| Find, next | Ctrl+F · F3 | K | The query is free text. |
| Previous match | Shift+F3 · Shift+Enter | K | Follows a typed find. |
| Search content | Ctrl+F, Enter | K | The query is free text. |
| Ask AI | Ctrl+I | J | **"ask AI"** (2026-12-18): Ask AI for the screen in front (VS Code's and Cursor's inline AI chat key); where it is not offered, one line says so. On the ? page it shares the Refresh, new row (`Ctrl+R · N · I`) so the page keeps fitting Misc Fixed 7x14. |
| Refresh, new | Ctrl+R · Ctrl+N | J (refresh), K (new) | "refresh page", "refresh". "new chat" was removed on 2026-12-16: it starts work rather than moving between screens; say "ai chat" and start one there. |
| Back, forward | Alt+Left · Alt+Right | K | History steps are rare; "back" covers the common case. |
| This page | ? | J | **"voice commands"**, "commands", "help" (new): opens page 2. |

## Short or longer phrases (measured 2026-12-15)

*History: the archive, star and new chat rows below were measured while those were commands; they were removed on
2026-12-16. The other rows still decide the shown forms.*

Eugene (2026-12-15): "sometimes voice recognition recognizes two three-word commands better than single word
commands; if I just say next sometimes it doesn't pick it up as well as next page". Checked against published work and
measured on this pipeline.

### What the literature says

- Short words are recognised worse. Goldwater, Jurafsky and Manning found higher word error rates for short and
  infrequent words, for words at the start of a turn and for doubly confusable pairs; speaker differences add large
  variance ([Speech Communication 52(3), 2010](https://nlp.stanford.edu/~manning/papers/goldwater10.pdf)). A Krakora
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

## Okay Krakora commands (since 2026-12-16)

The command set is the "Command set" table of [jarvis-navigation.md](jarvis-navigation.md): modules (coding, email,
messaging, markets, open reader, ai chat, go home), moving (next, previous, back, next module, previous module),
numbered rows (number &lt;N&gt;), reader position (page &lt;N&gt;, &lt;N&gt; percent), refresh page, open menu,
recent, voice commands and stop listening. Back also answers to exit, close and cancel
([Long commands](#long-commands-2026-12-16)). The hidden power level answers "detect power level", "detect power" and
"detect level" (and the other forms in `WAKE_SECRET_COMMANDS`). `tests/wake-word.test.mjs` checks the aliases and near
misses ("start", "stars", "the menu", "archive mail", "new chat" and "help me" match nothing). Where a command does not
apply (back on the HUD), Krakora answers **Could not run command** and nothing changes.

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
