# Okay Krakora: navigation only (design, 2026-12-16)

Updated: 2026-12-18 (the name is a setting)

> 2026-12-18: the assistant was called Jarvis when this design was written. Its name and wake phrase are now one
> setting (default **Krakora**, wake phrase **Okay Krakora**; `app/src/assistant-name.ts`, [wake-word.md](wake-word.md)),
> and the text below uses the defaults. Quotes keep the words as said. File and identifier names (`jarvis-*.ts`,
> `VOICE_JARVIS_ORDER`) are internal and keep the old name.

This replaces the earlier direction in [voice-commands.md](voice-commands.md) where Krakora also looked up stocks,
answered price questions, acted on mail and handed sentences to AI Chat. Those parts are removed by this design.

## Why

Eugene (2026-12-16): HUD Desk is a desktop companion with many tools. An analyst researching a company picks a tool
(articles, Bloomberg, AI chat, mail, code, a model in Excel) and works in it; one assistant does not do all of them.
Krakora was confused by sentences such as "what's happening with NVIDIA", "why is nvidia share price dropping" and
"look up nvidia", because each fits several of its jobs (lookup, AI question, navigation). It was also slow for long
sentences, its text overlapped other text on some screens, and the words it heard were not visible while he spoke.
His decision: "strip it down to the bare bones and use JARVIS only for navigation. not even to open stock pages."

