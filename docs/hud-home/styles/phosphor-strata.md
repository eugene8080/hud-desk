# Phosphor Strata

Updated: 2026-12-12 UTC

Phosphor Strata is a track 2 HUD home renderer at 576 × 288, rescaled to match the
compact scale of Vector Ledger (`v1.2`) and Archival Index. Its clock slab and the
time-to-meeting badge anchor the top corners. Date, temperature, conditions and
humidity share a strip below the clock; the exchange countdown sits below the
meeting title. The lower half is mirrored identically across the vertical centre:
five usage bars (`Lower left bar 1..5`) and a four-row messages list (`Lower left
list`) on the left, mirrored to five right-growing market-move bars (`Lower right
bar 1..5`, defaulting to `SPX`, `NDX`, `NVDA`, `0700.HK`, `AAPL` — Demo `DEMO500`,
`DEMOTECH`, `FBKM US`, `CTSO HK`, `NWTR US`, with bar length proportional to
`|move|` and explicit sign in the value text) and a four-row right-aligned coding
sessions list (`Lower right list`) on the right. The module rail (`174 × 19 px`)
inverts the selected label and marks its position on the line below.

## Type and light

- The top row (`13.5 px` clock, `6.2 px` meeting header, `5.2 px` date/weather/
  exchange/idle rail, `5.6 px` active rail pill) uses bundled Roboto Mono (`wt 700`)
  at `>= 10` contrast over dark `L1` fills (inverted `L15` knockout pills with `L0`
  lettering reserved strictly for small urgent badges: meeting countdown `30 × 14 px`
  and the active module rail selection).
- The lower bars (`5.0 px` cap) and four-row lists (`4.8 px` cap) use the Archival
  Index recipe: single-pass bundled **Blex Mono** (`wt 400`, `L14–15` on dark `L1`
  fill). A four-way readability A/B verified that Roboto Mono 700 bold + double-pass
  plugged 7/8 lowercase/digit counters (`a, o, d, p, 6, 8, 0` solid `L8–11`),
  whereas single-pass Blex Mono 400 keeps 7/8 counters cleanly open (`>= 8` contrast
  on `L1` fill, including live `'--'` placeholders on the right panel). CJK glyphs
  draw through the app's shared bitmap fallback (`12 px` row pitch); unsupported
  characters and emoji are dropped before drawing.
- The Demo preview uses all 16 levels, fits all four message rows and all four
  coding rows with zero clipping, and leaves `78.9%` of the panel at L0, including
  the entire `180 × 110` sightline (`250 px` horizontal clear span).

## Data

The default layout names each complication in the shared design-v2 catalogue, with
`mirror` pairs linking `Lower left bar 1..5` to `Lower right bar 1..5` and `Lower
left list` to `Lower right list` so Settings > HUD home lists each mirrored pair
side by side with unique numbered names. Every slot is editable in Settings. Demo
quotes and symbols come from the app's existing Demo mapping.

Detailed coding rows show the workspace, message and a state marker on the right
edge when the frame supplies them. When the bridge path only carries anonymous
waiting counts, the list folds them cleanly into a single summary row (e.g.
`3 sessions waiting`).

## Previews

- Local: `.local/hud-styles/phosphor-r2/` (`ab-readability-2x.png`, `ab-readability-4x.png`,
  `compare-r2-final.png`, `all-six-styles.png`)
- Shared review copies:
  `%OneDrive%\Documents Personal\HUD Desk exports\HUD track 2 builds\02-phosphor-strata\`
  (`preview.png`, `compare-r2.png`, `ab-readability-2x.png`, `ab-readability-4x.png`,
  `compare-scale.png`, `compare-right-box.png`, `compare-contrast.png`, `compare.png`)
- Original art:
  `%OneDrive%\Documents Personal\HUD Desk exports\HUD track 2 vis-dev\02-phosphor-strata\`
