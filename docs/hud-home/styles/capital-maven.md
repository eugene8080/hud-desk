# HUD home style — Capital Maven (track 1)

Date: 2026-12-12
Module: `app/src/hud-home/styles/capital-maven.ts`
Id: `capital-maven` · Name: `Capital Maven` (proper name, not translated) · Track: `1`

## Overview

**Capital Maven** is a Track 1 variant of Vector Ledger designed from Eugene's 2026-12-12 mockup. It keeps Vector Ledger's crisp monochrome aviation-vector aesthetic, top bar (`time`, `modules`, `nyse`), and bottom arc (`spxarc`), while replacing the four index/exchange dials, lower-left ticker box, and lower-right change bar with a 24-hour global market-hours clock, a compact 6-row LLM usage bar stack, six stacked chamfered stock price boxes, and wide 6-row mirrored bottom lists. Zero glow on open glass (`style.post = undefined`), 100% clear `180 × 110` central sightline, and `91.8%` clear glass in Demo mode.

## What is drawn

1. **Top bar & bottom arc (Vector Ledger `drawHud`)**:
   - Hero clock (`time`, `time.clock`, Blex Mono), top module rail (`modules`, Roboto Mono, `1.25×`), exchange countdown (`nyse`, `market.open`), and bottom-centre Claude 5h arc (`spxarc`, `claude.5h`).
2. **Upper-left 24-hour stock market opening-hours clock (`mkt_clock`, `Upper left dial`, `market.open`)**:
   - Vector 24-hour dial (`cx = 62, cy = 87, R = 42`) with 24 radial hour ticks, cardinal numerals (`24`, `06`, `12`, `18`), subtle aviation crosshair, bright `L15` current local-time pointer hand with rim chevron, and 8 concentric trading-session arcs computed from `app/src/hud-home/exchanges.ts` (`ASX`, `TSE`, `HKEX`, `SSE`, `XETRA`, `LSE`, `NYSE`, `NASDAQ` — open sessions bright `L15`, closed sessions dim `L4` with vector end caps and real lunch breaks).
   - Aligned right-hand exchange legend (`x = 125..188`) listing all 8 exchanges in outer-to-inner ring order with `OPEN` or next-open countdown. Choosing another exchange in Settings includes it on the clock; swapping to a numeric field falls back to a crisp vector dial.
3. **Lower-left compact 6-row LLM usage bars (`use_1`..`use_6`, Settings `Lower left bars 1..6`)**:
   - Single-row compact meters (`x = 10..188`, `10 px` row pitch, `y = 146..196`): Blex Mono 400 label (`4.8 px` cap), 18-segment slanted vector bar with warning tick, and right-aligned value. Defaults: `claude.5h`, `claude.week`, `codex.week`, `cursor.plan`, `agy.gemini.5h`, `agy.gemini.week`.
4. **Right-side 6 stacked chamfered stock price boxes (`stk_1`..`stk_6`, Settings `Upper right box 1..6`)**:
   - Six compact chamfered Vector Ledger frames (`x = 456..566`, `23 px` tall, `29 px` pitch, `y = 29..197`) with top-notched ticker labels, bold `7.2 px` price readouts, and right-aligned `%` change. Defaults map cleanly to all six invented Demo securities (`FBKM US`, `CTSO HK`, `NWTR US`, `RLCD US`, `TLSP US`, `WWIM LN`) in Demo mode.
5. **Wide mirrored bottom lists (`msgs` & `coding`, Settings `Bottom left list | Bottom right list`)**:
   - `178 px` wide × `6` rows (`y = 208..285`, `11 px` pitch) in Rain Archive `Blex Mono 400` (`4.8 px` cap, open counters) with inline `CJK_12` bitmap fallback and emoji stripped.

## Previews

- Local: `.local/hud-styles/capital-maven/capital-maven-final.png`, `compare-4up-final.png` (`mockup | Vector Ledger now | Vector Ledger after | Capital Maven`), `all-seven-styles.png`.
- Shared review copies: `%OneDrive%\Documents Personal\HUD Desk exports\HUD track 2 builds\07-capital-maven\` and `all-seven-styles.png`.
