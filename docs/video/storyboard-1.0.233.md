# HUD Desk 1.0.233 video: storyboard
Updated: 2026-12-08 (UTC)

Two cuts of one recording. Every glasses frame comes from the official G2 simulator running the store fixture
(`scripts/store-preview.mjs`, invented data); phone frames come from the simulator's phone WebView over CDP; the
sharing stills are Eugene's cleaned captures `store/screenshots/50-55`. The only real text is the public-domain
editorial 'Is There a Santa Claus?' (The Sun, New York, 21 September 1897). AI answers shown are real answers of the
local models on this PC, cached in `.local/store-assets/` (see 'AI output').

Build: `node scripts/make-video.mjs` (see its header). Outputs in `.local/video/` (gitignored, never committed).

## Look (Eugene, 2026-12-08)

- **Through the lens.** The glasses frame is drawn the way a wearer sees it: green light over a soft-focus real scene,
  black transparent (additive blend), a slight glow. The background is a drop-in: the first `.mp4`, `.png` or `.jpg` in
  `.local/video/background/`; without one, a soft-focus scene made by the script (no stock footage).
- **Step by step.** One input per step, one short caption per step, held long enough to read.
- **Gesture badges.** Each input shows a badge in the top-right corner at the moment it happens.
- Glasses 576x288 scaled by whole numbers with nearest neighbour: 3x (1728x864) alone, 2x (1152x576) beside the phone
  (360x760 CSS px at 2x, scaled to 1.25x). Chapter name top left. No music. Narration:
  `docs/video/narration-1.0.233.md`.

## Inputs and their badges

The G2 is driven from the temple touchpad or the R1 ring; the simulator's automation API sends the same events
(`app/src/main.ts` glassEvent: CLICK, DOUBLE_CLICK, SCROLL_TOP / SCROLL_BOTTOM, LONG_PRESS; README 'Bluetooth keyboard').

| Badge          | G2 input                         | Simulator action           | App event                 |
|----------------|----------------------------------|----------------------------|---------------------------|
| Tap            | tap the touchpad or ring         | `click`                    | CLICK                     |
| Double tap     | double tap                       | `double_click`             | DOUBLE_CLICK (back)       |
| Swipe down/up  | swipe forward / back             | `down` / `up`              | SCROLL_BOTTOM / SCROLL_TOP|
| Hold           | press and hold (menu)            | `context_menu`             | firmware long-press menu  |
| Hold to talk   | press and hold in a conversation | `long_press` ... `release` | LONG_PRESS, then release  |
| Key `r`, Ctrl+2| Bluetooth keyboard               | key event in the page      | keydown                   |
| Phone: tap     | tap on the phone page            | CDP touch                  | DOM click                 |

## Master tour: 16:9, 1920x1080, 30 fps, H.264, about 3:57 (at most 4:00)

Seconds are planned; the build lengthens a scene to its recorded steps and to its narration clip.

