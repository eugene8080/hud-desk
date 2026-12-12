# Veil Meridian (HUD home — Track 2, concept 03)

Date: 2026-12-11

Standalone procedural renderer (`app/src/hud-home/styles/veil-meridian.ts`) implementing concept `03 — Veil Meridian` from [track-2.md](../track-2.md) on the `576 × 288`, 16-level monochrome green G2 canvas.

## What is drawn

- **Curved optical aperture**: four opposing anti-aliased, width- and level-tapered arcs frame a wide unobstructed oval sightline without rectangular boxes:
  - two symmetric **top canopy arcs** cradling the centred apex clock (`x = 62..252` and `324..514`, sweeping smoothly from `y = 9` to `y = 28`), with a faint inner sheen;
  - two symmetric **left and right crescent arcs** (`y = 32..256`, bowing outward to `x = 28` and `x = 548` at `y = 144`);
  - one upward-bowing **bottom meridian arc** (`x = 92..484`, peaking at `y = 264` at `x = 288`).
- **Apex & top canopy**: centred compact hero clock (`time.clock`, `13.5 px` cap) and uppercase date (`date`, `4.8 px` cap) at the top apex; left canopy wing shows weather (`weather.temp · weather.cond · weather.humidity`, `5.0 px`) right-aligned above the left arc; right canopy wing shows next meeting countdown and title (`meeting.in · meeting.title`, `5.0 px`, prefixed with `NEXT ` when `meeting.in` is active) left-aligned above the right arc.
- **Left crescent**: five borderless compact usage bars (`claude.5h`, `claude.week`, `codex.week`, `cursor.plan`, `agy.gemini.week`; flat unwarped `4.8 px` Blex Mono 400, `14 px` pitch, `72 px` horizontal bars) above up to three dot-marked rolling messages (`feed.messages`, flat `4.8 px` Blex Mono 400, `11.5 px` pitch; fits full Demo sentences without clipping). Every text run sits on pure `L0` black via a `HALO_RADIUS = 2` px clearance inside the Bayer crescent wash.
- **Right crescent**: four borderless Markets glance rows (`market.open` for `NYSE` at `5.0 px`, two `index.move` rows and paired `ticker.price` + `ticker.change` at `4.8 px`, `15 px` pitch, flat unwarped Blex Mono 400) separated by whisper-thin `L2` horizontal hairlines, stacked above two coding notification lines (`feed.coding`, flat `4.8 px` Blex Mono 400, `12 px` pitch, filled diamond `◆` for waiting and checkmark `✓` for finished).
- **Bottom meridian rail**: compact module codes (`modules`, `5.8 px` cap, `6.2 px` selected, `184 px` span — matching Vector Ledger and Rain Archive's compact scale) follow the gentle upward curve of the bottom meridian arc. A compact **luminous pearl orb** (`r = 3.2 px`) rides directly on the arc beneath `frame.rail.ball`, surrounded by a small, faint **pattern-faded halo** (`<= 5 px` past the pearl edge, single fixed low ink level `L3` matching the clock bloom, fading via `fine-text.ts`'s shared 8×8 Bayer `dither(k)` in absolute screen coordinates from `1/2 → 5/16 → 1/4 → 1/8 → 1/16 → 0`).
- **Perspective text (`Text perspective: Off / Subtle / Full`, default `Full`)**: shared 4× supersampled offscreen warping (`app/src/hud-home/styles/text-warp.ts`) curves runs at or above `VEIL_MIN_WARP_CAP = 5.8 px` (the bottom meridian rail) across `Off / Subtle / Full`, while keeping small text (`4.8–5.0 px` canopy, usage bars, markets, and feeds) strictly horizontal and unwarped (matching Rain Archive's single-pass `Blex Mono 400` readability recipe so thin 1px stems and lowercase counters stay sharp on G2). Stored per style in overrides (`_perspective`), localized in all nine languages.
- **Swappable standard complications**: every visible element is bound to a standard catalogue slot (`readout`, `bar`, `list`, `modules`) in `VEIL_MERIDIAN_DESIGN` (design-v2 shape, passes `validateDesign()`). Overriding any slot in Settings > HUD home swaps its field/params while preserving the aperture geometry; Demo mode maps indices and tickers via `demoDesign()` to invented securities (`DEMO500`, `DEMOTECH`, `FBKM US`). Missing or offline bridge data dims via `drawnDesign()`.

## Fonts & CJK fallback

- **Display (`HUDF-chakra`, Chakra Petch SemiBold)**: apex clock (`cap 13.5`), date (`cap 4.8`), top canopy weather/meeting metadata (`cap 5.0`), and bottom meridian module rail (`cap 5.8–6.2`). Subset TrueType file and SIL OFL 1.1 text are bundled under `app/src/hud-home/fonts/` (`chakra.ttf`, `chakra-OFL.txt`), with exact metrics in `veil-meridian/font.ts` and a WebView loader in `veil-meridian/font-load.ts`. Falls back to `HUDF-robotomono` if not yet registered.
- **Tabular data & feeds (`HUDF-blexmono`, IBM Plex Mono subset)**: usage bars, markets rows, messages, and coding alerts (`cap 4.8`, exchange header `cap 5.0`), rendered with a single crisp `fillText` pass at `L15` over pure `L0` black (`HALO_RADIUS = 2` px dark halo inside the Bayer crescent wash, matching Rain Archive's readability recipe).
- **CJK & emoji**: characters outside the ASCII outline subsets are looked up in the app's bundled pixel table (`frame.hud.FONTS`, carrying the shared 12×12 `CJK_12` table) and rasterised cleanly via `fillRect` runs. Characters absent from both tables (emoji, variation selectors, rare symbols) are dropped rather than drawn as missing-glyph boxes.

## 16-level brightness budget

Measured on the `576 × 288` Demo preview (`preview.png`, quantized strictly to `(0, level * 17, 0)`):

| Band | Levels | Measured share (build) | Concept target (`03-veil-meridian`) | Role |
| --- | --- | --- | --- | --- |
| Clear glass | `L0` | `92.0%` (`100%` clear in `192 × 120` centre) | `80.3%` (`100%` clear centre) | Open central sightline, outer corners, and `2 px` dark halo behind every text run |
| Atmospheric wash | `L1–4` | `6.1%` | `17.5%` | Unified 8×8 Bayer pattern fade (`fine-text.ts` `dither(k)` in absolute screen coordinates at fixed `L3` ink) across crescent washes (`1/2 → 1/32 → 0` over `~142 px`), clock glow (`r = 3`, `1/2 → 1/16 → 0`), and bottom orb halo (`<= 5 px`, `1/2 → 1/16 → 0`), plus dim bar tracks and market dividers |
| Structure & secondary | `L5–10` | `1.1%` | `1.9%` | Tapered canopy/crescent/meridian arcs and smooth anti-aliased glyph edges |
| Focal data & peak | `L11–15` | `0.8%` | `0.3%` | Hero clock (`L15`), crisp single-pass flat `Blex Mono 400` metrics and feeds on pure `L0` black, lit usage bar fills, active module label (`L15`), and pearl core (`L14–15`) |

All 16 grey levels (`0..15`) are used. `post()` explicitly masks the `keepClear` centre box so mist and bloom never light a single central pixel.

## Concept elements kept vs adapted

- **Kept**: all four opposing tapered veil arcs, curved canopy/meridian/crescent perspective text (via 4× supersampled offscreen warping with `Off / Subtle / Full` control), feathered `L1–2` elliptical crescent mist pockets, borderless cluster layout, subtle parallel market hairlines, luminous pearl bead riding the upward-curved bottom meridian rail with upward bloom, Chakra Petch SemiBold + IBM Plex Mono pairing, and ~78–80% clear-glass feel with a 100% clear central aperture.
- **Adapted (compact scale, unified Bayer pattern fade & Rain Archive readability recipe, `2026-12-12`)**:
  - Switched **all three glows** (side crescent washes, `r = 3` clock glow, and `<= 5 px` bottom orb halo) to **B: 8×8 Bayer pattern fade** reusing `fine-text.ts`'s `dither(k)` in absolute screen coordinates at fixed `L3` ink (`1/2 → 1/16` / `1/32 → 0`), lifting clear glass to `92.0%`.
  - Fixed small-text legibility after measuring Veil Meridian (`1.0.284`) against Rain Archive: removed perspective warp below `VEIL_MIN_WARP_CAP = 5.8 px`, removed 4× `fillText` overpainting (restoring Rain Archive's single crisp `Blex Mono 400` pass at `4.8 px` / `L15`), and added a `HALO_RADIUS = 2` px pure-black (`L0`) clearance around every text run so Bayer wash dots never touch letters (`maxFill = 0` everywhere, `0` clipped Demo lines). The bottom meridian rail (`5.8–6.2 px`) retains curved `Off / Subtle / Full` perspective.
- **Adapted (column clarity & CJK spacing)**: right-side markets and coding alerts share a clean vertical left anchor (`x = 420`) inside the right Bayer veil so multi-character Demo symbols (`DEMO500`, `DEMOTECH`, `FBKM US`) stay aligned and full Demo sentences fit without clipping; message list line step is `11.5 px` (`12 px` coding) so CJK fallback glyphs stay legible.
- **Dropped**: static baked textures (replaced by pure deterministic canvas curves, 4× supersampled rail warps, and `post()` 8×8 Bayer pattern fades so every slot updates live and swaps cleanly).

## Previews

- Local build output (gitignored): `.local/hud-styles/veil-meridian/preview.png`, `compare.png`, `compare-scale.png`, `compare-r2.png` (`1.0.284` vs Round 2 with 2× zoom), `compare-perspective.png` (`Off | Subtle | Full`), `ab-pattern-full.png`, `ab-pattern-zoom.png`, `ab-readability-2x.png`, `ab-readability-4x.png`
- Review exports: `%OneDrive%\Documents Personal\HUD Desk exports\HUD track 2 builds\03-veil-meridian\preview.png`, `compare.png`, `compare-scale.png`, `compare-r2.png`, `compare-perspective.png`, `ab-readability-2x.png`, `ab-readability-4x.png`, and `..\all-styles-combined.png`
