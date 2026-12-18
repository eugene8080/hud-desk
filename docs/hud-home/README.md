# HUD home: design editor

Generated: 2026-12-11 (round 3: Eugene's comments of 2026-12-11, after round 2)

The HUD home is a planned start screen for HUD Desk on the G2: a page you can keep open all the time. It is a
high-tech head-up display: thin precise lines, frames with cut corners, segmented meters, small-caps labels and
dense readouts, drawn as one smooth image in real outline fonts and snapped to the G2's 16 levels of green, with the
middle of your view kept clear. Every element on it shows data: nothing is decoration only. It shows no direction or map data.

This folder holds the **editor**. The glasses version (design v1.2) is described in 'Glasses build v1' below.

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

The glasses build must implement exactly these ids. `params` lists the choices a field needs. All seven styles use
the same usage labels from the field catalogue. Narrow label columns can omit the space before the interval.

| Field id | Label | Short | Type | Range | Params |
| --- | --- | --- | --- | --- | --- |
| `claude.5h` | Claude 5-hour usage | CL 5H | pct | 0-100, warn >= 80 | |
| `claude.week` | Claude weekly usage | CL 1W | pct | 0-100, warn >= 80 | |
| `claude.fable` | Claude Fable weekly usage | CLF 1W | pct | 0-100, warn >= 80 | |
| `codex.5h` | Codex 5-hour usage | CX 5H | pct | 0-100, warn >= 80 | |
| `codex.week` | Codex weekly usage | CX 1W | pct | 0-100, warn >= 80 | |
| `cursor.plan` | Cursor plan usage (monthly) | CR MO | pct | 0-100, warn >= 80 | |
| `cursor.auto` | Cursor Models usage (monthly) | CRC MO | pct | 0-100, warn >= 80 | |
| `cursor.api` | Cursor Other Models usage (monthly) | CRO MO | pct | 0-100, warn >= 80 | |
| `agy.gemini.5h` | Antigravity Gemini 5-hour usage | AG 5H | pct | 0-100, warn >= 80 | |
| `agy.gemini.week` | Antigravity Gemini weekly usage | AG 1W | pct | 0-100, warn >= 80 | |
| `agy.other.week` | Antigravity Claude + GPT weekly usage | AGO 1W | pct | 0-100, warn >= 80 | |
| `time.clock` | Time (hours and minutes, no seconds) | TIME | clock | 0-1440 min | |
| `time.seconds` | Seconds | SEC | count | 0-60 | |
| `time.zone` | World clock | the city code | clock | 0-1440 min | `city`: NYC LAX LON PAR DXB SIN HKG TYO SYD UTC |
| `date` | Date (`FRI 11 DEC`) | DATE | text | | |
| `sun.next` | Sunrise / sunset countdown | RISE or SET | dur | 0-720 min | |
| `sun.progress` | Daylight (sunrise to sunset) | SUN | pct | 0-100% | NIGHT after sunset / before sunrise |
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
| `feed.codingMessages` | Newest coding messages: the latest agent reply per recent session, `workspace: text` | CODE | list | | |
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
- **Pixel fonts**: HUD Desk's own 18, the ones the glasses' small-text pages use (Scientifica 5x11, GohuFont 6x11,
  Terminus 6x12, Misc Fixed 6x13 and 7x14, Departure 7x14, UW ttyp0 8x15, Blex, Dogi 8x8 and Dogi Pixel (Dogica by Roberto Mocci, SIL OFL 1.1), Helvetica 14 and 17, Galmuri11
  and 14, Ark Pixel 16, Roboto, Cronyx 17, MS Sans Serif 20), copied from `app/src/fonts/`. Ids:
  `scientifica`, `gohu`, `terminus`, `fixed`, `departure`, `fixed14`, `ttyp15`, `dogipixel`, `dogi`, `blex14`, `helv14`, `galmuri11`,
  `ark16`, `roboto14`, `cronyx17`, `mssans20`, `helv17`, `galmuri14` (a saved `sony16`, removed 2026-12-18, draws as `helv17`). Drawn pixel for pixel at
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

## HUD styles (2026-12-11)

Rules for every style (Eugene, 2026-12-11/12, from his G2 checks):
- Scale: the Vector Ledger / Archival Index range. Compare a new style side by side with both before release.
- Small-text floor ("Archival Index recipe", formerly Rain Archive, his pick 2026-12-12): Blex Mono (IBM Plex Mono) at weight 400-500, cap
  height at least 4.5 px, level 14-15, black or level <= 1 behind it, no perspective warp below about 6 px cap. A bold
  font at this size plugs the letters' counters (Phosphor Strata's Roboto Mono 700 lists, A/B 2026-12-12).
- Glows (Eugene, 2026-12-12): no glow on open glass. With 16 levels a glow over blank background "looks terrible";
  Archival Index and Veil Meridian have none. A glow inside a panel's own fill is fine (Smoked Optics, Prism Chassis keep
  theirs).
