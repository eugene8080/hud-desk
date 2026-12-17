// The app's colour themes (docs/design-system.md 'Colour themes'): Eugene's pick of 2026-12-18 from the playground's
// Colour theme menu ("i want tokyo night, nord, night owl, Tyrell Gold, cyberpurnk (netrunner megenta), VSCode dark
// Modern. Bloomberg Terminal Amber and bloomberg terminal navy. analyst colors always stay on bloomberg").
//
// Each theme starts from its compact definition (scripts/playground/colour-themes.mjs COLOUR_THEME_DEFS: the editor's
// published ground, text and accent hexes) and deriveColours (every text 4.5:1, every mark 3:1). Then ONLY the derived
// gain / loss colours are tuned, never the editor's base colours: where positive and negative would be hard to tell
// apart under a colour-vision deficiency (Machado 2009 simulation, OKLab dE x100; LIMITS.stateDE for fills,
// LIMITS.stateTextDE for text), the tuner moves their OKLCH lightness, then turns gains toward teal and losses toward
// orange in small steps, keeping the contrast limits, and takes the smallest change that reaches the limit.
// The series colours (stacked segments) are the editors' own and are measured, not tuned: docs/design-system.md lists
// the low ones. Buy / Hold / Sell are not theme colours at all: the analyst chart is always Bloomberg's (FIXED bbg*).
//
// The result is written as literal hex into app/src/design/tokens.mjs between the APP THEMES markers, so the bridge and
// the build read plain data (no colour maths at run time):
//   node scripts/design-themes.mjs           write the region
//   node scripts/design-themes.mjs --check   exit 1 when the region differs (tests/design-tokens.test.mjs does too)
//   node scripts/design-themes.mjs --report  print the per-theme scores (the table in docs/design-system.md)
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { COLOUR_THEME_DEFS, deriveColours, ensureContrast } from './playground/colour-themes.mjs';
import { hexToOklch, oklchToHex } from './playground/ui.mjs';
import { VISION, blend, contrast, deltaE } from './design-options.mjs';

/** The app's themes in menu order: [id in COLOUR_THEME_DEFS, the name the app shows]. */
export const APP_THEME_PICKS = [
  ['bloomberg-terminal', 'Bloomberg Amber'],
  ['bloomberg-launchpad', 'Bloomberg Navy'],
  ['tokyo-night', 'Tokyo Night'],
  ['nord', 'Nord'],
  ['night-owl', 'Night Owl'],
  ['blade-runner-tyrell', 'Tyrell Gold'],
  ['cyberpunk-netrunner', 'Netrunner Magenta'],
  ['vscode-dark-modern', 'VS Code Dark Modern'],
];

// Same values as scripts/design-check.mjs LIMITS (kept here so this script does not import the token module it writes).
const NEED = { text: 4.5, graphic: 3, stateDE: 8.5, stateTextDE: 6, seriesDE: 7 };
const minDE = (a, b) => Math.min(...VISION.map(v => deltaE(a, b, v)));
const deg = d => (d * Math.PI) / 180;
// Shortest signed turn from hue a to hue b (radians).
const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/**
 * One gain / loss pair tuned to `need` dE. pos, neg: the derived colours; ok(hex): the contrast rule each must keep.
 * Tries, in order of how much it changes: lightness only, then the hues turned up to 60 degrees (gains toward teal,
 * 190 deg) and 32 degrees (losses toward orange, 45 deg). Returns the cheapest pair that reaches `need`, else the pair
 * with the largest distance found (the report then shows it as low).
 */
export function tunePair(pos, neg, ok, need) {
  if (minDE(pos, neg) >= need) return { pos, neg, dE: minDE(pos, neg), tuned: false };
  const [Lp, Cp, hp] = hexToOklch(pos);
  const [Ln, Cn, hn] = hexToOklch(neg);
  const towards = (h, target, step) => h + Math.sign(turn(h, deg(target))) * Math.min(Math.abs(turn(h, deg(target))), deg(step));
  const lights = L => {
    const out = [];
    for (let d = -0.3; d <= 0.3001; d += 0.01) { const v = L + d; if (v > 0.05 && v < 0.98) out.push([v, Math.abs(d)]); }
    return out;
  };
  let best = null, fallback = { pos, neg, dE: minDE(pos, neg) };
  for (let hs = 0; hs <= 6; hs++) {
    for (let ns = 0; ns <= 4; ns++) {
      const hueCost = (hs + ns) * 0.03;
      if (best && hueCost >= best.cost) continue;
      const hP = towards(hp, 190, hs * 10), hN = towards(hn, 45, ns * 8);
      const P = lights(Lp).map(([L, c]) => [oklchToHex(L, Cp, hP), c]).filter(([hex]) => hex && ok(hex));
      const N = lights(Ln).map(([L, c]) => [oklchToHex(L, Cn, hN), c]).filter(([hex]) => hex && ok(hex));
      for (const [p, cp] of P) for (const [n, cn] of N) {
        const cost = hueCost + cp + cn;
        if (best && cost >= best.cost) continue;
        const dE = minDE(p, n);
        if (dE >= need) best = { pos: p, neg: n, dE, cost, tuned: true };
        else if (dE > fallback.dE) fallback = { pos: p, neg: n, dE, tuned: true };
      }
    }
  }
  return best ?? fallback;
}

