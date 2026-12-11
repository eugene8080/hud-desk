# HUD home: design editor

Generated: 2026-12-11

The HUD home is a planned start screen for HUD Desk on the G2: a page you can keep open all the time. It is
styled like an aircraft head-up display (thin green strokes, tapes, boxed readouts, pitch marks, a heading
arc) and keeps the middle of your view clear. Everything is drawn as strokes, with no native text. It shows
no direction or map data.

This folder holds the **editor**. The glasses version comes after the design is settled.

| File | What it is |
| --- | --- |
| `docs/hud-home/hud-home-editor.html` | The editor: one self-contained page. Open it from disk; it needs no server and no network. |
| `docs/hud-home/hud-home-design.jsonc` | The default design, with comments. The editor embeds the same object. |
| `docs/hud-home/previews/*.png` | The default design and three presets, drawn by the editor at 2x in exact G2 levels (invented data). |
| `scripts/check-hud-home-editor.mjs` | Headless browser check of the editor (and `--previews` to redraw the PNGs). |
| `tests/hud-home-design.test.mjs` | Node test of the renderer block, the default design and the presets (part of `npm test`). |

## Slots and fields

The HUD is built from **slots**, like the data fields of a Garmin watch face. Each slot has a **kind** (how
it is drawn) and shows one **field** from a catalogue (what it shows). Change a slot's field to put
Claude usage, the time to the next meeting, the time to the NYSE open or a ticker into the same dial.

### Slot kinds

