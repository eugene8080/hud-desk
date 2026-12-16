# Voice commands: Hey Jarvis, Hey Even, and the keyboard-to-voice review

> **2026-12-16: Hey Jarvis becomes navigation only.** Stock lookup, price questions, mail actions and every AI Chat
> path leave Jarvis. Design and phases: [jarvis-navigation.md](jarvis-navigation.md). Sections below describe 1.0.388
> until the phase 2 worker updates them.

Generated: 2026-12-16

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

Keyboard commands act on the row or page in front of you. Hey Jarvis handles exact phrases immediately and can route
looser wording when Understanding is enabled. Hey Even is Even AI's sentence-level agent for read-only questions.

## Understanding

**Settings → Hey Jarvis → Understanding** defaults to **Local model (PC)**. The app checks its existing whole-phrase
grammar first. On a miss it sends the transcript, module, page kind and available command choices to the selected
provider. Choices use the same IDs as the help list and are filtered against the mounted screen. Numbered actions
refer to visible targets. A page or percentage choice requires a spoken number in range. Private row titles are
excluded. For example, “take me back to where I saw my holdings” can open Markets when that module is offered.

The app checks the two highest-ranked IDs and their scores before acting. Ollama and both OpenRouter options use
constrained JSON with model-reported scores. For TypeSafe Jev through the PC, the bridge converts the two highest
Choice probabilities to the same 0–100 scale. A score of at least 94 with a margin of at least 30 can run a command.
Close actionable scores (top score at least 42 and
margin at most 20) open a two-choice picker. Inferred numbered selections, mail archive/star, new chats and inferred
actions during a follow-up window require confirmation even at a high score. Use the ring to select a row or say its
selection number. A double-click cancels. The picker expires in 12 seconds. Low scores, invalid results and UNKNOWN
ask for another attempt. **Send unmatched questions to AI Chat** is off by default. With it on, a high-scoring
FALLBACK_CHAT on the initial command does not send by itself (since 2026-12-16): the glasses ask **Send to AI Chat?**
and a tap, “yes” or “one” sends; “no”, a double-click or 12 s without an answer sends nothing. A sentence that names
the AI (“ask Claude …”, “ask the AI …”, “tell ChatGPT …”, `explicitAiRequest`) goes to AI Chat without Understanding
or a confirmation. Understanding is also offered **MARKETS_LOOKUP** (a price, quote, chart or page of one named
instrument) whenever Markets is a module: “what is the price of Bitcoin” started a Claude session on 2026-12-16,
because the grammar had no question form and the only fitting choice was FALLBACK_CHAT. A request for an
unsupported view such as “show me what's overdue” can only go to AI Chat if classified as an information question.

The glasses show the Understanding provider and its score when it runs a command or asks you to try again with a scored result.
The confirmation picker shows each offered choice's score. **Last result** in Hey Jarvis Settings shows the latest
unmatched utterance checked during the current app session, the provider and time, and the top two choices with
scores or a short reason why classification was unavailable. The phone keeps that line in memory.

| Provider | Where Understanding runs | Key |
| --- | --- | --- |
| **Local model (PC)** | On the paired PC in loopback Ollama. Uses the smallest installed completion model by default. | None |
| **TypeSafe Jev (through your PC)** | The paired bridge sends unmatched transcripts, screen context and available command choices to TypeSafe. | Paste a TypeSafe key into the Hey Jarvis card and choose **Save on PC**. The phone shows **Saved on PC** with **Replace** and **Remove key**. |
| **OpenRouter (phone)** | The phone sends unmatched transcripts and command choices to OpenRouter and its model provider, using `openai/gpt-4.1-nano`. | **AI Chat → On this phone** |
| **TypeSafe Jev (OpenRouter, phone)** | The phone uses `typesafe/jev-router` on OpenRouter for unmatched transcripts and command choices, including when the PC bridge is absent. | **AI Chat → On this phone** |
| **Off** | Built-in phrases, stock grammar and visible-number correction remain available. | None |

Set `HUD_DESK_VOICE_INTENT_MODEL` on the bridge to choose another installed Ollama model. The separate
transcription setting controls where the audio goes. With no PC bridge, **Speak a command** can send audio to
the configured OpenRouter transcription model. Passive wake detection uses the bridge.