| #  | Chapter   | s  | Steps: input -> caption                                                            | Data source |
|----|-----------|----|------------------------------------------------------------------------------------|-------------|
| 01 | Intro     | 5  | (none) -> HUD Desk 1.0.233: your PC on Even Realities G2 glasses                   | fixture sessions |
| 02 | Fonts     | 11 | Tap -> Open an agent's answer. Hold -> Hold for the menu. Tap 'Font' -> Pixel fonts made for the G2. Tap a font -> The page redraws in it | fixture thread d34f56 |
| 03 | Fonts     | 5  | Hold, Tap 'Compare' -> Compare the fonts on one page                                | same |
| 04 | Keyboard  | 6  | Key `?` -> Any Bluetooth keyboard works: ? lists every key. Esc -> Esc goes back    | keys page |
| 05 | Keyboard  | 11 | Ctrl+2 -> Email. Ctrl+3 -> Messaging. Ctrl+4 -> Reader. Ctrl+5 -> AI Chat. Ctrl+1 -> Coding. Ctrl+6 -> Settings on the phone | all modules, phone |
| 06 | Reader    | 9  | Phone: tap Share -> In Chrome on Android, tap Share. Phone: tap HUD Desk -> Pick HUD Desk. (result) -> Sent to HUD Desk | screenshots 50, 51, 52 |
| 07 | Reader    | 7  | Click the HUD Desk button -> On the desktop, one click in Chrome. (result) -> Sent | screenshots 53, 54, 55 |
| 08 | Reader    | 5  | Ctrl+4 -> It arrives in the Reader's Clipped list                                   | fixture reader list |
| 09 | Reader    | 8  | Swipe down, Tap -> Tap to open. Swipe down -> Swipe to turn the page                | store-fixture-santa.md |
| 10 | Reader    | 12 | Hold -> Hold for the menu. Tap 'Ask AI' -> Ask AI. Tap 'Summarize' -> Summarize this article. (dots) -> The local model on your PC writes it | local Ollama answer |
| 11 | Reader    | 9  | Hold, Tap 'Send to a chat' -> Send it to a chat. Tap 'Jo' -> Pick the chat. Tap -> Review, then send (demo: nothing is sent) | fixture chat 'Jo' |
| 12 | Reader    | 7  | Double tap, Swipe up, Tap -> The Feed tab: your papers, paid and free               | fixture newsFeeds |
| 13 | Reader    | 6  | Tap a paper -> Its headlines. / not opened, - opened                                | fixture newsLists |
| 14 | Reader    | 9  | Tap -> Full articles, fetched ahead. Swipe down x2 -> Page by page                  | fixture newsTexts |
| 15 | Reader    | 8  | Tap the book. Hold, Tap 'Contents' -> Books open with their contents. Tap a chapter -> Jump to a chapter | Sherlock Holmes EPUB if placed, else invented |
| 16 | Email     | 8  | Ctrl+2 -> Email. Swipe down, Tap -> A newsletter. Swipe down -> Its pictures, on the glasses | fixture mail 'news' |
| 17 | Email     | 11 | Key `r` -> R to reply. Typing -> Type on the keyboard. Enter -> Review the reply. Enter -> Send (demo: nothing is sent) | fixture compose |
| 18 | Coding    | 6  | Ctrl+1 -> Coding: every agent session on your PC. (wait) -> Dots move while an agent works | fixture sessions |
| 19 | Coding    | 10 | Swipe down, Tap -> Claude Code asks a question. Keys 1 2 3 4 -> Press 1, 2, 3 or 4. Tap -> Tap to answer (demo) | fixture thread c90e12 |
| 20 | Coding    | 7  | Tap -> A diff, aligned. Double tap, Tap -> A diagram, aligned                        | threads e78a90, f12g34 |
| 21 | Coding    | 9  | Hold to talk -> Hold to talk. Release -> Whisper transcribes on your PC. Tap -> Tap to send, double tap to cancel | local Whisper transcript |
| 22 | Messaging | 5  | Ctrl+3 -> Messaging: WhatsApp, Signal, Telegram through Beeper Desktop               | fixture chats |
| 23 | Messaging | 7  | Tap a chat, Tap the voice message -> Voice messages, transcribed on your PC          | fixture voice note, local Whisper |
| 24 | Messaging | 7  | Tap 'Renovation' -> Chinese messages, English line by line                          | fixture chat 'site' |
| 25 | Messaging | 8  | Hold to talk -> Hold to record a reply. Release -> Review it. Tap -> Send (demo)     | fixture chat 'Jo' |
| 26 | Messaging | 9  | Tap the photo -> A picture on the glasses. Tap -> AI Readout. Tap -> AI Labels: the words, read locally | infographic, cached local vision answers |
| 27 | AI Chat   | 7  | Ctrl+5 -> AI Chat. Ctrl+N -> Pick an engine: local or cloud                         | fixture aiEngines |
| 28 | AI Chat   | 7  | Double tap -> Ask AI in any module: the chat lands here. Tap -> The summary from scene 10 | fixture aiChats + scene 10 |
| 29 | Phone     | 14 | Phone: tap Coding -> The phone: a live copy of the glasses. Phone: tap Reader -> The Reader card. Phone: tap AI Chat -> Recent AI chats. Phone: tap Settings -> Settings fold away. (keyboard button) -> Red when keys stop arriving | simulator phone WebView |
| 30 | Outro     | 4  | (none) -> eugene8080.github.io/hud-desk                                             | title card |

## Short cut: 9:16, 1080x1920, 30 fps, about 50 s

Glasses at 2x, cropped to 1080 px around the content (the G2 page has empty side margins), through-the-lens look; the
Android captures scaled to the width. Captions large; badges top right as in the tour.

