# HUD home style — Smoked Optics (track 2)

Date: 2026-12-12 (Round 3)
Module: `app/src/hud-home/styles/smoked-optics.ts`
Id: `smoked-optics` · Name: `Smoked Optics` (proper name, not translated) · Track: `2`

## Overview

**Smoked Optics** is a standalone procedural `HudStyle` renderer built from the track-2 visual development target (`docs/hud-home/track-2.md`, section `### 01`) and refined through Round 3 from Eugene's G2 feedback. It arranges all daily HUD Desk complications into frosted mineral-glass zones around an unobstructed central sightline, rendered smoothly at `576 × 288` and quantized through the Even Realities G2's 16 monochrome green levels (`0..15`).

## What is drawn

Three compact chamfered corner wings plus one seamlessly joined bottom module-rail and coding console keep the `180 × 110` central sightline 100% transparent (`L0`) and preserve `75.8%` clear glass across the full viewport:

1. **Top-left wing (`26..174 × 10..46`, `148 × 36 px`, `11 px` bottom-right 45° chamfer)**:
   - Hero clock (`clock`, `time.clock`) on the left in Chakra Petch SemiBold (`14.5 px` cap height, `L15`) with a gentle `L1–L2` atmospheric halo strictly inside the frosted fill.
   - Date (`date`, `date`) on the upper right (`FRI 11 DEC`, Chakra Petch SemiBold, `5.5 px` cap, `L15`).
   - Weather strip on the lower right: temperature (`wx_temp`, `weather.temp`), condition label with a smooth vector mini weather icon (`wx_cond`, `weather.cond`), and humidity (`wx_hum`, `weather.humidity`) in Blex Mono 400 (`5.0 px` cap, `L15`).
2. **Compact top-right wing (`440..550 × 10..74`, `110 × 64 px`, `18 px` bottom-left 45° chamfer)**:
   - Shrunk tightly around its content (`134 × 72 -> 110 × 64 px`, removing the former empty left margin while keeping crisp rounded-outer / 45°-chamfered-inner geometry).
   - Next meeting title (`mtg_title`, `meeting.title`, Chakra Petch SemiBold, `5.6 px` cap) paired with a rounded dark frosted countdown badge (`mtg_in`, `meeting.in`, `5.2 px` cap inside an `L1` fill / `L6` border pill).
   - Subtle `L3` etched horizontal divider separating the meeting header from the right-aligned markets stack: exchange countdown (`mkt_ex`, `market.open`, `5.2 px` cap), two indices (`mkt_idx1`, `mkt_idx2`, `index.move`, `5.0 px` cap), and a watchlist ticker showing price and percentage move (`mkt_tkr`, `ticker.price`, `5.0 px` cap). Demo mode maps indices and tickers to invented Demo securities (`DEMO500`, `DEMOTECH`, `FBKM US`).
3. **Bottom-left wing (`26..184 × 176..272`, `158 × 96 px`, `52 px` top-right 45° chamfer)**:
   - Five horizontal capsule usage meters (`use_cl5h`, `use_cl1w`, `use_cx`, `use_cr`, `use_ag` for Claude 5h, Claude weekly, Codex weekly, Cursor plan, and Antigravity Gemini weekly) in Blex Mono 400 (`5.2 px` cap) with dim `L3` capsule tracks, glowing `L15` filled pills, and right-hand percentage readouts.
   - Newest rolling messages (`msgs`, `feed.messages`, up to 3 lines, `5.0 px` cap, `12 px` row pitch, `149 px` text width) stacked beneath the bars so all three Demo messages fit without clipping.
