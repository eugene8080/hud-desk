# HUD home: design editor

Generated: 2026-12-11 (round 3: Eugene's comments of 2026-12-11, after round 2)

The HUD home is a planned start screen for HUD Desk on the G2: a page you can keep open all the time. It is a
high-tech head-up display: thin precise lines, frames with cut corners, segmented meters, small-caps labels and
dense readouts, drawn as one smooth image in real outline fonts and snapped to the G2's 16 levels of green, with the
middle of your view kept clear. Every element on it shows data: nothing is decoration only. It shows no direction or map data.

This folder holds the **editor**. The glasses version comes after the design is settled.

| File | What it is |
| --- | --- |
| `docs/hud-home/hud-home-editor.html` | The editor: one self-contained page. Open it from disk; it needs no server and no network. |
| `docs/hud-home/hud-home-design.jsonc` | The first starting design ("Coder"), with comments. The editor embeds it with the other four. |
| `docs/hud-home/previews/*.png` | Each starting design, and "Coder" at its limits, drawn by the editor at 2x in exact G2 levels (invented data). |
| `docs/hud-home/fonts/` | The outline fonts (subsets of the Garmin faces' fonts, `.ttf`), their metrics (`metrics.json`) and each font's SIL Open Font License text (`<id>-OFL.txt`). |
| `scripts/build-hud-home-vector-fonts.py` | Subsets the Garmin faces' fonts into `docs/hud-home/fonts/`: `python scripts/build-hud-home-vector-fonts.py <folder of the Garmin faces repository>` (fontTools). |
| `scripts/build-hud-home-fonts.mjs` | Writes both kinds of font into the page: HUD Desk's pixel fonts from `app/src/fonts/`, the outline fonts from `docs/hud-home/fonts/` (rerun after either changes; `--check` tells if the page is out of date). |
| `scripts/check-hud-home-editor.mjs` | Headless browser check of the editor, keyboard included (and `--previews` to redraw the PNGs). |
| `tests/hud-home-design.test.mjs` | Node test of the renderer, the starting designs, the fonts and the v1 upgrade (part of `npm test`). |
| `tests/fixtures/hud-home-design-v1.jsonc` | The round-1 default design (version 1), for the upgrade test. |

## Starting designs

The **Start from a design** panel, top right, offers five complete designs (slots, fields, fonts, line weights,
look, mirror pairs). Pick one, then edit it; **Undo the pick** brings back the design you had before. All five use
smooth rendering, Chakra Petch SemiBold for values and Chivo Mono for labels; their left and right rings, tapes,
bars and lists are mirror pairs.

| Design | What it shows |
| --- | --- |
| Coder | Claude 5-hour and weekly tapes, four usage rings (Fable, Codex, Cursor, Antigravity), coding feed, sessions waiting, next meeting, two usage bars, a Claude 5-hour arc meter. |
| Investor | Time to the NYSE open, index rings (S&P 500, Nasdaq 100, Hang Seng), time to the HKEX close, two tickers with price frames and change bars, messages, agenda, an S&P move arc meter (fills from zero). |
| Minimal | Clock, date, temperature and conditions, next meeting, a thin Claude 5-hour arc. |
| Day planner | Rings for the next meeting, sunrise or sunset, temperature and rain; agenda; messages; two world clocks; wind; the day rose. |
| Everything | A dense page: both tapes, six rings, temperature, weather icon, messages, coding, next meeting, mail cells, phone battery, the day rose. |

## Slots and fields

The HUD is built from **slots**, like the data fields of a Garmin watch face. Each slot has a **kind** (how
it is drawn) and shows one **field** from a catalogue (what it shows). Change a slot's field to put
Claude usage, the time to the next meeting, the time to the NYSE open or a ticker into the same ring.

### Slot kinds

| Kind | Draws | Size keys | Styles | Extras |
| --- | --- | --- | --- | --- |
| `dial` | Ring meter: a 270-degree ring open at the bottom, value in the centre, label under the opening. The warning zone shows as longer marks or a short outer arc; a change fills from zero. | `r` | `segments` (radial marks lit to the value), `arc` (a value arc in a thin track), `needle` | `min`, `max` |
| `tape` | Vertical tape: a moving scale with a pointer readout; a double bar at the top of the range; a second line beside the scale over the warning zone. | `w`, `h` | `left` (scale on its right edge), `right` | `window` (part of the range shown, 0.1-1), `min`, `max` |
| `bar` | Bar meter with label and value above it; a mark under it where the warning zone starts (a change: a zero mark). | `w`, `h` | `segments` (slanted cells), `solid`, `cells` (ten boxes), `ticks` | `min`, `max` |
| `readout` | A value: in a frame of the slot's width with cut corners and the label set into its top edge, plain, with the label on the left, or as an icon. | `w` (text clips to it) | `box`, `plain`, `label-left`, `icon` | `label` (show the field's short label) |
| `list` | Text lines under a title row: label, a rule, and the count (unread messages, coding sessions, meetings). | `w` | `left`, `right` (alignment) | `lines`, `title` |
| `arc` | Arc meter: a wide, shallow arc (x, y is its apex) with radial marks lit to the value, the range at its ends and a framed readout under the apex. Any numeric field. With the field `day.rose` it is the day rose instead: 24 h at 15 degrees an hour moving past "now", meetings as bands with a diamond, sunrise and sunset as rings, the time under the "now" caret. | `r` | `segments`, `line` (meters only) | `span` (degrees shown), `min`, `max` |
| `modules` | The module tape (one only): the module names, the open one in angled brackets, a rail with the ball (a slanted block) that a swipe slides along. | `w` | `rail`, `caret` | - |

Every slot also has `id`, `field`, `params`, `x`, `y` (the slot's centre; an arc's apex), `scale` (text size,
0.5-4), `line` (line weight, 0 = global), `font` and `labelFont` ("" = global), `weight` (0 = global), `mirror`
(the partner's id, or ""), `brightness` (G2 level 0-15), `style` and `show`. `min` and `max` replace the field's
own range; leave them out for the default.

Round 1's pitch marks (`ladder`) and the `none` field were decoration only. They are gone; an imported version 1
design drops them (see "Version 1 files").

### Field catalogue

The glasses build must implement exactly these ids. `params` lists the choices a field needs. Short labels
follow the Garmin faces' complications where they match (`Claude 5-hour usage` / `5H`, `Humidity`,
`Wind speed`, `Chance of rain`).

| Field id | Label | Short | Type | Range | Params |
| --- | --- | --- | --- | --- | --- |
| `claude.5h` | Claude 5-hour usage | 5H | pct | 0-100, warn >= 80 | |
| `claude.week` | Claude weekly usage | 1W | pct | 0-100, warn >= 80 | |
| `claude.fable` | Claude Fable weekly usage | FA | pct | 0-100, warn >= 80 | |
| `codex.5h` | Codex 5-hour usage | CX5H | pct | 0-100, warn >= 80 | |
| `codex.week` | Codex weekly usage | CX1W | pct | 0-100, warn >= 80 | |
| `cursor.plan` | Cursor plan usage (monthly) | PLAN | pct | 0-100, warn >= 80 | |
| `cursor.auto` | Cursor Auto usage | AUTO | pct | 0-100, warn >= 80 | |
| `cursor.api` | Cursor API usage | API | pct | 0-100, warn >= 80 | |
| `agy.gemini.5h` | Antigravity Gemini 5-hour usage | GM5H | pct | 0-100, warn >= 80 | |
| `agy.gemini.week` | Antigravity Gemini weekly usage | GM1W | pct | 0-100, warn >= 80 | |
| `agy.other.week` | Antigravity Claude + GPT weekly usage | AG1W | pct | 0-100, warn >= 80 | |
| `time.clock` | Time (hours and minutes, no seconds) | TIME | clock | 0-1440 min | |
| `time.seconds` | Seconds | SEC | count | 0-60 | |
| `time.zone` | World clock | the city code | clock | 0-1440 min | `city`: NYC LAX LON PAR DXB SIN HKG TYO SYD UTC |
| `date` | Date (`FRI 11 DEC`) | DATE | text | | |
| `sun.next` | Sunrise / sunset countdown | RISE or SET | dur | 0-720 min | |
| `day.rose` | Day rose: time of day, meetings, sunrise and sunset (the `arc` kind only) | DAY | rose | | |
| `meeting.in` | Time to next meeting | MTG | dur | 0-60 min | |
| `meeting.title` | Next meeting | NEXT | text | | |
| `market.open` | Time to market open (`OPEN` while open) | the exchange | dur | 0-600 min | `exchange`: NYSE NASDAQ TSX LSE XETRA EURONEXT HKEX SSE TSE ASX |
| `market.close` | Time to market close (`SHUT` while closed) | the exchange | dur | 0-480 min | `exchange` |
| `ticker.price` | Ticker price | the ticker | num | | `ticker`: a watchlist symbol |
| `ticker.change` | Ticker % change | the ticker | chg | -5 to +5 | `ticker` |
| `index.move` | Index % move | the index | chg | -3 to +3 | `index`: SPX NDX DJI HSI UKX N225 (the sample's) |
| `weather.temp` | Temperature | TEMP | temp | -10 to 40 | |
| `weather.feels` | Feels like | FEEL | temp | -10 to 40 | |
| `weather.humidity` | Humidity | HUM | pct | 0-100 | |
| `weather.cond` | Conditions: sun, cloud, rain, storm, fog, snow (drawn icon) | WX | cond | | |
| `weather.wind` | Wind speed | WIND | num (KMH) | 0-60 | |
| `weather.rain` | Chance of rain | RAIN | pct | 0-100 | |
| `messages.unread` | Unread messages | MSG | count | 0-20 | |
| `mail.unread` | Unread mail | MAIL | count | 0-50 | |
| `coding.waiting` | Coding sessions waiting for you | WAIT | count | 0-5, warn >= 1 | |
| `coding.done` | Coding sessions finished | DONE | count | 0-5 | |
| `battery.glasses` | Glasses battery | G2 | pct | 0-100, warn <= 20 | |
| `battery.phone` | Phone battery | PHONE | pct | 0-100, warn <= 20 | |
| `bridge.connected` | Bridge connected (`OK` / `LOST`) | PC | bool | | |
| `feed.messages` | Message feed: newest unread chats, `sender: text` | MSG | list | | |
| `feed.coding` | Coding notifications: waiting (diamond) or finished (tick), workspace, text | CODE | list | | |
| `feed.agenda` | Agenda: next meetings with start time | AGENDA | list | | |
| `modules` | Module tape | MOD | modules | | |

Which kinds take which types: `dial` all numeric types and `cond`; `tape` and `bar` the numeric types
(pct, count, dur, clock, num, chg, temp, bool); `readout` those plus `cond` and `text`; `list` the lists;
`arc` the numeric types and the rose; `modules` the module tape.

Value formats: durations `45M`, `3H12`, `2D12`; percentages `42%` (`42` inside rings and tapes); changes
`+1.80%` (`+1.8` inside rings); temperatures `21°`. A missing value shows `--`.

## Fonts, rendering, line weight and the look

- **Rendering** (`global.render`): `smooth` (the default) draws an anti-aliased image: lines, arcs, fills and
  outline-font text, at any fraction of a pixel. The G2 shows a picture in 16 grey levels, so the anti-aliasing
  becomes grey levels at the edges, the way a fully drawn HUD image looks right on the glasses, instead of 1-bit
  pixel steps. **Exact G2 levels** under the canvas (on by default) shows that snapped image; off, the unsnapped
  image. `pixel` is crisp pixel art: every line, arc and fill rasterised into whole pixels (Bresenham lines with a
  square brush, arcs one pixel thin at weight 1, scanline fills), no anti-aliasing.
- **Outline fonts** (the default): the Garmin faces' fonts with thickness, all under the SIL Open Font License 1.1
  (each font's own name table says so; the texts are in `docs/hud-home/fonts/<id>-OFL.txt`):

  | Id | Font | Weights | From |
  | --- | --- | --- | --- |
  | `chakra` | Chakra Petch SemiBold (default value font) | 600 | grid face |
  | `chivo` | Chivo Mono (default label font) | 100-900 | grid face |
  | `robotomono` | Roboto Mono | 100-700 | grid face |
  | `blexmono` | Blex Mono: IBM Plex Mono Regular, subset and renamed, as the OFL requires for its Reserved Font Name "Plex" | 400 | shared tools |
  | `doto` | Doto, dot-matrix (roundness pinned to square dots) | 100-900 | terminal face |

  Each is subset to printable ASCII, `°`, `·` and `…` and embedded as base64; the editor registers them with the
  browser. Sizes are capital heights in px (`global.fontSize`, `global.labelSize`, times the slot's text size,
  0.5x-4x in quarter steps); weights apply to the variable fonts (`global.weight`, `global.labelWeight`, and
  `weight` per slot, 0 = global). Widths come from each font's own advance table (kerning off), so a layout
  measures the same in the browser and in the Node test. A value too wide for its ring or tape shrinks (to 70 %)
  before it is clipped.
- **Pixel fonts**: HUD Desk's own 17, the ones the glasses' small-text pages use (Scientifica 5x11, GohuFont 6x11,
  Terminus 6x12, Misc Fixed 6x13 and 7x14, Departure 7x14, UW ttyp0 8x15, Blex, Helvetica 14 and 17, Galmuri11
  and 14, Ark Pixel 16, Roboto, Cronyx 17, MS Sans Serif 20, Sony 8x16), copied from `app/src/fonts/`. Ids:
  `scientifica`, `gohu`, `terminus`, `fixed`, `departure`, `fixed14`, `ttyp15`, `blex14`, `helv14`, `galmuri11`,
  `ark16`, `roboto14`, `cronyx17`, `mssans20`, `helv17`, `sony16`, `galmuri14`. Drawn pixel for pixel at
  whole-number sizes (a 2.5x text size draws 3x). The glasses' native firmware font is not offered: no glyph data
  for it exists outside the glasses, and the HUD home is one drawn image.
- `global.font` is the value font, `global.labelFont` the font of labels and scale numbers; each slot can override
  either. The font lists show the outline fonts first, then the pixel fonts.
- **Line weight**: 0.5-4 px in half steps, `global.line` and `line` per slot (0 = the global one); pixel rendering
  rounds it to whole pixels. Meter values draw one step heavier than the frame.
- **Glow**: a halo of radius 1-3 px around lit pixels, computed on the finished pixels (`applyGlow`), so it is in
  the image the glasses would get, as soft grey levels.
- **The look**: an original high-tech design language: thin lines, frames with two opposite corners cut at
  45 degrees, labels set into the frame's top edge, segmented and slanted meters, angled brackets around the
  open module. It copies no game, film or other G2 app.

## Mirror pairs, snapping and the keep-clear force

- **Mirror pairs** (as in the Garmin grid face's editor): a slot can have a mirror partner of the same kind
  (`mirror`, the partner's id; both name each other). Moving, resizing or restyling one gives the partner the same
  geometry and look mirrored across the vertical centre line: `x -> 576 - x` (x is the centre), same y, sizes,
  text size, fonts, weight, line, brightness and extras, and a `left` style becomes `right`. The partner keeps its
  own field, parameters, range and visibility. **Mirror partner** in the slot form links or unlinks; the slot list
  shows `<> id`; the selected slot's partner is outlined dashed on the canvas.
- **Snapping** (the **Snap** box under the canvas, on by default): while you drag a slot, its left, right, top and
  bottom edges and its centre lines snap to other slots' edges and centre lines and to the canvas centre lines,
  within 4 px, and yellow guides show the lines it meets. Hold **Alt** to move freely. With the keyboard,
  Shift+arrows move 10 px but stop at the first line on the way; plain arrows move 1 px and show the lines the
  slot then sits on.
- **Keep-clear force** (**Keep-clear pushes slots** in Global; the idea of the force charts in Eugene's porttracker
  repo, written here without a library): with it on, the keep-clear box pushes. Growing it pushes the slots in it
  out to the nearer side (a slot on the centre line goes up or down); shrinking it lets them come back. Each slot is
  pulled towards its home position, kept 4 px from slots it was clear of at home, kept inside the safe edge, and
  mirror pairs stay symmetric; the motion animates and settles on whole pixels. Home is where the slots were when
  you turned the force on, or when you press **Make these positions home**. Where there is no room (Coder's and
  Everything's lists sit 2 px from the box, so they can take about 20 px more width and 20 px more height), the
  warning line names what is still inside the box.

## Lists full, errors and warnings

- **Lists full (worst case)** (under the canvas, on by default): every list is drawn with as many lines as it can
  show (`HUD_SAMPLES.fillLists()` pads the message, coding and agenda feeds to 10 items), so the preview shows the
  most a list can take up. The checks draw every design this way. (Beta 1.0.275, Eugene's G2: v1's message list cut
  its 4th line at the bottom edge, because the sample then had three messages.) The sample feeds have six items or
  more, one in Chinese and one with an emoji; the fonts have no such glyphs, so a wide character (from U+1100)
  counts a full em in width.
- **Errors** (white on red, `ERROR:`): text leaving the screen, or a slot whose drawn box crosses the screen edge.
  The checks fail on them for the starting designs. **Warnings**: a slot in the keep-clear box or past the safe
  edge.

## Use the editor

1. Open `docs/hud-home/hud-home-editor.html` in Chrome or Edge (double-click the file).
2. **Start from a design**: pick one of the five (arrows move between them and pick at once).
3. Pick a slot in the **Slots** list or click it on the canvas; drag it (it snaps), or move it with the arrows
   (Shift = 10 px). Its form sets show/hide, kind, field and field choices, mirror partner, position, size, text
   size, value font and weight, label font, line weight, brightness, style and the kind's extras. **Add**, **Duplicate**, **Remove**, and the
   arrows change the drawing order.
4. **Global**: preview ink, rendering, line weight, value font (size, weight), label font (size, weight), glow and
   its size, keep-clear box and its force, safe edge.
5. **Sample data**: edit any value, or pick a preset: Busy day, Quiet morning, Near limits, Long text,
   Investor morning, Coding day. A preset changes the data only, never the design.
6. Under the canvas: zoom, **Exact G2 levels**, a backdrop (black as on the lens, a night city, a bright day),
   guides (the keep-clear box in pink, the safe edge in blue), slot outlines and **Snap**. The warning line lists any
   text that leaves the canvas and any slot that enters the keep-clear box or crosses the safe edge.
7. **Ball left / Ball right**, or `,` and `.`, slide the ball along the module tape, as a swipe will.
8. **Design file**: **Export** downloads `hud-home-design.json`; **Import file** and **Apply text below** read
   a design back (comments allowed; version 1 is upgraded); **Copy** puts it on the clipboard.
   To hand a design back, export it (or copy it) and send the file or the text to the agent.

The page keeps your last design, sample data and view in the browser (localStorage), so a reload keeps them.
`hud-home-editor.html#design=1` opens on the second starting design, `#preset=investor-morning` on a preset.

### Keyboard

Every control is reachable with the keyboard alone (**Keys ?** in the header, or `?`, lists them):

| Keys | Do |
| --- | --- |
| `Tab` / `Shift+Tab` | Next / previous control, top to bottom. A group of buttons (designs, presets) is one stop. |
| Arrows in a group | Designs, sample presets: move and pick at once. The slot list: move and select. |
| A drop-down | One click (or Tab) focuses it without opening it; then Up/Down change it at once. A second click or `Alt+Down` opens the list. |
| A slider | Left/Right; with Shift 10 steps. |
| A number box | Up/Down; with Shift 10 steps; or type. |
| `Enter` / `Space` | Toggle a checkbox, press a button, open or close a panel. |
| Canvas (click it or Tab to it) | Arrows move the selected slot 1 px; Shift+arrows 10 px, stopping at the first line on the way; `[` `]` select the previous / next slot. A mirror partner moves with it. |
| Dragging | Snaps to edges and centre lines; `Alt` moves freely. |
| `,` `.` | Ball left / right (not while typing in a box). |
| `?` | Show or hide the key list. |

After a change rebuilds a form (a new kind or field), the focus returns to the same control, so the arrows
keep working. A control that would change nothing for the selected slot (a label font where nothing has a
label) is not offered.

## The design file

```jsonc
{
  "version": 2,               // version 1 is upgraded on import; any other is refused
  "name": "Coder",
  "canvas": { "w": 576, "h": 288 },
  "global": { "ink": "#4dff7a", "render": "smooth", "line": 1, "font": "chakra", "fontSize": 9, "weight": 600,
              "labelFont": "chivo", "labelSize": 6, "labelWeight": 500, "glow": true, "glowSize": 2, "safe": 6,
              "keepClear": { "w": 180, "h": 110 } },
  "slots": [ { "id": "d1", "kind": "dial", "field": "claude.fable", "params": {}, "x": 82, "y": 96, "r": 19,
               "scale": 1, "line": 0, "font": "", "labelFont": "", "weight": 0, "mirror": "d4", "brightness": 11,
               "style": "segments", "show": true }, ... ]
}
```

- `global.ink`: preview colour only; the glasses draw in their own green.
- `global.keepClear`, `global.safe`: guides and warnings (and in the editor the keep-clear force). Nothing is drawn
  for them.
- Round 3 added `render`, `fontSize`, `weight`, `labelSize`, `labelWeight` (global) and `weight`, `mirror` (slot).
  They have defaults, so a round-2 file still imports (it then renders smooth); the version stays 2.
- Slot keys: see "Slot kinds" above. `validateDesign()` in the editor fills a missing key with its default,
  clamps numbers, rounds text sizes to quarter steps and line weights to half steps, replaces an unknown font
  with the global one, unlinks a mirror that is not a two-way pair of one kind (with a note), and refuses an unknown kind, an unknown field, a field the kind cannot show, a second module tape
  and a version other than 1 or 2.
- Export writes one slot per line, so a diff shows which slot changed.

### Version 1 files

Round 1's files (version 1: stroke font, continuous scale, pitch marks) import upgraded: pitch marks and the
`none` field are removed (the status line says so), `global.stroke` becomes `global.line` (rounded), a slot's
old `scale` multiplies its size keys and becomes the nearest whole text size, ring style `both` becomes
`needle` (`needle` and `arc` stay), the module tape's `tube` becomes `rail`, and the fonts are the defaults (Chakra Petch, Chivo Mono).

## The renderer

The page's script has four parts, marked in the source:

- `HUD-FONTS`: the generated font tables (`const HUD_FONTS`, pixel; `const HUD_VECTOR_FONTS`, outline, with the
  base64 font files).
- `HUD-PURE`: the renderer. `drawHud(ctx, data, design, { mode })` draws on a 576 x 288 canvas context and
  returns a report (slot boxes, text boxes, warnings). `applyGlow(pixels, w, h, design)` adds the glow to the
  finished RGBA pixels. It reads no DOM, no clock and no network; the time comes in `data`. In `pixel` mode
  with pixel fonts it uses only `save`, `restore`, `fillRect` and `fillStyle`. It also holds the field catalogue,
  the slot kinds, `validateDesign()` (with the version 1 upgrade), `mirrorSlot()` and the keep-clear force
  (`forceNodes()`, `forceStep()`, `forceSettle()`).
- `HUD-SAMPLES`: the invented sample data and the presets.
- The editor (DOM): forms, keyboard, drag, the G2 level snap, guides, file import and export.

The glasses build lifts `HUD-PURE` as it is (or ports it line for line), with the app's own font tables in place
of `HUD_FONTS`, the same five outline font files, and gives it live data.

## The glasses build (later)

Not built yet. The plan, from Eugene's decisions of 2026-12-11:

- The HUD becomes the start screen. A Settings option still offers the module list as the start screen.
- The module tape is the way in: a swipe moves the ball, a click opens that module, and a double-click
  inside a module comes back to the HUD.
- The G2 page is one drawn image (576 x 288) of `drawHud()` plus `applyGlow()`, snapped to 16 grey levels,
  sent again when something changes.
- Refresh once a minute (the clock and countdowns) and at once when a value changes (a new message, a
  coding session that starts waiting, a usage update).
- Data sources:
  - LLM usage: the bridge's usage data (the same as Coding's Usage page).
  - Weather: the phone's GPS position, then Open-Meteo (no key). In Hong Kong, HKO through its proxy.
  - Calendar: the bridge's calendar (next meetings for `meeting.*`, `feed.agenda` and the day rose).
  - Markets: the Markets module's selected provider (watchlist tickers, index moves); exchange hours from a
    real calendar (the editor's sample maths has fixed UTC offsets, no daylight saving, no holidays and no
    lunch breaks).
  - Messages, mail and coding: the bridge's Messaging, Email and Coding feeds.
  - Batteries and bridge state: the Even SDK and the app's connection state.

## Checks

- `npm test` runs `tests/hud-home-design.test.mjs`: the renderer block has no DOM or clock use; the page's
  fonts match `scripts/build-hud-home-fonts.mjs --check`; the `.jsonc` equals the first starting design;
  every starting design validates unchanged and draws with every preset, every list full, with no errors, nothing
  in the keep-clear box and nothing past the safe edge; no two slots draw within 4 px of each other (each slot
  drawn alone, labels included, every preset); the starting designs render smooth with outline fonts
  (`fillText`); the five outline fonts are present, each with its OFL text, and the Plex subset carries no
  "Plex" name; pixel mode with pixel fonts draws with `fillRect` only; line weights (global and per slot; whole
  pixels in pixel mode); text sizes in quarter steps (pixel fonts whole) and fonts per slot; mirror pairs (the
  partner's mirrored geometry, one-sided links dropped, every starting pair symmetric); the keep-clear force
  (20 px wider and 20 px taller boxes empty, pairs symmetric, every slot home again after); long text is clipped
  with an ellipsis inside its slot; every field resolves; no decoration-only kind or field; the arc meters any
  numeric field and still draws the day rose; market countdowns; the version 1 upgrade; `validateDesign()`
  refusals and round trip; Eugene's chosen designs import unchanged with no notes: v1 shows
  exactly its known errors (lists off the bottom edge), v1.1 differs from it only in the two lists' y and draws clean
  with every preset, lists full.
- `node scripts/check-hud-home-editor.mjs` opens the page from disk in headless Chromium (no network: every
  host name resolves to nothing) and checks with real key presses: no console errors and no requests; Tab
  reaches every control and Shift+Tab goes back; every control (view, global, each slot of "Coder", every
  sample value on a design that shows every field) changes the preview from the keyboard alone and keeps the
  focus (Snap and 'pushes slots' change behaviour, not the picture, and are checked on their own); one click
  focuses a drop-down and ArrowDown changes it; canvas arrows, Shift+arrows, `[` `]`; a mirror partner follows a
  moved slot; a drag snaps onto a line with its guide, and with Alt moves freely; Shift+arrow stops at a line;
  the keep-clear force by keyboard (20 px wider empties the box, whole pixels, pairs symmetric; back, every slot
  home); arrows
  in the design and preset groups; Undo; `,` `.` and `?`; ball, add, duplicate, remove; export -> import round
  trip of every starting design; a version 1 file imports upgraded; an unknown version is refused; every
  starting design with every preset has no warnings and no two slots within 4 px; the chosen designs import with
  no notes and export the same text, v1 with exactly its known errors, v1.1 with none; "Lists full" fills a short
  list; exact mode has at most 16 levels.
  `--previews` redraws `docs/hud-home/previews/`.
  Browser: `CHROME_PATH`, else Playwright's headless shell under `%LOCALAPPDATA%\ms-playwright`, else Chrome.
