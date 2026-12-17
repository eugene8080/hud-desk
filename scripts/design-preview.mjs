// HUD Desk Design System palette preview (2026-12-18; docs/design-system.md). Renders the REAL phone company panel
// (app/src/phone-company.ts, Demo data for FBKM US Equity: segments, hollow estimates, beats and misses, rating bands and
// a spread that crosses zero) once with linkedom, then writes one HTML page per palette option that wraps those same
// nodes in the phone page's own CSS (every <style> block of app/index.html) with the option's tokens set as CSS
// custom properties. Nothing is redrawn by hand: only the colours differ between the pages.
//
// Usage: node scripts/design-preview.mjs [outDir]   (default .local/design-preview, gitignored)
// Then serve the REPO ROOT over http (the pages load /app/src/fonts/hd-mono.woff2) and open
// /.local/design-preview/<option>.html at 760 CSS px wide; capture with the Chrome extension.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { loadCompanyModules } from '../tests/markets-company-load.mjs';
import { CSS_VARS, OPTIONS, checkOption } from './design-options.mjs';

const { parseHTML } = createRequire(import.meta.url)('linkedom');
const outDir = process.argv[2] || join('.local', 'design-preview');
const SYMBOL = 'FBKM US Equity';
const WIDTH = 312; // A 360 CSS px phone: 12 px page side + 12 px card padding on each side.

// 1. The real panel.
const m = loadCompanyModules();
const view = m.company.parseCompanyView(JSON.parse(JSON.stringify(m.demo.demoCompany(SYMBOL))));
const { document } = parseHTML('<html><body></body></html>');
const panel = m.phoneCompany.renderCompanyPanel(document, view, 'demo', WIDTH, Date.UTC(2026, 11, 18));
const id = panel.id;
const part = suffix => {
  const heading = panel.querySelector(`#${id}-${suffix}-h`);
  if (!heading) throw new Error(`design-preview: the Demo panel has no ${suffix} section`);
  // A table's heading sits in its wrapper; a chart's heading sits in the figcaption of its figure.
  return heading.closest('figure') ?? heading.closest('section') ?? heading.parentElement;
};
const html = node => node.toString();
const parts = { anr: html(part('anr')), quarters: html(part('q')), eps: html(part('eps')), segments: html(part('rs')) };

