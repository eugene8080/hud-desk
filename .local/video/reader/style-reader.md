# HUD Desk Reader video: style note (Chesly "Hey Even" DNA vs 1.0.300 vs Reader Tour)
Updated: 2026-12-19 (UTC)

Eugene supplied Chesly's **"Hey Even"** promo screen recording (`<exports folder>/Chesly/Record_2026-12-19-14-37-52_b72a20be883aec8a014bd2b7c7038e87.mp4`, 45.3 s, indexed as `record-2026-12-19-14-37-52-b72a20be883ae-f995788d`) and steered the split between the two Reader deliverables:

- **16:9 Master Tour (`3840x2160`, 30 fps, 2:39):** keeps the approved storyboard pacing (`docs/video/storyboard-reader.md`) and real `v1.0.300` captures (`R01`–`R17`) with light polish — deeper dark-room backdrop contrast, cleaner transitions, bottom title-case kinetic beat captions, subtle UI sound accents, ElevenLabs Noah narration (`docs/video/narration-reader.md`), and spectrally ducked music.
- **9:16 Portrait Short (`1080x1920`, <= 58 s):** paused after visual-development review and moved to a new worker with a fresh brief based on HUD Desk's own `1.0.300` videos (see Vis Dev notes below).

## Measured DNA: Chesly "Hey Even" vs HUD Desk 1.0.300 Tour vs Reader 16:9 Master Tour

*(Screen-recording phone status bar and Reddit wrapper around the Chesly video ignored for creative notes; `eyes dna` numbers below are the raw indexed measurements.)*

| Metric | Chesly "Hey Even" (`record-2026-12-19...`) | HUD Desk 1.0.300 Tour (`hud-desk-1-0-300-tour-narrated`) | Reader 16:9 Master Tour (`hud-desk-reader-tour-narrated-72ea6235`) |
|---|---:|---:|---:|
| Duration & aspect | 45.3 s, vertical | 116.8 s, 16:9 4K | **159.5 s (2:39)**, 16:9 `3840x2160` 30 fps |
| Cut rate | **27.8 cuts/min** (22 shots; peak 54/min at 0:30–0:40) | 18.0 cuts/min (36 shots) | **15.0 cuts/min** (41 shots; peak 36/min at 1:00) |
| Scene changes/min | **10.6 /min** (9 scenes) | 4.1 /min (9 scenes) | **3.4 /min** (17 storyboard scenes R01–R17, deliberate holds for reading/AI answers) |
| Median / avg shot | **1.20 s** / 2.06 s (range 0.4–8.0 s) | 2.25 s / 3.25 s (range 0.43–10.67 s) | **3.00 s** / 3.89 s (range 0.53–13.63 s) |
| Shot-length mix | 69% under 2 s (`<1s` 46%, `1–2s` 23%) | 28% under 2 s (`<1s` 11%, `1–2s` 17%) | 34% under 2 s (`<1s` 7%, `1–2s` 27%, `2–4s` 32%, `4–8s` 24%, `>8s` 10%) |
| Hook (first 15 s) | 28 cuts/min; instant prompt beat | 16.0 cuts/min; 0 cuts in first 3 s | **16.0 cuts/min**; live Clipped list with moving converting dots + immediate narration at 0.25 s |
| Speech | 37.3 wpm, 88.7% coverage | 137.5 wpm, 83.3% coverage | **152.4 wpm**, 66.1% coverage; all 17 Noah lines verified 100% intact in Whisper |
| On-screen captions | Bottom, 4 words/caption, 13% ALL CAPS | Top, 1.5 words/caption, **80% ALL CAPS** | **Bottom**, 5 words/caption, **10% ALL CAPS** (title-case kinetic beats + small chapter tag & credit) |
| Palette & brightness | Dark `#000101`/`#0e1213`, brightness 0.140 | Olive room `#2a2d20`, brightness 0.190 | **Deeper dark room** `#11140d`/`#040501`, brightness **0.103**, saturation **0.461** |
| Audio & loudness | -15.5 LUFS, -1.3 dBFS peak, LRA 13.2 LU | -14.8 LUFS, -1.1 dBFS peak, LRA 3.6 LU | **-14.5 LUFS**, **-2.4 dBFS true peak**, LRA **4.7 LU**, 0% near-silent (`ffmpeg ebur128`) |

*(Additional official Chesly G2 site clips also indexed for reference: `generic-intro-wide`, `generic-intro-tall`, `generic-email` at 35.7 cuts/min / 1.20 s median, `generic-typing`.)*

## 16:9 Master Tour implementation & verification

- **Captures (`scripts/video-reader-fixture.mjs`, `scripts/capture-reader-video.mjs`):** All 14 live simulator scenes (`R01`, `R04`–`R16`) captured from detached `v1.0.300` (`4e6d481d`) in the official G2 simulator with invented papers (*The Harbour Ledger*, *Valley Courier*, *Open Meridian*, *Daily Lantern*), public-domain *The Wealth of Nations* (Adam Smith, 1776, Gutenberg stripped), public-domain Federal Reserve *Monetary Policy Report - July 2026* (text pages only, PDF p. 13 footnote off screen), local Ollama `qwen4-35b-a3b-ctx128k` cached answers, local Whisper transcript for `R16`, and genuine `?offline=1` unreachable-bridge IndexedDB offline captures (`R13`–`R14`). `R02`–`R03` use verified clean demo screenshots (`store/screenshots/50`–`55`, public-domain 1897 article).
- **Compositing & audio (`scripts/video-reader-compose.py`):** 4K (`3840x2160`, 30 fps, H.264 High, BT.709), Treatment **B-Normal** Lanczos upscale (zero blur/bloom, true black preserved) over deepened dark-room backdrop, 3x DPR phone bezels (`R02`, `R05`, `R12`, `R13`), kinetic bottom captions, subtle click/whoosh/chime UI SFX, and 48 kHz 32-bit float spectrally ducked music + ElevenLabs Noah narration (`scene-R01.mp3`–`scene-R17.mp3`, every line has `1.64–6.50 s` tail margin).
- **Checks passed:** 0 blank frames (`ffmpeg blackdetect`), integrated `-14.5 LUFS` / `-2.4 dBFS` true peak (`ffmpeg ebur128`), `eyes` DNA + full Whisper transcript verified 100% intact and synced (`hud-desk-reader-tour-narrated-72ea6235`), 1080p preview delivered to Telegram.

## 9:16 Short visual development notes (handed off to new worker)

- Rejected first Short draft because it copied Chesly's black + bright-green palette, outline cards, and glow.
- Built 3 original phone-app-grounded Vis Dev boards (`scripts/build-reader-visdev-hf.mjs`, `scripts/build-reader-visdev-boards.py`, saved in `.local/video/reader/visdev/board-{a,b,c}.png`) using exact `app/src/design/tokens.mjs` theme hexes (`A: Neon Magenta`, `B: Terminal Amber`, `C: Tokyo Night`), `HD Mono` (`app/src/fonts/hd-mono.woff2`, SIL OFL 1.1), and phone header/card/pill patterns with real green G2 captures kept strictly inside the `On your glasses` card (no website/OcuClaw or source motifs).
- **Eugene's decision (2026-12-19):** picked **Terminal Amber** as the palette, but noted the Short boards still echoed Chesly's half-colour/half-white headline treatment and still felt like Chesly's short. The 9:16 Short was therefore NOT rendered here and moves to a new worker with a fresh brief grounded in HUD Desk's own `1.0.300` videos. Vis Dev boards remain in `.local/video/reader/visdev/` for reference.
