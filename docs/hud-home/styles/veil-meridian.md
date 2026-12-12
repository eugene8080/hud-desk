# Veil Meridian (HUD home — Track 2, concept 03)

Date: 2026-12-11

Standalone procedural renderer (`app/src/hud-home/styles/veil-meridian.ts`) implementing concept `03 — Veil Meridian` from [track-2.md](../track-2.md) on the `576 × 288`, 16-level monochrome green G2 canvas.

## What is drawn

- **Curved optical aperture**: four opposing anti-aliased, width- and level-tapered arcs frame a wide unobstructed oval sightline without rectangular boxes:
  - two symmetric **top canopy arcs** cradling the centred apex clock (`x = 62..252` and `324..514`, sweeping smoothly from `y = 9` to `y = 28`), with a faint inner sheen;
  - two symmetric **left and right crescent arcs** (`y = 32..256`, bowing outward to `x = 28` and `x = 548` at `y = 144`);
  - one upward-bowing **bottom meridian arc** (`x = 92..484`, peaking at `y = 264` at `x = 288`).
- **Apex & top canopy**: centred compact hero clock (`time.clock`, `13.5 px` cap) and uppercase date (`date`, `4.8 px` cap) at the top apex; left canopy wing shows weather (`weather.temp · weather.cond · weather.humidity`, `4.8 px`) right-aligned above the left arc; right canopy wing shows next meeting countdown and title (`meeting.in · meeting.title`, `4.8 px`, prefixed with `NEXT ` when `meeting.in` is active) left-aligned above the right arc.
- **Left crescent**: five borderless compact usage bars (`claude.5h`, `claude.week`, `codex.week`, `cursor.plan`, `agy.gemini.week`; `4.7 px` cap, `14 px` pitch, `70 px` bars) hugging the left arc's curve above up to three dot-marked rolling messages (`feed.messages`, `4.5 px` cap, `11.5 px` pitch; fits full Demo sentences without clipping).
- **Right crescent**: four borderless Markets glance rows (`market.open` for `NYSE` at `5.0 px`, two `index.move` rows and paired `ticker.price` + `ticker.change` at `4.5 px`, `15 px` pitch) separated by whisper-thin `L2` hairlines, stacked above two coding notification lines (`feed.coding`, `4.5 px` cap, `12 px` pitch, filled diamond `◆` for waiting and checkmark `✓` for finished).
- **Bottom meridian rail**: compact module codes (`modules`, `5.4 px` cap, `5.8 px` selected, `184 px` span — matching Vector Ledger and Rain Archive's compact scale) follow the gentle upward curve of the bottom meridian arc. A compact **luminous pearl orb** (`r = 3.2 px`) rides directly on the arc beneath `frame.rail.ball`, surrounded by a small, faint **pattern-faded halo** (`<= 5 px` past the pearl edge, single fixed low ink level `L3` matching the clock bloom, fading via `fine-text.ts`'s shared 8×8 Bayer `dither(k)` in absolute screen coordinates from `1/2 → 5/16 → 1/4 → 1/8 → 1/16 → 0`).
- **Perspective text (`Text perspective: Off / Subtle / Full`, default `Full`)**: shared 4× supersampled offscreen warping (`app/src/hud-home/styles/text-warp.ts`) renders each warped run at 4×, applies exact inverse arc-following or radial crescent-lens warps, and downsamples with 3×3 stratified bilinear anti-aliasing and S-curve stem-contrast hinting into the 16 grey levels. Setting `Off` draws strictly horizontal text, bars, and rail labels; `Subtle` applies gentle ~52% curvature/tilt; `Full` matches the concept's full arc curvature on runs whose post-warp cap height is `>= 5.0 px` (`MIN_FULL_WARP_CAP`, such as the bottom meridian rail) while automatically falling back to `Subtle` on smaller `< 5.0 px` values so fine metrics stay legible. Stored per style in overrides (`_perspective`), localized in all nine languages.
- **Swappable standard complications**: every visible element is bound to a standard catalogue slot (`readout`, `bar`, `list`, `modules`) in `VEIL_MERIDIAN_DESIGN` (design-v2 shape, passes `validateDesign()`). Overriding any slot in Settings > HUD home swaps its field/params while preserving the aperture geometry; Demo mode maps indices and tickers via `demoDesign()` to invented securities (`DEMO500`, `DEMOTECH`, `FBKM US`). Missing or offline bridge data dims via `drawnDesign()`.

## Fonts & CJK fallback

- **Display (`HUDF-chakra`, Chakra Petch SemiBold)**: apex clock (`cap 13.5`), date (`cap 4.8`), top canopy weather/meeting metadata (`cap 4.8`), and bottom meridian module rail (`cap 5.4–5.8`). Subset TrueType file and SIL OFL 1.1 text are bundled under `app/src/hud-home/fonts/` (`chakra.ttf`, `chakra-OFL.txt`), with exact metrics in `veil-meridian/font.ts` and a WebView loader in `veil-meridian/font-load.ts`. Falls back to `HUDF-robotomono` if not yet registered.
- **Tabular data & feeds (`HUDF-blexmono`, IBM Plex Mono subset)**: usage bars (`cap 4.7`), exchange header (`cap 5.0`), markets rows, messages, and coding alerts (`cap 4.5`). Every text run achieves `>= 10` levels of contrast (`tests/hud-contrast.mjs`) across `Off`, `Subtle`, and `Full` perspective modes.
- **CJK & emoji**: characters outside the ASCII outline subsets are looked up in the app's bundled pixel table (`frame.hud.FONTS`, carrying the shared 12×12 `CJK_12` table) and rasterised cleanly via `fillRect` runs. Characters absent from both tables (emoji, variation selectors, rare symbols) are dropped rather than drawn as missing-glyph boxes.

