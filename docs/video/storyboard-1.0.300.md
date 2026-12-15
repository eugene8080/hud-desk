# HUD Desk 1.0.300 video: storyboard
Updated: 2026-12-15 (UTC)

Two cuts of one recording from public release tag `v1.0.300` (commit `4e6d481`), keeping the look, pacing, and sound
approach of `docs/video/storyboard-1.0.233.md` while spotlighting the two flagship additions in `1.0.300`: **HUD home**
(seven built-in styles, live phone slot customization, Night-friendly Extra dimming) and **Markets** (watchlist,
intraday charts, valuation & forward multiples, quarterly EPS beats/misses, revenue & EBIT segments, ANR-style analyst
ratings & broker table, free Twelve Data / FMP phone keys with no PC needed, plus Bloomberg through the PC).

## Accuracy rule

Every glasses and phone frame is captured from tag `v1.0.300` (`4e6d481`) running in the official Even Hub G2 simulator
with `STORE_VIDEO=1` and invented Demo data only (`scripts/video-300-fixture.mjs`, `scripts/make-video-300.mjs`).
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

- **Through the lens.** The simulator's 576x288 RGBA waveguide frame is flattened on black and added as green light with
  a subtle two-radius glow over Eugene's soft-focus darkened conference-room clip (`conference-room-level.mp4`, blurred
  so no lettering reads). Whole-number nearest-neighbour scaling in 16:9: 3x (1728x864) alone, 2x (1152x576) beside the
  phone WebView (360x760 capture, dark mode, rounded bezel, touch ripple).
- **16:9 landscape Short (Eugene, 2026-12-15).** Both the Tour and the under-58 s Short render in 16:9 landscape
  (1920x1080) so the 2:1 wide 576x288 G2 glasses display stays at full 3x nearest-neighbour (1728x864) alone and 2x
  (1152x576) beside a full-height framed phone (468x968 / 488x996) on customization and Settings > Markets beats.
  Transient simulator page-rebuild blank/partial frames (< 1,000 lit pixels or superseded within 120 ms) are filtered
  out so style switches snap cleanly with zero black flicker.
- **Title and end cards.** Crisp nearest-neighbour Even Hub icon (`store/icon/hud-desk-icon.png`), `HUD Desk`, and the
  outro CTA (`Free on Even Hub: HUD Desk`, `Create with Even Hub: Daily Utility · Finance track`,
  `eugene8080.github.io/hud-desk`).
- **Sound.** Same royalty-free Pixabay track as `1.0.233` (`Electronic Corporate` by orvien, 3:02 — plays cleanly
  without looping for both cuts). Music-only cuts sit at -16 LUFS; narrated cuts pair ElevenLabs voice
  `Noah - Confident Canadian Narrator` (`9hb1f7xQcMLB90qbYSY3`, `eleven_v4`) at -15 LUFS with smooth mid/high spectral
  ducking (-12 dB mid-high, -2 dB low, -3 dB stereo side) under speech and clean fades at both ends.

## Master tour: 16:9, 1920x1080, 30 fps, H.264 High, target ~105-115 s (90-120 s)

