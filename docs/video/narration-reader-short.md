# HUD Desk Reader Short (9:16): narration script and timing sheet
Updated: 2026-12-19 (UTC)

Final narration script and timing sheet for the 9:16 Reader Short (`docs/video/storyboard-reader-short.md`, S1–S8,
`57.07 s` total at 30 fps, strictly under 58.0 s).

Recorded by the coordinator on 2026-12-19 with ElevenLabs voice `Noah - Confident Canadian Narrator`
(`9hb1f7xQcMLB90qbYSY3`, model `eleven_v4`, 1.0x natural speed, one take per clip) and saved at
`.local/video/reader-short/narration/short-S1.mp3` .. `short-S8.mp3` (with `short-S6a.mp3` and `short-S6b.mp3`
replacing the earlier single S6 clip, and the replaced S5/S6 v1 takes archived under `narration/v1/`).

## Timing and audio rules

- **Lead-in per clip:** `0.20 s` after beat start (or `0.20 s` after the S6 answer appears on screen for `short-S6b.mp3`).
- **Tail margin per clip:** at least `0.30 s` of silence before the next beat cut (minimum measured below: `0.36 s`;
  S5 holds `2.25 s` after speech ends so viewers can read Adam Smith's zoomed quotes on screen).
- **Hard Short cap:** `58.0 s` total (`57.07 s` locked, `0.93 s` headroom; 107 blocks of 16 frames = 1,712 frames).
- **Clean voice chain (matching the approved Tour v2 fix):** voice untouched except pure linear level (`-19.5 LUFS`
  target, strictly peak-capped at `-1.8 dBFS` = `0.813` — no `tanh`, no spectral ducking, no limiter on the voice),
  plain broadband sidechain ducking on the music bed (`-21.5 LUFS` in pauses, `-13.5 dB` under speech with `0.20 s`
  ramp down and `0.55 s` ramp up), pure linear ceiling guard at `-1.0 dBFS`, 24-bit PCM WAV master, and one final
  320 kbps 48 kHz AAC encode (`aac_mf`). The Telegram preview copy keeps that exact audio track (`-c:a copy`).
- **Word-synced visual cues:** every internal picture change (tab switch, share sheet, page turn, question -> answer,
  kept PDF -> saved papers) cuts ~0.10 s (3 frames) before Noah starts the spoken phrase, verified with local
  `whisper.cpp` (`ggml-base.en`).

## Final script and measured timings

| Beat | File | Start | Beat length | Voice start (local) | Voice length | Tail margin | Final recorded line |
|---|---|---:|---:|---:|---:|---:|---|
| **S1** | `short-S1.mp3` | `0:00.00` | `5.87 s` (11 blk) | `+0.20 s` | `5.12 s` | `0.55 s` | Your papers, paid or free, on G two glasses, with HUD Desk's Reader. |
| **S2** | `short-S2.mp3` | `0:05.87` | `4.80 s` (9 blk) | `+0.20 s` | `3.68 s` | `0.92 s` | Found an article on your phone? Share it from Chrome to HUD Desk. |
| **S3** | `short-S3.mp3` | `0:10.67` | `5.87 s` (11 blk) | `+0.20 s` | `5.28 s` | `0.39 s` | Whole articles, fetched ahead of time, not previews. Swipe to turn the page. |
| **S4** | `short-S4.mp3` | `0:16.53` | `6.93 s` (13 blk) | `+0.20 s` | `6.16 s` | `0.57 s` | Books open with their contents. Adam Smith's Wealth of Nations, seventeen seventy-six. |
| **S5** | `short-S5.mp3` | `0:23.47` | `10.13 s` (19 blk) | `+0.20 s` | `7.68 s` | `2.25 s` | Hold and ask about joint-stock companies. The model on your computer, or your cloud subscription, finds the passages. |
| **S6a** | `short-S6a.mp3` | `0:33.60` | `13.33 s` (25 blk) | `+0.20 s` | `6.24 s` | `0.11 s` to answer | P D Fs too, like the Fed's July twenty twenty-six report. Ask how high inflation is. |
| **S6b** | `short-S6b.mp3` | *(same beat)* | *(shared)* | `+6.75 s` (`0.20 s` after answer @ `6.55 s`) | `6.00 s` | `0.58 s` | It looks up the answer: four point one percent, core three point four, and reports the page. |
| **S7** | `short-S7.mp3` | `0:46.93` | `6.40 s` (12 blk) | `+0.20 s` | `5.84 s` | `0.36 s` | No internet, no computer? Kept documents and ready papers still open on your phone. |
| **S8** | `short-S8.mp3` | `0:53.33` | `3.73 s` (7 blk) | `+0.20 s` | `2.08 s` | `1.45 s` | Find HUD Desk on Even Hub. |

Total: **57.07 s** (ends at `0:57.07`, strictly under `58.0 s`).

## Voice-synced internal visual cues (scene-local time)

- **S1:** `0.00 s` Clipped tab row -> `1.20 s` Feed tab with 4 papers + zoomed list (`"paid or free"` @ 1.34 s).
- **S2:** `0.00 s` Android menu -> `1.83 s` Share sheet (`"Share"` @ 1.94 s) -> `3.47 s` Added to HUD Desk (`1.33 s` hold).
- **S3:** `0.00 s` Article Pg 1/4 -> `3.90 s` Swipe down Pg 2/4 (`"Swipe"` @ 4.00 s) -> `4.90 s` Pg 3/4.
- **S4:** `0.00 s` Contents (`Chapter I. Of the Division of Labour`) -> `3.40 s` Pin factory page (`"Wealth of Nations"` @ 3.52 s).
- **S5:** `0.00 s` Hold / Ask AI -> `1.36 s` Question (`"joint-stock"` @ 1.46 s) -> `6.55 s` Local Ollama answer (a) with zoomed quotes (`"finds the passages"` @ 6.65 s; zoomed quotes stay on screen `3.58 s`, `2.25 s` after speech ends so viewers read Smith's quotes directly).
- **S6:** `0.00 s` Fed PDF Contents / Summary (`short-S6a.mp3`) -> `4.26 s` Question (`"Ask how high inflation is"` @ 4.36 s) -> `6.55 s` Local Ollama answer (b) with zoomed PCE & funds rate -> `6.75 s` `short-S6b.mp3` starts (`0.20 s` after the answer appears on screen; zoomed answer visible `6.78 s`).
- **S7:** `0.00 s` Offline Clipped (`[PDF|On phone]`) -> `3.57 s` Offline Feed (`"ready papers"` @ 3.68 s).
- **S8:** `0.00 s` End card (`[>_]`, HUD Desk, Free on Even Hub, `eugene8080.github.io/hud-desk`).
