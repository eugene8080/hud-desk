# Veil Meridian (HUD home — Track 2, concept 03)

Date: 2026-12-12

Standalone procedural renderer (`app/src/hud-home/styles/veil-meridian.ts`) implementing concept `03 — Veil Meridian` from [track-2.md](../track-2.md) on the `576 × 288`, 16-level monochrome green G2 canvas.

## What is drawn

- **Curved optical aperture**: four opposing anti-aliased, width- and level-tapered thin curved lines frame a wide unobstructed oval sightline without rectangular boxes or glows anywhere:
  - two symmetric **concave-up top canopy arcs** cradling the centred apex clock (`x = 62..250` and `326..514`, lowest beside the clock at `y = 32` and sweeping smoothly upward to `y = 10` at the outer tips, matching `03-veil-meridian/g2-source-raw.png`);
  - two symmetric **left and right thin curved lines** (`y = 32..256`, bowing outward to `x = 28` and `x = 548` at `y = 144`) drawn in the exact same tapered curve style (`L0..10`, `0.5–1.55 px`) as the bottom meridian curve;
  - one upward-bowing **bottom meridian arc** (`x = 92..484`, peaking at `y = 264` at `x = 288`).
- **Apex & top canopy**: centred compact hero clock (`time.clock`, `13.5 px` cap) and uppercase date (`date`, `4.8 px` cap) at the top apex (crisp, zero glow); left canopy wing shows weather (`weather.temp · weather.cond · weather.humidity`, `5.0 px`) and right canopy wing shows next meeting countdown and title (`meeting.in · meeting.title`, `5.0 px`, prefixed with `NEXT ` when `meeting.in` is active) bending along `topCanopyY(u)` (`7.5 px` above each concave-up top canopy arc) in `Subtle` and `Full`, and flat in `Off`.
- **Left side**: five borderless compact usage bars (`claude.5h`, `claude.week`, `codex.week`, `cursor.plan`, `agy.gemini.week`; `5.0 px` Blex Mono 400, `y = 66..130`, `16 px` pitch, `72 px` bars) above up to **seven** dot-marked rolling messages (`feed.messages`, `5.0 px` Blex Mono 400, `y = 158..236`, `13 px` pitch; single warped run per row, fits full Demo sentences without clipping; live `hudMessages()` in `app/src/main.ts` fetches up to 7 unread messages). Under `Subtle` and `Full`, every label, value, bar, bullet, and list line tilts smoothly along the left side curve (`crescentSlope`); `Off` draws them strictly flat.
- **Right side**: four borderless Markets glance rows (`market.open` for `NYSE`, two `index.move` rows and paired `ticker.price` + `ticker.change` at `5.0 px`, `y = 82..130`, `16 px` pitch, aligned horizontally with `u2..u5`) separated by whisper-thin `L2–3` hairlines, stacked above up to **six** newest coding message lines (`feed.codingMessages`, `5.0 px` Blex Mono 400, `y = 158..223`, `13 px` pitch, `x = 396..rightArcX(y)-8`, mirroring the left messages along the lower-right curve; swapping to `feed.coding` still renders filled diamond `◆` / checkmark `✓` marks) — all labels, values, dividers, icons, and text following the mirrored right side curve in `Subtle` and `Full`, and flat in `Off`.
- **Bottom meridian rail**: compact module codes (`modules`, `5.8 px` cap, `6.2 px` selected, `184 px` span) follow the gentle upward curve of the bottom meridian arc (`Off` = flat). A crisp solid **pearl bead** (`r = 3.0 px`, `L15`, zero glow or soft falloff) rides directly on the arc beneath `frame.rail.ball`.
- **Perspective text (`Text perspective: Off / Subtle / Full`, default `Full`)**: shared `4×` supersampled offscreen warping (`app/src/hud-home/styles/text-warp.ts`, smooth 16-level optical AA curve, strictly vertical side stems `skewX = 0`, post-warp cap `>= 4.5 px`) curves the top canopy wings, tilts every side-panel element (bars, labels, values, dividers, lists), and curves the bottom meridian rail across `Subtle` (`52%`) and `Full` (`100%`), with `Off` strictly flat. Stored per style in overrides (`_perspective`), localized in all nine languages.
- **Swappable standard complications**: every visible element is bound to a standard catalogue slot (`readout`, `bar`, `list`, `modules`) in `VEIL_MERIDIAN_DESIGN` (design-v2 shape, passes `validateDesign()`). Overriding any slot in Settings > HUD home swaps its field/params while preserving the aperture geometry; Demo mode maps indices and tickers via `demoDesign()` to invented securities (`DEMO500`, `DEMOTECH`, `FBKM US`). Missing or offline bridge data dims via `drawnDesign()`.

## Fonts & CJK fallback

- **Display (`HUDF-chakra`, Chakra Petch SemiBold)**: apex clock (`cap 13.5`), date (`cap 4.8`), top canopy weather/meeting metadata (`cap 5.0`), and bottom meridian module rail (`cap 5.8–6.2`). Subset TrueType file and SIL OFL 1.1 text are bundled under `app/src/hud-home/fonts/` (`chakra.ttf`, `chakra-OFL.txt`), with exact metrics in `veil-meridian/font.ts` and a WebView loader in `veil-meridian/font-load.ts`. Falls back to `HUDF-robotomono` if not yet registered.
- **Tabular data & feeds (`HUDF-blexmono`, IBM Plex Mono subset)**: usage bars, markets rows, 7-row messages, and 6-row coding messages (`cap 5.0`, post-warp `cap >= 4.5 px`), rendered with a single crisp `fillText` pass at `L15` over pure `L0` black (`maxFill = 0`, `minContrast = 10` in Subtle/Full).
- **CJK & emoji**: characters outside the ASCII outline subsets are looked up in the app's bundled pixel table (`frame.hud.FONTS`, carrying the shared 12×12 `CJK_12` table) and rasterised cleanly via `fillRect` runs. Characters absent from both tables (emoji, variation selectors, rare symbols) are dropped rather than drawn as missing-glyph boxes.