| #  | Clip                 | Chapter         | Target | Phone | Steps (input -> caption)                                                                                         | Data |
|----|----------------------|-----------------|-------:|:-----:|------------------------------------------------------------------------------------------------------------------|------|
| 01 | `01-hud-hook`        | HUD Home        | 5.9 s  |  No   | Title card fades over live Vector Ledger HUD (2.0 s) -> live HUD home; swipe rail right to highlight modules      | Demo HUD inputs |
| 02 | `02-hud-styles-menu` | 7 Styles        | 5.9 s  |  No   | Press and hold -> HUD menu; Swipe down -> HUD style; Tap -> 7-style picker; Swipe down, Tap -> Capital Maven     | 7 1.0.300 styles |
| 03 | `03-hud-styles-tour` | 7 Styles        | 12.8 s |  No   | Crisp tour of all 7 built-in styles (~1.8 s each): Vector Ledger, Capital Maven, Archival Index, Smoked Optics, Phosphor Strata, Veil Meridian, Prism Chassis | 7 1.0.300 styles |
| 04 | `04-hud-swap-phone`  | Customize       | 9.1 s  |  Yes  | Phone Settings -> HUD home expanded beside live Vector Ledger glasses; swap a HUD slot on the phone -> glasses redraw live | Demo HUD inputs |
| 05 | `05-hud-dimming`     | Extra Dimming   | 6.9 s  |  No   | Press and hold -> Extra dimming: Off; Tap -> dimming list; Swipe down to level 13; Tap -> night-friendly dim HUD | Vector Ledger, Extra dimming 13 |
| 06 | `06-markets-watchlist` | Markets       | 6.4 s  |  No   | On HUD rail, swipe to MKTS -> Tap -> Markets watchlist (HUD Desk 1.0.300, Demo data); Swipe down to FBKM US      | Invented Demo watchlist |
| 07 | `07-markets-intraday` | Markets        | 5.9 s  |  No   | Tap FBKM US -> Pg1/10 Intraday chart (Fabrikam Instruments, price line, prev close, axes)                        | Invented Demo intraday |
| 08 | `08-markets-overview` | Company View   | 7.5 s  |  No   | Swipe down -> Pg2/10 Valuation bridge (Mkt cap, Net cash, TEV) & Forward multiples (NTM, CY2026-2031 EPS, P/E, Analysts) | Invented Fabrikam data |
| 09 | `09-markets-beats`   | Company View    | 6.4 s  |  No   | Swipe down -> Pg3/10 Quarterly EPS (8 quarters: Est, Act, Beat/(Miss) with misses in brackets)                   | Invented Fabrikam data |
| 10 | `10-markets-segments` | Company View   | 9.1 s  |  No   | Swipe down -> Pg5/10 EPS bar chart -> Pg7/10 Revenue by segment -> Pg8/10 EBIT by segment (stacked hatched bars) | Invented Fabrikam data |
| 11 | `11-markets-analysts` | Analysts       | 8.5 s  |  No   | Swipe down -> Pg9/10 ANR consensus chart (4.50, Buy/Hold/Sell, $150 target, 2Y spread) -> Pg10/10 Broker table   | Invented brokers |
| 12 | `12-markets-phone`   | Phone & Sources | 9.6 s  |  Yes  | Phone beside glasses: Markets watchlist + SVG company chart, then Settings -> Markets showing free Twelve Data + FMP keys (no PC needed) and Bloomberg (through your PC) | Demo data + source UI |
| 13 | `13-other-modules`   | Six Modules     | 8.0 s  |  No   | One fast beat across the other 5 modules: Coding (Claude question), Email (newsletter), Messaging (Chinese/English), Reader (article), AI Chat (engines) | Store fixture |
| 14 | `14-outro`           | HUD Desk        | 5.3 s  |  No   | End card: pixel icon, HUD Desk, Free on Even Hub: HUD Desk, Create with Even Hub: Daily Utility · Finance track, eugene8080.github.io/hud-desk | Card |

## Short cut: 16:9 landscape, 1920x1080, 30 fps, H.264 High, under 58 s (target ~54-55 s)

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

- `hud-desk-1.0.300-tour-music.mp4` — 16:9 Tour, music-only
- `hud-desk-1.0.300-tour-narrated.mp4` — 16:9 Tour, narrated + ducked music
- `hud-desk-1.0.300-tour-silent.mp4` — 16:9 Tour, silent captioned master
- `hud-desk-1.0.300-short-music.mp4` — 16:9 landscape Short (< 58 s), music-only
- `hud-desk-1.0.300-short-narrated.mp4` — 16:9 landscape Short (< 58 s), narrated + ducked music
- `hud-desk-1.0.300-tour-contact-sheet.png` — 16:9 Tour scene contact sheet
- `hud-desk-1.0.300-short-contact-sheet.png` — 16:9 Short scene contact sheet
- `scenes/` and `scenes-short/` — per-scene clips (`*.mp4`, `*-clean.mp4`, `*.srt`, `order.txt`) for hand editing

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
