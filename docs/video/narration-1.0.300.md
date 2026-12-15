# HUD Desk 1.0.300 promo videos: ElevenLabs narration script
Updated: 2026-12-15 (UTC)

Creative, spoken narration script for both `1.0.300` promo cuts (`docs/video/storyboard-1.0.300.md`), written for
ElevenLabs voice **Noah - Confident Canadian Narrator** (`9hb1f7xQcMLB90qbYSY3`, model `eleven_v4` — the voice
approved for `1.0.233` and the lifestyle video). **Script only — no audio generated until Eugene approves the wording
and finishes editing the picture cuts.**

## Scope and voice notes

- **Strict 1.0.300 accuracy:** mentions only public `1.0.300` features — all-new always-on HUDs on Even Realities G2
  (seven built-in styles, live phone slot customization, Night-friendly Extra dimming), the new Markets module
  (watchlist, intraday charts, valuation & five-year forward multiples, eight quarters of EPS beats/misses, stacked
  revenue & operating profit segments, ANR-style analyst ratings & broker calls, free Twelve Data + FMP keys on the
  phone with no PC needed, or Bloomberg through your PC), plus the other five modules in one beat (Coding, Email,
  Messaging with translation, Reader, AI Chat). No later-version or unreleased features appear or are mentioned.
- **Pace check:** every line is timed against the actual current cut lengths in `.local/video/1.0.300/clips-meta.json`
  at a natural conversational pace of **~2.5 words/second**, reserving a **0.25 s lead-in** and at least **0.40 s tail**
  on the Tour (**0.20 s lead-in / 0.30 s tail** on the Short) so speech never crowds a cut.
- **Pronunciation cues:** say `HUD Desk` as "HUD Desk", `G2` as "G two", `FMP` as "F M P" (pass `F M P` to ElevenLabs
  if needed so Noah spells out the letters), and `EBIT` as "operating profit" (already written out in the lines).

---

## Opening line options (pick one for Scene 01 / S1)

| Option | Angle | Tour Scene 01 (`0:00.0 – 0:06.4`, 6.40 s / 5.75 s speech win) | Short S1 (`0:00.0 – 0:04.3`, 4.27 s / 3.77 s speech win) |
|---|---|---|---|
| **Primary (Recommended)** | Launch excitement + clear hook | *We're excited to release the new HUD Desk: all-new HUDs and Markets.* (12 words, 4.80 s, +0.95 s) | *Meet the new HUD Desk: always-on displays and Markets.* (9 words, 3.60 s, +0.17 s) |
| **Alternative A** | Glance-first / human moment | *Keep your phone away. The new HUD Desk brings always-on HUDs and Markets.* (13 words, 5.20 s, +0.55 s) | *Look up, not down: always-on HUDs and Markets.* (8 words, 3.20 s, +0.57 s) |
| **Alternative B** | Cockpit / desk-on-glass | *We're excited to put a true cockpit on G2: all-new HUDs and Markets.* (13 words, 5.20 s, +0.55 s) | *A true cockpit on G2: all-new HUDs and Markets.* (9 words, 3.60 s, +0.17 s) |

---

## 1. Master tour (16:9, 1:50.4 / 110.40 s)

Target clips when approved: `.local/video/1.0.300/narration/scene-01.mp3` through `scene-14.mp3` (14 lines, **227 words**,
**1,367 characters** -> **~1,370 ElevenLabs credits**).

