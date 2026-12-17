# HUD Desk Design System

Updated: 2026-12-18 UTC. Status: DRAFT, phase 1 (palette options). Phase 2 (tokens in code, full guide) starts after
Eugene picks a palette.

Eugene, 2026-12-18 (phone screenshots of the Bloomberg company view on 1.0.405): "the ANR chart is not in the right
color it's in gray right now can you make it a variation of Bloomberg colors - give me a few options maybe a bit more
modern and blade runner-like in fact let's create a 'HUD Desk Design System' like a company design system like 'IBM
design system' so we can standardize everything and we don't have to revisit this all the time."

This file is that system. It is modelled on IBM Carbon: semantic tokens (a colour is named for what it does, never for
how it looks), usage rules with the reason for each, and checks that a machine runs. Phase 1 holds the inventory of
what the phone uses today and the palette options. Phase 2 adds the token module, the guide sections (typography,
spacing, data visualisation, components, iconography, motion, G2 mapping) and a test against new hard-coded colours.

## Current colours (inventory, 1.0.406)

All phone colours are CSS in `app/index.html`, except `app/src/markets-entry.css` (the standalone Markets page) and
canvas code that draws pictures of the glasses. No phone chart code in `app/src/*.ts` holds a colour: the SVG elements
carry classes (`cv-bar`, `cv-anr-buy`, ...) and the CSS colours them. That is why one token layer can re-colour the
whole view.

### Markets company view (`.cv`, `app/index.html`)

| Use | Value today (dark) | Light theme | Where |
|---|---|---|---|
| Segment series 1-6 | `#3987e5` `#199e70` `#9085e9` `#d55181` `#c98500` `#7a7a7a` | `#2a78d6` `#1baf7a` `#6250d6` `#e87ba4` `#eda100` `#8a8a88` | `app/index.html:534`, `:541` |
| ANR target line | `var(--text)` (white) | same | `app/index.html:535` |
| ANR price line | text 53 % over surface (grey) | same | `app/index.html:535` |
| ANR Buy / Hold / Sell bands | text 20 / 13 / 7 % over surface: three near-identical greys | same | `app/index.html:536-538` |
| ANR spread above / below 0 | `rgba(56,210,111,.35)` / `rgba(255,95,86,.35)` | `rgba(13,107,59,.25)` / `rgba(179,38,30,.25)` | `app/index.html:539`, `:542` |
| Estimate wash (hollow bars) | accent 18 % | same | `app/index.html:540` |
| Actual bars, intraday line, estimate stroke | `var(--accent)` | same | `app/index.html:571-572`, `:594-597` |
| Beat / miss text | `var(--accent)` / `var(--bad-text)` | same | `app/index.html:560-561` |
| Axis, grid, zero line | `var(--text)`, `var(--ctl-line)` | same | `app/index.html:592-593` |
| Net mark in mixed stacks | `var(--text)` ringed in `var(--surface)` | same | `app/index.html:598-599` |
| Watchlist change up / down | `var(--ok)` / `var(--bad-text)` | same | `app/index.html:498` |

### App-wide tokens (`:root`, `app/index.html:27-69`)

