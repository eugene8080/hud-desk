# HUD Desk Reader Short (9:16): storyboard and visual spec
Updated: 2026-12-19 (UTC)

A 9:16 portrait YouTube Short (`1080x1920`, 30 fps, `57.60 s`, strictly under 58 s) showcasing the Reader in HUD Desk on
Even Realities G2 glasses. Built directly from our own earlier Shorts (`1.0.300` and `1.0.233`) so it keeps HUD Desk's
own through-the-lens feel, adding **zoomed-in text callouts on top** in Terminal Amber so every real G2 line is legible
on a phone screen.

Narration script: `docs/video/narration-reader-short.md`.
Sync map and method: `docs/video/sync-reader-short.json`, `docs/video/narration-sync.md`, `scripts/video-sync-check.mjs`.
Build script: `scripts/video-reader-short-compose.py`.
Outputs: `.local/video/reader-short/` (gitignored, never committed).

## What makes our earlier Shorts ours (Eyes DNA)

Indexed with Eyes on 2026-12-19:
- `hud-desk-1.0.300-short-narrated.mp4` (`hud-desk-1-0-300-short-narrated-ffaa5aaf`): 57.6 s, 30 fps, 20 shots (median
  2.45 s, 8 beats), -14.7 LUFS / -1.0 dBTP, dark theme (brightness 0.20, warm muted room palette `#2a2d20`, `#111309`,
  `#414331`).
- `hud-desk-1.0.300-short-music.mp4` (`hud-desk-1-0-300-short-music-cc6c932d`): 57.6 s, 20 shots, same visual cut with
  music only (`orvien-electronic-corporate-612068.mp3`).
- `hud-desk-1.0.233-short-music.mp4` (`hud-desk-1-0-233-short-music-ec3e3bff`): 56.5 s, `1080x1920` vertical, 10 shots
  (median 3.14 s), dark theme (brightness 0.26).

Design traits kept from our own videos:
1. **Through-the-lens real display over the blurred conference room.** Soft-focus darkened `conference-room-level.mp4`
   with a feathered dark lens tint behind the glasses. Real `576x288` RGBA simulator captures flattened on black,
   upscaled cleanly with Treatment B-Normal (Lanczos, zero blur, zero bloom, peak <= 0.92, true black preserved) and
   composited with an optical screen blend.
2. **Full, uncropped 2:1 G2 glasses frame.** Never cropped off-screen. Every capture is a real app frame reused from
   `reader-video-2/.local/video/reader/capture/` (plus the cleaned Android share screenshots `store/screenshots/50-52`).
3. **Restrained HUD Desk chrome.** Uppercase monospace chapter tag with a thin left vertical bar, compact gesture badge
   pill (`Tap`, `Swipe down`, `Press and hold`, `Tap on the phone`), clean single rounded translucent caption plate with
   short factual copy (4–7 words), small credit note line where public-domain/local-model/demo attribution is needed,
   and an end card with the crisp nearest-neighbour `[>_]` icon (`store/icon/hud-desk-icon.png`), `HUD Desk`, `by Quiet
   Signal`, `Free on Even Hub`, and `huddesk.ai`.
4. **No borrowed promo tropes.** No big headline cards with one word in a different colour ("half colour, half white"),
   no black-and-bright-green neon glow cards, nothing from `site/`, and no version numbers in added graphics.
5. **Pacing and sound.** Eight crisp beats (`57.60 s` total, 16-frame block aligned so clips join with `-c copy`),
   Pixabay `Electronic Corporate` by orvien (`-14.0 LUFS` music-only; narrated cut uses the approved Tour v2 clean voice
   chain: voice untouched except pure linear level, no `tanh`, no spectral ducking, no limiter on voice, plain broadband
   sidechain ducking on music, 24-bit PCM WAV master, one final `aac_mf` 320 kbps 48 kHz encode, Telegram copy bit-copied
   with `-c:a copy`).

## Colour: Terminal Amber (`bloomberg-terminal`)

All added graphics (callout frames, highlight brackets, connector lines, chapter bar, caption/note plates, gesture
badges, end-card accent) use the exact dark-mode hex values of `bloomberg-terminal` from `app/src/design/tokens.mjs`:

