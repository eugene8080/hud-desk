# HUD design guide for Even Realities G2

Updated: 2026-12-31 UTC

Rules for drawing HUDs and glasses pages for Even Realities G2 through the Even Hub SDK. Written for developers and
for LLMs that write G2 code. Each number comes from a HUD Desk measurement or from HUD Desk's code; the source is named
in brackets. "Simulator" means the official Even Hub simulator 0.9.5, which has no Bluetooth link. "G2" means
physical glasses. SDK version: `@evenrealities/even_hub_sdk` 0.0.16.

## 1. The canvas

- The display is **576 x 288 px**, green light on black. The G2 shows the canvas **1:1**: one canvas pixel is one
  panel pixel (display test pattern on G2, 2026-11-09) [`app/src/fine-text.ts`].
- **Black is see-through.** Level 0 emits no light. Every lit pixel covers the wearer's view.
- Brightness is **Gray4: 16 levels, L0 to L15**. Send Gray8 bytes of `level * 17` (L2 = 34, L15 = 255). That byte
  lands on the same level whether the host keeps the high nibble or scales 0-255 onto 0-15 [`inkByte`,
  `app/src/fine-text.ts`]:

```text
Level     Byte  On the G2
--------  ----  ------------------------------------------------------
L0        0     Off: see-through
L1        17    Patchy. Do not use. HUD Desk writes every scaled L1 as 0
L2        34    The lowest level the dimmed panel shows reliably
L3-L15    51+   Shown
```

- Pictures go in **image containers**: at most **4** per page, each **20-288 px wide and 20-144 px high**. Four
  288 x 144 tiles cover the canvas exactly. HUD Desk uses four quadrants: top-left (0, 0), top-right (288, 0),
  bottom-left (0, 144), bottom-right (288, 144) [`FINE_TILES`, `app/src/fine-text.ts`].
- One 288 x 144 tile is **41,472 raw Gray8 bytes**. A full screen is **165,888 bytes** in four serial calls, so the
  four tiles can land at different times [`docs/g2-animation.md`].

Minimal helper for Gray4 bytes and the four full-screen image quadrants:

```ts
// Convert Gray4 level (0..15) to Gray8 byte; drop L1 (patchy on G2).
const inkByte = (level: number) => (level <= 1 ? 0 : Math.min(15, Math.round(level)) * 17);

const QUADRANTS = [
  { name: 'tl', x: 0,   y: 0,   width: 288, height: 144 },
  { name: 'tr', x: 288, y: 0,   width: 288, height: 144 },
  { name: 'bl', x: 0,   y: 144, width: 288, height: 144 },
  { name: 'br', x: 288, y: 144, width: 288, height: 144 },
];
```

### Page limits

A page that breaks one of these limits is refused. HUD Desk checks every page it builds against them
[`PAGE_LIMITS`, `app/src/page-limits.ts`; Even Hub display docs, content limits].

```text
Limit                                    Value
---------------------------------------  -------------------
Containers per page                      12
Text containers                          8
Image containers                         4
List containers                          4
Event-capture containers                 1
Container name                           16 characters
Text on page create or rebuild           1,000
Text on textContainerUpgrade             2,000
List items                               20, 64 bytes each
Menu items                               10, 32 bytes each
Image width / height                     20-288 / 20-144 px
```

Even Hub states the text limits in characters. HUD Desk counts UTF-8 bytes, which is the safe reading for non-Latin
text.

## 2. Native text or drawn text

There are two ways to put words on the G2.

**Native text** (`textObject`, `textContainerUpgrade`): the firmware draws its own font.

- No font or size control. The cell is about **10 x 27 px** [`NATIVE_SIZE`, `app/src/fine-text.ts`].
- Brightness has **5 steps** (SDK `textColor` 0-4), not 16 [`nativeTextColor`, `app/src/fine-text.ts`].
- It is the cheapest update: about **61 ms** per text write on G2 [Section 8].
- The firmware scrolls a text container and moves list focus with **zero** app writes [`docs/g2-animation.md`].