// 2. The phone page's CSS, with the font path made absolute for a server at the repo root.
const index = readFileSync(new URL('../app/index.html', import.meta.url), 'utf8');
const css = [...index.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(match => match[1]).join('\n')
  .replaceAll('./src/fonts/', '/app/src/fonts/');

// Phase-2 tokens the page does not have yet: actual and estimate bars, the intraday line, beat in the positive colour,
// the spread fills derived from positive / negative. Only the preview sets these.
const PREVIEW_CSS = `
  .opt .cv { --cv-est-wash: color-mix(in srgb, var(--cv-est) 18%, transparent);
    --cv-anr-sp-pos: color-mix(in srgb, var(--cv-sp-pos) 38%, transparent); --cv-anr-sp-neg: color-mix(in srgb, var(--cv-sp-neg) 38%, transparent); }
  .opt .cv-bar { fill: var(--cv-actual); }
  .opt .cv-bar-est { fill: var(--cv-est-wash); stroke: var(--cv-est); }
  .opt .cv-key.cv-k-actual { background: var(--cv-actual); }
  .opt .cv-key.cv-k-est { border-color: var(--cv-est); }
  .opt .cv-table .cv-beat, .opt .cv-bhs-target .cv-beat { color: var(--ok); }
  .opt .cv-intraday-line { stroke: var(--cv-intraday); }
  body { padding: 0; }
  .sheet { width: 760px; padding: 12px; background: var(--bg); color: var(--text); }
  .sheet h1 { font: 650 var(--s4)/1.2 var(--font-head); margin: 0 0 2px; color: var(--accent); }
  .sheet .idea { color: var(--muted); font-size: var(--s1); margin: 0 0 8px; max-width: 720px; }
  .swatches { display: flex; flex-wrap: wrap; gap: 4px; margin: 0 0 10px; }
  .swatch { display: flex; align-items: center; gap: 4px; font: 400 10px/1 var(--font-value); color: var(--muted); }
  .swatch i { width: 14px; height: 14px; border-radius: 3px; border: 1px solid var(--line); }
  .grid { display: grid; grid-template-columns: 360px 360px; gap: 16px; align-items: start; }
  .grid .card { margin: 0; }
  .grid .cv { padding: 0; }
  .grid .cv h5:first-child, .grid .cv figure:first-child h5 { margin-top: 0; }
`;

const CHIP_TOKENS = ['ground', 'surface', 'text', 'muted', 'accent', 'positive', 'negative', 'target', 'price',
  'ratingBuy', 'ratingHold', 'ratingSell', 'series1', 'series2', 'series3', 'series4', 'series5', 'series6'];

function varsOf(tokens) {
  const set = [];
  for (const [token, names] of Object.entries(CSS_VARS)) for (const name of names) set.push(`${name}: ${tokens[token]}`);
  set.push(`--cv-sp-pos: ${tokens.spreadPos}`, `--cv-sp-neg: ${tokens.spreadNeg}`, `--sel-bg: ${tokens.accent}`, `--sel-ink: ${tokens.accentInk}`);
  return set.join('; ');
}

function page(key, option) {
  checkOption(option); // throws on a malformed token before anything is written
  const chips = CHIP_TOKENS.map(token => `<span class="swatch"><i style="background:${option.tokens[token]}"></i>${token}</span>`).join('');
  // The .cv vars are set on .cv itself in index.html, so the option's values go on a .cv wrapper too (same specificity,
  // later in the cascade via the inline style).
  const vars = varsOf(option.tokens);
  return `<!doctype html><html lang="en" data-theme="dark"><head><meta charset="utf-8">
<title>HUD Desk palette: ${option.name}</title><style>${css}\n${PREVIEW_CSS}</style></head>
<body><div class="sheet opt" style="${vars}">
<h1>${option.name}</h1><p class="idea">${option.idea} Demo data, ${SYMBOL}, the real phone panel at 360 CSS px.</p>
<div class="swatches">${chips}</div>
<div class="grid">
  <div class="card"><div class="cv" style="${vars}">${parts.anr}</div></div>
  <div>
    <div class="card"><div class="cv" style="${vars}">${parts.eps}</div></div>
    <div class="card" style="margin-top:8px"><div class="cv" style="${vars}">${parts.segments}</div></div>
    <div class="card" style="margin-top:8px"><div class="cv" style="${vars}">${parts.quarters}</div></div>
  </div>
</div></div></body></html>`;
}

// The page as it is today (no overrides), for comparison.
const CURRENT = `<!doctype html><html lang="en" data-theme="dark"><head><meta charset="utf-8"><title>HUD Desk palette: current</title>
<style>${css}\n${PREVIEW_CSS.replace(/\.opt [^{]+\{[^}]*\}/g, '')}</style></head><body><div class="sheet">
<h1>Current (1.0.406)</h1><p class="idea">The colours on the phone today. Demo data, ${SYMBOL}.</p>
<div class="grid"><div class="card"><div class="cv">${parts.anr}</div></div><div>
<div class="card"><div class="cv">${parts.eps}</div></div><div class="card" style="margin-top:8px"><div class="cv">${parts.segments}</div></div>
<div class="card" style="margin-top:8px"><div class="cv">${parts.quarters}</div></div></div></div></div></body></html>`;

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'current.html'), CURRENT);
for (const [key, option] of Object.entries(OPTIONS)) writeFileSync(join(outDir, `${key}.html`), page(key, option));
console.log(`design-preview: ${Object.keys(OPTIONS).length + 1} pages in ${outDir}`);
