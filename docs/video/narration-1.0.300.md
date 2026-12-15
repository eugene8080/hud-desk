# HUD Desk 1.0.300 promo videos: ElevenLabs narration script
Updated: 2026-12-15 (UTC)

Creative, spoken narration script for both `1.0.300` promo cuts (`docs/video/storyboard-1.0.300.md`), recorded with
ElevenLabs voice **Noah - Confident Canadian Narrator** (`9hb1f7xQcMLB90qbYSY3`, model `eleven_v4`, one take per line,
primary opening line, `FMP` spoken as `"F M P"`, 1.0x natural speed with zero voice speed-up). All 21 clips live in
gitignored `.local/video/1.0.300/narration/` (`scene-01..14.mp3`, `short-S1..S7.mp3`; `S8` reuses `scene-14.mp3`), and
both narrated 4K cuts (`116.82 s` Tour, `57.62 s` Short) are mastered and verified against `master-report.json`.

## Core story and voice notes

- **Eugene's story arc:** open with the HUD as an always-on glance layer around the edges of the G2 lens — keeping an
  eye on **weather, notifications, AI usage, prices, meetings, and market opening times** while leaving a **clear center
  view to work** — then pivot directly into the new **Markets module** and finish with the other five modules and CTA.
- **Strict 1.0.300 accuracy:** mentions only public `1.0.300` features — seven built-in always-on HUD styles, live phone
  slot customization (every complication listed above is a live `1.0.300` HUD field), Night-friendly Extra dimming, the
  Markets module (watchlist, intraday charts, valuation & five-year forward multiples, eight quarters of EPS
  beats/misses, stacked revenue & operating profit segments, ANR-style analyst ratings & broker calls, free Twelve Data
  + FMP keys on the phone with no PC needed, or Bloomberg via PC), plus Coding agents, Email, Messaging with
  translation, Reader, and AI Chat. No later-version or unreleased features appear or are mentioned.
- **Pace check:** every line is timed against the actual current cut lengths in `.local/video/1.0.300/clips-meta.json`
  at a natural conversational pace of **~2.5 words/second**, reserving a **0.25 s lead-in** and at least **0.40 s tail**
  on the Tour (**0.20 s lead-in / 0.30 s tail** on the Short) so speech never crowds a cut.
- **Pronunciation cues:** say `HUD Desk` as "HUD Desk", `G2` as "G two", `FMP` as "F M P" (pass `F M P` to ElevenLabs
  if needed so Noah spells out the letters), and `EBIT` as "operating profit" (already written out in the lines).

---

## Opening line options (pick one for Scene 01 / S1)

| Option | Angle | Tour Scene 01 (`0:00.0 – 0:06.4`, 6.40 s / 5.75 s speech win) | Short S1 (`0:00.0 – 0:04.3`, 4.27 s / 3.77 s speech win) |
|---|---|---|---|
| **Primary (Recommended)** | Launch excitement + clear-center hook | *We're excited to release the new HUD Desk: always-on HUDs, clear center view.* (13 words, 5.20 s, +0.55 s) | *The new HUD Desk: live edges, clear center view.* (9 words, 3.60 s, +0.17 s) |
| **Alternative A** | Clear-center / work-first hook | *Keep your center view clear to work. Meet the all-new HUD Desk.* (12 words, 4.80 s, +0.95 s) | *Work with a clear center: the new HUD Desk.* (9 words, 3.60 s, +0.17 s) |
| **Alternative B** | Peripheral glance-layer hook | *We're excited to share the new HUD Desk: your day around the edges.* (13 words, 5.20 s, +0.55 s) | *Your whole day at the edges: HUD Desk.* (8 words, 3.20 s, +0.57 s) |

---

## 1. Master tour (16:9 4K, 1:56.8 / 116.82 s — narrated with 1.0x voice)

Recorded clips in `.local/video/1.0.300/narration/scene-01.mp3` through `scene-14.mp3` (14 lines, **223 words**,
**1,376 characters**). Scenes `03`, `04`, `08`, `09`, and `13` were proportionally lengthened so every line fits inside
its scene at 1.0x speed (`0.25 s` lead-in, `+0.55 s` to `+2.10 s` tail margin).

