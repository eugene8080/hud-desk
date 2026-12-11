# Veil Meridian (HUD home — Track 2, concept 03)

Date: 2026-12-11

Standalone procedural renderer (`app/src/hud-home/styles/veil-meridian.ts`) implementing concept `03 — Veil Meridian` from [track-2.md](../track-2.md) on the `576 × 288`, 16-level monochrome green G2 canvas.

## What is drawn

- **Curved optical aperture**: four opposing anti-aliased, width- and level-tapered arcs frame an unobstructed oval sightline without rectangular boxes:
  - two symmetric **top canopy arcs** cradling the centred apex clock (`x = 68..246` and `330..508`, sweeping smoothly from `y = 10` to `y = 32`), with a faint inner sheen;
  - two symmetric **left and right crescent arcs** (`y = 34..254`, bowing outward to `x = 39` and `x = 537` at `y = 144`);
  - one upward-bowing **bottom meridian arc** (`x = 78..498`, peaking at `y = 260` at `x = 288`).
- **Apex & top canopy**: centred hero clock (`time.clock`) and uppercase date (`date`) at the top apex; left canopy wing shows weather (`weather.temp · weather.cond · weather.humidity`) right-aligned above the left arc; right canopy wing shows next meeting countdown and title (`meeting.in · meeting.title`, prefixed with `NEXT ` when `meeting.in` is active) left-aligned above the right arc.
- **Left crescent**: five borderless horizontal usage bars (`claude.5h`, `claude.week`, `codex.week`, `cursor.plan`, `agy.gemini.week`) hugging the left arc's curve above up to three dot-marked rolling messages (`feed.messages`).
- **Right crescent**: four borderless Markets glance rows (`market.open` for `NYSE`, two `index.move` rows, and paired `ticker.price` + `ticker.change`) separated by whisper-thin `L2` horizontal hairlines, stacked above two coding notification lines (`feed.coding`, filled diamond `◆` for waiting and checkmark `✓` for finished).
- **Bottom meridian rail**: module codes (`modules`) follow the gentle upward curve of the bottom meridian arc while keeping every label strictly horizontal. A smooth multi-ring **luminous pearl orb** rides directly on the arc beneath `frame.rail.ball`, lifting a feathered Gaussian halo behind the selected module name.
- **Swappable standard complications**: every visible element is bound to a standard catalogue slot (`readout`, `bar`, `list`, `modules`) in `VEIL_MERIDIAN_DESIGN` (design-v2 shape, passes `validateDesign()`). Overriding any slot in Settings > HUD home swaps its field/params while preserving the aperture geometry; Demo mode maps indices and tickers via `demoDesign()` to invented securities (`DEMO500`, `DEMOTECH`, `FBKM US`). Missing or offline bridge data dims via `drawnDesign()`.

## Fonts & CJK fallback

- **Display (`HUDF-chakra`, Chakra Petch SemiBold)**: apex clock (`cap 16.5`), date (`cap 5.5`), top canopy weather/meeting metadata (`cap 5.5`), and bottom meridian module rail (`cap 5.5–6.0`). Subset TrueType file and SIL OFL 1.1 text are bundled under `app/src/hud-home/styles/veil-meridian/` (`chakra.ttf`, `chakra-OFL.txt`), with exact metrics in `font.ts` and a WebView loader in `font-load.ts`. Falls back to `HUDF-robotomono` if not yet registered.
- **Tabular data & feeds (`HUDF-blexmono`, IBM Plex Mono subset)**: usage bars, messages, markets glance, and coding alerts (`cap 5.2–5.6`).
- **CJK & emoji**: characters outside the ASCII outline subsets are looked up in the app's bundled pixel table (`frame.hud.FONTS`, carrying the shared 12×12 `CJK_12` table) and rasterised cleanly via `fillRect` runs. Characters absent from both tables (emoji, variation selectors, rare symbols) are dropped rather than drawn as missing-glyph boxes.

## 16-level brightness budget

Measured on the `576 × 288` Demo preview (`preview.png`, quantized strictly to `(0, level * 17, 0)`):

| Band | Levels | Measured share (build) | Concept target (`03-veil-meridian`) | Role |
| --- | --- | --- | --- | --- |
| Clear glass | `L0` | `78.1%` (`100%` clear in `180 × 110` centre) | `80.3%` (`100%` clear centre) | Open central sightline and outer corners |
| Atmospheric wash | `L1–4` | `19.1%` | `17.5%` | Feathered elliptical crescent mist pockets (with subtle deterministic grain), pearl upward plume, subtle clock halo, dim bar tracks, and market dividers |
| Structure & secondary | `L5–10` | `2.3%` | `1.9%` | Tapered canopy/crescent/meridian arcs, unselected module labels, date, and secondary feed text |
| Focal data & peak | `L11–15` | `0.5%` | `0.3%` | Hero clock (`L15`), waiting coding diamond (`L15`), lit usage bar fills & heads (`L13–15`), active module label (`L15`), and pearl core (`L14–15`) |

All 16 grey levels (`0..15`) are used. `post()` explicitly masks the `keepClear` centre box so mist and bloom never light a single central pixel.

## Concept elements kept vs adapted

- **Kept**: all four opposing tapered veil arcs, feathered `L1–2` elliptical crescent mist pockets, borderless cluster layout, subtle horizontal market hairlines, luminous pearl bead riding the upward-curved bottom meridian rail with upward bloom, Chakra Petch SemiBold + IBM Plex Mono pairing, and ~80% clear-glass feel with a 100% clear central aperture.
- **Adapted (strictly horizontal text baselines)**: following the G2 hardware note in [track-2.md](../track-2.md), left/right crescent text and bars use strictly horizontal baselines instead of tilted lines, eliminating diagonal pixel stair-stepping at `576 × 288` while keeping the left row anchors curving gently along the left crescent arc.
- **Adapted (column clarity & CJK spacing)**: right-side markets and coding alerts share a clean vertical left anchor inside the right mist veil so multi-character Demo symbols (`DEMO500`, `DEMOTECH`, `FBKM US`) stay aligned; message list line step is `13.5 px` so 12×12 CJK fallback glyphs never touch vertically.
- **Dropped**: static baked textures and tilted text rasterization (replaced by pure deterministic canvas curves + `post()` mist/bloom so every slot updates live and swaps cleanly).

## Previews

- Local build output (gitignored): `.local/hud-styles/veil-meridian/preview.png`, `.local/hud-styles/veil-meridian/compare.png`
- Review exports: `%OneDrive%\Documents Personal\HUD Desk exports\HUD track 2 builds\03-veil-meridian\preview.png` and `compare.png` (side-by-side against `%OneDrive%\Documents Personal\HUD Desk exports\HUD track 2 vis-dev\03-veil-meridian\g2-576x288-16lvl.png`)