| Token | Dark | Light | Used for |
|---|---|---|---|
| `--bg` | `#000000` | `#f2f2f0` | page ground |
| `--surface`, `--surface-2` | `#161616`, `#262626` | `#ffffff`, `#ebebea` | cards; segmented controls, fields |
| `--line`, `--ctl-line` | `#2a2a2a`, `#7a7a7a` | `#e2e2e0`, `#8a8a88` | rules; control borders, chart grid |
| `--text`, `--muted` | `#f2f2f2`, `#a8a8a8` | `#121212`, `#5b5b59` | body; secondary |
| `--accent`, `--accent-2`, `--accent-ink` | `#5fd38d`, `#5fd38d`, `#000000` | `#0d6b3b`, `#0d6b3b`, `#ffffff` | links, selection, actual bars |
| `--ok`, `--bad`, `--warn` | `#38d26f`, `#ff5f56`, `#ffb000` | `#129a4a`, `#ff5f56`, `#ffb000` | state fills |
| `--bad-text`, `--warn-text` | `#ff5f56`, `#ffb000` | `#b3261e`, `#8a5300` | state text |
| `--chip-bg`, `--chip-ink`, `--chip-line` | `#000000`, `#00ff00`, `#2f5f2f` | `#e6f3ea`, `#0b5a2b`, `#c6e2cf` | lens chips (values the glasses show) |
| `--key-warn`, `--key-warn-ink` | `var(--bad)`, `#000000` | `#c5221f`, `#ffffff` | keyboard button, keys not arriving |
| `--sel-bg`, `--sel-ink` | accent, accent-ink | accent 13 % on white, accent | selected tab or segment |

### Hard-coded colours outside the tokens

| Value | Where | What |
|---|---|---|
| `#000000` | `app/index.html:428`, `:691` | locked HUD stage; black cover |
| `#7a7a7a` | `app/index.html:697` | black-cover hint (4.9:1 on black) |
| `rgb(0 0 0 / .56)` | `app/index.html:663` | folder sheet backdrop |
| `#15171a`, `#2b3036`, `#111316`, `#fff` | `app/index.html:790`, `:808`, `:882` | lens view scene and its fallbacks |
| `rgba(0,255,0,.45)`, `#00ff00` | `app/index.html:793`, `:816` | glasses-green glow and scene sample (external: the G2 display colour) |
| `rgba(255,255,255,…)`, `#5fd38d` | `app/index.html:802-805` | touch ripples on the lens view |
| `#bd272c`, `#fff` | `app/index.html:840` | recording banner |
| `#0005` | `app/index.html:849` | shadow |
| `#5fd38d`, `rgba(0,255,0,.45)`, `#2b3036`, `#111316`, `#15171a`, `#f2f2f2`, `rgba(0,0,0,…)` | `app/src/glasses-shot.ts:24-112` | the glasses-shot picture (canvas copy of the lens CSS) |
| `rgba(0,255,0,level)` | `app/src/glasses-mirror.ts:217` | mirror of the G2 grey levels (external: display green) |
| `#000`, `#fff` | `app/src/fine-text.ts:530-531` | off-screen glyph raster (not shown) |
| `#f2f2f2` `#080b09` `#b9c5be` `#77dea0` `#34433a` `#141a16` `#728178` `#202922` `#a1edbb` | `app/src/markets-entry.css:10-57` | standalone Markets page: its own green set, not the app tokens |

The G2 HUD styles (`app/src/hud-home/styles/*.ts`, `hud-pure.mjs`, `hud-render.ts`) are glasses art direction in grey
levels, not phone colours; they stay outside this system (phase 2 documents how the two relate).

## Palette options (phase 1)

Each option is a full set of semantic tokens for the phone's dark theme. Bloomberg Terminal colours are the base:
black ground, amber primary, and the terminal's blue, cyan-green, red and magenta accents. Each option pushes them a
different way towards modern and Blade Runner. The light theme is derived from the chosen option in phase 2 (same
hues, darker shades for 4.5:1 on white).

Source of truth for the values: `scripts/design-options.mjs`. Pictures: `scripts/design-preview.mjs` renders the real
phone company panel (Demo data, FBKM US Equity, 360 CSS px) with each option; the PNGs went to Eugene on Telegram on
2026-12-18.

