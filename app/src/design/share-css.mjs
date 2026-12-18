// The Markets share page's stylesheet: one source for the PDF and the images the bridge prints
// (bridge/analysis-layout.mjs) and for the playground's "PDF / image share" preview (scripts/playground). Part of the
// HUD Desk Design System (docs/design-system.md 'Shares'): every colour, font, size and chart role comes from the tokens
// (shareDeclarations in app/src/design/tokens.mjs) and the phone's own chart rules (.cv-* in app/index.html), so a share
// looks like the app in the chosen theme. Only the paper geometry (A4, its margins, the header and footer) is its own.
//
// Eugene, 2026-12-18: "we need a design system for the market module pdf and image shares too ... it should be one
// integrated system".

/** The phone page's chart rules (.cv, .cv-*) from app/index.html's CSS text, comments removed. */
export function chartRulesFrom(appCss) {
  return [...String(appCss).replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter(([, selector]) => /\.cv(?:\b|[-])/.test(selector)).map(([rule]) => rule.trim()).join('\n');
}

/**
 * The share stylesheet. declarations: shareDeclarations(...) ('--name: value;' strings); theme: 'light' | 'dark' (the
 * share theme, for color-scheme); chartRules: chartRulesFrom(app CSS); fontFaces: @font-face rules for the token fonts
 * that are files (embedded, because the print page loads nothing from outside).
 */
export function shareCss({ declarations, theme, chartRules, fontFaces = '' }) {
  if (!Array.isArray(declarations) || !declarations.length) throw new Error('share-css: no token declarations');
  if (theme !== 'light' && theme !== 'dark') throw new Error(`share-css: unknown theme ${theme}`);
  return `${fontFaces}
  @page { size: A4 portrait; margin: 0; }
  * { box-sizing: border-box; }
  :root { color-scheme: ${theme}; ${declarations.join(' ')} }
  html, body { margin: 0; background: var(--surface); color: var(--text); font: var(--w-body) var(--s2)/1.36 var(--font-body);
    -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  ${chartRules}
  .sheet { width: 210mm; height: calc(297mm - 1px); padding: 9mm 10mm; display: flex;
    flex-direction: column; break-after: page; overflow: hidden; background: var(--surface); }
  .sheet:last-child { break-after: auto; }
  header { flex: none; border-bottom: 1px solid var(--ctl-line); padding-bottom: 7px; margin-bottom: 10px; }
  header h1 { font: var(--head-weight) var(--s4)/1.2 var(--font-head); margin: 0 0 4px; overflow-wrap: anywhere; }
  header p, footer, .note, .muted { color: var(--muted); font-size: var(--s1); }
  p { margin: 0 0 3px; }
  main.cv { flex: 1; min-height: 0; padding: 0; }
  footer { flex: none; display: flex; align-items: flex-end; justify-content: space-between; gap: 14px;
    border-top: 1px solid var(--ctl-line); padding-top: 6px; margin-top: 8px; overflow-wrap: anywhere; }
  footer span:last-child { white-space: nowrap; }
  .print-block { display: flow-root; margin-bottom: var(--pt-gap); }
  /* A4 columns (bridge paginateAnalysis, Eugene 2026-12-17): the intraday chart beside valuation; forward multiples,
     quarterly EPS and fiscal years in one row; the charts two by two; the analysts' table beside their chart, as
     Bloomberg's ANR page does. The script falls back to one column when a row does not fit. */
  .print-row { display: grid; grid-template-columns: repeat(var(--columns, 2), minmax(0, 1fr)); gap: var(--pt-gap); align-items: start; }
  .print-row-three { --columns: 3; }
  .print-row > *, .print-anr > * { min-width: 0; }
  .print-row .cv-table + p { margin-top: var(--pt-gap); }
  .print-anr { display: grid; grid-template-columns: minmax(0, 4fr) minmax(0, 6fr); gap: 4px var(--pt-gap); align-items: start; }
  .print-anr > :is(h5, p) { grid-column: 1 / -1; }
  .print-anr .cv-anr-chart { margin-top: 0; }
  /* Print type scale (tokens.mjs printDeclarations, docs/design-system.md 'Print type scale'): THREE sizes for every
     block, no per-table exceptions. Titles (page title, section heads) = --pt-title; body (tables, valuation, multiples,
     legends, text) = --pt-base; labels (chart values and ticks, notes, footers) = --pt-small. printDeclarations points the
     phone's --s1..--s4 at them, so the shared .cv-* rules follow too. Cells in a
     column row never break inside a word: an overflowing cell makes paginateAnalysis's fit check fail, and the row falls
     back to fewer columns, instead of '2026Q1' printing as '202 / 6Q / 1'. */
  .cv h5, .cv-intraday figcaption { margin-top: 4px; font: var(--head-weight) var(--s3)/1.3 var(--font-head); }
  .cv-table { font-size: var(--s2); line-height: 1.25; }
  .cv-table :is(th, td) { padding-block: 1px; padding-inline-end: 3px; white-space: normal; overflow-wrap: anywhere; vertical-align: top; }
  .cv-table :is(th, td):last-child { padding-inline-end: 0; }
  .print-row .cv-table td.num, .print-anr .cv-table td.num { white-space: nowrap; }
  .print-row .cv-table :is(th, td), .print-anr .cv-table :is(th, td) { overflow-wrap: normal; }
  .cv-brokers-table { font-family: var(--font-head); }
  .cv-brokers-table :is(th, td):is(:nth-child(3), :nth-child(4)), .cv-brokers-table th:last-child { white-space: nowrap; }
  .cv-brokers-table tbody tr:nth-child(even) { background: color-mix(in srgb, var(--text) 5%, var(--surface)); }
  .cv-scroll, .cv-brokers-scroll { max-height: none; overflow: visible; }
  figcaption { font-weight: var(--w-strong); }
  .cv-svg { max-height: 290px; }
  /* Chart text: an SVG is drawn in its own units and scaled to its column, so its text size is the label size divided by
     that scale. paginateAnalysis measures each chart and sets --svg-k (user units per CSS px); the phone's 0.82 tick
     shrink is dropped, the tick IS the label size. */
  .cv svg text { font-size: calc(var(--s1) * var(--svg-k, 1)); }
  .cv .cv-tick, .cv .cv-y { transform: none; }
  .cv-svg .cv-val { paint-order: stroke; stroke: var(--surface); stroke-width: 1.5px; stroke-linejoin: round; }
  .cv-anr-svg { max-height: 360px; }
  .cv .cv-legend { font-size: var(--s2); font-weight: var(--w-body); }
  .cv .cv-legend.cv-legend-rows { display: flex; gap: 3px 12px; align-items: baseline; }
  .cv .cv-legend-rows li { display: flex; gap: 4px; }
  .cv-key { display: inline-block; margin-right: 3px; }
  .cv-intraday .cv-source { margin-top: 2px; }
`;
}

/** @font-face rules for the token fonts that are files: [{ family, format, base64 }]. */
export function fontFacesCss(fonts) {
  return fonts.map(({ family, format, base64, weight = '100 900' }) =>
    `@font-face { font-family: "${family}"; src: url("data:font/${format === 'woff2' ? 'woff2' : 'ttf'};base64,${base64}") format("${format}"); font-weight: ${weight}; }`).join('\n');
}
