# Smoked Strata

Smoked Strata is the standalone Track 2 renderer for the recommended hybrid in [Track 2 visual development](../track-2.md#recommendation). The style factory is in `app/src/hud-home/styles/smoked-strata-hybrid.ts`.

Five procedurally drawn glass panes frame the screen. The upper left holds the clock, date, and weather. The upper right holds the meeting countdown, exchange countdown, two indices, and a ticker price and move. The lower left holds the five slanted usage meters and three message rows. The lower right holds two coding rows and a small waiting count. The bottom rail marks the current selection with an inverted pill and a softly lit orb. A small underline identifies the last-opened module when it differs from the selection.

The countdown, waiting row, and selected module get the bright knockout treatment from Phosphor Strata. Normal data remains on the smoked panes. The weather row uses a text condition and humidity percentage to keep it compact. Static grain and a low-level orb halo preserve the optical treatment within the G2 bitmap. The mood frames' scene blur, colour accents, and motion were left out because the glasses receive a monochrome rendered frame over a see-through display.

Roboto Mono (variable weight 500–700) is used across the clock, headings, markets, feeds, labels, and knocked-out pills so anti-aliased strokes remain solid at G2 resolution. Characters absent from the outline subsets use the shared Terminus and CJK glyph table where supported. Emoji and other unsupported glyphs are omitted. Long strings are ellipsized inside their assigned rows.

The frame is 576 × 288. The existing tile pipeline snaps the antialiased render to levels 0–15. The Demo preview uses every level, leaves the 180 × 110 centre entirely clear, and leaves 73.1% of the screen at level 0. Frosted pane fills stay dark at level 1 with sparse level 2 grain (no bright level 3 wash behind text), subtle level 4–5 rims, bright level 14–15 data text (level 13–14 for empty-calendar `NO MEETINGS` / `NONE`), and level 0 knocked-out bold lettering inside the small solid level 15 pills (`28M`, `WAIT`, active rail module). Every text run passes the shared contrast check (`tests/hud-contrast.mjs`, median stroke vs surrounding fill >= 10 levels, non-inverted fill <= 2).

All readings come from standard complications, with Demo securities assigned by the existing HUD Demo mapper. The app currently supplies the coding waiting count and generic waiting entries. Detailed coding rows require the shared feed to supply titles, text, and completion states. The standalone preview exercises that layout with two invented detail entries.

Run the focused tests and regenerate the local Demo preview in PowerShell.

```powershell
$env:HUD_SMOKED_STRATA_PREVIEW = '1'
node --test tests/hud-style-smoked-strata-hybrid.test.mjs
```

The worktree previews are `.local/hud-styles/smoked-strata-hybrid/preview.png` and `compare-contrast.png`. The exported `preview.png`, `compare.png`, and before/after `compare-contrast.png` are in `%OneDrive%\Documents Personal\HUD Desk exports\HUD track 2 builds\06-smoked-strata-hybrid\`. The comparison shows the render on the left and the G2 concept from `%OneDrive%\Documents Personal\HUD Desk exports\HUD track 2 vis-dev\06-smoked-strata-hybrid\` on the right.
