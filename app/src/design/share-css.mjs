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
  .sheet { width: 210mm; height: calc(297mm - 1px); padding: 12mm 13mm; display: flex;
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
  .print-block { display: flow-root; margin-bottom: 9px; }
  .cv h5 { margin-top: 4px; font: var(--head-weight) var(--s2)/1.3 var(--font-head); }
  .cv-table :is(th, td) { white-space: normal; overflow-wrap: anywhere; vertical-align: top; }
  .cv-table .num { white-space: nowrap; }
  .cv-scroll, .cv-brokers-scroll { max-height: none; overflow: visible; }
  figcaption { font-weight: var(--w-strong); }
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
