# Prism Chassis (HUD home style — Track 2)

Date: 2026-12-12
Style ID: `prism-chassis`
Display name: `Prism Chassis` (proper name, not translated)
Module: `app/src/hud-home/styles/prism-chassis.ts`
Fonts & loader: `app/src/hud-home/styles/prism-chassis/`
Reference concept: `docs/hud-home/track-2.md` (section `### 04 — Prism Chassis`)
Concept art (outside repo): `%OneDrive%\Documents Personal\HUD Desk exports\HUD track 2 vis-dev\04-prism-chassis\`
Build previews (outside repo): `%OneDrive%\Documents Personal\HUD Desk exports\HUD track 2 builds\04-prism-chassis\` (`preview.png`, `compare-r5.png`, `compare-r6.png`, `compare-perspective.png`)

## Overview

**Prism Chassis** is Track 2's rendered-3D chamfered-glass visor style for the Even Realities G2 (`576 × 288`, 4-bit / 16-level monochrome green). Seven compact, asymmetric 45° chamfered glass blades hug the perimeter around an unobstructed `280 × 152` central viewport (`100%` level-0 clear, matching Vector Ledger's `286 × 164` sightline and well above the `180 × 110` hardware target).

## What is drawn

- **Seven milled-glass visor blades** (three horizontally mirrored left/right pairs plus a symmetrical bottom dock):
  - **Top-left visor blade**: Hero clock (`time.clock`), date (`date`), and weather row (`weather.temp`, `weather.cond`, `weather.humidity`).
  - **Top-right visor blade**: Luminous radial alert beacon pip, next meeting countdown + title (`meeting.in`, `meeting.title`), and exchange open countdown (`market.open`, default `NYSE`).
  - **Mid-left telemetry rack**: Notched shoulder-tab glass plate carrying five slanted 10-cell segmented LLM usage meters (`claude.5h`, `claude.week`, `codex.week`, `cursor.plan`, `agy.gemini.week`).
  - **Mid-right markets blade**: Exact mirror of the 5 left bars carrying **5 rows** (`mr1..mr5`, Settings group **`Middle right box`**) of the combined `ticker.quote` (`Price and change (%)`) field—each row one slot showing its ticker, price, and % change separated by 4 converging perspective hairline dividers. Defaults to 5 watchlist securities (`NVDA`, `0700.HK`, `AAPL`, `MSFT`, `AMZN`) mapped to 5 invented Demo securities (`FBKM US`, `CTSO HK`, `NWTR US`, `RLCD US`, `TLSP US`) in Demo mode; saved overrides for removed legacy split slots (`ix1`, `ix2`, `tk1`, `tk2`) drop quietly.
  - **Bottom-left messages drawer**: Angled chamfered drawer carrying up to 3 lines of newest messages (`feed.messages`).
  - **Bottom-right coding drawer**: Exact mirror carrying 2 lines of newest coding messages (`feed.codingMessages` default; swapping to `feed.coding` renders faceted waiting diamonds `◆` and completion checkmarks `✓`).
  - **Bottom-centre module dock**: Symmetrical hexagonal console holding the offered module codes (`modules`), a milled recessed horizontal slider channel with detent ticks, a top-rim specular glint tracking the active module, and a 6-facet crystal prism diamond cursor centered under `frame.rail.ball`.
- **Every element is driven by a standard complication slot** (`design-v2` shape using `readout`, `bar`, `list`, and `modules`), so `Settings > HUD home` can swap any field or parameter without changing the blade chassis.
- **Demo mode** reuses `demoDesign()` from `app/src/hud-home/hud-home.ts`, mapping real indices and tickers to invented Demo securities (`DEMO500`, `DEMOTECH`, `FBKM US`).
- **Missing data / offline bridge** follows `drawnDesign()` dimming: dimmed slots render at reduced levels (`<= 5`), empty meters leave all 10 slanted cells unlit, and missing values display dim `--`.

## Typography & CJK fallback

- **Chakra Petch SemiBold** (`HUDF-chakra`, subset `chakra.ttf`, 12.3 KB, SIL OFL 1.1) for display numerals and headers: hero clock (`13.5 px` cap), date (`5.2 px`), meeting header (`5.2 px`), and slim bottom module dock labels (`5.0 px`, `174 px` span). Falls back cleanly to the app's bundled `HUDF-robotomono`.
- **Chivo Mono (`HUDF-chivo`, `550–600` weight, `4.72–4.9 px` base cap)** for all small tabular text: weather (`4.9 px`), exchange countdown (`4.9 px`), usage labels (`4.9 px`), markets rows (`4.9 px`), and message/coding feeds (`4.72 px`, single continuous run when head & body share brightness). Every run renders at `4×` supersampling onto its exact vanishing-point blade plane via `app/src/hud-home/styles/text-warp.ts` (smooth 16-level optical AA curve, strictly vertical stems `skewX = 0`, post-projection `cap >= 4.52 px` everywhere, `minContrast >= 10` over the flat `L1` fill across `Off`, `Subtle`, and `Full`).
- `app/src/hud-home/styles/prism-chassis/fonts-load.ts` exports `loadPrismChassisFonts()` using Vite `?inline` data URLs (no runtime network requests); `prism-chassis.ts` itself has zero runtime imports so Node VM harnesses need no extra stubs.
- **CJK & emoji**: ASCII runs draw smoothly with a single `ctx.fillText` pass (either direct in `Off` or `4×` supersampled warped in `Subtle`/`Full`); CJK characters draw inline from the app's bundled `CJK_12` bitmap table inside `frame.hud.FONTS` (scaled cleanly to match cap height, zero missing-glyph boxes); emoji and unsupported code points are dropped.

## 16-level palette & optical post-pass

Measured on the 16-level hardware-quantized Demo preview (`preview.png`, all 16 levels used; `maxFill = 1`, `0` clipped Demo strings, **`minContrast = 10`** across every run in `Off`, `Subtle`, and `Full`):

- **L0 (`67.3%`)**: 100% of the `280 × 152` centre keep-clear window and wide inter-blade channels (`61.1%` in flat `Off`, `64.5%` in `Subtle`, `67.3%` in `Full`).
- **L1–4 (`27.5%`)**: **Flat uniform `L1` panel fills** across all 7 blades (`PRISM_PANEL_FILL_LEVEL = 1`, matching Smoked Optics' measured `L1` interior fill — zero gradient, fade, or diagonal mesh inside any panel), sleek projected machined inner bevel walls, unlit foreshortened bar cells (`L3`), and flat `L1` recessed track floor.
- **L5–10 (`3.3%`)**: Directional outer bevel rims, corner mitre seams, converging markets hairline dividers, and recessed track catch-light lip.
- **L11–15 (`1.9%`)**: Hero clock (`14:32`), crisp `4×` supersampled homography-projected labels, values and feeds (`L15`, `ink >= 11` over `L1` fill -> `contrast >= 10`), active lit foreshortened cells, waiting diamond, specular blade shoulder glints, module dock tabs (`L15` active + underline + rim glint, `L14` inactive), and faceted crystal prism cursor (`5.4 × 4.8 px`).
- **`post()` pass**: Applies localized high-threshold bloom strictly around the prism diamond cursor and projected top-right alert beacon—skipping `keepClear` pixels and never blurring body text or flat `L1` panel interiors.

## True 3D planar homography & concept elements kept vs adapted

- **Exact `PGL(3)` 2-point cockpit perspective (derived from concept art `04-prism-chassis/g2-source-raw.png`)**:
  - **Concept art measurements**: `g2-source-raw.png` blades converge toward eye-level vanishing points around `(1046..1403, 144)` with near/far height ratios of `~1.10–1.18×`.
  - **Unified planar homography (`createPlaneHomography` / `homographyTextWarp` in `app/src/hud-home/styles/text-warp.ts`)**: eye-level horizon at `PRISM_HORIZON_Y = 144`, focal distance `PRISM_FOCAL_D = 980` from outer near edges `x = 14 / 562`, placing symmetric vanishing points at **`VP_L = (994, 144)`** and **`VP_R = (-418, 144)`**.
  - **Single transform for geometry AND contents**: every side blade (`LOCAL_BLADE_TL`, `LOCAL_BLADE_ML`, `LOCAL_BLADE_BL`) is defined as a flat local chamfered rectangle in `(uInward, yWorld)` and projected through the EXACT same `PlaneHomography` — outer polygon, chamfers, inset bevel walls, diagonal micro-mesh, all 50 slanted LLM gauge cells, all 3 market separator lines, alert icons, and every text run all converge strictly to `VP_L` / `VP_R` with projective foreshortening (`1.18×` TL/TR, `1.10×` ML/MR, `1.16×` BL/BR; near edge visibly taller than far edge; text and cells shrink naturally toward the far inner edge).
  - **Off / Subtle / Full & flush dock alignment**: `Off` (`invD = 0`) draws flat orthogonal chamfered rectangles with the `26 px` dock bottom flush at `y = 282`; `Subtle` (`52%`) projects converging trapezoids with dock flush at `y = 272`; `Full` (`100%`) projects full converging trapezoids with dock bottom flush at `y = 263` meeting the inner bottom corners of `BLADE_BL` and `BLADE_BR`.
- **5-row Right middle prism & combined `Price and change (%)` field (`2026-12-12`, Round 6)**:
  - Added the combined `ticker.quote` (`Price and change (%)`) field to the HUD catalog (available to every `readout` slot across all styles, with one field picker + ticker picker, live quote fetching via `designMarkets()`, Demo mapping via `demoDesign()`, missing-data dimming, and labels in all nine languages).
  - Replaced the old split right-middle slots (`ix1`, `ix2`, `tk1`, `tk2`) with 5 single-slot rows (`mr1..mr5`, `y = 92, 115, 138, 161, 184`, `23 px` pitch mirroring `u1..u5`, separated by 4 converging perspective dividers). Named Prism Chassis' Settings groups after the 6 visible boxes (`Upper left box`, `Upper right box`, `Middle left box`, `Middle right box`, `Lower left box`, `Lower right box`, plus `Module bar`) and applied the same visible-element grouping rule (no overlapping `Top`/`Upper` or `Lower`/`Bottom` headings) across all seven styles in all nine languages. Saved overrides for removed slots drop quietly; flat `L1` fills, `PGL(3)` perspective, `0` clipped Demo lines, and `minContrast >= 10` hold across `Off`, `Subtle`, and `Full`.
- **Flat uniform `L1` panel fills & `>= 10` contrast (`2026-12-12`, Round 5)**:
  - Removed interior panel gradients, vertical fades, diagonal micro-mesh etching, and upper-corner bloom haze inside all 7 panels; every panel interior now fills at one flat uniform `PRISM_PANEL_FILL_LEVEL = 1` (matching Smoked Optics' measured `L1` interior fill) while preserving all machined 3D bevel outlines, specular rims, and `PGL(3)` vanishing-point perspective.
  - Switched tabular body copy to `Chivo Mono 550–600` and routed flat `Off` and dock labels through the same `4×` supersampled optical AA pass, raising minimum contrast from `8` to **`>= 10`** (`ink >= 11` over `fill = 1`) on every run in `Off`, `Subtle`, and `Full` with `0` clipped Demo lines.
- **Small-text floor after projection (`2026-12-12`, Round 4)**:
  - `capForFarFloor(baseCap, hom, farU)` scales each run's local cap height so the **projected cap height at the FAR inner edge stays strictly `>= 4.52 px`** (`>= 4.5 px` floor) in `Off`, `Subtle`, and `Full`, while `4×` supersampled `Blex Mono 400` with smooth 16-level optical AA keeps lowercase counters open and `0` Demo lines clipped across all three modes.
