# Quiet Signal — Brand Mark Usage Note

**Final mark:** Simplified 20-facet geodesic dome (10-sided polygonal silhouette, 6 interior nodes) with a single vertical **6 o'clock** Nord Aurora Orange (`#D08770`) signal segment stopping flush at the polygonal Frost outline. No separate outer ring; no other orange elements.

The website ships a subset of the original kit inventory below. Its themed horizontal lockup uses the approved
one-colour geometry with the page text colour and keeps the `#D08770` signal stem.

---

## 1. Clear Space

Keep a minimum clear-space buffer around the mark and lockups free of text, borders, UI chrome, or other marks:

- **Standalone mark:** Minimum **`0.25 × D`** on all four sides (where `D` is the outer diameter of the geodesic dome). This matches the native margin baked into the `1024 × 1024` master files (`~100 px` around the `~826 px` dome).
- **Horizontal lockup:** Minimum **`0.5 × H`** on all sides (where `H` is the dome height in the lockup).
- **Stacked lockup:** Minimum **`0.35 × W`** on all sides (where `W` is the dome width).

---

## 2. Minimum Sizes

| Asset | Digital minimum | Print minimum | Notes |
| --- | --- | --- | --- |
| **Standalone mark (Nord)** | `16 × 16 px` (favicon) / `24 × 24 px` (UI) | `8 mm` | Verified legible at `32 px` and `16 px` |
| **Standalone mark (1-colour)** | `24 × 24 px` | `10 mm` | Uses thicker 6:00 stem so Q signal reads without colour |
| **Horizontal lockup** | `140 px` wide (`~36 px` tall) | `32 mm` wide | Below `140 px`, switch to the standalone mark |
| **Stacked lockup** | `96 px` wide | `22 mm` wide | Below `96 px`, switch to the standalone mark |

---

## 3. Colours

### Primary Colourway — Nord (HUD Desk Default)

| Role | Name | Hex |
| --- | --- | --- |
| Ground | Polar Night 0 | `#2E3440` |
| Outline & inner wireframe | Nord Frost 8 | `#88C0D0` |
| Signal line (sole accent) | Nord Aurora 12 | `#D08770` |
| Vertex nodes & dark-ground wordmark | Nord Snow Storm 6 | `#ECEFF4` |
| Facet shading (subtle 3D planes) | Polar Night / Deep Frost ramp | `#323B4B`, `#384459`, `#404F68`, `#4A5E7D`, `#567094` |

### One-Colour Versions

- **One-colour light (dark grounds):** `#ECEFF4` (Snow Storm 6), transparent background.
- **One-colour dark (light grounds / print / monochrome):** `#2E3440` (Polar Night 0), transparent background.
- In both one-colour marks, facets are unfilled (open wireframe) and the 6:00 vertical signal stem is drawn heavier (`38 px` vs `14.5 px` interior struts in `1024` space) so the Q signal remains unmistakable without colour.

### Secondary HUD Desk Theme Adaptations

- **Tokyo Night:** Ground `#1A1B26`, Mark `#7AA2F7`, Nodes `#C0CAF5`, Signal `#FF9E64`.
- **Night Owl:** Ground `#011627`, Mark `#82AAFF`, Nodes `#D6DEEB`, Signal `#F78C6C`.

---

## 4. Typography

- **Wordmark typeface:** **Plus Jakarta Sans SemiBold** (SIL OFL, `bridge/fonts/PlusJakartaSans-SemiBold.ttf`).
- **Tracking:** `-0.02em` (horizontal) / `-0.018em` (stacked).
- All delivered lockup SVGs embed `"Quiet Signal"` as **outlined vector `<path>` glyphs**, so they render identically on any device or browser with zero font installation required.

---

## 5. Do Nots

- **No legacy mint green** and **no Noir Gold / amber**.
- **Do not add a second orange element** (keep `#D08770` strictly to the single 6:00 segment).
- **Do not add an outer ring** around the dome or extend the orange bar outside the outline.
- **Do not rotate** the mark off the vertical 6:00 signal axis, stretch non-uniformly, or add drop shadows/heavy neon glows to the primary flat mark.

---

## 6. File Inventory (`final/`)

### Vector SVGs (`final/svg/`)
- `quiet-signal-mark-nord.svg` — Primary Nord mark on `#2E3440` square ground
- `quiet-signal-mark-nord-transparent.svg` — Primary Nord mark, transparent background
- `quiet-signal-mark-mono-light.svg` — One-colour light (`#ECEFF4`), transparent background
- `quiet-signal-mark-mono-dark.svg` — One-colour dark (`#2E3440`), transparent background
- `quiet-signal-mark-tokyo-night.svg` — Tokyo Night theme mark
- `quiet-signal-mark-night-owl.svg` — Night Owl theme mark
- `quiet-signal-lockup-horizontal-nord.svg` — Horizontal lockup on `#2E3440`
- `quiet-signal-lockup-horizontal-nord-transparent.svg` — Horizontal lockup (dark-ground), transparent
- `quiet-signal-lockup-horizontal-nord-light-ground.svg` — Horizontal lockup (Nord mark + `#2E3440` type), transparent for light UIs
- `quiet-signal-lockup-horizontal-mono-light.svg` — Horizontal one-colour light, transparent
- `quiet-signal-lockup-horizontal-mono-dark.svg` — Horizontal one-colour dark, transparent
- `quiet-signal-lockup-stacked-nord.svg` — Stacked lockup on `#2E3440`
- `quiet-signal-lockup-stacked-nord-transparent.svg` — Stacked lockup, transparent
- `quiet-signal-lockup-stacked-mono-light.svg` — Stacked one-colour light, transparent
- `quiet-signal-lockup-stacked-mono-dark.svg` — Stacked one-colour dark, transparent

### Raster PNGs (`final/png/`)
- **Primary Nord on `#2E3440`:** `quiet-signal-mark-nord-{1024,512,180,32,16}.png`
- **Primary Nord transparent:** `quiet-signal-mark-nord-transparent-{1024,512,180,32,16}.png`
- **One-colour light & dark transparent:** `quiet-signal-mark-mono-{light,dark}-{1024,512,180,32,16}.png`
- **Secondary themes:** `quiet-signal-mark-{tokyo-night,night-owl}-{1024,180,32}.png`
- **Horizontal lockups (`2400 × 640`):** `quiet-signal-lockup-horizontal-{nord,nord-transparent,nord-light-ground,mono-light,mono-dark}-2400.png`
- **Stacked lockups (`1400 × 1400`):** `quiet-signal-lockup-stacked-{nord,nord-transparent,mono-light,mono-dark}-1400.png`

### Reference Sheets
- `final/quiet-signal-brand-sheet.png` — Complete visual identity & scale reference sheet
- `final/tuning/phase-2-tuning-sheet.png` — Pre-final F1–F3 rotated tuning comparison