**Drawn text** (pixel fonts in image tiles): you control font, size and layout, but every change costs image writes.

DO:

- Draw pixel fonts **pixel-exact from a glyph table**: no canvas `fillText`, no antialiasing, each font on its own
  pixel grid [`app/src/fine-text.ts`].
- Scale pixel fonts by **whole numbers only**. A 2.5x size draws at 3x [`docs/hud-home/README.md`].
- Prefer **thin fonts with 1 px stems and bars**; thicker strokes bloom and obscure the wearer's view.
- Turn **glow off** around small text. In HUD Desk testing, a 2 px halo added about 2,200 lit pixels around 643 text
  pixels in a single list box, smearing dim list text.
- Drop characters that no font has (emoji) instead of drawing a box [`hudTextFilter`].

DON'T:

- Don't use a font smaller than **Scientifica 5x11** (7 px capitals, 11 px line). It is the smallest font HUD Desk
  ships on the glasses.
- Don't scale a pixel font by a fraction. Switch to an outline font instead (HUD Desk's Large and Larger sizes switch
  pixel-font slots to Blex Mono 400).
- Don't rely on antialiased edges. Partial levels fall below L2 (Section 1) when the user dims the display [Section 5].

### Fonts that work

The pixel fonts HUD Desk ships for glasses pages, smallest first [`app/src/fine-text.ts`]:

```text
Kind           Fonts
-------------  ------------------------------------------------------------
Monospace      Scientifica 5x11, GohuFont 6x11, Terminus 6x12,
               Misc Fixed 6x13, Departure 7x14, Misc Fixed 7x14,
               UW ttyp0 8x15
Proportional   Blex 14, Helvetica 14, Galmuri11, Ark Pixel 16,
               Roboto Mono 14, Cronyx 17, MS Sans Serif 20,
               Helvetica 17, Galmuri14
```

- Departure 7x14 (8 px capitals, 11 px ascent) is the font for voice-assistant text on module pages
  [`KRAKORA_FONT`, `app/src/fine-text.ts`].
- A 7 px cell fills the 574 px inner width exactly: **82 columns** inside a 1 px frame [`fineLayout`].
- East Asian text: a shared **12 x 12** CJK bitmap table is the fallback. Wide characters take two cells.
- Outline fonts on the HUD home (Chakra Petch, Chivo Mono, Roboto Mono, Blex Mono, Doto) are rasterized in the
  browser and snapped to the 16 levels. Their sizes are **capital heights in px** [`docs/hud-home/README.md`].

### Text size presets

HUD home has one phone-wide text size: **Normal 1.0x, Large ~1.15x, Larger ~1.30x** [`docs/hud-home/README.md`].

- Only **small text** (capitals under ~7 px) grows. Large display text (clock, date) stays the same size.
- **Fixed-boxes rule:** every box, bar, dial, rail and margin keeps its Normal position and size. When text grows, a
  list shows fewer rows, a line shortens with an ellipsis, and a tight label drops `%`.

## 3. Layout

- **Keep the centre of the view clear.** HUD Desk's starting design reserves a **180 x 110 px** keep-clear box in the
  middle and a **6 px** safe edge (`global.keepClear`, `global.safe`) [`docs/hud-home/hud-home-design.jsonc`].
- Pixel pages: a **1 px frame**, text from y = 4, a divider, then one status row at the bottom. A proportional font
  keeps **2 px** from the frame on each side [`fineLayout`, `app/src/fine-text.ts`].
- **Every element shows data.** No decoration-only elements: each lit pixel covers the wearer's view.
- **Show fewer rows, not smaller text.**
- Put things that change together in the **same tile**. A one-tile change costs one image write; a change that
  crosses a tile edge costs two.
- An animation goes in **one small image container** or one native text slot, never across all four quadrants
  [Section 8].

## 4. Gray levels the panel shows

