# HUD home — Track 2 visual development

Date: 2026-12-11

## Brief

HUD Desk runs two design tracks for the Even Realities G2 all-day home screen:

- **Track 1** (`docs/hud-home/hud-home-editor.html`): thin-stroke aviation / terminal HUD with swappable dials, tapes, and a polyline stroke font.
- **Track 2 (this note)**: a futuristic, polished, atmospheric rendered-image HUD that embraces low-level background fills, tonal gradients, optical grain, soft glow, and crisp anti-aliased typography — mysterious in mood, yet genuinely practical to wear all day.

Every direction is an **original** design language built for HUD Desk rather than an imitation of any film, game, or existing glasses HUD.

### Hardware truth designed for

- **Canvas**: `576 × 288` px (`2:1` widescreen) per eye on a see-through waveguide.
- **Palette**: monochrome green only, 4-bit = **16 brightness levels** (`level 0..15`, mapped strictly to `R=0, G=level*17, B=0`).
- **Transparency**: level `0` (`#000000`) is clear glass; light levels add green glow over the real world. Low levels (`1–4`) work as translucent washes, frosted tints, micro-grain, and soft halos; mid levels (`5–10`) carry frames, tracks, and secondary copy; peak levels (`11–15`) carry focal numerals, alerts, and the active module cursor.
- **Keep-clear centre**: the wearer's central field of view stays open (`180 × 110` centre box measured 100% clear across all five G2-true frames).
- **Rendered image delivery**: each screen is transmitted as one bitmap, so soft glow, frosted gradients, film grain, chamfer shading, and anti-aliased OFL typography (`Chakra Petch SemiBold`, `Chivo Mono`, `IBM Plex Mono`, `Roboto Mono`) are all real options inside the 16-level ramp.

### Useful daily data shown (invented sample fixtures)

All five explorations place the same real HUD Desk information around an unobstructed centre:

- **Time & date**: `14:32` · `FRI 11 DEC`
- **Weather**: `21°`, condition (`CLOUD` / `CLOUDY`), humidity `68%`
- **Next meeting & countdown**: `DESIGN REVIEW` · `24M`
- **LLM usage meters**: Claude 5-hour (`CL 5H 42%`), Claude weekly (`CL 1W 61%`), Codex (`CX 35%`), Cursor (`CR 28%`), Antigravity (`AG 18%`)
- **Rolling messages**: `Maya: Deck is ready`, `Sam: Lunch 12:30?` (and `Ops: Build 418 ok`)
- **Coding notifications**: waiting (`◆ hud-home: Approve`) and finished (`✓ markets: Tests pass`)
- **Markets glance**: exchange open countdown (`NYSE 1H18`), index moves (`SPX +0.8%`, `NDX +1.2%`), watchlist ticker (`FBKM 184.2 +1.6%`)
- **Module selector**: `CODE  MAIL  MSG  READ  AI  MKTS` with a movable glowing highlight/ball

## Where the concept art lives

Concept images stay outside the public repository while Eugene selects a direction:

