# HUD home style — Capital Maven (track 1)

Date: 2026-12-12 (Round 2)
Module: `app/src/hud-home/styles/capital-maven.ts`
Id: `capital-maven` · Name: `Capital Maven` (proper name, not translated) · Track: `1`

## Overview

**Capital Maven** is a compact Track 1 variant of Vector Ledger designed from Eugene's 2026-12-12 mockups and Market Sessions widget. It keeps Vector Ledger's crisp monochrome aviation-vector aesthetic, top module rail, and bottom arc (`spxarc`), while placing the digital clock in the top-left corner above a compact 24-hour global market-hours clock with a single open/next-open status line, a compact 6-row LLM usage bar stack, six narrow chamfered stock price boxes along the right edge, and wide 6-row mirrored bottom lists. Zero glow on open glass (`style.post = undefined`), 100% clear `180 × 110` central sightline, and `93.8%` clear glass in Demo mode.

## What is drawn

1. **Top bar & bottom arc (Vector Ledger `drawHud`)**:
   - Hero clock (`time`, `time.clock`, Blex Mono, `12.4 px` cap) tucked into the top-left corner (`x = 6..78`), compact top module rail (`modules`, Roboto Mono, `5.5 px` cap matching Smoked Optics's `5.6 px`, `w = 240 px` with proportional brackets and slanted ball), exchange countdown (`nyse`, `market.open`, `x = 522`), and bottom-centre Claude 5h arc (`spxarc`, `claude.5h`).
2. **Upper-left compact 24-hour market-hours clock + status line (`mkt_clock`, `Upper left dial`, `market.open`)**:
   - Compact vector 24-hour dial (`cx = 58, cy = 72, R = 36`) with 24 radial hour ticks, cardinal numerals (`24`, `06`, `12`, `18`), subtle aviation crosshair, bright `L15` current local-time pointer hand with rim chevron, and 8 concentric trading-session arcs computed from `app/src/hud-home/exchanges.ts` (`ASX`, `TSE`, `HKEX`, `SSE`, `XETRA`, `LSE`, `NYSE`, `NASDAQ` — open sessions bright `L15`, closed sessions dim `L4` with vector end caps and real lunch breaks).
   - Single concise status line directly below the dial (`y = 128`, Blex Mono 400, `4.8 px` cap): e.g. `Open: XETRA, LSE · NYSE opens 58m` when markets are open, or `All closed · Sydney opens 3h` when all sessions are closed. No per-exchange side list. Swapping to a numeric field in Settings falls back cleanly to a vector dial.
3. **Lower-left compact 6-row LLM usage bars (`use_1`..`use_6`, Settings `Lower left bars 1..6`)**:
   - Compact single-row meters (`x = 10..118`, `108 px` wide, `9 px` row pitch, `y = 144..189`): Blex Mono 400 label (`4.6 px` cap), 10-segment slanted vector bar with warning tick, and right-aligned value. Defaults: `claude.5h`, `claude.week`, `codex.week`, `cursor.plan`, `agy.gemini.5h`, `agy.gemini.week`.
4. **Right-side 6 narrow stacked chamfered stock price boxes (`stk_1`..`stk_6`, Settings `Upper right box 1..6`)**:
   - Six narrow chamfered Vector Ledger frames (`x = 496..566`, `70 px` wide × `23 px` tall, `29 px` pitch, `y = 29..197`) with top-notched ticker labels (`4.6 px`), readable prices (`5.4 px`), and right-aligned `%` change (`4.8 px`). Defaults map cleanly to all six invented Demo securities (`FBKM US`, `CTSO HK`, `NWTR US`, `RLCD US`, `TLSP US`, `WWIM LN`) in Demo mode.
5. **Wide mirrored bottom lists (`msgs` & `coding`, Settings `Bottom left list | Bottom right list`)**:
   - `178 px` wide × `6` rows (`y = 208..285`, `11 px` pitch) in Archival Index `Blex Mono 400` (`4.8 px` cap, open counters) with inline `CJK_12` bitmap fallback and emoji stripped.

## Previews

- Local: `.local/hud-styles/capital-maven-r2/capital-maven-r2.png`, `compare-r2.png` (`marks | after`), `compare-r2-states.png`, `all-seven-styles.png`.
- Shared review copies: `%OneDrive%\Documents Personal\HUD Desk exports\HUD track 2 builds\07-capital-maven\` (`preview.png`, `compare-r2.png`) and `all-seven-styles.png`.