As shown in the Gray4 table in Section 1, **L0** is off, **L1** is patchy and dropped to 0, and **L2** (byte 34) is
the lowest level the dimmed G2 panel shows reliably [`DIMMED_DAY_MIN_LEVEL`, `app/src/hud-home/hud-crisp.ts`;
`outputInk`, `app/src/fine-text.ts`; `docs/g2-animation.md`].

DO:

- Draw every lit pixel at **L2 or higher**.
- Use brightness steps for hierarchy: bright for values, dimmer for labels and frames.

DON'T:

- Don't draw faint washes, haze fills or glow at L1-L2. They vanish, or turn into patchy noise.
- Don't expect fewer grays to make the link faster. Four or two grays saved at most 3.3% of compressed bytes on most
  sample pages (15.6% on one page with a patterned background). The link time goes to picture tiles, not to gray
  levels. HUD Desk keeps all 16 levels [`docs/gray-levels.md`, 2026-12-29].

## 5. Extra dimming

Even Realities G2 hardware brightness still feels bright in a dark room, which is why HUD Desk scales gray levels down
in software via **Extra dimming** (**Off and 1-14**; internally, brightness = 15 - Extra dimming).

**The problem.** Scaling an antialiased 16-level render straight down the ramp pushes glyph edges and thin pixel-font
strokes to L1, where they vanish: text loses random pixels. At Extra dimming 7 a plain ramp lost **0-239 glyph pixels
per HUD style** [`docs/g2-animation.md`, Reduced-gray Day].

**Recommended dimming pipeline** [`app/src/hud-home/hud-crisp.ts`]:

- **Off**: the untouched 16-level Day render.
- **Extra dimming 1-9, Night mode off**: the Day layout (inverted pills, solid bars and pointers, the same text) drawn
  on **three tiers, every one >= L2**. L1 = 0.
- **Extra dimming 10-14, and Night mode**: one **binary crisp mask** lit at a single level.

### Reduced-gray Day: tiers per level

`chrome` = frames and rules, `mid` = dim text and fills, `hi` = bright text [`DIMMED_DAY_TABLE`].

```text
Extra dimming   chrome   mid   hi
-------------   ------   ---   ---
1                    3     8    14
2                    3     8    13
3                    3     7    12
4                    3     7    11
5                    3     6    10
6                    3     6     9
7                    2     5     8
8                    2     5     7
9                    2     4     6
```

- Every tier only falls as dimming rises, so no pixel gets brighter when the user dims further.
- Text never falls below the `mid` tier. Source levels 10 and up become `hi`.
- Glyphs are **whole-pixel coverage runs**: a glyph pixel is lit where its coverage reaches half of the glyph's peak.
- Strokes snap to the pixel grid. Warped text is cut at coverage **0.38**.
- L1-L2 haze fills and glow are left out.

### Binary mask: Extra dimming 10-14

The renderer picks glyph pixels from coverage before it assigns brightness, snaps strokes to the pixel grid, leaves
out panel fills and glow, and lights the mask at one level [`hudMaskInk`, `HUD_CRISP_START` = 5].

```text
Extra dimming   Mask level
-------------   ----------
10              L6
11              L5
12              L4
13              L3
14              L2
```

Each pixel of a full-brightness crisp render has the same on/off state at every deep setting.

### Pages other than the HUD

Glasses pages (lists, Reader) scale each pixel by an ink curve. At the deepest settings the peaks are **L3 for
strokes and L2 for stronger edges**, and any pixel that would land below L2 is written as 0, so dim halos do not turn
into solid fill. The curve joins the plain scale at L6 [`outputInk`, `app/src/fine-text.ts`].

## 6. Night mode

Night mode is **Off, On, or Automatic after dark** (local sunset to sunrise from the weather place; without one,
19:00-07:00 phone time) [`docs/hud-home/README.md`].

- It strips every panel fill, frosted wash, grain, bevel, haze and glow to **L0**.
- It draws thin **1 px** dim outlines (**L3-L5**) along each former filled shape.
- Inverted knockout pills become bright text inside bright outlined boxes with an L0 inside.
- It uses the same binary mask geometry as Extra dimming 10-14. With Extra dimming Off the mask is lit at **L12**;
  at Extra dimming 1-9 at the lower of L12 and 15 - dimming; at 10-14 at that setting's mask level
  [`hudMaskInk`].
