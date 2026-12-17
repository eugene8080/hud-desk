// HUD Desk Design System, phase 1 (2026-12-18): the palette options Eugene picks from, and the checks each one gets.
// Eugene: "the ANR chart is not in the right color it's in gray ... make it a variation of Bloomberg colors - give me a
// few options maybe a bit more modern and blade runner-like". Each option is a full set of semantic tokens for the
// phone's dark theme; scripts/design-preview.mjs applies one to the real company panel, and `node
// scripts/design-options.mjs` prints the contrast and colour-blind tables that docs/design-system.md quotes.
//
// Token names are semantic (what a colour is FOR), not visual: a chart asks for `ratingBuy`, never for "teal".
// The CSS custom property each token sets is in CSS_VARS below (the phone page's existing names where one exists).

/** @typedef {{ name: string, idea: string, tokens: Record<string, string> }} PaletteOption */

/** @type {Record<string, PaletteOption>} */
export const OPTIONS = {
  'terminal-amber': {
    name: 'Terminal Amber',
    idea: 'Closest to the Bloomberg Terminal: black ground, amber as the one accent (actuals, selection, target), '
      + 'Bloomberg cyan-green for gains, its red for losses, its blue / violet / magenta for series.',
    tokens: {
      ground: '#000000', surface: '#0e0d0c', surface2: '#1d1b18', rule: '#2e2a25', ruleStrong: '#76706a',
      text: '#f5efe6', muted: '#aba092', accent: '#ffa028', accentInk: '#000000',
      positive: '#4af6c3', negative: '#ff4a3d', warn: '#ffd84a',
      actual: '#ffa028', estimate: '#ffa028',
      series1: '#4d94ff', series2: '#4af6c3', series3: '#b38cff', series4: '#ff6fb1', series5: '#ffd84a', series6: '#8c8a86',
      ratingBuy: '#2f6397', ratingHold: '#7e5403', ratingSell: '#501135',
      target: '#ffa028', price: '#f5efe6', spreadPos: '#4af6c3', spreadNeg: '#ff4a3d', intraday: '#ffa028',
    },
  },
  'sodium-street': {
    name: 'Sodium Street',
    idea: 'Blade Runner 2049: sodium-lamp orange in warm haze over teal. Warm near-black ground, warm white text, '
      + 'sodium accent, teal for gains, rose for losses.',
    tokens: {
      ground: '#0a0806', surface: '#17110c', surface2: '#261c13', rule: '#3a2b1e', ruleStrong: '#85705a',
      text: '#ffeacf', muted: '#bea283', accent: '#ff9a3c', accentInk: '#000000',
      positive: '#33d9c6', negative: '#ff5470', warn: '#ffd166',
      actual: '#ff9a3c', estimate: '#ff9a3c',
      series1: '#62a6ff', series2: '#33d9c6', series3: '#c99bff', series4: '#e8d36c', series5: '#ff74b8', series6: '#8f8274',
      ratingBuy: '#17726d', ratingHold: '#6b4316', ratingSell: '#4e1924',
      target: '#ffb35c', price: '#f2e6d6', spreadPos: '#33d9c6', spreadNeg: '#ff5470', intraday: '#ff9a3c',
    },
  },
  'neon-rain': {
    name: 'Neon Rain',
    idea: 'Blade Runner 1982 at night: cyan and magenta neon on blue-black rain, amber kept for the target. '
      + 'The most "HUD" of the four; Bloomberg shows only in the amber target and the series order.',
    tokens: {
      ground: '#04060c', surface: '#0b1020', surface2: '#151b31', rule: '#222a46', ruleStrong: '#5e6a92',
      text: '#e8f4ff', muted: '#93a3c4', accent: '#2ee6ff', accentInk: '#000000',
      positive: '#3cf0a8', negative: '#ff3e8a', warn: '#ffb000',
      actual: '#2ee6ff', estimate: '#2ee6ff',
      series1: '#2ee6ff', series2: '#8b86ff', series3: '#ff4fae', series4: '#ffb000', series5: '#3cf0a8', series6: '#8790a8',
      ratingBuy: '#1f7183', ratingHold: '#6a4d15', ratingSell: '#471b3a',
      target: '#ffb000', price: '#e8f4ff', spreadPos: '#3cf0a8', spreadNeg: '#ff3e8a', intraday: '#2ee6ff',
    },
  },
  'phosphor-desk': {
    name: 'Phosphor Desk',
    idea: 'Keeps HUD Desk\'s mint phosphor (the G2 display is green, and so is the app today) for the app accent, and '
      + 'brings Bloomberg colour into the charts only: amber target, blue / amber / plum ratings.',
    tokens: {
      ground: '#000000', surface: '#0c100d', surface2: '#18201a', rule: '#26312a', ruleStrong: '#687a6e',
      text: '#eef6f0', muted: '#a1b3a7', accent: '#5fd38d', accentInk: '#000000',
      positive: '#5fd38d', negative: '#f0365a', warn: '#ffb000',
      actual: '#5fd38d', estimate: '#5fd38d',
      series1: '#4d94ff', series2: '#2fc4b2', series3: '#a68cff', series4: '#ff6fb1', series5: '#e3c14a', series6: '#86908a',
      ratingBuy: '#2f6397', ratingHold: '#7e5403', ratingSell: '#501135',
      target: '#ffa028', price: '#eef6f0', spreadPos: '#5fd38d', spreadNeg: '#f0365a', intraday: '#5fd38d',
    },
  },
};