- Folder: `%OneDrive%\Documents Personal\HUD Desk exports\HUD track 2 vis-dev\`
- Offline contact sheet (opens directly from disk, no network): `%OneDrive%\Documents Personal\HUD Desk exports\HUD track 2 vis-dev\vis-dev-board.html`
- Quantization helper: `%OneDrive%\Documents Personal\HUD Desk exports\HUD track 2 vis-dev\quantize_g2.py`

Each direction subfolder (`01-smoked-optics\` through `06-smoked-strata-hybrid\`) holds:
- two full-colour cinematic mood frames (`mood-1-*.png`, `mood-2-*.png`),
- the full-resolution generated G2 source (`g2-source-raw.png`),
- the smooth unquantized `576 × 288` frame (`g2-576x288-raw.png`), and
- the exact hardware-honest 16-level green `576 × 288` frame (`g2-576x288-16lvl.png`, verified every pixel `(0, level*17, 0)`).

A single-file self-contained HTML bundle (`HUD-Desk-Track-2-Vis-Dev-Board.html`) with all 30 frames embedded inline also sits in the same folder for phone/offline sharing.

---

## Directions explored

### 01 — Smoked Optics (`01-smoked-optics\`)
*Frosted mineral-glass corner wings, subtle optical film grain, chamfered inner bevels, and a glowing orb selector.*

- **Measured G2 split**: `74.3%` level-0 clear (`100%` clear in `180 × 110` centre), `23.1%` levels 1–4 wash, `2.2%` levels 5–10, `0.4%` levels 11–15 (all 16 levels used).
- **Palette as levels**: `L0` unobstructed centre and inter-pane gaps; `L1–3` vertical frosted-glass tint and fine film grain inside the five panes; `L4–7` chamfered perimeter rims and subtle divider lines; `L9–12` tabular data, feeds, and weather; `L13–15` hero `14:32`, active coding diamond, and optical orb.
- **Type feel**: **Chakra Petch SemiBold** for time, meeting title, and module rail (45° stroke geometry echoes the glass chamfers); **IBM Plex Mono** for usage percentages, markets, messages, and coding rows.
- **Shapes & frames**: Rounded outer corners hugging the viewport paired with 45° inner chamfers angling cleanly away from the central sightline; slim frosted bottom pill.
- **Background fill**: Vertical low-level green wash (`L2–3` along the top edge fading to `L1–2` downward) modulated with 1-level organic grain so panes read as backlit smoked glass.
- **Data placement**: Top-left time/date/weather; top-right meeting + boxed countdown over NYSE open and markets; bottom-left 5 LLM horizontal bars stacked over messages; bottom-right coding alerts.
- **Module selector**: Frosted pill rail (`CODE MAIL MSG READ AI MKTS`) with a glowing optical orb docked on the bottom rim directly beneath the active item, casting `L2–4` upward bloom.
- **Motion ideas**: Smooth magnetic orb glide; faint top-rim specular sweep when a new message or waiting alert arrives.
- **G2 hardware note**: Horizontal baselines keep every glyph crisp at `576 × 288`; straightforward to build via pre-baked grained glass sprites plus live canvas text.

### 02 — Phosphor Strata (`02-phosphor-strata\`)
*Architectural stepped light-slabs, solid high-contrast inverted knockout header bars, and rectilinear precision.*

- **Measured G2 split**: `82.2%` level-0 clear (`100%` clear centre), `13.1%` levels 1–4 wash, `2.5%` levels 5–10, `2.2%` levels 11–15 (all 16 levels used).
- **Palette as levels**: `L0` wide clear viewport plus pure-black transparent knockout glyphs punched through bright bars; `L1–3` stepped horizontal background strata; `L5–9` outer L-brackets, vertical edge spines, and dim bar tracks; `L10–12` body rows and lit usage bars; `L14–15` solid bright inverted bars (`14:32`, `24M`, active `CODE`) with soft `L2` outer halo.
- **Type feel**: **Chivo Mono** for inverted strip headers, time, and countdown badges; **Roboto Mono** for column feeds and market rows.
- **Shapes & frames**: Strictly rectilinear horizontal bands, vertical datum spines along the left/right edges, and thin outer L-brackets framing the `2:1` boundary; zero rounded bubbles.
- **Background fill**: Stepped translucent horizontal bands (`L2–3`) pinned to brighter vertical edge tabs (`L6–8`), separating data groups cleanly without boxing the middle.
- **Data placement**: Top-left inverted clock bar over stepped date/weather strip; top-right inverted `24M` badge fused to `DESIGN REVIEW` over `NYSE 1H18`; left column 5 LLM bar strata above messages; right column markets stratum above coding alerts.
- **Module selector**: Flat architectural rail where the active item flips to a solid `L14` inverted pill paired with a bright sliding dot on a thin baseline track underneath.
- **Motion ideas**: Mechanical detent snap on swipe; brief `L15→L13` pulse on a waiting coding alert.
- **G2 hardware note**: Strongest bright-daylight legibility of all five directions thanks to high-contrast inverted knockout badges; zero curved anti-aliasing cost.

### 03 — Veil Meridian (`03-veil-meridian\`)
*Curved top canopy and bottom meridian arcs, feathered elliptical perimeter mist, borderless crescent clusters, and a luminous pearl orb.*

- **Measured G2 split**: `80.3%` level-0 clear (`100%` clear centre), `17.5%` levels 1–4 wash, `1.9%` levels 5–10, `0.3%` levels 11–15 (all 16 levels used).
- **Palette as levels**: `L0` wide oval clear sightline; `L1–2` feathered elliptical mist pockets hugging only the outer curved wings and pearl halo; `L4–7` thin sweeping perimeter arcs tapering gently at their ends; `L9–12` floating borderless lists and bars; `L14–15` apex clock and meridian pearl.
- **Type feel**: **Chakra Petch SemiBold** (wide-tracked) for apex time, top-arc metadata, and bottom meridian rail; **IBM Plex Mono** for left/right floating data.
- **Shapes & frames**: Zero rectangular panels — four opposing elliptical arcs suggest an optical lens aperture around an open oval.
- **Background fill**: Feathered radial/elliptical vignette haze (`L1–2`) concentrated inside the curved side crescents and behind the active pearl, dissolving smoothly to `L0` long before centre.
- **Data placement**: Top canopy apex centres time/date flanked left by weather and right by meeting countdown; left crescent holds LLM bars over dot-marked messages; right crescent holds markets over coding alerts.
- **Module selector**: Gently upward-curved meridian arc holding `CODE MAIL MSG READ AI MKTS` with a glowing pearl bead riding the curve beneath the selected module.
- **Motion ideas**: Fluid orbital bead glide with soft bloom inertia; quiet mist swell on the right rim when a coding session waits.
- **G2 hardware note**: The curved aperture and feathered `L1–2` mist translate well to 16 levels, but gently tilted text baselines along the left/right crescents show subtle pixel stair-stepping at `576 × 288`. A production build should keep the arcs and mist curved while keeping all text baselines strictly horizontal.

### 04 — Prism Chassis (`04-prism-chassis\`)
*Precision-milled 45° chamfered glass blades, micro-mesh etching, specular shoulder glints, slanted segmented cells, and a faceted prism cursor.*

- **Measured G2 split**: `66.6%` level-0 clear (`100%` clear centre), `29.7%` levels 1–4 wash, `3.0%` levels 5–10, `0.7%` levels 11–15 (all 16 levels used).
- **Palette as levels**: `L0` clear central visor window; `L1–4` bevel-lit dark-green blade interiors, diagonal micro-mesh texture, unlit segmented cells, and recessed channel shading; `L6–9` double-bevel rims and structural notches; `L10–13` lit slanted LLM cells and feeds; `L14–15` specular bevel glints, hero `14:32`, and faceted prism orb.
- **Type feel**: **Chakra Petch SemiBold** for clock, header, and module dock (machined chamfer terminals lock seamlessly into the 45° blades); **Chivo Mono** for sharp tabular metrics and tickers.
- **Shapes & frames**: Asymmetric 45° chamfered visor blades anchored along all four edges with double-walled inner bevels, slanted 10-cell segmented bars, and a milled recessed slider channel along the bottom dock.
- **Background fill**: Directional bevel-lit glass gradients (`L4–5` upper-shoulder sheen tapering across fine diagonal micro-etched `L1–2` fills), delivering convincing 3D milled-glass depth inside 4-bit green.
- **Data placement**: Top-left blade time/date/weather; top-right blade alert pip, meeting countdown, and NYSE open; left side segmented LLM rack over a dedicated chamfered Messages drawer; right side Markets blade over a dedicated Coding drawer.
- **Module selector**: Symmetrical beveled dock carrying `CODE MAIL MSG READ AI MKTS` above a recessed horizontal channel with a glowing faceted prism diamond seated beneath the active tab.
- **Motion ideas**: Specular edge-glint sweeps across a blade on live update; prism cursor snaps cleanly along the recessed track with a facet flare.
- **G2 hardware note**: Proves that genuine rendered 3D bevel glass, micro-mesh texture, slanted segmented bars, and a sculpted diamond cursor survive `576 × 288` 16-level quantization intact — and frames a real desktop monitor cleanly. Highest low-level wash footprint (`29.7%`), giving it the strongest active-visor presence.

### 05 — Rain Archive (`05-rain-archive\`)
*Borderless archival monospace, outer micro-dot rain coordinate veils, soft Gaussian bloom pillows, and a phosphor-trail raindrop orb.*

- **Measured G2 split**: `91.5%` level-0 clear (`100%` clear centre), `6.9%` levels 1–4 wash, `1.3%` levels 5–10, `0.2%` levels 11–15 (all 16 levels used).
- **Palette as levels**: `L0` 91.5% transparent glass across centre and open margins; `L1–3` fading micro-dot rain-veil matrices along the far left/right edges plus diffuse local bloom pillows behind focal rows; `L4–7` thin vertical datum threads and dotted rail; `L9–12` crisp monospace text and 3-row dot-matrix LLM meters; `L14–15` softly blooming `14:32`, active diamond pip, and glowing raindrop orb.
- **Type feel**: **IBM Plex Mono** throughout for calm, legible archival monospace; wide-tracked **Roboto Mono** for subtle rail labels.
- **Shapes & frames**: Borderless — two vertical datum threads with glowing anchor dots pin left and right clusters to the viewport margins, paired with fading micro-dot coordinate veils and dot-matrix usage bars.
- **Background fill**: Organic micro-dot margin veil (`L1–3`) plus localized diffuse fog pillows (`L1–2`) behind key anchors (`14:32`, `DESIGN REVIEW · 24M`, active orb) instead of enclosing boxes.
- **Data placement**: Upper-left blooming time/date/weather; upper-right fog-highlighted meeting countdown over NYSE open and markets; lower-left 5 dot-matrix LLM meters over 3 rolling messages; lower-right coding alerts pinned to the right thread.
- **Module selector**: Fine dotted horizon rail holding `CODE MAIL MSG READ AI MKTS`, with a luminous raindrop orb beneath the active module trailing three fading phosphor dots (`L9→L5→L2`).
- **Motion ideas**: Slow low-frequency vertical shimmer across outer rain dots; raindrop drifts with a short phosphor afterglow trail.
- **G2 hardware note**: Clearest, least intrusive all-day wear (`91.5%` transparent black); dot-matrix bars and outer micro-dots survive `576 × 288` cleanly. Best in dim interiors and dusk/night streets; softer contrast in direct bright sunlight.

### 06 — Smoked Optics + Strata Badges + Prism Cells (`06-smoked-strata-hybrid\`)
*Recommended hybrid synthesis: Smoked Optics frosted glass wings and orb rail + Phosphor Strata solid L14 inverted urgent badges (`24M`, `◆ WAIT`, active `CODE`) + Prism Chassis slanted 10-cell LLM meters.*

- **Measured G2 split**: `74.6%` level-0 clear (`100%` clear in `180 × 110` centre), `22.2%` levels 1–4 wash, `2.5%` levels 5–10, `0.7%` levels 11–15 (all 16 levels used).
- **Palette as levels**: `L0` open central sightline plus dark transparent knockout text punched inside the three urgent inverted pills; `L1–3` vertical frosted mineral-glass washes, film grain, and dim unlit slanted cells; `L4–7` chamfered glass rims and dividers; `L9–12` lit slanted LLM cells, feeds, markets, and weather; `L14–15` solid inverted pills (`24M`, `◆ WAIT`, active `CODE`), hero `14:32`, and glowing optical orb.
- **Type feel**: **Chakra Petch SemiBold** for time, meeting title, urgent inverted badges, and module rail; **IBM Plex Mono** (or **Chivo Mono**) for horizontal tabular telemetry, messages, markets, and coding alerts.
- **Shapes & frames**: Rounded-outer / 45°-inner chamfered frosted glass wings paired with strictly scoped inverted urgent micro-pills and 10-cell slanted parallelogram bars.
- **Background fill**: Calm vertical frosted wash (`L2–3` tapering to `L1–2`) with fine 1-level grain so wings read clearly over both dusk streets and sunlit windows while leaving the centre untouched.
- **Data placement**: Identical 5-zone horizontal perimeter grid shared by Directions `01`, `02`, `04`, and `05`.
- **Module selector**: Frosted horizontal pill pairing Strata's solid inverted `CODE` pill (daylight certainty) with Smoked Optics's glowing optical orb directly beneath it (night-time optical polish).
- **Motion ideas**: Inverted pill cross-fades cleanly as the orb glides; slanted cells step cleanly on refresh; `◆ WAIT` pulses gently while a coding session awaits approval.
- **G2 hardware note**: Every slanted cell (all 10 per bar) and all three inverted knockout badges (`24M`, `◆ WAIT`, `CODE`) stay razor-crisp at `576 × 288` 16-level green, solving daylight contrast without adding heavy visual weight.

---

## Recommendation & multi-skin architecture

1. **Top candidate — `06 Smoked Optics + Strata Badges + Prism Cells` (Hybrid)**: Keeps `01 Smoked Optics`'s calm frosted glass depth (`74.6%` clear, `100%` clear centre) and clean horizontal typography while gaining `02 Phosphor Strata`'s bright-daylight punch on urgent badges and `04 Prism Chassis`'s sharp segmented telemetry.
2. **Multiple toggleable skins without heavy maintenance**: Because Directions `01`, `02`, `04`, `05`, and `06` all share the same 5-zone horizontal perimeter grid, **one shared Track 2 layout & text engine** (one `HudData` snapshot, one set of bounding boxes, one 9-language truncation test suite) can toggle 3–4 skins via small theme descriptors (backdrop sprite/chrome + meter style + urgent badge style + module cursor style) at roughly `1.1×` maintenance rather than `4×`. Only `03 Veil Meridian` introduces a distinct curved geometry.
3. **Suggested toggle set**: Track 1 (Aviation strokes) plus Track 2 running 3–4 lightweight skins on the shared 5-zone engine (e.g., **Hybrid** default, **Prism Visor**, **Rain Archive** quiet/night mode, and optionally **Strata** high-contrast).

---

## Implementation status (2026-12-12)

All seven registered HUD styles (Track 1 `Vector Ledger` and `Capital Maven` + Track 2 `Archival Index` [id `rain-archive`], `Smoked Optics`, `Phosphor Strata`, `Veil Meridian`, `Prism Chassis`; `Smoked Strata` retired) are registered in `app/src/hud-home/styles/index.ts` under the shared `HudStyle` contract (`app/src/hud-home/styles/types.ts`) and selectable in `Settings > HUD home > HUD style`:

- **05 Archival Index (formerly Rain Archive; `app/src/hud-home/styles/rain-archive.ts`, `id: 'rain-archive'`)**: compact archival renderer implementing `HudStyle` (`RAIN_ARCHIVE_DESIGN` / `RAIN_DESIGN`, 19 standard editable complications, compact **`9.75 px`** IBM Plex Mono clock tucked cleanly above date & weather, smooth `Blex Mono` / `Roboto Mono` sized by cap height across all secondary text — empirically picked **`4.5 px` cap** floor so full message/coding sentences fit cleanly alongside bundled CJK pixel fallback, `5.0 px` weather & rail, `5.5 px` date & meeting, `6.0 px` exchange — `3 × 15` `2 × 1` micro-dot usage bars, **Option D clear-glass archival structure** with the background dot matrix and full-height datum threads removed completely in favor of broken `1 px` **L1** vertical margin hairlines strictly beside data blocks (open middle sightline), small crisp `3 px` `L2–L3` section index ticks, and whisper `L1` optical corner L-marks, **zero glow, bloom, or halo passes anywhere** (`post: undefined`, crisp elements only), **Archival Index Number bottom rail** (Concept 5: faint `1 px` `L1` vertical slot divider ticks, crisp `1 px` `L15` underline, and `"— 01 —"`..`"— 06 —"` counter in `4.5 px` smooth `Blex Mono` beneath the selected module; orb, 3 trail dots, and dotted horizon removed completely), **`97.1%`** L0 clear glass in Demo mode, `100%` clear `180 × 110` centre). Comparison boards exported to `%OneDrive%\Documents Personal\HUD Desk exports\HUD track 2 builds\05-rain-archive\compare-small-text.png`, `compare-glow.png`, `compare-r3.png`, `mockups-r4-abcd.png`, `compare-r4.png`, `rail-selector-concepts.png`, `compare-r5-index-rail.png`, and `six-style-r5.png`.
- **Compact `Settings > HUD home` (`app/src/hud-home/phone-hud.ts`, `app/index.html`)**: `main`'s 7-style `HUD style` picker with per-style overrides and `Reset to <style>`, styled as flat compact hairline rows (zero boxed cards, no redundant `"Shows"` labels while preserving `aria-label` on every `<select>`, horizontal `label | select` single-select rows, side-by-side dual-selects, and `44 px` tap targets).
