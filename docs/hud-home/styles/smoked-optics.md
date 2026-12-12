# HUD home style — Smoked Optics (track 2)

Date: 2026-12-12
Module: `app/src/hud-home/styles/smoked-optics.ts`
Id: `smoked-optics` · Name: `Smoked Optics` (proper name, not translated) · Track: `2`

## Overview

**Smoked Optics** is a standalone procedural `HudStyle` renderer built from the track-2 visual development target (`docs/hud-home/track-2.md`, section `### 01`) and rescaled to match the compact scale of Vector Ledger (`v1.2`) and Rain Archive. It arranges all daily HUD Desk complications into five frosted mineral-glass wings around an unobstructed central sightline, rendered smoothly at `576 × 288` and quantized through the Even Realities G2's 16 monochrome green levels (`0..15`).

## What is drawn

Five compact chamfered frosted-glass panes keep the `180 × 110` central sightline 100% transparent (`L0`, actual clear span `264 × 224`) and preserve `78.5%` clear glass across the full viewport:

1. **Top-left wing (`26..174 × 10..46`, `148 × 36 px`, `11 px` bottom-right 45° chamfer)**:
   - Hero clock (`clock`, `time.clock`) on the left in Chakra Petch SemiBold (`14.5 px` cap height, `L15`) with a gentle `L1–L2` atmospheric halo.
   - Date (`date`, `date`) on the upper right (`FRI 11 DEC`, Chakra Petch SemiBold, `5.5 px` cap, `L15`).
   - Weather strip on the lower right: temperature (`wx_temp`, `weather.temp`), condition label with a smooth vector mini weather icon (`wx_cond`, `weather.cond`), and humidity (`wx_hum`, `weather.humidity`) in Roboto Mono Bold (`5.0 px` cap, `L15`).
2. **Top-right wing (`416..550 × 10..82`, `134 × 72 px`, `30 px` bottom-left 45° chamfer)**:
   - Next meeting title (`mtg_title`, `meeting.title`, Chakra Petch SemiBold, `5.6 px` cap) paired with a rounded dark frosted countdown badge (`mtg_in`, `meeting.in`, `5.2 px` cap inside an `L2` fill / `L6` border pill).
   - Subtle `L3` etched horizontal divider separating the meeting header from the right-aligned markets stack: exchange countdown (`mkt_ex`, `market.open`, `5.4 px` cap), two indices (`mkt_idx1`, `mkt_idx2`, `index.move`, `5.0 px` cap), and a watchlist ticker showing price and percentage move (`mkt_tkr`, `ticker.price`, `5.0 px` cap). Demo mode maps indices and tickers to invented Demo securities (`DEMO500`, `DEMOTECH`, `FBKM US`).
3. **Bottom-left wing (`26..184 × 176..272`, `158 × 96 px`, `52 px` top-right 45° chamfer)**:
   - Five horizontal capsule usage meters (`use_cl5h`, `use_cl1w`, `use_cx`, `use_cr`, `use_ag` for Claude 5h, Claude weekly, Codex weekly, Cursor plan, and Antigravity Gemini weekly) in Roboto Mono Bold (`5.2 px` cap) with dim `L3` capsule tracks, glowing `L15` filled pills, and right-hand percentage readouts.
   - Newest rolling messages (`msgs`, `feed.messages`, up to 3 lines, `5.0 px` cap, `12 px` row pitch) stacked beneath the bars so all three Demo messages fit without clipping.
4. **Bottom-right wing (`422..550 × 236..272`, `128 × 36 px`, `14 px` top-left 45° chamfer)**:
   - Coding alerts (`coding`, `feed.coding`, 2 lines, `5.0 px` cap, `13 px` row pitch): waiting sessions marked with a bright filled diamond (`◆`, `L15` with micro-halo) and finished sessions with a smooth checkmark (`✓`, `L13`). Anonymous count-only waiting states fold cleanly into a readable summary line (`1 session waiting`).
5. **Bottom-centre module rail (`199..377 × 256..272`, `178 × 16 px` rounded pill)**:
   - Module codes from `frame.rail.modules` (`CODE MAIL CHAT READ AI MKTS`) in Chakra Petch SemiBold (`5.6 px` cap, `L15`, with a subtle top tick when the last-open module differs from the ball).
   - Glowing optical orb docked on the bottom rim beneath `frame.rail.ball` (`L15` ring, `L12` core) with a radial Gaussian `L1–L4` optical bloom cast upward into the pill.