| #  | s | Frame                                   | From tour scene |
|----|---|-----------------------------------------|-----------------|
| S1 | 3 | 'Read the news on your G2 glasses'      | 12 (Feed tab)   |
| S2 | 7 | Android share: sheet, added             | 06              |
| S3 | 4 | the Clipped list                        | 08              |
| S4 | 4 | the Feed tab                            | 12              |
| S5 | 4 | a paper's headlines                     | 13              |
| S6 | 8 | a full article, page turns              | 14              |
| S7 | 9 | Ask AI: Summarize this article          | 10              |
| S8 | 8 | Claude asks, 1 2 3 4                    | 19              |
| S9 | 5 | eugene8080.github.io/hud-desk           | 30              |

## AI output

- Scene 10: the local Ollama model (`qwen4-35b-a3b-ctx128k`) answers 'Summarize this article' with the 1897 article as
  the source; cached in `.local/store-assets/video-santa-summary.json`.
- Scenes 21, 23, 25: Windows' built-in speech voice reads an invented sentence into a WAV and the PC's local Whisper
  transcribes it; cached in `.local/store-assets/video-voice-*.json`.
- Scene 26: the cached local AI Readout and AI Labels of the invented infographic (already in `.local/store-assets/`).
- Scene 24: the fixture's existing English lines.
- No cloud AI, no paid call.

## Scene clips for hand editing (Eugene, 2026-12-08)

The main output is a folder of scene clips; the full videos are joined from them.

- `.local/video/scenes/NN-<module>-<slug>.mp4`, one per scene above, in tour order: captions burned in, narration
  when `.local/video/narration/scene-NN.mp3` exists, else a silent track.
- `NN-...-clean.mp4`: the same frames with gesture badges, no captions, a silent track. `NN-....srt`: the scene's
  captions (times from the clip start). `NN-....mp3`: its narration, copied when there is one.
- Every clip: 1920x1080, 30 fps, H.264 High yuv420p, GOP 30 (closed, starts on a key frame), AAC 48 kHz stereo
  192 kb/s. The short's clips are the same at 1080x1920 in `.local/video/scenes-short/`.
- `.local/video/scenes/order.txt`: the ffmpeg concat list. Delete a line to drop a scene, add one to add it.
- Rebuild the tour from the list (no re-encode):
  `ffmpeg -y -f concat -safe 0 -i .local/video/scenes/order.txt -c copy .local/video/hud-desk-1.0.233-tour.mp4`
  (`node scripts/make-video.mjs --join` runs the same and also writes the silent tour and the short).
- One scene again: `node scripts/make-video.mjs --scene 07` (re-renders it from its recorded frames;
  add `--capture` to record it again in the simulator). Scene clip names:

| #  | Clip                       | #  | Clip                        |
|----|----------------------------|----|-----------------------------|
| 01 | 01-intro-title             | 16 | 16-email-newsletter         |
| 02 | 02-fonts-menu              | 17 | 17-email-reply              |
| 03 | 03-fonts-compare           | 18 | 18-coding-sessions          |
| 04 | 04-keyboard-keys           | 19 | 19-coding-question          |
| 05 | 05-keyboard-modules        | 20 | 20-coding-diff              |
| 06 | 06-reader-share-android    | 21 | 21-coding-voice             |
| 07 | 07-reader-share-chrome     | 22 | 22-messaging-chats          |
| 08 | 08-reader-clipped          | 23 | 23-messaging-voice-message  |
| 09 | 09-reader-article          | 24 | 24-messaging-translate      |
| 10 | 10-reader-ask-ai           | 25 | 25-messaging-voice-reply    |
| 11 | 11-reader-send-chat        | 26 | 26-messaging-picture        |
| 12 | 12-reader-feed             | 27 | 27-ai-engines               |
| 13 | 13-reader-headlines        | 28 | 28-ai-chats                 |
| 14 | 14-reader-full-article     | 29 | 29-phone                    |
| 15 | 15-reader-book             | 30 | 30-outro                    |

## Narration (coordinator)

Clips: `.local/video/narration/scene-NN.mp3` (NN = the scene number). Then `node scripts/make-video.mjs --compose`
re-renders every scene from the recorded frames (no simulator needed): a scene whose clip is longer than it is
lengthened on its last frame, the clip starts at the scene's start (loudness-normalised, no clipping), and the
tours are joined again: `hud-desk-1.0.233-tour.mp4` (narration) and `hud-desk-1.0.233-tour-silent.mp4`.