| #  | Clip           | Start – End       | Scene  | Voice  | Lead/Tail | Words | On screen | Spoken line |
|----|----------------|-------------------|-------:|-------:|----------:|------:|-----------|-------------|
| 01 | `scene-01.mp3` | `0:00.0 – 0:06.4` | 6.40 s | 5.36 s | 0.25 / +0.79 s | 13 | Title fade -> Vector Ledger always-on HUD | We're excited to release the new HUD Desk: always-on HUDs, clear center view. |
| 02 | `scene-02.mp3` | `0:06.4 – 0:12.8` | 6.40 s | 4.48 s | 0.25 / +1.67 s | 13 | Hold -> HUD menu -> 7-style picker -> Capital Maven | Keep an eye on your day at the edges. Hold for seven styles. |
| 03 | `scene-03.mp3` | `0:12.8 – 0:27.7` | 14.93 s | 13.76 s | 0.25 / +0.92 s | 25 | Voice-synced cuts across all 7 1.0.300 styles (~0.10 s before each name) | Vector Ledger. Capital Maven. Archival Index. Smoked Optics. Phosphor Strata. Veil Meridian. And Prism Chassis. Seven always-on layouts that keep your center clear to work. |
| 04 | `scene-04.mp3` | `0:27.7 – 0:38.4` | 10.67 s | 9.84 s | 0.25 / +0.58 s | 18 | Phone Settings > HUD home slot swap -> live glasses redraw | Customize every edge on your phone: weather, notifications, AI usage, prices, meetings, and market opening times, redrawn live. |
| 05 | `scene-05.mp3` | `0:38.4 – 0:45.9` | 7.47 s | 6.24 s | 0.25 / +0.98 s | 15 | Hold -> Extra dimming -> level 13 -> dim HUD | Working late? Extra dimming drops below the glasses minimum while keeping every edge readout sharp. |
| 06 | `scene-06.mp3` | `0:45.9 – 0:52.8` | 6.93 s | 4.80 s | 0.25 / +1.88 s | 14 | HUD rail -> MKTS -> Markets watchlist -> FBKM US | When prices move, swipe the rail into the new Markets module for your watchlist. |
| 07 | `scene-07.mp3` | `0:52.8 – 0:58.7` | 5.87 s | 3.52 s | 0.25 / +2.10 s | 12 | Tap FBKM US -> Pg1/10 Intraday chart | Tap any stock for its intraday chart right in front of you. |
| 08 | `scene-08.mp3` | `0:58.7 – 1:06.1` | 7.47 s | 6.40 s | 0.25 / +0.82 s | 14 | Pg2/10 Valuation bridge & 5-year forward multiples | Swipe down for valuation: market cap, enterprise value, and forward multiples out five years. |
| 09 | `scene-09.mp3` | `1:06.1 – 1:12.5` | 6.40 s | 5.60 s | 0.25 / +0.55 s | 12 | Pg3/10 Quarterly EPS beats & misses | Swipe again for eight quarters of earnings: estimates, actuals, beats and misses. |
| 10 | `scene-10.mp3` | `1:12.5 – 1:22.1` | 9.60 s | 7.76 s | 0.25 / +1.59 s | 19 | Pg5 EPS chart -> Pg7 Revenue & Pg8 EBIT segments | Keep swiping for annual earnings bars and stacked segment breakdowns, showing revenue and operating profit across every business line. |
| 11 | `scene-11.mp3` | `1:22.1 – 1:31.2` | 9.07 s | 8.16 s | 0.25 / +0.66 s | 19 | Pg9/10 ANR consensus chart -> Pg10/10 Broker table | Check Wall Street consensus in one glance: buy, hold, and sell counts, two-year price targets, and individual broker calls. |
| 12 | `scene-12.mp3` | `1:31.2 – 1:41.3` | 10.13 s | 8.08 s | 0.25 / +1.80 s | 21 | Phone Settings > Markets (Twelve Data + FMP free keys -> Bloomberg via PC) | Bring your own FMP or Twelve Data key, both with free plans, no PC needed. Or connect Bloomberg through your PC. |
| 13 | `scene-13.mp3` | `1:41.3 – 1:51.5` | 10.13 s | 8.96 s | 0.25 / +0.92 s | 18 | One beat across Coding, Email, Messaging, Reader, AI Chat | All alongside Coding agents, Email, Messaging with translation, Reader, and AI Chat: six modules built into one app. |
| 14 | `scene-14.mp3` | `1:51.5 – 1:56.8` | 5.33 s | 3.12 s | 0.25 / +1.96 s | 10 | Outro card: Free on Even Hub: HUD Desk · Finance track | HUD Desk is free on Even Hub. Try it today. |

