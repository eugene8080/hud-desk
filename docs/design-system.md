# HUD Desk Design System

Updated: 2026-12-18 UTC (built: Option 1 and eight colour themes, see 18). Status: the app ships Option 1's system and
eight user-selectable colour themes (Settings > Appearance > Colour theme), default Bloomberg Amber; the analyst chart is
always in Bloomberg's colours. Not yet released (the coordinator uploads the beta).

Eugene, 2026-12-18: "the point of the design system is to unify the design ... there should be a unified set of colors;
right now you have different colors for the stack columns and the analyst ANR page. more broadly the design system
should cover the entire app including buttons, spacing, everything in the app." And: "distill some of the concepts that
I have applied in the app already into the design system, for instance our compact spacing, having the titles and the
drop-down menus on the same row."

This document is the spec, modelled on IBM Carbon: principles first, then tokens (named for what they do, never for how
they look), then components, each rule with the reason for it and the test that holds it. Where a rule came from one of
Eugene's decisions, the source is the dated entry in `docs/worklog.md`.

Files:

```
file                                  what
------------------------------------  ---------------------------------------------
app/src/design/tokens.mjs             every colour: palettes, fixed colours, the
                                      one chart mapping, the app themes, SYSTEM
app/src/colour-theme.ts               the Settings choice: sets html[data-palette]
scripts/design-themes.mjs             derives and tunes the 8 app themes
scripts/build-tokens.mjs              npm run tokens: writes the CSS regions
scripts/design-check.mjs              contrast and colour-blind measures, limits
scripts/design-preview.mjs            chart-panel previews per palette (phase 1)
tests/design-tokens.test.mjs          regions current, limits, one mapping, guard
tests/phone-compact-layout.test.mjs   the density and one-row rules
tests/phone-style.test.mjs            type scale, 44 px targets, theme contrast
```

## 1. Principles

Each principle says what it is for. The rest of the document applies them.

1. **Glanceable, then exact.** HUD Desk is read in seconds on a phone or in the glasses. A screen shows the answer
   first (the number, the state), the detail behind a tap. Colour helps the glance; words and numbers carry the
   meaning, so nothing depends on colour alone.
2. **Compact by default.** Eugene compacted the first, space-hungry layout by hand (2026-12-12 to 2026-12-15). Space
   is earned: a setting is one row, a hint appears only when it helps, an empty line takes no room. Measured effect
   (beta 1.0.328, 390 px): Settings 3,650 -> 3,097 px, Markets settings 793 -> 560 px, Ollama card 467 -> 323 px.
3. **One row, label left, control right.** The title and its drop-down share one line. Source: 2026-12-14
   settings-compact and news-card; 2026-12-12 Settings > HUD home ("never repeats the field name in any label").
4. **Every target 44 px; the control inside it can be smaller.** A 30 px select sits centred in a 44 px row, so the
   row stays easy to hit while the page stays dense (2026-12-14, "select pills as tall as a row").
5. **Say it once.** No label repeats its group's name, no hint repeats the label, no status repeats the button
   (2026-12-12 pen review: 37 strokes, 5,179 -> 4,772 words).
6. **One accent, one meaning per colour.** The accent marks what you can act on or what is chosen. Green-family means
   gain or done, red-family loss or error, amber/yellow caution; a chart never invents a colour.
