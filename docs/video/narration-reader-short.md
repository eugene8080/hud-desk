# HUD Desk Reader Short (9:16): narration script and timing sheet
Updated: 2026-12-19 (UTC)

Final narration script and sync-driven timing sheet for the 9:16 Reader Short (`docs/video/storyboard-reader-short.md`,
S1–S8, `57.60 s` total at 30 fps, strictly under `58.0 s`).

Recorded by the coordinator on 2026-12-19 with ElevenLabs voice `Noah - Confident Canadian Narrator`
(`9hb1f7xQcMLB90qbYSY3`, model `eleven_v4`, 1.0x natural speed, one take per clip) and saved at
`.local/video/reader-short/narration/short-S1.mp3` .. `short-S8.mp3` (with ElevenLabs word timings in
`.local/video/reader-short/narration/words.json`; replaced earlier takes archived under `narration/v1/`,
`narration/v2/`, and `narration/v3/`).

## Sync and audio rules

- **Sync-driven placement (`docs/video/narration-sync.md`):** visual cues are emitted from the rendered frame loop into
  `.local/video/reader-short/cues.json`; clip starts are solved from `docs/video/sync-reader-short.json` +
  `narration/words.json` so every slide lead and every word anchor holds; `scripts/video-sync-check.mjs` verifies
  both `words.json` and Eyes word timings re-measured from the final rendered MP4 (0 violations required to deliver).
- **Hard Short cap:** `58.0 s` total (`57.60 s` locked, `0.40 s` headroom; 108 blocks of 16 frames = 1,728 frames).
- **Clean voice chain (Tour v2):** voice untouched except pure linear level (`-19.5 LUFS` target, peak-capped at
  `-1.8 dBFS` = `0.813` — no `tanh`, no spectral ducking, no limiter on voice), plain broadband sidechain ducking on
  music (`-21.5 LUFS` in pauses, `-13.5 dB` under speech with `0.20 s` ramp down and `0.55 s` ramp up), pure linear
  ceiling guard at `-1.0 dBFS`, 24-bit PCM WAV master, one final `320 kbps 48 kHz` AAC encode (`aac_mf`). Telegram copy
  keeps that exact audio via `-c:a copy`.

## Final script and sync anchors

| Clip | File | Beat | Beat window | Voice length | Cue(s) narrated | Final recorded line |
|---|---|---|---:|---:|---|---|
| **S1** | `short-S1.mp3` | S1 | `0:00.00–0:05.87` | `5.12 s` | `s1_feed` (`0.00–5.87`) | Your paid subscriptions and free news, on G two glasses with HUD Desk's Reader. |
| **S2** | `short-S2.mp3` | S2 | `0:05.87–0:10.67` | `3.68 s` | `s2_menu` -> `s2_share_sheet` (`7.67`) -> `s2_added` (`9.37`) | Found an article on your phone? Share it from Chrome to HUD Desk. |
| **S3** | `short-S3.mp3` | S3 | `0:10.67–0:16.53` | `5.28 s` | `s3_pg1` -> `s3_pg2` (`14.47`) -> `s3_pg3` (`15.57`) | Whole articles, fetched ahead of time, not previews. Swipe to turn the page. |
| **S4** | `short-S4.mp3` | S4 | `0:16.53–0:24.00` | `6.80 s` | `s4_contents_open` (`16.53`) -> `s4_contents_jump` (`17.98`) -> `s4_book_title` (`21.18–24.00`) | Books get contents you can jump through, even when the file has no links. Here's Adam Smith's Wealth of Nations. |
| **S5** | `short-S5.mp3` | S5 | `0:24.00–0:33.60` | `7.20 s` | `s5_ask_menu` (`24.00`) -> `s5_question` (`25.80`) -> `s5_answer` (`30.50–33.60`) | Tap Ask AI, and dictate your question. Your AI model, local or cloud subscription, answers. |
| **S6a** | `short-S6a.mp3` | S6 | `0:33.60–0:46.93` | `6.24 s` | `s6_pdf` (`33.60`) -> `s6_question` (`37.80–40.15`) | P D Fs too, like the Fed's July twenty twenty-six report. Ask how high inflation is. |
| **S6b** | `short-S6b.mp3` | S6 | *(same beat)* | `6.00 s` | `s6_answer` (`40.15–46.93`, clip placed at `40.35`) | It looks up the answer: four point one percent, core three point four, and reports the page. |
| **S7** | `short-S7.mp3` | S7 | `0:46.93–0:53.33` | `5.84 s` | `s7_kept_pdf` (`46.93`) -> `s7_saved_feed` (`50.48–53.33`) | No internet, no computer? Kept documents and ready papers still open on your phone. |
| **S8** | `short-S8.mp3` | S8 | `0:53.33–0:57.60` | `3.28 s` | `s8_end_card` (`53.33–57.60`, HUD Desk by Quiet Signal) | Find HUD Desk by Quiet Signal on Even Hub. |

Total: **57.60 s** (108 blocks = 1,728 frames, strictly under `58.0 s`).