| Role | Token | Hex | Used for |
|---|---|---|---|
| Ground | `ground` | `#000000` | Deep card backing |
| Surface | `surface` | `#121212` | Callout panel, caption plate, note pill, gesture badge fill |
| Surface 2 | `surface2` | `#242424` | Callout micro-header strip |
| Rule | `rule` | `#2e2e2e` | Hairline borders on caption/note plates and header divider |
| Rule strong | `ruleStrong` | `#737373` | Subtle secondary ticks |
| Text | `text` | `#ffffff` | Verbatim zoomed callout text, captions, badge labels |
| Muted | `muted` | `#d9a24a` | Callout source label, attribution/note text, metadata |
| Accent | `accent` | `#ffa028` | Callout border, glasses focus bracket, loupe connectors, chapter bar, badge icon/outline, end-card title |
| Accent ink | `accentInk` | `#000000` | Text on solid amber pills (if any) |
| Warn | `warn` | `#ffd84a` | Highlight marker if needed |

The real G2 waveguide captures keep their authentic green display light (`Treatment B-Normal`).

## Portrait 9:16 layout and YouTube Shorts safe areas

Canvas: `1080x1920`, 30 fps.
YouTube Shorts UI unsafe zones kept strictly clear of all added graphics, captions, callouts, and glasses frames:
- **Top 12%**: `y = 0 .. 230` (content starts at `y >= 236`).
- **Bottom 20%**: `y = 1536 .. 1920` (content ends at `y <= 1528`).
- **Right 12%**: `x = 950 .. 1080` (safe column `x = 44 .. 944`, width `900 px`).

Vertical stack inside the safe column (`x = 44 .. 944`):
1. **Top bar** (`y = 238 .. 292`): left-aligned uppercase monospace chapter tag (`| FEED`, `| ASK AI`, etc.) in
   `#ffa028`; right-aligned gesture badge (`x <= 944`) when an input fires.
2. **Caption plate** (`y = 304 .. 388`): rounded `#121212` translucent box (`#2e2e2e` rule, subtle `#ffa028` left
   accent), bold `#ffffff` caption text (`40 px` Segoe UI Bold).
3. **Zoomed-in text callout panel** (`y = 408 .. 896`, `900 px` wide): dark `#121212` surface (94% alpha), `2 px`
   `#ffa028` frame, `#242424` header strip (`#d9a24a` monospace source label), and verbatim capture text typeset at
   `58–60 px` (**measured cap height 41–42 px**, meeting the ~40 px minimum). Thin `#ffa028` loupe connector lines link
   the callout panel directly to a `#ffa028` focus box drawn around the exact corresponding rows on the glasses frame
   below.
4. **Full 2:1 G2 glasses frame** (`y = 948 .. 1398`, `900x450 px`, exact 2:1 aspect, never cropped): real simulator
   capture with B-Normal screen blend over the darkened room. (On S2 Clipping, the real Android phone screenshot sits in
   a clean rounded bezel below the zoomed callout; on S7 Offline, the real R13 phone `Kept on phone` capture pairs beside
   or seamlessly in the beat while keeping the 2:1 glasses frame uncropped.)
5. **Credit / note line** (`y = 1430 .. 1492`): compact `#121212` pill with `#d9a24a` text, safely above `y = 1536`.

## Beats (S1–S8, 57.60 s total)

All lengths are exact multiples of 16 frames (`0.5333 s` = 25 AAC frames at 48 kHz) so clips join cleanly with `-c copy`.
Every G2 highlight box is computed from measured text line bands (`resolve_focus_boxes`) and verified by an automated
frame check (`assert_highlight_boxes_clean`) that fails if any border intersects text pixels or cuts a partial line.