7. **Numbers read like a terminal.** Monospace numerals, right-aligned, brackets for negatives, italic for estimates,
   the source on the last line (Eugene's workbooks and the Bloomberg screens he works from).
8. **The glasses decide.** The G2 shows green light in 16 levels on black. Anything that also appears on the glasses
   (chips, the lens preview, the share picture) keeps the glasses' own colours, not the phone theme.

## 2. Colour

### 2.1 Base tokens

A palette defines these 22 tokens for dark and light; nothing else in the app holds a colour. CSS names in brackets.

```
token                 css                 use
--------------------  ------------------  --------------------------------------
ground                --bg                page
surface               --surface           cards, sheets
surface2              --surface-2         fields, segmented track, inner panels
rule                  --line              hairlines between rows, card edges
ruleStrong            --ctl-line          control borders, chart grid, zero line
text                  --text              body, values
muted                 --muted             labels, secondary text, axis labels
accent                --accent            links, selection, focus, on switches
accentInk             --accent-ink        text and icons on a filled accent
positive              --ok                gain/done FILL: dots, spread above 0
positiveText          --ok-text           gain/beat TEXT
negative              --bad               loss/error FILL: dots, Sell band
negativeText          --bad-text          loss/miss/error TEXT
neutral               --neutral           Hold band; no-view states
warn                  --warn              caution FILL (dots)
warnText              --warn-text         caution TEXT
series1..series6      --series-1..6       the one categorical order for charts
```

Fills and text are separate tokens on purpose: on white a bright fill is under 4.5:1, so text uses a darker twin
(rule from 2026-12-01, the light theme). A fill is always next to words that say the same thing.

### 2.2 Fixed colours

These do not follow the palette or the theme, because they ARE that colour whatever the page looks like
(`FIXED` in `app/src/design/tokens.mjs`, CSS `--fixed-*`):

```
token              value     why fixed
-----------------  --------  -------------------------------------------------
g2Black, g2Green   #000000   the glasses' display: black ground, green light;
                   #00ff00   lens chips and the lens preview show values as
g2GreenDim         #2f5f2f   the glasses do
g2Mint             #5fd38d   the held-touch ripple on the lens preview
chipLight*         greens    lens chips on the light theme
blackout(+Hint)    #000000   Black screen: an OLED pixel off, both themes
scene*             greys     the stand-in photo behind the lens preview
recording(+Ink)    #bd272c   the recording banner
markInk            #f2f2f2   the HUD Desk mark on a shared glasses picture
shade, light       b / w     only at a stated opacity: scrims, shadows, ripples
```

### 2.3 The one chart mapping

Every chart role points at a base token (`roleMap(theme)` in `app/src/design/tokens.mjs`). The order is shared: the
first series is the main one everywhere.

```
role (css)              token                      where
----------------------  -------------------------  ----------------------------
--cv-s0..s5             series1..6                 stacked segments, in order
--cv-actual             series1 (= the accent)     EPS / EBIT actual bars
--cv-est                series1, hollow + 18 %     estimate bars (same hue)
--cv-intraday           series1                    session and daily line
--cv-anr-buy            series2 band               ANR Buy
--cv-anr-hold           neutral band               ANR Hold
--cv-anr-sell           negative band              ANR Sell
--cv-anr-tgt            accent (2 px line)         12-month target
--cv-anr-px             text (1 px line)           price
--cv-anr-sp-pos / -neg  positive / negative band   spread above / below zero
--cv-beat / --cv-miss   positiveText / negText     beat and miss figures
```

**The analyst chart's colours are a system choice** (`SYSTEM.chart.anr`, `ANR_STYLES`), because Eugene asked for
Bloomberg's look there (2026-12-18, with a screenshot: "For the analyst Chart, lets follow bloomberg colors ... right
now yours is all greyed out"):

```
style      Buy / Hold / Sell                 target  price   spread
---------  --------------------------------  ------  ------  -------------
grey       greys from the text (1.0.406)     text    grey    positive / neg
series     series 2 / neutral / negative     accent  text    positive / neg
           bands (the table above)
bloomberg  green #22a022 / khaki #bfb07a /   white   yellow  green / red
           red #c0182c, solid bars                   #f5e100
```

Bloomberg measured: bands Buy/Hold 11.3, Hold/Sell 22.9, Buy/Sell 8.6 dE at worst (deuteranopia), so the bands pass the
8 dE limit; the lines are weaker on the khaki Hold band (white target 2.2:1, yellow price 1.6:1; 3.4 and 2.6:1 on green),
as on Bloomberg; the surface halo under each line helps, and the stats table carries every figure. The shipped app keeps
`grey`; the candidate palettes start on `series`; Option 1 uses `bloomberg`.

A band is the colour at `BAND_STRENGTH` over the surface: 40 % on dark, 50 % on light (pastel bands on white lose their
colour-blind separation below 50 %).

**Series 1 is the theme's accent** (Eugene, 2026-12-18: "the bar charts and stacked bar charts are not colored to the
theme colors yet"): amber bars in Terminal Amber, cyan in Neon Rain, mint in Phosphor Mint, and the first segment of
every stack in the same colour.

**Why Buy is series 2, not series 1 or the gain green.** The accent target line would vanish on an accent band, and
amber against red bands collapses on the light theme (measured 3.2 dE). Green Buy against red Sell, both as bands,
collapse for red-green colour blindness (under 4 dE in every candidate). Series 2 (Bloomberg blue in Terminal Amber and
Phosphor Mint, indigo in Neon Rain) against the negative band stays over 8 dE in every vision type. Gains and losses as
numbers stay green and red, with their sign.

Do: give a new chart its colours from this table; add a role here if a chart needs a new one.
Don't: write a colour in chart CSS or code; pick a "nicer" hue for one chart; use the accent for data that is not the
target line.

### 2.4 The legacy mapping

The 'current' palette keeps 1.0.406's chart mapping (`LEGACY_ROLES`): actuals and the session line in the accent,
ANR bands as three greys, the target white. It exists so the app does not change before Eugene picks a theme. It is
the source of the inconsistencies in section 12; choosing any candidate replaces it with the one mapping.

### 2.5 How colours are checked

`scripts/design-check.mjs` measures every palette and theme; `tests/design-tokens.test.mjs` fails a candidate that
misses a limit:

```
limit                       value  basis
--------------------------  -----  ------------------------------------------
text on ground/surface/s2   4.5:1  WCAG 1.4.3
chart marks, fills, borders 3:1    WCAG 1.4.11 (graphical objects)
ANR target on every band    3:1    WCAG 1.4.11
ANR price on every band     4.5:1  1 px line, held to the text ratio
Buy/Hold/Sell bands         8 dE   every vision type; bands also carry %
positive vs negative fills  8.5 dE every vision type; fills sit by a sign
positive vs negative text   6 dE   every vision type; text always has a sign
adjacent series             7 dE   every vision type; stacks have values
```

dE is the OKLab distance x100 after simulating deuteranopia, protanopia and tritanopia (Machado 2009, full severity),
the smallest of the four visions; about 2 is just noticeable, 10 reads as a different colour at a glance.

Results (smallest value per column; `node scripts/design-check.mjs` for every pair):

```
palette/theme         text  marks  tgt/band  px/band  bands  fills  texts  series
--------------------  ----  -----  --------  -------  -----  -----  -----  ------
current/dark           5.1    4.2       5.0      8.4    1.5    6.0    6.0     4.0
current/light          3.1    2.2       3.8     10.7    0.7    5.3    9.2     5.8
terminal-amber/dark    5.2    3.9       3.0      5.4   12.9   30.3   21.1     9.2
terminal-amber/light   4.8    3.6       3.0      8.7   12.6   10.1   10.4    14.4
neon-rain/dark         5.1    3.6       6.3      8.6    8.9   17.5   16.4    15.5
neon-rain/light        4.8    3.1       3.1      9.6   11.6   10.7   10.1    12.9
phosphor-mint/dark     6.0    3.3       3.1      5.2   13.0   23.7    7.4     7.3
phosphor-mint/light    4.9    3.5       3.1      8.7    9.9    8.9   10.4    10.7
```

The 'current' rows measure today's colours under the one mapping (what applying it without new colours would give):
bands 1.5 dE, light gain text 3.1:1, light segment yellow 2.2:1. Today's own legacy bands are greys 5.7 dE apart.

### 2.6 Changing colours

- Switch theme: set `ACTIVE_PALETTE` in `app/src/design/tokens.mjs`, run `npm run tokens`, run the tests.
- Change a value: edit the palette, run `npm run tokens`; the test re-measures every limit.
- A new colour: first look for the token that already means it. If none, add a base token to every palette (or a
  FIXED token if it is not themed), give it a CSS name in `CSS_VARS`, and say here what it is for.
- `tests/design-tokens.test.mjs` fails on a colour literal in `app/index.html`, `app/markets.html`,
  `app/src/markets-entry.css`, `app/src/theme.ts` or the phone and Markets TypeScript outside the generated regions.
  Canvas code (`app/src/glasses-shot.ts`) may state colours, and the test holds each one to a FIXED value.

## 3. Typography

Fonts:

```
role       css var        face                          where
---------  -------------  ----------------------------  ------------------------
body/head  --font-body    HD Mono (app/src/fonts), then  everything on the phone
           --font-head    Roboto Mono, monospace
values     --font-value   the phone's own monospace      tables, chart text,
                                                         prices, lens chips
glasses    (own)          pixel fonts per HUD style      G2 only (docs/hud-home)
```

Type scale: four sizes only (`tests/phone-style.test.mjs` 'four text sizes only'):

```
step  size     role
----  -------  ------------------------------------------------
--s1  12px     notes, hints, legends, axis labels, table figures
--s2  14.5px   body, rows, buttons, section heads in a card
--s3  17.5px   card titles (--card-title), readouts (--readout)
--s4  21.5px   the page title in the header
```

Weights: 400 body; 600 emphasis inside text (totals, an unread title, a selected word); 650 headings
(`--head-weight`). Not used: 500 and 700 appear five times and once today (section 12), and fold into 400/600/650.

Rules: numbers in tables and charts use `--font-value` with `font-variant-numeric: tabular-nums`, right-aligned;
estimates italic and muted; negatives in brackets, never a red minus alone.

## 4. Spacing and layout

Scale (4 px base, with 2 px for hairline gaps):

```
token     value  use
--------  -----  ----------------------------------------------------
(2)       2px    gaps inside a legend, between stacked segments
(4)       4px    tight gaps: icon to word, rows in a list block
--gap     8px    the default gap between controls and cards
--side    12px   page side margin
--pad     12px   card inner padding
(16)      16px   gap between paired columns; section top margin
(24)      24px   gap above the bottom bar; empty-state padding
--row     44px   a list or settings row
--tap     44px   the smallest tap target
--bar-h   53px   bottom bar: 1 px rule + 4 + 44 button + 4
```

Layout: one column, 320 to 412 CSS px (tested at 320, 360, 390 and 412). A card is the unit: `--surface`, radius
`--r`, padding `--pad`, `--gap` below. Two columns only for paired tables (`.cv-pair`, min 232 px each) and the
Connection grid, which falls back to one column under 340 px.

## 5. Shape, borders and elevation

```
token / value   use
--------------  ----------------------------------------------
--r     14px    cards, sheets
--r-ctl 8px     buttons, fields, selects, previews
999px           pills: buttons, the segmented track and its items, chips
50%             round icon buttons, dots
2px             chart keys, bar tops (4 px on the outermost segment)
```

Borders are 1 px: `--line` between rows and around cards that need an edge, `--ctl-line` around controls (3:1 so a
field is findable). Elevation is surface steps, not shadows: ground < surface < surface2. A shadow appears only on
something floating over the page (a toast, a sheet), at `--fixed-shade` 33 %.

## 6. Components

### Rows (the compact unit)

- **Setting row** (`label.row`): label left (`.row-l`, `--s2`, `--text`), control right; min height `--row`.
  A select inside it is 30 px high (`label.row > select`). Tested: 'Settings cards and module pages use compact inline
  rows' and the real-browser geometry test (label and control share one row at 390 px in English and German).
- **On / Off as a select**, not a switch with a hint line, where the choice is binary and the row would otherwise need
  a hint (2026-12-14, Start on the HUD).
- **Two short related fields share a row** (Temperature and unit, 2026-12-12).
- **Value row** (`.pick-row`): label, value (muted, ellipsised, max 70 %), 20 px chevron.
- **List row** (`.glist`, AI Chat Recent): one 44 px line; a 16 px marker column so every title starts on one edge;
  the title ellipsises, the right label is muted and capped at 38 % (2026-12-15 ai-chat-list).
- **Group heading instead of repeated labels**: slots that share a kind sit under one heading with 1..N numbers
  (2026-12-12 HUD home).

### Cards

- `.card`: title row (`.card-h`) holds the title AND its one tool (New chat, Rename, Remove), never a separate line
  (2026-12-14: Recent chats header New chat; Library title-row Rename / Remove; news feed title-row Remove).
- Collapsible cards: the whole title is the toggle, 20 px chevron turning 90 degrees.
- An empty note or status line takes no space (`.note:empty`); a button bar whose buttons are all hidden is not drawn.

### Buttons

```
kind        look                                         use
----------  -------------------------------------------  ------------------
primary     accent fill, accent-ink text, pill, 600       the one main action
secondary   surface2 fill, text, pill, 500 (button.sec)   other actions
text        no fill, accent, underlined on 3 px offset    inline actions:
                                                          Replace / Remove key
icon        44 px round, 22 px icon                       header keyboard,
                                                          Black screen
```

Buttons are pills (999px) at min height `--tap`, label `--s2`. Disabled: opacity .5. One primary per card at most.
Secondary's weight 500 is one of the strays in section 12 (it should be 400 or 600).

### Segmented control and tabs

A pill track (`.seg`, `--surface-2`, 1 px `--line`); the selected item fills with `--sel-bg` / `--sel-ink` (dark: the
accent filled; light: a 13 % accent tint with accent text). The bottom bar's selected module uses the same pair.

### Tables

`.cv-table`: `--font-value`, `--s1`, tabular numerals; header muted with a `--line` rule; figures right-aligned; a
total row weight 600 above a `--ctl-line` rule; estimate rows italic and muted; beat / miss in `--cv-beat` /
`--cv-miss`; the source line (`.cv-source`) is always last.

### Inputs, checks, chips

Fields: `--surface-2`, 1 px `--ctl-line`, `--r-ctl`, 44 px (30 px inside a row). Checks: 22 px box in a full-width
44 px row (`label.check`), accent when on. Saved-secret chip: 22 px high, `✓ Saved on PC`, on the key's own row with
`Replace · Remove key` beside it and one merged hint (2026-12-14, Ollama card 467 -> 323 px).

### Header, bottom bar, sheets, toasts

- Header (`.top`): page title `--s4` left; icon buttons right; their words drop at narrow widths (data-word off).
- Bottom bar: icons only, 44 px buttons, `--bar-h` 53 px plus the gesture inset; the page ends 24 px above it.
- Sheets (`.folder-sheet`): `--surface`, `--r` top corners, backdrop `--fixed-shade` 56 %.
- Toasts and status: `--s1`, muted unless they carry a state (then the state's text token).

## 7. States

```
state      rule
---------  --------------------------------------------------------------
focus      3 px --accent outline, 2 px offset (keyboard only: focus-visible)
selected   --sel-bg / --sel-ink; aria-pressed or aria-current set
pressed    the platform press; no colour of its own
disabled   opacity .5 (button:disabled); the control stays in place
warn       --key-warn fill with --key-warn-ink (keys not arriving)
error      --bad-text words in the row; never a red border alone
```

## 8. Data visualisation

- **Series order** is the ramp order (2.3); a stack lists its segments top-down in the legend with the latest values.
- **Actual vs estimate**: actual filled; estimate hollow (1.5 px stroke) on an 18 % wash of the same hue, value label
  italic and muted. A legend says Actual / Estimate when both appear.
- **Ratings**: Buy / Hold / Sell bands (2.3) behind the target (2 px, accent) and price (1 px, text) lines, each line
  with a surface halo below it; the stats table names each band with its swatch and percentage.
- **Positive / negative**: above / below a zero line; the spread is a band from zero, its top edge drawn in text.
- **Axes**: `--text` axis lines, `--ctl-line` grid and zero, labels `--s1` muted scaled 0.82; the major tick of a year
  in text weight 600; labels thinned so none overlap (`app/src/markets-chart-axes.ts`).
- **Labels**: every column carries its total; a Numbers table under each stack has every figure.
- **No colour without words**: legends name each swatch, tables carry every value.

## 9. Iconography and marks

- Icons are line icons, 2 to 2.25 px stroke, round caps. Sizes: 20 px for chevrons and inline icons, 22 px in icon
  buttons and swipe actions; 12 to 18 px only inside the header's compact buttons (section 12 lists the strays).
- Chevrons are masks (`--chev-right`, `--chev-down`), coloured by the element.
- The HUD Desk mark: `[>_]` in G2 green with the name in `markInk`, on a 62 % shade plate (share pictures). The
  Jarvis globe and the HUD styles' marks belong to the glasses art direction (docs/hud-home/).

## 10. Motion

One duration for UI feedback: 150 ms ease (chevron turns, sheet entry); 160 ms ease-out appears once and folds into it.
Loading pulses run 1 s ease-in-out. The page's moving rules (setup sections, chevrons, swipe rows, the working
pulse) each stop under `prefers-reduced-motion`; a new animation needs the same override. Glasses animations
(power level, Jarvis) have their own timing (docs/hud-home/).

## 11. The G2 glasses

The G2 is monochrome: green light in 16 levels (0..15, `INK_MAX` in `app/src/fine-text.ts`) on black. The phone tokens
map to it by role, not by colour:

```
phone role             glasses ink                       source
---------------------  --------------------------------  -------------------------
text, axes             the level the user set (max 15)    fine-text inkByte
target line            at least 5, 2 rows                 markets-company-glasses
price line             at least 4 (8 scaled), 1 row       markets-company-glasses
ratingBuy/Hold/Sell    3 / 2 / 1 (Buy brightest)          ANR_BAR_INK
positive / negative    no colour: the sign and brackets   company pages
```

The same idea as the phone: Buy / Hold / Sell differ by lightness, lines by thickness and level, gain and loss by sign.

The HUD styles (`app/src/hud-home/styles/`) keep their own art direction and are outside this system; the phone shows
the glasses (lens preview, chips, share picture) in the FIXED G2 colours, never in the phone theme.

## 12. Inventory and inconsistencies (1.0.406)

Every module shares one stylesheet (`app/index.html`) and the same row, card and button classes, so the modules differ
less than the charts do:

```
module      components                              notes
----------  --------------------------------------  -------------------------
Coding      cards, list rows, lens chips, preview   compact since 1.0.328
Mail        list rows, compose rows (inline)        To/Cc/Subject one row
Messaging   list rows, reply rows                   compact since 1.0.328
Reader      library cards, folder rows, news cards  title-row actions
AI Chat     recent list (one-line rows), engine     saved-key chip row
            cards
Markets     watchlist rows, company view charts     own colours per chart
Settings    setting rows, segmented controls, HUD   30 px selects in 44 rows
            home groups
```

Inconsistencies found (each is fixed by choosing a candidate theme or listed as open):

1. ANR bands are three greys 5.7 dE apart (1.2-1.3:1 in contrast), while the segment stacks use five hues: the reason for this system.
2. The ANR target is white and the price grey, while every other chart's main line is the accent.
3. Actual bars and the session line use the accent (the brand colour) as data; segments start with blue.
4. Beat uses the accent, gain text uses `--ok`: two greens for one meaning.
5. Light theme gain text (`--ok` #129a4a) is 3.1 to 3.7:1, under AA; the candidates have a `positiveText` twin.
6. Light segment yellow (#eda100) is 2.2:1 on white.
7. The standalone Markets app (`app/src/markets-entry.css`) had its own nine greens and greys; it now uses the tokens
   (its surfaces moved from green-tinted to the app's neutral greys).
8. Weights 500 (5 rules) and 700 (1 rule) outside the 400/600/650 set.
9. Off-scale spacing: gaps of 3, 5, 6 and 10 px and paddings of 3, 6, 7 and 10 px next to the 4/8/12/16 scale.
10. Radii 6 px and 3 px next to `--r-ctl` 8 px.
11. Icon sizes 12, 16, 18 and 24 px next to the 20/22 px rule.
12. Two durations (150 ms ease, 160 ms ease-out) for the same kind of motion.
13. The held-touch ripple on the lens preview used the mint accent by value (#5fd38d), so a theme change would have
    left it mint; it is now the FIXED `g2Mint` on purpose.

Items 8-12 change layout pixels, so they are left for a pass after the theme pick (one change at a time, with the
compact-layout geometry test as the check).

## 13. Colour themes (the phase-2 candidates)

Superseded on 2026-12-18 by Eugene's pick (section 18); kept in `PALETTES` for the playground and the checks.
Three themes of the ONE system; all meet the limits in 2.5 in dark and light. Previews of the same real screens in
each (Demo data, 360 CSS px) went to Eugene's Telegram on 2026-12-18.

```
theme           accent = series 1   Buy (series 2)   Hold     Sell
--------------  ------------------  ---------------  -------  --------
Terminal Amber  amber #ffa028       blue #4d94ff     neutral  negative
Neon Rain       cyan #2ee6ff        indigo #8b86ff   neutral  negative
Phosphor Mint   mint #5fd38d        blue #4d94ff     neutral  negative
```

- **Terminal Amber**: closest to the Bloomberg Terminal; black, amber accent, warm white text, cyan-green gains.
- **Neon Rain**: Blade Runner 1982 at night; blue-black, cyan and magenta, amber kept for caution.
- **Phosphor Mint**: today's mint accent (the G2 is green), the unified charts with Bloomberg blue first.

Phase 1 (2026-12-18, `scripts/design-options.mjs`) showed four chart-only options; Sodium Street was dropped from the
whole-app round, and its warm haze is closest to Terminal Amber. Orange: Eugene's earlier rule ("the orange lines are
especially a no no", Excel charts, 2026-10-11; "no orange" in the segment palette) is kept in the series of all three
themes; only Terminal Amber's accent (and so its target line) is amber.

## 14. How tokens reach the page

`npm run tokens` writes the default theme (`DEFAULT_THEME`) into the marked regions (`/* design tokens: generated ... */`)
of `app/index.html` (dark in `:root`, light in `html[data-theme="light"]`) and `app/src/markets-entry.css`, and each
other app theme into a third region of `app/index.html` as two rule blocks, `html[data-palette="<id>"]` (dark) and
`html[data-palette="<id>"][data-theme="light"]` (light; the extra attribute outranks the default's light block). The CSS stays
inline in `app/index.html` so the theme applies before the first paint (the inline theme script sets `data-theme`
from the cached choice). `node scripts/build-tokens.mjs --check` and `tests/design-tokens.test.mjs` fail when a region
is out of date.

## 15. System tokens beyond colour

Eugene, 2026-12-18: "fonts also need selection for font type and sizes. buttons need selection. spacing between
buttons. card styles, space between cards. this is a full design system build." Every one of these is now a token in
`SYSTEM` (`app/src/design/tokens.mjs`), with its allowed range in `SYSTEM_SCHEMA`, generated into `:root` by
`npm run tokens`. The values below are 1.0.406's (now `LEGACY_SYSTEM`); since 2026-12-18 the app ships Option 1
(section 18):

```
group    token        shipped   range or choices                css
-------  -----------  --------  ------------------------------  --------------------
type     uiFont       hd-mono   7 fonts (below)                 --font-body, -head
         valueFont    system-   7 fonts                         --font-value
                      mono
         s1..s4       12 / 14.5 10-16 / 12-20 / 14-26 / 16-32   --s1..--s4
                      / 17.5 /
                      21.5
         weights      400 /     body 300-500, strong 500-700,   --w-body, -strong,
                      600 / 650 head 500-800                    --head-weight
button   style        filled    filled, tonal, outline, ghost   --btn-bg, -ink, -line
         radius       999 pill  0, 4, 6, 8, 12, 16, pill        --btn-radius
         height       44        44-60 (never under 44)          --btn-h
         padX / gap   16 / 8    8-28 / 4-24                     --btn-pad, --btn-gap
         weight       600       400-700                         --btn-weight
card     style        flat      flat, hairline, raised          --card-border, -shadow
         radius       14        0-24                            --r
         padY / padX  10 / 12   4-24                            --pad-y, --pad
         gap          8         0-24                            --card-gap
spacing  side         12        4-24                            --side
         row          44        44-64 (compact = 44)            --row
         control      30        24-44 (control in a row)        --ctl-h
         gap          8         2-16                            --gap
         ctlRadius    8         0-16                            --r-ctl
chart    barRadius    4         0-8                             --chart-bar-radius
         barWidth     60 %      30-90 % (stacks 5 points less)  --chart-bar-width
         gridWeight   1         0-2                             --chart-grid-w
         labels       above     above, none                     --chart-labels
```

The chart geometry is read by the renderer (`chartStyle` in `app/src/phone-company.ts`) when a chart is drawn, so the
company view follows it; colour stays CSS. `validateSystem` and `validateTokenSet` check a set against the schema
(the playground's export, and anything applied later).

Fonts (`FONTS`): only HD Mono ships in the app; the others are already in this repo with their licence files
(`design/style-lab/fonts`), or are the phone's own. Choosing a bundled one for the app means adding its file and
@font-face with the licence.

```
id              family                     licence
--------------  -------------------------  ---------------------------------
hd-mono         HD Mono (in the app)       SIL OFL 1.1 (IBM Plex derivative)
plex-mono       IBM Plex Mono              SIL OFL 1.1
roboto-mono     Roboto Mono (variable)     SIL OFL 1.1
chivo-mono      Chivo Mono (variable)      SIL OFL 1.1
departure-mono  Departure Mono             SIL OFL 1.1
system-mono     the phone's monospace      none to bundle
system-sans     the phone's sans (Roboto)  none to bundle
```

## 16. Playground

`docs/design-system/playground.html`: one file, no server, no network. Open it in a browser (double-click). Left: the
menus Theme, Colour, Type, Buttons, Cards, Spacing, Charts. Right: the chosen screen (company view with every chart,
watchlist, Mail list, Settings rows, AI settings, components, type specimen) and the components sheet beside it. Every
change restyles the real screens at once; the company view is redrawn by the app's own renderer with Demo data.

```
key               does
----------------  ------------------------------------------------
Tab / Shift+Tab   next / previous menu title or control
Enter or Space    open or close a menu
Up / Down         change the focused value; on a menu title: next
Shift+Up / Down   bigger steps (numbers; colours by 8 % lightness)
Left / Right      previous / next preview screen
Enter on colour   type a #rrggbb value (Enter keeps, Esc cancels)
Esc               close the keys list, or the menu around the focus
E / L / R         export JSON / dark-light / reset to the preset
?                 the list of keys
```

Presets: the saved options come first (`docs/design-system/options/*.json`, one exported set per file, named by its
`name`; Option 1 is Eugene's export of 2026-12-17 with the analyst chart in Bloomberg colours), then the four
palettes. To add an option: save an export there (add a `name`), run `npm run playground`. An export made before a
token existed is completed with the shipped value (`normalizeSystem`).

Colour themes (the Colour menu's first control, `scripts/playground/colour-themes.mjs`; Eugene, 2026-12-18: "a color
themes drop down just for the colors section"): a theme replaces the 22 colours in dark and light and leaves type,
buttons, cards, spacing and charts as they are; editing one colour shows "Custom (edited)". 32 themes: the four
design-system palettes; from his claude-usage-widget repo the watch-face themes (Claude, IV-22 VFD teal, GitHub Dark,
One Dark, Dracula, Monokai, Nord, Tokyo Night, Solarized, Synthwave, Night Owl) and the widget themes (Neon halo,
Cyberpunk, Tron grid, Midnight blueprint, Arctic glass, Ember, Amber terminal); and Blade Runner 2049 (sodium haze),
Blade Runner (spinner lights), Blade Runner (Tyrell gold), Cyberpunk 2077 (Night City), Cyberpunk (netrunner magenta),
VS Code Dark+, Dark Modern and High Contrast, Bloomberg Terminal (amber) and Bloomberg Launchpad (navy). Each is written
as ground, text, labels, accent, the three states and six series colours; the rest is derived, and any colour under the
readability limits (text 4.5:1, marks 3:1) is moved in lightness, hue kept, until it passes. The colour-blind band and
gain/loss measures are reported in the status line when a theme is picked, not forced: only the four palettes are tuned
to them (most editor themes measure 1-7 dE on the analyst bands; Bloomberg analyst colours, Option 1's choice, do not
use the theme colours).

Colour menu extras (Eugene, 2026-12-18): the colour theme is a native dropdown grouped by source (click to see the
list; Up / Down on it change the theme at once); Value chips (Demo, language and font chips) are G2 green (shipped) or the
theme's accent, and picking a colour theme other than the shipped palette switches them to the theme. Charts: Estimate
outline weight (0.5-3 px, shipped 1.5) thins the hollow estimate bars and their legend key. Share: the share theme, and
a "PDF / image share" screen that previews the share page with the bridge's own stylesheet (section 17).

The mouse works too (menu titles, the − / + beside each value, a click on a choice or colour). Choices are saved in the
browser (localStorage) for the next visit. Export (E or the button) downloads `hud-desk-tokens-<preset>.json` and
shows it to copy: `{ palette, basedOn, exported, colours: { dark, light }, system }`, valid against
`validateTokenSet`. Applying an exported set to the app is the next step (palette into `PALETTES`, system into
`SYSTEM`, `npm run tokens`).

Rebuild after any token, CSS or renderer change: `npm run playground`. Snapshots: the Watchlist, Mail, Settings and AI
screens are DOM snapshots of the running phone preview with Demo data (`scripts/phone-preview.mjs`, Demo mode on), kept
in `.local/design-system/snap/` (gitignored); retake them when those screens change. The previews' own controls are out
of the Tab order, so Tab walks only the menus. Tests: `tests/design-playground.test.mjs` (offline file, every control in
the Tab order, arrows and Shift, presets, reset, export schema, charts following the tokens).

## 17. Shares (Markets PDF and images)

Eugene, 2026-12-18: "we need a design system for the market module pdf and image shares too ... it should be one
integrated system". The Markets share (phone: Share; bridge: `bridge/analysis-share.mjs`) sends a PDF, PNG pages or
Markdown. The PDF and the PNG pages are one HTML page printed by the bridge (`bridge/analysis-layout.mjs`,
`bridge/analysis-print.mjs`); that page is now part of this system, not a second one:

```
part                   source
---------------------  ------------------------------------------------------
colours                the active palette, in the share theme (SYSTEM.share:
                       light by default for paper, or dark)
chart roles            the one mapping (or the legacy one), as on the phone
fonts, sizes, weights  SYSTEM.type; the UI and number fonts are embedded
                       (the print page loads nothing; font-src data:)
chart rules            the phone's own .cv-* rules from app/index.html
chart geometry         the phone renderer's chartStyle defaults
page geometry          A4, 12 x 13 mm margins, header and footer: share-css
```

One stylesheet, `app/src/design/share-css.mjs` (`shareCss`, `chartRulesFrom`, `fontFacesCss`), serves the bridge and
the playground's share preview; `shareDeclarations` in `app/src/design/tokens.mjs` gives its tokens. The Markdown email
keeps inline monospace styles, because mail clients do not read CSS variables.

What changed from 1.0.411's print page: it had its own greys, Arial and Consolas, and 11.5 / 13 / 22 px sizes, and took
only the .cv rules from the phone. Since the chart colours moved into the token region of :root, those rules alone would
have printed the charts without their series and band colours. It now prints in HD Mono at the type scale, with every
chart colour. Tests: `tests/design-tokens.test.mjs` (the share page carries the tokens, the embedded font and the phone's
chart rules; no colour literal in the share layout or stylesheet), `tests/company-share.test.mjs` (the real print of a
PDF and PNG pages, unchanged and passing).

### 17.1 Print type scale (A4 shares)

Eugene, 2026-12-18: "In Excel or Word I just select everything and change the font size ... maybe we need to extend our
design system"; "ONE unified standard: one size for titles, one for body, one for labels". The share does not use the
phone's pixel sizes. `SYSTEM.print.base` (pt, default **9**, Excel's body size; range 7 to 12) is the one control; every
other size derives from it (`PRINT_STEPS`, `printDeclarations` in `app/src/design/tokens.mjs`):

```
token        value at 9 pt          used for
-----------  ---------------------  -------------------------------------------
--pt-title   base + 2 pt  = 11 pt   page title, section heads, chart titles
--pt-base    9 pt (the one token)   tables, valuation, multiples, legends, text
--pt-small   base - 1.5 pt = 7.5 pt chart values and axis ticks, notes, footers
--pt-gap     base x 1.6   = 14.4 pt space between stacked or side-by-side
                                    blocks (tables, charts), vertical and horizontal
```

`printDeclarations` also points the phone's `--s1..--s4` at these (small, base, title, title), so the `.cv-*` rules the share
shares with the phone print in the scale; the phone's `:root` carries none of it. No block has its own size. Chart text is
SVG, drawn in its own units and scaled to its column, so `paginateAnalysis` sets `--svg-k` (1 / the scale the page gives
each SVG) and `.cv svg text` is `--s1 * --svg-k`: an axis tick and a value label print at exactly `--pt-small`. The phone's
0.82 tick shrink is dropped in print. Layout follows the standard, in this order: a block that fits at the standard size
fits; if not, rows or columns shift or the layout re-flows; lowering the standard (the one base token) is the last resort,
never one table. Where the standard leaves room, tables that sat in two rows share one row (the two segment tables).
Hard-coded sizes left: none in `share-css.mjs`, the chart renderers or `paginateAnalysis`; the email HTML in
`bridge/analysis-layout.mjs` keeps its `font-size` in px because mail clients read neither CSS variables nor pt reliably.
Test: `tests/company-share.test.mjs` prints the demo at base 9 and 12 and requires the PDF text to be exactly the three sizes
at each, on their roles. The playground's Share menu has the base size.

### 17.2 FY | LTM divider

Where an LTM bar follows fiscal-year bars (the EBIT chart; the EPS chart when it has one), a hairline stands in the
half-slot gap between the last FY bar and the LTM bar, because they are separate series: `--ctl-line` (the grid rule colour),
1 px, dashed 3 3 (`.cv-divider`, `barChart` in `app/src/phone-company.ts`). The same rule holds on the A4 share and the phone
(one renderer) and on the glasses (`drawBarChart` in `app/src/markets-company-glasses.ts`: a dotted line of 1 x 2 px dashes in the
rule ink). No LTM bar, no divider.

## 18. The shipped system and the colour themes (2026-12-18)

Eugene, 2026-12-18: "For evertying but the following adjustments, i want Option 1: multiple color themes selectable ...
i want tokyo night, nord, night owl, Tyrell Gold, cyberpurnk (netrunner megenta), VSCode dark Modern. Bloomberg Terminal
Amber and bloomberg terminal navy. analyst colors always stay on bloomberg."

- **System**: `SYSTEM` = Option 1 (`docs/design-system/options/option-1.json`): the phone's sans font, type 12 / 14.5 /
  16.5 / 20 px, ghost buttons with 16 px corners, raised cards with 4 px corners, 2 px gaps between controls, square
  bars at 90 % of their slot, 0.5 px gridlines. Added to his export: the analyst chart is `bloomberg`, the estimate
  outline 1.5 px (the token did not exist when he exported), value chips follow the theme, shares print light.
  1.0.406's system is `LEGACY_SYSTEM`.
- **Colour themes**: eight `PALETTES` entries marked `app: true`, in Settings order (`APP_THEMES`). The user chooses one in
  Settings > Appearance > Colour theme (one compact row, saved like Appearance, shared with Demo mode); Light / Dark /
  System still picks the half. `DEFAULT_THEME = 'bloomberg-terminal'` (one constant; then `npm run tokens`).
- **Where the colours come from**: each theme's editor colours (`scripts/playground/colour-themes.mjs`), derived to the
  22 tokens with every text 4.5:1 and every mark 3:1, then tuned by `scripts/design-themes.mjs`, which writes the
  literal values into `tokens.mjs` (`node scripts/design-themes.mjs --check` and the tests hold them in step).
  Only derived semantic colours are tuned, never the editors' base colours: gains and losses (moved in lightness, then
  turned toward teal and orange) until they are apart under every colour-vision deficiency, and, in light mode, the
  accent where its text on its own selection tint fell under 4.5:1 (Tokyo Night was 4.497:1).
- **Buy / Hold / Sell** are not theme colours: the analyst chart and its key use Bloomberg's fixed colours in every theme
  (FIXED `bbg*`), measured once (bands at least 8.6 dE apart).
- **Value chips** follow the theme: the accent mixed with 15 % of the text colour on a 12 % accent tint (the plain accent
  fell to 3.98:1 in Netrunner light; the mix is at least 5.00:1 in every theme and mode).
- **Shares** print in the phone's theme: the phone adds `report.palette` when the bridge's `GET /api/markets/share`
  lists it in `palettes` (an older bridge refuses unknown fields, so it gets none and prints its own default); the
  bridge accepts only `APP_THEMES` and prints its default theme for a report without one.
- **Checks** (`tests/phone-style.test.mjs`): text, muted text, links, selection, chips, error and warning text, the
  keyboard warning, field borders and focus rings meet WCAG in every theme, dark and light.

Scores (colour-blind distance, OKLab dE x100, the smallest over normal vision, deuteranopia, protanopia and
tritanopia). Gain / loss fills need 8.5, gain / loss text 6, adjacent series 7. "before" is the derived value, "after"
what ships; **LOW** marks a pair under its limit.

```
theme                mode   fill       text       lowest series pair
-------------------  -----  ---------  ---------  ------------------------
Bloomberg Amber      dark   21.6       21.6       15.9 (4/5)
Bloomberg Amber      light  10.9       12.1        5.0 (2/3) LOW
Bloomberg Navy       dark    7.9->8.9   6.1       10.8 (2/3)
Bloomberg Navy       light   3.3->8.9   7.1        5.8 (2/3) LOW
Tokyo Night          dark    9.0        9.0        7.2 (4/5)
Tokyo Night          light   6.8->8.6   6.8        3.0 (4/5) LOW
Nord                 dark   10.7        2.8->6.3   6.2 (2/3) LOW
Nord                 light   4.7->8.6   2.7->6.1   2.8 (4/5) LOW, also 2/3
Night Owl            dark   17.2       12.3        8.2 (5/6)
Night Owl            light   2.2->9.2   4.1->6.2   7.8 (2/3)
Tyrell Gold          dark   15.9       11.5        8.7 (5/6)
Tyrell Gold          light   7.3->8.7   8.0        4.6 (3/4) LOW
Netrunner Magenta    dark   21.4       21.4       18.3 (1/2)
Netrunner Magenta    light  17.3       14.1        5.3 (5/6) LOW
VS Code Dark Modern  dark    6.2->8.8   4.4->6.2   7.3 (3/4)
VS Code Dark Modern  light   6.2->8.8   6.6        1.9 (5/6) LOW, also 2/3 3/4 4/5
```

Every gain / loss pair now meets its limit. The LOW series pairs are the editors' own colours (stacked segments, which
also carry legend values and a Numbers table), mostly in light mode where the derivation darkens pale colours toward one
another; they are reported, not changed. VS Code Dark Modern light is the weakest (its yellow and grey series meet at
1.9). A visible effect of the tuning: Nord dark's loss text is a pale rose (`#fdc1c4`) to stay apart from its gain green.
`node scripts/design-themes.mjs --report` prints this table.
