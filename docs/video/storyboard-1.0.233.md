# HUD Desk 1.0.233 video: storyboard
Updated: 2026-12-08 (UTC)

Two cuts of one recording. Every glasses frame comes from the official G2 simulator running the store fixture
(`scripts/store-preview.mjs` with `STORE_VIDEO=1`, invented data); phone frames come from the simulator's phone WebView over
CDP; the sharing stills are Eugene's cleaned captures `store/screenshots/50-55`. Real texts: the public-domain editorial 'Is
There a Santa Claus?' (The Sun, New York, 21 September 1897) and the public-domain book The Adventures of Sherlock Holmes
(Project Gutenberg #1661 EPUB, placed with Eugene's approval). AI answers shown are real answers of the local models on
this PC, cached in `.local/store-assets/` (see 'AI output').

Generator: `scripts/make-video.mjs` (recording and scene list), `scripts/video-compose.py` (frames to clips),
`scripts/video-assets.mjs` (local AI answers and the book). Outputs in `.local/video/` (gitignored, never committed).

## Look (Eugene, 2026-12-08)

- **Through the lens.** The glasses frame is light added over a soft-focus room (additive blend: black is transparent),
  with a glow and a slight tint behind the display. Background: the first `.mp4`, `.png` or `.jpg` in
  `.local/video/background/` (now Eugene's levelled conference-room clip, blurred so no lettering reads, darkened; each scene
  starts at its own place in it, a scene longer than the clip loops with a 1 s crossfade; the short uses the middle of it).
  Without a file, a soft-focus scene made by the script.
- **Step by step.** One input per step, one short caption per step. Pacing: after each input the clip keeps what the input
  caused at real speed and at most about 2 s of waiting (more for a longer caption); longer waits are cut, nothing is sped
  up. A scene whose narration line is longer gets proportionally longer steps.
- **Gesture badges** top right at the moment of each input (table below); typed text shows one key cap per character.
- Glasses 576x288 scaled by whole numbers with nearest neighbour: 3x (1728x864) alone, 2x (1152x576) beside the phone
  (the WebView at 360 CSS px, 2x). Chapter name top left, caption bottom, a small fixed note line where data needs a credit
  ('Public-domain example: ...', 'Invented mail.'). No music.

## Inputs and their badges

The G2 is driven from the temple touchpad or the R1 ring; the simulator's automation API sends the same events
(`app/src/main.ts` glassEvent: CLICK, DOUBLE_CLICK, SCROLL_BOTTOM / SCROLL_TOP, LONG_PRESS; README 'Bluetooth keyboard').
Keys go in as real key events of the WebView (CDP), the way a paired Bluetooth keyboard reaches the Even app.

| Badge            | G2 input                          | Simulator action              | App event                  |
|------------------|-----------------------------------|-------------------------------|----------------------------|
| Tap              | tap the touchpad or ring          | `click`                       | CLICK                      |
| Double tap       | double tap                        | `double_click`                | DOUBLE_CLICK (back)        |
| Swipe down / up  | swipe forward / back              | `down` / `up`                 | SCROLL_BOTTOM / SCROLL_TOP |
| Press and hold   | press and hold (the menu)         | `context_menu`                | firmware long-press menu   |
| Hold to talk     | press and hold in a conversation  | `long_press`                  | LONG_PRESS                 |
| Release          | let go                            | `long_press_release`          | release: transcript review |
| Key cap(s)       | Bluetooth keyboard: `r`, Ctrl+2   | CDP Input.dispatchKeyEvent    | keydown                    |
| Tap on the phone | a tap on the phone page           | CDP touch                     | DOM click                  |
| Click in Chrome  | (still) the desktop extension     | none: Eugene's capture        | none                       |

## Master tour: 16:9, 1920x1080, 30 fps, H.264, at most 4:00

Steps are 'input -> caption'. Scene 03 is built but left out of the default order (it repeats 02's Hold and Font to show
the second page of fonts); remove the `# ` before its line in `order.txt` to use it.

| #  | Clip                        | Steps (input -> caption)                                                                                   | Data |
|----|-----------------------------|------------------------------------------------------------------------------------------------------------|------|
| 01 | 01-intro-title              | none: title card over the coding list (dots moving)                                                        | fixture sessions |
| 02 | 02-fonts-menu               | Tap -> Open an agent's answer; Hold -> Hold for the menu; Tap -> Font: pixel fonts made for the G2; Swipe down x3 -> Swipe to a font; Tap -> the page redraws in it | thread d34f56, Native then Helvetica 17 |
| 03 | 03-fonts-compare (optional) | Hold, Tap -> Hold, then Font; Swipe down x12 -> Every font on one page, to compare; Double tap -> back     | same |
| 04 | 04-keyboard-keys            | `?` -> Any Bluetooth keyboard works: ? lists every key; Esc -> Esc goes back                              | keys page |
| 05 | 05-keyboard-modules         | Ctrl+2 Email, Ctrl+3 Messaging, Ctrl+4 Reader, Ctrl+5 AI Chat, Ctrl+1 Coding, Ctrl+6 Settings on the phone | all modules + phone |
| 06 | 06-reader-share-android     | stills: phone tap -> In Chrome on Android: Share; phone tap -> Pick HUD Desk; -> Sent to HUD Desk          | screenshots 50, 51, 52 |
| 07 | 07-reader-share-chrome      | stills: click -> On the desktop: one click in Chrome; -> Or the Send to HUD Desk bookmark                  | screenshots 53, 55 |
| 08 | 08-reader-clipped           | Ctrl+4 -> It arrives in the Reader's Clipped list                                                          | reader list |
| 09 | 09-reader-article           | Swipe down -> Swipe to the article; Tap -> Tap to open it; Swipe down -> Swipe to turn the page            | 1897 article |
| 10 | 10-reader-ask-ai            | Hold; Swipe down x6 -> Swipe to Ask AI; Tap -> pick an engine; Tap -> Ollama: the local model on your PC; `r`; typing 'Summarize this article'; Enter -> review; Enter -> send (moving dots); -> The answer, from the local model on your PC | local Ollama answer |
| 11 | 11-reader-send-chat         | Hold; Swipe down x4 -> Swipe to Send to a chat; Tap -> Pick the chat; Tap -> Review the message; Tap -> Tap to send (demo: nothing is sent) | chat 'Jo' (WhatsApp, invented) |
| 12 | 12-reader-feed              | Tap (tab row) -> Feed: your papers, paid and free                                                          | invented papers |
| 13 | 13-reader-headlines         | Tap -> A paper's headlines: / not opened, - opened                                                         | invented headlines |
| 14 | 14-reader-full-article      | Tap -> The full article, fetched ahead; Swipe down -> Swipe: page by page                                   | invented story |
| 15 | 15-reader-book              | Tap -> PC Library: your folders on the PC; Swipe down x2 -> Swipe to the book; Tap -> Tap to open the book; Hold, Swipe x3 -> Hold, then Contents; Tap -> The book's table of contents; Swipe down x4 -> Swipe to a chapter; Tap -> Tap to jump to it | Sherlock Holmes EPUB through bridge/reader-epub.mjs |
| 16 | 16-email-newsletter         | Swipe down -> Swipe to the newsletter; Tap -> A newsletter on the glasses; Tap -> Tap: its picture opens   | invented mail |
| 17 | 17-email-reply              | `r` -> R to reply; typing -> Type on the keyboard; Ctrl+Enter -> review; Enter -> Enter to send (demo)      | invented mail |
| 18 | 18-coding-sessions          | Ctrl+1 -> Coding: every agent session on your PC; (wait) -> The dots move while an agent works            | fixture sessions |
| 19 | 19-coding-question          | Swipe down -> Claude Code has a question; Tap -> Tap to read it; Tap -> Tap for the options; Swipe down x3 -> options 2, 3, 4; Swipe up x3 -> Back to option 1; Tap -> Tap to choose it; Tap -> Tap again to answer (demo). A digit key does not choose: the options are a list (voice: say the number). | thread c90e12 |
| 20 | 20-coding-diff              | Tap -> A diff and its test run; Double tap -> back; Swipe down -> next session; Tap -> Diagrams and tables stay aligned | threads e78a90, f12g34 (Terminus 6x12: the box lines need a fixed cell) |
| 21 | 21-coding-voice             | Hold to talk -> Hold to talk; Release -> Whisper transcribes it on your PC; Tap -> Tap to send, double tap to cancel | local Whisper transcript |
| 22 | 22-messaging-chats          | Ctrl+3 -> Messaging: your chats through Beeper Desktop                                                     | invented chats |
| 23 | 23-messaging-voice-message  | Tap -> A voice message from a friend; Tap -> Tap: transcribed on your PC                                   | local Whisper transcript |
| 24 | 24-messaging-translate      | Swipe down -> Swipe to the chat; Tap -> Chinese, with English line by line                                | fixture site notes |
| 25 | 25-messaging-voice-reply    | Hold to talk -> Hold to record a reply; Release -> Release: review it; Tap -> Tap to send (demo)           | local Whisper transcript |
| 26 | 26-messaging-picture        | Tap -> the picture; Tap -> Zoom; Tap -> AI Readout from a local vision model; Tap -> AI Labels             | invented infographic, cached local answers |
| 27 | 27-ai-engines               | Ctrl+5 -> AI Chat; Ctrl+N -> A new chat: a local model or a cloud engine                                   | fixture engines |
| 28 | 28-ai-chats                 | Swipe down -> Ask AI in any module: the chat lands here; Tap -> A chat about a Reader article               | fixture chats |
| 29 | 29-phone                    | phone taps -> a live copy of the glasses, the Reader card, Recent AI chats, Settings folded; -> Red keyboard button: no keys arriving; `j` -> A key arrives: it turns green | phone WebView (no key before the last step) |
| 30 | 30-outro                    | none: end card, eugene8080.github.io/hud-desk -> Find HUD Desk on Even Hub                                  | card |

## Short cut: 9:16, 1080x1920, 30 fps, about 50 s, captions only (no narration)

Glasses at 2x then fitted to 1080 px wide (1.875x overall, smooth), through-the-lens look over the middle of the same room
clip; the Android captures scaled to fit. Caption large near the top; badges top right as in the tour.

| #  | Clip from tour scene         | Caption                                   |
|----|------------------------------|-------------------------------------------|
| S1 | 12 (Feed tab)                | Read the news on your G2 glasses          |
| S2 | 06 (stills 51, 52)           | Share any article from your phone         |
| S3 | 08 (Clipped list)            | It lands in the Reader                    |
| S4 | 13 (headlines)               | Your papers, full articles                |
| S5 | 14 (full article)            | Page by page                              |
| S6 | 10 (from 'pick an engine')   | Ask AI, answered on your PC               |
| S7 | 19 (from 'Tap to read it')   | Answer Claude Code from your glasses      |
| S8 | 30 (end card)                | eugene8080.github.io/hud-desk             |

## AI output

- Scene 10: the local Ollama model (`qwen4-35b-a3b-ctx128k`) answered 'Summarize this article' with the 1897 article as
  its source, through the bridge's own AI Chat code (`createAi`, local engine only); cached in
  `.local/store-assets/video-santa-summary.json`. It quotes the article, including the letter writer's name and address,
  which are part of the public-domain text.
- Scenes 21, 23, 25: Windows' built-in speech voice read an invented sentence into a WAV and the PC's local whisper.cpp
  (ggml-base.en, the bridge's options) transcribed it; the video shows Whisper's text ('show me the difference before
  merging' for 'diff' is Whisper's). Cached in `.local/store-assets/video-voice-*.json`.
- Scene 26: the cached local AI Readout and AI Labels of the invented infographic. Scene 24: the fixture's English lines.
- No cloud AI, no paid call.

## Scene clips for hand editing (Eugene, 2026-12-08)

- `.local/video/scenes/NN-<module>-<slug>.mp4`: captions burned in, narration placed 0.3 s after the start and ending at
  least 0.5 s before the end (a scene is lengthened for a longer line); a silent track when there is no narration file.
- `NN-...-clean.mp4`: the same frames with gesture badges, no captions, silent. `NN-....srt`: the captions (clip time).
  `NN-....mp3`: the narration line, copied. No music anywhere: music, if any, goes on the assembled video.
- Every clip: 1920x1080, 30 fps, H.264 High yuv420p, GOP 30 (closed, starts on a key frame), AAC 48 kHz stereo 192 kb/s,
  a whole number of 16-frame blocks (audio and video end together). The short's clips: the same at 1080x1920 in
  `.local/video/scenes-short/`.
- `order.txt` in each folder: the ffmpeg concat list. Delete a line to drop a scene; add one (or remove a `# `) to add it.
  A hand-edited `order.txt` is kept: the build rewrites it only while it equals `order.generated.txt`.
- Join without re-encoding: `ffmpeg -y -f concat -safe 0 -i .local/video/scenes/order.txt -c copy .local/video/hud-desk-1.0.233-tour.mp4`.
  `node scripts/make-video.mjs --join` joins the tour, the silent tour (same video, silence) and the short, and makes
  the contact sheet.
- One scene again: `node scripts/make-video.mjs --scene 07` (from its recording; add `--capture` to record it again, which
  needs the fixture and simulator running).

## Narration

Lines: `docs/video/narration-1.0.233.md`. Clips: `.local/video/narration/scene-NN.mp3` (ElevenLabs voice 'Noah - Confident
Canadian Narrator', made by the coordinator; an earlier voice was withdrawn by Eugene and is not used). With the clips in
place, `node scripts/make-video.mjs --compose` rebuilds every scene clip from the recordings and joins the videos.
