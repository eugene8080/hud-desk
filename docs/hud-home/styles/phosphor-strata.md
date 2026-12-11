# Phosphor Strata

Updated: 2026-12-11 UTC

Phosphor Strata is a track 2 HUD home renderer at 576 × 288. Its clock slab and the
time-to-meeting badge anchor the top corners. Date, temperature, conditions and
humidity share a strip below the clock. The left edge holds five usage bars and
up to three message lines. The right edge shows the exchange countdown, two
indices, a ticker with price and move, and up to two coding alerts. The module
rail inverts the selected label and marks its position on the line below.

## Type and light

- The bundled Roboto Mono subset supplies smooth body text and headers. Its
  heavier weight gives the clock and countdown the rectilinear look of the
  concept's Chivo Mono headers without adding a font to the app. The renderer
  draws other supported glyphs, including CJK, with the app's shared bitmap
  fallback. It drops unsupported characters before drawing and adds an ellipsis
  when text exceeds its slot's width.
- The thin outer brackets and datum spines frame stepped L2–3 phosphor bands.
  Spines, separators and unfilled meter tracks sit at L3–8. Body copy and lit
  meters reach L12. The clock, countdown, waiting-count badge and selected
  module use solid L14 slabs with L0 lettering. A two-step halo stays close to
  the clock, countdown and selected module. The rail marker reaches L15.
- The Demo preview uses all 16 levels and leaves 79.5% of the panel at L0,
  including the entire 180 × 110 sightline. The concept leaves 82.2% at L0. The
  live layout spends the extra area on longer market symbols and wider feeds.
  It keeps the concept's brackets, stepped washes, inverted labels and rail
  detent. The motion sketches and coloured mood-frame effects were omitted
  from the static monochrome renderer.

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

- Demo render: `.local/hud-styles/phosphor-strata/preview.png`
- Render and concept, left to right:
  `%OneDrive%\Documents Personal\HUD Desk exports\HUD track 2 builds\02-phosphor-strata\compare.png`
- Original art:
  `%OneDrive%\Documents Personal\HUD Desk exports\HUD track 2 vis-dev\02-phosphor-strata\`