## 16-level brightness budget

Measured on the `576 × 288` Demo preview (`preview.png`, quantized strictly to `(0, level * 17, 0)`):

| Band | Levels | Measured share (build) | Concept target (`03-veil-meridian`) | Role |
| --- | --- | --- | --- | --- |
| Clear glass | `L0` | `93.2%` (`100%` clear in `192 × 120` centre with 7×6 rows) | `80.3%` (`100%` clear centre) | Open central sightline, outer corners, and pure `L0` black behind every text run (`maxFill = 0`) |
| Dim tracks & AA | `L1–4` | `2.6%` | `17.5%` | Unlit usage bar tracks, market dividers, and tapered arc tips (`0` lit pixels from glow passes) |
| Structure & secondary | `L5–10` | `1.1%` | `1.9%` | Tapered canopy/crescent/meridian arcs and smooth anti-aliased glyph edges |
| Focal data & peak | `L11–15` | `0.8%` | `0.3%` | Hero clock (`L15`), crisp single-pass flat `Blex Mono 400` metrics and feeds on pure `L0` black, lit usage bar fills, active module label (`L15`), and pearl core (`L14–15`) |

All 16 grey levels (`0..15`) are used. `post()` explicitly masks the `keepClear` centre box so mist and bloom never light a single central pixel.

## Concept elements kept vs adapted

- **Kept**: all four opposing tapered veil arcs, curved canopy/meridian/crescent perspective text (via 4× supersampled offscreen warping with `Off / Subtle / Full` control), feathered `L1–2` elliptical crescent mist pockets, borderless cluster layout, subtle parallel market hairlines, luminous pearl bead riding the upward-curved bottom meridian rail with upward bloom, Chakra Petch SemiBold + IBM Plex Mono pairing, and ~78–80% clear-glass feel with a 100% clear central aperture.
- **Adapted (Round 5, `2026-12-12`)**:
  - **Expanded bottom message lists (+4 rows each)**: shifted the 5 left usage bars (`y = 66..130`) and 4 right market rows (`y = 82..130`, aligned horizontally with `u2..u5`) upward into the open upper aperture, freeing space to expand bottom-left `feed.messages` from `3 -> 7` rows (`y = 158..236`, `13 px` pitch) and bottom-right `feed.codingMessages` from `2 -> 6` rows (`y = 158..223`, `13 px` pitch, `x0 = 396`, hugging the lower-right curve symmetrically opposite `msgs`). Raised live `hudMessages()` in `app/src/main.ts` from `4` to `7` unread chats (`bridge/hud.mjs` already supplies `6` coding messages). Unified each list row into a single warped run at `5.0 px` Blex Mono 400 (`post-warp cap >= 4.5 px`, `minContrast = 10` in `Subtle`/`Full`, `maxFill = 0`, `0` clipped lines, `100%` clear `192 × 120` centre, zero overlap with the bottom meridian rail).
- **Adapted (Round 4, `2026-12-12`)**:
  - **Zero glow everywhere**: removed every glow, bloom, halo, secondary arc sheen, and soft radial orb falloff (`post()` is a strict no-op adding `0` lit pixels; solid `r = 3.0` `L15` pearl bead; crisp elements only across clock, date, orb, curves, and data; `95.0%` clear glass, `maxFill = 0`).
  - **Concept-matched concave-up top canopy & full side-curve perspective**: matched `03-veil-meridian/g2-source-raw.png`'s concave-up top canopy arc (`topCanopyY(u) = 32 - 22 * (1 - u)^2`) with weather & next meeting bending along it (`7.5 px` above the arc), and enabled full side-curve perspective across every side-panel element (bars, labels, values, market dividers, messages, and coding alerts) via `4×` supersampled `Blex Mono 400` with smooth 16-level optical AA (`post-warp cap >= 4.5 px`, `minContrast = 10` on every run in `Subtle` and `Full`, `maxFill = 0`, `0` clipped Demo lines; `Off` = strictly flat).
- **Adapted (column clarity & CJK spacing)**: right-side markets and coding alerts share a clean vertical left anchor (`x = 420`) so multi-character Demo symbols (`DEMO500`, `DEMOTECH`, `FBKM US`) stay aligned and full Demo sentences fit without clipping; message list line step is `13 px` (`14 px` coding) so tilted lines and CJK fallback glyphs stay cleanly separated.
- **Dropped**: static baked textures and all glow/bloom/wash passes (crisp 16-level geometry and typography only).

## Previews

- Local build output (gitignored): `.local/hud-styles/veil-meridian/preview.png`, `compare.png`, `compare-scale.png`, `compare-r4.png`, `compare-r5.png` (`now R4 | after R5 7×6`), `compare-perspective.png` (`Off | Subtle | Full`)
- Review exports: `%OneDrive%\Documents Personal\HUD Desk exports\HUD track 2 builds\03-veil-meridian\preview.png`, `compare-r5.png`, `compare-perspective.png`, and `..\all-styles-combined.png`