*(Tour total: 223 spoken words / 97.12 s recorded voice across 116.82 s runtime -> 83.1% spoken coverage, all 14 lines inside their scenes at 1.0x speed, mastered at -14.8 LUFS / -1.0 dBTP, aac_mf 320k.)*

---

## 2. Short cut (16:9 landscape 4K, 0:57.6 / 57.62 s — strictly under 58 s)

Recorded clips in `.local/video/1.0.300/narration/short-S1.mp3` through `short-S7.mp3`, with `S8` reusing
`scene-14.mp3` (7 unique Short lines: **103 words**, **665 characters**; **113 words** total including reused `S8`).
Scenes `S1`, `S2`, `S3`, and `S7` were lengthened and `S4`/`S8` tightened slightly so every line fits at 1.0x natural
speed (`0.20 s` lead-in, `+0.28 s` to `+0.95 s` tail margin) while staying cleanly under YouTube's 58 s Short cap.

| #  | Clip           | Start – End       | Scene  | Voice  | Lead/Tail | Words | On screen | Spoken line |
|----|----------------|-------------------|-------:|-------:|----------:|------:|-----------|-------------|
| S1 | `short-S1.mp3` | `0:00.0 – 0:04.8` | 4.80 s | 4.16 s | 0.20 / +0.44 s | 9  | Vector Ledger always-on HUD home | The new HUD Desk: live edges, clear center view. |
| S2 | `short-S2.mp3` | `0:04.8 – 0:16.5` | 11.73 s | 11.12 s | 0.20 / +0.41 s | 21 | Rapid showcase of all 7 1.0.300 styles (~1.68 s each) | Seven styles keep your center clear: Vector Ledger, Capital Maven, Archival Index, Smoked Optics, Phosphor Strata, Veil Meridian, and Prism Chassis. |
| S3 | `short-S3.mp3` | `0:16.5 – 0:26.1` | 9.60 s | 8.64 s | 0.20 / +0.76 s | 16 | Phone live slot swap + Night Extra dimming 13 | Show weather, notifications, AI usage, prices, meetings, and market opening times. Add Extra dimming at night. |
| S4 | `short-S4.mp3` | `0:26.1 – 0:30.9` | 4.80 s | 4.32 s | 0.20 / +0.28 s | 12 | Markets watchlist -> Intraday chart | Swipe into the new Markets module for your watchlist and intraday charts. |
| S5 | `short-S5.mp3` | `0:30.9 – 0:41.1` | 10.13 s | 9.28 s | 0.20 / +0.65 s | 20 | Valuation, multiples, beats/misses, revenue & EBIT segments | Swipe through full company desks: valuation, five-year forward multiples, quarterly beats and misses, and stacked revenue and profit by segment. |
| S6 | `short-S6.mp3` | `0:41.1 – 0:46.9` | 5.87 s | 5.04 s | 0.20 / +0.63 s | 12 | ANR consensus chart & broker ratings | See analyst consensus, two-year price targets, and broker calls on your lens. |
| S7 | `short-S7.mp3` | `0:46.9 – 0:53.3` | 6.40 s | 5.60 s | 0.20 / +0.60 s | 13 | Phone Settings > Markets (Twelve Data + FMP / Bloomberg) | Free Twelve Data and FMP keys, no PC needed, or Bloomberg via PC. |
| S8 | `scene-14.mp3` | `0:53.3 – 0:57.6` | 4.27 s | 3.12 s | 0.20 / +0.95 s | 10 | Outro card: Free on Even Hub: HUD Desk · Finance track | HUD Desk is free on Even Hub. Try it today. |

*(Short total: 113 spoken words / 51.28 s recorded voice across 57.62 s runtime -> 89.0% spoken coverage, cleanly under 58 s, all 8 lines inside their scenes at 1.0x speed, mastered at -14.7 LUFS / -1.0 dBTP, aac_mf 320k.)*