| Kind | Draws | Size keys | Styles | Extras |
| --- | --- | --- | --- | --- |
| `dial` | Round gauge: 270-degree scale, needle, value in the opening, label below; a second arc marks the warning zone. | `r` | `needle`, `arc`, `both` | `min`, `max` |
| `tape` | Vertical speed-tape: a moving scale with a boxed readout that points at it; a double bar at the top of the range. | `w`, `h` | `left` (scale on its right edge), `right` | `window` (part of the range shown, 0.1-1), `min`, `max` |
| `bar` | Horizontal bar with label and value. | `w`, `h` | `solid`, `cells` (ten boxes, like the usage grid widget), `ticks` | `min`, `max` |
| `readout` | A value: boxed, plain, with the label on the left, or as an icon. | `w` (text clips to it) | `box`, `plain`, `label-left`, `icon` | `label` (show the field's short label) |
| `list` | Rolling text lines with an optional title rule. | `w` | `left`, `right` (alignment) | `lines`, `title` |
| `arc` | The day rose: 24 h as a heading rose (15 degrees an hour), "now" at the caret, meetings as waypoints (diamond + band), sunrise and sunset as rings. | `r` | `rose` | `span` (degrees shown) |
| `modules` | The module tape with the ball (one only): labels on a curved tube, the ball under the selection, like a slip-ball inclinometer. | `w` | `tube`, `caret` | - |
| `ladder` | Faint pitch marks (+-5) framing the clear centre; decoration only. | `w`, `h`, `gap` | `marks`, `marks+centre` | - |

Every slot also has `id`, `field`, `params`, `x`, `y` (the slot's centre), `scale`, `brightness` (G2 level
0-15), `style` and `show`. `min` and `max` replace the field's own range; leave them out for the default.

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
| `day.rose` | Day rose | DAY | rose | | |
| `modules` | Module tape | MOD | modules | | |
| `none` | No data (decoration) | | none | | |

Which kinds take which types: `dial` all numeric types and `cond`; `tape` and `bar` the numeric types
(pct, count, dur, clock, num, chg, temp, bool); `readout` those plus `cond` and `text`; `list` the lists;
`arc` the rose; `modules` the module tape; `ladder` none.

Value formats: durations `45M`, `3H12`, `2D12`; percentages `42%` (`42` inside dials and tapes); changes
`+1.80%` (`+1.8` inside dials); temperatures `21°`. A missing value shows `--`.

## Use the editor

1. Open `docs/hud-home/hud-home-editor.html` in Chrome or Edge (double-click the file).
2. Pick a slot in the **Slots** list or click it on the canvas; drag it to move it. Its form sets show/hide,
   kind, field and field choices, position, size, scale, brightness, style and the kind's extras.
   **Add**, **Duplicate**, **Remove**, and the arrows change the drawing order.
3. **Global**: ink colour, stroke width, glyph size, glow, keep-clear box and safe edge.
4. **Sample data**: edit any value, or press a preset: Busy day (the default), Quiet morning, Near limits,
   Long text, Investor morning (NYSE open countdown, S&P move, two tickers), Coding day (usage dials,
   sessions waiting). A preset also sets the fields of the dial slots `d1`-`d4`.
5. Under the canvas: zoom, **Exact G2 levels** (snaps every pixel to the G2's 16 brightness levels; off =
   smooth), a backdrop (black as on the lens, a drawn sky and horizon, a bright day), guides (the
   keep-clear box in pink, the safe edge in blue) and slot outlines. The warning line lists any text that
   leaves the canvas and any slot that enters the keep-clear box or crosses the safe edge.
6. **Ball left / Ball right**, or the arrow keys, slide the ball along the module tape, as a swipe will.
7. **Design file**: **Export** downloads `hud-home-design.json`; **Import file** and **Apply text below** read
   a design back (comments allowed); **Copy** puts it on the clipboard; **Reset** restores the default.
   To hand a design back, export it (or copy it) and send the file or the text to the agent.

The page keeps your last design, sample data and view in the browser (localStorage), so a reload keeps them.
`hud-home-editor.html#preset=investor-morning` opens on a preset.

## The design file

```jsonc
{
  "version": 1,               // the only version; import refuses others
  "name": "default",
  "canvas": { "w": 576, "h": 288 },
  "global": { "ink": "#4dff7a", "stroke": 1.3, "glyph": 9, "glow": true, "glowSize": 3, "safe": 6,
              "keepClear": { "w": 180, "h": 110 } },
  "slots": [ { "id": "d1", "kind": "dial", "field": "claude.fable", "params": {}, "x": 84, "y": 94, "r": 18,
               "scale": 1, "brightness": 11, "style": "needle", "show": true }, ... ]
}
```

- `global.stroke`: line width in px; glyphs widen it with their size. `global.glyph`: cap height in px at
  scale 1. `global.glow`, `glowSize`: a soft glow (the glasses may draw without it).
- `global.keepClear`, `global.safe`: guides and warnings only. Nothing is drawn for them.
- Slot keys: see "Slot kinds" above. `validateDesign()` in the editor fills a missing key with its
  default, clamps numbers, and refuses an unknown kind, an unknown field, a field the kind cannot show, a
  second module tape and a version other than 1.
- Export writes one slot per line, so a diff shows which slot changed.

## The renderer

The page's script has three parts, marked in the source:

- `HUD-PURE`: the renderer. `drawHud(ctx, data, design)` draws on a 576 x 288 canvas context and returns a
  report (slot boxes, text boxes, warnings). It reads no DOM, no clock and no network; the time comes in
  `data`. It uses only `save`, `restore`, `beginPath`, `moveTo`, `lineTo`, `arc`, `closePath`, `stroke`,
  `fill`, `fillRect`, `setLineDash` and style fields. It also holds the stroke font (digits, A-Z, a-z,
  punctuation, `°` and `…` as polylines on a 4 x 6 grid, fixed pitch), the field catalogue, the slot kinds
  and `validateDesign()`.
- `HUD-SAMPLES`: the invented sample data and the presets.
- The editor (DOM): forms, drag, the G2 level snap, guides, file import and export.

The glasses build lifts `HUD-PURE` as it is (or ports it line for line) and gives it live data.

## The glasses build (later)

Not built yet. The plan, from Eugene's decisions of 2026-12-11:

- The HUD becomes the start screen. A Settings option still offers the module list as the start screen.
- The module tape is the way in: a swipe moves the ball, a click opens that module, and a double-click
  inside a module comes back to the HUD.
- The G2 page is one drawn image (576 x 288) of `drawHud()`, sent again when something changes.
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
- The glasses draw in their own green; `global.ink` only colours the editor preview.

## Checks

- `npm test` runs `tests/hud-home-design.test.mjs`: the renderer block has no DOM or clock use; the `.jsonc`
  equals the embedded default; the default has four or more dials, two tapes, one module tape and nothing
  in the keep-clear box; every preset draws with no text off the canvas; long text is clipped with `…`
  inside its slot; every field resolves; market countdowns; `validateDesign()` refusals and round trip.
- `node scripts/check-hud-home-editor.mjs` opens the page from disk in headless Chromium (no network: every
  host name resolves to nothing) and checks: no console errors and no requests; every control changes the
  preview (each slot of the default design, the global and view controls, and every sample-data control
  on a design that shows every field); presets, ball buttons, the arrow key, add, duplicate and remove;
  export -> import round trip (with comments); a wrong version is refused; every preset with no text off
  the canvas and the centre clear. `--previews` redraws `docs/hud-home/previews/`.
  Browser: `CHROME_PATH`, else Playwright's headless shell under `%LOCALAPPDATA%\ms-playwright`, else Chrome.
