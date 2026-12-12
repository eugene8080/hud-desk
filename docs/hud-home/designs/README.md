# HUD home page: chosen designs
Updated: 2026-12-11

Track 2: Archival Index (formerly Rain Archive; Eugene, 2026-12-11/12): concept 05 of
`docs/hud-home/track-2.md`, built as a procedural style in `app/src/hud-home/styles/rain-archive.ts` (style id kept as
`rain-archive`; its default layout is `RAIN_DESIGN` there, not a file here: the editor cannot draw it). Settings > HUD home chooses the style.

Track 1: Vector Ledger (Eugene, 2026-12-11): the terminal / pixel / aviation style of v1, v1.1 and v1.2 is called
"Vector Ledger", a proper name that is never translated. The design format (version 2) has no style field, so the name
is kept in app code: `STYLE` in `scripts/build-hud-home-app.mjs`, generated as `HUD_DESIGN_STYLE` in
`app/src/hud-home/hud-design.ts`, and shown on the phone as 'HUD style: Vector Ledger' in Settings > HUD home.

Designs Eugene picked, as exported from the HUD home editor (`docs/hud-home/hud-home-editor.html`, design format
version 2). Each file is kept as he exported it; a later design gets a new file, so the history stays in git. Open
one in the editor with Import.

Each file here must keep importing unchanged: a later change to keys, field ids or kinds needs an upgrade path in
`validateDesign()`. `tests/hud-home-design.test.mjs` and `scripts/check-hud-home-editor.mjs` import each file and draw it
with every sample preset and every list full (each list padded to its maximum lines): no upgrade notes, the same text
on export. `v1-investor.json` must show exactly its known errors (both lists run off the bottom of the screen);
`v1.1-investor.json` must be clean (no errors or warnings, nothing in its keep-clear box, inside its 3 px safe edge,
no two slots within 4 px).

| File | Track | Chosen | Notes |
| --- | --- | --- | --- |
| `v1-investor.json` | 1: terminal / pixel / aviation | 2026-12-11 (Eugene: "lets go with this for the v1 of the HUD home page") | 'Investor' layout, pixel render, Scientifica text, Roboto Mono module rail, IBM Plex Mono clock (scale 2). Mirror pairs: SPX/HKEX and NDX/HSI dials, NVDA/0700.HK price boxes and change bars, messages/agenda lists. The bottom arc is the Claude 5-hour usage meter (slot id `spxarc` kept from the preset). Keep-clear box 286 x 164. Known error (Eugene's G2 check of beta 1.0.275): with four messages, the lists' 4th line is cut at the bottom of the screen (the editor's sample then had three; see v1.1). Kept unchanged. |
| `v1.1-investor.json` | 1 | 2026-12-11, coordinator from his G2 check: lists moved up 9 px so the 4th line fits; v1 kept unchanged | v1 with only `msgs.y` and `agenda.y` changed, 266 -> 257 (the mirror pair). With every list full, the lists end at y 285, inside the 3 px safe edge; no errors or warnings. |
| `v1.2-investor.json` | 1 | 2026-12-11/12, Eugene: glow off, bright lists, remove Lower right list, expand mirrored bottom lists, compact rail | v1.1 with `global.glow` false, `msgs` / `agenda` brightness `10 -> 15`, solo Lower right list (`coding`) removed so mirrored `msgs` (`feed.messages`) and `agenda` (`feed.codingMessages`) expand into the freed space (`y: 257 -> 240`, `w: 134 -> 178`, `lines: 4 -> 7`, `6 px` below change bars, `8 px` clear of bottom arc, ending at `y = 285`; `keepClear: 180 × 110`), and top module rail shrunk to `5.5 px` cap (`global.fontSize: 5.5`, `modules.scale: 1`, `w: 240`, matching Smoked Optics's `5.6 px` rail; `time.scale: 2.25` = `12.4 px`). Saved phone overrides for the removed `coding` slot drop quietly. |

Track 2 (futuristic / cyberpunk, rendered images) is at the concept-art stage: `docs/hud-home/track-2.md` once its
worker reports.
