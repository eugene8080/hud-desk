# HUD Desk Design System

Updated: 2026-12-18 UTC. Status: the system is in code (tokens, one chart mapping, guard tests); the app still wears its
1.0.406 colours (`ACTIVE_PALETTE = 'current'`) until Eugene picks a colour theme. Three candidate themes are previewed
on the real screens (see 'Colour themes').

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
                                      one chart mapping, the switch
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
--cv-actual             series1                    EPS / EBIT actual bars
--cv-est                series1, hollow + 18 %     estimate bars (same hue)
--cv-intraday           series1                    session and daily line
--cv-anr-buy            series1 band               ANR Buy
--cv-anr-hold           neutral band               ANR Hold
--cv-anr-sell           negative band              ANR Sell
--cv-anr-tgt            accent (2 px line)         12-month target
--cv-anr-px             text (1 px line)           price
--cv-anr-sp-pos / -neg  positive / negative band   spread above / below zero
--cv-beat / --cv-miss   positiveText / negText     beat and miss figures
```

A band is the colour at `BAND_STRENGTH` over the surface: 40 % on dark, 50 % on light (pastel bands on white lose their
colour-blind separation below 50 %).

**Why Buy is series 1 and not the gain green.** Green Buy against red Sell, both as bands, collapse for red-green colour
blindness: measured under 4 dE in every candidate. Series 1 (the main blue / cyan) against the negative band stays
over 9.6 dE. Gains and losses as numbers stay green and red, with their sign.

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
current/dark           5.1    4.2       5.0      8.4    3.4    6.0    6.0     4.0
current/light          3.1    2.2       3.4      9.5    3.8    5.3    9.2     5.8
terminal-amber/dark    5.2    3.9       3.0      5.4   12.9   30.3   21.1    11.2
terminal-amber/light   4.8    3.6       3.0      8.7   12.6   10.1   10.4     7.4
neon-rain/dark         5.1    3.6       4.3      5.8    9.6   17.5   16.4    12.1
neon-rain/light        4.8    3.2       3.0      9.5    8.4   10.7   10.1     8.0
phosphor-mint/dark     6.0    3.3       3.1      5.2   13.0   23.7    7.4     7.9
phosphor-mint/light    4.9    3.5       3.1      8.7    9.8    8.9   10.4     7.4
```

The current palette fails where the inconsistency list says (bands 3.4 dE; light gain text 3.1:1; light segment yellow
2.2:1).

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

1. ANR bands are three greys 3.4 dE apart, while the segment stacks use five hues: the reason for this system.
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

## 13. Colour themes (the candidates)

Three themes of the ONE system; all meet the limits in 2.5 in dark and light. Previews of the same real screens in
each (Demo data, 360 CSS px) went to Eugene's Telegram on 2026-12-18.

```
theme           accent          series 1  Buy/Hold/Sell bands (dark)
--------------  --------------  --------  ----------------------------
Terminal Amber  amber #ffa028   blue      #27436d / #676159 / #601311
Neon Rain       cyan #2ee6ff    cyan      #196679 / #171c2c / #6b2149
Phosphor Mint   mint #5fd38d    blue      #26456e / #606862 / #570d21
```

- **Terminal Amber**: closest to the Bloomberg Terminal; black, amber accent, warm white text, cyan-green gains.
- **Neon Rain**: Blade Runner 1982 at night; blue-black, cyan and magenta, amber kept for caution.
- **Phosphor Mint**: today's mint accent (the G2 is green), the unified charts with Bloomberg blue first.

Phase 1 (2026-12-18, `scripts/design-options.mjs`) showed four chart-only options; Sodium Street was dropped from the
whole-app round, and its warm haze is closest to Terminal Amber. Orange: Eugene's earlier rule ("the orange lines are
especially a no no", Excel charts, 2026-10-11; "no orange" in the segment palette) is kept in the series of all three
themes; only Terminal Amber's accent (and so its target line) is amber.

## 14. How tokens reach the page

`npm run tokens` writes the active palette into the marked regions (`/* design tokens: generated ... */`) of
`app/index.html` (dark in `:root`, light in `html[data-theme="light"]`) and `app/src/markets-entry.css`. The CSS stays
inline in `app/index.html` so the theme applies before the first paint (the inline theme script sets `data-theme`
from the cached choice). `node scripts/build-tokens.mjs --check` and `tests/design-tokens.test.mjs` fail when a region
is out of date.