TypeSafe Jev through the PC is offered on a compatible directly paired PC. The bridge stores the credential in its
private local folder and exposes only a saved status and call count to the phone. It uses bearer authentication and sends
one Choice question with up to 255 options to `POST https://api.typesafe.ai/v1/systemone` using `jev-latest`.
The bridge validates the returned choice and probability distribution. The Settings card counts outbound
attempts since bridge start, including failed attempts. A seven-second timeout or invalid response leaves
Jarvis on the built-in command path. A missing key makes no call. TypeSafe lists $0.042 per million input
tokens with free output as of 2026-12-15. [TypeSafe API](https://docs.typesafe.ai/api/system-one) ·
[Choice](https://docs.typesafe.ai/primitives/choice) · [Pricing](https://typesafe.ai/pricing)

Both phone options use the saved AI Chat OpenRouter key directly from phone storage. The key goes only to OpenRouter.
With no key, a timeout or an invalid response, Jarvis uses the built-in command path. Jev Router selects the serving
model for each request and the cost varies with that model. [Jev Router model and pricing](https://openrouter.ai/typesafe/jev-router) ·
[GPT-4.1 Nano model and pricing](https://openrouter.ai/openai/gpt-4.1-nano)

### Classifier measurement

`node scripts/benchmark-voice-intent.mjs` replays the 83 invented loose utterances in
`tests/fixtures/voice-intent.json` after transcription. The PC's existing `qwen3.8-27b-ctx32k` ranked 70/83
correctly. It ran 46 correct actions, offered six confirmations containing the correct choice and retried 31
times, including two cold-load timeouts. There were zero wrong automatic actions in this fixture. Median classifier
latency was 502 ms, p95 was 704 ms and the first request reached the 10,064 ms timeout. The sample measures
decision latency and false actions on invented transcripts. It does not establish a population false-action rate.
OpenRouter was checked with a strict-schema fake response and a successful browser preflight. No existing key
was available to the benchmark runner, so live OpenRouter latency and accuracy remain open. The same runner
accepts `--openrouter` with an explicitly configured `OPENROUTER_API_KEY` to run the paid replay.
Jev's request, ranking, credential controls, call counting and error paths were checked against a fake HTTP
server. Live Jev measurements await a TypeSafe key.

## Open a stock by voice

From any screen, say “bring me the stock chart for AeroVironment”, “stock page for GOOG US”, or “AVAV chart”.
Every asset class works the same way (since 2026-12-16): “price of bitcoin”, “chart for gold”, “quote for EURUSD”,
“open ether”, “chart for S&P 500”. “Open” with one or two words that are not one of the app's screens (AI, chat,
mail, markets, menu, watchlist, …) is a lookup; “show”, “bring up” and “pull up” stay with the screens.
You can spell a ticker as “A V A V” or “alpha victor alpha victor”. Market words such as US, HK, London and Hong
Kong narrow the search. “Find a stock” asks “Which company?” and listens for a reply. After an empty lookup you can
say a market or another company. When listings are close, the glasses show a numbered list with their tickers and
markets. Say the number or a market, or use the ring.

Jarvis checks the selected Markets source first. Add “on Bloomberg”, “from Twelve Data” or “from F M P” to
override it for that lookup. Jarvis tells you if the named source needs setup. If another configured source finds
a ticker, Jarvis checks the preferred source for the same listing and opens it there if available. Otherwise
Jarvis names both sources and asks before opening the alternative. For a single proposed alternative, you can
also say “yes”. The saved source stays as set.

Jarvis tries a decoded ticker and market when Whisper glues them together, such as “googus” → “GOOG US”.
The split needs a listing in the inferred market. “Google” searches for Alphabet. An unqualified ticker favors its
US composite or primary listing. The watchlist and recently opened securities help rank close matches. Phonetic
candidates such as “arrow environment” for AeroVironment and “A V A” for AVAV are checked on the preferred source
and shown for confirmation. The directory is cached on the phone, with a 30-day refresh on demand. The keyless
Twelve Data reference feed receives exchange names for the download. The phonetic comparison runs on the phone.
Demo uses invented securities. The combined phone source checks FMP before Twelve Data. FMP can debit a second
search for a name fallback, and Twelve Data debits one credit per symbol search.

A sentence whose company name was cut off, such as “Open the stock chart for” or “Open the stock chart”, asks
“Which company?”. Jarvis does not search command words (open, stock, chart, page, for, me). Tickers that are also
words, such as ON or OPEN, stay searchable when spoken alone after “for”.

On Bloomberg (since 2026-12-16) a lookup reads 100 search rows of every asset class: shares, ETFs, currencies,
cryptocurrencies, indices, commodities and bonds. Reference requests then tell what each row is: its security type,
its company and primary listing, and a pair's two currencies. Each row gets one asset class from that metadata, never
from a list of names ([markets.md](markets.md#asset-classes-2026-12-16)): “bitcoin” opens XBTUSD Curncy because
Bloomberg's search ranks it and its reference data says CRYPTO. ETFs and funds found only by name rank below the
instrument itself (“S&P 500” → SPX Index, not SPY); futures rank below spot; one pair per currency, the one quoted in
USD (XBTUSD, not XBTEUR). Jarvis drops warrants, options, preferreds and private companies unless you name such a
product (“Facebook 3x ETP”). It keeps one listing per company. With no market spoken, that is the
primary listing, or the company's line in your default market when it trades there. Your default market is the
market most of the watchlist trades in, and US when there is no watchlist. With a spoken market, Jarvis searches
“name + market” and keeps the company's line in that market: “Google Swiss” → GOOGL SW. Bloomberg's own first
rows decide when a name is a former or brand name. “Facebook” finds META US. That kind of match is marked
inferred and never opens unasked: the glasses ask “yes” first, unless Understanding chooses it. The field names were
checked on the live Terminal with a field search; they are listed in [markets.md](markets.md#spoken-lookup).

For close or inferred listings, the configured Understanding provider receives one request with up to four questions
on the same transcript (TypeSafe System One evaluates them in parallel; Ollama and OpenRouter answer them as fields of
one JSON object):

- `security`: a choice over every collapsed candidate (up to 30, each with name, ticker, asset class, market or “no
  venue”, and whether it is on the watchlist or opened recently) plus NONE_OF_THE_ABOVE. The ids stay `STOCK_n`.
- `market`: the market, country or exchange the speaker named (14 markets, or UNSPECIFIED).
- `names_company`: whether the transcript names an instrument at all: a company, ticker, currency, cryptocurrency,
  commodity, index, fund or bond (TypeSafe Noul, 0 to 100). The key keeps its first name, so a phone app and a bridge
  of different versions still understand each other.
- `asset_class`: the kind of instrument meant, a choice over the classes present among the candidates (ids such as
  CRYPTO, COMMODITY, EQUITY) plus UNSPECIFIED. Asked only when the candidates hold two or more classes. A bridge
  without asset classes ignores it and answers the other three.

If `names_company` is below 50, Jarvis asks “Which company?”. A named class keeps only the candidates of that class:
one named instrument of the class opens, several are offered as the numbered list. A venue-less pick (a pair, an
index) is never treated as a foreign listing, and a named market applies only when listed securities remain: “US 10
year treasury” names the bond's country (live Jev: class bond, market US), so it does not start a search in the US. A named market that the candidates do not cover
starts one more search in that market. A named market that the candidates cover narrows the list to that market.
A high-confidence `security` choice opens the listing. A rejection, low score or unavailable provider leaves the
numbered list. The stock → market → company prompts stay as the fallback when one phrase is not enough. With
Understanding off, Jarvis uses the local ranking. Stock calls are counted in the lookup diagnostics and Jev stock
calls also count in the existing Jev counter. The `Stock decision` lines carry `market=`, `names=`, `class=` and
`candidates=`. A switch to another data source still requires your confirmation.

A spoken lookup opens the same view as a pick from the watchlist: on a source with company data, all company
pages, whichever word you use. Only the starting page differs. “Chart” starts on the watchlist's first
page, the price chart; “page”, or no such word, starts at the company overview. A source without company data opens the quote and
chart pages, as before.
The lookup and opening leave the watchlist alone. The security's **Add to watchlist** menu action saves it
explicitly when the listing belongs to the selected watchlist. The sources searched see the lookup text and
symbol. On a paired connection the bridge logs the original stock transcript, repaired query, source order, decision
and listing, plus each provider's result count and error code. The logs contain no provider credentials.
Normal detail and chart calls still apply.

On 2026-12-15, the running bridge returned zero results for AVAV and ORCL despite receiving valid Bloomberg
instrument responses. A read-only run through the corrected bridge returned AVAV US Equity for AVAV and
AeroVironment, and ORCL US Equity for ORCL and Oracle. Bloomberg lookup and FMP directory request shapes are
described by the providers. [Bloomberg API guide](https://data.bloomberglp.com/professional/sites/4/blpapi-developers-guide-2.54.pdf#page=101) ·
[FMP Search](https://site.financialmodelingprep.com/developer/docs#search)

## Long commands (2026-12-16)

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

What Jarvis reads in a lookup (`app/src/markets-lookup.ts` parseMarketLookup):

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

**Timing line.** Every spoken command writes one line to the bridge log (`[app] Hey Jarvis …`) and to the phone's
diagnostics (`wakeTimingLine`). The phone's copy ends with the transcript; the bridge log's copy ends with the word count
(`words=6`), as the bridge does not log transcripts (store/privacy-and-terms.md):

```
Hey Jarvis stock-lookup total=9002ms cue=310ms capture=3400ms speechEnd=2700ms endpoint=700ms hold=1250ms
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

Command capture supplies the transcriber with the visible number words and valid command phrases. Hints can also
include stock names and tickers from the watchlist, opening history and current stock choices. Document and mail
labels stay out of the prompt. On a miss, a whole-utterance alias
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
**voice commands**, **archive mail** and **star this mail** (shown forms; the one-word forms work too). Since 2026-12-16 back also answers to exit, close and cancel
([Long commands](#long-commands-2026-12-16)). `tests/wake-word.test.mjs` checks their aliases and near misses ("start",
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
