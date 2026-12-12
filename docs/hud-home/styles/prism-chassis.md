# Prism Chassis (HUD home style — Track 2)

Date: 2026-12-12
Style ID: `prism-chassis`
Display name: `Prism Chassis` (proper name, not translated)
Module: `app/src/hud-home/styles/prism-chassis.ts`
Fonts & loader: `app/src/hud-home/styles/prism-chassis/`
Reference concept: `docs/hud-home/track-2.md` (section `### 04 — Prism Chassis`)
Concept art (outside repo): `%OneDrive%\Documents Personal\HUD Desk exports\HUD track 2 vis-dev\04-prism-chassis\`
Build previews (outside repo): `%OneDrive%\Documents Personal\HUD Desk exports\HUD track 2 builds\04-prism-chassis\` (`preview.png`, `compare.png`, `compare-scale.png`, `compare-perspective.png`, `compare-r2.png`)

## Overview

**Prism Chassis** is Track 2's rendered-3D chamfered-glass visor style for the Even Realities G2 (`576 × 288`, 4-bit / 16-level monochrome green). Seven compact, asymmetric 45° chamfered glass blades hug the perimeter around an unobstructed `280 × 152` central viewport (`100%` level-0 clear, matching Vector Ledger's `286 × 164` sightline and well above the `180 × 110` hardware target).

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

- **Chakra Petch SemiBold** (`HUDF-chakra`, subset `chakra.ttf`, 12.3 KB, SIL OFL 1.1) for display numerals and headers: hero clock (`13.5 px` cap, warped to the top-left blade plane in `Subtle`/`Full` perspective modes), date (`5.2 px`), meeting header (`5.2 px`), and module dock labels (`5.2 px`, `174 px` span) drawn flat. Falls back cleanly to the app's bundled `HUDF-robotomono`.
- **IBM Plex Mono Regular (`HUDF-blexmono`, `400` weight, `4.6 px` cap)** for all small tabular text: weather, exchange countdown, usage labels, markets rows, and message/coding feeds. Matches the Rain Archive small-text floor (single crisp `fillText` pass at `L15`, strictly unwarped below `PRISM_MIN_WARP_CAP = 6.0`, over `<= L1` dark glass) so lowercase counters stay open and sharp on G2.
- `app/src/hud-home/styles/prism-chassis/fonts-load.ts` exports `loadPrismChassisFonts()` using Vite `?inline` data URLs (no runtime network requests); `prism-chassis.ts` itself has zero runtime imports so Node VM harnesses need no extra stubs.
- **CJK & emoji**: ASCII runs draw smoothly with a single `ctx.fillText` pass; CJK characters draw inline from the app's bundled `CJK_12` bitmap table inside `frame.hud.FONTS` (scaled cleanly to match cap height, zero missing-glyph boxes); emoji and unsupported code points are dropped.

## 16-level palette & optical post-pass

Measured on the 16-level hardware-quantized Demo preview (`preview.png`, all 16 levels used; every text run achieves `>= 8` contrast over `<= L1` local blade fills via `tests/hud-contrast.mjs`, brighter than Rain Archive's `5–7` floor with open counters):

- **L0 (`69.6%`)**: 100% of the `280 × 152` centre keep-clear window and wide inter-blade channels (up from `68.0%` in `1.0.284` and `57.3%` before the compact rescale).
- **L1–4 (`25.4%`)**: Dark directional smoked-glass blade fills (`L1.15–1.25` upper shoulder to `L0.35` lower interior so local fill behind every text run stays `<= L1`), 45° diagonal micro-mesh etching, sleek `2.4 px` machined inner bevel walls, unlit slanted bar cells (`L3`), and recessed track floor.
- **L5–10 (`3.3%`)**: Directional outer bevel rims, corner mitre seams, markets hairline dividers, and recessed track catch-light lip.
- **L11–15 (`1.7%`)**: Hero clock (`14:32`), crisp single-pass labels, values and feeds (`L15`), active lit slanted cells, waiting diamond, specular blade shoulder glints, module dock tabs (`L15` active + underline + rim glint, `L14` inactive), and faceted crystal prism cursor (`6.8 × 6.2 px`).
- **`post()` pass**: Applies localized high-threshold bloom strictly around the prism diamond cursor, top-right alert beacon, and upper blade corner glints—skipping `keepClear` pixels and never blurring body or list text (honouring the G2 legibility findings from v1.2).

## Concept elements kept vs adapted

- **Kept**: All 7 asymmetric 45° chamfered glass blades with notched mid-panel shoulder tabs, double-walled beveled rims, directional glass sheen, diagonal micro-mesh texture, specular corner glints, hero `13.5 px` Chakra Petch clock locked onto the top-left blade plane (via 4× supersampled offscreen projective warping in `app/src/hud-home/styles/text-warp.ts`, controlled by `Text perspective: Off / Subtle / Full`, default `Full`), slanted 10-cell usage bars and horizontal markets dividers, glowing top-right alert pip, waiting diamond / done checkmark coding icons, recessed dock channel, and glowing faceted crystal prism cursor.
- **Adapted for `576 × 288` compact scale & G2 legibility (`2026-12-12`)**:
  - **Compact scale matching Vector Ledger / Rain Archive**: shrunk all 7 blades and typography (`19 → 13.5 px` clock, `8.2 → 5.2 px` date, `7.0 → 5.2 px` meeting, `6.4 → 5.2 px` dock rail over `174 px`, `5.1–6.0 → 4.6 px` bars/markets/weather/feeds), lifting clear glass to `69.6%` and expanding `keepClear` to `280 × 152`.
  - **Rain Archive small-text floor & `6.0 px` warp floor (`PRISM_MIN_WARP_CAP = 6.0`)**: switched all small text (`weather`, `exchange`, `usage bars`, `markets`, `messages`, `coding`) from perspective-warped 2×-overpainted Chivo Mono `500` (`4.5 px`) to unwarped, single-pass `Blex Mono 400` at `4.6 px` cap (`L15` on `<= L1` glass) with zero horizontal row skew, matching Rain Archive's legibility on real G2 while keeping the `13.5 px` Chakra clock's angled blade warp across `Off / Subtle / Full` and flat `5.2 px` Chakra headers/dock.
  - **Unclipped Demo drawers (`136 px` inner width, `11 px / 13 px` line pitch)**: full Demo messages (`Alex: Still on for lunch tomorrow?`, `Priya: Sent the deck, see page 4`, `Ops: Build 412 passed`), coding alerts, and `NEXT 28M · DESIGN REVIEW` fit cleanly inside the compact chamfered blades with zero clipping.
  - **Compact `..` truncation** for overlong feed strings with preserved spacing between truncated sender/workspace heads and bodies.
