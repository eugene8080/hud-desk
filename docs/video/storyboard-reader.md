# HUD Desk Reader tour: storyboard and shot plan
Updated: 2026-12-16 (UTC)

A tour of the Reader alone: the part of HUD Desk that the 1.0.233 tour (https://www.youtube.com/watch?v=HtZRN_1xOh0)
gave about ten short clips. This tour adds what that one did not show: a whole paper read through, Ask AI doing real work
on a book and on a PDF, offline reading, and a comment after Send to a chat. Narration: `docs/video/narration-reader.md`.

Written by worker reader-video (Claude Opus 5.5, task `task_9aa55923feef`). Nothing is rendered yet: a Gemini worker
captures and renders later, one phase at a time (section 'Shot plan'). Eugene, 2026-12-16: "claude writes, gemini for
photos and video later. gemini work in phases".

## Accuracy rule: the public build only

Every step is checked against tag `v1.0.300` (public on Even Hub since 2026-12-15), in the code at that tag, not from
memory. Capture from that tag as the 1.0.300 tour did (`scripts/video-300-fixture.mjs` serves the tag's `app/`).

| Step in this tour | Check at `v1.0.300` |
|---|---|
| Share from Android, desktop Chrome extension, Clipped tab | `readerTabSaved: 'Clipped'` (app/src/i18n/en.ts); share sheet since 1.0.181 |
| Feed tab, a paper's headlines, full articles fetched ahead | `readerTabNews: 'Feed'`; preload *Ready in advance* (docs/reader.md 'News feeds', 2026-12-07) |
| Read the paper through | ring: double tap to the headline list, swipe, tap. Keyboard `j` / `k` opens the next / previous row from an open document (`openNeighbor`, app/src/main.ts) |
| PC Library, the book's Contents | `readerTabPc: 'PC Library'`; EPUB contents (1.0.195) |
| Ask AI on a whole book | bridge/ai-chat.mjs: a Reader source longer than the model's window is answered from the relevant passages (since 1.0.199, commit b974d56c); the answer carries `aiDocumentRelevant`: *Long document: answered from the most relevant excerpts* |
| Ask AI on a PDF | the PDF's text layer (bridge/reader-pdf.mjs); fits the window, so the whole text goes |
| Effort Off for the local model | phone Settings, AI Chat, the engine's *Effort* row (`aiEffort`, app/src/phone.ts); see 'AI output' for why |
| Keep on phone, Location: All / Phone | `offlineKeep`, `readerLocationAll`, `readerLocationPhone` |
| Airplane mode: Reader from the phone's copy | `offlineOnPhone: 'On phone'`, `offlineStatusOnPhone: 'Read from the phone'`, `offlineReaderHint`, `offlineNeedsPc` (fix of beta 1.0.265 is in 1.0.300) |
| Send to a chat, review, send | `shareToChatMenu: 'Send to a chat…'` (1.0.154) |
| A comment with the shared document | **Not a feature.** Send to a chat has no comment field in 1.0.300 or on main (the review is fixed text). The tour adds the comment as a voice reply in Messaging right after (public since 1.0.199) |

Left out because they are newer than 1.0.300 (beta only): the **Metered** tab (2026-12-13; in 1.0.300 a metered paper
sits in Feed with its `3/5` allowance), the *Paused* subscriber-only state (2026-12-13), Reddit feeds. Do not show them.

## Look and sound

The same as `docs/video/storyboard-1.0.300.md` 'Look and sound' (4K 3840x2160, 30 fps; treatment B-Normal through-the-lens
glasses over the blurred conference-room clip; phone WebView beside the glasses at 3x DPR; voice-synced cuts; Pixabay
'Electronic Corporate' by orvien under the narration, ducked). Chapter name top left, caption bottom, a note line where
data needs a credit: *Public-domain book (Project Gutenberg #1661).*, *Invented paper.*, *Invented company and figures.*,
*Answer from a local model on this PC.*, *Demo: nothing is sent.*

## Inputs and their badges

As in `docs/video/storyboard-1.0.233.md`, plus one row for the phone's system settings.

| Badge            | G2 input                          | Simulator action              | App event                  |
|------------------|-----------------------------------|-------------------------------|----------------------------|
| Tap              | tap the touchpad or ring          | `click`                       | CLICK                      |
| Double tap       | double tap                        | `double_click`                | DOUBLE_CLICK (back)        |
| Swipe down / up  | swipe forward / back              | `down` / `up`                 | SCROLL_BOTTOM / SCROLL_TOP |
| Press and hold   | press and hold (the menu)         | `context_menu`                | firmware long-press menu   |
| Hold to talk     | press and hold in a conversation  | `long_press`                  | LONG_PRESS                 |
| Release          | let go                            | `long_press_release`          | release: transcript review |
| Key cap(s)       | Bluetooth keyboard: `r`, Ctrl+4   | CDP Input.dispatchKeyEvent    | keydown                    |
| Tap on the phone | a tap on the phone page           | CDP touch                     | DOM click                  |
| Click in Chrome  | (still) the desktop extension     | none: Eugene's capture        | none                       |
| Airplane mode    | the phone's quick settings        | none: a phone still           | the bridge stops answering |

## Master tour: 16:9, 3840x2160, 30 fps, about 2:35

Steps are 'input -> caption'. Target lengths match the narration lines (at most 2.3 words a second).

| #   | Clip                    | Chapter     | Target | Phone | Steps (input -> caption) | Data |
|-----|-------------------------|-------------|-------:|:-----:|--------------------------|------|
| R01 | `r01-title`             | Reader      | 6 s    | No    | none: title card *The Reader* over the Clipped list (dots moving on a converting row) | fixture |
| R02 | `r02-share-android`     | Clipping    | 8 s    | Yes   | stills: phone tap -> In Chrome on Android: Share; phone tap -> Pick HUD Desk; -> Sent to HUD Desk | screenshots `store/screenshots/50-52` (an invented page; re-take if any shows a real site) |
| R03 | `r03-share-chrome`      | Clipping    | 6 s    | No    | stills: click -> On the desktop: one click in Chrome | screenshots `store/screenshots/53, 55` |
| R04 | `r04-clipped`           | Clipping    | 5 s    | No    | Ctrl+4 -> It arrives in Clipped (row `/` unopened, `{1}` on the tab) | fixture Clipped list |
| R05 | `r05-feed`              | Newspapers  | 7 s    | Yes   | Tap (row 1) -> tab chooser; Swipe -> `[Feed]`; Tap -> Feed: your papers, paid and free | 4 invented papers: The Harbour Ledger (Subscribed), Valley Courier (`3/5`), Open Meridian (Free stories), Daily Lantern (Free) |
| R06 | `r06-headlines`         | Newspapers  | 7 s    | No    | Tap -> The Harbour Ledger: `/` ready, `-` read | invented headlines |
| R07 | `r07-article`           | Newspapers  | 9 s    | No    | Tap -> The full article, fetched ahead; Swipe down x2 -> Swipe: page by page (`Pg 2/4`, `Pg 3/4`) | invented article, LENGTHENED to 4 pages (Phase B fixture work) |
| R08 | `r08-paper-through`     | Newspapers  | 8 s    | No    | Double tap -> back to the headlines; Swipe down -> the next story; Tap -> Read the paper through; key `j` -> or J for the next story | invented headlines 1-3 |
| R09 | `r09-book`              | Books       | 10 s   | No    | Tap (row 1), Swipe, Tap -> PC Library; Tap -> the book; Hold, Tap -> Contents; Swipe down x2, Tap -> II. The Red-Headed League | Gutenberg #1661 EPUB |
| R10 | `r10-ask-holmes`        | Ask AI      | 20 s   | No    | Hold; Swipe to Ask AI…; Tap -> Ask AI; Tap -> Ollama: the model on your PC; `r`, typing *In "The Red-Headed League", how did Holmes solve the crime?*; Enter -> review; Enter -> send (moving dots, cut); -> the answer, page 1; Swipe down -> page 2 | real answer, 'AI output' (a) |
| R11 | `r11-ask-report`        | Ask AI      | 18 s   | Yes   | PC Library -> Reports -> the PDF; Swipe -> the highlights table; Hold, Ask AI, Ollama; `r`, typing *Analyse this annual report. How did the business do, and what should an investor watch?*; Enter, Enter -> the answer: *Cash Flow: The Major Red Flag* | invented Contoso Optics report, real answer, 'AI output' (b) |
| R12 | `r12-keep-on-phone`     | Offline     | 6 s    | Yes   | Hold; Swipe to Keep on phone; Tap -> Keep on phone: a copy stays on the phone (phone card shows *Kept on phone*) | the report |
| R13 | `r13-airplane`          | Offline     | 12 s   | Yes   | Airplane mode (phone still) -> No internet, no PC; the glasses' Reader list: rows `[PDF\|On phone]`, Feed with the saved papers; status row *Read from the phone* | phone copies (see Phase B recipe) |
| R14 | `r14-offline-read`      | Offline     | 7 s    | No    | Tap -> the report opens; Swipe -> pages; Hold, Tap Contents -> Contents works; Hold, Ask AI -> *This needs your PC. Connect, then try again.* | the report's phone copy |
| R15 | `r15-send-chat`         | Sharing     | 11 s   | No    | (online again) Hold; Swipe to Send to a chat…; Tap -> Pick the chat; Tap -> Jo -> Review: To, title, *Attached: Contoso Optics … .pdf*; Tap -> Tap to send (demo) -> *Sent* | chat 'Jo' (WhatsApp, invented); nothing is sent |
| R16 | `r16-comment`           | Sharing     | 10 s   | No    | Ctrl+3 -> Messaging: Jo's chat, the PDF on top; Hold to talk -> *Have a look at the cash flow on page two.*; Release -> Whisper's text; Tap -> Tap to send (demo) | local Whisper transcript (Phase B, as `scripts/video-assets.mjs` step 3) |
| R17 | `r17-outro`             | HUD Desk    | 5 s    | No    | none: end card: icon, *HUD Desk*, *Free on Even Hub*, `eugene8080.github.io/hud-desk` | card |

Running time: 155 s (2:35) planned.

Order note: R12 (Keep on phone) is the bridge between Ask AI and Offline; the airplane still in R13 is the cut that tells
the viewer the PC is gone.

## Short cut: 9:16, 1080x1920, 30 fps, about 52 s, captions and music

The brief asks for 9:16. The 1.0.300 Short was 16:9 at Eugene's request (2026-12-15) so the 2:1 glasses frame keeps its
size; open question for Eugene below. Glasses scaled to 1080 px wide, phone below where the tour has it.

| #  | From tour | Length | Caption |
|----|-----------|-------:|---------|
| S1 | R05       | 5 s    | Your newspapers on G2 glasses |
| S2 | R02       | 6 s    | Share any article from your phone |
| S3 | R07       | 6 s    | Full articles, page by page |
| S4 | R09       | 5 s    | Your books, with contents |
| S5 | R10       | 10 s   | Ask AI: how did Holmes solve it? |
| S6 | R11       | 9 s    | Or: analyse this annual report |
| S7 | R13       | 7 s    | No internet? It reads from the phone |
| S8 | R17       | 4 s    | HUD Desk on Even Hub |

Total 52 s. No narration (music only), as the 1.0.233 Short.

## AI output (run once, 2026-12-16 UTC)

Engine: the local Ollama model `qwen4-35b-a3b-ctx128k:latest` on the bridge PC (the model of the 1.0.233 tour's
summary), through the bridge's own AI Chat code (`createAi`, local engine only, no web search, no cloud route), by
`node scripts/video-reader-ask.mjs`. Answers cached in `.local/store-assets/reader/ask-*.json` (gitignored). No cloud AI,
no paid call, no ElevenLabs.

**(a) Holmes.** Source: the whole EPUB as the bridge converts it (581,185 characters, about 227,000 tokens), more than
the model's window (126,235 tokens), so the bridge used its long-document path (`mode=relevant`). Effort: Default.
127 s. Question: *In "The Red-Headed League", how did Holmes solve the crime?* The answer, as given (abridged here only
by the line breaks; the cached file has every word):

> **1. The core insight — the "League" was only a device to empty the room.** ... "the only possible object of this
> rather fantastic business of the advertisement of the League, and the copying of the *Encyclopædia*, must be to get this
> not over-bright pawnbroker out of the way for a number of hours every day" ...
> **2. On-the-ground observations at Saxe-Coburg Square.** He beat on the pavement with his stick ... "His knees were what
> I wished to see… how worn, wrinkled, and stained they were. They spoke of those hours of burrowing." ... "saw the City
> and Suburban Bank abutted on our friend's premises, and felt that I had solved my problem."
> **3. Timing the raid.** ... "Saturday would suit them better than any other day, as it would give them two days for
> their escape." ...
> **4. The capture.** ... Holmes "had sprung out and seized the intruder by the collar" — identifying him as "John Clay" ...
> **Caveat:** the excerpts supplied are partial ...

Checked against the story: the four steps and the quotes are right. One slip: it says Holmes asked whether "his ears are
pierced for earrings" to identify the assistant as a known criminal; in the story Holmes asks Jabez Wilson that about
Spaulding, and the 'fourth smartest man in London' line is Holmes on John Clay. The glasses show the first two pages
(steps 1-2), which have no slip. The caveat line is the honest side of the long-document path: say "the passages that
matter", never "the whole book".

**(b) Annual report.** Source: `contoso-optics-annual-report-2025.pdf`, an invented company made by
`python scripts/video-reader-report.py` (figures computed so the statements tie; a note on the page says it is fictional),
read through the Reader's text-layer conversion (3,174 characters; fits, `mode=fits`). Question: *Analyse this annual
report. How did the business do, and what should an investor watch?*

- Effort **Default: failed twice**, `answer too long`, after 32 s and 28 s. The model thinks first, and its thinking
  counts against the bridge's answer cap (`OUTPUT_TOKENS = 4096`, bridge/ai-engines.mjs, the same at `v1.0.300`).
  A public user who asks this with this model at Default gets the error. Reported to the coordinator as a possible bug;
  not changed here (docs-only task).
- Effort **Off: answered in 8 s**, 4,131 characters. Extract (as given):

> **Cash Flow: The Major Red Flag** ... **Operating cash flow** fell 43.2%, from 113.4 to 64.4 million. **Free cash
> flow** virtually vanished, dropping from 75.4 to just 2.4 million. ... The company **borrowed an additional 65 million**
> on its floating-rate revolving loan ... Despite near-zero free cash flow, the company **paid out 53.5 million in
> dividends** (0.44/share), meaning the dividend was funded entirely by borrowing. ...
> | **Customer concentration** | One factory-robot customer now accounts for 38% of Industrial Sensors revenue (up from
> 31%). The contract expires June 2026 and is being renegotiated ... |

Checked against the PDF: every figure quoted above is right (revenue +12.5 %, operating cash flow 113.4 -> 64.4,
free cash flow 75.4 -> 2.4, dividends 53.5, new borrowing 65.0, 38 % customer). One slip elsewhere in the answer:
"Inventory nearly doubled to 176 million" (118 -> 176 is +49 %). Show the cash-flow and risk pages, not the inventory
line; the narration does not repeat it.

So R11 needs the engine's Effort set to **Off** on the phone before the capture (one phone shot in R11 can show the row,
or it stays off camera). The simulator's bridge must be the real bridge code with Ollama for a live run, or the capture
uses these cached answers through the store fixture as the 1.0.233 tour did (`videoData` in `scripts/store-preview.mjs`, which reads `.local/store-assets/`).

## Shot plan for the Gemini phases

Rules for every shot: invented papers, headlines, chats and companies only; real newspaper text never appears on screen;
the Holmes text is public domain (Gutenberg #1661); no real broker note, market data, PC name, mail address or person.
Previews go to Eugene's Telegram as they are made (`python %LOCALAPPDATA%\HudDesk\tg_send_file.py <png> "<caption>"`).
Sizes: S = under 30 min of agent work, M = 30-90 min, L = more than 90 min. Run one phase, report, stop when usage is low;
each shot is independent unless the table says so.

### Phase A: stills and photos (no video)

| #  | Shot | Source | Data | Size |
|----|------|--------|------|------|
| A1 | Contact sheet of R04-R16 first frames from the `v1.0.300` simulator (one still per scene, 576x288 at 6x) | simulator capture | store fixture + additions in B1 | M (needs B1's fixture edits; else do A1 last) |
| A2 | Android share sheet stills R02 (check `store/screenshots/50-52`; re-take if a real site shows) | phone screenshot Eugene takes | an invented article page on example.org | S (Eugene: 3 screenshots) |
| A3 | Desktop Chrome extension still R03 (`store/screenshots/53, 55`) | existing captures | same | S |
| A4 | Airplane-mode still R13: the phone's quick settings with the plane icon on, then the Even app's HUD Desk page offline | phone screenshot Eugene takes | no notifications, no names on screen | S (Eugene: 2 screenshots) |
| A5 | Phone 'Kept on phone' card R12 and the Effort row R11 | simulator phone WebView via CDP | fixture | S |
| A6 | Lifestyle photos (optional): reading on a plane window seat; a commuter train; a desk with a paper on the glasses | generated image (Gemini) | no real logos, no real paper mastheads, glasses look like G2 without a brand mark | M (3-4 images) |
| A7 | Thumbnail candidates, 3: (1) the glasses' Ask AI answer *Cash Flow: The Major Red Flag* over the room; (2) Holmes Contents page with *The Red-Headed League* bracketed; (3) a plane window with the Reader list `[PDF\|On phone]` | generated over real simulator frames | as above | M |

### Phase B: capture and render

| #  | Shot | Source | Data | Size |
|----|------|--------|------|------|
| B1 | (Code, so a Claude, Codex or Cursor worker, not Gemini: CLAUDE.md 2026-12-16.) Fixture additions in `scripts/` only (no app/ or bridge/ change): a 4-page Harbour Ledger lead story (invented, R07); a PC Library folder *Reports* holding the Contoso PDF (R11); the two cached answers in `videoData` (R10, R11; copy `.local/store-assets/reader/` from this worktree or run the two scripts again); Jo's chat showing the shared PDF (R16) | code | invented | M |
| B2 | Record R04-R09, R12, R15 from `v1.0.300` with `STORE_VIDEO=1` (glasses + phone) | simulator capture | fixture | M |
| B3 | Record R10, R11 (Ask AI, typed question, cached answer) | simulator capture | cached answers | M |
| B4 | Offline R13-R14: run the fixture, let the phone sync save copies (it starts 4 s after the bridge answers), then stop the fixture server; the app's next call fails and the Reader opens the phone copy. **Not tried yet**: if the store fixture's copies do not save (Demo mode saves nothing), capture R13-R14 on Eugene's phone and G2 instead (phone screen recording + the 'On your glasses' preview) | simulator capture, else Eugene's phone | fixture copies | M (L if it falls back to the phone) |
| B5 | Voice R16: Windows speech says *Have a look at the cash flow on page two.*, local whisper.cpp transcribes it (as `scripts/video-assets.mjs` step 3); show Whisper's text, never the typed sentence | local tools | invented | S |
| B6 | Compose the tour (R01-R17) with `scripts/video-300-compose.py` style: treatment B-Normal, cards, captions, badges | render | | L |
| B7 | Narration: 17 lines from `docs/video/narration-reader.md`, voice 'Noah - Confident Canadian Narrator' (`eleven_v4`), made by the coordinator after Eugene says go (ElevenLabs credits); then voice-synced cuts | ElevenLabs (coordinator) | | S for the worker, credits for Eugene |
| B8 | Music: the same Pixabay track, ducked under the voice; a music-only cut too | local mix | | S |
| B9 | Short S1-S8 at 9:16 (or 16:9, Eugene's choice) from B2-B4 recordings | render | | M |
| B10 | Contact sheets of both cuts to Telegram for review | render | | S |

Outputs: `.local/video/reader/` (gitignored, never committed). No upload: Eugene uploads.

## Open questions for Eugene

1. Story: *The Red-Headed League* (used, clean four-step answer), or another from the book (*The Speckled Band*,
   *A Scandal in Bohemia*)?
2. PDF: the invented Contoso Optics report (used; no rights question), or a public company's real annual report?
3. Sound: narrated plus music (as 1.0.300), music only, or both cuts?
4. Short: 9:16 as in the brief, or 16:9 as the 1.0.300 Short?
5. The PDF answer needs Effort Off with this model. Show that on screen, keep it off camera, or fix the Default first
   (the coordinator decides on the possible bug)?