/** The 22 tokens per theme of one app theme: derived, then its gain / loss tuned. */
export function appThemeColours(id) {
  const def = COLOUR_THEME_DEFS.find(d => d.id === id);
  if (!def) throw new Error(`design-themes: no colour theme ${id}`);
  const derived = deriveColours(def);
  const out = {};
  for (const theme of ['dark', 'light']) {
    const t = { ...derived[theme] };
    const surfaces = [t.ground, t.surface, t.surface2];
    const fill = tunePair(t.positive, t.negative, hex => contrast(hex, t.surface) >= NEED.graphic, NEED.stateDE);
    const text = tunePair(t.positiveText, t.negativeText, hex => surfaces.every(s => contrast(hex, s) >= NEED.text), NEED.stateTextDE);
    Object.assign(t, { positive: fill.pos, negative: fill.neg, positiveText: text.pos, negativeText: text.neg });
    // Light only: the selected tab or segment is the accent on its own 13 % tint (tokens.mjs --sel-bg), which the
    // derivation does not see. Darken the accent until it reads 4.5:1 there too (Tokyo Night light was 4.497:1).
    if (theme === 'light') {
      for (let i = 0; i < 20 && contrast(t.accent, blend(t.accent, t.surface, 0.13)) < NEED.text; i++) {
        const [L, C, h] = hexToOklch(t.accent);
        t.accent = oklchToHex(L - 0.01, C, h) ?? t.accent;
      }
      t.accent = ensureContrast(t.accent, surfaces, NEED.text);
    }
    out[theme] = t;
  }
  return out;
}

/** Scores of one theme and mode: the gain / loss distances and the lowest adjacent-series distance. */
export function themeScores(colours) {
  const t = colours;
  const series = [1, 2, 3, 4, 5].map(i => ({ pair: `${i}/${i + 1}`, dE: minDE(t[`series${i}`], t[`series${i + 1}`]) }));
  const low = series.reduce((a, b) => (b.dE < a.dE ? b : a));
  return {
    fill: minDE(t.positive, t.negative), text: minDE(t.positiveText, t.negativeText),
    series: low, seriesLow: series.filter(s => s.dE < NEED.seriesDE).map(s => s.pair),
  };
}

export const REGION_START = '  // app themes: generated by `node scripts/design-themes.mjs` from scripts/playground/colour-themes.mjs; do not edit';
export const REGION_END = '  // end app themes';

/** The generated PALETTES entries (inside the PALETTES object literal). */
export function region() {
  const hexes = obj => Object.entries(obj).map(([k, v]) => `${k}: '${v}'`).join(', ');
  const lines = [REGION_START];
  for (const [id, name] of APP_THEME_PICKS) {
    const c = appThemeColours(id);
    lines.push(`  '${id}': {`, `    name: '${name}', app: true,`, `    dark: { ${hexes(c.dark)} },`, `    light: { ${hexes(c.light)} },`, '  },');
  }
  lines.push(REGION_END);
  return lines.join('\n');
}

const TOKENS = new URL('../app/src/design/tokens.mjs', import.meta.url);
export function render(text) {
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const flat = text.replace(/\r\n/g, '\n');
  const start = flat.indexOf(REGION_START), end = flat.indexOf(REGION_END);
  if (start < 0 || end < start) throw new Error('design-themes: app themes region not found in tokens.mjs');
  return (flat.slice(0, start) + region() + flat.slice(end + REGION_END.length)).replace(/\n/g, eol);
}
export const outdated = () => { const text = readFileSync(TOKENS, 'utf8'); return render(text) !== text; };

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (process.argv.includes('--check')) {
    if (outdated()) { console.error('design-themes: app/src/design/tokens.mjs is out of date (node scripts/design-themes.mjs)'); process.exit(1); }
    console.log('design-themes: up to date');
  } else if (process.argv.includes('--report')) {
    for (const [id, name] of APP_THEME_PICKS) {
      const def = COLOUR_THEME_DEFS.find(d => d.id === id);
      const derived = deriveColours(def), tuned = appThemeColours(id);
      for (const theme of ['dark', 'light']) {
        const before = themeScores(derived[theme]), after = themeScores(tuned[theme]);
        console.log([name.padEnd(20), theme.padEnd(5),
          `fill ${before.fill.toFixed(1)}->${after.fill.toFixed(1)}`, `text ${before.text.toFixed(1)}->${after.text.toFixed(1)}`,
          `series min ${after.series.dE.toFixed(1)} (${after.series.pair})`, after.seriesLow.length ? `low: ${after.seriesLow.join(' ')}` : '',
          `pos ${tuned[theme].positive}/${tuned[theme].positiveText} neg ${tuned[theme].negative}/${tuned[theme].negativeText}`].join('  '));
      }
    }
  } else {
    const text = readFileSync(TOKENS, 'utf8');
    const next = render(text);
    if (next !== text) { writeFileSync(TOKENS, next); console.log('design-themes: wrote app/src/design/tokens.mjs'); }
    else console.log('design-themes: up to date');
  }
}
