# Prism Chassis (HUD home style — Track 2)

Date: 2026-12-12
Style ID: `prism-chassis`
Display name: `Prism Chassis` (proper name, not translated)
Module: `app/src/hud-home/styles/prism-chassis.ts`
Fonts & loader: `app/src/hud-home/styles/prism-chassis/`
Reference concept: `docs/hud-home/track-2.md` (section `### 04 — Prism Chassis`)
Concept art (outside repo): `%OneDrive%\Documents Personal\HUD Desk exports\HUD track 2 vis-dev\04-prism-chassis\`
Build previews (outside repo): `%OneDrive%\Documents Personal\HUD Desk exports\HUD track 2 builds\04-prism-chassis\` (`preview.png`, `compare.png`, `compare-scale.png`, `compare-perspective.png`, `compare-r2.png`, `compare-r3.png`, `zoom-perspective-check.png`)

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

- **Chakra Petch SemiBold** (`HUDF-chakra`, subset `chakra.ttf`, 12.3 KB, SIL OFL 1.1) for display numerals and headers: hero clock (`13.5 px` cap), date (`5.2 px`), meeting header (`5.2 px`), and slim bottom module dock labels (`5.0 px`, `174 px` span). Falls back cleanly to the app's bundled `HUDF-robotomono`.
- **IBM Plex Mono Regular (`HUDF-blexmono`, `400` weight, `4.65–4.8 px` cap)** for all small tabular text: weather (`4.8 px`), exchange countdown (`4.8 px`), usage labels (`4.8 px`), markets rows (`4.8 px`), and message/coding feeds (`4.65 px`). Under `Text perspective` `Subtle` (`52%`) and `Full` (`100%`), EVERY element on the six angled blades renders at `4×` supersampling onto its exact vanishing-point blade plane via `app/src/hud-home/styles/text-warp.ts` (smooth 16-level optical AA curve, strictly vertical stems `skewX = 0`, post-warp `cap >= 4.5 px` everywhere); `Off` draws strictly horizontal text, bars, and dividers.
- `app/src/hud-home/styles/prism-chassis/fonts-load.ts` exports `loadPrismChassisFonts()` using Vite `?inline` data URLs (no runtime network requests); `prism-chassis.ts` itself has zero runtime imports so Node VM harnesses need no extra stubs.
- **CJK & emoji**: ASCII runs draw smoothly with a single `ctx.fillText` pass (either direct in `Off` or `4×` supersampled warped in `Subtle`/`Full`); CJK characters draw inline from the app's bundled `CJK_12` bitmap table inside `frame.hud.FONTS` (scaled cleanly to match cap height, zero missing-glyph boxes); emoji and unsupported code points are dropped.

## 16-level palette & optical post-pass

Measured on the 16-level hardware-quantized Demo preview (`preview.png`, all 16 levels used; `maxFill = 1`, `0` clipped Demo strings, `minContrast = 8` on Off and `8.5–12` across warped runs in Subtle/Full):

- **L0 (`68.3%`)**: 100% of the `280 × 152` centre keep-clear window and wide inter-blade channels.
- **L1–4 (`26.5%`)**: Dark directional smoked-glass blade fills (`L1.15–1.25` upper shoulder to `L0.35` lower interior so local fill behind every text run stays `<= L1`), 45° diagonal micro-mesh etching, sleek `2.4 px` machined inner bevel walls, unlit slanted bar cells (`L3`), and recessed track floor.
- **L5–10 (`3.4%`)**: Directional outer bevel rims, corner mitre seams, converging markets hairline dividers, and recessed track catch-light lip.
- **L11–15 (`1.8%`)**: Hero clock (`14:32`), crisp supersampled blade-plane labels, values and feeds (`L15`), active lit slanted cells, waiting diamond, specular blade shoulder glints, module dock tabs (`L15` active + underline + rim glint, `L14` inactive), and faceted crystal prism cursor (`5.6 × 5.0 px`).
- **`post()` pass**: Applies localized high-threshold bloom strictly around the prism diamond cursor (`y = 261`), top-right alert beacon (`409, 31`), and upper blade corner glints—skipping `keepClear` pixels and never blurring body or list text (honouring the G2 legibility findings from v1.2).

## Perspective geometry & concept elements kept vs adapted

- **2-point cockpit perspective (matching concept art `04-prism-chassis/g2-source-raw.png`)**:
  - **Eye-level horizon**: `PRISM_HORIZON_Y = 144` (exact vertical midpoint of `576 × 288`).
  - **Two symmetric vanishing points** on the horizon: left wing blades (`BLADE_TL`, `BLADE_ML`, `BLADE_BL`) converge rightward toward `(PRISM_VP_L_X = 1450, 144)`; right wing blades (`BLADE_TR`, `BLADE_MR`, `BLADE_BR`) mirror symmetrically toward `(PRISM_VP_R_X = -874, 144)`. Vertical stems and blade edges stay strictly vertical (`skewX = 0`).
  - **Unified line convergence**: top blades tilt down toward centre (`±0.08–0.09`); mid-left LLM usage labels + 10-cell gauges and mid-right market rows + horizontal separator lines fan symmetrically across the `y = 144` horizon (`+0.039` at top down to `-0.026` at bottom on the left, exact mirror on the right); bottom drawers tilt upward toward centre (`±0.07–0.09`).
  - **Shorter, horizon-aligned bottom module dock (`27 px` tall, `y = 241..268`, down from `38 px`)**: faces straight forward (`slope = 0`) with its bottom edge at `y = 268` aligned dead flush with the recessed inner bottom corners of both `BLADE_BL` (`[160, 268]`) and `BLADE_BR` (`[416, 268]`), forming one continuous wrap-around 3D cockpit floor line across the bottom of the screen.
- **Adapted for `576 × 288` compact scale & G2 legibility (`2026-12-12`, Round 3)**:
  - **Full-plane perspective with smooth 16-level optical AA (`app/src/hud-home/styles/text-warp.ts`)**: replaced the harsh binary `[0.14..0.52]` S-curve with a smooth power-lifted 16-level AA transfer (`raw <= 0.06 -> 0`, else `((raw - 0.06) / 0.54)^0.78`) and paired it with single-pass `4×` supersampled `Blex Mono 400` (`4.65–4.8 px`, gentle foreshortening keeping post-warp `cap >= 4.5 px` everywhere). Under `Subtle` and `Full`, EVERY blade element (clock, date, weather, meeting, exchange, LLM labels & gauges, tickers & dividers, messages & coding drawers) renders in true cockpit perspective with open counters and zero clipped Demo lines; `Off` draws everything flat.
  - **Unclipped Demo drawers (`140 px` inner width)**: full Demo messages (`Alex: Still on for lunch tomorrow?`, `Priya: Sent the deck, see page 4`, `Ops: Build 412 passed`), coding alerts, and `NEXT 28M · DESIGN REVIEW` fit cleanly inside the chamfered blades across `Off`, `Subtle`, and `Full` with zero clipping.