// The phone page's CSS custom properties each token sets (app/index.html :root and .cv). Tokens with no variable yet
// (actual, estimate, intraday) get one in phase 2; the preview sets them through PREVIEW_CSS.
export const CSS_VARS = {
  ground: ['--bg'], surface: ['--surface'], surface2: ['--surface-2'], rule: ['--line'], ruleStrong: ['--ctl-line'],
  text: ['--text'], muted: ['--muted'], accent: ['--accent', '--accent-2'], accentInk: ['--accent-ink'],
  positive: ['--ok'], negative: ['--bad', '--bad-text'], warn: ['--warn', '--warn-text'],
  actual: ['--cv-actual'], estimate: ['--cv-est'], intraday: ['--cv-intraday'],
  series1: ['--cv-s0'], series2: ['--cv-s1'], series3: ['--cv-s2'], series4: ['--cv-s3'], series5: ['--cv-s4'], series6: ['--cv-s5'],
  ratingBuy: ['--cv-anr-buy'], ratingHold: ['--cv-anr-hold'], ratingSell: ['--cv-anr-sell'],
  target: ['--cv-anr-tgt'], price: ['--cv-anr-px'],
};

// ---- Colour maths (sRGB, WCAG 2.x, OKLab, Machado 2009 CVD) ----
export function hexRgb(hex) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) throw new Error(`not a #rrggbb colour: ${hex}`);
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => v / 255);
}
const toLinear = c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
const toGamma = c => c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
const clamp01 = v => Math.min(1, Math.max(0, v));
export function luminance(hex) {
  const [r, g, b] = hexRgb(hex).map(toLinear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
// Alpha blend `fg` at `alpha` over `bg` (both hex), as the browser composites a translucent fill: in sRGB.
export function blend(fg, bg, alpha) {
  const f = hexRgb(fg), g = hexRgb(bg);
  return '#' + f.map((v, i) => Math.round((v * alpha + g[i] * (1 - alpha)) * 255).toString(16).padStart(2, '0')).join('');
}
function oklab([r, g, b]) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
// Machado, Oliveira & Fernandes (2009), severity 1.0, applied to linear RGB.
const CVD = {
  deuteranopia: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  protanopia: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  tritanopia: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]],
};
export function simulate(hex, kind) {
  const lin = hexRgb(hex).map(toLinear);
  if (kind === 'normal') return lin;
  return CVD[kind].map(row => clamp01(row[0] * lin[0] + row[1] * lin[1] + row[2] * lin[2]));
}
// Perceptual distance in OKLab x 100 (about 2 = just noticeable; 10+ = clearly different categories at a glance).
export function deltaE(a, b, kind = 'normal') {
  const p = oklab(simulate(a, kind)), q = oklab(simulate(b, kind));
  return 100 * Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}
