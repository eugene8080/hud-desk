# HUD Desk 1.0.300 video: storyboard
Updated: 2026-12-15 (UTC)

Two cuts of one recording from public release tag `v1.0.300` (commit `4e6d481`), keeping the look, pacing, and sound
approach of `docs/video/storyboard-1.0.233.md` while spotlighting the two flagship additions in `1.0.300`: **HUD home**
(seven built-in styles, live phone slot customization, Night-friendly Extra dimming) and **Markets** (watchlist,
intraday charts, valuation & forward multiples, quarterly EPS beats/misses, revenue & EBIT segments, ANR-style analyst
ratings & broker table, free Twelve Data / FMP phone keys with no PC needed, plus Bloomberg through the PC).

## Accuracy rule

Every glasses and phone frame is captured from tag `v1.0.300` (`4e6d481`) running in the official Even Hub G2 simulator
with `STORE_VIDEO=1` and invented Demo data only (`scripts/video-300-fixture.mjs`, `scripts/make-video-300.mjs`), with
one targeted visual fix for scene `11` (`S6`): `V300_ANR_FROM_MAIN=1` loads `main` (`bb4fd81a`, beta `1.0.370`)'s
option 04 Markets ANR chart renderer (muted L1–L3 Buy/Hold/Sell bars with solid 2 px Target and 1 px Price traces)
inside the `v1.0.300` app with the same invented Demo data.
No later-version or unreleased features appear anywhere; only the seven public `1.0.300` HUD styles and features
shipped in tag `v1.0.300` are shown:

1. **Vector Ledger** (`vector-ledger`)
2. **Capital Maven** (`capital-maven`)
3. **Archival Index** (`rain-archive`)
4. **Smoked Optics** (`smoked-optics`)
5. **Phosphor Strata** (`phosphor-strata`)
6. **Veil Meridian** (`veil-meridian`)
7. **Prism Chassis** (`prism-chassis`)