Every panel element is backed by a standard `design-v2` catalogue slot (`readout`, `bar`, `list`, `modules`) so Settings > HUD home can swap any slot's complication and parameters while preserving the frosted-glass layout. Missing or offline slots dim proportionally from `slot.brightness` (applied by `drawnDesign`).

## Fonts & CJK fallback

- **Chakra Petch SemiBold** (`HUDF-chakra`, shared subset in `app/src/hud-home/fonts/chakra.ttf` and `chakra-OFL.txt`): used for the hero clock, date, meeting title, countdown badge, and module rail.
- **Roboto Mono** (`HUDF-robotomono`, weight 700, shared subset in `app/src/hud-home/fonts/robotomono.ttf`): used for weather readouts, markets glance, usage bars, messages, and coding alerts so compact monochrome stems (`5.0–5.4 px` cap) stay solid and high-contrast on the G2 waveguide.
- **CJK & emoji**: non-ASCII glyphs are resolved from the app's bundled `CJK_12` bitmap fallback table (carried on `frame.hud.FONTS`, covering Hong Kong Traditional Chinese, GB2312, JIS/kana, and Hangul) and rendered inline at whole pixels without missing-glyph boxes. Unsupported code points and emoji are dropped cleanly.

## Level budget & contrast (measured on 16-level Demo preview)

Measured on `.local/hud-styles/scale/final-smoked-optics.png` (`576 × 288`, exact 16-level G2 output):

- **L0 clear**: `78.5%` (`100.0%` clear inside the `180 × 110` central box; `264 × 224` clear central span; `0` lit pixels in keep-clear)
- **L1–L2 dark smoked-glass wash & deterministic micro-grain**: dominant `L1` interior fill with sparse `L2` grain and upper specular line (no bright `L3` wash behind text)
- **L3–L10 glass rims, bar tracks, anti-aliased edges & orb halo**
- **L14–L15 text, hero clock, lit usage pills, waiting diamond & optical orb**: every text run meets `>= 10` levels median stroke-to-fill contrast (over `<= 2` non-inverted fills) under `tests/hud-contrast.mjs` (both Demo and empty-calendar `NO MEETINGS` / `NONE`).
- **Levels used**: `16 / 16`

## Concept elements kept vs adapted

- **Kept**: all five rounded-outer / 45°-chamfered-inner mineral-glass wings, top-to-bottom vertical backlight tint, deterministic 1-level optical film grain (static per pixel so tile diffs never flicker), Chakra Petch SemiBold + Roboto Mono pairing, rounded countdown badge pill, etched markets divider, glowing capsule usage bars, diamond/check coding markers, and bottom-rim optical orb with upward bloom.
- **Adapted for live G2 hardware & real HUD Desk data**:
  - **Compact scale matching Vector Ledger and Rain Archive** (`14.5 px` clock, `5.5–5.6 px` headers/rail, `5.0–5.4 px` weather/markets/usage/lists, `>= 4.5 px` Rain Archive small-text floor, `12–13 px` list pitch for 12×12 CJK fallback glyphs) so full Demo messages and coding alerts fit without clipping.
  - **3-line messages in bottom-left** (concept showed 2): matches HUD Desk's 3-item Demo message list while keeping the bottom-left wing compact and well clear of the centre.
  - **Calm, low-amplitude static grain**: dominant `L1` smoked tint with sparse `L2` grain so text stays crisp at `>= 10` levels contrast.
  - **No animated shimmer/specular sweep**: static deterministic rendering ensures unchanged 288×144 tiles do not resend over BLE.

## Previews

- Local: `.local/hud-styles/scale/final-smoked-optics.png` (`576 × 288`, 16 levels) and `.local/hud-styles/scale/compare-smoked-optics-final.png` (4-up: Vector Ledger, Rain Archive, before, after).
- Shared review copies: `%OneDrive%\Documents Personal\HUD Desk exports\HUD track 2 builds\01-smoked-optics\` (`preview.png`, `compare-scale.png`, `compare-contrast.png`, `compare.png`).
