# Minimalist 3-Box HUD Concepts

> **Rejected 2026-12-14.** Eugene: "the minimalist HUDs were no good, scrap them". Kept for reference only; the follow-up is the two-band aviation / Blade Runner brief kept with the unreleased style materials.

Date: 2026-12-14 UTC

## Brief and G2 hardware truth

Following Eugene's physical G2 display speed measurements ([Physical G2 results](../g2-animation.md#physical-g2-results-beta-10337-2026-12-14)) and request (*"go back to the drawing board and create some concept art for minimalistic HUDs that only have two small quadrants and one animated one"*), this study explores **six original minimalist HUD directions** built strictly around **three image containers** on the `576 × 288` G2 display:

- **Exactly three image boxes**: two small static boxes (`<= 288 × 144`, in practice `11.8–20.7 KB` each) and one compact animated box (`<= 192 × 96`, `7.7–11.8 KB`), plus the single blank event-capture layer required by Even Hub. Every pixel outside the three boxes is `L0` clear glass (`0` lit pixels verified across all 62 rendered frames).
- **Zero native text containers for content**: all typography uses HUD Desk's bundled OFL fonts (`Blex Mono`, `Chakra Petch SemiBold`, `Chivo Mono`, `Roboto Mono`, `Doto`) inside the three bitmap regions so the firmware font never breaks the visual voice.
- **8 fps animation budget (`<= 192 × 96`)**: on Eugene's G2, any image up to `192 × 96` acknowledges in **`~121–126 ms` (`~7.9–8.3 fps`)** regardless of screen position, versus `~145–150 ms` (`~6.7–6.9 fps`) at full `288 × 144` — and HUD Desk serializes **one image write at a time** (`app/src/fine-text.ts` / serialized transport). Keeping the static boxes quiet (`1/min` clock/meeting, `1–5 min` quotes/counts) leaves the BLE link completely free whenever the animated box plays a 5–6 frame transition (`~600–720 ms` total at `~8 fps`) and drops first-paint payload from **`165,888 B`** (four full quadrants) to **`33,728–43,776 B` (`-74%` to `-80%`)**.
- **Deep Extra dimming 14 / Night crisp-stroke mode**: beta 1.0.342's crisp render mode (`app/src/hud-home/hud-crisp.ts`) draws Night and dimming 10–14 from solid, fill-free pixel masks at one solid panel level (`L2` at dimming 14), and `app/src/fine-text.ts`'s `scaleGlassPixel(byte, 1)` drops any pixel below `L8` to `L0` while mapping `L8–L12` to `L2` and `L13–L15` to `L3` (`L1 = 0`). Every concept therefore defines a fill-free Night/Dim-14 pass using continuous `1 px` full-coverage strokes (`>= L8`) and solid `L13–L15` typography — compatible with both `hud-crisp.ts`'s single-level mask and `scaleGlassPixel`'s two-tier `L2/L3` curve — so zero frames fracture or vanish at Extra dimming 14.
- **Unobstructed central sightline**: the `180 × 110` centred `keepClear` window (`x = 198..378, y = 89..199`) has **`0` lit pixels** in all six concepts.
- **Synthetic fixtures only**: all concept art uses invented Demo data (`14:32`, `FRI 11 DEC`, `21° CLOUD`, `DESIGN REVIEW · 24M`, `NYSE 1H18`, `SPX +0.8%`, `NDX +1.2%`, `FBKM 184.2 +1.6%`, `Maya: Deck is ready`, `◆ hud-home: Approve`, `CL 5H 42%`, `G2 84%`).

## Where the concept art lives

Concept images stay outside the public repository while Eugene selects a direction:

