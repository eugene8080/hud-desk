# Prism Chassis (HUD home style — Track 2)

Date: 2026-12-11
Style ID: `prism-chassis`
Display name: `Prism Chassis` (proper name, not translated)
Module: `app/src/hud-home/styles/prism-chassis.ts`
Fonts & loader: `app/src/hud-home/styles/prism-chassis/`
Reference concept: `docs/hud-home/track-2.md` (section `### 04 — Prism Chassis`)
Concept art (outside repo): `%OneDrive%\Documents Personal\HUD Desk exports\HUD track 2 vis-dev\04-prism-chassis\`
Build previews (outside repo): `%OneDrive%\Documents Personal\HUD Desk exports\HUD track 2 builds\04-prism-chassis\` (`preview.png`, `compare.png`, `compare-perspective.png`)

## Overview

**Prism Chassis** is Track 2's rendered-3D chamfered-glass visor style for the Even Realities G2 (`576 × 288`, 4-bit / 16-level monochrome green). Seven asymmetric 45° chamfered glass blades frame an unobstructed central viewport (`260 × 140` keep-clear box measured 100% level-0 clear; exceeds the `180 × 110` hardware target).

## What is drawn

- **Seven milled-glass visor blades** (three horizontally mirrored left/right pairs plus a symmetrical bottom dock):
  - **Top-left visor blade**: Hero clock (`time.clock`), date (`date`), and weather row (`weather.temp`, `weather.cond`, `weather.humidity`).
  - **Top-right visor blade**: Luminous radial alert beacon pip, next meeting countdown + title (`meeting.in`, `meeting.title`), and exchange open countdown (`market.open`, default `NYSE`).
  - **Mid-left telemetry rack**: Notched shoulder-tab glass plate carrying five slanted 10-cell segmented LLM usage meters (`claude.5h`, `claude.week`, `codex.week`, `cursor.plan`, `agy.gemini.week`).
  - **Mid-right markets blade**: Exact mirror carrying two index move rows (`index.move` × 2) and a ticker price + % change row (`ticker.price` + `ticker.change`) separated by crisp horizontal ledger rules.
  - **Bottom-left messages drawer**: Angled chamfered drawer carrying up to 3 lines of newest messages (`feed.messages`).
  - **Bottom-right coding drawer**: Exact mirror carrying 2 lines of coding alerts (`feed.coding`) with faceted waiting diamonds (`◆`) and completion checkmarks (`✓`).
  - **Bottom-centre module dock**: Symmetrical hexagonal console holding the offered module codes (`modules`), a milled recessed horizontal slider channel with detent ticks, a top-rim specular glint tracking the active module, and a 6-facet crystal prism diamond cursor centered under `frame.rail.ball`.
- **Every element is driven by a standard complication slot** (`design-v2` shape using `readout`, `bar`, `list`, and `modules`), so `Settings > HUD home` can swap any field or parameter without changing the blade chassis.
- **Demo mode** reuses `demoDesign()` from `app/src/hud-home/hud-home.ts`, mapping real indices and tickers to invented Demo securities (`DEMO500`, `DEMOTECH`, `FBKM US`).
- **Missing data / offline bridge** follows `drawnDesign()` dimming: dimmed slots render at reduced levels (`<= 5`), empty meters leave all 10 slanted cells unlit, and missing values display dim `--`.

## Typography & CJK fallback

- **Chakra Petch SemiBold** (`HUDF-chakra`, subset `chakra.ttf`, 12.3 KB, SIL OFL 1.1) for hero clock (`19 px` cap), date, meeting header, and module dock labels. Falls back cleanly to the app's bundled `HUDF-robotomono`.
- **Chivo Mono** (`HUDF-chivo`, subset `chivo.ttf`, 21.9 KB, SIL OFL 1.1) for tabular metrics, usage labels, markets rows, weather, and message/coding feeds. Falls back cleanly to `HUDF-blexmono` / `HUDF-robotomono`.
- `app/src/hud-home/styles/prism-chassis/fonts-load.ts` exports `loadPrismChassisFonts()` using Vite `?inline` data URLs (no runtime network requests); `prism-chassis.ts` itself has zero runtime imports so Node VM harnesses need no extra stubs.
- **CJK & emoji**: ASCII runs draw smoothly with `ctx.fillText`; CJK characters draw inline from the app's bundled `CJK_12` bitmap table inside `frame.hud.FONTS` (scaled cleanly to match cap height, zero missing-glyph boxes); emoji and unsupported code points are dropped.

## 16-level palette & optical post-pass

Measured on the 16-level hardware-quantized Demo preview (`preview.png`, all 16 levels used):

- **L0 (`57.3%`)**: 100% of the `260 × 140` centre keep-clear window and inter-blade channels.
- **L1–4 (`36.7%`)**: Directional smoked-glass gradients (`L2.1` upper shoulder to `L0.65` lower interior), 45° diagonal micro-mesh etching, machined inner bevel walls, unlit slanted bar cells (`L3`), and recessed track floor.
- **L5–10 (`4.5%`)**: Directional outer bevel rims, corner mitre seams, markets hairline dividers, recessed track catch-light lip, inactive dock labels, and secondary metadata.
- **L11–15 (`1.5%`)**: Hero clock (`14:32`), active lit slanted cells, waiting diamond, specular blade shoulder glints, active module label, and faceted crystal prism cursor.
- **`post()` pass**: Applies localized high-threshold bloom strictly around the prism diamond cursor, top-right alert beacon, and upper blade corner glints—skipping `keepClear` pixels and never blurring body or list text (honouring the G2 legibility findings from v1.2).

## Concept elements kept vs adapted

- **Kept**: All 7 asymmetric 45° chamfered glass blades with notched mid-panel shoulder tabs, double-walled beveled rims, directional glass sheen, diagonal micro-mesh texture, specular corner glints, perspective-skewed text locked onto each angled blade plane (via 4× supersampled offscreen affine/projective warping in `app/src/hud-home/styles/text-warp.ts`, controlled by the per-style `Text perspective: Off / Subtle / Full` setting stored with style overrides, default `Full`), slanted 10-cell usage bars and markets dividers aligned to the blade perspective, glowing top-right alert pip, waiting diamond / done checkmark coding icons, recessed dock channel, and glowing faceted crystal prism cursor.
- **Adapted for `576 × 288` G2 legibility**:
  - **8 px post-warp cap-height guard**: headline runs `>= 8 px` after warping (`14:32` clock, `FRI 11 DEC` date) render at full projective blade skew + gentle vertical foreshortening in `Full` mode, while smaller `< 8 px` values (weather, usage labels, markets, messages, coding) automatically cap at `Subtle` perspective so fine glyphs stay crisp; setting `Text perspective` to `Off` draws strictly horizontal text everywhere.
  - **Slightly wider inner drawers** (110 px text width vs ~85 px in the concept) so real live messages (3 lines), CJK text, and full Demo tickers (`DEMO500`, `DEMOTECH`, `FBKM 131.40 +2.07%`) fit legibly without excessive clipping while preserving `260 × 140` 100% clear centre glass.
  - **Compact `..` truncation** in Chivo Mono feeds (Chivo's `U+2026` ellipsis renders as a low bar at ~5 px cap height) with preserved spacing between truncated sender/workspace heads and bodies.