| #  | Clip           | Start – End       | Scene  | Speech win | Words | Est. @ 2.5 wps | Fit Check    | On screen | Spoken line |
|----|----------------|-------------------|-------:|-----------:|------:|---------------:|--------------|-----------|-------------|
| 01 | `scene-01.mp3` | `0:00.0 – 0:06.4` | 6.40 s | 5.75 s | 12 | 4.80 s | OK (+0.95 s) | Title fade -> Vector Ledger always-on HUD | We're excited to release the new HUD Desk: all-new HUDs and Markets. |
| 02 | `scene-02.mp3` | `0:06.4 – 0:12.8` | 6.40 s | 5.75 s | 13 | 5.20 s | OK (+0.55 s) | Hold -> HUD menu -> 7-style picker -> Capital Maven | Turn G2 into an always-on display. Press and hold for seven new styles. |
| 03 | `scene-03.mp3` | `0:12.8 – 0:25.6` | 12.80 s | 12.15 s | 27 | 10.80 s | OK (+1.35 s) | All 7 1.0.300 styles (~1.8 s each) | Vector Ledger. Capital Maven. Archival Index. Smoked Optics. Phosphor Strata. Veil Meridian. And Prism Chassis. From clean wireframes to bold layered panels, every layout fits your day. |
| 04 | `scene-04.mp3` | `0:25.6 – 0:34.7` | 9.07 s | 8.42 s | 20 | 8.00 s | OK (+0.42 s) | Phone Settings > HUD home slot swap -> live glasses redraw | Make any layout yours. Swap a stock, index, exchange, or battery slot on your phone, and the glasses redraw live. |
| 05 | `scene-05.mp3` | `0:34.7 – 0:42.1` | 7.47 s | 6.82 s | 16 | 6.40 s | OK (+0.42 s) | Hold -> Extra dimming -> level 13 -> dim HUD | In a dark room, Extra dimming drops below the glasses minimum while keeping every pixel sharp. |
| 06 | `scene-06.mp3` | `0:42.1 – 0:49.1` | 6.93 s | 6.28 s | 15 | 6.00 s | OK (+0.28 s) | HUD rail -> MKTS -> Markets watchlist -> FBKM US | Now meet the new Markets module. Swipe the rail for your watchlist and daily moves. |
| 07 | `scene-07.mp3` | `0:49.1 – 0:54.9` | 5.87 s | 5.22 s | 12 | 4.80 s | OK (+0.42 s) | Tap FBKM US -> Pg1/10 Intraday chart | Tap any stock for its intraday chart right in front of you. |
| 08 | `scene-08.mp3` | `0:54.9 – 1:01.9` | 6.93 s | 6.28 s | 14 | 5.60 s | OK (+0.68 s) | Pg2/10 Valuation bridge & 5-year forward multiples | Swipe down for valuation: market cap, enterprise value, and forward multiples out five years. |
| 09 | `scene-09.mp3` | `1:01.9 – 1:07.7` | 5.87 s | 5.22 s | 12 | 4.80 s | OK (+0.42 s) | Pg3/10 Quarterly EPS beats & misses | Swipe again for eight quarters of earnings: estimates, actuals, beats and misses. |
| 10 | `scene-10.mp3` | `1:07.7 – 1:17.3` | 9.60 s | 8.95 s | 19 | 7.60 s | OK (+1.35 s) | Pg5 EPS chart -> Pg7 Revenue & Pg8 EBIT segments | Keep swiping for annual earnings bars and stacked segment breakdowns, showing revenue and operating profit across every business line. |
| 11 | `scene-11.mp3` | `1:17.3 – 1:26.4` | 9.07 s | 8.42 s | 19 | 7.60 s | OK (+0.82 s) | Pg9/10 ANR consensus chart -> Pg10/10 Broker table | Check Wall Street consensus in one glance: buy, hold, and sell counts, two-year price targets, and individual broker calls. |
| 12 | `scene-12.mp3` | `1:26.4 – 1:36.5` | 10.13 s | 9.48 s | 20 | 8.00 s | OK (+1.48 s) | Phone watchlist + Settings > Markets (Twelve Data/FMP/BBG) | Run Markets on your phone with free Twelve Data and FMP keys, no PC needed, or connect Bloomberg via PC. |
| 13 | `scene-13.mp3` | `1:36.5 – 1:45.1` | 8.53 s | 7.88 s | 18 | 7.20 s | OK (+0.68 s) | One beat across Coding, Email, Messaging, Reader, AI Chat | All alongside Coding agents, Email, Messaging with translation, Reader, and AI Chat: six modules built into one app. |
| 14 | `scene-14.mp3` | `1:45.1 – 1:50.4` | 5.33 s | 4.68 s | 10 | 4.00 s | OK (+0.68 s) | Outro card: Free on Even Hub: HUD Desk · Finance track | HUD Desk is free on Even Hub. Try it today. |