4. **Joined bottom module rail + bottom-right coding console (`199..550`, unbroken flat bottom rim at `y = 272`, `4 px` 45° inner junction bevel)**:
   - Drawn as one continuous closed frosted mineral-glass silhouette (`traceJoinedRailBr` + `joinedRailBrSdf`) with one seamless outer `L5 -> L3` bevel rim, one continuous `L1` dark vertical wash + deterministic `L1–L2` grain, and zero internal seam between the rail and the coding chamber. (If either slot is hidden in Settings, the remaining slot falls back to its own standalone frosted pane.)
   - **Left rail arm (`199..378 × 256..272`, `179 × 16 px`)**: module codes from `frame.rail.modules` (`CODE MAIL CHAT READ AI MKTS`) in Chakra Petch SemiBold (`5.6 px` cap, `L15`, with a subtle top tick when the last-open module differs from the ball). Optical orb docked cleanly on the bottom rim beneath `frame.rail.ball` (`L15` ring, `L12` core) with its upward `L1–L4` optical bloom clamped strictly inside the frosted rail fill (`0` glow pixels on open glass below `y = 272`).
   - **Rising right coding chamber (`378..550 × 206..272`, `172 × 66 px`, `11 px` top-left 45° chamfer)**: widened and heightened (`128 × 36 -> 172 × 66 px`) to display **4 rows of wider text** (`coding`, default `feed.codingMessages`, `157 px` text width = ~36 characters per row, `5.0 px` cap Blex Mono 400, `13 px` row pitch). Also supports `feed.coding` (waiting diamonds `◆` with interior micro-halo and finished checkmarks `✓`) or `feed.agenda` when swapped in Settings.

Every panel element is backed by a standard `design-v2` catalogue slot (`readout`, `bar`, `list`, `modules`) so Settings > HUD home can swap any slot's complication and parameters while preserving the frosted-glass layout. Missing or offline slots dim proportionally from `slot.brightness` (applied by `drawnDesign`).

## Fonts & CJK fallback

- **Chakra Petch SemiBold** (`HUDF-chakra`, shared subset in `app/src/hud-home/fonts/chakra.ttf` and `chakra-OFL.txt`): used for the hero clock, date, meeting title, countdown badge, and module rail.
- **Blex Mono 400** (`HUDF-blexmono`, Archival Index small-text recipe, shared subset in `app/src/hud-home/fonts/blexmono.ttf`): used for weather readouts, markets glance, usage bars, messages, and the 4-row coding messages chamber (`5.0–5.2 px` cap, single-pass, `L15` over dark `L1` fills) so letter counters stay crisp and open on the G2 waveguide.
- **CJK & emoji**: non-ASCII glyphs are resolved from the app's bundled `CJK_12` bitmap fallback table (carried on `frame.hud.FONTS`, covering Hong Kong Traditional Chinese, GB2312, JIS/kana, and Hangul) and rendered inline at whole pixels without missing-glyph boxes. Unsupported code points and emoji are dropped cleanly.

## Level budget & contrast (measured on 16-level Demo preview)

Measured on `.local/hud-styles/smoked-r3/smoked-r3-final.png` (`576 × 288`, exact 16-level G2 output):

- **L0 clear**: `75.8%` (`100.0%` clear inside the `180 × 110` central box; `0` lit pixels in keep-clear; `0` orb glow pixels on open glass below the rail)
- **L1–L2 dark smoked-glass wash & deterministic micro-grain**: dominant `L1` interior fill with sparse `L2` grain and upper specular lines (no bright `L3` wash behind text)
- **L3–L10 glass rims, bar tracks, anti-aliased edges & interior panel blooms**
- **L14–L15 text, hero clock, lit usage pills & optical orb**: Chakra headers and rail meet `>= 10` levels median contrast and Blex Mono 400 small text meets `>= 8` levels over `<= L2` fills under `tests/hud-contrast.mjs` (both Demo and empty-calendar `NO MEETINGS` / `NONE`).
- **Levels used**: `16 / 16`

## Previews

- Local: `.local/hud-styles/smoked-r3/smoked-r3-final.png` (`576 × 288`, 16 levels), `.local/hud-styles/smoked-r3/compare-r3-final.png` (`now | after`, `2×`), and `.local/hud-styles/smoked-r3/all-six-styles.png` (6-style combined `2×` sheet).
- Shared review copies: `%OneDrive%\Documents Personal\HUD Desk exports\HUD track 2 builds\01-smoked-optics\` (`preview.png`, `compare-r3.png`, `all-six-styles.png`).
