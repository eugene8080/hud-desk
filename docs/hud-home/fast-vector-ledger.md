# Fast Vector Ledger (trial)

Updated: 2026-12-14 UTC

Historical record of the removed trial. The implementation and simulator scripts below refer to commit `b2277af`.

Opt-in container-retiled HUD rendering path for **Vector Ledger** behind **Settings > HUD home > Fast HUD (trial)** (`Off` by default; `hud-fast-trial`). The default 4-quadrant Vector Ledger path and the other six HUD styles are unchanged.

## Why

Today's HUD renders a single 576×288 bitmap and cuts it into four 288×144 image quadrants (`41,472` raw bytes each; `165,888` raw bytes full screen). Even a one-minute clock tick or a module-rail swipe repaints one or two full quadrants (`41,472–82,944` bytes). On stock G2 BLE (per Glyph's published hardware measurements summarized in [docs/g2-animation.md](../g2-animation.md)), image writes cost ~150 ms plus compressed bytes at ~7 KB/s (~2–5 images/s, ~600–800 ms for four quadrants), whereas native `textContainerUpgrade` calls cost a few bytes and run ~12–15/s (~65 ms each).

## Container map (12/12 containers, zero `keepClear` overlap)

All 4 image containers and all 7 visible native text containers stay strictly outside Vector Ledger's `180 × 110` clear centre (`x = 198..378, y = 89..199`). Native text containers composite transparently over image containers at `27 px` line pitch (`+7 px` top ink offset, `~16 px` cap height).

| ID | Name | Kind | Rect `(x, y, w, h)` | Role | Raw bytes |
| ---: | --- | --- | --- | --- | ---: |
| 1 | `hud-events` | text (`isEventCapture: 1`) | `(0, 0, 576, 288)` | Blank input capture (`' '`) | 1 |
| 2 | `hud-art-l` | image (static) | `(4, 36, 190, 144)` | Left dials, chamfered box frame, bar track, `MSG` rule | 27,360 |
| 3 | `hud-art-r` | image (static) | `(382, 36, 190, 144)` | Right dials, chamfered box frame, bar track, `CODE` rule | 27,360 |
| 4 | `hud-art-b` | image (static) | `(198, 232, 180, 54)` | Bottom arc ticks, range labels, chamfered readout frame | 9,720 |
| 5 | `hud-rail` | image (**animated**) | `(164, 2, 248, 26)` | Module rail + brackets + ~4.7 fps sliding ball | 6,448 |
| 6 | `hud-clock` | text (native) | `(8, 2, 150, 28)` | Top-left clock / date slot | ~5 |
| 7 | `hud-top-r` | text (native) | `(418, 2, 150, 28)` | Top-right exchange countdown slot | ~8 |
| 8 | `hud-mkt-l` | text (native) | `(96, 36, 88, 112)` | Left 4-line market values (`spx`, `ndx`, `nvda`, `nvdac`) | ~26 |
| 9 | `hud-mkt-r` | text (native) | `(392, 36, 88, 112)` | Right 4-line market values (`hkex`, `hsi`, `tcnt`, `tcntc`) | ~26 |
| 10 | `hud-list-l` | text (native) | `(6, 178, 188, 110)` | Bottom-left list (4 native lines) | ~70 |
| 11 | `hud-list-r` | text (native) | `(382, 178, 188, 110)` | Bottom-right list (4 native lines) | ~70 |
| 12 | `hud-arc-val` | text (native) | `(248, 253, 80, 30)` | Bottom arc value (`42%`, usage/battery) | ~4 |

Total first-paint image payload is **`70,888` raw bytes** (vs `165,888` bytes for four quadrants, **-57%**), and static wings/arc are sent once on mount.

## Honest trade-offs & trial scope

- **Firmware font**: every dynamic value uses the G2's fixed stock firmware font (`~16 px` cap height, `27 px` line pitch), which is much larger and thinner than Vector Ledger's `scientifica` 5.5 px pixel font. Message and code lists therefore show 4 shorter lines (~16–18 chars per line with ellipsis) rather than wide 7-line micro-text, and dial/bar graphics stay static frames rather than live-filled gauges.
- **HUD text size**: explicitly out of scope for the trial — stock G2 native text has no font-size control, so `Normal` / `Large` / `Larger` do not scale native text containers (the Settings toggle shows a note when turned on).
- **Night mode & Extra dimming**: supported. Static chrome uses crisp 1 px vector outlines with zero fills and zero glow; Night mode dims static chrome slightly, and Extra dimming scales both image bytes and native `textColor` (`1..4`).
- **Rail animation**: ring swipes glide the slanted rail ball across 4 ease-out steps (`[0.28, 0.62, 0.88, 1.0]`) at `210 ms/step` (~4.7 fps) inside `hud-rail` (`6,448` bytes/frame), canceling cleanly on rapid swipes or leaving the HUD.

## Official G2 simulator measurements

Windows, Even Hub simulator 0.9.5, SDK 0.0.16, Vector Ledger with Demo data, 10 measured repeats per scenario. **Note:** the desktop simulator runs over local IPC with no Bluetooth radio or panel-refresh bottleneck, so its millisecond timings are much faster than physical G2 BLE hardware (use the byte/call counts and Glyph's BLE estimates alongside simulator ms).

| Scenario | Legacy Vector Ledger (4 quadrants) | Fast Vector Ledger (trial) | Raw byte delta |
| --- | --- | --- | ---: |
| **Full first paint** | 4 img · 165,888 B · 48.3 ms sim | 4 img · 70,888 B · 27.6 ms sim | **-57%** |
| **Clock tick (+1 min)** | 2 img · 82,944 B · 23.1 ms sim | 2 text, 0 img · 24 B · 4.4 ms sim | **-99.97%** |
| **Price update (all quotes)** | 4 img · 165,888 B · 42.7 ms sim | 2 text, 0 img · 71 B · 4.0 ms sim | **-99.96%** |
| **List update (new message)** | 1 img · 41,472 B · 13.5 ms sim | 1 text, 0 img · 72 B · 2.8 ms sim | **-99.83%** |
| **Rail move (single step)** | 1–2 img · 41,472–82,944 B · 12.9–24.1 ms sim | 1 img (`hud-rail`) · 6,448 B · 4.4 ms sim | **-84% to -92%** |
| **Rail move (~4.7 fps, 4 frames)** | — (not animated) | 4 img (`hud-rail`) · 25,792 B · ~660 ms paced | **-38% to -69%** vs 1 legacy swipe |

Estimated physical G2 BLE latency (using Glyph's ~65 ms/text and ~150 ms + compressed/7 KB/s per image): a clock tick or price update drops from ~350–700 ms of image writes to ~130 ms of two tiny text upgrades, while a single rail step drops from ~200–400 ms to ~160–200 ms (~4–5 fps smooth glide). Physical G2 check remains open.

## Reproduce

Start the trial fixture in a named PowerShell tab inside this Orca worktree:

```powershell
node scripts/proto-hud-retile.mjs
```

Start the official simulator in a second named PowerShell tab:

```powershell
$env:WEBVIEW2_USER_DATA_FOLDER = Join-Path (Get-Location) '.local/hud-retile-webview'
& ./app/node_modules/@evenrealities/sim-win32-x64/bin/evenhub-simulator.exe http://localhost:8809/ --automation-port 9919 --no-glow
```

Screenshots (`legacy.png`, `fast.png`, `fast-map.png`, `rail-0..4.png`, `side-by-side.png`) and `results.json` are written to `.local/hud-retile/`.