*(Tour total: 227 spoken words / ~90.8 s speech across 110.40 s runtime -> ~82.2% spoken coverage with natural pauses at every cut.)*

---

## 2. Short cut (16:9 landscape, 0:54.4 / 54.40 s — under 58 s)

Target clips when approved: `.local/video/1.0.300/narration/short-S1.mp3` through `short-S7.mp3`, with `S8` reusing
`scene-14.mp3` (7 unique Short lines: **102 words**, **634 characters** -> **~635 ElevenLabs credits**; **112 words**
total including reused `S8`).

| #  | Clip           | Start – End       | Scene  | Speech win | Words | Est. @ 2.5 wps | Fit Check    | On screen | Spoken line |
|----|----------------|-------------------|-------:|-----------:|------:|---------------:|--------------|-----------|-------------|
| S1 | `short-S1.mp3` | `0:00.0 – 0:04.3` | 4.27 s | 3.77 s | 9  | 3.60 s | OK (+0.17 s) | Vector Ledger always-on HUD home | Meet the new HUD Desk: always-on displays and Markets. |
| S2 | `short-S2.mp3` | `0:04.3 – 0:13.9` | 9.60 s | 9.10 s | 21 | 8.40 s | OK (+0.70 s) | Rapid showcase of all 7 1.0.300 styles | Seven all-new HUD styles for G2: Vector Ledger, Capital Maven, Archival Index, Smoked Optics, Phosphor Strata, Veil Meridian, and Prism Chassis. |
| S3 | `short-S3.mp3` | `0:13.9 – 0:21.3` | 7.47 s | 6.97 s | 14 | 5.60 s | OK (+1.37 s) | Phone live slot swap + Night Extra dimming 13 | Swap any slot live from your phone, and use Extra dimming in dark rooms. |
| S4 | `short-S4.mp3` | `0:21.3 – 0:27.7` | 6.40 s | 5.90 s | 13 | 5.20 s | OK (+0.70 s) | Markets watchlist -> Intraday chart | Swipe into the new Markets module for your watchlist and live intraday charts. |
| S5 | `short-S5.mp3` | `0:27.7 – 0:37.9` | 10.13 s | 9.63 s | 20 | 8.00 s | OK (+1.63 s) | Valuation, multiples, beats/misses, revenue & EBIT segments | Swipe through full company desks: valuation, five-year forward multiples, quarterly beats and misses, and stacked revenue and profit by segment. |
| S6 | `short-S6.mp3` | `0:37.9 – 0:43.7` | 5.87 s | 5.37 s | 12 | 4.80 s | OK (+0.57 s) | ANR consensus chart & broker ratings | See analyst consensus, two-year price targets, and broker calls on your lens. |
| S7 | `short-S7.mp3` | `0:43.7 – 0:49.6` | 5.87 s | 5.37 s | 13 | 5.20 s | OK (+0.17 s) | Phone Settings > Markets (Twelve Data + FMP / Bloomberg) | Free Twelve Data and FMP keys, no PC needed, or Bloomberg via PC. |
| S8 | `scene-14.mp3` | `0:49.6 – 0:54.4` | 4.80 s | 4.30 s | 10 | 4.00 s | OK (+0.30 s) | Outro card: Free on Even Hub: HUD Desk · Finance track | HUD Desk is free on Even Hub. Try it today. |

*(Short total: 112 spoken words / ~44.8 s speech across 54.40 s runtime -> ~82.4% spoken coverage, cleanly under 58 s.)*
