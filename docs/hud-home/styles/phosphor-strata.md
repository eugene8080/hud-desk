# Phosphor Strata

Updated: 2026-12-12 UTC

Phosphor Strata is a track 2 HUD home renderer at 576 × 288, rescaled to match the
compact scale of Vector Ledger (`v1.2`) and Rain Archive. Its clock slab and the
time-to-meeting badge anchor the top corners. Date, temperature, conditions and
humidity share a strip below the clock. The left edge holds five usage bars and
up to three message lines. The right edge shows the exchange countdown, two
indices, a ticker with price and move, and up to two coding alerts. The module
rail (`174 × 19 px`) inverts the selected label and marks its position on the line
below.

## Type and light

- The bundled Roboto Mono subset (`wt 700`) supplies smooth body text and headers
  sized inside the Vector Ledger / Rain Archive range (`13.5 px` clock, `6.2 px`
  meeting / waiting header, `5.6 px` active rail pill, `5.2 px` meta / usage / idle
  rail / ticker, `5.0 px` messages / indices / coding, all `>= 4.5 px` Rain Archive
  floor). The renderer draws other supported glyphs, including CJK, with the app's
  shared bitmap fallback (`12 px` row pitch). It drops unsupported characters
  before drawing and adds an ellipsis when text exceeds its slot's width.
- The thin outer brackets (`x = 37, 538`) and datum spines frame dark L1 phosphor
  bands (never bright L2–3 washes behind text). On the right middle, the three
  market rows share one uniform `134 × 36 px` rectangular box (`x = 395..529`)
  with right-aligned text and a continuous bright right edge bar (`x = 535`), and
  the coding box directly underneath keeps the exact same `134 px` width and edge
  bar. Spines, separators and unfilled meter tracks sit at L2–7. Body copy,
  headers, clock numerals, lit meters, and right-panel `'--'` placeholders reach
  L14–15 (at least `10` levels above the L1 band fill under `tests/hud-contrast.mjs`,
  including `NO MEETINGS` / `NONE` and live missing `'--'` right-panel states). The
  big clock slab (`78 × 22 px`) and meeting title use dark L1 fills with bright
  L14–15 text; inverted L15 knockout pills with crisp L0 bold lettering are
  reserved strictly for small urgent badges (meeting countdown `30 × 14 px`, coding
  waiting count `19 × 14 px`, and the active module rail selection).
- The Demo preview uses all 16 levels, fits all Demo messages and coding alerts
  with zero clipping, and leaves `82.8%` of the panel at L0 (up from `79.3%`,
  matching the concept's `82.2%`), including the entire `180 × 110` sightline
  (`268 px` horizontal clear span). It keeps the concept's brackets, uniform right
  boxes, small urgent inverted badges and rail detent. The motion sketches and
  coloured mood-frame effects were omitted from the static monochrome renderer.

## Data

The default layout names each complication in the shared design-v2 catalogue.
The renderer reads the resolved field for each slot, so a phone override can
change the source without moving the slot. Unavailable readings dim. Demo quotes
and symbols come from the app's existing Demo mapping.

Detailed coding rows show the workspace, message and a state marker when the
frame supplies them. The current bridge path supplies a waiting count. With
that data the renderer shows a single Waiting row and the count badge. The
preview uses two invented Coding notifications to show both row states.

## Previews

- Demo render: `.local/hud-styles/scale/final-phosphor-strata.png` and 4-up `.local/hud-styles/scale/compare-phosphor-strata-final.png`
- Shared review copies:
  `%OneDrive%\Documents Personal\HUD Desk exports\HUD track 2 builds\02-phosphor-strata\` (`preview.png`, `compare-scale.png`, `compare-right-box.png`, `compare-contrast.png`, `compare.png`)
- Original art:
  `%OneDrive%\Documents Personal\HUD Desk exports\HUD track 2 vis-dev\02-phosphor-strata\`