| Option | Idea | Accent | Buy / Hold / Sell | Target / Price | Gain / Loss |
|---|---|---|---|---|---|
| Terminal Amber | closest to Bloomberg | amber `#ffa028` | `#2f6397` / `#7e5403` / `#501135` | amber / warm white | `#4af6c3` / `#ff4a3d` |
| Sodium Street | Blade Runner 2049: sodium haze over teal | sodium `#ff9a3c` | `#17726d` / `#6b4316` / `#4e1924` | `#ffb35c` / `#f2e6d6` | `#33d9c6` / `#ff5470` |
| Neon Rain | Blade Runner 1982: cyan and magenta on blue-black | cyan `#2ee6ff` | `#1f7183` / `#6a4d15` / `#471b3a` | `#ffb000` / `#e8f4ff` | `#3cf0a8` / `#ff3e8a` |
| Phosphor Desk | today's mint app accent, Bloomberg colour in charts only | mint `#5fd38d` | `#2f6397` / `#7e5403` / `#501135` | amber / white | `#5fd38d` / `#f0365a` |

### Semantic tokens

| Token | What it is for |
|---|---|
| `ground`, `surface`, `surface2` | page; cards; controls and fields |
| `rule`, `ruleStrong` | dividers; control borders and chart grid |
| `text`, `muted` | primary and secondary text |
| `accent`, `accentInk` | the one brand colour: links, selection, focus; ink on a filled accent |
| `positive`, `negative`, `warn` | gain / beat; loss / miss / error; caution |
| `actual`, `estimate` | reported bars (filled); estimate bars (hollow, same hue, 18 % wash) |
| `series1`-`series6` | categorical order for stacked and multi-series charts |
| `ratingBuy`, `ratingHold`, `ratingSell` | analyst rating bands (backgrounds: dark enough for lines on top) |
| `target`, `price` | ANR target line (2 px), price line (1 px) |
| `spreadPos`, `spreadNeg` | spread area above / below zero (38 % over the surface) |
| `intraday` | the price line of the session and daily charts |

### How each option was checked

- **Text contrast** (WCAG 2.x ratio) on `ground` and `surface`: every text token passes 4.5:1 (lowest: `negative`
  4.9:1 on surface, Phosphor Desk).
- **Chart marks** on `surface`: every series and line passes 3:1 (WCAG 1.4.11, graphical objects); lowest 5.0:1.
- **ANR lines on the bands**: the target passes 3:1 and the price 4.5:1 on all three bands. Band colours were searched
  in OKLCH lightness and chroma for each hue to get the largest colour-blind distance under that limit.
- **Colour-blind safety by distance, not hue names**: each pair is simulated for deuteranopia, protanopia and
  tritanopia (Machado 2009, severity 1) and measured in OKLab (ΔE x100; about 2 is just noticeable, 10 or more reads
  as a different category at a glance). Buy / Hold / Sell differ by lightness as well as hue (Buy lightest, Sell
  darkest), so they stay apart when hue collapses.

Worst case per option (full tables: `node scripts/design-options.mjs`):

```
option          bands min dE  gain/loss min dE  series adj. min dE  target on band
--------------  ------------  ----------------  ------------------  --------------
Terminal Amber          17.3              21.1                11.2           3.1:1
Sodium Street           11.8              13.0                 9.8           3.2:1
Neon Rain               14.4              16.4                12.1           3.1:1
Phosphor Desk           17.3              13.8                 7.9           3.1:1
```

Today's ANR bands, for comparison, are three greys (`#424242`, `#333333`, `#252525` on dark): neighbours are 1.2-1.3:1
apart in contrast and 5.7-5.8 ΔE apart in every vision type, which is why they read as one grey.

Colour is never the only carrier: Buy / Hold / Sell keep their legend words and percentages, gain and loss keep their
sign and brackets, each stack keeps its legend values and its Numbers table.

### Open points for the pick

- Orange: the segment palette had "no orange (Eugene's rule)" (`app/index.html:533`), and his Excel chart rule says
  "the orange lines are especially a no no" (2026-10-11). Bloomberg's primary is amber, and his request names Bloomberg
  colours. Terminal Amber and Sodium Street use amber for the actual bars and the target line; Neon Rain uses it for
  the target line only; Phosphor Desk for the target line only.
- Brand green: the app accent today is mint, like the G2 display. Phosphor Desk keeps it; the other three replace it.
