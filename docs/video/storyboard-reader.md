# HUD Desk Reader tour: storyboard and shot plan
Updated: 2026-12-16 (UTC)

A tour of the Reader alone: the part of HUD Desk that the 1.0.233 tour (https://www.youtube.com/watch?v=HtZRN_1xOh0)
gave about ten short clips. This tour adds what that one did not show: a whole paper read through, Ask AI doing real work
on a book and on a PDF, offline reading, and a comment after Send to a chat. Narration: `docs/video/narration-reader.md`.

Written by worker reader-video (Claude Opus 5.5, task `task_9aa55923feef`); the book and PDF scenes rewritten for finance
viewers by worker reader-video-2 (Claude Opus 5.5, task `task_70e238388a1d`). Nothing is rendered yet: a Gemini worker
captures and renders later, one phase at a time (section 'Shot plan'). Eugene, 2026-12-16: "claude writes, gemini for
photos and video later. gemini work in phases".

## Sources (Eugene's choice, 2026-12-16)

Eugene chose real public-domain material for finance viewers: **The Wealth of Nations** for the book scenes (replaces the
Sherlock Holmes stories) and a **Federal Reserve Board** report for the PDF scenes (replaces the invented Contoso Optics
report). Rejected for copyright: the Essays of Warren Buffett, Berkshire Hathaway letters, Yale Investments Office reports.

`node scripts/video-reader-sources.mjs` fetches both, checks each SHA-256 against the pin in the script, and writes the
Reader-ready copies to `.local/video-reader/library/` (gitignored). Fetched and checked 2026-12-16 UTC:

| Document | Exact source | Edition / date | Bytes, SHA-256 |
|---|---|---|---|
| Adam Smith, *An Inquiry into the Nature and Causes of the Wealth of Nations* (1776) | https://www.gutenberg.org/cache/epub/3300/pg3300.txt (plain text, UTF-8) | Project Gutenberg eBook #3300, release 2002-06-01, "most recently updated" 2025-07-03 (header); served with last-modified 2026-11-02 | 2,468,951; `e91d52dc…3ae58d` |
| Board of Governors of the Federal Reserve System, *Monetary Policy Report*, July 2026 (semiannual report to Congress) | https://www.federalreserve.gov/monetarypolicy/files/20260710_mprfullreport.pdf (official PDF, linked from https://www.federalreserve.gov/monetarypolicy/publications/mpr_default.htm) | published 2026-07-10; data as of noon EDT 2026-07-08 (the report's own note); 77 PDF pages | 2,299,583; `d8109da6…e14a37` |

Rights, checked 2026-12-16:

- **The Wealth of Nations**: published 1776, public domain everywhere. Project Gutenberg's trademark terms: a copy
  that drops the Gutenberg licence must drop the Gutenberg name too. The prep script keeps only the text between the
  eBook's START and END markers, drops the title page, the eBook's own contents list and the producers' credit, and
  stops with an error if 'Gutenberg' or the credit is left in the output. So on screen and in the narration the book
  is credited to Adam Smith and 1776, never to Gutenberg. This storyboard (a citation, not a copy) keeps the URL.
- **Monetary Policy Report**: published by the Board of Governors (not a regional Reserve Bank, whose works can carry
  their own copyright; the Beige Book was not used because each issue is prepared at a Reserve Bank). The Board's
  site terms (https://www.federalreserve.gov/disclaimer.htm): "Unless otherwise indicated, information on Board's
  website is in the public domain and may be copied and distributed without permission. Please cite to the Board as
  the source of the information." The exception is material marked as a non-Board source: some figures in the report
  carry third-party data credits in their source notes. **Show the report's text pages on screen, not its charts**; the
  scenes below use the Summary (PDF pages 9-11) and Monetary Policy (PDF page 45) text pages.
- Names on screen: Adam Smith (the author, 1776) and the Board / FOMC (the publishing institution). The report's
  footnote on printed page 5 (PDF page 13) names the authors of a regional-bank blog: keep that footnote off screen
  (scroll R11 past PDF page 13, or frame the top of the page only). No other real person appears.

Printed pages and PDF pages: the report numbers its pages from the Summary (printed page 1 = PDF page 9). The Reader's
page counter shows the PDF page (`Pg 9/77`); the model, which reads the running heads, cites printed pages. The table
in 'AI output' gives both.

## Accuracy rule: the public build only

Every step is checked against tag `v1.0.300` (public on Even Hub since 2026-12-15), in the code at that tag, not from
memory. Capture from that tag as the 1.0.300 tour did (`scripts/video-300-fixture.mjs` serves the tag's `app/`).

| Step in this tour | Check at `v1.0.300` |
|---|---|
| Share from Android, desktop Chrome extension, Clipped tab | `readerTabSaved: 'Clipped'` (app/src/i18n/en.ts); share sheet since 1.0.181 |
| Feed tab, a paper's headlines, full articles fetched ahead | `readerTabNews: 'Feed'`; preload *Ready in advance* (docs/reader.md 'News feeds', 2026-12-07) |
| Read the paper through | ring: double tap to the headline list, swipe, tap. Keyboard `j` / `k` opens the next / previous row from an open document (`openNeighbor`, app/src/main.ts) |
| PC Library, the book's Contents | `readerTabPc: 'PC Library'`; a `.md` file in the Reader folder (`KINDS`, bridge/reader-folder.mjs) gets Contents from its Markdown headings (`markdownStructure`, bridge/reader-structure.mjs; both at the tag). The cleaned book has 64 entries: the book title, Introduction, Books I-V, 32 chapters, their parts and articles |
| Ask AI on a whole book | bridge/ai-chat.mjs: a Reader source longer than the model's window is answered from the relevant passages (since 1.0.199, commit b974d56c); the answer carries `aiDocumentRelevant`: *Long document: answered from the most relevant excerpts* |
| Ask AI on a PDF | the PDF's text layer (bridge/reader-pdf.mjs); the report's 169,491 characters (70,686 tokens) fit the model's 126,220-token window, so the whole text goes (`mode=fits`) |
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
data needs a credit: *Public-domain book: Adam Smith, 1776.*, *Federal Reserve Board, Monetary Policy Report, July 2026
(public domain).*, *Invented paper.*, *Answer from a local model on this PC.*, *Demo: nothing is sent.*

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
| R09 | `r09-book`              | Books       | 10 s   | No    | Tap (row 1), Swipe, Tap -> PC Library; Tap -> Books; Tap -> The Wealth of Nations; Hold, Tap -> Contents (Book I and its chapters); Swipe down, Tap -> Chapter I. Of the Division of Labour; Swipe down -> the pin factory page (*eighteen distinct operations*) | `library/Books/The Wealth of Nations.md` |
| R10 | `r10-ask-book`          | Ask AI      | 20 s   | No    | Hold; Swipe to Ask AI…; Tap -> Ask AI; Tap -> Ollama: the model on your PC; `r`, typing *What does Smith say about joint-stock companies and their directors? Answer in about 60 words.*; Enter -> review; Enter -> send (moving dots, cut); -> *Long document: answered from the most relevant excerpts*; the answer, page 1 (*managers rather of other people's money than of their own*); Swipe down -> page 2 | real answer, 'AI output' (a) |
| R11 | `r11-ask-report`        | Ask AI      | 18 s   | No    | Double tap to the list; Tap -> Reports; Tap -> Monetary Policy Report - July 2026 (`Pg 1/77`); Hold, Tap Go to -> page 9: the Summary; Hold, Ask AI, Ollama; `r`, typing *How high is inflation, why, and what is the Fed doing about it? Answer in about 60 words and give the page.*; Enter, Enter -> the answer: *Total PCE prices rose 4.1% and core PCE 3.4% … (pp. 1, 5)* | `library/Reports/Monetary Policy Report - July 2026.pdf`, real answer, 'AI output' (b) |
| R12 | `r12-keep-on-phone`     | Offline     | 6 s    | Yes   | Hold; Swipe to Keep on phone; Tap -> Keep on phone: a copy stays on the phone (phone card shows *Kept on phone*) | the report |
| R13 | `r13-airplane`          | Offline     | 12 s   | Yes   | Airplane mode (phone still) -> No internet, no PC; the glasses' Reader list: rows `[PDF\|On phone]`, Feed with the saved papers; status row *Read from the phone* | phone copies (see Phase B recipe) |
| R14 | `r14-offline-read`      | Offline     | 7 s    | No    | Tap -> the report opens; Swipe -> pages; Hold, Tap Contents -> Contents works (the report's outline: Summary, Recent Economic and Financial Developments, Monetary Policy …); Hold, Ask AI -> *This needs your PC. Connect, then try again.* | the report's phone copy |
| R15 | `r15-send-chat`         | Sharing     | 11 s   | No    | (online again) Hold; Swipe to Send to a chat…; Tap -> Pick the chat; Tap -> Jo -> Review: To, title, *Attached: Monetary Policy Report - July 2026.pdf*; Tap -> Tap to send (demo) -> *Sent* | chat 'Jo' (WhatsApp, invented); nothing is sent |
| R16 | `r16-comment`           | Sharing     | 10 s   | No    | Ctrl+3 -> Messaging: Jo's chat, the PDF on top; Hold to talk -> *Have a look at the inflation section on page five.*; Release -> Whisper's text; Tap -> Tap to send (demo) | local Whisper transcript (Phase B, as `scripts/video-assets.mjs` step 3) |
| R17 | `r17-outro`             | HUD Desk    | 5 s    | No    | none: end card: icon, *HUD Desk*, *Free on Even Hub*, `eugene8080.github.io/hud-desk` | card |

Running time: 155 s (2:35) planned, as before: the new material keeps every beat and length.

Order note: R12 (Keep on phone) is the bridge between Ask AI and Offline; the airplane still in R13 is the cut that tells
the viewer the PC is gone. R11 no longer needs the phone (the old R11 showed the Effort row; the new question answers at
Default, 'AI output' (b)). Page five in R16 is the report's printed page 5, where the inflation section starts.

## Short cut: 9:16, 1080x1920, 30 fps, about 52 s, captions and music

The brief asks for 9:16. The 1.0.300 Short was 16:9 at Eugene's request (2026-12-15) so the 2:1 glasses frame keeps its
size; open question for Eugene below. Glasses scaled to 1080 px wide, phone below where the tour has it.

| #  | From tour | Length | Caption |
|----|-----------|-------:|---------|
| S1 | R05       | 5 s    | Your newspapers on G2 glasses |
| S2 | R02       | 6 s    | Share any article from your phone |
| S3 | R07       | 6 s    | Full articles, page by page |
| S4 | R09       | 5 s    | The Wealth of Nations, with contents |
| S5 | R10       | 10 s   | Ask AI: Adam Smith on company directors |
| S6 | R11       | 9 s    | Or ask the Fed's report about inflation |
| S7 | R13       | 7 s    | No internet? It reads from the phone |
| S8 | R17       | 4 s    | HUD Desk on Even Hub |

Total 52 s. No narration (music only), as the 1.0.233 Short.

## AI output (run 2026-12-16 UTC)

Engine: the local Ollama model `qwen4-35b-a3b-ctx128k:latest` on the bridge PC, through the bridge's own AI Chat code
(`createAi`, local engine only, no web search, no cloud route), by `node scripts/video-reader-ask.mjs` after
`node scripts/video-reader-sources.mjs`. Answers cached in `.local/store-assets/reader/ask-<id>.json` (gitignored), with
the report's converted text in `mpr-2026-07.md` beside them for checking. No cloud AI, no paid call, no ElevenLabs. Every
question asks for about 60 words so the answer fits one or two glasses pages.

**(a) The book, joint-stock companies (used in R10).** Source: the cleaned Markdown book (2,220,760 characters, 785,792
tokens), far over the model's window (126,225 tokens), so the bridge used its long-document path (`mode=relevant`).
Effort: Default. 74 s. Question: *What does Smith say about joint-stock companies and their directors? Answer in about
60 words.* The answer, as given (519 characters):

> Smith argues that in joint-stock companies, directors are "managers rather of other people's money than of their
> own," so that "Negligence and profusion, therefore, must always prevail" — hence such companies rarely succeed without
> an exclusive privilege ([Article I. Of the public Works and Institutions...]). Their partiality misleads and
> discourages other branches of industry (same label). Directors of joint-stock companies, unlike regulated ones, tie
> their private interest to the trade's prosperity (same label).

Checked against the text (Book V, chapter I, part III, article I): both quotes are word for word, and "very seldom
succeeded without an exclusive privilege" is Smith's own point in the next sentence. Sentence 2 is right but narrower in
the book: Smith says it of joint-stock companies set up to promote a particular manufacture. Sentence 3 compresses a
contrast Smith draws about paying for forts and garrisons (the directors of a regulated company "have no particular
interest in the prosperity of the general trade"). The glasses' first page carries the two quotes; the narration uses
only those. The bracketed label is the passage heading the bridge gives the model, shown as the answer has it.

**(a2) The book, invisible hand (alternative, not used).** 34 s, Default. *Where does Smith write "invisible hand", and
what is he arguing there? Answer in about 60 words.*

> It appears in **[Chapter II. Of Restraints upon Importation from Foreign Countries of Such Goods as Can be Produced at
> Home]** (the excerpts give no book number): each individual, by "pursuing his own interest," is "led by an invisible
> hand to promote an end which was no part of his intention." He argues that private judgment beats statesmen directing
> capital, so home-market monopolies are "useless or hurtful."
>
> Caveat: this is one of only two occurrences in the supplied text, so I can't verify other instances.

Checked: the chapter (Book IV, chapter II) and the two quotes are right; "useless or hurtful" shortens "either a useless
or a hurtful regulation". The caveat is wrong: the phrase occurs once in the book. Kept as the alternative in case
Eugene prefers the famous passage; if used, the glasses must not show the caveat page.

**(b) The Fed report, inflation (used in R11).** Source: the official PDF through the Reader's text-layer conversion
(169,491 characters, 70,686 tokens; fits, `mode=fits`). Effort **Default: answered in 10 s**, 521 characters. Question:
*How high is inflation, why, and what is the Fed doing about it? Answer in about 60 words and give the page.* The answer,
as given:

> **Inflation:** Total PCE prices rose 4.1% and core PCE 3.4% over the 12 months ending May (pp. 1, 5) — well above the
> 2% goal.
>
> **Why:** Earlier tariff hikes, the post–Middle East conflict surge in energy prices (Strait of Hormuz constraints, late
> February), and AI-related high-tech demand (p. 1).
>
> **Fed response:** Funds rate target range held at 3½–3¾% since year-start, with the Committee vowing "to deliver price
> stability" (pp. 3–4).
>
> Note: figures reflect information available as of July 8, 2026, per the report.

Checked against the PDF (printed page = PDF page - 8):

```
Claim in the answer                     Printed  PDF  Report's words
--------------------------------------  -------  ---  ---------------------------
PCE 4.1 %, core 3.4 %, 12 months to May    1, 5  9,13  "rose 4.1 percent" ...
Causes: tariffs, energy, AI demand            1     9  Summary, Inflation
Rate held at 3 1/2 to 3 3/4 % since Jan    3,37  11,45 "has maintained the target"
"deliver price stability"                     4    12  "will deliver price ..."
Data as of 8 July 2026                     note    --  "as of noon EDT on July 8"
```

Every figure and cause is right. One slip: the report says "The Committee will deliver price stability"; the answer's
quote adds "to" ("vowing 'to deliver price stability'"). The narration does not repeat that line.

The same question at Effort **Off** answered in 56 s (579 characters, cached as `ask-mpr-inflation-off.json`): the same
4.1 % / 3.4 % / 24 % energy / 3½–3¾ % figures, pages cited loosely ("pages 1–3, 5–9, and 37"). The tour uses Default:
it is faster, cites tighter pages, and needs no Effort change on camera. (The earlier invented report failed at Default
with `answer too long`, the model's thinking counting against the bridge's 4,096-token cap, bridge/ai-engines.mjs; that
is reported to the coordinator separately and does not affect this question.)

The previous run's Holmes and Contoso answers are history (the 2026-12-16 'reader-video' worklog entry); they are not
used.

## Shot plan for the Gemini phases

Rules for every shot: invented papers, headlines and chats; real newspaper text never appears on screen; the book is
public domain (Adam Smith, 1776) and is never credited to Gutenberg on screen; the Fed report is public domain (Board of
Governors) and is shown by its text pages, not its charts or the footnote on PDF page 13; no broker note, market data
feed, PC name, mail address or living person on screen. Previews go to Eugene's Telegram as they are made
(`python %LOCALAPPDATA%\HudDesk\tg_send_file.py <png> "<caption>"`). Sizes: S = under 30 min of agent work, M = 30-90
min, L = more than 90 min. Run one phase, report, stop when usage is low; each shot is independent unless the table
says so.

### Phase A: stills and photos (no video)

| #  | Shot | Source | Data | Size |
|----|------|--------|------|------|
| A1 | Contact sheet of R04-R16 first frames from the `v1.0.300` simulator (one still per scene, 576x288 at 6x) | simulator capture | store fixture + additions in B1 | M (needs B1's fixture edits; else do A1 last) |
| A2 | Android share sheet stills R02 (check `store/screenshots/50-52`; re-take if a real site shows) | phone screenshot Eugene takes | an invented article page on example.org | S (Eugene: 3 screenshots) |
| A3 | Desktop Chrome extension still R03 (`store/screenshots/53, 55`) | existing captures | same | S |
| A4 | Airplane-mode still R13: the phone's quick settings with the plane icon on, then the Even app's HUD Desk page offline | phone screenshot Eugene takes | no notifications, no names on screen | S (Eugene: 2 screenshots) |
| A5 | Phone 'Kept on phone' card R12 | simulator phone WebView via CDP | fixture | S |
| A6 | Lifestyle photos (optional): reading on a plane window seat; a commuter train; a desk with a paper on the glasses | generated image (Gemini) | no real logos, no real paper mastheads, glasses look like G2 without a brand mark | M (3-4 images) |
| A7 | Thumbnail candidates, 3: (1) the glasses' Ask AI answer *Total PCE prices rose 4.1%* over the room; (2) The Wealth of Nations Contents with *Chapter I. Of the Division of Labour* bracketed; (3) a plane window with the Reader list `[PDF\|On phone]` | generated over real simulator frames | as above; no Fed seal or logo (official seals carry their own legal limits; the public-domain grant covers the text) | M |

### Phase B: capture and render

| #  | Shot | Source | Data | Size |
|----|------|--------|------|------|
| B1 | (Code, so a Claude, Codex or Cursor worker, not Gemini: CLAUDE.md 2026-12-16.) Fixture additions in `scripts/` only (no app/ or bridge/ change): a 4-page Harbour Ledger lead story (invented, R07); PC Library folders *Books* and *Reports* holding `.local/video-reader/library/` (run `node scripts/video-reader-sources.mjs`; R09, R11); the cached answers `ask-wealth-joint-stock.json` and `ask-mpr-inflation.json` in `videoData` (R10, R11; run `node scripts/video-reader-ask.mjs`, or copy `.local/store-assets/reader/` from this worktree); Jo's chat showing the shared PDF (R16) | code | public-domain documents + invented papers and chat | M |
| B2 | Record R04-R09, R12, R15 from `v1.0.300` with `STORE_VIDEO=1` (glasses + phone) | simulator capture | fixture | M |
| B3 | Record R10, R11 (Ask AI, typed question, cached answer) | simulator capture | cached answers | M |
| B4 | Offline R13-R14: run the fixture, let the phone sync save copies (it starts 4 s after the bridge answers), then stop the fixture server; the app's next call fails and the Reader opens the phone copy. **Not tried yet**: if the store fixture's copies do not save (Demo mode saves nothing), capture R13-R14 on Eugene's phone and G2 instead (phone screen recording + the 'On your glasses' preview) | simulator capture, else Eugene's phone | fixture copies | M (L if it falls back to the phone) |
| B5 | Voice R16: Windows speech says *Have a look at the inflation section on page five.*, local whisper.cpp transcribes it (as `scripts/video-assets.mjs` step 3); show Whisper's text, never the typed sentence | local tools | invented | S |
| B6 | Compose the tour (R01-R17) with `scripts/video-300-compose.py` style: treatment B-Normal, cards, captions, badges | render | | L |
| B7 | Narration: 17 lines from `docs/video/narration-reader.md`, voice 'Noah - Confident Canadian Narrator' (`eleven_v4`), made by the coordinator after Eugene says go (ElevenLabs credits); then voice-synced cuts | ElevenLabs (coordinator) | | S for the worker, credits for Eugene |
| B8 | Music: the same Pixabay track, ducked under the voice; a music-only cut too | local mix | | S |
| B9 | Short S1-S8 at 9:16 (or 16:9, Eugene's choice) from B2-B4 recordings | render | | M |
| B10 | Contact sheets of both cuts to Telegram for review | render | | S |

Outputs: `.local/video/reader/` (gitignored, never committed). No upload: Eugene uploads.

## Open questions for Eugene

1. Book question: joint-stock companies and their directors (used: Smith's quotes exact, a finance hook), or the
   invisible hand (alternative (a2): famous, but its answer ends with a wrong caveat that must stay off screen)?
2. Sound: narrated plus music (as 1.0.300), music only, or both cuts?
3. Short: 9:16 as in the brief, or 16:9 as the 1.0.300 Short?

Settled 2026-12-16: the book (The Wealth of Nations) and the PDF (the Board's Monetary Policy Report, July 2026) by
Eugene; the Effort question of the old R11 is gone (the new report question answers at Default).