Generator: `scripts/video-300-fixture.mjs` (serves tag `v1.0.300`'s `app/` with `STORE_VIDEO=1`),
`scripts/make-video-300.mjs` (recording and scene plan), `scripts/video-300-compose.py` (rendering, contact sheets, and
music / narration mastering). Outputs live in `.local/video/1.0.300/` (gitignored, never committed).

## Look and sound (matching 1.0.233)

- **Through the lens (4K master, 3840x2160, 30 fps, H.264 High crf 10, BT.709, 17.48 Mbps).** The simulator's 576x288
  RGBA waveguide frame (`v1.0.300` Normal HUD text size) is flattened on black and rendered with Eugene's chosen
  **treatment B-Normal** (smooth Lanczos upscale to 3456x1728 alone / 2304x1152 beside phone, zero blur, zero bloom,
  peak `<= 0.92`, true black preserved, optical screen blend) over Eugene's soft-focus darkened conference-room clip
  (`conference-room-level.mp4`, blurred at 960x540 so no lettering reads), paired with the phone WebView (captured at
  native 3x DPR, 1080x2280 via CDP `Page.captureScreenshot`, dark mode, rounded bezel, touch ripple, Lanczos-downscaled
  to 888x1888 / 928x1944).
- **Voice-synced picture cuts (`CueTimeline` / `syncCues`).** Every multi-step Tour scene (`02`, `03`, `04`, `05`,
  `06`, `10`, `11`, `12`, `13`) cuts ~0.10 s (3 frames) before Noah starts speaking the named HUD style, feature,
  Markets page, data source, or module — derived from local `whisper.cpp` DTW word timestamps and 10 ms RMS speech
  onsets on the voice clips — while keeping the exact 116.82 s Tour runtime and audio untouched.
- **16:9 landscape Short (Eugene, 2026-12-15).** Both the Tour (116.82 s) and the under-58 s Short (57.62 s) render in
  16:9 landscape at 4K (3840x2160) so the 2:1 wide 576x288 G2 glasses display stays at full 6x integer nearest-neighbour
  (3456x1728) alone and 4x (2304x1152) beside a full-height framed phone (936x1936 / 976x1992) on customization and
  Settings > Markets beats. Transient simulator page-rebuild blank/partial frames (< 1,000 lit pixels or superseded
  within 120 ms) are filtered out so style switches snap cleanly with zero black flicker.
- **Title and end cards.** Crisp nearest-neighbour Even Hub icon (`store/icon/hud-desk-icon.png`, 12x = 288 px at 4K),
  `HUD Desk`, and the outro CTA (`Free on Even Hub: HUD Desk`, `Create with Even Hub: Daily Utility · Finance track`,
  `eugene8080.github.io/hud-desk`).
- **Sound.** Same royalty-free Pixabay track as `1.0.233` (`Electronic Corporate` by orvien, 48 kHz native, 3:02 — plays
  cleanly without looping for both cuts). Mastered in 32-bit float at 48 kHz (SoXR 28-bit resample on 44.1 kHz narration
  only) and encoded with Windows Media Foundation `aac_mf` at 320 kbps: music-only cuts sit at -14.0 LUFS (-3.9 / -3.1
  dBTP, untouched dynamics); narrated cuts pair ElevenLabs voice `Noah - Confident Canadian Narrator`
  (`9hb1f7xQcMLB90qbYSY3`, `eleven_v4`, 1.0x natural speed) with lifestyle-style spectral ducking (-11.5 dB mid-high
  above 220 Hz, -2.0 dB bass, -3.0 dB stereo side) at -14.8 LUFS (Tour) and -14.7 LUFS (Short), -1.0 dBTP.

## Master tour: 16:9, 3840x2160 (4K), 30 fps, H.264 High (17.48 Mbps), 116.82 s

| #  | Clip                 | Chapter         | Target | Phone | Steps (input -> caption)                                                                                         | Data |
|----|----------------------|-----------------|-------:|:-----:|------------------------------------------------------------------------------------------------------------------|------|
| 01 | `01-hud-hook`        | HUD Home        | 6.4 s  |  No   | Title card fades over live Vector Ledger HUD (2.0 s) -> live HUD home; swipe rail right to highlight modules      | Demo HUD inputs |
| 02 | `02-hud-styles-menu` | 7 Styles        | 6.4 s  |  No   | Live HUD edges -> Press and hold on "Hold" (2.77 s) -> 7-style picker on "seven styles" (3.33 s) -> Capital Maven | 7 1.0.300 styles |
| 03 | `03-hud-styles-tour` | 7 Styles        | 14.9 s |  No   | Voice-synced cuts (~0.10 s before each spoken name): Vector Ledger (0.00 s), Capital Maven (1.43 s), Archival Index (2.70 s), Smoked Optics (4.23 s), Phosphor Strata (5.73 s), Veil Meridian (7.13 s), Prism Chassis (8.83 s, holds through closing sentence) | 7 1.0.300 styles |
| 04 | `04-hud-swap-phone`  | Customize       | 10.7 s |  Yes  | Phone Settings -> HUD slots beside live Vector Ledger glasses; swap NYSE -> NASDAQ on "market opening times" (7.13 s) and Time to market open -> close on "Redrawn live" (8.70 s) | Demo HUD inputs |
| 05 | `05-hud-dimming`     | Extra Dimming   | 7.5 s  |  No   | Normal HUD -> Hold & Extra dimming list on "Extra dimming" (1.37 s) -> swipe 1–13 on "drops below" (2.50 s) -> dimmed level-13 HUD on "while keeping every edge readout sharp" (4.07 s) | Vector Ledger, Extra dimming 13 |
| 06 | `06-markets-watchlist` | Markets       | 6.9 s  |  No   | Capital Maven HUD -> swipe rail on "swipe the rail" (1.40 s) -> Markets watchlist on "markets module" (2.87 s) -> scroll to FBKM US | Invented Demo watchlist |
| 07 | `07-markets-intraday` | Markets        | 5.9 s  |  No   | Tap FBKM US -> Pg1/10 Intraday chart (Fabrikam Instruments, price line, prev close, axes)                        | Invented Demo intraday |
| 08 | `08-markets-overview` | Company View   | 7.5 s  |  No   | Swipe down -> Pg2/10 Valuation bridge (Mkt cap, Net cash, TEV) & Forward multiples (NTM, CY2026-2031 EPS, P/E, Analysts) | Invented Fabrikam data |
| 09 | `09-markets-beats`   | Company View    | 6.4 s  |  No   | Swipe down -> Pg3/10 Quarterly EPS (8 quarters: Est, Act, Beat/(Miss) with misses in brackets)                   | Invented Fabrikam data |
| 10 | `10-markets-segments` | Company View   | 9.6 s  |  No   | Pg4/10 Fiscal years -> Pg5/10 Annual EPS bars on "annual earnings bars" (1.13 s) -> Pg7/10 Revenue by segment on "segment breakdowns, showing revenue" (2.83 s) -> Pg8/10 EBIT by segment on "operating profit" (5.27 s) | Invented Fabrikam data |
| 11 | `11-markets-analysts` | Analysts       | 9.1 s  |  No   | Pg9/10 ANR consensus chart (4.50, Buy/Hold/Sell, $150 target, 2Y spread) held through "two-year price targets" -> Pg10/10 Broker table on "individual broker calls" (6.57 s) | Invented brokers |
| 12 | `12-markets-phone`   | Phone & Sources | 10.1 s |  Yes  | Phone Settings -> Markets: Twelve Data + FMP (free API key fields) during "Bring your own FMP or Twelve Data key, both with free plans, no PC needed" -> switches to Bloomberg (through your PC) + FBKM Terminal overview on "or connect Bloomberg through your PC" (6.03 s) | Demo data + source UI |
| 13 | `13-other-modules`   | Six Modules     | 10.1 s |  No   | Voice-synced opened screens across all 5 other modules: Coding (1.13 s), Email (2.13 s), Messaging with translation (2.83 s), Reader (4.47 s), AI Chat (5.40 s -> provider list 6.47 s) | Store fixture |
| 14 | `14-outro`           | HUD Desk        | 5.3 s  |  No   | End card: pixel icon, HUD Desk, Free on Even Hub: HUD Desk, Create with Even Hub: Daily Utility · Finance track, eugene8080.github.io/hud-desk | Card |

## Short cut: 16:9 landscape, 3840x2160 (4K), 30 fps, H.264 High (~16.0 Mbps), 57.62 s (< 58 s)

Both **music-only** (`hud-desk-1.0.300-short-music.mp4`) and **narrated** (`hud-desk-1.0.300-short-narrated.mp4`) cuts
are rendered from the same `v1.0.300` recordings in 16:9 landscape (Eugene, 2026-12-15: "the video really needs to be
in landscape and not portrait, can't see the screens"). `video-300-compose.py` refuses any Short over 58.0 s.

| #  | Clip                   | Source   | Target | Caption                                               |
|----|------------------------|----------|-------:|-------------------------------------------------------|
| S1 | `S1-hook-hud`          | 01       | 4.3 s  | Live HUD on Even Realities G2                         |
| S2 | `S2-seven-styles`      | 03       | 9.6 s  | 7 HUD styles (names each style in order)              |
| S3 | `S3-swap-and-dim`      | 04 + 05  | 7.5 s  | Customize on phone · Night-friendly Extra dimming     |
| S4 | `S4-markets-list-chart` | 06 + 07 | 6.4 s  | Markets watchlist & intraday charts                   |
| S5 | `S5-markets-fundamentals` | 08-10 | 10.1 s | Forward multiples · Beats & misses · Segments         |
| S6 | `S6-markets-analysts`  | 11       | 5.9 s  | Analyst consensus, 2Y target & broker calls           |
| S7 | `S7-no-pc-keys`        | 12       | 5.9 s  | Free Twelve Data + FMP keys (no PC) · or Bloomberg    |
| S8 | `S8-cta-outro`         | 14       | 4.8 s  | Free on Even Hub: HUD Desk · Finance track            |

## Outputs (gitignored: `.local/video/1.0.300/`)

- `hud-desk-1.0.300-tour-music.mp4` — 4K 16:9 Tour, music-only (116.82 s, 243.37 MB, 17.48 Mbps, -14.0 LUFS)
- `hud-desk-1.0.300-tour-narrated.mp4` — 4K 16:9 Tour, narrated + ducked music (116.82 s, 243.37 MB, 17.48 Mbps, -14.8 LUFS)
- `hud-desk-1.0.300-tour-narrated-tg.mp4` — 1080p crf 15 Telegram preview copy (26.59 MB)
- `hud-desk-1.0.300-tour-silent.mp4` — 4K 16:9 Tour, silent captioned master
- `hud-desk-1.0.300-short-music.mp4` — 4K 16:9 landscape Short, music-only (57.62 s < 58 s, 109.9 MB, 16.00 Mbps, -14.0 LUFS)
- `hud-desk-1.0.300-short-narrated.mp4` — 4K 16:9 landscape Short, narrated + ducked music (57.62 s < 58 s, 109.9 MB, 16.00 Mbps, -14.7 LUFS)
- `hud-desk-1.0.300-short-narrated-tg.mp4` — 1080p 2-pass Telegram preview copy (15.8 MB)
- `hud-desk-1.0.300-tour-contact-sheet.png` — 16:9 Tour scene contact sheet (14 tiles)
- `hud-desk-1.0.300-short-contact-sheet.png` — 16:9 Short scene contact sheet (8 tiles)
- `scenes/` and `scenes-short/` — per-scene 4K clips (`*.mp4`, `*-clean.mp4`, `*.srt`, `order.txt`) for hand editing
- `master-report.json` — measured loudness, true peak, and per-scene speech start/end/tail margins

## YouTube description drafts

### Tour (16:9)

```text
HUD Desk 1.0.300 brings a customizable 7-style live HUD and a full Markets desk (intraday charts, forward multiples, quarterly EPS beats & misses, segment breakdowns, and analyst ratings) to Even Realities G2 glasses — entered in the "Create with Even Hub: Daily Utility" Finance track. Run Markets directly from your phone with free Twelve Data and FMP keys (no PC needed), or connect Bloomberg through your PC alongside Coding, Email, Messaging, Reader, and AI Chat.

Free on Even Hub: https://hub.evenrealities.com/catalogue/com.eugene8080.orcaglass
Website: https://eugene8080.github.io/hud-desk/
GitHub: https://github.com/eugene8080/hud-desk
Free FMP key: <FMP_LINK> (affiliate link; I may earn a commission)
```

### Short (16:9, < 58 s)

```text
7 customizable HUD styles + a full Markets desk on Even Realities G2 glasses — watchlists, intraday charts, forward multiples, earnings beats & misses, segments, and analyst ratings right on your lens (HUD Desk 1.0.300, entered in the Create with Even Hub Finance track). Works with free Twelve Data and FMP keys on your phone (no PC needed) or Bloomberg via PC.

Free on Even Hub: https://hub.evenrealities.com/catalogue/com.eugene8080.orcaglass
Website: https://eugene8080.github.io/hud-desk/
GitHub: https://github.com/eugene8080/hud-desk
Free FMP key: <FMP_LINK> (affiliate link; I may earn a commission)
```