## 16-level brightness budget

Measured on the `576 × 288` Demo preview (`preview.png`, quantized strictly to `(0, level * 17, 0)`):

| Band | Levels | Measured share (build) | Concept target (`03-veil-meridian`) | Role |
| --- | --- | --- | --- | --- |
| Clear glass | `L0` | `79.6%` (`100%` clear in `192 × 120` centre) | `80.3%` (`100%` clear centre) | Open central sightline and outer corners |
| Atmospheric wash | `L1–4` | `17.8%` | `17.5%` | Long gradual crescent veil washes (`CRESCENT_WASH_PEAK = 4.2`, `L4 → L3 → L2 → L1 → L0` across `~142 px` using `fine-text.ts`'s shared 8×8 Bayer matrix), small pattern-faded orb halo (`<= 5 px`, fixed `L3` ink, `1/2 → 1/16` fill fraction), subtle `r = 2` `L3` clock bloom, dim bar tracks, and market dividers |
| Structure & secondary | `L5–10` | `1.7%` | `1.9%` | Tapered canopy/crescent/meridian arcs and soft anti-aliased edges |
| Focal data & peak | `L11–15` | `0.9%` | `0.3%` | Hero clock (`L15`), crisp high-contrast (`>= 10` levels, min `12` in Full/Subtle) metrics, messages, coding alerts, lit usage bar fills, active module label (`L15`), and pearl core (`L14–15`) |

All 16 grey levels (`0..15`) are used. `post()` explicitly masks the `keepClear` centre box so mist and bloom never light a single central pixel.

## Concept elements kept vs adapted

- **Kept**: all four opposing tapered veil arcs, curved canopy/meridian/crescent perspective text (via 4× supersampled offscreen warping with `Off / Subtle / Full` control), feathered `L1–2` elliptical crescent mist pockets, borderless cluster layout, subtle parallel market hairlines, luminous pearl bead riding the upward-curved bottom meridian rail with upward bloom, Chakra Petch SemiBold + IBM Plex Mono pairing, and ~78–80% clear-glass feel with a 100% clear central aperture.
- **Adapted (compact scale, pattern-faded orb & legibility guard)**: rescaled typography and outer arcs (`2026-12-12`) to match Vector Ledger (v1.2) and compact Rain Archive (`13.5 px` clock, `4.8 px` canopy/date, `4.5–5.0 px` bars/markets/feeds, `5.4–5.8 px` rail over `184 px`) while preserving `>= 10` contrast on every text run. Replaced the large bottom rail spotlight with a tight `<= 5 px`, fixed-`L3` 8×8 Bayer pattern-faded orb halo (`fine-text.ts` `dither(k)` in absolute screen coordinates); after an A/B against Bayer and Tube scanline pattern fades (`ab-pattern-full.png`, `ab-pattern-zoom.png`), kept the smooth `r = 2` clock bloom and smooth `L4 → 1` crescent washes where stippled dots looked noisier behind `14:32` and `4.7 px` bars. Runs below `5.0 px` cap height after warping cap at `Subtle` perspective even when `Full` is selected (`MIN_FULL_WARP_CAP = 5.0`); switching `Text perspective` to `Off` restores strictly horizontal baselines everywhere.
- **Adapted (column clarity & CJK spacing)**: right-side markets and coding alerts share a clean vertical left anchor (`x = 424`) inside the right mist veil so multi-character Demo symbols (`DEMO500`, `DEMOTECH`, `FBKM US`) stay aligned and full Demo sentences fit without clipping; message list line step is `11.5 px` (`12 px` coding) so CJK fallback glyphs stay legible.
- **Dropped**: static baked textures (replaced by pure deterministic canvas curves, 4× supersampled text warps, and `post()` mist/bloom so every slot updates live and swaps cleanly).

## Previews

- Local build output (gitignored): `.local/hud-styles/veil-meridian/preview.png`, `compare.png`, `compare-scale.png` (`Vector Ledger | Rain Archive | Before | After`), `compare-perspective.png` (`Off | Subtle | Full`), `ab-pattern-full.png`, `ab-pattern-zoom.png`
- Review exports: `%OneDrive%\Documents Personal\HUD Desk exports\HUD track 2 builds\03-veil-meridian\preview.png`, `compare.png`, `compare-scale.png` (4-up against Vector Ledger, Rain Archive, and 1.0.282 before), `compare-perspective.png` (`Off | Subtle | Full`), `ab-pattern-full.png`, and `ab-pattern-zoom.png`
