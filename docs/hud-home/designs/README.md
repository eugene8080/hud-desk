# HUD home page: chosen designs
Updated: 2026-12-11

Designs Eugene picked, as exported from the HUD home editor (`docs/hud-home/hud-home-editor.html`, design format
version 2). Each file is kept as he exported it; a later design gets a new file, so the history stays in git. Open
one in the editor with Import.

Each file here must keep importing unchanged: a later change to keys, field ids or kinds needs an upgrade path in
`validateDesign()`. `tests/hud-home-design.test.mjs` and `scripts/check-hud-home-editor.mjs` import `v1-investor.json`
and check it (no notes, same text on export, no warnings except its lists crossing its own 3 px safe edge, nothing in
its keep-clear box, no two slots within 4 px).

| File | Track | Chosen | Notes |
| --- | --- | --- | --- |
| `v1-investor.json` | 1: terminal / pixel / aviation | 2026-12-11 (Eugene: "lets go with this for the v1 of the HUD home page") | 'Investor' layout, pixel render, Scientifica text, Roboto Mono module rail, IBM Plex Mono clock (scale 2). Mirror pairs: SPX/HKEX and NDX/HSI dials, NVDA/0700.HK price boxes and change bars, messages/agenda lists. The bottom arc is the Claude 5-hour usage meter (slot id `spxarc` kept from the preset). Keep-clear box 286 x 164. |

Track 2 (futuristic / cyberpunk, rendered images) is at the concept-art stage: `docs/hud-home/track-2.md` once its
worker reports.
