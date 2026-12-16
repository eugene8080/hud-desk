# Can Jarvis draw over the current G2 page?

2026-12-16 UTC · Even Hub simulator 0.9.5 · SDK 0.0.16 · source baseline `cba2f1d8`

Pixel pages can show and dismiss the proposed popup with their existing image tiles. On native pages, a black image can cover the text in the simulator, but the tested image slot cannot be made transparent again in place. The supported native text border is already visible at rest. A reusable centered popup across both page types therefore needs a way to restore native content. Physical G2 verification is open.

## 1. Native text over native text

The fixture mounted a 576 × 288 native field-notes body at z=0 and a centered native text slot at z=1, with a 2 px border and empty content. The empty slot changed 1,472 border pixels. All 1,648 lit body pixels inside the border were identical to baseline. When the slot showed `JARVIS: Navigate to Home`, the body was readable through the box and overlapped the caption. Clearing the text restored the empty bordered state exactly. [Baseline](jarvis-popup-spike/native-baseline.png) · [Empty border](jarvis-popup-spike/native-empty.png) · [Result over body](jarvis-popup-spike/native-text-3.png) · [Cleared](jarvis-popup-spike/native-cleared.png)

## 2. Black image between the native layers

The fixture mounted the same body at z=0, a 276 × 96 image at z=1, and borderless native text at z=2. Before the first image write, the entire framebuffer matched baseline. Writing a full-size all-zero Gray8 image dropped the lit pixel count in the box from 1,688 to zero, with zero changes outside. Drawing the border into that backing kept the idle page free of the native border before activation. The three-line transcript and single-line result both drew over the black interior. [Unwritten backing](jarvis-popup-spike/image-unwritten.png) · [Black backing](jarvis-popup-spike/image-black.png) · [Three-line transcript](jarvis-popup-spike/image-text.png) · [Result](jarvis-popup-spike/image-result.png)

Clearing the text left the bordered backing. A same-size, fully transparent PNG returned SDK `success`, removed the border and yielded the same black rectangle as the all-zero image. All 1,688 underlying lit pixels stayed hidden. The SDK image payload has no visibility or remove field. Rebuilding the original page restored the fixture pixel for pixel. In the app, a rebuild would also need to restore the user's page position and selection. [Cleared text](jarvis-popup-spike/image-text-cleared.png) · [Transparent PNG attempt](jarvis-popup-spike/image-clear-attempt.png) · [Rebuilt native baseline](jarvis-popup-spike/native-rebuilt.png)

## 3. Pixel pages

The trial painted a 276 × 96 bordered black box into a synthetic scene with HUD Desk's four 288 × 144 quadrants, sent the intersecting tiles serially, then restored those tiles from the original frame. Both restores matched baseline at every pixel. Both popups changed zero pixels outside the box. [Baseline](jarvis-popup-spike/pixel-baseline.png) · [Centered](jarvis-popup-spike/pixel-center.png) · [Centered restore](jarvis-popup-spike/pixel-center-restored.png) · [One tile](jarvis-popup-spike/pixel-one-tile.png) · [One-tile restore](jarvis-popup-spike/pixel-one-tile-restored.png)

| Placement | Writes per show, refresh or restore | Show ms | Refresh ms | Restore ms |
| --- | ---: | ---: | ---: | ---: |
| Center (150, 96), four tiles | 4 | 54.3 | 52.9 | 48.6 |
| Upper-left (6, 40), one tile | 1 | 11.0 | 11.0 | 10.0 |