| Beat | Source | Length | Start | Chapter | Caption | Zoomed-in verbatim text on top | Credit note |
|---|---|---:|---:|---|---|---|---|
| **S1** | `R05` | 5.87 s (176 f) | 0:00.00 | `READER · FEED` | Your newspapers on G2 glasses | `> Terminal Front Page [Subscribed]` / `Terminal Opinion [Subscribed]` / `CMM Top Stories [Free stories]` / `BCB Top Stories [Free]` (`s1_feed`) | `Invented demo papers.` |
| **S2** | `store/screenshots/50-52` | 4.80 s (144 f) | 0:05.87 | `CLIPPING` | Share any article from your phone | `Share...` -> `Share link -> HUD Desk` -> `Added to HUD Desk` | `Public-domain demo article (1897).` |
| **S3** | `R07` | 5.87 s (176 f) | 0:10.67 | `READING` | Full articles, page by page | `Harbour council backs the new ferry timetable` (`Pg1/5`) -> `A second boat in February` (`Pg2/5`) -> `The cost` (`Pg3/5`) | `Invented demo paper.` |
| **S4** | `R09` | 7.47 s (224 f) | 0:16.53 | `BOOKS` | Books get contents you can jump through | `Contents` (`> The Wealth of Nations`) -> `Book I... / > Chapter I. Of the Division of Labour` -> `The Wealth of Nations / by Adam Smith. First published in 1776.` | `Public-domain book: Adam Smith, 1776.` |
| **S5** | `R10` | 9.60 s (288 f) | 0:24.00 | `ASK AI · BOOK` | Ask AI: Adam Smith on company directors | `> Ask AI...` -> Question -> `directors are "managers rather of other people's money than of their own,"` / `"Negligence and profusion, therefore, must always prevail"` (`s5_answer`, answer (a)) | `Adam Smith, 1776 · Answer from local model on PC.` |
| **S6** | `R11` | 13.33 s (400 f) | 0:33.60 | `ASK AI · PDF` | Or ask the Fed's report about inflation | `Contents · Outline` / `> Summary` -> Question (`S6a`) -> `Total PCE prices rose 4.1% and core PCE 3.4% (pp. 1, 5)` / `Funds rate target range held at 3½–3¾% (pp. 3–4)` (`s6_answer`, `S6b` solved `+0.20 s` after answer appears) | `Federal Reserve Board, Monetary Policy Report, July 2026 (public domain).` |
| **S7** | `R14` + `R13` | 6.40 s (192 f) | 0:46.93 | `OFFLINE` | No internet? It reads from the phone | `Monetary Policy Report - July 2026 [PDF\|On phone]` -> `Terminal Front Page [10]` / `Terminal Opinion [8]` / `CMM Top Stories [7]` / `BCB Top Stories [10]` | `Real offline capture — no PC bridge connected.` |
| **S8** | End card | 4.27 s (128 f) | 0:53.33 | `HUD DESK` | *(End card)* | `[>_]` + `HUD Desk` / `by Quiet Signal` / `Free on Even Hub` / `huddesk.ai` | *(none)* |

Total locked duration: **57.60 s** (1,728 frames, 108 blocks; 0.40 s headroom under the 58.0 s Short cap).
Book beat (S5) uses **answer (a) joint-stock companies**, never the invisible-hand alternative.
Fed PDF beat (S6) shows only text/answer pages — never third-party charts and never the PDF page 13 footnote.
Adam Smith is credited only to Adam Smith, 1776 (never Project Gutenberg).

## Outputs and verification (2026-12-19 UTC, gitignored under `.local/video/reader-short/`)

- `hud-desk-reader-short-silent.mp4` — `1080x1920`, 30 fps, H.264 High crf 12, BT.709, `57.62 s` (1,728 video frames,
  0 blank frames).
- `hud-desk-reader-short-music.mp4` — music-only master (`57.62 s`, `-14.00 LUFS`, `-3.10 dBTP`, `aac_mf 320 kbps`
  48 kHz).
- `hud-desk-reader-short-narrated.mp4` — narrated master (`57.62 s`, `-19.90 LUFS`, `-1.70 dBTP`, `aac_mf 320 kbps`
  48 kHz; Tour v2 clean voice chain: pure linear gain only, zero `tanh`, zero spectral ducking, zero limiter on voice,
  plain `-13.5 dB` broadband sidechain ducking on music).
- `hud-desk-reader-short-narrated-tg.mp4` — Telegram preview copy (`5.97 MB`, bit-copied `320 kbps 48 kHz` AAC via
  `-c:a copy`).
- `cues.json` — exact rendered cue timeline (19 visual cues, 9 placed clips) emitted from the frame loop.
- `highlight-check.png` — 15-cue G2 highlight-box inspection board; automated `assert_highlight_boxes_clean` verifies
  0 border/text pixel intersections and 0 partial lines across all 15 G2 cues.
- `hud-desk-reader-short-contact-sheet.png` — 8-tile 9:16 contact sheet (S1–S8).
- `scenes-short/` (`S1`–`S8` `.mp4`, `.srt`, `order.txt`), `hud-desk-reader-short.srt`, and `master-report.json`.
- **Sync check (`scripts/video-sync-check.mjs`)**: `PASS: 0 violations` across all 9 clips and 54 word anchors verified
  against both ElevenLabs `words.json` and Eyes Whisper word timings re-measured from the final rendered MP4
  (`hud-desk-reader-short-narrated-087af41f`).
- **Eyes verification (`hud-desk-reader-short-narrated-087af41f`)**: 19 shots, 100% on-screen text OCR readable across
  all zoomed callouts, G2 frames, and the `HUD Desk by Quiet Signal` end card; all S1–S8 narration lines verified in
  order. `eyes compare` vs `hud-desk-1.0.300-short-narrated` (`hud-desk-1-0-300-short-narrated-ffaa5aaf`): **15 match,
  1 close** (duration `57.62 s` vs `57.62 s`, cuts/min `18.7` vs `19.8`, speech rate `125.1` vs `118.5` wpm, brightness
  `0.246` vs `0.20`, palette distance `17.0`).