- Slot names in Settings > HUD home are unique within a style (numbered repeats).

A HUD style is a module under `app/src/hud-home/styles/` that implements `HudStyle` (`styles/types.ts`; its header
holds the rules) and is registered in `styles/index.ts`. The app keeps each style's default layout (design-v2 slot
shape), applies this phone's overrides per style, maps markets to Demo securities in Demo mode, dims missing data,
reads only what the slots need, calls `draw(ctx, frame)` and `post(rgba)`, snaps to 16 levels and sends the changed
tiles. The glasses long-press menu and the phone Settings picker offer the seven released styles in
`OFFERED_HUD_STYLES`. Vector Ledger comes first and is the default.
If a saved choice is unavailable, the app selects Vector Ledger and keeps the slot choices of styles that
remain in the registry. Each style keeps
its own overrides (`hud-overrides` for Vector Ledger, `hud-overrides-<id>` for the others) and its own reset.
The selected style is stored as `hud-style`.

Builds with a local private style library expose **Show unreleased HUD styles** under **Help → Advanced**.
It is off by default. Turning it off while an unreleased style is active selects Vector Ledger and retains the installed style's slot overrides.

The HUD's long-press menu also offers **Extra dimming**. HUD Desk scales the finished HUD tiles at the same
output stage as charts, pixel-font pages and pictures.

| Style | Track | Module | Notes |
| --- | --- | --- | --- |
| Vector Ledger | 1 | `styles/vector-ledger.ts` | The editor's designs (v1.2) through the editor's renderer. |
| Capital Maven | 1 | `styles/capital-maven.ts` | Compact Track 1 finance HUD with 24-hour global market-hours clock. |
| Archival Index | 2 | `styles/rain-archive.ts` | Concept 05 (docs/hud-home/track-2.md), procedural (style id kept as `rain-archive`). |
| Smoked Optics | 2 | `styles/smoked-optics.ts` | Concept 01. |
| Phosphor Strata | 2 | `styles/phosphor-strata.ts` | Concept 02. |
| Veil Meridian | 2 | `styles/veil-meridian.ts` | Concept 03. |
| Prism Chassis | 2 | `styles/prism-chassis.ts` | Concept 04. |

These renderers remain registered in `styles/index.ts`. Outline fonts are one shared
bundle (`app/src/hud-home/fonts/`, generated by `scripts/build-hud-home-app.mjs` from `docs/hud-home/fonts/` with
their OFL texts, registered by `hud-fonts-load.ts`): Roboto Mono, Blex Mono, Chakra Petch SemiBold (weight 600) and
Chivo Mono (100-900). The styles' own loaders (`prism-chassis/fonts-load.ts`, `veil-meridian/font-load.ts`,
`smoked-optics/font.ts`) now call it; before 2026-12-11 each bundled its own Chakra copy, and the Prism Chassis and
Veil Meridian loaders were never called, so those two drew in the fallback font. Tests load app modules through
`tests/app-loader.mjs` (every import resolved, every registered style included), so a new style does not break another
style's test. The store HUD, its glasses menu and Settings can be checked on the official simulator
with `scripts/check-hud-styles-simulator.mjs`.

### Archival Index (formerly Rain Archive; style id `rain-archive`)