- Folder: `%OneDrive%\Documents Personal\HUD Desk exports\HUD minimal concepts\`
- Offline HTML board (opens directly from disk): `%OneDrive%\Documents Personal\HUD Desk exports\HUD minimal concepts\minimal-concepts-board.html`
- Contact sheet: `%OneDrive%\Documents Personal\HUD Desk exports\HUD minimal concepts\00-minimal-hud-contact-sheet.png`
- Per-direction presentation boards: `01-twin-bracket-board.png` through `06-dual-shard-board.png`
- Per-direction subfolders (`01-twin-bracket\` .. `06-dual-shard\`):
  - `mood.png` — freely styled `1728 × 864` (3×) POV concept art
  - `g2-576x288-16lvl.png` — exact hardware `576 × 288` 16-level green `(0, level*17, 0)`
  - `g2-576x288-16lvl-sim.png` — perceptual preview of the 16-level Day frame
  - `g2-576x288-boxmap.png` — 2× copy with color-coded 3-box outlines and `keepClear`
  - `g2-576x288-dim14-exact.png` — exact Extra dimming 14 hardware bytes (`L0`, `L2=34`, `L3=51`, `L1=0`)
  - `g2-576x288-dim14-preview.png` — phone-visible preview of the exact `L0/L2/L3` Dim-14 frame
  - `anim-strip.png` — 5–6 frame strip of Animated Box C (Day 16-level + Dim-14 Night)

---

## Side-by-side comparison

| # | Name | Static A | Static B | Animated C (`<= 192×96`) | Total Raw Bytes (vs 4-quad `165.9 KB`) | Box Area | Day Clear | Dim-14 Clear | Animated Box Role (~8 fps) |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: | --- |
| **01** | **Twin Bracket** | `(10,10)` `176×74` | `(390,10)` `176×74` | `(192,240)` `192×40` (`7,680 B`) | `33,728 B` (**-80%**) | `20.3%` | `80.4%` | `97.9%` | Sliding optical vernier module rail + armed Jarvis dot |
| **02** | **Quiet Monolith** | `(12,10)` `212×76` | `(384,202)` `180×76` | `(12,214)` `184×64` (`11,776 B`) | `41,568 B` (**-75%**) | `25.1%` | `81.8%` | `97.4%` | Dedicated Hey Jarvis acoustic ribbon -> live voice caption |
| **03** | **Horizon Slit** | `(10,8)` `228×52` | `(338,8)` `228×52` | `(192,222)` `192×58` (`11,136 B`) | `34,848 B` (**-79%**) | `21.0%` | `79.6%` | `97.7%` | Sliding 3-module iris carousel (doubles as Jarvis prompt) |
| **04** | **Sidecar Dial** | `(8,68)` `144×144` | `(424,68)` `144×96` | `(472,184)` `96×96` (`9,216 B`) | `43,776 B` (**-74%**) | `26.4%` | `97.0%` | `97.5%` | 6-sector horological rotary reticle / Jarvis hex-iris |
| **05** | **Whisper Margin** | `(14,14)` `174×70` | `(14,204)` `182×70` | `(384,220)` `178×54` (`9,612 B`) | `34,532 B` (**-79%**) | `20.8%` | `98.1%` | `98.6%` | Borderless `Doto` 5×24 dot-matrix swipe/alert/Jarvis wave |
| **06** | **Dual Shard** | `(10,202)` `184×78` | `(382,202)` `184×78` | `(192,8)` `192×48` (`9,216 B`) | `37,920 B` (**-77%**) | `22.9%` | `77.4%` | `97.3%` | Top-rim chamfered command beacon (prism rail + Jarvis wake) |

*(All six directions use all 16 G2 levels in Day mode, `0` `L1` pixels at Extra dimming 14, `0` pixels outside their three boxes, and `0` pixels inside `keepClear`.)*

---

## Directions

### 01 — Twin Bracket
*Two razor-thin upper corner ledgers leave the lower two-thirds clear except for a bottom optical vernier module rail.*

- **Spatial idea**: Upper-left + upper-right precision drafting brackets (`Blex Mono` + `Chivo Mono`) anchor calm time/calendar/market status near the top corners while a slim `40 px` optical vernier scale sits at the bottom centre.
- **Box map & update rates**:

| Box | Role | Rect `(x, y, w, h)` | Raw Gray8 | Contents | Update rate |
| --- | --- | --- | ---: | --- | --- |
| **Static A** | Top-left anchor | `(10, 10, 176, 74)` | `13,024 B` | `14:32`, `FRI 11 DEC · 21° CLD`, `G2 84%` 10-tick battery meter | `1/min` (clock/battery) |
| **Static B** | Top-right glance | `(390, 10, 176, 74)` | `13,024 B` | `NEXT 24M DESIGN REV`, `NYSE 1H18 · SPX +0.8%`, `MSG 3 · MAIL 2 · ◆1` | `1/min` meeting; `1–5 min` quotes/counts |
| **Animated C** | Bottom vernier rail | `(192, 240, 192, 40)` | `7,680 B` | 6-station graduated vernier scale (`CODE MAIL MSG READ AI MKTS`) + armed Jarvis dot | `0` idle; **5 frames @ ~122 ms (~8.1 fps)** on swipe (`~610 ms` total) |

- **Animation (5 frames)**: Swiping glides the bright `3 px` vernier needle smoothly between stations (`CODE -> MAIL`) with a 4-tick directional motion wake across frames 2–4, then snaps twin detent ticks around the active label on frame 5.
- **Deep dimming 14 / Night**: Drops the `L1` translucent corner wash to `L0`; `1 px` continuous `L9` L-brackets and scale ticks land at `L2` (`2,179 px`), primary text & vernier needle at `L3` (`1,383 px`), `97.9%` clear glass.
- **Left out vs today's 4-quadrant HUDs**: Multi-row message and coding lists, all 5 LLM usage bars, individual watchlist stocks, humidity and wind.

---

### 02 — Quiet Monolith
*Diagonal architectural slabs leave the entire upper-right sky clear, while bottom-left becomes a dedicated Hey Jarvis acoustic ribbon.*

- **Spatial idea**: Breaks four-corner symmetry — a sculptural top-left time/next-meeting slab (`Chakra Petch SemiBold` + `Blex Mono`) balances diagonally against a bottom-right markets/desk card, opening the entire upper-right quadrant to the real world. Bottom-left is reserved exclusively for Hey Jarvis (showing a temporary module strip only while swiping).
- **Box map & update rates**:

| Box | Role | Rect `(x, y, w, h)` | Raw Gray8 | Contents | Update rate |
| --- | --- | --- | ---: | --- | --- |
| **Static A** | Top-left time & next | `(12, 10, 212, 76)` | `16,112 B` | Tall `14:32`, `FRI 11 DEC`, `21° CLOUD`, inverted `24M` pill + `DESIGN REVIEW` | `1/min` (clock/countdown) |
| **Static B** | Bottom-right pulse | `(384, 202, 180, 76)` | `13,680 B` | `SPX +0.8%  NDX +1.2%`, `FBKM 184.2 +1.6%`, `◆1 · MSG 3 · CL 42%` | `1–5 min` (quotes/counts/Claude 5h) |
| **Animated C** | Bottom-left Jarvis ribbon | `(12, 214, 184, 64)` | `11,776 B` | Standby `JARVIS · READY` hairline -> 13-bar equalizer -> live `"Open Markets"` caption + countdown | `0` idle; **5 frames @ ~124 ms (~8.0 fps)** on wake (`~620 ms` open) |

- **Animation (5 frames)**: Rests as a silent 1-line hairline (`0` BLE traffic). On `"Hey Jarvis"`, frame 2 splits the hairline from centre into 5 starter bars; frame 3 blooms 9 bars + `WAKE`; frame 4 opens the full `184 px` 13-bar live voice equalizer (`LISTENING`); frame 5 compacts the bars to a 5-bar micro-meter beside the crisp spoken caption (`"Open Markets"`) and follow-up countdown track.
- **Deep dimming 14 / Night**: Removes all `L1` slab washes and flips the Day solid `24M` knockout pill into a continuous `1 px` `L13` hollow frame (`L2 = 2,176 px`, `L3 = 2,144 px`, `97.4%` clear).
- **Left out vs today's 4-quadrant HUDs**: Permanent 6-module bar (only shown on swipe in Box C), rolling message/agenda feeds, 4 secondary LLM usage gauges, exchange open/close timer.

---

### 03 — Horizon Slit
*Two ultra-shallow 52 px upper brow strips keep the entire eye-level horizon (`162 px` tall, full width) 100% unobstructed.*

- **Spatial idea**: Designed for walking and urban wear — lifts all static telemetry into two slim `45°`-chamfered aerospace brow bands (`y = 8..60`) and pairs them with a focused `192 × 58` bottom sliding **3-module iris carousel** (`MKTS [ CODE ] MAIL`) instead of squeezing six tiny labels across one narrow strip.
- **Box map & update rates**:

| Box | Role | Rect `(x, y, w, h)` | Raw Gray8 | Contents | Update rate |
| --- | --- | --- | ---: | --- | --- |
| **Static A** | Upper-left brow | `(10, 8, 228, 52)` | `11,856 B` | `14:32` \| `FRI 11` / `21° CLD` \| `MTG 24M` | `1/min` (clock/meeting mins) |
| **Static B** | Upper-right brow | `(338, 8, 228, 52)` | `11,856 B` | `NYSE 1H18` \| `SPX +0.8%` / `FBKM 184.2` \| `MSG 3` / `◆1` | `1–5 min` (exchange/quotes/counts) |
| **Animated C** | Bottom iris carousel | `(192, 222, 192, 58)` | `11,136 B` | 3-slot sliding module tape with flaring corner iris brackets + 6-pip bar (doubles as Jarvis voice slot) | `0` idle; **5 frames @ ~124 ms (~8.0 fps)** on swipe/wake |

- **Animation (5 frames)**: On swipe, the horizontal module tape glides cleanly inside its inner mask (`MKTS [CODE] MAIL -> CODE [MAIL] MSG`) while the four corner iris bracket caps flare outward (`+4 -> +7 -> +3 -> 0 px`) and the active segment slides across the 6-pip track beneath.
- **Deep dimming 14 / Night**: Zero brow fills; continuous `1 px` chamfered `L9` outlines (`L2 = 2,420 px`, `L3 = 1,344 px`, `97.7%` clear).
- **Left out vs today's 4-quadrant HUDs**: All text feeds, meeting title (countdown only), all 5 LLM usage bars, secondary market indices, weather humidity/wind.

---

### 04 — Sidecar Dial
*Top and bottom sky stay completely clear — pure-stroke peripheral edge columns frame a jewel-like 96×96 animated rotary reticle.*

- **Spatial idea**: Moves everything off the top and bottom borders onto the far left (`x = 8..152`) and far right (`x = 424..568`), opening a `272 px` central corridor plus clean sky/ground edges. Uses a pure horological stroke language (`Chivo Mono` + `Blex Mono`) with **zero panel fills even in Day mode**, so Day (`97.0%` clear) and Deep Dimming 14 (`97.5%` clear) feel nearly identical.
- **Box map & update rates**:

| Box | Role | Rect `(x, y, w, h)` | Raw Gray8 | Contents | Update rate |
| --- | --- | --- | ---: | --- | --- |
| **Static A** | Far-left pillar | `(8, 68, 144, 144)` | `20,736 B` | `14:32`, `FRI 11 DEC`, `21° CLOUD`, `NEXT 24M Design review`, `CL 5H 42%` 12-tick gauge | `1/min` (clock/meeting/Claude 5h) |
| **Static B** | Right telemetry card | `(424, 68, 144, 96)` | `13,824 B` | `SPX +0.8%`, `FBKM 184.2`, `NYSE 1H18`, tabular `MSG 3 / MAIL 2 / CODE ◆1` | `1–5 min` (quotes/counts) |
| **Animated C** | Bottom-right rotary reticle | `(472, 184, 96, 96)` | `9,216 B` | 6-sector horological compass dial (`CODE 01/06`) that morphs into a 6-sided Jarvis hex-iris on wake | `0` idle; **5–6 frames @ ~121 ms (~8.2 fps)** on swipe/wake |

- **Animation (6 frames)**: Frames 1–5 sweep a bold 3-px `60°` arc and outer jewel diamond clockwise from `-90°` (`CODE 01/06`) to `-30°` (`MAIL 02/06`) in 15° steps at `~8.2 fps`. Frame 6 shows the same `96 × 96` dial morphing into its Hey Jarvis concentric hex-iris (`JARVIS / LIVE`).
- **Deep dimming 14 / Night**: Because Day already uses zero fills, every vertical datum spine, 12-tick gauge, and concentric `crisp_arc` ring survives intact (`L2 = 2,336 px`, `L3 = 1,791 px`, `97.5%` clear).
- **Left out vs today's 4-quadrant HUDs**: Multi-line message and coding previews, agenda list, 4 secondary LLM gauges, horizontal module bar.

---

### 05 — Whisper Margin
*Zero frames, zero fills — borderless archival typography along the left margin paired with a Doto dot-matrix kinetic strip.*

- **Spatial idea**: Pushes HUD Desk's Archival Index ethos to radical 3-box minimalism (`98.1%` clear glass in Day, `98.6%` at Dim 14). Only a `1 px` left margin thread with tiny jewel dots anchors two featherweight typographic clusters (`Blex Mono`), leaving the entire upper-right quadrant and centre completely blank, while a borderless `5 × 24` dot-matrix strip (`Doto`) in the bottom-right handles motion cleanly in whole pixels.
- **Box map & update rates**:

| Box | Role | Rect `(x, y, w, h)` | Raw Gray8 | Contents | Update rate |
| --- | --- | --- | ---: | --- | --- |
| **Static A** | Top-left whisper | `(14, 14, 174, 70)` | `12,180 B` | `14:32`, `FRI 11 DEC · 21°`, `Design review · 24m` on a `1 px` left thread | `1/min` (clock/meeting) |
| **Static B** | Bottom-left whisper | `(14, 204, 182, 70)` | `12,740 B` | Single newest message (`Maya: Deck is ready`), top waiting agent (`◆ hud-home: Approve`), `SPX +0.8% · CL 42%` | `1/min` (fresh feed/quote) |
| **Animated C** | Bottom-right dot matrix | `(384, 220, 178, 54)` | `9,612 B` | `Doto` active module (`01 CODE`) + `JARVIS` status over a `5 × 24` pixel dot-matrix wave | `0` idle; **5 frames @ ~123 ms (~8.1 fps)** on swipe, new alert, or Jarvis wake |

- **Animation (5 frames)**: A Gaussian dot-matrix crest (`2 × 2 px` active dots over a `1 px` quiet baseline) sweeps smoothly across the 24 columns as `01 CODE` transitions to `02 MAIL` (or pulses briefly on an urgent waiting agent / live Jarvis voice capture, then returns to rest to save BLE and battery).
- **Deep dimming 14 / Night**: Highest clear-glass ratio of all six directions (`98.6%` clear; `L2 = 1,410 px`, `L3 = 976 px`); every dot in the matrix is an exact integer block so nothing blurs or breaks.
- **Left out vs today's 4-quadrant HUDs**: Visible borders and fills, multi-row feeds (shows only the single newest message and top coding alert), stock prices, exchange countdowns, 4 secondary LLM bars.

---

### 06 — Dual Shard
*Keeps the entire upper half of vision open — two lower 45°-chamfered corner shards crowned by a slender top-edge command beacon.*

- **Spatial idea**: Ideal for face-to-face conversation and reading wall/desk monitors — moves both static telemetry blocks into compact `45°`-chamfered corner shards near the lower rim (`y = 202..280`), leaving `y = 56..202` (**146 px tall full-width**, plus both upper corners) completely clear glass. A compact `192 × 48` chamfered beacon tucked at the very top rim (`y = 8..56`) handles both module swipes and Hey Jarvis wake expansion.
- **Box map & update rates**:

| Box | Role | Rect `(x, y, w, h)` | Raw Gray8 | Contents | Update rate |
| --- | --- | --- | ---: | --- | --- |
| **Static A** | Lower-left shard | `(10, 202, 184, 78)` | `14,352 B` | `14:32`, `21°`, `FRI 11 DEC`, `NEXT 24M · DESIGN REV`, slim `G2 84%` bottom-edge bar | `1/min` (clock/meeting/battery) |
| **Static B** | Lower-right shard | `(382, 202, 184, 78)` | `14,352 B` | `SPX +0.8%`, `NYSE 1H18`, `FBKM 184.2 +1.6%`, `◆ hud-home · MSG 3 · M 2` | `1–5 min` (quotes/alerts/counts) |
| **Animated C** | Top-centre beacon | `(192, 8, 192, 48)` | `9,216 B` | `‹ CODE ›` over 6-pip faceted prism track; flares to `« JARVIS · LIVE »` + 9-bar voice pulse on wake | `0` idle; **5 frames @ ~122 ms (~8.1 fps)** on swipe/wake |

- **Animation (5 frames)**: Frames 1–3 glide the faceted diamond cursor smoothly across the 6-pip recessed track (`CODE -> CODE > MAIL -> MAIL`). Frames 4–5 demonstrate the Hey Jarvis wake expansion: twin chevron wings flare outward (`<< JARVIS >>`) above expanding horizontal ripples, locking into `JARVIS · LIVE` over a 9-segment voice pulse bar.
- **Deep dimming 14 / Night**: Strips the `L1/L2` diagonal micro-etched Day fill cleanly to `L0`, keeping continuous `1 px` `L9` chamfered wireframes and hollow diamond cursor (`L2 = 2,640 px`, `L3 = 1,802 px`, `97.3%` clear).
- **Left out vs today's 4-quadrant HUDs**: Multi-row message/coding feeds, all 5 LLM usage bars, secondary market indices, weather conditions/humidity.

---

## Next step

All six directions (contact sheet + per-direction boards) were exported to `%OneDrive%\Documents Personal\HUD Desk exports\HUD minimal concepts\` and sent to Telegram for Eugene to pick one (or combine parts — e.g. `05 Whisper Margin`'s borderless static boxes with `02 Quiet Monolith`'s Jarvis ribbon or `04 Sidecar Dial`'s rotary reticle) before any app implementation starts.