Model: the TypeSafe smart-home demo (https://docs.typesafe.ai/demos/smart-home), where Jev is a fast gatekeeper
over a closed set of actions, and the fan-out pattern (https://docs.typesafe.ai/patterns/fan-out): one request
carries every question, evaluated in parallel.

## Decisions (Eugene, 2026-12-16)

1. Krakora does navigation only. No stock lookup, no price questions, no mail actions (archive, star), no "ask
   Claude ...", no AI Chat fallback, no "Send to AI Chat?" confirm. Understanding offers Local model (PC), TypeSafe
   Jev (through your PC), TypeSafe Jev (OpenRouter, phone), and Off. The former OpenRouter (phone) setting migrates to Off.
2. If the grammar and selected Understanding provider find no navigation command, Krakora shows **Not a navigation
   command** and ends the command.
3. Markets gets no voice search for now (ring and phone only). The Markets lookup code stays for typed search.
4. Archive mail and star this mail leave Krakora; the ring does them.
5. Hey Even is unchanged by this design.

## Command set

| Kind | Shown phrase (short forms still accepted) |
| --- | --- |
| Modules | coding, email, messaging, markets, open reader, ai chat, go home |
| Move | next, previous, back (exit, close, cancel, go back), next module, previous module |
| Select | number &lt;N&gt; (visible numbered rows only) |
| Reader position | page &lt;N&gt;, &lt;N&gt; percent (in a reader) |
| Screen | refresh page |
| Menus | open menu, recent, voice commands |
| Control | stop listening |
| Hidden | power level; also detect power level, detect power, detect level (local easter egg; not on the voice commands page; 200,000,000 explodes, [power-explosion.md](power-explosion.md)) |

Removed besides the lookup, price, mail and AI paths: **new chat** (it starts work in AI Chat rather than
moving between screens; open AI Chat and start a chat there).

A command that does not apply on the current screen answers **Could not run command** and changes nothing.

Repeated wake word (Eugene, 2026-12-16): "Okay Krakora" said again while Krakora listens is not a command and never
"Not a navigation command": Krakora answers with a random acknowledgement ("Yes?", "I'm here", "More work, master?" ...,
`wakeAcks`, never the same twice in a row) and opens a fresh command window. "Okay Krakora, coding" runs coding.
A wake followed by no speech goes back to standby with nothing shown.

## Recognition path

1. **Exact grammar on the phone** (`app/src/wake-word.ts` WAKE_COMMANDS). Most commands end here.
   Since 2026-12-18 the personal answers come next (usage, catch me up, email from / latest from a name; fixed phrases,
   no AI: [voice-commands.md](voice-commands.md#personal-answers-2026-12-18)). Krakora is navigation and personal
   answers, with no AI.
2. **On a miss, one Understanding request** with the fan-out shape: a Choice over the navigation commands that apply on
   this screen plus `NOT_NAVIGATION`, with scores. Run only above the existing score and margin thresholds; otherwise
   **Not a navigation command**. Providers: TypeSafe Jev (through the PC, or Jev Router on OpenRouter) or local Ollama.
   These are small classifiers over a closed list, not chat models; no free text is generated.
3. Nothing else. No lookup, no LLM answer, no AI Chat.

## Capture and speed

- Commands are 1 to 3 words: maximum capture about 2.5 s, end on 400-500 ms of silence, no hold for unfinished phrases
  (the 1.2 s hold and 7 s cap of 1.0.388 were for long lookups and go away). Phase 2 set 2.5 s and 440 ms.
  In 1.0.389 the 440 ms end never fired on the G2 (the noise estimate could not learn a room level of 90 RMS or more);
  since task jarvis-capture the floor follows the room. After 1.0.394 the wait for a command is a setting (3, 5, 10 or
  15 s from the cue, 5 s default) and the 2.5 s cap counts from the speech onset
  ([voice-commands.md](voice-commands.md), "Capture since 2026-12-16").
- Constrained recognition, compared by measurement: Whisper with an initial prompt of the command phrases, against a
  grammar-only recogniser (for example Vosk with a phrase list), on the 816-clip set
  (`scripts/benchmark-voice-command-forms.mjs`) and on recordings of Eugene's voice through the G2 microphone.
- Target: about 1 s from end of speech to the screen changing. The per-command timing line (1.0.388) is the measure.

## One display on every surface

- Superseded by the Display decision below (2026-12-16): a centred popup on every surface except the HUD, and the
  HUD's own panel. The small slot of each surface keeps the standby label and the follow-up countdown only.
- States: `Jarvis ...` while listening; the live words heard, updated while speaking; then the result or
  **Not a navigation command**.
- Labels (Eugene, 2026-12-16: an idle label that read like "Jarvis listening" made people say a navigation word
  without the wake word), on every surface and the phone's wake indicator, nine languages:
  - Idle (wake detector running): **Standby · say Okay Krakora** (`wakeStandby`); where it does not fit,
    **Krakora standby** (`wakeStandbyShort`); never "[Okay Krakora]" or "Krakora" alone (`standbyForRoom` in
    `app/src/wake-targets.ts`, the HUD panels, Prism and the band renderer).
  - Awake, waiting for the command: **Krakora: say a command** (`wakeAwake`; HUD panels keep their own JARVIS prefix).
  - Follow-up window (no wake word needed): **Next command? 8s** (`wakeFollowNext`). "Listening" (`wakeListening`)
    was removed.
  - The text-page slot is 144 px native (x 216-360) and 17 cells in the pixel fonts, so the short label fits in every
    language.
- One shared render routine used by all surfaces; a golden image per surface guards against overlap.

## Display decision (Eugene, 2026-12-16, after the audit and popup spike)

- **Every surface except the HUD: a centred popup box** (Eugene's sketch: a bordered box, "JARVIS: Navigate to Home").
  Pixel-drawn pages paint it into their own tiles and restore the tiles on close (simulator: exact restore, about
  53 ms per update for the centred box). Native-text pages need a black image behind the box text (a text box alone
  is see-through); the image cannot be removed in place, so after a non-navigation result or stop the page is rebuilt
  at the same position and selection; after a successful command the page changes anyway.
  Evidence: [jarvis-popup-spike.md](jarvis-popup-spike.md), [jarvis-surfaces-audit.md](jarvis-surfaces-audit.md).
- **HUD: the existing Krakora panel of each style stays where it is**, reworked: row 1 the state (listening,
  Understanding, result), row 2 the newest words with a left ellipsis; a result takes the panel; covered message rows
  are redrawn on close; Prism Chassis uses its dock with the same two-row logic.
- Tests: a golden image per HUD style x state (listening, short and long words, Understanding, success, Not a
  navigation command, retry, follow-up) with a full message pane, failing on any pixel change outside the panel or a
  clipped panel text; every Krakora string in all nine languages measured in the HUD font against each style's panel
  width; the longest command and a 40-word sentence per style.

## Phases

| Phase | Work | Status |
| --- | --- | --- |
| 1 | Audit every surface in the simulator: what Krakora shows, where it overlaps; screenshots | dispatched 2026-12-16 |
| 2 | Strip Krakora to navigation; remove lookup, price, mail and AI paths; Not a navigation command; voice commands page and docs | done 2026-12-16 (branch jarvis-strip, commit 7c676f4c; docs/worklog.md) |
| 3 | Centred popup on all surfaces except the HUD; reworked HUD panel in place; golden images (after 2) | done 2026-12-16 (branch jarvis-display; see Phase 3 result) |
| 4 | Speed: short capture, constrained recognition, measured | open |
| 5 | Jev fan-out for paraphrases ("take me to my emails") over the navigation list | open |

## Phase 3 result (2026-12-16, branch jarvis-display)

- Code: one state formatter and one popup renderer in `app/src/jarvis-display.ts` (`JarvisView`, `jarvisPopupLines`,
  `paintJarvisPopupTiles`, `jarvisPopupBacking`, `hudJarvisStateOf`); `showWakeCaption` and `clearWakeCaption` in
  `app/src/main.ts` route every frame; the HUD rows in `app/src/hud-home/styles/jarvis-panel.ts`.
- Popup: 276 x 96 at (150, 96). Line 1 (JARVIS and the state) sits above the tile seam at y 144 and the words below it,
  so a transcript update rewrites the two bottom tiles only; frames are coalesced (a newer frame replaces a queued one).
  A state too long for line 1 in the native font (French "Dites une commande") moves to line 2.
- Native pages mount the popup (image `jarvis-pop-bg` ID 10, text `jarvis-pop` ID 11) with the standby slot when the
  page has room for three more containers; otherwise the slot alone, which then shows one line. A pixel popup over
  numbered rows is rebased to the clean rows when the numbers close.
- Results: a command that opens another page shows no result (the new page replaces the popup); a command that stays
  on the page closes the popup, unless it returns a note (`Page 5 (last page)`). The HUD still shows every result.
- Tests: `tests/jarvis-display.test.mjs` (formatter, nine-language fit in the popup and every HUD panel, goldens per
  HUD style x 9 states and popup goldens on a pixel list, pixel reader, Markets detail and the ? page in
  `tests/golden/jarvis/`); native popups in `tests/ui.test.mjs`.
- Simulator (`scripts/check-jarvis-display-simulator.mjs`): the popup on 10 surfaces and the panel on 7 HUD styles,
  [screenshots](jarvis-display/). Mean difference between the capture before the wake and after the popup closed:
  0.00 on the native Coding, Email, Reader and Markets lists, the native reader page, the ? page, Markets detail and
  the Terminus list; 0.13 to 0.18 on the Coding readers (only the animated footer activity text differs; the body and
  page counter are identical after the rebuild); 0.03 to 0.09 on the HUD styles (the iris animation).
- Open: G2 hardware latency of the four-tile popup and of the native rebuild on close (the simulator cannot measure
  either; earlier G2 diagnostics measured about 150 ms per tile write); the Prism dock holds only the last two or three
  words of a long sentence; private two-band styles receive `status` and `keepEnd` but their renderers are not in
  the public repo and were not checked.