Drawn procedurally (no concept images in the repo): a borderless HUD with regular micro-dot rain veils down both
edges (levels 1-4, fading inward and towards the band's ends), two datum threads (level 3) with level-9 anchors, a
large clock top left (Blex Mono, the IBM Plex Mono subset, cap 20, level 15, soft bloom and a fog pillow), the date and
a weather line under it (temperature · conditions · humidity), the next meeting on a fog pillow top right ('DESIGN
REVIEW · 24M'), the markets glance under it (exchange countdown, two index moves, a ticker with price and change),
five dot-matrix usage meters (3 rows x 16 cells; label, matrix, percent) and the three newest messages bottom left,
coding alerts bottom right (a filled diamond for waiting, a tick for finished; workspace: title), and the module rail as
a dotted horizon with Roboto Mono labels, a level-15 raindrop under the ball and three fading phosphor dots. Text is
smooth (anti-aliased outline fonts snapped to the 16 levels); dots, meters, marks and the drop are pixel-exact; bloom
and fog are a pass on the finished pixels (`post`). Its 23 slots use the catalogue kinds (readout cells, bar meters,
lists, the rail), so every one is editable in Settings > HUD home with the standard catalogue; cells in one row (the
weather line, the meeting line, a ticker's price and change) join with ' · ' or a space, and a ticker's label is
written once. Missing data dims a cell; long lines are shortened with '…'; emoji are dropped, CJK draws in the
WebView's fallback font (the outline subsets are ASCII). Keep-clear box 300 x 140; measured in the simulator: 94.5 %
of the screen clear glass (the concept: 91.5 %). Coding alerts need the bridge's session list (Orca rows with
`needsYouAt` = waiting, `finishedAt` in the last two hours = finished; new fields `feed.coding` and `coding.done`).
Preview next to the concept: `.local/hud-home-v1/rain-archive-vs-concept.png` (the concept put through the
simulator's display curve, alpha about 255 * (level / 15)^(1/3), so both read alike); `scripts/check-hud-styles-simulator.mjs`
captures every registered style.

## Glasses build v1

Style: "Vector Ledger" (Eugene, 2026-12-11: the name of track 1, the terminal / pixel / aviation designs v1-v1.2; a
proper name, not translated). Settings > HUD home shows 'HUD style: Vector Ledger' (the words around the name in
nine languages). The design format has no style field (`validateDesign()` keeps only its own keys), so the name is
`STYLE` in `scripts/build-hud-home-app.mjs`, generated as `HUD_DESIGN_STYLE` in `app/src/hud-home/hud-design.ts`.

Built 2026-12-11 (worker hud-home-v1; beta 1.0.275). The design was `docs/hud-home/designs/v1-investor.json`
(Eugene's 'Investor' export: "lets go with this for the v1 of the HUD home page"); since 2026-12-11 the app bundles
`docs/hud-home/designs/v1.1-investor.json` (the two lists 9 px up, so a full 4-line list stays on the screen), and
since Eugene's look at the MSG box the same day `docs/hud-home/designs/v1.2-investor.json`: glow off (its 2 px halo
smeared the small, dim list text: in the MSG box about 2,200 halo pixels around 643 text pixels) and the two lists at
brightness 15 (text level 7 -> 9, names 13 -> 15). Slot ids unchanged, so phone overrides carry over. Code: `app/src/hud-home/`.

### What the glasses show and how it is drawn

- One 576 x 288 picture, the SDK's four 288 x 144 image tiles (as the Markets company pages). Each frame:
  `drawHud()` on a canvas in the WebView, `applyGlow()` on the finished pixels, the editor's 'Exact G2 levels'
  snap (`round(value / ink * 15)`), then the user's Extra dimming (a level scales by `level / 15`; a lit pixel
  never turns off). Only the tiles whose pixels changed are sent (the ball moving on the rail sends one tile).
- Redrawn at every minute boundary (the clock and the countdowns) and when a reading changes. Nothing is drawn
  or read while another page is on the glasses.
- The renderer is the editor's `HUD-PURE` block, unchanged: `scripts/build-hud-home-app.mjs` copies it into
  `app/src/hud-home/hud-pure.mjs` (inside `createHud(HUD_FONTS, HUD_VECTOR_FONTS)`), the design into
  `app/src/hud-home/hud-design.ts` (the file named by `DESIGN` in the script), and the outline fonts the design names into `app/src/hud-home/fonts/`
  (with their OFL texts) plus their metrics into `vector-metrics.ts`. `--check` tells if any copy is out of date
  (`tests/hud-home.test.mjs` runs it). After the editor's renderer or the chosen design changes, run
  `node scripts/build-hud-home-app.mjs` and commit the result.
- The app replaces two field readers on its own copy (not in the block): `market.open` and `market.close` read the
  real exchange calendar (below) instead of the editor's sample maths.

### Fonts

| Font in the design | On the glasses |
| --- | --- |
| `scientifica` (values and labels) | HUD Desk's own Scientifica table (`app/src/fonts/glyphs.ts`), converted at start to the editor's table format (`app/src/hud-home/hud-fonts.ts`, the generator's conversion line for line); nothing is duplicated. A test checks the conversion equals the editor's embedded table. |
| `robotomono` (the module rail) | The editor's outline font: the same subset TTF, bundled (Vite `?inline`, 28.6 kB) and registered with `FontFace` (weight range 100-700), drawn with `fillText` and then snapped to the 16 levels, exactly as the editor's pixel render with an outline font. |
| `blexmono` (the clock, text size 2) | The same: the editor's Blex Mono subset (19.2 kB). HUD Desk's `blex14` is a different thing (IBM Plex Mono rasterised at 14 px for the list pages), so it is not used here. |

A design that names another outline font draws that slot in the renderer's fallback until its id is added to
`BUNDLED` in the build script.

### Navigation (Eugene's decisions of 2026-12-11)

- **Start screen.** Phone Settings > HUD home > **Start on the HUD** picks the first screen on each cold open,
  including in Demo and offline. Turn it off to start on the last available module's list. The phone saves the
  choice as `hud-start`. Reconnecting while the app is open follows the current HUD or module view.
- **On the HUD:** the module rail at the top shows every offered module (`CODE MAIL CHAT READ AI MKTS`, ASCII
  codes in every language: the outline fonts carry ASCII only), the module open last in angled brackets, the
  ball under the one a click opens. A swipe moves the ball one module and wraps between the first and last offered
  modules in either direction. In No-PC mode the rail cycles through the modules available on the phone. A click
  opens the selected module at its kept page and row. A double-click on the HUD closes the app (the way out from
  the glasses, as a module list's double-click was before the HUD). The hold menu offers Extra dimming.
- **Back to the HUD.** Double-click on a module's list (or any page without a way back), press `Esc`, `Backspace`
  or `u` on a list, or press `Ctrl+0` anywhere. The preview's double-tap works like the ring's double-click,
  including to exit from the HUD. `Esc` on the HUD leaves it open.
- **Keys on the HUD:** arrows move the ball, `Enter` opens, `Tab` / `Shift+Tab` move the ball to the next / previous module (wrapping),
  `Ctrl+1..5` open that module directly, `Ctrl+6` the phone's Settings. The Keys page row reads
  'HUD, Modules, Settings  Ctrl+0-5 · 6'.

### Live data per slot

| Slot (field) | Source | When read |
| --- | --- | --- |
| `time` (`time.clock`) | The phone's clock and zone | Drawn every minute; no read |
| `nyse` (`market.open` NYSE), `hkex` (`market.close` HKEX) | `app/src/hud-home/exchanges.ts`: regular sessions in the exchange's own IANA zone (daylight saving from the zone), weekends, the HKEX / SSE / TSE lunch breaks (the HKEX morning counts to 12:00), and a 2026-2027 holiday table with half days for NYSE/Nasdaq and HKEX only. The other eight exchanges of the catalogue know weekends and sessions only. No pre-market or auctions. | Drawn every minute |
| `spx` `ndx` `hsi` (`index.move`), `nvda` `tcnt` (`ticker.price`), `nvdac` `tcntc` (`ticker.change`) | The Markets module's selected source through its own readers and saved-first caches (`markets-desk` `quotesFor`): Bloomberg `SPX Index`, `NDX Index`, `HSI Index`, `NVDA US Equity`, `700 HK Equity` (one detail read each, through the bridge); FMP and Twelve Data + FMP `^GSPC`, `^NDX`, `^HSI`, `NVDA`, `0700.HK`; Twelve Data `SPX`, `NDX`, `HSI`, `NVDA`, `700:HKEX`. Demo mode: invented values. | Per symbol at most every 5 minutes (FMP alone: every 15) and only while its exchange is open, plus one read after each close; none while the source's daily credits are 80 % used or its daily limit is reached. A day of minute ticks reads a US symbol at most 80 times. |
| `msgs` (`feed.messages`, `messages.unread`) | The Messaging module's filtered chat list. The title and count use the list's unread count. The newest incoming message for each shown chat is read again when the chat's activity time changes. | Beeper events trigger a list refresh on the PC. The HUD reads after the bridge detects a change. |
| `feed.codingMessages`, `feed.coding`, `coding.waiting`, `coding.done` | `GET /api/hud/coding-messages` provides recent-session previews for the visible rows and reuses previews for unchanged sessions. The alerts and counts use the Coding list's waiting and finished states. | When the bridge's Coding snapshot changes. |
| `mail.unread` | The Email module's mailbox and label selection. | When the bridge's cached Email data changes. Mail arrival still depends on the bridge's configured Gmail or IMAP refresh interval. |
| `agenda` (`feed.agenda`) | New bridge route `GET /api/hud/agenda?zone=&count=` (`bridge/hud.mjs`, behind the pairing token and the private-host gate, capability `hudAgenda`): today's next timed events in the phone's zone from the calendars AI Chat reads; title, start and end only. | Every 5 minutes |
| `spxarc` (`claude.5h`) | `GET /api/usage` (the Coding Usage page's source): `claude.session.usedPercent` | Every 2 minutes |
| `modules` | The offered modules and the ball | On every change |

- While the HUD is mounted, the glasses are active and the phone page is visible, one paired, private
  `GET /api/hud/changes` waits up to 60 seconds for changes to the shown lists and counts. The bridge checks the
  source revisions about every four seconds while a phone waits. Beeper groups events for one second before
  refreshing its list. Older Beeper versions fall back to refreshing that list about every ten seconds while a
  phone waits. The phone reads only the sources whose revisions changed. When the wait is unavailable, including
  over the public relay, the phone reads those sources every 10 seconds in foreground. A mounted but inactive HUD
  uses the minute cadence. Leaving the HUD stops its reads.
- The phone groups list changes within one second before painting. It sends only changed mounted tiles and shares
  the write queue with Jarvis so the clock and changed lists get turns during the idle animation. The clock has
  its own minute timer and starts no bridge request for the time itself.
- **No data:** a symbol the source cannot give, and every bridge-only slot (messages, agenda, Claude usage) when
  the bridge is not connected (offline, not paired), draw at a dim level (40 % of the slot's brightness) with the
  renderer's `--`. The clock, the countdowns and phone-source markets work without a PC.
- **Demo mode:** invented quotes, messages, agenda and usage (`hudDemoInputs`); no reads. Every index dial and ticker
  slot shows one of Markets' Demo securities instead (`demoDesign`: DEMO500, DEMOTECH, DEMOASIA; FBKM US, CTSO HK, NWTR US,
  RLCD US, TLSP US, WWIM LN, with markets-demo's prices), also when the phone's overrides name real ones; exchange
  countdowns keep their real exchanges. Outside Demo mode nothing is mapped.

### Complications: what each slot shows (Settings > HUD home)

- **Chat/Code names** defaults to **Full**. **Initials** uses the first letters of the first two words, or the
  first two letters of a single word. Spaces, hyphens, underscores, dots and camel-case boundaries split
  words. Emoji and symbols do not count as letters. Names beginning with Chinese, Japanese or Korean letters
  keep up to two characters from those scripts (for example `山田太郎` becomes `山田`). This changes the HUD
  preview lists only. Messaging and Coding pages keep their own labels.
- **Code label** defaults to **Workspace**. Orca previews use the worktree's display name for child worktrees
  and the workspace name otherwise. Plain Claude Code and Codex sessions discovered outside Orca use the
  project folder name (the Git worktree folder for linked checkouts, the Git root for normal checkouts, or the
  session's working folder outside Git). **Session** shows the title used in the Coding page, falling back to
  Workspace for previews from older bridges or sessions without a title. Identical label and text pairs
  appear once. When separate previews share a label, a number before later labels stays visible when the
  renderer clips long names.

Added 2026-12-11 (worker hud-complications, NOT merged), after Eugene's G2 check of 1.0.275: "when I go to settings
there's no way to change these complications. I want to be able to swap the stocks or change the stock exchange",
and "we should always be able to select standard things no matter the style we choose".

- **Phone card:** Settings > HUD home lists every slot of the bundled design by position and what it shows ('Top
  left dial: Index move · S&P 500'), mirror partners side by side. Each row picks the slot's field from the
  standard complications that suit its kind (the renderer's `KINDS[kind].accepts`), and the field's choice:
  exchange, index, or security (the selected Markets source's watchlist, or a symbol typed in that source's form and
  asked of the source once; one without a price is refused with the reason). A change is drawn on the glasses at once.
- **Stored:** per phone, preference `hud-overrides`: `{ "<slot id>": { "field": ..., "params": {...} } }` over the
  bundled design (`app/src/hud-home/hud-catalog.ts`). Only field and params change: position, size, look and the
  mirror link stay the design's, so a pair keeps its layout and each side its own field. Unknown slots, fields the
  kind cannot draw and bad params are dropped on load. 'Reset to v1.2' (the bundled design) clears them. The design file is unchanged; slot
  ids are kept by later design versions, so the overrides carry over.
- **Glasses:** the HUD's hold menu has 'Edit on phone' (opens the card on the phone). No editing on the glasses.
- **Standard complications** (the same for every design):

  | Group | Fields | Source |
  | --- | --- | --- |
  | Time | clock, date, next meeting, time to it, day rose | phone clock; Google Calendar via `GET /api/hud/agenda` |
  | Weather | temperature, feels like, humidity, conditions (icon), wind (km/h), chance of rain, sunrise / sunset countdown | Open-Meteo from the phone (`hud-weather.ts`), every 30 min |
  | Batteries | glasses, phone | SDK device status (the glasses status line's); `navigator.getBattery` (greyed where the WebView lacks it) |
  | Securities | price, change, index move, open / close countdown | the Markets source (`markets-desk` `quotesFor`), the exchange calendar |
  | LLM usage | Claude 5-hour, weekly, Fable; Codex 5-hour, weekly; Cursor plan, Auto (bridge group 'Cursor Models'), API ('Other Models'); Antigravity Gemini 5-hour, weekly, Claude + GPT weekly | `/api/usage` (the Coding Usage page's), every 2 min |
  | Counts | unread Messaging, unread Email, Coding sessions waiting for you | chat list, the Email module's filter, Orca rows with `needsYouAt`; the live refresh rules above apply |

  Only what the shown slots need is read (`designNeeds`). Usage meters show the percentage used and reset interval.
  The existing Cursor and Antigravity dial slots use the same data as Coding Usage. Coding Usage also lists
  the remaining Antigravity buckets and the reset times. See [Coding Usage](../session-reader.md#usage).
- **Weather location:** the phone's GPS (`navigator.geolocation`), asked only when the user picks a weather field
  or presses 'Use my location', rounded to 2 decimals (about 1 km) before it is stored or sent; else a place typed on
  the phone (Open-Meteo geocoding). A refused or missing location is said once on the card ('type a place
  instead'); nothing retries by itself. Without a place the weather slots dim. Units: C or F (default F for a US
  locale), wind always km/h. `app/app.json` asks Even Hub for the `location` permission for this. In the G2
  simulator's WebView (2026-12-11): `navigator.geolocation` and `navigator.getBattery` exist and a request to
  Open-Meteo answers 200 with the network whitelist `[]`. NOT checked: the Even app's WebView on a phone (whether it
  grants geolocation and has the Battery API).
- **Exchanges** (`app/src/hud-home/exchanges.ts`), regular sessions in their own zone; labels are the short names:

  | Short | Exchange | Session (local) | Holidays |
  | --- | --- | --- | --- |
  | NYSE, NASDAQ | New York | 09:30-16:00 | 2026-2027 with early closes |
  | TSX | Toronto | 09:30-16:00 | weekends only |
  | LSE | London | 08:00-16:30 | weekends only |
  | XETRA | Frankfurt | 09:00-17:30 | weekends only |
  | PARIS | Euronext Paris | 09:00-17:30 | weekends only |
  | HKEX | Hong Kong | 09:30-12:00, 13:00-16:00 | 2026-2027 with half days |
  | SSE, SZSE | Shanghai, Shenzhen | 09:30-11:30, 13:00-15:00 | weekends only |
  | TSE | Tokyo | 09:00-11:30, 12:30-15:30 | weekends only |
  | ASX | Sydney | 10:00-16:00 | weekends only |
  | SGX | Singapore | 09:00-12:00, 13:00-17:00 | weekends only |
  | NSE | India | 09:15-15:30 | weekends only |
  | KRX | Korea | 09:00-15:30 | weekends only |
  | TWSE | Taiwan | 09:00-13:30 | weekends only |

  'Weekends only': on that exchange's holidays the countdown runs to an open that does not happen.
- **Indices** (`INDICES` in `hud-catalog.ts`): S&P 500, Nasdaq 100, Dow, Russell 2000, VIX, FTSE 100, DAX, CAC 40,
  Nikkei 225, Hang Seng, Hang Seng Tech, CSI 300, Shanghai Composite, KOSPI, S&P/ASX 200, S&P/TSX, each with its
  Bloomberg yellow key and FMP symbol; Twelve Data only for the US ones. The phone marks an index the selected source
  cannot give ('(not from FMP)'); on the glasses it dims.
- **Text the fonts lack:** the HUD's pixel fonts carry every glyph the app font has plus the app's shared 12x12 CJK
  table (the module lists' fallback), so Chinese, Japanese and Korean messages draw; emoji and anything no font has
  are dropped from the text (`hudTextFilter`), never drawn as a box.
- **HUD text size (`Normal` / `Large` / `Larger`):** one phone-wide preference (`hud-text-size`, default `normal`)
  applying across all seven HUD styles, reachable from both the G2 HUD long-press menu (`Text size`, right next to
  `HUD style`, <= 24 UTF-8 bytes in all nine languages) and phone **Settings > HUD home > HUD text size** (right under
  `HUD style`). `Normal` (`1.0x`) preserves all seven existing Demo goldens byte-for-byte; `Large` (`~1.15x`) and
  `Larger` (`~1.30x`) enlarge only the small text (`< ~7 px` cap) while keeping large display text (**clock and date**)
  fixed. Pixel-font (`scientifica`) slots switch to smooth `Blex Mono 400` with bundled CJK bitmap fallback at
  `Large` and `Larger` so nothing uses non-integer bitmap scaling. **Fixed-boxes rule (Eugene, 2026-12-13):** every
  drawn element (box, panel, blade, bar, gauge, dial, arc, list frame, rail, divider, margin hairline) keeps its exact
  `Normal` position, size, and `keepClear` centre unchanged in both Day and Night modes. Only the small text inside
  grows (contrast `>= 10`): lists show fewer rows, single lines shorten with the existing ellipsis (`…` / `..`), and
  tight bar/ticker labels or values compact or drop `%` while keeping bar lengths intact:

  | Style | Stays fixed | Grows inside fixed Normal elements (Large / Larger) |
  | --- | --- | --- |
  | Vector Ledger | `time` (12.38 px clock), all boxes/dials/bars/arc/rail | `nyse`, 4 dials, `nvda`/`tcnt` boxes, `nvdac`/`tcntc` bars, `msgs`/`agenda` lists (max `7→5→4` rows, smooth Blex Mono), `spxarc`, `modules` rail |
  | Capital Maven | `time` (12.38 px clock), dial, 6 bars, 6 boxes, arc, rail | `nyse`, `mkt_clock` numerals & status, 6 LLM bars (`CL5H` compact), 6 stock boxes (drop `%` if tight), `msgs`/`coding` lists (max `6→5→4` rows), `spxarc`, `modules` rail |
  | Archival Index | `time` (9.75 px), `date` (5.5 px), hairlines, 5 dot-matrix bars, rail ticks | `wx_*`, `mtg_*`, `mkt`, `idx1`/`idx2`/`tkr1`, 5 bar labels/values (`CL5H`), `msgs` (`3→2` rows) & `coding` (`2` rows), `modules` rail & index counter |
  | Smoked Optics | `clock` (14.5 px), `date` (5.5 px), all 5 frosted panes, bars, divider, pill | `wx_*` (omits cloud icon if tight), `mtg_*` (drops `IN` in pill if tight), `mkt_*`, 5 bar labels/values, `msgs` (`3→2` rows) & `coding` (`4→3` rows), `modules` rail |
  | Phosphor Strata | `clock` (13.5 px), `date` (5.2 px), all slabs, 10 bars, pills, rail | `temperature`/`conditions`/`humidity`, `meeting-in`/`meeting-title`, `exchange`, 5 usage & 5 market bar labels/values, `messages`/`coding` lists (max `4→3` rows), `rail` |
  | Veil Meridian | `time` (13.5 px), `date` (4.8 px), arcs, 5 bars, 3 dividers, rail orb | Top canopy wings, 5 usage bar labels/values, 4 right market rows, `msgs` (max `7→6→5`) & `code` (max `6→5→4`), curved `modules` rail |
  | Prism Chassis | `time` (13.5/14.5 px), `date` (5.2 px), all 7 blades, 50 cells, 4 dividers, dock | `wx1..3`, `mtg1`/`mtg2`, `mkt`, 5 usage labels/values, 5 market rows (compact ticker / drop `%`), `msgs` (`3→2` rows) & `code` (`2` rows), `modules` dock |
- **Night mode** (2026-12-13): one phone-wide preference (`hud-night-mode`: `Off` / `On` / `Automatic after dark`,
  default `Off`) applying across all seven HUD styles, reachable from phone `Settings > HUD home > Night mode` (next to
  `HUD text size`) and from the G2 HUD long-press menu (`Night mode`, `<= 24` UTF-8 bytes in all 9 languages, current
  choice marked `[x]`, returns to HUD). Composes cleanly with `HUD text size` and `Extra dimming`, and the phone HUD
  preview follows it automatically.
  - **Automatic after dark**: activates between local sunset and sunrise using the Open-Meteo daily `sunrise`/`sunset`
    already returned for the saved weather place (no new permission or host; also fetched when `Night mode` is
    `Automatic` even on styles without a weather slot). Without a saved weather place, falls back to `19:00–07:00` phone
    local time and displays a one-line note under the phone setting. Minute ticks flip between Day and Night within a
    minute of sunset/sunrise without reopening the HUD.
  - **Night rendering**: strips every panel/box/blade/slab background fill, frosted wash, optical film grain, bevel
    fill, radial haze, and bloom/glow to `L0` (black = see-through on G2), draws crisp thin `1 px` dim (`L3–L5`)
    outlines along any former filled silhouette (including chamfers, Smoked Optics's joined Rail+BR console, and Prism
    Chassis's projected perspective blades & wireframe crystal diamond), and replaces Phosphor Strata's inverted
    knockout pills (`meeting-in` and selected module) with bright text inside bright outlined boxes (`L0` interior).
    `Off` renders byte-identical to all seven Demo goldens.

  | Style | Day lit pixels | Night lit pixels | Reduction | Night changes |
  | --- | --- | --- | --- | --- |
  | Vector Ledger | 3.58% | 3.58% | 0.00% | Already `L0` wireframe; post-pass glow disabled in Night |
  | Capital Maven | 6.08% | 6.08% | 0.00% | Already `L0` wireframe, zero glow |
  | Archival Index | 2.71% | 2.71% | 0.00% | Already `L0` open glass, zero glow |
  | Smoked Optics | 24.34% | 4.65% | −19.69% (−81%) | Pane fills, wash, optical grain, countdown pill fill & blooms → `L0`; 1 px chamfered & joined Rail+BR outlines kept |
  | Phosphor Strata | 21.08% | 7.07% | −14.01% (−66%) | All `L1` slabs → `L0` with 1 px dim outlines (unified date/weather strip); knockout `meeting-in` & selected rail pills → bright outlined boxes |
  | Veil Meridian | 5.43% | 5.43% | 0.00% | Already `L0` open glass, zero glow |
  | Prism Chassis | 32.69% | 7.84% | −24.85% (−76%) | Blade/dock/track fills, bevel fills, glints, pip halo & diamond bloom → `L0`; crisp 1 px perspective blade/dock outlines & wireframe diamond |
- **Checks:** `tests/hud-complications.test.mjs`; `tests/hud-text-size.test.mjs`; `tests/hud-night-mode.test.mjs`; `scripts/check-hud-complications-simulator.mjs` (pictures
  `.local/hud-home-v1/11-14-*.png`: v1, a changed ticker and exchange, weather and battery slots, reset).

### Checks

- `tests/hud-home.test.mjs`: the copies are current; v1 draws every slot with invented data, no text off the
  canvas, nothing in the keep-clear box, no two slots sharing a pixel (each slot drawn alone, its outline texts as
  their boxes), the expected values drawn; long text clipped; missing data dimmed; four tiles in 16 levels, Extra
  dimming caps and never turns a pixel off, only changed tiles; the exchange countdowns (zones and daylight saving,
  weekend, Christmas, the day after Thanksgiving, HKEX lunch, Lunar New Year and its half day, rounding); the
  phone clock; the read limits (a simulated day of minute ticks); the ball; the agenda route.
- `tests/ui.test.mjs` covers both start choices, reconnects, ring swipes, opening a module, returning to the HUD
  from the ring, preview and keyboard, and exiting from the HUD.
- `scripts/check-hud-home-simulator.mjs`: the official G2 simulator in Demo mode; pictures in `.local/hud-home-v1/`.

### Not in v1

- World clocks (`time.zone`) and seconds have renderer support and are unavailable in the phone's field picker.
- Phone 'On your glasses' preview: it mirrors the tiles the glasses get (no separate card).
- A real G2 check (the simulator only so far).

## Checks

- `npm test` compares the 576 × 288, 16-level Demo HUD against `tests/golden/hud/<id>.png` for every
  registered style. The test runs the glasses renderer on a Node canvas with bundled fonts, a fixed clock and
  offline Demo data.
  A mismatch reports the changed pixel count and writes the actual frame and a red pixel diff under
  `.local/golden-diff/`. When a style changes, run `npm run golden:update` on Windows, review the images,
  and commit the updated golden image in the same commit as the style change.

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


## Local HUD styles

Link or copy a private style library into the ignored directory
`app/src/hud-home/styles/private/`. Vite loads each top-level `*.style.ts` entry by its
default export. Each entry satisfies `PrivateHudStyle` from
`app/src/hud-home/styles/private-registry.ts`. Give it a unique stable `id` and a
`factory(hud)` that returns a `HudStyle` with that ID. Use a different suffix for helpers.
The empty directory and a missing directory both yield the seven released styles.

Optional `settings` declare selectors with localized labels and functions to read and
write style overrides. Optional `fields` add catalogue fields to that style's slot pickers.
Use unique field IDs and a `hudF_<field_id>` translation key, replacing dots with
underscores. `strings` maps language tags to translations, with English fallback.
The same contract supplies optional Jarvis rendering, separate image bands, and
HUD motion support. The generic calibration probe remains available in Diagnostics
in builds without a private motion style.

### Phone extras

The same ignored folder can hold phone extras: top-level `*.extra.ts` files whose default
export satisfies `PhoneExtra` from `app/src/phone-extras.ts` (2026-12-16). The public app
has no extra and no markup for one. `main.ts` calls `entitled(unlockedPremiumIds)` with
the premium style IDs the licence unlocks (empty without a licence), mounts an extra the
first time it is entitled, and then switches it on or off with each licence change. A
mounted extra adds its own markup, styles and strings (never the public `data-i18n`),
hides all of it when switched off, and hears `relabel()` on a language change. It gets no
power level hooks: since 2026-12-18 a power level that runs on the glasses shows on the
glasses only, and `main.ts` forwards nothing of it. Each call is guarded, so a failing
extra logs one line and the app goes on. `HUD_PRIVATE_STYLES=0` removes this glob too.

The host also offers `photos.camera()` and `photos.album()` (2026-12-17): one photo through
the Even app's own camera or album UI (SDK `captureImageFromCamera` / `pickImageFromAlbum`),
as base64, or null when the user cancels or refuses. Call them only from a user tap. They
throw where the host has no such call (a browser preview), so an extra keeps a file input
as its fallback. `app/app.json` declares the `camera` and `album` permissions for them, in
public builds too (one manifest for both builds); their descriptions name no extra.

The host also offers three calls for an extra's own power level run (2026-12-18):
`nextReading()` is the glasses' own reading function (`nextPowerLevelReading`), so the saved
prime (seven taps on the version) gives the maximum once on either path; `sound.unlock()`
resumes the shared audio context (call it inside the tap) and `sound.play()` resolves true
only when the sound started; `chat.offered()` and `chat.picker(png, name, done, close)` give
the phone's own chat picker, review and Send for one PNG (the bridge's `POST
/api/chat/share-image`, `image/png`, up to 8 MB; offered when the bridge has Messaging).
The shared context is also resumed at every touch and every return to the page
(`main.ts`), because Android suspends it while the Even app shows its camera.

`npm run beta:update -- "What changed"` uses the installed style library by default.
For a store package from a checkout with the library linked, set
`HUD_PRIVATE_STYLES=0`. For example, in PowerShell:

```powershell
$env:HUD_PRIVATE_STYLES = '0'
try {
  npm run beta:pack
} finally {
  Remove-Item Env:HUD_PRIVATE_STYLES
}
```

The same variable applies when running `beta:update`. The public package builder
uses `app/tsconfig.public.json` and removes the Vite glob before import expansion.