- Lit-pixel share fell by **up to 81%** on HUD styles with filled panels (24.34% -> 4.65% in one style).
- Night mode Off renders byte-identical to the Day goldens.

## 7. The 0-lost-pixel check

Any G2 app with software dimming can verify that no glyph pixel drops below L2 in ~25 lines of test code:

1. Render your HUD at full Day brightness (`dimming = 0`, `night = false`) and record the **glyph mask** — every pixel
   inside a text run (outline font, pixel font, or warped text) whose Gray4 level is `>= L2` (byte `>= 34`).
2. Render every dimmed Day level (`dimming = 1..14`) and Night variant (`night = true`, `dimming = 0..14`).
3. Assert that for every `(x, y)` in the undimmed glyph mask, the rendered Gray4 level is still `>= L2` (**0 lost
   glyph pixels**).
4. Optionally assert that mid-dimming levels (`1..9`) use only your three tiers, deep dimming (`10..14`) and Night mode
   match your binary mask, and total lit intensity decreases monotonically as dimming rises.

HUD Desk internal check (contributor repo — checks every public HUD style at Extra dimming 1-14, Day and Night;
result: 0 lost glyph pixels in all 12 public styles):

```sh
npm install
npm --prefix app install
node --test tests/hud-dimming-day.test.mjs
```

Related contributor checks: `tests/hud-golden.test.mjs` and `tests/hud-night-mode.test.mjs`.

## 8. Animation and link cost

The G2 receives every update over Bluetooth, **one SDK call at a time**. Frame rate is limited by link time, not by
drawing time.

### Measured on G2 (beta 1.0.337, 2026-12-14)

Each case ran about 5 seconds and awaited every SDK call [`docs/g2-animation.md`].

```text
Update                          fps   ms per update
-----------------------------  ----   -------------
Image 64x64                     8.1           123.7
Image 128x64                    8.1           123.9
Image 192x96                    7.9           126.1
Image 288x144                   6.7           149.5
Native text                    16.5            60.7
Native text over static image  16.2            61.8
```

- An image update costs **about 120-125 ms up to 192 x 96**, whatever its size or position, and **about 145-150 ms at
  288 x 144**. All four quadrants cost **about 600 ms**.
- A native text update costs **about 61 ms**. A static image under it does not slow it.
- Simulator times are much faster (2-9 ms per image). Never set a frame rate from simulator timing.

### The idle-animation lesson (2026-12-30)

The voice assistant's idle mark on the HUD spun with a **145 ms** frame interval, shorter than one 288 x 144 write
(**~150 ms**). The idle loop kept the link **100% busy**, so every swipe waited behind animation frames
[`docs/link-cost.md`, scheduler model with 150 ms writes, 200 swipes per row].

```text
Swipe to last tile, ms                   Median   p90   Max
---------------------------------------  ------  ----  ----
Single swipe, idle animation off            150   300   300
Single swipe, idle on, before               250   537   594
Single swipe, idle on, after                214   300   450
4 swipes 400 ms apart, idle on, before      275   498   550
4 swipes 400 ms apart, idle on, after       150   300   300
```

The fix:

- Idle frames every **300 ms** (HUD Desk idle interval constant: 300 ms). Wake and live animation keep 145 ms.
- A swipe **holds** the idle loop. The page's tiles are urgent and go out back to back. A queued loop frame is refused
  as stale.
- The loop resumes **1.2 s** after the last page acknowledgement (`HUD_SWIPE_SETTLE_MS`).
- Animation pauses when the glasses screen is off or another page is shown.

### Rules

DO:

- Keep an idle animation's frame interval at **2x the write cost or more** (300 ms for a 150 ms tile).
- **Pause animation on page change** and on user input; resume after the page has landed.
- Keep **one write in flight**. Coalesce waiting frames latest-wins, and always deliver the final frame.
- Send **only tiles whose bytes changed**.
- Send text before images. Give page changes priority over list and reader text, then image jobs.
- Animate in **one small container** (~8 fps at <= 192 x 96) or one native text slot (~16 fps).
- Use native list focus and native text scrolling: they move at firmware speed with zero app writes.

DON'T:

- Don't loop an animation at or faster than one write. It starves every other update.
- Don't repaint all four quadrants for a small change. A full repaint is ~600 ms on G2.
- Don't send a spinner tick when nothing changed. A working spinner at 5 ticks/s, with an image and a text update per
  tick, asked for **1,129.7 ms of link time per second**; one small image per tick cut it to 159.8 ms
  [`docs/link-cost.md`].

Estimated page-turn cost (using the open-source Glyph G2 transport model, not timed on G2): **~178 ms with native
text** and **1.11-1.33 s with a drawn pixel font** [`docs/link-cost.md`].

## 9. Native text containers and sectioned scrolling

- **Approximate character grid:** `576 px / ~10 px ≈ 57 columns` by `288 px / ~27 px ≈ 10 rows` (**9 usable rows**
  when you reserve 1 row for a status bar).
- Even Hub accepts up to **1,000** characters of text on page creation and rebuild, and **2,000** on
  `textContainerUpgrade` [Even Hub display docs, content limits].
- HUD Desk splits long text into **900 UTF-8 byte sections**, a budget verified on G2 [`docs/reader.md`].
- Give the scrolling text container `isEventCapture: 1`. The ring and the glasses touchpad scroll the section in place,
  and the firmware scrollbar follows.
- The firmware reports scroll boundaries through `textEvent`. A further swipe at the top or bottom opens the previous
  or next section.
- The SDK has **no viewport offset and no seek** call. A section always opens at its first row. Start a section where
  the reader must land.
- Conversations: when the newest message fits one screen (**nine rows**), the last section holds the last nine rows,
  so the newest message is at the bottom. A newest message longer than a screen starts its own section.

## 10. Checklist for a new HUD style

1. All drawing fits **576 x 288**, in at most **4 image containers** of at most 288 x 144.
2. The centre keep-clear box (**180 x 110**) and the **6 px** safe edge are clear.
3. No text smaller than **Scientifica 5x11** (7 px capitals). Pixel fonts at whole-number scale only.
4. Every lit pixel is **>= L2**. No L1 anywhere.
5. No glow or halo around small text.
6. Every element shows data. Nothing is decoration only.
7. Large and Larger text sizes: boxes stay fixed; lists lose rows; lines shorten with an ellipsis.
8. Night mode: fills, haze and glow go to L0; filled shapes become 1 px outlines.
9. Extra dimming 1-9 uses the three tiers; 10-14 uses the binary mask.
10. The 0-lost-pixel check reports **0** lost glyph pixels for the style across Extra dimming 1-14, Day and Night.
11. A minute tick or one reading change repaints **one tile** where possible.
12. Any idle animation runs at **>= 300 ms** per frame in one container, pauses on page change, and holds on input.
13. Golden images updated on purpose only (`npm run golden:update`), and the diff reviewed.
14. Checked on a physical G2 at Off, Extra dimming 7 and 14, and in Night mode. The simulator has no Bluetooth link
    and does not show the panel's L1 loss.

## Sources

- Even Hub display docs: https://hub.evenrealities.com/docs/build/display#content-limits
- Even Realities display guidance: https://github.com/even-realities/everything-evenhub
- HUD Desk source files named in brackets above: `docs/g2-animation.md`, `docs/gray-levels.md`,
  `docs/link-cost.md`, `docs/reader.md`, `docs/hud-home/README.md`, `app/src/fine-text.ts`,
  `app/src/hud-home/hud-crisp.ts`, `app/src/page-limits.ts`, `tests/hud-dimming-day.test.mjs`.
- Glyph's stock G2 transport model: https://github.com/gabrielevierti/glyph