export const VISION = ['normal', 'deuteranopia', 'protanopia', 'tritanopia'];

// ---- The checks quoted in docs/design-system.md ----
export function checkOption(option) {
  const t = option.tokens;
  for (const [key, value] of Object.entries(t)) hexRgb(value); // throws on a malformed token
  const textRows = ['text', 'muted', 'accent', 'positive', 'negative', 'warn'].map(key => ({
    token: key, onGround: contrast(t[key], t.ground), onSurface: contrast(t[key], t.surface),
  }));
  const seriesRows = ['series1', 'series2', 'series3', 'series4', 'series5', 'series6', 'actual', 'target', 'price', 'intraday']
    .map(key => ({ token: key, onSurface: contrast(t[key], t.surface) }));
  // The ANR lines sit on the rating bands: the target and the price must read on every band.
  const lineOnBand = ['target', 'price'].flatMap(line => ['ratingBuy', 'ratingHold', 'ratingSell'].map(band => ({
    pair: `${line}/${band}`, ratio: contrast(t[line], t[band]),
  })));
  const pairs = [['ratingBuy', 'ratingHold'], ['ratingHold', 'ratingSell'], ['ratingBuy', 'ratingSell'], ['positive', 'negative'],
    ['target', 'price']];
  const cvd = pairs.map(([a, b]) => ({ pair: `${a}/${b}`, ...Object.fromEntries(VISION.map(v => [v, deltaE(t[a], t[b], v)])) }));
  // Adjacent series in a stack: the worst pair under each kind of vision.
  const series = ['series1', 'series2', 'series3', 'series4', 'series5', 'series6'].map(k => t[k]);
  const seriesWorst = Object.fromEntries(VISION.map(v => [v,
    Math.min(...series.slice(1).map((c, i) => deltaE(series[i], c, v)))]));
  return { textRows, seriesRows, lineOnBand, cvd, seriesWorst };
}

// Monospace table for the console and the doc (Eugene reads replies in monospace; no markdown pipes).
function pad(rows, header) {
  const all = [header, ...rows];
  const widths = header.map((_, i) => Math.max(...all.map(r => String(r[i]).length)));
  const line = r => r.map((c, i) => i === 0 ? String(c).padEnd(widths[i]) : String(c).padStart(widths[i])).join('  ');
  return [line(header), widths.map(w => '-'.repeat(w)).join('  '), ...rows.map(line)].join('\n');
}
export function report(key) {
  const option = OPTIONS[key];
  const r = checkOption(option);
  const f = n => n.toFixed(1);
  return [
    `${option.name} (${key})`,
    pad(r.textRows.map(x => [x.token, f(x.onGround), f(x.onSurface)]), ['text token', 'ground', 'surface']),
    '',
    pad(r.seriesRows.map(x => [x.token, f(x.onSurface)]), ['chart token', 'on surface']),
    '',
    pad(r.lineOnBand.map(x => [x.pair, f(x.ratio)]), ['ANR line on band', 'ratio']),
    '',
    pad(r.cvd.map(x => [x.pair, ...VISION.map(v => f(x[v]))]), ['dE OKLab x100', 'normal', 'deutan', 'protan', 'tritan']),
    pad([['series adj. min', ...VISION.map(v => f(r.seriesWorst[v]))]], ['', 'normal', 'deutan', 'protan', 'tritan']).split('\n').at(-1),
  ].join('\n');
}

// Run as a script (node scripts/design-options.mjs); never when bundled into the playground (no process there).
if (typeof process !== 'undefined' && process.argv?.[1]?.endsWith('design-options.mjs')) {
  for (const key of Object.keys(OPTIONS)) console.log(report(key) + '\n');
}