Values are medians of 15 repeats after one warm-up per placement. Show and refresh include canvas paint, Gray8 extraction, serialization and SDK acknowledgements. Restore uses cached base tiles and includes restoring the canvas crop. Page setup and screenshot waits were outside the timer. Refresh conservatively resends each intersecting tile. A tile diff could skip quadrants whose pixels did not change. The measurements describe the local simulator path. Earlier G2 diagnostics measured roughly 145–150 ms for **one** full-size tile write, so the four-write design needs a hardware latency check before using it for live text. [Raw measurements](jarvis-popup-spike/results.json) · [Earlier G2 display diagnostics](g2-animation.md#physical-g2-results-beta-10337-2026-12-14)

## 4. Container budget

The SDK permits 12 total containers. The app's preflight also enforces 8 texts, 4 images and 4 lists. The native popup needs one text slot, or one text and one image with the backing. [Page limits](../app/src/page-limits.ts#L7)

| Current surface | Mounted containers | Capacity for a popup |
| --- | --- | --- |
| Aligned native lists | 6 base, up to 7 with the current Jarvis slot | Text or text and image if the current slot is replaced |
| Native reader, including native Coding and article views | 7 base (6 text, 1 image), up to 8 with the current Jarvis slot | At most one further text with the current slot mounted |
| Plain native list/text, compact compatibility list, voice and dictation | 2–4 base, up to 5 after the optional caption | Text and image capacity |
| Quadrant HUD, pixel lists and readers, help pages, Markets detail, font comparison | 5–6 total and 4 images | Image limit already reached. Use the existing tile pixels |
| G2 display diagnostic, panel-level results | **12** (8 texts and 4 images) | Both per-type limits and the total are reached |

The normal user-facing layouts in the page builders have no 11- or 12-container page. The diagnostic panel-level results is the 12-container exception. Its four image swatches and corresponding text labels sit alongside the capture, heading, summary and footer containers. A two-band HUD uses three containers and needs its own intersection calculation. Firmware context-menu items are attached via `menuObject` and excluded from `containerTotalNum`. [Main page builder](../app/src/main.ts#L1478) · [Caption allocation](../app/src/main.ts#L249) · [G2 level probe](../app/src/g2-speed-test.ts#L201)

## 5. Premounting, updates and geometry

- **Native, one text slot.** With a border, premounting has a visible effect, even with empty content. With no border, empty content has no visible effect in the fixture. One `textContainerUpgrade` per preview or result displayed one, two and three lines and then the result without an intervening rebuild. Use prewrapped, width-measured trailing words and retain a line for the outcome when needed. A text upgrade can change the content or brightness, while border and geometry are fixed at build time. Reserve a blank area if the text must remain readable over a busy page. On pages with no spare area, retain the existing caption footprint. [One line](jarvis-popup-spike/native-text-0.png) · [Two lines](jarvis-popup-spike/native-text-1.png) · [Latest three lines](jarvis-popup-spike/image-text.png)
- **Native, image and text.** The unwritten image plus empty borderless text had zero visible effect. Opening takes a backing image write and a text upgrade. Subsequent frames take one text upgrade apiece. If hardware establishes a reversible backing, use the tested centered 276 × 96 at (150, 96), with a 2 px bitmap border and 8 px native text padding. The simulator test could not restore that backing without changing the page.
- **Four-tile pixel pages.** Use 276 × 96 within one tile for live text, with (6, 40) as the tested upper-left example. Pick the actual tile from the current HUD or page layout. If the box must be centered, use (150, 96) with four touched tiles and coalesce transcript updates. Compose each active frame over the latest underlying page pixels. When the box closes, resend the affected tiles from the latest underlying frame so a background refresh does not revive stale content. Both test layouts used the existing slots and zero rebuilds during open, refresh and restore.

## One-command test on G2

From a named Orca PowerShell tab at the repo root, with root and app dependencies installed:

```powershell
node scripts/jarvis-popup-spike.mjs --hardware <PC-LAN-IPv4>
```

Replace the placeholder with the PC's IPv4 address on the phone's Wi-Fi network. The command serves the standalone synthetic fixture on port 8814 and prints its Even Hub QR. With G2 connected, use the Even Realities developer QR scanner, then advance on the phone while watching the glasses.

1. Confirm the field notes are visible. Mount the empty native border, then advance through the transcript, result and clear. Check whether the border shows while empty, whether body text reads through it and whether all three transcript lines fit.
2. Mount the unwritten image and empty text, then write the black backing. Check separately whether the unwritten slot is invisible and whether the black image actually hides the body. Continue through the bordered backing, transcript, result and clear.
3. Try the transparent PNG. Record the SDK result shown on the phone and whether the underlying words return. Finish with **Restore baseline** and stop the fixture with Ctrl+C. Record the Even app version and G2 firmware alongside the observations.

Hardware mode serves the synthetic page and bundle only. The server and QR generation were smoke-tested on loopback. Phone LAN access, G2 rendering and G2 timing remain unverified.

## Reproduce the simulator captures

Run `node scripts/jarvis-popup-spike.mjs` in a named Orca PowerShell tab. Then launch the official simulator in another named tab in the same worktree.

```powershell
$env:WEBVIEW2_USER_DATA_FOLDER = Join-Path (Get-Location) '.local/jarvis-popup-webview'
& ./app/node_modules/@evenrealities/sim-win32-x64/bin/evenhub-simulator.exe http://127.0.0.1:8814/ --automation-port 9924 --no-glow
```

The page runs automatically. The fixture writes `.local/jarvis-popup-spike/` with the simulator's 576 × 288 RGBA glasses framebuffer composited on black, plus timing and pixel comparisons. If a port is occupied, change `JARVIS_POPUP_PORT` or `JARVIS_POPUP_SIM_PORT` for the fixture and match the simulator arguments.
